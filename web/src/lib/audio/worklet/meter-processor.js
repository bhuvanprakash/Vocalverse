// Real-time RMS mouth-level AudioWorklet processor (runs off main thread).
class MeterProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frames = 0;
    this.acc = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (input && input[0]) {
      const ch = input[0];
      let sum = 0;
      for (let i = 0; i < ch.length; i += 1) sum += ch[i] * ch[i];
      this.acc += Math.sqrt(sum / ch.length);
      this.frames += 1;
      if (this.frames >= 4) {
        this.port.postMessage({ rms: Math.min(1, this.acc / this.frames) });
        this.acc = 0;
        this.frames = 0;
      }
    }
    return true;
  }
}

registerProcessor("vocalverse-meter", MeterProcessor);
