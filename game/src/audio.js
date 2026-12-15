// Synthesized WebAudio sounds — no audio files. A soft market-night palette:
// pentatonic chimes for finds, a low buzz for misses, little jingles for
// level clear / win / lose.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.findStep = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type, gain, delay, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain || 0.16, t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  click() {
    this.tone(660, 0.07, 'triangle', 0.1);
  }

  // The chime climbs the pentatonic scale with the combo streak, so a long
  // chain of finds literally sounds higher and higher.
  find(streak) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760];
    const step = Math.min(streak || 0, scale.length - 1);
    const base = scale[step];
    this.findStep += 1;
    this.tone(base, 0.32, 'sine', 0.2);
    this.tone(base * 1.5, 0.26, 'sine', 0.12, 0.06);
    this.tone(base * 2, 0.2, 'triangle', 0.07, 0.12);
    if ((streak || 0) >= 3) this.tone(base * 2.5, 0.3, 'triangle', 0.09, 0.16);
  }

  miss() {
    this.tone(150, 0.24, 'sawtooth', 0.1, 0, 96);
    this.tone(106, 0.24, 'square', 0.05, 0.02, 80);
  }

  hint() {
    this.tone(1318.5, 0.4, 'sine', 0.1);
    this.tone(1760, 0.45, 'sine', 0.08, 0.09);
    this.tone(2349, 0.5, 'sine', 0.05, 0.18);
  }

  levelClear() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.16, i * 0.11));
  }

  win() {
    [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.5].forEach((f, i) =>
      this.tone(f, 0.55, 'triangle', 0.17, i * 0.13));
    this.tone(1568, 0.9, 'sine', 0.14, 0.95);
  }

  lose() {
    [392, 329.63, 261.63].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.14, i * 0.18));
  }
}
