"""Discord notifications through an OAuth2 incoming webhook (scope `webhook.incoming`).

Discord's own consent screen asks the user for a server and channel and hands back a webhook for it, so
JobWatch needs no bot. The webhook URL is the credential: it is stored encrypted (app.core.crypto) and only
ever used to post into that one channel.
"""

import asyncio
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlencode

import httpx
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.crypto import decrypt, encrypt
from app.core.db import get_sessionmaker
from app.core.errors import ValidationFailed
from app.core.logging import get_logger
from app.models import Company, Integration, Job

log = get_logger(__name__)

PROVIDER = "discord"
AUTHORIZE_URL = "https://discord.com/oauth2/authorize"
TOKEN_URL = "https://discord.com/api/v10/oauth2/token"
CALLBACK_PATH = "/api/v1/integrations/discord/callback"
MAX_JOBS = 50  # per fetch; the rest are summarised with a link to JobWatch
EMBEDS_PER_MESSAGE = 10  # Discord's limit
COLOR = 0x5865F2
NO_MENTIONS = {"parse": []}  # job titles come from the web: never let them ping anyone

# Tests swap this for an httpx.MockTransport.
transport: httpx.AsyncBaseTransport | None = None


class WebhookGone(Exception):
    """Discord no longer knows the webhook (deleted in the channel settings, or the channel is gone)."""


def configured(settings: Settings | None = None) -> bool:
    settings = settings or get_settings()
    return bool(settings.discord_client_id and settings.discord_client_secret.get_secret_value())


def redirect_uri(base_url: str) -> str:
    """Must match, character for character, a redirect registered in the Discord app's OAuth2 settings."""
    return base_url.rstrip("/") + CALLBACK_PATH


def authorize_url(settings: Settings, base_url: str, state: str) -> str:
    params = {
        "client_id": settings.discord_client_id,
        "response_type": "code",
        "scope": "webhook.incoming",
        "redirect_uri": redirect_uri(base_url),
        "state": state,
        "prompt": "consent",
    }
    return f"{AUTHORIZE_URL}?{urlencode(params)}"


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=transport, timeout=15, headers={"User-Agent": "JobWatch (notifications)"})


async def exchange_code(code: str, base_url: str) -> dict[str, Any]:
    """Trade the authorization code for the webhook Discord created in the chosen channel."""
    settings = get_settings()
    async with _client() as client:
        r = await client.post(
            TOKEN_URL,
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect_uri(base_url),
            },
            auth=(settings.discord_client_id, settings.discord_client_secret.get_secret_value()),
        )
    if r.status_code != 200:
        log.warning("discord_token_exchange_failed", status=r.status_code, body=r.text[:300])
        raise ValidationFailed("Discord did not accept the authorization. Try connecting again.")
    webhook = r.json().get("webhook") or {}
    if not webhook.get("url"):
        raise ValidationFailed("Discord did not return a channel webhook. Try connecting again.")
    return webhook


async def save(session: AsyncSession, webhook: dict[str, Any]) -> None:
    details = {
        "webhook_id": webhook.get("id"),
        "webhook_name": webhook.get("name"),
        "guild_id": webhook.get("guild_id"),
        "channel_id": webhook.get("channel_id"),
    }
    values = {"provider": PROVIDER, "secret": encrypt(webhook["url"]), "details": details, "last_error": None}
    stmt = insert(Integration).values(**values, connected_at=datetime.now(UTC))
    stmt = stmt.on_conflict_do_update(
        index_elements=[Integration.provider],
        set_={**values, "connected_at": stmt.excluded.connected_at, "last_sent_at": None},
    )
    await session.execute(stmt)


async def get(session: AsyncSession) -> Integration | None:
    return await session.get(Integration, PROVIDER)


def status(row: Integration | None, base_url: str) -> dict[str, Any]:
    out: dict[str, Any] = {
        "configured": configured(),
        "connected": row is not None,
        "redirect_uri": redirect_uri(base_url),
    }
    if row:
        d = row.details or {}
        out.update(
            webhook_name=d.get("webhook_name"),
            channel_url=(
                f"https://discord.com/channels/{d['guild_id']}/{d['channel_id']}"
                if d.get("guild_id") and d.get("channel_id")
                else None
            ),
            connected_at=row.connected_at,
            last_sent_at=row.last_sent_at,
            last_error=row.last_error,
        )
    return out


