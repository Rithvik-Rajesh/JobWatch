"""Predict what a recruiter sees in a first quick scan of a resume PDF.

This is a model, not eye tracking. It follows two published findings:
  * TheLadders' 2018 eye-tracking study: an initial screen averages 7.4 seconds, recruiters spend the most time on
    job titles, and clear headings, bold titles and bullets keep the eye moving down the page.
  * Nielsen Norman Group's F-pattern: fixations cluster at the top and the left edge, and dense text gets skimmed.
Each line gets an attention score from its position, typography and content. Lines are "read" in order of score
until the time budget is spent; whatever is left over was probably not seen.
"""

import io
import math
import re
from dataclasses import dataclass, field
from statistics import median

from pypdf import PdfReader
from pypdf.errors import PdfReadError

from app.ats.text import MAX_BYTES, UnreadableResume

SCAN_SECONDS = 7.4
FIXATION = 0.22  # seconds the eye stops on a line before moving on
PER_WORD = 0.045  # extra seconds per word actually read
_METRIC = re.compile(
    r"\d[\d,.]*\s*(?:%|\+|x\b|k\b|m\b|ms\b|crore|lakh|million|billion|users|students)|[$₹€£]\s?\d", re.I
)
_DATE = re.compile(
    r"\b(?:19|20)\d{2}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}", re.I
)
_SUMMARY = re.compile(r"^(summary|profile|about( me)?|objective|professional summary)$", re.I)


@dataclass
class _Run:
    x: float
    y: float
    size: float
    bold: bool
    text: str


@dataclass
class Line:
    page: int
    x0: float
    x1: float
    y: float  # baseline, PDF points from the bottom of the page
    size: float
    text: str
    bold_share: float
    bold_metric: bool = False
    kind: str = "text"  # name | heading | title | bullet | continuation | text
    section: str = ""
    score: float = 0.0
    heat: float = 0.0
    seen: bool = False
    order: int | None = None


@dataclass
class Flag:
    level: str  # warning | tip | good
    title: str
    detail: str
    lines: list[int] = field(default_factory=list)


@dataclass
class ScanReport:
    pages: list[dict[str, float]]
    lines: list[Line]
    flags: list[Flag]
    seconds: float
    seen_share: float  # share of the resume's words reached in the scan


def _runs(page) -> list[_Run]:
    runs: list[_Run] = []

    def visit(text, cm, tm, font, size):
        if not text.strip():
            return
        scale = math.hypot(tm[0], tm[1]) * math.hypot(cm[0], cm[1]) or 1.0
        name = str((font or {}).get("/BaseFont", "")).lower()
        runs.append(
            _Run(
                x=tm[4] * cm[0] + tm[5] * cm[2] + cm[4],
                y=tm[4] * cm[1] + tm[5] * cm[3] + cm[5],
                size=(size or 10) * scale,
                bold="bold" in name or "black" in name or "heavy" in name,
                text=text.replace("\n", " "),
            )
        )

    page.extract_text(visitor_text=visit)
    return runs


def _lines(page_no: int, runs: list[_Run], width: float) -> list[Line]:
    rows: list[list[_Run]] = []
    for run in sorted(runs, key=lambda r: (-round(r.y), r.x)):
        if rows and abs(rows[-1][0].y - run.y) < 1.5:
            rows[-1].append(run)
        else:
            rows.append([run])
    lines = []
    for row in rows:
        row.sort(key=lambda r: r.x)
        text = re.sub(r"\s+", " ", "".join(r.text for r in row)).strip()
        if not text or text in {"•", "|"}:
            continue
        chars = sum(len(r.text.strip()) for r in row) or 1
        end = max(r.x + len(r.text) * r.size * 0.47 for r in row)
        lines.append(
            Line(
                page=page_no,
                x0=min(r.x for r in row),
                x1=min(end, width - 20),
                y=row[0].y,
                size=max(r.size for r in row),
                text=text,
                bold_share=sum(len(r.text.strip()) for r in row if r.bold) / chars,
                bold_metric=any(r.bold and _METRIC.search(r.text) for r in row),
            )
        )
    return lines


_BULLET = ("•", "◦", "▪", "‣", "\u2013", "-", "*")  # the en dash is written as an escape for the linter
# How much each kind of line draws the eye; titles most of all (TheLadders 2018).
WEIGHTS = {"name": 1.6, "contact": 1.0, "heading": 1.35, "title": 1.8, "bullet": 0.9, "continuation": 0.5, "text": 0.8}


def _classify(lines: list[Line]) -> float:
    body = median(line.size for line in lines)
    left = min(line.x0 for line in lines)
    section = ""
    for i, line in enumerate(lines):
        prev = lines[i - 1] if i else None
        words = len(line.text.split())
        if i == 0 and line.page == 0 and line.size > body * 1.6:
            line.kind = "name"
        elif prev and prev.kind == "name":
            line.kind = "contact"
        elif line.size > body * 1.15 and words <= 5:
            line.kind = "heading"
            section = line.text.strip().lower()
        elif line.text.startswith(_BULLET):
            line.kind = "bullet"
        elif prev and prev.kind in ("bullet", "continuation") and line.x0 - left > 4:
            line.kind = "continuation"  # wrapped bullet text
        elif line.bold_share > 0.45 and line.x0 - left < 4:
            line.kind = "title"  # job title, school or project name
        line.section = section
    return body


