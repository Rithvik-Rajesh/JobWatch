"""ATS match: score a saved or uploaded resume against a stored job or pasted description."""

from dataclasses import asdict
from typing import Annotated, Any

from fastapi import APIRouter, File, Form, UploadFile

from app.ats.scorer import score_resume
from app.ats.text import UnreadableResume, extract_text
from app.core.auth import CurrentUser
from app.core.db import SessionDep
from app.core.errors import NotFound, ValidationFailed
from app.models import Company, Job
from app.resume import service as resumes

router = APIRouter(tags=["ats"])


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
    if resume_file is not None:
        filename, data = resume_file.filename or "resume", await resume_file.read()
    elif resume_id is not None:
        filename, data = await resumes.resume_pdf(session, resume_id)
        filename += ".pdf"
    else:
        raise ValidationFailed("Choose a saved resume or upload one")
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
