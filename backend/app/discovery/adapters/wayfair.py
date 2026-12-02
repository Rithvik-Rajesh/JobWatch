"""Wayfair careers adapter.

The careers page loads its listings from one POST to /a/careers/careers/job_search_data, which returns
every matching job with its full HTML description. Wayfair's own country filter is used (India is
countryId 10), so a run is a single request and `detail()` never touches the network.

The host sits behind PerimeterX. One honest request per run is accepted today; if it starts returning a
challenge, PoliteClient raises PortalBlocked and the site is paused (never worked around).
"""

from contextlib import suppress
from datetime import UTC, datetime
from typing import Any, ClassVar
from urllib.parse import urlparse

from app.discovery.adapters.base import DetailRecord, Fetcher, IndiaQuery, ListedPosting, ListingResult, SchemaChanged
from app.discovery.configs import CustomConfig
from app.discovery.normalize import country_for, parse_employment_type
from app.models.enums import DatePrecision

HOST = "www.wayfair.com"
SEARCH_URL = f"https://{HOST}/a/careers/careers/job_search_data"
INDIA_COUNTRY_ID = 10


def _slug(title: str) -> str:
    out = "".join(ch.lower() if ch.isalnum() else "-" for ch in title)
    return "-".join(part for part in out.split("-") if part) or "job"


class WayfairAdapter:
    platform: ClassVar[str] = "custom:wayfair"
    version: ClassVar[str] = "1"
    Config: ClassVar[type[CustomConfig]] = CustomConfig

    @classmethod
    def matches_url(cls, url: str) -> bool:
        parsed = urlparse(url)
        return parsed.hostname == HOST and parsed.path.startswith("/careers")

    async def list(self, config: CustomConfig, india: IndiaQuery, http: Fetcher) -> ListingResult:
        india_only = india.country_codes == ("IN",)
        body = {
            "categoryIds": [],
            "teamIds": [],
            "locationIds": [],
            "countryIds": [INDIA_COUNTRY_ID] if india_only else [],
            "teamCategoryIds": [],
            "stateIds": [],
            "selectedJobTypeIds": [],
            "keywords": "",
        }
        data = await http.post_json(SEARCH_URL, json=body, headers={"X-Requested-With": "XMLHttpRequest"})
        if not isinstance(data, dict) or not isinstance(data.get("jobListData"), list):
            raise SchemaChanged("Wayfair job search did not return jobListData")
        rows = data["jobListData"]
        postings: dict[str, ListedPosting] = {}
        warnings: list[dict[str, Any]] = []
        for row in rows:
            posting = self._posting(row)
            if posting is None or posting.external_id in postings:
                warnings.append({"code": "invalid_or_duplicate_listing"})
                continue
            postings[posting.external_id] = posting
        return ListingResult(list(postings.values()), not warnings, 1, len(rows), india_only, warnings)

    @staticmethod
    def _posting(row: Any) -> ListedPosting | None:
        if not isinstance(row, dict) or row.get("isHidden") or row.get("isActive") is False:
            return None
        eid, title = row.get("eid") or row.get("requisitionId"), row.get("title")
        if not eid or not isinstance(title, str) or not title.strip():
            return None
        location = row.get("location") if isinstance(row.get("location"), dict) else {}
        city, country = location.get("city") or "", location.get("country") or ""
        text = ", ".join(part for part in (city, location.get("state") or "", country) if part) or location.get("name")
        code = country_for(country) if country else None
        posted_at = None
        with suppress(ValueError, TypeError):
            posted_at = datetime.fromisoformat(row.get("createdDate") or "").replace(tzinfo=UTC)
        category = row.get("category") if isinstance(row.get("category"), dict) else {}
        system = row.get("system") or 2
        return ListedPosting(
            external_id=str(eid),
            title=title.strip(),
            url=f"https://{HOST}/careers/job/{_slug(title)}/{system}-{eid}",
            requisition_id=str(row.get("requisitionId") or eid),
            location_texts=[text] if text else [],
            country_codes=[code] if code else [],
            department=category.get("name") or row.get("teamName"),
            employment_type=parse_employment_type(row.get("jobTypeDisplayName")),
            posted_at=posted_at,
            posted_at_precision=DatePrecision.exact if posted_at else DatePrecision.unknown,
            fingerprint=str(row.get("lastUpdatedDate") or ""),
            has_full_detail=True,
            raw={
                "description": row.get("description"),
                "apply_url": row.get("applyLink"),
                "pay_min": row.get("minSalaryRange"),
                "pay_max": row.get("maxSalaryRange"),
                "currency": row.get("currencyType"),
            },
        )

    async def detail(self, config: CustomConfig, posting: ListedPosting, http: Fetcher) -> DetailRecord:
        raw = posting.raw
        apply_url = raw.get("apply_url")
        salary = None
        if raw.get("pay_min") and raw.get("pay_max"):
            salary = f"{raw.get('currency') or ''} {raw['pay_min']} - {raw['pay_max']}".strip()
        return DetailRecord(
            description_html=raw.get("description") or None,
            apply_url=apply_url if isinstance(apply_url, str) and apply_url.startswith("https://") else None,
            salary_text=salary,
        )
