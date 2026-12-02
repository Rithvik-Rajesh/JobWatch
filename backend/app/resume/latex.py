# ruff: noqa: RUF001 (typographic dashes and quotes are the point here)
"""Fill the fixed LaTeX template with resume content and compile it to PDF.

Every string is escaped before it reaches LaTeX, so content can never inject commands; `**bold**` is the only markup.
"""

import asyncio
import re
import shutil
import tempfile
from pathlib import Path

from app.core.config import get_settings
from app.resume.schemas import ResumeContent

_SPECIAL = {
    "\\": r"\textbackslash{}",
    "&": r"\&",
    "%": r"\%",
    "$": r"\$",
    "#": r"\#",
    "_": r"\_",
    "{": r"\{",
    "}": r"\}",
    "~": r"\textasciitilde{}",
    "^": r"\textasciicircum{}",
    "|": r"$|$",
    "<": r"\textless{}",
    ">": r"\textgreater{}",
    "★": r"$\star$",
    "☆": r"$\star$",
    # Latin Modern under XeTeX has no glyphs for these code points, so use the LaTeX ligatures.
    "–": "--",
    "—": "---",
    "‘": "`",
    "’": "'",
    "“": "``",
    "”": "''",
    "•": r"\textbullet{}",
}
_SPECIAL_RE = re.compile("|".join(re.escape(k) for k in _SPECIAL))
_BOLD_RE = re.compile(r"\*\*(.+?)\*\*")


class RenderError(Exception):
    """The LaTeX engine is missing or the document did not compile."""


def escape(text: str) -> str:
    return _SPECIAL_RE.sub(lambda m: _SPECIAL[m.group()], text)


def rich(text: str) -> str:
    """Escape, then turn **x** into bold."""
    return _BOLD_RE.sub(lambda m: r"\textbf{" + m.group(1) + "}", escape(text.strip()))


def _url(url: str) -> str:
    return url.replace("\\", "").replace("%", r"\%").replace("#", r"\#").replace("{", "").replace("}", "")


PREAMBLE = r"""\documentclass[letterpaper,10.5pt]{article}

\usepackage[empty]{fullpage}
\usepackage{titlesec}
\usepackage{xcolor}
\usepackage{enumitem}
\usepackage[hidelinks]{hyperref}
\usepackage[english]{babel}
\usepackage[T1]{fontenc}
\usepackage{lmodern}

% Machine-readable PDF text for ATS parsers (XeTeX, used by Tectonic, writes Unicode text already)
\ifdefined\pdfgentounicode\input{glyphtounicode}\pdfgentounicode=1\fi

\pagestyle{empty}

\addtolength{\oddsidemargin}{-0.55in}
\addtolength{\evensidemargin}{-0.55in}
\addtolength{\textwidth}{1.1in}
\addtolength{\topmargin}{-0.7in}
\addtolength{\textheight}{1.4in}

\urlstyle{same}
\raggedbottom
\raggedright
\setlength{\tabcolsep}{0in}
\setlength{\parindent}{0pt}

\newlength{\sectionbefore}  \setlength{\sectionbefore}{7pt}
\newlength{\sectionafter}   \setlength{\sectionafter}{4pt}
\newlength{\entrygap}       \setlength{\entrygap}{5pt}
\newlength{\bulletgap}      \setlength{\bulletgap}{1.5pt}

\titleformat{\section}{\scshape\large\bfseries}{}{0em}{}[\vspace{-6pt}\rule{\textwidth}{0.5pt}]
\titlespacing*{\section}{0pt}{\sectionbefore}{\sectionafter}

\newcommand{\entry}[4]{%
  \textbf{#1} \hfill {\small #2} \\
  {\small\textit{#3}} \hfill {\small\textit{#4}}%
}
\newcommand{\project}[2]{%
  \textbf{#1} {\small $|$ \textit{#2}}%
}

\newenvironment{bullets}{%
  \begin{itemize}[leftmargin=0.18in, label=\textbullet, topsep=2pt, itemsep=\bulletgap, parsep=0pt, partopsep=0pt]\small
}{\end{itemize}}

\newenvironment{entries}{%
  \begin{itemize}[leftmargin=0in, label={}, topsep=0pt, itemsep=\entrygap, parsep=0pt, partopsep=0pt]
}{\end{itemize}}
"""


def _bullets(items: list[str]) -> list[str]:
    items = [b for b in items if b.strip()]
    if not items:
        return []
    return [r"  \begin{bullets}", *(rf"    \item {rich(b)}" for b in items), r"  \end{bullets}"]


