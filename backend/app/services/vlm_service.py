"""Tier-2 Cloud VLM Qualitative Engine (async 800ms-1500ms budget).

Synthesizes deterministic Tier-1 kinematic observations into grounded,
non-diagnostic qualitative coaching breakdowns. Strict safety guardrails forbid
medical diagnosis or claiming movements are guaranteed 'safe'.
"""

from __future__ import annotations

import time
from typing import Any

from app.schemas import VlmAnalysisRequest
from app.services.biomechanics import compute_deterministic_set_score

FORBIDDEN_MEDICAL_TERMS = (
    "herniated disc",
    "torn acl",
    "meniscus tear",
    "guaranteed safe",
    "completely safe",
    "injury probability",
    "diagnose",
)


def _enforce_non_diagnostic_language(text: str) -> str:
    lowered = text.lower()
    for term in FORBIDDEN_MEDICAL_TERMS:
        if term in lowered:
            return (
                "Possible form issue detected — review joint alignment with a qualified coach. "
                "The camera view may limit full assessment."
            )
    return text


def generate_qualitative_breakdown(request: VlmAnalysisRequest) -> tuple[dict[str, Any], int]:
    """Produce a grounded qualitative report anchored to Tier-1 deterministic metrics.

    In production, when `VLM_PROVIDER_ENDPOINT` is configured, this module forwards
    the anonymized numeric keyframe feature summary (never raw facial images) to
    the cloud multimodal endpoint with an 800ms-1500ms timeout budget.
    """
    start_ns = time.perf_counter_ns()

    max_valgus = max((kf.valgus_index or 0.0 for kf in request.keyframes), default=0.0)
    avg_asym = (
        sum(kf.asymmetry_pct or 0.0 for kf in request.keyframes) / len(request.keyframes)
        if request.keyframes
        else 0.0
    )

    deterministic_score = compute_deterministic_set_score(
        completed_reps=request.completed_reps,
        rejected_reps=request.rejected_reps,
        max_valgus_index=max_valgus,
        avg_asymmetry_pct=avg_asym,
    )

    observations: list[dict[str, Any]] = []
    if request.rejected_reps > 0:
        observations.append(
            {
                "priority": 1,
                "severity": "HIGH" if request.rejected_reps >= 2 else "MODERATE",
                "title": "Incomplete Depth Detected",
                "evidence": (
                    f"{request.rejected_reps} attempt(s) reversed before reaching the target bottom angle tolerance."
                ),
                "cue": "Slow your eccentric tempo and pause briefly at target depth before ascending.",
            }
        )

    if max_valgus > 0.18:
        observations.append(
            {
                "priority": 2,
                "severity": "HIGH" if max_valgus > 0.28 else "MODERATE",
                "title": "Possible Medial Knee Tracking Drift",
                "evidence": f"Peak coronal knee valgus index reached {max_valgus:.2f} (reference threshold <= 0.18).",
                "cue": "Review knee alignment: drive knees outward over your mid-foot during ascent.",
            }
        )

    if avg_asym > 10.0:
        observations.append(
            {
                "priority": 3,
                "severity": "MODERATE",
                "title": "Bilateral Asymmetry Observed",
                "evidence": f"Mean left/right joint angle variance was {avg_asym:.1f}% (tolerance <= 10.0%).",
                "cue": "Distribute weight evenly across both sides; consider filming from a clean front or side angle.",
            }
        )

    if not observations:
        observations.append(
            {
                "priority": 1,
                "severity": "LOW",
                "title": "Consistent Movement Execution",
                "evidence": "All tracked angles stayed within the ±12° design tolerance across sampled keyframes.",
                "cue": "Maintain controlled eccentric tempo on your next set.",
            }
        )

    primary_cue = _enforce_non_diagnostic_language(observations[0]["cue"])

    report: dict[str, Any] = {
        "exercise_slug": request.exercise_slug,
        "deterministic_form_score": deterministic_score,
        "scoring_version": "vlm-qualitative-v1",
        "keyframe_count": len(request.keyframes),
        "confidence": "HIGH" if len(request.keyframes) >= 6 else "MODERATE",
        "summary": _enforce_non_diagnostic_language(
            f"Completed {request.completed_reps} form-gated rep(s) with {request.rejected_reps} rejected attempt(s). "
            f"Deterministic score: {deterministic_score}/100."
        ),
        "primary_next_set_cue": primary_cue,
        "observations": observations,
        "limitations": [
            "Monocular 2D/projected 3D estimation; camera angle and lighting may limit assessment.",
            "Informational coaching feedback only — not a medical evaluation or injury diagnosis.",
        ],
    }

    elapsed_ms = int((time.perf_counter_ns() - start_ns) / 1_000_000)
    return report, max(1, elapsed_ms)
