from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import bipa, casting, stripe_webhooks, vlm, workouts

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "Privacy-first, BIPA-compliant AI motion-coaching backend microservice. "
        "Processes anonymized 3D pose coordinate vectors and Tier-2 async VLM qualitative reports only."
    ),
)

allowed_origins = [o.strip() for o in settings.cors_allowed_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "Stripe-Signature"],
)

app.include_router(bipa.router, prefix=settings.api_prefix)
app.include_router(workouts.router, prefix=settings.api_prefix)
app.include_router(vlm.router, prefix=settings.api_prefix)
app.include_router(stripe_webhooks.router, prefix=settings.api_prefix)
app.include_router(casting.router, prefix=settings.api_prefix)


@app.get("/healthz", tags=["Operations"])
def health_check() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "fitsphere-ai-api",
        "zero_knowledge_mode": "enforced",
        "bipa_policy_version": settings.bipa_policy_version,
    }
