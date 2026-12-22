"""Integrated FitSphere AI Platform API router.
Covers:
- Athlete Profiles & Editable Settings (avatar, username, bio, interests, goals)
- Clickable Leaderboard (Global, Friends, Guilds)
- Media Uploads (photos, videos, avatars, recorded workout clips)
- Workout Video History
- Community Posts (create, like, save, share, comment)
- Challenges (create, discover, join/leave, progress & completion)
- Messages (first-time request/accept/reject workflow + accepted chats + AI Coach)
- Home Daily Fitness Tasks & LinkedIn-inspired Games (Zip, N-Queens, Quiz, ID, Sequence)
- Personalized AI Voice Fitness Advisor
"""

from __future__ import annotations

import json
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Literal

import httpx
from fastapi import APIRouter, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field

from app.config import get_settings
from app.social_db import UPLOAD_DIR, _LOCK, get_conn, init_social_db, now_iso

router = APIRouter(tags=["Platform Features"])

ALLOWED_UPLOAD_EXTS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".gif",
    ".mp4",
    ".webm",
    ".mov",
    ".m4v",
}
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB


def _row_to_profile(row: Any) -> dict[str, Any]:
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


def _safe_handle(raw: str) -> str:
    clean = raw.strip().lstrip("@").lower().replace(" ", "_")
    return f"@{clean}" if clean else "@athlete"


def _build_advisor_reply(prompt: str, profile: dict[str, Any], video_count: int) -> dict[str, Any]:
    p = prompt.lower()
    interests = ", ".join(profile.get("fitness_interests") or ["Mobility", "Strength"])
    goals = profile.get("fitness_goals") or "improve form consistency"
    streak = profile.get("streak_days", 0)
    form_score = profile.get("avg_form_score", 90.0)
    readiness = profile.get("readiness_score", 85)

    if any(k in p for k in ("squat", "knee", "depth", "ankle", "valgus")):
        reply = (
            f"Based on your {form_score}% form score, focus on 2×45s banded ankle dorsiflexion drills before Air Squats. "
            "Aim for knees tracking over your second toe and pause 1 second right at 90°. Keep your chest tall through the ascent."
        )
        short = "Sink slow, knees out."
        recs = [
            {"exercise": "squats", "label": "Tempo Air Squats", "detail": "3 × 10 reps · 3s descent"},
            {"exercise": "planks", "label": "Braced Core Hold", "detail": "2 × 45s between sets"},
        ]
    elif any(k in p for k in ("push", "chest", "elbow", "arm", "shoulder")):
        reply = (
            f"With readiness at {readiness}/100, run 3×12 Push-ups with elbows tucked around 45° to avoid flare above 75°. "
            "Squeeze glutes to prevent hip sag. Follow with gentle scapular push-ups to lock shoulder stability."
        )
        short = "Tuck elbows, brace hips."
        recs = [
            {"exercise": "pushups", "label": "Strict Push-ups", "detail": "3 × 12 reps · 45° tuck"},
            {"exercise": "pullups", "label": "Dead-Hang Pull-ups", "detail": "3 × 6 reps · controlled"},
        ]
    elif any(k in p for k in ("pull", "back", "lat", "hang", "kip")):
        reply = (
            "Start every Pull-up from a full dead hang (elbow >= 160°) with scapular depression before bending the elbows. "
            "Pause briefly at the top to eliminate kipping momentum and build clean vertical strength."
        )
        short = "Full hang, zero kip."
        recs = [
            {"exercise": "pullups", "label": "Dead-Hang Pull-ups", "detail": "4 × 5 strict reps"},
            {"exercise": "planks", "label": "Hollow Body Plank", "detail": "2 × 45s core lock"},
        ]
    elif any(k in p for k in ("core", "abs", "plank", "crunch", "neck")):
        reply = (
            "Keep your hip line steady between 165° and 195° during Planks — exhale slowly through your ribs. "
            "For Crunches, curl the ribcage smoothly while keeping your neck completely relaxed."
        )
        short = "Brace core, relax neck."
        recs = [
            {"exercise": "planks", "label": "Aligned Plank Hold", "detail": "3 × 60s isometric"},
            {"exercise": "crunches", "label": "Neck-Safe Crunches", "detail": "3 × 15 controlled reps"},
        ]
    elif any(k in p for k in ("cardio", "hiit", "warm", "jack", "energy", "15")):
        reply = (
            f"You're on a {streak}-day streak! Here's a crisp 15-minute session aligned with your interests ({interests}): "
            "2 min Jumping Jacks warm-up, 3 rounds of 12 Squats + 10 Push-ups + 45s Plank, and finish with 20 Crunches."
        )
        short = "Great energy, start strong."
        recs = [
            {"exercise": "jumpingJacks", "label": "Jumping Jacks Warm-Up", "detail": "2 × 30 reps · soft landings"},
            {"exercise": "squats", "label": "Air Squats", "detail": "3 × 12 reps · 90° depth"},
            {"exercise": "pushups", "label": "Strict Push-ups", "detail": "3 × 10 reps"},
        ]
    else:
        reply = (
            f"Hi {profile['name'].split()[0]}! You're at {readiness}/100 readiness, {streak}-day streak, and {video_count} saved workout videos. "
            f"To support your goal ({goals}), I recommend starting with Squats for mobility, strict Push-ups for upper-body control, "
            "and a 60s Plank finisher. Ask me about any exercise or say 'build a 15-minute workout'."
        )
        short = "Ready for clean reps."
        recs = [
            {"exercise": "squats", "label": "Air Squats", "detail": "3 × 12 · focus on 90° depth"},
            {"exercise": "pushups", "label": "Push-ups", "detail": "3 × 10 · neutral spine"},
            {"exercise": "planks", "label": "Planks", "detail": "2 × 60s · 180° hip line"},
        ]

    return {
        "reply": reply,
        "spoken_cue": short,
        "recommendations": recs,
        "source": "fitsphere-local-advisor",
    }


