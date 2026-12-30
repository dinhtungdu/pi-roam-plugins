import AVFoundation

/// The page's microphone, recorded by the app: WebKit ends a page's own microphone when the app leaves the screen and gives
/// no new one until it is back, while an app may keep recording in the background. The page gets the sound as its
/// `getUserMedia` stream (the bridge in `Page`), in chunks of 16-bit samples at the rate it asks for.
final class Microphone {
    private let engine = AVAudioEngine()
    private var rate: Double = 0
    private var running = false
    /// Base64 of mono 16-bit samples, on the main queue.
    var heard: ((String) -> Void)?

    init() {
        // A call interrupts the recording, which goes on once it is over.
        NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            guard let self, self.running else { return }
            let kind = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init)
            guard kind == .ended, !self.engine.isRunning else { return }
            self.engine.inputNode.removeTap(onBus: 0)
            _ = self.begin()
        }
        // Headphones in or out stop the engine: it is started again, for the microphone there is now.
        NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            guard let self, self.running else { return }
            self.engine.inputNode.removeTap(onBus: 0)
            _ = self.begin()
        }
    }

    func start(rate: Double) -> Bool {
        if running { return true }
        guard AVAudioApplication.shared.recordPermission == .granted else { return false }
        self.rate = rate
        running = begin()
        return running
    }

    /// Sets the phone's audio up to record, and records.
    private func begin() -> Bool {
        let session = AVAudioSession.sharedInstance()
        do {
            // Mixed with others: on an iPhone the page's sound plays from WebKit's own process, which counts as another app,
            // and would otherwise stop the recording as soon as the page plays anything.
            try session.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP])
            try session.setActive(true)
            // No voice processing (echo cancellation): it would cancel only the app's own sound, not the page's, and on an
            // iPhone it interrupts the page's audio, which then records nothing.
            let input = engine.inputNode
            let from = input.outputFormat(forBus: 0)
            let rate = rate
            guard let to = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: rate, channels: 1, interleaved: true),
                  let converter = AVAudioConverter(from: from, to: to) else { return false }
            input.installTap(onBus: 0, bufferSize: 2048, format: from) { [weak self] buffer, _ in
                let room = AVAudioFrameCount(Double(buffer.frameLength) * rate / from.sampleRate) + 16
                guard let out = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: room) else { return }
                var given = false
                converter.convert(to: out, error: nil) { _, status in
                    if given { status.pointee = .noDataNow; return nil }
                    given = true
                    status.pointee = .haveData
                    return buffer
                }
                guard out.frameLength > 0, let samples = out.int16ChannelData else { return }
                let data = Data(bytes: samples[0], count: Int(out.frameLength) * 2).base64EncodedString()
                DispatchQueue.main.async { self?.heard?(data) }
            }
            engine.prepare()
            try engine.start()
            return true
        } catch {
            engine.inputNode.removeTap(onBus: 0)
            engine.stop()
            return false
        }
    }

    func stop() {
        guard running else { return }
        running = false
        engine.inputNode.removeTap(onBus: 0)
        // The audio session stays on: the page may still be speaking through it.
        engine.stop()
    }
}
