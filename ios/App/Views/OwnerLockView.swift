import SwiftUI

struct OwnerLockView: View {
    @ObservedObject var settings: PersonalSettings
    @ObservedObject var auth: OwnerAuthService

    @State private var pinInput = ""
    @State private var confirmPin = ""

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [Color.black, Color(red: 0.05, green: 0.09, blue: 0.18)],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea()

            VStack(spacing: 24) {
                Spacer()

                ZStack {
                    ArcReactorView(active: true, level: 0.25)
                        .frame(width: 118, height: 118)
                    Image(systemName: settings.hasPinConfigured ? "lock.shield.fill" : "person.badge.key.fill")
                        .font(.system(size: 30))
                        .foregroundStyle(.white)
                }

                VStack(spacing: 6) {
                    Text("STARK INDUSTRIES · E.D.I.T.H. OS")
                        .font(.system(size: 11, weight: .bold, design: .monospaced))
                        .tracking(2)
                        .foregroundStyle(StarkPalette.cyan)
                    Text(settings.hasPinConfigured ? "Biometric Clearance Required" : "Initialize for \(settings.ownerName)")
                        .font(.title2.bold())
                        .foregroundStyle(.white)
                    Text(settings.hasPinConfigured
                         ? "Locked for personal use only. Verify Face ID or enter your PIN."
                         : "Set your private PIN/passphrase so only you can activate EDITH.")
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.7))
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 28)
                }

                VStack(spacing: 12) {
                    SecureField(
                        settings.hasPinConfigured ? "Enter personal PIN or passphrase" : "Create personal PIN (4+ chars)",
                        text: $pinInput
                    )
                    .textFieldStyle(.plain)
                    .padding(14)
                    .background(Color.white.opacity(0.08))
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .foregroundStyle(.white)

                    if !settings.hasPinConfigured {
                        SecureField("Confirm personal PIN", text: $confirmPin)
                            .textFieldStyle(.plain)
                            .padding(14)
                            .background(Color.white.opacity(0.08))
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                            .foregroundStyle(.white)
                    }

                    Button {
                        if settings.hasPinConfigured {
                            if auth.unlockWithPin(pinInput) {
                                pinInput = ""
                            }
                        } else {
                            guard pinInput == confirmPin else { return }
                            if auth.configurePersonalPin(pinInput) {
                                pinInput = ""
                                confirmPin = ""
                            }
                        }
                    } label: {
                        Text(settings.hasPinConfigured ? "Unlock EDITH" : "Save & Activate EDITH")
                            .font(.headline)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 14)
                            .background(Color.cyan)
                            .foregroundStyle(.black)
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                    }

                    if settings.hasPinConfigured && auth.biometricAvailable {
                        Button {
                            Task { await auth.unlockWithBiometrics() }
                        } label: {
                            Label("Unlock with Face ID / Touch ID", systemImage: "faceid")
                                .font(.subheadline.weight(.semibold))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 12)
                                .background(Color.white.opacity(0.1))
                                .foregroundStyle(.white)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                        }
                    }
                }
                .padding(.horizontal, 28)

                if !auth.statusMessage.isEmpty {
                    Text(auth.statusMessage)
                        .font(.footnote)
                        .foregroundStyle(.orange)
                        .padding(.horizontal, 24)
                }

                Spacer()
            }
        }
        .task {
            if settings.hasPinConfigured && auth.biometricAvailable {
                _ = await auth.unlockWithBiometrics()
            }
        }
    }
}