def _score(lines: list[Line], heights: list[float], body: float) -> None:
    left = min(line.x0 for line in lines)
    paragraph = 0
    first_bullet = False
    for line in lines:
        from_top = 1 - line.y / heights[line.page]
        position = math.exp(-1.7 * from_top) * (0.35 if line.page else 1.0)
        f_pattern = 1.0 if line.x0 - left < 4 else 0.8
        typography = (line.size / body) ** 1.1 * (1 + 0.6 * line.bold_share)
        content = WEIGHTS[line.kind]
        if line.kind == "bullet" and first_bullet:
            content *= 1.5  # the first bullet under a title is the one most often read
        first_bullet = line.kind == "title" or (first_bullet and line.kind not in ("bullet", "heading"))
        if _METRIC.search(line.text):
            content += 0.35 if line.bold_metric else 0.15
        if _DATE.search(line.text):
            content += 0.15
        # Walls of text: each further line of the same paragraph gets less attention.
        paragraph = paragraph + 1 if line.kind in ("text", "continuation") else 0
        line.score = position * f_pattern * typography * content * (0.72 ** max(0, paragraph - 1))


def _simulate(lines: list[Line]) -> float:
    spent = 0.0
    for rank, line in enumerate(sorted(lines, key=lambda line: -line.score), start=1):
        words = len(line.text.split())
        cost = FIXATION + PER_WORD * min(words, 14 if line.kind in ("title", "heading", "name") else 6)
        if spent + cost > SCAN_SECONDS:
            break
        spent += cost
        line.seen, line.order = True, rank
    top = max(line.score for line in lines) or 1
    for line in lines:
        line.heat = round(min(1.0, line.score / top), 3)
    return round(spent, 1)


def _flags(lines: list[Line], pages: int) -> list[Flag]:
    flags: list[Flag] = []
    index = {id(line): i for i, line in enumerate(lines)}

    buried = [line for line in lines if _METRIC.search(line.text) and not line.seen and line.kind != "heading"]
    if buried:
        flags.append(Flag(
            "warning", f"{len(buried)} achievement line{'s' if len(buried) != 1 else ''} with numbers may be missed",
            "These lines hold measurable results but sit where a quick scan probably doesn't reach. "
            "Move your strongest result into the first bullet of each role, or into the summary.",
            [index[id(line)] for line in buried[:6]],
        ))  # fmt: skip
    plain = [
        line
        for line in lines
        if line.seen and _METRIC.search(line.text) and not line.bold_metric and line.kind == "bullet"
    ]
    if plain:
        flags.append(Flag(
            "tip",
            "Make the numbers stand out",
            "Bold the figure in these lines (wrap it in **double asterisks**) so the eye catches it.",
            [index[id(line)] for line in plain[:6]],
        ))  # fmt: skip

    summary = [
        line for line in lines if _SUMMARY.match(line.section) and line.kind in ("text", "continuation", "bullet")
    ]
    words = sum(len(line.text.split()) for line in summary)
    if len(summary) > 3 or words > 60:
        unseen = sum(not line.seen for line in summary)
        flags.append(Flag(
            "warning", "The summary is dense",
            f"{len(summary)} lines and {words} words in one block; about {unseen} of those lines likely get skipped. "
            "Aim for 2 to 3 lines that name your role, your strongest result and your core skills.",
            [index[id(line)] for line in summary],
        ))  # fmt: skip

    long_bullets: list[Line] = []
    for i, line in enumerate(lines):
        run = 0
        while i + run + 1 < len(lines) and lines[i + run + 1].kind == "continuation":
            run += 1
        if line.kind == "bullet" and run >= 2:
            long_bullets.append(line)
    if long_bullets:
        flags.append(Flag(
            "tip", f"{len(long_bullets)} bullet{'s' if len(long_bullets) != 1 else ''} run past two lines",
            "Long bullets read as paragraphs. Keep each to one or two lines and lead with the result.",
            [index[id(line)] for line in long_bullets],
        ))  # fmt: skip

    titles = [line for line in lines if line.kind == "title"]
    seen_titles = [line for line in titles if line.seen]
    if titles and len(seen_titles) == len(titles):
        flags.append(Flag("good", "Every job and project title gets noticed",
                          "Bold titles are what recruiters look at longest, and all of yours are reached.",
                          [index[id(line)] for line in titles]))  # fmt: skip
    elif titles:
        missed = [line for line in titles if not line.seen]
        flags.append(Flag("warning", f"{len(missed)} title{'s' if len(missed) != 1 else ''} fall outside the scan",
                          "Recruiters spend the most time on titles. Put the most relevant role or project higher, "
                          "or cut weaker entries so these move up.", [index[id(line)] for line in missed]))  # fmt: skip
    if pages > 1:
        flags.append(
            Flag("tip", f"{pages} pages", "A first scan rarely reaches page 2. Keep everything that matters on page 1.")
        )
    return flags


def scan_pdf(data: bytes) -> ScanReport:
    if len(data) > MAX_BYTES:
        raise UnreadableResume("The file is larger than 5 MB")
    try:
        reader = PdfReader(io.BytesIO(data))
        pdf_pages = list(reader.pages)[:3]
    except (PdfReadError, ValueError) as e:
        raise UnreadableResume(f"Could not read the PDF: {e}") from e
    pages = [{"width": float(p.mediabox.width), "height": float(p.mediabox.height)} for p in pdf_pages]
    lines: list[Line] = []
    for number, page in enumerate(pdf_pages):
        lines += _lines(number, _runs(page), pages[number]["width"])
    if sum(len(line.text.split()) for line in lines) < 30:
        raise UnreadableResume("No readable text found. Image-only PDFs cannot be scanned.")
    body = _classify(lines)
    _score(lines, [p["height"] for p in pages], body)
    seconds = _simulate(lines)
    total = sum(len(line.text.split()) for line in lines)
    seen_words = sum(len(line.text.split()) for line in lines if line.seen)
    return ScanReport(pages, lines, _flags(lines, len(pages)), seconds, round(seen_words / total, 2))
