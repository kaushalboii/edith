import EdithCore
import Foundation

/// Central coordinator tying voice, owner security, capability toggles, music control, EDITH Link, and speech together.
@MainActor
final class EdithCoordinator: ObservableObject {
    @Published private(set) var isActive = false
    @Published private(set) var isSleeping = false
    @Published private(set) var lastReply = "Ready for your command."
    @Published private(set) var activity: [ActivityEntry] = []

    let settings: PersonalSettings
    let auth: OwnerAuthService
    let audio = AudioService()
    let listener = VoiceListener()
    let music = MusicController()
    let headMotion = HeadMotionService()
    let link: EdithLinkService

    private var followUpUntil = Date.distantPast
    private var pendingGestureAction: (() -> Void)?

    init(settings: PersonalSettings, auth: OwnerAuthService) {
        self.settings = settings
        self.auth = auth
        self.link = EdithLinkService(settings: settings)

        audio.onSpeakingChanged = { [weak self] speaking in
            self?.listener.suppressed = speaking
        }
        listener.onSegment = { [weak self] text in
            Task { @MainActor in
                await self?.handleUtterance(text)
            }
        }
        listener.onProblem = { [weak self] msg in
            self?.append(.error, msg)
        }
        headMotion.onGesture = { [weak self] gesture in
            self?.handleHeadGesture(gesture)
        }
        link.statusProvider = { [weak self] in
            guard let self else {
                return LinkStatusPayload(
                    protocolVersion: "edith-link/v1",
                    deviceName: "iPhone",
                    platform: "ios",
                    locked: true,
                    musicControlEnabled: false,
                    playback: .empty
                )
            }
            self.music.refreshSnapshot()
            return LinkStatusPayload(
                protocolVersion: "edith-link/v1",
                deviceName: self.settings.deviceName,
                platform: "ios",
                locked: self.isEffectivelyLocked,
                musicControlEnabled: self.settings.capabilities[.musicControl],
                playback: self.music.snapshot
            )
        }
        link.onRemoteCommand = { [weak self] action, argument in
            guard let self else { return LinkCommandResponse(ok: false, message: "Offline", playback: nil) }
            return await self.executeRemoteLinkAction(action, argument: argument)
        }
    }

    var isEffectivelyLocked: Bool {
        settings.capabilities[.ownerLock] && !auth.isUnlocked
    }

    func toggleListening() {
        if isActive {
            stopEdith()
        } else {
            startEdith()
        }
    }

    func startEdith() {
        guard !isEffectivelyLocked else {
            append(.security, "Blocked start: unlock with Face ID or your PIN first.")
            return
        }
        guard settings.capabilities[.voiceListener] else {
            say("Voice listener is turned off in your EDITH toggles.")
            return
        }
        guard audio.configureSession() else {
            append(.error, "Audio session could not start.")
            return
        }
        audio.startKeepAlive()
        listener.start()
        if settings.capabilities[.crossDeviceLink] {
            link.start()
        }
        if settings.capabilities[.airpodsHeadGestures] {
            headMotion.start()
        }
        isActive = true
        isSleeping = false
        say("EDITH activated for \(settings.ownerName). Listening for music commands.")
    }

    func stopEdith() {
        listener.stop()
        headMotion.stop()
        audio.stopKeepAlive()
        isActive = false
        append(.security, "EDITH listening stopped.")
    }

    func submitManualCommand(_ text: String) async {
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        await handleUtterance(clean, bypassWakeWord: true)
    }

