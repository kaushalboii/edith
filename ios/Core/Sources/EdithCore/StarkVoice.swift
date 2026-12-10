import Foundation

public enum VoiceStyle: String, CaseIterable, Codable, Identifiable, Sendable {
    case starkTactical = "stark"
    case concise = "concise"

    public var id: String { rawValue }
    public var label: String {
        switch self {
        case .starkTactical: return "Stark Tactical (Boss)"
        case .concise: return "Concise Standard"
        }
    }
}

public enum StarkVoice {
    public static func formatMusicResult(
        intent: MusicIntent,
        trackTitle: String,
        artist: String,
        volumePercent: Int,
        target: DeviceTarget,
        style: VoiceStyle
    ) -> String {
        let prefix = target == .local ? "" : "Via Stark Link on \(target.displayName): "
        switch style {
        case .concise:
            let base: String = switch intent {
            case .pause: "Paused the song."
            case .play: "Resuming playback."
            case .next: trackTitle != "Nothing playing" ? "Skipped to \(trackTitle)." : "Skipped to the next track."
            case .previous: "Playing the previous track."
            case .nowPlaying: trackTitle == "Nothing playing" ? "No song metadata is active right now." : "Currently playing \(trackTitle) by \(artist)."
            case .volumeUp: "Volume raised to \(volumePercent) percent."
            case .volumeDown: "Volume lowered to \(volumePercent) percent."
            case .volumeSet(let p): "Volume set to \(min(100, max(0, p))) percent."
            case .mute: "Audio muted."
            }
            return prefix + base
        case .starkTactical:
            let base: String = switch intent {
            case .pause: "Audio suspended, Boss. Standing by."
            case .play: "Acoustics online. Resuming playback."
            case .next: trackTitle != "Nothing playing" && trackTitle != "Audio playing"
                ? "Advancing track to \(trackTitle)."
                : "Advancing to the next track, Boss."
            case .previous: "Rewinding to the previous track."
            case .nowPlaying: trackTitle == "Nothing playing"
                ? "Acoustics idle. No active track detected."
                : "Active track: \(trackTitle) by \(artist), output at \(volumePercent) percent."
            case .volumeUp: "Output gain boosted to \(volumePercent) percent."
            case .volumeDown: "Output gain attenuated to \(volumePercent) percent."
            case .volumeSet(let p): "Output gain calibrated to \(min(100, max(0, p))) percent."
            case .mute: "Acoustics silenced. Gain at zero."
            }
            return prefix + base
        }
    }

    public static func diagnosticsReport(
        ownerName: String,
        capabilities: CapabilitySet,
        peersCount: Int,
        style: VoiceStyle
    ) -> String {
        let music = capabilities[.musicControl] ? "online" : "offline"
        let link = capabilities[.crossDeviceLink] ? "armed (\(peersCount) linked)" : "offline"
        let shield = capabilities[.ownerLock] ? "active" : "bypassed"
        if style == .concise {
            return "Music \(music), EDITH Link \(link), Owner Lock \(shield)."
        }
        return "All systems nominal for \(ownerName). Acoustics \(music), Stark Link \(link), Biometric Shield \(shield)."
    }
}
