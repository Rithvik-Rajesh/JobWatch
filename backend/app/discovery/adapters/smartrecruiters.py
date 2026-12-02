"""SmartRecruiters public career pages (careers.smartrecruiters.com/<Company>).

The SmartRecruiters posting API host (api.smartrecruiters.com) disallows all generic bots in robots.txt, so
this adapter never calls it. Instead it reads the company's public, server-rendered career page, whose host
serves no robots.txt (everything allowed):

  * GET /<Company>                      first page of location groups; `data-groups-pages` = page count
  * GET /<Company>/api/groups?page=N    further location groups (HTML fragments)
  * GET /<Company>/api/more?type=location&value=<group value>&page=N
                                        remaining jobs of one location group (10 per page)

Each group header gives the location label and its job count (`data-qty`). Only India groups are expanded
with /api/more, so a run costs about one request per group page plus a few per India city. Job pages
(jobs.smartrecruiters.com/<Company>/<id>-<slug>) carry schema.org microdata, which `detail()` reads.

Per-company settings live in COMPANIES, keyed by the custom module name.
"""

import html
import re
from contextlib import suppress
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, ClassVar
from urllib.parse import unquote, urlparse

from app.discovery.adapters.base import DetailRecord, Fetcher, IndiaQuery, ListedPosting, ListingResult, SchemaChanged
from app.discovery.configs import CustomConfig
from app.discovery.normalize import parse_employment_type
from app.models.enums import DatePrecision, WorkArrangement

BASE = "https://careers.smartrecruiters.com"
MORE_PAGE_SIZE = 10

COMPANIES: dict[str, str] = {
    "servicenow": "ServiceNow",
}

_SECTION_RE = re.compile(r"<section\b[^>]*\bdata-qty=\"(\d+)\"[^>]*>(.*?)</section>", re.S)
_GROUP_TITLE_RE = re.compile(r"<h3[^>]*>(.*?)</h3>", re.S)
_JOB_RE = re.compile(r"<a\s+href=\"(https://jobs\.smartrecruiters\.com/[^\"]+)\"([^>]*)>(.*?)</a>", re.S)
_ARIA_RE = re.compile(r"aria-label=\"([^\"]*)\"")
_H4_RE = re.compile(r"<h4[^>]*>(.*?)</h4>", re.S)
_MORE_RE = re.compile(r"<a\b[^>]*\bdata-value=\"([^\"]*)\"[^>]*\bdata-type=\"location\"[^>]*>")
_PAGES_RE = re.compile(r"data-groups-pages=\"(\d+)\"")
_JOB_ID_RE = re.compile(r"^/[^/]+/(\d+)(?:-[^/]*)?$")
_REQ_RE = re.compile(r"\s-\s([A-Z]{1,5}\d{4,})$")

# description = every job section (company / job description / qualifications / additional info) up to </main>
_DESCRIPTION_RE = re.compile(r"<div itemprop=\"description\">((?:(?!</main>).)*</section>)", re.S)
_DATE_RE = re.compile(r"<meta itemprop=\"datePosted\" content=\"([^\"]+)\"")
_EMPLOYMENT_RE = re.compile(r"itemprop=\"employmentType\">([^<]+)<")
_JOB_LOCATION_RE = re.compile(r"<spl-job-location\b([^>]*)>")
_ARRANGEMENTS = {"hybrid": WorkArrangement.hybrid, "remote": WorkArrangement.remote, "onsite": WorkArrangement.onsite}


def _text(fragment: str) -> str:
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


@dataclass
class Group:
    label: str
    qty: int
    more_value: str | None
    postings: list[ListedPosting] = field(default_factory=list)


def parse_jobs(fragment: str, location: str) -> list[ListedPosting]:
    out = []
    for url, attrs, body in _JOB_RE.findall(fragment):
        match = _JOB_ID_RE.match(urlparse(url).path)
        h4 = _H4_RE.search(body)
        title = _text(h4[1]) if h4 else ""
        aria = _ARIA_RE.search(attrs)
        req = _REQ_RE.search(html.unescape(aria[1])) if aria else None
        if not match or not title:
            continue
        out.append(
            ListedPosting(
                external_id=match[1],
                title=title,
                url=url,
                requisition_id=req[1] if req else None,
                location_texts=[location] if location else [],
                country_codes=["IN"] if _is_india(location) else [],
            )
        )
    return out


