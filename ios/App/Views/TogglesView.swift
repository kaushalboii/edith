import EdithCore
import SwiftUI

struct TogglesView: View {
    @ObservedObject var settings: PersonalSettings

    var body: some View {
        NavigationStack {
            List {
                Section("Active Now · Music & Personal Lock") {
                    ForEach(CapabilityKey.allCases.filter { $0.phase == .activeNow }) { key in
                        capabilityRow(key)
                    }
                }

                Section("Modular Next Phases (Ready to Expand)") {
                    ForEach(CapabilityKey.allCases.filter { $0.phase == .modularNext }) { key in
                        capabilityRow(key)
                    }
                }
            }
            .navigationTitle("EDITH Toggles")
        }
    }

    private func capabilityRow(_ key: CapabilityKey) -> some View {
        Toggle(isOn: Binding(
            get: { settings.capabilities[key] },
            set: { settings.setCapability(key, enabled: $0) }
        )) {
            VStack(alignment: .leading, spacing: 3) {
                Text(key.title)
                    .font(.body.weight(.semibold))
                Text(key.subtitle)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .tint(.cyan)
    }
}
