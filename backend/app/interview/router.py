"""Nova: chats about a job and a resume, mock interviews inside them, and saved prompts."""

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.core.auth import CurrentUser
from app.core.db import SessionDep
from app.core.errors import NotFound
from app.interview import chat
from app.models import InterviewSession, NovaPrompt

router = APIRouter(tags=["nova"])


class ContextIn(BaseModel):
    resume_id: int | None = None  # a saved resume; empty uses your profile and every project
    job_id: int | None = None
    job_description: str | None = None
    job_title: str | None = None
    company: str | None = None


class ChatUpdate(ContextIn):
    title: str | None = Field(default=None, max_length=200)
    change_context: bool = False  # True when resume or job fields are being changed


class MessageIn(BaseModel):
    content: str = Field(min_length=1, max_length=8000)


class PromptIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    tag: str = Field(min_length=1, max_length=40)
    body: str = Field(min_length=1, max_length=4000)


def _summary(row: InterviewSession) -> dict[str, Any]:
    last = row.messages[-1] if row.messages else None
    return {
        "id": row.id,
        "title": row.title,
        "job_id": row.job_id,
        "resume_id": row.resume_id,
        "created_at": row.created_at,
        "updated_at": row.updated_at or row.created_at,
        "preview": (last["content"][:120] if last else ""),
        "interviewing": row.interview_index is not None,
    }


def _legacy_messages(row: InterviewSession) -> list[dict[str, Any]]:
    """Interviews saved before Nova became a chat have questions and turns but no messages."""
    out: list[dict[str, Any]] = []
    at = row.created_at.isoformat()
    for i, q in enumerate(row.questions):
        out.append(
            {"role": "assistant", "content": q["question"], "kind": "question", "at": at, "question_index": i,
             "total": len(row.questions), "question_kind": q.get("kind"), "focus": q.get("focus", "")}
        )  # fmt: skip
        for t in (t for t in row.turns if t.get("question_index") == i):
            out.append(
                {"role": "user", "content": t["answer"], "kind": "answer", "at": t.get("at", at), "question_index": i}
            )
            scores = {
                k: t.get(k)
                for k in ("clarity", "evidence", "feedback", "stronger_answer", "follow_up", "references", "scored_by")
            }
            out.append(
                {
                    "role": "assistant",
                    "content": t.get("feedback", ""),
                    "kind": "feedback",
                    "at": t.get("at", at),
                    "scores": scores,
                }
            )
    return out


def _out(row: InterviewSession) -> dict[str, Any]:
    context = {k: v for k, v in row.context.items() if k not in ("resume_text", "resume")}
    messages = row.messages or _legacy_messages(row)
    return {**_summary(row), "messages": messages, "context": context, "interview": _interview(row)}


def _interview(row: InterviewSession) -> dict[str, Any] | None:
    if row.interview_index is None:
        return None
    return {"index": row.interview_index, "total": len(row.questions), "provider": row.provider}


async def _get(session, chat_id: int) -> InterviewSession:
    row = await session.get(InterviewSession, chat_id)
    if row is None:
        raise NotFound("Chat not found")
    return row


# ------------------------------------------------------------------------------------------------ chats
@router.get("/nova/chats")
async def list_chats(session: SessionDep, user: CurrentUser):
    rows = await session.scalars(select(InterviewSession).order_by(InterviewSession.id.desc()).limit(100))
    return sorted((_summary(r) for r in rows), key=lambda c: c["updated_at"], reverse=True)


@router.post("/nova/chats", status_code=201)
async def create_chat(body: ContextIn, session: SessionDep, user: CurrentUser):
    context = await chat.build_context(session, **body.model_dump())
    job = f" for {context['job_title']}" if context.get("job_title") else ""
    hello = chat.message(
        "assistant",
        f"Hi, I'm Nova. I've read your {context['resume_label'].lower()}"
        + (
            f" and the job{job}."
            if context.get("job_description")
            else ". Add a job description to get advice for a specific role."
        )
        + " Ask me anything about it, pick a saved prompt, or start a mock interview.",
        "hello",
    )
    row = InterviewSession(
        title=chat.title_for(context),
        resume_id=body.resume_id,
        job_id=body.job_id,
        context=context,
        questions=[],
        turns=[],
        messages=[hello],
    )
    session.add(row)
    await session.flush()
    await session.refresh(row)
    return _out(row)


