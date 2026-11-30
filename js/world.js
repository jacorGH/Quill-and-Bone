// World: tile map generation, diorama mesh building, collision, decor, spawns.
import { rng, clamp } from './math.js';
import { tiles, tileVariant } from './art.js';

export const W = 64, H = 64;
const E0 = 36; // first column of the eastern region (Hornhill / Sky Terraces)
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
  logs: { top: 'logs', side: 'wood', lip: 'wood' },
  flagstone: { top: 'flagstone', side: 'cliff', lip: 'cliff' },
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
    this.boulder = new Uint8Array(n);
    this.lodges = [];
    this.rounds = [];
    this.falls = [];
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

    // base: camp grass
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) set(x, z, R() < 0.15 ? 'grass2' : 'grass', 0);
    // Ashwood
    for (let z = 22; z <= 39; z++) for (let x = 0; x < W; x++) set(x, z, R() < 0.12 ? 'ashgrass2' : R() < 0.08 ? 'ash' : 'ashgrass', 0);
    // Thunder Meadow (open green grass)
    for (let z = 23; z <= 35; z++) for (let x = 23; x <= 33; x++) if (Math.hypot((x - 28) / 5.8, (z - 29) / 6.6) < 1.02) set(x, z, R() < 0.25 ? 'grass2' : 'grass', 0);
    // Quill Den
    for (let z = 33; z <= 38; z++) for (let x = 2; x <= 9; x++) if (Math.hypot((x - 5.5) / 4, (z - 35.5) / 3) < 1) set(x, z, R() < 0.4 ? 'dirt' : 'ashgrass', 0);
    // cliff houses plateau
    for (let z = 0; z <= 21; z++) for (let x = 0; x < E0; x++) set(x, z, R() < 0.3 ? 'stone2' : 'stone', 2);
    // Ember Creek
    for (let z = 40; z <= 42; z++) for (let x = 0; x < W; x++) set(x, z, 'water', WATER_H);
    for (let z = 40; z <= 42; z++) for (let x = 17; x <= 19; x++) set(x, z, 'logs', 0);
    // camp paths + fire circle
    fill(17, 43, 19, 61, 'flagstone', 0);
    for (let z = 48; z <= 57; z++) for (let x = 13; x <= 24; x++) { const d = Math.hypot(x + 0.5 - 18.5, (z + 0.5 - 52.5) * 1.1); if (d < 4.2) set(x, z, d < 2.4 ? 'dirt' : 'flagstone', 0); }
    fill(20, 58, 25, 59, 'dirt', 0); fill(10, 47, 16, 47, 'dirt', 0); fill(10, 57, 16, 57, 'dirt', 0); fill(20, 47, 25, 47, 'dirt', 0);
    // forest path (winding) + trails to the den and the meadow
    for (let z = 22; z <= 39; z++) { const cx = Math.round(18 + Math.sin(z * 0.33) * 2.5); for (let x = cx - 1; x <= cx + 1; x++) set(x, z, 'dirt', 0); }
    for (let z = 22; z <= 24; z++) for (let x = 16; x <= 20; x++) set(x, z, 'dirt', 0);
    for (let z = 35; z <= 36; z++) for (let x = 8; x <= 16; x++) set(x, z, 'dirt', 0);
    for (let z = 29; z <= 30; z++) for (let x = 18; x <= 23; x++) set(x, z, 'dirt', 0);
    // Hollow camp
    for (let z = 24; z <= 32; z++) for (let x = 3; x <= 12; x++) if (Math.hypot((x - 7.5) / 5.2, (z - 28) / 4.6) < 1) set(x, z, R() < 0.5 ? 'ash' : 'dirt', 0);
    for (let z = 27; z <= 29; z++) for (let x = 12; x <= 17; x++) set(x, z, 'dirt', 0);
    // stairs up to the cliff houses
    for (let x = 17; x <= 19; x++) {
      set(x, 21, 'stairs', 1); this.drop[this.i(x, 21)] = 1;
      set(x, 20, 'stairs', 2); this.drop[this.i(x, 20)] = 1;
    }
    // ---- cliff houses structure (sandstone)
    for (let x = 0; x < E0; x++) { blk(x, 0, 2.2); if (x < 16 || x > 19) blk(x, 8, x < 7 || x > 28 ? 2.2 : 1.2); }
    for (let z = 0; z <= 7; z++) for (let x = 0; x < E0; x++) if (x < 7 || x > 28) blk(x, z, 2.2);
    for (let x = 16; x <= 19; x++) this.gate[this.i(x, 8)] = 1;
    for (let z = 9; z <= 21; z++) { blk(0, z, 2.0); blk(35, z, 2.0); }
    blk(15, 8, 2.2); blk(20, 8, 2.2);
    for (let z = 9; z <= 15; z++) blk(28, z, 2.0);
    for (let x = 28; x <= 35; x++) { blk(x, 9, 2.0); blk(x, 15, 2.0); }
    for (let z = 11; z <= 13; z++) { blk(28, z, 2.0, 'crack'); this.crack[this.i(28, z)] = 1; }
    fill(29, 10, 34, 14, 'stone2', 2);
    const pillars = [[5, 11, 2.4], [5, 17, 1.6], [11, 11, 2.6], [11, 17, 1.2], [24, 11, 2.2], [24, 17, 2.6], [14, 14, 0.7], [21, 14, 0.9], [9, 3, 2.4], [26, 3, 2.4], [9, 6, 1.6], [26, 6, 1.6]];
    for (const [x, z, h] of pillars) blk(x, z, h);
    for (let x = 2; x <= 6; x++) blk(x, 14, x === 4 ? 0.5 : 1.0);
    for (let x = 29; x <= 33; x++) if (x !== 31) blk(x, 18, 0.8 + (x % 2) * 0.5);

    // ================= EAST: Hornhill village, the Sky Terraces and the Storm Aerie
    for (let z = 0; z < H; z++) for (let x = E0; x < W; x++) {
      if (z >= 40 && z <= 42) continue;
      if (z >= 34) set(x, z, R() < 0.18 ? 'grass2' : 'grass', 0);
      else if (z >= 28) set(x, z, R() < 0.25 ? 'grass2' : 'grass', 1);
      else if (z >= 22) set(x, z, R() < 0.3 ? 'stone2' : 'grass', 2);
      else set(x, z, R() < 0.45 ? 'stone2' : 'stone', 3);
    }
    for (let z = 0; z <= 13; z++) for (let x = E0; x < W; x++) blk(x, z, 2.2 + ((x * 7 + z * 3) % 5) * 0.3, 'cliff');
    for (let z = 14; z <= 39; z++) for (const x of [W - 2, W - 1]) blk(x, z, z < 22 ? 2.6 : 2.2, 'cliff');
    const stairs = (x0, x1, z, h) => { for (let x = x0; x <= x1; x++) { set(x, z, 'stairs', h); this.drop[this.i(x, z)] = 1; } };
    stairs(44, 45, 34, 1); stairs(53, 54, 28, 2); stairs(46, 47, 22, 3);
    // cascading waterfall channel down the terraces into the creek
    for (let z = 14; z <= 39; z++) for (const x of [59, 60]) { const lv = z >= 34 ? 0 : z >= 28 ? 1 : z >= 22 ? 2 : 3; set(x, z, 'water', lv - 0.3); }
    this.falls = [{ x0: 59, x1: 61, z: 22, y0: 1.7, y1: 2.7 }, { x0: 59, x1: 61, z: 28, y0: 0.7, y1: 1.7 }, { x0: 59, x1: 61, z: 34, y0: -0.3, y1: 0.7 }];
    // paths
    fill(48, 40, 50, 42, 'logs', 0);
    fill(48, 43, 50, 61, 'dirt', 0); fill(24, 48, 47, 49, 'dirt', 0);
    for (let z = 48; z <= 57; z++) for (let x = 44; x <= 55; x++) { const d = Math.hypot(x + 0.5 - 49.5, (z + 0.5 - 52.5) * 1.1); if (d < 4) set(x, z, d < 2.3 ? 'dirt' : 'flagstone', 0); }
    fill(44, 35, 50, 36, 'dirt', 0); fill(48, 37, 50, 39, 'dirt', 0); fill(44, 35, 45, 36, 'dirt', 0);
    fill(44, 32, 46, 33, 'dirt', 1); fill(46, 30, 54, 31, 'dirt', 1); fill(53, 29, 54, 29, 'dirt', 1);
    fill(46, 23, 54, 24, 'dirt', 2); fill(53, 25, 54, 27, 'dirt', 2);
    // terrace boulders & ledges for cover
    for (const [x, z, h] of [[39, 31, 0.8], [52, 33, 0.6], [57, 24, 0.9], [41, 26, 0.7], [56, 30, 0.5], [40, 18, 1.2], [44, 15, 1.6], [55, 15, 1.4], [57, 20, 0.8]]) blk(x, z, h, 'cliff');

    // ---- lodges (hide cones) and the bonecarver's longhouse (3D meshes)
    const lodge = (cx, cz, R0, Ht) => {
      this.lodges.push({ cx, cz, R: R0, Ht });
      for (let z = Math.floor(cz - R0 - 1); z <= cz + R0 + 1; z++) for (let x = Math.floor(cx - R0 - 1); x <= cx + R0 + 1; x++) if (this.inb(x, z) && Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < R0 + 0.1) this.solid[this.i(x, z)] = 1;
    };
    lodge(8.5, 47.0, 1.9, 3.8); lodge(28.5, 46.2, 1.8, 3.6); lodge(8.0, 57.2, 1.8, 3.5); lodge(30.5, 55.0, 1.5, 3.1);
    const longhouse = (x0, z0, x1, z1, wallH) => { this.houses.push({ x0, z0, x1: x1 + 1, z1: z1 + 1, wallH }); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.solid[this.i(x, z)] = 1; };
    longhouse(22, 53, 27, 56, 1.3);
    // Hornhill roundhouses: wattle walls, thatch cones, horned crowns
    const round = (cx, cz, R0) => { this.rounds.push({ cx, cz, R: R0, wh: 1.5, rh: 2.0 }); for (let z = Math.floor(cz - R0 - 1); z <= cz + R0 + 1; z++) for (let x = Math.floor(cx - R0 - 1); x <= cx + R0 + 1; x++) if (this.inb(x, z) && Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < R0 + 0.15) this.solid[this.i(x, z)] = 1; };
    round(42.0, 46.8, 1.9); round(57.0, 46.6, 1.9); round(42.4, 58.2, 1.8); round(56.6, 58.2, 1.7);

    // ---- decor helpers
    const D = (frame, x, z, o = {}) => { const y = this.groundAt(x, z); this.decor.push({ frame, x, z, y: y + (o.dy || 0), s: o.s || 1, flip: !!o.flip, emissive: o.emissive || 0, mode: o.mode || 'cut', flat: !!o.flat, rot: o.rot || 0, tag: o.tag }); };
    const solidAt = (x, z) => { if (this.inb(x | 0, z | 0)) this.solid[this.i(x | 0, z | 0)] = 1; };
    const L = (x, y, z, c, rad, flick = 0.15) => this.lights.push({ x, y, z, r: c[0], g: c[1], b: c[2], rad, flick, seed: Math.random() * 10 });
    const torch = (x, z, solid = true) => { D('torch', x, z); const y = this.groundAt(x, z); L(x, y + 1.45, z + 0.05, [1.0, 0.6, 0.25], 4.5, 0.25); this.emitters.push({ kind: 'flame', x, y: y + 1.3, z: z + 0.05, s: 0.6 }); if (solid) solidAt(x, z); };
    const brazier = (x, z) => { D('brazier', x, z); const y = this.groundAt(x, z); L(x, y + 1.1, z, [1.0, 0.55, 0.22], 5.5, 0.25); this.emitters.push({ kind: 'flame', x, y: y + 0.95, z: z + 0.02, s: 1 }); solidAt(x, z); };
    const treeAt = (x, z, kind) => {
      const v = Math.floor(R() * 3);
      const f = kind === 'pine' ? 'tree_pine' + (v % 2) : kind === 'dead' ? 'tree_dead0' : kind === 'green' ? 'tree_green' + v : 'tree_ash' + v;
      D(f, x + 0.5 + (R() - 0.5) * 0.3, z + 0.6, { s: 0.95 + R() * 0.25, flip: R() < 0.5 });
      const dd = this.decor[this.decor.length - 1]; dd.tree = true; dd.tx = x; dd.tz = z;
      this.solid[this.i(x, z)] = 1;
    };
    for (const r0 of this.rounds) { D('horns', r0.cx, r0.cz - 0.05, { dy: r0.wh + r0.rh - 0.25, s: 1.2 }); this.emitters.push({ kind: 'smoke', x: r0.cx, y: r0.wh + r0.rh + 0.1, z: r0.cz, s: 0.7 }); }
    for (const L0 of this.lodges) { D('lodgePoles', L0.cx, L0.cz - 0.05, { dy: L0.Ht * 0.86, s: 1.1 }); this.emitters.push({ kind: 'smoke', x: L0.cx, y: L0.Ht + 0.2, z: L0.cz, s: 0.7 }); }
    // map edges
    for (let z = 22; z < H; z++) {
      for (const x of [0, 1, 34, 35, W - 2, W - 1]) {
        const i = this.i(x, z);
        if (this.surf[i] === 'water' || this.block[i] || this.solid[i] || this.surf[i] === 'dirt') continue;
        treeAt(x, z, z < 40 ? (R() < 0.3 ? 'pine' : 'ash') : (R() < 0.5 ? 'pine' : 'green'));
      }
      if (this.surf[this.i(0, z)] === 'water') { this.solid[this.i(0, z)] = 1; this.solid[this.i(W - 1, z)] = 1; }
    }
    for (let x = 0; x < W; x++) {
      this.solid[this.i(x, 63)] = 1; D('bush' + (R() < 0.25 ? 1 : 0), x + 0.5, 63.7, { s: 1.1 });
      this.solid[this.i(x, 62)] = 1; if (x > 1 && x < W - 2) D('stakes', x + 0.5, 62.5);
      if (x < 2 || x > W - 3) treeAt(x, 62, 'pine');
    }
    // Ashwood trees (meadow + den stay open, ringed by trees)
    const inMeadow = (x, z) => Math.hypot((x + 0.5 - 28) / 5.8, (z + 0.5 - 29) / 6.6) < 1.05;
    const inDen = (x, z) => Math.hypot((x + 0.5 - 5.5) / 4.2, (z + 0.5 - 35.5) / 3.2) < 1.05;
    const isFree = (x, z) => { const i = this.i(x, z); return this.surf[i] !== 'dirt' && this.surf[i] !== 'ash' && !this.solid[i] && this.drop[i] === 0; };
    for (let z = 23; z <= 39; z++) for (let x = 2; x <= 33; x++) {
      if (!isFree(x, z) || inMeadow(x, z) || inDen(x, z)) continue;
      const nearM = Math.hypot((x + 0.5 - 28) / 5.8, (z + 0.5 - 29) / 6.6) < 1.3;
      if (Math.abs(x - 18) < 3 && z < 25) continue;
      if (z >= 37 && R() < 0.5) continue;
      if (R() < (nearM ? 0.4 : 0.17)) treeAt(x, z, R() < 0.12 ? 'dead' : R() < 0.25 ? 'pine' : 'ash');
    }
    for (const [x, z] of [[3, 44], [2, 50], [3, 53], [12, 61], [33, 52], [33, 58], [33, 44], [22, 61], [14, 43], [23, 43], [31, 60]]) treeAt(x, z, R() < 0.4 ? 'pine' : 'green');
    for (let z = 22; z < H; z++) for (let x = 2; x < W - 2; x++) {
      const i = this.i(x, z), s = this.surf[i];
      if (this.solid[i] || this.block[i]) continue;
      if ((s.startsWith('grass') || s.startsWith('ashgrass')) && R() < (inMeadow(x, z) ? 0.55 : 0.3)) D(s.startsWith('ash') ? 'tuft1' : 'tuft0', x + R(), z + R(), { s: 0.9 + R() * 0.3 });
      if (s.startsWith('grass') && (z > 43 || inMeadow(x, z)) && R() < 0.07) D('flowers' + (R() < 0.5 ? 0 : 1), x + R(), z + R());
      if (s.startsWith('ashgrass') && R() < 0.025) D('bush' + (R() < 0.3 ? 1 : 0), x + 0.5, z + 0.6);
      if (R() < 0.012 && s !== 'flagstone' && s !== 'dirt') D('rock0', x + R(), z + R());
    }
    for (let z = 9; z <= 21; z++) for (let x = 1; x < W - 1; x++) {
      const i = this.i(x, z); if (this.block[i] || this.drop[i]) continue;
      if (this.surf[i] === 'stone2' && R() < 0.35) D('tuft1', x + R(), z + R());
      if (R() < 0.02) D('bones', x + R(), z + R());
    }
    // cliff houses dressing
    D('statue', 8.5, 19.6); solidAt(8, 19); D('statue', 27.5, 19.6, { flip: true }); solidAt(27, 19);
    brazier(16.5, 10.5); brazier(20.5, 10.5); brazier(8.5, 2.5); brazier(27.5, 2.5); brazier(8.5, 7.3); brazier(27.5, 7.3);
    torch(14.5, 9.4); torch(21.5, 9.4);
    D('banner', 13.6, 8.95); D('banner', 22.4, 8.95);
    D('pots', 3.5, 19.5); D('pots', 32.5, 20.5, { flip: true }); D('rock1', 30.5, 20.5); solidAt(30, 20); D('rock1', 3.5, 10.5); solidAt(3, 10); D('pots', 22.6, 12.4); D('basket', 9.6, 16.5);
    // Hollow camp
    D('hut', 5.0, 25.8); solidAt(4, 25); solidAt(5, 25); D('hut', 10.5, 25.6, { flip: true }); solidAt(10, 25);
    D('bones', 9, 30.5); D('bones', 4.3, 30.8); D('bones', 11.6, 31.2); D('bones', 3.4, 28.6);
    torch(12.5, 27.0); torch(12.5, 29.8);
    this.addCampfire(7.5, 29.3, false);
    // den + meadow
    D('rock1', 2.6, 34.4); solidAt(2, 34); D('tree_dead0', 9.2, 33.4); solidAt(9, 33);
    D('rock1', 24.0, 25.0); solidAt(24, 25); D('rock0', 32.4, 33.6);
    // the boulders sealing the old stair (Thunder Stomp breaks them)
    for (const x of [17, 18, 19]) { this.boulder[this.i(x, 22)] = 1; this.solid[this.i(x, 22)] = 1; D('boulder', x + 0.5 + (x - 18) * 0.05, 22.7, { s: 1.15 + (x % 2) * 0.12, flip: x === 19, tag: 'boulder' }); }
    // Ember Creek camp
    this.addCampfire(18.5, 52.6, true);
    D('spiritPole', 12.5, 44.9); solidAt(12, 44);
    this.lights.push({ x: 12.5, y: 1.4, z: 45.6, r: 1, g: 0.75, b: 0.45, rad: 3.0, flick: 0.1, seed: 1 });
    D('bench', 24.4, 58.9); solidAt(24, 58);
    D('dryingRack', 28.7, 58.3); solidAt(28, 58); solidAt(29, 58);
    D('woodpile', 21.4, 55.9); D('pots', 26.6, 58.8); D('basket', 29.6, 59.8);
    D('dryingRack', 4.6, 51.6); solidAt(4, 51); solidAt(5, 51); D('dryingRack', 31.5, 50.4, { flip: true }); solidAt(31, 50); solidAt(32, 50);
    D('canoe', 6.5, 43.5); D('canoe', 30.0, 43.6, { flip: true }); D('pots', 11.0, 48.6); D('basket', 10.2, 55.6); D('woodpile', 6.0, 59.6); D('pots', 26.8, 48.4);
    D('sign', 20.4, 44.2); D('sign', 15.4, 24.0);
    for (const [x, z, fl] of [[10.2, 49.8, 0], [26.3, 47.6, 1], [21.6, 57.4, 0], [28.9, 57.6, 1], [16.0, 61.2, 0], [21.0, 61.2, 1]]) { D('banner', x, z, { flip: !!fl }); solidAt(x, z); }
    for (const [x, z] of [[16.2, 44.6], [20.8, 44.6], [16.2, 49], [20.8, 56.4], [16.2, 60], [20.8, 60]]) torch(x, z, false);
    for (let x = 2; x <= 5; x++) D('stakes', x + 0.5, 53.6);
    for (let x = 30; x <= 33; x++) D('stakes', x + 0.5, 52.6);

    // ---- Hornhill & terrace dressing
    D('watchtower', 54.6, 44.8); solidAt(54, 44); solidAt(55, 44);
    D('stall', 53.5, 55.0); solidAt(52, 54); solidAt(53, 54); solidAt(54, 54);
    this.addCampfire(49.5, 52.6, true);
    this.addCampfire(39.5, 25.4, true);
    for (const [x, z, fl] of [[44.4, 48.8, 0], [54.6, 48.8, 1], [44.6, 56.2, 0], [54.4, 56.4, 1], [47.4, 43.6, 0], [51.6, 43.6, 1], [44.4, 21.6, 0], [49.6, 21.6, 1]]) { D('banner', x, z, { flip: !!fl }); solidAt(x, z); }
    for (const [x, z] of [[47.2, 46.5], [51.8, 46.5], [47.2, 59.5], [51.8, 59.5], [43.2, 36.6], [46.8, 33.4], [52.6, 27.2], [43.4, 21.4]]) torch(x, z);
    D('dryingRack', 38.6, 52.6); solidAt(38, 52); solidAt(39, 52); D('woodpile', 59.4, 52.6); D('pots', 45.6, 60.2); D('basket', 52.8, 60.0); D('pots', 60.0, 50.0); D('canoe', 54.5, 43.5);
    for (let x = 37; x <= 61; x += 2) if (x < 47 || x > 51) D('stakes', x + 0.5, 61.6);
    D('rock1', 38.5, 38.5); D('rock1', 61.0, 44.0); D('tree_pine0', 61.2, 47.6); solidAt(61, 47); D('tree_green1', 37.6, 61.0);
    D('bones', 50.5, 16.2); D('bones', 46.4, 17.2); D('bones', 53.6, 18.2); D('rock1', 50.5, 15.0, { s: 1.4 }); solidAt(50, 14);
    for (const f of this.falls) for (let x = f.x0; x < f.x1; x++) this.emitters.push({ kind: 'mist', x: x + 0.5, y: f.y0 + 0.2, z: f.z + 0.3, s: 1 });
    this.lights.push({ x: 50.5, y: 4.2, z: 16, r: 0.5, g: 0.8, b: 1, rad: 7, flick: 0.2, seed: 3 });

    // ---- interactables
    const I = (type, x, z, o = {}) => this.interact.push({ type, x, z, ...o });
    I('npc', 16.0, 50.6, { id: 'elder' });
    I('npc', 12.5, 46.6, { id: 'willow' });
    I('npc', 26.6, 59.7, { id: 'smith' });
    I('npc', 22.2, 50.6, { id: 'villager', wander: true });
    I('npc', 12.0, 59.0, { id: 'villager2', wander: true });
    I('forge', 24.4, 59.2);
    I('sign', 20.4, 44.4, { text: 'Carved in the post: North, the Ashwood. East of the trail, Thunder Meadow, where the old ox-spirit grazes. West, the Quill Den. “Take only what is given. Use every part. Give thanks.”' });
    I('sign', 15.4, 24.2, { text: 'The old stair to the Cliff Houses of the Old Ones. Since the ash began to fall, boulders have sealed it. Only something with the strength of a stampede could move them.' });
    I('cage', 7.5, 27.4);
    I('tome', 10.5, 28.2, { formula: 'hardball', kind: 'hide' });
    I('tome', 6.5, 12.6, { formula: 'frostLance', kind: 'wall' });
    I('chest', 31.5, 12.6, { id: 'alcove', loot: { amber: 3, rime: 2, water: 2 }, formula: 'sparkJolt' });
    I('chest', 3.6, 36.6, { id: 'den', loot: { herb: 2, water: 2, quill: 6 } });
    I('chest', 31.6, 24.6, { id: 'meadow', loot: { emberMoss: 2, ash: 2, amber: 1 } });
    I('crack', 28.5, 12.5);
    I('npc', 46.6, 51.0, { id: 'hunter' });
    I('npc', 53.5, 56.0, { id: 'trader' });
    I('npc', 51.4, 57.6, { id: 'kid', sprite: 'villager2', wander: true });
    I('sign', 47.6, 43.8, { text: 'Hornhill. Guests of the creek are welcome at our fire. North across the bridge: the Sky Terraces \u2014 mind the hawks. Arrows fly where knives cannot reach.' });
    I('sign', 45.6, 37.0, { text: 'The Sky Terraces climb to the Storm Aerie. The Eagle has screamed every night since the ash came. Stoneback shells crack under a heavy club.' });
    I('chest', 57.6, 15.6, { id: 'aerie', loot: { amber: 3, rime: 2, quill: 10, herb: 2 } });
    I('boulder', 18.5, 22.9);
    const nodes = [
      ['ash', 21.5, 52.0], ['ash', 9.0, 28.0], ['ash', 13.5, 33.0], ['ash', 21.6, 37.6],
      ['emberMoss', 21.5, 25.5], ['emberMoss', 14.5, 26.5], ['emberMoss', 11.5, 37.6], ['emberMoss', 26.0, 33.6],
      ['clay', 13.5, 43.4], ['clay', 24.5, 43.4], ['clay', 12.5, 38.7], ['clay', 29.5, 38.6],
      ['herb', 7.5, 52.5], ['herb', 31.6, 52.4], ['herb', 31.5, 32.5], ['herb', 13.6, 31.6], ['herb', 3.5, 16.5],
      ['amber', 24.6, 27.6], ['amber', 3.6, 33.8], ['amber', 32.5, 37.6],
      ['water', 10.5, 43.2], ['water', 26.5, 43.2], ['water', 15.5, 39.8], ['water', 21.5, 39.8],
      ['rime', 4.5, 12.5], ['rime', 13.5, 17.5], ['rime', 22.5, 16.5], ['rime', 31.5, 16.5], ['rime', 2.5, 20.5],
      ['quill', 7.4, 37.8], ['quill', 21.4, 34.6], ['quill', 13.0, 24.6], ['quill', 25.6, 36.6],
      ['amber', 40.5, 37.4], ['amber', 57.5, 31.6], ['herb', 38.6, 45.6], ['herb', 52.6, 37.6], ['herb', 43.5, 25.6], ['clay', 45.5, 43.3], ['clay', 52.5, 43.3],
      ['rime', 40.6, 15.6], ['rime', 56.4, 18.6], ['quill', 38.6, 32.6], ['water', 56.6, 39.6], ['emberMoss', 49.0, 27.0], ['ash', 55.6, 24.6],
    ];
    for (const [k, x, z] of nodes) I('node', x, z, { item: k });

    // ---- enemy spawns
    const S = (type, x, z) => this.spawns.push({ type, x, z });
    S('rat', 20.6, 37.0); S('rat', 15.2, 32.8); S('rat', 21.0, 26.5); S('rat', 13.2, 37.4);
    S('quillback', 12.6, 35.6); S('quillback', 21.0, 32.4); S('quillback', 14.6, 25.2); S('quillback', 23.4, 38.0);
    S('bonewalker', 6.5, 30.5); S('bonewalker', 9.5, 26.8); S('bonecaptain', 4.5, 27.8);
    S('quillking', 5.6, 35.4);
    S('thunderhide', 28.6, 28.6);
    S('wisp', 8.5, 15.5); S('wisp', 27.5, 13.5); S('wisp', 18.5, 15.5); S('wisp', 13.5, 11.5);
    S('bonewalker', 21.5, 18.5); S('bonewalker', 15.5, 12.5); S('bonewalker', 4.5, 17.0);
    S('cindermaw', 18.0, 3.5);
    S('stoneback', 41.5, 37.0); S('stoneback', 54.5, 37.0); S('stoneback', 49.0, 31.6); S('quillback', 38.6, 35.6);
    S('hawk', 42.5, 30.5); S('hawk', 55.5, 31.0); S('hawk', 44.5, 25.0); S('hawk', 57.0, 25.6); S('bonewalker', 50.5, 25.6);
    S('stormEagle', 49.5, 17.6);

    const res = [...this.interact, ...this.spawns];
    this.decor = this.decor.filter((d) => {
      if (!d.tree) return true;
      const hit = res.some((p) => Math.abs(p.x - (d.tx + 0.5)) < 1.6 && Math.abs(p.z - (d.tz + 0.5)) < 1.6);
      if (hit) this.solid[this.i(d.tx, d.tz)] = 0;
      return !hit;
    });
    const ash = { amb: [0.46, 0.4, 0.42], sun: [1.1, 0.78, 0.55], fog: [0.55, 0.42, 0.38] };
    this.zones = [
      { name: 'Hornhill', x0: 35.5, x1: 64, z0: 43, z1: 64, amb: [0.54, 0.5, 0.54], sun: [1.18, 0.9, 0.66], fog: [0.66, 0.56, 0.56], music: 'village' },
      { name: 'The Sky Terraces', x0: 35.5, x1: 64, z0: 21.5, z1: 43, amb: [0.5, 0.5, 0.58], sun: [1.12, 0.92, 0.76], fog: [0.6, 0.62, 0.72], music: 'wild' },
      { name: 'Storm Aerie', x0: 35.5, x1: 64, z0: 0, z1: 21.5, amb: [0.4, 0.46, 0.62], sun: [0.9, 0.9, 1.05], fog: [0.36, 0.46, 0.66], music: 'ruins' },
      { name: 'Quill Den', x0: 1, x1: 10.5, z0: 32.5, z1: 39.5, ...ash, music: 'wild' },
      { name: 'Thunder Meadow', x0: 22.5, x1: 35, z0: 22.5, z1: 35.8, amb: [0.5, 0.48, 0.5], sun: [1.15, 0.92, 0.66], fog: [0.6, 0.52, 0.48], music: 'wild' },
      { name: 'Ember Creek', z0: 43, z1: 64, amb: [0.52, 0.48, 0.55], sun: [1.15, 0.92, 0.7], fog: [0.62, 0.55, 0.58], music: 'village' },
      { name: 'The Ashwood', z0: 22, z1: 43, ...ash, music: 'wild' },
      { name: 'Cliff Houses of the Old Ones', z0: 8.5, z1: 22, amb: [0.4, 0.36, 0.42], sun: [0.95, 0.72, 0.6], fog: [0.36, 0.28, 0.3], music: 'ruins' },
      { name: 'Cinder Hollow', z0: -1, z1: 8.5, amb: [0.32, 0.24, 0.26], sun: [0.85, 0.5, 0.4], fog: [0.32, 0.16, 0.14], music: 'ruins' },
    ];
  }
  addCampfire(x, z, save) {
    const y = this.groundAt(x, z);
    this.decor.push({ frame: 'campfire', x, z, y, s: 1.15, flip: false, emissive: 0, mode: 'cut', flat: false, rot: 0 });
    this.lights.push({ x, y: y + 0.7, z: z + 0.1, r: 1, g: 0.55, b: 0.2, rad: 6, flick: 0.3, seed: x, k: 0.75 });
    this.emitters.push({ kind: 'campfire', x, y: y + 0.2, z: z + 0.05, s: 1 });
    this.solid[this.i(x | 0, z | 0)] = 1;
    if (save) this.interact.push({ type: 'campfire', x, z });
  }
  zoneAt(x, z) { return this.zones.find((zn) => z >= zn.z0 && z < zn.z1 && (zn.x0 === undefined || (x >= zn.x0 && x < zn.x1))) || this.zones.find((zn) => zn.name === 'Ember Creek'); }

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
  // can an entity of radius r stand at (x,z) coming from height curH?
  // Center decides the step (up to 0.45 up, or a drop of up to ~1 tile down); the
  // corners only block on walls/props or ground that rises above us. This keeps
  // ramp and ledge edges from trapping anyone.
  canStand(x, z, r, curH, fly = false, relaxed = false) {
    if (this.blocked(Math.floor(x), Math.floor(z))) return false;
    const gc = this.groundAt(x, z);
    if (!fly && (gc - curH > 0.45 || curH - gc > 1.05)) return false;
    if (relaxed) return true;
    const top = gc + 0.45;
    for (const [px, pz] of [[x - r, z - r], [x + r, z - r], [x - r, z + r], [x + r, z + r]]) {
      if (this.blocked(Math.floor(px), Math.floor(pz))) return false;
      if (!fly && this.groundAt(px, pz) > top) return false;
    }
    return true;
  }
  // nearest standable spot (used to pop anyone out of a bad position)
  findFree(x, z, r, h) {
    for (let rad = 0.25; rad < 3; rad += 0.25) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
      const g = this.groundAt(px, pz);
      if (Math.abs(g - h) < 1.1 && this.canStand(px, pz, r, g)) return [px, pz, g];
    }
    return null;
  }
  breakBoulder() {
    for (let i = 0; i < W * H; i++) if (this.boulder[i]) { this.boulder[i] = 0; this.solid[i] = 0; }
    this.decor = this.decor.filter((d) => d.tag !== 'boulder');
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
    // hide lodges: cones with a painted band and a door flap facing south
    for (const L of this.lodges) {
      const { cx, cz, R: R0, Ht } = L, N = 12, step = (Math.PI * 2) / N, y0 = this.groundAt(cx, cz);
      const rings = [0, 0.34, 0.6, 0.9];
      for (let k = 0; k < N; k++) {
        const a0 = Math.PI / 2 + (k - 0.5) * step, a1 = a0 + step, am = a0 + step / 2;
        const nl = Math.hypot(Ht, R0), n = [(Math.cos(am) * Ht) / nl, R0 / nl, (Math.sin(am) * Ht) / nl];
        for (let j = 0; j < 3; j++) {
          const f0 = rings[j], f1 = rings[j + 1], r0 = R0 * (1 - f0), r1 = R0 * (1 - f1);
          const P = (a, f, r) => [cx + Math.cos(a) * r, y0 + f * Ht, cz + Math.sin(a) * r];
          const t = T(j === 0 ? (k === 0 ? 'hideDoor' : tileVariant('hide', k, j)) : j === 1 ? 'hideBand' : tileVariant('hide', k, j + 3));
          const ao0 = j === 0 ? 0.72 : 0.92, ao1 = j === 2 ? 1.05 : 0.98;
          quad([P(a0, f0, r0), P(a1, f0, r0), P(a1, f1, r1), P(a0, f1, r1)], n, [[t.u0, t.v1], [t.u1, t.v1], [t.u1, t.v0], [t.u0, t.v0]], [ao0, ao0, ao1, ao1]);
        }
        // smoke flap
        const tb = T('bark'), Pa = (a) => [cx + Math.cos(a) * R0 * 0.1, y0 + 0.9 * Ht, cz + Math.sin(a) * R0 * 0.1];
        quad([Pa(a0), Pa(a1), [cx, y0 + Ht, cz], [cx, y0 + Ht, cz]], n, [[tb.u0, tb.v1], [tb.u1, tb.v1], [tb.u1, tb.v0], [tb.u0, tb.v0]], [0.8, 0.8, 0.8, 0.8]);
      }
    }
    // Hornhill roundhouses
    for (const rd of this.rounds) {
      const { cx, cz, R: R0, wh, rh } = rd, N = 14, step = (Math.PI * 2) / N, y0 = this.groundAt(cx, cz);
      for (let k = 0; k < N; k++) {
        const a0 = Math.PI / 2 + (k - 0.5) * step, a1 = a0 + step, am = a0 + step / 2, n = [Math.cos(am), 0, Math.sin(am)];
        const P = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
        const tw = T(k === 0 ? 'wattleDoor' : tileVariant('wattle', k, 1));
        quad([P(a0, R0, y0), P(a1, R0, y0), P(a1, R0, y0 + wh), P(a0, R0, y0 + wh)], n, [[tw.u0, tw.v1], [tw.u1, tw.v1], [tw.u1, tw.v1 - (tw.v1 - tw.v0) * Math.min(1, wh)], [tw.u0, tw.v1 - (tw.v1 - tw.v0) * Math.min(1, wh)]], [0.7, 0.7, 1, 1]);
        const RR = R0 + 0.45, nl = Math.hypot(rh, RR), rn = [(Math.cos(am) * rh) / nl, RR / nl, (Math.sin(am) * rh) / nl];
        for (const [f0, f1] of [[0, 0.5], [0.5, 1]]) {
          const t = T(tileVariant('thatch', k, f0 * 4));
          const r0 = RR * (1 - f0), r1 = RR * (1 - f1), ya = y0 + wh - 0.2 + rh * f0, yb = y0 + wh - 0.2 + rh * f1;
          quad([P(a0, r0, ya), P(a1, r0, ya), P(a1, r1, yb), P(a0, r1, yb)], rn, [[t.u0, t.v1], [t.u1, t.v1], [t.u1, t.v0], [t.u0, t.v0]], [0.8, 0.8, 1.05, 1.05]);
        }
      }
    }
    // waterfalls (procedurally shaded in the world shader, kind 2)
    for (const f of this.falls) { const t = T('water'); quad([[f.x0, f.y0, f.z + 0.03], [f.x1, f.y0, f.z + 0.03], [f.x1, f.y1 + 0.02, f.z + 0.03], [f.x0, f.y1 + 0.02, f.z + 0.03]], [0, 0, 1], [[t.u0, t.v1], [t.u1, t.v1], [t.u1, t.v0], [t.u0, t.v0]], [1, 1, 1, 1], 2); }
    // bark longhouse with a barrel roof
    for (const hs of this.houses) {
      const { x0, z0, x1, z1, wallH } = hs; const y0 = 0, y1 = wallH;
      const w = x1 - x0, d = z1 - z0, mid = Math.floor(w / 2);
      for (let k = 0; k < w; k++) grid([x0 + k, y0, z1], [1, 0, 0], [0, 1, 0], 1, wallH, [0, 0, 1], 'bark', 0.7, 1, 0, k === mid ? 'barkDoor' : 'bark');
      grid([x1, y0, z0], [-1, 0, 0], [0, 1, 0], w, wallH, [0, 0, -1], 'bark', 0.7, 1);
      grid([x1, y0, z1], [0, 0, -1], [0, 1, 0], d, wallH, [1, 0, 0], 'bark', 0.7, 1);
      grid([x0, y0, z0], [0, 0, 1], [0, 1, 0], d, wallH, [-1, 0, 0], 'bark', 0.7, 1);
      const zm = (z0 + z1) / 2, rr = d / 2 + 0.3, NS = 8, ov = 0.3;
      const pt = (th) => [zm + Math.cos(th) * rr, y1 - 0.15 + Math.sin(th) * rr * 0.85];
      for (let k = 0; k < NS; k++) {
        const t0 = (k / NS) * Math.PI, t1 = ((k + 1) / NS) * Math.PI, tm = (t0 + t1) / 2;
        const [za, ya] = pt(t0), [zb, yb] = pt(t1), sl = Math.hypot(zb - za, yb - ya);
        grid([x0 - ov, ya, za], [1, 0, 0], [0, (yb - ya) / sl, (zb - za) / sl], w + ov * 2, sl, [0, Math.sin(tm), Math.cos(tm)], 'barkRoof', 0.9, 1.05);
      }
      const tb = T('bark');
      for (const [gx, nx] of [[x0, -1], [x1, 1]]) for (let k = 0; k < NS; k++) {
        const [za, ya] = pt((k / NS) * Math.PI), [zb, yb] = pt(((k + 1) / NS) * Math.PI);
        quad([[gx, y1 - 0.15, zm], [gx, ya, Math.min(z1, Math.max(z0, za))], [gx, yb, Math.min(z1, Math.max(z0, zb))], [gx, y1 - 0.15, zm]], [nx, 0, 0], [[tb.u0, tb.v1], [tb.u1, tb.v1], [tb.u1, tb.v0], [tb.u0, tb.v0]], [0.85, 0.85, 0.9, 0.85]);
      }
      if (!this.meshBuilt) this.emitters.push({ kind: 'smoke', x: x0 + w * 0.5, y: y1 + rr * 0.85, z: zm, s: 0.9 });
    }
    this.meshBuilt = true;
    return { verts: new Float32Array(V), idx: new Uint32Array(I) };
  }
}
