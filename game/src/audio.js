// audio.js - every sound is synthesised with WebAudio; no audio files.
//
// The rink has four voices: the low rumble of a stone on pebbled ice, the
// shush of brushes, the granite "clack" of a takeout, and a small crowd that
// cheers a score. Everything is created lazily after the first user gesture,
// as browsers require, and M mutes the lot.

export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumbleGain = null;
    this.sweepGain = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    // One shared noise buffer feeds rumble, sweeping and cheers.
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.rumbleGain = this.loopNoise(180, 'lowpass', 0);
    this.sweepGain = this.loopNoise(2600, 'bandpass', 0);
  }

  loopNoise(freq, type, gain) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = freq; filter.Q.value = 0.8;
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start();
    return g;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }

  // Continuous beds, driven once per frame from the game state.
  update(speed, sweeping) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rumble = Math.min(0.30, speed / 1400);
    this.rumbleGain.gain.setTargetAtTime(speed > 6 ? rumble : 0, t, 0.08);
    this.sweepGain.gain.setTargetAtTime(sweeping > 0.05 && speed > 6 ? 0.05 + sweeping * 0.13 : 0, t, 0.05);
  }

  clack(strength) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.85, 0.18 + strength / 420);
    // Granite knock: a short pitched ping plus a noise snap.
    for (const [freq, decay, amp] of [[1180, 0.09, 0.5], [2380, 0.05, 0.28], [640, 0.13, 0.35]]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = freq * (0.96 + Math.random() * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(g).connect(this.master);
      osc.start(t); osc.stop(t + decay + 0.02);
    }
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'highpass'; bp.frequency.value = 3200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol * 0.4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    snap.connect(bp).connect(g).connect(this.master);
    snap.start(t, Math.random()); snap.stop(t + 0.06);
  }

  release() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(150, t + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.10, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.2);
  }

  chime(points) {
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < Math.min(4, 1 + points); i++) {
      const t = this.ctx.currentTime + i * 0.13;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = notes[i];
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.20, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(g).connect(this.master);
      osc.start(t); osc.stop(t + 0.6);
    }
  }

  cheer(big) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.45;
    const g = this.ctx.createGain();
    const peak = big ? 0.34 : 0.18;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 2.2 : 1.2));
    src.connect(bp).connect(g).connect(this.master);
    src.start(t); src.stop(t + 2.4);
    // A few individual whistles over the top.
    for (let i = 0; i < (big ? 5 : 2); i++) {
      const wt = t + 0.15 + Math.random() * 0.8;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1500 + Math.random() * 700, wt);
      osc.frequency.exponentialRampToValueAtTime(2100 + Math.random() * 600, wt + 0.14);
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.0001, wt);
      wg.gain.exponentialRampToValueAtTime(0.035, wt + 0.04);
      wg.gain.exponentialRampToValueAtTime(0.0001, wt + 0.2);
      osc.connect(wg).connect(this.master);
      osc.start(wt); osc.stop(wt + 0.25);
    }
  }

  thud() { // hog-line violation / stone removed
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.3);
  }
}
