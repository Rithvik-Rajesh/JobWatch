# ruff: noqa: RUF001 (project names use typographic dashes)
import pytest

from app.interview import coach, llm
from app.interview.coach import Feedback, QuestionSet, fallback_questions, heuristic_scores, references
from app.resume.schemas import Experience, Project, ResumeContent, SkillRow
from tests.factories import make_job

JD = """Backend Engineer at Acme. Build REST APIs in Python and Go, run services on Kubernetes and AWS, design
PostgreSQL schemas, and work with product teams to ship reliable distributed systems. Experience with Redis helps."""

RESUME = ResumeContent(
    name="Asha",
    skills=[SkillRow(label="Languages", items="Python, Go, PostgreSQL, Redis")],
    experience=[
        Experience(role="Intern", organization="Beta Labs", bullets=["Cut API latency by **40%** with Redis caching"])
    ],
    projects=[
        Project(
            name="Evalify – Exam Platform",
            tech="Next.js, PostgreSQL",
            bullets=["Served **1,800** concurrent users"],
            include=True,
        ),
        Project(name="KV Store", tech="Go", bullets=["Key-value store in Go"], include=True),
    ],
)


def test_fallback_questions_use_projects_and_shared_skills():
    questions = fallback_questions(RESUME, JD, "Backend Engineer", "Acme")
    kinds = [q.kind for q in questions]
    assert kinds.count("project") == 2 and "technical" in kinds and "behavioral" in kinds and kinds[-1] == "role"
    assert "Evalify – Exam Platform" in questions[0].question
    assert {q.focus for q in questions if q.kind == "technical"} <= {"Python", "Go", "PostgreSQL", "Redis"}


def test_invented_projects_are_replaced():
    invented = coach.Question(
        question="Tell me about Project Phoenix and its firmware.", kind="project", focus="Project Phoenix"
    )
    real = coach.Question(question="How did you scale Evalify for exams?", kind="project", focus="Evalify")
    out = coach.grounded([invented, real], RESUME, JD, "Backend Engineer", "Acme")
    assert "Phoenix" not in " ".join(q.question for q in out)
    assert real in out and len(out) == 2

    no_projects = RESUME.model_copy(update={"projects": []})
    out = coach.grounded([invented], no_projects, JD, "Backend Engineer", "Acme")
    assert out and all("Phoenix" not in q.question for q in out)


def test_references_find_projects_skills_and_resume_numbers():
    answer = "In Evalify I used PostgreSQL and Redis to handle 1,800 concurrent users, and latency fell 40%."
    found = references(answer, RESUME)
    assert found["projects"] == ["Evalify – Exam Platform"]
    assert {"PostgreSQL", "Redis"} <= set(found["skills"])
    assert {"1,800", "40%"} <= set(found["numbers"])


def test_heuristics_reward_specific_structured_answers():
    vague = "I am a hard worker and I like coding a lot."
    strong = (
        "When exam traffic peaked, our platform slowed down. I built a Redis cache in front of PostgreSQL in Evalify "
        "and load-tested it. As a result it held 1,800 concurrent users. I also added alerts so we knew early."
    )
    weak_scores = heuristic_scores(vague, references(vague, RESUME))
    strong_scores = heuristic_scores(strong, references(strong, RESUME))
    assert strong_scores[0] > weak_scores[0] and strong_scores[1] >= 4 and weak_scores[1] == 1


@pytest.fixture
def model(monkeypatch):
    calls = []

    async def fake(system, user, schema, **kw):
        calls.append(schema)
        if schema is QuestionSet:
            return QuestionSet(
                questions=[
                    {"question": "Tell me about Evalify and its scaling.", "kind": "project", "focus": "Evalify"}
                ]
                * 6
            ), "fake"
        return Feedback(
            clarity=4,
            evidence=5,
            feedback="Good use of numbers.",
            stronger_answer="Start with the result.",
            follow_up="How did you test it?",
        ), "fake"

    monkeypatch.setattr(coach, "chat_json", fake)
    return calls


