package com.example.fitsphereai.data.camera

import android.graphics.ImageFormat
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.example.fitsphereai.domain.model.Landmark3D
import com.example.fitsphereai.domain.model.PoseFrame
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

/**
 * Contract for on-device 33-landmark pose estimators (e.g., MediaPipe BlazePose TFLite).
 * Receives ephemeral volatile-RAM RGB buffers only — never persists or transmits raw pixels.
 */
interface PoseEstimator {
    fun estimateLandmarks(rgbBuffer: IntArray, width: Int, height: Int, rotationDegrees: Int): List<Landmark3D>?
}

/**
 * Privacy-by-Design, Illinois BIPA (740 ILCS 14/) Compliant CameraX Analyzer.
 *
 * Guarantees:
 * - Only runs when [bipaConsentGranted] is explicitly true.
 * - Normalizes YUV_420_888 planes into a reusable volatile RAM RGB array (zero disk writes).
 * - Overwrites and releases buffers immediately after coordinate extraction (target <33ms lifecycle).
 * - Always calls [ImageProxy.close] in `finally` to avoid memory leaks or retained frames.
 */
class EphemeralCameraAnalyzer(
    private val bipaConsentGranted: AtomicBoolean,
    private val poseEstimator: PoseEstimator,
    private val onPoseFrame: (PoseFrame) -> Unit,
    private val onLatencyBudgetExceeded: ((Double) -> Unit)? = null
) : ImageAnalysis.Analyzer {

    private val frameCounter = AtomicLong(0L)
    private var reusableRgbBuffer: IntArray = IntArray(0)

    override fun analyze(imageProxy: ImageProxy) {
        val startNs = System.nanoTime()
        try {
            if (!bipaConsentGranted.get()) {
                return
            }

            val width = imageProxy.width
            val height = imageProxy.height
            val requiredSize = width * height
            if (reusableRgbBuffer.size != requiredSize) {
                reusableRgbBuffer = IntArray(requiredSize)
            }

            if (imageProxy.format == ImageFormat.YUV_420_888) {
                normalizeYuv420ToRgb(imageProxy, reusableRgbBuffer)
            } else {
                // Zero out buffer if unexpected format arrives
                reusableRgbBuffer.fill(0)
                return
            }

            val landmarks = poseEstimator.estimateLandmarks(
                rgbBuffer = reusableRgbBuffer,
                width = width,
                height = height,
                rotationDegrees = imageProxy.imageInfo.rotationDegrees
            )

            // Ephemeral RAM purge: overwrite raw pixel buffer immediately after inference
            reusableRgbBuffer.fill(0)

            val elapsedMs = (System.nanoTime() - startNs) / 1_000_000.0
            if (elapsedMs > TARGET_FRAME_BUDGET_MS) {
                onLatencyBudgetExceeded?.invoke(elapsedMs)
            }

            if (landmarks != null) {
                onPoseFrame(
                    PoseFrame(
                        landmarks = landmarks,
                        timestampMs = System.currentTimeMillis(),
                        frameNumber = frameCounter.incrementAndGet(),
                        ramPurgeLatencyMs = elapsedMs,
                        isSimulated = false
                    )
                )
            }
        } finally {
            // Strictly release volatile CameraX buffer even on error
            imageProxy.close()
        }
    }

    /**
     * Converts CameraX YUV_420_888 planes into packed ARGB integers inside volatile RAM.
     * Downscales implicitly when buffers differ in stride; zero heap allocations per frame.
     */
    private fun normalizeYuv420ToRgb(image: ImageProxy, outRgb: IntArray) {
        val planes = image.planes
        if (planes.size < 3) return

        val yPlane = planes[0]
        val uPlane = planes[1]
        val vPlane = planes[2]

        val yBuffer = yPlane.buffer
        val uBuffer = uPlane.buffer
        val vBuffer = vPlane.buffer

        val yRowStride = yPlane.rowStride
        val uvRowStride = uPlane.rowStride
        val uvPixelStride = uPlane.pixelStride

        val width = image.width
        val height = image.height

        var outIndex = 0
        for (row in 0 until height) {
            val yRowOffset = row * yRowStride
            val uvRowOffset = (row shr 1) * uvRowStride
            for (col in 0 until width) {
                val yIndex = yRowOffset + col
                val uvIndex = uvRowOffset + (col shr 1) * uvPixelStride

                val yVal = (yBuffer.get(yIndex).toInt() and 0xFF)
                val uVal = (uBuffer.get(uvIndex).toInt() and 0xFF) - 128
                val vVal = (vBuffer.get(uvIndex).toInt() and 0xFF) - 128

                val r = (yVal + (1.370705f * vVal)).toInt().coerceIn(0, 255)
                val g = (yVal - (0.337633f * uVal) - (0.698001f * vVal)).toInt().coerceIn(0, 255)
                val b = (yVal + (1.732446f * uVal)).toInt().coerceIn(0, 255)

                outRgb[outIndex++] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
            }
        }
    }

    /** Explicit memory purge hook invoked on session pause/stop or BIPA revocation. */
    fun purgeVolatileMemory() {
        reusableRgbBuffer.fill(0)
        reusableRgbBuffer = IntArray(0)
    }

    companion object {
        const val TARGET_FRAME_BUDGET_MS = 33.0
    }
}