def render_tex(c: ResumeContent) -> str:
    out = [PREAMBLE, r"\begin{document}", "", r"\begin{center}", rf"  {{\Huge\scshape {rich(c.name)}}} \\[4pt]"]
    links = []
    for link in c.links:
        if not link.text.strip():
            continue
        links.append(rf"\href{{{_url(link.url)}}}{{{rich(link.text)}}}" if link.url.strip() else rich(link.text))
    if links:
        out.append(r"  \small " + r" \,$|$\, ".join(links))
    out += [r"\end{center}", r"\vspace{-4pt}", ""]

    for section in c.sections:
        if section.visible:
            out += _SECTIONS[section.key](c)
    out.append(r"\end{document}")
    return "\n".join(out) + "\n"


def _summary(c: ResumeContent) -> list[str]:
    if not c.summary.strip():
        return []
    return [rf"\section{{{rich(c.titles.summary)}}}", rf"{{\small {rich(c.summary)}}}", ""]


def _education(c: ResumeContent) -> list[str]:
    education = [e for e in c.education if e.include]
    if not education:
        return []
    rows = [
        rf"  \item \entry{{{rich(e.school)}}}{{{rich(e.location)}}}{{{rich(e.degree)}}}{{{rich(e.dates)}}}"
        for e in education
    ]
    return [rf"\section{{{rich(c.titles.education)}}}", r"\begin{entries}", *rows, r"\end{entries}", ""]


def _skills(c: ResumeContent) -> list[str]:
    skills = [s for s in c.skills if s.include and (s.label.strip() or s.items.strip())]
    if not skills:
        return []
    rows = [rf"\textbf{{{rich(s.label)}:}} {rich(s.items)}" for s in skills]
    return [rf"\section{{{rich(c.titles.skills)}}}", "{\\small", " \\\\[1.5pt]\n".join(rows), "}", ""]


def _experience(c: ResumeContent) -> list[str]:
    experience = [e for e in c.experience if e.include]
    if not experience:
        return []
    out = [rf"\section{{{rich(c.titles.experience)}}}", r"\begin{entries}"]
    for e in experience:
        out.append(
            rf"  \item \entry{{{rich(e.role)}}}{{{rich(e.dates)}}}{{{rich(e.organization)}}}{{{rich(e.location)}}}"
        )
        out += _bullets(e.bullets)
    return [*out, r"\end{entries}", ""]


def _projects(c: ResumeContent) -> list[str]:
    projects = [p for p in c.projects if p.include]
    if not projects:
        return []
    out = [rf"\section{{{rich(c.titles.projects)}}}", r"\begin{entries}"]
    for p in projects:
        heading = rf"\project{{{rich(p.name)}}}{{{rich(p.tech)}}}" if p.tech.strip() else rf"\textbf{{{rich(p.name)}}}"
        out += [rf"  \item {heading}", *_bullets(p.bullets)]
    return [*out, r"\end{entries}", ""]


def _awards(c: ResumeContent) -> list[str]:
    awards = _bullets(c.awards)
    if not awards:
        return []
    return [rf"\section{{{rich(c.titles.awards)}}}", *(line.lstrip() for line in awards), ""]


_SECTIONS = {
    "summary": _summary,
    "education": _education,
    "skills": _skills,
    "experience": _experience,
    "projects": _projects,
    "awards": _awards,
}


async def compile_pdf(tex: str) -> bytes:
    settings = get_settings()
    engine = shutil.which(settings.latex_command)
    if engine is None:
        raise RenderError(f"'{settings.latex_command}' is not installed. Install Tectonic: brew install tectonic")
    with tempfile.TemporaryDirectory(prefix="resume-") as workdir:
        source = Path(workdir) / "resume.tex"
        source.write_text(tex, encoding="utf-8")
        process = await asyncio.create_subprocess_exec(
            engine, "-X", "compile", "--keep-logs", source.name,
            cwd=workdir, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
        )  # fmt: skip
        try:
            output, _ = await asyncio.wait_for(process.communicate(), settings.latex_timeout_seconds)
        except TimeoutError:
            process.kill()
            raise RenderError("The resume took too long to render") from None
        pdf = Path(workdir) / "resume.pdf"
        if process.returncode != 0 or not pdf.exists():
            errors = [line for line in output.decode(errors="replace").splitlines() if "error" in line.lower()]
            raise RenderError("LaTeX failed: " + (" ".join(errors[-3:]) or "unknown error")[:600])
        return pdf.read_bytes()


async def render_pdf(content: ResumeContent) -> bytes:
    return await compile_pdf(render_tex(content))
