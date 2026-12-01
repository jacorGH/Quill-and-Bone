// Game: state, systems (combat, bow, alchemy, crafting, beast powers, story), camera, lighting, save/load.
import { buildTileAtlas, buildSpriteAtlas, frames } from './art.js';
import { World } from './world.js';
import { REGIONS, nextHop } from './regions.js';
import { Renderer } from './renderer.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { FX } from './fx.js';
import { UI } from './ui.js';
import { Hero, Companion, NPC, Enemy, QuillKing, Thunderhide, Cindermaw, StormEagle, Mossback, BarrowKing, Frostmane, QuillEater, Projectile, Pickup } from './entities.js';
import { ITEMS, FORMULAS, WEAPONS, IMBUES, POWERS, ELEMENTS, TRADES } from './data.js';
import { clamp, rand, lerp } from './math.js';

let SAVE_KEY = 'qab_save_v3'; const SET_KEY = 'qab_settings_v1';
const CAMPS = { village: ['village', 25.5, 24.4], ashwood: ['ashwood', 40.5, 60.2], cliffs: ['cliffs', 22, 44.2], hornhill: ['hornhill', 30.5, 30.4], terraces: ['terraces', 10, 27.8] };
const TOTAL_CACHES = 19, TOTAL_AMBUSHES = 5;
const BOSSES = { quillking: QuillKing, thunderhide: Thunderhide, cindermaw: Cindermaw, stormEagle: StormEagle, mossback: Mossback, barrowKing: BarrowKing, frostmane: Frostmane, quillEater: QuillEater };
const SEALS = ['reedSeal', 'boneSeal', 'frostSeal'];

export class Game {
  constructor(opts = {}) {
    this.dev = !!opts.dev; if (this.dev) SAVE_KEY = 'qab_save_dev';
    this.R = new Renderer(document.getElementById('game'));
    const ta = buildTileAtlas(), sa = buildSpriteAtlas();
    this.R.setAtlases(ta.canvas, sa.canvas);
    this.input = new Input(document.getElementById('touch'));
    this.input.onTap = (x, y) => this.worldTap(x, y);
    this.input.onTwoFinger = () => { if (this.mode !== 'play' || this.ui.lines || this.ui.forgeOpen || this.ui.cinematic) return; if (this.ui.ringOpen) this.ui.closeRing(); else this.ui.openRing(); };
    this.timeScale = 1; this.ghosts = [];
    this.sound = new Sound();
    this.fx = new FX(this);
    this.ui = new UI(this);
    this.time = 0; this.shake = 0; this.hitstop = 0; this.mode = 'title'; this.floaters = [];
    this.settings = Object.assign({ ringLive: false, music: true, sfx: true, quality: matchMedia('(pointer: coarse)').matches ? 'med' : 'high' }, JSON.parse(localStorage.getItem(SET_KEY) || '{}'));
    this.applySettings();
    this.state = this.defaultState();
    this.loadRegion('village', 'start');
    this.R.cam.x = 25.5; this.R.cam.z = 26; this.R.cam.y = 0;
  }
  defaultState() {
    return {
      level: 1, xp: 0, inv: { ash: 3, emberMoss: 3, herb: 2, water: 3 }, weapons: ['quillKnife'], equipped: 'quillKnife', imbues: {},
      formulas: { fireball: { lvl: 1, xp: 0 }, mend: { lvl: 1, xp: 0 } }, quick: 'fireball', powers: [], power: null, flags: {}, chests: {}, party: [],
      stats: { kills: 0, crafted: 0, casts: 0, time: 0, maxHits: 0, champions: 0 }, camp: 'village', region: 'village', pos: null, hp: {}, bonusHp: 0, harvest: {}, caches: {}, ambushDone: {},
    };
  }
  setSetting(k, v) { this.settings[k] = v; localStorage.setItem(SET_KEY, JSON.stringify(this.settings)); this.applySettings(); }
  applySettings() {
    const q = this.R.quality, s = this.settings.quality;
    Object.assign(q, s === 'high' ? { scale: 1, shadows: true, shadowSize: 2048, dof: true, bloom: true } : s === 'med' ? { scale: 0.75, shadows: true, shadowSize: 1024, dof: true, bloom: true } : { scale: 0.55, shadows: false, shadowSize: 1024, dof: false, bloom: false });
    this.R.w = 0;
    this.sound.setMusic(this.settings.music); this.sound.setSfx(this.settings.sfx);
  }

