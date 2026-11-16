from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuração lida de variáveis de ambiente (ou do ficheiro .env)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    openai_api_key: str = ""
    database_url: str = "postgresql+psycopg2://postgres:postgres@localhost:5432/monitor"
    max_upload_mb: int = 5
    cors_origins: str = "http://localhost:3000"

    @property
    def cors_origin_list(self) -> list[str]:
        # CORS: lista separada por vírgulas, ex. "http://localhost:3000,https://app.vercel.app"
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
