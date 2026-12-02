"""Amazon source filters, Wayfair, Deutsche Bank (beesite), IBM, Intuit (TalentBrew) and ServiceNow
(SmartRecruiters pages).

Responses are trimmed copies of real ones observed on 2026-12-02, registered in memory.
"""

import json

import pytest

from app.discovery.adapters import get_adapter
from app.discovery.adapters.amazon import BASE_URL as AMAZON_URL
from app.discovery.adapters.amazon import CORPORATE_FUNCTION, ENGINEERING_CATEGORIES
from app.discovery.adapters.base import IndiaQuery, SchemaChanged
from app.discovery.adapters.beesite import API, FIELDS, FRESHER_CAREER_LEVELS, PAGE_SIZE, TECHNOLOGY_CATEGORIES
from app.discovery.adapters.ibm import ENGINEERING_CATEGORIES as IBM_CATEGORIES
from app.discovery.adapters.ibm import SEARCH_URL, SOURCE_FIELDS
from app.discovery.adapters.wayfair import SEARCH_URL as WAYFAIR_URL
from app.discovery.configs import CustomConfig
from app.models.enums import EmploymentType, WorkArrangement
from tests.discovery_support import FixtureFetcher

INDIA = IndiaQuery()


def cfg(module: str, **options) -> CustomConfig:
    return CustomConfig(module=module, options=options)


# ───────────────────────────── Amazon source filters ─────────────────────────────


def amazon_job(job_id: int) -> dict:
    return {"id_icims": str(job_id), "title": "SDE I", "job_path": f"/en/jobs/{job_id}/sde-i", "country_code": "IND"}


def amazon_params(**extra) -> dict:
    return {"offset": 0, "result_limit": 50, "sort": "recent", "normalized_country_code[]": "IND", **extra}


@pytest.mark.parametrize(
    ("options", "filters"),
    [
        (
            {},
            {
                "is_manager[]": ["0"],
                "job_function_id[]": [CORPORATE_FUNCTION],
                "category[]": ENGINEERING_CATEGORIES,
            },
        ),
        (
            {"categories": ["software-development"]},
            {
                "is_manager[]": ["0"],
                "job_function_id[]": [CORPORATE_FUNCTION],
                "category[]": ["software-development"],
            },
        ),
        ({"exclude_managers": False, "job_function_ids": [], "categories": []}, {}),
        ({"source_filters": False, "categories": ["software-development"]}, {}),
    ],
)
async def test_amazon_source_filters_are_sent_with_the_search(options, filters):
    http = FixtureFetcher()
    response = {"hits": 1, "jobs": [amazon_job(1)]}
    http.add("GET", f"{AMAZON_URL}/en/search.json", response, params=amazon_params(**filters))
    result = await get_adapter("custom", "amazon").list(cfg("amazon", **options), INDIA, http)
    assert result.complete and [p.external_id for p in result.postings] == ["1"]


# ───────────────────────────── Wayfair ─────────────────────────────

WAYFAIR_BODY = {
    "categoryIds": [],
    "teamIds": [],
    "locationIds": [],
    "countryIds": [10],
    "teamCategoryIds": [],
    "stateIds": [],
    "selectedJobTypeIds": [],
    "keywords": "",
}


def wayfair_job(eid: str, title: str, **extra):
    return {
        "id": 1,
        "eid": eid,
        "requisitionId": eid,
        "title": title,
        "description": f"<p>{title} in Bengaluru</p>",
        "createdDate": "2026-10-21T03:45:50.627000",
        "lastUpdatedDate": "2026-10-29T05:16:52.373000",
        "isActive": True,
        "isHidden": False,
        "jobTypeDisplayName": "Full-time",
        "location": {"name": "Bangalore, IND", "city": "Bangalore", "country": "India", "state": ""},
        "category": {"name": "Product Management"},
        "applyLink": f"https://wayfair.avature.net/en_US/careers?folderId={eid}",
        "system": 2,
        "minSalaryRange": 0,
        "maxSalaryRange": 0,
        "currencyType": "INR",
        **extra,
    }


