import EdithCore
import Foundation
import Network

/// EDITH Link (iOS <-> Android): local Bonjour discovery + lightweight authenticated HTTP/JSON server & client.
@MainActor
final class EdithLinkService: ObservableObject {
    @Published private(set) var isListening = false
    @Published private(set) var peers: [LinkedDevice] = []
    @Published private(set) var lastLinkNote = "Not linked"

    var onRemoteCommand: ((String, String) async -> LinkCommandResponse)?
    var statusProvider: (() -> LinkStatusPayload)?

    private var listener: NWListener?
    private var browser: NWBrowser?
    private let settings: PersonalSettings
    private let port: UInt16 = 4848

    init(settings: PersonalSettings) {
        self.settings = settings
    }

    func start() {
        guard !isListening else { return }
        startServer()
        startBrowser()
        isListening = true
        lastLinkNote = "Advertising on _edith-link._tcp:\(port)"
    }

    func stop() {
        listener?.cancel()
        listener = nil
        browser?.cancel()
        browser = nil
        isListening = false
        lastLinkNote = "EDITH Link paused"
    }

    private func startServer() {
        guard let nwPort = NWEndpoint.Port(rawValue: port) else { return }
        do {
            let params = NWParameters.tcp
            let l = try NWListener(using: params, on: nwPort)
            l.service = NWListener.Service(name: settings.deviceName, type: "_edith-link._tcp")
            l.newConnectionHandler = { [weak self] conn in
                Task { @MainActor in
                    self?.handleConnection(conn)
                }
            }
            l.start(queue: .main)
            listener = l
        } catch {
            lastLinkNote = "Server error: \(error.localizedDescription)"
        }
    }

    private func startBrowser() {
        let b = NWBrowser(for: .bonjour(type: "_edith-link._tcp", domain: nil), using: .tcp)
        b.browseResultsChangedHandler = { [weak self] results, _ in
            Task { @MainActor in
                guard let self else { return }
                for result in results {
                    if case let .service(name, _, _, _) = result.endpoint,
                       name != self.settings.deviceName {
                        self.resolveEndpoint(result.endpoint, name: name)
                    }
                }
            }
        }
        b.start(queue: .main)
        browser = b
    }

    private func resolveEndpoint(_ endpoint: NWEndpoint, name: String) {
        let conn = NWConnection(to: endpoint, using: .tcp)
        conn.stateUpdateHandler = { [weak self] state in
            if case .ready = state,
               let remote = conn.currentPath?.remoteEndpoint,
               case let .hostPort(host, port) = remote {
                let hostStr = "\(host)".components(separatedBy: "%").first ?? "\(host)"
                let portInt = Int(port.rawValue)
                Task { @MainActor in
                    self?.upsertPeer(
                        LinkedDevice(
                            id: "\(hostStr):\(portInt)",
                            name: name,
                            platform: name.lowercased().contains("android") ? "android" : "peer",
                            host: hostStr,
                            port: portInt,
                            lastSeen: Date(),
                            lastPlayback: nil
                        )
                    )
                }
                conn.cancel()
            }
        }
        conn.start(queue: .main)
    }

    private func upsertPeer(_ peer: LinkedDevice) {
        if let idx = peers.firstIndex(where: { $0.id == peer.id }) {
            peers[idx].lastSeen = Date()
            peers[idx].name = peer.name
        } else {
            peers.append(peer)
        }
        lastLinkNote = "Discovered \(peer.name) (\(peer.host))"
    }

