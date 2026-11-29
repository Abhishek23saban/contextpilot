from pathlib import Path
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(Path(__file__).resolve().parents[2] / '.env', '.env'),
        extra='ignore',
    )
    app_env: Literal['development', 'production', 'test'] = 'development'
    app_origin: str = 'http://localhost:5173'
    database_url: str = 'sqlite:///./contextpilot.db'
    llm_base_url: str = 'https://api.openai.com/v1'
    llm_api_key: SecretStr = SecretStr('')
    llm_model: str = ''
    cookie_secure: bool = False
    session_days: int = Field(default=7, ge=1, le=30)
    stream_timeout_seconds: int = Field(default=90, ge=5, le=180)
    # Keep room for a maximum-size user message plus the fixed system instruction.
    max_context_characters: int = Field(default=48000, ge=13000, le=100000)

    @property
    def llm_configured(self) -> bool:
        return bool(self.llm_api_key.get_secret_value().strip() and self.llm_model.strip())

    @model_validator(mode='after')
    def validate_deployment(self):
        base = urlparse(self.llm_base_url)
        if base.scheme not in {'https', 'http'} or not base.netloc or base.username or base.password:
            raise ValueError('LLM_BASE_URL must be an HTTP(S) URL without credentials.')
        if base.scheme == 'http' and base.hostname not in {'localhost', '127.0.0.1', '::1'}:
            raise ValueError('LLM_BASE_URL must use HTTPS unless the provider is local.')
        origin = urlparse(self.app_origin)
        if origin.scheme not in {'http', 'https'} or not origin.netloc or origin.path not in {'', '/'}:
            raise ValueError('APP_ORIGIN must be a single HTTP(S) origin without a path.')
        self.app_origin = self.app_origin.rstrip('/')
        if self.app_env == 'production':
            if not self.llm_configured:
                raise ValueError('Production requires LLM_API_KEY and LLM_MODEL; no mock fallback exists.')
            if not self.cookie_secure or origin.scheme != 'https':
                raise ValueError('Production requires COOKIE_SECURE=true and an HTTPS APP_ORIGIN.')
            if not self.database_url.startswith('postgresql'):
                raise ValueError('Production requires PostgreSQL.')
        return self

