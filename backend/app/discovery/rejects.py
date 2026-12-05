"""Memory of postings that only their description showed to be out of scope ("2 Locations", neither in India).

Out-of-scope jobs are never stored, so without this every run would see them as new and download the same
description again. A remembered verdict holds while the listing and the location settings stay the same, and is
checked again after `RECHECK_AFTER`, because a listing can stay identical while the places behind it change.
"""

import hashlib
import json
from collections.abc import Iterable
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.discovery.adapters.base import ListedPosting
from app.models import RejectedPosting
from app.settings.registry import LocationScopeSettings

RECHECK_AFTER = timedelta(days=30)
_BATCH = 1000


def check_key(posting: ListedPosting, cfg: LocationScopeSettings) -> str:
    """Changes when anything the verdict was based on, as far as the listing shows it, changes."""
    payload = [
        posting.fingerprint,
        posting.title,
        posting.location_texts,
        posting.country_codes,
        cfg.countries,
        cfg.include_remote_anywhere,
    ]
    return hashlib.sha256(json.dumps(payload, ensure_ascii=False).encode()).hexdigest()[:32]


async def load(session: AsyncSession, site_id: int) -> dict[str, RejectedPosting]:
    rows = await session.scalars(select(RejectedPosting).where(RejectedPosting.career_site_id == site_id))
    return {r.external_id: r for r in rows}


async def remember(session: AsyncSession, site_id: int, found: list[tuple[str, str, str]], now: datetime) -> None:
    """`found` holds (external_id, check_key, reason)."""
    for i in range(0, len(found), _BATCH):
        stmt = insert(RejectedPosting).values(
            [
                {"career_site_id": site_id, "external_id": ext, "check_key": key, "reason": reason, "checked_at": now}
                for ext, key, reason in found[i : i + _BATCH]
            ]
        )
        await session.execute(
            stmt.on_conflict_do_update(
                index_elements=[RejectedPosting.career_site_id, RejectedPosting.external_id],
                set_={c: stmt.excluded[c] for c in ("check_key", "reason", "checked_at")},
            )
        )


async def forget(session: AsyncSession, site_id: int, external_ids: Iterable[str]) -> None:
    ids = list(external_ids)
    for i in range(0, len(ids), _BATCH):
        await session.execute(
            delete(RejectedPosting).where(
                RejectedPosting.career_site_id == site_id, RejectedPosting.external_id.in_(ids[i : i + _BATCH])
            )
        )
