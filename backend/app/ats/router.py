"""ATS match: score a saved or uploaded resume against a stored job or pasted description."""

from dataclasses import asdict
from typing import Annotated, Any

from fastapi import APIRouter, File, Form, UploadFile

from app.ats.scan import scan_pdf
from app.ats.scorer import score_resume
from app.ats.text import UnreadableResume, extract_text
from app.core.auth import CurrentUser
from app.core.db import SessionDep
from app.core.errors import NotFound, ValidationFailed
from app.models import Company, Job
from app.resume import service as resumes

router = APIRouter(tags=["ats"])


async def _resume(session, resume_id: int | None, resume_file: UploadFile | None) -> tuple[str, bytes]:
    if resume_file is not None:
        return resume_file.filename or "resume", await resume_file.read()
    if resume_id is not None:
        label, data = await resumes.resume_pdf(session, resume_id)
        return f"{label}.pdf", data
    raise ValidationFailed("Choose a saved resume or upload one")


@router.post("/ats/scan")
async def recruiter_scan(
    session: SessionDep,
    user: CurrentUser,
    resume_id: Annotated[int | None, Form()] = None,
    resume_file: Annotated[UploadFile | None, File()] = None,
) -> dict[str, Any]:
    """Predicted first-scan attention per line of the PDF, for a heatmap, with layout advice."""
    filename, data = await _resume(session, resume_id, resume_file)
    if not (filename.lower().endswith(".pdf") or data.startswith(b"%PDF")):
        raise ValidationFailed("The recruiter scan needs a PDF, because it looks at the layout")
    try:
        return asdict(scan_pdf(data))
    except UnreadableResume as e:
        raise ValidationFailed(str(e)) from e


@router.post("/ats/score")
async def score(
    session: SessionDep,
    user: CurrentUser,
    resume_id: Annotated[int | None, Form()] = None,
    resume_file: Annotated[UploadFile | None, File()] = None,
    job_id: Annotated[int | None, Form()] = None,
    job_description: Annotated[str | None, Form()] = None,
    job_title: Annotated[str | None, Form()] = None,
) -> dict[str, Any]:
    filename, data = await _resume(session, resume_id, resume_file)
    try:
        text = extract_text(filename, data)
    except UnreadableResume as e:
        raise ValidationFailed(str(e)) from e

    job_label = company_name = None
    if job_id is not None:
        job = await session.get(Job, job_id)
        if job is None:
            raise NotFound("Job not found")
        if not (job.description_text or "").strip():
            raise ValidationFailed("This job has no stored description yet. Paste the description instead.")
        company = await session.get(Company, job.company_id)
        job_description, job_title = job.description_text, job.title
        company_name = company.name if company else None
        job_label = f"{job.title} · {company_name or ''}".strip(" ·")
    if not job_description or len(job_description.split()) < 20:
        raise ValidationFailed("Pick a job or paste a job description of at least 20 words")

    report = score_resume(text, job_description, job_title, company_name)
    return {**asdict(report), "job": job_label or job_title, "resume_text": text[:20_000]}
