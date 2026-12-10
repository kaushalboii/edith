package com.kaushal.personal.edith.core

enum class DeviceTarget(val displayName: String) {
    LOCAL("this phone"),
    ANDROID("your Android"),
    IPHONE("your iPhone")
}

sealed class MusicIntent(val protocolAction: String) {
    data object Pause : MusicIntent("music.pause")
    data object Play : MusicIntent("music.play")
    data object Next : MusicIntent("music.next")
    data object Previous : MusicIntent("music.previous")
    data object NowPlaying : MusicIntent("music.nowPlaying")
    data object VolumeUp : MusicIntent("music.volumeUp")
    data object VolumeDown : MusicIntent("music.volumeDown")
    data class VolumeSet(val percent: Int) : MusicIntent("music.volumeSet")
    data object Mute : MusicIntent("music.mute")
}

sealed class RoutedCommand {
    data object WakeAcknowledge : RoutedCommand()
    data class Music(val intent: MusicIntent, val target: DeviceTarget) : RoutedCommand()
    data object Diagnostics : RoutedCommand()
    data object LockEdith : RoutedCommand()
    data object SleepEdith : RoutedCommand()
    data object WakeEdith : RoutedCommand()
    data class Blocked(val reason: String) : RoutedCommand()
    data class AiFallback(val query: String) : RoutedCommand()
}

sealed class UtteranceExtraction {
    data object WakeWordOnly : UtteranceExtraction()
    data class Command(val words: List<String>) : UtteranceExtraction()
}

object CommandRouter {
    private val defaultWakeAliases = setOf(
        "edith", "edit", "editha", "eddie", "edie", "adith", "adit", "idith", "edeth"
    )
    private val greetings = setOf("hey", "hi", "ok", "okay", "yo")

    fun tokenise(text: String): List<String> =
        text.lowercase()
            .split(Regex("[^a-z0-9]+"))
            .filter { it.isNotEmpty() }

    fun extractUtteranceResult(
        text: String,
        personalWakePhrase: String,
        requireWakeWord: Boolean,
        inFollowUpWindow: Boolean = false
    ): UtteranceExtraction? {
        val words = tokenise(text)
        if (words.isEmpty()) return null

        val customTokens = tokenise(personalWakePhrase)
        val aliases = defaultWakeAliases + customTokens

        val idx = if (words.first() in greetings) 1 else 0

        if (customTokens.isNotEmpty() && idx + customTokens.size <= words.size) {
            val slice = words.subList(idx, idx + customTokens.size)
            if (slice == customTokens) {
                val tail = words.subList(idx + customTokens.size, words.size)
                return if (tail.isEmpty()) UtteranceExtraction.WakeWordOnly else UtteranceExtraction.Command(tail)
            }
        }

        if (idx < words.size && words[idx] in aliases) {
            val tail = words.subList(idx + 1, words.size)
            return if (tail.isEmpty()) UtteranceExtraction.WakeWordOnly else UtteranceExtraction.Command(tail)
        }

        if (requireWakeWord && !inFollowUpWindow) return null
        return UtteranceExtraction.Command(words)
    }

    fun extractUtterance(
        text: String,
        personalWakePhrase: String,
        requireWakeWord: Boolean,
        inFollowUpWindow: Boolean = false
    ): List<String>? =
        (extractUtteranceResult(text, personalWakePhrase, requireWakeWord, inFollowUpWindow) as? UtteranceExtraction.Command)?.words

