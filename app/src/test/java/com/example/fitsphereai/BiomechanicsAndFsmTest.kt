package com.example.fitsphereai

import com.example.fitsphereai.domain.engine.FivePhaseRepFsm
import com.example.fitsphereai.domain.engine.PaywallTriggerPolicy
import com.example.fitsphereai.domain.engine.VectorGeometryEngine
import com.example.fitsphereai.domain.model.ExerciseConfig
import com.example.fitsphereai.domain.model.FsmPhase
import com.example.fitsphereai.domain.model.Landmark3D
import com.example.fitsphereai.domain.model.PaywallState
import com.example.fitsphereai.domain.model.RepEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BiomechanicsAndFsmTest {

    @Test
    fun jointAngleFormula_rightAngleAndReflexWrap() {
        val a = Landmark3D(0f, 1f)
        val b = Landmark3D(0f, 0f)
        val c = Landmark3D(1f, 0f)
        assertEquals(90f, VectorGeometryEngine.computeJointAngle(a, b, c), 0.1f)

        val d = Landmark3D(1f, 0f)
        val e = Landmark3D(0f, 0f)
        val f = Landmark3D(0f, -1f)
        assertEquals(90f, VectorGeometryEngine.computeJointAngle(d, e, f), 0.1f)
    }

    @Test
    fun kneeValgusIndex_coronalCalculation() {
        val hip = Landmark3D(0.60f, 0.20f)
        val knee = Landmark3D(0.55f, 0.50f)
        val ankle = Landmark3D(0.50f, 0.85f)
        assertEquals(0.50f, VectorGeometryEngine.computeKneeValgusIndex(hip, knee, ankle), 0.001f)
    }

    @Test
    fun bilateralAsymmetryIndex_percentage() {
        assertEquals(10f, VectorGeometryEngine.computeBilateralAsymmetry(90f, 100f), 0.01f)
        assertEquals(0f, VectorGeometryEngine.computeBilateralAsymmetry(0f, 0f), 0.01f)
    }

    @Test
    fun squatFsm_countsValidFullRepAndEnforcesHysteresisCooldown() {
        val fsm = FivePhaseRepFsm(ExerciseConfig.AIR_SQUAT)
        val trajectory = listOf(
            0L to 172f,
            100L to 160f,
            200L to 140f,
            300L to 115f,
            400L to 90f,   // BOTTOM reached
            500L to 105f,  // ASCENDING
            600L to 135f,
            700L to 165f   // TOP -> Rep #1
        )
        var completed = false
        for ((ts, angle) in trajectory) {
            val (_, events) = fsm.processAngle(angle, ts)
            if (events.any { it is RepEvent.RepCompleted }) completed = true
        }
        assertTrue(completed)
        assertEquals(1, fsm.snapshot(700L).completedReps)
        assertEquals(FsmPhase.TOP, fsm.snapshot(700L).phase)
        assertTrue(fsm.snapshot(900L).inCooldown)
        assertFalse(fsm.snapshot(1200L).inCooldown)
    }

    @Test
    fun squatFsm_rejectsIncompleteDepth() {
        val fsm = FivePhaseRepFsm(ExerciseConfig.AIR_SQUAT)
        val shallow = listOf(
            0L to 170f,
            100L to 150f,
            200L to 130f,
            300L to 122f,  // Reverses well above 90 ± 12°
            400L to 140f
        )
        var rejected = false
        for ((ts, angle) in shallow) {
            val (_, events) = fsm.processAngle(angle, ts)
            if (events.any { it is RepEvent.IncompleteDepth }) rejected = true
        }
        assertTrue(rejected)
        assertEquals(0, fsm.snapshot(400L).completedReps)
        assertEquals(1, fsm.snapshot(400L).rejectedReps)
        assertEquals("Incomplete Depth", fsm.snapshot(400L).lastRejectionReason)
    }

    @Test
    fun overheadPressFsm_extensionFirstCountsLockoutRep() {
        val fsm = FivePhaseRepFsm(ExerciseConfig.OVERHEAD_SHOULDER_PRESS)
        val press = listOf(
            0L to 75f,
            100L to 98f,
            200L to 130f,
            300L to 166f, // Lockout (inverted BOTTOM)
            400L to 140f,
            500L to 105f,
            600L to 78f   // Returned to rack (TOP) -> Rep #1
        )
        var lastSnapshot = fsm.snapshot()
        for ((ts, angle) in press) {
            lastSnapshot = fsm.processAngle(angle, ts).first
        }
        assertEquals(1, lastSnapshot.completedReps)
        assertEquals(0, lastSnapshot.rejectedReps)
    }

    @Test
    fun paywallPolicy_enforcesThreeWorkoutCooldown() {
        val initial = PaywallState(completedWorkoutsCount = 0, lastDismissedWorkout = null)
        assertTrue(PaywallTriggerPolicy.shouldShowPaywall(initial))

        val dismissed = initial.copy(completedWorkoutsCount = 1, lastDismissedWorkout = 1)
        assertFalse(PaywallTriggerPolicy.shouldShowPaywall(dismissed))
        assertFalse(PaywallTriggerPolicy.shouldShowPaywall(dismissed.copy(completedWorkoutsCount = 3)))
        assertTrue(PaywallTriggerPolicy.shouldShowPaywall(dismissed.copy(completedWorkoutsCount = 4)))
        assertFalse(PaywallTriggerPolicy.shouldShowPaywall(dismissed.copy(completedWorkoutsCount = 10, isSubscribed = true)))
    }
}
