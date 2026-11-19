from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuração lida de variáveis de ambiente (ou do ficheiro .env)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    groq_api_key: str = ""
    database_url: str = "postgresql+psycopg2://postgres:postgres@localhost:5432/monitor"
    max_upload_mb: int = 5
    cors_origins: str = "http://localhost:3000,http://localhost:3001"
    llm_base_url: str = "https://api.groq.com/openai/v1"
    llm_model: str = "openai/gpt-oss-120b"

    # JWT
    jwt_secret: str = ""
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440  # 24 horas

    @property
    def cors_origin_list(self) -> list[str]:
        # CORS: lista separada por vírgulas, ex. "http://localhost:3000,https://app.vercel.app"
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()