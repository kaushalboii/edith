import EdithCore
import Foundation
import LocalAuthentication

@MainActor
final class OwnerAuthService: ObservableObject {
    @Published private(set) var isUnlocked = false
    @Published private(set) var statusMessage = ""
    @Published var biometricAvailable = false

    private let settings: PersonalSettings

    init(settings: PersonalSettings) {
        self.settings = settings
        refreshBiometricAvailability()
        if !settings.capabilities[.ownerLock] && settings.hasPinConfigured {
            isUnlocked = true
        }
    }

    func refreshBiometricAvailability() {
        let ctx = LAContext()
        var err: NSError?
        biometricAvailable = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
    }

    func configurePersonalPin(_ pin: String) -> Bool {
        let trimmed = pin.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 4 else {
            statusMessage = "Use at least 4 characters for your personal PIN/passphrase."
            return false
        }
        let salt = OwnerSecurity.generateSalt()
        settings.pinSalt = salt
        settings.pinHash = OwnerSecurity.hashSecret(trimmed, salt: salt)
        isUnlocked = true
        statusMessage = "Personal activation PIN saved."
        return true
    }

    func unlockWithPin(_ candidate: String) -> Bool {
        guard settings.hasPinConfigured else {
            return configurePersonalPin(candidate)
        }
        let ok = OwnerSecurity.verifySecret(
            candidate,
            salt: settings.pinSalt,
            expectedHash: settings.pinHash
        )
        if ok {
            isUnlocked = true
            statusMessage = "Welcome back, \(settings.ownerName)."
        } else {
            statusMessage = "Incorrect personal PIN or passphrase."
        }
        return ok
    }

    func unlockWithBiometrics() async -> Bool {
        guard settings.hasPinConfigured else {
            statusMessage = "Create your personal PIN first so EDITH belongs only to you."
            return false
        }
        let ctx = LAContext()
        ctx.localizedCancelTitle = "Use PIN"
        var err: NSError?
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err) else {
            statusMessage = err?.localizedDescription ?? "Biometrics unavailable. Use your personal PIN."
            return false
        }
        do {
            let success = try await ctx.evaluatePolicy(
                .deviceOwnerAuthenticationWithBiometrics,
                localizedReason: "Activate EDITH for \(settings.ownerName)"
            )
            if success {
                isUnlocked = true
                statusMessage = "Biometric verification passed."
            }
            return success
        } catch {
            statusMessage = "Biometric check failed. Enter your PIN."
            return false
        }
    }

    func lockNow() {
        isUnlocked = false
        statusMessage = "EDITH locked for personal protection."
    }
}
