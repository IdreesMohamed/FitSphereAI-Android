package com.example.fitsphereai.presentation.workout

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.fitsphereai.data.camera.SyntheticPoseGenerator
import com.example.fitsphereai.data.voice.VoiceCommand
import com.example.fitsphereai.domain.engine.FivePhaseRepFsm
import com.example.fitsphereai.domain.engine.PaywallTriggerPolicy
import com.example.fitsphereai.domain.engine.VectorGeometryEngine
import com.example.fitsphereai.domain.model.BiomechanicalMetrics
import com.example.fitsphereai.domain.model.BipaConsentState
import com.example.fitsphereai.domain.model.ExerciseConfig
import com.example.fitsphereai.domain.model.FsmSnapshot
import com.example.fitsphereai.domain.model.KinematicScorecard
import com.example.fitsphereai.domain.model.Landmark3D
import com.example.fitsphereai.domain.model.PaywallState
import com.example.fitsphereai.domain.model.PoseFrame
import com.example.fitsphereai.domain.model.RepEvent
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicBoolean

data class WorkoutUiState(
    val selectedExercise: ExerciseConfig = ExerciseConfig.AIR_SQUAT,
    val landmarks: List<Landmark3D> = emptyList(),
    val metrics: BiomechanicalMetrics? = null,
    val fsmSnapshot: FsmSnapshot = FsmSnapshot(),
    val isRunning: Boolean = true,
    val isSimulatedMode: Boolean = true,
    val injectValgusDemo: Boolean = false,
    val isVoiceEnabled: Boolean = false,
    val ramPurgeLatencyMs: Double = 8.4,
    val bipaConsent: BipaConsentState = BipaConsentState(),
    val showBipaModal: Boolean = true,
    val baselineActive: Boolean = true,
    val baselineProgress: Float = 0f,
    val baselineRemainingSec: Int = 60,
    val scorecard: KinematicScorecard? = null,
    val paywall: PaywallState = PaywallState(),
    val statusBanner: String = "Ephemeral RAM Engine Ready • Zero Video Storage"
)

class WorkoutViewModel : ViewModel() {

    private val geometryEngine = VectorGeometryEngine(emaAlpha = 0.35f, minLandmarkConfidence = 0.15f)
    private val fsm = FivePhaseRepFsm(ExerciseConfig.AIR_SQUAT)
    private val simulator = SyntheticPoseGenerator()

    val bipaConsentFlag = AtomicBoolean(false)

    private val _uiState = MutableStateFlow(WorkoutUiState())
    val uiState: StateFlow<WorkoutUiState> = _uiState.asStateFlow()

    private val _voiceCueEvents = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val voiceCueEvents: SharedFlow<String> = _voiceCueEvents.asSharedFlow()

    private var simJob: Job? = null
    private var simElapsedSec = 0f
    private var lastVoiceCueMs = 0L

    init {
        startSimulatedStream()
    }

    fun acceptBipaConsent(signatureName: String) {
        bipaConsentFlag.set(true)
        _uiState.update {
            it.copy(
                bipaConsent = it.bipaConsent.copy(
                    consentGiven = true,
                    signatureName = signatureName,
                    acceptedTimestampMs = System.currentTimeMillis()
                ),
                showBipaModal = false,
                isSimulatedMode = false,
                statusBanner = "BIPA Consent Active • Ephemeral CameraX Ready (<33ms RAM Purge)"
            )
        }
    }

    fun declineBipaConsent() {
        bipaConsentFlag.set(false)
        _uiState.update {
            it.copy(
                showBipaModal = false,
                isSimulatedMode = true,
                statusBanner = "Demo Mode Active • Camera Hardware Disabled"
            )
        }
    }

    fun openBipaModal() {
        _uiState.update { it.copy(showBipaModal = true) }
    }

