"""Daily scheduled fetches: at 06:00, 12:00 and 20:00 fetch every scrapable company, the same as pressing
Fetch jobs. The times are fixed for everyone. Runs as a background task in the API process (see app.main lifespan).

Times are read in the `timezone` setting. A slot missed while the API was down is not caught up; a slot that
lands while another fetch is running is skipped (and recorded), never queued.
"""

import asyncio
from datetime import UTC, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import APIRouter

from app.core.auth import CurrentUser
from app.core.db import get_sessionmaker
from app.core.errors import Conflict, ValidationFailed
from app.core.logging import get_logger
from app.settings.registry import TimezoneSettings, get_setting
from app.sites import fetch_all

log = get_logger(__name__)
router = APIRouter(tags=["fetch"])
POLL_SECONDS = 30
TIMES = ("06:00", "12:00", "20:00")  # local time in the `timezone` setting

_last_check: datetime | None = None  # slots in (_last_check, now] are due on the next tick
_last_run: dict[str, Any] = {"at": None, "slot": None, "status": None, "message": None}


def _slots_between(start: datetime, end: datetime, tz: ZoneInfo, times: tuple[str, ...] = TIMES) -> list[datetime]:
    """Scheduled instants in (start, end], as aware datetimes."""
    out = []
    day = start.astimezone(tz).date()
    while day <= end.astimezone(tz).date():
        for t in times:
            hh, mm = (int(x) for x in t.split(":"))
            at = datetime(day.year, day.month, day.day, hh, mm, tzinfo=tz)
            if start < at <= end:
                out.append(at)
        day += timedelta(days=1)
    return sorted(out)


def next_run(now: datetime, tz: ZoneInfo) -> datetime:
    return _slots_between(now, now + timedelta(days=1, minutes=1), tz)[0]


async def _timezone() -> ZoneInfo:
    async with get_sessionmaker()() as s:
        name = (await get_setting(s, TimezoneSettings)).name
    try:
        return ZoneInfo(name)
    except Exception:
        return ZoneInfo("UTC")


async def tick(now: datetime | None = None) -> bool:
    """Start a fetch if a scheduled time passed since the last tick. Returns True when one was started."""
    global _last_check
    now = now or datetime.now(UTC)
    previous, _last_check = _last_check, now
    if previous is None:  # first tick after startup: only look forward
        return False
    due = _slots_between(previous, now, await _timezone())
    if not due:
        return False
    slot = due[-1].strftime("%H:%M")
    _last_run.update(at=now.isoformat(), slot=slot)
    if fetch_all.is_running():
        _last_run.update(status="skipped", message="Another fetch was already running")
        log.info("scheduled_fetch_skipped", slot=slot, reason="busy")
        return False
    try:
        state = await fetch_all.begin_fetch(trigger="schedule")
    except (Conflict, ValidationFailed) as e:
        _last_run.update(status="skipped", message=str(e))
        log.info("scheduled_fetch_skipped", slot=slot, reason=str(e))
        return False
    _last_run.update(status="started", message=f"Fetching {state['total']} sites")
    log.info("scheduled_fetch_started", slot=slot, sites=state["total"])
    return True


async def run_forever() -> None:
    while True:
        try:
            await tick()
        except asyncio.CancelledError:
            raise
        except Exception:  # a bad tick (database down, …) must not stop future ones
            log.exception("scheduled_fetch_tick_failed")
        await asyncio.sleep(POLL_SECONDS)


@router.get("/fetch-schedule")
async def schedule_status(user: CurrentUser) -> dict[str, Any]:
    tz = await _timezone()
    return {
        "times": list(TIMES),
        "timezone": tz.key,
        "next_run_at": next_run(datetime.now(UTC), tz).isoformat(),
        "last_run": _last_run,
    }
