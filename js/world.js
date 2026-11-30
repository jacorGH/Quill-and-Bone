// World: tile map generation, diorama mesh building, collision, decor, spawns.
import { rng, clamp } from './math.js';
import { tiles, tileVariant } from './art.js';

export const W = 36, H = 64;
const SURF = {
  grass: { top: 'grass', side: 'cliff', lip: 'cliffLip' },
  grass2: { top: 'grass2', side: 'cliff', lip: 'cliffLip' },
  ashgrass: { top: 'ashgrass', side: 'cliff', lip: 'ashLip' },
  ashgrass2: { top: 'ashgrass2', side: 'cliff', lip: 'ashLip' },
  dirt: { top: 'dirt', side: 'cliff', lip: 'cliff' },
  cobble: { top: 'cobble', side: 'bricks', lip: 'bricks' },
  stone: { top: 'stone', side: 'bricks', lip: 'bricks' },
  stone2: { top: 'stone2', side: 'bricks', lip: 'bricks' },
  ash: { top: 'ash', side: 'cliff', lip: 'cliff' },
  water: { top: 'water', side: 'cliff', lip: 'cliff', water: true },
  planks: { top: 'planks', side: 'wood', lip: 'wood' },
  stairs: { top: 'stairs', side: 'bricks', lip: 'bricks' },
};
export const WATER_H = -0.35;

export class World {
  constructor() {
    const n = W * H;
    this.surf = new Array(n).fill('grass');
    this.h = new Float32Array(n);
    this.drop = new Float32Array(n);   // ramp: height drop toward south edge
    this.block = new Float32Array(n);  // wall/pillar height above ground
    this.blockTex = new Array(n).fill(null);
    this.solid = new Uint8Array(n);    // props / houses
    this.gate = new Uint8Array(n);
    this.crack = new Uint8Array(n);
    this.gateClosed = false;
    this.houses = [];
    this.decor = [];       // static sprites
    this.lights = [];      // static lights
    this.emitters = [];    // particle emitters (torches, campfires)
    this.interact = [];    // interactables
    this.spawns = [];      // enemy spawns
    this.zones = [];
    this.generate();
  }
  i(x, z) { return z * W + x; }
  inb(x, z) { return x >= 0 && z >= 0 && x < W && z < H; }
  top(x, z) { if (!this.inb(x, z)) return 9; const i = this.i(x, z); return this.h[i] + this.block[i]; }