    func handleUtterance(_ text: String, bypassWakeWord: Bool = false) async {
        append(.heard, text)

        if isSleeping {
            if let cmd = CommandRouter.route(
                text: text,
                capabilities: settings.capabilities,
                personalWakePhrase: settings.personalWakePhrase,
                isLocked: isEffectivelyLocked
            ), cmd == .wakeEdith {
                isSleeping = false
                say("I'm back, \(settings.ownerName).")
            }
            return
        }

        var caps = settings.capabilities
        if bypassWakeWord {
            caps[.wakePhraseGate] = false
        }

        let inFollowUp = Date() < followUpUntil
        guard let routed = CommandRouter.route(
            text: text,
            capabilities: caps,
            personalWakePhrase: settings.personalWakePhrase,
            inFollowUpWindow: inFollowUp,
            isLocked: isEffectivelyLocked
        ) else {
            return
        }

        followUpUntil = Date().addingTimeInterval(18)

        switch routed {
        case .wakeAcknowledge:
            let reply = settings.voiceStyle == .starkTactical
                ? "Yes, \(settings.ownerName)? I'm listening."
                : "Yes, \(settings.ownerName)?"
            say(reply)
        case .lockEdith:
            stopEdith()
            auth.lockNow()
            say("E.D.I.T.H. biometric lock engaged. Standing by for \(settings.ownerName).")
        case .diagnostics:
            let report = StarkVoice.diagnosticsReport(
                ownerName: settings.ownerName,
                capabilities: settings.capabilities,
                peersCount: link.peers.count,
                style: settings.voiceStyle
            )
            append(.acted, report)
            say(report)
        case .sleepEdith:
            isSleeping = true
            say("Powering down voice loop, Boss. Say EDITH wake up when ready.")
        case .wakeEdith:
            isSleeping = false
            say("Systems online, \(settings.ownerName).")
        case .blocked(let reason):
            append(.security, reason)
            say(reason)
        case .music(let intent, let target):
            await executeMusic(intent, target: target)
        case .aiFallback(let query):
            let answer = await HybridBrainService.respond(to: query, settings: settings)
            say(answer)
        }
    }

    private func executeMusic(_ intent: MusicIntent, target: DeviceTarget) async {
        if target == .android {
            let arg: String
            if case .volumeSet(let pct) = intent { arg = "\(pct)" } else { arg = "" }
            let resp = await link.sendCommand(action: intent.protocolAction, argument: arg, toPlatform: "android")
            append(.link, "Android -> \(resp.message)")
            say(resp.message)
            return
        }

        let confirmation = music.execute(intent, style: settings.voiceStyle)
        append(.acted, confirmation)
        say(confirmation)
    }

    private func executeRemoteLinkAction(_ action: String, argument: String) async -> LinkCommandResponse {
        if isEffectivelyLocked && !settings.allowRemoteWhileLocked {
            return LinkCommandResponse(ok: false, message: "iPhone EDITH is owner-locked.", playback: nil)
        }
        guard settings.capabilities[.crossDeviceLink] else {
            return LinkCommandResponse(ok: false, message: "EDITH Link is disabled on iPhone.", playback: nil)
        }

        if action == "security.lock" {
            stopEdith()
            auth.lockNow()
            return LinkCommandResponse(ok: true, message: "Locked iPhone EDITH.", playback: nil)
        }

        guard settings.capabilities[.musicControl] else {
            return LinkCommandResponse(ok: false, message: "Music control is disabled on iPhone.", playback: nil)
        }

        let intent: MusicIntent? = switch action {
        case "music.pause": .pause
        case "music.play": .play
        case "music.next": .next
        case "music.previous": .previous
        case "music.nowPlaying": .nowPlaying
        case "music.volumeUp": .volumeUp
        case "music.volumeDown": .volumeDown
        case "music.mute": .mute
        case "music.volumeSet":
            Int(argument).map { .volumeSet($0) }
        default:
            nil
        }

        guard let intent else {
            return LinkCommandResponse(ok: false, message: "Unsupported remote action: \(action)", playback: nil)
        }

        let msg = music.execute(intent, style: settings.voiceStyle)
        append(.link, "From Android -> \(msg)")
        if settings.capabilities[.spokenNarration] {
            audio.speak(msg, rate: settings.speechRate)
        }
        return LinkCommandResponse(ok: true, message: msg, playback: music.snapshot)
    }

    private func handleHeadGesture(_ gesture: HeadGesture) {
        guard settings.capabilities[.airpodsHeadGestures] else { return }
        if gesture == .nod, let action = pendingGestureAction {
            pendingGestureAction = nil
            action()
        } else if gesture == .shake, pendingGestureAction != nil {
            pendingGestureAction = nil
            say("Cancelled.")
        }
    }

    func say(_ text: String) {
        lastReply = text
        append(.spoken, text)
        if settings.capabilities[.spokenNarration] {
            audio.speak(text, rate: settings.speechRate)
        }
    }

    private func append(_ kind: ActivityEntry.Kind, _ text: String) {
        activity.insert(ActivityEntry(kind: kind, text: text), at: 0)
        if activity.count > 60 {
            activity.removeLast(activity.count - 60)
        }
    }
}
