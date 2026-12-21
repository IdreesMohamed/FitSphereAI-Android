package com.example.fitsphereai.presentation.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PrivacyTip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.fitsphereai.presentation.theme.FitSphereColors

/**
 * Mandatory Illinois BIPA (740 ILCS 14/) Written Informed Consent Modal.
 * Must be explicitly accepted before initializing any camera stream.
 */
@Composable
fun BipaConsentModal(
    onAccept: (signatureName: String) -> Unit,
    onDecline: () -> Unit
) {
    var acknowledged by remember { mutableStateOf(false) }
    var signature by remember { mutableStateOf("") }
    val canConfirm = acknowledged && signature.trim().length >= 2

    Dialog(
        onDismissRequest = { /* Mandatory consent — cannot dismiss by tapping outside */ },
        properties = DialogProperties(dismissOnBackPress = false, dismissOnClickOutside = false)
    ) {
        Card(
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = FitSphereColors.Surface),
            border = BorderStroke(1.dp, FitSphereColors.Border)
        ) {
            Column(
                modifier = Modifier
                    .padding(20.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.semantics(mergeDescendants = true) {}
                ) {
                    Icon(
                        imageVector = Icons.Rounded.PrivacyTip,
                        contentDescription = null,
                        tint = FitSphereColors.PrimaryTeal
                    )
                    Text(
                        text = "Biometric Privacy Notice (BIPA)",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = FitSphereColors.TextPrimary
                    )
                }

                Text(
                    text = "Illinois Biometric Information Privacy Act (740 ILCS 14/) Disclosure",
                    style = MaterialTheme.typography.labelMedium,
                    color = FitSphereColors.PrimaryTeal
                )

                DisclosureBlock(
                    title = "1. Collection Scope & Ephemeral RAM Pipeline",
                    body = "FitSphere AI processes live camera frames strictly in volatile RAM to extract 33 anonymized 3D body landmark coordinates. Raw pixel buffers are overwritten and purged within 16–33 ms. Zero raw video streams or facial images are stored on disk or transmitted to cloud servers."
                )

                DisclosureBlock(
                    title = "2. Specific Purpose",
                    body = "Extracted joint vector coordinates are used solely for real-time exercise form coaching, repetition counting, mobility scoring, and optional asynchronous qualitative feedback."
                )

                DisclosureBlock(
                    title = "3. Retention & Permanent Deletion Schedule",
                    body = "Anonymized telemetry vectors are permanently deleted when the initial coaching purpose is fulfilled or within 3 years of your last interaction, whichever occurs first. You may revoke consent and purge your data anytime in Settings."
                )

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Checkbox(
                        checked = acknowledged,
                        onCheckedChange = { acknowledged = it }
                    )
                    Text(
                        text = "I have read this notice and provide explicit written consent for ephemeral pose processing.",
                        style = MaterialTheme.typography.bodySmall,
                        color = FitSphereColors.TextPrimary
                    )
                }

                OutlinedTextField(
                    value = signature,
                    onValueChange = { signature = it },
                    label = { Text("Typed Electronic Signature (Full Name)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Spacer(modifier = Modifier.height(4.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedButton(
                        onClick = onDecline,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Use Demo Mode")
                    }
                    Button(
                        onClick = { onAccept(signature.trim()) },
                        enabled = canConfirm,
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.buttonColors(containerColor = FitSphereColors.PrimaryTeal)
                    ) {
                        Text("Consent & Start", color = FitSphereColors.OnPrimary, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
private fun DisclosureBlock(title: String, body: String) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(
            text = title,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.SemiBold,
            color = FitSphereColors.TextPrimary
        )
        Text(
            text = body,
            style = MaterialTheme.typography.bodySmall,
            color = FitSphereColors.TextMuted
        )
    }
}
