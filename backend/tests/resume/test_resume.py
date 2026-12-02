# ruff: noqa: RUF001 (typographic dashes and quotes are the point here)
import shutil

import pytest

from app.resume import service, storage
from app.resume.latex import compile_pdf, render_tex, rich
from app.resume.schemas import Experience, Link, Project, ResumeContent, SectionSetting

API = "/api/v1"


def content(**kw) -> ResumeContent:
    base = dict(
        name="Asha Rao",
        links=[Link(text="+91 90000 00000"), Link(text="asha@example.com", url="mailto:asha@example.com")],
        summary="Engineer with **distributed systems** experience at 100% uptime.",
        experience=[Experience(role="Intern", organization="Acme & Co", dates="2026", bullets=["Built **APIs**", ""])],
        projects=[
            Project(name="Shown", tech="Go", bullets=["Fast"], include=True),
            Project(name="Hidden", tech="Rust", bullets=["Secret"]),
        ],
        awards=["CodeChef 3★"],
    )
    return ResumeContent(**(base | kw))


def test_text_is_escaped_and_bold_markup_works():
    assert rich("C# & 50% {x} $5 \\cmd") == r"C\# \& 50\% \{x\} \$5 \textbackslash{}cmd"
    assert rich("2023 – 2027, 20–45 points") == "2023 -- 2027, 20--45 points"
    assert rich("Strong in **Python** and _ML_") == r"Strong in \textbf{Python} and \_ML\_"


def test_template_prints_only_included_items():
    tex = render_tex(content())
    assert r"\textbf{distributed systems}" in tex and r"100\% uptime" in tex
    assert r"\project{Shown}{Go}" in tex and "Hidden" not in tex
    assert r"\href{mailto:asha@example.com}{asha@example.com}" in tex and "+91 90000 00000" in tex
    assert r"Acme \& Co" in tex and r"3$\star$" in tex
    assert tex.count(r"\item Built") == 1  # empty bullets are dropped


def test_sections_follow_the_chosen_order_and_can_be_hidden():
    sections = [SectionSetting(key="projects"), SectionSetting(key="summary", visible=False)]
    c = content(sections=sections)
    assert [s.key for s in c.sections][:3] == ["projects", "summary", "education"]  # missing ones are appended
    tex = render_tex(c)
    assert r"\section{Projects}" in tex and r"\section{Summary}" not in tex
    assert tex.index(r"\section{Projects}") < tex.index(r"\section{Experience}")


def test_old_content_without_sections_gets_the_default_order():
    c = ResumeContent.model_validate(
        {"name": "A", "sections": [{"key": "skills"}, {"key": "skills", "visible": False}]}
    )
    assert [s.key for s in c.sections] == ["skills", "summary", "education", "experience", "projects", "awards"]
    assert c.sections[0].visible


def test_empty_sections_are_left_out():
    tex = render_tex(ResumeContent(name="A"))
    assert r"\section{" not in tex


@pytest.mark.skipif(shutil.which("tectonic") is None, reason="Tectonic is not installed")
async def test_compiles_to_pdf():
    pdf = await compile_pdf(render_tex(content()))
    assert pdf.startswith(b"%PDF")


@pytest.fixture
def fake_backend(monkeypatch):
    objects: dict[str, bytes] = {}

    async def put(key, data):
        objects[key] = data

    async def get(key):
        return objects[key]

    async def delete(key):
        objects.pop(key, None)

    async def render(c):
        return f"%PDF {c.name}".encode()

    monkeypatch.setattr(storage, "put_pdf", put)
    monkeypatch.setattr(storage, "get_pdf", get)
    monkeypatch.setattr(storage, "delete_pdf", delete)
    monkeypatch.setattr(service, "render_pdf", render)
    return objects


async def test_library_round_trip(client):
    assert (await client.get(f"{API}/resume/library")).json()["projects"] == []
    body = content().model_dump(mode="json")
    assert (await client.put(f"{API}/resume/library", json=body)).status_code == 200
    saved = (await client.get(f"{API}/resume/library")).json()
    assert [p["name"] for p in saved["projects"]] == ["Shown", "Hidden"]


async def test_save_rename_download_and_archive(client, fake_backend):
    body = {"label": "Backend roles", "content": content().model_dump(mode="json")}
    created = (await client.post(f"{API}/resumes", json=body)).json()
    assert created["has_pdf"] and list(fake_backend) == [f"resumes/{created['id']}-backend-roles.pdf"]
    assert (await client.post(f"{API}/resumes", json=body)).status_code == 409

    body = {"label": "ML roles", "content": content(name="Asha R").model_dump(mode="json")}
    updated = (await client.put(f"{API}/resumes/{created['id']}", json=body)).json()
    assert updated["content"]["name"] == "Asha R" and list(fake_backend) == [f"resumes/{created['id']}-ml-roles.pdf"]

    pdf = await client.get(f"{API}/resumes/{created['id']}/pdf")
    assert pdf.content == b"%PDF Asha R" and "attachment" in pdf.headers["content-disposition"]
    assert [r["label"] for r in (await client.get(f"{API}/resumes")).json()] == ["ML roles"]

    assert (await client.delete(f"{API}/resumes/{created['id']}")).status_code == 204
    assert (await client.get(f"{API}/resumes")).json() == []
