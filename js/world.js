// World: one region map — tiles, diorama mesh, collision, decor, spawns.
// Regions are described in regions.js and built with the toolkit below.
import { rng, clamp } from './math.js';
import { tiles, tileVariant } from './art.js';

export const SURF = {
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
  lava: { top: 'lava', side: 'basalt', lip: 'basalt', water: true, lava: true },
  snow: { top: 'snow', side: 'iceCliff', lip: 'snowLip' },
  snow2: { top: 'snow2', side: 'iceCliff', lip: 'snowLip' },
  ice: { top: 'ice', side: 'iceCliff', lip: 'iceCliff' },
  mud: { top: 'mud', side: 'cliff', lip: 'cliff' },
  marsh: { top: 'marsh', side: 'cliff', lip: 'cliffLip' },
  basalt: { top: 'basalt', side: 'basalt', lip: 'basalt' },
  cinders: { top: 'cinders', side: 'basalt', lip: 'basalt' },
  planks: { top: 'planks', side: 'wood', lip: 'wood' },
  logs: { top: 'logs', side: 'wood', lip: 'wood' },
  flagstone: { top: 'flagstone', side: 'cliff', lip: 'cliff' },
  stairs: { top: 'stairs', side: 'bricks', lip: 'bricks' },
};
export const WATER_H = -0.35;
// custom surfaces from the asset studio (a new tile becomes a paintable ground type)
export function addSurface(name, o = {}) { SURF[name] = { top: name, side: o.side || 'cliff', lip: o.lip || o.side || 'cliffLip', water: !!o.water }; }

// ---- compact array encoding for baked regions: run-length [value, count, value, count, ...]
const rle = (arr) => { const out = []; let v = arr[0], n = 0; for (const x of arr) { if (x === v) n++; else { out.push(v, n); v = x; n = 1; } } out.push(v, n); return out; };
const unrle = (r, n, T) => { const a = T ? new T(n) : new Array(n); let k = 0; for (let i = 0; i < r.length; i += 2) for (let c = 0; c < r[i + 1]; c++) a[k++] = r[i]; return a; };
const round3 = (v) => Math.round(v * 1000) / 1000;
const GRIDS = { h: Float32Array, drop: Float32Array, block: Float32Array, solid: Uint8Array, gate: Uint8Array, crack: Uint8Array, boulder: Uint8Array, keep: Uint8Array };
const LISTS = ['doors', 'decor', 'lights', 'emitters', 'interact', 'spawns', 'exits', 'breakables', 'caches', 'ambushes', 'labels', 'lodges', 'rounds', 'falls', 'houses', 'rocksInWater'];

