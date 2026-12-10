import Foundation

struct ActivityEntry: Identifiable, Equatable {
    enum Kind {
        case heard, acted, spoken, security, link, error
    }

    let id = UUID()
    let timestamp = Date()
    let kind: Kind
    let text: String
}

struct NowPlayingSnapshot: Codable, Equatable {
    var isPlaying: Bool
    var title: String
    var artist: String
    var appName: String
    var volumePercent: Int

    static let empty = NowPlayingSnapshot(
        isPlaying: false,
        title: "Nothing playing",
        artist: "Apple Music / System",
        appName: "Music",
        volumePercent: 50
    )
}

struct LinkedDevice: Identifiable, Equatable {
    let id: String
    var name: String
    var platform: String
    var host: String
    var port: Int
    var lastSeen: Date
    var lastPlayback: NowPlayingSnapshot?
}

struct LinkStatusPayload: Codable {
    var protocolVersion: String
    var deviceName: String
    var platform: String
    var locked: Bool
    var musicControlEnabled: Bool
    var playback: NowPlayingSnapshot
}

struct LinkCommandPayload: Codable {
    var deviceId: String
    var deviceName: String
    var platform: String
    var timestamp: Int64
    var tokenHash: String
    var action: String
    var argument: String
}

struct LinkCommandResponse: Codable {
    var ok: Bool
    var message: String
    var playback: NowPlayingSnapshot?
}

enum AIProviderChoice: String, CaseIterable, Identifiable {
    case localOnly = "local"
    case appleOnDevice = "apple"
    case gemini = "gemini"
    case claude = "claude"
    case openai = "openai"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .localOnly: return "Local Router Only (Offline)"
        case .appleOnDevice: return "Apple On-Device + Local Router"
        case .gemini: return "Gemini + Local Router"
        case .claude: return "Claude + Local Router"
        case .openai: return "OpenAI + Local Router"
        }
    }
}
