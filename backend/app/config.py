import os
import secrets
from pathlib import Path
from typing import Optional
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


_PLACEHOLDER_SECRETS = {
    "",
    "change-this-secret-key-in-production-use-256-bit-random",
    "change-this-to-a-random-256-bit-secret-key",
}


def _load_or_create_secret() -> str:
    """Use env SECRET_KEY or persist a strong random local key outside source control."""
    env_key = os.getenv("SECRET_KEY", "").strip()
    if env_key and env_key not in _PLACEHOLDER_SECRETS and len(env_key) >= 32:
        return env_key

    key_dir = Path("/app/data") if Path("/app/data").exists() else Path(".")
    key_file = key_dir / ".secret_key"
    try:
        if key_file.exists():
            stored = key_file.read_text(encoding="utf-8").strip()
            if len(stored) >= 32:
                return stored
        generated = secrets.token_urlsafe(48)
        key_file.write_text(generated, encoding="utf-8")
        return generated
    except OSError:
        return secrets.token_urlsafe(48)


class Settings(BaseSettings):
    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./changeorder.db"
    DATABASE_PATH: str = "./changeorder.db"
    BACKUP_DIR: str = "./backups"
    UPLOAD_DIR: str = "./uploads"
    STATIC_DIR: str = "./static"

    # Security
    SECRET_KEY: str = _load_or_create_secret()
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours
    ALLOW_DEMO_LOGIN: bool = True

    # CORS (LAN + localhost allowed cleanly; external sites blocked)
    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
        "http://localhost:80",
        "http://localhost",
    ]
    CORS_ORIGIN_REGEX: str = (
        r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$"
    )

    # Voice / AI Keys (optional — app starts and runs without them)
    DEEPGRAM_API_KEY: Optional[str] = None
    OPENAI_API_KEY: Optional[str] = None
    GOOGLE_TTS_CREDENTIALS: Optional[str] = None

    # Optional SMTP for verification & password reset emails
    SMTP_HOST: Optional[str] = None
    SMTP_PORT: int = 587
    SMTP_USER: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    SMTP_FROM: str = "no-reply@shilpi.local"

    # App
    APP_ENV: str = "development"
    DEBUG: bool = True

    @field_validator("SECRET_KEY", mode="before")
    @classmethod
    def _ensure_non_empty_secret(cls, v: Optional[str]) -> str:
        val = (v or "").strip() if isinstance(v, str) else ""
        if val and val not in _PLACEHOLDER_SECRETS and len(val) >= 32:
            return val
        return _load_or_create_secret()

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


settings = Settings()