export class World {
  static MARGIN = 12;
  constructor(def) {
    this.def = def; this.id = def.id;
    const W = (this.W = def.W), H = (this.H = def.H), n = W * H;
    this.surf = new Array(n).fill('grass'); this.rocksInWater = [];
    this.h = new Float32Array(n);
    this.drop = new Float32Array(n);   // ramp: height drop toward south edge
    this.block = new Float32Array(n);  // wall/pillar height above ground
    this.blockTex = new Array(n).fill(null);
    this.solid = new Uint8Array(n);    // props / houses
    this.gate = new Uint8Array(n);     // arena gate tiles (closed during the boss fight)
    this.crack = new Uint8Array(n);
    this.boulder = new Uint8Array(n);
    this.keep = new Uint8Array(n);     // no trees here (paths, clearings)
    this.dyn = new Uint8Array(n);      // ambush barriers
    this.lodges = []; this.rounds = []; this.falls = []; this.houses = []; this.doors = [];
    this.gateClosed = false;
    this.decor = []; this.lights = []; this.emitters = []; this.interact = []; this.spawns = [];
    this.exits = []; this.entries = {}; this.breakables = []; this.caches = []; this.ambushes = []; this.arena = null; this.labels = [];
    this.env = def.env; this.music = def.music; this.name = def.name;
    if (def.baked) this.load(def.baked); else this.generate();
  }
  // ---- baked regions (map editor format, v1)
  serialize() {
    const g = {};
    for (const k of Object.keys(GRIDS)) g[k] = rle(Array.from(this[k], round3));
    g.surf = rle(this.surf); g.blockTex = rle(this.blockTex.map((v) => v || 0));
    const o = { v: 1, id: this.id, name: this.name, W: this.W, H: this.H, seed: this.def.seed || 1337, tier: this.def.tier || 0, music: this.music, env: this.env, wild: this.def.wild, marginTrees: this.def.marginTrees, grid: g, entries: this.entries, arena: this.arena };
    for (const k of LISTS) o[k] = JSON.parse(JSON.stringify(this[k].filter((d) => !d.margin)));
    return o;
  }
  load(b) {
    const n = this.W * this.H, g = b.grid;
    for (const [k, T] of Object.entries(GRIDS)) if (g[k]) this[k] = unrle(g[k], n, T);
    if (g.surf) this.surf = unrle(g.surf, n);
    if (g.blockTex) this.blockTex = unrle(g.blockTex, n).map((v) => v || null);
    for (const k of LISTS) this[k] = JSON.parse(JSON.stringify(b[k] || []));
    this.entries = { ...(b.entries || {}) }; this.arena = b.arena || null;
    if (!Object.keys(this.entries).length) this.entries.start = { x: this.W / 2, z: this.H / 2 };
    this.dressMargin(rng(b.seed || 1337));
  }
  i(x, z) { return z * this.W + x; }
  inb(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.H; }
  top(x, z) { if (!this.inb(x, z)) return 9; const i = this.i(x, z); return this.h[i] + this.block[i]; }

