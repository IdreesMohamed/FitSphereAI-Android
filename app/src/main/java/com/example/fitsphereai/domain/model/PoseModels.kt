package com.example.fitsphereai.domain.model

import androidx.compose.runtime.Immutable

/**
 * MediaPipe BlazePose 33-landmark topology indices.
 */
object LandmarkIndex {
    const val NOSE = 0
    const val LEFT_EYE_INNER = 1
    const val LEFT_EYE = 2
    const val LEFT_EYE_OUTER = 3
    const val RIGHT_EYE_INNER = 4
    const val RIGHT_EYE = 5
    const val RIGHT_EYE_OUTER = 6
    const val LEFT_EAR = 7
    const val RIGHT_EAR = 8
    const val MOUTH_LEFT = 9
    const val MOUTH_RIGHT = 10
    const val LEFT_SHOULDER = 11
    const val RIGHT_SHOULDER = 12
    const val LEFT_ELBOW = 13
    const val RIGHT_ELBOW = 14
    const val LEFT_WRIST = 15
    const val RIGHT_WRIST = 16
    const val LEFT_PINKY = 17
    const val RIGHT_PINKY = 18
    const val LEFT_INDEX = 19
    const val RIGHT_INDEX = 20
    const val LEFT_THUMB = 21
    const val RIGHT_THUMB = 22
    const val LEFT_HIP = 23
    const val RIGHT_HIP = 24
    const val LEFT_KNEE = 25
    const val RIGHT_KNEE = 26
    const val LEFT_ANKLE = 27
    const val RIGHT_ANKLE = 28
    const val LEFT_HEEL = 29
    const val RIGHT_HEEL = 30
    const val LEFT_FOOT_INDEX = 31
    const val RIGHT_FOOT_INDEX = 32

    const val TOTAL_LANDMARKS = 33

    val SKELETON_CONNECTIONS: List<Pair<Int, Int>> = listOf(
        // Torso
        LEFT_SHOULDER to RIGHT_SHOULDER,
        LEFT_HIP to RIGHT_HIP,
        LEFT_SHOULDER to LEFT_HIP,
        RIGHT_SHOULDER to RIGHT_HIP,
        // Head anchor
        NOSE to LEFT_SHOULDER,
        NOSE to RIGHT_SHOULDER,
        // Left arm
        LEFT_SHOULDER to LEFT_ELBOW,
        LEFT_ELBOW to LEFT_WRIST,
        // Right arm
        RIGHT_SHOULDER to RIGHT_ELBOW,
        RIGHT_ELBOW to RIGHT_WRIST,
        // Left leg
        LEFT_HIP to LEFT_KNEE,
        LEFT_KNEE to LEFT_ANKLE,
        LEFT_ANKLE to LEFT_HEEL,
        LEFT_HEEL to LEFT_FOOT_INDEX,
        LEFT_ANKLE to LEFT_FOOT_INDEX,
        // Right leg
        RIGHT_HIP to RIGHT_KNEE,
        RIGHT_KNEE to RIGHT_ANKLE,
        RIGHT_ANKLE to RIGHT_HEEL,
        RIGHT_HEEL to RIGHT_FOOT_INDEX,
        RIGHT_ANKLE to RIGHT_FOOT_INDEX
    )
}

@Immutable
data class Landmark3D(
    val x: Float,
    val y: Float,
    val z: Float = 0f,
    val visibility: Float = 1f
)

@Immutable
data class PoseFrame(
    val landmarks: List<Landmark3D>,
    val timestampMs: Long,
    val frameNumber: Long,
    val ramPurgeLatencyMs: Double = 0.0,
    val isSimulated: Boolean = false
)

enum class JointStatus {
    OPTIMAL,          // Green: within ±12° design tolerance
    MINOR_DEVIATION,  // Amber/Yellow: minor deviation needing adjustment
    MAJOR_ERROR       // Red: major form error
}

enum class FsmPhase {
    IDLE,
    DESCENDING,
    BOTTOM,
    ASCENDING,
    TOP
}

