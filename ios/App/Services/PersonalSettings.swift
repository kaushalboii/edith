import EdithCore
import Foundation
import Security

/// Personal settings & granular capability toggles.
/// Sensitive values (PIN hash, salt, pairing secret, API keys) are stored in Keychain only.
final class PersonalSettings: ObservableObject {
    private let d = UserDefaults.standard

    @Published var ownerName: String { didSet { d.set(ownerName, forKey: "ownerName") } }
    @Published var deviceName: String { didSet { d.set(deviceName, forKey: "deviceName") } }
    @Published var personalWakePhrase: String { didSet { d.set(personalWakePhrase, forKey: "personalWakePhrase") } }
    @Published var capabilities: CapabilitySet {
        didSet {
            if let data = try? JSONEncoder().encode(capabilities) {
                d.set(data, forKey: "capabilities")
            }
        }
    }

    @Published var aiProvider: AIProviderChoice { didSet { d.set(aiProvider.rawValue, forKey: "aiProvider") } }
    @Published var voiceStyle: VoiceStyle { didSet { d.set(voiceStyle.rawValue, forKey: "voiceStyle") } }
    @Published var speechRate: Double { didSet { d.set(speechRate, forKey: "speechRate") } }
    @Published var allowRemoteWhileLocked: Bool { didSet { d.set(allowRemoteWhileLocked, forKey: "allowRemoteWhileLocked") } }
    @Published var manualPeerHost: String { didSet { d.set(manualPeerHost, forKey: "manualPeerHost") } }
    @Published var manualPeerPort: Int { didSet { d.set(manualPeerPort, forKey: "manualPeerPort") } }
    @Published var relayURL: String { didSet { d.set(relayURL, forKey: "relayURL") } }

    // Keychain-backed secrets
    @Published var pairingSecret: String { didSet { KeychainStore.set(pairingSecret, account: "pairingSecret") } }
    @Published var geminiKey: String { didSet { KeychainStore.set(geminiKey, account: "geminiKey") } }
    @Published var anthropicKey: String { didSet { KeychainStore.set(anthropicKey, account: "anthropicKey") } }
    @Published var openAIKey: String { didSet { KeychainStore.set(openAIKey, account: "openAIKey") } }

    var pinSalt: String {
        get { KeychainStore.get(account: "pinSalt") ?? "" }
        set { KeychainStore.set(newValue, account: "pinSalt") }
    }

    var pinHash: String {
        get { KeychainStore.get(account: "pinHash") ?? "" }
        set { KeychainStore.set(newValue, account: "pinHash") }
    }

    var hasPinConfigured: Bool { !pinHash.isEmpty }

    let deviceId: String

    init() {
        if let existingId = d.string(forKey: "deviceId"), !existingId.isEmpty {
            deviceId = existingId
        } else {
            let newId = "ios-\(UUID().uuidString.prefix(8).lowercased())"
            d.set(newId, forKey: "deviceId")
            deviceId = newId
        }

        ownerName = d.string(forKey: "ownerName") ?? "Kaushal"
        deviceName = d.string(forKey: "deviceName") ?? "Kaushal's iPhone"
        personalWakePhrase = d.string(forKey: "personalWakePhrase") ?? "edith"

        if let data = d.data(forKey: "capabilities"),
           let decoded = try? JSONDecoder().decode(CapabilitySet.self, from: data) {
            capabilities = decoded
        } else {
            capabilities = CapabilitySet()
        }

        aiProvider = AIProviderChoice(rawValue: d.string(forKey: "aiProvider") ?? "") ?? .localOnly
        voiceStyle = VoiceStyle(rawValue: d.string(forKey: "voiceStyle") ?? "") ?? .starkTactical
        let savedRate = d.double(forKey: "speechRate")
        speechRate = savedRate > 0 ? savedRate : 0.52
        allowRemoteWhileLocked = d.object(forKey: "allowRemoteWhileLocked") as? Bool ?? false
        manualPeerHost = d.string(forKey: "manualPeerHost") ?? ""
        let savedPort = d.integer(forKey: "manualPeerPort")
        manualPeerPort = savedPort > 0 ? savedPort : 4848
        relayURL = d.string(forKey: "relayURL") ?? ""

        pairingSecret = KeychainStore.get(account: "pairingSecret") ?? ""
        geminiKey = KeychainStore.get(account: "geminiKey") ?? ""
        anthropicKey = KeychainStore.get(account: "anthropicKey") ?? ""
        openAIKey = KeychainStore.get(account: "openAIKey") ?? ""
    }

    func setCapability(_ key: CapabilityKey, enabled: Bool) {
        var copy = capabilities
        copy[key] = enabled
        capabilities = copy
    }
}

enum KeychainStore {
    private static let service = "com.kaushal.personal.edith"

    static func get(account: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess, let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func set(_ value: String, account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        SecItemDelete(query as CFDictionary)
        guard !value.isEmpty, let data = value.data(using: .utf8) else { return }
        var item = query
        item[kSecValueData as String] = data
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(item as CFDictionary, nil)
    }
}
