// Synthesized SFX + small generative score (WebAudio, no asset files).
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const TRACKS = {
  village: { bpm: 84, root: 50, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], arp: [0, 1, 2, 1, 2, 3, 2, 1], lead: true, drums: false, wave: 'triangle' },
  wild: { bpm: 92, root: 45, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], arp: [0, 2, 1, 2, 0, 2, 1, 3], lead: false, drums: false, wave: 'triangle' },
  ruins: { bpm: 70, root: 48, prog: [[0, 3, 7], [-4, 0, 3], [5, 8, 12], [-5, -1, 2]], arp: [0, -1, 1, -1, 2, -1, 1, -1], lead: false, drums: false, wave: 'sine' },
  boss: { bpm: 148, root: 40, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-1, 3, 6]], arp: [0, 1, 2, 1, 0, 1, 2, 3], lead: false, drums: true, wave: 'sawtooth' },
  // skirmish: driving war-drums in D dorian, faster than the wilds, lighter than a spirit-beast fight
  battle: { bpm: 132, root: 50, prog: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-2, 2, 5], [0, 3, 7], [5, 9, 12], [3, 7, 10], [-2, 2, 7]], arp: [0, 2, 1, 2, 3, 2, 1, 2], lead: true, drums: false, tribal: true, wave: 'square' },
  // Act II: a slow green fen, a cold high pass, the drum-heavy Maw, and the last fight
  fen: { bpm: 76, root: 47, prog: [[0, 3, 7], [2, 5, 9], [-2, 2, 5], [0, 3, 7], [5, 8, 12], [3, 7, 10]], arp: [0, 2, 1, 3, 2, 1, 0, 1], lead: false, drums: false, wave: 'sine' },
  frost: { bpm: 66, root: 52, prog: [[0, 4, 7], [-3, 0, 4], [-5, -1, 2], [-7, -3, 0]], arp: [0, 1, 2, 3, 2, 1, 3, 2], lead: true, drums: false, wave: 'triangle' },
  maw: { bpm: 96, root: 38, prog: [[0, 3, 7], [1, 4, 8], [0, 3, 7], [-2, 1, 5]], arp: [0, -1, 1, -1, 0, 2, 1, -1], lead: false, drums: false, tribal: true, wave: 'sawtooth' },
  final: { bpm: 158, root: 41, prog: [[0, 3, 7], [1, 4, 8], [-2, 2, 5], [-4, 0, 3], [0, 3, 7], [5, 8, 12], [3, 7, 10], [1, 4, 8]], arp: [0, 1, 2, 3, 2, 1, 2, 3], lead: true, drums: true, wave: 'sawtooth' },
  victory: { bpm: 100, root: 55, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], arp: [0, 1, 2, 3, 2, 1, 2, 3], lead: true, drums: false, wave: 'triangle' },
};

