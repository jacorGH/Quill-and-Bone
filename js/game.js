// Game: state, systems (combat, alchemy, crafting, powers, story), camera, lighting, save/load.
import { buildTileAtlas, buildSpriteAtlas, frames } from './art.js';
import { World, W, H } from './world.js';
import { Renderer } from './renderer.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { FX } from './fx.js';
import { UI } from './ui.js';
import { Hero, Companion, NPC, Enemy, Boss, Projectile, Pickup } from './entities.js';
import { ITEMS, FORMULAS, WEAPONS, IMBUES, ENEMIES, POWERS, ELEMENTS } from './data.js';
import { clamp, rand, lerp } from './math.js';

const SAVE_KEY = 'qab_save_v1', SET_KEY = 'qab_settings_v1';
const CAMPS = { village: { x: 18.5, z: 54.4 }, ruins: { x: 15.5, z: 17.2 } };

export class Game {
  constructor() {
    this.R = new Renderer(document.getElementById('game'));
    const ta = buildTileAtlas(), sa = buildSpriteAtlas();
    this.R.setAtlases(ta.canvas, sa.canvas);
    this.input = new Input(document.getElementById('touch'));
    this.sound = new Sound();
    this.fx = new FX(this);
    this.ui = new UI(this);
    this.time = 0; this.shake = 0; this.hitstop = 0; this.mode = 'title'; this.floaters = [];
    this.settings = Object.assign({ music: true, sfx: true, quality: matchMedia('(pointer: coarse)').matches ? 'med' : 'high' }, JSON.parse(localStorage.getItem(SET_KEY) || '{}'));
    this.applySettings();
    this.state = this.defaultState();
    this.buildLevel();
    this.R.cam.x = 18.5; this.R.cam.z = 50; this.R.cam.y = 0;
  }
  defaultState() {
    return {
      level: 1, xp: 0, inv: { ash: 3, emberMoss: 3, herb: 2, water: 3 }, weapons: ['ironQuill'], equipped: 'ironQuill', imbues: {},
      formulas: { fireball: { lvl: 1, xp: 0 }, mend: { lvl: 1, xp: 0 } }, quick: 'fireball', powers: [], flags: {}, chests: {}, party: [],
      stats: { kills: 0, crafted: 0, casts: 0, time: 0 }, camp: 'village', pos: { x: 18.5, z: 58.5 }, hp: {},
    };
  }
  setSetting(k, v) { this.settings[k] = v; localStorage.setItem(SET_KEY, JSON.stringify(this.settings)); this.applySettings(); }
  applySettings() {
    const q = this.R.quality, s = this.settings.quality;
    Object.assign(q, s === 'high' ? { scale: 1, shadows: true, shadowSize: 2048, dof: true, bloom: true } : s === 'med' ? { scale: 0.75, shadows: true, shadowSize: 1024, dof: true, bloom: true } : { scale: 0.55, shadows: false, shadowSize: 1024, dof: false, bloom: false });
    this.R.w = 0; // force resize
    this.sound.setMusic(this.settings.music); this.sound.setSfx(this.settings.sfx);
  }

  // ------------------------------------------------------------ LEVEL
  buildLevel() {
    const w = (this.world = new World());
    w.addCampfire(15.5, 18.4, true);
    if (this.state.flags.crackBroken) w.breakCrack();
    this.R.setWorldMesh(w.buildMesh());
    this.R.setStatic((b) => { for (const d of w.decor) b.push(frames[d.frame], d.x, d.y, d.z, { s: d.s, flip: d.flip }); });
    this.enemies = []; this.projectiles = []; this.pickups = []; this.npcs = []; this.interact = [];
    this.hero = new Hero(this, this.state.pos.x, this.state.pos.z);
    this.companions = [];
    for (const k of this.state.party) this.addCompanion(k, true);
    for (const it of w.interact) {
      const o = { ...it, y: w.groundAt(it.x, it.z) };
      if (it.type === 'npc') { if (it.id === 'tallow' && this.state.party.includes('tallow')) continue; o.ent = new NPC(this, it.x, it.z, it.id, it.wander); this.npcs.push(o.ent); }
      if (it.type === 'node') o.ready = true;
      this.interact.push(o);
    }
    this.spawnEnemies();
    this.bossActive = false; w.gateClosed = false;
    const hp = this.state.hp;
    for (const m of this.party) { if (hp[m.sprite]) m.hp = Math.min(m.maxHp, hp[m.sprite]); }
    this.ui.buildParty();
    this.zone = null;
  }
  spawnEnemies() {
    this.enemies = this.enemies.filter((e) => false);
    this.boss = null;
    for (const s of this.world.spawns) {
      if (s.type === 'cindermaw') { if (!this.state.flags.bossDead) { this.boss = new Boss(this, s.x, s.z); this.enemies.push(this.boss); } continue; }
      this.enemies.push(new Enemy(this, s.x, s.z, s.type));
    }
  }
  spawnEnemy(type, x, z) { const e = new Enemy(this, x, z, type); e.state = 'chase'; this.enemies.push(e); this.fx.explosion(x, e.y, z, 'fire', 0.8); return e; }
  get party() { return [this.hero, ...this.companions]; }
  addCompanion(kind, silent) {
    const P = this.hero, c = new Companion(this, P.x + (kind === 'bone' ? 0.8 : -0.8), P.z + 0.6, kind);
    if (!this.world.canStand(c.x, c.z, c.r, c.y)) { c.x = P.x; c.z = P.z; c.y = P.y; }
    const lv = this.state.level - 1; c.maxHp += lv * 7; c.hp = c.maxHp;
    this.companions.push(c);
    if (!silent) { if (!this.state.party.includes(kind)) this.state.party.push(kind); this.ui.buildParty(); }
  }
  nextXp() { return Math.round(18 * Math.pow(this.state.level, 1.55)); }

