"""Resume builder: the project library, live preview, and named resumes stored as PDFs in S3."""

from urllib.parse import quote

from fastapi import APIRouter, Response

from app.core.auth import CurrentUser
from app.core.db import SessionDep
from app.core.errors import ValidationFailed
from app.resume import service
from app.resume.latex import RenderError, render_pdf, render_tex
from app.resume.schemas import ResumeContent, ResumeIn, ResumeOut, ResumeSummary

router = APIRouter(tags=["resume"])


def _pdf(data: bytes, filename: str, *, download: bool) -> Response:
    disposition = "attachment" if download else "inline"
    return Response(
        data,
        media_type="application/pdf",
        headers={"Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(filename)}.pdf"},
    )


async def _rendered(coro):
    try:
        return await coro
    except RenderError as e:
        raise ValidationFailed(str(e)) from e


@router.get("/resume/library", response_model=ResumeContent)
async def get_library(session: SessionDep, user: CurrentUser):
    return await service.get_library(session)


@router.put("/resume/library", response_model=ResumeContent)
async def put_library(body: ResumeContent, session: SessionDep, user: CurrentUser):
    return await service.put_library(session, body)


@router.post("/resume/preview")
async def preview(body: ResumeContent, user: CurrentUser):
    return _pdf(await _rendered(render_pdf(body)), body.name or "resume", download=False)


@router.post("/resume/tex")
async def tex(body: ResumeContent, user: CurrentUser):
    return Response(render_tex(body), media_type="text/plain; charset=utf-8")


@router.get("/resumes", response_model=list[ResumeSummary])
async def list_resumes(session: SessionDep, user: CurrentUser):
    return await service.list_resumes(session)


@router.post("/resumes", response_model=ResumeOut, status_code=201)
async def create_resume(body: ResumeIn, session: SessionDep, user: CurrentUser):
    return await _rendered(service.create_resume(session, body))


@router.get("/resumes/{resume_id}", response_model=ResumeOut)
async def get_resume(resume_id: int, session: SessionDep, user: CurrentUser):
    return await service.get_resume(session, resume_id)


@router.put("/resumes/{resume_id}", response_model=ResumeOut)
async def update_resume(resume_id: int, body: ResumeIn, session: SessionDep, user: CurrentUser):
    return await _rendered(service.update_resume(session, resume_id, body))


@router.delete("/resumes/{resume_id}", status_code=204)
async def archive_resume(resume_id: int, session: SessionDep, user: CurrentUser):
    await service.archive_resume(session, resume_id)


@router.get("/resumes/{resume_id}/pdf")
async def download(resume_id: int, session: SessionDep, user: CurrentUser, inline: bool = False):
    label, data = await service.resume_pdf(session, resume_id)
    return _pdf(data, label, download=not inline)
