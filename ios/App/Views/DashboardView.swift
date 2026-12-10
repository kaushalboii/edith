import EdithCore
import SwiftUI

struct DashboardView: View {
    @ObservedObject var coordinator: EdithCoordinator
    @State private var quickCommand = ""
    @State private var show3DAirPods = false

    private var isOn: Bool { coordinator.isActive && !coordinator.isSleeping }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    StarkTelemetryStrip(
                        linkPeersCount: coordinator.link.peers.count,
                        musicOnline: coordinator.settings.capabilities[.musicControl],
                        shieldActive: coordinator.settings.capabilities[.ownerLock]
                    )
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
            .background(StarkPalette.obsidian.ignoresSafeArea())
            .navigationTitle("E.D.I.T.H.")
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button(show3DAirPods ? "Reactor" : "3D Pods") {
                        withAnimation(Theme.spring) { show3DAirPods.toggle() }
                    }
                    .font(.caption.weight(.bold))
                    .tint(StarkPalette.cyan)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        coordinator.stopEdith()
                        coordinator.auth.lockNow()
                    } label: {
                        Label("Omega Lock", systemImage: "lock.shield.fill")
                    }
                    .tint(StarkPalette.cyan)
                }
            }
        }
    }

    private var hero: some View {
        VStack(spacing: 14) {
            ZStack {
                Aura(on: isOn, level: Double(coordinator.listener.level))
                    .frame(width: 300, height: 300)
                if show3DAirPods {
                    AirPodsView(model: AirPodsStage.shared.scene)
                        .frame(height: 245)
                } else {
                    ArcReactorView(active: isOn, level: Double(coordinator.listener.level))
                        .frame(width: 220, height: 220)
                }
            }
            .frame(maxWidth: .infinity)
            .frame(height: 250)
            .onAppear { AirPodsStage.shared.scene.setActive(isOn) }
            .onChange(of: coordinator.isActive) { AirPodsStage.shared.scene.setActive(isOn) }
            .onChange(of: coordinator.isSleeping) { AirPodsStage.shared.scene.setActive(isOn) }

            VStack(spacing: 6) {
                HStack(spacing: 10) {
                    if isOn {
                        VoiceBars(level: Double(coordinator.listener.level))
                    }
                    Text(statusTitle)
                        .font(.system(.title3, design: .monospaced).weight(.bold))
                        .foregroundStyle(isOn ? StarkPalette.cyan : .white)
                }
                Text(statusHint)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
            }

            HStack(spacing: 12) {
                Button {
                    coordinator.toggleListening()
                } label: {
                    Label(
                        coordinator.isActive ? "DISENGAGE" : "ACTIVATE E.D.I.T.H.",
                        systemImage: "power"
                    )
                    .font(.system(.subheadline, design: .monospaced).weight(.heavy))
                    .foregroundStyle(coordinator.isActive ? Color.white : Color.black)
                    .padding(.horizontal, 22)
                    .padding(.vertical, 13)
                    .background(
                        Capsule().fill(coordinator.isActive ? StarkPalette.panel : StarkPalette.cyan)
                    )
                    .overlay(Capsule().strokeBorder(StarkPalette.cyan.opacity(0.6), lineWidth: 1))
                }
                .sensoryFeedback(.impact(weight: .medium), trigger: coordinator.isActive)

                Button {
                    Task { await coordinator.submitManualCommand("status report") }
                } label: {
                    Text("DIAGNOSTICS")
                        .font(.system(.caption, design: .monospaced).weight(.bold))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 13)
                        .background(StarkPalette.panel, in: Capsule())
                        .overlay(Capsule().strokeBorder(StarkPalette.cyan.opacity(0.35), lineWidth: 1))
                        .foregroundStyle(StarkPalette.cyan)
                }
            }
        }
        .frame(maxWidth: .infinity)
        .animation(Theme.spring, value: coordinator.isActive)
    }

    private var statusTitle: String {
        if !coordinator.isActive { return "STANDBY · \(coordinator.settings.ownerName.uppercased())" }
        if coordinator.isSleeping { return "SLEEP PROTOCOL" }
        return "ONLINE · TACTICAL HUD"
    }

    private var statusHint: String {
        if !coordinator.isActive { return "Tap Activate to bring E.D.I.T.H. online, Boss." }
        if coordinator.isSleeping { return "Say \"EDITH, wake up\" to resume." }
        return coordinator.lastReply
    }

    private var liveTranscriptCard: some View {
        Group {
            if !coordinator.listener.partialText.isEmpty {
                HudPanel(borderColor: StarkPalette.cyan.opacity(0.6)) {
                    HStack(spacing: 10) {
                        VoiceBars(level: Double(coordinator.listener.level))
                        Text("\"\(coordinator.listener.partialText)\"")
                            .font(.subheadline)
                            .foregroundStyle(.white)
                        Spacer()
                    }
                }
            }
        }
    }

    private var nowPlayingCard: some View {
        HudPanel {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Label("ACOUSTICS · MUSIC CONTROL", systemImage: "music.note")
                        .font(.system(.caption, design: .monospaced).weight(.bold))
                        .foregroundStyle(StarkPalette.cyan)
                    Spacer()
                    Text(coordinator.settings.capabilities[.musicControl] ? "ARMED" : "OFFLINE")
                        .font(.system(size: 10, weight: .heavy, design: .monospaced))
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(
                            (coordinator.settings.capabilities[.musicControl] ? StarkPalette.emerald : StarkPalette.crimson).opacity(0.18),
                            in: Capsule()
                        )
                        .foregroundStyle(coordinator.settings.capabilities[.musicControl] ? StarkPalette.emerald : StarkPalette.crimson)
                }

                VStack(alignment: .leading, spacing: 2) {
                    Text(coordinator.music.snapshot.title)
                        .font(.subheadline.weight(.semibold))
                    Text("\(coordinator.music.snapshot.artist) · Gain \(coordinator.music.snapshot.volumePercent)%")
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
        }
    }

    private func controlButton(_ systemImage: String, command: String) -> some View {
        Button {
            Task { await coordinator.submitManualCommand(command) }
        } label: {
            Image(systemName: systemImage)
                .font(.title3)
                .foregroundStyle(StarkPalette.cyan)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .background(StarkPalette.obsidian.opacity(0.8), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(StarkPalette.cyan.opacity(0.25), lineWidth: 1))
        }
    }

    private var quickPromptCard: some View {
        HudPanel {
            HStack {
                TextField("Command E.D.I.T.H. (e.g. kill the music)", text: $quickCommand)
                    .textFieldStyle(.plain)
                    .font(.subheadline)
                Button("EXEC") {
                    let text = quickCommand
                    quickCommand = ""
                    Task { await coordinator.submitManualCommand(text) }
                }
                .font(.system(.caption, design: .monospaced).weight(.bold))
                .buttonStyle(.borderedProminent)
                .tint(StarkPalette.cyan)
                .foregroundStyle(.black)
            }
        }
    }

    private var activityFeedCard: some View {
        HudPanel {
            VStack(alignment: .leading, spacing: 10) {
                Text("MISSION TELEMETRY LOG")
                    .font(.system(.caption, design: .monospaced).weight(.bold))
                    .foregroundStyle(StarkPalette.cyan)
                if coordinator.activity.isEmpty {
                    Text("Try: \"EDITH, pause the song\", \"EDITH, status report\", or \"EDITH, next song on my Android\".")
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
        }
    }

    private func color(for kind: ActivityEntry.Kind) -> Color {
        switch kind {
        case .heard: return StarkPalette.arcBlue
        case .acted: return StarkPalette.emerald
        case .spoken: return StarkPalette.cyan
        case .security: return StarkPalette.amber
        case .link: return Theme.purple
        case .error: return StarkPalette.crimson
        }
    }
}
