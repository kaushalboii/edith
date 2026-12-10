import EdithCore
import SwiftUI

struct DashboardView: View {
    @ObservedObject var coordinator: EdithCoordinator
    @State private var quickCommand = ""

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    headerCard
                    voiceOrbCard
                    nowPlayingCard
                    quickPromptBar
                    activityFeedCard
                }
                .padding()
            }
            .background(Color.black.ignoresSafeArea())
            .navigationTitle("EDITH")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        coordinator.stopEdith()
                        coordinator.auth.lockNow()
                    } label: {
                        Label("Lock", systemImage: "lock.fill")
                    }
                    .tint(.cyan)
                }
            }
        }
    }

    private var headerCard: some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text("PERSONAL EDITION · \(coordinator.settings.ownerName.uppercased())")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.cyan)
                Text(coordinator.isActive
                     ? (coordinator.isSleeping ? "Sleeping (say 'EDITH wake up')" : "Listening · Music-First Active")
                     : "Standby · Tap Orb to Activate")
                    .font(.subheadline)
                    .foregroundStyle(.white.opacity(0.8))
            }
            Spacer()
            Circle()
                .fill(coordinator.isActive ? Color.green : Color.gray)
                .frame(width: 10, height: 10)
        }
        .padding(14)
        .background(Color.white.opacity(0.06))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private var voiceOrbCard: some View {
        VStack(spacing: 14) {
            Button {
                coordinator.toggleListening()
            } label: {
                ZStack {
                    Circle()
                        .fill(coordinator.isActive ? Color.cyan.opacity(0.24) : Color.white.opacity(0.08))
                        .frame(width: 124, height: 124)
                    Circle()
                        .stroke(coordinator.isActive ? Color.cyan : Color.white.opacity(0.25), lineWidth: 2)
                        .frame(width: 124, height: 124)
                    Image(systemName: coordinator.isActive ? "waveform.circle.fill" : "mic.fill")
                        .font(.system(size: 46))
                        .foregroundStyle(coordinator.isActive ? .cyan : .white)
                }
            }

            if !coordinator.listener.partialText.isEmpty {
                Text("Heard: \"\(coordinator.listener.partialText)\"")
                    .font(.footnote)
                    .foregroundStyle(.cyan)
            }

            Text(coordinator.lastReply)
                .font(.callout.weight(.medium))
                .foregroundStyle(.white)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 20)
        .background(Color.white.opacity(0.05))
        .clipShape(RoundedRectangle(cornerRadius: 20))
    }

    private var nowPlayingCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Music Control", systemImage: "music.note")
                    .font(.headline)
                    .foregroundStyle(.white)
                Spacer()
                Text(coordinator.settings.capabilities[.musicControl] ? "ENABLED" : "TOGGLED OFF")
                    .font(.caption2.weight(.bold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(coordinator.settings.capabilities[.musicControl] ? Color.green.opacity(0.2) : Color.red.opacity(0.2))
                    .foregroundStyle(coordinator.settings.capabilities[.musicControl] ? .green : .red)
                    .clipShape(Capsule())
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(coordinator.music.snapshot.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.white)
                Text(coordinator.music.snapshot.artist)
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.65))
            }

            HStack(spacing: 14) {
                controlButton("backward.fill", command: "previous song")
                controlButton(coordinator.music.snapshot.isPlaying ? "pause.fill" : "play.fill",
                              command: coordinator.music.snapshot.isPlaying ? "pause the song" : "play music")
                controlButton("forward.fill", command: "next song")
                controlButton("speaker.wave.2.fill", command: "what is playing")
            }
        }
        .padding(16)
        .background(Color.white.opacity(0.06))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private func controlButton(_ systemImage: String, command: String) -> some View {
        Button {
            Task { await coordinator.submitManualCommand(command) }
        } label: {
            Image(systemName: systemImage)
                .font(.title3)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .background(Color.white.opacity(0.08))
                .foregroundStyle(.cyan)
                .clipShape(RoundedRectangle(cornerRadius: 10))
        }
    }

    private var quickPromptBar: some View {
        HStack {
            TextField("Type command (e.g. pause the song)", text: $quickCommand)
                .textFieldStyle(.plain)
                .foregroundStyle(.white)
            Button("Run") {
                let text = quickCommand
                quickCommand = ""
                Task { await coordinator.submitManualCommand(text) }
            }
            .buttonStyle(.borderedProminent)
            .tint(.cyan)
        }
        .padding(12)
        .background(Color.white.opacity(0.06))
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }

    private var activityFeedCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Action & Voice Log")
                .font(.headline)
                .foregroundStyle(.white)
            if coordinator.activity.isEmpty {
                Text("Try saying: \"EDITH, pause the song\" or \"EDITH, next song\".")
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.6))
            } else {
                ForEach(coordinator.activity.prefix(12)) { item in
                    HStack(alignment: .top, spacing: 8) {
                        Circle()
                            .fill(color(for: item.kind))
                            .frame(width: 7, height: 7)
                            .padding(.top, 6)
                        Text(item.text)
                            .font(.caption)
                            .foregroundStyle(.white.opacity(0.9))
                        Spacer()
                    }
                }
            }
        }
        .padding(16)
        .background(Color.white.opacity(0.06))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private func color(for kind: ActivityEntry.Kind) -> Color {
        switch kind {
        case .heard: return .blue
        case .acted: return .green
        case .spoken: return .cyan
        case .security: return .orange
        case .link: return .purple
        case .error: return .red
        }
    }
}