@router.get("/nova/chats/{chat_id}")
async def get_chat(chat_id: int, session: SessionDep, user: CurrentUser):
    return _out(await _get(session, chat_id))


@router.patch("/nova/chats/{chat_id}")
async def update_chat(chat_id: int, body: ChatUpdate, session: SessionDep, user: CurrentUser):
    row = await _get(session, chat_id)
    if body.change_context:
        old_title = chat.title_for(row.context)
        context_in = body.model_dump(exclude={"title", "change_context"})
        row.context = await chat.build_context(session, **context_in)
        row.resume_id, row.job_id = body.resume_id, body.job_id
        if row.title in (old_title, "New chat"):
            row.title = chat.title_for(row.context)
        chat._append(
            row,
            chat.message(
                "assistant",
                f"Context updated: {row.context['resume_label']}"
                + (f", {chat.title_for(row.context)}." if row.context.get("job_title") else "."),
                "context",
            ),
        )
    if body.title is not None and body.title.strip():
        row.title = body.title.strip()
    row.updated_at = datetime.now(UTC)
    await session.flush()
    return _out(row)


@router.delete("/nova/chats/{chat_id}", status_code=204)
async def delete_chat(chat_id: int, session: SessionDep, user: CurrentUser):
    await session.delete(await _get(session, chat_id))


@router.post("/nova/chats/{chat_id}/messages")
async def send_message(chat_id: int, body: MessageIn, session: SessionDep, user: CurrentUser):
    row = await _get(session, chat_id)
    new = await chat.send(row, body.content)
    await session.flush()
    return {"messages": new, "chat": _out(row)}


@router.post("/nova/chats/{chat_id}/interview")
async def start_interview(chat_id: int, session: SessionDep, user: CurrentUser):
    row = await _get(session, chat_id)
    new = await chat.start_interview(row)
    await session.flush()
    return {"messages": new, "chat": _out(row)}


@router.post("/nova/chats/{chat_id}/interview/stop")
async def stop_interview(chat_id: int, session: SessionDep, user: CurrentUser):
    row = await _get(session, chat_id)
    new = chat.stop_interview(row)
    await session.flush()
    return {"messages": new, "chat": _out(row)}


# ------------------------------------------------------------------------------------------------ prompts
def _prompt(p: NovaPrompt) -> dict[str, Any]:
    return {"id": p.id, "title": p.title, "tag": p.tag, "body": p.body}


@router.get("/nova/prompts")
async def list_prompts(session: SessionDep, user: CurrentUser):
    rows = await session.scalars(select(NovaPrompt).order_by(NovaPrompt.tag, NovaPrompt.title))
    return [_prompt(p) for p in rows]


@router.post("/nova/prompts", status_code=201)
async def create_prompt(body: PromptIn, session: SessionDep, user: CurrentUser):
    row = NovaPrompt(title=body.title.strip(), tag=body.tag.strip(), body=body.body.strip())
    session.add(row)
    await session.flush()
    return _prompt(row)


@router.put("/nova/prompts/{prompt_id}")
async def update_prompt(prompt_id: int, body: PromptIn, session: SessionDep, user: CurrentUser):
    row = await session.get(NovaPrompt, prompt_id)
    if row is None:
        raise NotFound("Prompt not found")
    row.title, row.tag, row.body = body.title.strip(), body.tag.strip(), body.body.strip()
    await session.flush()
    return _prompt(row)


@router.delete("/nova/prompts/{prompt_id}", status_code=204)
async def delete_prompt(prompt_id: int, session: SessionDep, user: CurrentUser):
    row = await session.get(NovaPrompt, prompt_id)
    if row is None:
        raise NotFound("Prompt not found")
    await session.delete(row)
