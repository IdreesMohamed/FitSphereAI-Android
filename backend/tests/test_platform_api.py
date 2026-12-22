from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import social_db
from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    db_file = tmp_path / "test_platform.db"
    uploads_dir = tmp_path / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(social_db, "DB_PATH", db_file)
    monkeypatch.setattr(social_db, "UPLOAD_DIR", uploads_dir)
    # Also patch module-level references imported in platform router
    from app.routers import platform as platform_router

    monkeypatch.setattr(platform_router, "UPLOAD_DIR", uploads_dir)
    social_db.init_social_db()
    return TestClient(app)


def test_auth_register_login_and_me(client: TestClient) -> None:
    r = client.post(
        "/v1/auth/register",
        json={"name": "Alex Test", "email": "alex@example.com", "password": "secretPassword1"},
    )
    assert r.status_code == 201
    data = r.json()
    token = data["access_token"]
    assert data["user"]["email"] == "alex@example.com"

    # Duplicate email rejected
    dup = client.post(
        "/v1/auth/register",
        json={"name": "Alex Test", "email": "alex@example.com", "password": "secretPassword1"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad = client.post("/v1/auth/login", json={"email": "alex@example.com", "password": "wrong"})
    assert bad.status_code == 401

    # Valid login + /me
    ok = client.post("/v1/auth/login", json={"email": "alex@example.com", "password": "secretPassword1"})
    assert ok.status_code == 200
    me = client.get("/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["name"] == "Alex Test"


def test_profile_update_and_dynamic_analytics(client: TestClient) -> None:
    upd = client.patch(
        "/v1/profiles/u-maya",
        json={"bio": "Updated mobility bio", "fitness_interests": ["Mobility", "Planks"]},
    )
    assert upd.status_code == 200
    assert upd.json()["bio"] == "Updated mobility bio"

    # Add workout video & verify analytics dynamically reflect it
    vid = client.post(
        "/v1/workout-videos",
        json={
            "user_id": "u-maya",
            "exercise_id": "squats",
            "title": "Squat Check",
            "video_url": "/uploads/fake.webm",
            "duration_sec": 18,
            "reps": 10,
            "form_score": 96,
        },
    )
    assert vid.status_code == 201
    analytics = client.get("/v1/profiles/u-maya/analytics")
    assert analytics.status_code == 200
    payload = analytics.json()
    assert len(payload["radar"]) == 5
    assert payload["video_count"] == 1
    assert any(h["exercise"] == "Squats" for h in payload["history"])

    # Cleanup video
    del_r = client.delete(f"/v1/workout-videos/{vid.json()['video_id']}?user_id=u-maya")
    assert del_r.status_code == 200


def test_leaderboard_and_uploads(client: TestClient) -> None:
    lb = client.get("/v1/leaderboard?scope=global")
    assert lb.status_code == 200
    assert len(lb.json()["entries"]) >= 4
    assert lb.json()["entries"][0]["avg_form_score"] >= lb.json()["entries"][1]["avg_form_score"]

    guilds = client.get("/v1/leaderboard?scope=guilds")
    assert guilds.status_code == 200
    assert len(guilds.json()["entries"]) >= 2

    # Valid upload
    up = client.post("/v1/uploads", files={"file": ("shot.png", b"\x89PNG\r\n\x1a\n123", "image/png")})
    assert up.status_code == 200
    assert up.json()["media_type"] == "image"

    # Disallowed extension blocked
    bad = client.post("/v1/uploads", files={"file": ("bad.exe", b"MZ123", "application/octet-stream")})
    assert bad.status_code == 400


def test_posts_engagement_lifecycle(client: TestClient) -> None:
    created = client.post(
        "/v1/posts",
        json={
            "user_id": "u-maya",
            "exercise_id": "pushups",
            "title": "Clean Push-ups",
            "caption": "Zero elbow flare today.",
            "media_type": "skeleton",
            "form_score": 95,
        },
    )
    assert created.status_code == 201
    pid = created.json()["post_id"]

    like = client.post(f"/v1/posts/{pid}/like", json={"user_id": "u-maya"})
    assert like.json()["liked_by_me"] is True

    save = client.post(f"/v1/posts/{pid}/save", json={"user_id": "u-maya"})
    assert save.json()["saved_by_me"] is True

    saved_list = client.get("/v1/posts?user_id=u-maya&saved_only=true").json()
    assert any(p["post_id"] == pid for p in saved_list)

    share = client.post(f"/v1/posts/{pid}/share")
    assert share.json()["share_count"] == 1

    cmt = client.post(f"/v1/posts/{pid}/comments", json={"user_id": "u-elena", "body": "Strong tempo!"})
    assert cmt.status_code == 201
    assert cmt.json()["body"] == "Strong tempo!"


def test_challenges_create_join_and_complete(client: TestClient) -> None:
    ch = client.post(
        "/v1/challenges",
        json={
            "creator_id": "u-maya",
            "name": "30-Rep Plank & Squat Combo",
            "description": "Hit 30 strict reps.",
            "exercise_id": "squats",
            "cadence": "Daily",
            "duration_days": 1,
            "target_value": 20,
            "target_unit": "reps",
            "rules": "90% form minimum",
            "badge_name": "Combo Star",
        },
    )
    assert ch.status_code == 201
    cid = ch.json()["challenge_id"]
    assert ch.json()["joined"] is True

    prog = client.post(f"/v1/challenges/{cid}/progress", json={"user_id": "u-maya", "delta": 20})
    assert prog.status_code == 200
    assert prog.json()["completed"] is True


def test_message_request_accept_and_send(client: TestClient) -> None:
    # u-maya sends first-time request to u-priya
    req = client.post(
        "/v1/messages/requests",
        json={"from_user_id": "u-maya", "to_user_id": "u-priya", "intro_text": "Hey Priya!"},
    )
    assert req.status_code == 201
    tid = req.json()["thread_id"]
    assert req.json()["status"] == "PENDING"

    # Sender cannot message before acceptance
    blocked = client.post(
        f"/v1/messages/threads/{tid}/send", json={"sender_id": "u-maya", "body": "Still blocked?"}
    )
    assert blocked.status_code == 403

    # Recipient sees incoming request & accepts
    ov = client.get("/v1/messages/overview?user_id=u-priya").json()
    assert any(r["thread_id"] == tid for r in ov["incoming_requests"])

    acc = client.post(
        f"/v1/messages/requests/{tid}/respond", json={"user_id": "u-priya", "action": "accept"}
    )
    assert acc.status_code == 200
    assert acc.json()["status"] == "ACCEPTED"

    sent = client.post(
        f"/v1/messages/threads/{tid}/send", json={"sender_id": "u-maya", "body": "Thanks for accepting!"}
    )
    assert sent.status_code == 200
    assert any(m["body"] == "Thanks for accepting!" for m in sent.json()["messages"])


def test_advisor_and_daily_tasks_idempotent(client: TestClient) -> None:
    adv = client.post("/v1/advisor/chat", json={"user_id": "u-maya", "prompt": "fix my squat depth"})
    assert adv.status_code == 200
    assert len(adv.json()["recommendations"]) >= 1

    first = client.post("/v1/daily-tasks/zip-path/complete", json={"user_id": "u-maya"}).json()
    assert first["awarded_points"] == 40
    assert first["already_completed"] is False

    second = client.post("/v1/daily-tasks/zip-path/complete", json={"user_id": "u-maya"}).json()
    assert second["awarded_points"] == 0
    assert second["already_completed"] is True
