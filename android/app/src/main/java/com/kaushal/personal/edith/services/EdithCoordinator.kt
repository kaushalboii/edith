package com.kaushal.personal.edith.services

import android.content.Context
import com.kaushal.personal.edith.core.CapabilityKey
import com.kaushal.personal.edith.core.CapabilitySet
import com.kaushal.personal.edith.core.CommandRouter
import com.kaushal.personal.edith.core.DeviceTarget
import com.kaushal.personal.edith.core.MusicIntent
import com.kaushal.personal.edith.core.RoutedCommand
import com.kaushal.personal.edith.core.StarkVoice
import com.kaushal.personal.edith.core.VoiceStyle
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import org.json.JSONObject

data class ActivityLogItem(
    val id: Long = System.nanoTime(),
    val kind: String,
    val text: String
)

class EdithCoordinator(context: Context) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    val settings = PersonalSettings(context)
    val auth = OwnerAuthManager(settings)
    val music = MusicControlManager(context)

    private val _capabilities = MutableStateFlow(settings.loadCapabilities())
    val capabilities: StateFlow<CapabilitySet> = _capabilities.asStateFlow()

    private val _isActive = MutableStateFlow(false)
    val isActive: StateFlow<Boolean> = _isActive.asStateFlow()

    private val _isSleeping = MutableStateFlow(false)
    val isSleeping: StateFlow<Boolean> = _isSleeping.asStateFlow()

    private val _lastReply = MutableStateFlow("Ready for your command.")
    val lastReply: StateFlow<String> = _lastReply.asStateFlow()

    private val _activity = MutableStateFlow<List<ActivityLogItem>>(emptyList())
    val activity: StateFlow<List<ActivityLogItem>> = _activity.asStateFlow()

    private var followUpUntilMs = 0L

    val voice = VoiceService(
        context = context,
        onUtterance = { text -> scope.launch { handleUtterance(text) } },
        onProblem = { msg -> append("error", msg) }
    )

    val link: EdithLinkServer = EdithLinkServer(
        context = context,
        settings = settings,
        scope = scope,
        statusProvider = {
            music.refreshSnapshot()
            val snap = music.snapshot.value
            JSONObject()
                .put("protocolVersion", "edith-link/v1")
                .put("deviceName", settings.deviceName)
                .put("platform", "android")
                .put("locked", isEffectivelyLocked())
                .put("musicControlEnabled", _capabilities.value[CapabilityKey.MUSIC_CONTROL])
                .put(
                    "playback",
                    JSONObject()
                        .put("isPlaying", snap.isPlaying)
                        .put("title", snap.title)
                        .put("artist", snap.artist)
                        .put("appName", snap.appName)
                        .put("volumePercent", snap.volumePercent)
                )
        },
        onRemoteCommand = { action, arg -> executeRemoteLinkAction(action, arg) }
    )

    fun isEffectivelyLocked(): Boolean =
        _capabilities.value[CapabilityKey.OWNER_LOCK] && !auth.isUnlocked.value

    fun setCapability(key: CapabilityKey, enabled: Boolean) {
        settings.saveCapability(key, enabled)
        _capabilities.value = _capabilities.value.withToggle(key, enabled)
    }

    fun toggleListening() {
        if (_isActive.value) stopEdith() else startEdith()
    }

    fun startEdith() {
        if (isEffectivelyLocked()) {
            append("security", "Blocked start: unlock with biometrics or PIN first.")
            return
        }
        if (!_capabilities.value[CapabilityKey.VOICE_LISTENER]) {
            say("Voice listener is turned off in your EDITH toggles.")
            return
        }
        voice.start()
        if (_capabilities.value[CapabilityKey.CROSS_DEVICE_LINK]) {
            link.start()
        }
        _isActive.value = true
        _isSleeping.value = false
        say("EDITH activated for ${settings.ownerName}. Listening for music commands.")
    }

    fun stopEdith() {
        voice.stop()
        _isActive.value = false
        append("security", "EDITH listening stopped.")
    }

    fun submitManualCommand(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        scope.launch { handleUtterance(clean, bypassWakeWord = true) }
    }

    suspend fun handleUtterance(text: String, bypassWakeWord: Boolean = false) {
        append("heard", text)
        val caps = _capabilities.value

        if (_isSleeping.value) {
            val wake = CommandRouter.route(
                text = text,
                capabilities = caps,
                personalWakePhrase = settings.personalWakePhrase,
                isLocked = isEffectivelyLocked()
            )
            if (wake is RoutedCommand.WakeEdith) {
                _isSleeping.value = false
                say("I'm back, ${settings.ownerName}.")
            }
            return
        }

        val effectiveCaps = if (bypassWakeWord) {
            caps.withToggle(CapabilityKey.WAKE_PHRASE_GATE, false)
        } else {
            caps
        }

        val inFollowUp = System.currentTimeMillis() < followUpUntilMs
        val routed = CommandRouter.route(
            text = text,
            capabilities = effectiveCaps,
            personalWakePhrase = settings.personalWakePhrase,
            inFollowUpWindow = inFollowUp,
            isLocked = isEffectivelyLocked()
        ) ?: return

        followUpUntilMs = System.currentTimeMillis() + 18_000L

        when (routed) {
            RoutedCommand.WakeAcknowledge -> {
                val reply = if (settings.voiceStyle == VoiceStyle.STARK_TACTICAL) {
                    "Yes, ${settings.ownerName}? I'm listening."
                } else {
                    "Yes, ${settings.ownerName}?"
                }
                say(reply)
            }
            RoutedCommand.LockEdith -> {
                stopEdith()
                auth.lockNow()
                say("E.D.I.T.H. biometric lock engaged. Standing by for ${settings.ownerName}.")
            }
            RoutedCommand.Diagnostics -> {
                val report = StarkVoice.diagnosticsReport(
                    ownerName = settings.ownerName,
                    capabilities = caps,
                    peersCount = link.peers.value.size,
                    style = settings.voiceStyle
                )
                append("acted", report)
                say(report)
            }
            RoutedCommand.SleepEdith -> {
                _isSleeping.value = true
                say("Powering down voice loop, Boss. Say EDITH wake up when ready.")
            }
            RoutedCommand.WakeEdith -> {
                _isSleeping.value = false
                say("Systems online, ${settings.ownerName}.")
            }
            is RoutedCommand.Blocked -> {
                append("security", routed.reason)
                say(routed.reason)
            }
            is RoutedCommand.Music -> executeMusic(routed.intent, routed.target)
            is RoutedCommand.AiFallback -> {
                val answer = HybridBrainClient.respond(routed.query, settings)
                say(answer)
            }
        }
    }

    private suspend fun executeMusic(intent: MusicIntent, target: DeviceTarget) {
        if (target == DeviceTarget.IPHONE) {
            val arg = if (intent is MusicIntent.VolumeSet) "${intent.percent}" else ""
            val res = link.sendCommand(intent.protocolAction, arg)
            append("link", "iPhone -> ${res.message}")
            say(res.message)
            return
        }
        val msg = music.execute(intent, settings.voiceStyle)
        append("acted", msg)
        say(msg)
    }

    private fun executeRemoteLinkAction(action: String, argument: String): LinkActionResult {
        if (isEffectivelyLocked() && !settings.allowRemoteWhileLocked) {
            return LinkActionResult(false, "Android EDITH is owner-locked.")
        }
        if (!_capabilities.value[CapabilityKey.CROSS_DEVICE_LINK]) {
            return LinkActionResult(false, "EDITH Link is disabled on Android.")
        }
        if (action == "security.lock") {
            stopEdith()
            auth.lockNow()
            return LinkActionResult(true, "Locked Android EDITH.")
        }
        if (!_capabilities.value[CapabilityKey.MUSIC_CONTROL]) {
            return LinkActionResult(false, "Music control is disabled on Android.")
        }

        val intent: MusicIntent = when (action) {
            "music.pause" -> MusicIntent.Pause
            "music.play" -> MusicIntent.Play
            "music.next" -> MusicIntent.Next
            "music.previous" -> MusicIntent.Previous
            "music.nowPlaying" -> MusicIntent.NowPlaying
            "music.volumeUp" -> MusicIntent.VolumeUp
            "music.volumeDown" -> MusicIntent.VolumeDown
            "music.mute" -> MusicIntent.Mute
            "music.volumeSet" -> {
                val pct = argument.toIntOrNull()
                    ?: return LinkActionResult(false, "Invalid volume percent.")
                MusicIntent.VolumeSet(pct)
            }
            else -> return LinkActionResult(false, "Unsupported remote action: $action")
        }

        val msg = music.execute(intent, settings.voiceStyle)
        append("link", "From iPhone -> $msg")
        if (_capabilities.value[CapabilityKey.SPOKEN_NARRATION]) {
            voice.speak(msg, settings.speechRate)
        }
        return LinkActionResult(true, msg)
    }

    fun say(text: String) {
        _lastReply.value = text
        append("spoken", text)
        if (_capabilities.value[CapabilityKey.SPOKEN_NARRATION]) {
            voice.speak(text, settings.speechRate)
        }
    }

    private fun append(kind: String, text: String) {
        _activity.value = (listOf(ActivityLogItem(kind = kind, text = text)) + _activity.value).take(60)
    }
}
