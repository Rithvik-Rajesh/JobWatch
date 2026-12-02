# ruff: noqa: RUF001, RUF003 (project names use typographic dashes)
"""Nova, the mock interviewer: questions from a job and your resume, and feedback on each answer.

Questions and feedback come from the configured language model. When it is off, Nova still works: questions come
from templates over the job's skills and your projects, and answers are scored with the heuristics below alone.
Scores are 1 to 5:
  clarity   is the answer structured, specific and a sensible length
  evidence  does it use proof from your own resume: named projects, your skills, real numbers
"""

import re
from typing import Literal

from pydantic import BaseModel, Field

from app.discovery.normalize.skills import extract_skills
from app.interview.llm import LlmUnavailable, chat_json
from app.resume.schemas import ResumeContent

Kind = Literal["project", "technical", "behavioral", "role"]
FILLER = re.compile(r"\b(um+|uh+|like|basically|actually|you know|kind of|sort of)\b", re.I)
NUMBER = re.compile(r"\d[\d,.]*\s*(?:%|\+|x\b|k\b|ms\b|crore|lakh|users|students)?", re.I)
STAR = re.compile(
    r"\b(when|situation|task|goal|i (built|led|designed|wrote|fixed|reduced|improved)|result|so that"
    r"|which (cut|reduced|improved|led))\b",
    re.I,
)


class Question(BaseModel):
    question: str = Field(min_length=10, max_length=400)
    kind: Kind
    focus: str = Field(default="", max_length=120)  # the project, skill or topic it probes


class QuestionSet(BaseModel):
    questions: list[Question] = Field(min_length=3, max_length=8)


class Feedback(BaseModel):
    clarity: int = Field(ge=1, le=5)
    evidence: int = Field(ge=1, le=5)
    feedback: str = Field(min_length=10, max_length=900)
    stronger_answer: str = Field(default="", max_length=900)
    follow_up: str = Field(default="", max_length=300)


def _plain(text: str) -> str:
    return text.replace("**", "").strip()


def resume_text(c: ResumeContent) -> str:
    parts = [c.name, _plain(c.summary)]
    parts += [f"Skills - {s.label}: {s.items}" for s in c.skills if s.include]
    for e in c.experience:
        if e.include:
            parts += [f"{e.role} at {e.organization} ({e.dates})", *(f"- {_plain(b)}" for b in e.bullets if b.strip())]
    for p in c.projects:
        if p.include:
            parts += [f"Project: {p.name} ({p.tech})", *(f"- {_plain(b)}" for b in p.bullets if b.strip())]
    return "\n".join(part for part in parts if part)


def projects_of(c: ResumeContent) -> list[dict[str, str]]:
    return [
        {"name": p.name, "tech": p.tech, "summary": _plain(" ".join(p.bullets))[:400]}
        for p in c.projects
        if p.include and p.name
    ]


SYSTEM_QUESTIONS = """You are Nova, a sharp but friendly interviewer preparing a candidate for a specific job.
Write 6 interview questions as JSON. Mix them: 2 "project" questions that name a specific project from the
candidate's resume and connect it to the job, 2 "technical" questions on skills the job needs (prefer ones the
candidate claims), 1 "behavioral" question tied to their experience, and 1 "role" question about why this role or
company. Each question is one or two sentences, concrete, and answerable in two minutes. Put the project, skill or
topic it probes in "focus". Never invent projects the resume does not list."""

SYSTEM_FEEDBACK = """You are Nova, an interview coach. Score the candidate's answer to one interview question.
clarity (1-5): structure (situation, action, result), directness, specific wording, sensible length.
evidence (1-5): does the answer use proof from the candidate's own resume - named projects, their real skills,
numbers and outcomes? Generic claims score 1-2. Give 2-3 sentences of specific feedback addressed to the candidate
as "you", a short example of a stronger opening in "stronger_answer" that uses their actual resume, and one natural
follow-up question an interviewer would ask next (or an empty string)."""


def fallback_questions(
    resume: ResumeContent, job_description: str, job_title: str | None, company: str | None
) -> list[Question]:
    wanted = extract_skills(job_title, job_description)
    have = set(extract_skills(resume_text(resume)))
    shared = [s for s in wanted if s in have] or wanted or sorted(have)
    projects = [p for p in resume.projects if p.include and p.name] or resume.projects
    role = job_title or "this role"
    questions: list[Question] = []
    for project in projects[:2]:
        questions.append(Question(kind="project", focus=project.name, question=(
            f"Walk me through {project.name}. What problem did it solve, what did you build yourself, and how would "
            f"that experience help you as a {role}?"
        )))  # fmt: skip
    for skill in shared[:2]:
        questions.append(Question(kind="technical", focus=skill, question=(
            f"This role uses {skill}. Tell me about a time you used it to solve a hard problem. "
            "What trade-offs did you make?"
        )))  # fmt: skip
    if resume.experience:
        e = resume.experience[0]
        questions.append(Question(kind="behavioral", focus=e.organization or e.role, question=(
            f"At {e.organization or 'your last role'}, tell me about a time something went wrong "
            "or a deadline slipped. "
            "What did you do and what changed afterwards?"
        )))  # fmt: skip
    questions.append(Question(kind="role", focus=company or role, question=(
        f"Why {company or 'this company'}, and why {role} in particular? "
        "What would you want to own in your first three months?"
    )))  # fmt: skip
    return questions


