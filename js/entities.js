// Entities: party (Quill, Bone, Willow), NPCs, enemies, spirit-beast bosses, projectiles, pickups.
import { frames, animInfo } from './art.js';
import { ENEMIES, WEAPONS, ELEMENTS } from './data.js';
import { clamp, rand } from './math.js';

const TAU = Math.PI * 2;
export const dirOf = (fx, fz, sideOnly) => {
  if (sideOnly) return 'side';
  return Math.abs(fx) > Math.abs(fz) * 1.05 ? 'side' : fz < 0 ? 'up' : 'down';
};

export class Ent {
  constructor(g, x, z) {
    this.g = g; this.x = x; this.z = z; this.y = g.world.groundAt(x, z);
    this.r = 0.35; this.fx = 0; this.fz = 1; this.dir = 'down'; this.flip = false;
    this.anim = 'idle'; this.animT = 0; this.flash = 0; this.dead = false;
    this.kbx = 0; this.kbz = 0; this.hp = 1; this.maxHp = 1; this.lift = 0; this.fly = false; this.scale = 1;
    this.st = { burn: 0, chill: 0, stun: 0, burnTick: 0 };
    this.iframes = 0; this.sideOnly = false; this.alpha = 1; this.fall = 0; this.stuckT = 0;
  }
  face(dx, dz) {
    const l = Math.hypot(dx, dz); if (l < 1e-4) return;
    this.fx = dx / l; this.fz = dz / l;
    // pick the sprite view from the facing as seen by the camera (ready for a turning camera)
    const yaw = this.g?.R?.cam?.yaw || 0, cs = Math.cos(yaw), sn = Math.sin(yaw);
    const sx = this.fx * cs - this.fz * sn, sz = this.fx * sn + this.fz * cs;
    this.dir = dirOf(sx, sz, this.sideOnly);
    if (this.dir === 'side' || this.sideOnly) this.flip = sx < 0;
  }
  move(dx, dz) {
    const w = this.g.world, n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.15));
    let moved = false;
    // already overlapping something (e.g. slid along a ramp edge)? then only the centre must be valid, so we can always walk out
    const relaxed = !w.canStand(this.x, this.z, this.r, this.y, this.fly);
    const settle = () => { if (this.fly) return; const gy = w.groundAt(this.x, this.z); if (this.y - gy > 0.3) this.fall += this.y - gy; this.y = gy; };
    for (let i = 0; i < n; i++) {
      const nx = this.x + dx / n;
      if (w.canStand(nx, this.z, this.r, this.y, this.fly, relaxed)) { this.x = nx; moved = true; settle(); }
      const nz = this.z + dz / n;
      if (w.canStand(this.x, nz, this.r, this.y, this.fly, relaxed)) { this.z = nz; moved = true; settle(); }
    }
    return moved;
  }
  // pop out of any spot we can't legally stand in (never get trapped on an edge)
  unstick(dt, tried) {
    if (!tried) { this.stuckT = 0; return; }
    this.stuckT += dt;
    if (this.stuckT < 0.3) return;
    this.stuckT = 0;
    const w = this.g.world;
    if (w.canStand(this.x, this.z, this.r, this.y, this.fly)) return;
    const p = w.findFree(this.x, this.z, this.r, this.y);
    if (p) { [this.x, this.z, this.y] = p; }
  }
  dist(o) { return Math.hypot(o.x - this.x, o.z - this.z); }
  tickStatus(dt) {
    const s = this.st;
    if (s.stun > 0) s.stun -= dt;
    if (s.chill > 0) s.chill -= dt;
    if (s.burn > 0) { s.burn -= dt; s.burnTick -= dt; if (s.burnTick <= 0) { s.burnTick = 0.5; this.g.damage(this, 2, { elem: 'fire', dot: true }); } if (Math.random() < dt * 12) this.g.fx.ember(this.x, this.y + 0.6, this.z, [1, 0.5, 0.15]); }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 5);
    if (this.iframes > 0) this.iframes -= dt;
    if (this.fall > 0) this.fall = Math.max(0, this.fall - dt * 9);
    if (Math.abs(this.kbx) + Math.abs(this.kbz) > 0.01) { this.move(this.kbx * dt, this.kbz * dt); this.kbx *= Math.pow(0.002, dt); this.kbz *= Math.pow(0.002, dt); }
  }
  tint() {
    const s = this.st;
    if (s.burn > 0) return [1.25, 0.85 + Math.sin(this.g.time * 20) * 0.1, 0.7, this.alpha];
    if (s.chill > 0) return [0.75, 0.95, 1.3, this.alpha];
    if (s.stun > 0) return [1.1, 1.1, 0.8, this.alpha];
    return [1, 1, 1, this.alpha];
  }
  frameName() {
    const a = this.anim;
    if (a === 'walk') { const p = `${this.sprite}_${this.dir}_walk`, k = animInfo(p, 8); return p + (Math.floor(this.animT * k.fps) % k.n); }
    if (a === 'idle') { const p = `${this.sprite}_${this.dir}_idle`, k = animInfo(p, 2); return p + (Math.floor(this.animT * k.fps) % k.n); }
    return `${this.sprite}_${this.dir}_${a}`;
  }
  drawShadow(R, s = 1) { R.alpha.push(frames.shadow, this.x, this.g.world.groundAt(this.x, this.z) + 0.01, this.z, { flat: 1, ay: 0.5, em: 1, s: this.r * 0.95 * s, col: [1, 1, 1, this.alpha * (this.lift > 0 ? 0.6 : 1)] }); }
  draw(R) {
    const fr = frames[this.frameName()] || frames[`${this.sprite}_${this.dir}_idle0`];
    this.drawShadow(R);
    R.cut.push(fr, this.x, this.y + this.lift + this.fall, this.z, { flip: this.flip, flash: this.flash, col: this.tint(), s: this.scale, rot: this.rot || 0, ay: this.rot ? 0.3 : 0 });
  }
}

