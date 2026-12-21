import secrets
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import BeforeValidator, EmailStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# shopsphere_backend/ (the folder that holds .env)
BASE_DIR = Path(__file__).resolve().parents[2]


def parse_cors(v: Any) -> list[str] | str:
    """Accept either a JSON list or a comma-separated string of origins."""
    if isinstance(v, str) and not v.startswith("["):
        return [origin.strip() for origin in v.split(",") if origin.strip()]
    if isinstance(v, list | str):
        return v
    raise ValueError(v)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_ignore_empty=True,
        extra="ignore",
    )

    PROJECT_NAME: str = "ShopSphere API"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: Literal["local", "staging", "production"] = "local"

    # Security
    SECRET_KEY: str = secrets.token_urlsafe(32)
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 8  # 8 days

    # Database: SQLite by default, e.g. postgresql+psycopg://user:pass@localhost/shopsphere
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'shopsphere.db').as_posix()}"

    # Frontend origins allowed to call the API (Next.js dev server by default)
    BACKEND_CORS_ORIGINS: Annotated[list[str] | str, BeforeValidator(parse_cors)] = [
        "http://localhost:3000"
    ]

    # Admin account created on first start-up
    FIRST_SUPERUSER: EmailStr = "admin@shopsphere.com"
    FIRST_SUPERUSER_PASSWORD: str = "changethis"

    @property
    def cors_origins(self) -> list[str]:
        origins = self.BACKEND_CORS_ORIGINS
        if isinstance(origins, str):
            origins = [origins]
        return [origin.rstrip("/") for origin in origins]

    @model_validator(mode="after")
    def _enforce_production_secrets(self) -> "Settings":
        if self.ENVIRONMENT == "local":
            return self
        # An unset key is random per process, which breaks logins on restart or with many workers
        if "SECRET_KEY" not in self.model_fields_set or self.SECRET_KEY == "changethis":
            raise ValueError(
                "Set SECRET_KEY to a random value in .env before running outside the local environment."
            )
        if self.FIRST_SUPERUSER_PASSWORD == "changethis":
            raise ValueError(
                "FIRST_SUPERUSER_PASSWORD is still 'changethis'; set it in .env "
                "before running outside the local environment."
            )
        return self


settings = Settings()
