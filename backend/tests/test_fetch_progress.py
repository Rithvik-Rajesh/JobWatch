from app.sites import fetch_all


def test_live_progress_counts_rules_ai_and_storage():
    fetch_all._state = fetch_all._fresh_state()
    fetch_all._record_progress("Acme", {"stage": "listed", "count": 3})
    fetch_all._record_progress(
        "Acme",
        {"stage": "classified", "title": "Graduate Engineer", "provider": "rules:title-acceptance", "verdict": True},
    )
    fetch_all._record_progress(
        "Acme",
        {"stage": "classified", "title": "Engineer", "provider": "ollama:gemma3:4b", "verdict": None},
    )
    fetch_all._record_progress("Acme", {"stage": "stored", "title": "Engineer"})

    assert fetch_all._state["jobs_found"] == 3
    assert fetch_all._state["jobs_classified"] == 2
    assert fetch_all._state["rules_checked"] == 1
    assert fetch_all._state["ai_checked"] == 1
    assert fetch_all._state["stored_jobs"] == 1
    assert [item["stage"] for item in fetch_all._state["activity"]] == ["classified", "classified", "stored"]


def test_review_window_lists_only_jobs_confirmed_in_india():
    fetch_all._state = fetch_all._fresh_state()
    fetch_all._record_progress("Acme", {"stage": "stored", "job_id": 1, "title": "A", "scope": "in_scope"})
    fetch_all._record_progress("Acme", {"stage": "stored", "job_id": 2, "title": "B", "scope": "unknown"})
    assert [job["job_id"] for job in fetch_all._state["jobs"]] == [1]


def test_review_window_lists_each_job_once():
    fetch_all._state = fetch_all._fresh_state()
    for _ in range(2):
        fetch_all._record_progress("Acme", {"stage": "stored", "job_id": 1, "title": "A", "scope": "in_scope"})
    assert [job["job_id"] for job in fetch_all._state["jobs"]] == [1]