// ---------------------------------------------------------------- PARTY
export class Hero extends Ent {
  constructor(g, x, z) {
    super(g, x, z);
    this.sprite = 'quill'; this.name = 'Quill'; this.party = true; this.r = 0.3;
    this.maxHp = this.hp = 80; this.speed = 3.7; this.stam = this.maxStam = 100; this.sprint = false; this.stamLock = false; this.stamWait = 0; this.stillT = 0; this.gauge = 1; this.charge = 0; this.sp = 100; this.maxSp = 100;
    this.act = null; this.actT = 0; this.dashCd = 0; this.powerCd = 0; this.trail = []; this.trailT = 0; this.hitSet = new Set();
  }
  get weapon() { return WEAPONS[this.g.state.equipped]; }
  get weaponElem() { const id = this.g.state.equipped; return this.g.state.imbues[id] || WEAPONS[id].innate || 'none'; }
  update(dt) {
    const g = this.g, inp = g.input;
    this.tickStatus(dt);
    this.dashCd -= dt; this.powerCd -= dt;
    this.sp = Math.min(this.maxSp, this.sp + dt * 5);
    const w = this.weapon;
    if (!this.act || this.act === 'charge') this.gauge = Math.min(1, this.gauge + dt * 1.15 * w.speed);
    const [mx, mz] = g.locked ? [0, 0] : g.stickWorld();
    const moving = Math.hypot(mx, mz) > 0.1;
    if (this.act && !g.locked && inp.btn.dash.pressed && this.dashCd <= 0 && ['attack', 'shoot', 'charge', 'hurt', 'dstrike'].includes(this.act) && (this.act !== 'attack' || this.actT > 0.08)) { this.act = null; this.charge = 0; this.startDash(); }
    if (this.act) {
      this.actT += dt;
      this.updateAction(dt, mx, mz);
    } else if (!g.locked) {
      if (inp.btn.attack.pressed && g.time - (this.lastDashEnd ?? -9) < 0.18) { inp.btn.attack.pressed = false; this.startDashStrike(); }
      else if (inp.btn.attack.pressed) {
        const it = g.nearInteract;
        if (it && !g.enemyNear(this, 2.2)) { g.doInteract(it); inp.btn.attack.pressed = false; }
        else this.startAttack();
      } else if (inp.btn.dash.pressed && this.dashCd <= 0) { this.sprint = false; this.startDash(); }
      else if (inp.btn.power.pressed) g.usePower();
      else if (inp.btn.cast.pressed) g.castQuick();
    }
    if (this.shield > 0) { this.shield -= dt; if (this.shield <= 0) g.floater(this.x, this.y + 2.1, this.z, 'Shell fades', '#a8c8a0'); }
    // ---- sprint (toggle): drains stamina while moving, ends when you stop, strike, dash or run dry
    if (inp.btn.run.pressed) {
      inp.btn.run.pressed = false;
      if (this.sprint) this.sprint = false;
      else if (this.stamLock) { g.sound.sfx('deny'); g.floater(this.x, this.y + 2.1, this.z, 'Winded', '#d8c890'); }
      else { this.sprint = true; this.stillT = 0; g.sound.sfx('dash', 0.4); }
    }
    if (this.act && this.act !== 'charge') this.sprint = false;
    const running = this.sprint && moving && !this.act;
    if (this.sprint && !moving) { this.stillT += dt; if (this.stillT > 0.6) this.sprint = false; } else this.stillT = 0;
    if (running) {
      this.stam -= dt * 20; this.stamWait = 0.8;
      if (this.stam <= 0) { this.stam = 0; this.sprint = false; this.stamLock = true; g.floater(this.x, this.y + 2.1, this.z, 'Winded', '#d8c890'); g.sound.sfx('hurt', 0.4); }
      this.dustT = (this.dustT || 0) - dt; if (this.dustT <= 0) { this.dustT = 0.1; g.fx.dust(this.x - mx * 0.3, this.y, this.z - mz * 0.3); }
    } else {
      this.stamWait -= dt;
      if (this.stamWait <= 0) this.stam = Math.min(this.maxStam, this.stam + dt * (moving ? 22 : 34));
      if (this.stamLock && this.stam >= 35) this.stamLock = false;
    }
    this.running = running;
    if (!this.act || this.act === 'charge') {
      const sp = this.speed * (this.st.chill > 0 ? 0.6 : 1) * (this.act === 'charge' ? 0.55 : 1) * (running ? 1.6 : 1);
      if (moving) { this.face(mx, mz); const ok = this.move(mx * sp * dt, mz * sp * dt); this.unstick(dt, !ok); this.anim = 'walk'; if (running) this.animT += dt * 0.6; }
      else { this.anim = 'idle'; this.stuckT = 0; }
      if (this.act === 'charge') this.anim = moving ? 'walk' : 'attack';
    }
    if (this.act === 'charge') {
      this.charge = Math.min(1, this.charge + dt * 1.4);
      if (Math.random() < dt * 30) g.fx.chargeMote(this, this.charge);
      if (!inp.btn.attack.down) { if (this.charge >= 1) { if (w.ranged) this.shoot(true); else this.startSpin(); } else this.act = null; this.charge = 0; }
    }
    this.animT += dt;
    this.trailT += dt;
    const last = this.trail[this.trail.length - 1];
    if (this.trailT > 0.1 && (!last || Math.hypot(last.x - this.x, last.z - this.z) > 0.25)) { this.trail.push({ x: this.x, z: this.z, y: this.y }); this.trailT = 0; if (this.trail.length > 60) this.trail.shift(); }
  }
  aimAssist(range, cone = false) {
    const g = this.g, moving = Math.hypot(g.input.mx, g.input.mz) > 0.1;
    let best = null, bd = range;
    for (const e of g.enemies) {
      if (e.dead || (e.def.boss && !e.active)) continue;
      const dx = e.x - this.x, dz = e.z - this.z, d = Math.hypot(dx, dz);
      if (d > bd) continue;
      if (cone && moving && (dx * this.fx + dz * this.fz) / d < 0.6) continue;
      if (!g.world.los(this.x, this.z, e.x, e.z)) continue;
      bd = d; best = e;
    }
    if (best && (!moving || cone)) this.face(best.x - this.x, best.z - this.z);
    return best;
  }
  startAttack() {
    const w = this.weapon;
    if (w.ranged) return this.shoot(false);
    this.aimAssist(w.range + 1.6);
    this.act = 'attack'; this.actT = 0; this.hitSet.clear();
    // 3-hit chain: tap again as a swing ends. Hits 2-3 keep half the gauge; hit 3 is a heavy finisher.
    const chain = this.g.time - (this.lastSwingEnd ?? -9) < 0.45 && (this.comboIdx ?? 2) < 2;
    this.comboIdx = chain ? this.comboIdx + 1 : 0; this.comboQ = false;
    const base = 0.2 + 0.8 * this.gauge * this.gauge;
    if (this.comboIdx === 0) { this.swingPower = base; this.swingFull = this.gauge >= 0.999; this.gauge = 0; }
    else { this.swingPower = Math.max(base, 0.75) * (this.comboIdx === 2 ? 1.45 : 1); this.swingFull = this.comboIdx === 2 || this.gauge >= 0.999; this.gauge *= 0.5; }
    this.anim = 'attack';
    this.g.sound.sfx(w.type === 'blunt' || this.comboIdx === 2 ? 'heavy' : 'swing', this.comboIdx === 2 ? 1.2 : 1);
    this.g.fx.slash(this, w, this.weaponElem, false);
    if (this.comboIdx === 2) { this.g.fx.slash(this, w, this.weaponElem, false); for (let k = 0; k < 6; k++) this.g.fx.dust(this.x + this.fx * 0.8, this.y, this.z + this.fz * 0.8); }
  }
  // bow: loose a porcupine quill (charged = piercing power shot)
  shoot(charged) {
    const g = this.g, s = g.state;
    if ((s.inv.quill || 0) <= 0) {
      if (!this.noQuillT || g.time - this.noQuillT > 3) { g.ui.toast('Out of quills! Hunt Quillbacks or gather shed quills from fallen logs.', 'quill'); this.noQuillT = g.time; }
      g.sound.sfx('deny'); this.act = 'shoot'; this.actT = 0; return;
    }
    s.inv.quill--;
    const tgt = this.aimAssist(this.weapon.range, true);
    const power = charged ? 2.4 : 0.25 + 0.75 * this.gauge * this.gauge, full = charged || this.gauge >= 0.999;
    this.gauge = 0; this.act = 'shoot'; this.actT = 0; this.anim = 'attack';
    g.fireArrow(this, tgt, power, full, charged);
  }
  startSpin() {
    this.act = 'spin'; this.actT = 0; this.hitSet.clear(); this.swingPower = 2.2; this.swingFull = true; this.gauge = 0;
    this.g.sound.sfx('heavy'); this.g.fx.spin(this, this.weaponElem);
  }
  // Dash: fast, passes through foes, i-frames. Dodge an attack at the last moment for a
  // PERFECT dodge (slow-mo + full gauge + Spirit). Press Strike during/just after a dash for a Dash Strike.
  startDash() {
    const g = this.g, inp = g.input;
    if (Math.hypot(inp.mx, inp.mz) > 0.1) this.face(...g.stickWorld());
    this.act = 'dash'; this.actT = 0; this.dashCd = 0.38; this.iframes = 0.34; this.perfectDone = false; this.dashQueued = false; this.ghostT = 0;
    this.lastDashEnd = -9; g.sound.sfx('dash');
  }
  startDashStrike() {
    const g = this.g, w = this.weapon;
    this.aimAssist(w.ranged ? w.range : 3.2, true);
    if (w.ranged) { this.gauge = 1; return this.shoot(false); }
    this.act = 'dstrike'; this.actT = 0; this.hitSet.clear(); this.swingPower = 1.45; this.swingFull = true; this.gauge = 0;
    g.sound.sfx('heavy'); g.fx.slash(this, w, this.weaponElem, false); g.fx.spin(this, this.weaponElem);
  }
  startRush() {
    const g = this.g, inp = g.input;
    if (Math.hypot(inp.mx, inp.mz) > 0.1) this.face(...g.stickWorld()); else this.aimAssist(7);
    this.act = 'rush'; this.actT = 0; this.iframes = 0.5; this.hitSet.clear(); g.sound.sfx('rush'); g.shake = 0.25;
  }
  updateAction(dt) {
    const g = this.g, w = this.weapon;
    switch (this.act) {
      case 'attack': {
        const fin = this.comboIdx === 2, dur = (fin ? 0.36 : 0.3) / w.speed;
        this.anim = 'attack';
        if (this.actT < dur * 0.6) this.move(this.fx * (fin ? 3.2 : 1.6) * dt, this.fz * (fin ? 3.2 : 1.6) * dt);
        if (this.actT > dur * 0.25 && this.actT < dur * 0.7) g.meleeHit(this, w.range * (fin ? 1.15 : 1), w.arc * (fin ? 1.2 : 1), this.swingPower, w.type, this.weaponElem, this.hitSet, this.swingFull);
        if (g.input.btn.attack.pressed && this.actT > dur * 0.3) { g.input.btn.attack.pressed = false; this.comboQ = true; }
        if (this.actT >= dur) {
          this.lastSwingEnd = g.time; this.charge = 0;
          if (this.comboQ && this.comboIdx < 2) { this.act = null; this.startAttack(); }
          else { this.comboQ = false; this.act = g.input.btn.attack.down && !fin ? 'charge' : null; }
        }
        break;
      }
      case 'shoot': {
        this.anim = 'attack';
        if (this.actT >= 0.26 / w.speed) { this.act = g.input.btn.attack.down && (g.state.inv.quill || 0) > 0 ? 'charge' : null; this.charge = 0; }
        break;
      }
      case 'spin': {
        this.anim = 'attack';
        const sp = Math.floor(this.actT * 16) % 4; this.face(...[[0, 1], [1, 0], [0, -1], [-1, 0]][sp]);
        if (this.actT > 0.08 && this.actT < 0.4) g.meleeHit(this, w.range + 0.5, TAU, this.swingPower, w.type, this.weaponElem, this.hitSet, true);
        if (this.actT >= 0.45) this.act = null;
        break;
      }
      case 'dash': {
        this.anim = 'walk'; this.animT += dt * 2;
        const k = 1 - (this.actT / 0.26) * 0.55;
        this.move(this.fx * 13.5 * k * dt, this.fz * 13.5 * k * dt);
        if (Math.random() < 0.6) g.fx.dust(this.x, this.y, this.z);
        this.ghostT -= dt; if (this.ghostT <= 0) { this.ghostT = 0.035; (g.ghosts ||= []).push({ x: this.x, y: this.y, z: this.z, f: this.frameName(), flip: this.flip, t: 0 }); }
        if (g.input.btn.attack.pressed) { g.input.btn.attack.pressed = false; this.dashQueued = true; }
        if (this.actT >= 0.26) { this.act = null; this.lastDashEnd = g.time; if (this.dashQueued) this.startDashStrike(); }
        break;
      }
      case 'dstrike': {
        this.anim = 'attack';
        if (this.actT < 0.16) this.move(this.fx * 8 * dt, this.fz * 8 * dt);
        if (this.actT > 0.04 && this.actT < 0.22) g.meleeHit(this, w.range + 0.35, 2.4, this.swingPower, w.type, this.weaponElem, this.hitSet, true);
        if (this.actT >= 0.28) this.act = null;
        break;
      }
      case 'rush': {
        this.anim = 'attack';
        g.tryBreakCrack(this.x + this.fx * 0.9, this.z + this.fz * 0.9);
        this.move(this.fx * 15 * dt, this.fz * 15 * dt);
        g.fx.rushTrail(this);
        g.meleeHit(this, 1.2, TAU, 2.0, 'pierce', 'fire', this.hitSet, true, 26);
        if (this.actT >= 0.38) this.act = null;
        break;
      }
      case 'burst': {
        this.anim = 'cast';
        if (!this.burstDone && this.actT > 0.12) { this.burstDone = true; g.quillBurst(this); }
        if (this.actT >= 0.4) this.act = null;
        break;
      }
      case 'stomp': {
        this.anim = this.actT < 0.28 ? 'cast' : 'attack';
        this.lift = this.actT < 0.28 ? Math.sin((this.actT / 0.28) * Math.PI) * 0.9 : 0;
        if (!this.stompDone && this.actT >= 0.28) { this.stompDone = true; g.thunderStomp(this); }
        if (this.actT >= 0.5) { this.act = null; this.lift = 0; }
        break;
      }
      case 'cast': {
        this.anim = 'cast';
        if (this.actT >= 0.35) { this.act = null; this.onCastDone?.(); this.onCastDone = null; }
        break;
      }
      case 'hurt': {
        this.anim = 'hurt';
        if (this.actT >= 0.3) this.act = null;
        break;
      }
    }
  }
  draw(R) {
    if (this.shield > 0) { const t = this.g.time, a = Math.min(1, this.shield) * (0.35 + 0.1 * Math.sin(t * 8)); R.add.push(frames.ring, this.x, this.y + 0.05, this.z, { flat: 1, ay: 0.5, ax: 0.5, s: 1.0 + 0.05 * Math.sin(t * 5), em: 1, col: [0.5, 0.95, 0.6, a * 1.6] }); R.add.push(frames.glow, this.x, this.y + 0.9, this.z + 0.12, { ay: 0.5, s: 1.9, col: [0.5, 0.9, 0.6, a * 0.5], em: 1 }); }
    this.drawHero(R);
  }
  drawHero(R) {
    super.draw(R);
    const id = this.g.state.equipped, w = this.weapon, el = this.weaponElem;
    const col = el !== 'none' ? [...ELEMENTS[el].color.map((c) => 0.7 + c * 0.5), 1] : [1, 1, 1, 1];
    if (w.ranged && (this.act === 'shoot' || this.act === 'charge')) {
      // bow held out toward the target
      let rot = 0, ox = 0, oz = 0.12, oy = 0.95;
      if (this.dir === 'side') { ox = this.flip ? -0.42 : 0.42; rot = 0; }
      else if (this.dir === 'down') { rot = Math.PI / 2; oz = 0.2; oy = 0.85; }
      else { rot = Math.PI / 2; oz = -0.15; oy = 1.1; }
      R.cut.push(frames.wpn_boneBow, this.x + ox, this.y + oy + this.lift, this.z + oz, { rot, ay: 0.5, flip: this.flip, col, noShadow: true });
      return;
    }
    if (this.act === 'attack' || this.act === 'spin' || this.act === 'rush' || this.act === 'dstrike') {
      const dur = this.act === 'attack' ? 0.3 / w.speed : this.act === 'dstrike' ? 0.28 : 0.45;
      const t = clamp(this.actT / (dur * 0.7), 0, 1);
      let rot, ox = 0, oz = 0.05, oy = 0.75;
      const wid = w.ranged ? 'quillKnife' : id;
      if (this.act === 'rush' || this.act === 'dstrike') { rot = this.dir === 'side' ? (this.flip ? 1.57 : -1.57) : this.dir === 'up' ? 0 : Math.PI; }
      else if (this.dir === 'down') { rot = Math.PI - 1.3 + t * 2.6; ox = 0.2; oz = 0.12; }
      else if (this.dir === 'up') { rot = -1.2 + t * 2.4; oz = -0.12; oy = 0.95; }
      else { rot = this.flip ? 0.3 + t * 2.5 : -0.3 - t * 2.5; ox = this.flip ? -0.25 : 0.25; oz = 0.1; }
      R.cut.push(frames['wpn_' + wid], this.x + ox, this.y + oy, this.z + oz, { rot, ay: 0.05, flash: el !== 'none' ? 0.15 : 0, col, noShadow: true });
    }
    if (this.act === 'charge' && this.charge > 0.2) {
      const c = this.charge >= 1 ? [1, 0.9, 0.4, 1] : [0.6, 0.8, 1, 0.6 * this.charge];
      R.add.push(frames.ring, this.x, this.y + 0.03, this.z, { flat: 1, ay: 0.5, ax: 0.5, s: 0.5 + 0.12 * Math.sin(this.g.time * 18), em: 1, col: c });
    }
  }
}

