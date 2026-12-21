package com.example.fitsphereai.data.camera

import com.example.fitsphereai.domain.model.ExerciseConfig
import com.example.fitsphereai.domain.model.FsmMode
import com.example.fitsphereai.domain.model.Landmark3D
import com.example.fitsphereai.domain.model.LandmarkIndex
import com.example.fitsphereai.domain.model.PoseFrame
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Generates anatomically plausible 33-landmark BlazePose frames for:
 * - Emulator testing & instant live HUD preview before physical camera framing
 * - Deterministic demonstrations of Squat (FLEXION_FIRST) and Overhead Press (EXTENSION_FIRST)
 * Always marks emitted frames with `isSimulated = true` for UI transparency.
 */
class SyntheticPoseGenerator {
    private var frameNumber = 0L

    fun nextFrame(config: ExerciseConfig, elapsedSec: Float, injectMinorValgus: Boolean = false): PoseFrame {
        // 3.2-second full rep cycle
        val cyclePhase = (sin(elapsedSec * (2f * PI.toFloat() / 3.2f) - PI.toFloat() / 2f) + 1f) / 2f
        val landmarks = MutableList(LandmarkIndex.TOTAL_LANDMARKS) {
            Landmark3D(0.5f, 0.5f, 0f, visibility = 0.95f)
        }

        val isPress = config.mode == FsmMode.EXTENSION_FIRST
        val hipDrop = if (isPress) 0f else cyclePhase * 0.14f
        val shoulderY = 0.24f + hipDrop
        val hipY = 0.48f + hipDrop
        val kneeY = 0.63f + hipDrop * 0.20f
        val ankleY = 0.79f

        // Optional valgus drift at bottom of squat to showcase Amber/Red HUD cues
        val valgusShift = if (injectMinorValgus && !isPress && cyclePhase > 0.55f) 0.032f * cyclePhase else 0f

        // Head / face anchors
        landmarks[LandmarkIndex.NOSE] = Landmark3D(0.50f, shoulderY - 0.10f, -0.04f, 0.99f)
        landmarks[LandmarkIndex.LEFT_EYE_INNER] = Landmark3D(0.49f, shoulderY - 0.115f, -0.04f, 0.98f)
        landmarks[LandmarkIndex.LEFT_EYE] = Landmark3D(0.485f, shoulderY - 0.115f, -0.04f, 0.98f)
        landmarks[LandmarkIndex.LEFT_EYE_OUTER] = Landmark3D(0.48f, shoulderY - 0.115f, -0.03f, 0.97f)
        landmarks[LandmarkIndex.RIGHT_EYE_INNER] = Landmark3D(0.51f, shoulderY - 0.115f, -0.04f, 0.98f)
        landmarks[LandmarkIndex.RIGHT_EYE] = Landmark3D(0.515f, shoulderY - 0.115f, -0.04f, 0.98f)
        landmarks[LandmarkIndex.RIGHT_EYE_OUTER] = Landmark3D(0.52f, shoulderY - 0.115f, -0.03f, 0.97f)
        landmarks[LandmarkIndex.LEFT_EAR] = Landmark3D(0.468f, shoulderY - 0.11f, 0f, 0.95f)
        landmarks[LandmarkIndex.RIGHT_EAR] = Landmark3D(0.532f, shoulderY - 0.11f, 0f, 0.95f)
        landmarks[LandmarkIndex.MOUTH_LEFT] = Landmark3D(0.49f, shoulderY - 0.085f, -0.04f, 0.96f)
        landmarks[LandmarkIndex.MOUTH_RIGHT] = Landmark3D(0.51f, shoulderY - 0.085f, -0.04f, 0.96f)

        // Shoulders & hips
        landmarks[LandmarkIndex.LEFT_SHOULDER] = Landmark3D(0.39f, shoulderY, 0f, 0.99f)
        landmarks[LandmarkIndex.RIGHT_SHOULDER] = Landmark3D(0.61f, shoulderY, 0f, 0.99f)
        landmarks[LandmarkIndex.LEFT_HIP] = Landmark3D(0.42f, hipY, 0f, 0.98f)
        landmarks[LandmarkIndex.RIGHT_HIP] = Landmark3D(0.58f, hipY, 0f, 0.98f)

        // Arms: animate overhead press vs. natural bent goblet/braced squat stance (~105° elbows)
        if (isPress) {
            val elbowDeg = config.baselineAngleDeg + (config.targetDepthDeg - config.baselineAngleDeg) * cyclePhase
            val upperArmRad = (elbowDeg * 0.45f) * (PI / 180.0)
            val lElbowX = 0.34f - 0.03f * sin(upperArmRad).toFloat()
            val lElbowY = shoulderY + 0.08f - 0.14f * cyclePhase
            val rElbowX = 0.66f + 0.03f * sin(upperArmRad).toFloat()
            val rElbowY = lElbowY

            val forearmAngleRad = (180f - elbowDeg) * (PI / 180.0)
            val lWristX = lElbowX + 0.08f * sin(forearmAngleRad).toFloat()
            val lWristY = lElbowY - 0.14f * cos(forearmAngleRad * 0.4).toFloat() - 0.02f * cyclePhase
            val rWristX = rElbowX - 0.08f * sin(forearmAngleRad).toFloat()
            val rWristY = lWristY

            landmarks[LandmarkIndex.LEFT_ELBOW] = Landmark3D(lElbowX, lElbowY, 0f, 0.98f)
            landmarks[LandmarkIndex.RIGHT_ELBOW] = Landmark3D(rElbowX, rElbowY, 0f, 0.98f)
            landmarks[LandmarkIndex.LEFT_WRIST] = Landmark3D(lWristX, lWristY, 0f, 0.97f)
            landmarks[LandmarkIndex.RIGHT_WRIST] = Landmark3D(rWristX, rWristY, 0f, 0.97f)
        } else {
            landmarks[LandmarkIndex.LEFT_ELBOW] = Landmark3D(0.30f, shoulderY + 0.09f, -0.02f, 0.96f)
            landmarks[LandmarkIndex.RIGHT_ELBOW] = Landmark3D(0.70f, shoulderY + 0.09f, -0.02f, 0.96f)
            landmarks[LandmarkIndex.LEFT_WRIST] = Landmark3D(0.39f, shoulderY + 0.16f, -0.08f, 0.95f)
            landmarks[LandmarkIndex.RIGHT_WRIST] = Landmark3D(0.61f, shoulderY + 0.16f, -0.08f, 0.95f)
        }

        // Hand placeholders
        for (idx in listOf(LandmarkIndex.LEFT_PINKY, LandmarkIndex.LEFT_INDEX, LandmarkIndex.LEFT_THUMB)) {
            landmarks[idx] = landmarks[LandmarkIndex.LEFT_WRIST].copy(y = landmarks[LandmarkIndex.LEFT_WRIST].y - 0.015f)
        }
        for (idx in listOf(LandmarkIndex.RIGHT_PINKY, LandmarkIndex.RIGHT_INDEX, LandmarkIndex.RIGHT_THUMB)) {
            landmarks[idx] = landmarks[LandmarkIndex.RIGHT_WRIST].copy(y = landmarks[LandmarkIndex.RIGHT_WRIST].y - 0.015f)
        }

        // Legs: slight athletic stance (ankles wider than hips) so normal coronal valgus stays <= 0.15
        val leftAnkleX = 0.34f
        val rightAnkleX = 0.66f
        val legDepthBend = if (isPress) 0f else cyclePhase * 0.055f
        val leftKneeX = (0.345f - legDepthBend + valgusShift).coerceIn(0.1f, 0.9f)
        val rightKneeX = (0.655f + legDepthBend - valgusShift).coerceIn(0.1f, 0.9f)

        landmarks[LandmarkIndex.LEFT_KNEE] = Landmark3D(leftKneeX, kneeY, -0.04f * cyclePhase, 0.98f)
        landmarks[LandmarkIndex.RIGHT_KNEE] = Landmark3D(rightKneeX, kneeY, -0.04f * cyclePhase, 0.98f)
        landmarks[LandmarkIndex.LEFT_ANKLE] = Landmark3D(leftAnkleX, ankleY, 0f, 0.97f)
        landmarks[LandmarkIndex.RIGHT_ANKLE] = Landmark3D(rightAnkleX, ankleY, 0f, 0.97f)
        landmarks[LandmarkIndex.LEFT_HEEL] = Landmark3D(leftAnkleX - 0.005f, ankleY + 0.02f, 0.02f, 0.95f)
        landmarks[LandmarkIndex.RIGHT_HEEL] = Landmark3D(rightAnkleX + 0.005f, ankleY + 0.02f, 0.02f, 0.95f)
        landmarks[LandmarkIndex.LEFT_FOOT_INDEX] = Landmark3D(leftAnkleX - 0.025f, ankleY + 0.025f, -0.04f, 0.95f)
        landmarks[LandmarkIndex.RIGHT_FOOT_INDEX] = Landmark3D(rightAnkleX + 0.025f, ankleY + 0.025f, -0.04f, 0.95f)

        return PoseFrame(
            landmarks = landmarks,
            timestampMs = System.currentTimeMillis(),
            frameNumber = ++frameNumber,
            ramPurgeLatencyMs = 8.4,
            isSimulated = true
        )
    }
}