    fun toggleLiveCameraMode() {
        val state = _uiState.value
        if (!state.bipaConsent.consentGiven) {
            _uiState.update {
                it.copy(showBipaModal = true, statusBanner = "Explicit BIPA consent required before enabling camera")
            }
            return
        }
        val switchToSim = !state.isSimulatedMode
        _uiState.update {
            it.copy(
                isSimulatedMode = switchToSim,
                statusBanner = if (switchToSim) {
                    "Demo Mode Active • Camera Hardware Released"
                } else {
                    "LIVE CameraX + MediaPipe Active (<33ms RAM Purge)"
                }
            )
        }
    }

    fun onCameraError(message: String) {
        _uiState.update {
            it.copy(
                isSimulatedMode = true,
                statusBanner = "Camera unavailable ($message) • Switched to Demo HUD"
            )
        }
    }

    fun selectExercise(exercise: ExerciseConfig) {
        geometryEngine.reset()
        fsm.updateConfig(exercise)
        simElapsedSec = 0f
        _uiState.update {
            it.copy(
                selectedExercise = exercise,
                fsmSnapshot = fsm.snapshot(),
                statusBanner = "${exercise.name} • ${exercise.mode.name.replace('_', '-')}"
            )
        }
    }

    fun toggleRunning() {
        val next = !_uiState.value.isRunning
        _uiState.update {
            it.copy(
                isRunning = next,
                statusBanner = if (next) "Tracking Active" else "Session Paused"
            )
        }
    }

    fun toggleValgusDemo() {
        _uiState.update { it.copy(injectValgusDemo = !it.injectValgusDemo) }
    }

    fun toggleVoiceCoach() {
        _uiState.update { it.copy(isVoiceEnabled = !it.isVoiceEnabled) }
    }

    fun nextSet() {
        fsm.reset()
        geometryEngine.reset()
        val updatedCount = _uiState.value.paywall.completedWorkoutsCount + 1
        val nextPaywall = _uiState.value.paywall.copy(completedWorkoutsCount = updatedCount)
        _uiState.update {
            it.copy(
                fsmSnapshot = fsm.snapshot(),
                paywall = nextPaywall,
                statusBanner = "Next set ready — Workout #$updatedCount logged"
            )
        }
        emitVoiceCue("Next set ready")
    }

    fun handleVoiceCommand(command: VoiceCommand) {
        when (command) {
            VoiceCommand.NEXT_SET -> nextSet()
            VoiceCommand.PAUSE -> _uiState.update { it.copy(isRunning = false, statusBanner = "Paused via voice command") }
            VoiceCommand.STOP -> {
                _uiState.update { it.copy(isRunning = false, statusBanner = "Stopped via voice command") }
                fsm.reset()
            }
            VoiceCommand.RESUME -> _uiState.update { it.copy(isRunning = true, statusBanner = "Resumed via voice command") }
        }
    }

    fun completeBaselineAssessment() {
        val state = _uiState.value
        val scorecard = PaywallTriggerPolicy.evaluateBaselineAssessment(
            minSquatKneeAngleDeg = state.fsmSnapshot.peakDepthAngleDeg.coerceIn(78f, 125f),
            ankleDorsiflexionDeviationDeg = 12f,
            peakValgusIndex = state.metrics?.maxValgusIndex ?: 0.14f,
            bilateralAsymmetryPct = state.metrics?.bilateralAsymmetryPct ?: 6.5f
        )
        _uiState.update {
            it.copy(
                baselineActive = false,
                baselineProgress = 1f,
                baselineRemainingSec = 0,
                scorecard = scorecard
            )
        }
    }

    fun dismissScorecardAndShowPaywallIfEligible() {
        val paywall = _uiState.value.paywall
        val show = PaywallTriggerPolicy.shouldShowPaywall(paywall)
        _uiState.update {
            it.copy(
                scorecard = null,
                paywall = paywall.copy(
                    isVisible = show,
                    triggerReason = "Unlock personalized ankle & hip corrective routines from your Baseline Scorecard."
                )
            )
        }
    }

    fun dismissScorecardOnly() {
        _uiState.update { it.copy(scorecard = null) }
    }