async def test_wayfair_single_request_with_full_detail():
    http = FixtureFetcher().add(
        "POST",
        WAYFAIR_URL,
        {"jobListData": [wayfair_job("20947", "Senior Product Manager"), wayfair_job("21717", "Software Engineer II")]},
        json_body=WAYFAIR_BODY,
    )
    adapter = get_adapter("custom", "wayfair")
    result = await adapter.list(cfg("wayfair"), INDIA, http)
    assert result.complete and result.used_source_india_filter and len(http.calls) == 1
    first = result.postings[0]
    assert first.url == "https://www.wayfair.com/careers/job/senior-product-manager/2-20947"
    assert first.country_codes == ["IN"] and first.location_texts == ["Bangalore, India"]
    assert first.employment_type == EmploymentType.full_time and first.has_full_detail
    detail = await adapter.detail(cfg("wayfair"), first, http)
    assert len(http.calls) == 1
    assert "Bengaluru" in detail.description_html
    assert detail.apply_url.startswith("https://wayfair.avature.net/")
    assert detail.salary_text is None  # 0..0 range is not a salary


async def test_wayfair_hidden_jobs_make_run_incomplete():
    http = FixtureFetcher().add(
        "POST", WAYFAIR_URL, {"jobListData": [wayfair_job("1", "A", isHidden=True)]}, json_body=WAYFAIR_BODY
    )
    result = await get_adapter("custom", "wayfair").list(cfg("wayfair"), INDIA, http)
    assert not result.complete and result.postings == []


async def test_wayfair_schema_change():
    http = FixtureFetcher().add("POST", WAYFAIR_URL, {"error": "nope"}, json_body=WAYFAIR_BODY)
    with pytest.raises(SchemaChanged):
        await get_adapter("custom", "wayfair").list(cfg("wayfair"), INDIA, http)


# ───────────────────────────── Deutsche Bank ─────────────────────────────


def beesite_params(
    page: int,
    levels: list[int] | None = FRESHER_CAREER_LEVELS,
    categories: list[int] | None = TECHNOLOGY_CATEGORIES,
) -> dict:
    criteria = [{"CriterionName": "PositionLocation.Country", "CriterionValue": 81}]
    if levels:
        criteria.append({"CriterionName": "CareerLevel.Code", "CriterionValue": levels})
    if categories:
        criteria.append({"CriterionName": "ProfessionCategory.Code", "CriterionValue": categories})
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
    return {"data": json.dumps(query, separators=(",", ":"))}


def beesite_item(job_id: int):
    return {
        "MatchedObjectId": str(job_id),
        "MatchedObjectDescriptor": {
            "PositionID": str(job_id),
            "PositionTitle": f"Engineer {job_id}",
            "PositionURI": f"/index.php?ac=jobad&id={job_id}",
            "PositionLocation": [{"CityName": "Pune", "CountryName": "Indien"}],
            "PublicationStartDate": "2026-12-01",
        },
    }


async def test_deutsche_bank_paginates_and_fetches_detail():
    total = PAGE_SIZE + 2
    http = FixtureFetcher()
    for page, ids in enumerate((range(PAGE_SIZE), range(PAGE_SIZE, total))):
        result = {"SearchResultCount": len(ids), "SearchResultCountAll": total}
        result["SearchResultItems"] = [beesite_item(1000 + i) for i in ids]
        http.add("GET", f"{API}/search/", {"SearchResult": result}, params=beesite_params(page))
    adapter = get_adapter("custom", "deutsche_bank")
    result = await adapter.list(cfg("deutsche_bank"), INDIA, http)
    assert result.complete and result.pages_fetched == 2 and len(result.postings) == total
    posting = result.postings[0]
    assert posting.url == "https://careers.db.com/professionals/search-roles/#/professional/job/1000"
    assert posting.location_texts == ["Pune, India"] and posting.country_codes == ["IN"]
    assert not posting.has_full_detail
    http.add(
        "GET",
        f"{API}/jobhtml/1000.json",
        {"html": "<div id='db-jobad'><h1>Engineer</h1></div>", "apply_uri": "https://db.wd3.myworkdayjobs.com/x/apply"},
    )
    detail = await adapter.detail(cfg("deutsche_bank"), posting, http)
    assert "db-jobad" in detail.description_html and detail.apply_url.endswith("/apply")


