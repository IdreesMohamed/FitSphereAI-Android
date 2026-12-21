package com.example.fitsphereai.domain.engine

import com.example.fitsphereai.domain.model.BiomechanicalMetrics
import com.example.fitsphereai.domain.model.ExerciseConfig
import com.example.fitsphereai.domain.model.JointMeasurement
import com.example.fitsphereai.domain.model.JointStatus
import com.example.fitsphereai.domain.model.Landmark3D
import com.example.fitsphereai.domain.model.LandmarkIndex
import com.example.fitsphereai.domain.model.PrimaryJoint
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.max

/**
 * Tier-1 On-Device Biomechanical Vector Geometry Engine.
 *
 * Implements:
 * 1. 3-Point Joint Angle Formula via atan2 (wrapped to [0°, 180°]).
 * 2. Coronal-plane Knee Valgus Index: V_valgus = |x_knee - x_ankle| / ||x_hip - x_ankle||.
 * 3. Bilateral Asymmetry Index: A_joint = (|theta_L - theta_R| / max(theta_L, theta_R)) * 100%.
 * 4. EMA temporal smoothing (alpha = 0.35) with confidence gate (tau = 0.15).
 */
class VectorGeometryEngine(
    private val emaAlpha: Float = 0.35f,
    private val minLandmarkConfidence: Float = 0.15f
) {
    private var smoothedLandmarks: Array<Landmark3D>? = null

    fun reset() {
        smoothedLandmarks = null
    }

    /**
     * Smooths incoming 33-landmark array using Exponential Moving Average while dropping
     * low-confidence updates below [minLandmarkConfidence] (tau = 0.15).
     */
    fun smoothLandmarks(raw: List<Landmark3D>): List<Landmark3D> {
        if (raw.size != LandmarkIndex.TOTAL_LANDMARKS) return raw

        val previous = smoothedLandmarks
        if (previous == null) {
            smoothedLandmarks = raw.toTypedArray()
            return raw
        }

        val updated = Array(LandmarkIndex.TOTAL_LANDMARKS) { i ->
            val curr = raw[i]
            val prev = previous[i]
            if (curr.visibility < minLandmarkConfidence) {
                prev.copy(visibility = curr.visibility)
            } else {
                Landmark3D(
                    x = emaAlpha * curr.x + (1f - emaAlpha) * prev.x,
                    y = emaAlpha * curr.y + (1f - emaAlpha) * prev.y,
                    z = emaAlpha * curr.z + (1f - emaAlpha) * prev.z,
                    visibility = curr.visibility
                )
            }
        }
        smoothedLandmarks = updated
        return updated.toList()
    }

    fun analyzeFrame(rawLandmarks: List<Landmark3D>, config: ExerciseConfig): BiomechanicalMetrics {
        require(rawLandmarks.size == LandmarkIndex.TOTAL_LANDMARKS) {
            "Expected ${LandmarkIndex.TOTAL_LANDMARKS} MediaPipe Pose landmarks, got ${rawLandmarks.size}."
        }
        val lm = smoothLandmarks(rawLandmarks)

        val lShoulder = lm[LandmarkIndex.LEFT_SHOULDER]
        val rShoulder = lm[LandmarkIndex.RIGHT_SHOULDER]
        val lElbow = lm[LandmarkIndex.LEFT_ELBOW]
        val rElbow = lm[LandmarkIndex.RIGHT_ELBOW]
        val lWrist = lm[LandmarkIndex.LEFT_WRIST]
        val rWrist = lm[LandmarkIndex.RIGHT_WRIST]
        val lHip = lm[LandmarkIndex.LEFT_HIP]
        val rHip = lm[LandmarkIndex.RIGHT_HIP]
        val lKnee = lm[LandmarkIndex.LEFT_KNEE]
        val rKnee = lm[LandmarkIndex.RIGHT_KNEE]
        val lAnkle = lm[LandmarkIndex.LEFT_ANKLE]
        val rAnkle = lm[LandmarkIndex.RIGHT_ANKLE]

        val leftKneeDeg = computeJointAngle(lHip, lKnee, lAnkle)
        val rightKneeDeg = computeJointAngle(rHip, rKnee, rAnkle)
        val leftHipDeg = computeJointAngle(lShoulder, lHip, lKnee)
        val rightHipDeg = computeJointAngle(rShoulder, rHip, rKnee)
        val leftElbowDeg = computeJointAngle(lShoulder, lElbow, lWrist)
        val rightElbowDeg = computeJointAngle(rShoulder, rElbow, rWrist)

        val leftValgus = computeKneeValgusIndex(lHip, lKnee, lAnkle)
        val rightValgus = computeKneeValgusIndex(rHip, rKnee, rAnkle)
        val maxValgus = max(leftValgus, rightValgus)

        val (primaryAngle, asymmetryPct) = when (config.primaryJoint) {
            PrimaryJoint.KNEE -> ((leftKneeDeg + rightKneeDeg) / 2f) to
                computeBilateralAsymmetry(leftKneeDeg, rightKneeDeg)
            PrimaryJoint.HIP -> ((leftHipDeg + rightHipDeg) / 2f) to
                computeBilateralAsymmetry(leftHipDeg, rightHipDeg)
            PrimaryJoint.ELBOW -> ((leftElbowDeg + rightElbowDeg) / 2f) to
                computeBilateralAsymmetry(leftElbowDeg, rightElbowDeg)
        }

        val trackedIndices = listOf(
            LandmarkIndex.LEFT_SHOULDER, LandmarkIndex.RIGHT_SHOULDER,
            LandmarkIndex.LEFT_ELBOW, LandmarkIndex.RIGHT_ELBOW,
            LandmarkIndex.LEFT_WRIST, LandmarkIndex.RIGHT_WRIST,
            LandmarkIndex.LEFT_HIP, LandmarkIndex.RIGHT_HIP,
            LandmarkIndex.LEFT_KNEE, LandmarkIndex.RIGHT_KNEE,
            LandmarkIndex.LEFT_ANKLE, LandmarkIndex.RIGHT_ANKLE
        )
        val visibilityScore = trackedIndices.map { lm[it].visibility }.average().toFloat().coerceIn(0f, 1f)

        val kneeStatus = evaluateDeviationStatus(
            valgusIndex = maxValgus,
            asymmetryPct = asymmetryPct,
            maxValgus = config.maxValgusIndex,
            maxAsymmetry = config.maxAsymmetryPct
        )
        val primaryStatus = classifyAngleStatus(primaryAngle, config)
        val overallStatus = worstOf(primaryStatus, kneeStatus)

        val measurements = listOf(
            JointMeasurement("L Knee", LandmarkIndex.LEFT_KNEE, leftKneeDeg, if (config.primaryJoint == PrimaryJoint.KNEE) overallStatus else kneeStatus),
            JointMeasurement("R Knee", LandmarkIndex.RIGHT_KNEE, rightKneeDeg, if (config.primaryJoint == PrimaryJoint.KNEE) overallStatus else kneeStatus),
            JointMeasurement("L Hip", LandmarkIndex.LEFT_HIP, leftHipDeg, if (config.primaryJoint == PrimaryJoint.HIP) primaryStatus else JointStatus.OPTIMAL),
            JointMeasurement("R Hip", LandmarkIndex.RIGHT_HIP, rightHipDeg, if (config.primaryJoint == PrimaryJoint.HIP) primaryStatus else JointStatus.OPTIMAL),
            JointMeasurement("L Elbow", LandmarkIndex.LEFT_ELBOW, leftElbowDeg, if (config.primaryJoint == PrimaryJoint.ELBOW) primaryStatus else JointStatus.OPTIMAL),
            JointMeasurement("R Elbow", LandmarkIndex.RIGHT_ELBOW, rightElbowDeg, if (config.primaryJoint == PrimaryJoint.ELBOW) primaryStatus else JointStatus.OPTIMAL)
        )

        val segmentStatuses = buildSegmentStatuses(config.primaryJoint, primaryStatus, kneeStatus)

        val cue = when {
            visibilityScore < config.minVisibilityConfidence ->
                "Re-frame camera — full body visibility at ${(visibilityScore * 100).toInt()}%"
            maxValgus > config.maxValgusIndex * 1.35f ->
                "Review knee alignment — medial tracking drift detected"
            maxValgus > config.maxValgusIndex ->
                "Drive knees outward over mid-foot"
            asymmetryPct > config.maxAsymmetryPct * 1.5f ->
                "Uneven balance — bilateral asymmetry at ${asymmetryPct.toInt()}%"
            else -> null
        }

        return BiomechanicalMetrics(
            leftKneeDeg = leftKneeDeg,
            rightKneeDeg = rightKneeDeg,
            leftHipDeg = leftHipDeg,
            rightHipDeg = rightHipDeg,
            leftElbowDeg = leftElbowDeg,
            rightElbowDeg = rightElbowDeg,
            primaryAngleDeg = primaryAngle,
            leftValgusIndex = leftValgus,
            rightValgusIndex = rightValgus,
            maxValgusIndex = maxValgus,
            bilateralAsymmetryPct = asymmetryPct,
            visibilityScore = visibilityScore,
            jointMeasurements = measurements,
            segmentStatuses = segmentStatuses,
            coachingCue = cue
        )
    }

    private fun buildSegmentStatuses(
        primaryJoint: PrimaryJoint,
        primaryStatus: JointStatus,
        kneeStatus: JointStatus
    ): Map<Pair<Int, Int>, JointStatus> {
        val map = mutableMapOf<Pair<Int, Int>, JointStatus>()
        for (edge in LandmarkIndex.SKELETON_CONNECTIONS) {
            map[edge] = JointStatus.OPTIMAL
        }
        if (primaryJoint == PrimaryJoint.KNEE || kneeStatus != JointStatus.OPTIMAL) {
            val legStatus = worstOf(if (primaryJoint == PrimaryJoint.KNEE) primaryStatus else JointStatus.OPTIMAL, kneeStatus)
            map[LandmarkIndex.LEFT_HIP to LandmarkIndex.LEFT_KNEE] = legStatus
            map[LandmarkIndex.LEFT_KNEE to LandmarkIndex.LEFT_ANKLE] = legStatus
            map[LandmarkIndex.RIGHT_HIP to LandmarkIndex.RIGHT_KNEE] = legStatus
            map[LandmarkIndex.RIGHT_KNEE to LandmarkIndex.RIGHT_ANKLE] = legStatus
        }
        if (primaryJoint == PrimaryJoint.HIP) {
            map[LandmarkIndex.LEFT_SHOULDER to LandmarkIndex.LEFT_HIP] = primaryStatus
            map[LandmarkIndex.RIGHT_SHOULDER to LandmarkIndex.RIGHT_HIP] = primaryStatus
        }
        if (primaryJoint == PrimaryJoint.ELBOW) {
            map[LandmarkIndex.LEFT_SHOULDER to LandmarkIndex.LEFT_ELBOW] = primaryStatus
            map[LandmarkIndex.LEFT_ELBOW to LandmarkIndex.LEFT_WRIST] = primaryStatus
            map[LandmarkIndex.RIGHT_SHOULDER to LandmarkIndex.RIGHT_ELBOW] = primaryStatus
            map[LandmarkIndex.RIGHT_ELBOW to LandmarkIndex.RIGHT_WRIST] = primaryStatus
        }
        return map
    }

    private fun classifyAngleStatus(angleDeg: Float, config: ExerciseConfig): JointStatus {
        val distFromTarget = abs(angleDeg - config.targetDepthDeg)
        val distFromBaseline = abs(angleDeg - config.baselineAngleDeg)
        val closestRefDist = minOf(distFromTarget, distFromBaseline)
        return when {
            closestRefDist <= config.toleranceDeg || (angleDeg in minOf(config.targetDepthDeg, config.baselineAngleDeg)..maxOf(config.targetDepthDeg, config.baselineAngleDeg)) ->
                JointStatus.OPTIMAL
            closestRefDist <= config.warningToleranceDeg ->
                JointStatus.MINOR_DEVIATION
            else ->
                JointStatus.MAJOR_ERROR
        }
    }

    private fun evaluateDeviationStatus(
        valgusIndex: Float,
        asymmetryPct: Float,
        maxValgus: Float,
        maxAsymmetry: Float
    ): JointStatus = when {
        valgusIndex > maxValgus * 1.35f || asymmetryPct > maxAsymmetry * 1.6f -> JointStatus.MAJOR_ERROR
        valgusIndex > maxValgus || asymmetryPct > maxAsymmetry -> JointStatus.MINOR_DEVIATION
        else -> JointStatus.OPTIMAL
    }

    private fun worstOf(a: JointStatus, b: JointStatus): JointStatus =
        if (a.ordinal >= b.ordinal) a else b

    companion object {
        private const val EPSILON = 1e-6f

        /**
         * 3-Point Joint Angle Formula around vertex B:
         * theta = |(atan2(C.y - B.y, C.x - B.x) - atan2(A.y - B.y, A.x - B.x)) * (180 / PI)|
         * If theta > 180°, theta = 360° - theta.
         */
        fun computeJointAngle(a: Landmark3D, b: Landmark3D, c: Landmark3D): Float {
            val radians = atan2((c.y - b.y).toDouble(), (c.x - b.x).toDouble()) -
                atan2((a.y - b.y).toDouble(), (a.x - b.x).toDouble())
            var theta = abs(radians * (180.0 / PI))
            if (theta > 180.0) {
                theta = 360.0 - theta
            }
            return theta.toFloat()
        }

        /**
         * Coronal-plane Knee Valgus Index:
         * V_valgus = |x_knee - x_ankle| / ||x_hip - x_ankle||
         */
        fun computeKneeValgusIndex(hip: Landmark3D, knee: Landmark3D, ankle: Landmark3D): Float {
            val numerator = abs(knee.x - ankle.x)
            val denominator = abs(hip.x - ankle.x)
            if (denominator < EPSILON) return numerator
            return numerator / denominator
        }

        /**
         * Bilateral Asymmetry Index:
         * A_joint = (|theta_left - theta_right| / max(theta_left, theta_right)) * 100%
         */
        fun computeBilateralAsymmetry(thetaLeft: Float, thetaRight: Float): Float {
            val denominator = max(abs(thetaLeft), abs(thetaRight))
            if (denominator < EPSILON) return 0f
            return (abs(thetaLeft - thetaRight) / denominator) * 100f
        }
    }
}
