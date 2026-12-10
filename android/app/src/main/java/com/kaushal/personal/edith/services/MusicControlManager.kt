package com.kaushal.personal.edith.services

import android.content.Context
import android.media.AudioManager
import android.os.SystemClock
import android.view.KeyEvent
import com.kaushal.personal.edith.core.MusicIntent
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlin.math.roundToInt

data class NowPlayingSnapshot(
    val isPlaying: Boolean = false,
    val title: String = "Nothing playing",
    val artist: String = "System Media",
    val appName: String = "Media",
    val volumePercent: Int = 50
)

class MusicControlManager(private val context: Context) {
    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    private val _snapshot = MutableStateFlow(NowPlayingSnapshot())
    val snapshot: StateFlow<NowPlayingSnapshot> = _snapshot.asStateFlow()

    init {
        refreshSnapshot()
    }

    fun refreshSnapshot() {
        val controller = EdithNotificationListenerService.primaryController(context)
        val (metaPlaying, title, artist) = EdithNotificationListenerService.describe(controller)
        val isPlaying = if (controller != null) metaPlaying else audioManager.isMusicActive
        val vol = currentVolumePercent()
        _snapshot.value = NowPlayingSnapshot(
            isPlaying = isPlaying,
            title = if (controller == null && isPlaying) "Audio playing" else title,
            artist = if (controller == null) "Active audio app" else artist,
            appName = controller?.packageName ?: "System Media",
            volumePercent = vol
        )
    }

    fun execute(intent: MusicIntent): String {
        val controller = EdithNotificationListenerService.primaryController(context)
        return when (intent) {
            MusicIntent.Pause -> {
                if (controller != null) {
                    controller.transportControls.pause()
                } else {
                    dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_PAUSE)
                }
                refreshSnapshot()
                _snapshot.value = _snapshot.value.copy(isPlaying = false)
                "Paused the song."
            }
            MusicIntent.Play -> {
                if (controller != null) {
                    controller.transportControls.play()
                } else {
                    dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_PLAY)
                }
                refreshSnapshot()
                _snapshot.value = _snapshot.value.copy(isPlaying = true)
                "Resuming playback."
            }
            MusicIntent.Next -> {
                if (controller != null) {
                    controller.transportControls.skipToNext()
                } else {
                    dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_NEXT)
                }
                refreshSnapshot()
                val title = _snapshot.value.title
                if (title != "Nothing playing" && title != "Audio playing") {
                    "Skipped to $title."
                } else {
                    "Skipped to the next track."
                }
            }
            MusicIntent.Previous -> {
                if (controller != null) {
                    controller.transportControls.skipToPrevious()
                } else {
                    dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_PREVIOUS)
                }
                refreshSnapshot()
                "Playing the previous track."
            }
            MusicIntent.NowPlaying -> {
                refreshSnapshot()
                val s = _snapshot.value
                if (!s.isPlaying && s.title == "Nothing playing") {
                    "No song is playing right now."
                } else {
                    "Currently playing ${s.title} by ${s.artist}."
                }
            }
            MusicIntent.VolumeUp -> {
                val target = (currentVolumePercent() + 15).coerceAtMost(100)
                setVolumePercent(target)
                "Volume raised to $target percent."
            }
            MusicIntent.VolumeDown -> {
                val target = (currentVolumePercent() - 15).coerceAtLeast(0)
                setVolumePercent(target)
                "Volume lowered to $target percent."
            }
            is MusicIntent.VolumeSet -> {
                val target = intent.percent.coerceIn(0, 100)
                setVolumePercent(target)
                "Volume set to $target percent."
            }
            MusicIntent.Mute -> {
                setVolumePercent(0)
                "Audio muted."
            }
        }
    }

    private fun dispatchMediaKey(keyCode: Int) {
        val now = SystemClock.uptimeMillis()
        audioManager.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
        audioManager.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
    }

    private fun currentVolumePercent(): Int {
        val current = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
        val max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        return ((current.toFloat() / max.toFloat()) * 100f).roundToInt()
    }

    private fun setVolumePercent(percent: Int) {
        val max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val index = ((percent / 100f) * max).roundToInt().coerceIn(0, max)
        audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, index, 0)
        refreshSnapshot()
    }
}
