// Accumulate 20 ms mono frames at the AudioContext's 16 kHz rate.
class PCM extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(320);
    this.index = 0;
  }
  process(inputs) {
    for (const sample of inputs[0][0] ?? []) {
      this.frame[this.index++] = Math.max(
        -32768,
        Math.min(32767, Math.round(sample * 32768)),
      );
      if (this.index === 320) {
        this.port.postMessage(this.frame.buffer, [this.frame.buffer]);
        this.frame = new Int16Array(320);
        this.index = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm", PCM);
