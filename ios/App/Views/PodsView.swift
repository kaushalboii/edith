import SwiftUI

struct PodsView: View {
    @ObservedObject var coordinator: EdithCoordinator

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    ZStack {
                        Aura(on: coordinator.headMotion.isRunning, level: Double(coordinator.listener.level))
                            .frame(width: 300, height: 300)
                        AirPodsView(model: AirPodsStage.shared.scene)
                            .frame(height: 260)
                    }

                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            Label("Head Motion", systemImage: "airpods.pro")
                                .font(.headline)
                            Spacer()
                            Text(coordinator.headMotion.isSupported ? (coordinator.headMotion.isRunning ? "TRACKING" : "STANDBY") : "UNAVAILABLE")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(coordinator.headMotion.isRunning ? Theme.green : .secondary)
                        }

                        Text("Last gesture: \(coordinator.headMotion.lastGestureLabel)")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)

                        Button("Recenter Straight Ahead") {
                            AirPodsStage.shared.recenter()
                        }
                        .buttonStyle(.bordered)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(18)
                    .surface(cornerRadius: 24)
                }
                .padding()
            }
            .background(Backdrop())
            .navigationTitle("AirPods")
        }
    }
}
