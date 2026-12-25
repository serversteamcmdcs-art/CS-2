// Downsample mono capture into 50 ms frames. No local microphone monitoring.
class VoiceFrames extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(800);
    this.offset = this.phase = this.total = this.count = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      this.total += sample;
      this.count++;
      this.phase += 16000;
      if (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        this.frame[this.offset++] =
          Math.max(-1, Math.min(1, this.total / this.count)) * 32767;
        this.total = this.count = 0;
        if (this.offset === this.frame.length) {
          this.port.postMessage(new Uint8Array(this.frame.buffer));
          this.offset = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("voice-frames", VoiceFrames);