    private func handleConnection(_ conn: NWConnection) {
        conn.start(queue: .main)
        conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, _, _ in
            guard let self, let data, let raw = String(data: data, encoding: .utf8) else {
                conn.cancel()
                return
            }
            Task { @MainActor in
                let responseData = await self.processHTTPRequest(raw)
                conn.send(content: responseData, completion: .contentProcessed { _ in
                    conn.cancel()
                })
            }
        }
    }

    private func processHTTPRequest(_ raw: String) async -> Data {
        let parts = raw.components(separatedBy: "\r\n\r\n")
        let headerLines = (parts.first ?? "").components(separatedBy: "\r\n")
        let requestLine = headerLines.first ?? ""
        let body = parts.dropFirst().joined(separator: "\r\n\r\n")

        if requestLine.hasPrefix("GET /status") {
            let status = statusProvider?() ?? LinkStatusPayload(
                protocolVersion: "edith-link/v1",
                deviceName: settings.deviceName,
                platform: "ios",
                locked: true,
                musicControlEnabled: settings.capabilities[.musicControl],
                playback: .empty
            )
            let json = (try? JSONEncoder().encode(status)) ?? Data("{}".utf8)
            return httpResponse(status: "200 OK", body: json)
        }

        if requestLine.hasPrefix("POST /command"),
           let bodyData = body.data(using: .utf8),
           let cmd = try? JSONDecoder().decode(LinkCommandPayload.self, from: bodyData) {
            let verified = OwnerSecurity.verifyLinkPayload(
                pairingSecret: settings.pairingSecret,
                timestamp: cmd.timestamp,
                action: cmd.action,
                argument: cmd.argument,
                providedHash: cmd.tokenHash
            )
            guard verified else {
                let denied = LinkCommandResponse(ok: false, message: "Invalid or expired pairing token.", playback: nil)
                let json = (try? JSONEncoder().encode(denied)) ?? Data()
                return httpResponse(status: "403 Forbidden", body: json)
            }
            let result = await onRemoteCommand?(cmd.action, cmd.argument)
                ?? LinkCommandResponse(ok: false, message: "No command handler.", playback: nil)
            let json = (try? JSONEncoder().encode(result)) ?? Data()
            return httpResponse(status: result.ok ? "200 OK" : "403 Forbidden", body: json)
        }

        return httpResponse(status: "404 Not Found", body: Data("{\"ok\":false}".utf8))
    }

    private func httpResponse(status: String, body: Data) -> Data {
        var header = "HTTP/1.1 \(status)\r\n"
        header += "Content-Type: application/json\r\n"
        header += "Content-Length: \(body.count)\r\n"
        header += "Connection: close\r\n\r\n"
        var out = Data(header.utf8)
        out.append(body)
        return out
    }

    // MARK: Outgoing Peer Calls

    func sendCommand(action: String, argument: String = "", toPlatform: String? = nil) async -> LinkCommandResponse {
        guard !settings.pairingSecret.isEmpty else {
            return LinkCommandResponse(ok: false, message: "Set a personal pairing code in EDITH Link first.", playback: nil)
        }

        guard let targetURL = resolveTargetURL(preferredPlatform: toPlatform) else {
            return LinkCommandResponse(ok: false, message: "No linked phone reachable. Check Wi-Fi or enter its IP in EDITH Link.", playback: nil)
        }

        let ts = Int64(Date().timeIntervalSince1970)
        let hash = OwnerSecurity.signLinkPayload(
            pairingSecret: settings.pairingSecret,
            timestamp: ts,
            action: action,
            argument: argument
        )
        let payload = LinkCommandPayload(
            deviceId: settings.deviceId,
            deviceName: settings.deviceName,
            platform: "ios",
            timestamp: ts,
            tokenHash: hash,
            action: action,
            argument: argument
        )

        var req = URLRequest(url: targetURL.appendingPathComponent("command"))
        req.httpMethod = "POST"
        req.timeoutInterval = 5
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONEncoder().encode(payload)

        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            if let decoded = try? JSONDecoder().decode(LinkCommandResponse.self, from: data) {
                lastLinkNote = decoded.message
                return decoded
            }
            return LinkCommandResponse(ok: false, message: "Unexpected response from linked phone.", playback: nil)
        } catch {
            return LinkCommandResponse(ok: false, message: "Could not reach linked phone: \(error.localizedDescription)", playback: nil)
        }
    }

    func pingManualPeer() async -> String {
        guard let url = resolveTargetURL(preferredPlatform: nil) else {
            return "Enter your Android phone's IP address first."
        }
        var req = URLRequest(url: url.appendingPathComponent("status"))
        req.timeoutInterval = 4
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            if let status = try? JSONDecoder().decode(LinkStatusPayload.self, from: data) {
                lastLinkNote = "Connected to \(status.deviceName) (\(status.playback.title))"
                return lastLinkNote
            }
            return "Peer responded, but payload was invalid."
        } catch {
            return "Connection failed: \(error.localizedDescription)"
        }
    }

    private func resolveTargetURL(preferredPlatform: String?) -> URL? {
        if !settings.relayURL.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
           let url = URL(string: settings.relayURL.trimmingCharacters(in: .whitespacesAndNewlines)) {
            return url
        }
        if let peer = peers.first(where: { preferredPlatform == nil || $0.platform == preferredPlatform }) {
            return URL(string: "http://\(peer.host):\(peer.port)")
        }
        let host = settings.manualPeerHost.trimmingCharacters(in: .whitespacesAndNewlines)
        if !host.isEmpty {
            return URL(string: "http://\(host):\(settings.manualPeerPort)")
        }
        return nil
    }
}