@pytest.mark.parametrize(
    ("options", "levels", "categories"),
    [
        ({"career_levels": [1]}, [1], TECHNOLOGY_CATEGORIES),
        ({"profession_categories": [1328, 1335]}, FRESHER_CAREER_LEVELS, [1328, 1335]),
        ({"source_filters": False}, None, None),
        ({"career_levels": [], "profession_categories": []}, None, None),
    ],
)
async def test_deutsche_bank_source_filter_options(options, levels, categories):
    http = FixtureFetcher()
    result = {"SearchResultCount": 1, "SearchResultCountAll": 1, "SearchResultItems": [beesite_item(7)]}
    http.add("GET", f"{API}/search/", {"SearchResult": result}, params=beesite_params(0, levels, categories))
    listed = await get_adapter("custom", "deutsche_bank").list(cfg("deutsche_bank", **options), INDIA, http)
    assert listed.complete and [p.external_id for p in listed.postings] == ["7"]


# ───────────────────────────── IBM ─────────────────────────────


def ibm_body(page: int, categories: list[str] | None = IBM_CATEGORIES) -> dict:
    must: list[dict] = [{"term": {"field_keyword_05": "India"}}]
    if categories:
        must.append({"terms": {"field_keyword_08": categories}})
    return {
        "appId": "careers",
        "scopes": ["careers2"],
        "query": {"bool": {"must": must}},
        "size": 100,
        "from": page * 100,
        "sort": [{"_id": "asc"}],
        "lang": "zz",
        "_source": SOURCE_FIELDS,
    }


def ibm_hit(job_id: int, arrangement: str = "Hybrid"):
    return {
        "_id": f"doc{job_id}",
        "_source": {
            "url": f"https://careers.ibm.com/careers/JobDetail?jobId={job_id}",
            "title": "Application Developer-SAP ABAP HANA",
            "description": "A career in IBM Consulting...",
            "dcdate": "2026-11-17",
            "field_keyword_05": "India",
            "field_keyword_08": "Software Engineering",
            "field_keyword_17": arrangement,
            "field_keyword_18": "Entry Level",
            "field_keyword_19": "Bangalore, IN",
        },
    }


async def test_ibm_lists_excerpts_and_tolerates_repeats_from_index_churn():
    hits = [ibm_hit(1), ibm_hit(2, "Remote"), ibm_hit(2, "Remote")]  # doc 2 repeated across a page boundary
    http = FixtureFetcher().add(
        "POST", SEARCH_URL, {"hits": {"total": {"value": 3}, "hits": hits}}, json_body=ibm_body(0)
    )
    adapter = get_adapter("custom", "ibm")
    result = await adapter.list(cfg("ibm"), INDIA, http)
    assert result.complete and [p.external_id for p in result.postings] == ["1", "2"]
    assert result.warnings == [{"code": "repeated_listing", "count": 1}]
    first, second = result.postings
    assert first.country_codes == ["IN"] and first.location_texts == ["Bangalore, IN"] and first.has_full_detail
    assert second.remote is True
    detail = await adapter.detail(cfg("ibm"), first, http)
    assert len(http.calls) == 1
    assert "Entry Level" in detail.description_html and detail.work_arrangement == WorkArrangement.hybrid


