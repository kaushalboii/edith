import SwiftUI

/// EDITH's look from edith-airpods: pure black canvas, Apple system colours, and full-spectrum aura.
enum Theme {
    static let accent = Color.white
    static let ink = Color.white
    static let canvas = Color.black
    static let card = Color(white: 0.11)
    static let cardRaised = Color(white: 0.15)
    static let hairline = Color.white.opacity(0.08)
    static let fill = Color.white.opacity(0.08)

    static let blue = Color(uiColor: .systemBlue)
    static let red = Color(uiColor: .systemRed)
    static let green = Color(uiColor: .systemGreen)
    static let orange = Color(uiColor: .systemOrange)
    static let purple = Color(uiColor: .systemPurple)
    static let cyan = Color(uiColor: .systemCyan)

    static let spectrum: [Color] = [
        Color(red: 0.20, green: 0.55, blue: 1.00),
        Color(red: 0.62, green: 0.36, blue: 1.00),
        Color(red: 1.00, green: 0.33, blue: 0.62),
        Color(red: 1.00, green: 0.58, blue: 0.20),
        Color(red: 0.30, green: 0.85, blue: 1.00),
    ]

    static let spring = Animation.spring(response: 0.45, dampingFraction: 0.82)
    static let snappy = Animation.spring(response: 0.28, dampingFraction: 0.72)
}

struct Backdrop: View {
    var body: some View {
        ZStack {
            Theme.canvas
            RadialGradient(
                colors: [Color.white.opacity(0.07), .clear],
                center: .top,
                startRadius: 0,
                endRadius: 520
            )
        }
        .ignoresSafeArea()
    }
}

extension View {
    @ViewBuilder
    func surface(cornerRadius: CGFloat = 24, tint: Color? = nil) -> some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        if #available(iOS 26.0, *) {
            self.glassEffect(tint.map { Glass.regular.tint($0.opacity(0.18)) } ?? .regular, in: shape)
        } else {
            self
                .background(Theme.card, in: shape)
                .overlay(shape.strokeBorder(Theme.hairline, lineWidth: 1))
        }
    }
}

@main
struct EdithApp: App {
    @StateObject private var settings: PersonalSettings
    @StateObject private var auth: OwnerAuthService
    @StateObject private var coordinator: EdithCoordinator

    init() {
        let s = PersonalSettings()
        let a = OwnerAuthService(settings: s)
        let c = EdithCoordinator(settings: s, auth: a)
        _settings = StateObject(wrappedValue: s)
        _auth = StateObject(wrappedValue: a)
        _coordinator = StateObject(wrappedValue: c)
    }

    var body: some Scene {
        WindowGroup {
            Group {
                if coordinator.isEffectivelyLocked {
                    OwnerLockView(settings: settings, auth: auth)
                } else {
                    TabView {
                        DashboardView(coordinator: coordinator)
                            .tabItem { Label("EDITH", systemImage: "sparkles") }

                        PodsView(coordinator: coordinator)
                            .tabItem { Label("AirPods", systemImage: "airpods.pro") }

                        TogglesView(settings: settings)
                            .tabItem { Label("Toggles", systemImage: "switch.2") }

                        LinkView(coordinator: coordinator)
                            .tabItem { Label("Link", systemImage: "link") }

                        SettingsView(settings: settings, auth: auth)
                            .tabItem { Label("Settings", systemImage: "gearshape.fill") }
                    }
                    .overlay {
                        EdgeGlow(active: coordinator.isActive && !coordinator.isSleeping, thinking: false)
                    }
                    .onAppear {
                        AirPodsStage.shared.attach(coordinator.headMotion)
                    }
                }
            }
            .tint(Theme.accent)
            .toggleStyle(SwitchToggleStyle(tint: Theme.green))
            .preferredColorScheme(.dark)
        }
    }
}
