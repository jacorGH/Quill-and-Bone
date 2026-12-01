// Particle effects, telegraphs, ambient ash/embers and transient lights.
import { frames } from './art.js';
import { ELEMENTS } from './data.js';
import { rand } from './math.js';

const TAU = Math.PI * 2;
export class FX {
  constructor(g) { this.g = g; this.p = []; this.lights = []; }
  add(o) {
    if (this.p.length > 1400) return null;
    const p = Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grav: 0, drag: 0, t: 0, life: 1, frame: 'spark', s: 0.5, s1: null, col: [1, 1, 1, 1], fade: true, mode: 'add', flat: false, rot: 0, vr: 0, ax: 0.5, ay: 0.5 }, o);
    this.p.push(p); return p;
  }
  light(x, y, z, col, rad, life, i = 1.5) { this.lights.push({ x, y, z, r: col[0], g: col[1], b: col[2], rad, life, t: 0, i }); }
  update(dt) {
    for (const p of this.p) {
      p.t += dt;
      p.vy -= p.grav * dt;
      if (p.drag) { const k = Math.pow(1 - p.drag, dt * 60); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
    }
    this.p = this.p.filter((p) => p.t < p.life);
    for (const l of this.lights) l.t += dt;
    this.lights = this.lights.filter((l) => l.t < l.life);
  }
  draw(R) {
    for (const p of this.p) {
      const k = p.t / p.life;
      const s = p.s1 != null ? p.s + (p.s1 - p.s) * k : p.s;
      const a = p.fade ? p.col[3] * (1 - k) : p.col[3];
      const col = [p.col[0], p.col[1], p.col[2], a];
      const batch = p.mode === 'add' ? R.add : p.mode === 'alpha' ? R.alpha : R.cut;
      batch.push(frames[p.frame], p.x, p.y, p.z, { s, col, rot: p.rot, flat: p.flat, ax: p.ax, ay: p.ay, em: p.em ?? 1, noShadow: true, flip: p.flip });
    }
  }
  activeLights() { return this.lights.map((l) => ({ ...l, i: l.i * (1 - l.t / l.life) })); }

  // ---------------------------------------------------------- presets
  mist(x, y, z) { this.add({ x: x + rand(-0.5, 0.5), y: y + rand(0, 0.3), z: z + rand(-0.1, 0.3), vx: rand(-0.3, 0.3), vy: rand(0.4, 0.9), vz: rand(0, 0.4), life: rand(0.8, 1.4), frame: 'glow', s: 0.25, s1: 0.9, col: [0.85, 0.93, 1, 0.38], mode: 'alpha' }); }
  skyBolt(x, y, z) { for (let k = 0; k < 6; k++) this.add({ x: x + rand(-0.15, 0.15), y: y + 0.6 + k * 1.2, z, frame: 'bolt', life: 0.28, s: 0.5, rot: rand(-0.3, 0.3), col: [0.8, 0.95, 1, 1], ay: 0.5 }); this.add({ x, y: y + 0.05, z, frame: 'ring', flat: true, life: 0.35, s: 0.3, s1: 1.1, col: [0.6, 0.9, 1, 1] }); this.light(x, y + 1.5, z, [0.6, 0.9, 1], 5, 0.3, 1.6); }
  ember(x, y, z, c = [1, 0.55, 0.2]) { this.add({ x: x + rand(-0.2, 0.2), y, z: z + rand(-0.2, 0.2), vx: rand(-0.3, 0.3), vy: rand(0.8, 1.8), vz: rand(-0.3, 0.3), life: rand(0.5, 1.1), frame: 'ember', s: rand(0.6, 1.0), col: [...c, 1] }); }
  flame(x, y, z, sc = 1) {
    this.add({ x: x + rand(-0.08, 0.08) * sc, y, z, vy: rand(0.9, 1.6) * sc, vx: rand(-0.1, 0.1), life: rand(0.35, 0.6), frame: 'glow', s: 0.32 * sc, s1: 0.05, col: [1, rand(0.45, 0.7), 0.15, 0.9] });
    if (Math.random() < 0.3) this.ember(x, y + 0.2, z);
  }
  smoke(x, y, z, sc = 1) { this.add({ x: x + rand(-0.1, 0.1), y, z, vx: rand(0.05, 0.3), vy: rand(0.5, 0.9), vz: rand(-0.1, 0.1), life: rand(2, 3), frame: 'glow', s: 0.3 * sc, s1: 1.4 * sc, col: [0.42, 0.4, 0.44, 0.45], mode: 'alpha' }); }
  ash(cx, cy, cz) { this.add({ x: cx + rand(-11, 11), y: cy + rand(2, 6), z: cz + rand(-9, 6), vx: rand(0.2, 0.6), vy: rand(-0.5, -0.2), vz: rand(-0.1, 0.2), life: rand(4, 7), frame: 'ember', s: rand(0.4, 0.8), col: Math.random() < 0.25 ? [1, 0.5, 0.2, 0.9] : [0.75, 0.72, 0.72, 0.6], mode: Math.random() < 0.25 ? 'add' : 'alpha', vr: 1 }); }
  dust(x, y, z) { this.add({ x: x + rand(-0.2, 0.2), y: y + 0.1, z: z + rand(-0.1, 0.1), vx: rand(-0.4, 0.4), vy: rand(0.2, 0.6), life: 0.5, frame: 'glow', s: 0.18, s1: 0.5, col: [0.75, 0.68, 0.58, 0.5], mode: 'alpha' }); }
  chargeMote(e, k) {
    const a = rand(0, TAU), r = 1.2;
    this.add({ x: e.x + Math.cos(a) * r, y: e.y + rand(0.2, 1.2), z: e.z + Math.sin(a) * r, vx: -Math.cos(a) * 2.6, vz: -Math.sin(a) * 2.6, life: 0.45, frame: 'spark', s: 0.35, s1: 0.1, col: k >= 1 ? [1, 0.85, 0.35, 1] : [0.6, 0.8, 1, 0.8] });
  }
  slash(e, w, elem, spin) {
    const c = elem !== 'none' ? ELEMENTS[elem].color : [1, 1, 1];
    const phi = Math.atan2(e.fz, e.fx);
    this.add({ x: e.x + e.fx * 0.35, y: e.y + 0.55, z: e.z + e.fz * 0.35, frame: 'slash', flat: true, rot: -0.9 - phi, vr: -6, life: 0.2, s: 0.55 + w.range * 0.3, s1: 0.7 + w.range * 0.35, col: [...c, 0.95], ax: 0.5, ay: 0.5 });
    if (elem !== 'none') for (let i = 0; i < 6; i++) this.add({ x: e.x + e.fx * 0.9 + rand(-0.3, 0.3), y: e.y + 0.6, z: e.z + e.fz * 0.9 + rand(-0.3, 0.3), vy: rand(0.5, 1.5), vx: e.fx * 2, vz: e.fz * 2, life: 0.4, frame: elem === 'frost' ? 'spark' : 'ember', s: 0.8, col: [...c, 1] });
  }
  spin(e, elem) {
    const c = elem !== 'none' ? ELEMENTS[elem].color : [1, 0.95, 0.7];
    this.add({ x: e.x, y: e.y + 0.5, z: e.z, frame: 'ring', flat: true, life: 0.4, s: 0.4, s1: 1.4, col: [...c, 1] });
    for (let k = 0; k < 4; k++) this.add({ x: e.x, y: e.y + 0.55, z: e.z, frame: 'slash', flat: true, rot: k * 1.57, vr: -14, life: 0.35, s: 1.1, s1: 1.3, col: [...c, 0.9] });
    this.light(e.x, e.y + 1, e.z, c, 5, 0.4, 2);
  }
  rushTrail(e) {
    this.add({ x: e.x, y: e.y + 0.6, z: e.z, frame: 'glow', life: 0.35, s: 0.9, s1: 0.2, col: [1, 0.5, 0.15, 0.8] });
    this.ember(e.x, e.y + 0.3, e.z);
    this.add({ x: e.x, y: e.y + 0.02, z: e.z, frame: 'disc', flat: true, life: 0.8, s: 0.35, s1: 0.2, col: [1, 0.4, 0.1, 0.5] });
    if (Math.random() < 0.3) this.light(e.x, e.y + 0.8, e.z, [1, 0.5, 0.2], 4, 0.3, 1.5);
  }
  hitSpark(x, y, z, elem = 'none', big = false) {
    const c = elem !== 'none' ? ELEMENTS[elem].color : [1, 0.95, 0.8];
    this.add({ x, y, z, frame: 'spark', life: 0.18, s: big ? 1.6 : 1.0, s1: big ? 2.4 : 1.6, col: [...c, 1], rot: rand(0, 1) });
    for (let i = 0; i < (big ? 10 : 5); i++) { const a = rand(0, TAU); this.add({ x, y, z, vx: Math.cos(a) * rand(2, 4), vy: rand(1, 3), vz: Math.sin(a) * rand(1, 2), grav: 9, life: rand(0.2, 0.4), frame: 'ember', s: 0.8, col: [...c, 1] }); }
  }
  explosion(x, y, z, elem, r = 1.3) {
    const c = ELEMENTS[elem]?.color || [1, 1, 1];
    this.add({ x, y: y + 0.03, z, frame: 'ring', flat: true, life: 0.35, s: 0.3, s1: r * 0.85, col: [...c, 1] });
    this.add({ x, y: y + 0.6, z, frame: 'glow', life: 0.3, s: r * 1.5, s1: r * 0.3, col: [...c, 1] });
    for (let i = 0; i < 18; i++) { const a = rand(0, TAU), s = rand(1, 4); this.add({ x, y: y + 0.4, z, vx: Math.cos(a) * s, vy: rand(1, 4), vz: Math.sin(a) * s, grav: 6, drag: 0.04, life: rand(0.4, 0.8), frame: elem === 'frost' ? 'spark' : elem === 'stone' ? 'debris' : 'ember', mode: elem === 'stone' ? 'cut' : 'add', s: rand(0.6, 1.1), col: [...c, 1], floor: y }); }
    if (elem === 'fire') for (let i = 0; i < 6; i++) this.smoke(x + rand(-0.4, 0.4), y + 0.5, z + rand(-0.4, 0.4), 0.8);
    this.light(x, y + 1, z, c, 6, 0.5, 3);
  }
  healBurst(e) {
    this.add({ x: e.x, y: e.y + 0.03, z: e.z, frame: 'magic', flat: true, life: 0.8, s: 0.5, s1: 0.8, col: [0.5, 1, 0.6, 0.9], vr: 1.5 });
    for (let i = 0; i < 10; i++) this.add({ x: e.x + rand(-0.4, 0.4), y: e.y + rand(0, 0.5), z: e.z + rand(-0.3, 0.3), vy: rand(1, 2), life: rand(0.6, 1), frame: 'heal', s: 0.6, col: [0.6, 1, 0.6, 1] });
    this.light(e.x, e.y + 1, e.z, [0.5, 1, 0.6], 4, 0.6, 1.5);
  }
  castCircle(e, elem) {
    const c = ELEMENTS[elem]?.color || [0.7, 0.6, 1];
    this.add({ x: e.x, y: e.y + 0.03, z: e.z, frame: 'magic', flat: true, life: 0.5, s: 0.4, s1: 0.75, col: [...c, 0.9], vr: 3 });
    this.light(e.x, e.y + 1, e.z, c, 4, 0.5, 1.2);
  }
  telegraph(x, y, z, r, dur) {
    this.add({ x, y: y + 0.03, z, frame: 'disc', flat: true, life: dur, s: r * 0.2, s1: r * 0.68, col: [1, 0.25, 0.1, 0.55], fade: false });
    this.add({ x, y: y + 0.035, z, frame: 'ring', flat: true, life: dur, s: r * 0.68, col: [1, 0.35, 0.15, 0.9], fade: false });
  }
  coneTele(e, dur) {
    for (let i = 1; i <= 5; i++) { const d = i * 1.1; this.add({ x: e.x + e.fx * d, y: e.y + 0.04, z: e.z + e.fz * d, frame: 'disc', flat: true, life: dur, s: 0.12 * i + 0.1, s1: 0.18 * i + 0.15, col: [1, 0.3, 0.1, 0.45], fade: false }); }
  }
  lineTele(x, y, z, dx, dz, len, dur) {
    for (let d = 0.8; d < len; d += 0.9) this.add({ x: x + dx * d, y: this.g.world.groundAt(x + dx * d, z + dz * d) + 0.04, z: z + dz * d, frame: 'disc', flat: true, life: dur, s: 0.22, s1: 0.32, col: [1, 0.3, 0.1, 0.5], fade: false });
  }
  shock(x, y, z, r, c) {
    for (let k = 0; k < 3; k++) this.add({ x, y: y + 0.05 + k * 0.01, z, frame: 'ring', flat: true, life: 0.35 + k * 0.12, s: 0.3, s1: r * 0.75, col: [...c, 1] });
    for (let i = 0; i < 24; i++) { const a = rand(0, TAU); this.add({ x: x + Math.cos(a) * r * 0.6, y: y + 0.1, z: z + Math.sin(a) * r * 0.6, vx: Math.cos(a) * 5, vy: rand(1, 3), vz: Math.sin(a) * 5, grav: 8, life: 0.5, frame: 'spark', s: 0.6, col: [...c, 1] }); }
    this.light(x, y + 1, z, c, 7, 0.4, 3);
  }
  breath(e, c = null) {
    const ox = e.x + e.fx * 2.2, oz = e.z + e.fz * 0.6;
    for (let i = 0; i < 3; i++) {
      const a = Math.atan2(e.fz, e.fx) + rand(-0.4, 0.4), s = rand(5, 8);
      this.add({ x: ox, y: e.y + 1.4, z: oz + 0.1, vx: Math.cos(a) * s, vy: rand(-1.5, 0), vz: Math.sin(a) * s, life: 0.7, frame: 'glow', s: 0.3, s1: 1.4, col: c ? [c[0], c[1] * rand(0.85, 1.05), c[2], 0.9] : [1, rand(0.35, 0.65), 0.12, 0.9], drag: 0.03 });
    }
    if (Math.random() < 0.5) this.light(ox + e.fx * 2, e.y + 1, oz, c || [1, 0.5, 0.15], 6, 0.2, 2);
  }
  slam(x, y, z) {
    this.add({ x, y: y + 0.04, z, frame: 'ring', flat: true, life: 0.45, s: 0.4, s1: 2.0, col: [1, 0.6, 0.3, 1] });
    for (let i = 0; i < 20; i++) { const a = rand(0, TAU), s = rand(2, 5); this.add({ x, y: y + 0.2, z, vx: Math.cos(a) * s, vy: rand(2, 5), vz: Math.sin(a) * s, grav: 12, life: rand(0.5, 0.9), frame: 'debris', mode: 'cut', s: rand(0.5, 1), floor: y, col: [0.8, 0.75, 0.8, 1], fade: false }); }
    for (let i = 0; i < 8; i++) this.dust(x + rand(-1, 1), y, z + rand(-1, 1));
    this.light(x, y + 1, z, [1, 0.5, 0.2], 6, 0.4, 2.5);
  }
  pillar(x, y, z) {
    for (let i = 0; i < 14; i++) this.add({ x: x + rand(-0.3, 0.3), y: y + rand(0, 0.4), z: z + rand(-0.3, 0.3), vy: rand(4, 8), life: rand(0.4, 0.7), frame: 'glow', s: 0.6, s1: 0.1, col: [1, rand(0.4, 0.8), 0.15, 1] });
    this.add({ x, y: y + 0.04, z, frame: 'ring', flat: true, life: 0.4, s: 0.5, s1: 0.9, col: [1, 0.6, 0.2, 1] });
    this.light(x, y + 1.5, z, [1, 0.5, 0.2], 5, 0.5, 3);
  }
  bolt(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dz) + 0.01;
    const n = Math.ceil(len / 0.9);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      this.add({ x: ax + dx * t, y: ay + dy * t + rand(-0.15, 0.15), z: az + dz * t, frame: 'bolt', life: 0.22, s: 0.35, rot: Math.atan2(dz * -1, dx) - Math.PI / 2 + rand(-0.4, 0.4), col: [0.85, 0.9, 1, 1], ay: 0.5 });
    }
    this.add({ x: bx, y: by, z: bz, frame: 'glow', life: 0.25, s: 1.2, col: [0.9, 0.9, 0.5, 1] });
    this.light(bx, by + 0.5, bz, [0.9, 0.9, 0.5], 5, 0.25, 2.5);
  }
  frostBurst(x, y, z) { for (let i = 0; i < 10; i++) { const a = rand(0, TAU); this.add({ x, y, z, vx: Math.cos(a) * 2.5, vy: rand(0, 2.5), vz: Math.sin(a) * 2, grav: 6, life: 0.5, frame: 'spark', s: 0.7, col: [0.7, 0.95, 1, 1] }); } this.light(x, y, z, [0.5, 0.85, 1], 4, 0.4, 2); }
  death(e) {
    const bones = e.type === 'bonewalker' || e.type === 'bonecaptain';
    for (let i = 0; i < 14; i++) { const a = rand(0, TAU), s = rand(1, 3); this.add({ x: e.x, y: e.y + 0.6, z: e.z, vx: Math.cos(a) * s, vy: rand(2, 5), vz: Math.sin(a) * s, grav: 12, life: rand(0.6, 1.0), frame: bones ? 'boneShard' : 'ember', mode: bones ? 'cut' : 'add', s: rand(0.6, 1.1), floor: e.y, col: bones ? [1, 1, 1, 1] : [1, 0.6, 0.3, 1], vr: rand(-8, 8), fade: !bones }); }
    for (let i = 0; i < 6; i++) this.add({ x: e.x + rand(-0.3, 0.3), y: e.y + 0.4, z: e.z + rand(-0.2, 0.2), vy: rand(0.4, 1), life: 0.8, frame: 'glow', s: 0.4, s1: 1.1, col: [0.5, 0.45, 0.5, 0.5], mode: 'alpha' });
  }
  sparkle(x, y, z, c = [1, 0.95, 0.6]) { for (let i = 0; i < 8; i++) this.add({ x: x + rand(-0.4, 0.4), y: y + rand(0, 0.8), z: z + rand(-0.2, 0.2), vy: rand(0.3, 1), life: rand(0.4, 0.8), frame: 'spark', s: rand(0.3, 0.6), col: [...c, 1] }); }
  debrisBurst(x, y, z) { for (let i = 0; i < 40; i++) { const a = rand(0, TAU), s = rand(1, 6); this.add({ x: x + rand(-0.4, 0.4), y: y + rand(0, 2), z: z + rand(-1, 1), vx: Math.cos(a) * s, vy: rand(1, 6), vz: Math.sin(a) * s, grav: 14, life: rand(0.8, 1.4), frame: Math.random() < 0.3 ? 'boneShard' : 'debris', mode: 'cut', s: rand(0.7, 1.6), floor: y, col: [1, 1, 1, 1], vr: rand(-6, 6), fade: false }); } for (let i = 0; i < 16; i++) this.smoke(x + rand(-1, 1), y + rand(0, 1.5), z + rand(-1, 1), 1.2); }
  gateFlame(x, y, z) { this.add({ x: x + rand(-0.5, 0.5), y: y + rand(0, 0.3), z: z + rand(-0.1, 0.1), vy: rand(1.5, 3), life: rand(0.4, 0.7), frame: 'glow', s: 0.55, s1: 0.1, col: [1, rand(0.3, 0.6), 0.1, 0.9] }); }
}