async def test_ibm_invalid_row_marks_incomplete():
    bad = {"_source": {"url": "https://example.com/job", "title": "x"}}
    http = FixtureFetcher().add(
        "POST", SEARCH_URL, {"hits": {"total": {"value": 2}, "hits": [ibm_hit(1), bad]}}, json_body=ibm_body(0)
    )
    result = await get_adapter("custom", "ibm").list(cfg("ibm"), INDIA, http)
    assert not result.complete and len(result.postings) == 1


@pytest.mark.parametrize(
    ("options", "categories"),
    [({"categories": ["Software Engineering"]}, ["Software Engineering"]), ({"source_filters": False}, None)],
)
async def test_ibm_category_filter_options(options, categories):
    body = {"hits": {"total": {"value": 1}, "hits": [ibm_hit(1)]}}
    http = FixtureFetcher().add("POST", SEARCH_URL, body, json_body=ibm_body(0, categories))
    result = await get_adapter("custom", "ibm").list(cfg("ibm", **options), INDIA, http)
    assert result.complete and [p.external_id for p in result.postings] == ["1"]


# ───────────────────────────── Intuit (TalentBrew) ─────────────────────────────

INTUIT = "https://jobs.intuit.com/location/india-jobs/27595/1269750/2"


def talentbrew_page(jobs: list[tuple[str, str]], pages: int = 2, total: int = 3) -> str:
    items = "".join(
        f'<li data-intuit-jobid="{req}"><a href="/job/bengaluru/{title.lower().replace(" ", "-")}/27595/{jid}" '
        f'data-job-id="{req}" class="sr-item" data-title="{title}"><h2>{title}</h2>'
        f'<span class="job-location">Bangalore, India</span></a></li>'
        for jid, title, req in [(j, t, str(int(j) % 100000)) for j, t in jobs]
    )
    return (
        f'<section data-total-results="{total}" data-total-job-results="{total}" data-total-pages="{pages}" '
        f'data-current-page="1" data-records-per-page="15"><ul class="search-list">{items}</ul></section>'
    )


async def test_intuit_pages_location_listing_and_reads_jsonld():
    http = FixtureFetcher()
    http.add(
        "GET", INTUIT, talentbrew_page([("103983105840", "Staff Engineer"), ("103959605936", "SWE 1, Data &amp; AI")])
    )
    http.add("GET", f"{INTUIT}/2", talentbrew_page([("103959605904", "Software Engineer 2")]))
    adapter = get_adapter("custom", "intuit")
    result = await adapter.list(cfg("intuit"), INDIA, http)
    assert result.complete and result.pages_fetched == 2 and result.source_total == 3
    titles = [p.title for p in result.postings]
    assert titles == ["Staff Engineer", "SWE 1, Data & AI", "Software Engineer 2"]
    first = result.postings[0]
    assert first.url == "https://jobs.intuit.com/job/bengaluru/staff-engineer/27595/103983105840"
    assert first.country_codes == ["IN"] and first.location_texts == ["Bangalore, India"]
    jsonld = {
        "@type": "JobPosting",
        "description": "<p>Build things</p>",
        "datePosted": "2026-11-30",
        "employmentType": "Full-Time",
        "identifier": {"@type": "PropertyValue", "name": "Job ID", "value": "25212"},
    }
    http.add("GET", first.url, f'<html><script type="application/ld+json">{json.dumps(jsonld)}</script></html>')
    detail = await adapter.detail(cfg("intuit"), first, http)
    assert detail.description_html == "<p>Build things</p>"
    assert detail.employment_type == EmploymentType.full_time and detail.requisition_id == "25212"
    assert detail.posted_at.isoformat().startswith("2026-11-30")


async def test_intuit_missing_paging_metadata_is_schema_change():
    http = FixtureFetcher().add("GET", INTUIT, "<html>maintenance</html>")
    with pytest.raises(SchemaChanged):
        await get_adapter("custom", "intuit").list(cfg("intuit"), INDIA, http)


