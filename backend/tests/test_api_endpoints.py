"""Contract tests for FitSphere AI FastAPI endpoints (in-memory fake session)."""

from __future__ import annotations

import hmac
import hashlib
import json
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi.testclient import TestClient

from app.config import get_settings
from app.database import get_db
from app.main import app
from app.models import (
    BaselineAssessment,
    BipaConsentRecord,
    Exercise,
    Subscription,
    SubscriptionPlatform,
    SubscriptionStatus,
    User,
    UserEntitlement,
    VlmAnalysisJob,
    VlmJobStatus,
    Workout,
)
from app.schemas import TelemetryFrameIn


class _FakeQueryResult:
    def __init__(self, items: list[Any]) -> None:
        self._items = items

    def all(self) -> list[Any]:
        return list(self._items)

    def first(self) -> Any | None:
        return self._items[0] if self._items else None


class FakeDbSession:
    """Minimal in-memory SQLAlchemy-like session for fast CI contract verification."""

    def __init__(self) -> None:
        self.store: dict[type, dict[Any, Any]] = {
            User: {},
            BipaConsentRecord: {},
            Subscription: {},
            UserEntitlement: {},
            Exercise: {},
            Workout: {},
            BaselineAssessment: {},
            VlmAnalysisJob: {},
        }

    def get(self, model: type, pk: Any) -> Any | None:
        return self.store.get(model, {}).get(pk)

    def add(self, obj: Any) -> None:
        model = type(obj)
        self.store.setdefault(model, {})
        now = datetime.now(timezone.utc)
        if isinstance(obj, User):
            obj.user_id = obj.user_id or uuid.uuid4()
            if obj.completed_workouts_count is None:
                obj.completed_workouts_count = 0
            if obj.readiness_score is None:
                obj.readiness_score = 75
            if obj.strength_score is None:
                obj.strength_score = 50
            self.store[User][obj.user_id] = obj
        elif isinstance(obj, BipaConsentRecord):
            obj.consent_id = obj.consent_id or uuid.uuid4()
            obj.consent_timestamp = obj.consent_timestamp or now
            obj.revoked_at = getattr(obj, "revoked_at", None)
            self.store[BipaConsentRecord][obj.consent_id] = obj
        elif isinstance(obj, Subscription):
            obj.id = obj.id or uuid.uuid4()
            self.store[Subscription][obj.id] = obj
        elif isinstance(obj, UserEntitlement):
            if obj.daily_set_limit is None:
                obj.daily_set_limit = 3
            if obj.daily_sets_used is None:
                obj.daily_sets_used = 0
            self.store[UserEntitlement][obj.user_id] = obj
        elif isinstance(obj, Exercise):
            obj.exercise_id = obj.exercise_id or uuid.uuid4()
            self.store[Exercise][obj.exercise_id] = obj
        elif isinstance(obj, Workout):
            obj.workout_id = obj.workout_id or uuid.uuid4()
            obj.started_at = obj.started_at or now
            obj.scoring_version = obj.scoring_version or "kinematic-v1.0"
            self.store[Workout][obj.workout_id] = obj
        elif isinstance(obj, BaselineAssessment):
            obj.assessment_id = obj.assessment_id or uuid.uuid4()
            obj.protocol_version = obj.protocol_version or "baseline-60s-v1"
            obj.completed_at = obj.completed_at or now
            self.store[BaselineAssessment][obj.assessment_id] = obj
        elif isinstance(obj, VlmAnalysisJob):
            obj.job_id = obj.job_id or uuid.uuid4()
            obj.created_at = obj.created_at or now
            obj.scoring_version = obj.scoring_version or "vlm-qualitative-v1"
            obj.status = obj.status or VlmJobStatus.QUEUED
            self.store[VlmAnalysisJob][obj.job_id] = obj

    def flush(self) -> None:
        return None

    def commit(self) -> None:
        return None

    def refresh(self, _obj: Any) -> None:
        return None

    def scalar(self, statement: Any) -> Any | None:
        sql = str(statement)
        if "bipa_consent_records" in sql:
            for rec in self.store[BipaConsentRecord].values():
                if rec.consent_given and rec.revoked_at is None:
                    return rec
            return None
        if "subscriptions" in sql:
            for sub in self.store[Subscription].values():
                if sub.status in (SubscriptionStatus.TRIALLING, SubscriptionStatus.ACTIVE):
                    return sub
            return None
        return None

    def scalars(self, statement: Any) -> _FakeQueryResult:
        sql = str(statement)
        if "bipa_consent_records" in sql:
            return _FakeQueryResult(
                [r for r in self.store[BipaConsentRecord].values() if r.revoked_at is None]
            )
        return _FakeQueryResult([])


def _sample_landmarks() -> list[dict[str, float | int]]:
    return [{"index": i, "x": 0.5, "y": 0.5, "z": 0.0, "visibility": 0.95} for i in range(33)]


def _build_client(fake_db: FakeDbSession) -> TestClient:
    def _override_db():
        yield fake_db

    app.dependency_overrides[get_db] = _override_db
    return TestClient(app)


def test_healthz_endpoint() -> None:
    fake_db = FakeDbSession()
    client = _build_client(fake_db)
    resp = client.get("/healthz")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["zero_knowledge_mode"] == "enforced"
    app.dependency_overrides.clear()


