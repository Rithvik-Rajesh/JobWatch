import pytest

from app.ats.scorer import score_resume
from app.ats.text import UnreadableResume, extract_text
from app.resume import storage
from app.resume.latex import render_pdf
from tests.factories import make_job

JD = """We are hiring a Backend Engineer to build distributed services. You will design REST APIs in Python and Go,
run them on Kubernetes and AWS, and own PostgreSQL schemas. Experience with Kafka is a plus. Build distributed
services that scale, write tests, and review code. Minimum of 2 years of experience building backend services."""

RESUME = (
    """Asha Rao | asha@example.com | +91 90000 00000
Summary
Backend engineer building distributed services and REST APIs in Python on AWS with PostgreSQL.
Experience
Software Engineering Intern, Acme. Built distributed services, wrote tests and reviewed code for backend services.
Education
B.Tech Computer Science
Skills
Python, PostgreSQL, AWS, Docker, Git
"""
    + "Delivered features end to end with care. " * 40
)


def test_score_reports_what_is_missing():
    report = score_resume(RESUME, JD, "Backend Engineer")
    skills = report.categories[0]
    assert {"Python", "PostgreSQL", "AWS"} <= set(skills.matched)
    assert {"Kubernetes", "Kafka"} <= set(skills.missing)
    assert 40 < report.score < 95
    assert report.required_years == 2
    assert all(c.passed for c in report.checks)
    assert any("Kubernetes" in s for s in report.suggestions)


def test_a_better_matching_resume_scores_higher():
    weak = "Chef with a passion for pastry. " * 40 + "chef@example.com"
    assert score_resume(RESUME, JD, "Backend Engineer").score > score_resume(weak, JD, "Backend Engineer").score + 30


def test_company_names_and_boilerplate_are_not_keywords():
    jd = JD + " Acme is an equal opportunity employer. Acme offers great benefits. Acme status Acme."
    keywords = score_resume(RESUME, jd, "Backend Engineer", "Acme").categories[1]
    terms = set(keywords.matched + keywords.missing)
    assert not terms & {"acme", "equal", "employer", "benefit", "statu", "status"}


def test_rejects_unreadable_files():
    with pytest.raises(UnreadableResume):
        extract_text("resume.docx", b"PK..")
    with pytest.raises(UnreadableResume):
        extract_text("resume.txt", b"too short")


async def test_score_endpoint_with_upload_and_stored_job(client, session):
    job = await make_job(session, title="Backend Engineer")
    job.description_text = JD
    await session.flush()
    r = await client.post(
        "/api/v1/ats/score",
        data={"job_id": str(job.id)},
        files={"resume_file": ("cv.txt", RESUME.encode(), "text/plain")},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["job"].startswith("Backend Engineer") and 0 <= body["score"] <= 100

    r = await client.post(
        "/api/v1/ats/score", data={"job_description": "short"}, files={"resume_file": ("cv.txt", RESUME.encode())}
    )
    assert r.status_code == 422


async def test_saved_resume_is_read_from_its_pdf(client, monkeypatch):
    import shutil

    if shutil.which("tectonic") is None:
        pytest.skip("Tectonic is not installed")
    objects = {}

    async def put(key, data):
        objects[key] = data

    async def get(key):
        return objects[key]

    monkeypatch.setattr(storage, "put_pdf", put)
    monkeypatch.setattr(storage, "get_pdf", get)
    content = {
        "name": "Asha Rao",
        "links": [{"text": "asha@example.com", "url": ""}, {"text": "+91 90000 00000", "url": ""}],
        "summary": "Backend engineer building distributed services and REST APIs in **Python** on AWS. " * 4,
        "skills": [{"label": "Skills", "items": "Python, PostgreSQL, AWS"}],
    }
    saved = (await client.post("/api/v1/resumes", json={"label": "Backend", "content": content})).json()
    r = await client.post("/api/v1/ats/score", data={"resume_id": str(saved["id"]), "job_description": JD})
    assert r.status_code == 200, r.text
    assert "Python" in r.json()["categories"][0]["matched"]
    assert render_pdf  # rendered for real above
