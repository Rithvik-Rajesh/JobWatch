import shutil

import pytest

from app.ats.scan import scan_pdf
from app.ats.text import UnreadableResume
from app.resume.latex import compile_pdf, render_tex
from app.resume.schemas import Experience, Link, Project, ResumeContent

needs_tectonic = pytest.mark.skipif(shutil.which("tectonic") is None, reason="Tectonic is not installed")

DENSE = " ".join(["Engineer who builds reliable backend services and data pipelines for large teams."] * 6)


def resume(summary: str) -> ResumeContent:
    filler = ["Maintained internal tooling and documentation for the platform team"] * 3
    return ResumeContent(
        name="Asha Rao",
        links=[Link(text="asha@example.com")],
        summary=summary,
        experience=[
            Experience(role="Backend Intern", organization="Acme", dates="2026", bullets=filler),
            Experience(role="Data Intern", organization="Beta", dates="2025", bullets=filler),
        ],
        projects=[
            *(Project(name=f"Project {i}", tech="Go", bullets=filler, include=True) for i in range(3)),
            Project(name="Cost work", tech="Go", bullets=[*filler, "Cut costs by 40% for 3 teams"], include=True),
        ],
    )


@needs_tectonic
async def test_flags_a_dense_summary_and_a_buried_result():
    report = scan_pdf(await compile_pdf(render_tex(resume(DENSE))))
    titles = {f.title for f in report.flags}
    assert "The summary is dense" in titles
    assert any("may be missed" in t for t in titles)
    buried = next(f for f in report.flags if "may be missed" in f.title)
    assert any("40%" in report.lines[i].text for i in buried.lines)
    assert 0 < report.seconds <= 7.4 and report.lines[0].kind == "name" and report.lines[0].heat == 1.0


@needs_tectonic
async def test_short_summary_is_not_flagged_and_titles_are_seen():
    report = scan_pdf(await compile_pdf(render_tex(resume("Backend engineer shipping Go and Python services."))))
    titles = {f.title for f in report.flags}
    assert "The summary is dense" not in titles
    kinds = {line.kind for line in report.lines if line.seen}
    assert {"name", "heading", "title"} <= kinds


def test_rejects_non_pdf():
    with pytest.raises(UnreadableResume):
        scan_pdf(b"not a pdf at all")


async def test_scan_endpoint_needs_a_pdf(client):
    r = await client.post("/api/v1/ats/scan", files={"resume_file": ("cv.txt", b"plain text resume", "text/plain")})
    assert r.status_code == 422 and "PDF" in r.json()["error"]["message"]
