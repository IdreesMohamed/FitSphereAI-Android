"""Entitlement resolution & CRO 3-workout paywall cooldown policy."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import PlanTier, Subscription, SubscriptionStatus, User, UserEntitlement


@dataclass(frozen=True)
class PaywallDecision:
    should_show: bool
    reason: str | None
    next_eligible_workout: int | None


def evaluate_paywall_cooldown(
    completed_workouts_count: int,
    last_dismissed_workout: int | None,
    has_active_paid_plan: bool,
    cooldown_workouts: int | None = None,
) -> PaywallDecision:
    """Enforce strict 3-workout cooldown between subsequent paywall prompts."""
    if has_active_paid_plan:
        return PaywallDecision(should_show=False, reason="already_subscribed", next_eligible_workout=None)

    cooldown = cooldown_workouts if cooldown_workouts is not None else get_settings().paywall_workout_cooldown

    if last_dismissed_workout is None:
        return PaywallDecision(should_show=True, reason="intent_trigger_eligible", next_eligible_workout=None)

    workouts_since_dismiss = completed_workouts_count - last_dismissed_workout
    if workouts_since_dismiss >= cooldown:
        return PaywallDecision(should_show=True, reason="cooldown_elapsed", next_eligible_workout=None)

    return PaywallDecision(
        should_show=False,
        reason="cooldown_active",
        next_eligible_workout=last_dismissed_workout + cooldown,
    )


def sync_user_entitlements(db: Session, user_id: uuid.UUID) -> UserEntitlement:
    """Project the user's active Subscription row onto `user_entitlements`."""
    settings = get_settings()
    now = datetime.now(timezone.utc)

    active_sub = db.scalar(
        select(Subscription)
        .where(
            Subscription.user_id == user_id,
            Subscription.status.in_([SubscriptionStatus.TRIALLING, SubscriptionStatus.ACTIVE]),
            Subscription.current_period_end > now,
        )
        .order_by(Subscription.current_period_end.desc())
        .limit(1)
    )

    entitlement = db.get(UserEntitlement, user_id)
    if entitlement is None:
        entitlement = UserEntitlement(user_id=user_id)
        db.add(entitlement)

    if active_sub is not None and active_sub.tier != PlanTier.FREEMIUM:
        entitlement.can_access_pro_exercises = True
        entitlement.can_use_vlm_analysis = True
        entitlement.daily_set_limit = 9999
    else:
        entitlement.can_access_pro_exercises = False
        entitlement.can_use_vlm_analysis = False
        entitlement.daily_set_limit = settings.freemium_daily_set_limit

    db.flush()
    return entitlement


def has_paid_access(db: Session, user: User) -> bool:
    entitlement = db.get(UserEntitlement, user.user_id)
    return bool(entitlement and entitlement.can_access_pro_exercises)