export class Companion extends Ent {
  constructor(g, x, z, kind) {
    super(g, x, z);
    this.kind = kind; this.party = true;
    if (kind === 'bone') { this.sprite = 'bone'; this.name = 'Bone'; this.maxHp = this.hp = 60; this.speed = 4.4; this.range = 1.0; this.cdMax = 0.9; this.r = 0.3; }
    else { this.sprite = 'willow'; this.name = 'Willow'; this.maxHp = this.hp = 52; this.speed = 3.8; this.range = 6; this.cdMax = 2.2; this.r = 0.28; this.healCd = 0; }
    this.state = 'follow'; this.cd = 0; this.target = null; this.downT = 0; this.act = null; this.actT = 0; this.idleT = 0; this.slot = kind === 'bone' ? 7 : 13;
  }
  update(dt) {
    const g = this.g, P = g.hero;
    this.tickStatus(dt); this.animT += dt; this.cd -= dt;
    if (this.healCd !== undefined) this.healCd -= dt;
    if (this.state === 'down') {
      this.downT -= dt; this.anim = 'hurt'; this.rot = 1.5; this.alpha = 0.75;
      if (this.downT <= 0) this.revive(0.35);
      return;
    }
    this.rot = 0; this.alpha = 1;
    if (this.act) { this.actT += dt; if (this.actT > 0.3) this.act = null; this.anim = this.act === 'cast' ? 'cast' : 'attack'; return; }
    const dP = this.dist(P);
    if (dP > 16 || (dP > 6 && Math.abs(this.y - P.y) > 1.2)) { const t = P.trail[Math.max(0, P.trail.length - 4)] || P; this.x = t.x; this.z = t.z; this.y = g.world.groundAt(this.x, this.z); }
    if (this.kind === 'willow' && this.healCd <= 0) {
      const hurt = g.party.filter((m) => m.state !== 'down' && m.hp / m.maxHp < 0.45).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (hurt && this.dist(hurt) < 9) {
        this.face(hurt.x - this.x, hurt.z - this.z); this.act = 'cast'; this.actT = 0; this.healCd = 9;
        g.heal(hurt, 22 + g.state.level * 2); g.fx.healBurst(hurt); g.sound.sfx('heal'); g.ui.toast('Willow: “Breathe. I have you.”', 'leaf');
        return;
      }
    }
    if (this.sniff) {
      const c = this.sniff;
      if (c.found || g.inCombat || this.dist(P) > 12) this.sniff = null;
      else {
        const d = Math.hypot(c.x - this.x, c.z - this.z);
        if (d > 0.5) { this.goTo(c.x, c.z, dt, 1.2); if (Math.random() < dt * 1.5) g.fx.dust(this.x, this.y, this.z); return; }
        this.anim = 'idle'; this.sniffT = (this.sniffT || 0) + dt;
        if (Math.random() < dt * 10) g.fx.dust(this.x + this.fx * 0.3, this.y, this.z + this.fz * 0.3);
        if (this.sniffT > 1.1) { this.sniffT = 0; this.sniff = null; g.digCache(c); }
        return;
      }
    }
    if (!this.target || this.target.dead || this.dist(this.target) > 10 || P.dist(this.target) > 9 || (this.kind === 'bone' && this.target.lift > 1.1)) this.target = g.nearestEnemy(P.x, P.z, 7, this, this.kind === 'bone');
    if (this.target && dP < 10) {
      const t = this.target, d = this.dist(t);
      const want = this.kind === 'bone' ? this.range + t.r : this.range;
      if (d > want) this.goTo(t.x, t.z, dt, 1);
      else if (this.kind === 'willow' && d < 2.5) this.goTo(this.x - (t.x - this.x), this.z - (t.z - this.z), dt, 0.8);
      else { this.anim = 'idle'; this.face(t.x - this.x, t.z - this.z); }
      if (d <= want + 0.3 && this.cd <= 0 && this.st.stun <= 0) this.attack(t);
      return;
    }
    const tr = P.trail, idx = Math.max(0, tr.length - 1 - this.slot / 2.5);
    const p = tr[Math.floor(idx)] || P;
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    if (d > 0.45 && dP > 1.3) { this.goTo(p.x, p.z, dt, p.running && d > 1.8 ? 1.75 : d > 3 ? 1.25 : 1); this.idleT = 0; }
    else {
      this.anim = 'idle'; this.idleT += dt;
      if (this.kind === 'bone' && this.idleT > 7 && Math.random() < dt * 0.2) { this.idleT = 0; g.boneDig(this); }
    }
  }
  goTo(x, z, dt, mul) {
    const dx = x - this.x, dz = z - this.z, l = Math.hypot(dx, dz); if (l < 0.01) return;
    const sp = this.speed * mul * (this.st.chill > 0 ? 0.6 : 1);
    this.face(dx, dz);
    let ok = this.move((dx / l) * sp * dt, (dz / l) * sp * dt);
    if (!ok) ok = this.move((-dz / l) * sp * dt, (dx / l) * sp * dt);
    this.unstick(dt, !ok);
    this.anim = 'walk';
  }
  attack(t) {
    const g = this.g; this.face(t.x - this.x, t.z - this.z); this.act = 'attack'; this.actT = 0; this.cd = this.cdMax;
    if (this.kind === 'bone') {
      this.move(this.fx * 0.4, this.fz * 0.4);
      g.sound.sfx('bite'); g.damage(t, 5 + g.state.level * 1.4, { type: 'pierce', elem: 'none', src: this, kb: 2.5 });
    } else {
      this.act = 'cast'; g.spawnProjectile('candle', this, t, 6 + g.state.level * 1.2);
    }
  }
  revive(frac) { this.state = 'follow'; this.hp = Math.max(1, Math.round(this.maxHp * frac)); this.rot = 0; this.alpha = 1; this.g.ui.toast(`${this.name} is back on their feet!`, this.kind === 'bone' ? 'paw' : 'leaf'); }
}

export class NPC extends Ent {
  constructor(g, x, z, id, wander, sprite) {
    super(g, x, z); this.id = id; this.sprite = sprite || id; this.home = { x, z }; this.wander = wander; this.wT = rand(1, 4); this.npc = true; this.r = 0.3;
  }
  update(dt) {
    this.animT += dt;
    const P = this.g.hero;
    if (this.dist(P) < 2.2) { this.face(P.x - this.x, P.z - this.z); this.anim = 'idle'; return; }
    if (!this.wander) { this.anim = 'idle'; return; }
    this.wT -= dt;
    if (this.wT <= 0) { this.wT = rand(2, 5); this.tx = this.home.x + rand(-2, 2); this.tz = this.home.z + rand(-1.5, 1.5); }
    if (this.tx !== undefined && Math.hypot(this.tx - this.x, this.tz - this.z) > 0.2) {
      const dx = this.tx - this.x, dz = this.tz - this.z, l = Math.hypot(dx, dz);
      this.face(dx, dz); if (!this.move((dx / l) * 1.3 * dt, (dz / l) * 1.3 * dt)) this.tx = undefined; this.anim = 'walk';
    } else this.anim = 'idle';
  }
}

