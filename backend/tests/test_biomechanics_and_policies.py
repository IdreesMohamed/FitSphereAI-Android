"""Unit tests for deterministic biomechanics and paywall cooldown rules."""

from app.services.biomechanics import (
    Point3D,
    bilateral_asymmetry_index,
    compute_deterministic_set_score,
    joint_angle_degrees,
    knee_valgus_index,
)
from app.services.entitlements import evaluate_paywall_cooldown


def test_joint_angle_right_angle() -> None:
    a = Point3D(0.0, 1.0)
    b = Point3D(0.0, 0.0)
    c = Point3D(1.0, 0.0)
    assert joint_angle_degrees(a, b, c) == 90.0


def test_joint_angle_reflex_wraps_under_180() -> None:
    a = Point3D(1.0, 0.0)
    b = Point3D(0.0, 0.0)
    c = Point3D(0.0, -1.0)
    assert joint_angle_degrees(a, b, c) == 90.0


def test_knee_valgus_index() -> None:
    hip = Point3D(0.60, 0.20)
    knee = Point3D(0.55, 0.50)
    ankle = Point3D(0.50, 0.85)
    assert knee_valgus_index(hip, knee, ankle) == 0.5


def test_bilateral_asymmetry_index() -> None:
    assert bilateral_asymmetry_index(90.0, 100.0) == 10.0
    assert bilateral_asymmetry_index(0.0, 0.0) == 0.0


def test_deterministic_set_score_penalties() -> None:
    perfect = compute_deterministic_set_score(10, 0, max_valgus_index=0.10, avg_asymmetry_pct=4.0)
    assert perfect == 100.0
    degraded = compute_deterministic_set_score(8, 2, max_valgus_index=0.28, avg_asymmetry_pct=14.0)
    assert degraded < 80.0


def test_paywall_three_workout_cooldown() -> None:
    assert evaluate_paywall_cooldown(1, None, has_active_paid_plan=False).should_show is True
    assert evaluate_paywall_cooldown(2, 1, has_active_paid_plan=False).should_show is False
    assert evaluate_paywall_cooldown(3, 1, has_active_paid_plan=False).should_show is False
    assert evaluate_paywall_cooldown(4, 1, has_active_paid_plan=False).should_show is True
    assert evaluate_paywall_cooldown(10, 1, has_active_paid_plan=True).should_show is False
