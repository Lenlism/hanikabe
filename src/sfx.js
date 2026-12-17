// WebAudio で合成する簡易効果音
export class Sfx {
  constructor() {
    this.ctx = null;
    this.volume = 0.7;
  }
  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v * 0.7;
  }
  resume() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume * 0.7;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  #noise(dur, freq, q, vol, type = 'lowpass') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur);
  }
  #tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur);
  }
  swing() { this.#noise(0.08, 1800, 0.8, 0.12, 'bandpass'); }
  whoosh() { this.#noise(0.12, 900, 0.7, 0.1, 'bandpass'); }
  hit(crit) {
    this.#tone(crit ? 180 : 140, 45, 0.18, 0.8);
    this.#noise(0.12, crit ? 2500 : 1500, 0.5, 0.5);
    if (crit) this.#tone(1200, 600, 0.12, 0.15, 'square');
  }
  crumble() {
    this.#tone(90, 30, 0.5, 0.9);
    this.#noise(0.7, 700, 0.4, 0.7);
  }
  pickup(fill = 0) { this.#tone(700 + fill * 600, 1100 + fill * 700, 0.07, 0.12, 'triangle'); }
  cash() {
    [1320, 1760, 2093].forEach((f, i) => this.#tone(f, f, 0.12, 0.15, 'square', i * 0.06));
    this.#noise(0.2, 5000, 0.5, 0.1, 'highpass');
  }
  buy() { [660, 990].forEach((f, i) => this.#tone(f, f * 1.01, 0.1, 0.18, 'triangle', i * 0.07)); }
  error() { this.#tone(220, 180, 0.15, 0.2, 'square'); }
  spin() { this.#noise(0.45, 1200, 1.5, 0.35, 'bandpass'); this.#tone(300, 900, 0.4, 0.15, 'sawtooth'); }
  slide(dur) { this.#tone(900, 200, dur, 0.06, 'sine'); this.#noise(dur, 2500, 2, 0.08, 'bandpass'); }
  splash() { this.#noise(0.5, 1500, 0.4, 0.6); this.#tone(400, 120, 0.2, 0.2); }
  hop() { this.#tone(300, 700, 0.15, 0.15, 'triangle'); }
  clank() { this.#tone(1800, 1500, 0.12, 0.12, 'square'); this.#tone(2600, 2400, 0.08, 0.06, 'triangle'); }
  charge() { this.#tone(120, 900, 1.2, 0.2, 'sawtooth'); this.#noise(1.2, 800, 1, 0.15, 'bandpass'); }
  dash() { this.#noise(0.8, 600, 0.5, 0.6); this.#tone(200, 60, 0.8, 0.5); }
  freeze() { this.#tone(1800, 2600, 0.25, 0.08, 'sine'); this.#noise(0.25, 6000, 1, 0.06, 'highpass'); }
  zap() { this.#noise(0.35, 3000, 2, 0.25, 'bandpass'); this.#tone(80, 1600, 0.2, 0.08, 'sawtooth'); }
  beam() { this.#tone(1400, 300, 0.35, 0.15, 'square'); this.#noise(0.3, 2000, 1, 0.2, 'bandpass'); }
  /** 連鎖崩壊: 回数が増えるほど高い音 */
  chain(n) {
    const f = 330 * 2 ** (Math.min(n, 14) / 7);
    this.#tone(f, f * 1.5, 0.16, 0.16, 'triangle');
    this.#tone(f * 2, f * 2.2, 0.1, 0.06, 'square', 0.03);
    this.#noise(0.2, 1800 + n * 200, 0.7, 0.25, 'bandpass');
  }
  /** ハチの羽音 */
  buzz(dur = 1.2, vol = 0.12) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(), g = this.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 150;
    lfo.frequency.value = 28; lg.gain.value = 30;
    lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); lfo.start(t); o.stop(t + dur); lfo.stop(t + dur);
  }
  talk() { this.#tone(820 + Math.random() * 200, 700, 0.05, 0.08, 'triangle'); }
  click() { this.#tone(900, 1100, 0.05, 0.1, 'triangle'); }
  reel(dur) { this.#tone(500, 1400, dur, 0.06, 'sawtooth'); this.#noise(dur, 3000, 3, 0.06, 'bandpass'); }
  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.#tone(f, f, 0.25, 0.2, 'triangle', i * 0.12));
  }
}
