"""IBM careers adapter.

ibm.com/careers/search is rendered by IBM's embedded search component, whose bundle
(/marketplace/static/components/search/embedded/v2.2/pages/scoped-no-carbon.js) calls the public search
API POST https://www-api.ibm.com/search/api/v2 (appId=careers, scope careers2). India is selected with
IBM's own country field (`field_keyword_05` = "India"); paging sorts on `_id` so pages are stable.

Source filter: by default only engineering job categories (`field_keyword_08`) are requested, about 2,000 of
~3,500 India jobs; Consulting, Enterprise Operations and Project Management are skipped. Override with
`options.categories` or disable with `"source_filters": false`.

The API returns only a description excerpt. Job pages live on careers.ibm.com, which serves a WAF challenge
to non-browser clients, so `detail()` uses the excerpt and never requests the job page.
"""

from contextlib import suppress
from datetime import UTC, datetime
from typing import Any, ClassVar
from urllib.parse import parse_qs, urlparse

from app.discovery.adapters.base import DetailRecord, Fetcher, IndiaQuery, ListedPosting, ListingResult, SchemaChanged
from app.discovery.configs import CustomConfig
from app.discovery.normalize import text_to_html
from app.models.enums import DatePrecision, WorkArrangement

SEARCH_URL = "https://www-api.ibm.com/search/api/v2"
PAGE_SIZE = 100
SOURCE_FIELDS = [
    "title",
    "url",
    "description",
    "dcdate",
    "field_keyword_05",  # country
    "field_keyword_08",  # job category
    "field_keyword_17",  # work arrangement
    "field_keyword_18",  # career level
    "field_keyword_19",  # city, country code
]
ENGINEERING_CATEGORIES = ["Software Engineering", "Data & Analytics", "Infrastructure & Technology", "Security"]
ARRANGEMENTS = {"hybrid": WorkArrangement.hybrid, "remote": WorkArrangement.remote, "onsite": WorkArrangement.onsite}


class IbmAdapter:
    platform: ClassVar[str] = "custom:ibm"
    version: ClassVar[str] = "1"
    Config: ClassVar[type[CustomConfig]] = CustomConfig

    @classmethod
    def matches_url(cls, url: str) -> bool:
        parsed = urlparse(url)
        return parsed.hostname == "careers.ibm.com" or (parsed.hostname == "www.ibm.com" and "/careers" in parsed.path)

    async def list(self, config: CustomConfig, india: IndiaQuery, http: Fetcher) -> ListingResult:
        india_only = india.country_codes == ("IN",)
        must: list[dict[str, Any]] = [{"term": {"field_keyword_05": "India"}}] if india_only else []
        if config.options.get("source_filters", True) is not False:
            categories = config.options.get("categories", ENGINEERING_CATEGORIES)
            if categories:
                must.append({"terms": {"field_keyword_08": [str(c) for c in categories]}})
        postings: dict[str, ListedPosting] = {}
        warnings: list[dict[str, Any]] = []
        total: int | None = None
        seen = invalid = duplicates = 0
        for page in range(config.max_pages):
            body = {
                "appId": "careers",
                "scopes": ["careers2"],
                "query": {"bool": {"must": must}},
                "size": PAGE_SIZE,
                "from": page * PAGE_SIZE,
                "sort": [{"_id": "asc"}],
                "lang": "zz",
                "_source": SOURCE_FIELDS,
            }
            data = await http.post_json(SEARCH_URL, json=body)
            hits = data.get("hits") if isinstance(data, dict) else None
            if not isinstance(hits, dict) or not isinstance(hits.get("hits"), list):
                raise SchemaChanged("IBM search did not return hits")
            count = hits.get("total")
            total = count.get("value") if isinstance(count, dict) else count
            if not isinstance(total, int) or total < 0:
                raise SchemaChanged("IBM search did not return a valid total")
            rows = hits["hits"]
            seen += len(rows)
            for row in rows:
                posting = self._posting(row)
                if posting is None:
                    invalid += 1
                elif posting.external_id in postings:
                    # The index changes while we page; a shifted document reappears at a page boundary.
                    duplicates += 1
                else:
                    postings[posting.external_id] = posting
            if seen >= total or len(rows) < PAGE_SIZE:
                if invalid:
                    warnings.append({"code": "invalid_listing", "count": invalid})
                if duplicates:
                    warnings.append({"code": "repeated_listing", "count": duplicates})
                complete = seen >= total and not invalid
                return ListingResult(list(postings.values()), complete, page + 1, total, india_only, warnings)
        return ListingResult(list(postings.values()), False, config.max_pages, total, india_only, warnings)

    @staticmethod
    def _posting(row: Any) -> ListedPosting | None:
        src = row.get("_source") if isinstance(row, dict) else None
        if not isinstance(src, dict):
            return None
        url, title = src.get("url"), src.get("title")
        if not isinstance(url, str) or not isinstance(title, str) or not title.strip():
            return None
        parsed = urlparse(url)
        job_id = (parse_qs(parsed.query).get("jobId") or [""])[0]
        if parsed.scheme != "https" or parsed.hostname != "careers.ibm.com" or not job_id.isdecimal():
            return None
        country = src.get("field_keyword_05")
        city = src.get("field_keyword_19")
        posted_at = None
        with suppress(ValueError, TypeError):
            posted_at = datetime.strptime(src.get("dcdate") or "", "%Y-%m-%d").replace(tzinfo=UTC)
        return ListedPosting(
            external_id=job_id,
            title=title.strip(),
            url=url,
            requisition_id=job_id,
            location_texts=[city] if isinstance(city, str) and city else [],
            country_codes=["IN"] if country == "India" else [],
            remote=True if str(src.get("field_keyword_17") or "").lower() == "remote" else None,
            department=src.get("field_keyword_08"),
            posted_at=posted_at,
            posted_at_precision=DatePrecision.day if posted_at else DatePrecision.unknown,
            fingerprint=src.get("dcdate"),
            has_full_detail=True,
            raw=src,
        )

    async def detail(self, config: CustomConfig, posting: ListedPosting, http: Fetcher) -> DetailRecord:
        raw = posting.raw
        level = raw.get("field_keyword_18")
        excerpt = raw.get("description") or ""
        text = f"Career level: {level}\n\n{excerpt}" if level else excerpt
        return DetailRecord(
            description_html=text_to_html(text) or None,
            work_arrangement=ARRANGEMENTS.get(str(raw.get("field_keyword_17") or "").lower()),
        )
