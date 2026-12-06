# syntax=docker/dockerfile:1
# Dioptra: the API and the built web UI in one container. Build from the repository root.

# ---- frontend: build the Vue app to static files ----
FROM node:22-slim AS ui
WORKDIR /ui
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- backend: install locked dependencies into /app/.venv ----
FROM python:3.12-slim AS builder
COPY --from=ghcr.io/astral-sh/uv:0.11.26 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never UV_PROJECT_ENVIRONMENT=/app/.venv
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/src/ ./src/
RUN uv sync --frozen --no-dev --no-editable

# ---- runtime ----
FROM python:3.12-slim AS runtime
ARG APP_UID=1000
ARG APP_GID=1000
# <version>-<commit>, set by ./make.sh deploy; shown under the user's name and stored with feedback.
ARG DIOPTRA_BUILD=dev
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
    DIOPTRA_ENV=prod DIOPTRA_DB_PATH=/data/dioptra.sqlite3 DIOPTRA_STATIC_DIR=/app/static \
    DIOPTRA_BUILD=${DIOPTRA_BUILD}
RUN groupadd --gid ${APP_GID} dioptra \
    && useradd --uid ${APP_UID} --gid dioptra --no-create-home --shell /usr/sbin/nologin dioptra \
    && mkdir -p /data && chown dioptra:dioptra /data
WORKDIR /app
COPY --from=builder /app/.venv /app/.venv
COPY --from=ui /ui/dist /app/static
USER dioptra
EXPOSE 8006
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["python", "-c", "import sys, urllib.request; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8006/health', timeout=4).status == 200 else 1)"]
CMD ["uvicorn", "dioptra.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8006", "--proxy-headers", "--forwarded-allow-ips", "*"]
