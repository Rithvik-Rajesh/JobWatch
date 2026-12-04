from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from app.sites import schedule

IST = ZoneInfo("Asia/Kolkata")


def test_schedule_is_6am_noon_8pm():
    assert schedule.TIMES == ("06:00", "12:00", "20:00")


def test_slots_between_picks_only_passed_times():
    start = datetime(2026, 12, 4, 5, 59, tzinfo=IST)
    slots = schedule._slots_between(start, start + timedelta(minutes=1), IST)
    assert [s.strftime("%H:%M") for s in slots] == ["06:00"]
    assert schedule._slots_between(start, start + timedelta(seconds=30), IST) == []


def test_next_run_rolls_over_to_tomorrow():
    now = datetime(2026, 12, 4, 21, 0, tzinfo=IST).astimezone(UTC)
    assert schedule.next_run(now, IST) == datetime(2026, 12, 5, 6, 0, tzinfo=IST)


async def test_tick_starts_fetch_when_slot_passes(monkeypatch):
    started = []

    async def fake_timezone():
        return IST

    async def fake_begin(company_ids=None, trigger="manual"):
        started.append(trigger)
        return {"total": 3}

    monkeypatch.setattr(schedule, "_timezone", fake_timezone)
    monkeypatch.setattr(schedule.fetch_all, "begin_fetch", fake_begin)
    monkeypatch.setattr(schedule.fetch_all, "is_running", lambda: False)
    monkeypatch.setattr(schedule, "_last_check", None)

    t0 = datetime(2026, 12, 4, 11, 59, 45, tzinfo=IST)
    assert not await schedule.tick(t0)  # first tick only primes
    assert await schedule.tick(t0 + timedelta(seconds=30))  # crosses 12:00
    assert not await schedule.tick(t0 + timedelta(seconds=60))  # same slot does not fire twice
    assert started == ["schedule"]
    assert schedule._last_run["slot"] == "12:00"
