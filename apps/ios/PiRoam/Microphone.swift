import AVFoundation

/// The page's microphone, recorded by the app: WebKit ends a page's own microphone when the app leaves the screen and gives
/// no new one until it is back, while an app may keep recording in the background. The page gets the sound as its
/// `getUserMedia` stream (the bridge in `Page`), in chunks of 16-bit samples at the rate it asks for.
final class Microphone {
    private let engine = AVAudioEngine()
    private var running = false
    /// Base64 of mono 16-bit samples, on the main queue.
    var heard: ((String) -> Void)?

    func start(rate: Double, echoCancellation: Bool) -> Bool {
        if running { return true }
        guard AVAudioApplication.shared.recordPermission == .granted else { return false }
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP])
            try session.setActive(true)
            let input = engine.inputNode
            // Takes the app's own sound (the agent's speech) out of the microphone, as the browser's echo cancellation does.
            try? input.setVoiceProcessingEnabled(echoCancellation)
            let from = input.outputFormat(forBus: 0)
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
            running = true
            return true
        } catch {
            stop()
            return false
        }
    }

    func stop() {
        guard running else { return }
        running = false
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
