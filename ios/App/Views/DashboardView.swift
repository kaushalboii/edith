import EdithCore
import SwiftUI

struct DashboardView: View {
    @ObservedObject var coordinator: EdithCoordinator
    @State private var quickCommand = ""

    private var isOn: Bool { coordinator.isActive && !coordinator.isSleeping }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    hero
                    liveTranscriptCard
                    nowPlayingCard
                    quickPromptCard
                    activityFeedCard
                }
                .padding(.horizontal)
                .padding(.bottom, 24)
            }
            .scrollIndicators(.hidden)
            .background(Backdrop())
            .navigationTitle("EDITH")
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        coordinator.stopEdith()
                        coordinator.auth.lockNow()
                    } label: {
                        Label("Lock", systemImage: "lock.fill")
                    }
                    .tint(.white)
                }
            }
        }
    }

    private var hero: some View {
        VStack(spacing: 16) {
            ZStack {
                Aura(on: isOn, level: Double(coordinator.listener.level))
                    .frame(width: 320, height: 320)
                AirPodsView(model: AirPodsStage.shared.scene)
                    .frame(height: 260)
                    .scaleEffect(isOn ? 1 : 0.92)
                    .opacity(isOn ? 1 : 0.78)
            }
            .frame(maxWidth: .infinity)
            .frame(height: 270)
            .onAppear { AirPodsStage.shared.scene.setActive(isOn) }
            .onChange(of: coordinator.isActive) { AirPodsStage.shared.scene.setActive(isOn) }
            .onChange(of: coordinator.isSleeping) { AirPodsStage.shared.scene.setActive(isOn) }

            VStack(spacing: 6) {
                HStack(spacing: 10) {
                    if isOn {
                        VoiceBars(level: Double(coordinator.listener.level))
                    }
                    Text(statusTitle)
                        .font(.title2.weight(.semibold))
                }
                Text(statusHint)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
            }

            Button {
                coordinator.toggleListening()
            } label: {
                Label(
                    coordinator.isActive ? "Turn Off" : "Start EDITH",
                    systemImage: "power"
                )
                .font(.headline)
                .foregroundStyle(coordinator.isActive ? Color.white : Color.black)
                .padding(.horizontal, 28)
                .padding(.vertical, 14)
                .background {
                    Capsule().fill(coordinator.isActive ? Theme.cardRaised : Color.white)
                }
            }
            .sensoryFeedback(.impact(weight: .medium), trigger: coordinator.isActive)
        }
        .frame(maxWidth: .infinity)
        .animation(Theme.spring, value: coordinator.isActive)
    }

    private var statusTitle: String {
        if !coordinator.isActive { return "Superior Mode off" }
        if coordinator.isSleeping { return "Asleep" }
        return "Online · \(coordinator.settings.ownerName)"
    }

    private var statusHint: String {
        if !coordinator.isActive { return "Tap Start to bring EDITH online for \(coordinator.settings.ownerName)" }
        if coordinator.isSleeping { return "Say \"EDITH, wake up\" or tap the power button" }
        return coordinator.lastReply
    }

    private var liveTranscriptCard: some View {
        Group {
            if !coordinator.listener.partialText.isEmpty {
                HStack(spacing: 10) {
                    VoiceBars(level: Double(coordinator.listener.level))
                    Text("\"\(coordinator.listener.partialText)\"")
                        .font(.subheadline)
                        .foregroundStyle(.white)
                    Spacer()
                }
                .padding(16)
                .surface(cornerRadius: 20, tint: Theme.cyan)
            }
        }
    }

    private var nowPlayingCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Music Control", systemImage: "music.note")
                    .font(.headline)
                Spacer()
                Text(coordinator.settings.capabilities[.musicControl] ? "ACTIVE" : "TOGGLED OFF")
                    .font(.caption2.weight(.bold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(
                        (coordinator.settings.capabilities[.musicControl] ? Theme.green : Theme.red).opacity(0.2),
                        in: Capsule()
                    )
                    .foregroundStyle(coordinator.settings.capabilities[.musicControl] ? Theme.green : Theme.red)
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(coordinator.music.snapshot.title)
                    .font(.subheadline.weight(.semibold))
                Text("\(coordinator.music.snapshot.artist) · Vol \(coordinator.music.snapshot.volumePercent)%")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            HStack(spacing: 10) {
                controlButton("backward.fill", command: "previous song")
                controlButton(
                    coordinator.music.snapshot.isPlaying ? "pause.fill" : "play.fill",
                    command: coordinator.music.snapshot.isPlaying ? "pause the song" : "play music"
                )
                controlButton("forward.fill", command: "next song")
                controlButton("speaker.wave.2.fill", command: "what is playing")
            }
        }
        .padding(18)
        .surface(cornerRadius: 24)
    }

    private func controlButton(_ systemImage: String, command: String) -> some View {
        Button {
            Task { await coordinator.submitManualCommand(command) }
        } label: {
            Image(systemName: systemImage)
                .font(.title3)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .background(Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
    }

    private var quickPromptCard: some View {
        HStack {
            TextField("Ask EDITH (e.g. pause the song)", text: $quickCommand)
                .textFieldStyle(.plain)
            Button("Run") {
                let text = quickCommand
                quickCommand = ""
                Task { await coordinator.submitManualCommand(text) }
            }
            .buttonStyle(.borderedProminent)
            .tint(Theme.blue)
        }
        .padding(14)
        .surface(cornerRadius: 18)
    }

    private var activityFeedCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Action & Voice Log")
                .font(.headline)
            if coordinator.activity.isEmpty {
                Text("Try saying: \"EDITH, pause the song\" or \"EDITH, next song on my Android\".")
                    .font(.caption)
                    .foregroundStyle(.secondary)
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
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(18)
        .surface(cornerRadius: 24)
    }

    private func color(for kind: ActivityEntry.Kind) -> Color {
        switch kind {
        case .heard: return Theme.blue
        case .acted: return Theme.green
        case .spoken: return Theme.cyan
        case .security: return Theme.orange
        case .link: return Theme.purple
        case .error: return Theme.red
        }
    }
}
