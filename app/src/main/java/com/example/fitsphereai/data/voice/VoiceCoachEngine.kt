package com.example.fitsphereai.data.voice

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

enum class VoiceCommand {
    NEXT_SET,
    PAUSE,
    STOP,
    RESUME
}

/**
 * Hands-Free Multimodal Voice Coach Engine.
 *
 * - On-device TextToSpeech cues (e.g., "Sink deeper — knees at 105°").
 * - On-device SpeechRecognizer with debouncing for "Next set", "Pause", "Stop".
 * - Acoustic Feedback-Loop Suppression: suspends speech recognition while TTS is speaking
 *   plus a 350ms tail guard window so spoken cues never trigger self-commands.
 */
class VoiceCoachEngine(
    private val context: Context,
    private val onCommand: (VoiceCommand) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val audioManager = context.applicationContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    private var duckFocusRequest: AudioFocusRequest? = null
    private val isSpeaking = AtomicBoolean(false)
    private val isListeningRequested = AtomicBoolean(false)

    private var tts: TextToSpeech? = null
    private var ttsReady: Boolean = false
    private var recognizer: SpeechRecognizer? = null

    private var lastCueTimestampMs: Long = 0L
    private var lastCommandTimestampMs: Long = 0L

    private val cueCooldownMs = 2_400L
    private val commandDebounceMs = 1_500L
    private val feedbackTailGuardMs = 350L

    fun initialize() {
        if (tts != null) return
        tts = TextToSpeech(context.applicationContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts?.language = Locale.US
                tts?.setSpeechRate(1.05f)
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {
                        isSpeaking.set(true)
                        pauseRecognizerDuringSpeech()
                    }

                    override fun onDone(utteranceId: String?) {
                        onSpeechFinished()
                    }

                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        onSpeechFinished()
                    }
                })
                ttsReady = true
            }
        }
    }

    fun speakCue(message: String, force: Boolean = false) {
        val now = System.currentTimeMillis()
        if (!force && now - lastCueTimestampMs < cueCooldownMs) return
        if (!ttsReady) return

        val concise = if (force) message.trim() else message.trim().split(Regex("\\s+")).take(4).joinToString(" ")
        lastCueTimestampMs = now
        isSpeaking.set(true)
        requestAudioDucking()
        pauseRecognizerDuringSpeech()

        val utteranceId = "cue-${UUID.randomUUID()}"
        tts?.speak(concise, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
    }

    fun startHandsFreeListening() {
        isListeningRequested.set(true)
        if (!SpeechRecognizer.isRecognitionAvailable(context)) return
        mainHandler.post {
            if (recognizer == null) {
                recognizer = SpeechRecognizer.createSpeechRecognizer(context.applicationContext).apply {
                    setRecognitionListener(buildRecognitionListener())
                }
            }
            if (!isSpeaking.get()) {
                launchRecognitionIntent()
            }
        }
    }

    fun stopHandsFreeListening() {
        isListeningRequested.set(false)
        mainHandler.post {
            runCatching { recognizer?.stopListening() }.getOrNull()
            runCatching { recognizer?.cancel() }.getOrNull()
        }
    }

    private fun pauseRecognizerDuringSpeech() {
        mainHandler.post {
            runCatching { recognizer?.cancel() }.getOrNull()
        }
    }

    private fun onSpeechFinished() {
        mainHandler.postDelayed({
            isSpeaking.set(false)
            abandonAudioDucking()
            if (isListeningRequested.get()) {
                launchRecognitionIntent()
            }
        }, feedbackTailGuardMs)
    }

    private fun requestAudioDucking() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANT)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                .setAcceptsDelayedFocusGain(false)
                .setOnAudioFocusChangeListener { }
                .build()
            duckFocusRequest = req
            runCatching { am.requestAudioFocus(req) }
        } else {
            @Suppress("DEPRECATION")
            runCatching {
                am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            }
        }
    }

    private fun abandonAudioDucking() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            duckFocusRequest?.let { runCatching { am.abandonAudioFocusRequest(it) } }
            duckFocusRequest = null
        } else {
            @Suppress("DEPRECATION")
            runCatching { am.abandonAudioFocus(null) }
        }
    }

    private fun launchRecognitionIntent() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
        }
        runCatching { recognizer?.startListening(intent) }.getOrNull()
    }

    private fun buildRecognitionListener() = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) = Unit
        override fun onBeginningOfSpeech() = Unit
        override fun onRmsChanged(rmsdB: Float) = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit
        override fun onPartialResults(partialResults: Bundle?) = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit

        override fun onError(error: Int) {
            if (isListeningRequested.get() && !isSpeaking.get()) {
                mainHandler.postDelayed({ launchRecognitionIntent() }, 500L)
            }
        }

        override fun onResults(results: Bundle?) {
            if (isSpeaking.get()) return // Suppress acoustic feedback loops

            val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty()
            val normalized = matches.joinToString(" ").lowercase(Locale.US)
            val command = parseCommand(normalized)

            val now = System.currentTimeMillis()
            if (command != null && now - lastCommandTimestampMs >= commandDebounceMs) {
                lastCommandTimestampMs = now
                onCommand(command)
            }

            if (isListeningRequested.get() && !isSpeaking.get()) {
                mainHandler.postDelayed({ launchRecognitionIntent() }, 250L)
            }
        }
    }

    private fun parseCommand(transcript: String): VoiceCommand? = when {
        "next set" in transcript -> VoiceCommand.NEXT_SET
        "pause" in transcript -> VoiceCommand.PAUSE
        "stop" in transcript -> VoiceCommand.STOP
        "resume" in transcript || "start" in transcript -> VoiceCommand.RESUME
        else -> null
    }

    fun release() {
        isListeningRequested.set(false)
        abandonAudioDucking()
        mainHandler.removeCallbacksAndMessages(null)
        runCatching { recognizer?.destroy() }.getOrNull()
        recognizer = null
        runCatching { tts?.stop() }.getOrNull()
        runCatching { tts?.shutdown() }.getOrNull()
        tts = null
        ttsReady = false
    }
}
