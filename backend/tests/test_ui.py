from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import install_ui


def client(dist):
    app = FastAPI()
    install_ui(app, dist)
    return TestClient(app)


def test_serves_built_ui(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app.js").write_text("console.log(1)")
    (tmp_path / "index.html").write_text("<title>JobWatch</title>")
    ui = client(tmp_path)
    for path in ("/", "/settings"):
        assert "JobWatch" in ui.get(path).text
    assert ui.get("/assets/app.js").status_code == 200


def test_explains_how_to_build_when_missing(tmp_path):
    response = client(tmp_path).get("/")
    assert response.status_code == 503
    assert "make ui" in response.text
