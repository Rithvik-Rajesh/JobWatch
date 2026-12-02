"""Endpoints for the JobWatch browser extension (see /extension). They accept the capture bearer token."""

import re
from typing import Any

from fastapi import APIRouter

from app.core.auth import CaptureClient, CurrentUser
from app.core.config import get_settings
from app.core.db import SessionDep
from app.resume import service as resumes

router = APIRouter(tags=["extension"])
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
PHONE = re.compile(r"\+?\d[\d\s().-]{7,}\d")


@router.get("/extension/status")
async def status(user: CurrentUser) -> dict[str, Any]:
    """For the Settings page: whether a capture token is configured (its value is never shown)."""
    return {"token_configured": bool(get_settings().capture_token.get_secret_value())}


@router.get("/extension/ping")
async def ping(client: CaptureClient) -> dict[str, Any]:
    return {"ok": True}


def _link(links: list[dict[str, str]], *hosts: str) -> str:
    for link in links:
        target = f"{link.get('url', '')} {link.get('text', '')}".lower()
        if any(h in target for h in hosts):
            url = link.get("url") or link.get("text", "")
            return url if url.startswith("http") else f"https://{url.removeprefix('//')}"
    return ""


@router.get("/extension/profile")
async def profile(session: SessionDep, client: CaptureClient) -> dict[str, Any]:
    """Contact details and education from your resume profile, for filling application forms."""
    library = await resumes.get_library(session)
    links = [link.model_dump() for link in library.links]
    texts = " ".join(f"{link['text']} {link['url']}" for link in links)
    email = EMAIL.search(texts)
    phone = next((PHONE.search(link["text"]) for link in links if PHONE.search(link["text"])), None)
    parts = library.name.split()
    known = ("linkedin.com", "github.com", "mailto:")
    other = [
        link["url"] or link["text"]
        for link in links
        if not any(k in f"{link['url']} {link['text']}".lower() for k in known)
        and not PHONE.fullmatch(link["text"].strip())
        and not EMAIL.fullmatch(link["text"].strip())
    ]
    education = [e for e in library.education if e.include]
    return {
        "name": library.name,
        "first_name": parts[0] if parts else "",
        "last_name": " ".join(parts[1:]),
        "email": email.group() if email else "",
        "phone": phone.group().strip() if phone else "",
        "linkedin": _link(links, "linkedin.com"),
        "github": _link(links, "github.com"),
        "website": other[0] if other else "",
        "education": [
            {"school": e.school, "degree": e.degree.replace("**", ""), "dates": e.dates, "location": e.location}
            for e in education
        ],
        "summary": library.summary.replace("**", ""),
    }