// ---------------------------------------------------------------- ENEMIES
export class Enemy extends Ent {
  constructor(g, x, z, type) {
    super(g, x, z);
    const d = (this.def = ENEMIES[type]);
    this.type = type; this.name = d.name; this.sprite = d.sprite; this.enemy = true;
    const lv = d.boss ? 1 : 1 + (g.state.level - 1) * 0.12;
    // region tier: Act II lands are home to tougher, hungrier things
    const tier = d.boss ? 0 : g.world?.def?.tier || 0; this.tier = tier;
    this.maxHp = this.hp = Math.round(d.hp * lv * (1 + tier * 0.45)); this.r = d.r; this.speed = d.speed; this.sideOnly = d.dirs === 'side'; this.scale = d.scale || 1;
    this.home = { x, z }; this.state = 'idle'; this.stT = rand(0, 2); this.cd = rand(0.5, 1.5); this.fly = !!d.fly; this.hpShow = 0;
    this.face(0, 1);
  }
  get dmg() { return this.def.dmg * (this.dmgMul || 1) * (1 + (this.tier || 0) * 0.3) * (1 + (this.g.state.level - 1) * (this.def.boss ? 0.04 : 0.1)); }
  update(dt) {
    const g = this.g;
    this.tickStatus(dt); if (this.dead) return;
    this.animT += dt; this.stT += dt; this.cd -= dt; this.hpShow -= dt;
    if (this.fly && this.def.ai !== 'diver') this.lift = this.def.fly + Math.sin(g.time * 3 + this.home.x) * 0.12;
    if (this.st.stun > 0) { this.anim = 'hurt'; if (this.def.ai === 'diver') this.lift = Math.max(0.3, this.lift - dt * 3); return; }
    if (this.def.ai === 'diver') return this.dive(dt);
    const sp = this.speed * (this.st.chill > 0 ? 0.5 : 1);
    const tgt = g.nearestParty(this.x, this.z, this.def.aggro);
    const AI = this.def.ai;
    switch (this.state) {
      case 'idle': {
        this.anim = 'idle';
        if (tgt && g.world.los(this.x, this.z, tgt.x, tgt.z)) { this.state = 'chase'; this.stT = 0; break; }
        if (this.stT > 2.5) { this.stT = 0; this.wx = this.home.x + rand(-2, 2); this.wz = this.home.z + rand(-2, 2); }
        if (this.wx !== undefined) { const dx = this.wx - this.x, dz = this.wz - this.z, l = Math.hypot(dx, dz); if (l > 0.2) { this.face(dx, dz); if (!this.move((dx / l) * sp * 0.4 * dt, (dz / l) * sp * 0.4 * dt)) this.wx = undefined; this.anim = 'walk'; } }
        break;
      }
      case 'chase': {
        if (!tgt || Math.hypot(this.x - this.home.x, this.z - this.home.z) > 14) { this.state = 'return'; break; }
        this.target = tgt;
        const dx = tgt.x - this.x, dz = tgt.z - this.z, d = Math.hypot(dx, dz);
        this.face(dx, dz);
        const reach = AI === 'lunger' ? 2.4 : AI === 'caster' ? 5.5 : AI === 'quiller' ? 4.2 : 1.15 + tgt.r + this.r * 0.5;
        if (AI === 'caster') {
          if (d < 3.5) { this.move((-dx / d) * sp * dt, (-dz / d) * sp * dt); this.anim = 'walk'; }
          else if (d > 6) { this.move((dx / d) * sp * dt, (dz / d) * sp * dt); this.anim = 'walk'; }
          else { const s = Math.sin(g.time + this.home.z) > 0 ? 1 : -1; this.move((-dz / d) * s * sp * 0.5 * dt, (dx / d) * s * sp * 0.5 * dt); }
          if (this.cd <= 0 && d < 7.5) { this.state = 'windup'; this.stT = 0; }
        } else if (d > reach) {
          let sx = 0, sz = 0; for (const e of g.enemies) { if (e === this || e.dead) continue; const ex = this.x - e.x, ez = this.z - e.z, el = Math.hypot(ex, ez); if (el < 0.9 && el > 0) { sx += ex / el; sz += ez / el; } }
          const mvx = dx / d + sx * 0.6, mvz = dz / d + sz * 0.6, ml = Math.hypot(mvx, mvz);
          const ok = this.move((mvx / ml) * sp * dt, (mvz / ml) * sp * dt) || this.move((-dz / d) * sp * dt, (dx / d) * sp * dt);
          this.unstick(dt, !ok);
          this.anim = 'walk';
        } else if (this.cd <= 0) { this.state = 'windup'; this.stT = 0; }
        else this.anim = 'idle';
        break;
      }
      case 'return': {
        const dx = this.home.x - this.x, dz = this.home.z - this.z, l = Math.hypot(dx, dz);
        if (l < 0.5 || this.stT > 6) { this.state = 'idle'; this.stT = 0; this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.3); break; }
        this.face(dx, dz); this.move((dx / l) * sp * dt, (dz / l) * sp * dt); this.anim = 'walk';
        if (tgt && this.stT > 1) { this.state = 'chase'; this.stT = 0; }
        break;
      }
      case 'windup': {
        const wt = AI === 'lunger' ? 0.4 : AI === 'brute' ? 0.5 : 0.55;
        this.anim = AI === 'caster' ? 'idle' : 'attack';
        if (this.target) this.face(this.target.x - this.x, this.target.z - this.z);
        if (this.stT >= wt) {
          this.state = 'attack'; this.stT = 0; this.hitDone = false;
          if (AI === 'caster' && this.target) g.spawnProjectile(this.def.shot || 'ember', this, this.target, this.dmg);
          if (AI === 'quiller' && this.target) { for (const a of [-0.28, 0, 0.28]) g.spawnQuill(this, Math.atan2(this.target.z - this.z, this.target.x - this.x) + a, this.dmg, 8); g.sound.sfx('swing', 0.6); }
          if (AI === 'brute') g.sound.sfx('swing', 0.7);
        }
        break;
      }
      case 'attack': {
        this.anim = 'attack';
        if (AI === 'lunger') {
          this.move(this.fx * 8.5 * dt, this.fz * 8.5 * dt);
          if (!this.hitDone) for (const p of g.party) if (p.state !== 'down' && this.dist(p) < this.r + p.r + 0.25) { g.damage(p, this.dmg, { src: this, kb: 5 }); this.hitDone = true; g.sound.sfx('bite'); }
          if (this.stT > 0.25) { this.state = 'recover'; this.stT = 0; }
        } else if (AI === 'brute') {
          if (!this.hitDone && this.stT > 0.08) { this.hitDone = true; g.enemyMelee(this, 1.5 * this.scale, 2.0, this.dmg); }
          if (this.stT > 0.3) { this.state = 'recover'; this.stT = 0; }
        } else if (this.stT > 0.3) { this.state = 'recover'; this.stT = 0; }
        break;
      }
      case 'recover': {
        this.anim = 'idle';
        if (this.stT > (AI === 'brute' ? 0.7 : 0.6)) { this.state = 'chase'; this.stT = 0; this.cd = AI === 'caster' || AI === 'quiller' ? rand(1.8, 2.8) : rand(0.4, 1.0); }
        break;
      }
    }
  }
  // Crag Hawk: circles high (only arrows and spells reach it), then dives
  dive(dt) {
    const g = this.g, d0 = this.def, tgt = g.nearestParty(this.x, this.z, d0.aggro);
    const sp = this.speed * (this.st.chill > 0 ? 0.5 : 1);
    this.anim = 'walk';
    const rise = () => { this.lift += (d0.fly + Math.sin(g.time * 3 + this.home.z) * 0.15 - this.lift) * Math.min(1, dt * 3); };
    switch (this.state) {
      case 'idle': case 'return': {
        rise(); const a = g.time * 0.8 + this.home.x, tx = this.home.x + Math.cos(a) * 2.5, tz = this.home.z + Math.sin(a) * 2;
        const dx = tx - this.x, dz = tz - this.z, l = Math.hypot(dx, dz) || 1; this.face(dx, dz); this.move((dx / l) * sp * 0.6 * dt, (dz / l) * sp * 0.6 * dt);
        if (tgt && this.stT > 0.5) { this.state = 'chase'; this.stT = 0; }
        break;
      }
      case 'chase': {
        rise();
        if (!tgt || Math.hypot(this.x - this.home.x, this.z - this.home.z) > 14) { this.state = 'return'; this.stT = 0; break; }
        this.target = tgt;
        const a = g.time * 1.4 + this.home.x, tx = tgt.x + Math.cos(a) * 3.2, tz = tgt.z + Math.sin(a) * 2.4;
        const dx = tx - this.x, dz = tz - this.z, l = Math.hypot(dx, dz) || 1; this.face(dx, dz);
        this.move((dx / l) * sp * Math.min(1, l) * dt, (dz / l) * sp * Math.min(1, l) * dt);
        if (this.cd <= 0) { this.state = 'windup'; this.stT = 0; g.sound.sfx('bark', 0.6); }
        break;
      }
      case 'windup': { rise(); this.anim = 'walk'; this.animT += dt * 2; if (this.target) this.face(this.target.x - this.x, this.target.z - this.z); if (this.stT > 0.55) { this.state = 'attack'; this.stT = 0; this.hitDone = false; const t = this.target || g.hero; const l = Math.hypot(t.x - this.x, t.z - this.z) || 1; this.ddx = (t.x - this.x) / l; this.ddz = (t.z - this.z) / l; } break; }
      case 'attack': {
        this.anim = 'attack'; this.lift = Math.max(0.35, this.lift - dt * 7);
        this.face(this.ddx, this.ddz); this.move(this.ddx * 9 * dt, this.ddz * 9 * dt);
        if (!this.hitDone && this.lift < 1) for (const p of g.party) if (p.state !== 'down' && this.dist(p) < this.r + p.r + 0.3) { g.damage(p, this.dmg, { src: this, kb: 5 }); this.hitDone = true; g.sound.sfx('bite'); }
        if (this.stT > 0.6) { this.state = 'recover'; this.stT = 0; }
        break;
      }
      case 'recover': { this.anim = 'walk'; this.lift = Math.min(this.def.fly, this.lift + dt * 1.3); if (this.stT > 1.1) { this.state = 'chase'; this.stT = 0; this.cd = rand(1.6, 2.6); } break; }
    }
  }
  frameName() {
    if (this.def.dirs === 'none') { const p = this.sprite + '_', k = animInfo(p, 10); return p + (Math.floor(this.animT * k.fps) % k.n); }
    return super.frameName();
  }
  tint() {
    const t = super.tint();
    if ((this.state === 'windup' || this.state?.endsWith?.('W')) && Math.floor(this.stT * 14) % 2 === 0) return [1.7, 0.6, 0.55, t[3]];
    return t;
  }
  draw(R) {
    const fr = frames[this.frameName()] || frames[`${this.sprite}_side_idle0`];
    this.drawShadow(R, this.def.boss ? 1.6 : 1);
    const em = this.def.emissive ? (this.def.boss ? 1.0 : 1.3) : 0;
    const sc = this.scale * (this.deathT ? Math.max(0.01, 1 - this.deathT * 1.6) : 1), rot = this.rot || 0;
    R.cut.push(fr, this.x, this.y + this.lift + (rot ? (fr.h / 13) * sc * 0.5 : 0), this.z, { flip: this.flip, flash: this.flash, col: this.tint(), s: sc, em, rot, ay: rot ? 0.5 : 0 });
    if (this.elite && !this.dead) {
      const t = this.g.time;
      R.add.push(frames.ring, this.x, this.y + 0.04, this.z, { flat: 1, ay: 0.5, ax: 0.5, s: 0.7 * sc + 0.06 * Math.sin(t * 6), em: 1, col: [1, 0.78, 0.25, 0.75] });
      R.add.push(frames.glow, this.x, this.y + this.lift + 0.6 * sc, this.z + 0.05, { ay: 0.5, s: 1.3 * sc, col: [1, 0.8, 0.3, 0.22 + 0.08 * Math.sin(t * 5)], em: 1 });
      if (Math.random() < 0.12) this.g.fx.add({ x: this.x + rand(-0.5, 0.5) * sc, y: this.y + rand(0.1, 1) * sc, z: this.z + 0.1, vy: rand(0.6, 1.2), life: 0.7, frame: 'spark', s: 0.35, col: [1, 0.85, 0.35, 1] });
    }
    if (this.def.emissive && !this.def.boss) { const c = this.def.glow || [1, 0.45, 0.15]; R.add.push(frames.glow, this.x, this.y + this.lift + 0.75, this.z, { ay: 0.5, s: 0.9, col: [c[0], c[1], c[2], 0.5], em: 1 }); }
    if (this.type === 'quillEater' && !this.dead) { const f = this.flip ? -1 : 1, t = this.g.time; for (const k of [0, 1]) R.add.push(frames.glow, this.x + f * (2.55 + k * 0.25), this.y + this.lift + 1.55 - k * 0.05, this.z + 0.12, { ay: 0.5, s: 0.32 + 0.06 * Math.sin(t * 7 + k), col: [1, 0.25, 0.15, 0.95], em: 1 }); R.add.push(frames.glow, this.x, this.y + 1.4, this.z - 0.1, { ay: 0.5, s: 3.2, col: [0.6, 0.15, 0.3, 0.12 + 0.05 * Math.sin(t * 2)], em: 1 }); }
    if (this.type === 'barrowKing' && !this.dead) R.add.push(frames.glow, this.x, this.y + 3.6, this.z + 0.1, { ay: 0.5, s: 1.0, col: [0.65, 0.5, 1, 0.3 + 0.1 * Math.sin(this.g.time * 4)], em: 1 });
    if (this.type === 'frostmane' && !this.dead && Math.random() < 0.25) this.g.fx.add({ x: this.x + rand(-1.5, 1.5), y: this.y + rand(0.5, 2.5), z: this.z + 0.1, vy: rand(-0.3, 0.3), life: 0.8, frame: 'spark', s: 0.35, col: [0.85, 0.95, 1, 0.9] });
    if (this.type === 'stormEagle') R.add.push(frames.glow, this.x, this.y + this.lift + 2.2, this.z - 0.1, { ay: 0.5, s: 2.4, col: [0.4, 0.75, 1, 0.16], em: 1 });
    if (this.type === 'cindermaw') R.add.push(frames.glow, this.x + (this.flip ? -1.5 : 1.5), this.y + 1.6, this.z + 0.1, { ay: 0.5, s: 0.9, col: [1, 0.5, 0.15, 0.35], em: 1 });
    if (this.type === 'thunderhide') R.add.push(frames.glow, this.x - (this.flip ? -0.6 : 0.6), this.y + 2.1 + this.lift, this.z + 0.1, { ay: 0.5, s: 1.6, col: [0.5, 0.85, 1, 0.22 + 0.1 * Math.sin(this.g.time * 6)], em: 1 });
    if (this.st.stun > 0 && this.def.boss) for (let k = 0; k < 3; k++) { const a = this.g.time * 4 + k * 2.1; R.add.push(frames.spark, this.x + Math.cos(a) * 0.7, this.y + this.def.h / 13 + 0.2, this.z + Math.sin(a) * 0.3, { ay: 0.5, s: 0.45, col: [1, 0.95, 0.5, 1], em: 1 }); }
  }
}

