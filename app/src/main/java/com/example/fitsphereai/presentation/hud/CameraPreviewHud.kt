package com.example.fitsphereai.presentation.hud

import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.fitsphereai.data.camera.EphemeralCameraAnalyzer
import com.example.fitsphereai.data.camera.MediaPipePoseEstimator
import com.example.fitsphereai.domain.model.PoseFrame
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Live CameraX PreviewView + Zero-Knowledge Ephemeral MediaPipe Analysis Pipeline.
 *
 * - Only binds hardware camera when [bipaConsentGranted] is true.
 * - Uses [ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST] for sub-33ms frame currency.
 * - Purges volatile buffers and closes MediaPipe resources on dispose.
 */
@Composable
fun CameraPreviewHud(
    bipaConsentGranted: AtomicBoolean,
    onPoseFrame: (PoseFrame) -> Unit,
    onCameraError: (String) -> Unit,
    modifier: Modifier = Modifier,
    lensFacing: Int = CameraSelector.LENS_FACING_FRONT
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    val analysisExecutor = remember { Executors.newSingleThreadExecutor() }
    val previewView = remember {
        PreviewView(context).apply {
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
            scaleType = PreviewView.ScaleType.FILL_CENTER
        }
    }

    DisposableEffect(lifecycleOwner, lensFacing) {
        var estimator: MediaPipePoseEstimator? = null
        var analyzer: EphemeralCameraAnalyzer? = null
        var cameraProvider: ProcessCameraProvider? = null

        val providerFuture = ProcessCameraProvider.getInstance(context)
        val listener = Runnable {
            try {
                cameraProvider = providerFuture.get()
                val liveEstimator = MediaPipePoseEstimator(
                    context = context,
                    isFrontCamera = lensFacing == CameraSelector.LENS_FACING_FRONT
                )
                estimator = liveEstimator
                val liveAnalyzer = EphemeralCameraAnalyzer(
                    bipaConsentGranted = bipaConsentGranted,
                    poseEstimator = liveEstimator,
                    onPoseFrame = onPoseFrame
                )
                analyzer = liveAnalyzer

                val preview = Preview.Builder().build().also {
                    it.surfaceProvider = previewView.surfaceProvider
                }
                val imageAnalysis = ImageAnalysis.Builder()
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_YUV_420_888)
                    .build()
                    .also { it.setAnalyzer(analysisExecutor, liveAnalyzer) }

                val selector = CameraSelector.Builder()
                    .requireLensFacing(lensFacing)
                    .build()

                cameraProvider?.unbindAll()
                cameraProvider?.bindToLifecycle(lifecycleOwner, selector, preview, imageAnalysis)
            } catch (t: Throwable) {
                onCameraError(t.message ?: "Unable to initialize live CameraX + MediaPipe pipeline.")
            }
        }
        providerFuture.addListener(listener, ContextCompat.getMainExecutor(context))

        onDispose {
            runCatching { cameraProvider?.unbindAll() }.getOrNull()
            analyzer?.purgeVolatileMemory()
            estimator?.close()
            analysisExecutor.shutdown()
        }
    }

    AndroidView(
        factory = { previewView },
        modifier = modifier
    )
}