  // ------------------------------------------------------------ LEVEL
  loadRegion(id, at) {
    const def = REGIONS[id] || REGIONS.village, f = this.state.flags, s = this.state;
    const w = (this.world = new World(def));
    s.region = def.id;
    if (f.crackBroken) w.breakCrack();
    if (f.boulderBroken) w.breakBoulder();
    for (const d of w.doors) if (f['door_' + d.id]) w.openDoor(d.id);
    this.R.setWorldMesh(w.buildMesh());
    this.rebuildStatic();
    this.enemies = []; this.projectiles = []; this.pickups = []; this.npcs = []; this.interact = []; this.ghosts = []; this.floaters = [];
    this.ambush = null; this.hitCount = 0; this.battleT = 0;
    const p = typeof at === 'string' || !at ? w.entries[at] || w.entries.start || w.entries[Object.keys(w.entries)[0]] : at;
    if (!this.hero) {
      this.hero = new Hero(this, p.x, p.z);
      this.companions = [];
      for (const k of s.party) this.addCompanion(k, true);
    } else {
      const h = this.hero; h.x = p.x; h.z = p.z; h.y = w.groundAt(p.x, p.z); h.trail = []; h.act = null; h.lift = 0; h.kbx = h.kbz = 0;
      for (const c of this.companions) { c.x = p.x + rand(-0.6, 0.6); c.z = p.z + 0.5; c.y = h.y; c.target = null; c.sniff = null; c.kbx = c.kbz = 0; }
    }
    const harvested = s.harvest[def.id] || [];
    w.interact.forEach((it, nid) => {
      if (it.type === 'boulder' && f.boulderBroken) return;
      const o = { ...it, nid, y: w.groundAt(it.x, it.z) };
      if (it.type === 'npc') { if (it.id === 'willow' && s.party.includes('willow')) return; o.ent = new NPC(this, it.x, it.z, it.id, it.wander, it.sprite); this.npcs.push(o.ent); }
      if (it.type === 'node') o.ready = !harvested.includes(nid);
      this.interact.push(o);
    });
    this.exitGrace = 0.7;
    for (const it of this.interact) if (it.type === 'brazier' && f['lit_' + it.id]) this.addBrazierLight(it);
    this.breakables = w.breakables.filter((b) => !w.blocked(Math.floor(b.x), Math.floor(b.z))).map((b) => ({ ...b, y: w.groundAt(b.x, b.z), dead: false }));
    this.caches = w.caches.filter((c) => !s.caches[c.id]).map((c) => ({ ...c, y: w.groundAt(c.x, c.z) }));
    this.spawnEnemies();
    this.zone = null;
    this.ui.buildParty(); this.ui.buildMinimap?.();
  }
  // walk into an exit: fade out, load the linked region, fade in
  transition(e) {
    if (this.transit) return;
    this.transit = { t: 0, e };
    this.sound.sfx('dash', 0.5);
  }
  rebuildStatic() {
    const w = this.world;
    this.R.setStatic((b) => { for (const d of w.decor) b.push(frames[d.frame], d.x, d.y, d.z, d.flat ? { s: d.s, flip: d.flip, flat: 1, ay: 0.5 } : { s: d.s, flip: d.flip }); });
    // water tiles near the camera get glints, ripples round rocks and the odd leaping fish
    this.waterTiles = [];
    for (let z = 0; z < w.H; z++) for (let x = 0; x < w.W; x++) { const i = w.i(x, z); if (w.surf[i] === 'water' && !w.block[i]) this.waterTiles.push([x, z, w.h[i]]); }
    this.fishT = 2;
  }
  waterLife(dt) {
    const wt = this.waterTiles; if (!wt || !wt.length) return;
    const c = this.R.cam, near = (p) => Math.abs(p[0] - c.x) < 13 && Math.abs(p[1] - c.z) < 10;
    for (let k = 0; k < 3; k++) { const p = wt[Math.floor(Math.random() * wt.length)]; if (near(p) && Math.random() < dt * 30) this.fx.add({ x: p[0] + Math.random(), y: p[2] + 0.05, z: p[1] + Math.random(), life: rand(0.3, 0.7), frame: 'spark', s: rand(0.25, 0.45), col: [1, 1, 0.92, 0.9], em: 1 }); }
    for (const r of this.world.rocksInWater) if (Math.random() < dt * 0.9 && Math.abs(r.x - c.x) < 14 && Math.abs(r.z - c.z) < 11) this.fx.add({ x: r.x, y: r.y + 0.02, z: r.z, frame: 'ring', flat: true, life: 1.1, s: 0.35, s1: 0.9, col: [0.85, 0.95, 1, 0.45], mode: 'alpha' });
    this.fishT -= dt;
    if (this.fishT <= 0) {
      this.fishT = rand(2.5, 6);
      const w = this.world, cand = wt.filter((p) => near(p) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => w.inb(p[0] + dx, p[1] + dz) && w.surf[w.i(p[0] + dx, p[1] + dz)] === 'water'));
      if (cand.length) {
        const p = cand[Math.floor(Math.random() * cand.length)], x = p[0] + 0.5, z = p[1] + 0.5, y = p[2], dir = Math.random() < 0.5 ? -1 : 1;
        this.fx.add({ x, y, z, vx: dir * 1.3, vy: 3.6, grav: 9, life: 0.8, frame: 'fish', mode: 'cut', em: 0.3, s: 0.9, flip: dir > 0, vr: dir * 3.5, rot: -dir * 0.9, floor: y - 1, fade: false });
        const splash = (sx, d) => { this.fx.add({ x: sx, y: y + 0.02, z, frame: 'ring', flat: true, life: 0.7, s: 0.3, s1: 1.1, col: [0.9, 0.97, 1, 0.7], mode: 'alpha' }); for (let i = 0; i < 6; i++) this.fx.add({ x: sx, y: y + 0.05, z, vx: rand(-0.8, 0.8), vy: rand(1.2, 2.4), vz: rand(-0.3, 0.3), grav: 9, life: rand(0.3, 0.5), frame: 'spark', s: 0.3, col: [0.85, 0.95, 1, 0.9], mode: 'alpha' }); };
        splash(x, 0); setTimeout(() => this.world === w && splash(x + dir * 1.05, 0), 700);
        if (Math.hypot(x - this.hero.x, z - this.hero.z) < 9) this.sound.sfx('splash', 0.4);
      }
    }
  }
  spawnEnemies() {
    this.enemies = []; this.bosses = []; this.activeBoss = null; this.world.gateClosed = false;
    this.world.dyn.fill(0); this.ambush = null;
    for (const s of this.world.spawns) {
      if (BOSSES[s.type]) { if (!this.state.flags['dead_' + s.type]) { const b = new BOSSES[s.type](this, s.x, s.z); this.enemies.push(b); this.bosses.push(b); } continue; }
      const e = new Enemy(this, s.x, s.z, s.type);
      if (Math.random() < 0.13) this.makeElite(e);
      this.enemies.push(e);
    }
    this.ui.bossBar(null);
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
  heroMaxHp() { return 80 + (this.state.level - 1) * 10 + (this.state.bonusHp || 0); }
  nextXp() { return Math.round(18 * Math.pow(this.state.level, 1.55)); }

  // ------------------------------------------------------------ FLOW
  newGame() { localStorage.removeItem(SAVE_KEY); this.state = this.defaultState(); this.hero = null; this.loadRegion('village', 'start'); this.start(true); }
  continueGame() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s) this.state = Object.assign(this.defaultState(), s); } catch { /* corrupt save */ }
    this.hero = null; this.loadRegion(this.state.region || 'village', this.state.pos || 'start'); this.start(false);
  }
  hasSave() { return !!localStorage.getItem(SAVE_KEY); }
  // build-tool playtest: drop straight into a region (keeps the dev save's progress)
  devStart(region, x, z) {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); this.state = Object.assign(this.defaultState(), s || {}); } catch { this.state = this.defaultState(); }
    if (!this.state.party.includes('bone')) this.state.party.push('bone');
    this.state.flags.talkedElder = true;
    this.hero = null;
    this.loadRegion(REGIONS[region] ? region : 'village', x != null && z != null ? { x: +x, z: +z } : 'start');
    this.start(false);
    this.ui.toast(`Playtest: ${this.world.name}`, 'ui_tome');
  }
  start(intro) {
    this.mode = 'play'; this.sound.init();
    document.body.classList.add('playing');
    this.hero.maxHp = this.heroMaxHp(); this.hero.hp = this.state.hp.quill ? Math.min(this.hero.maxHp, this.state.hp.quill) : this.hero.maxHp;
    this.R.cam.x = this.hero.x; this.R.cam.z = this.hero.z; this.R.cam.y = this.hero.y;
    this.R.post.fade = 0;
    if (intro) setTimeout(() => this.ui.dialog([
      { who: '', text: 'Ember Creek. For three nights now, ash has fallen on the camp like grey snow.' },
      { who: 'Quill', icon: 'portrait_quill', text: 'Bone? …Bone! Where’s my dog?' },
      { who: '', text: 'Grandmother Juniper is waiting by the council fire.' },
    ]), 700);
  }
  toTitle() { this.save(); this.mode = 'title'; document.body.classList.remove('playing'); document.getElementById('title').classList.remove('hidden'); this.refreshTitle?.(); }
  save() {
    if (this.mode !== 'play') return;
    const s = this.state; s.pos = { x: this.hero.x, z: this.hero.z }; s.hp = {}; for (const m of this.party) s.hp[m.sprite] = Math.max(1, Math.round(m.hp));
    s.region = this.world.id;
    if (this.activeBoss || this.ambush) { const c = CAMPS[s.camp] || s.campAt || CAMPS.village; s.region = c[0]; s.pos = { x: c[1], z: c[2] }; }
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  }

  // ------------------------------------------------------------ INVENTORY & CRAFTING
  has(cost) { return Object.entries(cost).every(([k, n]) => (this.state.inv[k] || 0) >= n); }
  take(cost) { for (const [k, n] of Object.entries(cost)) this.state.inv[k] -= n; }
  give(item, n = 1, pickup) {
    if (item === 'berry') { for (const m of this.party) if (m.state !== 'down') this.heal(m, m === this.hero ? 14 : 8); this.sound.sfx('pickup'); return; }
    if (item === 'heartRoot') { this.state.bonusHp = (this.state.bonusHp || 0) + 5; this.hero.maxHp = this.heroMaxHp(); this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 5); this.sound.sfx('level'); this.ui.toast('Heart Root! Max HP +5.', 'heartRoot'); this.floater(this.hero.x, this.hero.y + 2.2, this.hero.z, 'MAX HP +5', '#ff9aa8', true); this.ui.buildParty(); return; }
    this.state.inv[item] = (this.state.inv[item] || 0) + n;
    if (pickup) { this.sound.sfx('pickup'); this.floater(this.hero.x, this.hero.y + 2, this.hero.z, `+${n} ${ITEMS[item].name}`, '#f4e6b0', false); }
  }
  trade(t) {
    if (!this.has(t.give)) return;
    this.take(t.give); for (const [k, n] of Object.entries(t.get)) this.give(k, n);
    this.sound.sfx('pickup'); this.ui.toast(`Traded for ${Object.entries(t.get).map(([k, n]) => `${n} ${ITEMS[k].name}`).join(' + ')}`, Object.keys(t.get)[0]);
  }
  craft(r) {
    if (!this.has(r.cost) || this.state.weapons.includes(r.id)) return;
    this.take(r.cost); this.state.weapons.push(r.id); this.state.stats.crafted++;
    if (r.bonus) for (const [k, n] of Object.entries(r.bonus)) this.give(k, n);
    this.sound.sfx('craft');
    if (r.id === 'boneBow') { this.state.equipped = 'boneBow'; this.ui.toast('Flint strings the Thunderhide Bow and hands you a bundle of quills. Equipped!', 'w_boneBow'); }
    else this.ui.toast(`Carved ${WEAPONS[r.id].name}! Equip it from the Weapons ring.`, 'w_' + r.id);
    this.fx.sparkle(this.hero.x, this.hero.y + 0.5, this.hero.z, [1, 0.7, 0.3]);
    this.save();
  }
  imbue(id, elem) {
    const c = IMBUES[elem].cost; if (!this.has(c)) return;
    this.take(c); this.state.imbues[id] = elem; this.sound.sfx('craft');
    this.ui.toast(`${WEAPONS[id].name} now carries ${ELEMENTS[elem].name}.`, 'el_' + elem);
  }

  // ------------------------------------------------------------ COMBAT
  nearestEnemy(x, z, range, from, grounded) {
    let best = null, bd = range;
    for (const e of this.enemies) {
      if (e.dead || (e.def.boss && !e.active) || (grounded && e.lift > 1.1)) continue;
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
    if (a === this.hero) { this.hitBreakables(a.x, a.z, range, a.fx, a.fz, arc); this.lightBraziers(a.x + a.fx * range * 0.6, a.z + a.fz * range * 0.6, range * 0.6, elem); }
    for (const e of this.enemies) {
      if (e.dead || hitSet.has(e) || (e.def.boss && !e.active)) continue;
      const dx = e.x - a.x, dz = e.z - a.z, d = Math.hypot(dx, dz);
      if (d > range + e.r || Math.abs(e.y - a.y) > 1.6) continue;
      if (e.lift > 1.1) { if (!this.tooHighT || this.time - this.tooHighT > 1.5) { this.tooHighT = this.time; this.floater(e.x, e.y + e.lift + 1, e.z, 'Too high!', '#a8d8ff', false); } continue; }
      if (arc < 6 && d > e.r + 0.25 && (dx * a.fx + dz * a.fz) / d < Math.cos(arc / 2)) continue;
      hitSet.add(e);
      const w = WEAPONS[this.state.equipped];
      if (a === this.hero && a.comboIdx === 2) { this.hitstop = Math.max(this.hitstop, 0.07); this.shake = Math.max(this.shake, 0.3); this.camPunch = 0.7; this.vibrate(25); }
      const dmg = flat ?? ((w.ranged ? 6 : w.dmg) + (this.state.level - 1) * 1.5) * power;
      const kb = a === this.hero && a.act === 'attack' ? (a.comboIdx === 2 ? 6.5 : 1.4 + power * 0.8) : 2.5 + power * 1.5;
      this.damage(e, dmg, { type, elem, src: a, kb, full });
    }
  }
  // ---------------------------------------------------------- breakables (pots, tall grass)
  hitBreakables(x, z, r, fx, fz, arc = 7) {
    for (const b of this.breakables || []) {
      if (b.dead) continue;
      const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz);
      if (d > r + 0.35) continue;
      if (arc < 6 && d > 0.4 && fx !== undefined && (dx * fx + dz * fz) / d < Math.cos(arc / 2)) continue;
      this.breakIt(b);
    }
  }
  breakIt(b) {
    b.dead = true;
    const pot = b.kind === 'pot';
    for (let i = 0; i < 10; i++) { const a = rand(0, 6.28), s = rand(1, 3); this.fx.add({ x: b.x, y: b.y + 0.4, z: b.z, vx: Math.cos(a) * s, vy: rand(2, 4), vz: Math.sin(a) * s, grav: 12, life: rand(0.4, 0.8), frame: pot ? 'potShard' : 'grassBlade', mode: 'cut', s: rand(0.7, 1.1), floor: b.y, vr: rand(-8, 8), fade: false }); }
    this.sound.sfx(pot ? 'stone' : 'swing', 0.5);
    const r = Math.random();
    const drop = pot ? (r < 0.3 ? 'berry' : r < 0.55 ? 'quill' : r < 0.7 ? ['ash', 'herb', 'clay', 'amber', 'emberMoss'][Math.floor(Math.random() * 5)] : r < 0.72 ? 'heartRoot' : null)
      : (r < 0.16 ? 'berry' : r < 0.26 ? 'quill' : r < 0.31 ? 'herb' : null);
    if (drop) this.pickups.push(new Pickup(this, b.x, b.y, b.z, drop, drop === 'quill' ? 2 : 1));
  }
  digCache(c) {
    c.found = true; this.state.caches[c.id] = true;
    for (const [k, n] of Object.entries(c.loot)) this.pickups.push(new Pickup(this, c.x, c.y, c.z, k, n));
    if (Math.random() < 0.35) this.pickups.push(new Pickup(this, c.x, c.y, c.z, 'heartRoot'));
    for (let i = 0; i < 12; i++) this.fx.dust(c.x, c.y, c.z);
    this.fx.sparkle(c.x, c.y + 0.4, c.z, [1, 0.9, 0.5]);
    this.sound.sfx('open'); this.sound.sfx('bark');
    const n = Object.keys(this.state.caches).length;
    this.ui.toast(`Bone dug up a hidden cache! (${n}/${TOTAL_CACHES})`, 'paw');
  }
  makeElite(e) {
    e.elite = true; e.maxHp = e.hp = Math.round(e.maxHp * 2.6); e.scale *= 1.25; e.dmgMul = 1.4; e.name = 'Champion ' + e.name; e.speed *= 1.1;
  }
  countHit() {
    this.hitCount = (this.hitT > 0 ? this.hitCount : 0) + 1; this.hitT = 1.7; this.hitPop = 1;
    const s = this.state.stats; if (this.hitCount > (s.maxHits || 0)) s.maxHits = this.hitCount;
    if (this.hitCount % 10 === 0) { this.hero.sp = Math.min(this.hero.maxSp, this.hero.sp + 10); this.floater(this.hero.x, this.hero.y + 2.4, this.hero.z, `${this.hitCount} HITS! +Spirit`, '#a8f0ff', true); this.sound.sfx('level'); }
  }
  vibrate(ms) { if (this.settings.haptics !== false && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* not supported */ } }

  // ---------------------------------------------------------- ambushes
  checkAmbush() {
    const h = this.hero;
    if (this.ambush || this.activeBoss) return;
    for (const a of this.world.ambushes) {
      if (this.state.ambushDone[a.id]) continue;
      if (Math.hypot((h.x - a.cx) / a.rx, (h.z - a.cz) / a.rz) > 0.7) continue;
      const w = this.world; this.ambush = { a, wave: 0, foes: [], tiles: [] };
      for (let z = Math.floor(a.cz - a.rz - 2); z <= a.cz + a.rz + 2; z++) for (let x = Math.floor(a.cx - a.rx - 2); x <= a.cx + a.rx + 2; x++) {
        if (!w.inb(x, z)) continue; const d = Math.hypot((x + 0.5 - a.cx) / a.rx, (z + 0.5 - a.cz) / a.rz);
        if (d > 0.98 && d < 1.4 && !w.blocked(x, z)) { w.dyn[w.i(x, z)] = 1; this.ambush.tiles.push([x, z]); }
      }
      for (const c of this.companions) if (Math.hypot((c.x - a.cx) / a.rx, (c.z - a.cz) / a.rz) > 0.9) { c.x = h.x + rand(-0.8, 0.8); c.z = h.z + rand(-0.5, 0.5); c.y = h.y; }
      this.ui.banner('Ambush!', 'Survive every wave'); this.sound.sfx('roar', 0.7); this.shake = 0.5; this.vibrate(60);
      this.spawnWave();
      return;
    }
  }
  spawnWave() {
    const am = this.ambush, list = am.a.waves[am.wave];
    am.foes = list.map(([type, x, z], k) => {
      const e = new Enemy(this, x, z, type); e.state = 'chase'; e.ambush = true; e.home = { x: am.a.cx, z: am.a.cz };
      if (am.wave === am.a.waves.length - 1 && k === 0) this.makeElite(e);
      this.enemies.push(e); this.fx.explosion(x, e.y, z, 'stone', 0.9); this.fx.slam(x, e.y, z);
      return e;
    });
    if (am.wave > 0) this.ui.toast(`Wave ${am.wave + 1}!`, 'el_fire');
  }
  updateAmbush() {
    const am = this.ambush; if (!am) return;
    if (am.foes.every((e) => e.dead)) {
      am.wave++;
      if (am.wave < am.a.waves.length) { setTimeout(() => this.ambush === am && this.spawnWave(), 700); am.foes = [{ dead: false }]; setTimeout(() => { if (am.foes.length === 1 && !am.foes[0].type) am.foes = []; }, 650); return; }
      this.endAmbush(true);
    }
  }
  endAmbush(won) {
    const am = this.ambush; if (!am) return;
    for (const [x, z] of am.tiles) this.world.dyn[this.world.i(x, z)] = 0;
    this.ambush = null;
    if (!won) return;
    this.state.ambushDone[am.a.id] = true;
    const y = this.world.groundAt(am.a.cx, am.a.cz);
    for (const [k, n] of Object.entries(am.a.loot)) for (let i = 0; i < Math.min(n, 4); i++) this.pickups.push(new Pickup(this, am.a.cx, y, am.a.cz, k, i === 0 ? n - Math.min(n, 4) + 1 : 1));
    this.pickups.push(new Pickup(this, am.a.cx, y, am.a.cz, 'heartRoot'));
    this.ui.banner('Ambush cleared', 'The spoils are yours'); this.sound.sfx('open'); this.fx.sparkle(am.a.cx, y + 0.5, am.a.cz, [1, 0.9, 0.4]);
    this.save();
  }

  // ---------------------------------------------------------- objectives (main quest tracker)
  objective() {
    const s = this.state, f = s.flags, P = s.party, has = (w) => s.weapons.includes(w);
    if (!f.talkedElder) return { text: 'Speak with Grandmother Juniper', region: 'village', x: 23.2, z: 20.2 };
    if (!P.includes('willow')) return { text: 'Find Willow by the spirit pole', region: 'village', x: 19.5, z: 14.6 };
    if (!P.includes('bone')) return { text: f.captainDead ? 'Free Bone from the bone cage' : 'Defeat the Hollow Warden and free Bone', region: 'ashwood', x: 13.5, z: 28.6 };
    if (!f.dead_thunderhide) return { text: 'Face Old Thunderhide in Thunder Meadow', region: 'ashwood', x: 57, z: 25 };
    if (!has('boneBow')) return { text: 'Bring the Thunderhide bone to Flint', region: 'village', x: 31.4, z: 33.2 };
    if (!f.boulderBroken) return { text: 'Shatter the boulders on the old stair', region: 'ashwood', x: 36, z: 11.5 };
    if (!f.dead_cindermaw) return { text: 'Confront the source of the ash in Cinder Hollow', region: 'cliffs', x: 28, z: 10 };
    if (!f.dead_stormEagle) return { text: 'Calm the Storm Eagle above Hornhill', region: 'terraces', x: 25, z: 8 };
    if (!s.chests.alcove && !f.sliceDone) return f.crackBroken ? { text: 'Open the sealed chest in the Alcove', region: 'cliffs', x: 50, z: 26.5 } : { text: 'Break the fused wall in the Cliff Houses', region: 'cliffs', x: 44.5, z: 26.5 };
    if (!f.sliceDone) return { text: 'Return to Grandmother Juniper', region: 'village', x: 23.2, z: 20.2 };
    if (!f.act2Told) return { text: 'Hear what Grandmother Juniper has learned', region: 'village', x: 23.2, z: 20.2 };
    if (!s.inv.reedSeal) return { text: 'Find the Reed Seal in Reedwater Fen', region: 'fen', x: 30, z: 52 };
    if (!s.inv.boneSeal) return f['door_barrow'] ? { text: 'Face the Barrow King in his tomb', region: 'barrows', x: 30, z: 10 } : { text: 'Light the three braziers of the Barrow Hills', region: 'barrows', x: 30, z: 26 };
    if (!s.inv.frostSeal) return { text: 'Find the Frost Seal in Frostcrown Pass', region: 'frost', x: 28, z: 10 };
    if (!f.door_oldOnes) return { text: 'Set the three seals in the Old Ones’ door', region: 'cliffs', x: 28, z: 2.5 };
    if (!f.dead_quillEater) return { text: 'Descend into the Ashen Maw and face the Quill-Eater', region: 'maw', x: 25, z: 10 };
    return { text: 'Explore: find every cache, champion and secret', region: null };
  }
  // where to point: the objective itself, or the exit toward its region
  objectiveTarget() {
    const o = this.objective(); if (!o.region) return null;
    if (o.region === this.world.id) return { x: o.x, z: o.z, exit: false, o };
    const hop = nextHop(this.world.id, o.region); const ex = this.world.exits.find((e) => e.to === hop);
    return ex ? { x: (ex.x0 + ex.x1) / 2, z: (ex.z0 + ex.z1) / 2, exit: true, to: REGIONS[hop].name, o } : null;
  }
  musicFor() {
    if (this.activeBoss) return this.activeBoss.type === 'quillEater' ? 'final' : 'boss';
    if (this.musicHold && this.time < this.musicHold.until) return this.musicHold.track;
    if (this.ambush || this.battleT > 0) return 'battle';
    return this.world.music;
  }
  totalCaches() { return TOTAL_CACHES; }
  totalAmbushes() { return TOTAL_AMBUSHES; }
  // stick is in screen terms (up = away from camera); turn it into a ground direction for the current camera yaw
  stickWorld() {
    const inp = this.input, y = this.R.cam.yaw || 0, c = Math.cos(y), s = Math.sin(y);
    return [inp.mx * c + inp.mz * s, -inp.mx * s + inp.mz * c];
  }
  // cinematic swing: the camera swings by `a` radians and eases home
  camSwing(a) { if (this.settings.sway === false) return; this.camKick = a; }
  regionName(id) { return REGIONS[id]?.name || id; }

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
    if (t.party && t.iframes > 0) {
      if (t === this.hero && t.act === 'dash' && !t.perfectDone && !o.dot) {
        t.perfectDone = true; t.gauge = 1; t.sp = Math.min(t.maxSp, t.sp + 20); this.timeScale = 0.3; this.slowT = 0.55;
        this.floater(t.x, t.y + 2.2, t.z, 'PERFECT!', '#a8f0ff', true); this.sound.sfx('frost'); this.R.post.flash = [0.6, 0.85, 1, 0.25];
      }
      return;
    }
    const fx = this.fx, y = t.y + (t.lift || 0) + 1.1;
    if (t.enemy) {
      const d = t.def;
      if (d.boss && !t.active) return;
      const tm = o.type ? d.types[o.type] ?? 1 : 1, em = o.elem && o.elem !== 'none' ? d.elems[o.elem] ?? 1 : 1;
      const mult = tm * em;
      if (mult === 0) { this.floater(t.x, y, t.z, 'IMMUNE', '#9a94a8', false); this.sound.sfx('resist'); fx.hitSpark(t.x, y - 0.4, t.z, o.elem); return; }
      const n = Math.max(1, Math.round(amt * mult * (t.armor ?? 1) * rand(0.9, 1.1)));
      t.hp -= n; t.flash = 1; t.hpShow = 3;
      if (!o.dot) this.countHit();
      const col = mult >= 1.4 ? '#ffb040' : mult <= 0.65 ? '#a8a2b4' : '#fff4dc';
      this.floater(t.x, y, t.z, String(n), col, mult >= 1.4 || o.full, mult >= 1.4 ? 'WEAK!' : mult <= 0.65 ? 'resist' : '');
      if (!o.dot) { this.sound.sfx(mult >= 1.4 ? 'weak' : mult <= 0.65 ? 'resist' : 'hit'); fx.hitSpark(t.x, y - 0.4, t.z + 0.1, o.elem, o.full || mult >= 1.4); }
      if (o.kb && o.src) { const dx = t.x - o.src.x, dz = t.z - o.src.z, l = Math.hypot(dx, dz) || 1; t.kbx = (dx / l) * o.kb * d.kb; t.kbz = (dz / l) * o.kb * d.kb; }
      if (!d.boss && (o.full || n > t.maxHp * 0.25) && t.state !== 'idle') { t.state = 'recover'; t.stT = 0; }
      if (!d.boss && (t.state === 'idle' || t.state === 'return')) { t.state = 'chase'; t.stT = 0; }
      if (o.elem === 'fire' && (o.burn || Math.random() < 0.3) && em > 0) t.st.burn = 3;
      if (o.elem === 'frost' && em > 0) t.st.chill = 3;
      if (o.elem === 'storm' && Math.random() < 0.25) t.st.stun = Math.max(t.st.stun, 0.6);
      if (o.stun && !d.boss) t.st.stun = Math.max(t.st.stun, o.stun);
      if (o.full) this.hitstop = 0.06;
      if (t.hp <= 0) this.kill(t);
    } else {
      const guard = t === this.hero && t.shield > 0;
      const n = Math.max(1, Math.round(amt * (guard ? 0.25 : 1) * rand(0.9, 1.1)));
      if (guard) { o = { ...o, kb: 0 }; this.fx.add({ x: t.x, y: t.y + 0.9, z: t.z + 0.1, frame: 'ring', life: 0.3, s: 0.6, s1: 1.4, col: [0.55, 0.9, 1, 0.8] }); this.sound.sfx('stone', 0.5); }
      t.hp -= n; t.flash = 0.55; t.iframes = t === this.hero ? 0.8 : 0.45;
      if (t === this.hero) { this.vibrate(35); this.hitCount = 0; }
      this.floater(t.x, y, t.z, String(n), '#ff6a5a', false);
      this.sound.sfx('hurt');
      if (o.kb && o.src) { const dx = t.x - o.src.x, dz = t.z - o.src.z, l = Math.hypot(dx, dz) || 1; t.kbx = (dx / l) * o.kb; t.kbz = (dz / l) * o.kb; }
      if (o.burn) t.st.burn = 2;
      if (o.chill && !guard) t.st.chill = 2.2;
      if (t === this.hero) { this.shake = Math.max(this.shake, 0.25); if (!guard && !['rush', 'stomp', 'burst'].includes(t.act)) { t.act = 'hurt'; t.actT = 0; t.lift = 0; } }
      if (t.hp <= 0) {
        t.hp = 0;
        if (t === this.hero) this.wipe();
        else { t.state = 'down'; t.downT = 14; this.ui.toast(`${t.name} is down!`, t.kind === 'bone' ? 'paw' : 'leaf'); }
      }
    }
  }
  heal(t, n) { if (t.state === 'down') { t.state = 'follow'; t.hp = 0; } t.hp = Math.min(t.maxHp, t.hp + n); this.floater(t.x, t.y + 1.6, t.z, '+' + Math.round(n), '#8aff9a', false); }
  kill(e) {
    e.dead = true; e.deathT = 0.0001; this.state.stats.kills++;
    this.fx.death(e); this.sound.sfx('die');
    if (e.def.boss) { const got = {}; for (const [item] of e.def.drops) got[item] = (got[item] || 0) + 1; for (const [k, n] of Object.entries(got)) this.give(k, n); setTimeout(() => this.ui.toast(`Gifts of ${e.def.name}: ${Object.entries(got).map(([k, n]) => `${n} ${ITEMS[k].name}`).join(', ')}`, Object.keys(got)[0]), 600); }
    else {
      for (let k = 0; k < (e.elite ? 2 : 1); k++) for (const [item, p] of e.def.drops) if (Math.random() < p) this.pickups.push(new Pickup(this, e.x, e.y, e.z, item));
      if (Math.random() < (e.elite ? 0.5 : 0.035)) this.pickups.push(new Pickup(this, e.x, e.y, e.z, 'heartRoot'));
      if (Math.random() < 0.12) this.pickups.push(new Pickup(this, e.x, e.y, e.z, 'berry'));
      if (e.elite) { this.state.stats.champions++; this.ui.toast(`${e.name} falls! Rich spoils.`, 'heartRoot'); }
    }
    this.gainXp(Math.round(e.def.xp * (e.elite ? 3 : 1) * (1 + (e.tier || 0) * 0.5)));
    this.hero.sp = Math.min(this.hero.maxSp, this.hero.sp + 8);
    if (e.type === 'bonecaptain' && !this.state.flags.captainDead) { this.state.flags.captainDead = true; this.ui.toast('The Hollow Warden’s bone key clatters free. The cage can be opened!', 'bone'); }
    if (e.def.boss) this.bossDefeated(e);
  }
  gainXp(n) {
    const s = this.state; s.xp += n;
    while (s.xp >= this.nextXp()) {
      s.xp -= this.nextXp(); s.level++;
      this.hero.maxHp = this.heroMaxHp(); for (const c of this.companions) c.maxHp += 7;
      for (const m of this.party) if (m.state !== 'down') m.hp = m.maxHp;
      this.sound.sfx('level'); this.ui.toast(`Level up! Quill is now Lv ${s.level}.`, 'portrait_quill');
      this.floater(this.hero.x, this.hero.y + 2.2, this.hero.z, 'LEVEL UP', '#ffe070', true);
    }
  }
  floater(x, y, z, text, col, big, sub) { this.floaters.push({ x, y, z, text, col, big, sub, t: 0, life: 1.0 }); }

  // ------------------------------------------------------------ BOW & QUILLS
  fireArrow(h, tgt, power, full, charged) {
    const w = WEAPONS[this.state.equipped], elem = h.weaponElem, c = ELEMENTS[elem].color;
    const dmg = (w.dmg + (this.state.level - 1) * 1.5) * power;
    let dx = h.fx, dz = h.fz;
    if (tgt) { const l = Math.hypot(tgt.x - h.x, tgt.z - h.z) || 1; dx = (tgt.x - h.x) / l; dz = (tgt.z - h.z) / l; h.face(dx, dz); }
    const sp = charged ? 24 : 17, base = Math.atan2(dz, dx);
    for (const off of w.spread ? [-0.17, 0, 0.17] : [0]) { const ddx = Math.cos(base + off), ddz = Math.sin(base + off); this.arrow(h, ddx, ddz, sp, charged, elem, c, dmg, full); }
    this.sound.sfx(charged ? 'twangBig' : 'twang');
  }
  arrow(h, dx, dz, sp, charged, elem, c, dmg, full) {
    this.projectiles.push(new Projectile(this, {
      x: h.x + dx * 0.5, y: h.y + 0.95, z: h.z + dz * 0.5, vx: dx * sp, vy: 0, vz: dz * sp, frame: 'arrow', s: charged ? 1.4 : 1.1, rot: Math.atan2(-dx, -dz), rad: charged ? 0.55 : 0.4, life: charged ? 0.7 : 0.6, pierce: charged,
      col: elem !== 'none' ? [0.75 + c[0] * 0.4, 0.75 + c[1] * 0.4, 0.75 + c[2] * 0.4, 1] : null, glowCol: elem !== 'none' || charged ? [...(elem !== 'none' ? c : [1, 0.95, 0.7]), 0.55] : null, glowS: 0.6, light: elem !== 'none' ? c : null,
      trail: (p) => { if (charged || elem !== 'none' || Math.random() < 0.3) this.fx.add({ x: p.x, y: p.y, z: p.z, life: 0.25, frame: elem === 'fire' ? 'ember' : 'spark', s: 0.35, col: [...(elem !== 'none' ? c : [1, 0.95, 0.8]), 0.9] }); },
      onHit: (p, e) => this.damage(e, dmg, { type: 'pierce', elem, src: p, kb: charged ? 4 : 2, full, burn: elem === 'fire' && charged }),
      onEnd: (p) => this.fx.add({ x: p.x, y: p.y, z: p.z, life: 0.2, frame: 'spark', s: 0.6, col: [1, 1, 1, 1] }),
    }));
  }
  spawnQuill(src, a, dmg, speed, frame = 'arrow') {
    const dx = Math.cos(a), dz = Math.sin(a), hostile = !!src.enemy;
    this.projectiles.push(new Projectile(this, {
      x: src.x + dx * (src.r + 0.2), y: src.y + (hostile ? 0.6 + src.r * 0.4 : 0.9), z: src.z + dz * (src.r + 0.2), vx: dx * speed, vy: 0, vz: dz * speed,
      frame, s: 1.0, rot: Math.atan2(-dx, -dz), rad: 0.35, life: hostile ? 1.1 : 0.7, hostile,
      onHit: (p, e) => this.damage(e, dmg, { type: 'pierce', src: p, kb: 2 }),
    }));
  }

  // ------------------------------------------------------------ ALCHEMY
  castQuick() { this.castFormula(this.state.quick); }
  castFormula(id) {
    const f = FORMULAS[id], h = this.hero;
    if (!f || (h.act && h.act !== 'charge')) return;
    if (!this.has(f.cost)) { this.sound.sfx('deny'); this.ui.toast(`Not enough for ${f.name}: needs ${Object.keys(f.cost).map((k) => ITEMS[k].name).join(' + ')}`, id); return; }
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
      P({ vx, vy, vz, speed: big ? 7.5 : 8, homing: tgt ? 5 : 0, target: tgt, frame: 'fireball', add: true, s: big ? 1.1 : 0.6, glowCol: big ? [1, 0.5, 0.15, 0.9] : [0.6, 1, 0.7, 0.8], glowS: big ? 1.4 : 0.8, light: big ? [1, 0.5, 0.15] : [0.6, 1, 0.7], col: big ? [1, 1, 1, 1] : [0.7, 1, 0.8, 1],
        trail: (p) => { if (Math.random() < 0.7) this.fx.add({ x: p.x, y: p.y, z: p.z, vy: 0.5, life: 0.35, frame: 'glow', s: big ? 0.5 : 0.3, s1: 0.05, col: big ? [1, 0.55, 0.15, 0.8] : [0.5, 1, 0.65, 0.8] }); },
        onHit: (p, e) => { if (big) this.aoe(p.x, p.z, 1.4, dmg, 'fire', { burn: true }); else this.damage(e, dmg, { elem: 'fire', src: p, kb: 1.5 }); this.fx.explosion(p.x, this.world.groundAt(p.x, p.z), p.z, 'fire', big ? 1.4 : 0.7); if (big) this.sound.sfx('boom'); },
        onEnd: (p) => { this.fx.explosion(p.x, this.world.groundAt(p.x, p.z), p.z, 'fire', 0.8); if (big) this.aoe(p.x, p.z, 1.3, dmg * 0.8, 'fire', {}); } });
      if (big) this.sound.sfx('fire');
    } else if (kind === 'ember') {
      const [vx, vy, vz] = aim(5.5);
      P({ vx, vy, vz, speed: 5.5, homing: 1.2, target: tgt, frame: 'fireball', add: true, s: 0.6, hostile: true, glowCol: [1, 0.4, 0.1, 0.8], light: [1, 0.4, 0.1], life: 2.6,
        trail: (p) => { if (Math.random() < 0.5) this.fx.ember(p.x, p.y, p.z); },
        onHit: (p, e) => { this.damage(e, dmg, { elem: 'fire', src: p, kb: 2 }); this.fx.explosion(p.x, p.y - 0.6, p.z, 'fire', 0.5); } });
    } else if (kind === 'bogshot' || kind === 'shadeshot' || kind === 'frostshot') {
      const C = { bogshot: [0.45, 1, 0.5], shadeshot: [0.7, 0.5, 1], frostshot: [0.6, 0.9, 1] }[kind], el = { bogshot: 'none', shadeshot: 'none', frostshot: 'frost' }[kind];
      const [vx, vy, vz] = aim(5.8);
      P({ vx, vy, vz, speed: 5.8, homing: 1.3, target: tgt, frame: 'glow', add: true, s: 0.55, hostile: true, glowCol: [...C, 0.85], light: C, life: 2.6, col: [...C, 1],
        trail: (p) => { if (Math.random() < 0.5) this.fx.add({ x: p.x, y: p.y, z: p.z, vy: 0.3, life: 0.35, frame: 'spark', s: 0.35, col: [...C, 0.9] }); },
        onHit: (p, e) => { this.damage(e, dmg, { elem: el, src: p, kb: 2, chill: kind === 'frostshot' }); this.fx.explosion(p.x, p.y - 0.6, p.z, el === 'frost' ? 'frost' : 'none', 0.5); } });
    } else if (kind === 'frost') {
      const [vx, , vz] = aim(15), l = Math.hypot(vx, vz) || 1;
      P({ vx: (vx / l) * 15, vy: 0, vz: (vz / l) * 15, frame: 'frost', add: true, s: 1.1, pierce: true, rad: 0.5, life: 0.75, rot: Math.atan2(-vx, -vz), glowCol: [0.5, 0.85, 1, 0.7], light: [0.5, 0.85, 1],
        trail: (p) => this.fx.add({ x: p.x, y: p.y, z: p.z, life: 0.3, frame: 'spark', s: 0.4, col: [0.7, 0.95, 1, 1] }),
        onHit: (p, e) => { this.damage(e, dmg, { elem: 'frost', src: p, kb: 2 }); this.fx.frostBurst(e.x, e.y + 0.8, e.z); } });
      this.sound.sfx('frost');
    } else if (kind === 'rock') {
      const tx = tgt ? tgt.x : src.x + src.fx * 4, tz = tgt ? tgt.z : src.z + src.fz * 4;
      P({ kind: 'lob', sx, sy, sz, tx, tz, ty: this.world.groundAt(tx, tz) + 0.3, dur: 0.55, frame: 'rockball', s: 1.3, em: 0,
        onLand: (p) => { this.aoe(p.x, p.z, 1.3, dmg, 'stone', { stun: 1.4 }); this.fx.explosion(p.x, this.world.groundAt(p.x, p.z), p.z, 'stone', 1.3); this.fx.slam(p.x, this.world.groundAt(p.x, p.z), p.z); this.sound.sfx('stone'); this.shake = 0.3; } });
    }
  }
  aoe(x, z, r, dmg, elem, o) {
    this.lightBraziers(x, z, r, elem);
    this.hitBreakables(x, z, r);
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

  // ------------------------------------------------------------ BEAST POWERS (Mega Man style)
  usePower(id = this.state.power) {
    const h = this.hero;
    if (!id) { this.ui.toast('No power yet. Defeat a spirit-beast and it will give you its strength.', 'locked'); this.sound.sfx('deny'); return; }
    if (h.act && h.act !== 'charge') return;
    const P = POWERS.find((p) => p.id === id);
    if (h.sp < P.sp) { this.sound.sfx('deny'); this.floater(h.x, h.y + 2.2, h.z, 'Spirit low', '#8ae8ff', false); return; }
    h.sp -= P.sp; h.charge = 0;
    if (id === 'fangRush') h.startRush();
    else if (id === 'quillBurst') { h.act = 'burst'; h.actT = 0; h.burstDone = false; this.sound.sfx('cast'); }
    else if (id === 'thunderStomp') { h.act = 'stomp'; h.actT = 0; h.stompDone = false; this.sound.sfx('dash'); }
    else if (id === 'shellGuard') this.shellGuard(h);
    else if (id === 'frostHowl') { h.act = 'cast'; h.actT = 0; this.fx.castCircle(h, 'frost'); this.sound.sfx('cast'); h.onCastDone = () => this.frostHowl(h); }
    else if (id === 'quillStorm') this.quillStorm(h);
    else if (id === 'stormCall') { h.act = 'cast'; h.actT = 0; this.fx.castCircle(h, 'storm'); this.sound.sfx('cast'); h.onCastDone = () => this.stormCall(h); }
  }
  quillBurst(h) {
    const n = 16, dmg = 9 + this.state.level * 1.5, off = rand(0, 1);
    for (let k = 0; k < n; k++) this.spawnQuill(h, off + (k / n) * Math.PI * 2, dmg, 13);
    this.fx.spin(h, 'none'); this.sound.sfx('twangBig'); this.shake = 0.2;
  }
  thunderStomp(h) {
    const r = 3.6;
    this.fx.shock(h.x, h.y, h.z, r, [0.6, 0.9, 1]); this.fx.slam(h.x, h.y, h.z); this.sound.sfx('boom'); this.shake = 0.6;
    for (const e of this.enemies) { if (e.dead || (e.def.boss && !e.active)) continue; if (Math.hypot(e.x - h.x, e.z - h.z) < r + e.r) this.damage(e, 14 + this.state.level * 2, { type: 'blunt', elem: 'storm', src: h, kb: 6, stun: 1.6, full: true }); }
    const b = this.interact.find((i) => i.type === 'boulder');
    if (b && Math.hypot(b.x - h.x, b.z - h.z) < 3.6) this.breakBoulder();
    this.hitBreakables(h.x, h.z, r);
  }
  stormCall(h) {
    const targets = this.enemies.filter((e) => !e.dead && (!e.def.boss || e.active) && Math.hypot(e.x - h.x, e.z - h.z) < 9.5);
    this.R.post.flash = [0.7, 0.9, 1, 0.18]; this.shake = 0.6; this.sound.sfx('jolt'); this.sound.sfx('boom');
    if (!targets.length) for (let k = 0; k < 4; k++) this.fx.skyBolt(h.x + rand(-4, 4), h.y, h.z + rand(-3, 3));
    targets.forEach((e, k) => setTimeout(() => { if (e.dead) return; this.fx.skyBolt(e.x, e.y, e.z); this.damage(e, 18 + this.state.level * 2.2, { elem: 'storm', src: h, kb: 2, stun: 1.2, full: true }); }, k * 70));
  }
  shellGuard(h) {
    h.shield = 6; this.sound.sfx('stone'); this.sound.sfx('power', 0.5); this.fx.shock(h.x, h.y, h.z, 1.6, [0.55, 0.9, 0.6]);
    this.floater(h.x, h.y + 2.3, h.z, 'Shell Guard', '#a8e0a0', true);
  }
  frostHowl(h) {
    const r = 4.4; this.fx.shock(h.x, h.y, h.z, r, [0.7, 0.9, 1]); this.fx.explosion(h.x, h.y, h.z, 'frost', 2.2); this.sound.sfx('roar', 0.6); this.sound.sfx('frost'); this.shake = 0.5;
    for (const e of this.enemies) { if (e.dead || (e.def.boss && !e.active)) continue; if (Math.hypot(e.x - h.x, e.z - h.z) < r + e.r) this.damage(e, 16 + this.state.level * 2.2, { elem: 'frost', src: h, kb: 5, stun: e.def.boss ? 0 : 2.2, full: true }); }
    this.lightBraziers(h.x, h.z, 0, 'frost'); this.hitBreakables(h.x, h.z, r);
  }
  quillStorm(h) {
    const dmg = 12 + this.state.level * 1.8; this.sound.sfx('twangBig'); this.shake = 0.4; this.R.post.flash = [1, 0.7, 0.5, 0.2];
    for (let w = 0; w < 4; w++) setTimeout(() => { if (this.hero !== h) return; const n = 18, off = w * 0.17; for (let k = 0; k < n; k++) this.spawnQuill(h, off + (k / n) * Math.PI * 2, dmg, 12 + w); this.sound.sfx('twang', 0.6); this.fx.spin(h, 'fire'); }, w * 160);
    this.hitBreakables(h.x, h.z, 4);
  }
  // ---- Act II puzzles: braziers that want fire, and doors that want seals
  lightBraziers(x, z, r, elem) {
    if (elem !== 'fire') return;
    for (const it of this.interact) {
      if (it.type !== 'brazier' || this.state.flags['lit_' + it.id]) continue;
      if (Math.hypot(it.x - x, it.z - z) > r + 0.9) continue;
      this.state.flags['lit_' + it.id] = true; this.fx.explosion(it.x, it.y + 0.9, it.z, 'fire', 1); this.sound.sfx('fire');
      this.addBrazierLight(it);
      const group = this.interact.filter((i) => i.type === 'brazier' && i.door === it.door), lit = group.filter((i) => this.state.flags['lit_' + i.id]).length;
      if (lit < group.length) this.ui.toast(`A brazier blazes up. (${lit}/${group.length})`, 'ui_fire');
      else { this.ui.toast('All the braziers burn. Somewhere, stone grinds on stone.', 'ui_fire'); this.openDoor(it.door); }
    }
  }
  addBrazierLight(it) { this.world.lights.push({ x: it.x, y: it.y + 1.2, z: it.z + 0.1, r: 1, g: 0.6, b: 0.25, rad: 5, flick: 0.3, seed: it.x, k: 1 }); this.world.emitters.push({ kind: 'flame', x: it.x, y: it.y + 1.0, z: it.z + 0.05, s: 0.7 }); }
  openDoor(id, quiet) {
    this.state.flags['door_' + id] = true; this.world.openDoor(id); this.R.setWorldMesh(this.world.buildMesh()); this.rebuildStatic();
    if (!quiet) { this.shake = 0.8; this.sound.sfx('break'); const d = this.world.doors.find((q) => q.id === id); if (d) for (const [x, z] of d.cells) this.fx.debrisBurst(x + 0.5, this.world.groundAt(x + 0.5, z + 0.5), z + 0.5); this.save(); }
  }
  breakBoulder() {
    const w = this.world; w.breakBoulder(); this.state.flags.boulderBroken = true; this.rebuildStatic();
    this.interact = this.interact.filter((i) => i.type !== 'boulder');
    { const bi = this.interact.find((i) => i.type === 'boulder') || this.hero; this.fx.debrisBurst(bi.x, this.world.groundAt(bi.x, bi.z), bi.z - 0.4); } this.sound.sfx('break'); this.shake = 0.9; this.hitstop = 0.1;
    this.ui.toast('The boulders split apart! The old stair is open.', 'thunderStomp');
    this.save();
  }
  tryBreakCrack(x, z) {
    const w = this.world, tx = Math.floor(x), tz = Math.floor(z);
    if (!w.inb(tx, tz) || !w.crack[w.i(tx, tz)]) return;
    w.breakCrack(); this.state.flags.crackBroken = true;
    this.R.setWorldMesh(w.buildMesh());
    { const ci = this.interact.find((i) => i.type === 'crack') || this.hero; this.fx.debrisBurst(ci.x - 0.2, w.groundAt(ci.x, ci.z), ci.z); } this.sound.sfx('break'); this.shake = 0.8; this.hitstop = 0.1;
    this.ui.toast('The bone-fused wall shatters!', 'fangRush');
  }
  selectPower(id) { this.state.power = id; this.sound.sfx('ui'); }

  // ------------------------------------------------------------ BOSS FLOW
  startBoss(b) {
    if (b.active || this.activeBoss) return;
    b.active = true; b.state = b.type === 'cindermaw' ? 'roar' : 'chase'; b.stT = 0; b.cd = 1.2; b.hp = b.maxHp; b.phase = 1;
    this.activeBoss = b;
    const ar = this.world.arena;
    if (ar && ar.boss === b.type) {
      this.world.gateClosed = true;
      const ac = ar.comp; if (ac) for (const c of this.companions) { c.x = ac.x + rand(-1.2, 1.2); c.z = ac.z; c.y = this.world.groundAt(c.x, c.z); }
      this.ui.banner(ar.title || b.def.name, ar.sub || 'Spirit-beast');
    } else this.ui.banner(b.def.name, b.def.seal ? 'Guardian of a seal' : 'Spirit-beast');
    this.sound.sfx('roar'); this.musicHold = null; this.sound.play('boss'); this.camSwing(0.32); this.shake = 0.6;
    this.ui.bossBar(b.name);
  }
  endBoss(b) {
    b.active = false; b.hp = b.maxHp; b.phase = 1; b.state = 'idle'; b.x = b.home.x; b.z = b.home.z; b.y = this.world.groundAt(b.x, b.z); b.st.stun = 0; b.lift = 0; b.rot = 0;
    if (this.activeBoss === b) this.activeBoss = null;
    this.world.gateClosed = false; this.ui.bossBar(null);
  }
  bossDefeated(b) {
    const f = this.state.flags; f['dead_' + b.type] = true;
    this.activeBoss = null; this.world.gateClosed = false;
    this.ui.bossBar(null); this.shake = 1; this.hitstop = 0.4; this.R.post.flash = [1, 0.9, 0.7, 0.8];
    for (let i = 0; i < 4; i++) setTimeout(() => this.fx.explosion(b.x + rand(-1.5, 1.5), b.y, b.z + rand(-0.5, 0.5), b.type === 'thunderhide' ? 'storm' : b.type === 'cindermaw' || b.type === 'quillEater' ? 'fire' : b.type === 'frostmane' ? 'frost' : 'stone', 1.6), i * 220);
    this.sound.sfx('boom'); this.musicHold = { track: 'victory', until: this.time + 9 }; this.camSwing(-0.22);
    const pw = POWERS.find((p) => p.id === b.def.power);
    if (b.def.seal) { this.state.inv[b.def.seal] = 1; }
    for (const e of this.enemies) if (e.summoned && !e.dead) { e.dead = true; this.fx.explosion(e.x, e.y, e.z, 'none', 0.8); }
    setTimeout(() => {
      this.sound.sfx('power');
      if (pw && !this.state.powers.includes(pw.id)) this.state.powers.push(pw.id);
      if (pw) this.state.power = pw.id;
      const Q = (t) => ({ who: 'Quill', icon: 'portrait_quill', text: t }), N = (t) => ({ who: '', text: t });
      const lines = {
        quillking: [N('The Great Quillback curls into itself and goes still. Its spirit brushes past you — and your skin prickles with a thousand quills.'), Q('Thank you, Grandfather Porcupine. I’ll waste nothing you gave.'), N('Quill Burst is yours. Tap the glowing power button to loose it. Swap powers any time in the Powers ring.')],
        thunderhide: [N('Old Thunderhide sinks to its knees. The storm leaves its eyes, and they are only tired now.'), Q('Rest, Old One. Your bone will be my bow. I’ll carry you with me.'), N('Thunder Stomp is yours — it can shatter the boulders sealing the old stair.'), N('Take the Thunderhide Bone and Horn to Flint at Ember Creek. He can carve your bow.')],
        stormEagle: [N('The Storm Eagle folds its wings and settles on the old nest. The blue fire in it dims to a gentle glow, then lifts away on the wind.'), Q('Fly free, grandmother of storms. I\u2019ll call you only when I need you.'), N('Storm Call is yours: lightning strikes every foe around you. The Storm Plume it left could fletch a fine bow \u2014 ask Flint.')],
        cindermaw: [N('Cindermaw crumbles into a drift of glowing cinders. A blazing mote leaps into your chest.'), Q('It’s… in me. I can feel the rush.'), N('Fang Rush is yours. Try it on the fused wall on the east side of the cliff houses.')],
        mossback: [N('Mossback draws its head into its shell and sighs, a long bubbling sigh. When it looks out again, its eyes are clear and old and kind.'), N('It nudges something across the mud to you: a green stone disc, warm as a living thing. The Reed Seal.'), Q('You were guarding it from whatever eats the spirits. I’ll keep it safe.'), N('Shell Guard is yours. The Snapper Plate it shed would make a fine spearhead.')],
        barrowKing: [N('The Barrow King kneels. The violet fire in his crown gutters out, and for a moment he is only an old man in a crown too heavy for him.'), N('"Take it," a dry voice says, "before IT comes for it." In his hand: the Bone Seal.'), Q('Rest now. Your house will be left in peace.'), N('You take the Bone Seal and the Kingsbone. Flint could carve a maul from that.')],
        frostmane: [N('Frostmane lies down in the snow and the storm around it settles. Its breath fogs once, twice, and it closes its eyes.'), N('Where it lay, the ice has formed a perfect disc: the Frost Seal.'), Q('Sleep well, Grandmother Wolf. The pack can come home now.'), N('Frost Howl is yours. Frostmane left two fangs behind, sharp as the wind.')],
        quillEater: [N('The Quill-Eater shudders. Every quill it stole tears loose at once, a storm of them, and the great dark shape comes apart like ash in rain.'), N('The quills hang in the air around you, then settle, gently, into your quiver. They are yours now.'), Q('It’s over. Bone, Willow… the ash has stopped.'), N('Quill Storm is yours.')],
      }[b.type];
      const after = () => this.ui.dialog(lines, () => { this.save(); if (b.type === 'quillEater') this.finale(); else this.maybeEnd(); });
      if (pw) this.ui.powerGet(pw, after); else after();
    }, 1300);
  }

  // ------------------------------------------------------------ INTERACTION & STORY
  // what can be used right now? (no empty plants, read signs or resting while foes are close)
  canUse(it) {
    const s = this.state;
    if (it.type === 'chest' && s.chests[it.id]) return false;
    if (it.type === 'crack' && s.flags.crackBroken) return false;
    if (it.type === 'node' && !it.ready) return false;
    if (it.type === 'tome' && s.formulas[it.formula]) return false;
    if (it.type === 'cage' && s.party.includes('bone')) return false;
    if (this.inCombat && !['boulder', 'crack', 'cage'].includes(it.type)) return false;
    return true;
  }
  worldTap(cx, cy) {
    if (this.mode !== 'play' || this.ui.modal || this.wiping) return false;
    const h = this.hero; let best = null, bd = 56;
    for (const it of this.interact) {
      if (Math.hypot(it.x - h.x, it.z - h.z) > 2.8 || Math.abs((it.y ?? 0) - h.y) > 1.2) continue;
      if (!this.canUse(it)) continue;
      const p = this.R.project(it.x, (it.y ?? 0) + (it.type === 'npc' ? 1.1 : 0.4), it.z);
      const d = Math.hypot(p[0] * innerWidth - cx, p[1] * innerHeight - cy);
      if (d < bd) { bd = d; best = it; }
    }
    if (!best) return false;
    if (h.act && h.act !== 'charge') return true;
    this.doInteract(best);
    return true;
  }
  doInteract(it) {
    const s = this.state, f = s.flags, ui = this.ui, h = this.hero;
    h.face(it.x - h.x, it.z - h.z);
    const say = (who, text, icon) => ({ who, text, icon });
    switch (it.type) {
      case 'npc': if (it.lines?.length) return ui.dialog(it.lines.map((t) => ({ who: it.name || '', text: t, icon: it.portrait }))); return this.talk(it.id);
      case 'sign': return ui.dialog([it.text]);
      case 'brazier': {
        if (f['lit_' + it.id]) return ui.dialog(['The brazier burns steadily.']);
        const fire = FORMULAS.fireball && s.formulas.fireball;
        return ui.dialog(['A cold brazier, packed with old pitch. It wants fire.', fire ? 'A Fireball would do it, or a fire-imbued weapon, or Fang Rush.' : 'Something burning would light it. Fire-imbued weapons and Fang Rush both carry flame.']);
      }
      case 'sealdoor': {
        if (f['door_' + it.door]) return ui.dialog(['The Old Ones’ door stands open. Heat breathes up from below.']);
        const n = this.sealsHeld();
        if (n < 3) return ui.dialog([say('', 'A great round door of grey stone, older than the cliff houses. Three hollows are cut into it: a reed, a bone and a snowflake.'), say('Quill', `I have ${n} of the three seals. ${n ? 'The others must be out there still.' : 'Grandmother said they were hidden in the fen, the barrows and the high pass.'}`, 'portrait_quill')]);
        return ui.dialog([say('', 'You set the three seals into their hollows. One by one they light: green, violet, blue.'), say('', 'The door turns like a millstone and rolls aside. A hot wind rises from the dark, smelling of ash and old quills.')], () => { this.openDoor(it.door); this.ui.toast('The way to the Ashen Maw is open.', 'quillStorm'); });
      }
      case 'forge': if (!f.metSmith) return this.talk('smith'); this.sound.sfx('ui'); return ui.openForge();
      case 'campfire': return this.askRest(it);
      case 'node': {
        if (!it.ready) { ui.toast('Picked clean. It will grow back after you rest at a fire.', it.item); return; }
        const n = it.item === 'quill' ? 4 : it.item === 'rime' || it.item === 'amber' ? 1 + (Math.random() < 0.5 ? 1 : 0) : 2;
        it.ready = false; (this.state.harvest[this.world.id] ||= []).push(it.nid); this.give(it.item, n, true); this.fx.sparkle(it.x, it.y + 0.2, it.z);
        if (!f['first_' + it.item]) { f['first_' + it.item] = true; ui.toast(`${ITEMS[it.item].name}: ${ITEMS[it.item].desc}`, it.item); }
        return;
      }
      case 'cage': {
        if (s.party.includes('bone')) return ui.dialog(['The cage hangs open. Bone refuses to look at it.']);
        if (!f.captainDead) return ui.dialog([say('', 'A cage of lashed bones. Bone whines and paws at the bars.'), say('', 'The Hollow Warden — the one in blue rags — must carry the bone key.')]);
        return ui.dialog([
          say('', 'The bone key turns. The cage door swings wide—'),
          say('Bone', 'Wuff! WUFF!', 'portrait_bone'),
          say('Quill', 'I know, I know. I missed you too. Come on — we’re going hunting.', 'portrait_quill'),
          say('', 'Bone joined the party! Stand still and Bone will sniff out medicine plants and shed quills.'),
        ], () => { this.addCompanion('bone'); this.sound.sfx('bark'); this.save(); });
      }
      case 'tome': {
        const id = it.formula;
        if (s.formulas[id]) return ui.dialog([it.kind === 'wall' ? 'You’ve already copied the Old Ones’ carving.' : 'You’ve already learned what this painted hide teaches.']);
        s.formulas[id] = { lvl: 1, xp: 0 }; this.sound.sfx('open');
        const F = FORMULAS[id];
        return ui.dialog([it.kind === 'wall' ? 'Pictures carved into the cliff wall by the Old Ones. You trace them with your fingers…' : 'An old painted hide, stretched on a frame. Its pictures show a medicine recipe…', `Learned ${F.name}! (${Object.keys(F.cost).map((k) => ITEMS[k].name).join(' + ')}) — ${F.desc}`, 'Set it as your quick formula in the Alchemy ring.']);
      }
      case 'chest': {
        if (s.chests[it.id]) return;
        s.chests[it.id] = true; this.sound.sfx('open');
        const loot = Object.entries(it.loot);
        for (const [k, n] of loot) this.give(k, n);
        const lines = [`Inside the bundle: ${loot.map(([k, n]) => `${n} ${ITEMS[k].name}`).join(', ')}.`];
        if (it.formula && !s.formulas[it.formula]) { s.formulas[it.formula] = { lvl: 1, xp: 0 }; lines.push(`Painted inside the lid: ${FORMULAS[it.formula].name}! (Amber + Spring Water — lightning that leaps between foes.)`); }
        this.fx.sparkle(it.x, it.y + 0.5, it.z, [1, 0.9, 0.4]);
        return ui.dialog(lines, () => { this.save(); this.maybeEnd(); });
      }
      case 'crack': {
        if (s.powers.includes('fangRush')) { this.state.power = 'fangRush'; h.face(1, 0); this.usePower('fangRush'); return; }
        return ui.dialog(['A wall of bone and slag, fused by terrible heat. Embers glow in the cracks.', 'Something fast and fierce could break through…']);
      }
      case 'boulder': {
        if (s.powers.includes('thunderStomp')) { this.state.power = 'thunderStomp'; this.usePower('thunderStomp'); return; }
        return ui.dialog(['Great boulders, fallen across the old stair. They won’t budge.', 'You’d need the strength of a stampede. Grandmother said Old Thunderhide grazes in the meadow east of the trail…']);
      }
    }
  }
  maybeEnd() {
    const s = this.state, f = s.flags;
    if (f.sliceDone || !s.chests.alcove || !['quillBurst', 'thunderStomp', 'fangRush', 'stormCall'].every((p) => s.powers.includes(p))) return;
    f.sliceDone = true; this.musicHold = { track: 'victory', until: 1e9 }; this.sound.play('victory'); setTimeout(() => this.ui.endCard(s.stats), 400);
  }
  finale() {
    const s = this.state; s.flags.gameDone = true; this.musicHold = { track: 'victory', until: 1e9 }; this.sound.play('victory');
    setTimeout(() => this.ui.endCard(s.stats, true), 600);
  }
  sealsHeld() { return SEALS.filter((k) => this.state.inv[k]).length; }
  talk(id) {
    const s = this.state, f = s.flags, ui = this.ui;
    const E = (t) => ({ who: 'Grandmother Juniper', text: t, icon: 'portrait_elder' }), Wl = (t) => ({ who: 'Willow', text: t, icon: 'portrait_willow' }), Fl = (t) => ({ who: 'Flint the Bonecarver', text: t, icon: 'portrait_smith' });
    const hasBow = s.weapons.includes('boneBow');
    if (id === 'elder') {
      if (!f.talkedElder) {
        return ui.dialog([
          E('Quill. Sit with me a moment, grandchild.'),
          E('The Hollow Walkers came up out of the Ashwood in the night — the restless dead the ash has woken. They dragged Bone off to their camp, west of the trail.'),
          E('And the spirit-beasts have gone wild with the ash-sickness. The Great Quillback in its den. Old Thunderhide on the meadow.'),
          E('When a spirit-beast falls, it gives its strength to the one who faced it. Take what is given. Use every part. And always give thanks.'),
          E('Your mother’s bow was carved from a Thunderhide rib, and she shot porcupine quills from it. Straightest arrows there are.'),
          E('Your medicine pouch: Ash and Ember Moss make Fireball. Yarrow and Spring Water make Mend. Flint can carve weapons from what the hunt gives — and Willow, by the spirit pole, has been asking for you.'),
        ], () => { f.talkedElder = true; ui.toast('Tip: tap the flask to cast your quick formula. Tap things nearby to use them.', 'fireball'); });
      }
      if (!s.party.includes('bone')) return ui.dialog([E('West along the Ashwood trail, past the creek. Bring him home.')]);
      if (!hasBow) return ui.dialog([E('Old Thunderhide grazes in the meadow east of the trail. Face it. Bring its rib and horn to Flint.'), E('And the Great Quillback’s den lies west of the trail, past the Hollow camp. Its quills will fill your quiver.')]);
      if (!f.dead_cindermaw) return ui.dialog([E('Beyond the old stair lie the Cliff Houses of the Old Ones. The ash pours out of the hollow behind them.'), E('Something burns there that should have stayed asleep. Fire won’t touch it, grandchild. Find something colder.')]);
      if (!f.sliceDone) return ui.dialog([E('The ash has slowed, but it hasn’t stopped. Finish what you started, grandchild: four spirit-beasts, and whatever the Old Ones sealed in their cliff houses.')]);
      if (!f.act2Told) return ui.dialog([
        E('Sit, Quill. The ash has stopped, yes. But I have been listening to the old songs, and I don’t like what they say.'),
        E('The spirit-beasts did not go wild by themselves. They were running from something. Something that eats spirits the way fire eats dry grass.'),
        E('The Old Ones had a name for it: the Quill-Eater. It steals the strength of every spirit it catches, and it was hungry long before our grandmothers were born.'),
        E('They sealed it under Cinder Hollow behind a great round door, and they made three seals to lock it. Then they hid the seals with three guardians, far from each other.'),
        E('The Reed Seal is in the Reedwater Fen, south of here. Old Mossback the snapper watches it.'),
        E('The Bone Seal lies with the Barrow King, west of the Ashwood, in the barrow hills. His tomb is shut. The barrow keepers lit braziers to open it, long ago.'),
        E('The Frost Seal is up in Frostcrown Pass, past the Storm Aerie, where the great wolf Frostmane runs.'),
        E('If the seals are with us and not with IT, we can open the door on our terms. Bring them to the door in Cinder Hollow. Then end this.'),
        { who: '', text: 'The lands beyond are dangerous. Their creatures are stronger than anything in the Ashwood. Carve better weapons and keep your pouch full.' },
      ], () => { f.act2Told = true; this.save(); });
      if (!f.dead_quillEater) { const n = this.sealsHeld(); return ui.dialog([E(n < 3 ? `You carry ${n} of the three seals. ${['The fen lies south, past the creek.', 'The barrows lie west of the Ashwood.', 'The pass climbs north from the Storm Aerie.'].filter((_, k) => !this.state.inv[SEALS[k]]).join(' ')}` : 'All three seals. Go to the door in Cinder Hollow, grandchild. Take Willow and Bone, and come home.'), E('Every spirit you face teaches you something. Remember to thank them.')]); }
      return ui.dialog([E('The ash has stopped, and this time it will stay stopped. Look at you. Your mother would be proud.'), E('The beasts are free and the old songs can be sung again. Rest a while. Then go and see what the world looks like without ash in it.')]);
    }
    if (id === 'willow') {
      return ui.dialog([
        Wl('Quill. The fire spat sparks the moment they took Bone. I knew you’d go after him.'),
        Wl('I’m coming. Don’t argue — someone has to keep you breathing.'),
        { who: '', text: 'Willow joined the party! She heals the wounded and throws spirit-fire at foes.' },
      ], () => {
        const it = this.interact.find((i) => i.type === 'npc' && i.id === 'willow');
        if (it) { this.npcs = this.npcs.filter((n) => n !== it.ent); this.interact = this.interact.filter((i) => i !== it); }
        this.addCompanion('willow'); this.sound.sfx('heal'); this.save();
      });
    }
    if (id === 'smith') {
      if (f.metSmith && this.has({ oxBone: 1, thunderHorn: 1 }) && !hasBow) return ui.dialog([Fl('Is that… Old Thunderhide’s rib? It still hums.'), Fl('Bring it to the carving stump. Two hides for sinew and I’ll string you the finest bow this camp has seen.')]);
      f.metSmith = true;
      return ui.dialog([
        Fl('Quill. Heard about the dog. Rotten business.'),
        Fl('Bring me what the hunt gives — bone, fang, hide. I’ll carve you something meaner than that quill knife. Nothing wasted.'),
        Fl('Blades skate off the Hollow; a club breaks them. Wisps laugh at plain weapons unless you work an element in.'),
        Fl('And if you ever bring me Old Thunderhide’s rib and horn, I’ll string you a bow. Use my carving stump when you’re ready.'),
      ]);
    }
    if (id === 'hunter') {
      const T = (t) => ({ who: 'Tamarack the Hunter', text: t, icon: 'portrait_hunter' });
      const q = f.questFeathers || 0;
      if (q === 0) return ui.dialog([T('Ember Creek\u2019s quill-shooter! Welcome to Hornhill.'), T('The storm has driven the Crag Hawks mad. They dive at our children from the terraces. Your knife won\u2019t reach them up there \u2014 but arrows will.'), T('Bring me five Hawk Feathers. I\u2019ll string you a bear-claw necklace my grandfather wore. It will make you harder to kill.')], () => { f.questFeathers = 1; ui.toast('New task: bring Tamarack 5 Hawk Feathers.', 'feather'); });
      if (q === 1 && (s.inv.feather || 0) >= 5) return ui.dialog([T('Five! Clean ones, too. Here \u2014 this was my grandfather\u2019s.'), { who: '', text: 'You receive the Bear-Claw Necklace. Max HP +20!' }], () => { s.inv.feather -= 5; f.questFeathers = 2; s.bonusHp = (s.bonusHp || 0) + 20; this.hero.maxHp = this.heroMaxHp(); this.hero.hp = this.hero.maxHp; this.sound.sfx('level'); this.ui.buildParty(); this.save(); });
      if (q === 1) return ui.dialog([T(`Still need ${5 - (s.inv.feather || 0)} more Hawk Feathers. Wait for them to dive, or shoot them out of the sky.`)]);
      if (!f.dead_stormEagle) return ui.dialog([T('The Storm Eagle nests above the falls. She isn\u2019t evil \u2014 she\u2019s hurting. When she swoops, she has to land. That\u2019s your moment.')]);
      return ui.dialog([T('The skies are quiet again. You hunt like your mother did.')]);
    }
    if (id === 'trader') {
      if (!f.metTrader) { f.metTrader = true; return ui.dialog([{ who: 'Old Sorrel', text: 'Hides, fangs, bones, shells \u2014 I trade for all of it. Fair trades only at Hornhill.', icon: 'portrait_trader' }], () => ui.openTrade()); }
      this.sound.sfx('ui'); return ui.openTrade();
    }
    const lines = {
      cattail: ['Cattail: The fen has been sick since the ash came. Mossback hasn’t surfaced in a moon. He guards something, my grandmother said.', 'Cattail: Toads, fen-lights, bogbacks. Fire for the toads, lightning for the bogbacks, and keep to the boardwalks.', 'Cattail: Reed fiber makes the best spear-lashing there is. Flint knows. Take what you need.'],
      moss: ['Moss: Few come to the barrows any more. I keep the stones and the stories.', 'Moss: The King’s tomb was sealed by the braziers of the three mounds. Light them again and the door will open. They want true fire.', 'Moss: The shades fear fire, and the Hollow fear the hammer. Bring both.'],
      larkspur: ['Larkspur: Frostcrown Pass. The wolves came down with the storm. Frostmane leads them, white as the peak.', 'Larkspur: Fire is your friend up here. Frost does nothing to the wolves; they were born in it.', 'Larkspur: The camp fire is the only warm thing for a day’s walk. Rest when you can.'],
      fisher: ['Heron: Three falls, three bridges. My grandfather built the first one from a single cedar.', 'Heron: Something leaps in the pool at dusk. Too quick for my spear, too quick for your quills.', 'Heron: The spray at Mistfall hides a hollow. The river spirits keep a chest there for whoever is brave enough to get wet.', 'Heron: Stonebacks sun themselves on this bank. Blunt weapons crack their shells.'],
      kid: ['Pip: Did you see the watchtower? I climbed it once! Then I got in trouble.', 'Pip: The waterfall goes down three steps, like stairs for a giant!'],
      villager: ['Fern: The creek’s been warm all week. Warm! This late in the year!', 'Fern: Red creek clay is good for Hardball, if you know the recipe.', 'Fern: Fallen logs in the Ashwood are full of shed quills. Porcupines rub against them.'],
      villager2: ['Otter: I saw a wisp near the cliff houses. Fire went right through it. Flint says frost does the trick.', 'Otter: Rest at a fire and the plants grow back. Grandmother says the land is generous if you are.'],
    }[id] || ['…'];
    ui.dialog([lines[Math.floor(Math.random() * lines.length)]]);
  }
  askRest(it) {
    if (this.enemies.some((e) => !e.dead && (!e.def.boss || e.active) && Math.hypot(e.x - it.x, e.z - it.z) < 9)) { this.ui.toast('You can\u2019t rest with foes nearby.', 'leaf'); this.sound.sfx('deny'); return; }
    this.ui.choice('Rest by the fire? Your party heals and the game is saved \u2014 but the plants regrow and foes return to the land.', [
      { label: 'Rest & Save', fn: () => this.rest(it) },
      { label: 'Not now', fn: () => {} },
    ]);
  }
  rest(it) {
    const s = this.state;
    s.camp = it.id || this.world.id; s.campAt = [this.world.id, it.x, it.z + 1.8]; s.harvest = {};
    for (const m of this.party) { m.state = m.state === 'down' ? 'follow' : m.state; m.hp = m.maxHp; m.st.burn = 0; m.rot = 0; m.alpha = 1; }
    this.hero.sp = this.hero.maxSp;
    for (const i of this.interact) if (i.type === 'node') i.ready = true;
    this.spawnEnemies();
    this.sound.sfx('save'); this.R.post.fade = 0.2;
    this.save();
    this.ui.dialog(['You rest by the fire. Wounds close; the night grows quiet.', 'Party healed • Plants regrew • Foes returned • Game saved.']);
  }
  boneDig(b) {
    const pool = ['clay', 'herb', 'ash', 'amber', 'water', 'boneDust', 'emberMoss', 'quill', 'quill'];
    if (this.world.zoneAt(b.x, b.z).name.startsWith('Cliff')) pool.push('rime', 'rime');
    const item = pool[Math.floor(Math.random() * pool.length)];
    this.pickups.push(new Pickup(this, b.x, b.y, b.z, item, item === 'quill' ? 2 : 1));
    for (let i = 0; i < 6; i++) this.fx.dust(b.x, b.y, b.z);
    this.sound.sfx('bark'); this.ui.toast(`Bone dug up ${ITEMS[item].name}!`, 'paw');
  }
  wipe() {
    if (this.wiping) return; this.wiping = true;
    this.ui.toast('Quill falls…', 'portrait_quill');
    setTimeout(() => {
      const c = CAMPS[this.state.camp] || this.state.campAt || CAMPS.village;
      this.timeScale = 1; this.transit = null;
      if (this.activeBoss) this.endBoss(this.activeBoss);
      if (c[0] !== this.world.id) this.loadRegion(c[0], { x: c[1], z: c[2] });
      const h = this.hero; h.x = c[1]; h.z = c[2]; h.y = this.world.groundAt(c.x, c.z); h.hp = h.maxHp; h.act = null; h.trail = []; h.st.burn = 0; h.lift = 0; h.sp = h.maxSp;
      for (const m of this.companions) { m.x = c[1] + rand(-1, 1); m.z = c[2] + 0.8; m.y = h.y; m.hp = m.maxHp; m.state = 'follow'; m.rot = 0; m.alpha = 1; }
      if (this.activeBoss) this.endBoss(this.activeBoss);
      this.spawnEnemies(); this.projectiles = [];
      this.R.cam.x = h.x; this.R.cam.z = h.z; this.R.post.fade = 0;
      this.wiping = false; this.ui.toast('You wake beside the fire.', 'leaf');
    }, 1600);
  }

  // dynamic resolution: keep phones near 60fps by trimming render scale
  perfTick(dt) {
    const p = (this.perf ||= { acc: 0, n: 0, t: 0 });
    p.acc += dt; p.n++; p.t += dt;
    if (p.t < 2) return;
    const avg = p.acc / p.n, q = this.R.quality, max = { high: 1, med: 0.75, low: 0.55 }[this.settings.quality];
    if (avg > 1 / 42 && q.scale > 0.5) q.scale = Math.max(0.5, q.scale - 0.08);
    else if (avg < 1 / 57 && q.scale < max) q.scale = Math.min(max, q.scale + 0.04);
    p.acc = p.n = p.t = 0;
  }

  // ------------------------------------------------------------ LOOP
  update(dt) {
    this.lastDt = dt;
    this.time += dt;
    const inp = this.input, ui = this.ui;
    inp.update(dt);
    ui.tick(dt);
    this.R.post.fade = Math.min(1, this.R.post.fade + dt * 1.5);
    this.R.post.flash[3] = Math.max(0, this.R.post.flash[3] - dt * 1.5);
    if (this.mode === 'title') { const c = this.R.cam; c.x = 25.5 + Math.sin(this.time * 0.07) * 6; c.z = 27 + Math.sin(this.time * 0.05) * 4; c.y = 0; this.ambient(dt); this.waterLife(dt); this.fx.update(dt); inp.endFrame(); return; }
    if (inp.btn.menu.pressed && !ui.lines && !ui.forgeOpen && !ui.cinematic) { if (ui.ringOpen) ui.closeRing(); else ui.openRing(); }
    const ringLive = ui.ringOpen && this.settings.ringLive && !ui.lines && !ui.forgeOpen && !ui.cinematic;
    if (ui.modal && !ringLive) { inp.endFrame(); return; }
    if (this.transit) {
      this.transit.t += dt; this.R.post.fade = Math.max(0, 1 - this.transit.t / 0.28);
      if (this.transit.t >= 0.28 && !this.transit.loaded) { this.transit.loaded = true; const e = this.transit.e; this.loadRegion(e.to, e.at); this.R.cam.x = this.hero.x; this.R.cam.z = this.hero.z; this.R.cam.y = this.hero.y; this.camSwing((Math.random() < 0.5 ? -1 : 1) * 0.2); this.save(); }
      if (this.transit.t >= 0.32) this.transit = null;
      inp.endFrame(); return;
    }
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.timeScale = 1; }
    dt *= this.timeScale;
    for (const gh of this.ghosts) gh.t += dt;
    this.ghosts = this.ghosts.filter((gh) => gh.t < 0.22);
    if (this.hitstop > 0) { this.hitstop -= dt; inp.endFrame(); return; }
    this.state.stats.time += dt;
    this.locked = this.wiping || ringLive;
    const h = this.hero;
    this.nearInteract = null; let bd = 1.6;
    this.inCombat = this.enemies.some((e) => !e.dead && (!e.def.boss || e.active) && Math.hypot(e.x - h.x, e.z - h.z) < 5);
    for (const it of this.interact) {
      if (it.type === 'npc') { it.x = it.ent.x; it.z = it.ent.z; it.y = it.ent.y; }
      if (!this.canUse(it)) continue;
      const d = Math.hypot(it.x - h.x, it.z - h.z) - (['forge', 'crack', 'boulder'].includes(it.type) ? 0.6 : 0) - (it.type === 'campfire' ? 0.5 : 0);
      if (d < bd && Math.abs((it.y ?? h.y) - h.y) < 1.2) { bd = d; this.nearInteract = it; }
    }
    h.update(dt);
    this.exitGrace = Math.max(0, (this.exitGrace || 0) - dt);
    if (!this.activeBoss && !this.ambush && !this.wiping && this.exitGrace <= 0) for (const ex of this.world.exits) if (ex.to && REGIONS[ex.to] && h.x >= ex.x0 && h.x <= ex.x1 && h.z >= ex.z0 && h.z <= ex.z1) { this.transition(ex); break; }
    this.checkAmbush(); this.updateAmbush();
    // battle music: any non-boss foe hunting us
    const engaged = this.enemies.some((e) => !e.dead && !e.def.boss && ['chase', 'windup', 'attack', 'recover'].includes(e.state) && Math.hypot(e.x - h.x, e.z - h.z) < 11);
    if (engaged) this.battleT = 3.5; else this.battleT = Math.max(0, this.battleT - dt);
    this.sound.play(this.musicFor());
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) this.hitCount = 0; }
    this.hitPop = Math.max(0, (this.hitPop || 0) - dt * 4);
    this.camPunch = Math.max(0, (this.camPunch || 0) - dt * 3);
    // Bone noses out hidden caches
    const bone = this.companions.find((c) => c.kind === 'bone' && c.state !== 'down');
    if (bone && !bone.sniff && !this.inCombat) for (const c of this.caches) if (!c.found && Math.hypot(c.x - h.x, c.z - h.z) < 6.5) { bone.sniff = c; this.sound.sfx('bark'); break; }
    for (const c of this.companions) c.update(dt);
    for (const n of this.npcs) n.update(dt);
    for (const e of this.enemies) {
      if (e.dead) { e.deathT += dt; continue; }
      if (Math.hypot(e.x - h.x, e.z - h.z) < 22 || e.active) e.update(dt);
    }
    this.enemies = this.enemies.filter((e) => !e.dead || e.deathT < 0.6);
    for (const p of this.projectiles) p.update(dt);
    this.projectiles = this.projectiles.filter((p) => !p.dead);
    for (const p of this.pickups) p.update(dt);
    this.pickups = this.pickups.filter((p) => !p.dead);
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter((f) => f.t < f.life);
    this.waterLife(dt); this.fx.update(dt);
    // spirit-beast engagement
    for (const b of this.bosses) {
      if (b.dead) continue;
      const ar = this.world.arena;
      if (ar && b.type === ar.boss) { const z = ar.zone; if (!b.active && (z ? h.x > z.x0 && h.x < z.x1 && h.z > z.z0 && h.z < z.z1 : h.z < ar.zMax)) this.startBoss(b); continue; }
      const dh = Math.hypot(h.x - b.x, h.z - b.z);
      if (!b.active && !this.activeBoss && dh < b.def.aggro && this.world.los(b.x, b.z, h.x, h.z)) this.startBoss(b);
      else if (b.active && Math.hypot(h.x - b.home.x, h.z - b.home.z) > 15) { this.endBoss(b); ui.toast(`${b.def.name} turns away and rests. Its wounds close.`, b.def.power); }
    }
    const arf = this.world.arena?.flame; if (this.world.gateClosed && arf && Math.random() < dt * 40) this.fx.gateFlame(rand(arf.x0, arf.x1), this.world.groundAt(arf.x0, arf.z), arf.z);
    const zn = this.world.zoneAt(h.x, h.z);
    if (zn.name !== this.zone?.name) { this.zone = zn; if (!this.activeBoss) ui.banner(zn.name); }
    this.ambient(dt);
    this.camera(dt);
    inp.endFrame();
  }
  ambient(dt) {
    const c = this.R.cam, zn = this.world.zoneAt(c.x, c.z);
    const k = Math.min(1, dt * 1.5), e = this.R.env;
    for (const key of ['amb', 'sun', 'fog']) for (let i = 0; i < 3; i++) e[key][i] = lerp(e[key][i], zn[key][i], k);
    const rate = zn.name === 'Ember Creek' ? 3 : zn.name === 'Thunder Meadow' ? 2 : 9;
    for (let i = 0; i < 3; i++) if (Math.random() < dt * rate) this.fx.ash(c.x, c.y, c.z);
    for (const em of this.world.emitters) {
      if (Math.abs(em.x - c.x) > 13 || Math.abs(em.z - c.z) > 12) continue;
      if (em.kind === 'flame') { if (Math.random() < dt * 14) this.fx.flame(em.x, em.y, em.z, em.s); }
      else if (em.kind === 'campfire') { if (Math.random() < dt * 30) this.fx.flame(em.x + rand(-0.15, 0.15), em.y, em.z, 1.5); if (Math.random() < dt * 3) this.fx.smoke(em.x, em.y + 1, em.z); }
      else if (em.kind === 'smoke') { if (Math.random() < dt * 2.5) this.fx.smoke(em.x, em.y, em.z, em.s); }
      else if (em.kind === 'mist') { if (Math.random() < dt * 9) this.fx.mist(em.x, em.y, em.z); }
    }
  }
  camera(dt) {
    const c = this.R.cam, h = this.hero, b = this.activeBoss;
    let tx = h.x + h.fx * 0.5, tz = h.z + h.fz * 0.3;
    if (b) { tx = lerp(tx, b.x, 0.3); tz = lerp(tz, b.z, 0.3); }
    const k = Math.min(1, dt * 4.5);
    const W = this.world.W, H = this.world.H;
    // ---- yaw: base view (0 now; 90-degree steps later) + gentle sway with movement + cinematic swings
    const swayOn = this.settings.sway !== false;
    const sx = swayOn && !b && !this.ui.modal ? this.input.mx : 0;
    this.camSway = (this.camSway || 0) + (-sx * 0.1 - (this.camSway || 0)) * Math.min(1, dt * 0.6);
    this.camKick = (this.camKick || 0) * Math.exp(-dt * 0.9);
    c.yaw = (this.camBase || 0) + this.camSway + this.camKick + (b && swayOn ? Math.sin(this.time * 0.25) * 0.06 : 0);
    if (Math.abs(c.yaw - (this.dirYaw ?? 0)) > 0.04) { this.dirYaw = c.yaw; for (const e of [...this.party, ...this.enemies, ...this.npcs]) if (e.fx !== undefined) e.face(e.fx, e.fz); }
    const tall = Math.max(0, Math.min(1, (innerHeight / innerWidth - 0.9) / 1.1)); // portrait screens see further up/down the map
    c.x += (clamp(tx, 7 - tall * 2.5, W - 7 + tall * 2.5) - c.x) * k; c.z += (clamp(tz, 3 + tall * 2.5, H - 3.5 - tall * 4.5) - c.z) * k; c.y += (h.y - c.y) * Math.min(1, dt * 3);
    c.dist = lerp(c.dist, (b ? 16.5 : 14) - (this.camPunch || 0), Math.min(1, dt * (this.camPunch > 0 ? 10 : 2)));
    this.shake = Math.max(0, this.shake - dt * 2);
    this.shakeOff = this.shake > 0 ? [rand(-1, 1) * this.shake * 0.35, rand(-1, 1) * this.shake * 0.25] : [0, 0];
  }
  gatherLights() {
    const c = this.R.cam, t = this.time, list = [];
    for (const l of this.world.lights) {
      const d = Math.hypot(l.x - c.x, l.z - c.z); if (d > 20) continue;
      const f = 1 + Math.sin(t * 13 + l.seed) * l.flick * 0.5 + Math.sin(t * 7.3 + l.seed * 2) * l.flick * 0.5;
      list.push({ ...l, i: 1.15 * f * (l.k || 1), d });
    }
    for (const l of this.fx.activeLights()) list.push({ ...l, d: Math.hypot(l.x - c.x, l.z - c.z) - 4 });
    for (const p of this.projectiles) if (p.light) list.push({ x: p.x, y: p.y, z: p.z, r: p.light[0], g: p.light[1], b: p.light[2], rad: 4.5, i: 1.8, d: -1 });
    for (const e of this.enemies) if (!e.dead && e.def.light) { const L = e.def.light; list.push({ x: e.x, y: e.y + e.lift + 1, z: e.z + 0.3, r: L[0], g: L[1], b: L[2], rad: L[3], i: 1.2, d: Math.hypot(e.x - c.x, e.z - c.z) - 2 }); }
    const h = this.hero; list.push({ x: h.x, y: h.y + 1.6, z: h.z + 0.6, r: 1, g: 0.85, b: 0.6, rad: 3.2, i: 0.45, d: -2 });
    list.sort((a, b) => a.d - b.d);
    this.R.setLights(list.slice(0, 16));
  }
  draw() {
    const R = this.R; R.cut.clear(); R.alpha.clear(); R.add.clear();
    if (this.mode === 'play') {
      for (const it of this.interact) {
        if (it.type === 'node' && it.ready) { R.cut.push(frames['node_' + it.item], it.x, it.y, it.z, {}); if (Math.sin(this.time * 3 + it.x) > 0.6) R.add.push(frames.spark, it.x + Math.sin(this.time + it.z) * 0.3, it.y + 0.4, it.z + 0.05, { s: 0.3, ay: 0.5, col: [1, 1, 0.8, 0.8], em: 1 }); }
        if (it.type === 'sign') R.cut.push(frames.sign, it.x, it.y, it.z + 0.05, {});
        if (it.type === 'brazier') { const lit = this.state.flags['lit_' + it.id]; R.cut.push(frames[lit ? 'brazier' : 'brazierCold'], it.x, it.y, it.z, { s: 1.2 }); if (!lit && Math.sin(this.time * 2 + it.x) > 0.7) R.add.push(frames.spark, it.x, it.y + 1.2, it.z + 0.05, { ay: 0.5, s: 0.35, col: [1, 0.6, 0.3, 0.7], em: 1 }); }
        if (it.type === 'sealdoor') { const open = this.state.flags['door_' + it.door]; for (const [k, dx] of [['reed', -1.4], ['bone', 0], ['frost', 1.4]]) { const has = this.state.inv[k + 'Seal'] || open; R.cut.push(frames['seal_' + k], it.x + dx, it.y, it.z + 0.3, { col: has ? [1, 1, 1, 1] : [0.35, 0.32, 0.4, 1] }); if (has && open) R.add.push(frames.glow, it.x + dx, it.y + 1.2, it.z + 0.35, { ay: 0.5, s: 0.7, col: k === 'reed' ? [0.4, 1, 0.5, 0.5] : k === 'bone' ? [0.8, 0.6, 1, 0.5] : [0.5, 0.85, 1, 0.5], em: 1 }); } }
        if (it.type === 'chest') R.cut.push(frames[this.state.chests[it.id] ? 'chest_open' : 'chest'], it.x, it.y, it.z, {});
        if (it.type === 'tome') { if (it.kind !== 'wall') R.cut.push(frames.dryingRack, it.x, it.y, it.z, { s: 0.75 }); if (!this.state.formulas[it.formula]) R.add.push(frames.glow, it.x, it.y + 1.2, it.z + 0.05, { ay: 0.5, s: 0.7 + Math.sin(this.time * 3) * 0.1, col: [0.8, 0.5, 1, 0.6], em: 1 }); }
        if (it.type === 'cage') {
          const freed = this.state.party.includes('bone');
          if (!freed) R.cut.push(frames.bone_down_idle0, it.x, it.y, it.z - 0.08, {});
          R.cut.push(frames[freed ? 'cage_broken' : 'cage'], it.x, it.y, it.z, {});
        }
      }
      const cr = this.interact.find((i) => i.type === 'crack');
      if (cr && !this.state.flags.crackBroken) R.add.push(frames.glow, cr.x - 0.45, cr.y + 1.2, cr.z, { ay: 0.5, s: 1.0 + Math.sin(this.time * 2) * 0.15, col: [1, 0.45, 0.15, 0.35], em: 1 });
      for (const b of this.breakables) if (!b.dead) R.cut.push(frames[b.kind === 'pot' ? 'pot1' : 'tallgrass'], b.x, b.y, b.z, { s: b.kind === 'pot' ? 1 : 1.1 });
      const bone = this.companions.find((c) => c.kind === 'bone');
      for (const c of this.caches) if (!c.found && bone && Math.hypot(bone.x - c.x, bone.z - c.z) < 8 && Math.sin(this.time * 5 + c.x) > 0.3) R.add.push(frames.spark, c.x + Math.sin(this.time * 2) * 0.2, c.y + 0.3, c.z, { ay: 0.5, s: 0.4, col: [1, 0.9, 0.5, 0.9], em: 1 });
      if (this.ambush) for (const [x, z] of this.ambush.tiles) { const y = this.world.groundAt(x + 0.5, z + 0.5); if (z + 0.6 > this.hero.z + 0.4 && Math.abs(x + 0.5 - this.hero.x) < 4) R.alpha.push(frames.stakes, x + 0.5, y, z + 0.6, { col: [1.3, 0.7, 0.6, 0.45] }); else R.cut.push(frames.stakes, x + 0.5, y, z + 0.6, { col: [1.3, 0.7, 0.6, 1] }); if (Math.random() < 0.02) this.fx.ember(x + 0.5, y + 0.6, z + 0.5); }
      for (const n of this.npcs) n.draw(R);
      for (const e of this.enemies) if (!e.dead || e.deathT < 0.6) e.draw(R);
      for (const m of this.companions) m.draw(R);
      for (const gh of this.ghosts) R.alpha.push(frames[gh.f], gh.x, gh.y, gh.z, { flip: gh.flip, em: 1, col: [0.55, 0.85, 1, 0.45 * (1 - gh.t / 0.22)] });
      this.hero.draw(R);
      for (const p of this.projectiles) p.draw(R);
      for (const p of this.pickups) p.draw(R);
    }
    this.fx.draw(R);
    this.gatherLights();
    const c = R.cam, sx = c.x, sz = c.z;
    if (this.shakeOff) { c.x += this.shakeOff[0]; c.z += this.shakeOff[1]; }
    R.focus = this.mode === 'play' ? [this.hero.x, this.hero.y, this.hero.z] : null;
    R.render(this.time);
    c.x = sx; c.z = sz;
    this.ui.drawOverlay();
    if (this.mode === 'play') { this.ui.updateHud(); this.ui.updateObjective(); this.ui.drawMinimap(this.lastDt || 0.016); }
  }
}
