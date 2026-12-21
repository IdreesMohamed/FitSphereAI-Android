package com.example.fitsphereai.domain.engine

import com.example.fitsphereai.domain.model.JointStatus
import com.example.fitsphereai.domain.model.KinematicScorecard
import com.example.fitsphereai.domain.model.MobilityFinding
import com.example.fitsphereai.domain.model.PaywallState

/**
 * Conversion Rate Optimization (CRO) Paywall Cooldown Policy.
 *
 * Enforces a strict 3-workout cooldown period between subsequent paywall prompts
 * after dismissal, and builds the instant Kinematic Scorecard after the 60-second
 * onboarding baseline functional assessment.
 */
object PaywallTriggerPolicy {
    const val COOLDOWN_WORKOUTS: Int = 3

    fun shouldShowPaywall(state: PaywallState): Boolean {
        if (state.isSubscribed) return false
        val dismissedAt = state.lastDismissedWorkout ?: return true
        return (state.completedWorkoutsCount - dismissedAt) >= COOLDOWN_WORKOUTS
    }

    fun nextEligibleWorkout(state: PaywallState): Int? {
        val dismissedAt = state.lastDismissedWorkout ?: return null
        val target = dismissedAt + COOLDOWN_WORKOUTS
        return if (state.completedWorkoutsCount >= target) null else target
    }

    fun evaluateBaselineAssessment(
        minSquatKneeAngleDeg: Float,
        ankleDorsiflexionDeviationDeg: Float = 12f,
        peakValgusIndex: Float = 0.14f,
        bilateralAsymmetryPct: Float = 7.5f,
        nowMs: Long = System.currentTimeMillis()
    ): KinematicScorecard {
        val findings = mutableListOf<MobilityFinding>()

        val ankleStatus = when {
            ankleDorsiflexionDeviationDeg >= 15f -> JointStatus.MAJOR_ERROR
            ankleDorsiflexionDeviationDeg >= 8f -> JointStatus.MINOR_DEVIATION
            else -> JointStatus.OPTIMAL
        }
        findings += MobilityFinding(
            joint = "Ankle",
            label = "Ankle Dorsiflexion Restriction",
            deviationDegrees = ankleDorsiflexionDeviationDeg,
            status = ankleStatus,
            recommendation = "Add 3x30s knee-to-wall ankle mobilizations before lower-body sessions."
        )

        val depthGap = (minSquatKneeAngleDeg - 90f).coerceAtLeast(0f)
        findings += MobilityFinding(
            joint = "Hip / Knee",
            label = if (depthGap <= 12f) "Squat Depth Target Met" else "Hip Flexion Depth Limit",
            deviationDegrees = depthGap,
            status = when {
                depthGap <= 12f -> JointStatus.OPTIMAL
                depthGap <= 20f -> JointStatus.MINOR_DEVIATION
                else -> JointStatus.MAJOR_ERROR
            },
            recommendation = "Pair goblet squat pauses with hip capsule openers to build bottom stability."
        )

        val asymStatus = when {
            bilateralAsymmetryPct > 15f -> JointStatus.MAJOR_ERROR
            bilateralAsymmetryPct > 10f -> JointStatus.MINOR_DEVIATION
            else -> JointStatus.OPTIMAL
        }
        findings += MobilityFinding(
            joint = "Coronal Tracking",
            label = "Bilateral Load Balance",
            deviationDegrees = bilateralAsymmetryPct,
            status = asymStatus,
            recommendation = if (peakValgusIndex > 0.18f) {
                "Review knee alignment during ascent; include banded lateral walks."
            } else {
                "Maintain symmetrical foot pressure across left and right stance."
            }
        )

        val penalty = (ankleDorsiflexionDeviationDeg * 1.1f + depthGap * 0.8f + bilateralAsymmetryPct * 0.6f).toInt()
        val overallScore = (100 - penalty).coerceIn(45, 98)

        return KinematicScorecard(
            overallMobilityScore = overallScore,
            findings = findings,
            completedAtMs = nowMs
        )
    }
}