def parse_groups(page: str) -> list[Group]:
    groups = []
    for qty, body in _SECTION_RE.findall(page):
        title = _GROUP_TITLE_RE.search(body)
        label = _text(title[1]) if title else ""
        more = _MORE_RE.search(body)
        groups.append(
            Group(label, int(qty), unquote(html.unescape(more[1])) if more else None, parse_jobs(body, label))
        )
    return groups


def _is_india(label: str) -> bool:
    return label.endswith(", India") or label.endswith(", IN") or label == "India"


class SmartRecruitersAdapter:
    platform: ClassVar[str] = "custom:servicenow"
    version: ClassVar[str] = "1"
    Config: ClassVar[type[CustomConfig]] = CustomConfig

    @classmethod
    def matches_url(cls, url: str) -> bool:
        return urlparse(url).hostname in {"careers.smartrecruiters.com", "jobs.smartrecruiters.com"}

    @staticmethod
    def _company(config: CustomConfig) -> str:
        company = COMPANIES.get(config.module)
        if company is None:
            raise SchemaChanged(f"No SmartRecruiters company configured for module '{config.module}'")
        return company

    async def list(self, config: CustomConfig, india: IndiaQuery, http: Fetcher) -> ListingResult:
        company = self._company(config)
        first = await http.get_text(f"{BASE}/{company}")
        pages_match = _PAGES_RE.search(first)
        if pages_match is None:
            raise SchemaChanged("SmartRecruiters career page has no data-groups-pages")
        group_pages = int(pages_match[1])
        groups = parse_groups(first)
        requests = 1
        warnings: list[dict[str, Any]] = []
        for page in range(1, group_pages):
            if requests >= config.max_pages:
                warnings.append({"code": "page_cap_reached"})
                break
            groups += parse_groups(await http.get_text(f"{BASE}/{company}/api/groups", params={"page": page}))
            requests += 1

        postings: dict[str, ListedPosting] = {}
        india_total = 0
        for group in groups:
            if not _is_india(group.label):
                continue
            india_total += group.qty
            jobs = {p.external_id: p for p in group.postings}
            page = 1
            while len(jobs) < group.qty and group.more_value and requests < config.max_pages:
                fragment = await http.get_text(
                    f"{BASE}/{company}/api/more",
                    params={"type": "location", "value": group.more_value, "page": page},
                )
                requests += 1
                new = [p for p in parse_jobs(fragment, group.label) if p.external_id not in jobs]
                if not new:
                    break
                jobs.update((p.external_id, p) for p in new)
                if len(new) < MORE_PAGE_SIZE:
                    break
                page += 1
            if len(jobs) < group.qty:
                warnings.append({"code": "group_incomplete", "location": group.label, "expected": group.qty})
            for posting in jobs.values():
                if posting.external_id in postings:  # a job listed under several Indian cities
                    postings[posting.external_id].location_texts += posting.location_texts
                else:
                    postings[posting.external_id] = posting
        return ListingResult(list(postings.values()), not warnings, requests, india_total, True, warnings)

    async def detail(self, config: CustomConfig, posting: ListedPosting, http: Fetcher) -> DetailRecord:
        page = await http.get_text(posting.url)
        description = _DESCRIPTION_RE.search(page)
        if description is None:
            raise SchemaChanged("SmartRecruiters job page has no description microdata")
        posted_at = None
        if date := _DATE_RE.search(page):
            with suppress(ValueError):
                posted_at = datetime.fromisoformat(date[1].replace("Z", "+00:00"))
        employment = _EMPLOYMENT_RE.search(page)
        location_attrs = _JOB_LOCATION_RE.search(page)
        attrs = dict(re.findall(r"(\w+)=\"([^\"]*)\"", location_attrs[1])) if location_attrs else {}
        address = html.unescape(attrs.get("formattedAddress", ""))
        return DetailRecord(
            description_html=description[1],
            location_texts=[address] if address else None,
            employment_type=parse_employment_type(employment[1].strip()) if employment else None,
            work_arrangement=_ARRANGEMENTS.get(attrs.get("workplaceType", "").lower()),
            posted_at=posted_at,
            posted_at_precision=DatePrecision.exact if posted_at else None,
        )
