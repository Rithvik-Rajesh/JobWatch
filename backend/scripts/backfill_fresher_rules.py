"""Apply the deterministic fresher rules to jobs that have no verdict yet.

Classification normally runs only on newly fetched jobs, so listings that existed before it was introduced
never get a verdict and the Freshers filter matches nothing. This fills them in without calling an LLM;
ambiguous jobs stay unclassified.

Usage (from backend/): uv run python scripts/backfill_fresher_rules.py
"""

import asyncio
import sys
from datetime import UTC, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402

from app.core.db import get_sessionmaker  # noqa: E402
from app.discovery.classifier import FresherClassifierSettings, rule_classification  # noqa: E402
from app.models.jobs import Job  # noqa: E402
from app.settings.registry import get_setting  # noqa: E402


async def main() -> None:
    async with get_sessionmaker()() as session:
        rules = await get_setting(session, FresherClassifierSettings)
        now = datetime.now(UTC)
        counts = {True: 0, False: 0}
        for job in (await session.scalars(select(Job).where(Job.is_fresher_role.is_(None)))).all():
            result = rule_classification(job.title, job.description_text, rules, job.experience_min_years)
            if result is None or result.is_fresher is None:
                continue
            job.is_fresher_role, job.fresher_reason = result.is_fresher, result.reason
            job.classified_by, job.classified_at = result.provider, now
            counts[result.is_fresher] += 1
        await session.commit()
    print(f"fresher: {counts[True]}, not fresher: {counts[False]}")


asyncio.run(main())
