"""The web application: REST API, health check and the built frontend."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import api
from .config import Settings, get_settings
from .db import make_engine
from .errors import Refusal

log = logging.getLogger("dioptra")


def _lang(request: Request) -> str:
    """The frontend sends its own language first in Accept-Language; anything but Greek is English."""
    first = (request.headers.get("accept-language") or "").split(",")[0].strip().lower()
    return "el" if first.startswith("el") else "en"


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()
    logging.basicConfig(level=cfg.log_level, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    engine = make_engine(cfg.db_path)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        yield
        engine.dispose()

    app = FastAPI(title="Dioptra", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")
    app.state.settings = cfg
    app.state.engine = engine

    @app.exception_handler(Refusal)
    async def refusal(request: Request, exc: Refusal):
        mode = request.path_params.get("mode")
        return JSONResponse({"detail": exc.message(_lang(request), mode), "key": exc.key},
                            status_code=exc.status)

    @app.get("/health")
    def health():
        return {"status": "ok", "build": cfg.build}

    app.include_router(api.router)

    if cfg.static_dir.is_dir():
        app.mount("/", StaticFiles(directory=cfg.static_dir, html=True), name="ui")
    else:
        log.warning("Frontend not built: %s does not exist", cfg.static_dir)
    return app
