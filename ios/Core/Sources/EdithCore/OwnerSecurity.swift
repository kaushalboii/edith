import CryptoKit
import Foundation

/// Personal-use security helpers: salted PIN/passphrase hashing and EDITH Link request signing.
public enum OwnerSecurity {
    public static func generateSalt() -> String {
        var bytes = [UInt8](repeating: 0, count: 16)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return Data(bytes).map { String(format: "%02x", $0) }.joined()
    }

    public static func sha256Hex(_ input: String) -> String {
        let digest = SHA256.hash(data: Data(input.utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    public static func hashSecret(_ secret: String, salt: String) -> String {
        sha256Hex("\(salt):\(secret.trimmingCharacters(in: .whitespacesAndNewlines))")
    }

    public static func verifySecret(_ candidate: String, salt: String, expectedHash: String) -> Bool {
        guard !expectedHash.isEmpty else { return false }
        return hashSecret(candidate, salt: salt) == expectedHash
    }

    public static func signLinkPayload(
        pairingSecret: String,
        timestamp: Int64,
        action: String,
        argument: String = ""
    ) -> String {
        sha256Hex("\(pairingSecret):\(timestamp):\(action):\(argument)")
    }

    public static func verifyLinkPayload(
        pairingSecret: String,
        timestamp: Int64,
        action: String,
        argument: String = "",
        providedHash: String,
        now: Int64 = Int64(Date().timeIntervalSince1970),
        maxSkewSeconds: Int64 = 30
    ) -> Bool {
        guard !pairingSecret.isEmpty else { return false }
        guard abs(now - timestamp) <= maxSkewSeconds else { return false }
        let expected = signLinkPayload(
            pairingSecret: pairingSecret,
            timestamp: timestamp,
            action: action,
            argument: argument
        )
        return expected == providedHash
    }
}