  // ------------------------------------------------------------ FLOW
  newGame() { localStorage.removeItem(SAVE_KEY); this.state = this.defaultState(); this.buildLevel(); this.start(true); }
  continueGame() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s) this.state = Object.assign(this.defaultState(), s); } catch { /* corrupt save */ }
    this.buildLevel(); this.start(false);
  }
  hasSave() { return !!localStorage.getItem(SAVE_KEY); }
  start(intro) {
    this.mode = 'play'; this.sound.init();
    document.body.classList.add('playing');
    this.hero.maxHp = 80 + (this.state.level - 1) * 10; if (!this.state.hp.quill) this.hero.hp = this.hero.maxHp; else this.hero.hp = Math.min(this.hero.maxHp, this.state.hp.quill);
    this.R.cam.x = this.hero.x; this.R.cam.z = this.hero.z; this.R.cam.y = this.hero.y;
    this.R.post.fade = 0;
    if (intro) setTimeout(() => this.ui.dialog([
      { who: '', text: 'Wick Hamlet. The wind tastes of cinders tonight.' },
      { who: 'Quill', icon: 'portrait_quill', text: 'Bone? …Bone! Where’s my dog?' },
      { who: '', text: 'Find Elder Bram by the village fire.' },
    ]), 700);
  }
  toTitle() { this.save(); this.mode = 'title'; document.body.classList.remove('playing'); document.getElementById('title').classList.remove('hidden'); this.refreshTitle?.(); }
  save() {
    if (this.mode !== 'play') return;
    const s = this.state; s.pos = { x: this.hero.x, z: this.hero.z }; s.hp = {}; for (const m of this.party) s.hp[m.sprite] = Math.max(1, Math.round(m.hp));
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  }

  // ------------------------------------------------------------ INVENTORY
  has(cost) { return Object.entries(cost).every(([k, n]) => (this.state.inv[k] || 0) >= n); }
  take(cost) { for (const [k, n] of Object.entries(cost)) this.state.inv[k] -= n; }
  give(item, n = 1, pickup) {
    this.state.inv[item] = (this.state.inv[item] || 0) + n;
    if (pickup) { this.sound.sfx('pickup'); this.floater(this.hero.x, this.hero.y + 2, this.hero.z, `+${n} ${ITEMS[item].name}`, '#f4e6b0', false); }
  }
  craft(r) {
    if (!this.has(r.cost) || this.state.weapons.includes(r.id)) return;
    this.take(r.cost); this.state.weapons.push(r.id); this.state.stats.crafted++;
    this.sound.sfx('craft'); this.ui.toast(`Forged ${WEAPONS[r.id].name}! Equip it from the Ring ◈ → Arsenal.`, 'w_' + r.id);
    this.fx.sparkle(this.hero.x, this.hero.y + 0.5, this.hero.z, [1, 0.7, 0.3]);
  }
  imbue(id, elem) {
    const c = IMBUES[elem].cost; if (!this.has(c)) return;
    this.take(c); this.state.imbues[id] = elem; this.sound.sfx('craft');
    this.ui.toast(`${WEAPONS[id].name} now burns with ${ELEMENTS[elem].name}.`, 'el_' + elem);
  }

  // ------------------------------------------------------------ COMBAT
  nearestEnemy(x, z, range, from) {
    let best = null, bd = range;
    for (const e of this.enemies) {
      if (e.dead || (e.def.boss && !e.active)) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bd && (!from || this.world.los(from.x, from.z, e.x, e.z))) { bd = d; best = e; }
    }
    return best;
  }
  nearestParty(x, z, range) {
    let best = null, bd = range;
    for (const p of this.party) { if (p.state === 'down' || p.hp <= 0) continue; const d = Math.hypot(p.x - x, p.z - z) * (p === this.hero ? 0.85 : 1); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  enemyNear(ent, r) { return this.enemies.some((e) => !e.dead && (!e.def.boss || e.active) && Math.hypot(e.x - ent.x, e.z - ent.z) < r); }
  meleeHit(a, range, arc, power, type, elem, hitSet, full, flat) {
    for (const e of this.enemies) {
      if (e.dead || hitSet.has(e) || (e.def.boss && !e.active)) continue;
      const dx = e.x - a.x, dz = e.z - a.z, d = Math.hypot(dx, dz);
      if (d > range + e.r || Math.abs(e.y - a.y) > 1.6) continue;
      if (arc < 6 && d > e.r + 0.25 && (dx * a.fx + dz * a.fz) / d < Math.cos(arc / 2)) continue;
      hitSet.add(e);
      const w = WEAPONS[this.state.equipped];
      const dmg = flat ?? (w.dmg + (this.state.level - 1) * 1.5) * power;
      this.damage(e, dmg, { type, elem, src: a, kb: 2.5 + power * 1.5, full });
    }
  }
  enemyMelee(e, range, arc, dmg) {
    for (const p of this.party) {
      if (p.state === 'down') continue;
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
      if (d > range + p.r) continue;
      if (d > 0.5 && (dx * e.fx + dz * e.fz) / d < Math.cos(arc / 2)) continue;
      this.damage(p, dmg, { src: e, kb: 5 });
    }
  }
  damage(t, amt, o = {}) {
    if (t.dead || (t.party && (t.state === 'down' || t.hp <= 0))) return;
    if (t.party && t.iframes > 0) return;
    const fx = this.fx, y = t.y + (t.lift || 0) + 1.1;
    if (t.enemy) {
      const d = t.def;
      const tm = o.type ? d.types[o.type] ?? 1 : 1, em = o.elem && o.elem !== 'none' ? d.elems[o.elem] ?? 1 : 1;
      const mult = tm * em;
      if (mult === 0) { this.floater(t.x, y, t.z, 'IMMUNE', '#9a94a8', false); this.sound.sfx('resist'); fx.hitSpark(t.x, y - 0.4, t.z, o.elem); return; }
      let n = Math.max(1, Math.round(amt * mult * rand(0.9, 1.1)));
      t.hp -= n; t.flash = 1; t.hpShow = 3;
      const col = mult >= 1.4 ? '#ffb040' : mult <= 0.65 ? '#a8a2b4' : '#fff4dc';
      this.floater(t.x, y, t.z, String(n), col, mult >= 1.4 || o.full, mult >= 1.4 ? 'WEAK!' : mult <= 0.65 ? 'resist' : '');
      if (!o.dot) { this.sound.sfx(mult >= 1.4 ? 'weak' : mult <= 0.65 ? 'resist' : 'hit'); fx.hitSpark(t.x, y - 0.4, t.z + 0.1, o.elem, o.full || mult >= 1.4); }
      if (o.kb && o.src) { const dx = t.x - o.src.x, dz = t.z - o.src.z, l = Math.hypot(dx, dz) || 1; t.kbx = (dx / l) * o.kb * d.kb; t.kbz = (dz / l) * o.kb * d.kb; }
      if (!d.boss && (o.full || n > t.maxHp * 0.25) && t.state !== 'idle') { t.state = 'recover'; t.stT = 0; }
      if (t.state === 'idle' || t.state === 'return') { t.state = 'chase'; t.stT = 0; }
      if (o.elem === 'fire' && (o.burn || Math.random() < 0.3) && em > 0) t.st.burn = 3;
      if (o.elem === 'frost' && em > 0) t.st.chill = 3;
      if (o.elem === 'storm' && Math.random() < 0.25) t.st.stun = Math.max(t.st.stun, 0.6);
      if (o.stun && !d.boss) t.st.stun = Math.max(t.st.stun, o.stun);
      if (o.full) this.hitstop = 0.06;
      if (t.hp <= 0) this.kill(t);
    } else {
      const n = Math.max(1, Math.round(amt * rand(0.9, 1.1)));
      t.hp -= n; t.flash = 0.55; t.iframes = t === this.hero ? 0.8 : 0.45;
      this.floater(t.x, y, t.z, String(n), '#ff6a5a', false);
      this.sound.sfx('hurt');
      if (o.kb && o.src) { const dx = t.x - o.src.x, dz = t.z - o.src.z, l = Math.hypot(dx, dz) || 1; t.kbx = (dx / l) * o.kb; t.kbz = (dz / l) * o.kb; }
      if (o.burn) t.st.burn = 2;
      if (t === this.hero) { this.shake = Math.max(this.shake, 0.25); if (t.act !== 'rush') { t.act = 'hurt'; t.actT = 0; } }
      if (t.hp <= 0) {
        t.hp = 0;
        if (t === this.hero) this.wipe();
        else { t.state = 'down'; t.downT = 14; this.ui.toast(`${t.name} is down!`, t.kind === 'bone' ? 'paw' : 'candle'); }
      }
    }
  }
  heal(t, n) { if (t.state === 'down') { t.state = 'follow'; t.hp = 0; } t.hp = Math.min(t.maxHp, t.hp + n); this.floater(t.x, t.y + 1.6, t.z, '+' + Math.round(n), '#8aff9a', false); }
  kill(e) {
    e.dead = true; e.deathT = 0.0001; this.state.stats.kills++;
    this.fx.death(e); this.sound.sfx('die');
    for (const [item, p] of e.def.drops) if (Math.random() < p) this.pickups.push(new Pickup(this, e.x, e.y, e.z, item));
    this.gainXp(e.def.xp);
    if (e.type === 'bonecaptain' && !this.state.flags.captainDead) { this.state.flags.captainDead = true; this.ui.toast('The Bone Captain’s key clatters free. The cage can be opened!', 'bone'); }
    if (e.def.boss) this.bossDefeated();
  }
  gainXp(n) {
    const s = this.state; s.xp += n;
    while (s.xp >= this.nextXp()) {
      s.xp -= this.nextXp(); s.level++;
      this.hero.maxHp += 10; for (const c of this.companions) c.maxHp += 7;
      for (const m of this.party) if (m.state !== 'down') m.hp = m.maxHp;
      this.sound.sfx('level'); this.ui.toast(`Level up! Quill is now Lv ${s.level}.`, 'portrait_quill');
      this.floater(this.hero.x, this.hero.y + 2.2, this.hero.z, 'LEVEL UP', '#ffe070', true);
    }
  }
  floater(x, y, z, text, col, big, sub) { this.floaters.push({ x, y, z, text, col, big, sub, t: 0, life: 1.0 }); }

  // ------------------------------------------------------------ ALCHEMY
  castQuick() { this.castFormula(this.state.quick); }
  castFormula(id) {
    const f = FORMULAS[id], h = this.hero;
    if (!f || (h.act && h.act !== 'charge')) return;
    if (!this.has(f.cost)) { this.sound.sfx('deny'); this.ui.toast(`Not enough ingredients for ${f.name}: ${Object.entries(f.cost).map(([k, n]) => `${ITEMS[k].name}`).join(' + ')}`, id); return; }
    this.take(f.cost);
    h.act = 'cast'; h.actT = 0; this.sound.sfx('cast'); this.fx.castCircle(h, f.elem);
    const st = this.state.formulas[id];
    const pow = f.power * (1 + 0.18 * (st.lvl - 1)) * (1 + 0.06 * (this.state.level - 1));
    const tgt = f.target === 'enemy' ? (this.nearestEnemy(h.x, h.z, 10, h) || this.nearestEnemy(h.x, h.z, 10)) : null;
    if (tgt) h.face(tgt.x - h.x, tgt.z - h.z);
    h.onCastDone = () => {
      this.state.stats.casts++;
      st.xp++; if (st.xp >= st.lvl * 3 && st.lvl < 9) { st.xp = 0; st.lvl++; this.sound.sfx('level'); this.ui.toast(`${f.name} rose to Lv ${st.lvl}!`, id); }
      switch (id) {
        case 'fireball': this.spawnProjectile('fireball', h, tgt, pow); break;
        case 'hardball': this.spawnProjectile('rock', h, tgt, pow); break;
        case 'frostLance': this.spawnProjectile('frost', h, tgt, pow); break;
        case 'sparkJolt': this.chainJolt(h, tgt, pow); break;
        case 'mend': for (const m of this.party) { this.heal(m, pow); this.fx.healBurst(m); } this.sound.sfx('heal'); break;
      }
    };
  }
  spawnProjectile(kind, src, tgt, dmg) {
    const sx = src.x + src.fx * 0.4, sy = src.y + (src.lift || 0) + 0.9, sz = src.z + src.fz * 0.4;
    const aim = (spd) => { if (tgt) { const dx = tgt.x - sx, dz = tgt.z - sz, dy = tgt.y + (tgt.lift || 0) + 0.6 - sy, l = Math.hypot(dx, dy, dz) || 1; return [(dx / l) * spd, (dy / l) * spd, (dz / l) * spd]; } return [src.fx * spd, 0, src.fz * spd]; };
    const P = (o) => { const p = new Projectile(this, { x: sx, y: sy, z: sz, life: 3, rad: 0.35, ...o }); this.projectiles.push(p); return p; };
    if (kind === 'fireball' || kind === 'candle') {
      const big = kind === 'fireball', [vx, vy, vz] = aim(big ? 7 : 8);
      P({ vx, vy, vz, speed: big ? 7.5 : 8, homing: tgt ? 5 : 0, target: tgt, frame: 'fireball', add: true, s: big ? 1.1 : 0.6, glowCol: [1, 0.5, 0.15, 0.9], glowS: big ? 1.4 : 0.8, light: [1, 0.5, 0.15], col: [1, 1, 1, 1],
        trail: (p) => { if (Math.random() < 0.7) this.fx.add({ x: p.x, y: p.y, z: p.z, vy: 0.5, life: 0.35, frame: 'glow', s: big ? 0.5 : 0.3, s1: 0.05, col: [1, 0.55, 0.15, 0.8] }); },
        onHit: (p, e) => { if (big) this.aoe(p.x, p.z, 1.4, dmg, 'fire', { burn: true }); else this.damage(e, dmg, { elem: 'fire', src: p, kb: 1.5 }); this.fx.explosion(p.x, this.world.groundAt(p.x, p.z), p.z, 'fire', big ? 1.4 : 0.7); if (big) this.sound.sfx('boom'); },
        onEnd: (p) => { this.fx.explosion(p.x, this.world.groundAt(p.x, p.z), p.z, 'fire', 0.8); if (big) this.aoe(p.x, p.z, 1.3, dmg * 0.8, 'fire', {}); } });
      if (big) this.sound.sfx('fire');
    } else if (kind === 'ember') {
      const [vx, vy, vz] = aim(5.5);
      P({ vx, vy, vz, speed: 5.5, homing: 1.2, target: tgt, frame: 'fireball', add: true, s: 0.6, hostile: true, glowCol: [1, 0.4, 0.1, 0.8], light: [1, 0.4, 0.1], life: 2.6,
        trail: (p) => { if (Math.random() < 0.5) this.fx.ember(p.x, p.y, p.z); },
        onHit: (p, e) => { this.damage(e, dmg, { elem: 'fire', src: p, kb: 2 }); this.fx.explosion(p.x, p.y - 0.6, p.z, 'fire', 0.5); } });
    } else if (kind === 'frost') {
      const [vx, , vz] = aim(15);
      const l = Math.hypot(vx, vz) || 1;
      P({ vx: (vx / l) * 15, vy: 0, vz: (vz / l) * 15, frame: 'frost', add: true, s: 1.1, pierce: true, rad: 0.5, life: 0.75, rot: Math.atan2(-vz, vx) - Math.PI / 2, glowCol: [0.5, 0.85, 1, 0.7], light: [0.5, 0.85, 1], ghost: false,
        trail: (p) => this.fx.add({ x: p.x, y: p.y, z: p.z, life: 0.3, frame: 'spark', s: 0.4, col: [0.7, 0.95, 1, 1] }),
        onHit: (p, e) => { this.damage(e, dmg, { elem: 'frost', src: p, kb: 2 }); this.fx.frostBurst(e.x, e.y + 0.8, e.z); } });
      this.sound.sfx('frost');
    } else if (kind === 'rock') {
      const tx = tgt ? tgt.x : src.x + src.fx * 4, tz = tgt ? tgt.z : src.z + src.fz * 4;
      const p = P({ kind: 'lob', sx, sy, sz, tx, tz, ty: this.world.groundAt(tx, tz) + 0.3, dur: 0.55, frame: 'rockball', s: 1.3, em: 0,
        onLand: (p) => { this.aoe(p.x, p.z, 1.3, dmg, 'stone', { stun: 1.4 }); this.fx.explosion(p.x, this.world.groundAt(p.x, p.z), p.z, 'stone', 1.3); this.fx.slam(p.x, this.world.groundAt(p.x, p.z), p.z); this.sound.sfx('stone'); this.shake = 0.3; } });
      p.add = false;
    }
  }
  aoe(x, z, r, dmg, elem, o) {
    for (const e of this.enemies) { if (e.dead || (e.def.boss && !e.active)) continue; const d = Math.hypot(e.x - x, e.z - z); if (d < r + e.r) this.damage(e, dmg * (d < r * 0.5 ? 1 : 0.75), { elem, src: { x, z }, kb: 4, ...o }); }
  }
  chainJolt(h, tgt, pow) {
    this.sound.sfx('jolt');
    if (!tgt) { this.fx.bolt(h.x, h.y + 1, h.z, h.x + h.fx * 4, h.y + 0.5, h.z + h.fz * 4); return; }
    const hit = new Set(); let cur = tgt, from = { x: h.x, y: h.y + 1.1, z: h.z }, k = 1;
    for (let i = 0; i < 4 && cur; i++) {
      hit.add(cur);
      this.fx.bolt(from.x, from.y, from.z, cur.x, cur.y + (cur.lift || 0) + 0.7, cur.z);
      this.damage(cur, pow * k, { elem: 'storm', src: from, kb: 1, stun: 0.8 });
      from = { x: cur.x, y: cur.y + 0.7, z: cur.z }; k *= 0.85;
      let nb = null, bd = 4.5; for (const e of this.enemies) { if (e.dead || hit.has(e) || (e.def.boss && !e.active)) continue; const d = Math.hypot(e.x - from.x, e.z - from.z); if (d < bd) { bd = d; nb = e; } }
      cur = nb;
    }
  }

  // ------------------------------------------------------------ POWERS
  usePower() {
    const h = this.hero;
    if (!this.state.powers.includes('fangRush')) { this.ui.toast('No power yet. Defeat a great foe to take theirs.', 'locked'); this.sound.sfx('deny'); return; }
    if (h.powerCd > 0) return;
    h.startRush();
  }
  tryBreakCrack(x, z) {
    const w = this.world, tx = Math.floor(x), tz = Math.floor(z);
    if (!w.inb(tx, tz) || !w.crack[w.i(tx, tz)]) return;
    w.breakCrack(); this.state.flags.crackBroken = true;
    this.R.setWorldMesh(w.buildMesh());
    this.fx.debrisBurst(28.5, w.groundAt(28.5, 12.5), 12.5); this.sound.sfx('break'); this.shake = 0.8; this.hitstop = 0.1;
    this.ui.toast('The bone-fused wall shatters!', 'fangRush');
  }

  // ------------------------------------------------------------ INTERACTION & STORY
  doInteract(it) {
    const s = this.state, f = s.flags, ui = this.ui, h = this.hero;
    h.face(it.x - h.x, it.z - h.z);
    const say = (who, text, icon) => ({ who, text, icon });
    switch (it.type) {
      case 'npc': return this.talk(it.id);
      case 'sign': return ui.dialog([it.text]);
      case 'forge': if (!f.metSmith) return this.talk('smith'); this.sound.sfx('ui'); return ui.openForge();
      case 'campfire': return this.rest(it);
      case 'node': {
        if (!it.ready) { ui.toast('Picked clean. It will regrow after you rest at a campfire.', it.item); return; }
        const n = it.item === 'rime' || it.item === 'amber' ? 1 + (Math.random() < 0.5 ? 1 : 0) : 2;
        it.ready = false; this.give(it.item, n, true); this.fx.sparkle(it.x, it.y + 0.2, it.z);
        if (!f['first_' + it.item]) { f['first_' + it.item] = true; ui.toast(`${ITEMS[it.item].name}: ${ITEMS[it.item].desc}`, it.item); }
        return;
      }
      case 'cage': {
        if (s.party.includes('bone')) return ui.dialog(['The cage hangs open. Bone refuses to look at it.']);
        if (!f.captainDead) return ui.dialog([say('', 'A bone cage, locked tight. Bone whines and paws at the bars.'), say('', 'The Bone Captain in the blue rags must carry the key.')]);
        return ui.dialog([
          say('', 'The rusted key turns. The cage door swings wide—'),
          say('Bone', 'Wuff! WUFF!', 'portrait_bone'),
          say('Quill', 'I know, I know. I missed you too. Come on — they’ll pay for this.', 'portrait_quill'),
          say('', 'Bone joined the party! When you stand still, Bone sniffs out alchemy ingredients.'),
        ], () => { this.addCompanion('bone'); this.sound.sfx('bark'); this.save(); });
      }
      case 'tome': {
        const id = it.formula;
        if (s.formulas[id]) return ui.dialog(['The tome’s pages have crumbled to ash.']);
        s.formulas[id] = { lvl: 1, xp: 0 }; this.sound.sfx('open');
        const F = FORMULAS[id];
        return ui.dialog([`A charred alchemist’s tome. You copy a formula into your journal…`, `Learned ${F.name}! (${Object.keys(F.cost).map((k) => ITEMS[k].name).join(' + ')}) — ${F.desc}`, 'Set it as your quick formula from the Ring ◈ → Alchemy.']);
      }
      case 'chest': {
        if (s.chests[it.id]) return;
        s.chests[it.id] = true; this.sound.sfx('open');
        const loot = Object.entries(it.loot);
        for (const [k, n] of loot) this.give(k, n);
        const lines = [`Found: ${loot.map(([k, n]) => `${n} ${ITEMS[k].name}`).join(', ')}.`];
        if (it.formula && !s.formulas[it.formula]) { s.formulas[it.formula] = { lvl: 1, xp: 0 }; lines.push(`Inside the lid, a formula scratched in amber: ${FORMULAS[it.formula].name}! (Amber + Spring Water — chains lightning between foes.)`); }
        this.fx.sparkle(it.x, it.y + 0.5, it.z, [1, 0.9, 0.4]);
        return ui.dialog(lines, () => { this.save(); if (it.id === 'alcove' && !f.sliceDone) { f.sliceDone = true; this.sound.play('victory'); setTimeout(() => ui.endCard(s.stats), 400); } });
      }
      case 'crack': {
        if (s.powers.includes('fangRush')) { h.face(1, 0); h.startRush(); return; }
        return ui.dialog(['A wall of bone and slag, fused by terrible heat. Cracks glow faintly from within.', 'Something with real force could break through…']);
      }
    }
  }
  talk(id) {
    const s = this.state, f = s.flags, ui = this.ui;
    const E = (t) => ({ who: 'Elder Bram', text: t, icon: null }), T = (t) => ({ who: 'Sister Tallow', text: t, icon: 'portrait_tallow' }), Hk = (t) => ({ who: 'Hesk the Smith', text: t });
    if (id === 'elder') {
      if (!f.talkedElder) {
        return ui.dialog([
          E('Quill! Thank the embers you’re awake.'),
          E('The bone-dead came through the Ashwood last night. They dragged your hound off to their camp — west of the old road, past the river.'),
          E('Worse: something huge prowls the Ember Ruins. Cindermaw, the Ashen Hound. The dead do its bidding.'),
          E('You’ve your mother’s satchel and her formulas. Ash and Ember Moss make Fireball. Wild Herb and Spring Water make Mend. Gather what grows — you’ll need it.'),
          E('Hesk at the Bone-Forge turns monster parts into weapons. And Sister Tallow at the shrine has been asking for you.'),
        ], () => { f.talkedElder = true; ui.toast('Tip: tap the flask button to cast your quick formula.', 'fireball'); });
      }
      if (!s.party.includes('bone')) return ui.dialog([E('West through the Ashwood, by the old road. Bring him home, child.')]);
      if (!f.bossDead) return ui.dialog([E('Bone! Good dog. Now — the ruins. Up the old stair, through the gate. End this.'), E('Fire won’t touch that beast. Find something colder.')]);
      return ui.dialog([E('The ash has stopped falling. You did it, Quill.'), E('That power you took from it… the old ones did the same. Every great beast you fell will teach you something.')]);
    }
    if (id === 'tallow') {
      return ui.dialog([
        T('Quill. The candles guttered the moment they took Bone. I knew you’d go after him.'),
        T('I’m coming. Don’t argue — someone has to keep you breathing.'),
        { who: '', text: 'Sister Tallow joined the party! She heals the wounded and hurls candle-flame at foes.' },
      ], () => {
        const it = this.interact.find((i) => i.type === 'npc' && i.id === 'tallow');
        if (it) { this.npcs = this.npcs.filter((n) => n !== it.ent); this.interact = this.interact.filter((i) => i !== it); }
        this.addCompanion('tallow'); this.sound.sfx('heal'); this.save();
      });
    }
    if (id === 'smith') {
      f.metSmith = true;
      return ui.dialog([
        Hk('Quill. Heard about the dog. Rotten business.'),
        Hk('Bring me what the dead leave behind — bone, fang, hide. I’ll forge you something meaner than that quill-sticker.'),
        Hk('Tip: blades skate off the dead. Bonewalkers break under a club. Wisps laugh at steel unless it’s imbued.'),
        Hk('Got spare ingredients? I can sear an element right into the metal. Use the anvil when you’re ready.'),
      ]);
    }
    const lines = {
      villager: ['Mira: The river’s been warm all week. Warm! In autumn!', 'Mira: Clay along the riverbank is good for Hardball, if you know the formula.'],
      villager2: ['Tobin: I saw a wisp near the ruins once. Fire went right through it— Hesk says frost does the trick.', 'Tobin: Rest at a campfire and the herbs grow back. Don’t ask me how.'],
    }[id] || ['…'];
    ui.dialog([lines[Math.floor(Math.random() * lines.length)]]);
  }
  rest(it) {
    const s = this.state;
    s.camp = it.z < 30 ? 'ruins' : 'village';
    for (const m of this.party) { m.state = m.state === 'down' ? 'follow' : m.state; m.hp = m.maxHp; m.st.burn = 0; m.rot = 0; m.alpha = 1; }
    for (const i of this.interact) if (i.type === 'node') i.ready = true;
    this.spawnEnemies();
    this.sound.sfx('save'); this.R.post.fade = 0.2;
    this.save();
    this.ui.dialog(['You rest by the fire. Wounds close; the night grows quiet.', 'Party healed • Ingredients regrew • Foes returned • Game saved.']);
  }
  boneDig(b) {
    const pool = ['clay', 'clay', 'herb', 'ash', 'amber', 'water', 'boneDust', 'emberMoss'];
    if (this.world.zoneAt(b.z).name === 'Ember Ruins') pool.push('rime', 'rime');
    const item = pool[Math.floor(Math.random() * pool.length)];
    this.pickups.push(new Pickup(this, b.x, b.y, b.z, item));
    for (let i = 0; i < 6; i++) this.fx.dust(b.x, b.y, b.z);
    this.sound.sfx('bark'); this.ui.toast(`Bone dug up ${ITEMS[item].name}!`, 'paw');
  }
  wipe() {
    if (this.wiping) return; this.wiping = true;
    this.ui.toast('Quill falls…', 'portrait_quill');
    setTimeout(() => {
      const c = CAMPS[this.state.camp] || CAMPS.village;
      const h = this.hero; h.x = c.x; h.z = c.z; h.y = this.world.groundAt(c.x, c.z); h.hp = h.maxHp; h.act = null; h.trail = []; h.st.burn = 0;
      for (const m of this.companions) { m.x = c.x + rand(-1, 1); m.z = c.z + 0.8; m.y = h.y; m.hp = m.maxHp; m.state = 'follow'; m.rot = 0; m.alpha = 1; }
      if (this.bossActive) { this.bossActive = false; this.world.gateClosed = false; this.ui.bossBar(null); }
      this.spawnEnemies(); this.projectiles = [];
      this.R.cam.x = h.x; this.R.cam.z = h.z; this.R.post.fade = 0;
      this.wiping = false; this.ui.toast('You wake beside the campfire.', 'candle');
    }, 1600);
  }
  startBoss() {
    const b = this.boss; if (!b || this.bossActive) return;
    this.bossActive = true; b.active = true; b.state = 'roar'; b.stT = 0; b.hp = b.maxHp; b.phase = 1;
    this.world.gateClosed = true;
    for (const c of this.companions) { c.x = clamp(this.hero.x + rand(-1, 1), 16.6, 19.4); c.z = 6.8; c.y = this.world.groundAt(c.x, c.z); }
    this.sound.sfx('roar'); this.sound.play('boss'); this.shake = 0.7;
    this.ui.bossBar(b.name); this.ui.banner('Cindermaw', 'the Ashen Hound');
  }
  bossDefeated() {
    const f = this.state.flags; f.bossDead = true; this.bossActive = false; this.world.gateClosed = false;
    this.ui.bossBar(null); this.shake = 1; this.hitstop = 0.4; this.R.post.flash = [1, 0.85, 0.6, 0.8];
    const b = this.boss;
    for (let i = 0; i < 4; i++) setTimeout(() => this.fx.explosion(b.x + rand(-1.5, 1.5), b.y, b.z + rand(-0.5, 0.5), 'fire', 2), i * 220);
    this.sound.sfx('boom');
    setTimeout(() => {
      this.sound.sfx('power'); this.state.powers.push('fangRush');
      this.ui.powerGet(POWERS[0], () => {
        this.ui.dialog([
          { who: '', text: 'Cindermaw crumbles into a drift of glowing cinders. A blazing mote leaps into your quill.' },
          { who: 'Quill', icon: 'portrait_quill', text: 'It’s… in me. I can feel the rush.' },
          { who: '', text: 'Tap ⚡ to use Fang Rush. Try it on that fused wall on the east side of the ruins.' },
        ], () => this.save());
      });
    }, 1300);
  }

  // dynamic resolution: keep phones near 60fps by trimming render scale
  perfTick(dt) {
    const p = (this.perf ||= { acc: 0, n: 0, t: 0 });
    p.acc += dt; p.n++; p.t += dt;
    if (p.t < 2) return;
    const avg = p.acc / p.n, q = this.R.quality, max = { high: 1, med: 0.75, low: 0.55 }[this.settings.quality];
    if (avg > 1 / 42 && q.scale > 0.5) { q.scale = Math.max(0.5, q.scale - 0.08); }
    else if (avg < 1 / 57 && q.scale < max) { q.scale = Math.min(max, q.scale + 0.04); }
    p.acc = p.n = p.t = 0;
  }
  // ------------------------------------------------------------ LOOP
  update(dt) {
    this.time += dt;
    const inp = this.input, ui = this.ui;
    inp.update(dt);
    ui.tick(dt);
    this.R.post.fade = Math.min(1, this.R.post.fade + dt * 1.5);
    this.R.post.flash[3] = Math.max(0, this.R.post.flash[3] - dt * 1.5);
    if (this.mode === 'title') { const c = this.R.cam; c.x = 18.5 + Math.sin(this.time * 0.07) * 6; c.z = 47 + Math.sin(this.time * 0.05) * 4; c.y = 0; this.ambient(dt); this.fx.update(dt); inp.endFrame(); return; }
    if (inp.btn.menu.pressed && !ui.lines && !ui.forgeOpen && !ui.cinematic) { if (ui.ringOpen) ui.closeRing(); else ui.openRing(); }
    if (ui.modal) { inp.endFrame(); return; }
    if (this.hitstop > 0) { this.hitstop -= dt; inp.endFrame(); return; }
    this.state.stats.time += dt;
    this.locked = this.wiping;
    const h = this.hero;
    // interactable proximity
    this.nearInteract = null; let bd = 1.6;
    for (const it of this.interact) {
      if (it.type === 'npc') { it.x = it.ent.x; it.z = it.ent.z; it.y = it.ent.y; }
      if (it.type === 'chest' && this.state.chests[it.id]) continue;
      if (it.type === 'crack' && this.state.flags.crackBroken) continue;
      const d = Math.hypot(it.x - h.x, it.z - h.z) - (it.type === 'forge' || it.type === 'crack' ? 0.6 : 0) - (it.type === 'campfire' ? 0.5 : 0);
      if (d < bd && Math.abs((it.y ?? h.y) - h.y) < 1.2) { bd = d; this.nearInteract = it; }
    }
    h.update(dt);
    for (const c of this.companions) c.update(dt);
    for (const n of this.npcs) n.update(dt);
    for (const e of this.enemies) {
      if (e.dead) { e.deathT += dt; continue; }
      if (Math.hypot(e.x - h.x, e.z - h.z) < 22 || e.def.boss) e.update(dt);
    }
    this.enemies = this.enemies.filter((e) => !e.dead || e.deathT < 0.6 || e === this.boss);
    for (const p of this.projectiles) p.update(dt);
    this.projectiles = this.projectiles.filter((p) => !p.dead);
    for (const p of this.pickups) p.update(dt);
    this.pickups = this.pickups.filter((p) => !p.dead);
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter((f) => f.t < f.life);
    this.fx.update(dt);
    // boss arena trigger
    if (this.boss && !this.state.flags.bossDead && !this.bossActive && h.z < 7.3 && h.y > 1.5) this.startBoss();
    if (this.world.gateClosed && Math.random() < dt * 40) this.fx.gateFlame(rand(16, 20), 2, 8.5);
    // zone/music
    const zn = this.world.zoneAt(h.z);
    if (zn !== this.zone) { this.zone = zn; if (!this.bossActive) { ui.banner(zn.name); this.sound.play(zn.music); } }
    if (!this.bossActive && this.state.flags.bossDead && this.sound.track === 'boss') this.sound.play(zn.music);
    this.ambient(dt);
    this.camera(dt);
    inp.endFrame();
  }
  ambient(dt) {
    const c = this.R.cam, zn = this.world.zoneAt(c.z);
    const k = Math.min(1, dt * 1.5), e = this.R.env;
    for (const key of ['amb', 'sun', 'fog']) for (let i = 0; i < 3; i++) e[key][i] = lerp(e[key][i], zn[key][i], k);
    const rate = zn.name === 'Wick Hamlet' ? 3 : 9;
    for (let i = 0; i < 3; i++) if (Math.random() < dt * rate) this.fx.ash(c.x, c.y, c.z);
    for (const em of this.world.emitters) {
      if (Math.abs(em.x - c.x) > 13 || Math.abs(em.z - c.z) > 12) continue;
      if (em.kind === 'flame') { if (Math.random() < dt * 14) this.fx.flame(em.x, em.y, em.z, em.s); }
      else if (em.kind === 'campfire') { if (Math.random() < dt * 30) this.fx.flame(em.x + rand(-0.15, 0.15), em.y, em.z, 1.5); if (Math.random() < dt * 3) this.fx.smoke(em.x, em.y + 1, em.z); }
      else if (em.kind === 'smoke') { if (Math.random() < dt * 2.5) this.fx.smoke(em.x, em.y, em.z, em.s); }
    }
  }
  camera(dt) {
    const c = this.R.cam, h = this.hero;
    const tx = h.x + h.fx * 0.5, tz = h.z + h.fz * 0.3 + (this.bossActive ? -1.2 : 0), ty = h.y;
    const k = Math.min(1, dt * 4.5);
    c.x += (clamp(tx, 7, W - 7) - c.x) * k; c.z += (clamp(tz, 3, H - 3.5) - c.z) * k; c.y += (ty - c.y) * Math.min(1, dt * 3);
    c.dist = lerp(c.dist, this.bossActive ? 16.5 : 14, Math.min(1, dt * 2));
    this.shake = Math.max(0, this.shake - dt * 2);
    this.shakeOff = this.shake > 0 ? [rand(-1, 1) * this.shake * 0.35, rand(-1, 1) * this.shake * 0.25] : [0, 0];
  }
  gatherLights() {
    const c = this.R.cam, t = this.time, list = [];
    for (const l of this.world.lights) {
      const d = Math.hypot(l.x - c.x, l.z - c.z); if (d > 20) continue;
      const f = 1 + Math.sin(t * 13 + l.seed) * l.flick * 0.5 + Math.sin(t * 7.3 + l.seed * 2) * l.flick * 0.5;
      list.push({ ...l, i: 1.15 * f, d });
    }
    for (const l of this.fx.activeLights()) list.push({ ...l, d: Math.hypot(l.x - c.x, l.z - c.z) - 4 });
    for (const p of this.projectiles) if (p.light) list.push({ x: p.x, y: p.y, z: p.z, r: p.light[0], g: p.light[1], b: p.light[2], rad: 4.5, i: 1.8, d: -1 });
    for (const e of this.enemies) if (!e.dead && e.def.light) { const L = e.def.light; list.push({ x: e.x, y: e.y + e.lift + 1, z: e.z + 0.3, r: L[0], g: L[1], b: L[2], rad: L[3], i: 1.2, d: Math.hypot(e.x - c.x, e.z - c.z) - 2 }); }
    // Quill's satchel lantern: a soft warm light that makes him readable in dark areas
    const h = this.hero; list.push({ x: h.x, y: h.y + 1.6, z: h.z + 0.6, r: 1, g: 0.85, b: 0.6, rad: 3.2, i: 0.45, d: -2 });
    list.sort((a, b) => a.d - b.d);
    this.R.setLights(list.slice(0, 16));
  }
  draw() {
    const R = this.R; R.cut.clear(); R.alpha.clear(); R.add.clear();
    if (this.mode === 'play') {
      for (const it of this.interact) {
        if (it.type === 'node' && it.ready) { R.cut.push(frames['node_' + it.item], it.x, it.y, it.z, {}); if (Math.sin(this.time * 3 + it.x) > 0.6) R.add.push(frames.spark, it.x + Math.sin(this.time + it.z) * 0.3, it.y + 0.4, it.z + 0.05, { s: 0.3, ay: 0.5, col: [1, 1, 0.8, 0.8], em: 1 }); }
        if (it.type === 'chest') R.cut.push(frames[this.state.chests[it.id] ? 'chest_open' : 'chest'], it.x, it.y, it.z, {});
        if (it.type === 'tome') { R.cut.push(frames.tome, it.x, it.y, it.z, {}); if (!this.state.formulas[it.formula]) R.add.push(frames.glow, it.x, it.y + 1.3, it.z + 0.05, { ay: 0.5, s: 0.7 + Math.sin(this.time * 3) * 0.1, col: [0.8, 0.5, 1, 0.6], em: 1 }); }
        if (it.type === 'cage') {
          const freed = this.state.party.includes('bone');
          if (!freed) R.cut.push(frames.bone_down_idle0, it.x, it.y, it.z - 0.08, {});
          R.cut.push(frames[freed ? 'cage_broken' : 'cage'], it.x, it.y, it.z, {});
        }
      }
      if (!this.state.flags.crackBroken) R.add.push(frames.glow, 28.05, 3.2, 12.5, { ay: 0.5, s: 1.0 + Math.sin(this.time * 2) * 0.15, col: [1, 0.45, 0.15, 0.35], em: 1 });
      for (const n of this.npcs) n.draw(R);
      for (const e of this.enemies) if (!e.dead || e.deathT < 0.6) e.draw(R);
      for (const m of this.companions) m.draw(R);
      this.hero.draw(R);
      for (const p of this.projectiles) p.draw(R);
      for (const p of this.pickups) p.draw(R);
    }
    this.fx.draw(R);
    this.gatherLights();
    const c = R.cam, sx = c.x, sz = c.z;
    if (this.shakeOff) { c.x += this.shakeOff[0]; c.z += this.shakeOff[1]; }
    R.render(this.time);
    c.x = sx; c.z = sz;
    this.ui.drawOverlay();
    if (this.mode === 'play') this.ui.updateHud();
  }
}