async def _maybe_llm_advisor(prompt: str, profile: dict[str, Any], video_count: int) -> dict[str, Any]:
    settings = get_settings()
    if settings.vlm_provider_endpoint and settings.vlm_api_key:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    settings.vlm_provider_endpoint,
                    headers={"Authorization": f"Bearer {settings.vlm_api_key}"},
                    json={
                        "system": (
                            "You are FitSphere AI, a concise, calm biomechanics & fitness advisor. "
                            f"User: {profile['name']}, interests: {profile['fitness_interests']}, "
                            f"goals: {profile['fitness_goals']}, streak: {profile['streak_days']} days, "
                            f"avg form score: {profile['avg_form_score']}%, readiness: {profile['readiness_score']}/100."
                        ),
                        "prompt": prompt,
                    },
                )
                if resp.status_code < 300:
                    data = resp.json()
                    text = data.get("reply") or data.get("text")
                    if text:
                        fallback = _build_advisor_reply(prompt, profile, video_count)
                        fallback["reply"] = str(text)
                        fallback["source"] = "external-llm"
                        return fallback
        except Exception:
            pass
    return _build_advisor_reply(prompt, profile, video_count)


# ---------------------------------------------------------------------------
# SCHEMAS
# ---------------------------------------------------------------------------


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    handle: str | None = Field(default=None, min_length=2, max_length=80)
    bio: str | None = Field(default=None, max_length=500)
    fitness_interests: list[str] | None = None
    fitness_goals: str | None = Field(default=None, max_length=400)
    avatar_url: str | None = Field(default=None, max_length=500)
    guild: str | None = Field(default=None, max_length=120)


class WorkoutVideoCreate(BaseModel):
    user_id: str = "u-maya"
    exercise_id: str
    title: str = Field(min_length=1, max_length=160)
    video_url: str
    duration_sec: int = 0
    reps: int = 0
    form_score: float = 92.0
    notes: str = ""


class PostCreateRequest(BaseModel):
    user_id: str = "u-maya"
    exercise_id: str = "squats"
    title: str = Field(min_length=1, max_length=160)
    caption: str = Field(min_length=1, max_length=2000)
    media_type: Literal["image", "video", "skeleton", "none"] = "skeleton"
    media_url: str | None = None
    form_score: float = 92.0
    volume_label: str = ""


class CommentCreateRequest(BaseModel):
    user_id: str = "u-maya"
    body: str = Field(min_length=1, max_length=600)


class UserActionRequest(BaseModel):
    user_id: str = "u-maya"


class ChallengeCreateRequest(BaseModel):
    creator_id: str = "u-maya"
    name: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=4, max_length=800)
    exercise_id: str = "squats"
    cadence: Literal["Daily", "Weekly", "Monthly"] = "Weekly"
    duration_days: int = Field(default=7, ge=1, le=365)
    target_value: int = Field(default=50, ge=1, le=100000)
    target_unit: str = Field(default="reps", max_length=32)
    rules: str = Field(min_length=3, max_length=500)
    badge_name: str = Field(default="Form Finisher", max_length=80)


class ChallengeProgressRequest(BaseModel):
    user_id: str = "u-maya"
    delta: int = Field(default=10, ge=1, le=10000)


class MessageRequestCreate(BaseModel):
    from_user_id: str = "u-maya"
    to_user_id: str
    intro_text: str = Field(min_length=1, max_length=1000)


class MessageRequestRespond(BaseModel):
    user_id: str = "u-maya"
    action: Literal["accept", "reject"]


class SendMessageRequest(BaseModel):
    sender_id: str = "u-maya"
    body: str = Field(min_length=1, max_length=2000)
    card_json: dict[str, Any] | None = None


class AdvisorChatRequest(BaseModel):
    user_id: str = "u-maya"
    prompt: str = Field(min_length=1, max_length=1000)


class DailyTaskCompleteRequest(BaseModel):
    user_id: str = "u-maya"
    score_note: str = ""


# ---------------------------------------------------------------------------
# UPLOADS (Photos, Videos, Avatars, Recorded Workouts)
# ---------------------------------------------------------------------------


@router.post("/uploads")
async def upload_media(file: UploadFile = File(...)) -> dict[str, Any]:
    init_social_db()
    original = file.filename or "upload.bin"
    ext = Path(original).suffix.lower() or ".bin"
    if ext not in ALLOWED_UPLOAD_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext}'. Allowed: images & videos.",
        )

    raw = await file.read()
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds 50 MB limit.",
        )
    if len(raw) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file.")

    filename = f"{uuid.uuid4().hex}{ext}"
    dest = UPLOAD_DIR / filename
    dest.write_bytes(raw)

    media_type = "video" if ext in {".mp4", ".webm", ".mov", ".m4v"} else "image"
    return {
        "url": f"/uploads/{filename}",
        "filename": filename,
        "media_type": media_type,
        "size_bytes": len(raw),
    }


# ---------------------------------------------------------------------------
# PROFILES & LEADERBOARD
# ---------------------------------------------------------------------------


@router.get("/profiles")
def list_profiles() -> list[dict[str, Any]]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            rows = conn.execute(
                "SELECT * FROM platform_profiles ORDER BY global_rank ASC, name ASC"
            ).fetchall()
            return [_row_to_profile(r) for r in rows]
        finally:
            conn.close()


