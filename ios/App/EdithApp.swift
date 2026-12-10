import SwiftUI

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
            if coordinator.isEffectivelyLocked {
                OwnerLockView(settings: settings, auth: auth)
                    .preferredColorScheme(.dark)
            } else {
                TabView {
                    DashboardView(coordinator: coordinator)
                        .tabItem { Label("EDITH", systemImage: "waveform") }

                    TogglesView(settings: settings)
                        .tabItem { Label("Toggles", systemImage: "switch.2") }

                    LinkView(coordinator: coordinator)
                        .tabItem { Label("Link", systemImage: "link") }

                    SettingsView(settings: settings, auth: auth)
                        .tabItem { Label("Settings", systemImage: "gearshape") }
                }
                .tint(.cyan)
                .preferredColorScheme(.dark)
            }
        }
    }
}