def test_zero_knowledge_schema_rejects_raw_media_keys() -> None:
    try:
        TelemetryFrameIn(
            frame_number=1,
            timestamp_ms=100,
            landmarks=_sample_landmarks(),  # type: ignore[arg-type]
            computed_angles={"knee": 92.0, "frame_base64": 1.0},
            fsm_state="BOTTOM",  # type: ignore[arg-type]
        )
        raise AssertionError("Expected ValueError for forbidden media key")
    except ValueError as exc:
        assert "Zero-Knowledge violation" in str(exc)


def test_bipa_consent_workouts_baseline_and_paywall_flow() -> None:
    fake_db = FakeDbSession()
    user = User(user_id=uuid.uuid4(), email="athlete@fitsphere.ai", password_hash="hashed")
    exercise = Exercise(
        exercise_id=uuid.uuid4(),
        slug="bodyweight-squat",
        name="Air Squat",
        category="LOWER_BODY",
        primary_muscles=["quadriceps"],
        is_pro=False,
        fsm_config={"mode": "FLEXION_FIRST"},
    )
    fake_db.add(user)
    fake_db.add(exercise)
    client = _build_client(fake_db)

    # 1. Explicit false BIPA consent is rejected
    bad_consent = client.post(
        "/v1/bipa/consent",
        json={
            "user_id": str(user.user_id),
            "consent_given": False,
            "written_signature_ref": "Alex Athlete",
        },
    )
    assert bad_consent.status_code == 400

    # 2. Valid BIPA consent persists <= 3 year retention window
    ok_consent = client.post(
        "/v1/bipa/consent",
        json={
            "user_id": str(user.user_id),
            "consent_given": True,
            "written_signature_ref": "Alex Athlete",
        },
    )
    assert ok_consent.status_code == 201
    assert ok_consent.json()["consent_given"] is True

    # 3. Baseline 60s functional assessment scorecard
    baseline = client.post(
        "/v1/workouts/baseline-assessment",
        json={
            "user_id": str(user.user_id),
            "overall_mobility_score": 78.5,
            "findings": [
                {
                    "joint": "Ankle",
                    "label": "Ankle Dorsiflexion Restriction",
                    "deviation_degrees": 12.0,
                    "severity": "MODERATE",
                    "recommendation": "Perform knee-to-wall mobilizations.",
                }
            ],
        },
    )
    assert baseline.status_code == 201
    assert baseline.json()["overall_mobility_score"] == 78.5

    # 4. Log workout with telemetry vectors
    workout = client.post(
        "/v1/workouts",
        json={
            "user_id": str(user.user_id),
            "sets": [
                {
                    "exercise_id": str(exercise.exercise_id),
                    "completed_reps": 8,
                    "rejected_reps": 2,
                    "load_kg": 40.0,
                    "max_valgus_index": 0.14,
                    "avg_asymmetry_pct": 6.0,
                    "telemetry_frames": [
                        {
                            "frame_number": 0,
                            "timestamp_ms": 1000,
                            "landmarks": _sample_landmarks(),
                            "computed_angles": {"left_knee": 92.0, "right_knee": 94.0},
                            "fsm_state": "BOTTOM",
                        }
                    ],
                }
            ],
        },
    )
    assert workout.status_code == 201
    assert workout.json()["total_tonnage_kg"] == 320.0
    assert workout.json()["overall_form_score"] == 80.0

    # 5. Paywall dismiss enforces 3-workout cooldown
    dismiss = client.post("/v1/workouts/paywall/dismiss", json={"user_id": str(user.user_id)})
    assert dismiss.status_code == 200
    assert dismiss.json()["next_eligible_workout"] == 4

    ent = client.get(f"/v1/workouts/entitlements/{user.user_id}")
    assert ent.status_code == 200
    assert ent.json()["should_show_paywall"] is False
    assert ent.json()["next_paywall_eligible_workout"] == 4

    # 6. Tier-2 VLM requires paid plan (402 for freemium)
    vlm_blocked = client.post(
        "/v1/vlm/analyze",
        json={
            "user_id": str(user.user_id),
            "exercise_slug": "bodyweight-squat",
            "completed_reps": 8,
            "rejected_reps": 2,
            "keyframes": [
                {
                    "timestamp_ms": 1000,
                    "phase": "BOTTOM",
                    "angles_deg": {"left_knee": 92.0},
                    "valgus_index": 0.14,
                    "asymmetry_pct": 6.0,
                    "landmarks": _sample_landmarks(),
                }
            ],
        },
    )
    assert vlm_blocked.status_code == 402

    # 7. Stripe webhook signature verification
    settings = get_settings()
    original_secret = settings.stripe_webhook_secret
    try:
        settings.stripe_webhook_secret = "whsec_test_secret_123"
        payload = json.dumps(
            {
                "id": "evt_test_1",
                "type": "invoice.paid",
                "data": {"object": {"subscription": "sub_nonexistent"}},
            }
        ).encode("utf-8")
        ts = int(time.time())
        signed = f"{ts}.{payload.decode('utf-8')}".encode("utf-8")
        sig = hmac.new(settings.stripe_webhook_secret.encode("utf-8"), signed, hashlib.sha256).hexdigest()
        header = f"t={ts},v1={sig}"

        bad_sig = client.post(
            "/v1/billing/webhook/stripe",
            content=payload,
            headers={"stripe-signature": "t=1,v1=invalid"},
        )
        assert bad_sig.status_code == 400

        ok_sig = client.post(
            "/v1/billing/webhook/stripe",
            content=payload,
            headers={"stripe-signature": header},
        )
        assert ok_sig.status_code == 200
        assert ok_sig.json()["status"] == "success"
    finally:
        settings.stripe_webhook_secret = original_secret
        app.dependency_overrides.clear()
