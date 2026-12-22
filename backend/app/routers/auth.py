"""Lightweight, zero-dependency JWT + scrypt Auth router.
Provides real user registration, password login, and Bearer token verification
against platform_profiles.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
import uuid
from typing import Any

from fastapi import APIRouter, Header, HTTPException, status
from pydantic import BaseModel, Field

from app.config import get_settings
from app.social_db import _LOCK, get_conn, init_social_db, now_iso

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(raw: str) -> bytes:
    pad = "=" * (-len(raw) % 4)
    return base64.urlsafe_b64decode((raw + pad).encode("ascii"))


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1)
    return f"scrypt${salt}${dk.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored or not stored.startswith("scrypt$"):
        return False
    parts = stored.split("$")
    if len(parts) != 3:
        return False
    _, salt, expected_hex = parts
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1)
    return hmac.compare_digest(dk.hex(), expected_hex)


def create_jwt(user_id: str, email: str) -> str:
    settings = get_settings()
    header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    exp = int(time.time()) + settings.jwt_exp_hours * 3600
    payload = _b64url(
        json.dumps({"sub": user_id, "email": email, "exp": exp}, separators=(",", ":")).encode()
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(settings.jwt_secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url(sig)}"


def decode_jwt(token: str) -> dict[str, Any]:
    settings = get_settings()
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token format.")
    header, payload, sig = parts
    signing_input = f"{header}.{payload}".encode("ascii")
    expected = _b64url(
        hmac.new(settings.jwt_secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    )
    if not hmac.compare_digest(sig, expected):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token signature.")
    try:
        claims = json.loads(_b64url_decode(payload).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload.") from exc
    if int(claims.get("exp", 0)) < int(time.time()):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expired.")
    return claims


def _profile_dict(row: Any) -> dict[str, Any]:
    return {
        "user_id": row["user_id"],
        "name": row["name"],
        "handle": row["handle"],
        "email": row["email"],
        "avatar_url": row["avatar_url"],
        "bio": row["bio"] or "",
        "fitness_interests": json.loads(row["fitness_interests"] or "[]"),
        "fitness_goals": row["fitness_goals"] or "",
        "tier": row["tier"],
        "guild": row["guild"] or "FitSphere Guild",
        "global_rank": row["global_rank"],
        "lifetime_reps": row["lifetime_reps"],
        "lifetime_tonnage_kg": row["lifetime_tonnage_kg"],
        "streak_days": row["streak_days"],
        "avg_form_score": round(float(row["avg_form_score"]), 1),
        "consistency_index": row["consistency_index"],
        "readiness_score": row["readiness_score"],
        "daily_points": row["daily_points"],
        "is_friend": bool(row["is_friend"]),
        "updated_at": row["updated_at"],
    }


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=6, max_length=128)
    handle: str | None = Field(default=None, max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=1, max_length=128)


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest) -> dict[str, Any]:
    init_social_db()
    email = payload.email.strip().lower()
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email address required.")
    base_handle = (payload.handle or email.split("@")[0]).strip().lstrip("@").lower().replace(" ", "_")
    handle = f"@{base_handle}"
    user_id = f"u-{uuid.uuid4().hex[:8]}"
    pw_hash = hash_password(payload.password)
    ts = now_iso()

    with _LOCK:
        conn = get_conn()
        try:
            existing = conn.execute(
                "SELECT 1 FROM platform_profiles WHERE LOWER(email) = ?", (email,)
            ).fetchone()
            if existing:
                raise HTTPException(status_code=409, detail="Email is already registered.")
            # Guarantee unique handle
            if conn.execute("SELECT 1 FROM platform_profiles WHERE handle = ?", (handle,)).fetchone():
                handle = f"{handle}_{uuid.uuid4().hex[:4]}"

            conn.execute(
                """
                INSERT INTO platform_profiles (
                    user_id, name, handle, email, avatar_url, bio, fitness_interests,
                    fitness_goals, tier, guild, global_rank, lifetime_reps,
                    lifetime_tonnage_kg, streak_days, avg_form_score, consistency_index,
                    readiness_score, daily_points, is_friend, updated_at, password_hash
                ) VALUES (?, ?, ?, ?, NULL, '', '["Squats & Mobility"]', '', 'Trial',
                          'FitSphere Community', 25, 0, 0.0, 1, 90.0, 80, 85, 0, 0, ?, ?)
                """,
                (user_id, payload.name.strip(), handle, email, ts, pw_hash),
            )
            conn.commit()
            row = conn.execute(
                "SELECT * FROM platform_profiles WHERE user_id = ?", (user_id,)
            ).fetchone()
        finally:
            conn.close()

    token = create_jwt(user_id, email)
    return {"access_token": token, "token_type": "bearer", "user": _profile_dict(row)}


@router.post("/login")
def login(payload: LoginRequest) -> dict[str, Any]:
    init_social_db()
    email = payload.email.strip().lower()
    with _LOCK:
        conn = get_conn()
        try:
            row = conn.execute(
                "SELECT * FROM platform_profiles WHERE LOWER(email) = ?", (email,)
            ).fetchone()
        finally:
            conn.close()

    if row is None or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_jwt(row["user_id"], row["email"])
    return {"access_token": token, "token_type": "bearer", "user": _profile_dict(row)}


@router.get("/me")
def get_me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    init_social_db()
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Bearer token required.")
    token = authorization.split(" ", 1)[1].strip()
    claims = decode_jwt(token)
    user_id = claims.get("sub")
    with _LOCK:
        conn = get_conn()
        try:
            row = conn.execute(
                "SELECT * FROM platform_profiles WHERE user_id = ?", (user_id,)
            ).fetchone()
        finally:
            conn.close()
    if row is None:
        raise HTTPException(status_code=404, detail="User not found.")
    return _profile_dict(row)
