import AVFoundation
import Foundation

/// Owns the iOS audio session and spoken action narration ("says what I do").
final class AudioService: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    @Published private(set) var isSpeaking = false
    var onSpeakingChanged: ((Bool) -> Void)?

    private let synth = AVSpeechSynthesizer()
    private var keepAlivePlayer: AVAudioPlayer?
    private var chimePlayer: AVAudioPlayer?

    override init() {
        super.init()
        synth.delegate = self
    }

    func configureSession() -> Bool {
        let session = AVAudioSession.sharedInstance()
        let attempts: [AVAudioSession.CategoryOptions] = [
            [.mixWithOthers, .allowBluetooth, .allowBluetoothA2DP],
            [.mixWithOthers, .allowBluetoothA2DP],
            [.mixWithOthers, .defaultToSpeaker]
        ]
        for opts in attempts {
            do {
                try session.setCategory(.playAndRecord, mode: .default, options: opts)
                try session.setActive(true)
                return true
            } catch {
                continue
            }
        }
        return false
    }

    func startKeepAlive() {
        guard keepAlivePlayer == nil else { return }
        guard let player = try? AVAudioPlayer(data: Self.silentWAV(seconds: 2)) else { return }
        player.numberOfLoops = -1
        player.volume = 0
        player.play()
        keepAlivePlayer = player
    }

    func stopKeepAlive() {
        keepAlivePlayer?.stop()
        keepAlivePlayer = nil
    }

    func speak(_ text: String, rate: Double = 0.52) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        if synth.isSpeaking {
            synth.stopSpeaking(at: .immediate)
        }
        playGlassesChime()
        let utterance = AVSpeechUtterance(string: trimmed)
        utterance.rate = Float(min(max(rate, 0.35), 0.65))
        utterance.pitchMultiplier = 1.04
        utterance.voice = Self.preferredEdithVoice()
        setSpeaking(true)
        synth.speak(utterance)
    }

    private func playGlassesChime() {
        guard let player = try? AVAudioPlayer(data: Self.glassesChimeWAV()) else { return }
        player.volume = 0.25
        player.play()
        chimePlayer = player
    }

    /// Selects Apple's highest-quality female neural/enhanced voice for E.D.I.T.H.
    private static func preferredEdithVoice() -> AVSpeechSynthesisVoice? {
        let preferredNames = ["ava", "zoe", "samantha", "allison", "serena", "nicky"]
        let englishVoices = AVSpeechSynthesisVoice.speechVoices().filter {
            $0.language.hasPrefix("en")
        }
        let sorted = englishVoices.sorted { a, b in
            let aScore = (a.quality == .premium ? 20 : (a.quality == .enhanced ? 10 : 0))
                + (preferredNames.contains(where: { a.name.lowercased().contains($0) }) ? 5 : 0)
            let bScore = (b.quality == .premium ? 20 : (b.quality == .enhanced ? 10 : 0))
                + (preferredNames.contains(where: { b.name.lowercased().contains($0) }) ? 5 : 0)
            return aScore > bScore
        }
        return sorted.first ?? AVSpeechSynthesisVoice(language: "en-US")
    }

    private static func glassesChimeWAV() -> Data {
        let sampleRate = 22050
        let duration = 0.09
        let numSamples = Int(Double(sampleRate) * duration)
        let dataSize = numSamples * 2
        var data = Data(capacity: 44 + dataSize)
        func appendLE<T: FixedWidthInteger>(_ v: T) {
            var le = v.littleEndian
            data.append(Data(bytes: &le, count: MemoryLayout<T>.size))
        }
        data.append(contentsOf: "RIFF".utf8)
        appendLE(UInt32(36 + dataSize))
        data.append(contentsOf: "WAVEfmt ".utf8)
        appendLE(UInt32(16))
        appendLE(UInt16(1))
        appendLE(UInt16(1))
        appendLE(UInt32(sampleRate))
        appendLE(UInt32(sampleRate * 2))
        appendLE(UInt16(2))
        appendLE(UInt16(16))
        data.append(contentsOf: "data".utf8)
        appendLE(UInt32(dataSize))
        for i in 0..<numSamples {
            let t = Double(i) / Double(sampleRate)
            let env = 1.0 - (Double(i) / Double(numSamples))
            let freq = 880.0 + (440.0 * (Double(i) / Double(numSamples)))
            let sample = Int16(sin(2.0 * .pi * freq * t) * env * 14000.0)
            appendLE(sample)
        }
        return data
    }

    func stopSpeaking() {
        synth.stopSpeaking(at: .immediate)
        setSpeaking(false)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
            guard let self else { return }
            if !self.synth.isSpeaking {
                self.setSpeaking(false)
            }
        }
    }

    private func setSpeaking(_ value: Bool) {
        DispatchQueue.main.async { [weak self] in
            guard let self, self.isSpeaking != value else { return }
            self.isSpeaking = value
            self.onSpeakingChanged?(value)
        }
    }

    private static func silentWAV(seconds: Int) -> Data {
        let sampleRate = 8000
        let numSamples = sampleRate * seconds
        let dataSize = numSamples * 2
        var data = Data(capacity: 44 + dataSize)
        func appendLE<T: FixedWidthInteger>(_ v: T) {
            var le = v.littleEndian
            data.append(Data(bytes: &le, count: MemoryLayout<T>.size))
        }
        data.append(contentsOf: "RIFF".utf8)
        appendLE(UInt32(36 + dataSize))
        data.append(contentsOf: "WAVEfmt ".utf8)
        appendLE(UInt32(16))
        appendLE(UInt16(1))
        appendLE(UInt16(1))
        appendLE(UInt32(sampleRate))
        appendLE(UInt32(sampleRate * 2))
        appendLE(UInt16(2))
        appendLE(UInt16(16))
        data.append(contentsOf: "data".utf8)
        appendLE(UInt32(dataSize))
        data.append(Data(count: dataSize))
        return data
    }
}
