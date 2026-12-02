"""TalentBrew (Radancy) career sites, e.g. jobs.intuit.com.

robots.txt on these hosts disallows /search-jobs/, but allows the country landing pages that the site's own
sitemap.xml lists (e.g. /location/india-jobs/27595/1269750/2). Those pages are server-rendered, 15 jobs per
page, with the job id, title and display location on each result, and `data-total-pages` for paging
(page N is the same path plus "/N"). Each job page carries a schema.org JobPosting JSON-LD block, which
`detail()` reads.

Per-company settings live in SITES, keyed by the custom module name.
"""

import html
import json
import re
from contextlib import suppress
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, ClassVar
from urllib.parse import urlparse

from app.discovery.adapters.base import DetailRecord, Fetcher, IndiaQuery, ListedPosting, ListingResult, SchemaChanged
from app.discovery.configs import CustomConfig
from app.discovery.normalize import parse_employment_type
from app.models.enums import DatePrecision


@dataclass(frozen=True)
class TalentBrewSite:
    host: str
    india_path: str  # country landing page listed in the site's sitemap.xml


SITES: dict[str, TalentBrewSite] = {
    "intuit": TalentBrewSite("jobs.intuit.com", "/location/india-jobs/27595/1269750/2"),
}

_ITEM_RE = re.compile(r"<a\s+(?P<attrs>[^>]*\bclass=\"sr-item\"[^>]*)>(?P<body>.*?)</a>", re.S)
_ATTR_RE = re.compile(r"([\w-]+)=\"([^\"]*)\"")
_LOCATION_RE = re.compile(r"<span class=\"job-location\">(.*?)</span>", re.S)
_TOTAL_PAGES_RE = re.compile(r"data-total-pages=\"(\d+)\"")
_TOTAL_RESULTS_RE = re.compile(r"data-total-job-results=\"(\d+)\"")
_JSONLD_RE = re.compile(r"<script[^>]*application/ld\+json[^>]*>(.*?)</script>", re.S | re.I)
_JOB_PATH_RE = re.compile(r"^/job/[^/]+/[^/]+/\d+/\d+$")


def _text(fragment: str) -> str:
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


def parse_listing_page(page: str, host: str) -> tuple[list[ListedPosting], int | None, int | None]:
    """Return (postings, total_pages, total_results) from one server-rendered results page."""
    postings = []
    for match in _ITEM_RE.finditer(page):
        attrs = dict(_ATTR_RE.findall(match["attrs"]))
        path, job_id = attrs.get("href", ""), attrs.get("data-job-id", "")
        title = html.unescape(attrs.get("data-title") or "").strip() or _text(
            re.search(r"<h2>(.*?)</h2>", match["body"], re.S)[1] if "<h2>" in match["body"] else ""
        )
        if not _JOB_PATH_RE.match(path) or not job_id or not title:
            continue
        loc = _LOCATION_RE.search(match["body"])
        location = _text(loc[1]) if loc else ""
        postings.append(
            ListedPosting(
                external_id=path.rsplit("/", 1)[-1],
                title=title,
                url=f"https://{host}{path}",
                requisition_id=job_id,
                location_texts=[location] if location else [],
                country_codes=["IN"] if location.endswith("India") else [],
            )
        )
    pages = _TOTAL_PAGES_RE.search(page)
    results = _TOTAL_RESULTS_RE.search(page)
    return postings, int(pages[1]) if pages else None, int(results[1]) if results else None


def job_posting_jsonld(page: str) -> dict[str, Any] | None:
    for block in _JSONLD_RE.findall(page):
        with suppress(ValueError):
            data = json.loads(block)
            for item in data if isinstance(data, list) else [data]:
                if isinstance(item, dict) and item.get("@type") == "JobPosting":
                    return item
    return None


class TalentBrewAdapter:
    platform: ClassVar[str] = "custom:intuit"
    version: ClassVar[str] = "1"
    Config: ClassVar[type[CustomConfig]] = CustomConfig

    @classmethod
    def matches_url(cls, url: str) -> bool:
        return urlparse(url).hostname in {site.host for site in SITES.values()}

    @staticmethod
    def _site(config: CustomConfig) -> TalentBrewSite:
        site = SITES.get(config.module)
        if site is None:
            raise SchemaChanged(f"No TalentBrew site configured for module '{config.module}'")
        return site

    async def list(self, config: CustomConfig, india: IndiaQuery, http: Fetcher) -> ListingResult:
        site = self._site(config)
        postings: dict[str, ListedPosting] = {}
        warnings: list[dict[str, Any]] = []
        total_pages, total = 1, None
        page = 1
        while page <= min(total_pages, config.max_pages):
            path = site.india_path if page == 1 else f"{site.india_path}/{page}"
            text = await http.get_text(f"https://{site.host}{path}")
            rows, pages, results = parse_listing_page(text, site.host)
            if page == 1:
                if pages is None or results is None:
                    raise SchemaChanged("TalentBrew results page has no paging metadata")
                total_pages, total = pages, results
            for posting in rows:
                if posting.external_id in postings:
                    warnings.append({"code": "duplicate_listing"})
                else:
                    postings[posting.external_id] = posting
            if not rows and (total or 0) > 0:
                warnings.append({"code": "empty_page", "page": page})
                break
            page += 1
        complete = page > total_pages and not warnings and len(postings) == total
        return ListingResult(list(postings.values()), complete, page - 1, total, True, warnings)

    async def detail(self, config: CustomConfig, posting: ListedPosting, http: Fetcher) -> DetailRecord:
        data = job_posting_jsonld(await http.get_text(posting.url))
        if data is None:
            raise SchemaChanged("TalentBrew job page has no JobPosting JSON-LD")
        posted_at = None
        with suppress(ValueError, TypeError):
            posted_at = datetime.strptime(data.get("datePosted") or "", "%Y-%m-%d").replace(tzinfo=UTC)
        identifier = data.get("identifier") if isinstance(data.get("identifier"), dict) else {}
        return DetailRecord(
            description_html=data.get("description") if isinstance(data.get("description"), str) else None,
            employment_type=parse_employment_type(data.get("employmentType")),
            posted_at=posted_at,
            posted_at_precision=DatePrecision.day if posted_at else None,
            requisition_id=str(identifier["value"]) if identifier.get("value") else None,
        )