async def test_chat_with_interview_mode(client, session, model, monkeypatch):
    from app.interview import chat

    replies = []

    async def fake_chat(system, messages, **kw):
        replies.append((system, messages))
        return "Lead with Evalify.", "fake-chat"

    monkeypatch.setattr(chat, "chat_text", fake_chat)
    await client.put("/api/v1/resume/library", json=RESUME.model_dump(mode="json"))
    job = await make_job(session, title="Backend Engineer")
    job.description_text = JD
    await session.flush()

    created = await client.post("/api/v1/nova/chats", json={"job_id": job.id})
    assert created.status_code == 201, created.text
    c = created.json()
    assert c["context"]["resume_label"] == "Profile and all projects" and c["messages"][0]["kind"] == "hello"

    r = (
        await client.post(
            f"/api/v1/nova/chats/{c['id']}/messages", json={"content": "Which project should I lead with?"}
        )
    ).json()
    assert [m["role"] for m in r["messages"]] == ["user", "assistant"] and r["messages"][1][
        "content"
    ] == "Lead with Evalify."
    system, history = replies[-1]
    assert "Evalify" in system and "Backend Engineer" in system and history[-1]["content"].startswith("Which project")

    r = (await client.post(f"/api/v1/nova/chats/{c['id']}/messages", json={"content": "/interview"})).json()
    assert (
        r["chat"]["interview"] == {"index": 0, "total": 6, "provider": "fake"}
        and r["messages"][-1]["kind"] == "question"
    )

    r = (
        await client.post(
            f"/api/v1/nova/chats/{c['id']}/messages", json={"content": "In Evalify I used Redis for 1,800 users."}
        )
    ).json()
    kinds = [m["kind"] for m in r["messages"]]
    assert kinds == ["answer", "feedback", "question"]
    feedback = r["messages"][1]["scores"]
    assert feedback["follow_up"] == "How did you test it?" and feedback["references"]["projects"] == [
        "Evalify – Exam Platform"
    ]
    assert r["chat"]["interview"]["index"] == 1

    r = (await client.post(f"/api/v1/nova/chats/{c['id']}/interview/stop")).json()
    assert (
        r["chat"]["interview"] is None
        and r["messages"][0]["kind"] == "summary"
        and "over 1 answer." in r["messages"][0]["content"]
    )

    listed = (await client.get("/api/v1/nova/chats")).json()
    assert listed[0]["id"] == c["id"] and listed[0]["title"].startswith("Backend Engineer")
    assert len((await client.get(f"/api/v1/nova/chats/{c['id']}")).json()["messages"]) == 9


async def test_without_the_model(client):
    await client.put("/api/v1/resume/library", json=RESUME.model_dump(mode="json"))
    c = (await client.post("/api/v1/nova/chats", json={"job_description": JD, "job_title": "Backend Engineer"})).json()
    r = (await client.post(f"/api/v1/nova/chats/{c['id']}/messages", json={"content": "Hello"})).json()
    assert r["messages"][1]["kind"] == "error" and "ollama serve" in r["messages"][1]["content"]
    r = (await client.post(f"/api/v1/nova/chats/{c['id']}/interview")).json()
    assert r["chat"]["interview"]["provider"] == "templates"
    r = (await client.post(f"/api/v1/nova/chats/{c['id']}/messages", json={"content": "I don't know."})).json()
    assert r["messages"][1]["scores"]["scored_by"].startswith("heuristics")


async def test_interview_needs_a_job_description(client):
    c = (await client.post("/api/v1/nova/chats", json={})).json()
    assert c["title"] == "New chat"
    r = await client.post(f"/api/v1/nova/chats/{c['id']}/interview")
    assert r.status_code == 422


async def test_change_context_and_rename(client):
    c = (await client.post("/api/v1/nova/chats", json={})).json()
    r = await client.patch(
        f"/api/v1/nova/chats/{c['id']}",
        json={"change_context": True, "job_description": JD, "job_title": "SRE", "company": "Acme"},
    )
    assert r.json()["title"] == "SRE · Acme" and r.json()["messages"][-1]["kind"] == "context"
    r = await client.patch(f"/api/v1/nova/chats/{c['id']}", json={"title": "Acme prep"})
    assert r.json()["title"] == "Acme prep"
    assert (await client.delete(f"/api/v1/nova/chats/{c['id']}")).status_code == 204


async def test_prompts_crud(client):
    defaults = (await client.get("/api/v1/nova/prompts")).json()
    assert {"Interview", "Resume", "Outreach"} <= {p["tag"] for p in defaults}
    made = (
        await client.post(
            "/api/v1/nova/prompts",
            json={"title": "Salary", "tag": "Offer", "body": "How should I negotiate at {company}?"},
        )
    ).json()
    edited = (await client.put(f"/api/v1/nova/prompts/{made['id']}", json={**made, "tag": "Negotiation"})).json()
    assert edited["tag"] == "Negotiation"
    assert (await client.delete(f"/api/v1/nova/prompts/{made['id']}")).status_code == 204


def test_model_is_off_in_tests():
    assert llm.provider() in {"ollama", "gemini", "disabled", "auto"}
