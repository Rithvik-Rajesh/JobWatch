"""A transparent ATS-style match score, in the spirit of open-source checkers such as Resume Matcher and ATSDev.

It is deterministic and runs offline. The score combines:
  hard skills  (45)  skills named in the job description that the resume also names
  keywords     (25)  the description's most repeated other terms that the resume contains
  similarity   (15)  cosine similarity of the two texts' word frequencies
  job title    (5)   words of the job title found in the resume
  formatting   (10)  contact details, standard section headings and a sensible length
Real ATS products weigh these differently; treat the number as a guide and the missing terms as the useful part.
"""

import math
import re
from collections import Counter
from dataclasses import dataclass, field
from itertools import pairwise

from app.discovery.normalize.experience import parse_experience
from app.discovery.normalize.skills import extract_skills

WEIGHTS = {"skills": 45, "keywords": 25, "similarity": 15, "title": 5, "formatting": 10}
STOPWORDS = frozenset(
    """
    a about above across after again against all also am an and any are as at be because been being below
    between both but by can could did do does doing down during each either etc few for from further had has
    have having he her here hers him his how i if in into is it its itself just less like may me might more most
    must my no nor not now of off on once only or other our ours out over own per same shall she should so some
    such than that the their theirs them then there these they this those through to too under until up upon us
    very via was we well were what when where which while who whom why will with within without would you your
    yours yourself able ability strong good great excellent work working works team teams role roles job jobs
    company candidate candidates looking join including include includes new using use used years year
    experience experienced knowledge skills skill understanding preferred required requirements responsibilities
    qualifications plus e.g i.e eg ie one two three apply opportunity environment based level day people help
    make year's india
    """.split()  # noqa: SIM905
)
# Hiring boilerplate that says nothing about the work itself.
BOILERPLATE = frozenset(
    """
    hiring hire benefit benefits salary compensation equal employer employment applicant applicants gender race
    religion disability veteran status sexual orientation identity national origin age marital protected law laws
    accommodation accommodations location locations office offices hybrid remote onsite world mission culture
    diverse diversity inclusion inclusive belong benefits perks policy policies privacy notice statement please
    build drive solve drives building want love passionate exciting today mission-driven re ll ve don
    """.split()  # noqa: SIM905
)
SECTIONS = {
    "experience": r"experience|employment|work history",
    "education": r"education|academic",
    "skills": r"skills|technologies|technical",
}
_WORD = re.compile(r"[a-z][a-z0-9+#./-]*[a-z0-9+#]|[a-z]")


def _words(text: str) -> list[str]:
    return [_stem(w) for w in _WORD.findall(text.lower()) if w not in STOPWORDS and len(w) > 1]


def _stem(word: str) -> str:
    """Just enough normalisation that "APIs" matches "API" and "services" matches "service"."""
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 3 and word.endswith("s") and not word.endswith(("ss", "us", "is")):
        return word[:-1]
    return word


def _terms(text: str) -> Counter[str]:
    words = _words(text)
    terms = Counter(words)
    terms.update(f"{a} {b}" for a, b in pairwise(words))
    return terms


@dataclass
class Category:
    key: str
    label: str
    score: float  # 0..1
    weight: int
    matched: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    detail: str = ""


@dataclass
class Check:
    label: str
    passed: bool
    detail: str


@dataclass
class AtsReport:
    score: int
    categories: list[Category]
    checks: list[Check]
    suggestions: list[str]
    resume_words: int
    required_years: float | None


