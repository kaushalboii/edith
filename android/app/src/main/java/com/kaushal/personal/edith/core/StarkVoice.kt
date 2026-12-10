package com.kaushal.personal.edith.core

enum class VoiceStyle(val id: String, val label: String) {
    STARK_TACTICAL("stark", "Stark Tactical (Boss)"),
    CONCISE("concise", "Concise Standard");

    companion object {
        fun fromId(id: String?): VoiceStyle =
            entries.firstOrNull { it.id == id } ?: STARK_TACTICAL
    }
}

object StarkVoice {
    fun formatMusicResult(
        intent: MusicIntent,
        trackTitle: String,
        artist: String,
        volumePercent: Int,
        target: DeviceTarget,
        style: VoiceStyle
    ): String {
        val prefix = if (target == DeviceTarget.LOCAL) "" else "Via Stark Link on ${target.displayName}: "
        return when (style) {
            VoiceStyle.CONCISE -> prefix + when (intent) {
                MusicIntent.Pause -> "Paused the song."
                MusicIntent.Play -> "Resuming playback."
                MusicIntent.Next -> if (trackTitle != "Nothing playing" && trackTitle != "Audio playing") "Skipped to $trackTitle." else "Skipped to the next track."
                MusicIntent.Previous -> "Playing the previous track."
                MusicIntent.NowPlaying -> if (trackTitle == "Nothing playing") "No song is playing right now." else "Currently playing $trackTitle by $artist."
                MusicIntent.VolumeUp -> "Volume raised to $volumePercent percent."
                MusicIntent.VolumeDown -> "Volume lowered to $volumePercent percent."
                is MusicIntent.VolumeSet -> "Volume set to ${intent.percent.coerceIn(0, 100)} percent."
                MusicIntent.Mute -> "Audio muted."
            }
            VoiceStyle.STARK_TACTICAL -> prefix + when (intent) {
                MusicIntent.Pause -> "Audio suspended, Boss. Standing by."
                MusicIntent.Play -> "Acoustics online. Resuming playback."
                MusicIntent.Next -> if (trackTitle != "Nothing playing" && trackTitle != "Audio playing") "Advancing track to $trackTitle." else "Advancing to the next track, Boss."
                MusicIntent.Previous -> "Rewinding to the previous track."
                MusicIntent.NowPlaying -> if (trackTitle == "Nothing playing") "Acoustics idle. No active track detected." else "Active track: $trackTitle by $artist, output at $volumePercent percent."
                MusicIntent.VolumeUp -> "Output gain boosted to $volumePercent percent."
                MusicIntent.VolumeDown -> "Output gain attenuated to $volumePercent percent."
                is MusicIntent.VolumeSet -> "Output gain calibrated to ${intent.percent.coerceIn(0, 100)} percent."
                MusicIntent.Mute -> "Acoustics silenced. Gain at zero."
            }
        }
    }

    fun diagnosticsReport(
        ownerName: String,
        capabilities: CapabilitySet,
        peersCount: Int,
        style: VoiceStyle
    ): String {
        val music = if (capabilities[CapabilityKey.MUSIC_CONTROL]) "online" else "offline"
        val link = if (capabilities[CapabilityKey.CROSS_DEVICE_LINK]) "armed ($peersCount linked)" else "offline"
        val shield = if (capabilities[CapabilityKey.OWNER_LOCK]) "active" else "bypassed"
        return if (style == VoiceStyle.CONCISE) {
            "Music $music, EDITH Link $link, Owner Lock $shield."
        } else {
            "All systems nominal for $ownerName. Acoustics $music, Stark Link $link, Biometric Shield $shield."
        }
    }
}
