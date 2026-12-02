"""What we remember about domains that rate-limit us.

Limits are tracked per registrable domain, not per host, because a platform such as Workday serves every company
from its own subdomain but sees our combined traffic. A domain that has answered HTTP 429 (or is listed in
`slow_domains`) is "slow": its sites share one request gap, run one at a time and download fewer descriptions per
run. After a 429 the whole domain is left alone for a cooldown that doubles if the limit is hit again.
"""

import ipaddress
from collections.abc import Callable
from datetime import datetime, timedelta

from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AppSetting

SETTING_KEY = "rate_limits"
_SECOND_LEVEL = {"ac", "co", "com", "gov", "net", "org"}  # as in example.co.in


def rate_group(host: str) -> str:
    """The domain whose limit a host counts against: `acme.wd5.myworkdayjobs.com` -> `myworkdayjobs.com`."""
    name = host.lower().split(":")[0].rstrip(".")
    try:
        ipaddress.ip_address(name)
        return name
    except ValueError:
        pass
    parts = name.split(".")
    keep = 3 if len(parts) > 2 and len(parts[-1]) == 2 and parts[-2] in _SECOND_LEVEL else 2
    return ".".join(parts[-keep:])


class DomainLimit(BaseModel):
    strikes: int = 0  # consecutive cooldowns; reset by a run that is not limited
    cooldown_until: datetime | None = None


class RateLimitSettings(BaseModel):
    slow_domains: list[str] = Field(default_factory=lambda: ["myworkdayjobs.com"])  # slow before any 429
    gap_seconds: float = Field(default=3.0, ge=1, le=60)
    details_per_run: int = Field(default=50, ge=1, le=2000)
    cooldown_hours: float = Field(default=6.0, ge=0.5, le=168)
    max_cooldown_hours: float = Field(default=24.0, ge=0.5, le=168)
    domains: dict[str, DomainLimit] = Field(default_factory=dict)  # learned from 429 responses

    def is_slow(self, domain: str) -> bool:
        return domain in self.slow_domains or domain in self.domains

    def cooling_until(self, domain: str, now: datetime) -> datetime | None:
        state = self.domains.get(domain)
        if state is None or state.cooldown_until is None or state.cooldown_until <= now:
            return None
        return state.cooldown_until

    def record_limit(self, domain: str, now: datetime, retry_after: float | None = None) -> None:
        if self.cooling_until(domain, now):
            return  # another site on the same domain already started this cooldown
        state = self.domains.setdefault(domain, DomainLimit())
        state.strikes += 1
        hours = min(self.cooldown_hours * 2 ** (state.strikes - 1), self.max_cooldown_hours)
        state.cooldown_until = now + max(timedelta(hours=hours), timedelta(seconds=retry_after or 0))

    def record_success(self, domain: str, now: datetime) -> None:
        state = self.domains.get(domain)
        if state is not None and not self.cooling_until(domain, now):
            state.strikes, state.cooldown_until = 0, None  # the entry stays, so the domain stays slow


async def update_rate_limits(session: AsyncSession, change: Callable[[RateLimitSettings], None]) -> RateLimitSettings:
    """Read-modify-write under a row lock, so sites finishing together do not overwrite each other."""
    await session.execute(
        insert(AppSetting).values(key=SETTING_KEY, value={}).on_conflict_do_nothing(index_elements=[AppSetting.key])
    )
    where = AppSetting.key == SETTING_KEY
    limits = RateLimitSettings.model_validate(
        await session.scalar(select(AppSetting.value).where(where).with_for_update())
    )
    change(limits)
    await session.execute(update(AppSetting).where(where).values(value=limits.model_dump(mode="json")))
    return limits
