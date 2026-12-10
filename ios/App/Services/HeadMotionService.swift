import CoreMotion
import EdithCore
import Foundation

typealias HeadMotion = HeadMotionService

/// Reads AirPods Pro / Max head motion for live 3D tracking, nod-to-confirm, and shake-to-cancel.
@MainActor
final class HeadMotionService: ObservableObject {
    @Published private(set) var isRunning = false
    @Published private(set) var lastGestureLabel = "Idle"

    var onGesture: ((HeadGesture) -> Void)?
    var onAttitude: ((CMAttitude) -> Void)?

    private let manager = CMHeadphoneMotionManager()
    private let detector = GestureDetector()
    private var baselinePitch: Double?
    private var baselineYaw: Double?

    var isSupported: Bool { manager.isDeviceMotionAvailable }

    func start() {
        guard !isRunning, manager.isDeviceMotionAvailable else { return }
        isRunning = true
        baselinePitch = nil
        baselineYaw = nil
        manager.startDeviceMotionUpdates(to: .main) { [weak self] motion, _ in
            guard let self, let motion else { return }
            self.onAttitude?(motion.attitude)

            let pitch = motion.attitude.pitch
            let yaw = motion.attitude.yaw
            if self.baselinePitch == nil {
                self.baselinePitch = pitch
                self.baselineYaw = yaw
                return
            }
            let dp = pitch - (self.baselinePitch ?? pitch)
            let dy = yaw - (self.baselineYaw ?? yaw)
            self.baselinePitch = (self.baselinePitch ?? pitch) * 0.94 + pitch * 0.06
            self.baselineYaw = (self.baselineYaw ?? yaw) * 0.94 + yaw * 0.06

            if let g = self.detector.feed(pitch: dp, yaw: dy) {
                self.lastGestureLabel = g == .nod ? "Nod" : "Shake"
                self.onGesture?(g)
            }
        }
    }

    func stop() {
        guard isRunning else { return }
        manager.stopDeviceMotionUpdates()
        isRunning = false
        lastGestureLabel = "Off"
    }
}
