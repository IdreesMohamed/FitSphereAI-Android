package com.example.fitsphereai

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.fitsphereai.data.voice.VoiceCoachEngine
import com.example.fitsphereai.presentation.components.BipaConsentModal
import com.example.fitsphereai.presentation.components.IntentBasedPaywallDialog
import com.example.fitsphereai.presentation.components.KinematicScorecardDialog
import com.example.fitsphereai.presentation.theme.FitSphereTheme
import com.example.fitsphereai.presentation.workout.WorkoutScreen
import com.example.fitsphereai.presentation.workout.WorkoutViewModel

class MainActivity : ComponentActivity() {

    private val workoutViewModel: WorkoutViewModel by viewModels()
    private lateinit var voiceCoachEngine: VoiceCoachEngine

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        voiceCoachEngine = VoiceCoachEngine(
            context = applicationContext,
            onCommand = { command -> workoutViewModel.handleVoiceCommand(command) }
        )
        voiceCoachEngine.initialize()

        setContent {
            FitSphereTheme {
                val uiState by workoutViewModel.uiState.collectAsStateWithLifecycle()

                var hasCameraPermission by remember {
                    mutableStateOf(
                        ContextCompat.checkSelfPermission(
                            this@MainActivity,
                            Manifest.permission.CAMERA
                        ) == PackageManager.PERMISSION_GRANTED
                    )
                }

                val cameraPermissionLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.RequestPermission()
                ) { granted ->
                    hasCameraPermission = granted
                    if (!granted) {
                        workoutViewModel.onCameraError("Camera permission denied")
                    }
                }

                LaunchedEffect(Unit) {
                    workoutViewModel.voiceCueEvents.collect { cue ->
                        voiceCoachEngine.speakCue(cue)
                    }
                }

                LaunchedEffect(uiState.isVoiceEnabled) {
                    if (uiState.isVoiceEnabled) {
                        voiceCoachEngine.startHandsFreeListening()
                    } else {
                        voiceCoachEngine.stopHandsFreeListening()
                    }
                }

                WorkoutScreen(
                    uiState = uiState,
                    bipaConsentFlag = workoutViewModel.bipaConsentFlag,
                    hasCameraPermission = hasCameraPermission,
                    onSelectExercise = workoutViewModel::selectExercise,
                    onToggleRunning = workoutViewModel::toggleRunning,
                    onNextSet = workoutViewModel::nextSet,
                    onToggleValgusDemo = workoutViewModel::toggleValgusDemo,
                    onToggleVoice = workoutViewModel::toggleVoiceCoach,
                    onToggleLiveCamera = {
                        if (uiState.isSimulatedMode && !hasCameraPermission) {
                            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                        }
                        workoutViewModel.toggleLiveCameraMode()
                    },
                    onOpenBipaModal = workoutViewModel::openBipaModal,
                    onCompleteBaseline = workoutViewModel::completeBaselineAssessment,
                    onCheckPaywall = { workoutViewModel.triggerIntentPaywall() },
                    onLivePoseFrame = workoutViewModel::onPoseFrame,
                    onCameraError = workoutViewModel::onCameraError
                )

                if (uiState.showBipaModal) {
                    BipaConsentModal(
                        onAccept = { signature ->
                            workoutViewModel.acceptBipaConsent(signature)
                            if (!hasCameraPermission) {
                                cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                            }
                        },
                        onDecline = workoutViewModel::declineBipaConsent
                    )
                }

                uiState.scorecard?.let { scorecard ->
                    KinematicScorecardDialog(
                        scorecard = scorecard,
                        onUnlockPlan = workoutViewModel::dismissScorecardAndShowPaywallIfEligible,
                        onDismiss = workoutViewModel::dismissScorecardOnly
                    )
                }

                if (uiState.paywall.isVisible) {
                    IntentBasedPaywallDialog(
                        triggerReason = uiState.paywall.triggerReason,
                        onStartTrial = workoutViewModel::startFreeTrial,
                        onDismiss = workoutViewModel::dismissPaywall
                    )
                }
            }
        }
    }

    override fun onDestroy() {
        voiceCoachEngine.release()
        super.onDestroy()
    }
}
