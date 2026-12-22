from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.routers import auth, bipa, casting, platform, stripe_webhooks, vlm, workouts
from app.social_db import UPLOAD_DIR, init_social_db

settings = get_settings()
init_social_db()

app = FastAPI(
    title=settings.app_name,
    version="1.1.0",
    description=(
        "Privacy-first, BIPA-compliant AI motion-coaching backend microservice. "
        "Supports Profiles, Workout Videos, Community Posts, Challenges, "
        "Message Requests, Daily Fitness Games, AI Fitness Advisor & Casting."
    ),
)

allowed_origins = [o.strip() for o in settings.cors_allowed_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Stripe-Signature"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

app.include_router(auth.router, prefix=settings.api_prefix)
app.include_router(bipa.router, prefix=settings.api_prefix)
app.include_router(workouts.router, prefix=settings.api_prefix)
app.include_router(vlm.router, prefix=settings.api_prefix)
app.include_router(stripe_webhooks.router, prefix=settings.api_prefix)
app.include_router(casting.router, prefix=settings.api_prefix)
app.include_router(platform.router, prefix=settings.api_prefix)


@app.get("/", tags=["Operations"])
def root() -> dict[str, str]:
    return {
        "service": "FitSphere AI API",
        "status": "ok",
        "docs": "/docs",
        "health": "/healthz",
        "web_ui": "http://localhost:3000",
    }


@app.get("/healthz", tags=["Operations"])
def health_check() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "fitsphere-ai-api",
        "zero_knowledge_mode": "enforced",
        "bipa_policy_version": settings.bipa_policy_version,
    }
