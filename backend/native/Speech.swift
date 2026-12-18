// One JSON utterance per line, framed mono Float32 samples on stdout.
// No transcript or generated audio is written to disk.
import AVFoundation
import Foundation

struct Request: Decodable {
    let text: String
    let voice: String
    let pace: Float
}
func frame(_ rate: UInt32, _ data: Data = Data()) {
    let header = [rate.littleEndian, UInt32(data.count).littleEndian]
    FileHandle.standardOutput.write(header.withUnsafeBytes { Data($0) })
    if !data.isEmpty { FileHandle.standardOutput.write(data) }
}
final class State: @unchecked Sendable {
    let lock = NSLock()
    var finished = false
}
let voices = AVSpeechSynthesisVoice.speechVoices()
while let line = readLine() {
    guard let req = try? JSONDecoder().decode(Request.self, from: Data(line.utf8)),
          let voice = voices.first(where: { $0.name == req.voice }) else {
        frame(0)
        continue
    }
    let synth = AVSpeechSynthesizer()
    let turn = AVSpeechUtterance(string: req.text)
    turn.voice = voice
    turn.rate = AVSpeechUtteranceDefaultSpeechRate * req.pace
    let done = DispatchSemaphore(value: 0)
    let state = State()
    synth.write(turn) { raw in
        state.lock.lock()
        defer { state.lock.unlock() }
        guard !state.finished else { return }
        guard let pcm = raw as? AVAudioPCMBuffer, pcm.frameLength > 0 else {
            state.finished = true
            frame(0)
            done.signal()
            return
        }

        let n = Int(pcm.frameLength)
        if let samples = pcm.floatChannelData {
            frame(UInt32(pcm.format.sampleRate), Data(bytes: samples[0], count: n * 4))
        } else if let samples = pcm.int16ChannelData {
            let floats = (0..<n).map { Float(samples[0][$0]) / 32768 }
            frame(UInt32(pcm.format.sampleRate), floats.withUnsafeBytes { Data($0) })
        }
    }
    defer { withExtendedLifetime(synth) {} }
    while done.wait(timeout: .now()) != .success {
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.005))
    }
}