async def generate_questions(
    resume: ResumeContent, job_description: str, job_title: str | None, company: str | None
) -> tuple[list[Question], str]:
    prompt = (
        f"Job: {job_title or 'Unknown title'} at {company or 'unknown company'}\n\n"
        f"Job description:\n{job_description[:8000]}"
        f"\n\nCandidate resume:\n{resume_text(resume)[:6000]}"
        f"\n\nProjects on this resume (the only ones you may name): {_project_names(resume) or 'none'}"
    )
    try:
        answer, label = await chat_json(SYSTEM_QUESTIONS, prompt, QuestionSet)
        return grounded(answer.questions, resume, job_description, job_title, company), label
    except LlmUnavailable:
        return fallback_questions(resume, job_description, job_title, company), "templates"


def _project_names(resume: ResumeContent) -> str:
    return "; ".join(p.name for p in resume.projects if p.include and p.name)


def grounded(
    questions: list[Question], resume: ResumeContent, job_description: str, job_title: str | None, company: str | None
) -> list[Question]:
    """Small models sometimes invent projects. Keep a project question only if it names a real one; otherwise swap
    in a templated question about an unused project or the candidate's experience."""
    names = [p.name for p in resume.projects if p.include and p.name]
    spares = [q for q in fallback_questions(resume, job_description, job_title, company) if q.kind != "role"]
    used = set()
    out = []
    for q in questions:
        text = f"{q.question} {q.focus}".lower()
        named = [n for n in names if _project_mentioned(n, text)]
        if q.kind == "project" and not named:
            spare = next((x for x in spares if x.focus not in used and x.focus not in {o.focus for o in out}), None)
            if spare is None:
                continue
            q = spare
        used.update(named)
        out.append(q)
    return out or fallback_questions(resume, job_description, job_title, company)


def references(answer: str, resume: ResumeContent) -> dict[str, list[str]]:
    """Proof from the resume that the answer actually uses."""
    lower = answer.lower()
    projects = [p.name for p in resume.projects if p.name and _project_mentioned(p.name, lower)]
    skills = sorted(set(extract_skills(answer)) & set(extract_skills(resume_text(resume))))
    resume_numbers = {
        n.strip().rstrip(".,") for n in NUMBER.findall(resume_text(resume)) if any(ch.isdigit() for ch in n)
    }
    numbers = sorted({n.strip().rstrip(".,") for n in NUMBER.findall(answer)} & resume_numbers, key=len, reverse=True)
    return {"projects": projects, "skills": skills, "numbers": [n for n in numbers if len(n) > 1][:6]}


def _project_mentioned(name: str, text: str) -> bool:
    head = re.split(r"\s[-–|:]\s|\s\(", name)[0].strip().lower()  # "Evalify – Assessment platform" -> "evalify"
    return len(head) > 2 and head in text


def heuristic_scores(answer: str, found: dict[str, list[str]]) -> tuple[int, int]:
    words = len(answer.split())
    clarity = 3
    if words < 40:
        clarity -= 2 if words < 15 else 1
    elif words > 320:
        clarity -= 1
    if STAR.search(answer):
        clarity += 1
    if len(FILLER.findall(answer)) > max(2, words // 40):
        clarity -= 1
    if len(re.findall(r"[.!?]", answer)) >= 3 and words >= 60:
        clarity += 1
    evidence = 1 + 1.5 * len(found["projects"]) + 0.5 * len(found["skills"]) + 1.0 * len(found["numbers"])
    return max(1, min(5, clarity)), max(1, min(5, round(evidence)))


async def score_answer(question: Question, answer: str, resume: ResumeContent, job_title: str | None) -> dict:
    found = references(answer, resume)
    clarity, evidence = heuristic_scores(answer, found)
    prompt = (
        f"Role: {job_title or 'unknown'}\nQuestion ({question.kind}, focus: {question.focus}): {question.question}\n\n"
        f"Candidate's answer:\n{answer[:4000]}\n\nCandidate resume:\n{resume_text(resume)[:5000]}"
    )
    try:
        fb, label = await chat_json(SYSTEM_FEEDBACK, prompt, Feedback)
        # The model judges quality; the resume check keeps evidence honest about what was actually cited.
        return {
            "clarity": round((fb.clarity * 2 + clarity) / 3),
            "evidence": round((fb.evidence + evidence) / 2),
            "feedback": fb.feedback,
            "stronger_answer": fb.stronger_answer,
            "follow_up": fb.follow_up,
            "references": found,
            "scored_by": label,
        }
    except LlmUnavailable:
        tips = []
        if not found["projects"]:
            tips.append("Name a specific project from your resume")
        if not found["numbers"]:
            tips.append("add a result with a number from your resume")
        if clarity < 3:
            tips.append("structure it as situation, what you did, and the result")
        feedback = (
            (". ".join(tips).capitalize() + ".")
            if tips
            else "Clear and grounded in your own work. Keep that structure."
        )
        return {
            "clarity": clarity, "evidence": evidence, "feedback": feedback, "stronger_answer": "", "follow_up": "",
            "references": found, "scored_by": "heuristics (start Ollama for written feedback)",
        }  # fmt: skip
