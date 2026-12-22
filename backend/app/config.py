from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "FitSphere AI API"
    environment: str = "development"
    api_prefix: str = "/v1"

    # Database
    database_url: str = "postgresql+psycopg://fitsphere:fitsphere@localhost:5432/fitsphere_ai"

    # Stripe Billing
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_trainee_monthly: str = "price_trainee_monthly_1499"
    stripe_price_trainee_annual: str = "price_trainee_annual_8999"
    stripe_price_trainer_pro: str = "price_trainer_pro_4900"

    # BIPA Compliance
    bipa_policy_version: str = "1.0.0"
    bipa_max_retention_days: int = 1095  # 3 years (740 ILCS 14/)

    # Paywall CRO Policy
    paywall_workout_cooldown: int = 3
    freemium_daily_set_limit: int = 3

    # Tier-2 VLM Qualitative Engine
    vlm_target_latency_ms_min: int = 800
    vlm_target_latency_ms_max: int = 1500
    vlm_provider_endpoint: str = ""
    vlm_api_key: str = ""

    # Auth / Sessions (Override JWT_SECRET in production!)
    jwt_secret: str = "fitsphere-dev-secret-change-in-production"
    jwt_exp_hours: int = 24 * 7

    # CORS
    cors_allowed_origins: str = "http://localhost:3000,https://fitsphere.ai"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
