import Foundation

public enum CapabilityPhase: String, Codable, Sendable {
    case activeNow = "Active Now"
    case modularNext = "Next Phase"
}

/// Every capability EDITH can exercise on the phone, individually toggleable by the owner.
public enum CapabilityKey: String, CaseIterable, Codable, Identifiable, Sendable {
    case voiceListener
    case spokenNarration
    case musicControl
    case ownerLock
    case wakePhraseGate
    case crossDeviceLink
    case airpodsHeadGestures
    case hybridAIFallback
    case systemControls
    case callsAndMessages
    case calendarAndReminders

    public var id: String { rawValue }

    public var title: String {
        switch self {
        case .voiceListener: return "Voice Listener"
        case .spokenNarration: return "Spoken Narration"
        case .musicControl: return "Music Control"
        case .ownerLock: return "Owner Biometric & PIN Lock"
        case .wakePhraseGate: return "Personal Wake-Phrase Gate"
        case .crossDeviceLink: return "Cross-Device EDITH Link"
        case .airpodsHeadGestures: return "AirPods Head Gestures"
        case .hybridAIFallback: return "Hybrid AI Fallback"
        case .systemControls: return "System Controls"
        case .callsAndMessages: return "Calls & Messages"
        case .calendarAndReminders: return "Calendar & Reminders"
        }
    }

    public var subtitle: String {
        switch self {
        case .voiceListener:
            return "Listen through AirPods or phone mic for commands."
        case .spokenNarration:
            return "EDITH speaks aloud every action she performs."
        case .musicControl:
            return "Play, pause, skip, previous, volume, and what's playing."
        case .ownerLock:
            return "Require Face ID / Biometrics or personal PIN to activate."
        case .wakePhraseGate:
            return "Only act when your personal wake phrase is spoken."
        case .crossDeviceLink:
            return "Sync & control music between your iPhone and Android."
        case .airpodsHeadGestures:
            return "Nod to confirm actions or shake to cancel."
        case .hybridAIFallback:
            return "Use on-device AI or your own API key for freeform speech."
        case .systemControls:
            return "Brightness, Wi-Fi, Bluetooth, and app launching (Phase 2)."
        case .callsAndMessages:
            return "Voice calls, SMS, and messaging replies (Phase 2)."
        case .calendarAndReminders:
            return "Read schedule, add events, and save reminders (Phase 2)."
        }
    }

    public var phase: CapabilityPhase {
        switch self {
        case .systemControls, .callsAndMessages, .calendarAndReminders:
            return .modularNext
        default:
            return .activeNow
        }
    }

    public var defaultEnabled: Bool {
        switch self {
        case .hybridAIFallback, .systemControls, .callsAndMessages, .calendarAndReminders:
            return false
        default:
            return true
        }
    }
}

public struct CapabilitySet: Codable, Equatable, Sendable {
    public var states: [String: Bool]

    public init(states: [String: Bool]? = nil) {
        if let states {
            self.states = states
        } else {
            var initial: [String: Bool] = [:]
            for key in CapabilityKey.allCases {
                initial[key.rawValue] = key.defaultEnabled
            }
            self.states = initial
        }
    }

    public subscript(_ key: CapabilityKey) -> Bool {
        get { states[key.rawValue] ?? key.defaultEnabled }
        set { states[key.rawValue] = newValue }
    }
}
