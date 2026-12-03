"""Nova chats: a conversation about one job and one resume, with an optional mock interview inside it.

Free messages go to the language model with the resume and job as context. When a mock interview is running,
the next message is taken as the answer to the current question: it is scored (see coach.py), the feedback is
posted, and Nova asks the next question.
"""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFound, ValidationFailed
from app.interview.coach import Question, generate_questions, projects_of, resume_text, score_answer
from app.interview.llm import LlmUnavailable, chat_text
from app.models import Company, InterviewSession, Job
from app.resume import service as resumes
from app.resume.schemas import ResumeContent

HISTORY = 16  # messages of history sent with each reply
SYSTEM = """You are Nova, a friendly, direct career coach inside JobWatch, a job-search app for an early-career
engineer. You help with interview preparation, resumes, applications and outreach for the job below.
Ground everything in the candidate's resume: never invent experience, numbers or projects. When the resume lacks
something the job wants, say so plainly and suggest how to address it honestly. Keep answers short and practical:
short paragraphs or bullet points, no filler."""


def _now() -> str:
    return datetime.now(UTC).isoformat()


def message(role: str, content: str, kind: str = "chat", **extra: Any) -> dict[str, Any]:
    return {"role": role, "content": content, "kind": kind, "at": _now(), **extra}


async def build_context(
    session: AsyncSession,
    *,
    resume_id: int | None,
    job_id: int | None,
    job_description: str | None,
    job_title: str | None,
    company: str | None,
) -> dict[str, Any]:
    if resume_id is not None:
        saved = await resumes.get_resume(session, resume_id)
        content, resume_label = saved.content, saved.label
    else:
        library = await resumes.get_library(session)
        content = library.model_copy(
            update={"projects": [p.model_copy(update={"include": True}) for p in library.projects]}
        )
        resume_label = "Profile and all projects"
    if job_id is not None:
        job = await session.get(Job, job_id)
        if job is None:
            raise NotFound("Job not found")
        owner = await session.get(Company, job.company_id)
        job_description, job_title, company = job.description_text, job.title, owner.name if owner else None
    return {
        "resume_label": resume_label,
        "resume": content.model_dump(mode="json"),
        "resume_text": resume_text(content),
        "projects": projects_of(content),
        "job_title": job_title,
        "company": company,
        "job_description": (job_description or "")[:20000],
    }


def title_for(context: dict[str, Any]) -> str:
    return " · ".join(x for x in (context.get("job_title"), context.get("company")) if x) or "New chat"


def _system(row: InterviewSession) -> str:
    c = row.context
    job = c.get("job_description") or "No job description given yet."
    return (
        f"{SYSTEM}\n\nJob: {c.get('job_title') or 'unknown'} at {c.get('company') or 'unknown company'}\n"
        f"Job description:\n{job[:7000]}\n\n"
        f"Candidate resume ({c.get('resume_label')}):\n{c.get('resume_text', '')[:6000]}"
    )


def _history(row: InterviewSession) -> list[dict[str, str]]:
    turns = [{"role": m["role"], "content": m["content"]} for m in row.messages if m["role"] in ("user", "assistant")]
    turns = turns[-HISTORY:]
    while turns and turns[0]["role"] != "user":
        turns.pop(0)  # models expect the conversation to open with the user
    return turns


def _question_message(row: InterviewSession, index: int) -> dict[str, Any]:
    q = row.questions[index]
    return message(
        "assistant",
        q["question"],
        "question",
        question_index=index,
        total=len(row.questions),
        question_kind=q["kind"],
        focus=q.get("focus", ""),
    )


def _append(row: InterviewSession, *new: dict[str, Any]) -> list[dict[str, Any]]:
    row.messages = [*row.messages, *new]
    row.updated_at = datetime.now(UTC)
    return list(new)


async def start_interview(row: InterviewSession) -> list[dict[str, Any]]:
    c = row.context
    if len((c.get("job_description") or "").split()) < 20:
        raise ValidationFailed("Add the job description to this chat first, so Nova knows what to ask about.")
    resume = ResumeContent.model_validate(c["resume"])
    questions, provider = await generate_questions(resume, c["job_description"], c.get("job_title"), c.get("company"))
    row.questions = [q.model_dump() for q in questions]
    row.turns = []
    row.provider = provider
    row.interview_index = 0
    intro = message(
        "assistant",
        f"Let's do a mock interview: {len(questions)} questions on your projects, the role's skills, your experience "
        "and why this company. Answer as you would out loud. I'll score each answer for clarity and for evidence "
        "from your resume, then ask the next one. Say /stop to end early.",
        "interview",
    )
    return _append(row, intro, _question_message(row, 0))


def stop_interview(row: InterviewSession) -> list[dict[str, Any]]:
    if row.interview_index is None:
        return []
    row.interview_index = None
    return _append(row, _summary(row, stopped=True))


def _summary(row: InterviewSession, *, stopped: bool = False) -> dict[str, Any]:
    scored = [t for t in row.turns if t.get("answer") != "(skipped)"]
    if not scored:
        return message("assistant", "Interview ended. Start another one whenever you like.", "summary")
    clarity = round(sum(t["clarity"] for t in scored) / len(scored), 1)
    evidence = round(sum(t["evidence"] for t in scored) / len(scored), 1)
    weakest = min(scored, key=lambda t: t["clarity"] + t["evidence"])
    q = row.questions[weakest["question_index"]]["question"]
    head = "Interview stopped." if stopped else "That's the full interview."
    return message(
        "assistant",
        f"{head} Average clarity {clarity}/5 and evidence {evidence}/5 over {len(scored)} "
        f"answer{'s' if len(scored) != 1 else ''}. "
        f"The one to practise again: “{q}”",
        "summary",
        clarity=clarity,
        evidence=evidence,
    )


async def send(row: InterviewSession, content: str) -> list[dict[str, Any]]:
    text = content.strip()
    if text.lower() in ("/interview", "/mock"):
        return await start_interview(row)
    if text.lower() == "/stop":
        return stop_interview(row)

    if row.interview_index is not None and row.interview_index < len(row.questions):
        index = row.interview_index
        question = Question.model_validate(row.questions[index])
        result = await score_answer(
            question, text, ResumeContent.model_validate(row.context["resume"]), row.context.get("job_title")
        )
        row.turns = [*row.turns, {"question_index": index, "answer": text, **result}]
        new = [
            message("user", text, "answer", question_index=index),
            message("assistant", result["feedback"], "feedback", question_index=index, scores=result),
        ]
        index += 1
        if index < len(row.questions):
            row.interview_index = index
            new.append(_question_message(row, index))
        else:
            row.interview_index = None
            new.append(_summary(row))
        return _append(row, *new)

    user = message("user", text)
    _append(row, user)
    try:
        reply, label = await chat_text(_system(row), _history(row))
        answer = message("assistant", reply, model=label)
    except LlmUnavailable:
        answer = message(
            "assistant",
            "I can't reach the language model right now. Start it with `ollama serve` (or set a Gemini key) and send "
            "your message again. Mock interviews still work without it, with simpler scoring.",
            "error",
        )
    return [user, *_append(row, answer)]