# ───────────────────────────── ServiceNow (SmartRecruiters pages) ─────────────────────────────

SR = "https://careers.smartrecruiters.com/ServiceNow"


def slug(title: str) -> str:
    return title.lower().replace(" ", "-")


def sr_job(job_id: int, title: str, req: str) -> str:
    return (
        f'<li class="opening-job"><a href="https://jobs.smartrecruiters.com/ServiceNow/{job_id}-{slug(title)}" '
        f'aria-label="{title} - {req}" class="link--block details js-job-ad-link">'
        f'<h4 class="details-title job-title">{title}</h4></a></li>'
    )


def sr_group(label: str, qty: int, jobs: str, value: str | None = None) -> str:
    more = (
        f'<li class="js-more-container"><a data-page="0" data-value="{value}" data-type="location" '
        f'data-more="/ServiceNow/api/more" href="?page=0" class="link details-desc js-more">See more</a></li>'
        if value
        else ""
    )
    return (
        f'<section data-qty="{qty}" class="openings-section js-group"><header><h3 class="opening-title">{label}</h3>'
        f'</header><ul class="opening-jobs">{jobs}{more}</ul></section>'
    )


async def test_servicenow_expands_only_india_groups():
    first = (
        '<div data-groups-pages="2" data-page="0" data-more="/ServiceNow/api/groups" class="js-openings-load">'
        + sr_group("Austin, Texas", 30, sr_job(1, "Account Executive", "JB0000001"), "Austin%2C%20TX")
        + sr_group(
            "Bangalore, India",
            12,
            "".join(sr_job(100 + i, f"Engineer {i}", f"JB10000{i:02}") for i in range(9)),
            "Bangalore%2C%20IN",
        )
        + "</div>"
    )
    http = FixtureFetcher()
    http.add("GET", SR, first)
    http.add(
        "GET", f"{SR}/api/groups", sr_group("Hyderabad, India", 1, sr_job(200, "SRE", "JB2000000")), params={"page": 1}
    )
    more = "".join(sr_job(100 + i, f"Engineer {i}", f"JB10000{i:02}") for i in range(9, 12))
    http.add("GET", f"{SR}/api/more", more, params={"type": "location", "value": "Bangalore, IN", "page": 1})
    adapter = get_adapter("custom", "servicenow")
    result = await adapter.list(cfg("servicenow"), INDIA, http)
    assert result.complete and result.source_total == 13 and len(result.postings) == 13
    assert len(http.calls) == 3  # Austin is never expanded
    eng = result.postings[0]
    assert eng.external_id == "100" and eng.requisition_id == "JB1000000"
    assert eng.location_texts == ["Bangalore, India"] and eng.country_codes == ["IN"]

    page = (
        '<meta itemprop="datePosted" content="2026-11-23T06:03:19.685Z">'
        '<spl-job-location formattedAddress="560071 Bangalore, India" workplaceType="hybrid"></spl-job-location>'
        '<li class="job-detail" itemprop="employmentType">Full-time</li>'
        '<div class="job-sections"><div itemprop="description">'
        '<section class="job-section" id="st-jobDescription"><p>Run infra</p></section>'
        "</div></div></main>"
    )
    http.add("GET", eng.url, page)
    detail = await adapter.detail(cfg("servicenow"), eng, http)
    assert "Run infra" in detail.description_html
    assert detail.work_arrangement == WorkArrangement.hybrid and detail.employment_type == EmploymentType.full_time
    assert detail.location_texts == ["560071 Bangalore, India"]


async def test_servicenow_short_india_group_is_incomplete():
    first = '<div data-groups-pages="1">' + sr_group("Pune, India", 5, sr_job(1, "Analyst", "JB0000001")) + "</div>"
    http = FixtureFetcher().add("GET", SR, first)
    result = await get_adapter("custom", "servicenow").list(cfg("servicenow"), INDIA, http)
    assert not result.complete and result.warnings[0]["code"] == "group_incomplete"
