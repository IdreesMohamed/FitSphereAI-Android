package com.example.fitsphereai.data.camera

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import com.example.fitsphereai.domain.model.Landmark3D
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import java.io.Closeable

/**
 * Live On-Device MediaPipe BlazePose 33-Landmark Estimator.
 *
 * Uses `app/src/main/assets/pose_landmarker_lite.task` inside volatile RAM only.
 * Zero pixel buffers are written to disk or transmitted over any network socket.
 */
class MediaPipePoseEstimator(
    context: Context,
    private val modelAssetPath: String = DEFAULT_MODEL_ASSET,
    private val isFrontCamera: Boolean = true
) : PoseEstimator, Closeable {

    private var landmarker: PoseLandmarker? = null
    private var scratchBitmap: Bitmap? = null
    private val rotationMatrix = Matrix()

    init {
        val baseOptions = BaseOptions.builder()
            .setModelAssetPath(modelAssetPath)
            .build()
        val options = PoseLandmarker.PoseLandmarkerOptions.builder()
            .setBaseOptions(baseOptions)
            .setRunningMode(RunningMode.IMAGE)
            .setNumPoses(1)
            .setMinPoseDetectionConfidence(0.5f)
            .setMinPosePresenceConfidence(0.5f)
            .setMinTrackingConfidence(0.5f)
            .build()
        landmarker = PoseLandmarker.createFromOptions(context.applicationContext, options)
    }

    override fun estimateLandmarks(
        rgbBuffer: IntArray,
        width: Int,
        height: Int,
        rotationDegrees: Int
    ): List<Landmark3D>? {
        val detector = landmarker ?: return null
        if (width <= 0 || height <= 0 || rgbBuffer.size < width * height) return null

        val rawBitmap = ensureScratchBitmap(width, height)
        rawBitmap.setPixels(rgbBuffer, 0, width, 0, 0, width, height)

        val orientedBitmap = orientBitmap(rawBitmap, rotationDegrees)
        val mpImage = BitmapImageBuilder(orientedBitmap).build()
        return try {
            val result = detector.detect(mpImage)
            val normalized = result.landmarks().firstOrNull() ?: return null
            normalized.map { lm ->
                Landmark3D(
                    x = lm.x(),
                    y = lm.y(),
                    z = lm.z(),
                    visibility = lm.visibility().orElse(1f)
                )
            }
        } finally {
            // Ephemeral RAM purge: clear pixel buffers immediately after inference
            rawBitmap.eraseColor(Color.TRANSPARENT)
            if (orientedBitmap !== rawBitmap) {
                orientedBitmap.recycle()
            }
            mpImage.close()
        }
    }

    private fun ensureScratchBitmap(width: Int, height: Int): Bitmap {
        val existing = scratchBitmap
        if (existing != null && !existing.isRecycled && existing.width == width && existing.height == height) {
            return existing
        }
        existing?.recycle()
        return Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).also {
            scratchBitmap = it
        }
    }

    private fun orientBitmap(source: Bitmap, rotationDegrees: Int): Bitmap {
        if (rotationDegrees == 0 && !isFrontCamera) return source
        rotationMatrix.reset()
        if (rotationDegrees != 0) {
            rotationMatrix.postRotate(rotationDegrees.toFloat())
        }
        if (isFrontCamera) {
            rotationMatrix.postScale(-1f, 1f, source.width / 2f, source.height / 2f)
        }
        return Bitmap.createBitmap(source, 0, 0, source.width, source.height, rotationMatrix, true)
    }

    override fun close() {
        landmarker?.close()
        landmarker = null
        scratchBitmap?.recycle()
        scratchBitmap = null
    }

    companion object {
        const val DEFAULT_MODEL_ASSET = "pose_landmarker_lite.task"
    }
}
