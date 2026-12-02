"""Nova: mock interviews built from a job and one of your resumes."""

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.core.auth import CurrentUser
from app.core.db import SessionDep
from app.core.errors import NotFound, ValidationFailed
from app.interview.coach import Question, generate_questions, projects_of, resume_text, score_answer
from app.models import Company, InterviewSession, Job
from app.resume import service as resumes
from app.resume.schemas import ResumeContent

router = APIRouter(tags=["interview"])


class SessionIn(BaseModel):
    resume_id: int | None = None  # a saved resume; empty uses your profile and whole project library
    job_id: int | None = None
    job_description: str | None = None
    job_title: str | None = None
    company: str | None = None


class AnswerIn(BaseModel):
    question_index: int = Field(ge=0)
    answer: str = Field(min_length=1, max_length=8000)


def _out(row: InterviewSession, full: bool = True) -> dict[str, Any]:
    scored = [t for t in row.turns if "clarity" in t]

    def average(key: str) -> float | None:
        return round(sum(t[key] for t in scored) / len(scored), 1) if scored else None

    out = {
        "id": row.id, "title": row.title, "job_id": row.job_id, "resume_id": row.resume_id,
        "provider": row.provider, "created_at": row.created_at,
        "answered": len({t["question_index"] for t in scored}), "total": len(row.questions),
        "clarity": average("clarity"), "evidence": average("evidence"),
    }  # fmt: skip
    if full:
        out |= {
            "questions": row.questions,
            "turns": row.turns,
            "context": {k: v for k, v in row.context.items() if k != "resume_text"},
        }
    return out


async def _get(session, session_id: int) -> InterviewSession:
    row = await session.get(InterviewSession, session_id)
    if row is None:
        raise NotFound("Interview not found")
    return row


@router.get("/interview/sessions")
async def list_sessions(session: SessionDep, user: CurrentUser):
    rows = await session.scalars(select(InterviewSession).order_by(InterviewSession.id.desc()).limit(50))
    return [_out(r, full=False) for r in rows]


@router.post("/interview/sessions", status_code=201)
async def create_session(body: SessionIn, session: SessionDep, user: CurrentUser):
    if body.resume_id is not None:
        content = (await resumes.get_resume(session, body.resume_id)).content
        resume_label = (await resumes.get_resume(session, body.resume_id)).label
    else:
        library = await resumes.get_library(session)
        content = library.model_copy(
            update={"projects": [p.model_copy(update={"include": True}) for p in library.projects]}
        )
        resume_label = "Profile and project library"

    description, title, company = body.job_description, body.job_title, body.company
    if body.job_id is not None:
        job = await session.get(Job, body.job_id)
        if job is None:
            raise NotFound("Job not found")
        owner = await session.get(Company, job.company_id)
        description, title, company = job.description_text, job.title, owner.name if owner else None
    if not description or len(description.split()) < 20:
        raise ValidationFailed(
            "Nova needs the job description. Pick a job that has one or paste it (at least 20 words)."
        )

    questions, provider = await generate_questions(content, description, title, company)
    row = InterviewSession(
        title=" · ".join(x for x in (title or "Mock interview", company) if x),
        resume_id=body.resume_id,
        job_id=body.job_id,
        context={
            "job_title": title,
            "company": company,
            "job_description": description[:20000],
            "resume_label": resume_label,
            "resume": content.model_dump(mode="json"),
            "resume_text": resume_text(content),
            "projects": projects_of(content),
        },
        questions=[q.model_dump() for q in questions],
        turns=[],
        provider=provider,
    )
    session.add(row)
    await session.flush()
    await session.refresh(row)
    return _out(row)


@router.get("/interview/sessions/{session_id}")
async def get_session(session_id: int, session: SessionDep, user: CurrentUser):
    return _out(await _get(session, session_id))


@router.post("/interview/sessions/{session_id}/answers")
async def answer(session_id: int, body: AnswerIn, session: SessionDep, user: CurrentUser):
    row = await _get(session, session_id)
    if body.question_index >= len(row.questions):
        raise ValidationFailed("No such question")
    question = Question.model_validate(row.questions[body.question_index])
    content = ResumeContent.model_validate(row.context["resume"])
    result = await score_answer(question, body.answer, content, row.context.get("job_title"))
    turn = {"question_index": body.question_index, "answer": body.answer, "at": datetime.now(UTC).isoformat(), **result}
    row.turns = [*row.turns, turn]
    row.updated_at = datetime.now(UTC)
    await session.flush()
    return {"turn": turn, "session": _out(row, full=False)}


@router.delete("/interview/sessions/{session_id}", status_code=204)
async def delete_session(session_id: int, session: SessionDep, user: CurrentUser):
    await session.delete(await _get(session, session_id))