// ---------------------------------------------------------------- SPIRIT-BEAST BOSSES
export class Boss extends Enemy {
  constructor(g, x, z, type) { super(g, x, z, type); this.phase = 1; this.active = false; this.pattern = 0; }
  update(dt) {
    const g = this.g;
    this.tickStatus(dt); if (this.dead) return;
    this.animT += dt; this.stT += dt; this.cd -= dt; this.hpShow -= dt;
    if (!this.active) { this.anim = 'idle'; return; }
    if (this.st.stun > 0) { this.anim = 'hurt'; return; }
    if (this.phase === 1 && this.hp < this.maxHp * 0.5) { this.phase = 2; this.onPhase2?.(); }
    const tgt = g.nearestParty(this.x, this.z, 40) || g.hero;
    this.think(dt, tgt);
  }
  end(cd) { this.state = 'chase'; this.stT = 0; this.cd = cd; this.lift = 0; }
  chaseTo(tgt, dt, near, mul = 1) {
    const dx = tgt.x - this.x, dz = tgt.z - this.z, d = Math.hypot(dx, dz);
    this.face(dx, dz); this.anim = 'walk';
    if (d > near) { const ok = this.move((dx / d) * this.speed * mul * (this.st.chill > 0 ? 0.55 : 1) * dt, (dz / d) * this.speed * mul * dt); this.unstick(dt, !ok); }
    return d;
  }
}

export class QuillKing extends Boss {
  constructor(g, x, z) { super(g, x, z, 'quillking'); }
  onPhase2() { const g = this.g; g.sound.sfx('roar', 0.5); g.ui.toast('The Great Quillback bristles — every quill stands on end!', 'quillBurst'); this.state = 'volleyW'; this.stT = 0; }
  think(dt, tgt) {
    const g = this.g;
    switch (this.state) {
      case 'idle': case 'chase': {
        const d = this.chaseTo(tgt, dt, 1.8);
        if (this.cd <= 0) {
          const opts = this.phase === 2 ? ['roll', 'volley', 'roll', 'volley'] : ['volley', 'roll'];
          this.state = (d < 2.2 && this.pattern % 2 ? 'swipe' : opts[this.pattern % opts.length]) + 'W'; this.pattern++; this.stT = 0;
          if (this.state === 'rollW') { this.rdx = (tgt.x - this.x) / (d || 1); this.rdz = (tgt.z - this.z) / (d || 1); g.fx.lineTele(this.x, this.y, this.z, this.rdx, this.rdz, 8, 0.7); }
        }
        break;
      }
      case 'swipeW': this.anim = 'attack'; if (this.stT > 0.45) { g.enemyMelee(this, 2.0, 3.0, this.dmg); g.sound.sfx('heavy'); this.end(0.8); } break;
      case 'volleyW': this.anim = 'attack'; if (this.stT > 0.65) { const n = this.phase === 2 ? 18 : 12, off = rand(0, 1); for (let k = 0; k < n; k++) g.spawnQuill(this, off + (k / n) * TAU, this.dmg * 0.8, 7.5); g.sound.sfx('swing'); this.end(this.phase === 2 ? 0.9 : 1.4); } break;
      case 'rollW': this.anim = 'roll'; this.face(this.rdx, this.rdz); if (this.stT > 0.7) { this.state = 'roll'; this.stT = 0; this.hitSet = new Set(); g.sound.sfx('rush'); } break;
      case 'roll': {
        this.anim = 'roll'; this.rot = (this.rot || 0) + dt * 14 * (this.flip ? 1 : -1);
        const ok = this.move(this.rdx * 9 * dt, this.rdz * 9 * dt);
        for (const p of g.party) if (p.state !== 'down' && !this.hitSet.has(p) && this.dist(p) < this.r + p.r + 0.2) { this.hitSet.add(p); g.damage(p, this.dmg * 1.2, { src: this, kb: 7 }); }
        if (Math.random() < 0.5) g.fx.dust(this.x, this.y, this.z);
        if (!ok || this.stT > 1.0) { this.rot = 0; if (!ok) { g.shake = 0.3; this.st.stun = 1.0; g.sound.sfx('stone'); } this.end(this.phase === 2 ? 0.5 : 0.9); }
        break;
      }
      default: this.state = 'chase';
    }
  }
  frameName() { return this.anim === 'roll' ? 'quillking_side_roll' : super.frameName(); }
}

export class Thunderhide extends Boss {
  constructor(g, x, z) { super(g, x, z, 'thunderhide'); }
  onPhase2() { const g = this.g; g.sound.sfx('roar'); g.shake = 0.6; g.ui.toast('Old Thunderhide bellows. The sky answers.', 'thunderHorn'); this.state = 'stompW'; this.stT = 0; g.fx.telegraph(this.x, this.y, this.z, 4.4, 0.8); }
  think(dt, tgt) {
    const g = this.g;
    switch (this.state) {
      case 'idle': case 'chase': {
        const d = this.chaseTo(tgt, dt, 2.6, 0.8);
        if (this.cd <= 0) {
          const opts = this.phase === 2 ? ['charge', 'stomp', 'charge', 'charge'] : ['charge', 'stomp'];
          let next = opts[this.pattern++ % opts.length];
          if (d < 2.6) next = this.pattern % 2 ? 'kick' : 'stomp';
          this.state = next + 'W'; this.stT = 0;
          if (next === 'charge') { this.cdx = (tgt.x - this.x) / (d || 1); this.cdz = (tgt.z - this.z) / (d || 1); this.face(this.cdx, this.cdz); g.fx.lineTele(this.x, this.y, this.z, this.cdx, this.cdz, 10, 0.85); g.sound.sfx('roar', 0.4); }
          if (next === 'stomp') g.fx.telegraph(this.x, this.y, this.z, 4.4, 0.8);
        }
        break;
      }
      case 'kickW': this.anim = 'charge'; if (this.stT > 0.45) { g.enemyMelee(this, 2.6, 2.4, this.dmg); g.sound.sfx('heavy'); this.end(0.7); } break;
      case 'chargeW': this.anim = 'charge'; if (Math.random() < 0.4) g.fx.dust(this.x - this.fx, this.y, this.z); if (this.stT > 0.85) { this.state = 'charge'; this.stT = 0; this.hitSet = new Set(); g.sound.sfx('rush'); } break;
      case 'charge': {
        this.anim = 'charge'; this.animT += dt * 2;
        const ok = this.move(this.cdx * 11 * dt, this.cdz * 11 * dt);
        if (Math.random() < 0.8) g.fx.dust(this.x - this.fx, this.y, this.z);
        for (const p of g.party) if (p.state !== 'down' && !this.hitSet.has(p) && this.dist(p) < this.r + p.r + 0.3) { this.hitSet.add(p); g.damage(p, this.dmg * 1.3, { src: this, kb: 9, elem: 'storm' }); }
        if (!ok || this.stT > 1.0) {
          if (!ok) { g.shake = 0.6; g.sound.sfx('boom'); g.fx.slam(this.x + this.fx, this.y, this.z + this.fz); this.st.stun = 1.6; g.ui.toast('Thunderhide is dazed — strike now!', 'thunderHorn'); this.end(0.6); }
          else if (this.phase === 2 && !this.second) { this.second = true; this.state = 'chargeW'; this.stT = 0.4; const d = Math.hypot(tgt.x - this.x, tgt.z - this.z) || 1; this.cdx = (tgt.x - this.x) / d; this.cdz = (tgt.z - this.z) / d; this.face(this.cdx, this.cdz); g.fx.lineTele(this.x, this.y, this.z, this.cdx, this.cdz, 10, 0.45); }
          else { this.second = false; this.end(0.8); }
        }
        break;
      }
      case 'stompW': this.anim = 'stomp'; this.lift = Math.min(0.5, this.stT * 0.8); if (this.stT > 0.8) {
        this.lift = 0; g.shake = 0.7; g.sound.sfx('boom'); g.fx.shock(this.x, this.y, this.z, 4.4, [0.6, 0.9, 1]); g.fx.slam(this.x + this.fx * 1.5, this.y, this.z);
        for (const p of g.party) if (p.state !== 'down' && this.dist(p) < 4.4) g.damage(p, this.dmg, { src: this, kb: 6, elem: 'storm' });
        this.end(this.phase === 2 ? 0.7 : 1.1);
      } break;
      default: this.state = 'chase';
    }
  }
}