  generate() {
    const R = rng(1337);
    const set = (x, z, s, h) => { if (!this.inb(x, z)) return; const i = this.i(x, z); this.surf[i] = s; if (h !== undefined) this.h[i] = h; };
    const fill = (x0, z0, x1, z1, s, h) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) set(x, z, s, h); };
    const blk = (x, z, hgt, tex = 'bricks') => { if (!this.inb(x, z)) return; const i = this.i(x, z); this.block[i] = hgt; this.blockTex[i] = tex; };

    // base: village grass
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) set(x, z, R() < 0.15 ? 'grass2' : 'grass', 0);
    // Ashwood
    for (let z = 22; z <= 39; z++) for (let x = 0; x < W; x++) set(x, z, R() < 0.12 ? 'ashgrass2' : R() < 0.08 ? 'ash' : 'ashgrass', 0);
    // ruins plateau
    for (let z = 0; z <= 21; z++) for (let x = 0; x < W; x++) set(x, z, R() < 0.3 ? 'stone2' : 'stone', 2);
    // river
    for (let z = 40; z <= 42; z++) for (let x = 0; x < W; x++) set(x, z, 'water', WATER_H);
    for (let z = 40; z <= 42; z++) for (let x = 17; x <= 19; x++) set(x, z, 'planks', 0);
    // village path + plaza
    fill(17, 43, 19, 62, 'cobble', 0);
    for (let z = 48; z <= 57; z++) for (let x = 13; x <= 24; x++) { const d = Math.hypot(x + 0.5 - 18.5, (z + 0.5 - 52.5) * 1.1); if (d < 4.2) set(x, z, d < 2.2 ? 'dirt' : 'cobble', 0); }
    fill(20, 58, 25, 59, 'cobble', 0); fill(10, 46, 16, 47, 'cobble', 0); fill(10, 56, 16, 57, 'cobble', 0); fill(20, 47, 24, 48, 'cobble', 0);
    // forest path (winding)
    for (let z = 22; z <= 39; z++) { const cx = Math.round(18 + Math.sin(z * 0.33) * 2.5); for (let x = cx - 1; x <= cx + 1; x++) set(x, z, 'dirt', 0); }
    for (let z = 22; z <= 24; z++) for (let x = 16; x <= 20; x++) set(x, z, 'dirt', 0);
    // bandit camp
    for (let z = 24; z <= 32; z++) for (let x = 3; x <= 12; x++) if (Math.hypot((x - 7.5) / 5.2, (z - 28) / 4.6) < 1) set(x, z, R() < 0.5 ? 'ash' : 'dirt', 0);
    for (let z = 27; z <= 29; z++) for (let x = 12; x <= 17; x++) set(x, z, 'dirt', 0);
    for (let z = 35; z <= 36; z++) for (let x = 16; x <= 28; x++) set(x, z, 'dirt', 0);
    // raised mound with ramp
    fill(24, 27, 31, 33, 'ashgrass', 1);
    for (let x = 27; x <= 28; x++) { set(x, 34, 'dirt', 1); this.drop[this.i(x, 34)] = 1; }
    // stairs up to ruins
    for (let x = 17; x <= 19; x++) {
      set(x, 21, 'stairs', 1); this.drop[this.i(x, 21)] = 1;
      set(x, 20, 'stairs', 2); this.drop[this.i(x, 20)] = 1;
    }
    // ---- ruins structure
    for (let x = 0; x < W; x++) { blk(x, 0, 2.2); if (x < 16 || x > 19) blk(x, 8, x < 7 || x > 28 ? 2.2 : 1.2); }
    for (let z = 0; z <= 7; z++) for (let x = 0; x < W; x++) if (x < 7 || x > 28) blk(x, z, 2.2);
    for (let x = 16; x <= 19; x++) this.gate[this.i(x, 8)] = 1;
    for (let z = 9; z <= 21; z++) { blk(0, z, 2.0); blk(35, z, 2.0); }
    // gate posts
    blk(15, 8, 2.2); blk(20, 8, 2.2);
    // alcove behind cracked wall (east)
    for (let z = 9; z <= 15; z++) blk(28, z, 2.0);
    for (let x = 28; x <= 35; x++) { blk(x, 9, 2.0); blk(x, 15, 2.0); }
    for (let z = 11; z <= 13; z++) { blk(28, z, 2.0, 'crack'); this.crack[this.i(28, z)] = 1; }
    fill(29, 10, 34, 14, 'stone2', 2);
    // pillars & broken walls
    const pillars = [[5, 11, 2.4], [5, 17, 1.6], [11, 11, 2.6], [11, 17, 1.2], [24, 11, 2.2], [24, 17, 2.6], [14, 14, 0.7], [21, 14, 0.9], [9, 3, 2.4], [26, 3, 2.4], [9, 6, 1.6], [26, 6, 1.6]];
    for (const [x, z, h] of pillars) blk(x, z, h);
    for (let x = 2; x <= 6; x++) blk(x, 14, x === 4 ? 0.5 : 1.0);
    for (let x = 29; x <= 33; x++) if (x !== 31) blk(x, 18, 0.8 + (x % 2) * 0.5);
    // walls around lower map edges are dense trees (see decor)

    // ---- houses (solid footprints rendered as 3D boxes)
    const house = (x0, z0, x1, z1, roof, wallH = 1.7) => {
      this.houses.push({ x0, z0, x1: x1 + 1, z1: z1 + 1, roof, wallH, y: 0 });
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.solid[this.i(x, z)] = 1;
    };
    house(5, 45, 9, 48, 'roof'); house(25, 44, 30, 47, 'slate'); house(23, 53, 28, 56, 'slate', 1.9); house(5, 55, 9, 58, 'roof');

    // ---- decor & interactables
    const D = (frame, x, z, o = {}) => { const y = this.groundAt(x, z); this.decor.push({ frame, x, z, y, s: o.s || 1, flip: !!o.flip, emissive: o.emissive || 0, mode: o.mode || 'cut', flat: !!o.flat, rot: o.rot || 0 }); };
    const solidAt = (x, z) => { if (this.inb(x | 0, z | 0)) this.solid[this.i(x | 0, z | 0)] = 1; };
    const L = (x, y, z, c, rad, flick = 0.15) => this.lights.push({ x, y, z, r: c[0], g: c[1], b: c[2], rad, flick, seed: Math.random() * 10 });
    const torch = (x, z) => { D('torch', x, z); const y = this.groundAt(x, z); L(x, y + 1.45, z + 0.05, [1.0, 0.6, 0.25], 4.5, 0.25); this.emitters.push({ kind: 'flame', x, y: y + 1.3, z: z + 0.05, s: 0.6 }); solidAt(x, z); };
    const brazier = (x, z) => { D('brazier', x, z); const y = this.groundAt(x, z); L(x, y + 1.1, z, [1.0, 0.55, 0.22], 5.5, 0.25); this.emitters.push({ kind: 'flame', x, y: y + 0.95, z: z + 0.02, s: 1 }); solidAt(x, z); };
    const treeAt = (x, z, kind) => {
      const v = Math.floor(R() * 3);
      const f = kind === 'pine' ? 'tree_pine' + (v % 2) : kind === 'dead' ? 'tree_dead0' : kind === 'green' ? 'tree_green' + v : 'tree_ash' + v;
      D(f, x + 0.5 + (R() - 0.5) * 0.3, z + 0.6, { s: 0.95 + R() * 0.25, flip: R() < 0.5 });
      const dd = this.decor[this.decor.length - 1]; dd.tree = true; dd.tx = x; dd.tz = z;
      this.solid[this.i(x, z)] = 1;
    };
    // map edge forests (lower map)
    for (let z = 22; z < H; z++) {
      for (const x of [0, 1, W - 2, W - 1]) if (this.surf[this.i(x, z)] !== 'water') treeAt(x, z, z < 40 ? (R() < 0.3 ? 'pine' : 'ash') : (R() < 0.5 ? 'pine' : 'green'));
      if (this.surf[this.i(0, z)] === 'water') { this.solid[this.i(0, z)] = 1; this.solid[this.i(W - 1, z)] = 1; }
    }
    // south edge: low hedge + fence so nothing tall blocks the camera
    for (let x = 0; x < W; x++) {
      this.solid[this.i(x, 63)] = 1; D('bush' + (R() < 0.25 ? 1 : 0), x + 0.5, 63.7, { s: 1.1 });
      this.solid[this.i(x, 62)] = 1; if (x > 1 && x < W - 2) D('fence', x + 0.5, 62.5);
      if (x < 2 || x > W - 3) treeAt(x, 62, 'pine');
    }
    // Ashwood trees
    const isFree = (x, z) => { const i = this.i(x, z); return this.surf[i] !== 'dirt' && this.surf[i] !== 'ash' && !this.solid[i] && this.drop[i] === 0; };
    for (let z = 23; z <= 39; z++) for (let x = 2; x <= 33; x++) {
      if (!isFree(x, z)) continue;
      if (x >= 23 && x <= 32 && z >= 26 && z <= 35) { if (R() < 0.08 && (x === 24 || x === 31 || z === 27)) treeAt(x, z, 'ash'); continue; }
      if (Math.abs(x - 18) < 3 && z < 25) continue;
      if (z >= 37 && R() < 0.5) continue;
      if (R() < 0.17) treeAt(x, z, R() < 0.12 ? 'dead' : R() < 0.2 ? 'pine' : 'ash');
    }
    // village trees/decor
    for (const [x, z] of [[3, 44], [2, 50], [3, 53], [12, 61], [31, 52], [32, 57], [33, 44], [22, 61], [14, 43], [23, 43], [31, 60]]) treeAt(x, z, R() < 0.3 ? 'pine' : 'green');
    for (let z = 22; z < H; z++) for (let x = 2; x < W - 2; x++) {
      const i = this.i(x, z), s = this.surf[i];
      if (this.solid[i] || this.block[i]) continue;
      if ((s.startsWith('grass') || s.startsWith('ashgrass')) && R() < 0.3) D(s.startsWith('ash') ? 'tuft1' : 'tuft0', x + R(), z + R(), { s: 0.9 + R() * 0.3 });
      if (s.startsWith('grass') && z > 43 && R() < 0.06) D('flowers' + (R() < 0.5 ? 0 : 1), x + R(), z + R());
      if (s.startsWith('ashgrass') && R() < 0.025) D('bush' + (R() < 0.3 ? 1 : 0), x + 0.5, z + 0.6);
      if (R() < 0.012 && !s.startsWith('cobble') && s !== 'dirt') D('rock0', x + R(), z + R());
    }
    for (let z = 9; z <= 21; z++) for (let x = 1; x < W - 1; x++) {
      const i = this.i(x, z); if (this.block[i] || this.drop[i]) continue;
      if (this.surf[i] === 'stone2' && R() < 0.35) D('tuft0', x + R(), z + R());
      if (R() < 0.02) D('bones', x + R(), z + R());
    }
    // ruins dressing
    D('statue', 8.5, 19.6); solidAt(8, 19); D('statue', 27.5, 19.6, { flip: true }); solidAt(27, 19);
    brazier(16.5, 10.5); brazier(20.5, 10.5); brazier(8.5, 2.5); brazier(27.5, 2.5); brazier(8.5, 7.3); brazier(27.5, 7.3);
    torch(14.5, 9.4); torch(21.5, 9.4);
    D('banner', 13.6, 8.95); D('banner', 22.4, 8.95);
    D('grave', 3.5, 19.5); D('grave', 32.5, 20.5); D('rock1', 30.5, 20.5); solidAt(30, 20); D('rock1', 3.5, 10.5); solidAt(3, 10);
    // camp
    D('tent', 5.0, 25.8); solidAt(4, 25); solidAt(5, 25); D('tent', 10.5, 25.6, { flip: true }); solidAt(10, 25);
    D('bones', 9, 30.5); D('bones', 4.3, 30.8); D('crate', 11.5, 31.3); solidAt(11, 31); D('barrel', 3.5, 28.6); solidAt(3, 28);
    torch(12.5, 27.0); torch(12.5, 29.8);
    this.addCampfire(7.5, 29.3, false);
    // mound
    D('rock1', 25.4, 28.4); solidAt(25, 28);
    // village
    this.addCampfire(18.5, 52.6, true);
    D('well', 13.5, 53.5); solidAt(13, 53);
    D('shrine', 12.5, 45.0); solidAt(12, 44); solidAt(11, 44); solidAt(13, 44);
    this.lights.push({ x: 12.5, y: 1.6, z: 46.0, r: 1, g: 0.75, b: 0.45, rad: 3.2, flick: 0.1, seed: 1 });
    D('forge', 26.0, 57.9); solidAt(25, 57); solidAt(26, 57);
    this.lights.push({ x: 26, y: 0.6, z: 58.2, r: 1, g: 0.45, b: 0.15, rad: 5, flick: 0.2, seed: 2 });
    this.emitters.push({ kind: 'smoke', x: 26, y: 1.6, z: 57.6, s: 1 });
    D('anvil', 23.6, 59.0); solidAt(23, 58);
    D('barrel', 29.5, 57.8); solidAt(29, 57); D('crate', 22.4, 55.3); D('barrel', 10.4, 48.8); solidAt(10, 48);
    D('sign', 20.4, 44.2); D('sign', 16.3, 23.6);
    for (const [x, z] of [[16.2, 44.6], [20.8, 44.6], [16.2, 49], [20.8, 56.4], [16.2, 60], [20.8, 60]]) { D('lantern', x, z); const y = this.groundAt(x, z); this.lights.push({ x: x + 0.25, y: y + 1.6, z: z + 0.05, r: 1, g: 0.78, b: 0.45, rad: 3.8, flick: 0.06, seed: x }); }
    for (let x = 3; x <= 10; x++) if (x !== 7) D('fence', x + 0.5, 50.6);
    for (let x = 26; x <= 32; x++) D('fence', x + 0.5, 49.6);

    // ---- interactables (game turns these into entities)
    const I = (type, x, z, o = {}) => this.interact.push({ type, x, z, ...o });
    I('npc', 16.0, 50.6, { id: 'elder' });
    I('npc', 12.5, 46.6, { id: 'tallow' });
    I('npc', 27.6, 59.4, { id: 'smith' });
    I('npc', 22.2, 51.0, { id: 'villager', wander: true });
    I('npc', 11.0, 59.0, { id: 'villager2', wander: true });
    I('forge', 24.6, 59.4);
    I('sign', 20.4, 44.4, { text: 'North: the Ashwood.  Beyond it, the Ember Ruins.  “Mind the dead. They keep what they take.”' });
    I('sign', 16.3, 23.8, { text: 'The old stair climbs to the Ember Ruins. Something huge has been scratching at the gate.' });
    I('cage', 7.5, 27.4);
    I('tome', 10.5, 28.2, { formula: 'hardball' });
    I('tome', 6.5, 12.6, { formula: 'frostLance' });
    I('chest', 31.5, 12.6, { id: 'alcove', loot: { amber: 3, rime: 2, water: 2 }, formula: 'sparkJolt' });
    I('chest', 29.5, 31.0, { id: 'mound', loot: { herb: 2, water: 2, emberMoss: 2 } });
    I('crack', 28.5, 12.5);
    // ingredient nodes
    const nodes = [
      ['ash', 21.5, 52.0], ['ash', 9.0, 28.0], ['ash', 22.5, 30.5], ['ash', 14.5, 33.5],
      ['emberMoss', 21.5, 25.5], ['emberMoss', 7.5, 36.5], ['emberMoss', 30.5, 29.5], ['emberMoss', 14.5, 26.5],
      ['clay', 13.5, 43.4], ['clay', 24.5, 43.4], ['clay', 5.5, 38.5], ['clay', 29.5, 38.5],
      ['herb', 7.5, 52.5], ['herb', 30.5, 54.5], ['herb', 26.5, 36.0], ['herb', 11.5, 34.5], ['herb', 3.5, 16.5],
      ['amber', 26.5, 32.5], ['amber', 4.5, 34.5], ['amber', 32.5, 24.5],
      ['water', 10.5, 43.2], ['water', 26.5, 43.2], ['water', 15.5, 39.8], ['water', 21.5, 39.8],
      ['rime', 4.5, 12.5], ['rime', 13.5, 17.5], ['rime', 22.5, 16.5], ['rime', 31.5, 16.5], ['rime', 2.5, 20.5],
    ];
    for (const [k, x, z] of nodes) I('node', x, z, { item: k });

    // ---- enemy spawns
    const S = (type, x, z) => this.spawns.push({ type, x, z });
    S('rat', 14.5, 36.5); S('rat', 23.5, 37.5); S('rat', 9.5, 34.5); S('rat', 27.5, 24.5); S('rat', 21.5, 33.5); S('rat', 28.5, 30.5); S('rat', 30.5, 32.5);
    S('bonewalker', 6.5, 30.5); S('bonewalker', 9.5, 26.8); S('bonecaptain', 4.5, 27.8);
    S('wisp', 8.5, 15.5); S('wisp', 27.5, 13.5); S('wisp', 18.5, 15.5); S('wisp', 13.5, 11.5);
    S('bonewalker', 21.5, 18.5); S('bonewalker', 15.5, 12.5); S('bonewalker', 4.5, 17.0);
    S('cindermaw', 18.0, 3.5);

    // clear trees that landed on interactables / spawns
    const res = [...this.interact, ...this.spawns];
    this.decor = this.decor.filter((d) => {
      if (!d.tree) return true;
      const hit = res.some((p) => Math.abs(p.x - (d.tx + 0.5)) < 1.6 && Math.abs(p.z - (d.tz + 0.5)) < 1.6);
      if (hit) this.solid[this.i(d.tx, d.tz)] = 0;
      return !hit;
    });
    this.zones = [
      { name: 'Wick Hamlet', z0: 43, z1: 64, amb: [0.52, 0.48, 0.55], sun: [1.15, 0.92, 0.7], fog: [0.62, 0.55, 0.58], music: 'village' },
      { name: 'The Ashwood', z0: 22, z1: 43, amb: [0.46, 0.4, 0.42], sun: [1.1, 0.78, 0.55], fog: [0.55, 0.42, 0.38], music: 'wild' },
      { name: 'Ember Ruins', z0: 8.5, z1: 22, amb: [0.34, 0.34, 0.46], sun: [0.85, 0.7, 0.72], fog: [0.3, 0.28, 0.38], music: 'ruins' },
      { name: 'Cinder Hollow', z0: -1, z1: 8.5, amb: [0.32, 0.24, 0.26], sun: [0.85, 0.5, 0.4], fog: [0.32, 0.16, 0.14], music: 'ruins' },
    ];
  }
  addCampfire(x, z, save) {
    const y = this.groundAt(x, z);
    this.decor.push({ frame: 'campfire', x, z, y, s: 1, flip: false, emissive: 0, mode: 'cut', flat: false, rot: 0 });
    this.lights.push({ x, y: y + 0.6, z: z + 0.1, r: 1, g: 0.55, b: 0.2, rad: 6.5, flick: 0.3, seed: x });
    this.emitters.push({ kind: 'campfire', x, y: y + 0.2, z: z + 0.05, s: 1 });
    this.solid[this.i(x | 0, z | 0)] = 1;
    if (save) this.interact.push({ type: 'campfire', x, z });
  }
  zoneAt(z) { return this.zones.find((zn) => z >= zn.z0 && z < zn.z1) || this.zones[0]; }

  groundAt(x, z) {
    const tx = Math.floor(x), tz = Math.floor(z);
    if (!this.inb(tx, tz)) return 0;
    const i = this.i(tx, tz);
    const d = this.drop[i];
    if (d) return this.h[i] - d * (z - tz);
    return this.h[i];
  }
  blocked(tx, tz) {
    if (!this.inb(tx, tz)) return true;
    const i = this.i(tx, tz);
    return this.block[i] > 0 || this.solid[i] > 0 || this.surf[i] === 'water' || (this.gate[i] && this.gateClosed);
  }
  // can an entity of radius r stand at (x,z) coming from height curH
  canStand(x, z, r, curH, fly = false) {
    const pts = [[x - r, z - r], [x + r, z - r], [x - r, z + r], [x + r, z + r], [x, z]];
    for (const [px, pz] of pts) {
      const tx = Math.floor(px), tz = Math.floor(pz);
      if (this.blocked(tx, tz)) return false;
      if (!fly && Math.abs(this.groundAt(px, pz) - curH) > 0.45) return false;
    }
    return true;
  }
  // line of sight on tiles (for AI)
  los(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
    for (let k = 1; k < n; k++) {
      const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, i = this.i(Math.floor(x), Math.floor(z));
      if (!this.inb(Math.floor(x), Math.floor(z)) || this.block[i] > 0.6) return false;
    }
    return true;
  }
  breakCrack() {
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = this.i(x, z); if (this.crack[i]) { this.block[i] = 0; this.crack[i] = 0; this.surf[i] = 'stone2'; } }
  }

  // ------------------------------------------------------------ mesh
  buildMesh() {
    const V = []; const I = [];
    const quad = (p, n, uv, ao, kind = 0) => {
      const b = V.length / 10;
      for (let k = 0; k < 4; k++) V.push(p[k][0], p[k][1], p[k][2], n[0], n[1], n[2], uv[k][0], uv[k][1], ao[k], kind);
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const T = (name) => tiles[name] || tiles.grass;
    const uvFull = (t, fu0 = 0, fv0 = 0, fu1 = 1, fv1 = 1) => {
      const du = t.u1 - t.u0, dv = t.v1 - t.v0;
      return [[t.u0 + du * fu0, t.v0 + dv * fv1], [t.u0 + du * fu1, t.v0 + dv * fv1], [t.u0 + du * fu1, t.v0 + dv * fv0], [t.u0 + du * fu0, t.v0 + dv * fv0]];
    };
    // grid of unit cells over a rectangle (origin + u*a + v*b), v axis goes "up" in texture
    const grid = (o, ua, va, ul, vl, n, tex, aoBottom = 1, aoTop = 1, kind = 0, texTop = null) => {
      for (let j = 0; j < vl - 1e-4; j += 1) for (let i2 = 0; i2 < ul - 1e-4; i2 += 1) {
        const i1 = Math.min(ul, i2 + 1), j1 = Math.min(vl, j + 1);
        const P = (a, b) => [o[0] + ua[0] * a + va[0] * b, o[1] + ua[1] * a + va[1] * b, o[2] + ua[2] * a + va[2] * b];
        const tname = texTop && j1 >= vl - 1e-4 ? texTop : tex;
        const t = T(tname);
        const aoL = (b) => aoBottom + (aoTop - aoBottom) * (b / vl);
        // texture v: top of cell maps to tile top; partial cells crop from bottom
        const fv0 = 0, fv1 = j1 - j;
        quad([P(i2, j), P(i1, j), P(i1, j1), P(i2, j1)], n,
          [[t.u0 + (t.u1 - t.u0) * 0, t.v0 + (t.v1 - t.v0) * fv1], [t.u0 + (t.u1 - t.u0) * (i1 - i2), t.v0 + (t.v1 - t.v0) * fv1], [t.u0 + (t.u1 - t.u0) * (i1 - i2), t.v0], [t.u0, t.v0]],
          [aoL(j), aoL(j), aoL(j1), aoL(j1)], kind);
      }
    };
    const cornerH = (x, z) => { // north-edge & south-edge heights of tile
      const i = this.i(x, z);
      return [this.h[i], this.h[i] - this.drop[i]];
    };
    const topAt = (x, z) => (this.inb(x, z) ? this.h[this.i(x, z)] + this.block[this.i(x, z)] : 4);
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const i = this.i(x, z), s = SURF[this.surf[i]] || SURF.grass;
      const [hn, hs] = cornerH(x, z);
      const bl = this.block[i];
      if (bl > 0) {
        // box on top of ground
        const y0 = this.h[i], y1 = y0 + bl, tex = this.blockTex[i] || 'bricks';
        quad([[x, y1, z + 1], [x + 1, y1, z + 1], [x + 1, y1, z], [x, y1, z]], [0, 1, 0], uvFull(T(tileVariant('bricksTop', x, z))), [1, 1, 1, 1]);
        const sides = [[0, 1, [0, 0, 1]], [0, -1, [0, 0, -1]], [1, 0, [1, 0, 0]], [-1, 0, [-1, 0, 0]]];
        for (const [dx, dz, n] of sides) {
          const nx = x + dx, nz = z + dz;
          if (!this.inb(nx, nz)) continue;
          const ni = this.i(nx, nz);
          const base = this.h[ni] - this.drop[ni] + this.block[ni];
          if (base >= y1 - 1e-3) continue;
          const hgt = y1 - base;
          let o, ua;
          if (dz === 1) { o = [x, base, z + 1]; ua = [1, 0, 0]; }
          else if (dz === -1) { o = [x + 1, base, z]; ua = [-1, 0, 0]; }
          else if (dx === 1) { o = [x + 1, base, z + 1]; ua = [0, 0, -1]; }
          else { o = [x, base, z]; ua = [0, 0, 1]; }
          grid(o, ua, [0, 1, 0], 1, hgt, n, tex, 0.6, 1.0);
        }
        continue;
      }
      // top face with corner AO
      const ao = (cx, cz) => {
        let c = 0; const my = this.h[i] + 0.3;
        for (const [ax, az] of [[cx - 1, cz - 1], [cx, cz - 1], [cx - 1, cz], [cx, cz]]) { if (ax === x && az === z) continue; if (topAt(ax, az) > my + (this.drop[i] ? 1 : 0)) c++; }
        return 1 - Math.min(c, 2) * 0.2;
      };
      const tex = T(tileVariant(s.top, x, z));
      const kind = s.water ? 1 : 0;
      let uv = uvFull(tex);
      quad([[x, hs, z + 1], [x + 1, hs, z + 1], [x + 1, hn, z], [x, hn, z]], this.drop[i] ? [0, 0.7, -0.7] : [0, 1, 0], uv, [ao(x, z + 1), ao(x + 1, z + 1), ao(x + 1, z), ao(x, z)], kind);
      // side faces toward lower neighbors
      const sides = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      for (const [dx, dz] of sides) {
        const nx = x + dx, nz = z + dz;
        let nTopA, nTopB; // neighbor heights along shared edge (two ends)
        let myA, myB;
        if (!this.inb(nx, nz)) { nTopA = nTopB = -1.5; }
        else {
          const ni = this.i(nx, nz);
          if (this.block[ni] > 0) continue;
          const [nhn, nhs] = cornerH(nx, nz);
          if (dz === 1) { nTopA = nTopB = nhn; } else if (dz === -1) { nTopA = nTopB = nhs; } else { nTopA = nhs; nTopB = nhn; }
        }
        if (dz === 1) { myA = myB = hs; } else if (dz === -1) { myA = myB = hn; } else { myA = hs; myB = hn; }
        // A = south end, B = north end for E/W sides
        if (myA <= nTopA + 0.01 && myB <= nTopB + 0.01) continue;
        let pA, pB, n; // edge endpoints (x,z) for A/B
        if (dz === 1) { pA = [x, z + 1]; pB = [x + 1, z + 1]; n = [0, 0, 1]; }
        else if (dz === -1) { pA = [x + 1, z]; pB = [x, z]; n = [0, 0, -1]; }
        else if (dx === 1) { pA = [x + 1, z + 1]; pB = [x + 1, z]; n = [1, 0, 0]; }
        else { pA = [x, z]; pB = [x, z + 1]; n = [-1, 0, 0]; [myA, myB] = [myB, myA]; [nTopA, nTopB] = [nTopB, nTopA]; }
        // segment by unit height
        const lo = Math.floor(Math.min(nTopA, nTopB) - 1e-3), hi = Math.ceil(Math.max(myA, myB) + 1e-3);
        const topY = Math.max(myA, myB);
        for (let k = lo; k < hi; k++) {
          const aLo = Math.max(k, nTopA), aHi = Math.min(k + 1, myA), bLo = Math.max(k, nTopB), bHi = Math.min(k + 1, myB);
          if (aHi <= aLo + 1e-3 && bHi <= bLo + 1e-3) continue;
          const isTop = k + 1 >= topY - 1e-3;
          const t = T(tileVariant(isTop ? s.lip : s.side, x + k, z));
          const vv = (y) => t.v0 + (t.v1 - t.v0) * (1 - (y - k));
          const aoY = (y) => 0.55 + 0.45 * clamp((y - Math.min(nTopA, nTopB)) / 1.2, 0, 1);
          const A1 = Math.max(aHi, aLo), B1 = Math.max(bHi, bLo);
          quad([[pA[0], aLo, pA[1]], [pB[0], bLo, pB[1]], [pB[0], B1, pB[1]], [pA[0], A1, pA[1]]], n,
            [[t.u0, vv(aLo)], [t.u1, vv(bLo)], [t.u1, vv(B1)], [t.u0, vv(A1)]], [aoY(aLo), aoY(bLo), aoY(B1), aoY(A1)]);
        }
      }
    }
    // houses
    for (const hs of this.houses) {
      const { x0, z0, x1, z1, wallH, roof } = hs; const y0 = 0, y1 = wallH;
      const w = x1 - x0, d = z1 - z0;
      // south wall with door + windows
      for (let k = 0; k < w; k++) {
        const mid = Math.floor(w / 2);
        const tex = k === mid ? 'door' : (k === 1 || k === w - 2) ? 'plasterWindow' : 'plaster';
        grid([x0 + k, y0, z1], [1, 0, 0], [0, 1, 0], 1, wallH, [0, 0, 1], 'plaster', 0.7, 1, 0, tex);
      }
      grid([x1, y0, z0], [-1, 0, 0], [0, 1, 0], w, wallH, [0, 0, -1], 'plaster', 0.7, 1);
      grid([x1, y0, z1], [0, 0, -1], [0, 1, 0], d, wallH, [1, 0, 0], 'plaster', 0.7, 1, 0, 'plasterWindow');
      grid([x0, y0, z0], [0, 0, 1], [0, 1, 0], d, wallH, [-1, 0, 0], 'plaster', 0.7, 1, 0, 'plasterWindow');
      // gable roof along x, ridge at mid z
      const rh = d * 0.55, ov = 0.35, zm = (z0 + z1) / 2;
      const k = rh / (d / 2), run = d / 2 + ov, rise = rh + ov * k, slopeLen = Math.hypot(run, rise);
      const eave = y1 - ov * k;
      const ns = [0, run / slopeLen, rise / slopeLen];
      grid([x0 - ov, eave, z1 + ov], [1, 0, 0], [0, rise / slopeLen, -run / slopeLen], w + ov * 2, slopeLen, ns, roof, 0.85, 1.1);
      grid([x1 + ov, eave, z0 - ov], [-1, 0, 0], [0, rise / slopeLen, run / slopeLen], w + ov * 2, slopeLen, [0, ns[1], -ns[2]], roof, 0.85, 1.1);
      // gable triangles (as thin quads)
      const tp = T('plaster');
      for (const [gx, nx] of [[x0, -1], [x1, 1]]) {
        const pts = nx > 0 ? [[gx, y1, z1], [gx, y1, z0], [gx, y1 + rh, zm], [gx, y1 + rh, zm]] : [[gx, y1, z0], [gx, y1, z1], [gx, y1 + rh, zm], [gx, y1 + rh, zm]];
        quad(pts, [nx, 0, 0], [[tp.u0, tp.v1], [tp.u1, tp.v1], [(tp.u0 + tp.u1) / 2, tp.v0], [(tp.u0 + tp.u1) / 2, tp.v0]], [0.9, 0.9, 1, 1]);
      }
      // chimney
      if (roof === 'slate') {
        const cx = x0 + w * 0.75, cz = zm + 0.3;
        for (const [o, ua, n] of [[[cx, 0, cz + 0.6], [0.6, 0, 0], [0, 0, 1]], [[cx + 0.6, 0, cz + 0.6], [0, 0, -0.6], [1, 0, 0]], [[cx, 0, cz], [0, 0, 0.6], [-1, 0, 0]]]) grid([o[0], y1 + rh * 0.5, o[2]], ua, [0, 1, 0], 1, rh * 0.9, n, 'bricks');
        quad([[cx, y1 + rh * 1.4, cz + 0.6], [cx + 0.6, y1 + rh * 1.4, cz + 0.6], [cx + 0.6, y1 + rh * 1.4, cz], [cx, y1 + rh * 1.4, cz]], [0, 1, 0], uvFull(T('black')), [1, 1, 1, 1]);
        this.emitters.push({ kind: 'smoke', x: cx + 0.3, y: y1 + rh * 1.45, z: cz + 0.3, s: 0.8 });
      }
    }
    return { verts: new Float32Array(V), idx: new Uint32Array(I) };
  }
}