async def _post(client: httpx.AsyncClient, url: str, payload: dict[str, Any]) -> None:
    for _ in range(4):
        r = await client.post(url, json={**payload, "allowed_mentions": NO_MENTIONS})
        if r.status_code == 429:  # rate limited: Discord says how long to wait
            await asyncio.sleep(min(float(r.json().get("retry_after", 1)), 30))
            continue
        if r.status_code in (401, 403, 404):
            raise WebhookGone
        r.raise_for_status()
        return
    raise RuntimeError("Discord kept rate-limiting the webhook")


def build_messages(jobs: list[dict[str, Any]], trigger: str, app_url: str) -> list[dict[str, Any]]:
    """Discord payloads for a list of {title, company, location, url} jobs: a header, then up to 10 per message."""
    total = len(jobs)
    when = "scheduled fetch" if trigger == "schedule" else "fetch"
    shown = jobs[:MAX_JOBS]
    embeds = []
    for job in shown:
        embed: dict[str, Any] = {
            "title": (job["title"] or "Untitled job")[:256],
            "description": " · ".join(x for x in (job.get("company"), job.get("location")) if x)[:4096],
            "color": COLOR,
        }
        if (job.get("url") or "").startswith(("https://", "http://")):
            embed["url"] = job["url"]
        embeds.append(embed)
    messages = [{"embeds": embeds[i : i + EMBEDS_PER_MESSAGE]} for i in range(0, len(embeds), EMBEDS_PER_MESSAGE)]
    messages[0]["content"] = f"**{total} new job{'s' if total != 1 else ''}** from the {when}"
    if total > len(shown):
        rest = total - len(shown)
        tail = f". See them all in JobWatch: {app_url}" if app_url else " in JobWatch."
        messages.append({"content": f"…and {rest} more{tail}"})
    return messages


async def _jobs(session: AsyncSession, job_ids: list[int]) -> list[dict[str, Any]]:
    rows = (
        await session.execute(
            select(Job.title, Company.name, Job.location_text, Job.apply_url)
            .join(Company, Company.id == Job.company_id)
            .where(Job.id.in_(job_ids))
            .order_by(Company.name, Job.title)
        )
    ).all()
    return [{"title": t, "company": c, "location": loc, "url": u} for t, c, loc, u in rows]


async def send(session: AsyncSession, messages: list[dict[str, Any]]) -> bool:
    """Post to the connected channel and record the outcome on the integration. False if not connected."""
    row = await get(session)
    if row is None:
        return False
    try:
        url = decrypt(row.secret)
        async with _client() as client:
            for message in messages:
                await _post(client, url, message)
    except WebhookGone:
        row.last_error = "The webhook was removed in Discord. Connect again to keep getting notifications."
        raise
    except Exception as e:
        row.last_error = str(e)[:300] or e.__class__.__name__
        raise
    else:
        row.last_sent_at, row.last_error = datetime.now(UTC), None
    finally:
        await session.flush()
    return True


async def notify_new_jobs(job_ids: list[int], trigger: str) -> None:
    """Post jobs to the connected channel, each job at most once ever.

    Jobs are claimed (discord_notified_at) before sending, so overlapping or repeated calls cannot post the same job
    twice; a failed send releases the claim so a later call can retry. Does nothing without a connected channel."""
    if not job_ids:
        return
    async with get_sessionmaker()() as session:
        if await get(session) is None:
            return
        claimed = list(
            (
                await session.scalars(
                    update(Job)
                    .where(Job.id.in_(job_ids), Job.discord_notified_at.is_(None))
                    .values(discord_notified_at=datetime.now(UTC))
                    .returning(Job.id)
                )
            ).all()
        )
        await session.commit()
        if not claimed:
            return
        try:
            jobs = await _jobs(session, claimed)
            if not jobs:
                return
            await send(session, build_messages(jobs, trigger, get_settings().public_url))
            log.info("discord_notified", jobs=len(jobs), trigger=trigger)
        except Exception:
            log.exception("discord_notify_failed")
            await session.execute(update(Job).where(Job.id.in_(claimed)).values(discord_notified_at=None))
        finally:
            await session.commit()


async def disconnect(session: AsyncSession) -> None:
    """Forget the webhook, and delete it in Discord so it disappears from the channel's integrations."""
    row = await get(session)
    if row is None:
        return
    try:
        async with _client() as client:
            await client.delete(decrypt(row.secret))
    except Exception:  # already gone, offline, or unreadable: forgetting it locally is what matters
        log.info("discord_webhook_delete_failed")
    await session.delete(row)
    await session.flush()
