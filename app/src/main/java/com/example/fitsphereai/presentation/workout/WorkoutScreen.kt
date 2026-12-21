package com.example.fitsphereai.presentation.workout

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.PrivacyTip
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.fitsphereai.domain.model.ExerciseConfig
import com.example.fitsphereai.presentation.components.BaselineAssessmentBanner
import com.example.fitsphereai.presentation.hud.CameraPreviewHud
import com.example.fitsphereai.presentation.hud.SkeletonOverlayCanvas
import com.example.fitsphereai.presentation.theme.FitSphereColors
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean

@Composable
fun WorkoutScreen(
    uiState: WorkoutUiState,
    bipaConsentFlag: AtomicBoolean,
    hasCameraPermission: Boolean,
    onSelectExercise: (ExerciseConfig) -> Unit,
    onToggleRunning: () -> Unit,
    onNextSet: () -> Unit,
    onToggleValgusDemo: () -> Unit,
    onToggleVoice: () -> Unit,
    onToggleLiveCamera: () -> Unit,
    onOpenBipaModal: () -> Unit,
    onCompleteBaseline: () -> Unit,
    onCheckPaywall: () -> Unit,
    onLivePoseFrame: (com.example.fitsphereai.domain.model.PoseFrame) -> Unit,
    onCameraError: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.fillMaxSize(),
        color = FitSphereColors.Background
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Top bar
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "FitSphere AI",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.ExtraBold,
                        color = FitSphereColors.TextPrimary
                    )
                    Text(
                        text = if (uiState.isSimulatedMode) {
                            "SIMULATED HUD • RAM Purge ${String.format(Locale.US, "%.1f", uiState.ramPurgeLatencyMs)}ms"
                        } else {
                            "LIVE ZERO-KNOWLEDGE • RAM Purge ${String.format(Locale.US, "%.1f", uiState.ramPurgeLatencyMs)}ms"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = FitSphereColors.PrimaryTeal,
                        fontFamily = FontFamily.Monospace
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    IconButton(onClick = onToggleVoice) {
                        Icon(
                            imageVector = if (uiState.isVoiceEnabled) Icons.Rounded.Mic else Icons.Rounded.MicOff,
                            contentDescription = "Toggle Voice Coach",
                            tint = if (uiState.isVoiceEnabled) FitSphereColors.OptimalGreen else FitSphereColors.TextMuted
                        )
                    }
                    IconButton(onClick = onOpenBipaModal) {
                        Icon(
                            imageVector = Icons.Rounded.PrivacyTip,
                            contentDescription = "BIPA Privacy Notice",
                            tint = if (uiState.bipaConsent.consentGiven) FitSphereColors.OptimalGreen else FitSphereColors.WarningAmber
                        )
                    }
                }
            }

            // Exercise selector strip
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ExerciseConfig.ALL.forEach { ex ->
                    val selected = ex.slug == uiState.selectedExercise.slug
                    FilterChip(
                        selected = selected,
                        onClick = { onSelectExercise(ex) },
                        label = { Text(ex.name) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = FitSphereColors.PrimaryTeal.copy(alpha = 0.2f),
                            selectedLabelColor = FitSphereColors.PrimaryTeal
                        )
                    )
                }
            }

            // Optional 60s baseline onboarding banner
            if (uiState.baselineActive) {
                BaselineAssessmentBanner(
                    progress = uiState.baselineProgress,
                    remainingSeconds = uiState.baselineRemainingSec,
                    onCompleteNow = onCompleteBaseline
                )
            }

            // Multimodal Skeleton HUD Viewport (Live CameraX PreviewView + BlazePose Overlay)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .clip(RoundedCornerShape(24.dp))
                    .background(FitSphereColors.BackgroundEdge)
            ) {
                if (!uiState.isSimulatedMode && uiState.bipaConsent.consentGiven && hasCameraPermission) {
                    CameraPreviewHud(
                        bipaConsentGranted = bipaConsentFlag,
                        onPoseFrame = onLivePoseFrame,
                        onCameraError = onCameraError,
                        modifier = Modifier.fillMaxSize()
                    )
                }

                SkeletonOverlayCanvas(
                    landmarks = uiState.landmarks,
                    metrics = uiState.metrics,
                    modifier = Modifier.fillMaxSize()
                )

                // Top-left visibility ("I Can See You") pill
                val visPct = ((uiState.metrics?.visibilityScore ?: 0f) * 100).toInt()
                Card(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(12.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = FitSphereColors.Surface.copy(alpha = 0.88f)),
                    border = BorderStroke(
                        1.dp,
                        if (visPct >= 85) FitSphereColors.OptimalGreen else FitSphereColors.WarningAmber
                    )
                ) {
                    Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
                        Text(
                            text = "VISIBILITY $visPct%",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = if (visPct >= 85) FitSphereColors.OptimalGreen else FitSphereColors.WarningAmber
                        )
                        Text(
                            text = "FSM: ${uiState.fsmSnapshot.phase.name}",
                            style = MaterialTheme.typography.labelMedium,
                            fontFamily = FontFamily.Monospace,
                            color = FitSphereColors.TextPrimary
                        )
                    }
                }

                // Top-right Rep Counter card
                Card(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(12.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = FitSphereColors.Surface.copy(alpha = 0.90f)),
                    border = BorderStroke(1.dp, FitSphereColors.PrimaryTeal.copy(alpha = 0.55f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("REPS", style = MaterialTheme.typography.labelSmall, color = FitSphereColors.TextMuted)
                            Text(
                                text = "${uiState.fsmSnapshot.completedReps}",
                                style = MaterialTheme.typography.headlineSmall,
                                fontWeight = FontWeight.ExtraBold,
                                color = FitSphereColors.OptimalGreen
                            )
                        }
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("REJECTED", style = MaterialTheme.typography.labelSmall, color = FitSphereColors.TextMuted)
                            Text(
                                text = "${uiState.fsmSnapshot.rejectedReps}",
                                style = MaterialTheme.typography.headlineSmall,
                                fontWeight = FontWeight.ExtraBold,
                                color = if (uiState.fsmSnapshot.rejectedReps > 0) FitSphereColors.ErrorRed else FitSphereColors.TextMuted
                            )
                        }
                    }
                }

                // Bottom live coaching banner
                Card(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .padding(12.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = FitSphereColors.Surface.copy(alpha = 0.92f))
                ) {
                    Text(
                        text = uiState.statusBanner,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.Medium,
                        color = FitSphereColors.TextPrimary
                    )
                }
            }

            // Live Kinematic Metrics Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                MetricTile(
                    label = "VALGUS IDX",
                    value = String.format(Locale.US, "%.2f", uiState.metrics?.maxValgusIndex ?: 0f),
                    accent = if ((uiState.metrics?.maxValgusIndex ?: 0f) > uiState.selectedExercise.maxValgusIndex) {
                        FitSphereColors.WarningAmber
                    } else {
                        FitSphereColors.OptimalGreen
                    },
                    modifier = Modifier.weight(1f)
                )
                MetricTile(
                    label = "ASYMMETRY",
                    value = "${(uiState.metrics?.bilateralAsymmetryPct ?: 0f).toInt()}%",
                    accent = if ((uiState.metrics?.bilateralAsymmetryPct ?: 0f) > uiState.selectedExercise.maxAsymmetryPct) {
                        FitSphereColors.WarningAmber
                    } else {
                        FitSphereColors.PrimaryTeal
                    },
                    modifier = Modifier.weight(1f)
                )
                MetricTile(
                    label = "FORM SCORE",
                    value = "${uiState.fsmSnapshot.setFormScore.toInt()}%",
                    accent = FitSphereColors.OptimalGreen,
                    modifier = Modifier.weight(1f)
                )
            }

            // Primary Controls
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = onToggleRunning,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = FitSphereColors.PrimaryTeal)
                ) {
                    Icon(
                        imageVector = if (uiState.isRunning) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                        contentDescription = null,
                        tint = FitSphereColors.OnPrimary
                    )
                    Spacer(Modifier.padding(horizontal = 2.dp))
                    Text(
                        text = if (uiState.isRunning) "Pause" else "Resume",
                        color = FitSphereColors.OnPrimary,
                        fontWeight = FontWeight.Bold
                    )
                }
                OutlinedButton(
                    onClick = onNextSet,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.SkipNext, contentDescription = null)
                    Text("Next Set")
                }
            }

            // Secondary camera, demo & CRO controls
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onToggleLiveCamera,
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (uiState.isSimulatedMode) "Live Cam" else "Demo Mode")
                }
                OutlinedButton(
                    onClick = onToggleValgusDemo,
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (uiState.injectValgusDemo) "Valgus: ON" else "Test Valgus")
                }
                OutlinedButton(
                    onClick = onCheckPaywall,
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (uiState.paywall.isSubscribed) "Pro" else "Upgrade")
                }
            }
        }
    }
}

@Composable
private fun MetricTile(
    label: String,
    value: String,
    accent: Color,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = FitSphereColors.Surface),
        border = BorderStroke(1.dp, FitSphereColors.Border)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 10.dp, horizontal = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = FitSphereColors.TextMuted
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.ExtraBold,
                fontFamily = FontFamily.Monospace,
                color = accent
            )
        }
    }
}
