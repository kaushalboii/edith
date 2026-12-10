import Foundation

public enum DeviceTarget: Equatable, Sendable {
    case local
    case android
    case iphone

    public var displayName: String {
        switch self {
        case .local: return "this phone"
        case .android: return "your Android"
        case .iphone: return "your iPhone"
        }
    }
}

public enum MusicIntent: Equatable, Sendable {
    case pause
    case play
    case next
    case previous
    case nowPlaying
    case volumeUp
    case volumeDown
    case volumeSet(Int)
    case mute

    public var protocolAction: String {
        switch self {
        case .pause: return "music.pause"
        case .play: return "music.play"
        case .next: return "music.next"
        case .previous: return "music.previous"
        case .nowPlaying: return "music.nowPlaying"
        case .volumeUp: return "music.volumeUp"
        case .volumeDown: return "music.volumeDown"
        case .volumeSet: return "music.volumeSet"
        case .mute: return "music.mute"
        }
    }
}

public enum RoutedCommand: Equatable, Sendable {
    case wakeAcknowledge
    case music(MusicIntent, target: DeviceTarget)
    case diagnostics
    case lockEdith
    case sleepEdith
    case wakeEdith
    case blocked(reason: String)
    case aiFallback(query: String)
}

public enum UtteranceExtraction: Equatable, Sendable {
    case wakeWordOnly
    case command([String])
}

/// Instant, deterministic offline command router for music-first & personal security commands.
public enum CommandRouter {
    public static let defaultWakeAliases: Set<String> = [
        "edith", "edit", "editha", "eddie", "edie", "adith", "adit", "idith", "edeth"
    ]

    public static func tokenise(_ text: String) -> [String] {
        text.lowercased()
            .components(separatedBy: CharacterSet.alphanumerics.inverted)
            .filter { !$0.isEmpty }
    }

    /// Strips optional greeting + personal wake phrase when required, returning remaining words
    /// or `.wakeWordOnly` when the user only said "Hey EDITH".
    public static func extractUtteranceResult(
        from text: String,
        personalWakePhrase: String,
        requireWakeWord: Bool,
        inFollowUpWindow: Bool = false
    ) -> UtteranceExtraction? {
        let words = tokenise(text)
        guard !words.isEmpty else { return nil }

        let customTokens = tokenise(personalWakePhrase)
        let aliases = defaultWakeAliases.union(customTokens)

        var idx = 0
        if ["hey", "hi", "ok", "okay", "yo"].contains(words[0]) {
            idx = 1
        }

        // Check multi-word custom wake phrase first (e.g. "hey kaushal edith")
        if !customTokens.isEmpty, idx + customTokens.count <= words.count {
            let slice = Array(words[idx..<(idx + customTokens.count)])
            if slice == customTokens {
                let tail = Array(words[(idx + customTokens.count)...])
                return tail.isEmpty ? .wakeWordOnly : .command(tail)
            }
        }

        // Check single-word wake alias
        if idx < words.count, aliases.contains(words[idx]) {
            let tail = Array(words[(idx + 1)...])
            return tail.isEmpty ? .wakeWordOnly : .command(tail)
        }

        if requireWakeWord && !inFollowUpWindow {
            return nil
        }
        return .command(words)
    }

    public static func extractUtterance(
        from text: String,
        personalWakePhrase: String,
        requireWakeWord: Bool,
        inFollowUpWindow: Bool = false
    ) -> [String]? {
        guard case let .command(words) = extractUtteranceResult(
            from: text,
            personalWakePhrase: personalWakePhrase,
            requireWakeWord: requireWakeWord,
            inFollowUpWindow: inFollowUpWindow
        ) else {
            return nil
        }
        return words
    }

