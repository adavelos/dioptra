"""Settings, read from DIOPTRA_* environment variables (see .env.dev and .env.prod)."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="DIOPTRA_", extra="ignore")

    env: str = "dev"
    db_path: Path = Path("data/dioptra.sqlite3")
    # Built frontend (index.html and assets). Not served when the folder does not exist.
    static_dir: Path = Path("../frontend/dist")
    # <version>-<commit> of this image, set at build time. Shown to users and stored with their feedback.
    build: str = "dev"
    # Who a request is when the gateway sent no identity: local development and the direct port only.
    local_user: str = "local"
    log_level: str = "INFO"

    @property
    def is_dev(self) -> bool:
        return self.env == "dev"


@lru_cache
def get_settings() -> Settings:
    return Settings()
