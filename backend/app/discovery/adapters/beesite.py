"""Deutsche Bank careers adapter (beesite job platform).

careers.db.com renders its search from a public JSON API on api-deutschebank.beesite.de:
  * GET /search/?data=<json>   paginated listing (FirstItem is 1-based), filtered with the platform's own
                               country criterion (India = 81).
  * GET /jobhtml/<id>.json     the job ad as HTML plus the apply link.
Both hosts serve no robots.txt (404 -> everything allowed).

Source filter: by default only career levels a fresher could hold are requested (CareerLevel.Code
1 Analyst, 3 Associate, 6 No Corporate Title, 7 N/A), skipping AVP (2), Director (4), MD (5) and VP (8).
Every India job carries one of these eight codes. The profession category is limited to Technology (1328),
which holds every engineering-titled India job. Override with `options.career_levels` /
`options.profession_categories` (lists of codes) or disable both with `"source_filters": false`.
"""

import json
from contextlib import suppress
from datetime import UTC, datetime
from typing import Any, ClassVar
from urllib.parse import urlparse

from app.discovery.adapters.base import DetailRecord, Fetcher, IndiaQuery, ListedPosting, ListingResult, SchemaChanged
from app.discovery.configs import CustomConfig
from app.models.enums import DatePrecision

API = "https://api-deutschebank.beesite.de"
JOB_URL = "https://careers.db.com/professionals/search-roles/#/professional/job/{id}"
INDIA_COUNTRY = 81
PAGE_SIZE = 100
FRESHER_CAREER_LEVELS = [1, 3, 6, 7]
TECHNOLOGY_CATEGORIES = [1328]
FIELDS = [
    "PositionID",
    "PositionTitle",
    "PositionURI",
    "PositionLocation.CountryName",
    "PositionLocation.CityName",
    "PublicationStartDate",
    "CareerLevel.Name",
    "PositionSchedule.Name",
    "ProfessionCategory",
]


class DeutscheBankAdapter:
    platform: ClassVar[str] = "custom:deutsche_bank"
    version: ClassVar[str] = "1"
    Config: ClassVar[type[CustomConfig]] = CustomConfig

    @classmethod
    def matches_url(cls, url: str) -> bool:
        return urlparse(url).hostname in {"careers.db.com", "api-deutschebank.beesite.de"}

    async def list(self, config: CustomConfig, india: IndiaQuery, http: Fetcher) -> ListingResult:
        india_only = india.country_codes == ("IN",)
        criteria: list[dict[str, Any]] = (
            [{"CriterionName": "PositionLocation.Country", "CriterionValue": INDIA_COUNTRY}] if india_only else []
        )
        if config.options.get("source_filters", True) is not False:
            levels = config.options.get("career_levels", FRESHER_CAREER_LEVELS)
            if levels:
                criteria.append({"CriterionName": "CareerLevel.Code", "CriterionValue": [int(x) for x in levels]})
            categories = config.options.get("profession_categories", TECHNOLOGY_CATEGORIES)
            if categories:
                criteria.append(
                    {"CriterionName": "ProfessionCategory.Code", "CriterionValue": [int(x) for x in categories]}
                )
        postings: dict[str, ListedPosting] = {}
        warnings: list[dict[str, Any]] = []
        total: int | None = None
        seen = 0
        for page in range(config.max_pages):
            query = {
                "LanguageCode": "en",
                "SearchParameters": {
                    "FirstItem": page * PAGE_SIZE + 1,
                    "CountItem": PAGE_SIZE,
                    "MatchedObjectDescriptor": FIELDS,
                    "Sort": [{"Criterion": "PublicationStartDate", "Direction": "DESC"}],
                },
                "SearchCriteria": criteria,
            }
            data = await http.get_json(f"{API}/search/", params={"data": json.dumps(query, separators=(",", ":"))})
            result = data.get("SearchResult") if isinstance(data, dict) else None
            if not isinstance(result, dict) or not isinstance(result.get("SearchResultItems"), list):
                raise SchemaChanged("beesite search did not return SearchResultItems")
            total = result.get("SearchResultCountAll")
            if not isinstance(total, int) or total < 0:
                raise SchemaChanged("beesite search did not return a valid SearchResultCountAll")
            items = result["SearchResultItems"]
            seen += len(items)
            for item in items:
                posting = self._posting(item, india_only)
                if posting is None or posting.external_id in postings:
                    warnings.append({"code": "invalid_or_duplicate_listing"})
                else:
                    postings[posting.external_id] = posting
            if seen >= total or len(items) < PAGE_SIZE:
                complete = seen >= total and not warnings
                return ListingResult(list(postings.values()), complete, page + 1, total, india_only, warnings)
        return ListingResult(list(postings.values()), False, config.max_pages, total, india_only, warnings)

    @staticmethod
    def _posting(item: Any, india_only: bool) -> ListedPosting | None:
        desc = item.get("MatchedObjectDescriptor") if isinstance(item, dict) else None
        if not isinstance(desc, dict):
            return None
        job_id, title = str(desc.get("PositionID") or item.get("MatchedObjectId") or ""), desc.get("PositionTitle")
        if not job_id.isdecimal() or not isinstance(title, str) or not title.strip():
            return None
        cities = [
            loc["CityName"]
            for loc in desc.get("PositionLocation") or []
            if isinstance(loc, dict) and isinstance(loc.get("CityName"), str)
        ]
        posted_at = None
        with suppress(ValueError, TypeError):
            posted_at = datetime.strptime(desc.get("PublicationStartDate") or "", "%Y-%m-%d").replace(tzinfo=UTC)
        # The API localises country names inconsistently ("Indien"); with the India criterion applied the
        # country is known from the query itself.
        return ListedPosting(
            external_id=job_id,
            title=title.strip(),
            url=JOB_URL.format(id=job_id),
            location_texts=[f"{city}, India" if india_only else city for city in cities],
            country_codes=["IN"] if india_only else [],
            posted_at=posted_at,
            posted_at_precision=DatePrecision.day if posted_at else DatePrecision.unknown,
            fingerprint=desc.get("PublicationStartDate"),
            raw=desc,
        )

    async def detail(self, config: CustomConfig, posting: ListedPosting, http: Fetcher) -> DetailRecord:
        data = await http.get_json(f"{API}/jobhtml/{posting.external_id}.json")
        if not isinstance(data, dict) or not isinstance(data.get("html"), str):
            raise SchemaChanged("beesite job detail did not contain html")
        apply = data.get("apply_uri")
        return DetailRecord(
            description_html=data["html"],
            apply_url=apply if isinstance(apply, str) and apply.startswith("https://") else None,
        )