def score_resume(
    resume: str, job_description: str, job_title: str | None = None, company: str | None = None
) -> AtsReport:
    resume_lower = resume.lower()
    resume_terms = _terms(resume)
    jd_terms = _terms(job_description)

    # Hard skills
    wanted = extract_skills(job_title, job_description)
    have = set(extract_skills(resume))
    matched_skills = [s for s in wanted if s in have]
    missing_skills = [s for s in wanted if s not in have]
    skills = Category(
        "skills", "Hard skills", len(matched_skills) / len(wanted) if wanted else 1.0, WEIGHTS["skills"],
        matched_skills, missing_skills,
        f"{len(matched_skills)} of {len(wanted)} skills named in the job" if wanted else "No known skills named",
    )  # fmt: skip

    # Other repeated keywords (skills are already counted above)
    skill_words = {w for s in wanted for w in _words(s)} | BOILERPLATE | set(_words(company or ""))
    candidates = [
        (term, count)
        for term, count in jd_terms.most_common()
        if count >= 2 and not any(part in skill_words for part in term.split())
    ]
    seen: set[str] = set()
    keywords: list[str] = []
    for term, _ in candidates:
        if " " in term or term not in seen:  # prefer a phrase over its single words
            keywords.append(term)
            seen.update(term.split())
        if len(keywords) == 20:
            break
    matched_kw = [k for k in keywords if resume_terms[k]]
    missing_kw = [k for k in keywords if not resume_terms[k]]
    keyword_cat = Category(
        "keywords", "Keywords", len(matched_kw) / len(keywords) if keywords else 1.0, WEIGHTS["keywords"],
        matched_kw, missing_kw, f"{len(matched_kw)} of {len(keywords)} repeated terms",
    )  # fmt: skip

    # Overall wording similarity (log-scaled term frequencies); 0.45 and above already reads as a close match
    a, b = Counter(_words(resume)), Counter(_words(job_description))
    dot = sum((1 + math.log(a[w])) * (1 + math.log(b[w])) for w in a.keys() & b.keys())
    norm = math.sqrt(sum((1 + math.log(v)) ** 2 for v in a.values())) * math.sqrt(
        sum((1 + math.log(v)) ** 2 for v in b.values())
    )
    cosine = dot / norm if norm else 0.0
    similarity = Category(
        "similarity", "Content similarity", min(1.0, cosine / 0.45), WEIGHTS["similarity"],
        detail=f"Cosine similarity {cosine:.2f}",
    )  # fmt: skip

    # Job title
    title_words = [w for w in _words(job_title or "") if w.isalpha() and w not in {"ii", "iii", "sr", "jr"}]
    found = [w for w in title_words if resume_terms[w]]
    title = Category(
        "title", "Job title", len(found) / len(title_words) if title_words else 1.0, WEIGHTS["title"],
        found, [w for w in title_words if w not in found],
        f"{len(found)} of {len(title_words)} title words" if title_words else "No job title given",
    )  # fmt: skip

    # Formatting a parser relies on
    words = len(resume.split())
    checks = [
        Check("Email address", bool(re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", resume)), "Parsers look for a contact email"),
        Check("Phone number", bool(re.search(r"\+?\d[\d\s().-]{8,}\d", resume)), "Parsers look for a phone number"),
        *(
            Check(f"“{name.title()}” heading", bool(re.search(rf"(?im)^\s*(?:{pattern})\b", resume_lower)),
                  "Standard headings help parsers split sections")
            for name, pattern in SECTIONS.items()
        ),
        Check("Length", 300 <= words <= 1200, f"{words} words; 300 to 1,200 suits a one or two page resume"),
    ]  # fmt: skip
    formatting = Category(
        "formatting", "ATS formatting", sum(c.passed for c in checks) / len(checks), WEIGHTS["formatting"],
        detail=f"{sum(c.passed for c in checks)} of {len(checks)} checks pass",
    )  # fmt: skip

    categories = [skills, keyword_cat, similarity, title, formatting]
    total = round(sum(c.score * c.weight for c in categories))
    experience = parse_experience(job_description)
    required = float(experience.min_years) if experience else None

    suggestions = []
    if missing_skills:
        suggestions.append(f"Add these skills if you have them: {', '.join(missing_skills[:8])}.")
    if missing_kw:
        suggestions.append(f"Work these terms into your bullets: {', '.join(missing_kw[:8])}.")
    if title.missing:
        suggestions.append(f"Mirror the job title in your summary ({job_title}).")
    suggestions += [f"{c.label}: {c.detail}." for c in checks if not c.passed]
    if required is not None:
        suggestions.append(f"The description asks for {required:g}+ years of experience.")
    return AtsReport(total, categories, checks, suggestions, words, required)
