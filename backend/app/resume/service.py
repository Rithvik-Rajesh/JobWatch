"""Resume library (the master copy) and named resumes, each stored as data plus a rendered PDF."""

from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import Conflict, NotFound
from app.models import AppSetting, ResumeVersion
from app.resume import storage
from app.resume.latex import render_pdf
from app.resume.schemas import ResumeContent, ResumeIn, ResumeOut, ResumeSummary

LIBRARY_KEY = "resume_library"  # kept out of the settings registry: it is personal content, not a preference


async def get_library(session: AsyncSession) -> ResumeContent:
    value = await session.scalar(select(AppSetting.value).where(AppSetting.key == LIBRARY_KEY))
    return ResumeContent.model_validate(value or {})


async def put_library(session: AsyncSession, content: ResumeContent) -> ResumeContent:
    stmt = insert(AppSetting).values(key=LIBRARY_KEY, value=content.model_dump(mode="json"))
    await session.execute(
        stmt.on_conflict_do_update(index_elements=[AppSetting.key], set_={"value": stmt.excluded.value})
    )
    return content


def _summary(row: ResumeVersion) -> ResumeSummary:
    return ResumeSummary(
        id=row.id, label=row.label, created_at=row.created_at, updated_at=row.updated_at, has_pdf=bool(row.storage_key)
    )


def _out(row: ResumeVersion) -> ResumeOut:
    return ResumeOut(**_summary(row).model_dump(), content=ResumeContent.model_validate(row.content or {}))


async def list_resumes(session: AsyncSession) -> list[ResumeSummary]:
    rows = await session.scalars(
        select(ResumeVersion)
        .where(ResumeVersion.archived_at.is_(None), ResumeVersion.content.is_not(None))
        .order_by(func.coalesce(ResumeVersion.updated_at, ResumeVersion.created_at).desc())
    )
    return [_summary(r) for r in rows]


async def _get(session: AsyncSession, resume_id: int) -> ResumeVersion:
    row = await session.get(ResumeVersion, resume_id)
    if row is None or row.archived_at is not None or row.content is None:
        raise NotFound("Resume not found")
    return row


async def get_resume(session: AsyncSession, resume_id: int) -> ResumeOut:
    return _out(await _get(session, resume_id))


async def _label_taken(session: AsyncSession, label: str, except_id: int | None = None) -> bool:
    query = select(ResumeVersion.id).where(func.lower(ResumeVersion.label) == label.lower())
    if except_id is not None:
        query = query.where(ResumeVersion.id != except_id)
    return await session.scalar(query) is not None


async def _render_and_store(row: ResumeVersion, content: ResumeContent) -> None:
    pdf = await render_pdf(content)  # render first: a document that does not compile is never saved
    key = storage.object_key(row.id, row.label)
    await storage.put_pdf(key, pdf)
    if row.storage_key and row.storage_key != key:
        await storage.delete_pdf(row.storage_key)  # renamed: drop the old object
    row.storage_key = key


async def create_resume(session: AsyncSession, body: ResumeIn) -> ResumeOut:
    label = body.label.strip()
    if await _label_taken(session, label):
        raise Conflict(f"A resume named '{label}' already exists")
    row = ResumeVersion(label=label, content=body.content.model_dump(mode="json"))
    session.add(row)
    await session.flush()
    await _render_and_store(row, body.content)
    await session.flush()
    await session.refresh(row)
    return _out(row)


async def update_resume(session: AsyncSession, resume_id: int, body: ResumeIn) -> ResumeOut:
    row = await _get(session, resume_id)
    label = body.label.strip()
    if await _label_taken(session, label, except_id=row.id):
        raise Conflict(f"A resume named '{label}' already exists")
    row.label, row.content, row.updated_at = label, body.content.model_dump(mode="json"), datetime.now(UTC)
    await _render_and_store(row, body.content)
    await session.flush()
    await session.refresh(row)
    return _out(row)


async def archive_resume(session: AsyncSession, resume_id: int) -> None:
    row = await _get(session, resume_id)
    row.archived_at = datetime.now(UTC)  # the PDF stays in storage, so this can be undone
    await session.flush()


async def resume_pdf(session: AsyncSession, resume_id: int) -> tuple[str, bytes]:
    row = await _get(session, resume_id)
    if not row.storage_key:
        raise NotFound("This resume has no rendered PDF yet")
    return row.label, await storage.get_pdf(row.storage_key)