  generate() {
    const W = this.W, H = this.H, R = rng(this.def.seed || 1337), w = this;
    const t = { R, W, H, w };
    t.set = (x, z, s, h) => { if (!w.inb(x, z)) return; const i = w.i(x, z); w.surf[i] = s; if (h !== undefined) w.h[i] = h; };
    t.fill = (x0, z0, x1, z1, s, h) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) t.set(x, z, s, h); };
    t.height = (x0, z0, x1, z1, h) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (w.inb(x, z)) w.h[w.i(x, z)] = h; };
    t.blk = (x, z, hgt, tex = 'bricks') => { if (!w.inb(x, z)) return; const i = w.i(x, z); w.block[i] = hgt; w.blockTex[i] = tex; };
    t.keep = (x, z) => { if (w.inb(x, z)) w.keep[w.i(x, z)] = 1; };
    t.D = (frame, x, z, o = {}) => { const y = w.groundAt(x, z); w.decor.push({ frame, x, z, y: y + (o.dy || 0), s: o.s || 1, flip: !!o.flip, tag: o.tag }); return w.decor[w.decor.length - 1]; };
    t.solidAt = (x, z) => { if (w.inb(x | 0, z | 0)) w.solid[w.i(x | 0, z | 0)] = 1; };
    t.L = (x, y, z, c, rad, flick = 0.15, k = 1) => w.lights.push({ x, y, z, r: c[0], g: c[1], b: c[2], rad, flick, seed: R() * 10, k });
    t.torch = (x, z, solid = true) => { t.D('torch', x, z); const y = w.groundAt(x, z); t.L(x, y + 1.45, z + 0.05, [1.0, 0.6, 0.25], 4.5, 0.25); w.emitters.push({ kind: 'flame', x, y: y + 1.3, z: z + 0.05, s: 0.6 }); if (solid) t.solidAt(x, z); };
    t.brazier = (x, z) => { t.D('brazier', x, z); const y = w.groundAt(x, z); t.L(x, y + 1.1, z, [1.0, 0.55, 0.22], 5.5, 0.25); w.emitters.push({ kind: 'flame', x, y: y + 0.95, z: z + 0.02, s: 1 }); t.solidAt(x, z); };
    t.treeAt = (x, z, kind) => {
      const v = Math.floor(R() * 3);
      const f = kind === 'pine' ? 'tree_pine' + (v % 2) : kind === 'snow' ? 'tree_snow' + (v % 2) : kind === 'snowdead' ? 'tree_snowdead' : kind === 'dead' ? 'tree_dead0' : kind === 'green' ? 'tree_green' + v : 'tree_ash' + v;
      const d = t.D(f, x + 0.5 + (R() - 0.5) * 0.3, z + 0.6, { s: 0.95 + R() * 0.25, flip: R() < 0.5 });
      d.tree = true; d.tx = x; d.tz = z; w.solid[w.i(x, z)] = 1;
    };
    const free = (x, z) => { if (!w.inb(x, z)) return false; const i = w.i(x, z); return !w.keep[i] && !w.solid[i] && !w.block[i] && !w.drop[i] && !SURF[w.surf[i]]?.water && !['dirt', 'flagstone', 'logs', 'stairs', 'cobble'].includes(w.surf[i]); };
    t.forest = (x0, z0, x1, z1, dens, kinds = ['ash', 'ash', 'pine', 'dead']) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (free(x, z) && R() < dens) t.treeAt(x, z, kinds[Math.floor(R() * kinds.length)]); };
    t.edgeTrees = (thick = 2, kinds) => { for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if ((x < thick || z < thick || x >= W - thick || z >= H - thick) && free(x, z)) t.treeAt(x, z, kinds[Math.floor(R() * kinds.length)]); };
    t.path = (pts, wd = 3, s = 'dirt') => {
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) * 3);
        for (let j = 0; j <= n; j++) {
          const px = ax + ((bx - ax) * j) / n, pz = az + ((bz - az) * j) / n;
          for (let dz = -wd; dz <= wd; dz++) for (let dx = -wd; dx <= wd; dx++) {
            const x = Math.floor(px + dx * 0.5), z = Math.floor(pz + dz * 0.5);
            if (!w.inb(x, z) || Math.hypot(x + 0.5 - px, z + 0.5 - pz) > wd / 2 + 0.2) continue;
            const i = w.i(x, z); if (w.surf[i] === 'water' || w.drop[i] || w.surf[i] === 'logs') continue;
            if (s) w.surf[i] = s; w.keep[i] = 1;
          }
        }
      }
    };
    t.clear = (cx, cz, rx, rz, s, h) => { for (let z = Math.floor(cz - rz - 1); z <= cz + rz + 1; z++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) if (w.inb(x, z) && Math.hypot((x + 0.5 - cx) / rx, (z + 0.5 - cz) / rz) < 1) { if (s) t.set(x, z, typeof s === 'function' ? s(x, z) : s, h); t.keep(x, z); } };
    t.stairs = (x0, x1, z, h) => { for (let x = x0; x <= x1; x++) { t.set(x, z, 'stairs', h); w.drop[w.i(x, z)] = 1; t.keep(x, z); } };
    t.lodge = (cx, cz, R0, Ht) => { w.lodges.push({ cx, cz, R: R0, Ht }); t.footprint(cx, cz, R0); t.D('lodgePoles', cx, cz - 0.05, { dy: Ht * 0.86, s: 1.1 }); w.emitters.push({ kind: 'smoke', x: cx, y: w.groundAt(cx, cz) + Ht + 0.2, z: cz, s: 0.7 }); };
    t.round = (cx, cz, R0) => { w.rounds.push({ cx, cz, R: R0, wh: 1.5, rh: 2.0 }); t.footprint(cx, cz, R0); t.D('horns', cx, cz - 0.05, { dy: 3.25, s: 1.2 }); w.emitters.push({ kind: 'smoke', x: cx, y: w.groundAt(cx, cz) + 3.6, z: cz, s: 0.7 }); };
    t.footprint = (cx, cz, R0) => { for (let z = Math.floor(cz - R0 - 1); z <= cz + R0 + 1; z++) for (let x = Math.floor(cx - R0 - 1); x <= cx + R0 + 1; x++) if (w.inb(x, z) && Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < R0 + 0.12) w.solid[w.i(x, z)] = 1; };
    t.longhouse = (x0, z0, x1, z1, wallH) => { w.houses.push({ x0, z0, x1: x1 + 1, z1: z1 + 1, wallH }); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) w.solid[w.i(x, z)] = 1; };
    t.campfire = (x, z, save, id) => { w.addCampfire(x, z, save, id); t.clear(x, z, 1.6, 1.6); };
    t.I = (type, x, z, o = {}) => { w.interact.push({ type, x, z, ...o }); t.keep(x | 0, z | 0); };
    t.node = (item, x, z) => t.I('node', x, z, { item });
    t.S = (type, x, z, o = {}) => w.spawns.push({ type, x, z, ...o });
    t.exit = (x0, z0, x1, z1, to, at) => { w.exits.push({ x0, z0, x1, z1, to, at }); for (let z = Math.floor(z0) - 2; z <= z1 + 2; z++) for (let x = Math.floor(x0) - 2; x <= x1 + 2; x++) t.keep(x, z); };
    t.entry = (name, x, z) => { w.entries[name] = { x, z }; };
    t.pot = (x, z) => { w.breakables.push({ kind: 'pot', x, z }); t.keep(x | 0, z | 0); };
    t.tall = (x, z) => w.breakables.push({ kind: 'grass', x, z });
    t.cache = (id, x, z, loot) => { w.caches.push({ id, x, z, loot }); t.keep(x | 0, z | 0); };
    t.ambush = (a) => w.ambushes.push(a);
    t.label = (name, x0, z0, x1, z1) => w.labels.push({ name, x0, z0, x1, z1 });
    t.door = (id, cells, hgt, tex, floor) => { w.doors.push({ id, cells, floor }); for (const [x, z] of cells) { t.blk(x, z, hgt, tex); t.keep(x, z); } };
    t.dress = (o = {}) => {
      // water's edge: reeds on the bank, lily pads on calm water, the odd rock in the current
      const isW = (x, z) => w.inb(x, z) && w.surf[w.i(x, z)] === 'water' && !w.block[w.i(x, z)];
      for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
        const i = w.i(x, z);
        if (isW(x, z)) {
          let n = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) n += isW(x + dx, z + dz) ? 1 : 0;
          const wy = w.h[i] + 0.02;
          if (n >= 3 && R() < (o.lilies ?? 0.09)) w.decor.push({ frame: 'lily' + (R() < 0.25 ? 1 : 0), x: x + 0.2 + R() * 0.6, z: z + 0.3 + R() * 0.5, y: wy, s: 0.8 + R() * 0.3, flip: R() < 0.5, flat: true });
          else if (n >= 2 && R() < 0.035) { w.decor.push({ frame: 'rock' + (R() < 0.5 ? 0 : 1), x: x + 0.5, z: z + 0.55, y: wy - 0.15, s: 0.8 + R() * 0.4, flip: R() < 0.5 }); w.rocksInWater.push({ x: x + 0.5, z: z + 0.55, y: wy }); }
          continue;
        }
        if (w.solid[i] || w.block[i] || w.keep[i] || ['dirt', 'flagstone', 'logs', 'stairs', 'planks', 'cobble'].includes(w.surf[i])) continue;
        let shore = false; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isW(x + dx, z + dz)) shore = true;
        if (shore && R() < (o.reeds ?? 0.3)) t.D('reeds' + (R() < 0.5 ? 0 : 1), x + 0.2 + R() * 0.6, z + 0.4 + R() * 0.4, { s: 0.85 + R() * 0.3, flip: R() < 0.5 });
      }
      for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
        const i = w.i(x, z), s = w.surf[i];
        if (w.solid[i] || w.block[i]) continue;
        if ((s.startsWith('grass') || s.startsWith('ashgrass')) && R() < (o.tufts ?? 0.3)) t.D(s.startsWith('ash') ? 'tuft1' : 'tuft0', x + R(), z + R(), { s: 0.9 + R() * 0.3 });
        if (s.startsWith('grass') && R() < (o.flowers ?? 0.04)) t.D('flowers' + (R() < 0.5 ? 0 : 1), x + R(), z + R());
        if ((s === 'stone2' || s === 'stone') && R() < (o.stoneTufts ?? 0.2)) t.D('tuft1', x + R(), z + R());
        if (s.startsWith('ashgrass') && R() < 0.02) t.D('bush' + (R() < 0.3 ? 1 : 0), x + 0.5, z + 0.6);
        if (R() < 0.01 && !['flagstone', 'dirt', 'logs', 'stairs'].includes(s)) t.D('rock0', x + R(), z + R());
      }
    };
    this.def.build(t);
    // trees never stand on anything interactive or on a spawn
    const res = [...this.interact, ...this.spawns, ...this.caches, ...Object.values(this.entries)];
    const wide = [...this.interact.filter((i) => i.type === 'campfire').map((c) => ({ x: c.x, z: c.z + 1.8 })), ...Object.values(this.entries)];
    this.decor = this.decor.filter((d) => {
      if (!d.tree) return true;
      const tx = d.tx + 0.5, tz = d.tz + 0.5;
      const hit = res.some((p) => Math.abs(p.x - tx) < 1.4 && Math.abs(p.z - tz) < 1.4) ||
        wide.some((p) => Math.abs(p.x - tx) < 2.2 && tz - p.z > -1.6 && tz - p.z < 3.6); // keep camps & arrival points clear, especially in front of them
      if (hit) this.solid[this.i(d.tx, d.tz)] = 0;
      return !hit;
    });
    this.dressMargin(R);
  }
  dressMargin(R) {
    const M = World.MARGIN, W = this.W, H = this.H, kinds = this.def.marginTrees || ['ash', 'ash', 'pine', 'green'];
    const roadNear = (x, z, r) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const e = this.edge(x + dx, z + dz); if (e.road || e.water) return true; } return false; };
    for (let z = -M; z < H + M; z++) for (let x = -M; x < W + M; x++) {
      if (this.inb(x, z)) continue;
      const e = this.edge(x, z); if (e.road || e.water) continue;
      const south = z >= H; // keep the near (camera-side) edge low so it never hides the hero
      let dens = e.d <= 1 ? 0.35 : 0.6;
      if (roadNear(x, z, 1)) dens = 0.06; else if (roadNear(x, z, 2)) dens *= 0.5;
      if (south && e.d < 4) dens = 0;
      const y = e.h, r = R();
      if (r < dens) {
        const k = kinds[Math.floor(R() * kinds.length)], v = Math.floor(R() * 3);
        const f = k === 'pine' ? 'tree_pine' + (v % 2) : k === 'snow' ? 'tree_snow' + (v % 2) : k === 'snowdead' ? 'tree_snowdead' : k === 'dead' ? 'tree_dead0' : k === 'green' ? 'tree_green' + v : 'tree_ash' + v;
        this.decor.push({ frame: f, x: x + 0.5 + (R() - 0.5) * 0.4, z: z + 0.6, y, s: 0.95 + R() * 0.3, flip: R() < 0.5, margin: true });
      } else if (r < dens + 0.12) this.decor.push({ frame: R() < 0.7 ? 'bush' + (R() < 0.5 ? 0 : 1) : 'rock' + (R() < 0.5 ? 0 : 1), x: x + 0.5, z: z + 0.6, y, s: 0.9 + R() * 0.3, flip: R() < 0.5, margin: true });
    }
  }
  addCampfire(x, z, save, id) {
    const y = this.groundAt(x, z);
    this.decor.push({ frame: 'campfire', x, z, y, s: 1.15, flip: false, emissive: 0, mode: 'cut', flat: false, rot: 0 });
    this.lights.push({ x, y: y + 0.7, z: z + 0.1, r: 1, g: 0.55, b: 0.2, rad: 6, flick: 0.3, seed: x, k: 0.75 });
    this.emitters.push({ kind: 'campfire', x, y: y + 0.2, z: z + 0.05, s: 1 });
    this.solid[this.i(x | 0, z | 0)] = 1;
    if (save) this.interact.push({ type: 'campfire', x, z, id: id || this.id });
  }
  zoneAt(x, z) {
    const lb = this.labels.find((l) => x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1);
    return { name: lb ? lb.name : this.name, amb: this.env.amb, sun: this.env.sun, fog: this.env.fog, music: this.music };
  }

  // land beyond the playable edge: the edge row carries on outward (roads and rivers keep going),
  // and wild ground rises into wooded hills so the region never ends in empty sky
  edge(x, z) {
    const W = this.W, H = this.H, cx = clamp(x, 0, W - 1), cz = clamp(z, 0, H - 1), i = this.i(cx, cz);
    const d = Math.max(cx - x, x - cx, cz - z, z - cz);
    let s = this.surf[i];
    const water = !!SURF[s]?.water, road = !water && ['dirt', 'cobble', 'flagstone', 'logs', 'planks', 'stairs', 'stone', 'stone2'].includes(s);
    let h = this.h[i] - this.drop[i] * 0.5 + (this.block[i] > 0 && !road ? Math.min(this.block[i], 2) : 0);
    if (road) s = 'dirt';
    else if (!water && !SURF[s]) s = 'grass';
    else if (!water && this.block[i] > 0) s = this.def.wild || 'grass';
    // gentle terraces climbing away from the edge (not on roads or rivers)
    const n = ((x * 928371 + z * 1237) >>> 0) % 5;
    if (!road && !water) h += (d >= 5 + (n % 2) ? 1 : 0) + (d >= 9 + (n % 3) ? 1 : 0);
    return { h, s, road, water, d };
  }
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
    return this.block[i] > 0 || this.solid[i] > 0 || this.dyn[i] > 0 || SURF[this.surf[i]]?.water || (this.gate[i] && this.gateClosed);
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
  // sealed doors (barrow door, the Old Ones' door): solid wall tiles until opened by a flag
  openDoor(id) {
    for (const d of this.doors) if (d.id === id) for (const [x, z] of d.cells) { const i = this.i(x, z); this.block[i] = 0; this.blockTex[i] = null; this.surf[i] = d.floor || 'stone2'; this.solid[i] = 0; }
    this.decor = this.decor.filter((d) => d.door !== id);
  }
  breakBoulder() {
    for (let i = 0; i < this.W * this.H; i++) if (this.boulder[i]) { this.boulder[i] = 0; this.solid[i] = 0; }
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
    const W = this.W, H = this.H;
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = this.i(x, z); if (this.crack[i]) { this.block[i] = 0; this.crack[i] = 0; this.surf[i] = 'stone2'; } }
  }

  // ------------------------------------------------------------ mesh
  buildMesh() {
    const W = this.W, H = this.H;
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
        quad([[x, y1, z + 1], [x + 1, y1, z + 1], [x + 1, y1, z], [x, y1, z]], [0, 1, 0], uvFull(T(tileVariant({ basalt: 'basalt', iceCliff: 'snow', barrowStone: 'barrowStone', sealDoor: 'barrowStone' }[tex] || 'bricksTop', x, z))), [1, 1, 1, 1]);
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
      const kind = s.lava ? 3 : s.water ? 1 : 0;
      let uv = uvFull(tex);
      const wsh = (cx, cz) => { for (const [ax, az] of [[cx - 1, cz - 1], [cx, cz - 1], [cx - 1, cz], [cx, cz]]) { const e = this.inb(ax, az) ? this.surf[this.i(ax, az)] === this.surf[i] && !this.block[this.i(ax, az)] : this.edge(ax, az).s === this.surf[i]; if (!e) return 2; } return 1; };
      quad([[x, hs, z + 1], [x + 1, hs, z + 1], [x + 1, hn, z], [x, hn, z]], this.drop[i] ? [0, 0.7, -0.7] : [0, 1, 0], uv, kind ? [wsh(x, z + 1), wsh(x + 1, z + 1), wsh(x + 1, z), wsh(x, z)] : [ao(x, z + 1), ao(x + 1, z + 1), ao(x + 1, z), ao(x, z)], kind);
      // side faces toward lower neighbors
      const sides = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      for (const [dx, dz] of sides) {
        const nx = x + dx, nz = z + dz;
        let nTopA, nTopB; // neighbor heights along shared edge (two ends)
        let myA, myB;
        if (!this.inb(nx, nz)) { nTopA = nTopB = Math.min(this.edge(nx, nz).h, this.h[i] - this.drop[i]); }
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
    // ---- margin ring outside the playable area
    const M = World.MARGIN;
    const innerTop = (x, z, dx, dz) => { const i = this.i(x, z); return this.h[i] + this.block[i] - (dz === -1 ? this.drop[i] : dz === 1 ? 0 : this.drop[i] * 0.5); };
    for (let z = -M; z < H + M; z++) for (let x = -M; x < W + M; x++) {
      if (this.inb(x, z)) continue;
      const e = this.edge(x, z), s = SURF[e.s] || SURF.grass, y = e.h;
      const fog = e.d > M - 3 ? 0.8 : 1;
      const msh = (cx, cz) => { for (const [ax, az] of [[cx - 1, cz - 1], [cx, cz - 1], [cx - 1, cz], [cx, cz]]) { if ((this.inb(ax, az) ? this.surf[this.i(ax, az)] : this.edge(ax, az).s) !== e.s) return 2; } return 1; };
      quad([[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], [x, y, z]], [0, 1, 0], uvFull(T(tileVariant(s.top, x, z))), s.water ? [msh(x, z + 1), msh(x + 1, z + 1), msh(x + 1, z), msh(x, z)] : [fog, fog, fog, fog], s.lava ? 3 : s.water ? 1 : 0);
      for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + dx, nz = z + dz;
        if (nx < -M || nz < -M || nx >= W + M || nz >= H + M) continue;
        const ny = this.inb(nx, nz) ? innerTop(nx, nz, dx, dz) : this.edge(nx, nz).h;
        if (ny >= y - 0.01) continue;
        let pA, pB, n;
        if (dz === 1) { pA = [x, z + 1]; pB = [x + 1, z + 1]; n = [0, 0, 1]; }
        else if (dz === -1) { pA = [x + 1, z]; pB = [x, z]; n = [0, 0, -1]; }
        else if (dx === 1) { pA = [x + 1, z + 1]; pB = [x + 1, z]; n = [1, 0, 0]; }
        else { pA = [x, z]; pB = [x, z + 1]; n = [-1, 0, 0]; }
        for (let k = Math.floor(ny + 1e-3); k < y - 1e-3; k++) {
          const lo = Math.max(k, ny), hi = Math.min(k + 1, y), t = T(tileVariant(hi >= y - 1e-3 ? s.lip : s.side, x + k, z));
          const vv = (yy) => t.v0 + (t.v1 - t.v0) * (1 - (yy - k));
          const a0 = 0.55 + 0.45 * clamp((lo - ny) / 1.2, 0, 1), a1 = 0.55 + 0.45 * clamp((hi - ny) / 1.2, 0, 1);
          quad([[pA[0], lo, pA[1]], [pB[0], lo, pB[1]], [pB[0], hi, pB[1]], [pA[0], hi, pA[1]]], n, [[t.u0, vv(lo)], [t.u1, vv(lo)], [t.u1, vv(hi)], [t.u0, vv(hi)]], [a0, a0, a1, a1]);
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
