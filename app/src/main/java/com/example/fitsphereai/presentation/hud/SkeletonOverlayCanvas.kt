package com.example.fitsphereai.presentation.hud

import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import com.example.fitsphereai.domain.model.BiomechanicalMetrics
import com.example.fitsphereai.domain.model.JointStatus
import com.example.fitsphereai.domain.model.Landmark3D
import com.example.fitsphereai.domain.model.LandmarkIndex
import com.example.fitsphereai.presentation.theme.FitSphereColors

/**
 * Multimodal Skeleton HUD Overlay rendering 33 BlazePose keypoints at 30-60 FPS.
 * - Green: within ±12° design tolerance
 * - Amber/Yellow: minor deviation needing adjustment
 * - Red: major form error
 * - Dynamic degree pills anchored on active joints (knees, hips, elbows)
 */
@Composable
fun SkeletonOverlayCanvas(
    landmarks: List<Landmark3D>,
    metrics: BiomechanicalMetrics?,
    modifier: Modifier = Modifier,
    showFramingGuide: Boolean = true
) {
    val pillPaint = remember {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.argb(242, 255, 255, 255)
            style = Paint.Style.FILL
        }
    }
    val pillStrokePaint = remember {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2.5f
        }
    }
    val textPaint = remember {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.rgb(15, 23, 42)
            textSize = 30f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
    }
    val pillRect = remember { RectF() }

    Canvas(modifier = modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height

        // Boundary framing box ("I Can See You" zone)
        if (showFramingGuide) {
            val boxColor = if ((metrics?.visibilityScore ?: 0f) >= 0.85f) {
                FitSphereColors.PrimaryTeal.copy(alpha = 0.45f)
            } else {
                FitSphereColors.WarningAmber.copy(alpha = 0.65f)
            }
            drawRoundRect(
                color = boxColor,
                topLeft = Offset(w * 0.14f, h * 0.06f),
                size = Size(w * 0.72f, h * 0.88f),
                cornerRadius = CornerRadius(32f, 32f),
                style = Stroke(
                    width = 3f,
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(22f, 16f), 0f)
                )
            )
        }

        if (landmarks.size != LandmarkIndex.TOTAL_LANDMARKS) return@Canvas

        // 1. Render skeleton bone segments color-coded by biomechanical tolerance (Teal/Emerald default)
        val segmentStatuses = metrics?.segmentStatuses.orEmpty()
        for (edge in LandmarkIndex.SKELETON_CONNECTIONS) {
            val start = landmarks[edge.first]
            val end = landmarks[edge.second]
            if (start.visibility < 0.15f || end.visibility < 0.15f) continue

            val color = statusToColor(segmentStatuses[edge] ?: JointStatus.OPTIMAL)
            drawLine(
                color = color,
                start = Offset(start.x * w, start.y * h),
                end = Offset(end.x * w, end.y * h),
                strokeWidth = 6f,
                cap = StrokeCap.Round
            )
        }

        // 2. Render all 33 keypoints with soft rounded light-mode rings
        for (idx in landmarks.indices) {
            val pt = landmarks[idx]
            if (pt.visibility < 0.15f) continue

            val isPrimaryJoint = idx in listOf(
                LandmarkIndex.LEFT_KNEE, LandmarkIndex.RIGHT_KNEE,
                LandmarkIndex.LEFT_HIP, LandmarkIndex.RIGHT_HIP,
                LandmarkIndex.LEFT_ELBOW, LandmarkIndex.RIGHT_ELBOW
            )
            val center = Offset(pt.x * w, pt.y * h)
            val radius = if (isPrimaryJoint) 10f else 6f

            drawCircle(
                color = FitSphereColors.Surface,
                radius = radius + 3f,
                center = center
            )
            drawCircle(
                color = if (isPrimaryJoint) FitSphereColors.PrimaryTeal else FitSphereColors.OptimalGreen,
                radius = radius,
                center = center
            )
        }

        // 3. Dynamic degree pills anchored on active joints
        val measurements = metrics?.jointMeasurements.orEmpty()
        drawIntoCanvas { canvas ->
            for (jm in measurements) {
                val lm = landmarks[jm.landmarkIndex]
                if (lm.visibility < 0.15f) continue

                val isLeftSide = jm.label.startsWith("L ")
                val offsetX = if (isLeftSide) -78f else 78f
                val cx = (lm.x * w + offsetX).coerceIn(72f, w - 72f)
                val cy = (lm.y * h).coerceIn(40f, h - 40f)
                val label = "${jm.angleDeg.toInt()}°"

                val halfW = 46f
                val halfH = 22f
                pillRect.set(cx - halfW, cy - halfH, cx + halfW, cy + halfH)

                val strokeColor = statusToAndroidColor(jm.status)
                pillStrokePaint.color = strokeColor

                canvas.nativeCanvas.drawRoundRect(pillRect, 18f, 18f, pillPaint)
                canvas.nativeCanvas.drawRoundRect(pillRect, 18f, 18f, pillStrokePaint)
                canvas.nativeCanvas.drawText(label, cx, cy + 10f, textPaint)
            }
        }
    }
}

private fun statusToColor(status: JointStatus): Color = when (status) {
    JointStatus.OPTIMAL -> FitSphereColors.PrimaryTeal
    JointStatus.MINOR_DEVIATION -> FitSphereColors.WarningAmber
    JointStatus.MAJOR_ERROR -> FitSphereColors.ErrorRed
}

private fun statusToAndroidColor(status: JointStatus): Int = when (status) {
    JointStatus.OPTIMAL -> android.graphics.Color.rgb(22, 163, 74)
    JointStatus.MINOR_DEVIATION -> android.graphics.Color.rgb(217, 119, 6)
    JointStatus.MAJOR_ERROR -> android.graphics.Color.rgb(220, 38, 38)
}