export class StormEagle extends Boss {
  constructor(g, x, z) { super(g, x, z, 'stormEagle'); this.lift = 0; }
  onPhase2() { const g = this.g; g.sound.sfx('roar'); g.shake = 0.5; g.ui.toast('The Storm Eagle screams. The sky darkens over the aerie.', 'stormPlume'); this.state = 'boltW'; this.stT = 0; this.mkBolts(this.g.nearestParty(this.x, this.z, 40) || g.hero); }
  mkBolts(tgt) { const g = this.g, n = this.phase === 2 ? 7 : 4; this.bolts = []; for (let i = 0; i < n; i++) { const a = rand(0, TAU), r = i === 0 ? 0 : rand(1.2, 3.8); const x = tgt.x + Math.cos(a) * r, z = tgt.z + Math.sin(a) * r; this.bolts.push({ x, z }); g.fx.telegraph(x, g.world.groundAt(x, z), z, 1.0, 1.0); } }
  think(dt, tgt) {
    const g = this.g, F = this.def.fly;
    const up = (k = 2) => { this.lift += (F + Math.sin(g.time * 2.4) * 0.2 - this.lift) * Math.min(1, dt * k); };
    switch (this.state) {
      case 'idle': case 'chase': {
        up(); this.anim = 'walk';
        const a = g.time * 0.9, tx = tgt.x + Math.cos(a) * 4, tz = tgt.z + Math.sin(a) * 2.6 - 1;
        const dx = tx - this.x, dz = tz - this.z, l = Math.hypot(dx, dz) || 1; this.face(tgt.x - this.x, tgt.z - this.z);
        this.move((dx / l) * this.speed * Math.min(1, l / 2) * dt, (dz / l) * this.speed * Math.min(1, l / 2) * dt);
        if (this.cd <= 0) {
          const opts = this.phase === 2 ? ['swoop', 'bolt', 'swoop', 'feathers'] : ['swoop', 'feathers', 'bolt'];
          const next = opts[this.pattern++ % opts.length]; this.state = next + 'W'; this.stT = 0;
          if (next === 'swoop') { const d = Math.hypot(tgt.x - this.x, tgt.z - this.z) || 1; this.sdx = (tgt.x - this.x) / d; this.sdz = (tgt.z - this.z) / d; g.fx.lineTele(this.x, this.y, this.z, this.sdx, this.sdz, Math.min(11, d + 3), 0.8); g.sound.sfx('roar', 0.5); }
          if (next === 'bolt') this.mkBolts(tgt);
        }
        break;
      }
      case 'swoopW': up(); this.anim = 'walk'; this.animT += dt * 2; this.face(this.sdx, this.sdz); if (this.stT > 0.8) { this.state = 'swoop'; this.stT = 0; this.hitSet = new Set(); g.sound.sfx('rush'); } break;
      case 'swoop': {
        this.anim = 'dive'; this.lift = Math.max(0.5, this.lift - dt * 9);
        const ok = this.move(this.sdx * 12 * dt, this.sdz * 12 * dt);
        if (Math.random() < 0.6) g.fx.add({ x: this.x, y: this.y + this.lift + 0.6, z: this.z, life: 0.4, frame: 'glow', s: 0.8, s1: 0.1, col: [0.5, 0.85, 1, 0.7] });
        for (const p of g.party) if (p.state !== 'down' && !this.hitSet.has(p) && this.dist(p) < this.r + p.r + 0.4 && this.lift < 1.4) { this.hitSet.add(p); g.damage(p, this.dmg * 1.25, { src: this, kb: 8, elem: 'storm' }); }
        if (!ok || this.stT > 0.95) { this.state = 'perch'; this.stT = 0; g.shake = 0.3; g.fx.slam(this.x, this.y, this.z); g.sound.sfx('stone'); }
        break;
      }
      case 'perch': this.anim = 'perch'; this.lift = Math.max(0, this.lift - dt * 6); if (this.stT > (this.phase === 2 ? 1.3 : 1.9)) { if (this.phase === 2 && !this.second) { this.second = true; const d = Math.hypot(tgt.x - this.x, tgt.z - this.z) || 1; this.sdx = (tgt.x - this.x) / d; this.sdz = (tgt.z - this.z) / d; this.state = 'swoopW'; this.stT = 0.35; g.fx.lineTele(this.x, this.y, this.z, this.sdx, this.sdz, 9, 0.45); } else { this.second = false; this.state = 'rise'; this.stT = 0; } } break;
      case 'rise': this.anim = 'walk'; up(3); if (this.stT > 0.7) this.end(this.phase === 2 ? 0.6 : 1.0); break;
      case 'boltW': up(); this.anim = 'attack'; if (this.stT > 1.0) { for (const b of this.bolts) { g.fx.skyBolt(b.x, g.world.groundAt(b.x, b.z), b.z); for (const p of g.party) if (p.state !== 'down' && Math.hypot(p.x - b.x, p.z - b.z) < 1.1 + p.r) g.damage(p, 12, { elem: 'storm', kb: 3, src: { x: b.x, z: b.z } }); } g.sound.sfx('jolt'); g.shake = 0.4; this.end(1.0); } break;
      case 'feathersW': up(); this.anim = 'attack'; if (this.stT > 0.6) { const n = this.phase === 2 ? 16 : 12, off = rand(0, 1); for (let k = 0; k < n; k++) g.spawnQuill(this, off + (k / n) * TAU, this.dmg * 0.7, 7.5, 'featherShot'); g.sound.sfx('twangBig'); this.end(1.1); } break;
      default: this.state = 'chase';
    }
  }
  end(cd) { this.state = 'chase'; this.stT = 0; this.cd = cd; }
  frameName() { const a = this.active ? this.anim : 'perch'; if (a === 'dive' || a === 'perch') return `stormEagle_side_${a}`; return super.frameName(); }
}

export class Cindermaw extends Boss {
  constructor(g, x, z) { super(g, x, z, 'cindermaw'); }
  onPhase2() { const g = this.g; this.state = 'roar'; this.stT = 0; g.sound.sfx('roar'); g.shake = 0.6; g.ui.toast('Cindermaw’s mane flares white-hot!', 'el_fire'); g.spawnEnemy('wisp', this.x - 3, this.z + 2); g.spawnEnemy('wisp', this.x + 3, this.z + 2); }
  think(dt, tgt) {
    const g = this.g;
    const dx = tgt.x - this.x, dz = tgt.z - this.z, d = Math.hypot(dx, dz);
    const sp = this.speed * (this.st.chill > 0 ? 0.55 : 1) * (this.phase === 2 ? 1.15 : 1);
    switch (this.state) {
      case 'idle': case 'chase': {
        this.face(dx, dz); this.anim = 'walk';
        if (d > 2.6) this.move((dx / d) * sp * dt, (dz / d) * sp * dt);
        if (this.cd <= 0) {
          const opts = this.phase === 2 ? ['pounce', 'breath', 'rain', 'pounce'] : ['pounce', 'breath', 'swipe'];
          this.state = d < 2.8 ? 'swipeW' : opts[this.pattern++ % opts.length] + 'W'; this.stT = 0;
          if (this.state === 'pounceW') { this.tx = tgt.x; this.tz = tgt.z; g.fx.telegraph(this.tx, g.world.groundAt(this.tx, this.tz), this.tz, 1.7, 0.75); }
          if (this.state === 'rainW') { this.rain = []; for (let i = 0; i < 7; i++) { const a = rand(0, TAU), r = i === 0 ? 0 : rand(1.2, 4); const x = tgt.x + Math.cos(a) * r, z = tgt.z + Math.sin(a) * r; this.rain.push({ x, z }); g.fx.telegraph(x, g.world.groundAt(x, z), z, 1.0, 1.0); } g.sound.sfx('roar', 0.5); }
          if (this.state === 'breathW') g.fx.coneTele(this, 0.8);
        }
        break;
      }
      case 'swipeW': this.anim = 'pounce'; if (this.stT > 0.4) { g.enemyMelee(this, 2.8, 2.2, this.dmg); g.sound.sfx('heavy'); this.end(0.8); } break;
      case 'pounceW': this.anim = 'idle'; this.face(this.tx - this.x, this.tz - this.z); if (this.stT > 0.75) { this.state = 'pounce'; this.stT = 0; this.sx = this.x; this.sz = this.z; g.sound.sfx('roar', 0.6); } break;
      case 'pounce': {
        this.anim = 'pounce';
        const t = Math.min(1, this.stT / 0.5);
        const nx = this.sx + (this.tx - this.sx) * t, nz = this.sz + (this.tz - this.sz) * t;
        this.move(nx - this.x, nz - this.z); this.lift = Math.sin(t * Math.PI) * 1.8;
        if (t >= 1) {
          this.lift = 0; g.shake = 0.5; g.sound.sfx('boom'); g.fx.slam(this.x, this.y, this.z);
          for (const p of g.party) if (p.state !== 'down' && this.dist(p) < 1.9 + p.r) g.damage(p, this.dmg * 1.2, { src: this, kb: 7, elem: 'fire' });
          this.end(this.phase === 2 ? 0.6 : 1.0);
        }
        break;
      }
      case 'breathW': this.anim = 'breath'; if (this.stT > 0.8) { this.state = 'breath'; this.stT = 0; this.tick = 0; g.sound.sfx('fire'); } break;
      case 'breath': {
        this.anim = 'breath'; this.tick -= dt;
        g.fx.breath(this);
        if (this.tick <= 0) {
          this.tick = 0.22;
          for (const p of g.party) {
            if (p.state === 'down') continue;
            const px = p.x - this.x, pz = p.z - this.z, pd = Math.hypot(px, pz);
            if (pd < 6 && (px * this.fx + pz * this.fz) / pd > Math.cos(0.5)) g.damage(p, 5, { src: this, elem: 'fire', kb: 1, burn: true });
          }
        }
        if (this.stT > 1.3) this.end(1.0);
        break;
      }
      case 'rainW': this.anim = 'breath'; if (this.stT > 1.0) { for (const r of this.rain) { g.fx.pillar(r.x, g.world.groundAt(r.x, r.z), r.z); for (const p of g.party) if (p.state !== 'down' && Math.hypot(p.x - r.x, p.z - r.z) < 1.1 + p.r) g.damage(p, 11, { elem: 'fire', kb: 3, src: { x: r.x, z: r.z } }); } g.sound.sfx('boom'); g.shake = 0.4; this.end(1.2); } break;
      case 'roar': this.anim = 'breath'; if (this.stT > 1.0) this.end(0.3); break;
      default: this.state = 'chase';
    }
  }
  frameName() {
    const a = this.anim;
    if (a === 'pounce' || a === 'breath') return `cindermaw_side_${a}`;
    return super.frameName();
  }
}

// ---------------------------------------------------------------- ACT II GUARDIANS
// shared: a ring of telegraphs round the target, then something lands on each
function markRain(g, tgt, n, spread) { const out = []; for (let i = 0; i < n; i++) { const a = rand(0, TAU), r = i === 0 ? 0 : rand(1.2, spread); const x = tgt.x + Math.cos(a) * r, z = tgt.z + Math.sin(a) * r; out.push({ x, z }); g.fx.telegraph(x, g.world.groundAt(x, z), z, 1.0, 1.0); } return out; }
function landRain(g, pts, dmg, elem, fxk) { for (const r of pts) { const y = g.world.groundAt(r.x, r.z); if (fxk === 'bolt') g.fx.skyBolt(r.x, y, r.z); else if (fxk === 'pillar') g.fx.pillar(r.x, y, r.z); else g.fx.explosion(r.x, y, r.z, elem, 1.1); for (const p of g.party) if (p.state !== 'down' && Math.hypot(p.x - r.x, p.z - r.z) < 1.1 + p.r) g.damage(p, dmg, { elem, kb: 3, src: { x: r.x, z: r.z }, chill: elem === 'frost' }); } }
function coneHit(g, e, range, half, dmg, elem) { for (const p of g.party) { if (p.state === 'down') continue; const px = p.x - e.x, pz = p.z - e.z, pd = Math.hypot(px, pz); if (pd < range && (px * e.fx + pz * e.fz) / (pd || 1) > Math.cos(half)) g.damage(p, dmg, { src: e, elem, kb: 1, burn: elem === 'fire', chill: elem === 'frost' }); } }

