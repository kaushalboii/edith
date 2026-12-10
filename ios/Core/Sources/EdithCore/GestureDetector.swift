import Foundation

public enum HeadGesture: Equatable, Sendable {
    case nod
    case shake
}

/// Detects deliberate nods (pitch) and shakes (yaw) from AirPods head motion samples.
public final class GestureDetector {
    private var lastTrigger = Date.distantPast
    private let cooldown: TimeInterval = 1.2

    public init() {}

    public func feed(pitch: Double, yaw: Double, sensitivity: Double = 1.0, at now: Date = Date()) -> HeadGesture? {
        guard now.timeIntervalSince(lastTrigger) >= cooldown else { return nil }
        let threshold = max(0.22, 0.42 / max(0.4, sensitivity))
        if abs(pitch) >= threshold && abs(pitch) > abs(yaw) * 1.3 {
            lastTrigger = now
            return .nod
        }
        if abs(yaw) >= threshold && abs(yaw) > abs(pitch) * 1.3 {
            lastTrigger = now
            return .shake
        }
        return nil
    }
}
