from __future__ import annotations

import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Enum as SAEnum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class SubscriptionPlatform(str, enum.Enum):
    APPLE = "APPLE"
    GOOGLE = "GOOGLE"
    STRIPE = "STRIPE"


class SubscriptionStatus(str, enum.Enum):
    TRIALLING = "TRIALLING"
    ACTIVE = "ACTIVE"
    PAST_DUE = "PAST_DUE"
    EXPIRED = "EXPIRED"


class PlanTier(str, enum.Enum):
    FREEMIUM = "FREEMIUM"
    TRAINEE_PREMIUM = "TRAINEE_PREMIUM"
    TRAINER_PRO = "TRAINER_PRO"
    ENTERPRISE = "ENTERPRISE"


class FsmPhase(str, enum.Enum):
    IDLE = "IDLE"
    DESCENDING = "DESCENDING"
    BOTTOM = "BOTTOM"
    ASCENDING = "ASCENDING"
    TOP = "TOP"


class VlmJobStatus(str, enum.Enum):
    QUEUED = "QUEUED"
    PROCESSING = "PROCESSING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("readiness_score BETWEEN 0 AND 100", name="chk_users_readiness"),
        CheckConstraint("strength_score BETWEEN 0 AND 100", name="chk_users_strength"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    readiness_score: Mapped[int] = mapped_column(Integer, nullable=False, default=75)
    strength_score: Mapped[int] = mapped_column(Integer, nullable=False, default=50)
    completed_workouts_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_paywall_dismissed_workout: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=utcnow
    )

    consent_records: Mapped[list[BipaConsentRecord]] = relationship(back_populates="user", cascade="all, delete-orphan")
    subscriptions: Mapped[list[Subscription]] = relationship(back_populates="user", cascade="all, delete-orphan")
    entitlement: Mapped[UserEntitlement | None] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    workouts: Mapped[list[Workout]] = relationship(back_populates="user", cascade="all, delete-orphan")


class BipaConsentRecord(Base):
    __tablename__ = "bipa_consent_records"

    consent_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True
    )
    consent_given: Mapped[bool] = mapped_column(Boolean, nullable=False)
    policy_version: Mapped[str] = mapped_column(String(32), nullable=False, default="1.0.0")
    consent_scope: Mapped[str] = mapped_column(Text, nullable=False)
    purpose_statement: Mapped[str] = mapped_column(Text, nullable=False)
    written_signature_ref: Mapped[str] = mapped_column(String(128), nullable=False)
    consent_timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    retention_due_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship(back_populates="consent_records")


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True
    )
    platform: Mapped[SubscriptionPlatform] = mapped_column(
        SAEnum(SubscriptionPlatform, name="subscription_platform", create_type=False), nullable=False
    )
    status: Mapped[SubscriptionStatus] = mapped_column(
        SAEnum(SubscriptionStatus, name="subscription_status", create_type=False), nullable=False
    )
    tier: Mapped[PlanTier] = mapped_column(
        SAEnum(PlanTier, name="plan_tier", create_type=False), nullable=False, default=PlanTier.FREEMIUM
    )
    external_customer_id: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    external_subscription_id: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    external_price_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    cancel_at_period_end: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    trial_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    current_period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=utcnow
    )

    user: Mapped[User] = relationship(back_populates="subscriptions")


class UserEntitlement(Base):
    __tablename__ = "user_entitlements"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), primary_key=True
    )
    can_access_pro_exercises: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    can_use_vlm_analysis: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    daily_set_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    daily_sets_used: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    daily_quota_reset_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=utcnow
    )

    user: Mapped[User] = relationship(back_populates="entitlement")


class Exercise(Base):
    __tablename__ = "exercises"

    exercise_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    primary_muscles: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, default=list)
    is_pro: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    fsm_config: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class Workout(Base):
    __tablename__ = "workouts"

    workout_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True
    )
    overall_form_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_tonnage_kg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    scoring_version: Mapped[str] = mapped_column(String(32), nullable=False, default="kinematic-v1.0")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    user: Mapped[User] = relationship(back_populates="workouts")
    sets: Mapped[list[WorkoutSet]] = relationship(back_populates="workout", cascade="all, delete-orphan")


class WorkoutSet(Base):
    __tablename__ = "workout_sets"

    set_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    workout_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workouts.workout_id", ondelete="CASCADE"), nullable=False, index=True
    )
    exercise_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exercises.exercise_id", ondelete="RESTRICT"), nullable=False, index=True
    )
    set_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    completed_reps: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rejected_reps: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    load_kg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    set_form_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    tut_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_valgus_index: Mapped[float | None] = mapped_column(Float, nullable=True)
    avg_asymmetry_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    rpe: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    workout: Mapped[Workout] = relationship(back_populates="sets")
    telemetry: Mapped[list[ExerciseTelemetry]] = relationship(back_populates="workout_set", cascade="all, delete-orphan")


class ExerciseTelemetry(Base):
    __tablename__ = "exercise_telemetry"
    __table_args__ = (UniqueConstraint("set_id", "frame_number", name="uq_telemetry_set_frame"),)

    telemetry_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    set_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workout_sets.set_id", ondelete="CASCADE"), nullable=False, index=True
    )
    frame_number: Mapped[int] = mapped_column(Integer, nullable=False)
    timestamp_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)
    landmark_coords: Mapped[list] = mapped_column(JSONB, nullable=False)
    computed_angles: Mapped[dict] = mapped_column(JSONB, nullable=False)
    fsm_state: Mapped[FsmPhase] = mapped_column(
        SAEnum(FsmPhase, name="fsm_phase", create_type=False), nullable=False, default=FsmPhase.IDLE
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    workout_set: Mapped[WorkoutSet] = relationship(back_populates="telemetry")


class BaselineAssessment(Base):
    __tablename__ = "baseline_assessments"

    assessment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True
    )
    overall_mobility_score: Mapped[float] = mapped_column(Float, nullable=False)
    findings: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    protocol_version: Mapped[str] = mapped_column(String(32), nullable=False, default="baseline-60s-v1")
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class VlmAnalysisJob(Base):
    __tablename__ = "vlm_analysis_jobs"

    job_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True
    )
    set_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workout_sets.set_id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[VlmJobStatus] = mapped_column(
        SAEnum(VlmJobStatus, name="vlm_job_status", create_type=False), nullable=False, default=VlmJobStatus.QUEUED
    )
    keyframe_payload: Mapped[dict] = mapped_column(JSONB, nullable=False)
    qualitative_report: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    scoring_version: Mapped[str] = mapped_column(String(32), nullable=False, default="vlm-qualitative-v1")
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
