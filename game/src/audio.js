// All of SOWSTONE's sound is synthesised on the fly: no files, no network.
export class Sfx {
  constructor() {
    this.ctx = null;
  }

  wake() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, { type = 'sine', gain = 0.4, slide = 0, delay = 0 } = {}) {
    const ctx = this.wake();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur = 0.16, gain = 0.35, low = 900) {
    const ctx = this.wake();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(t0);
  }

  mine() { this.noise(0.12, 0.3, 720); }
  place() { this.noise(0.07, 0.22, 1400); this.tone(180, 0.07, { type: 'triangle', gain: 0.18 }); }
  seed() { this.tone(880, 0.14, { gain: 0.24 }); this.tone(1320, 0.2, { gain: 0.18, delay: 0.07 }); }
  plant() {
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', gain: 0.2, delay: i * 0.07 }));
  }
  win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.7, { type: 'sine', gain: 0.24, delay: i * 0.11 }));
  }
  lose() {
    [330, 262, 196, 147].forEach((f, i) => this.tone(f, 0.6, { type: 'sine', gain: 0.24, delay: i * 0.16 }));
  }
  fall() { this.tone(520, 0.5, { type: 'triangle', gain: 0.18, slide: -380 }); }
}