enum class FsmMode {
    FLEXION_FIRST,    // e.g., Squat, RDL, Push-Up (angle decreases toward bottom target)
    EXTENSION_FIRST   // e.g., Overhead Shoulder Press (angle increases toward lockout target)
}

enum class PrimaryJoint {
    KNEE,
    HIP,
    ELBOW
}

@Immutable
data class ExerciseConfig(
    val slug: String,
    val name: String,
    val category: String,
    val mode: FsmMode,
    val primaryJoint: PrimaryJoint,
    val cameraPlane: String,
    val baselineAngleDeg: Float,
    val descentThresholdDeg: Float,
    val targetDepthDeg: Float,
    val toleranceDeg: Float = 12f,
    val warningToleranceDeg: Float = 20f,
    val hysteresisCooldownMs: Long = 400L,
    val maxValgusIndex: Float = 0.18f,
    val maxAsymmetryPct: Float = 10f,
    val minVisibilityConfidence: Float = 0.85f
) {
    companion object {
        val AIR_SQUAT = ExerciseConfig(
            slug = "bodyweight-squat",
            name = "Air Squat",
            category = "Lower Body",
            mode = FsmMode.FLEXION_FIRST,
            primaryJoint = PrimaryJoint.KNEE,
            cameraPlane = "Sagittal / Coronal",
            baselineAngleDeg = 170f,
            descentThresholdDeg = 155f,
            targetDepthDeg = 90f,
            toleranceDeg = 12f,
            warningToleranceDeg = 20f,
            hysteresisCooldownMs = 400L,
            maxValgusIndex = 0.18f,
            maxAsymmetryPct = 10f
        )

        val OVERHEAD_SHOULDER_PRESS = ExerciseConfig(
            slug = "overhead-shoulder-press",
            name = "Overhead Shoulder Press",
            category = "Upper Body Push",
            mode = FsmMode.EXTENSION_FIRST,
            primaryJoint = PrimaryJoint.ELBOW,
            cameraPlane = "Coronal",
            baselineAngleDeg = 75f,
            descentThresholdDeg = 95f,
            targetDepthDeg = 165f,
            toleranceDeg = 12f,
            warningToleranceDeg = 20f,
            hysteresisCooldownMs = 400L,
            maxValgusIndex = 0.25f,
            maxAsymmetryPct = 10f
        )

        val STRICT_PUSH_UP = ExerciseConfig(
            slug = "push-up",
            name = "Strict Push-Up",
            category = "Upper Body Push",
            mode = FsmMode.FLEXION_FIRST,
            primaryJoint = PrimaryJoint.ELBOW,
            cameraPlane = "Sagittal",
            baselineAngleDeg = 168f,
            descentThresholdDeg = 150f,
            targetDepthDeg = 85f,
            toleranceDeg = 12f,
            warningToleranceDeg = 20f,
            hysteresisCooldownMs = 400L,
            maxValgusIndex = 0.25f,
            maxAsymmetryPct = 12f
        )

        val PULL_UPS = ExerciseConfig(
            slug = "pull-up",
            name = "Pull-ups",
            category = "Push & Arms",
            mode = FsmMode.FLEXION_FIRST,
            primaryJoint = PrimaryJoint.ELBOW,
            cameraPlane = "Coronal",
            baselineAngleDeg = 170f,
            descentThresholdDeg = 150f,
            targetDepthDeg = 70f,
            toleranceDeg = 12f,
            warningToleranceDeg = 20f,
            hysteresisCooldownMs = 400L,
            maxValgusIndex = 0.25f,
            maxAsymmetryPct = 10f
        )

        val PLANKS = ExerciseConfig(
            slug = "plank-hold",
            name = "Planks",
            category = "Core",
            mode = FsmMode.FLEXION_FIRST,
            primaryJoint = PrimaryJoint.HIP,
            cameraPlane = "Sagittal",
            baselineAngleDeg = 180f,
            descentThresholdDeg = 165f,
            targetDepthDeg = 180f,
            toleranceDeg = 15f,
            warningToleranceDeg = 20f,
            hysteresisCooldownMs = 400L,
            maxValgusIndex = 0.20f,
            maxAsymmetryPct = 10f
        )

        val CRUNCHES = ExerciseConfig(
            slug = "crunches",
            name = "Crunches",
            category = "Core",
            mode = FsmMode.FLEXION_FIRST,
            primaryJoint = PrimaryJoint.HIP,
            cameraPlane = "Sagittal",
            baselineAngleDeg = 170f,
            descentThresholdDeg = 155f,
            targetDepthDeg = 135f,
            toleranceDeg = 10f,
            warningToleranceDeg = 16f,
            hysteresisCooldownMs = 400L,
            maxValgusIndex = 0.25f,
            maxAsymmetryPct = 10f
        )

        val JUMPING_JACKS = ExerciseConfig(
            slug = "jumping-jacks",
            name = "Jumping Jacks",
            category = "Cardio & HIIT",
            mode = FsmMode.EXTENSION_FIRST,
            primaryJoint = PrimaryJoint.ELBOW,
            cameraPlane = "Coronal",
            baselineAngleDeg = 20f,
            descentThresholdDeg = 45f,
            targetDepthDeg = 165f,
            toleranceDeg = 15f,
            warningToleranceDeg = 25f,
            hysteresisCooldownMs = 250L,
            maxValgusIndex = 0.25f,
            maxAsymmetryPct = 14f
        )

        val ALL = listOf(
            AIR_SQUAT,
            STRICT_PUSH_UP,
            PULL_UPS,
            PLANKS,
            CRUNCHES,
            JUMPING_JACKS
        )
    }
}

