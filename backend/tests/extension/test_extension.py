# ruff: noqa: RUF001
BEARER = {"Authorization": "Bearer test-capture-token"}
PROFILE = {
    "name": "Asha Rao",
    "links": [
        {"text": "+91 90000 00000", "url": ""},
        {"text": "asha@example.com", "url": "mailto:asha@example.com"},
        {"text": "linkedin.com/in/asha", "url": "https://linkedin.com/in/asha"},
        {"text": "github.com/asha", "url": "https://github.com/asha"},
        {"text": "asha.dev", "url": "https://asha.dev"},
    ],
    "summary": "Backend **engineer**.",
    "education": [
        {"school": "IIT Madras", "degree": "B.Sc in **Data Science**", "dates": "2023 – 2027", "location": "Chennai"}
    ],
}


async def test_profile_for_autofill(client, anon_client):
    await client.put("/api/v1/resume/library", json=PROFILE)
    assert (await anon_client.get("/api/v1/extension/profile")).status_code == 401
    r = await anon_client.get("/api/v1/extension/profile", headers=BEARER)
    assert r.status_code == 200, r.text
    p = r.json()
    assert (p["first_name"], p["last_name"], p["email"], p["phone"]) == (
        "Asha",
        "Rao",
        "asha@example.com",
        "+91 90000 00000",
    )
    assert p["linkedin"] == "https://linkedin.com/in/asha" and p["github"] == "https://github.com/asha"
    assert p["website"] == "https://asha.dev" and p["education"][0]["degree"] == "B.Sc in Data Science"
    assert (await anon_client.get("/api/v1/extension/ping", headers=BEARER)).json() == {"ok": True}


async def test_status_reports_whether_a_token_is_set(client):
    r = await client.get("/api/v1/extension/status")
    assert r.status_code == 200 and r.json() == {"token_configured": True}