// Mossback, the Old Snapper (Reedwater Fen): bites, hides and spins, calls up geysers
export class Mossback extends Boss {
  constructor(g, x, z) { super(g, x, z, 'mossback'); }
  onPhase2() { const g = this.g; g.sound.sfx('roar'); g.shake = 0.5; g.ui.toast('Mossback slams the water. Toads boil up from the reeds!', 'snapperPlate'); g.spawnEnemy('toad', this.x - 3, this.z + 2); g.spawnEnemy('toad', this.x + 3, this.z + 2); this.state = 'geyserW'; this.stT = 0; this.rain = markRain(g, g.hero, 6, 4); }
  think(dt, tgt) {
    const g = this.g; this.armor = 1;
    switch (this.state) {
      case 'idle': case 'chase': {
        const d = this.chaseTo(tgt, dt, 2.4, 0.8);
        if (this.cd <= 0) {
          const opts = this.phase === 2 ? ['spin', 'geyser', 'spin', 'bite'] : ['bite', 'spin', 'geyser'];
          let next = opts[this.pattern++ % opts.length]; if (d < 2.6 && next !== 'spin') next = 'bite';
          this.state = next + 'W'; this.stT = 0;
          if (next === 'geyser') { this.rain = markRain(g, tgt, this.phase === 2 ? 6 : 4, 3.8); g.sound.sfx('splash'); }
          if (next === 'spin') { g.sound.sfx('stone'); }
        }
        break;
      }
      case 'biteW': this.anim = 'attack'; if (this.stT > 0.5) { g.enemyMelee(this, 2.8, 1.8, this.dmg * 1.2); g.sound.sfx('bite'); this.end(0.8); } break;
      case 'spinW': this.anim = 'hide'; this.armor = 0.1; if (this.stT > 0.7) { const d = Math.hypot(tgt.x - this.x, tgt.z - this.z) || 1; this.sdx = (tgt.x - this.x) / d; this.sdz = (tgt.z - this.z) / d; this.state = 'spin'; this.stT = 0; this.hitSet = new Set(); this.bounces = this.phase === 2 ? 3 : 2; g.sound.sfx('rush'); } break;
      case 'spin': {
        this.anim = 'hide'; this.armor = 0.1; this.rot = (this.rot || 0) + dt * 16;
        const ok = this.move(this.sdx * 9.5 * dt, this.sdz * 9.5 * dt);
        if (Math.random() < 0.6) g.fx.dust(this.x, this.y, this.z);
        for (const p of g.party) if (p.state !== 'down' && !this.hitSet.has(p) && this.dist(p) < this.r + p.r + 0.2) { this.hitSet.add(p); g.damage(p, this.dmg * 1.1, { src: this, kb: 8 }); }
        if (!ok && this.bounces-- > 0) { const d = Math.hypot(tgt.x - this.x, tgt.z - this.z) || 1; this.sdx = (tgt.x - this.x) / d; this.sdz = (tgt.z - this.z) / d; this.hitSet.clear(); g.shake = 0.3; g.sound.sfx('stone'); }
        else if (!ok || this.stT > 2.6) { this.rot = 0; this.st.stun = 1.4; g.sound.sfx('stone'); g.ui.toast('Mossback is dizzy — hit it now!', 'snapperPlate'); this.end(0.9); }
        break;
      }
      case 'geyserW': this.anim = 'attack'; if (this.stT > 1.0) { landRain(g, this.rain, 13, 'frost', 'pillar'); g.sound.sfx('splash'); g.shake = 0.3; this.end(1.0); } break;
      default: this.state = 'chase';
    }
  }
  frameName() { return this.anim === 'hide' ? 'mossback_side_hide' : super.frameName(); }
}

// The Barrow King (the Barrow Hills): slams, bone spears, a whirling sweep, and the dead at his call
export class BarrowKing extends Boss {
  constructor(g, x, z) { super(g, x, z, 'barrowKing'); this.scale = 1; }
  onPhase2() { const g = this.g; g.sound.sfx('roar'); g.shake = 0.6; g.ui.toast('"RISE." The Barrow King calls his household from the dark.', 'kingsbone'); this.state = 'summonW'; this.stT = 0; }
  think(dt, tgt) {
    const g = this.g;
    switch (this.state) {
      case 'idle': case 'chase': {
        const d = this.chaseTo(tgt, dt, 1.8, this.phase === 2 ? 1.15 : 1);
        if (this.cd <= 0) {
          const opts = this.phase === 2 ? ['slam', 'spears', 'sweep', 'summon', 'spears', 'slam'] : ['slam', 'spears', 'sweep'];
          let next = opts[this.pattern++ % opts.length]; if (d < 2.4 && next === 'spears') next = 'sweep';
          this.state = next + 'W'; this.stT = 0;
          if (next === 'slam') { this.face(tgt.x - this.x, tgt.z - this.z); this.sx = this.x + this.fx * 2; this.sz = this.z + this.fz * 2; g.fx.telegraph(this.sx, g.world.groundAt(this.sx, this.sz), this.sz, 2.4, 0.85); }
          if (next === 'sweep') g.fx.telegraph(this.x, this.y, this.z, 3.0, 0.7);
        }
        break;
      }
      case 'slamW': this.anim = 'attack'; this.lift = Math.min(0.4, this.stT * 0.6); if (this.stT > 0.85) { this.lift = 0; g.shake = 0.6; g.sound.sfx('boom'); g.fx.shock(this.sx, this.y, this.sz, 2.4, [0.7, 0.55, 1]); g.fx.slam(this.sx, this.y, this.sz); for (const p of g.party) if (p.state !== 'down' && Math.hypot(p.x - this.sx, p.z - this.sz) < 2.4 + p.r) g.damage(p, this.dmg * 1.2, { src: { x: this.sx, z: this.sz }, kb: 7, elem: 'stone' }); this.end(this.phase === 2 ? 0.6 : 1.0); } break;
      case 'spearsW': this.anim = 'cast'; this.face(tgt.x - this.x, tgt.z - this.z); if (this.stT > 0.6) { const a0 = Math.atan2(tgt.z - this.z, tgt.x - this.x), n = this.phase === 2 ? 7 : 5; for (let k = 0; k < n; k++) g.spawnQuill(this, a0 + (k - (n - 1) / 2) * 0.2, this.dmg * 0.7, 8.5, 'boneShard'); g.sound.sfx('twangBig'); this.end(1.0); } break;
      case 'sweepW': this.anim = 'attack'; if (this.stT > 0.7) { for (const p of g.party) if (p.state !== 'down' && this.dist(p) < 3.0 + p.r) g.damage(p, this.dmg, { src: this, kb: 8 }); g.fx.shock(this.x, this.y, this.z, 3.0, [0.8, 0.7, 1]); g.sound.sfx('heavy'); this.end(0.8); } break;
      case 'summonW': this.anim = 'cast'; if (this.stT > 1.0) { const n = g.enemies.filter((e) => !e.dead && e.summoned).length; if (n < 4) for (const s of [-1, 1]) { const m = g.spawnEnemy(this.phase === 2 && Math.random() < 0.5 ? 'bonecaptain' : 'bonewalker', this.x + s * 2.4, this.z + 1.6); m.summoned = true; } g.sound.sfx('roar', 0.5); this.end(1.2); } break;
      default: this.state = 'chase';
    }
  }
}

// Frostmane (Frostcrown Pass): pounces, freezing breath, icicle falls, and a howl that brings the pack
export class Frostmane extends Boss {
  constructor(g, x, z) { super(g, x, z, 'frostmane'); }
  onPhase2() { const g = this.g; this.state = 'howlW'; this.stT = 0; g.sound.sfx('roar'); g.shake = 0.6; g.ui.toast('Frostmane howls. The pack answers from the snow.', 'frostFang'); }
  think(dt, tgt) {
    const g = this.g, dx = tgt.x - this.x, dz = tgt.z - this.z, d = Math.hypot(dx, dz), sp = this.speed * (this.st.chill > 0 ? 0.6 : 1) * (this.phase === 2 ? 1.15 : 1);
    switch (this.state) {
      case 'idle': case 'chase': {
        this.face(dx, dz); this.anim = 'walk'; if (d > 2.6) this.move((dx / d) * sp * dt, (dz / d) * sp * dt);
        if (this.cd <= 0) {
          const opts = this.phase === 2 ? ['pounce', 'breath', 'icicles', 'pounce', 'howl'] : ['pounce', 'breath', 'icicles'];
          this.state = d < 2.6 ? 'biteW' : opts[this.pattern++ % opts.length] + 'W'; this.stT = 0;
          if (this.state === 'pounceW') { this.tx = tgt.x; this.tz = tgt.z; g.fx.telegraph(this.tx, g.world.groundAt(this.tx, this.tz), this.tz, 1.9, 0.7); }
          if (this.state === 'icicleW' || this.state === 'iciclesW') { this.rain = markRain(g, tgt, this.phase === 2 ? 8 : 5, 4.2); g.sound.sfx('frost'); }
          if (this.state === 'breathW') g.fx.coneTele(this, 0.75);
        }
        break;
      }
      case 'biteW': this.anim = 'attack'; if (this.stT > 0.4) { g.enemyMelee(this, 2.8, 2.0, this.dmg); g.sound.sfx('bite'); this.end(0.7); } break;
      case 'pounceW': this.anim = 'idle'; this.face(this.tx - this.x, this.tz - this.z); if (this.stT > 0.7) { this.state = 'pounce'; this.stT = 0; this.sx = this.x; this.sz = this.z; g.sound.sfx('roar', 0.6); } break;
      case 'pounce': {
        this.anim = 'attack'; const t = Math.min(1, this.stT / 0.45);
        this.move(this.sx + (this.tx - this.sx) * t - this.x, this.sz + (this.tz - this.sz) * t - this.z); this.lift = Math.sin(t * Math.PI) * 2;
        if (t >= 1) { this.lift = 0; g.shake = 0.5; g.sound.sfx('boom'); g.fx.explosion(this.x, this.y, this.z, 'frost', 1.6); for (const p of g.party) if (p.state !== 'down' && this.dist(p) < 2.0 + p.r) g.damage(p, this.dmg * 1.2, { src: this, kb: 7, elem: 'frost', chill: true }); this.end(this.phase === 2 ? 0.5 : 0.9); }
        break;
      }
      case 'breathW': this.anim = 'attack'; if (this.stT > 0.75) { this.state = 'breath'; this.stT = 0; this.tick = 0; g.sound.sfx('frost'); } break;
      case 'breath': this.anim = 'attack'; this.tick -= dt; g.fx.breath(this, [0.75, 0.92, 1]); if (this.tick <= 0) { this.tick = 0.22; coneHit(g, this, 6, 0.5, 6, 'frost'); } if (this.stT > 1.3) this.end(1.0); break;
      case 'iciclesW': this.anim = 'idle'; if (this.stT > 1.0) { landRain(g, this.rain, 13, 'frost', 'boom'); g.sound.sfx('frost'); g.shake = 0.3; this.end(1.1); } break;
      case 'howlW': this.anim = 'attack'; if (this.stT > 0.9) { g.fx.shock(this.x, this.y, this.z, 5, [0.7, 0.9, 1]); for (const p of g.party) if (p.state !== 'down' && this.dist(p) < 5 + p.r) g.damage(p, 8, { src: this, kb: 5, elem: 'frost', chill: true }); const n = g.enemies.filter((e) => !e.dead && e.summoned).length; if (n < 3) for (const s of [-1, 1]) { const m = g.spawnEnemy('frostwolf', this.x + s * 3, this.z + 2); m.summoned = true; } g.sound.sfx('roar'); this.end(1.0); } break;
      default: this.state = 'chase';
    }
  }
}

