import SwiftUI

struct LinkView: View {
    @ObservedObject var coordinator: EdithCoordinator
    @State private var testStatus = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Cross-Device Pairing (iOS <-> Android)") {
                    SecureField("Personal Pairing Code / Secret", text: $coordinator.settings.pairingSecret)
                    TextField("This Device Name", text: $coordinator.settings.deviceName)
                    Toggle("Allow Remote Commands While Locked", isOn: $coordinator.settings.allowRemoteWhileLocked)
                }

                Section("Android Peer Connection") {
                    TextField("Android IP Address (e.g. 192.168.1.42)", text: $coordinator.settings.manualPeerHost)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                    TextField("Port (default 4848)", value: $coordinator.settings.manualPeerPort, format: .number)
                        .keyboardType(.numberPad)
                    TextField("Optional Relay URL (off-Wi-Fi)", text: $coordinator.settings.relayURL)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)

                    Button("Test Connection to Android") {
                        Task { testStatus = await coordinator.link.pingManualPeer() }
                    }

                    if !testStatus.isEmpty {
                        Text(testStatus)
                            .font(.caption)
                            .foregroundStyle(.cyan)
                    }
                }

                Section("Discovered Nearby Peers") {
                    if coordinator.link.peers.isEmpty {
                        Text(coordinator.link.lastLinkNote)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(coordinator.link.peers) { peer in
                            VStack(alignment: .leading) {
                                Text(peer.name).font(.headline)
                                Text("\(peer.platform.uppercased()) · \(peer.host):\(peer.port)")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                }

                Section("Quick Remote Music Test (iPhone -> Android)") {
                    Button("Pause Song on Android") {
                        Task { await coordinator.submitManualCommand("pause the song on my android") }
                    }
                    Button("Play Song on Android") {
                        Task { await coordinator.submitManualCommand("play music on my android") }
                    }
                    Button("Next Song on Android") {
                        Task { await coordinator.submitManualCommand("next song on my android") }
                    }
                }
            }
            .navigationTitle("EDITH Link")
        }
    }
}