@Immutable
data class JointMeasurement(
    val label: String,
    val landmarkIndex: Int,
    val angleDeg: Float,
    val status: JointStatus
)

@Immutable
data class BiomechanicalMetrics(
    val leftKneeDeg: Float,
    val rightKneeDeg: Float,
    val leftHipDeg: Float,
    val rightHipDeg: Float,
    val leftElbowDeg: Float,
    val rightElbowDeg: Float,
    val primaryAngleDeg: Float,
    val leftValgusIndex: Float,
    val rightValgusIndex: Float,
    val maxValgusIndex: Float,
    val bilateralAsymmetryPct: Float,
    val visibilityScore: Float,
    val jointMeasurements: List<JointMeasurement>,
    val segmentStatuses: Map<Pair<Int, Int>, JointStatus>,
    val coachingCue: String? = null
)

sealed interface RepEvent {
    data class RepCompleted(val totalReps: Int, val peakAngleDeg: Float, val formScore: Float) : RepEvent
    data class IncompleteDepth(val reason: String, val reachedAngleDeg: Float, val targetAngleDeg: Float) : RepEvent
    data class CoachingCue(val message: String) : RepEvent
}

@Immutable
data class FsmSnapshot(
    val phase: FsmPhase = FsmPhase.IDLE,
    val completedReps: Int = 0,
    val rejectedReps: Int = 0,
    val angularVelocityDegPerSec: Float = 0f,
    val peakDepthAngleDeg: Float = 180f,
    val inCooldown: Boolean = false,
    val lastRejectionReason: String? = null,
    val setFormScore: Float = 100f
)

@Immutable
data class BipaConsentState(
    val consentGiven: Boolean = false,
    val policyVersion: String = "1.0.0",
    val signatureName: String = "",
    val acceptedTimestampMs: Long? = null,
    val retentionScheduleText: String = "Permanent deletion upon purpose fulfillment or within 3 years (740 ILCS 14/)."
)

@Immutable
data class MobilityFinding(
    val joint: String,
    val label: String,
    val deviationDegrees: Float,
    val status: JointStatus,
    val recommendation: String
)

@Immutable
data class KinematicScorecard(
    val overallMobilityScore: Int,
    val findings: List<MobilityFinding>,
    val completedAtMs: Long
)

@Immutable
data class PaywallState(
    val isVisible: Boolean = false,
    val isSubscribed: Boolean = false,
    val completedWorkoutsCount: Int = 0,
    val lastDismissedWorkout: Int? = null,
    val triggerReason: String = ""
)
