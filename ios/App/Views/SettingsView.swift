import SwiftUI

struct SettingsView: View {
    @ObservedObject var settings: PersonalSettings
    @ObservedObject var auth: OwnerAuthService
    @State private var newPin = ""
    @State private var pinFeedback = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Personal Owner Profile") {
                    TextField("Your Name", text: $settings.ownerName)
                    TextField("Personal Wake Phrase (e.g. edith)", text: $settings.personalWakePhrase)
                        .textInputAutocapitalization(.never)
                }

                Section("Update Personal PIN / Passphrase") {
                    SecureField("New PIN / Passphrase (4+ chars)", text: $newPin)
                    Button("Save New PIN") {
                        if auth.configurePersonalPin(newPin) {
                            newPin = ""
                            pinFeedback = "Updated personal PIN in Keychain."
                        } else {
                            pinFeedback = auth.statusMessage
                        }
                    }
                    if !pinFeedback.isEmpty {
                        Text(pinFeedback).font(.caption).foregroundStyle(.cyan)
                    }
                }

                Section("Hybrid AI Engine") {
                    Picker("AI Mode", selection: $settings.aiProvider) {
                        ForEach(AIProviderChoice.allCases) { choice in
                            Text(choice.label).tag(choice)
                        }
                    }
                    SecureField("Gemini API Key (Keychain)", text: $settings.geminiKey)
                    SecureField("Anthropic Claude Key (Keychain)", text: $settings.anthropicKey)
                    SecureField("OpenAI API Key (Keychain)", text: $settings.openAIKey)
                }

                Section("Voice Output") {
                    Picker("Voice Personality", selection: $settings.voiceStyle) {
                        ForEach(VoiceStyle.allCases) { style in
                            Text(style.label).tag(style)
                        }
                    }
                    HStack {
                        Text("Speech Rate")
                        Slider(value: $settings.speechRate, in: 0.35...0.65)
                    }
                }
            }
            .navigationTitle("Personal Settings")
        }
    }
}
