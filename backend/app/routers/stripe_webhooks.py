"""Stripe Billing Engine & Signature-Verified Webhook State Machine."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import stripe
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import PlanTier, Subscription, SubscriptionPlatform, SubscriptionStatus, User
from app.schemas import CheckoutSessionRequest
from app.services.entitlements import sync_user_entitlements

router = APIRouter(prefix="/billing", tags=["Billing & Stripe Webhooks"])


def _map_stripe_status(raw: str | None) -> SubscriptionStatus:
    mapping = {
        "trialing": SubscriptionStatus.TRIALLING,
        "active": SubscriptionStatus.ACTIVE,
        "past_due": SubscriptionStatus.PAST_DUE,
        "unpaid": SubscriptionStatus.PAST_DUE,
        "canceled": SubscriptionStatus.EXPIRED,
        "incomplete_expired": SubscriptionStatus.EXPIRED,
    }
    return mapping.get((raw or "").lower(), SubscriptionStatus.EXPIRED)


def _handle_invoice_paid(db: Session, invoice: dict[str, Any]) -> None:
    ext_sub_id = invoice.get("subscription")
    if not ext_sub_id:
        return
    sub = db.scalar(select(Subscription).where(Subscription.external_subscription_id == ext_sub_id))
    if sub is None:
        return

    period_end_ts = (
        invoice.get("lines", {}).get("data", [{}])[0].get("period", {}).get("end")
    )
    if period_end_ts:
        sub.current_period_end = datetime.fromtimestamp(period_end_ts, tz=timezone.utc)
    else:
        sub.current_period_end = datetime.now(timezone.utc) + timedelta(days=30)

    sub.status = SubscriptionStatus.ACTIVE
    sync_user_entitlements(db, sub.user_id)
    db.commit()


def _handle_subscription_updated(db: Session, obj: dict[str, Any]) -> None:
    ext_sub_id = obj.get("id")
    if not ext_sub_id:
        return
    sub = db.scalar(select(Subscription).where(Subscription.external_subscription_id == ext_sub_id))
    if sub is None:
        metadata_user_id = obj.get("metadata", {}).get("user_id")
        if not metadata_user_id:
            return
        sub = Subscription(
            user_id=uuid.UUID(metadata_user_id),
            platform=SubscriptionPlatform.STRIPE,
            external_customer_id=obj.get("customer"),
            external_subscription_id=ext_sub_id,
            tier=PlanTier.TRAINEE_PREMIUM,
            status=_map_stripe_status(obj.get("status")),
            current_period_end=datetime.now(timezone.utc) + timedelta(days=7),
        )
        db.add(sub)

    sub.status = _map_stripe_status(obj.get("status"))
    sub.cancel_at_period_end = bool(obj.get("cancel_at_period_end", False))
    if obj.get("current_period_end"):
        sub.current_period_end = datetime.fromtimestamp(obj["current_period_end"], tz=timezone.utc)
    if obj.get("trial_end"):
        sub.trial_ends_at = datetime.fromtimestamp(obj["trial_end"], tz=timezone.utc)

    sync_user_entitlements(db, sub.user_id)
    db.commit()


def _handle_invoice_payment_failed(db: Session, invoice: dict[str, Any]) -> None:
    ext_sub_id = invoice.get("subscription")
    if not ext_sub_id:
        return
    sub = db.scalar(select(Subscription).where(Subscription.external_subscription_id == ext_sub_id))
    if sub is None:
        return
    sub.status = SubscriptionStatus.PAST_DUE
    sync_user_entitlements(db, sub.user_id)
    db.commit()


@router.post("/checkout-session")
def create_checkout_session(payload: CheckoutSessionRequest, db: Session = Depends(get_db)) -> dict[str, str]:
    settings = get_settings()
    user = db.get(User, payload.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if not settings.stripe_secret_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Stripe secret key is not configured in this environment.",
        )

    stripe.api_key = settings.stripe_secret_key
    price_id = (
        settings.stripe_price_trainee_annual
        if payload.billing_interval == "annual"
        else settings.stripe_price_trainee_monthly
    )
    if payload.tier == PlanTier.TRAINER_PRO:
        price_id = settings.stripe_price_trainer_pro

    session = stripe.checkout.Session.create(
        mode="subscription",
        customer_email=user.email,
        line_items=[{"price": price_id, "quantity": 1}],
        subscription_data={
            "trial_period_days": payload.trial_days,
            "metadata": {"user_id": str(user.user_id), "tier": payload.tier.value},
        },
        success_url=payload.success_url,
        cancel_url=payload.cancel_url,
    )
    return {"checkout_url": session.url, "session_id": session.id}


@router.post("/webhook/stripe")
async def stripe_webhook(
    request: Request,
    stripe_signature: str | None = Header(default=None, alias="stripe-signature"),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    settings = get_settings()
    payload = await request.body()

    if not settings.stripe_webhook_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Stripe webhook secret is not configured.",
        )
    if not stripe_signature:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing Stripe-Signature header.")

    try:
        event = stripe.Webhook.construct_event(payload, stripe_signature, settings.stripe_webhook_secret)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid payload.")
    except stripe.SignatureVerificationError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid Stripe signature.")

    event_type = event["type"]
    data_object = event["data"]["object"]

    if event_type == "invoice.paid":
        _handle_invoice_paid(db, data_object)
    elif event_type in ("customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"):
        _handle_subscription_updated(db, data_object)
    elif event_type == "invoice.payment_failed":
        _handle_invoice_payment_failed(db, data_object)

    return {"status": "success", "event_type": event_type}
