"""Tier-2 Cloud VLM Qualitative Engine async analysis endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import SessionLocal, get_db
from app.models import User, VlmAnalysisJob, VlmJobStatus
from app.schemas import VlmAnalysisRequest, VlmAnalysisResponse
from app.services.entitlements import sync_user_entitlements
from app.services.vlm_service import generate_qualitative_breakdown

router = APIRouter(prefix="/vlm", tags=["Tier-2 Qualitative VLM Engine"])


def _run_vlm_job(job_id: uuid.UUID, request_payload: VlmAnalysisRequest) -> None:
    db = SessionLocal()
    try:
        job = db.get(VlmAnalysisJob, job_id)
        if job is None:
            return
        job.status = VlmJobStatus.PROCESSING
        db.commit()

        report, latency_ms = generate_qualitative_breakdown(request_payload)
        job.qualitative_report = report
        job.latency_ms = latency_ms
        job.status = VlmJobStatus.COMPLETED
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        job = db.get(VlmAnalysisJob, job_id)
        if job is not None:
            job.status = VlmJobStatus.FAILED
            job.error_message = str(exc)
            db.commit()
    finally:
        db.close()


@router.post("/analyze", response_model=VlmAnalysisResponse, status_code=status.HTTP_202_ACCEPTED)
def enqueue_qualitative_analysis(
    payload: VlmAnalysisRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> VlmAnalysisJob:
    user = db.get(User, payload.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    entitlement = sync_user_entitlements(db, payload.user_id)
    if not entitlement.can_use_vlm_analysis:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Tier-2 Cloud VLM qualitative breakdown requires an active trial or Trainee Premium plan.",
        )

    job = VlmAnalysisJob(
        user_id=payload.user_id,
        set_id=payload.set_id,
        status=VlmJobStatus.QUEUED,
        keyframe_payload=payload.model_dump(mode="json"),
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    background_tasks.add_task(_run_vlm_job, job.job_id, payload)
    return job


@router.get("/jobs/{job_id}", response_model=VlmAnalysisResponse)
def get_vlm_job(job_id: uuid.UUID, db: Session = Depends(get_db)) -> VlmAnalysisJob:
    job = db.get(VlmAnalysisJob, job_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis job not found.")
    return job
