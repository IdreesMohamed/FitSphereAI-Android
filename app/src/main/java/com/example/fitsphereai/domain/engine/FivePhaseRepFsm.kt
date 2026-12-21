package com.example.fitsphereai.domain.engine

import com.example.fitsphereai.domain.model.ExerciseConfig
import com.example.fitsphereai.domain.model.FsmMode
import com.example.fitsphereai.domain.model.FsmPhase
import com.example.fitsphereai.domain.model.FsmSnapshot
import com.example.fitsphereai.domain.model.RepEvent
import kotlin.math.abs

/**
 * Deterministic 5-Phase Finite State Machine (FSM) for form-gated repetition counting.
 *
 * States: IDLE -> DESCENDING -> BOTTOM -> ASCENDING -> TOP -> IDLE
 * - Flexion-first lifts (Squat, RDL, Push-Up): angle decreases into target depth.
 * - Extension-first lifts (Overhead Shoulder Press): triggers are inverted so angle increases to lockout.
 * - Enforces a 400ms hysteresis cooldown timer after reaching TOP to prevent double-counting.
 * - Reversing direction before reaching target depth invalidates progression and logs "Incomplete Depth".
 */
class FivePhaseRepFsm(
    private var config: ExerciseConfig
) {
    private var phase: FsmPhase = FsmPhase.IDLE
    private var completedReps: Int = 0
    private var rejectedReps: Int = 0
    private var previousAngleDeg: Float? = null
    private var previousTimestampMs: Long? = null
    private var lastTopTimestampMs: Long = Long.MIN_VALUE / 2
    private var extremeAngleDeg: Float = config.baselineAngleDeg
    private var lastRejectionReason: String? = null
    private var lastVelocityDegPerSec: Float = 0f

    fun updateConfig(newConfig: ExerciseConfig) {
        config = newConfig
        reset()
    }

    fun reset() {
        phase = FsmPhase.IDLE
        completedReps = 0
        rejectedReps = 0
        previousAngleDeg = null
        previousTimestampMs = null
        lastTopTimestampMs = Long.MIN_VALUE / 2
        extremeAngleDeg = config.baselineAngleDeg
        lastRejectionReason = null
        lastVelocityDegPerSec = 0f
    }

    fun snapshot(nowMs: Long = previousTimestampMs ?: 0L): FsmSnapshot {
        val total = completedReps + rejectedReps
        val formScore = if (total == 0) 100f else (completedReps.toFloat() / total) * 100f
        return FsmSnapshot(
            phase = phase,
            completedReps = completedReps,
            rejectedReps = rejectedReps,
            angularVelocityDegPerSec = lastVelocityDegPerSec,
            peakDepthAngleDeg = extremeAngleDeg,
            inCooldown = (nowMs - lastTopTimestampMs) in 0L until config.hysteresisCooldownMs,
            lastRejectionReason = lastRejectionReason,
            setFormScore = formScore
        )
    }

    fun processAngle(angleDeg: Float, timestampMs: Long): Pair<FsmSnapshot, List<RepEvent>> {
        val events = mutableListOf<RepEvent>()
        val prevAngle = previousAngleDeg
        val prevTs = previousTimestampMs
        previousAngleDeg = angleDeg
        previousTimestampMs = timestampMs

        if (prevAngle == null || prevTs == null) {
            extremeAngleDeg = angleDeg
            return snapshot(timestampMs) to events
        }

        val dtSec = ((timestampMs - prevTs).coerceAtLeast(1L)) / 1000f
        val dThetaDt = (angleDeg - prevAngle) / dtSec
        lastVelocityDegPerSec = dThetaDt

        // Normalize into canonical flexion-first coordinate space when EXTENSION_FIRST is active.
        val isFlexionFirst = config.mode == FsmMode.FLEXION_FIRST
        val normAngle = if (isFlexionFirst) angleDeg else 180f - angleDeg
        val normVelocity = if (isFlexionFirst) dThetaDt else -dThetaDt
        val normBaseline = if (isFlexionFirst) config.baselineAngleDeg else 180f - config.baselineAngleDeg
        val normDescent = if (isFlexionFirst) config.descentThresholdDeg else 180f - config.descentThresholdDeg
        val normTarget = if (isFlexionFirst) config.targetDepthDeg else 180f - config.targetDepthDeg

        val inCooldown = (timestampMs - lastTopTimestampMs) in 0L until config.hysteresisCooldownMs
        val velocityDeadband = 6f // deg/sec noise filter

        when (phase) {
            FsmPhase.IDLE -> {
                if (!inCooldown && normAngle <= normDescent && normVelocity < -velocityDeadband) {
                    phase = FsmPhase.DESCENDING
                    extremeAngleDeg = angleDeg
                    lastRejectionReason = null
                }
            }

            FsmPhase.DESCENDING -> {
                extremeAngleDeg = if (isFlexionFirst) {
                    minOf(extremeAngleDeg, angleDeg)
                } else {
                    maxOf(extremeAngleDeg, angleDeg)
                }

                // Target depth reached within ±toleranceDeg
                if (normAngle <= normTarget + config.toleranceDeg) {
                    phase = FsmPhase.BOTTOM
                } else if (normVelocity > velocityDeadband) {
                    // Directional reversal before hitting target depth -> invalidate rep
                    rejectedReps += 1
                    val reason = "Incomplete Depth"
                    lastRejectionReason = reason
                    events += RepEvent.IncompleteDepth(
                        reason = reason,
                        reachedAngleDeg = extremeAngleDeg,
                        targetAngleDeg = config.targetDepthDeg
                    )
                    events += RepEvent.CoachingCue(
                        message = if (isFlexionFirst) {
                            "Sink deeper — target ${config.targetDepthDeg.toInt()}°, reached ${extremeAngleDeg.toInt()}°"
                        } else {
                            "Press higher — target ${config.targetDepthDeg.toInt()}°, reached ${extremeAngleDeg.toInt()}°"
                        }
                    )
                    phase = FsmPhase.IDLE
                }
            }

            FsmPhase.BOTTOM -> {
                extremeAngleDeg = if (isFlexionFirst) {
                    minOf(extremeAngleDeg, angleDeg)
                } else {
                    maxOf(extremeAngleDeg, angleDeg)
                }

                if (normVelocity > velocityDeadband) {
                    phase = FsmPhase.ASCENDING
                }
            }

            FsmPhase.ASCENDING -> {
                val returnThreshold = normBaseline - config.toleranceDeg
                if (normAngle >= returnThreshold) {
                    phase = FsmPhase.TOP
                    if (!inCooldown) {
                        completedReps += 1
                        lastTopTimestampMs = timestampMs
                        val score = snapshot(timestampMs).setFormScore
                        events += RepEvent.RepCompleted(
                            totalReps = completedReps,
                            peakAngleDeg = extremeAngleDeg,
                            formScore = score
                        )
                    }
                    // Transition cleanly back to IDLE after TOP bookkeeping; cooldown still guards re-entry
                    phase = FsmPhase.TOP
                }
            }

            FsmPhase.TOP -> {
                if (!inCooldown && abs(normVelocity) <= velocityDeadband * 2f) {
                    phase = FsmPhase.IDLE
                } else if (!inCooldown && normAngle <= normDescent && normVelocity < -velocityDeadband) {
                    phase = FsmPhase.DESCENDING
                    extremeAngleDeg = angleDeg
                }
            }
        }

        return snapshot(timestampMs) to events
    }
}
