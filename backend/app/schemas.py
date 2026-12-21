from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models import FsmPhase, PlanTier, SubscriptionPlatform, SubscriptionStatus, VlmJobStatus


class LandmarkPoint(BaseModel):
    """Normalized 3D MediaPipe BlazePose landmark (coordinates only, zero pixel data)."""

    index: int = Field(ge=0, le=32)
    x: float = Field(ge=-2.0, le=3.0)
    y: float = Field(ge=-2.0, le=3.0)
    z: float = Field(ge=-5.0, le=5.0)
    visibility: float = Field(ge=0.0, le=1.0, default=1.0)


class BipaConsentCreate(BaseModel):
    user_id: uuid.UUID
    consent_given: bool
    policy_version: str = "1.0.0"
    written_signature_ref: str = Field(min_length=4, max_length=128)
    purpose_statement: str = (
        "Real-time biomechanical exercise form coaching, repetition counting, and mobility scoring."
    )
    consent_scope: str = (
        "Ephemeral on-device 33-landmark pose estimation processed solely in volatile RAM (<33ms lifecycle). "
        "Zero raw video streams or unencrypted facial images are stored or transmitted."
    )


class BipaConsentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    consent_id: uuid.UUID
    user_id: uuid.UUID
    consent_given: bool
    policy_version: str
    consent_scope: str
    purpose_statement: str
    consent_timestamp: datetime
    retention_due_date: datetime
    revoked_at: datetime | None


class EntitlementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: uuid.UUID
    can_access_pro_exercises: bool
    can_use_vlm_analysis: bool
    daily_set_limit: int
    daily_sets_used: int
    should_show_paywall: bool = False
    paywall_reason: str | None = None
    next_paywall_eligible_workout: int | None = None


class PaywallDismissRequest(BaseModel):
    user_id: uuid.UUID


class TelemetryFrameIn(BaseModel):
    frame_number: int = Field(ge=0)
    timestamp_ms: int = Field(ge=0)
    landmarks: list[LandmarkPoint] = Field(min_length=33, max_length=33)
    computed_angles: dict[str, float]
    fsm_state: FsmPhase

    @field_validator("computed_angles")
    @classmethod
    def reject_non_numeric_or_media_keys(cls, v: dict[str, float]) -> dict[str, float]:
        forbidden = {"image", "frame_base64", "video", "pixel_buffer", "jpeg", "png"}
        for key in v:
            if key.lower() in forbidden:
                raise ValueError(f"Zero-Knowledge violation: raw media key '{key}' is forbidden.")
        return v


class WorkoutSetCreate(BaseModel):
    exercise_id: uuid.UUID
    set_number: int = Field(default=1, ge=1)
    completed_reps: int = Field(default=0, ge=0)
    rejected_reps: int = Field(default=0, ge=0)
    load_kg: float = Field(default=0.0, ge=0.0)
    tut_seconds: int = Field(default=0, ge=0)
    max_valgus_index: float | None = Field(default=None, ge=0.0)
    avg_asymmetry_pct: float | None = Field(default=None, ge=0.0, le=100.0)
    set_form_score: float | None = Field(default=None, ge=0.0, le=100.0)
    rpe: float | None = Field(default=None, ge=1.0, le=10.0)
    telemetry_frames: list[TelemetryFrameIn] = Field(default_factory=list, max_length=1800)


class WorkoutCreate(BaseModel):
    user_id: uuid.UUID
    notes: str | None = None
    sets: list[WorkoutSetCreate] = Field(default_factory=list)


class WorkoutResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    workout_id: uuid.UUID
    user_id: uuid.UUID
    overall_form_score: float | None
    total_tonnage_kg: float
    scoring_version: str
    started_at: datetime
    completed_at: datetime | None


class MobilityFinding(BaseModel):
    joint: str
    label: str
    deviation_degrees: float = Field(ge=0.0)
    severity: Literal["LOW", "MODERATE", "HIGH"]
    recommendation: str


class BaselineAssessmentCreate(BaseModel):
    user_id: uuid.UUID
    overall_mobility_score: float = Field(ge=0.0, le=100.0)
    findings: list[MobilityFinding] = Field(default_factory=list)


class BaselineAssessmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    assessment_id: uuid.UUID
    user_id: uuid.UUID
    overall_mobility_score: float
    findings: list[dict[str, Any]]
    protocol_version: str
    completed_at: datetime


class KeyframeSummary(BaseModel):
    """Anonymized numeric keyframe snapshot for Tier-2 async VLM qualitative analysis."""

    timestamp_ms: int = Field(ge=0)
    phase: FsmPhase
    angles_deg: dict[str, float]
    valgus_index: float | None = None
    asymmetry_pct: float | None = None
    landmarks: list[LandmarkPoint] = Field(min_length=33, max_length=33)


class VlmAnalysisRequest(BaseModel):
    user_id: uuid.UUID
    set_id: uuid.UUID | None = None
    exercise_slug: str
    completed_reps: int = Field(ge=0)
    rejected_reps: int = Field(ge=0)
    keyframes: list[KeyframeSummary] = Field(min_length=1, max_length=16)


class VlmAnalysisResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    job_id: uuid.UUID
    status: VlmJobStatus
    latency_ms: int | None
    scoring_version: str
    qualitative_report: dict[str, Any] | None
    created_at: datetime
    completed_at: datetime | None


class CheckoutSessionRequest(BaseModel):
    user_id: uuid.UUID
    tier: PlanTier = PlanTier.TRAINEE_PREMIUM
    billing_interval: Literal["monthly", "annual"] = "monthly"
    success_url: str
    cancel_url: str
    trial_days: int = Field(default=7, ge=0, le=30)


class SubscriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    platform: SubscriptionPlatform
    status: SubscriptionStatus
    tier: PlanTier
    current_period_end: datetime
    cancel_at_period_end: bool
