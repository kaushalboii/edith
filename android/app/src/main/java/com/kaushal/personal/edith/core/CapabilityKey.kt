package com.kaushal.personal.edith.core

enum class CapabilityPhase(val label: String) {
    ACTIVE_NOW("Active Now"),
    MODULAR_NEXT("Next Phase")
}

enum class CapabilityKey(
    val key: String,
    val title: String,
    val subtitle: String,
    val phase: CapabilityPhase,
    val defaultEnabled: Boolean
) {
    VOICE_LISTENER(
        key = "voiceListener",
        title = "Voice Listener",
        subtitle = "Listen through phone or Bluetooth headset mic for commands.",
        phase = CapabilityPhase.ACTIVE_NOW,
        defaultEnabled = true
    ),
    SPOKEN_NARRATION(
        key = "spokenNarration",
        title = "Spoken Narration",
        subtitle = "EDITH speaks aloud every action she performs.",
        phase = CapabilityPhase.ACTIVE_NOW,
        defaultEnabled = true
    ),
    MUSIC_CONTROL(
        key = "musicControl",
        title = "Music Control",
        subtitle = "Play, pause, skip, previous, volume, and what's playing across apps.",
        phase = CapabilityPhase.ACTIVE_NOW,
        defaultEnabled = true
    ),
    OWNER_LOCK(
        key = "ownerLock",
        title = "Owner Biometric & PIN Lock",
        subtitle = "Require fingerprint/face or personal PIN to activate.",
        phase = CapabilityPhase.ACTIVE_NOW,
        defaultEnabled = true
    ),
    WAKE_PHRASE_GATE(
        key = "wakePhraseGate",
        title = "Personal Wake-Phrase Gate",
        subtitle = "Only act when your personal wake phrase is spoken.",
        phase = CapabilityPhase.ACTIVE_NOW,
        defaultEnabled = true
    ),
    CROSS_DEVICE_LINK(
        key = "crossDeviceLink",
        title = "Cross-Device EDITH Link",
        subtitle = "Sync & control music between your Android and iPhone.",
        phase = CapabilityPhase.ACTIVE_NOW,
        defaultEnabled = true
    ),
    AIRPODS_HEAD_GESTURES(
        key = "airpodsHeadGestures",
        title = "Head Gestures Bridge",
        subtitle = "Receive nod/shake confirmations paired via EDITH Link.",
        phase = CapabilityPhase.ACTIVE_NOW,
        defaultEnabled = true
    ),
    HYBRID_AI_FALLBACK(
        key = "hybridAIFallback",
        title = "Hybrid AI Fallback",
        subtitle = "Use your Gemini, Claude, or OpenAI API key for freeform speech.",
        phase = CapabilityPhase.ACTIVE_NOW,
        defaultEnabled = false
    ),
    SYSTEM_CONTROLS(
        key = "systemControls",
        title = "System Controls",
        subtitle = "Brightness, Wi-Fi, Bluetooth, and app launching (Phase 2).",
        phase = CapabilityPhase.MODULAR_NEXT,
        defaultEnabled = false
    ),
    CALLS_AND_MESSAGES(
        key = "callsAndMessages",
        title = "Calls & Messages",
        subtitle = "Voice calls, SMS, and messaging replies (Phase 2).",
        phase = CapabilityPhase.MODULAR_NEXT,
        defaultEnabled = false
    ),
    CALENDAR_AND_REMINDERS(
        key = "calendarAndReminders",
        title = "Calendar & Reminders",
        subtitle = "Read schedule, add events, and save reminders (Phase 2).",
        phase = CapabilityPhase.MODULAR_NEXT,
        defaultEnabled = false
    );
}

data class CapabilitySet(
    val states: Map<CapabilityKey, Boolean> = CapabilityKey.entries.associateWith { it.defaultEnabled }
) {
    operator fun get(key: CapabilityKey): Boolean = states[key] ?: key.defaultEnabled

    fun withToggle(key: CapabilityKey, enabled: Boolean): CapabilitySet =
        copy(states = states + (key to enabled))
}
