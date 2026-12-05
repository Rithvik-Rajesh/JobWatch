import asyncio
import contextlib
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse, Response
from fastapi.staticfiles import StaticFiles

from app.applications.router import router as applications_router
from app.ats.router import router as ats_router
from app.companies.router import router as companies_router
from app.core import auth
from app.core.config import get_settings
from app.core.db import dispose_engine
from app.core.errors import install_error_handlers
from app.core.logging import configure_logging
from app.dashboard.router import router as dashboard_router
from app.extension.router import router as extension_router
from app.health.router import probe_router
from app.health.router import router as health_router
from app.integrations.router import router as integrations_router
from app.interview.router import router as interview_router
from app.jobs.router import router as jobs_router
from app.reminders.router import router as reminders_router
from app.resume.router import router as resume_router
from app.settings.router import router as settings_router
from app.sites.fetch_all import router as fetch_router
from app.sites.router import router as sites_router
from app.sites.schedule import router as schedule_router
from app.sites.schedule import run_forever as run_fetch_schedule
from app.sites.watchlist import router as watchlist_router
from app.sources.router import router as sources_router
from app.statuses.router import router as statuses_router

API_PREFIX = "/api/v1"
UI_DIST = Path(__file__).parents[2] / "frontend" / "dist"  # built by `make ui`


def install_ui(app: FastAPI, dist: Path = UI_DIST) -> None:
    app.mount("/assets", StaticFiles(directory=dist / "assets", check_dir=False), name="ui-assets")

    @app.get("/", include_in_schema=False)
    @app.get("/settings", include_in_schema=False)
    @app.get("/resume", include_in_schema=False)
    @app.get("/ats", include_in_schema=False)
    @app.get("/nova", include_in_schema=False)
    async def index() -> Response:
        page = dist / "index.html"
        if not page.is_file():
            return PlainTextResponse(
                "The UI is not built yet. Run `make ui` from the repository root.", status_code=503
            )
        # Asset names are hashed, so only the page itself must be revalidated.
        return FileResponse(page, headers={"Cache-Control": "no-cache"})


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure_logging()
    # Daily scheduled fetches (Settings → Fetch schedule). Off in tests, which drive `schedule.tick` directly.
    scheduler = None if get_settings().env == "test" else asyncio.create_task(run_fetch_schedule())
    yield
    if scheduler:
        scheduler.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await scheduler
    await dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="JobWatch API", version="0.1.0", lifespan=lifespan)
    install_error_handlers(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    api = APIRouter(prefix=API_PREFIX)
    for r in (
        auth.router,
        jobs_router,
        applications_router,
        reminders_router,
        companies_router,
        sites_router,
        watchlist_router,
        fetch_router,
        schedule_router,
        integrations_router,
        statuses_router,
        settings_router,
        sources_router,
        dashboard_router,
        resume_router,
        ats_router,
        interview_router,
        extension_router,
        health_router,
    ):
        api.include_router(r)
    app.include_router(api)
    app.include_router(probe_router)

    install_ui(app)

    return app


app = create_app()
