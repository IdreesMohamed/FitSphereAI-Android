"""Server-side deterministic biomechanical verification engine.

Matches the on-device Tier-1 Kotlin and TypeScript math engines identically so
scoring cannot be hallucinated or altered by any LLM/VLM layer.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

EPSILON = 1e-6


@dataclass(frozen=True)
class Point3D:
    x: float
    y: float
    z: float = 0.0
    visibility: float = 1.0


def joint_angle_degrees(a: Point3D, b: Point3D, c: Point3D) -> float:
    """3-Point Joint Angle Formula around vertex B:

    theta = |atan2(C.y - B.y, C.x - B.x) - atan2(A.y - B.y, A.x - B.x)| * (180 / PI)
    If theta > 180°, theta = 360° - theta.
    """
    radians = math.atan2(c.y - b.y, c.x - b.x) - math.atan2(a.y - b.y, a.x - b.x)
    theta = abs(radians * (180.0 / math.pi))
    if theta > 180.0:
        theta = 360.0 - theta
    return round(theta, 2)


def knee_valgus_index(hip: Point3D, knee: Point3D, ankle: Point3D) -> float:
    """Coronal-plane Knee Valgus Index:

    V_valgus = |x_knee - x_ankle| / ||x_hip - x_ankle||
    """
    denom = abs(hip.x - ankle.x)
    if denom < EPSILON:
        return round(abs(knee.x - ankle.x), 4)
    return round(abs(knee.x - ankle.x) / denom, 4)


def bilateral_asymmetry_index(theta_left: float, theta_right: float) -> float:
    """Bilateral Asymmetry Index:

    A_joint = (|theta_left - theta_right| / max(theta_left, theta_right)) * 100%
    """
    denom = max(abs(theta_left), abs(theta_right))
    if denom < EPSILON:
        return 0.0
    return round((abs(theta_left - theta_right) / denom) * 100.0, 2)


def compute_deterministic_set_score(
    completed_reps: int,
    rejected_reps: int,
    max_valgus_index: float | None,
    avg_asymmetry_pct: float | None,
    max_allowed_valgus: float = 0.18,
    max_allowed_asymmetry: float = 10.0,
) -> float:
    """Deterministic, auditable set form score in [0, 100]."""
    total_attempts = completed_reps + rejected_reps
    if total_attempts == 0:
        return 0.0

    rom_score = (completed_reps / total_attempts) * 100.0

    valgus_penalty = 0.0
    if max_valgus_index is not None and max_valgus_index > max_allowed_valgus:
        excess = max_valgus_index - max_allowed_valgus
        valgus_penalty = min(30.0, excess * 120.0)

    asymmetry_penalty = 0.0
    if avg_asymmetry_pct is not None and avg_asymmetry_pct > max_allowed_asymmetry:
        excess = avg_asymmetry_pct - max_allowed_asymmetry
        asymmetry_penalty = min(25.0, excess * 1.5)

    final_score = max(0.0, min(100.0, rom_score - valgus_penalty - asymmetry_penalty))
    return round(final_score, 1)
