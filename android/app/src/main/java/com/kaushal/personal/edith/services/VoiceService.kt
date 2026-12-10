package com.kaushal.personal.edith.services

import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.Locale
import java.util.UUID

class VoiceService(
    private val context: Context,
    private val onUtterance: (String) -> Unit,
    private val onProblem: (String) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    private val _isListening = MutableStateFlow(false)
    val isListening: StateFlow<Boolean> = _isListening.asStateFlow()

    private val _partialText = MutableStateFlow("")
    val partialText: StateFlow<String> = _partialText.asStateFlow()

    @Volatile
    private var suppressed = false
    private var shouldRun = false

    init {
        tts = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts?.language = Locale.US
                selectEdithGlassesVoice()
                ttsReady = true
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {
                        suppressed = true
                    }

                    override fun onDone(utteranceId: String?) {
                        mainHandler.postDelayed({
                            suppressed = false
                            if (shouldRun) startRecognitionCycle()
                        }, 250)
                    }

                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        suppressed = false
                    }
                })
            }
        }
    }

    fun start() {
        mainHandler.post {
            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                onProblem("Speech recognition service unavailable on this device.")
                return@post
            }
            shouldRun = true
            _isListening.value = true
            startRecognitionCycle()
        }
    }

    fun stop() {
        mainHandler.post {
            shouldRun = false
            _isListening.value = false
            _partialText.value = ""
            recognizer?.destroy()
            recognizer = null
        }
    }

    fun speak(text: String, rate: Float = 1.05f) {
        if (!ttsReady || text.isBlank()) return
        suppressed = true
        try {
            ToneGenerator(AudioManager.STREAM_MUSIC, 35).startTone(ToneGenerator.TONE_PROP_BEEP, 55)
        } catch (_: Exception) {}
        tts?.setPitch(1.04f)
        tts?.setSpeechRate(rate.coerceIn(0.6f, 1.5f))
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, UUID.randomUUID().toString())
    }

    private fun selectEdithGlassesVoice() {
        val voices = tts?.voices ?: return
        val preferred = voices.firstOrNull { v ->
            v.locale.language == "en" &&
                (v.name.contains("sfg", ignoreCase = true) ||
                    v.name.contains("tpf", ignoreCase = true) ||
                    v.name.contains("iol", ignoreCase = true) ||
                    v.name.contains("female", ignoreCase = true))
        } ?: voices.firstOrNull { v ->
            v.locale == Locale.US && !v.isNetworkConnectionRequired
        }
        if (preferred != null) {
            tts?.voice = preferred
        }
    }

    fun shutdown() {
        stop()
        tts?.stop()
        tts?.shutdown()
    }

    private fun startRecognitionCycle() {
        if (!shouldRun || suppressed) return
        recognizer?.destroy()
        val rec = SpeechRecognizer.createSpeechRecognizer(context)
        recognizer = rec
        rec.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(eventType: Int, params: Bundle?) {}

            override fun onPartialResults(partialResults: Bundle?) {
                if (suppressed) return
                val text = partialResults
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull() ?: ""
                _partialText.value = text
            }

            override fun onResults(results: Bundle?) {
                _partialText.value = ""
                val text = results
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                    ?.trim()
                if (!suppressed && !text.isNullOrEmpty()) {
                    onUtterance(text)
                }
                scheduleRestart(220)
            }

            override fun onError(error: Int) {
                _partialText.value = ""
                scheduleRestart(450)
            }
        })

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
        }
        rec.startListening(intent)
    }

    private fun scheduleRestart(delayMs: Long) {
        if (!shouldRun) return
        mainHandler.postDelayed({
            if (shouldRun && !suppressed) startRecognitionCycle()
        }, delayMs)
    }
}