// The Quill-Eater (the Ashen Maw): it ate the spirit-beasts' strength and fights with all of it
export class QuillEater extends Boss {
  constructor(g, x, z) { super(g, x, z, 'quillEater'); }
  onPhase2() { const g = this.g; g.sound.sfx('roar'); g.shake = 1; g.R.post.flash = [1, 0.4, 0.3, 0.3]; g.ui.toast('The Quill-Eater splits its stolen quills. The ash begins to fall again.', 'quillStorm'); for (const k of ['ashhound', 'wisp']) g.spawnEnemy(k, this.x + rand(-4, 4), this.z + 3).summoned = true; this.state = 'volleyW'; this.stT = 0; }
  think(dt, tgt) {
    const g = this.g, rage = this.hp < this.maxHp * 0.2 ? 1.3 : 1;
    if (rage > 1 && !this.raged) { this.raged = true; g.ui.toast('The Quill-Eater is desperate — it’s faster now!', 'quillStorm'); }
    switch (this.state) {
      case 'idle': case 'chase': {
        const d = this.chaseTo(tgt, dt, 2.6, rage);
        if (this.cd <= 0) {
          const opts = this.phase === 2 ? ['volley', 'charge', 'breath', 'bolts', 'roll', 'volley', 'summon'] : ['volley', 'roll', 'breath', 'bolts'];
          let next = opts[this.pattern++ % opts.length]; if (d < 2.8 && Math.random() < 0.5) next = 'swipe';
          this.state = next + 'W'; this.stT = 0;
          if (next === 'roll' || next === 'charge') { this.rdx = (tgt.x - this.x) / (d || 1); this.rdz = (tgt.z - this.z) / (d || 1); g.fx.lineTele(this.x, this.y, this.z, this.rdx, this.rdz, 10, 0.7); }
          if (next === 'bolts') this.rain = markRain(g, tgt, this.phase === 2 ? 8 : 5, 4.4);
          if (next === 'breath') g.fx.coneTele(this, 0.8);
        }
        break;
      }
      case 'swipeW': this.anim = 'attack'; if (this.stT > 0.45 / rage) { g.enemyMelee(this, 3.0, 2.6, this.dmg); g.sound.sfx('heavy'); this.end(0.7); } break;
      case 'volleyW': this.anim = 'attack'; if (this.stT > 0.6 / rage) { const n = this.phase === 2 ? 22 : 16, off = rand(0, 1); for (let k = 0; k < n; k++) g.spawnQuill(this, off + (k / n) * TAU, this.dmg * 0.6, 7.5); if (this.phase === 2) setTimeout(() => { if (!this.dead) for (let k = 0; k < n; k++) g.spawnQuill(this, off + 0.14 + (k / n) * TAU, this.dmg * 0.6, 6.5); }, 380); g.sound.sfx('twangBig'); this.end(1.0 / rage); } break;
      case 'rollW': case 'chargeW': this.anim = this.state === 'rollW' ? 'roll' : 'walk'; this.face(this.rdx, this.rdz); if (this.stT > 0.7 / rage) { this.state = this.state === 'rollW' ? 'roll' : 'charge'; this.stT = 0; this.hitSet = new Set(); g.sound.sfx('rush'); } break;
      case 'roll': case 'charge': {
        const roll = this.state === 'roll'; this.anim = roll ? 'roll' : 'walk'; if (roll) this.rot = (this.rot || 0) + dt * 12 * (this.flip ? 1 : -1); else this.animT += dt * 2;
        const ok = this.move(this.rdx * (roll ? 9 : 11) * rage * dt, this.rdz * (roll ? 9 : 11) * rage * dt);
        if (Math.random() < 0.7) g.fx.dust(this.x, this.y, this.z);
        for (const p of g.party) if (p.state !== 'down' && !this.hitSet.has(p) && this.dist(p) < this.r + p.r + 0.3) { this.hitSet.add(p); g.damage(p, this.dmg * 1.25, { src: this, kb: 9, elem: roll ? 'none' : 'storm' }); }
        if (!ok || this.stT > 1.1) { this.rot = 0; if (!ok) { g.shake = 0.6; g.sound.sfx('boom'); this.st.stun = 1.2; } this.end(0.7 / rage); }
        break;
      }
      case 'breathW': this.anim = 'attack'; if (this.stT > 0.8 / rage) { this.state = 'breath'; this.stT = 0; this.tick = 0; g.sound.sfx('fire'); } break;
      case 'breath': this.anim = 'attack'; this.tick -= dt; g.fx.breath(this, [1, 0.35, 0.2]); if (this.tick <= 0) { this.tick = 0.22; coneHit(g, this, 6.5, 0.55, 6, 'fire'); } if (this.stT > 1.4) this.end(1.0 / rage); break;
      case 'boltsW': this.anim = 'attack'; if (this.stT > 1.0 / rage) { landRain(g, this.rain, 14, 'storm', 'bolt'); g.sound.sfx('jolt'); g.shake = 0.4; this.end(1.0 / rage); } break;
      case 'summonW': this.anim = 'attack'; if (this.stT > 0.8) { const n = g.enemies.filter((e) => !e.dead && e.summoned).length; if (n < 3) g.spawnEnemy(Math.random() < 0.5 ? 'ashhound' : 'wisp', this.x + rand(-4, 4), this.z + 3).summoned = true; this.end(0.8); } break;
      default: this.state = 'chase';
    }
  }
  frameName() { return this.anim === 'roll' ? 'quillEater_side_roll' : super.frameName(); }
}

// ---------------------------------------------------------------- PROJECTILES / PICKUPS
export class Projectile {
  constructor(g, o) { Object.assign(this, { t: 0, dead: false, hit: new Set() }, o); this.g = g; }
  update(dt) {
    const g = this.g; this.t += dt;
    const tgt = this.target;
    if (this.kind === 'lob') {
      const k = Math.min(1, this.t / this.dur);
      this.x = this.sx + (this.tx - this.sx) * k; this.z = this.sz + (this.tz - this.sz) * k;
      this.y = this.sy + (this.ty - this.sy) * k + Math.sin(k * Math.PI) * 2.2;
      this.rot = (this.rot || 0) + dt * 10;
      if (k >= 1) { this.dead = true; this.onLand?.(this); }
      return;
    }
    if (this.homing && tgt && !tgt.dead) {
      const dx = tgt.x - this.x, dz = tgt.z - this.z, dy = tgt.y + (tgt.lift || 0) + 0.6 - this.y, l = Math.hypot(dx, dz, dy);
      const k = Math.min(1, dt * this.homing);
      this.vx += ((dx / l) * this.speed - this.vx) * k; this.vz += ((dz / l) * this.speed - this.vz) * k; this.vy += ((dy / l) * this.speed - this.vy) * k;
      if (this.spin) this.rot = Math.atan2(-this.vx, -this.vz);
    }
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    this.trail?.(this, dt);
    const tx = Math.floor(this.x), tz = Math.floor(this.z), w = g.world;
    if (!w.inb(tx, tz) || this.y < w.groundAt(this.x, this.z) - 0.2 || (w.block[w.i(tx, tz)] > 0 && this.y < w.top(tx, tz)) || (w.solid[w.i(tx, tz)] && this.y < w.groundAt(this.x, this.z) + 0.9)) {
      if (!this.ghost) { this.dead = true; this.onEnd?.(this); return; }
    }
    if (this.t > this.life) { this.dead = true; this.onEnd?.(this); return; }
    const pool = this.hostile ? g.party : g.enemies;
    for (const e of pool) {
      if (e.dead || e.state === 'down' || this.hit.has(e) || (e.def?.boss && !e.active)) continue;
      if (Math.hypot(e.x - this.x, e.z - this.z) < e.r + this.rad && Math.abs(e.y + (e.lift || 0) + 0.6 - this.y) < 1.6 + (e.lift || 0) * 0.6) {
        this.hit.add(e); this.onHit?.(this, e);
        if (!this.pierce) { this.dead = true; return; }
      }
    }
  }
  draw(R) {
    const fr = frames[this.frame];
    const gy = this.g.world.groundAt(this.x, this.z);
    R.alpha.push(frames.shadow, this.x, gy + 0.01, this.z, { flat: 1, ay: 0.5, em: 1, s: 0.25 });
    if (this.add) R.add.push(fr, this.x, this.y, this.z, { ay: 0.5, s: this.s || 1, rot: this.rot || 0, col: this.col || [1, 1, 1, 1], em: 1 });
    else R.cut.push(fr, this.x, this.y, this.z, { ay: 0.5, s: this.s || 1, rot: this.rot || 0, em: this.em || 0, noShadow: true, col: this.col || [1, 1, 1, 1] });
    if (this.glowCol) R.add.push(frames.glow, this.x, this.y, this.z, { ay: 0.5, s: this.glowS || 1, col: this.glowCol, em: 1 });
  }
}

export class Pickup {
  constructor(g, x, y, z, item, n = 1) {
    this.g = g; this.x = x; this.y = y + 0.3; this.z = z; this.item = item; this.n = n;
    const a = rand(0, TAU), s = rand(0.8, 2.2); this.vx = Math.cos(a) * s; this.vz = Math.sin(a) * s; this.vy = rand(3, 5); this.t = 0; this.dead = false;
  }
  update(dt) {
    const g = this.g; this.t += dt;
    const gy = g.world.groundAt(this.x, this.z);
    if (this.vy !== 0 || this.y > gy + 0.25) {
      this.vy -= 18 * dt; const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
      if (!g.world.blocked(Math.floor(nx), Math.floor(nz))) { this.x = nx; this.z = nz; }
      this.y += this.vy * dt;
      const gy2 = g.world.groundAt(this.x, this.z) + 0.25;
      if (this.y < gy2) { this.y = gy2; this.vy = Math.abs(this.vy) > 2 ? -this.vy * 0.35 : 0; this.vx *= 0.5; this.vz *= 0.5; }
    }
    const P = g.hero, d = Math.hypot(P.x - this.x, P.z - this.z);
    if (this.t > 0.45 && d < 3) { const k = Math.min(1, dt * 9); this.x += (P.x - this.x) * k; this.z += (P.z - this.z) * k; this.y += (P.y + 0.5 - this.y) * k; }
    if (this.t > 0.45 && d < 0.6) { this.dead = true; g.give(this.item, this.n, true); }
    if (this.t > 40) this.dead = true;
  }
  draw(R) {
    const fr = frames['icon_' + this.item] || frames.spark;
    const b = Math.sin(this.t * 4) * 0.06;
    R.alpha.push(frames.shadow, this.x, this.g.world.groundAt(this.x, this.z) + 0.01, this.z, { flat: 1, ay: 0.5, em: 1, s: 0.22 });
    R.cut.push(fr, this.x, this.y + b, this.z, { ay: 0.3, s: 0.75, em: 1.05, noShadow: true });
    R.add.push(frames.glow, this.x, this.y + b + 0.25, this.z, { ay: 0.5, s: 0.45, col: [1, 0.9, 0.6, 0.35], em: 1 });
  }
}