    public static func route(
        text: String,
        capabilities: CapabilitySet,
        personalWakePhrase: String = "edith",
        inFollowUpWindow: Bool = false,
        isLocked: Bool = false
    ) -> RoutedCommand? {
        if isLocked {
            return .blocked(reason: "EDITH is locked for personal use. Unlock with Face ID or your PIN first.")
        }

        let requireWake = capabilities[.wakePhraseGate]
        guard let extracted = extractUtteranceResult(
            from: text,
            personalWakePhrase: personalWakePhrase,
            requireWakeWord: requireWake,
            inFollowUpWindow: inFollowUpWindow
        ) else {
            return nil
        }

        let words: [String]
        switch extracted {
        case .wakeWordOnly:
            return .wakeAcknowledge
        case .command(let w):
            words = w
        }

        let joined = words.joined(separator: " ")

        // Security & Diagnostics
        if matchesAny(joined, phrases: ["lock yourself", "lock edith", "lock now", "personal lock", "omega lock", "protocol zero"]) {
            return .lockEdith
        }
        if matchesAny(joined, phrases: ["diagnostics", "status report", "system check", "suit status"]) {
            return .diagnostics
        }
        if matchesAny(joined, phrases: ["go to sleep", "sleep mode", "stop listening", "go off"]) {
            return .sleepEdith
        }
        if matchesAny(joined, phrases: ["wake up", "start listening", "i am back", "im back"]) {
            return .wakeEdith
        }

        // Target device detection
        let target: DeviceTarget
        if joined.contains("android") || joined.contains("other phone") {
            target = .android
        } else if joined.contains("iphone") {
            target = .iphone
        } else {
            target = .local
        }

        // Music intent parsing
        if let musicIntent = parseMusicIntent(words: words, joined: joined) {
            if !capabilities[.musicControl] {
                return .blocked(reason: "Music control is turned off in your EDITH toggles.")
            }
            if target != .local && !capabilities[.crossDeviceLink] {
                return .blocked(reason: "Cross-device EDITH Link is turned off in your EDITH toggles.")
            }
            return .music(musicIntent, target: target)
        }

        // Future modular gates
        if matchesAny(joined, phrases: ["wifi", "wi fi", "bluetooth", "brightness", "flashlight", "open "]) {
            if !capabilities[.systemControls] {
                return .blocked(reason: "System controls are toggled off right now. We're in Music-first mode.")
            }
        }
        if matchesAny(joined, phrases: ["call ", "text ", "message ", "whatsapp"]) {
            if !capabilities[.callsAndMessages] {
                return .blocked(reason: "Calls and messages are toggled off right now.")
            }
        }
        if matchesAny(joined, phrases: ["calendar", "meeting", "schedule", "remind me", "reminder"]) {
            if !capabilities[.calendarAndReminders] {
                return .blocked(reason: "Calendar and reminders are toggled off right now.")
            }
        }

        if capabilities[.hybridAIFallback] {
            return .aiFallback(query: joined)
        }
        return .blocked(reason: "Right now EDITH is in Music-first mode. Try pause, play, next song, previous song, volume, or what's playing.")
    }

    private static func parseMusicIntent(words: [String], joined: String) -> MusicIntent? {
        if matchesAny(joined, phrases: [
            "pause", "stop the song", "stop music", "stop playing", "hold the music", "pause music", "pause the song",
            "kill the music", "cut the audio", "kill music"
        ]) {
            return .pause
        }
        if matchesAny(joined, phrases: [
            "what is playing", "whats playing", "what song is this", "which song", "current song", "now playing"
        ]) {
            return .nowPlaying
        }
        if matchesAny(joined, phrases: [
            "next song", "next track", "skip", "skip song", "skip this", "change the song"
        ]) {
            return .next
        }
        if matchesAny(joined, phrases: [
            "previous song", "previous track", "last song", "go back", "replay song"
        ]) {
            return .previous
        }
        if matchesAny(joined, phrases: ["mute", "silence volume", "volume zero"]) {
            return .mute
        }
        if let pct = extractVolumePercent(words: words, joined: joined) {
            return .volumeSet(pct)
        }
        if matchesAny(joined, phrases: ["volume up", "louder", "turn it up", "increase volume", "raise volume", "boost volume"]) {
            return .volumeUp
        }
        if matchesAny(joined, phrases: ["volume down", "quieter", "turn it down", "lower volume", "decrease volume", "drop volume"]) {
            return .volumeDown
        }
        if matchesAny(joined, phrases: ["play", "resume", "continue music", "unpause", "start music", "play song"]) {
            return .play
        }
        return nil
    }

    private static func extractVolumePercent(words: [String], joined: String) -> Int? {
        guard joined.contains("volume") || joined.contains("sound") else { return nil }
        for w in words {
            if let value = Int(w), (0...100).contains(value) {
                return value
            }
        }
        return nil
    }

    private static func matchesAny(_ text: String, phrases: [String]) -> Bool {
        phrases.contains { text.contains($0) }
    }
}