@router.get("/profiles/{user_id}")
def get_profile(user_id: str) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            row = conn.execute(
                "SELECT * FROM platform_profiles WHERE user_id = ?", (user_id,)
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Profile not found.")
            profile = _row_to_profile(row)
            videos = conn.execute(
                "SELECT * FROM workout_videos WHERE user_id = ? ORDER BY created_at DESC",
                (user_id,),
            ).fetchall()
            saved_count = conn.execute(
                "SELECT COUNT(*) FROM post_saves WHERE user_id = ?", (user_id,)
            ).fetchone()[0]
            profile["saved_posts_count"] = saved_count
            profile["workout_videos"] = [dict(v) for v in videos]
            return profile
        finally:
            conn.close()


@router.patch("/profiles/{user_id}")
def update_profile(user_id: str, payload: ProfileUpdateRequest) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            existing = conn.execute(
                "SELECT * FROM platform_profiles WHERE user_id = ?", (user_id,)
            ).fetchone()
            if existing is None:
                raise HTTPException(status_code=404, detail="Profile not found.")

            new_name = payload.name.strip() if payload.name is not None else existing["name"]
            new_handle = _safe_handle(payload.handle) if payload.handle is not None else existing["handle"]
            new_bio = payload.bio.strip() if payload.bio is not None else existing["bio"]
            new_interests = (
                json.dumps([i.strip() for i in payload.fitness_interests if i.strip()][:10])
                if payload.fitness_interests is not None
                else existing["fitness_interests"]
            )
            new_goals = (
                payload.fitness_goals.strip()
                if payload.fitness_goals is not None
                else existing["fitness_goals"]
            )
            new_avatar = payload.avatar_url if payload.avatar_url is not None else existing["avatar_url"]
            new_guild = payload.guild.strip() if payload.guild is not None else existing["guild"]

            try:
                conn.execute(
                    """
                    UPDATE platform_profiles
                    SET name = ?, handle = ?, bio = ?, fitness_interests = ?,
                        fitness_goals = ?, avatar_url = ?, guild = ?, updated_at = ?
                    WHERE user_id = ?
                    """,
                    (new_name, new_handle, new_bio, new_interests, new_goals, new_avatar, new_guild, now_iso(), user_id),
                )
                conn.commit()
            except Exception as exc:
                raise HTTPException(status_code=400, detail=f"Could not update profile: {exc}") from exc

            updated = conn.execute(
                "SELECT * FROM platform_profiles WHERE user_id = ?", (user_id,)
            ).fetchone()
            return _row_to_profile(updated)
        finally:
            conn.close()


@router.get("/profiles/{user_id}/analytics")
def get_profile_analytics(user_id: str) -> dict[str, Any]:
    """Compute real dynamic 5-axis Radar scores & Workout History from persisted DB rows."""
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            row = conn.execute(
                "SELECT * FROM platform_profiles WHERE user_id = ?", (user_id,)
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Profile not found.")

            videos = conn.execute(
                "SELECT * FROM workout_videos WHERE user_id = ? ORDER BY created_at DESC LIMIT 20",
                (user_id,),
            ).fetchall()
            completed_ch = conn.execute(
                """
                SELECT cc.name, cc.exercise_id, cp.progress, cc.target_value, cc.target_unit, cp.joined_at
                FROM challenge_participants cp
                JOIN community_challenges cc ON cc.challenge_id = cp.challenge_id
                WHERE cp.user_id = ?
                ORDER BY cp.joined_at DESC
                """,
                (user_id,),
            ).fetchall()
            daily_count = conn.execute(
                "SELECT COUNT(*) FROM daily_task_completions WHERE user_id = ?",
                (user_id,),
            ).fetchone()[0]

            avg_form = float(row["avg_form_score"])
            consistency = int(row["consistency_index"])
            readiness = int(row["readiness_score"])
            reps = int(row["lifetime_reps"])
            tonnage = float(row["lifetime_tonnage_kg"])

            mobility = max(55, min(99, round(readiness * 0.5 + avg_form * 0.5 - 3)))
            stability = max(55, min(99, round(consistency * 0.55 + avg_form * 0.45 - 4)))
            endurance = max(55, min(99, round(min(100, 62 + row["streak_days"] * 1.1 + daily_count * 1.5))))
            strength = max(55, min(99, round(min(100, 58 + (tonnage / 3000) + min(15, reps / 2000)))))
            form_axis = max(55, min(99, round(avg_form)))

            if videos:
                avg_vid = sum(float(v["form_score"]) for v in videos) / len(videos)
                form_axis = max(55, min(99, round(form_axis * 0.7 + avg_vid * 0.3)))

            history: list[dict[str, Any]] = []
            for v in videos:
                history.append(
                    {
                        "id": v["video_id"],
                        "date": str(v["created_at"])[:10],
                        "exercise": str(v["exercise_id"]).title(),
                        "reps": f"{v['reps']} reps ({v['duration_sec']}s)",
                        "accuracy": f"{round(float(v['form_score']), 1)}%",
                        "notes": v["notes"] or "Saved AI Studio recording",
                    }
                )
            for ch in completed_ch:
                pct = min(100, round((int(ch["progress"]) / max(1, int(ch["target_value"]))) * 100))
                history.append(
                    {
                        "id": f"ch-{ch['name']}",
                        "date": str(ch["joined_at"])[:10],
                        "exercise": ch["name"],
                        "reps": f"{ch['progress']}/{ch['target_value']} {ch['target_unit']}",
                        "accuracy": f"{pct}%",
                        "notes": "Challenge progress entry",
                    }
                )

            return {
                "user_id": user_id,
                "radar": [
                    {"label": "Mobility", "value": mobility},
                    {"label": "Stability", "value": stability},
                    {"label": "Endurance", "value": endurance},
                    {"label": "Strength", "value": strength},
                    {"label": "Form Score", "value": form_axis},
                ],
                "history": history[:15],
                "video_count": len(videos),
                "completed_tasks_total": daily_count,
            }
        finally:
            conn.close()


@router.get("/leaderboard")
def get_leaderboard(scope: Literal["global", "friends", "guilds"] = Query("global")) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            if scope == "guilds":
                rows = conn.execute(
                    """
                    SELECT guild,
                           COUNT(*) AS members,
                           AVG(avg_form_score) AS avg_form,
                           AVG(consistency_index) AS avg_cons,
                           SUM(lifetime_reps) AS total_reps
                    FROM platform_profiles
                    WHERE user_id != 'u-ai'
                    GROUP BY guild
                    ORDER BY avg_form DESC, avg_cons DESC
                    """
                ).fetchall()
                guilds = [
                    {
                        "rank": i + 1,
                        "guild": r["guild"],
                        "members": r["members"],
                        "avg_form_score": round(float(r["avg_form"]), 1),
                        "consistency_index": int(round(float(r["avg_cons"]))),
                        "total_reps": int(r["total_reps"]),
                    }
                    for i, r in enumerate(rows)
                ]
                return {"scope": "guilds", "entries": guilds}

            if scope == "friends":
                rows = conn.execute(
                    """
                    SELECT * FROM platform_profiles
                    WHERE user_id != 'u-ai' AND (is_friend = 1 OR user_id = 'u-maya')
                    ORDER BY avg_form_score DESC, consistency_index DESC
                    """
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT * FROM platform_profiles
                    WHERE user_id != 'u-ai'
                    ORDER BY avg_form_score DESC, consistency_index DESC
                    """
                ).fetchall()

            entries = []
            for idx, r in enumerate(rows):
                p = _row_to_profile(r)
                p["rank"] = idx + 1
                entries.append(p)
            return {"scope": scope, "entries": entries}
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# WORKOUT VIDEO HISTORY
# ---------------------------------------------------------------------------


@router.get("/workout-videos")
def list_workout_videos(user_id: str = "u-maya") -> list[dict[str, Any]]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            rows = conn.execute(
                "SELECT * FROM workout_videos WHERE user_id = ? ORDER BY created_at DESC",
                (user_id,),
            ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()


@router.post("/workout-videos", status_code=status.HTTP_201_CREATED)
def create_workout_video(payload: WorkoutVideoCreate) -> dict[str, Any]:
    init_social_db()
    vid_id = f"vid-{uuid.uuid4().hex[:10]}"
    ts = now_iso()
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                """
                INSERT INTO workout_videos (
                    video_id, user_id, exercise_id, title, video_url,
                    duration_sec, reps, form_score, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    vid_id,
                    payload.user_id,
                    payload.exercise_id,
                    payload.title,
                    payload.video_url,
                    payload.duration_sec,
                    payload.reps,
                    payload.form_score,
                    payload.notes,
                    ts,
                ),
            )
            conn.execute(
                "UPDATE platform_profiles SET lifetime_reps = lifetime_reps + ?, updated_at = ? WHERE user_id = ?",
                (max(0, payload.reps), ts, payload.user_id),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM workout_videos WHERE video_id = ?", (vid_id,)).fetchone()
            return dict(row)
        finally:
            conn.close()


@router.delete("/workout-videos/{video_id}")
def delete_workout_video(video_id: str, user_id: str = "u-maya") -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            row = conn.execute("SELECT * FROM workout_videos WHERE video_id = ?", (video_id,)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Workout video not found.")
            if row["user_id"] != user_id:
                raise HTTPException(status_code=403, detail="Cannot delete another user's video.")
            conn.execute("DELETE FROM workout_videos WHERE video_id = ?", (video_id,))
            conn.commit()
            return {"deleted": True, "video_id": video_id}
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# COMMUNITY POSTS (Like, Comment, Save, Share, Create + Photo/Video Uploads)
# ---------------------------------------------------------------------------


def _serialize_post(conn: Any, row: Any, viewer_id: str) -> dict[str, Any]:
    author = conn.execute(
        "SELECT user_id, name, handle, avatar_url, tier FROM platform_profiles WHERE user_id = ?",
        (row["user_id"],),
    ).fetchone()
    like_count = conn.execute(
        "SELECT COUNT(*) FROM post_likes WHERE post_id = ?", (row["post_id"],)
    ).fetchone()[0]
    save_count = conn.execute(
        "SELECT COUNT(*) FROM post_saves WHERE post_id = ?", (row["post_id"],)
    ).fetchone()[0]
    liked_by_me = (
        conn.execute(
            "SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?",
            (row["post_id"], viewer_id),
        ).fetchone()
        is not None
    )
    saved_by_me = (
        conn.execute(
            "SELECT 1 FROM post_saves WHERE post_id = ? AND user_id = ?",
            (row["post_id"], viewer_id),
        ).fetchone()
        is not None
    )
    comments = conn.execute(
        """
        SELECT c.comment_id, c.post_id, c.user_id, c.body, c.created_at,
               p.name AS author_name, p.handle AS author_handle, p.avatar_url AS author_avatar
        FROM post_comments c
        JOIN platform_profiles p ON p.user_id = c.user_id
        WHERE c.post_id = ?
        ORDER BY c.created_at ASC
        """,
        (row["post_id"],),
    ).fetchall()
    return {
        "post_id": row["post_id"],
        "user_id": row["user_id"],
        "author_name": author["name"] if author else "Athlete",
        "author_handle": author["handle"] if author else "@athlete",
        "author_avatar": author["avatar_url"] if author else None,
        "exercise_id": row["exercise_id"],
        "title": row["title"],
        "caption": row["caption"],
        "media_type": row["media_type"],
        "media_url": row["media_url"],
        "form_score": round(float(row["form_score"]), 1),
        "volume_label": row["volume_label"] or "",
        "like_count": like_count,
        "save_count": save_count,
        "share_count": row["share_count"],
        "comment_count": len(comments),
        "liked_by_me": liked_by_me,
        "saved_by_me": saved_by_me,
        "comments": [dict(c) for c in comments],
        "created_at": row["created_at"],
    }


@router.get("/posts")
def list_posts(user_id: str = "u-maya", saved_only: bool = False) -> list[dict[str, Any]]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            if saved_only:
                rows = conn.execute(
                    """
                    SELECT cp.* FROM community_posts cp
                    JOIN post_saves ps ON ps.post_id = cp.post_id
                    WHERE ps.user_id = ?
                    ORDER BY cp.created_at DESC
                    """,
                    (user_id,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM community_posts ORDER BY created_at DESC"
                ).fetchall()
            return [_serialize_post(conn, r, user_id) for r in rows]
        finally:
            conn.close()


@router.post("/posts", status_code=status.HTTP_201_CREATED)
def create_post(payload: PostCreateRequest) -> dict[str, Any]:
    init_social_db()
    post_id = f"p-{uuid.uuid4().hex[:10]}"
    ts = now_iso()
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                """
                INSERT INTO community_posts (
                    post_id, user_id, exercise_id, title, caption, media_type,
                    media_url, form_score, volume_label, share_count, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (
                    post_id,
                    payload.user_id,
                    payload.exercise_id,
                    payload.title.strip(),
                    payload.caption.strip(),
                    payload.media_type,
                    payload.media_url,
                    payload.form_score,
                    payload.volume_label.strip(),
                    ts,
                ),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM community_posts WHERE post_id = ?", (post_id,)).fetchone()
            return _serialize_post(conn, row, payload.user_id)
        finally:
            conn.close()


@router.post("/posts/{post_id}/like")
def toggle_like(post_id: str, payload: UserActionRequest) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            existing = conn.execute(
                "SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?",
                (post_id, payload.user_id),
            ).fetchone()
            if existing:
                conn.execute(
                    "DELETE FROM post_likes WHERE post_id = ? AND user_id = ?",
                    (post_id, payload.user_id),
                )
                liked = False
            else:
                conn.execute(
                    "INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)",
                    (post_id, payload.user_id, now_iso()),
                )
                liked = True
            conn.commit()
            count = conn.execute(
                "SELECT COUNT(*) FROM post_likes WHERE post_id = ?", (post_id,)
            ).fetchone()[0]
            return {"post_id": post_id, "liked_by_me": liked, "like_count": count}
        finally:
            conn.close()


@router.post("/posts/{post_id}/save")
def toggle_save(post_id: str, payload: UserActionRequest) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            existing = conn.execute(
                "SELECT 1 FROM post_saves WHERE post_id = ? AND user_id = ?",
                (post_id, payload.user_id),
            ).fetchone()
            if existing:
                conn.execute(
                    "DELETE FROM post_saves WHERE post_id = ? AND user_id = ?",
                    (post_id, payload.user_id),
                )
                saved = False
            else:
                conn.execute(
                    "INSERT INTO post_saves (post_id, user_id, created_at) VALUES (?, ?, ?)",
                    (post_id, payload.user_id, now_iso()),
                )
                saved = True
            conn.commit()
            count = conn.execute(
                "SELECT COUNT(*) FROM post_saves WHERE post_id = ?", (post_id,)
            ).fetchone()[0]
            return {"post_id": post_id, "saved_by_me": saved, "save_count": count}
        finally:
            conn.close()


@router.post("/posts/{post_id}/share")
def share_post(post_id: str) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                "UPDATE community_posts SET share_count = share_count + 1 WHERE post_id = ?",
                (post_id,),
            )
            conn.commit()
            row = conn.execute(
                "SELECT share_count, title FROM community_posts WHERE post_id = ?", (post_id,)
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Post not found.")
            return {
                "post_id": post_id,
                "share_count": row["share_count"],
                "share_text": f"Check out '{row['title']}' on FitSphere AI!",
            }
        finally:
            conn.close()


@router.post("/posts/{post_id}/comments", status_code=status.HTTP_201_CREATED)
def add_comment(post_id: str, payload: CommentCreateRequest) -> dict[str, Any]:
    init_social_db()
    cid = f"c-{uuid.uuid4().hex[:10]}"
    ts = now_iso()
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                "INSERT INTO post_comments (comment_id, post_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
                (cid, post_id, payload.user_id, payload.body.strip(), ts),
            )
            conn.commit()
            author = conn.execute(
                "SELECT name, handle, avatar_url FROM platform_profiles WHERE user_id = ?",
                (payload.user_id,),
            ).fetchone()
            return {
                "comment_id": cid,
                "post_id": post_id,
                "user_id": payload.user_id,
                "body": payload.body.strip(),
                "created_at": ts,
                "author_name": author["name"] if author else "Athlete",
                "author_handle": author["handle"] if author else "@athlete",
                "author_avatar": author["avatar_url"] if author else None,
            }
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# CHALLENGES (Create, Discover, Join, Progress)
# ---------------------------------------------------------------------------


def _serialize_challenge(conn: Any, row: Any, viewer_id: str) -> dict[str, Any]:
    creator = conn.execute(
        "SELECT name FROM platform_profiles WHERE user_id = ?", (row["creator_id"],)
    ).fetchone()
    participant_count = conn.execute(
        "SELECT COUNT(*) FROM challenge_participants WHERE challenge_id = ?",
        (row["challenge_id"],),
    ).fetchone()[0]
    mine = conn.execute(
        "SELECT progress, completed FROM challenge_participants WHERE challenge_id = ? AND user_id = ?",
        (row["challenge_id"], viewer_id),
    ).fetchone()
    return {
        "challenge_id": row["challenge_id"],
        "creator_id": row["creator_id"],
        "creator_name": creator["name"] if creator else "FitSphere",
        "name": row["name"],
        "description": row["description"],
        "exercise_id": row["exercise_id"],
        "cadence": row["cadence"],
        "duration_days": row["duration_days"],
        "target_value": row["target_value"],
        "target_unit": row["target_unit"],
        "rules": row["rules"],
        "badge_name": row["badge_name"],
        "participants": participant_count,
        "joined": mine is not None,
        "progress": mine["progress"] if mine else 0,
        "completed": bool(mine["completed"]) if mine else False,
        "created_at": row["created_at"],
    }


@router.get("/challenges")
def list_challenges(user_id: str = "u-maya") -> list[dict[str, Any]]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            rows = conn.execute(
                "SELECT * FROM community_challenges ORDER BY created_at DESC"
            ).fetchall()
            return [_serialize_challenge(conn, r, user_id) for r in rows]
        finally:
            conn.close()


@router.post("/challenges", status_code=status.HTTP_201_CREATED)
def create_challenge(payload: ChallengeCreateRequest) -> dict[str, Any]:
    init_social_db()
    cid = f"ch-{uuid.uuid4().hex[:8]}"
    ts = now_iso()
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                """
                INSERT INTO community_challenges (
                    challenge_id, creator_id, name, description, exercise_id, cadence,
                    duration_days, target_value, target_unit, rules, badge_name, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cid,
                    payload.creator_id,
                    payload.name.strip(),
                    payload.description.strip(),
                    payload.exercise_id,
                    payload.cadence,
                    payload.duration_days,
                    payload.target_value,
                    payload.target_unit.strip(),
                    payload.rules.strip(),
                    payload.badge_name.strip(),
                    ts,
                ),
            )
            # Creator automatically joins
            conn.execute(
                "INSERT INTO challenge_participants (challenge_id, user_id, progress, completed, joined_at) VALUES (?, ?, 0, 0, ?)",
                (cid, payload.creator_id, ts),
            )
            conn.commit()
            row = conn.execute(
                "SELECT * FROM community_challenges WHERE challenge_id = ?", (cid,)
            ).fetchone()
            return _serialize_challenge(conn, row, payload.creator_id)
        finally:
            conn.close()


@router.post("/challenges/{challenge_id}/join")
def toggle_join_challenge(challenge_id: str, payload: UserActionRequest) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            ch = conn.execute(
                "SELECT * FROM community_challenges WHERE challenge_id = ?", (challenge_id,)
            ).fetchone()
            if ch is None:
                raise HTTPException(status_code=404, detail="Challenge not found.")
            existing = conn.execute(
                "SELECT 1 FROM challenge_participants WHERE challenge_id = ? AND user_id = ?",
                (challenge_id, payload.user_id),
            ).fetchone()
            if existing:
                conn.execute(
                    "DELETE FROM challenge_participants WHERE challenge_id = ? AND user_id = ?",
                    (challenge_id, payload.user_id),
                )
            else:
                conn.execute(
                    "INSERT INTO challenge_participants (challenge_id, user_id, progress, completed, joined_at) VALUES (?, ?, 0, 0, ?)",
                    (challenge_id, payload.user_id, now_iso()),
                )
            conn.commit()
            return _serialize_challenge(conn, ch, payload.user_id)
        finally:
            conn.close()


@router.post("/challenges/{challenge_id}/progress")
def log_challenge_progress(challenge_id: str, payload: ChallengeProgressRequest) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            ch = conn.execute(
                "SELECT * FROM community_challenges WHERE challenge_id = ?", (challenge_id,)
            ).fetchone()
            if ch is None:
                raise HTTPException(status_code=404, detail="Challenge not found.")
            row = conn.execute(
                "SELECT progress FROM challenge_participants WHERE challenge_id = ? AND user_id = ?",
                (challenge_id, payload.user_id),
            ).fetchone()
            if row is None:
                conn.execute(
                    "INSERT INTO challenge_participants (challenge_id, user_id, progress, completed, joined_at) VALUES (?, ?, 0, 0, ?)",
                    (challenge_id, payload.user_id, now_iso()),
                )
                prev = 0
            else:
                prev = int(row["progress"])

            new_prog = min(int(ch["target_value"]), prev + payload.delta)
            completed = 1 if new_prog >= int(ch["target_value"]) else 0
            conn.execute(
                "UPDATE challenge_participants SET progress = ?, completed = ? WHERE challenge_id = ? AND user_id = ?",
                (new_prog, completed, challenge_id, payload.user_id),
            )
            conn.commit()
            return _serialize_challenge(conn, ch, payload.user_id)
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# MESSAGES (Invitation / Acceptance / Rejection + Normal Chat + AI Coach)
# ---------------------------------------------------------------------------


def _serialize_thread(conn: Any, row: Any, viewer_id: str) -> dict[str, Any]:
    other_id = row["user_b_id"] if row["user_a_id"] == viewer_id else row["user_a_id"]
    other = conn.execute(
        "SELECT user_id, name, handle, avatar_url, bio, guild FROM platform_profiles WHERE user_id = ?",
        (other_id,),
    ).fetchone()
    msgs = conn.execute(
        "SELECT * FROM direct_messages WHERE thread_id = ? ORDER BY created_at ASC",
        (row["thread_id"],),
    ).fetchall()
    return {
        "thread_id": row["thread_id"],
        "status": row["status"],
        "is_ai_coach": bool(row["is_ai_coach"]),
        "initiator_id": row["initiator_id"],
        "intro_text": row["intro_text"] or "",
        "other_user": dict(other) if other else {"user_id": other_id, "name": "Athlete", "handle": "@athlete", "avatar_url": None},
        "updated_at": row["updated_at"],
        "messages": [
            {
                "message_id": m["message_id"],
                "sender_id": m["sender_id"],
                "body": m["body"],
                "card": json.loads(m["card_json"]) if m["card_json"] else None,
                "created_at": m["created_at"],
            }
            for m in msgs
        ],
    }


@router.get("/messages/overview")
def messages_overview(user_id: str = "u-maya") -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            rows = conn.execute(
                """
                SELECT * FROM message_threads
                WHERE (user_a_id = ? OR user_b_id = ?) AND status != 'REJECTED'
                ORDER BY is_ai_coach DESC, updated_at DESC
                """,
                (user_id, user_id),
            ).fetchall()
            accepted = []
            incoming = []
            outgoing = []
            for r in rows:
                t = _serialize_thread(conn, r, user_id)
                if r["status"] == "ACCEPTED":
                    accepted.append(t)
                elif r["status"] == "PENDING":
                    if r["initiator_id"] == user_id:
                        outgoing.append(t)
                    else:
                        incoming.append(t)
            return {
                "accepted_threads": accepted,
                "incoming_requests": incoming,
                "outgoing_requests": outgoing,
            }
        finally:
            conn.close()


@router.post("/messages/requests", status_code=status.HTTP_201_CREATED)
def send_message_request(payload: MessageRequestCreate) -> dict[str, Any]:
    init_social_db()
    if payload.from_user_id == payload.to_user_id:
        raise HTTPException(status_code=400, detail="Cannot message yourself.")
    with _LOCK:
        conn = get_conn()
        try:
            existing = conn.execute(
                """
                SELECT * FROM message_threads
                WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)
                LIMIT 1
                """,
                (payload.from_user_id, payload.to_user_id, payload.to_user_id, payload.from_user_id),
            ).fetchone()
            ts = now_iso()
            if existing is not None:
                if existing["status"] == "ACCEPTED":
                    return _serialize_thread(conn, existing, payload.from_user_id)
                if existing["status"] == "PENDING":
                    return _serialize_thread(conn, existing, payload.from_user_id)
                # Re-open rejected as fresh pending request
                conn.execute(
                    "UPDATE message_threads SET status = 'PENDING', initiator_id = ?, intro_text = ?, updated_at = ? WHERE thread_id = ?",
                    (payload.from_user_id, payload.intro_text.strip(), ts, existing["thread_id"]),
                )
                tid = existing["thread_id"]
            else:
                tid = f"req-{uuid.uuid4().hex[:8]}"
                conn.execute(
                    """
                    INSERT INTO message_threads (
                        thread_id, user_a_id, user_b_id, is_ai_coach, status,
                        initiator_id, intro_text, created_at, updated_at
                    ) VALUES (?, ?, ?, 0, 'PENDING', ?, ?, ?, ?)
                    """,
                    (tid, payload.from_user_id, payload.to_user_id, payload.from_user_id, payload.intro_text.strip(), ts, ts),
                )

            conn.execute(
                "INSERT INTO direct_messages (message_id, thread_id, sender_id, body, card_json, created_at) VALUES (?, ?, ?, ?, NULL, ?)",
                (f"m-{uuid.uuid4().hex[:10]}", tid, payload.from_user_id, payload.intro_text.strip(), ts),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM message_threads WHERE thread_id = ?", (tid,)).fetchone()
            return _serialize_thread(conn, row, payload.from_user_id)
        finally:
            conn.close()


@router.post("/messages/requests/{thread_id}/respond")
def respond_message_request(thread_id: str, payload: MessageRequestRespond) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            row = conn.execute("SELECT * FROM message_threads WHERE thread_id = ?", (thread_id,)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Message request not found.")
            if payload.user_id not in (row["user_a_id"], row["user_b_id"]):
                raise HTTPException(status_code=403, detail="Not a participant of this request.")
            if row["initiator_id"] == payload.user_id:
                raise HTTPException(status_code=400, detail="Only the recipient can accept or reject.")

            new_status = "ACCEPTED" if payload.action == "accept" else "REJECTED"
            conn.execute(
                "UPDATE message_threads SET status = ?, updated_at = ? WHERE thread_id = ?",
                (new_status, now_iso(), thread_id),
            )
            conn.commit()
            updated = conn.execute("SELECT * FROM message_threads WHERE thread_id = ?", (thread_id,)).fetchone()
            return _serialize_thread(conn, updated, payload.user_id)
        finally:
            conn.close()


@router.post("/messages/threads/{thread_id}/send")
async def send_thread_message(thread_id: str, payload: SendMessageRequest) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            row = conn.execute("SELECT * FROM message_threads WHERE thread_id = ?", (thread_id,)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Thread not found.")
            if row["status"] != "ACCEPTED":
                raise HTTPException(status_code=403, detail="Message request must be accepted before chatting.")

            ts = now_iso()
            conn.execute(
                "INSERT INTO direct_messages (message_id, thread_id, sender_id, body, card_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (
                    f"m-{uuid.uuid4().hex[:10]}",
                    thread_id,
                    payload.sender_id,
                    payload.body.strip(),
                    json.dumps(payload.card_json) if payload.card_json else None,
                    ts,
                ),
            )
            conn.execute("UPDATE message_threads SET updated_at = ? WHERE thread_id = ?", (ts, thread_id))
            conn.commit()
            is_ai = bool(row["is_ai_coach"])
            profile_row = conn.execute(
                "SELECT * FROM platform_profiles WHERE user_id = ?", (payload.sender_id,)
            ).fetchone()
            profile = _row_to_profile(profile_row) if profile_row else {"name": "Athlete", "fitness_interests": [], "fitness_goals": "", "streak_days": 0, "avg_form_score": 90, "readiness_score": 85}
            vid_count = conn.execute(
                "SELECT COUNT(*) FROM workout_videos WHERE user_id = ?", (payload.sender_id,)
            ).fetchone()[0]
        finally:
            conn.close()

    if is_ai:
        advisor = await _maybe_llm_advisor(payload.body, profile, vid_count)
        with _LOCK:
            conn = get_conn()
            try:
                conn.execute(
                    "INSERT INTO direct_messages (message_id, thread_id, sender_id, body, card_json, created_at) VALUES (?, ?, 'u-ai', ?, NULL, ?)",
                    (f"m-{uuid.uuid4().hex[:10]}", thread_id, advisor["reply"], now_iso()),
                )
                conn.execute("UPDATE message_threads SET updated_at = ? WHERE thread_id = ?", (now_iso(), thread_id))
                conn.commit()
            finally:
                conn.close()

    with _LOCK:
        conn = get_conn()
        try:
            updated = conn.execute("SELECT * FROM message_threads WHERE thread_id = ?", (thread_id,)).fetchone()
            return _serialize_thread(conn, updated, payload.sender_id)
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# AI VOICE FITNESS ADVISOR
# ---------------------------------------------------------------------------


@router.post("/advisor/chat")
async def advisor_chat(payload: AdvisorChatRequest) -> dict[str, Any]:
    init_social_db()
    with _LOCK:
        conn = get_conn()
        try:
            row = conn.execute(
                "SELECT * FROM platform_profiles WHERE user_id = ?", (payload.user_id,)
            ).fetchone()
            profile = (
                _row_to_profile(row)
                if row
                else {"name": "Athlete", "fitness_interests": [], "fitness_goals": "", "streak_days": 0, "avg_form_score": 90, "readiness_score": 85}
            )
            vid_count = conn.execute(
                "SELECT COUNT(*) FROM workout_videos WHERE user_id = ?", (payload.user_id,)
            ).fetchone()[0]
        finally:
            conn.close()
    return await _maybe_llm_advisor(payload.prompt, profile, vid_count)


# ---------------------------------------------------------------------------
# HOME — DAILY FITNESS TASKS & BRAIN GAMES ("Today's Task")
# ---------------------------------------------------------------------------

DAILY_TASK_CATALOG = [
    {"task_id": "zip-path", "title": "Fitness Zip Path", "points": 40, "type": "puzzle"},
    {"task_id": "n-queens", "title": "Coach 4-Queens Balance", "points": 50, "type": "puzzle"},
    {"task_id": "daily-quiz", "title": "Daily Biomechanics Quiz", "points": 30, "type": "quiz"},
    {"task_id": "exercise-id", "title": "Exercise ID Challenge", "points": 35, "type": "identification"},
    {"task_id": "seq-puzzle", "title": "Workout Sequence Puzzle", "points": 35, "type": "sequence"},
]


@router.get("/daily-tasks")
def get_daily_tasks(user_id: str = "u-maya") -> dict[str, Any]:
    init_social_db()
    today_str = date.today().isoformat()
    with _LOCK:
        conn = get_conn()
        try:
            done_rows = conn.execute(
                "SELECT task_id, points_earned FROM daily_task_completions WHERE user_id = ? AND task_date = ?",
                (user_id, today_str),
            ).fetchall()
            done_ids = {r["task_id"] for r in done_rows}
            profile_row = conn.execute(
                "SELECT daily_points, streak_days FROM platform_profiles WHERE user_id = ?",
                (user_id,),
            ).fetchone()
            total_points = int(profile_row["daily_points"]) if profile_row else 0
            streak = int(profile_row["streak_days"]) if profile_row else 0
            tasks = [
                {**t, "completed": t["task_id"] in done_ids}
                for t in DAILY_TASK_CATALOG
            ]
            return {
                "date": today_str,
                "total_points": total_points,
                "streak_days": streak,
                "completed_count": len(done_ids),
                "total_tasks": len(DAILY_TASK_CATALOG),
                "tasks": tasks,
            }
        finally:
            conn.close()


@router.post("/daily-tasks/{task_id}/complete")
def complete_daily_task(task_id: str, payload: DailyTaskCompleteRequest) -> dict[str, Any]:
    init_social_db()
    meta = next((t for t in DAILY_TASK_CATALOG if t["task_id"] == task_id), None)
    if meta is None:
        raise HTTPException(status_code=404, detail="Unknown daily task.")
    today_str = date.today().isoformat()
    with _LOCK:
        conn = get_conn()
        try:
            existing = conn.execute(
                "SELECT 1 FROM daily_task_completions WHERE user_id = ? AND task_date = ? AND task_id = ?",
                (payload.user_id, today_str, task_id),
            ).fetchone()
            awarded = 0
            if existing is None:
                awarded = meta["points"]
                conn.execute(
                    "INSERT INTO daily_task_completions (user_id, task_date, task_id, points_earned, completed_at) VALUES (?, ?, ?, ?, ?)",
                    (payload.user_id, today_str, task_id, awarded, now_iso()),
                )
                conn.execute(
                    "UPDATE platform_profiles SET daily_points = daily_points + ?, updated_at = ? WHERE user_id = ?",
                    (awarded, now_iso(), payload.user_id),
                )
                conn.commit()
            return {
                "task_id": task_id,
                "completed": True,
                "awarded_points": awarded,
                "already_completed": existing is not None,
                "summary": get_daily_tasks(payload.user_id),
            }
        finally:
            conn.close()
