"""Connect, test and disconnect Discord notifications."""

import hmac
import secrets
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import RedirectResponse

from app.core.auth import CurrentUser
from app.core.config import get_settings
from app.core.db import SessionDep
from app.core.errors import NotFound, ValidationFailed
from app.core.logging import get_logger
from app.integrations import discord

log = get_logger(__name__)
router = APIRouter(prefix="/integrations/discord", tags=["integrations"])
STATE_COOKIE = "jobwatch_discord_state"
STATE_PATH = "/api/v1/integrations/discord"


def _base(request: Request) -> str:
    """The JobWatch address the user is on (or JOBWATCH_PUBLIC_URL when set), so Discord sends them back there."""
    return (get_settings().public_url or str(request.base_url)).rstrip("/")


@router.get("")
async def discord_status(request: Request, user: CurrentUser, session: SessionDep) -> dict[str, Any]:
    return discord.status(await discord.get(session), _base(request))


@router.get("/connect")
async def connect(request: Request, user: CurrentUser) -> RedirectResponse:
    """Step 2: send the browser to Discord, where the user signs in and picks a server and channel."""
    settings = get_settings()
    if not discord.configured(settings):
        raise ValidationFailed("Discord is not set up on this server (JOBWATCH_DISCORD_CLIENT_ID/SECRET)")
    state = secrets.token_urlsafe(24)
    response = RedirectResponse(discord.authorize_url(settings, _base(request), state), status_code=303)
    response.set_cookie(
        STATE_COOKIE,
        state,
        max_age=600,
        path=STATE_PATH,
        httponly=True,
        samesite="lax",
        secure=settings.is_production,
    )
    return response


@router.get("/callback")
async def callback(
    request: Request,
    user: CurrentUser,
    session: SessionDep,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
) -> RedirectResponse:
    """Steps 5-6: Discord sends the user back here; trade the code for the channel webhook and keep it."""
    expected = request.cookies.get(STATE_COOKIE)
    if error:
        result = "cancelled"
    elif not (code and state and expected and hmac.compare_digest(state, expected)):
        result = "invalid"  # stale, replayed or forged callback
    else:
        try:
            await discord.save(session, await discord.exchange_code(code, _base(request)))
            result = "connected"
        except Exception:
            log.exception("discord_connect_failed")
            result = "failed"
    response = RedirectResponse(f"{_base(request)}/settings?discord={result}", status_code=303)
    response.delete_cookie(STATE_COOKIE, path=STATE_PATH)
    return response


@router.post("/test")
async def send_test(request: Request, user: CurrentUser, session: SessionDep) -> dict[str, Any]:
    message = {"content": "✅ JobWatch is connected. New jobs will be posted here when a fetch finishes."}
    try:
        sent = await discord.send(session, [message])
    except discord.WebhookGone as e:
        raise ValidationFailed("The webhook was removed in Discord. Connect again.") from e
    except Exception as e:
        raise ValidationFailed(f"Discord did not accept the message: {e}") from e
    if not sent:
        raise NotFound("Discord is not connected")
    return discord.status(await discord.get(session), _base(request))


@router.delete("", status_code=204)
async def disconnect(user: CurrentUser, session: SessionDep) -> None:
    await discord.disconnect(session)