export class Sound {
  constructor() { this.ctx = null; this.sfxOn = true; this.musicOn = true; this.track = null; this.step = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createDynamicsCompressor(); this.master.connect(c.destination);
    this.sfxG = c.createGain(); this.sfxG.gain.value = 0.55; this.sfxG.connect(this.master);
    this.musG = c.createGain(); this.musG.gain.value = 0.22; this.musG.connect(this.master);
    // simple echo for music
    this.delay = c.createDelay(1); this.delay.delayTime.value = 0.32; this.fb = c.createGain(); this.fb.gain.value = 0.32;
    this.delay.connect(this.fb); this.fb.connect(this.delay); this.delay.connect(this.musG);
    const len = c.sampleRate; this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.nextT = c.currentTime + 0.1;
    setInterval(() => this.schedule(), 90);
  }
  setMusic(on) { this.musicOn = on; if (this.musG) this.musG.gain.value = on ? 0.22 : 0; }
  setSfx(on) { this.sfxOn = on; }
  play(track) {
    if (this.track === track) return;
    const from = this.track; this.track = track; this.step = 0;
    // short dip-and-swell so tracks cross instead of cutting
    if (this.ctx && this.musicOn && from) { const g = this.musG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(0.04, t); g.linearRampToValueAtTime(0.22, t + (track === 'battle' ? 0.35 : 1.2)); }
  }
  osc(type, f0, f1, t0, dur, vol, dest, attack = 0.005) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || this.sfxG); o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }
  noise(t0, dur, vol, ftype, f0, f1, q = 1, dest) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = ftype; f.frequency.setValueAtTime(f0, t0); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur); f.Q.value = q;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfxG); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.05);
  }
  sfx(name, v = 1) {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'swing': this.noise(t, 0.14, 0.35 * v, 'bandpass', 2600, 500, 1.5); break;
      case 'twang': this.osc('triangle', 220, 140, t, 0.18, 0.22); this.noise(t, 0.08, 0.3, 'bandpass', 3000, 1200, 2); break;
      case 'twangBig': this.osc('triangle', 180, 90, t, 0.3, 0.3); this.osc('sine', 880, 1760, t, 0.15, 0.08); this.noise(t, 0.2, 0.4, 'bandpass', 2400, 600, 1.5); break;
      case 'heavy': this.noise(t, 0.22, 0.45 * v, 'bandpass', 1200, 200, 1.2); break;
      case 'hit': this.osc('square', 180, 55, t, 0.12, 0.25 * v); this.noise(t, 0.06, 0.4 * v, 'highpass', 3000, 3000); break;
      case 'weak': this.osc('square', 260, 70, t, 0.16, 0.3); this.noise(t, 0.08, 0.5, 'highpass', 4000, 4000); this.osc('sine', 1760, 1760, t + 0.03, 0.15, 0.12); break;
      case 'resist': this.osc('square', 120, 90, t, 0.1, 0.18); break;
      case 'hurt': this.osc('square', 320, 90, t, 0.22, 0.25); break;
      case 'pickup': this.osc('sine', 988, 988, t, 0.08, 0.18); this.osc('sine', 1480, 1480, t + 0.06, 0.12, 0.16); break;
      case 'ui': this.osc('sine', 1300, 1100, t, 0.05, 0.12); break;
      case 'deny': this.osc('square', 200, 150, t, 0.12, 0.12); break;
      case 'cast': this.osc('sine', 300, 1000, t, 0.35, 0.18, null, 0.05); this.osc('triangle', 450, 1500, t + 0.05, 0.3, 0.1); break;
      case 'fire': this.noise(t, 0.5, 0.45, 'lowpass', 1500, 300, 0.8); this.osc('sawtooth', 110, 60, t, 0.35, 0.08); break;
      case 'boom': this.noise(t, 0.7, 0.6, 'lowpass', 900, 80, 0.7); this.osc('sine', 90, 35, t, 0.5, 0.45); break;
      case 'stone': this.osc('sine', 120, 50, t, 0.3, 0.45); this.noise(t, 0.25, 0.4, 'lowpass', 700, 200); break;
      case 'frost': for (let i = 0; i < 4; i++) this.osc('sine', 1800 + i * 420, 2400 + i * 300, t + i * 0.035, 0.25, 0.07); this.noise(t, 0.3, 0.2, 'highpass', 6000, 3000); break;
      case 'jolt': for (let i = 0; i < 6; i++) this.osc('sawtooth', 200 + Math.random() * 900, 100, t + i * 0.025, 0.06, 0.12); break;
      case 'heal': [0, 4, 7, 12].forEach((n, i) => this.osc('sine', NOTE(72 + n), NOTE(72 + n), t + i * 0.07, 0.4, 0.13)); break;
      case 'dash': this.noise(t, 0.25, 0.35, 'highpass', 800, 4000, 0.7); break;
      case 'rush': this.noise(t, 0.45, 0.55, 'bandpass', 400, 2400, 0.8); this.osc('sawtooth', 80, 200, t, 0.4, 0.15); break;
      case 'break': this.noise(t, 0.9, 0.7, 'lowpass', 1200, 60, 0.6); this.osc('sine', 70, 30, t, 0.7, 0.5); break;
      case 'roar': this.osc('sawtooth', 95, 55, t, 1.1, 0.25, null, 0.1); this.noise(t, 1.1, 0.35, 'bandpass', 500, 180, 2); break;
      case 'bite': this.noise(t, 0.08, 0.4, 'bandpass', 1800, 900, 3); this.osc('square', 220, 120, t, 0.08, 0.12); break;
      case 'splash': this.noise(t, 0.3, 0.3 * v, 'bandpass', 1400, 500, 0.9); this.osc('sine', 900, 300, t, 0.08, 0.05 * v); break;
      case 'bark': this.osc('square', 500, 300, t, 0.08, 0.15); this.osc('square', 520, 320, t + 0.12, 0.08, 0.15); break;
      case 'open': [0, 4, 7, 11, 14].forEach((n, i) => this.osc('triangle', NOTE(67 + n), NOTE(67 + n), t + i * 0.06, 0.6, 0.12)); break;
      case 'level': [0, 4, 7, 12, 16].forEach((n, i) => this.osc('square', NOTE(72 + n), NOTE(72 + n), t + i * 0.08, 0.25, 0.07)); break;
      case 'power': [0, 7, 12, 19, 24].forEach((n, i) => { this.osc('sawtooth', NOTE(55 + n), NOTE(55 + n), t + i * 0.12, 0.9, 0.08, null, 0.03); this.osc('sine', NOTE(67 + n), NOTE(67 + n), t + i * 0.12, 1.2, 0.1); }); break;
      case 'craft': for (let i = 0; i < 3; i++) { this.osc('square', 900, 600, t + i * 0.16, 0.08, 0.12); this.noise(t + i * 0.16, 0.06, 0.4, 'highpass', 5000, 5000); } this.osc('sine', NOTE(84), NOTE(84), t + 0.5, 0.6, 0.15); break;
      case 'die': this.noise(t, 0.4, 0.4, 'lowpass', 2000, 200); this.osc('triangle', 400, 80, t, 0.4, 0.15); break;
      case 'save': [0, 5, 9, 12].forEach((n, i) => this.osc('sine', NOTE(65 + n), NOTE(65 + n), t + i * 0.12, 0.9, 0.11)); break;
    }
  }
  schedule() {
    const c = this.ctx; if (!c || !this.track) return;
    const tr = TRACKS[this.track]; const spb = 60 / tr.bpm / 2; // eighth notes
    while (this.nextT < c.currentTime + 0.35) {
      const t = this.nextT, s = this.step, bar = Math.floor(s / 8) % tr.prog.length, ch = tr.prog[bar], beat = s % 8;
      const dest = this.musG;
      if (this.musicOn) {
        if (beat === 0) { // pad
          for (const n of ch) this.osc(tr.drums ? 'sawtooth' : 'triangle', NOTE(tr.root + 12 + n), NOTE(tr.root + 12 + n), t, spb * 8, tr.drums ? 0.035 : 0.05, dest, 0.4);
          this.osc('sine', NOTE(tr.root + ch[0] - 12), NOTE(tr.root + ch[0] - 12), t, spb * 8, 0.12, dest, 0.05);
        }
        const ai = tr.arp[beat];
        if (ai >= 0) { const n = ch[ai % 3] + (ai >= 3 ? 12 : 0) + 24; this.osc(tr.wave, NOTE(tr.root + n), NOTE(tr.root + n), t, spb * 1.8, (tr.drums || tr.tribal) ? 0.025 : 0.06, this.delay); this.osc(tr.wave, NOTE(tr.root + n), NOTE(tr.root + n), t, spb * 1.6, (tr.drums || tr.tribal) ? 0.025 : 0.05, dest); }
        if (tr.lead && beat % 4 === 2 && (s / 8) % 2 < 1) { const n = ch[(s >> 3) % 3] + 31; this.osc('sine', NOTE(tr.root + n), NOTE(tr.root + n), t, spb * 3, 0.04, this.delay, 0.06); }
        if (tr.tribal) {
          const bb = s % 16;
          if ([0, 3, 6, 8, 11, 14].includes(bb)) this.osc('sine', bb % 8 === 0 ? 150 : 210, 60, t, 0.22, bb % 8 === 0 ? 0.55 : 0.32, dest); // toms
          if (bb === 4 || bb === 12) this.noise(t, 0.1, 0.22, 'bandpass', 900, 600, 1.4, dest); // hide-drum slap
          this.noise(t + spb * 0.5, 0.04, 0.05, 'highpass', 6000, 6000, 1, dest); // rattle on the offbeat
          if (beat % 2 === 0) this.osc('triangle', NOTE(tr.root + ch[0] - 12), NOTE(tr.root + ch[0] - 12), t, spb * 0.9, 0.09, dest);
          if (s % 32 === 28) this.osc('sine', NOTE(tr.root + 31), NOTE(tr.root + 34), t, spb * 3.5, 0.05, this.delay, 0.02); // flute call
        }
        if (tr.drums) {
          if (beat % 4 === 0) { this.osc('sine', 120, 40, t, 0.18, 0.5, dest); }
          if (beat % 4 === 2) this.noise(t, 0.12, 0.25, 'highpass', 1500, 1500, 0.7, dest);
          this.noise(t, 0.03, 0.07, 'highpass', 8000, 8000, 1, dest);
          this.osc('sawtooth', NOTE(tr.root + ch[0]), NOTE(tr.root + ch[0]), t, spb * 0.9, 0.06, dest);
        }
      }
      this.nextT += spb; this.step++;
    }
  }
}
