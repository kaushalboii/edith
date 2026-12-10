import SwiftUI
import UIKit

enum StarkPalette {
    static let obsidian = Color(red: 0.01, green: 0.02, blue: 0.04)
    static let panel = Color(red: 0.04, green: 0.08, blue: 0.14)
    static let cyan = Color(red: 0.0, green: 0.94, blue: 1.0)
    static let arcBlue = Color(red: 0.15, green: 0.58, blue: 1.0)
    static let amber = Color(red: 1.0, green: 0.69, blue: 0.13)
    static let emerald = Color(red: 0.06, green: 0.90, blue: 0.55)
    static let crimson = Color(red: 1.0, green: 0.20, blue: 0.33)
}

/// Multi-ring counter-rotating Stark Arc Reactor reactive to voice levels.
struct ArcReactorView: View {
    var active: Bool
    var level: Double = 0
    @State private var spinOuter = false
    @State private var spinInner = false

    var body: some View {
        GeometryReader { geo in
            let d = min(geo.size.width, geo.size.height)
            ZStack {
                Circle()
                    .fill(RadialGradient(
                        colors: [StarkPalette.cyan.opacity(active ? 0.28 : 0.08), .clear],
                        center: .center,
                        startRadius: 2,
                        endRadius: d * 0.52
                    ))

                // 60 degree precision ticks
                ForEach(0..<36, id: \.self) { i in
                    Rectangle()
                        .fill(StarkPalette.cyan.opacity(i % 3 == 0 ? (active ? 0.85 : 0.25) : 0.18))
                        .frame(width: i % 3 == 0 ? 2 : 1, height: i % 3 == 0 ? d * 0.055 : d * 0.03)
                        .offset(y: -d * 0.44)
                        .rotationEffect(.degrees(Double(i) * 10))
                }
                .rotationEffect(.degrees(spinOuter ? 360 : 0))
                .animation(active ? .linear(duration: 28).repeatForever(autoreverses: false) : .default, value: spinOuter)

                // Counter-rotating segmented arc ring
                Circle()
                    .trim(from: 0.06, to: 0.92)
                    .stroke(
                        AngularGradient(
                            colors: [StarkPalette.cyan, StarkPalette.arcBlue, .white, StarkPalette.cyan],
                            center: .center
                        ),
                        style: StrokeStyle(lineWidth: d * 0.04, lineCap: .round, dash: [14, 8])
                    )
                    .frame(width: d * 0.72, height: d * 0.72)
                    .opacity(active ? 0.95 : 0.32)
                    .rotationEffect(.degrees(spinInner ? -360 : 0))
                    .animation(active ? .linear(duration: 14).repeatForever(autoreverses: false) : .default, value: spinInner)

                // Inner glowing core
                Circle()
                    .fill(
                        RadialGradient(
                            colors: [.white, StarkPalette.cyan.opacity(active ? 0.9 : 0.35), .clear],
                            center: .center,
                            startRadius: 2,
                            endRadius: d * 0.24
                        )
                    )
                    .frame(width: d * 0.38, height: d * 0.38)
                    .scaleEffect(active ? 1 + min(0.28, level * 1.4) : 0.92)
                    .animation(.easeOut(duration: 0.16), value: level)
            }
            .frame(width: d, height: d)
        }
        .aspectRatio(1, contentMode: .fit)
        .onAppear {
            spinOuter = active
            spinInner = active
        }
        .onChange(of: active) {
            spinOuter = active
            spinInner = active
        }
    }
}

/// Precision Stark HUD corner reticles around tactical panels.
struct HudPanel<Content: View>: View {
    var borderColor: Color = StarkPalette.cyan.opacity(0.35)
    @ViewBuilder let content: Content

    var body: some View {
        content
            .padding(16)
            .background(StarkPalette.panel.opacity(0.92), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(borderColor, lineWidth: 1)
            )
            .overlay(alignment: .topLeading) { reticleCorner(top: true, left: true) }
            .overlay(alignment: .topTrailing) { reticleCorner(top: true, left: false) }
            .overlay(alignment: .bottomLeading) { reticleCorner(top: false, left: true) }
            .overlay(alignment: .bottomTrailing) { reticleCorner(top: false, left: false) }
    }

    private func reticleCorner(top: Bool, left: Bool) -> some View {
        Path { p in
            let len: CGFloat = 10
            let x0: CGFloat = left ? 0 : 12
            let y0: CGFloat = top ? 0 : 12
            let dx: CGFloat = left ? len : -len
            let dy: CGFloat = top ? len : -len
            p.move(to: CGPoint(x: x0 + dx, y: y0))
            p.addLine(to: CGPoint(x: x0, y: y0))
            p.addLine(to: CGPoint(x: x0, y: y0 + dy))
        }
        .stroke(StarkPalette.cyan, lineWidth: 1.5)
        .frame(width: 12, height: 12)
        .padding(6)
    }
}

struct StarkTelemetryStrip: View {
    let linkPeersCount: Int
    let musicOnline: Bool
    let shieldActive: Bool

    var batteryPercent: Int {
        UIDevice.current.isBatteryMonitoringEnabled = true
        let lvl = UIDevice.current.batteryLevel
        return lvl >= 0 ? Int((lvl * 100).rounded()) : 100
    }

    var body: some View {
        HStack(spacing: 8) {
            pill(label: "PWR", value: "\(batteryPercent)%", color: StarkPalette.cyan)
            pill(label: "ACOUSTICS", value: musicOnline ? "ARMED" : "OFF", color: musicOnline ? StarkPalette.emerald : StarkPalette.crimson)
            pill(label: "LINK", value: linkPeersCount > 0 ? "\(linkPeersCount) NODE" : "STANDBY", color: linkPeersCount > 0 ? StarkPalette.emerald : StarkPalette.amber)
            pill(label: "SHIELD", value: shieldActive ? "LOCKED" : "OPEN", color: shieldActive ? StarkPalette.cyan : StarkPalette.amber)
        }
    }

    private func pill(label: String, value: String, color: Color) -> some View {
        VStack(spacing: 2) {
            Text(label)
                .font(.system(size: 9, weight: .bold, design: .monospaced))
                .foregroundStyle(.secondary)
            Text(value)
                .font(.system(size: 10, weight: .heavy, design: .monospaced))
                .foregroundStyle(color)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 7)
        .background(StarkPalette.panel, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(color.opacity(0.3), lineWidth: 1))
    }
}
