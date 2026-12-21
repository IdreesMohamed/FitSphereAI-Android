package com.example.fitsphereai.presentation.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.example.fitsphereai.domain.model.JointStatus
import com.example.fitsphereai.domain.model.KinematicScorecard
import com.example.fitsphereai.presentation.theme.FitSphereColors

@Composable
fun BaselineAssessmentBanner(
    progress: Float,
    remainingSeconds: Int,
    onCompleteNow: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = FitSphereColors.Surface),
        border = BorderStroke(1.dp, FitSphereColors.PrimaryTeal.copy(alpha = 0.5f))
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Rounded.Speed, contentDescription = null, tint = FitSphereColors.PrimaryTeal)
                    Text(
                        text = "60s Baseline Functional Assessment",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = FitSphereColors.TextPrimary
                    )
                }
                Text(
                    text = "${remainingSeconds}s",
                    style = MaterialTheme.typography.labelLarge,
                    color = FitSphereColors.PrimaryTeal,
                    fontWeight = FontWeight.Bold
                )
            }
            LinearProgressIndicator(
                progress = { progress.coerceIn(0f, 1f) },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(RoundedCornerShape(4.dp)),
                color = FitSphereColors.PrimaryTeal,
                trackColor = FitSphereColors.SurfaceVariant
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Perform controlled squats to measure ankle & hip mobility.",
                    style = MaterialTheme.typography.bodySmall,
                    color = FitSphereColors.TextMuted,
                    modifier = Modifier.weight(1f)
                )
                OutlinedButton(onClick = onCompleteNow) {
                    Text("View Scorecard")
                }
            }
        }
    }
}

@Composable
fun KinematicScorecardDialog(
    scorecard: KinematicScorecard,
    onUnlockPlan: () -> Unit,
    onDismiss: () -> Unit
) {
    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = FitSphereColors.Surface),
            border = BorderStroke(1.dp, FitSphereColors.Border)
        ) {
            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "Your Kinematic Scorecard",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = FitSphereColors.TextPrimary
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(FitSphereColors.SurfaceVariant)
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("Baseline Mobility Score", style = MaterialTheme.typography.labelMedium, color = FitSphereColors.TextMuted)
                        Text(
                            text = "${scorecard.overallMobilityScore} / 100",
                            style = MaterialTheme.typography.headlineMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = FitSphereColors.PrimaryTeal
                        )
                    }
                    Text(
                        text = "Non-diagnostic\nestimate",
                        style = MaterialTheme.typography.labelSmall,
                        color = FitSphereColors.TextMuted
                    )
                }

                scorecard.findings.forEach { finding ->
                    val badgeColor = when (finding.status) {
                        JointStatus.OPTIMAL -> FitSphereColors.OptimalGreen
                        JointStatus.MINOR_DEVIATION -> FitSphereColors.WarningAmber
                        JointStatus.MAJOR_ERROR -> FitSphereColors.ErrorRed
                    }
                    Card(
                        colors = CardDefaults.cardColors(containerColor = FitSphereColors.Background),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, badgeColor.copy(alpha = 0.5f))
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = finding.label,
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = FitSphereColors.TextPrimary
                                )
                                Text(
                                    text = "${finding.deviationDegrees.toInt()}° dev",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = badgeColor,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Text(
                                text = finding.recommendation,
                                style = MaterialTheme.typography.bodySmall,
                                color = FitSphereColors.TextMuted
                            )
                        }
                    }
                }

                Button(
                    onClick = onUnlockPlan,
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = FitSphereColors.PrimaryTeal)
                ) {
                    Text(
                        text = "Unlock Corrective Plan (7-Day Trial)",
                        color = FitSphereColors.OnPrimary,
                        fontWeight = FontWeight.Bold
                    )
                }
                OutlinedButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                    Text("Continue Free")
                }
            }
        }
    }
}

@Composable
fun IntentBasedPaywallDialog(
    triggerReason: String,
    onStartTrial: () -> Unit,
    onDismiss: () -> Unit
) {
    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = FitSphereColors.Surface),
            border = BorderStroke(1.dp, FitSphereColors.PrimaryTeal.copy(alpha = 0.5f))
        ) {
            Column(
                modifier = Modifier.padding(22.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = FitSphereColors.PrimaryTeal)
                    Text(
                        text = "Start 7-Day Free Trial",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                        color = FitSphereColors.TextPrimary
                    )
                }
                Text(
                    text = triggerReason,
                    style = MaterialTheme.typography.bodyMedium,
                    color = FitSphereColors.PrimaryTeal
                )
                BenefitRow("Unlimited real-time 33-landmark Vision HUD sets")
                BenefitRow("Tier-2 Cloud VLM qualitative form breakdowns")
                BenefitRow("Personalized ankle & hip corrective routines")
                BenefitRow("Cancel anytime — then $14.99/mo or $89.99/yr")

                Spacer(modifier = Modifier.height(4.dp))
                Button(
                    onClick = onStartTrial,
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = FitSphereColors.PrimaryTeal)
                ) {
                    Text(
                        text = "Activate 7-Day Free Trial",
                        color = FitSphereColors.OnPrimary,
                        fontWeight = FontWeight.Bold
                    )
                }
                OutlinedButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                    Text("Not Now (3-workout cooldown)")
                }
            }
        }
    }
}

@Composable
private fun BenefitRow(text: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(
            imageVector = Icons.Rounded.CheckCircle,
            contentDescription = null,
            tint = FitSphereColors.OptimalGreen
        )
        Text(text = text, style = MaterialTheme.typography.bodySmall, color = FitSphereColors.TextPrimary)
    }
}
