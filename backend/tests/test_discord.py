import json
from urllib.parse import parse_qs, urlparse

import httpx
import pytest

from app.core.config import get_settings
from app.integrations import discord
from app.models import Integration

WEBHOOK_URL = "https://discord.com/api/webhooks/111/secret-token"


@pytest.fixture
def discord_app(monkeypatch):
    """Discord configured, with all Discord HTTP calls answered by a fake server that records them."""
    settings = get_settings()
    monkeypatch.setattr(settings, "discord_client_id", "client-1")
    monkeypatch.setattr(settings, "discord_client_secret", type(settings.discord_client_secret)("shh"))
    monkeypatch.setattr(settings, "public_url", "http://localhost:5173")
    calls: list[httpx.Request] = []
    replies: dict[str, httpx.Response] = {}

    def server(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if request.url.path.endswith("/oauth2/token"):
            return replies.get("token") or httpx.Response(
                200,
                json={
                    "access_token": "x",
                    "webhook": {
                        "id": "111",
                        "name": "JobWatch",
                        "guild_id": "9",
                        "channel_id": "42",
                        "url": WEBHOOK_URL,
                    },
                },
            )
        return replies.get("webhook") or httpx.Response(204)

    monkeypatch.setattr(discord, "transport", httpx.MockTransport(server))
    return calls, replies


async def _connect(client) -> httpx.Response:
    r = await client.get("/api/v1/integrations/discord/connect")
    assert r.status_code == 303
    state = parse_qs(urlparse(r.headers["location"]).query)["state"][0]
    return await client.get("/api/v1/integrations/discord/callback", params={"code": "abc", "state": state})


async def test_connect_redirects_to_discord_with_webhook_scope(client, discord_app):
    r = await client.get("/api/v1/integrations/discord/connect")
    assert r.status_code == 303
    url = urlparse(r.headers["location"])
    q = parse_qs(url.query)
    assert url.netloc == "discord.com"
    assert q["scope"] == ["webhook.incoming"]
    assert q["redirect_uri"] == ["http://localhost:5173/api/v1/integrations/discord/callback"]
    assert "jobwatch_discord_state" in r.headers["set-cookie"]


async def test_connect_needs_discord_configured(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "discord_client_id", "")
    r = await client.get("/api/v1/integrations/discord/connect")
    assert r.status_code >= 400
    status = (await client.get("/api/v1/integrations/discord")).json()
    assert not status["configured"] and not status["connected"]


async def test_callback_rejects_wrong_state(client, discord_app):
    await client.get("/api/v1/integrations/discord/connect")
    r = await client.get("/api/v1/integrations/discord/callback", params={"code": "abc", "state": "forged"})
    assert r.headers["location"].endswith("/settings?discord=invalid")
    assert not (await client.get("/api/v1/integrations/discord")).json()["connected"]


async def test_callback_when_user_cancels(client, discord_app):
    r = await client.get("/api/v1/integrations/discord/callback", params={"error": "access_denied"})
    assert r.headers["location"].endswith("/settings?discord=cancelled")


async def test_full_flow_stores_webhook_encrypted_and_posts(client, session, discord_app):
    calls, _ = discord_app
    r = await _connect(client)
    assert r.headers["location"] == "http://localhost:5173/settings?discord=connected"

    token_call = calls[0]
    assert parse_qs(token_call.content.decode())["code"] == ["abc"]

    row = await session.get(Integration, "discord")
    assert row is not None and WEBHOOK_URL not in row.secret  # encrypted at rest
    status = (await client.get("/api/v1/integrations/discord")).json()
    assert status["connected"] and status["webhook_name"] == "JobWatch"
    assert status["channel_url"] == "https://discord.com/channels/9/42"

    r = await client.post("/api/v1/integrations/discord/test")
    assert r.status_code == 200, r.text
    posted = calls[-1]
    assert str(posted.url) == WEBHOOK_URL
    assert json.loads(posted.content)["allowed_mentions"] == {"parse": []}

    assert (await client.delete("/api/v1/integrations/discord")).status_code == 204
    assert calls[-1].method == "DELETE"
    assert not (await client.get("/api/v1/integrations/discord")).json()["connected"]


async def test_deleted_webhook_is_reported(client, discord_app):
    _, replies = discord_app
    await _connect(client)
    replies["webhook"] = httpx.Response(404, json={"message": "Unknown Webhook"})
    r = await client.post("/api/v1/integrations/discord/test")
    assert r.status_code >= 400
    assert "Connect again" in r.json()["error"]["message"]


def test_messages_batch_ten_jobs_and_summarise_the_rest():
    jobs = [{"title": f"Job {i}", "company": "Acme", "location": "Bengaluru", "url": "https://x/j"} for i in range(55)]
    messages = discord.build_messages(jobs, "schedule", "http://localhost:5173")
    assert messages[0]["content"] == "**55 new jobs** from the scheduled fetch"
    assert [len(m.get("embeds", [])) for m in messages] == [10, 10, 10, 10, 10, 0]
    assert "5 more" in messages[-1]["content"]
    assert messages[0]["embeds"][0] == {
        "title": "Job 0",
        "description": "Acme · Bengaluru",
        "color": discord.COLOR,
        "url": "https://x/j",
    }


def test_single_job_message_and_unsafe_links_dropped():
    jobs = [{"title": "SDE", "company": "Acme", "location": None, "url": "javascript:alert(1)"}]
    (message,) = discord.build_messages(jobs, "manual", "http://app")
    assert message["content"] == "**1 new job** from the fetch"
    assert "url" not in message["embeds"][0]


async def test_fetch_end_sends_new_jobs_and_never_fails_the_fetch(monkeypatch):
    from app.sites import fetch_all

    seen = []

    async def fake_notify(job_ids, trigger):
        seen.append((job_ids, trigger))
        raise RuntimeError("discord down")

    monkeypatch.setattr(discord, "notify_new_jobs", fake_notify)
    fetch_all._state = fetch_all._fresh_state()
    fetch_all._record_progress("Acme", {"stage": "stored", "job_id": 7, "title": "SDE", "scope": "in_scope"})
    await fetch_all._notify("schedule")  # must not raise
    assert seen == [([7], "schedule")]


async def test_redirect_follows_the_address_in_use(client, discord_app, monkeypatch):
    monkeypatch.setattr(get_settings(), "public_url", "")
    expected = "http://testserver/api/v1/integrations/discord/callback"
    assert (await client.get("/api/v1/integrations/discord")).json()["redirect_uri"] == expected
    r = await client.get("/api/v1/integrations/discord/connect")
    assert parse_qs(urlparse(r.headers["location"]).query)["redirect_uri"] == [expected]
    r = await _connect(client)
    assert r.headers["location"] == "http://testserver/settings?discord=connected"
    calls, _ = discord_app
    token_call = next(c for c in calls if c.url.path.endswith("/oauth2/token"))
    assert parse_qs(token_call.content.decode())["redirect_uri"] == [expected]  # must match the authorize step
