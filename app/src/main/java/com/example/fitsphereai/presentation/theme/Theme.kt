package com.example.fitsphereai.presentation.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/**
 * FitSphere AI — "Porcelain & Wellness Glass" Light Design System.
 * Replaces the previous dark background theme across all Compose screens.
 */
object FitSphereColors {
    val Background = Color(0xFFF8FAFC)      // Soft Pearl Porcelain
    val BackgroundEdge = Color(0xFFF1F5F9)  // Subtle Porcelain Edge
    val Surface = Color(0xFFFFFFFF)         // Clean Glass Card Surface
    val SurfaceVariant = Color(0xFFE0F2FE)  // Soft Azure Wash
    val PrimaryTeal = Color(0xFF0D9488)     // Vitality Teal
    val PrimaryEmerald = Color(0xFF10B981)  // Fresh Sage Emerald
    val AzureSky = Color(0xFF0284C7)        // Interactive Link Azure
    val AzureDeep = Color(0xFF0369A1)       // Soft Azure Pill Text
    val OptimalGreen = Color(0xFF16A34A)    // Vibrant Emerald Pass
    val WarningAmber = Color(0xFFD97706)    // Warm Honey Gold
    val ErrorRed = Color(0xFFDC2626)        // Soft Coral Red
    val TextPrimary = Color(0xFF0F172A)     // Deep Slate Navy
    val TextMuted = Color(0xFF64748B)       // Cool Slate Gray
    val Border = Color(0xFFE2E8F0)          // Delicate Slate Border
    val OnPrimary = Color(0xFFFFFFFF)       // White on Teal/Emerald buttons
}

private val FitSphereLightScheme = lightColorScheme(
    primary = FitSphereColors.PrimaryTeal,
    onPrimary = FitSphereColors.OnPrimary,
    primaryContainer = FitSphereColors.SurfaceVariant,
    onPrimaryContainer = FitSphereColors.AzureDeep,
    secondary = FitSphereColors.PrimaryEmerald,
    onSecondary = FitSphereColors.OnPrimary,
    tertiary = FitSphereColors.AzureSky,
    background = FitSphereColors.Background,
    onBackground = FitSphereColors.TextPrimary,
    surface = FitSphereColors.Surface,
    onSurface = FitSphereColors.TextPrimary,
    surfaceVariant = FitSphereColors.BackgroundEdge,
    onSurfaceVariant = FitSphereColors.TextMuted,
    error = FitSphereColors.ErrorRed,
    outline = FitSphereColors.Border
)

@Composable
fun FitSphereTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = FitSphereLightScheme,
        content = content
    )
}
