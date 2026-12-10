import AVFoundation
import Foundation
import Speech

/// Continuous speech recognizer using SFSpeechRecognizer + AVAudioEngine.
/// Drops mic audio while EDITH speaks so she never transcribes her own confirmations.
final class VoiceListener: ObservableObject {
    @Published private(set) var isRunning = false
    @Published private(set) var partialText = ""
    @Published private(set) var status = "Off"
    @Published private(set) var level: Float = 0

    var onSegment: ((String) -> Void)?
    var onProblem: ((String) -> Void)?

    private let engine = AVAudioEngine()
    private var recognizer: SFSpeechRecognizer?
    private var task: SFSpeechRecognitionTask?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private let lock = NSLock()
    private var _suppressed = false
    private var generation = 0
    private var lastText = ""
    private var lastChange = Date()
    private var taskStart = Date()
    private var ticker: Timer?
    private var localeID = "en-US"

    var suppressed: Bool {
        get { lock.lock(); defer { lock.unlock() }; return _suppressed }
        set {
            lock.lock()
            _suppressed = newValue
            lock.unlock()
            if newValue {
                DispatchQueue.main.async { [weak self] in
                    self?.lastText = ""
                    self?.partialText = ""
                }
            }
        }
    }

    func start(localeID: String = "en-US") {
        guard !isRunning else { return }
        self.localeID = localeID
        SFSpeechRecognizer.requestAuthorization { [weak self] auth in
            guard let self else { return }
            guard auth == .authorized else {
                DispatchQueue.main.async {
                    self.onProblem?("Speech recognition permission denied. Enable it in Settings.")
                }
                return
            }
            AVAudioApplication.requestRecordPermission { [weak self] micGranted in
                guard let self else { return }
                guard micGranted else {
                    DispatchQueue.main.async {
                        self.onProblem?("Microphone permission denied. Enable it in Settings.")
                    }
                    return
                }
                DispatchQueue.main.async {
                    self.beginEngine()
                }
            }
        }
    }

    func stop() {
        guard isRunning else { return }
        isRunning = false
        status = "Off"
        ticker?.invalidate()
        ticker = nil
        generation += 1
        request?.endAudio()
        request = nil
        task?.cancel()
        task = nil
        engine.inputNode.removeTap(onBus: 0)
        if engine.isRunning {
            engine.stop()
        }
        partialText = ""
        lastText = ""
    }

    private func beginEngine() {
        guard let rec = SFSpeechRecognizer(locale: Locale(identifier: localeID)) else {
            onProblem?("Speech recognition does not support \(localeID).")
            return
        }
        recognizer = rec
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
            guard let self, !self.suppressed else { return }
            if let data = buffer.floatChannelData?[0] {
                let count = Int(buffer.frameLength)
                var sum: Float = 0
                for i in 0..<count {
                    let s = data[i]
                    sum += s * s
                }
                let rms = count > 0 ? sqrt(sum / Float(count)) : 0
                DispatchQueue.main.async { self.level = min(1, rms * 6) }
            }
            self.lock.lock()
            let req = self.request
            self.lock.unlock()
            req?.append(buffer)
        }

        engine.prepare()
        do {
            try engine.start()
        } catch {
            input.removeTap(onBus: 0)
            onProblem?("Could not start audio engine: \(error.localizedDescription)")
            return
        }

        isRunning = true
        status = "Listening"
        startRecognitionTask()
        ticker?.invalidate()
        ticker = Timer.scheduledTimer(withTimeInterval: 0.15, repeats: true) { [weak self] _ in
            self?.tick()
        }
    }

    private func startRecognitionTask() {
        task?.cancel()
        request?.endAudio()
        generation += 1
        let gen = generation

        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        if recognizer?.supportsOnDeviceRecognition == true {
            req.requiresOnDeviceRecognition = true
        }
        lock.lock()
        request = req
        lock.unlock()

        lastText = ""
        lastChange = Date()
        taskStart = Date()

        task = recognizer?.recognitionTask(with: req) { [weak self] result, error in
            guard let self else { return }
            DispatchQueue.main.async {
                guard self.generation == gen, self.isRunning else { return }
                if let result {
                    let transcript = result.bestTranscription.formattedString
                    if !self.suppressed, transcript != self.lastText {
                        self.lastText = transcript
                        self.partialText = transcript
                        self.lastChange = Date()
                    }
                    if result.isFinal {
                        self.commitCurrent()
                        self.startRecognitionTask()
                    }
                } else if error != nil {
                    if self.isRunning {
                        self.startRecognitionTask()
                    }
                }
            }
        }
    }

    private func tick() {
        guard isRunning else { return }
        let now = Date()
        if !lastText.isEmpty && now.timeIntervalSince(lastChange) >= 0.95 {
            commitCurrent()
            startRecognitionTask()
        } else if now.timeIntervalSince(taskStart) >= 45 {
            commitCurrent()
            startRecognitionTask()
        }
    }

    private func commitCurrent() {
        let text = lastText.trimmingCharacters(in: .whitespacesAndNewlines)
        lastText = ""
        partialText = ""
        guard !text.isEmpty else { return }
        onSegment?(text)
    }
}
