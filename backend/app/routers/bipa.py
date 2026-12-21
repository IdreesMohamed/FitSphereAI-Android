"""Illinois BIPA (740 ILCS 14/) explicit consent & retention endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import BipaConsentRecord, User
from app.schemas import BipaConsentCreate, BipaConsentResponse

router = APIRouter(prefix="/bipa", tags=["BIPA Privacy & Consent"])


@router.post("/consent", response_model=BipaConsentResponse, status_code=status.HTTP_201_CREATED)
def record_bipa_consent(payload: BipaConsentCreate, db: Session = Depends(get_db)) -> BipaConsentRecord:
    user = db.get(User, payload.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if not payload.consent_given:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit opt-in consent is required before initializing the camera pipeline.",
        )

    settings = get_settings()
    now = datetime.now(timezone.utc)
    retention_due = now + timedelta(days=settings.bipa_max_retention_days)

    record = BipaConsentRecord(
        user_id=payload.user_id,
        consent_given=True,
        policy_version=payload.policy_version,
        consent_scope=payload.consent_scope,
        purpose_statement=payload.purpose_statement,
        written_signature_ref=payload.written_signature_ref,
        consent_timestamp=now,
        retention_due_date=retention_due,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


@router.get("/consent/{user_id}/status", response_model=BipaConsentResponse)
def get_active_bipa_consent(user_id: uuid.UUID, db: Session = Depends(get_db)) -> BipaConsentRecord:
    now = datetime.now(timezone.utc)
    record = db.scalar(
        select(BipaConsentRecord)
        .where(
            BipaConsentRecord.user_id == user_id,
            BipaConsentRecord.consent_given.is_(True),
            BipaConsentRecord.revoked_at.is_(None),
            BipaConsentRecord.retention_due_date > now,
        )
        .order_by(BipaConsentRecord.consent_timestamp.desc())
        .limit(1)
    )
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active BIPA consent record found for user.",
        )
    return record


@router.delete("/consent/{user_id}", status_code=status.HTTP_200_OK)
def revoke_bipa_consent(user_id: uuid.UUID, db: Session = Depends(get_db)) -> dict[str, str]:
    now = datetime.now(timezone.utc)
    records = db.scalars(
        select(BipaConsentRecord).where(
            BipaConsentRecord.user_id == user_id,
            BipaConsentRecord.revoked_at.is_(None),
        )
    ).all()
    if not records:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No active consent records to revoke.")

    for record in records:
        record.revoked_at = now
        record.consent_given = False

    db.commit()
    return {"status": "revoked", "user_id": str(user_id), "revoked_count": str(len(records))}
