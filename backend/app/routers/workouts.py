"""Workouts, coordinate-only telemetry ingestion, baseline assessment & paywall status."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    BaselineAssessment,
    BipaConsentRecord,
    Exercise,
    ExerciseTelemetry,
    User,
    Workout,
    WorkoutSet,
)
from app.schemas import (
    BaselineAssessmentCreate,
    BaselineAssessmentResponse,
    EntitlementResponse,
    PaywallDismissRequest,
    WorkoutCreate,
    WorkoutResponse,
)
from app.services.biomechanics import compute_deterministic_set_score
from app.services.entitlements import evaluate_paywall_cooldown, sync_user_entitlements

router = APIRouter(prefix="/workouts", tags=["Workouts & Telemetry"])


def _require_active_bipa_consent(db: Session, user_id: uuid.UUID) -> None:
    now = datetime.now(timezone.utc)
    consent = db.scalar(
        select(BipaConsentRecord)
        .where(
            BipaConsentRecord.user_id == user_id,
            BipaConsentRecord.consent_given.is_(True),
            BipaConsentRecord.revoked_at.is_(None),
            BipaConsentRecord.retention_due_date > now,
        )
        .limit(1)
    )
    if consent is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Active Illinois BIPA consent required before storing telemetry vectors.",
        )


@router.post("", response_model=WorkoutResponse, status_code=status.HTTP_201_CREATED)
def log_workout(payload: WorkoutCreate, db: Session = Depends(get_db)) -> Workout:
    user = db.get(User, payload.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    has_telemetry = any(len(s.telemetry_frames) > 0 for s in payload.sets)
    if has_telemetry:
        _require_active_bipa_consent(db, payload.user_id)

    entitlement = sync_user_entitlements(db, payload.user_id)
    if not entitlement.can_access_pro_exercises:
        remaining = max(0, entitlement.daily_set_limit - entitlement.daily_sets_used)
        if len(payload.sets) > remaining:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=f"Daily freemium set limit reached ({entitlement.daily_set_limit}/day).",
            )

    workout = Workout(
        user_id=payload.user_id,
        notes=payload.notes,
        completed_at=datetime.now(timezone.utc),
    )
    db.add(workout)
    db.flush()

    total_tonnage = 0.0
    set_scores: list[float] = []

    for s in payload.sets:
        exercise = db.get(Exercise, s.exercise_id)
        if exercise is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Exercise {s.exercise_id} not found.")

        computed_score = compute_deterministic_set_score(
            completed_reps=s.completed_reps,
            rejected_reps=s.rejected_reps,
            max_valgus_index=s.max_valgus_index,
            avg_asymmetry_pct=s.avg_asymmetry_pct,
        )
        set_scores.append(computed_score)
        total_tonnage += s.load_kg * s.completed_reps

        workout_set = WorkoutSet(
            workout_id=workout.workout_id,
            exercise_id=s.exercise_id,
            set_number=s.set_number,
            completed_reps=s.completed_reps,
            rejected_reps=s.rejected_reps,
            load_kg=s.load_kg,
            set_form_score=computed_score,
            tut_seconds=s.tut_seconds,
            max_valgus_index=s.max_valgus_index,
            avg_asymmetry_pct=s.avg_asymmetry_pct,
            rpe=s.rpe,
        )
        db.add(workout_set)
        db.flush()

        for frame in s.telemetry_frames:
            telemetry_row = ExerciseTelemetry(
                set_id=workout_set.set_id,
                frame_number=frame.frame_number,
                timestamp_ms=frame.timestamp_ms,
                landmark_coords=[pt.model_dump() for pt in frame.landmarks],
                computed_angles=frame.computed_angles,
                fsm_state=frame.fsm_state,
            )
            db.add(telemetry_row)

    workout.total_tonnage_kg = round(total_tonnage, 2)
    workout.overall_form_score = round(sum(set_scores) / len(set_scores), 1) if set_scores else None
    user.completed_workouts_count = (user.completed_workouts_count or 0) + 1
    entitlement.daily_sets_used = (entitlement.daily_sets_used or 0) + len(payload.sets)

    db.commit()
    db.refresh(workout)
    return workout


@router.post("/baseline-assessment", response_model=BaselineAssessmentResponse, status_code=status.HTTP_201_CREATED)
def submit_baseline_assessment(
    payload: BaselineAssessmentCreate, db: Session = Depends(get_db)
) -> BaselineAssessment:
    user = db.get(User, payload.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    assessment = BaselineAssessment(
        user_id=payload.user_id,
        overall_mobility_score=payload.overall_mobility_score,
        findings=[f.model_dump() for f in payload.findings],
    )
    db.add(assessment)
    db.commit()
    db.refresh(assessment)
    return assessment


@router.get("/entitlements/{user_id}", response_model=EntitlementResponse)
def get_user_entitlements(user_id: uuid.UUID, db: Session = Depends(get_db)) -> EntitlementResponse:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    entitlement = sync_user_entitlements(db, user_id)
    decision = evaluate_paywall_cooldown(
        completed_workouts_count=user.completed_workouts_count,
        last_dismissed_workout=user.last_paywall_dismissed_workout,
        has_active_paid_plan=entitlement.can_access_pro_exercises,
    )
    db.commit()

    return EntitlementResponse(
        user_id=user_id,
        can_access_pro_exercises=entitlement.can_access_pro_exercises,
        can_use_vlm_analysis=entitlement.can_use_vlm_analysis,
        daily_set_limit=entitlement.daily_set_limit,
        daily_sets_used=entitlement.daily_sets_used,
        should_show_paywall=decision.should_show,
        paywall_reason=decision.reason,
        next_paywall_eligible_workout=decision.next_eligible_workout,
    )


@router.post("/paywall/dismiss", status_code=status.HTTP_200_OK)
def dismiss_paywall(payload: PaywallDismissRequest, db: Session = Depends(get_db)) -> dict[str, int]:
    user = db.get(User, payload.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.last_paywall_dismissed_workout = user.completed_workouts_count
    db.commit()
    return {
        "dismissed_at_workout": user.completed_workouts_count,
        "next_eligible_workout": user.completed_workouts_count + 3,
    }
