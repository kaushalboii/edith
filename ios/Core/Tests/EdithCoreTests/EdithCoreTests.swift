import Foundation
import XCTest
@testable import EdithCore

final class EdithCoreTests: XCTestCase {
    func testMusicPauseCommand() {
        let caps = CapabilitySet()
        let result = CommandRouter.route(text: "EDITH, pause the song", capabilities: caps)
        XCTAssertEqual(result, .music(.pause, target: .local))
    }

    func testMusicCrossDeviceRouting() {
        let caps = CapabilitySet()
        let result = CommandRouter.route(text: "Hey EDITH, pause the song on my Android", capabilities: caps)
        XCTAssertEqual(result, .music(.pause, target: .android))
    }

    func testVolumeSetParsing() {
        let caps = CapabilitySet()
        let result = CommandRouter.route(text: "EDITH set volume to 45", capabilities: caps)
        XCTAssertEqual(result, .music(.volumeSet(45), target: .local))
    }

    func testMusicToggleBlocksExecution() {
        var caps = CapabilitySet()
        caps[.musicControl] = false
        let result = CommandRouter.route(text: "EDITH pause the song", capabilities: caps)
        XCTAssertEqual(result, .blocked(reason: "Music control is turned off in your EDITH toggles."))
    }

    func testCrossDeviceToggleBlocksExecution() {
        var caps = CapabilitySet()
        caps[.crossDeviceLink] = false
        let result = CommandRouter.route(text: "EDITH skip song on my Android", capabilities: caps)
        XCTAssertEqual(result, .blocked(reason: "Cross-device EDITH Link is turned off in your EDITH toggles."))
    }

    func testLockedStateBlocksCommands() {
        let caps = CapabilitySet()
        let result = CommandRouter.route(text: "EDITH pause the song", capabilities: caps, isLocked: true)
        XCTAssertEqual(
            result,
            .blocked(reason: "EDITH is locked for personal use. Unlock with Face ID or your PIN first.")
        )
    }

    func testCustomPersonalWakePhrase() {
        let caps = CapabilitySet()
        let ignored = CommandRouter.route(
            text: "pause the song",
            capabilities: caps,
            personalWakePhrase: "kaushal edith"
        )
        XCTAssertNil(ignored)

        let matched = CommandRouter.route(
            text: "Kaushal Edith next song",
            capabilities: caps,
            personalWakePhrase: "kaushal edith"
        )
        XCTAssertEqual(matched, .music(.next, target: .local))
    }

    func testOwnerPinHashAndLinkSignature() {
        let salt = OwnerSecurity.generateSalt()
        let hash = OwnerSecurity.hashSecret("1947", salt: salt)
        XCTAssertTrue(OwnerSecurity.verifySecret("1947", salt: salt, expectedHash: hash))
        XCTAssertFalse(OwnerSecurity.verifySecret("0000", salt: salt, expectedHash: hash))

        let ts: Int64 = 1_800_000_000
        let sig = OwnerSecurity.signLinkPayload(pairingSecret: "secret-key", timestamp: ts, action: "music.pause")
        XCTAssertTrue(
            OwnerSecurity.verifyLinkPayload(
                pairingSecret: "secret-key",
                timestamp: ts,
                action: "music.pause",
                providedHash: sig,
                now: ts + 10
            )
        )
        XCTAssertFalse(
            OwnerSecurity.verifyLinkPayload(
                pairingSecret: "secret-key",
                timestamp: ts,
                action: "music.pause",
                providedHash: sig,
                now: ts + 60
            )
        )
    }

    func testHeadGestureDetection() {
        let detector = GestureDetector()
        let t0 = Date(timeIntervalSince1970: 100)
        XCTAssertEqual(detector.feed(pitch: 0.55, yaw: 0.05, at: t0), .nod)
        XCTAssertNil(detector.feed(pitch: 0.55, yaw: 0.05, at: t0.addingTimeInterval(0.3)))
        XCTAssertEqual(detector.feed(pitch: 0.02, yaw: -0.6, at: t0.addingTimeInterval(1.5)), .shake)
    }

    func testStarkDiagnosticsAndTacticalPhrases() {
        let caps = CapabilitySet()
        XCTAssertEqual(CommandRouter.route(text: "EDITH status report", capabilities: caps), .diagnostics)
        XCTAssertEqual(CommandRouter.route(text: "EDITH kill the music", capabilities: caps), .music(.pause, target: .local))
        XCTAssertEqual(CommandRouter.route(text: "EDITH omega lock", capabilities: caps), .lockEdith)

        let spoken = StarkVoice.formatMusicResult(
            intent: .pause,
            trackTitle: "Starboy",
            artist: "The Weeknd",
            volumePercent: 65,
            target: .local,
            style: .starkTactical
        )
        XCTAssertTrue(spoken.contains("Boss"))
    }

    func testSiriStyleWakeAcknowledgeAndFollowUp() {
        let caps = CapabilitySet()
        XCTAssertEqual(CommandRouter.route(text: "Hey EDITH", capabilities: caps), .wakeAcknowledge)
        XCTAssertEqual(
            CommandRouter.route(text: "pause the song", capabilities: caps, inFollowUpWindow: true),
            .music(.pause, target: .local)
        )
    }
}