    fun route(
        text: String,
        capabilities: CapabilitySet,
        personalWakePhrase: String = "edith",
        inFollowUpWindow: Boolean = false,
        isLocked: Boolean = false
    ): RoutedCommand? {
        if (isLocked) {
            return RoutedCommand.Blocked(
                "EDITH is locked for personal use. Unlock with biometrics or your PIN first."
            )
        }

        val extracted = extractUtteranceResult(
            text = text,
            personalWakePhrase = personalWakePhrase,
            requireWakeWord = capabilities[CapabilityKey.WAKE_PHRASE_GATE],
            inFollowUpWindow = inFollowUpWindow
        ) ?: return null

        val words = when (extracted) {
            UtteranceExtraction.WakeWordOnly -> return RoutedCommand.WakeAcknowledge
            is UtteranceExtraction.Command -> extracted.words
        }

        val joined = words.joinToString(" ")

        if (matchesAny(joined, listOf("lock yourself", "lock edith", "lock now", "personal lock", "omega lock", "protocol zero"))) {
            return RoutedCommand.LockEdith
        }
        if (matchesAny(joined, listOf("diagnostics", "status report", "system check", "suit status"))) {
            return RoutedCommand.Diagnostics
        }
        if (matchesAny(joined, listOf("go to sleep", "sleep mode", "stop listening", "go off"))) {
            return RoutedCommand.SleepEdith
        }
        if (matchesAny(joined, listOf("wake up", "start listening", "i am back", "im back"))) {
            return RoutedCommand.WakeEdith
        }

        val target = when {
            joined.contains("iphone") || joined.contains("ios") -> DeviceTarget.IPHONE
            joined.contains("android") -> DeviceTarget.LOCAL
            joined.contains("other phone") -> DeviceTarget.IPHONE
            else -> DeviceTarget.LOCAL
        }

        parseMusicIntent(words, joined)?.let { intent ->
            if (!capabilities[CapabilityKey.MUSIC_CONTROL]) {
                return RoutedCommand.Blocked("Music control is turned off in your EDITH toggles.")
            }
            if (target != DeviceTarget.LOCAL && !capabilities[CapabilityKey.CROSS_DEVICE_LINK]) {
                return RoutedCommand.Blocked("Cross-device EDITH Link is turned off in your EDITH toggles.")
            }
            return RoutedCommand.Music(intent, target)
        }

        if (matchesAny(joined, listOf("wifi", "wi fi", "bluetooth", "brightness", "flashlight", "open "))) {
            if (!capabilities[CapabilityKey.SYSTEM_CONTROLS]) {
                return RoutedCommand.Blocked("System controls are toggled off right now. We're in Music-first mode.")
            }
        }
        if (matchesAny(joined, listOf("call ", "text ", "message ", "whatsapp"))) {
            if (!capabilities[CapabilityKey.CALLS_AND_MESSAGES]) {
                return RoutedCommand.Blocked("Calls and messages are toggled off right now.")
            }
        }
        if (matchesAny(joined, listOf("calendar", "meeting", "schedule", "remind me", "reminder"))) {
            if (!capabilities[CapabilityKey.CALENDAR_AND_REMINDERS]) {
                return RoutedCommand.Blocked("Calendar and reminders are toggled off right now.")
            }
        }

        if (capabilities[CapabilityKey.HYBRID_AI_FALLBACK]) {
            return RoutedCommand.AiFallback(joined)
        }
        return RoutedCommand.Blocked(
            "Right now EDITH is in Music-first mode. Try pause, play, next song, previous song, volume, or what's playing."
        )
    }

    private fun parseMusicIntent(words: List<String>, joined: String): MusicIntent? {
        if (matchesAny(
                joined,
                listOf("pause", "stop the song", "stop music", "stop playing", "hold the music", "pause music", "pause the song", "kill the music", "cut the audio", "kill music")
            )
        ) return MusicIntent.Pause

        if (matchesAny(
                joined,
                listOf("what is playing", "whats playing", "what song is this", "which song", "current song", "now playing")
            )
        ) return MusicIntent.NowPlaying

        if (matchesAny(
                joined,
                listOf("next song", "next track", "skip", "skip song", "skip this", "change the song")
            )
        ) return MusicIntent.Next

        if (matchesAny(
                joined,
                listOf("previous song", "previous track", "last song", "go back", "replay song")
            )
        ) return MusicIntent.Previous

        if (matchesAny(joined, listOf("mute", "silence volume", "volume zero"))) {
            return MusicIntent.Mute
        }

        extractVolumePercent(words, joined)?.let { return MusicIntent.VolumeSet(it) }

        if (matchesAny(joined, listOf("volume up", "louder", "turn it up", "increase volume", "raise volume", "boost volume"))) {
            return MusicIntent.VolumeUp
        }
        if (matchesAny(joined, listOf("volume down", "quieter", "turn it down", "lower volume", "decrease volume", "drop volume"))) {
            return MusicIntent.VolumeDown
        }
        if (matchesAny(joined, listOf("play", "resume", "continue music", "unpause", "start music", "play song"))) {
            return MusicIntent.Play
        }
        return null
    }

    private fun extractVolumePercent(words: List<String>, joined: String): Int? {
        if (!joined.contains("volume") && !joined.contains("sound")) return null
        for (w in words) {
            val parsed = w.toIntOrNull()
            if (parsed != null && parsed in 0..100) return parsed
        }
        return null
    }

    private fun matchesAny(text: String, phrases: List<String>): Boolean =
        phrases.any { text.contains(it) }
}