    fun startFreeTrial() {
        _uiState.update {
            it.copy(
                paywall = it.paywall.copy(isVisible = false, isSubscribed = true),
                statusBanner = "7-Day Free Trial Active • Pro HUD & VLM Unlocked"
            )
        }
    }

    fun dismissPaywall() {
        val current = _uiState.value.paywall
        _uiState.update {
            it.copy(
                paywall = current.copy(
                    isVisible = false,
                    lastDismissedWorkout = current.completedWorkoutsCount
                ),
                statusBanner = "Paywall dismissed — next prompt after ${PaywallTriggerPolicy.COOLDOWN_WORKOUTS} workouts"
            )
        }
    }

    fun triggerIntentPaywall(reason: String = "Personal form record achieved! Unlock Ghost Replays & VLM breakdowns.") {
        val current = _uiState.value.paywall
        if (PaywallTriggerPolicy.shouldShowPaywall(current)) {
            _uiState.update { it.copy(paywall = current.copy(isVisible = true, triggerReason = reason)) }
        } else {
            val nextEligible = PaywallTriggerPolicy.nextEligibleWorkout(current)
            _uiState.update {
                it.copy(statusBanner = "3-workout paywall cooldown active (eligible at workout #$nextEligible)")
            }
        }
    }

    /** Called by [com.example.fitsphereai.data.camera.EphemeralCameraAnalyzer] on live frames. */
    fun onPoseFrame(frame: PoseFrame) {
        val state = _uiState.value
        if (!state.isRunning) return

        val metrics = geometryEngine.analyzeFrame(frame.landmarks, state.selectedExercise)
        val (snapshot, events) = fsm.processAngle(metrics.primaryAngleDeg, frame.timestampMs)

        var banner = state.statusBanner
        for (event in events) {
            when (event) {
                is RepEvent.RepCompleted -> {
                    banner = "Rep #${event.totalReps} counted • Score ${event.formScore.toInt()}%"
                    emitVoiceCue("Rep ${event.totalReps}")
                }
                is RepEvent.IncompleteDepth -> {
                    banner = "${event.reason} — reached ${event.reachedAngleDeg.toInt()}°"
                }
                is RepEvent.CoachingCue -> {
                    banner = event.message
                    emitVoiceCue(event.message)
                }
            }
        }

        if (metrics.coachingCue != null) {
            banner = metrics.coachingCue
            emitVoiceCue(metrics.coachingCue)
        }

        _uiState.update {
            it.copy(
                landmarks = frame.landmarks,
                metrics = metrics,
                fsmSnapshot = snapshot,
                ramPurgeLatencyMs = frame.ramPurgeLatencyMs,
                statusBanner = banner
            )
        }
    }

    private fun emitVoiceCue(message: String) {
        if (!_uiState.value.isVoiceEnabled) return
        val now = System.currentTimeMillis()
        if (now - lastVoiceCueMs < 2400L) return
        lastVoiceCueMs = now
        _voiceCueEvents.tryEmit(message)
    }

    private fun startSimulatedStream() {
        simJob?.cancel()
        simJob = viewModelScope.launch {
            while (isActive) {
                delay(33L) // ~30 FPS deterministic HUD tick
                val state = _uiState.value
                if (!state.isRunning || !state.isSimulatedMode) continue

                simElapsedSec += 0.033f
                val frame = simulator.nextFrame(
                    config = state.selectedExercise,
                    elapsedSec = simElapsedSec,
                    injectMinorValgus = state.injectValgusDemo
                )
                onPoseFrame(frame)

                if (state.baselineActive) {
                    val progress = (simElapsedSec / 60f).coerceIn(0f, 1f)
                    val remaining = (60 - simElapsedSec.toInt()).coerceAtLeast(0)
                    _uiState.update { it.copy(baselineProgress = progress, baselineRemainingSec = remaining) }
                    if (remaining == 0) {
                        completeBaselineAssessment()
                    }
                }
            }
        }
    }

    override fun onCleared() {
        simJob?.cancel()
        super.onCleared()
    }
}
