// All game art is painted procedurally at boot into two atlases (tiles + sprites)
// and a set of DOM icons. Swap any painter for hand-made pixel art later; names are stable.
import { Buf, Atlas, shade, mix, col } from './pixel.js';
import { rng } from './math.js';

const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
const OUT = '#1b1422';

// ---------------------------------------------------------------- TILES
export const TILE_SIZE = 16;
// ---- overrides from the asset studio: { sprites: {name: {w,h,d}}, tiles: {name: {w,h,d}}, anims: {prefix: {fps}} }
// a sprite or tile with an existing name replaces the painted one; a new name is added to the atlas
const OVR = { sprites: {}, tiles: {}, anims: {} };
export function setArtOverrides(o = {}) { OVR.sprites = o.sprites || {}; OVR.tiles = o.tiles || {}; OVR.anims = o.anims || {}; }
export const builtinTileNames = () => Object.keys(T);
// how many frames an animation has (name0, name1, ...) and its speed, so new frames just work in game
const animCache = {};
export function animInfo(prefix, fps) {
  let a = animCache[prefix];
  if (!a) { let n = 0; while (frames[prefix + n]) n++; a = animCache[prefix] = { n: Math.max(1, n), fps: OVR.anims[prefix]?.fps || fps }; }
  return a;
}
export const tiles = {}; // name -> uv rect
let tileAtlas;

function noiseFill(b, r, pal, weights) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let v = r(); let i = 0;
    if (weights) { let acc = 0; for (i = 0; i < weights.length; i++) { acc += weights[i]; if (v < acc) break; } i = Math.min(i, pal.length - 1); }
    else i = Math.floor(v * pal.length);
    b.set(x, y, pal[i]);
  }
}
function grass(b, r, pal, flowers = 0) {
  noiseFill(b, r, pal, [0.45, 0.3, 0.17, 0.08]);
  for (let k = 0; k < 7; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 15); b.set(x, y, shade(pal[0], 1.25)); b.set(x, y + 1, pal[1]); }
  for (let k = 0; k < 4; k++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); b.set(x, y, shade(pal[2], 0.8)); }
  for (let k = 0; k < flowers; k++) { const x = 1 + Math.floor(r() * 14), y = 1 + Math.floor(r() * 14); const c = pick(r, ['#f2e6c9', '#e8b04a', '#d97a7a', '#b9a3e3']); b.set(x, y, c); }
}
const T = {
  grass: (b, r) => grass(b, r, ['#5a8a3e', '#4f7d37', '#679a48', '#3f6a2f']),
  grass2: (b, r) => grass(b, r, ['#5a8a3e', '#4f7d37', '#679a48', '#3f6a2f'], 3),
  ashgrass: (b, r) => grass(b, r, ['#6d7b3c', '#7c8744', '#5d6a34', '#8a7a3e']),
  ashgrass2: (b, r) => { grass(b, r, ['#6d7b3c', '#7c8744', '#5d6a34', '#8a7a3e'], 0); for (let k = 0; k < 4; k++) b.set(r() * 16, r() * 16, pick(r, ['#c4612e', '#d9a441', '#a84a2a'])); },
  dirt: (b, r) => { noiseFill(b, r, ['#8a6a48', '#7d5f40', '#94744f', '#6e5238'], [0.4, 0.3, 0.2, 0.1]); for (let k = 0; k < 5; k++) { const x = r() * 15, y = r() * 15; b.set(x, y, '#a68a66'); b.set(x + 1, y + 1, '#5a4330'); } },
  cobble: (b, r) => {
    b.rect(0, 0, 16, 16, '#4a4038');
    const stones = [[0, 0, 7, 5], [8, 0, 8, 4], [0, 6, 5, 5], [6, 5, 6, 6], [13, 5, 3, 6], [0, 12, 8, 4], [9, 12, 7, 4]];
    for (const [x, y, w, h] of stones) { const c = pick(r, ['#9a8f80', '#a69b8a', '#8c8172', '#b0a492']); b.brect(x, y, w - 1, h - 1, c, 1.15, 0.78); }
  },
  stone: (b, r) => {
    b.rect(0, 0, 16, 16, '#7a5c42');
    const slabs = [[0, 0, 8, 8], [8, 0, 8, 8], [0, 8, 8, 8], [8, 8, 8, 8]];
    for (const [x, y, w, h] of slabs) {
      const c = pick(r, ['#b89a74', '#c2a47c', '#ad8f6a', '#c8ac84']);
      for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) b.set(x + i, y + j, r() < 0.12 ? shade(c, 0.9) : c);
      for (let i = 0; i < w - 1; i++) b.set(x + i, y, shade(c, 1.12));
    }
    if (r() < 0.6) { let x = Math.floor(r() * 12) + 2, y = Math.floor(r() * 6); for (let k = 0; k < 7; k++) { b.set(x, y, '#7a5a40'); x += Math.floor(r() * 3) - 1; y += 1; } }
    if (r() < 0.5) for (let k = 0; k < 5; k++) b.set(r() * 16, r() * 16, '#5d7a45');
  },
  stone2: (b, r) => { T.stone(b, r); for (let k = 0; k < 14; k++) { const x = r() * 16, y = r() * 16; b.set(x, y, pick(r, ['#5d7a45', '#6b8a4c', '#4e6a3a'])); } },
  ash: (b, r) => { noiseFill(b, r, ['#6e6a6c', '#7b7678', '#625e61', '#8a8486'], [0.4, 0.3, 0.2, 0.1]); for (let k = 0; k < 3; k++) b.set(r() * 16, r() * 16, pick(r, ['#d06a2e', '#f0a040'])); },
  water: (b, r) => {
    noiseFill(b, r, ['#2f5f86', '#336890', '#2a5678'], [0.5, 0.3, 0.2]);
    for (let k = 0; k < 3; k++) { const y = Math.floor(r() * 16), x = Math.floor(r() * 10); for (let i = 0; i < 4; i++) b.set(x + i, y, '#5d93b8'); }
  },
  planks: (b, r) => {
    for (let y = 0; y < 16; y++) { const row = Math.floor(y / 4); const c = ['#8a5e3a', '#7d5434', '#94663f', '#835a37'][row]; for (let x = 0; x < 16; x++) b.set(x, y, y % 4 === 3 ? '#4a301e' : r() < 0.1 ? shade(c, 0.85) : c); }
    b.set(2, 1, '#3a2618'); b.set(13, 5, '#3a2618'); b.set(2, 9, '#3a2618'); b.set(13, 13, '#3a2618');
  },
  cliff: (b, r) => {
    noiseFill(b, r, ['#6b5440', '#5e4a39', '#76604a', '#544232'], [0.4, 0.3, 0.2, 0.1]);
    for (let y = 0; y < 16; y += 5) for (let x = 0; x < 16; x++) if (r() < 0.7) b.set(x, y + Math.floor(r() * 2), '#463628');
    for (let k = 0; k < 3; k++) { const x = r() * 12, y = r() * 12; b.sell(x + 2, y + 2, 2, 1.5, '#8a7a6a'); }
  },
  cliffLip: (b, r) => {
    T.cliff(b, r);
    for (let x = 0; x < 16; x++) { const d = 2 + Math.floor(r() * 3); for (let y = 0; y < d; y++) b.set(x, y, y === d - 1 ? '#3f6a2f' : pick(r, ['#5a8a3e', '#679a48'])); }
  },
  ashLip: (b, r) => {
    T.cliff(b, r);
    for (let x = 0; x < 16; x++) { const d = 2 + Math.floor(r() * 3); for (let y = 0; y < d; y++) b.set(x, y, y === d - 1 ? '#5d6a34' : pick(r, ['#6d7b3c', '#7c8744'])); }
  },
  // ---- Act II ground: fen, frost, the Maw
  snow: (b, r) => { noiseFill(b, r, ['#d2dbe6', '#c6d0de', '#dbe2ec', '#b8c4d4'], [0.4, 0.3, 0.2, 0.1]); for (let k = 0; k < 4; k++) b.set(r() * 16, r() * 16, '#eef3f8'); for (let k = 0; k < 3; k++) b.set(r() * 16, r() * 16, '#a4b4c8'); },
  snow2: (b, r) => { T.snow(b, r); for (let k = 0; k < 5; k++) { const x = r() * 15, y = r() * 15; b.set(x, y, pick(r, ['#6a7a5a', '#8a9a78'])); b.set(x + 1, y, '#a8b4a0'); } },
  ice: (b, r) => { noiseFill(b, r, ['#a8d0e8', '#98c4e0', '#b8dcf0', '#8ab8d8'], [0.4, 0.3, 0.2, 0.1]); for (let k = 0; k < 3; k++) { let x = r() * 16, y = r() * 16; for (let s = 0; s < 6; s++) { b.set(x, y, '#e8f6ff'); x += 1; y += r() < 0.5 ? 1 : 0; } } },
  iceCliff: (b, r) => { noiseFill(b, r, ['#7a90a8', '#8aa0b8', '#6a8098', '#98b0c8'], [0.4, 0.3, 0.2, 0.1]); for (let y = 0; y < 16; y += 5) for (let x = 0; x < 16; x++) if (r() < 0.6) b.set(x, y + Math.floor(r() * 2), '#56687e'); for (let k = 0; k < 3; k++) b.set(r() * 16, r() * 16, '#d8ecff'); },
  snowLip: (b, r) => { T.iceCliff(b, r); for (let x = 0; x < 16; x++) { const d = 2 + Math.floor(r() * 3); for (let y = 0; y < d; y++) b.set(x, y, y === d - 1 ? '#c8d4e2' : pick(r, ['#eef3f8', '#ffffff'])); } },
  mud: (b, r) => { noiseFill(b, r, ['#5a4a36', '#4e402e', '#66543e', '#443828'], [0.4, 0.3, 0.2, 0.1]); for (let k = 0; k < 3; k++) b.sell(r() * 12 + 2, r() * 12 + 2, 2, 1, '#6a7a6a'); },
  marsh: (b, r) => { grass(b, r, ['#4e7a4a', '#46703f', '#5a8650', '#3a6038']); for (let k = 0; k < 4; k++) b.set(r() * 16, r() * 16, pick(r, ['#5a4a36', '#3a5a48'])); },
  basalt: (b, r) => { noiseFill(b, r, ['#3a3236', '#2e282c', '#443a3e', '#262024'], [0.4, 0.3, 0.2, 0.1]); for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x++) if (r() < 0.5) b.set(x, y + Math.floor(r() * 2), '#1c1618'); for (let k = 0; k < 2; k++) b.set(r() * 16, r() * 16, '#e0602a'); },
  cinders: (b, r) => { noiseFill(b, r, ['#4a3e3c', '#56484a', '#3e3434', '#5e5050'], [0.4, 0.3, 0.2, 0.1]); for (let k = 0; k < 5; k++) b.set(r() * 16, r() * 16, pick(r, ['#ff7a2a', '#c8401a', '#ffb050'])); },
  lava: (b, r) => { noiseFill(b, r, ['#ff8a2a', '#e8601a', '#ffb040', '#c84010'], [0.35, 0.3, 0.2, 0.15]); for (let k = 0; k < 6; k++) b.sell(r() * 14 + 1, r() * 14 + 1, 2, 1.2, '#3a1a12'); },
  sealDoor: (b, r) => { noiseFill(b, r, ['#6a6470', '#5e5866', '#74707c', '#544e5c'], [0.4, 0.3, 0.2, 0.1]); b.rect(0, 0, 16, 1, '#3a3442'); b.rect(0, 15, 16, 1, '#3a3442'); b.ring(8, 8, 4.5, '#c89a4a', 1); b.set(8, 4, '#e8c87a'); b.set(8, 12, '#e8c87a'); b.set(4, 8, '#e8c87a'); b.set(12, 8, '#e8c87a'); },
  barrowStone: (b, r) => { noiseFill(b, r, ['#5a5660', '#4e4a54', '#66626c', '#44404a'], [0.4, 0.3, 0.2, 0.1]); for (let k = 0; k < 8; k++) b.set(r() * 16, r() * 16, pick(r, ['#5d7a45', '#4e6a3a'])); for (let x = 0; x < 16; x++) if (r() < 0.6) b.set(x, 7 + Math.floor(r() * 2), '#3a3640'); },
  bricks: (b, r) => {
    b.rect(0, 0, 16, 16, '#6a4430');
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? 4 : 0;
      for (let bx = -1; bx < 3; bx++) {
        const x = bx * 8 + off, c = pick(r, ['#b07a52', '#bc8658', '#a46e4a', '#c4925e']);
        for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) b.set(x + i, row * 4 + j, r() < 0.1 ? shade(c, 0.85) : j === 0 ? shade(c, 1.1) : c);
      }
    }
    if (r() < 0.5) for (let k = 0; k < 6; k++) b.set(r() * 16, r() * 16, '#4e6a3a');
  },
  bricksTop: (b, r) => { T.stone(b, r); },
  crack: (b, r) => {
    T.bricks(b, r);
    let x = 8, y = 0; for (let k = 0; k < 16; k++) { b.set(x, y, '#120e14'); b.set(x + 1, y, '#2a2430'); x += Math.floor(r() * 3) - 1; y++; }
    for (let k = 0; k < 5; k++) { const bx = 2 + r() * 12, by = 2 + r() * 12; b.rect(bx, by, 3, 1, '#d8ccb0'); b.set(bx + 1, by + 1, '#a89a80'); }
    for (let k = 0; k < 4; k++) b.set(r() * 16, r() * 16, '#e0703a');
  },
  plaster: (b, r) => {
    noiseFill(b, r, ['#d8c8a8', '#cfbe9d', '#e0d2b4'], [0.5, 0.3, 0.2]);
    b.rect(0, 0, 16, 2, '#5a3a24'); b.rect(0, 14, 16, 2, '#5a3a24'); b.rect(0, 0, 2, 16, '#6a4529'); b.rect(14, 0, 2, 16, '#6a4529');
    b.line(2, 2, 13, 13, '#6a4529');
  },
  plasterWindow: (b, r) => {
    T.plaster(b, r);
    b.rect(4, 4, 8, 7, '#3a2a1c'); b.rect(5, 5, 6, 5, '#f2c060'); b.rect(7, 5, 1, 5, '#3a2a1c'); b.rect(5, 7, 6, 1, '#3a2a1c'); b.rect(5, 5, 2, 1, '#fff0b0');
    b.rect(3, 11, 10, 1, '#6a4529');
  },
  door: (b, r) => {
    T.plaster(b, r);
    b.rect(4, 3, 8, 13, '#3a2416'); b.rect(5, 4, 6, 12, '#7a4e2c');
    for (let y = 4; y < 16; y += 3) b.rect(5, y, 6, 1, '#5e3a20');
    b.set(10, 10, '#e8c060');
  },
  roof: (b, r) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = Math.floor(y / 4), off = row % 2 ? 2 : 0, edge = (x + off) % 4 === 0;
      const base = ['#9a4232', '#8a3a2c', '#a64a38', '#923e2f'][row];
      b.set(x, y, y % 4 === 3 ? '#4e1e16' : edge ? shade(base, 0.8) : y % 4 === 0 ? shade(base, 1.15) : base);
    }
  },
  slate: (b, r) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = Math.floor(y / 4), off = row % 2 ? 3 : 0, edge = (x + off) % 5 === 0;
      const base = ['#4a5468', '#525d72', '#465064', '#4e586c'][row];
      b.set(x, y, y % 4 === 3 ? '#232838' : edge ? shade(base, 0.8) : y % 4 === 0 ? shade(base, 1.18) : base);
    }
  },
  stairs: (b, r) => {
    for (let y = 0; y < 16; y++) {
      const s = y % 4;
      for (let x = 0; x < 16; x++) b.set(x, y, s === 0 ? '#d4b48a' : s === 3 ? '#6a4a34' : r() < 0.1 ? '#a8865e' : '#b8966c');
    }
  },
  forge: (b, r) => { T.bricks(b, r); for (let i = 0; i < 16 * 16; i++) { const d = b.d; d[i * 4] *= 0.75; d[i * 4 + 1] *= 0.6; d[i * 4 + 2] *= 0.55; } },
  wood: (b, r) => {
    for (let x = 0; x < 16; x++) { const c = ['#6e4a2e', '#7a5232', '#664428', '#73502f'][Math.floor(x / 4)]; for (let y = 0; y < 16; y++) b.set(x, y, x % 4 === 3 ? '#3e2818' : r() < 0.08 ? shade(c, 0.8) : c); }
  },
  black: (b) => b.rect(0, 0, 16, 16, '#0c0a10'),
  hide: (b, r) => {
    noiseFill(b, r, ['#d8bc90', '#ceb286', '#e0c69c', '#c4a87c'], [0.4, 0.3, 0.2, 0.1]);
    for (let y = 0; y < 16; y += 2) { b.set(0, y, '#8a6a48'); b.set(15, y + 1, '#8a6a48'); }
    for (let k = 0; k < 3; k++) b.set(r() * 16, r() * 16, '#b0946c');
  },
  hideBand: (b, r) => {
    T.hide(b, r);
    b.rect(0, 2, 16, 2, '#9a3428'); b.rect(0, 12, 16, 2, '#9a3428');
    for (let x = 0; x < 16; x++) { const h = x % 8 < 4 ? x % 4 : 3 - (x % 4); b.rect(x, 9 - h * 2, 1, 1 + h * 2, x % 8 < 4 ? '#2a1e1a' : '#2a8a84'); }
    for (let x = 1; x < 16; x += 4) { b.set(x, 1, '#f0e8d8'); b.set(x + 2, 14, '#f0e8d8'); }
  },
  hideDoor: (b, r) => { T.hide(b, r); for (let y = 2; y < 16; y++) { const w = Math.round((y - 2) * 0.45) + 1; b.rect(8 - w, y, w * 2, 1, y === 2 ? '#3a2418' : '#2a1a14'); } b.line(8, 2, 3, 15, '#6a4a30'); },
  bark: (b, r) => {
    for (let x = 0; x < 16; x++) { const c = pick(r, ['#6a5444', '#5e4a3c', '#74604e', '#55433a']); for (let y = 0; y < 16; y++) b.set(x, y, r() < 0.15 ? shade(c, 0.8) : r() < 0.06 ? '#9a8a72' : c); }
    for (let k = 0; k < 4; k++) { const y = Math.floor(r() * 16); b.rect(0, y, 16, 1, '#3e3028'); }
  },
  barkDoor: (b, r) => { T.bark(b, r); b.rect(4, 3, 8, 13, '#2a1c14'); b.rect(5, 4, 6, 12, '#a88460'); for (let y = 6; y < 16; y += 3) b.rect(5, y, 6, 1, '#8a6a48'); b.rect(5, 4, 6, 1, '#9a3428'); },
  barkRoof: (b, r) => {
    for (let y = 0; y < 16; y++) { const row = Math.floor(y / 5); const c = ['#7a6450', '#6c5846', '#846c56', '#705c4a'][row % 4]; for (let x = 0; x < 16; x++) b.set(x, y, y % 5 === 4 ? '#3e3028' : r() < 0.12 ? shade(c, 0.85) : c); }
    for (let k = 0; k < 3; k++) b.set(r() * 16, r() * 16, '#5d7a45');
  },
  flagstone: (b, r) => {
    noiseFill(b, r, ['#8a6a48', '#7d5f40', '#94744f'], [0.5, 0.3, 0.2]);
    const st = [[1, 1, 6, 5], [9, 0, 6, 6], [0, 8, 7, 6], [9, 9, 6, 6]];
    for (const [x, y, w, h] of st) { const c = pick(r, ['#8e8272', '#988a78', '#847868']); b.sell(x + w / 2, y + h / 2, w / 2, h / 2, c, 1.12, 0.8); }
  },
  wattle: (b, r) => {
    noiseFill(b, r, ['#a8805a', '#b08860', '#9c7652'], [0.5, 0.3, 0.2]);
    for (let y = 1; y < 16; y += 4) for (let x = 0; x < 16; x++) b.set(x, y + ((x >> 2) % 2), x % 4 === 0 ? '#5e4430' : '#7a5a3e');
    for (const x of [0, 8]) b.rect(x, 0, 1, 16, '#4a3424');
    for (let k = 0; k < 3; k++) b.set(r() * 16, r() * 16, '#c8a070');
  },
  wattleDoor: (b, r) => { T.wattle(b, r); b.rect(4, 4, 8, 12, '#2a1a12'); b.rect(5, 5, 6, 11, '#b8302a'); for (let y = 7; y < 16; y += 3) { b.set(7, y, '#f0e8d8'); b.set(8, y + 1, '#f0e8d8'); } },
  thatch: (b, r) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) { const c = pick(r, ['#c4a058', '#b89450', '#d0ac64', '#a88848']); b.set(x, y, (y + (x % 3)) % 5 === 0 ? shade(c, 0.72) : c); }
    for (let y = 4; y < 16; y += 5) b.rect(0, y, 16, 1, '#7a5e30');
  },
  logs: (b, r) => {
    for (let y = 0; y < 16; y++) { const row = Math.floor(y / 4); const c = ['#7a5a3e', '#6e5036', '#84623f', '#73543a'][row]; for (let x = 0; x < 16; x++) b.set(x, y, y % 4 === 0 ? shade(c, 1.18) : y % 4 === 3 ? '#3a2818' : r() < 0.1 ? shade(c, 0.8) : c); }
  },
};

export function buildTileAtlas() {
  const atlas = new Atlas(512);
  for (const [name, fn] of Object.entries(T)) {
    for (let v = 0; v < 3; v++) {
      const b = new Buf(16, 16), nm = v ? name + '#' + v : name;
      fn(b, rng(hash(name + v)));
      atlas.add(nm, OVR.tiles[nm] || (v && OVR.tiles[name]) || b);
    }
  }
  for (const [nm, b] of Object.entries(OVR.tiles)) if (!atlas.frames[nm]) atlas.add(nm, b);
  // tight uvs (atlas.add pads 2px; inset half texel to avoid bleed)
  for (const [k, f] of Object.entries(atlas.frames)) {
    const s = atlas.size, e = 0.02;
    tiles[k] = { u0: (f.x + e) / s, v0: (f.y + e) / s, u1: (f.x + 16 - e) / s, v1: (f.y + 16 - e) / s };
  }
  tileAtlas = atlas;
  return atlas;
}
export const tileVariant = (name, x, z) => { const v = ((x * 73856093) ^ (z * 19349663)) >>> 0; const k = v % 3; return tiles[k ? name + '#' + k : name] ? (k ? name + '#' + k : name) : name; };

// ---------------------------------------------------------------- ACT II ART HELPERS
// gradient-map a painted sprite onto a new colour ramp (keeps the outline and the darkest shading)
function recolor(src, ramp, keepDark = 0.1) {
  const b = new Buf(src.w, src.h); b.d.set(src.d);
  const R = ramp.map((c) => col(c)), O = col(OUT); let lo = 1, hi = 0;
  const L = (i) => (0.3 * b.d[i] + 0.59 * b.d[i + 1] + 0.11 * b.d[i + 2]) / 255;
  const isOut = (i) => Math.abs(b.d[i] - O[0]) + Math.abs(b.d[i + 1] - O[1]) + Math.abs(b.d[i + 2] - O[2]) < 24;
  for (let i = 0; i < b.d.length; i += 4) if (b.d[i + 3] && !isOut(i)) { const l = L(i); if (l > keepDark) { lo = Math.min(lo, l); hi = Math.max(hi, l); } }
  for (let i = 0; i < b.d.length; i += 4) {
    if (!b.d[i + 3] || isOut(i)) continue; const l = L(i); if (l <= keepDark) continue;
    const t = Math.max(0, Math.min(1, (l - lo) / Math.max(0.01, hi - lo))) * (R.length - 1), k = Math.min(R.length - 2, Math.floor(t)), f = t - k;
    for (let c = 0; c < 3; c++) b.d[i + c] = Math.round(R[k][c] + (R[k + 1][c] - R[k][c]) * f);
  }
  return b;
}
// Scale2x (EPX): doubles a sprite while keeping crisp pixel-art diagonals, for the giant Act II bosses
function scale2x(s) {
  const b = new Buf(s.w * 2, s.h * 2), px = (x, y) => (x < 0 || y < 0 || x >= s.w || y >= s.h ? -1 : ((s.d[(y * s.w + x) * 4] << 24) | (s.d[(y * s.w + x) * 4 + 1] << 16) | (s.d[(y * s.w + x) * 4 + 2] << 8) | s.d[(y * s.w + x) * 4 + 3]) >>> 0);
  const put = (x, y, sx, sy) => { if (sx < 0 || sy < 0 || sx >= s.w || sy >= s.h) return; const i = (sy * s.w + sx) * 4, j = (y * b.w + x) * 4; for (let c = 0; c < 4; c++) b.d[j + c] = s.d[i + c]; };
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const P = px(x, y), A = px(x, y - 1), B = px(x + 1, y), C = px(x - 1, y), D = px(x, y + 1);
    put(2 * x, 2 * y, ...(C === A && C !== D && A !== B ? [x, y - 1] : [x, y]));
    put(2 * x + 1, 2 * y, ...(A === B && A !== C && B !== D ? [x + 1, y] : [x, y]));
    put(2 * x, 2 * y + 1, ...(D === C && D !== B && C !== A ? [x - 1, y] : [x, y]));
    put(2 * x + 1, 2 * y + 1, ...(B === D && B !== A && D !== C ? [x, y + 1] : [x, y]));
    void P;
  }
  return b;
}
// a dusting of snow on every upward-facing edge
function snowify(src, amt = 2) {
  const b = new Buf(src.w, src.h); b.d.set(src.d); const O = col(OUT);
  const op = (x, y) => x >= 0 && y >= 0 && x < b.w && y < b.h && src.d[(y * b.w + x) * 4 + 3] > 0 && !(src.d[(y * b.w + x) * 4] === O[0] && src.d[(y * b.w + x) * 4 + 1] === O[1]);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (op(x, y) && !op(x, y - 1)) for (let k = 0; k < amt; k++) if (op(x, y + k)) b.set(x, y + k, k === 0 ? '#ffffff' : '#dfe9f4');
  return b;
}
const RAMP = {
  frost: ['#3a4a66', '#7a92b4', '#b8cce4', '#e8f2fc', '#ffffff'],
  fenWisp: ['#1e5a3a', '#3aa868', '#8ae0a0', '#e0ffe8'],
  shade: ['#2a1a4a', '#5a3a9a', '#9a7ae0', '#e8dcff'],
  frostWisp: ['#2a5a9a', '#5aa8e8', '#b0e4ff', '#ffffff'],
  moss: ['#2e3a24', '#4e6236', '#7a8a4e', '#a8b878'],
  bog: ['#2a3626', '#3e5a36', '#5e7a4a', '#9ab070'],
  ash: ['#1a1418', '#3a2e30', '#6a4a40', '#c8602a', '#ffb050'],
  rime: ['#2a3a5a', '#5a7aa8', '#a8c8e8', '#f0f8ff'],
  eater: ['#2a1c2a', '#4e3448', '#7a5a70', '#b8909c', '#f4e0d4'],
};
// Bog toad of the fen: squat, warty, with a long sticky tongue
function toad(pose) {
  const b = new Buf(24, 16), hop = pose.walk === 1 || pose.walk === 3 ? 2 : 0, atk = pose.act === 'attack';
  const y0 = 4 - hop;
  b.rect(5, 13 - hop, 3, 2 + hop, '#3e5a2a'); b.rect(15, 13 - hop, 4, 2 + hop, '#3e5a2a');
  b.sell(12, 9 + y0 - 4, 9, 5, '#5e7a36', 1.2, 0.72);
  b.sell(12, 11 + y0 - 4, 6, 2.5, '#c8c078');
  for (const [x, y] of [[8, 6], [12, 5], [15, 7], [10, 8]]) b.set(x, y + y0 - 4, '#7a9448');
  b.sell(17, 5 + y0 - 4, 2.4, 2.4, '#5e7a36'); b.set(17, 4 + y0 - 4, '#f0d040'); b.set(17, 5 + y0 - 4, '#1a1010');
  b.rect(16, 9 + y0 - 4, 5, 1, '#2a2a1a');
  if (atk) { b.line(20, 9 + y0 - 4, 23, 9 + y0 - 4, '#e07a8a'); b.set(23, 8 + y0 - 4, '#f0a0b0'); }
  return b.outline(OUT);
}
function shellOnly(src) { const b = new Buf(src.w, src.h); b.d.set(src.d); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (x >= b.w - 8 || x < 5 || y >= b.h - 6) b.clear(x, y); return b.outline(OUT); }
function stele(v) { // standing stone carved with a spiral and a hand-span of moss
  const b = new Buf(14, 28); b.brect(2, 2, 10, 26, '#6e6a76', 1.15, 0.75); b.rect(3, 1, 8, 1, '#7a7682');
  for (let k = 0; k < 14; k++) { const a = k * 0.75, r = 0.4 + k * 0.22; b.set(7 + Math.cos(a) * r, 11 + Math.sin(a) * r, v ? '#c8a050' : '#4e4a56'); }
  for (let k = 0; k < 7; k++) b.set(3 + (k * 5) % 8, 20 + (k % 3) * 2, '#5d7a45');
  return b.outline(OUT);
}
function brazierCold() { const b = new Buf(14, 18); b.rect(6, 8, 2, 8, '#4a4048'); b.rect(3, 15, 8, 3, '#4a4048'); b.sell(7, 6, 6, 3, '#5e5468', 1.2, 0.7); b.rect(3, 4, 8, 2, '#3a3236'); b.set(5, 4, '#5a5056'); b.set(9, 5, '#2a2428'); return b.outline(OUT); }
function crystal() { const b = new Buf(16, 22); for (const [x, h, w] of [[3, 12, 3], [7, 20, 3], [11, 14, 3]]) { b.rect(x, 21 - h, w, h, '#8ad0f0'); b.rect(x, 21 - h, 1, h, '#e8f8ff'); b.set(x + 1, 20 - h, '#c8ecff'); } b.sell(8, 20, 7, 1.6, '#6a7a8a'); return b.outline(OUT); }
function mushroom(v) { const b = new Buf(12, 12); const c = v ? '#c87a4a' : '#9a6ac8'; b.rect(5, 6, 2, 6, '#e8dcc0'); b.sell(6, 5, 5, 3, c, 1.25, 0.7); b.set(4, 4, '#f4ecd8'); b.set(8, 5, '#f4ecd8'); if (v) { b.rect(1, 9, 1, 3, '#e8dcc0'); b.sell(1.5, 8.5, 2, 1.4, c); } return b.outline(OUT); }
function lavaRock() { const b = new Buf(18, 12); b.sell(9, 7, 8, 4.5, '#3a3236', 1.2, 0.7); b.set(6, 6, '#ff7a2a'); b.set(11, 8, '#c8401a'); b.set(9, 5, '#ffb050'); return b.outline(OUT); }
function sealPillar(kind) { // the three seals of the Old Ones, set into the door
  const b = new Buf(12, 22), c = { reed: '#5ab068', bone: '#e8dcc0', frost: '#8ad0f0' }[kind] || '#888';
  b.brect(2, 6, 8, 16, '#6a6470', 1.15, 0.75); b.sell(6, 5, 4, 4, c, 1.3, 0.7); b.set(5, 3, '#ffffff');
  return b.outline(OUT);
}

// ---------------------------------------------------------------- SPRITES
export const frames = {}; // name -> atlas frame (+ px size)
let spriteAtlas;

function humanoid(o, dir, pose) {
  // dir: 'down' | 'up' | 'side'(facing right)
  const b = new Buf(20, 32);
  { const s0 = b.set.bind(b); b.set = (x, y, c) => s0(x, y + 4, c); }
  const walk = pose.walk ?? -1;
  const act = pose.act || 'idle';
  const by = pose.bob || 0;
  const skel = !!o.skeleton;
  const skin = o.skin, hair = o.hair, top = o.top, trim = o.trim || shade(top, 0.7), legsC = o.legs || '#4a3a30', boots = o.boots || '#3a2a20';
  const limbW = skel ? 2 : 3;
  const liftL = walk === 1 ? 1 : 0, liftR = walk === 3 ? 1 : 0;
  const swing = walk === 1 ? 1 : walk === 3 ? -1 : 0;

  const drawLegs = () => {
    if (o.robe) {
      const sk = o.robe;
      for (let y = 18; y < 26; y++) { const wv = 4 + Math.floor((y - 18) / 2.5); for (let x = 10 - wv; x < 10 + wv; x++) b.set(x, y + by * 0, x === 10 + wv - 1 ? shade(sk, 0.72) : x === 10 - wv ? shade(sk, 1.12) : sk); }
      b.rect(6, 25, 8, 1, shade(sk, 0.6));
      b.rect(dir === 'side' ? 9 + swing : 7, 26 - liftL, 3, 2, boots);
      b.rect(dir === 'side' ? 11 - swing : 11, 26 - liftR, 3, 2, shade(boots, 0.8));
      return;
    }
    if (dir === 'side') {
      const back = 8 - swing, front = 10 + swing;
      b.rect(back, 21, limbW, 5 - liftR, shade(legsC, 0.75)); b.rect(back, 26 - liftR, limbW + 1, 2, shade(boots, 0.75));
      b.rect(front, 21, limbW, 5 - liftL, legsC); b.rect(front, 26 - liftL, limbW + 1, 2, boots);
      if (o.fur) { b.rect(back, 25 - liftR, limbW + 1, 1, shade(o.fur, 0.8)); b.rect(front, 25 - liftL, limbW + 1, 1, o.fur); }
    } else {
      const lx = skel ? 7 : 7, rx = skel ? 11 : 10;
      b.rect(lx, 21, limbW, 5 - liftL, legsC); b.rect(lx, 26 - liftL - 1, limbW, 2, boots);
      b.rect(rx, 21, limbW, 5 - liftR, shade(legsC, 0.85)); b.rect(rx, 26 - liftR - 1, limbW, 2, shade(boots, 0.85));
      if (!skel) { b.set(lx, 21, shade(legsC, 1.15)); }
      if (o.fur) { b.rect(lx, 24 - liftL, limbW, 1, o.fur); b.rect(rx, 24 - liftR, limbW, 1, shade(o.fur, 0.9)); }
    }
  };
  const drawTorso = () => {
    const y0 = 13 + by;
    if (skel) {
      b.rect(7, y0, 6, 8, '#2a2230');
      for (let k = 0; k < 4; k++) b.rect(7, y0 + 1 + k * 2, 6, 1, skin);
      b.rect(9, y0, 2, 9, shade(skin, 0.85));
      b.rect(7, y0 + 7, 6, 2, o.rag || '#7a2a2a');
      return;
    }
    const w = dir === 'side' ? 7 : 9, x0 = dir === 'side' ? 7 : 6;
    b.brect(x0, y0, w, 8, top, 1.15, 0.75);
    b.rect(x0, y0 + 6, w, 1, trim);
    if (o.apron && dir !== 'up') b.rect(x0 + 2, y0 + 2, w - 4, 7, o.apron);
    if (o.scarf && dir !== 'up') { b.rect(x0 + 1, y0, w - 2, 2, o.scarf); b.rect(dir === 'side' ? x0 : x0 + w - 3, y0 + 2, 2, 3, shade(o.scarf, 0.8)); }
    if (o.satchel) { if (dir === 'down') b.rect(x0 + w - 2, y0 + 4, 3, 4, o.satchel); if (dir === 'side') b.rect(x0 - 1, y0 + 4, 3, 4, o.satchel); if (dir === 'up') { b.line(x0, y0, x0 + w - 1, y0 + 6, shade(o.satchel, 0.8)); b.rect(x0 + 1, y0 + 4, 3, 4, o.satchel); } }
    if (o.cloak && dir === 'up') { b.brect(x0 - 1, y0 - 1, w + 2, 10, o.cloak, 1.1, 0.7); }
    if (o.beads && dir !== 'up') for (let i = 1; i < w - 1; i++) b.set(x0 + i, y0 + 2, o.beads[i % o.beads.length]);
    if (o.beads && dir !== 'up') for (let i = 2; i < w - 2; i += 2) b.set(x0 + i, y0 + 3, o.beads[(i + 1) % o.beads.length]);
    if (o.fringe) for (let i = 0; i < w; i += 2) b.set(x0 + i, y0 + 8, shade(top, 1.18));
    if (o.fur) { b.rect(x0, y0, w, 1, o.fur); if (dir !== 'up') b.set(x0 + (dir === 'side' ? w - 1 : 1), y0 + 1, o.fur); }
    if (o.cloak && o.cloakPat && dir === 'up') for (let yy = 2; yy < 9; yy += 3) for (let i = 1; i < w; i += 2) b.set(x0 + i - (yy % 2), y0 + yy, o.cloakPat);
    if (o.quiver) {
      const q = o.quiver, tips = (x, y) => { for (let k = 0; k < 3; k++) { b.set(x + k, y - 1 - (k % 2), '#f0e8d8'); b.set(x + k, y - 2 - (k % 2), k === 1 ? '#c8302a' : '#f0e8d8'); b.set(x + k, y - 3 - (k % 2), '#c8302a'); } };
      if (dir === 'up') { b.rect(x0 + w - 4, y0 - 1, 3, 9, q); b.rect(x0 + w - 4, y0 + 2, 3, 1, '#9a3428'); tips(x0 + w - 4, y0 - 1); }
      else if (dir === 'side') { b.rect(x0 - 2, y0 - 1, 3, 8, q); tips(x0 - 2, y0 - 1); }
      else tips(x0 + w - 2, y0);
    }
  };
  const drawArms = (front) => {
    const y0 = 14 + by;
    const armC = skel ? skin : o.sleeve || top;
    if (act === 'cast') {
      if (dir === 'side') { b.rect(10, y0 - 7, limbW, 7, armC); b.rect(10, y0 - 9, limbW, 2, skin); }
      else { b.rect(3, y0 - 6, 2, 7, armC); b.rect(15, y0 - 6, 2, 7, armC); b.rect(3, y0 - 8, 2, 2, skin); b.rect(15, y0 - 8, 2, 2, skin); }
      return;
    }
    if (act === 'attack') {
      if (dir === 'side') { b.rect(11, y0 + 1, 6, 2, armC); b.rect(17, y0 + 1, 2, 2, skin); }
      else if (dir === 'down') { b.rect(4, y0, 2, 6, armC); b.rect(14, y0 + 2, 2, 7, armC); b.rect(14, y0 + 9, 2, 2, skin); }
      else { b.rect(4, y0 - 2, 2, 6, armC); b.rect(14, y0, 2, 6, armC); }
      return;
    }
    if (dir === 'side') {
      if (!front) return;
      b.rect(9 + swing, y0, limbW - 1 + 1, 6, shade(armC, 0.9)); b.rect(9 + swing, y0 + 6, 2, 2, skin);
    } else {
      const ly = swing, ry = -swing;
      b.rect(4, y0 + ly, 2, 6, shade(armC, 0.9)); b.rect(4, y0 + 6 + ly, 2, 2, skin);
      b.rect(14, y0 + ry, 2, 6, armC); b.rect(14, y0 + 6 + ry, 2, 2, skin);
    }
  };
  const drawHead = () => {
    const y0 = 2 + by;
    if (skel) {
      b.sell(10, y0 + 6, 4.5, 5, skin, 1.12, 0.8);
      if (dir !== 'up') {
        const ex = dir === 'side' ? [11, 13] : [7, 11];
        for (const x of ex) { b.rect(x, y0 + 5, 2, 2, '#120e14'); b.set(x, y0 + 5, '#e05a2a'); }
        b.rect(dir === 'side' ? 11 : 8, y0 + 9, 4, 1, '#3a3040'); b.set(dir === 'side' ? 12 : 9, y0 + 10, '#3a3040'); b.set(dir === 'side' ? 14 : 11, y0 + 10, '#3a3040');
      }
      if (o.helm) { b.rect(5, y0, 10, 4, o.helm); b.rect(5, y0 + 3, 10, 1, shade(o.helm, 0.7)); }
      return;
    }
    // face/skin
    if (dir === 'up') {
      b.sell(10, y0 + 6, 5, 5.2, hair, 1.15, 0.75);
    } else if (dir === 'down') {
      b.sell(10, y0 + 6.5, 4.8, 4.8, skin, 1.1, 0.85);
      // hair cap
      for (let y = y0 + 1; y < y0 + 5; y++) for (let x = 5; x < 15; x++) { const dx = (x + 0.5 - 10) / 5.2, dy = (y + 0.5 - (y0 + 5)) / 4.2; if (dx * dx + dy * dy <= 1) b.set(x, y, y === y0 + 1 ? shade(hair, 1.2) : hair); }
      b.rect(5, y0 + 4, 2, o.longHair ? 9 : 4, hair); b.rect(13, y0 + 4, 2, o.longHair ? 9 : 4, shade(hair, 0.85));
      b.rect(7, y0 + 4, 2, 1, hair); b.rect(11, y0 + 4, 1, 1, hair);
      // eyes
      if (act === 'hurt') { b.set(7, y0 + 7, '#2a1a1a'); b.set(8, y0 + 8, '#2a1a1a'); b.set(12, y0 + 7, '#2a1a1a'); b.set(11, y0 + 8, '#2a1a1a'); }
      else { b.rect(7, y0 + 7, 1, 2, o.eye || '#2a2038'); b.rect(12, y0 + 7, 1, 2, o.eye || '#2a2038'); b.set(7, y0 + 7, '#fff'); b.set(12, y0 + 7, '#fff'); }
      b.set(6, y0 + 9, shade(skin, 0.92)); b.set(13, y0 + 9, shade(skin, 0.92));
      if (o.beard) { b.rect(7, y0 + 9, 6, 3, o.beard); b.rect(8, y0 + 12, 4, 1, o.beard); } else b.rect(9, y0 + 10, 2, 1, shade(skin, 0.7));
    } else {
      b.sell(10.5, y0 + 6.5, 4.5, 4.8, skin, 1.1, 0.85);
      for (let y = y0 + 1; y < y0 + 11; y++) for (let x = 5; x < 15; x++) {
        const dx = (x + 0.5 - 10) / 5.2, dy = (y + 0.5 - (y0 + 5.5)) / 5;
        if (dx * dx + dy * dy <= 1 && (x < 10 || y < y0 + 5)) b.set(x, y, y === y0 + 1 ? shade(hair, 1.2) : hair);
      }
      if (o.longHair) b.rect(5, y0 + 6, 4, 7, hair);
      if (act === 'hurt') { b.set(12, y0 + 7, '#2a1a1a'); b.set(13, y0 + 8, '#2a1a1a'); }
      else { b.rect(12, y0 + 7, 1, 2, o.eye || '#2a2038'); b.set(12, y0 + 7, '#fff'); }
      b.set(15, y0 + 8, skin);
      if (o.beard) b.rect(11, y0 + 9, 4, 3, o.beard);
    }
    // hats
    if (o.hat === 'candle') {
      b.rect(5, y0 - 1, 10, 3, o.hatC || '#e8e0d0'); b.rect(6, y0 + 1, 8, 1, shade(o.hatC || '#e8e0d0', 0.8));
      b.rect(9, y0 - 5, 2, 4, '#f4ecd8'); b.set(9, y0 - 6, '#ffd860'); b.set(10, y0 - 7, '#ff9a30'); b.set(10, y0 - 6, '#fff4a0');
    } else if (o.hat === 'hood') {
      for (let y = y0; y < y0 + 8; y++) for (let x = 4; x < 16; x++) { const dx = (x + 0.5 - 10) / 6, dy = (y + 0.5 - (y0 + 5)) / 5.5; if (dx * dx + dy * dy <= 1 && (dir === 'up' || y < y0 + 3 || x < 6 || x > 13)) b.set(x, y, y < y0 + 2 ? shade(o.hatC, 1.15) : o.hatC); }
    } else if (o.hat === 'cap') {
      b.rect(5, y0, 10, 3, o.hatC); b.rect(dir === 'side' ? 11 : 4, y0 + 2, dir === 'side' ? 5 : 12, 1, shade(o.hatC, 0.7));
    }
    if (o.spiky) { for (const [x, h] of [[5, 2], [7, 3], [9, 2], [11, 3], [13, 2]]) for (let k = 0; k < h; k++) b.set(x + (k % 2), y0 + 1 - k, k === h - 1 ? shade(hair, 1.25) : hair); }
    if (o.ponytail) {
      const tie = o.braidTie || '#c8302a';
      if (dir === 'side') { b.rect(3, y0 + 3, 3, 2, hair); b.rect(2, y0 + 5, 3, 3, hair); b.rect(1, y0 + 8, 2, 3, shade(hair, 0.85)); b.rect(5, y0 + 3, 1, 2, tie); }
      else if (dir === 'up') { b.rect(9, y0 + 9, 2, 6, hair); b.rect(9, y0 + 9, 2, 1, tie); b.rect(8, y0 + 14, 4, 2, shade(hair, 0.85)); }
      else { b.rect(14, y0 + 2, 2, 2, hair); b.set(16, y0 + 1, hair); b.set(14, y0 + 3, tie); }
    }
    if (o.headband) { const hy = dir === 'up' ? y0 + 5 : y0 + 4; b.rect(5, hy, 10, 1, o.headband); if (dir === 'down') b.set(10, hy, '#f0e8d8'); }
    if (o.braids) {
      const hc = hair, tie = o.braidTie || '#9a3428';
      if (dir === 'down') { for (const x of [5, 13]) { b.rect(x, y0 + 8, 2, 8, x === 5 ? hc : shade(hc, 0.85)); b.rect(x, y0 + 12, 2, 1, tie); b.set(x, y0 + 16, tie); } }
      else if (dir === 'side') { b.rect(6, y0 + 8, 2, 8, shade(hc, 0.9)); b.rect(6, y0 + 12, 2, 1, tie); }
      else { for (const x of [7, 11]) { b.rect(x, y0 + 9, 2, 9, hc); b.rect(x, y0 + 14, 2, 1, tie); } }
    }
    const qline = (x0q, y0q, x1q, y1q) => { const n = Math.max(Math.abs(x1q - x0q), Math.abs(y1q - y0q)); for (let i = 0; i <= n; i++) b.set(Math.round(x0q + ((x1q - x0q) * i) / n), Math.round(y0q + ((y1q - y0q) * i) / n), i > n - 2 ? '#1e1820' : i % 2 ? '#f0e8d8' : '#c8b898'); };
    if (o.quill && dir !== 'down') qline(6, y0 + 3, 2, y0 - 3);
    if (o.quill && dir === 'down') qline(13, y0 + 3, 17, y0 - 3);
  };
  // cloak behind body (down/side)
  if (o.cloak && dir === 'down') { b.rect(5, 14 + by, 10, 9, shade(o.cloak, 0.75)); if (o.cloakPat) { b.set(5, 21 + by, o.cloakPat); b.set(14, 21 + by, o.cloakPat); } }
  if (o.cloak && dir === 'side') { b.rect(4, 13 + by, 5, 10, shade(o.cloak, 0.85)); b.rect(3, 19 + by, 3, 4, shade(o.cloak, 0.72)); if (o.cloakPat) { b.set(5, 16 + by, o.cloakPat); b.set(6, 19 + by, o.cloakPat); b.set(4, 21 + by, o.cloakPat); } }
  if (dir === 'side') drawArms(false);
  drawLegs();
  drawTorso();
  if (dir !== 'side' || act !== 'idle' || true) drawArms(true);
  drawHead();
  b.outline(OUT);
  return b;
}

function wolf(o, dir, pose) {
  const fur = o.fur, dark = shade(fur, 0.68), light = o.chest || shade(fur, 1.2), scarf = o.scarf, dot = (x, y) => b.set(x, y, '#f0e8d8');
  const walk = pose.walk ?? -1;
  const lift = (k) => (walk >= 0 ? ((walk + k) % 4 === 0 ? 1 : (walk + k) % 4 === 2 ? -1 : 0) : 0);
  let b;
  if (dir === 'side') {
    b = new Buf(30, 22);
    const by = pose.act === 'attack' ? -1 : 0, hx = pose.act === 'attack' ? 2 : 0;
    // tail
    const tw = walk >= 0 ? (walk % 2) : 0;
    b.line(6, 11, 2, 6 - tw, fur); b.line(6, 12, 3, 7 - tw, dark); b.set(2, 5 - tw, light);
    // back legs
    b.rect(8 + lift(0), 15, 2, 5, dark); b.rect(11 - lift(0), 15, 2, 5, fur);
    b.rect(18 + lift(2), 15, 2, 5, dark); b.rect(21 - lift(2), 15, 2, 5, fur);
    for (const x of [8 + lift(0), 11 - lift(0), 18 + lift(2), 21 - lift(2)]) b.rect(x, 19, 3, 1, '#2a2228');
    b.sell(14, 12 + by, 9, 4.6, fur, 1.18, 0.75);
    b.rect(7, 9 + by, 12, 2, dark);
    b.sell(21, 12 + by, 4, 4, light, 1.1, 0.85);
    // head
    b.sell(24 + hx, 8 + by, 4.2, 3.6, fur, 1.18, 0.8);
    b.rect(26 + hx, 8 + by, 3, 3, light); b.set(29 + hx, 8 + by, '#1a1418');
    if (pose.act === 'attack') { b.rect(26 + hx, 11 + by, 3, 1, '#c04040'); b.set(27 + hx, 10 + by, '#fff'); }
    b.rect(21 + hx, 3 + by, 2, 3, fur); b.set(21 + hx, 3 + by, dark); b.set(22 + hx, 4 + by, '#d89a9a');
    b.set(25 + hx, 7 + by, '#2a1810'); b.set(25 + hx, 6 + by, o.eye || '#e8b040');
    if (scarf) { b.rect(19, 9 + by, 3, 6, scarf); b.set(18, 14 + by, shade(scarf, 0.8)); b.set(18, 15 + by, shade(scarf, 0.8)); dot(20, 10 + by); dot(20, 13 + by); }
  } else if (dir === 'down') {
    b = new Buf(22, 24);
    b.sell(11, 8, 6, 4.5, dark, 1.1, 0.8);
    const tw = walk >= 0 ? walk % 2 : 0;
    b.rect(10 + tw, 1, 2, 4, fur);
    b.rect(6, 17 + lift(0), 3, 5, fur); b.rect(13, 17 - lift(0), 3, 5, fur);
    b.rect(6, 21 + lift(0), 3, 1, '#2a2228'); b.rect(13, 21 - lift(0), 3, 1, '#2a2228');
    if (scarf) { b.rect(6, 15, 10, 2, scarf); b.rect(9, 17, 4, 2, scarf); b.set(10, 19, scarf); dot(7, 15); dot(10, 16); dot(13, 15); dot(11, 18); }
    b.sell(11, 12, 5.2, 4.4, fur, 1.18, 0.8);
    b.rect(5, 6, 3, 4, fur); b.rect(14, 6, 3, 4, fur); b.set(6, 7, '#d89a9a'); b.set(15, 7, '#d89a9a');
    b.rect(9, 14, 4, 3, light); b.rect(10, 14, 2, 1, '#1a1418');
    b.set(8, 11, o.eye || '#e8b040'); b.set(13, 11, o.eye || '#e8b040'); b.set(8, 12, '#2a1810'); b.set(13, 12, '#2a1810');
    if (pose.act === 'attack') b.rect(9, 17, 4, 1, '#c04040');
  } else {
    b = new Buf(22, 24);
    b.rect(6, 15 + lift(0), 3, 6, dark); b.rect(13, 15 - lift(0), 3, 6, dark);
    b.sell(11, 13, 6, 5.5, fur, 1.15, 0.78);
    b.rect(9, 9, 4, 8, dark);
    const tw = walk >= 0 ? (walk % 2 ? 1 : -1) : 0;
    b.line(11, 18, 11 + tw * 2, 22, light); b.line(12, 18, 12 + tw * 2, 22, fur);
    b.sell(11, 6, 4.5, 3.8, fur, 1.18, 0.8);
    b.rect(6, 1, 3, 4, fur); b.rect(13, 1, 3, 4, fur);
    if (scarf) b.rect(7, 9, 8, 2, scarf);
  }
  b.outline(OUT);
  return b;
}

function rat(pose) {
  const b = new Buf(22, 14), walk = pose.walk ?? -1, fur = '#7a6658', dk = '#584538';
  const l = walk >= 0 ? walk % 2 : 0, lunge = pose.act === 'attack' ? 2 : 0;
  b.line(4, 9, 0, 11, '#c49a8a'); b.line(1, 11, 0, 12, '#c49a8a');
  b.rect(6 + l, 10, 2, 3, dk); b.rect(13 - l + lunge, 10, 2, 3, dk);
  b.sell(10 + lunge * 0.5, 8, 6.5, 3.6, fur, 1.18, 0.75);
  for (let k = 0; k < 4; k++) { b.rect(6 + k * 2, 3 - (k % 2), 1, 2, '#e8dcc0'); }
  b.sell(16 + lunge, 7, 3.4, 2.8, fur, 1.2, 0.8);
  b.rect(19 + lunge, 7, 2, 2, '#b88a80'); b.set(20 + lunge, 7, '#3a2020');
  b.rect(14 + lunge, 3, 2, 2, '#c08a80'); b.set(17 + lunge, 6, '#ff4030');
  if (pose.act === 'attack') { b.set(19 + lunge, 9, '#fff'); b.set(20 + lunge, 9, '#fff'); }
  b.outline(OUT);
  return b;
}

function wisp(f) {
  const b = new Buf(16, 20), o = [0, 1, 0, -1][f];
  for (let y = 0; y < 20; y++) for (let x = 0; x < 16; x++) {
    const cx = 8 + Math.sin(y * 0.45 + f) * 0.8 * (1 - y / 20) + (y < 8 ? o * (8 - y) / 8 : 0);
    const t = y < 10 ? (y - 1) / 9 : 1;
    const rx = y < 10 ? 5.5 * Math.sqrt(Math.max(0, t)) : 5.5 * Math.sqrt(Math.max(0, 1 - ((y - 10) / 8) ** 2));
    const d = Math.abs(x + 0.5 - cx) / Math.max(rx, 0.01);
    if (d > 1 || rx < 0.3) continue;
    b.set(x, y, d < 0.35 && y > 8 ? '#fffbe0' : d < 0.65 ? '#ffd04a' : d < 0.85 ? '#ff8a2a' : '#d4441e');
  }
  b.rect(5, 11, 2, 2, '#4a1408'); b.rect(9, 11, 2, 2, '#4a1408'); b.rect(7, 14, 2, 1, '#4a1408');
  return b;
}

function cindermaw(pose) {
  const b = new Buf(60, 42), walk = pose.walk ?? -1;
  const body = '#2e2629', dk = '#1e181b', hi = '#4a3e40';
  const lf = (k) => (walk >= 0 ? [0, 2, 0, -2][(walk + k) % 4] : 0);
  const pounce = pose.act === 'pounce', breath = pose.act === 'breath';
  const by = pounce ? -3 : 0;
  // tail
  for (let i = 0; i < 12; i++) b.sell(8 - i * 0.6, 20 - i * 0.9 + by, 2.6 - i * 0.12, 2.2 - i * 0.1, body);
  b.sell(1.5, 9 + by, 2.5, 3, '#ff8a2a'); b.set(1, 7 + by, '#ffd04a');
  // legs
  const legs = [[12, 0, dk], [17, 2, body], [36, 2, dk], [41, 0, body]];
  for (const [x, k, c] of legs) { const ox = pounce ? (x > 30 ? 3 : -3) : lf(k); b.rect(x + ox, 27 + by, 5, 10, c); b.rect(x + ox - 1, 36 + by, 7, 3, c); for (let i = 0; i < 3; i++) b.set(x + ox + i * 2, 39 + by, '#d8ccb0'); }
  b.sell(27, 23 + by, 17, 9, body, 1.2, 0.8);
  b.sell(40, 22 + by, 7, 8, hi, 1.1, 0.85);
  // glowing cracks
  const cr = [[14, 20, 20, 25], [20, 25, 24, 21], [28, 19, 33, 26], [33, 26, 36, 22]];
  for (const [x0, y0, x1, y1] of cr) b.line(x0, y0 + by, x1, y1 + by, '#ff7a2a');
  // mane spikes
  for (let i = 0; i < 9; i++) {
    const x = 22 + i * 3, h = 6 + ((i * 7) % 4) + (i > 4 ? 3 : 0);
    for (let k = 0; k < h; k++) { const w = Math.max(1, Math.round((h - k) / 3)); b.rect(x - w + 1 + Math.floor(k / 3), 16 - k + by, w, 1, k > h - 3 ? '#fff0a0' : k > h / 2 ? '#ffb040' : '#e0602a'); }
  }
  // head
  const hx = breath ? 2 : 0;
  b.sell(48 + hx, 17 + by, 8, 7, body, 1.2, 0.8);
  b.rect(52 + hx, 17 + by, 7, 5, hi);
  if (breath || pounce) { b.rect(52 + hx, 22 + by, 7, 3, dk); b.rect(53 + hx, 22 + by, 6, 1, '#ff9a30'); for (let i = 0; i < 3; i++) b.set(53 + hx + i * 2, 21 + by, '#f0e8d0'); }
  else { b.rect(52 + hx, 21 + by, 7, 2, dk); for (let i = 0; i < 3; i++) b.set(53 + hx + i * 2, 21 + by, '#f0e8d0'); }
  b.set(58 + hx, 17 + by, '#120e10');
  b.rect(49 + hx, 14 + by, 3, 2, '#ffe060'); b.set(50 + hx, 14 + by, '#fff');
  b.rect(44 + hx, 6 + by, 3, 6, body); b.rect(47 + hx, 7 + by, 2, 5, dk); b.set(45 + hx, 6 + by, '#ff8a2a');
  b.outline('#0e0a0c');
  return b;
}

// ---- props
function tree(kind, r) {
  if (kind === 'pine') {
    const b = new Buf(28, 50);
    b.rect(12, 38, 4, 11, '#5a3e2a'); b.rect(12, 38, 1, 11, '#7a5a3e');
    for (let t = 0; t < 4; t++) {
      const y0 = 4 + t * 9, w = 6 + t * 3;
      for (let y = 0; y < 13; y++) { const ww = Math.round((w * y) / 13) + 1; for (let x = -ww; x <= ww; x++) { const c = x < -ww / 3 ? '#4f8a48' : x > ww / 3 ? '#2a5232' : '#3a6e3e'; b.set(14 + x, y0 + y, r() < 0.08 ? '#5e9a56' : c); } }
    }
    b.outline(OUT); return b;
  }
  if (kind === 'dead') {
    const b = new Buf(26, 40);
    b.rect(11, 14, 4, 25, '#5e5450'); b.rect(11, 14, 1, 25, '#7a706a');
    b.line(12, 20, 4, 10, '#5e5450'); b.line(13, 18, 21, 8, '#5e5450'); b.line(5, 11, 3, 5, '#5e5450'); b.line(20, 9, 23, 4, '#5e5450'); b.line(13, 14, 13, 4, '#5e5450');
    b.outline(OUT); return b;
  }
  const b = new Buf(36, 50);
  const pal = kind === 'ash' ? ['#c4612e', '#d9843a', '#a8462a', '#e8b04a'] : ['#4f8a3c', '#62a048', '#3a6a30', '#86b85a'];
  b.rect(15, 30, 6, 19, '#5e4836'); b.rect(15, 30, 2, 19, '#7a624a'); b.rect(13, 46, 10, 3, '#5e4836');
  b.line(17, 34, 10, 26, '#5e4836'); b.line(19, 33, 26, 27, '#5e4836');
  const blobs = [[18, 14, 12, 10], [9, 22, 8, 7], [27, 22, 8, 7], [18, 25, 11, 6], [12, 10, 6, 6], [24, 11, 7, 6]];
  for (const [x, y, rx, ry] of blobs) b.sell(x, y, rx, ry, pal[0], 1.12, 0.78);
  for (let k = 0; k < 40; k++) { const x = 6 + r() * 24, y = 4 + r() * 26; if (b.alpha(x | 0, y | 0)) b.set(x, y, pick(r, pal)); }
  for (let k = 0; k < 10; k++) { const x = 8 + r() * 16, y = 5 + r() * 10; if (b.alpha(x | 0, y | 0)) b.set(x, y, shade(pal[3], 1.2)); }
  b.outline(OUT); return b;
}
function bush(berry) {
  const b = new Buf(18, 13);
  b.sell(9, 8, 8, 4.8, '#3f7234', 1.2, 0.72); b.sell(6, 6, 4, 3, '#4f8a3c'); b.sell(12, 6, 4, 3, '#477d36');
  if (berry) for (const [x, y] of [[5, 8], [10, 6], [13, 9], [8, 10]]) { b.set(x, y, '#c03a4a'); b.set(x, y - 1, '#ff8090'); }
  b.outline(OUT); return b;
}
function grassTuft(v) {
  const b = new Buf(10, 7);
  const c = v === 1 ? ['#7c8744', '#6d7b3c', '#a89a4a'] : ['#679a48', '#5a8a3e', '#86b85a'];
  for (let i = 0; i < 6; i++) { const x = 1 + i * 1.5, h = 3 + ((i * 5) % 4); b.line(x, 6, x + (i % 2 ? 1 : -1), 6 - h, c[i % 3]); }
  return b;
}
function flowers(r) {
  const b = new Buf(12, 8);
  for (let k = 0; k < 4; k++) { const x = 1 + k * 3, h = 3 + (k % 2) * 2; b.line(x, 7, x, 7 - h, '#4f8a3c'); const c = pick(r, ['#f2e6c9', '#e8b04a', '#d97a7a', '#b9a3e3']); b.set(x, 6 - h, c); b.set(x - 1, 7 - h, c); b.set(x + 1, 7 - h, c); b.set(x, 7 - h, '#fff8c0'); }
  return b;
}
function rock(big) {
  const b = new Buf(big ? 22 : 14, big ? 16 : 10);
  if (big) { b.sell(11, 10, 10, 6, '#7a7682', 1.2, 0.7); b.sell(7, 7, 5, 4, '#86828e', 1.15, 0.8); b.set(14, 5, '#4e6a3a'); b.set(15, 5, '#5d7a45'); }
  else { b.sell(7, 6, 6, 3.8, '#7a7682', 1.2, 0.7); }
  b.outline(OUT); return b;
}
function torchPost(f) {
  const b = new Buf(8, 22);
  b.rect(3, 6, 2, 16, '#5e4430'); b.rect(2, 5, 4, 2, '#3a2a1c');
  return b.outline(OUT);
}
function lanternPost() {
  const b = new Buf(12, 30);
  b.rect(5, 6, 2, 24, '#3a3440'); b.rect(3, 28, 6, 2, '#3a3440'); b.rect(5, 4, 5, 1, '#3a3440');
  b.rect(8, 5, 3, 5, '#2a2430'); b.rect(8, 6, 3, 3, '#ffd060');
  return b.outline(OUT);
}
function fence() {
  const b = new Buf(18, 12);
  b.rect(1, 2, 2, 10, '#7a5a3a'); b.rect(15, 2, 2, 10, '#7a5a3a'); b.rect(0, 4, 18, 2, '#8a6a46'); b.rect(0, 8, 18, 2, '#7a5a3a');
  return b.outline(OUT);
}
function sign() {
  const b = new Buf(14, 16);
  b.rect(6, 7, 2, 9, '#5e4430'); b.brect(1, 1, 12, 7, '#9a7448'); b.rect(3, 3, 8, 1, '#5a4028'); b.rect(3, 5, 6, 1, '#5a4028');
  return b.outline(OUT);
}
function barrel() { const b = new Buf(12, 15); b.sell(6, 8, 5, 6.5, '#8a5e3a', 1.2, 0.72); b.rect(1, 4, 10, 1, '#4a4048'); b.rect(1, 11, 10, 1, '#4a4048'); b.rect(3, 1, 6, 2, '#6a4a2e'); return b.outline(OUT); }
function crate() { const b = new Buf(14, 14); b.brect(1, 1, 12, 12, '#9a7448'); b.rect(1, 1, 12, 1, '#c09868'); b.line(2, 2, 11, 11, '#6a4a2e'); b.line(11, 2, 2, 11, '#6a4a2e'); return b.outline(OUT); }
function tent() {
  const b = new Buf(34, 26);
  for (let y = 0; y < 22; y++) { const w = Math.round(y * 0.75); for (let x = -w; x <= w; x++) b.set(17 + x, 3 + y, x < 0 ? '#8a6a52' : '#6e5440'); }
  for (let y = 10; y < 25; y++) { const w = Math.round((y - 10) * 0.35); for (let x = -w; x <= w; x++) b.set(17 + x, y, '#1e1418'); }
  b.line(17, 0, 17, 4, '#5e4430'); b.rect(15, 0, 4, 2, '#7a2a2a');
  return b.outline(OUT);
}
function bones() { const b = new Buf(16, 9); b.rect(2, 6, 9, 2, '#e0d4b8'); b.rect(1, 5, 2, 2, '#e0d4b8'); b.rect(10, 5, 2, 2, '#e0d4b8'); b.sell(12, 4, 3, 3, '#e8dcc0'); b.rect(11, 3, 1, 1, '#2a2020'); b.rect(13, 3, 1, 1, '#2a2020'); b.line(4, 3, 9, 6, '#d0c4a8'); return b.outline(OUT); }
function cage(broken) {
  const b = new Buf(26, 28);
  b.rect(1, 1, 24, 2, '#4a4048'); b.rect(1, 25, 24, 2, '#4a4048');
  for (let x = 2; x < 25; x += 4) { if (broken && (x === 10 || x === 14)) { b.rect(x, 1, 2, 5, '#6a6070'); b.rect(x, 21, 2, 4, '#6a6070'); continue; } b.rect(x, 3, 2, 22, '#6a6070'); b.set(x, 3, '#8a8090'); }
  b.rect(11, 0, 4, 1, '#4a4048');
  return b.outline(OUT);
}
function chest(open) {
  const b = new Buf(18, 16);
  b.brect(1, 6, 16, 9, '#8a5a2e'); b.rect(1, 10, 16, 1, '#c8a040');
  if (open) { b.brect(1, 1, 16, 5, '#6a4224'); b.rect(3, 6, 12, 2, '#ffe080'); }
  else { b.sell(9, 6, 8, 3.5, '#9a6634', 1.2, 0.8); b.rect(1, 6, 16, 1, '#c8a040'); }
  b.rect(8, 8, 2, 3, '#e8c050'); b.rect(1, 6, 1, 9, '#c8a040'); b.rect(16, 6, 1, 9, '#c8a040');
  return b.outline(OUT);
}
function campfire() {
  const b = new Buf(18, 9);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.sell(9 + Math.cos(a) * 7, 5 + Math.sin(a) * 2.6, 1.8, 1.4, '#7a7682'); }
  b.line(4, 6, 13, 3, '#6a4428'); b.line(4, 3, 13, 6, '#5a3820'); b.rect(7, 4, 4, 2, '#ff8030');
  return b.outline(OUT);
}
function anvil() { const b = new Buf(20, 14); b.rect(6, 8, 8, 5, '#3a3440'); b.rect(4, 12, 12, 2, '#2a2430'); b.brect(1, 3, 17, 5, '#5a5468', 1.3, 0.7); b.rect(17, 4, 3, 2, '#5a5468'); return b.outline(OUT); }
function forgeHearth() {
  const b = new Buf(26, 24);
  b.brect(1, 6, 24, 17, '#5a3e36', 1.15, 0.7); b.rect(5, 10, 16, 9, '#1a0e0a'); b.rect(6, 14, 14, 5, '#e0602a'); b.rect(8, 15, 10, 3, '#ffc050');
  b.rect(9, 0, 8, 7, '#4a3430');
  return b.outline(OUT);
}
function tome() { const b = new Buf(14, 20); b.rect(4, 9, 6, 11, '#6e6a76'); b.rect(2, 18, 10, 2, '#5a5662'); b.brect(1, 4, 12, 6, '#7a2a4a'); b.rect(6, 4, 2, 6, '#e8c050'); b.rect(2, 5, 4, 1, '#f0e0c0'); b.rect(8, 5, 4, 1, '#f0e0c0'); return b.outline(OUT); }
function brazier() { const b = new Buf(14, 18); b.rect(6, 8, 2, 8, '#4a4048'); b.rect(3, 15, 8, 3, '#4a4048'); b.sell(7, 6, 6, 3, '#5e5468', 1.2, 0.7); b.rect(3, 4, 8, 2, '#ff8030'); return b.outline(OUT); }
function statue() {
  const b = new Buf(18, 36);
  b.brect(2, 28, 14, 8, '#6e6a76'); b.rect(5, 12, 8, 16, '#8a8692'); b.sell(9, 9, 4, 4, '#8a8692'); b.rect(3, 14, 2, 10, '#8a8692');
  b.line(13, 14, 16, 4, '#8a8692'); b.rect(5, 26, 8, 2, '#5e5a66'); b.set(8, 8, '#3a3640'); b.set(10, 8, '#3a3640');
  for (let k = 0; k < 6; k++) b.set(5 + (k * 3) % 8, 14 + k * 2, '#5d7a45');
  return b.outline(OUT);
}
function shrine() {
  const b = new Buf(28, 22);
  b.brect(2, 12, 24, 10, '#8a8692', 1.15, 0.7); b.rect(4, 8, 20, 4, '#a6a2ae'); b.rect(10, 2, 8, 6, '#a6a2ae'); b.rect(13, 3, 2, 4, '#c8a040');
  for (const x of [5, 9, 19, 23]) { b.rect(x, 5, 1, 3, '#f4ecd8'); b.set(x, 4, '#ffd060'); }
  b.rect(6, 14, 16, 2, '#6a4a8a');
  return b.outline(OUT);
}
function pillarTop() { const b = new Buf(16, 6); return b; }
function grave() { const b = new Buf(12, 16); b.sell(6, 6, 5, 5, '#7a7682'); b.rect(1, 6, 10, 9, '#7a7682'); b.rect(1, 13, 10, 2, '#5e5a66'); b.rect(5, 4, 2, 6, '#5a5662'); b.rect(3, 6, 6, 1, '#5a5662'); return b.outline(OUT); }
function well() { const b = new Buf(22, 26); b.brect(1, 14, 20, 11, '#7a7682', 1.2, 0.7); b.rect(3, 14, 16, 3, '#1a2a3a'); b.rect(2, 3, 2, 12, '#5e4430'); b.rect(18, 3, 2, 12, '#5e4430'); b.rect(0, 1, 22, 3, '#8a3a2c'); b.rect(10, 4, 1, 8, '#c8b890'); b.rect(9, 11, 3, 3, '#6a4a2e'); return b.outline(OUT); }
function banner() {
  const b = new Buf(14, 34); b.rect(6, 0, 2, 34, '#5a4030'); b.rect(0, 2, 14, 2, '#6a4a34');
  b.rect(1, 4, 12, 18, '#b8302a'); b.rect(1, 4, 1, 18, '#d0483a'); b.rect(12, 4, 1, 18, '#8a2420');
  for (let y = 0; y < 9; y++) { const w = y < 5 ? y : 8 - y; b.rect(7 - w - 1, 8 + y, 1, 1, '#f0e8d8'); b.rect(7 + w, 8 + y, 1, 1, '#f0e8d8'); }
  b.rect(6, 11, 2, 3, '#f0e8d8'); b.rect(3, 5, 8, 1, '#f0e8d8'); b.rect(3, 20, 8, 1, '#f0e8d8');
  for (const x of [2, 5, 8, 11]) b.rect(x, 22, 1, 3, '#b8302a');
  return b.outline(OUT);
}

// ingredient nodes
function nodeSprite(kind) {
  let b;
  switch (kind) {
    case 'emberMoss': b = new Buf(16, 8); for (let k = 0; k < 18; k++) b.sell(2 + (k * 7) % 12, 4 + (k % 3), 2, 1.6, k % 3 ? '#c4402a' : '#ff8a3a'); b.set(5, 2, '#ffd060'); b.set(10, 3, '#ffd060'); break;
    case 'clay': b = new Buf(16, 9); b.sell(8, 6, 7, 3.5, '#b0683e', 1.2, 0.72); b.sell(6, 5, 3, 2, '#c87a4a'); break;
    case 'ash': b = new Buf(16, 9); b.sell(8, 6, 7, 3, '#8a8486', 1.2, 0.7); b.sell(9, 4, 3, 2, '#a09a9c'); b.set(6, 5, '#ff8a3a'); b.set(11, 6, '#e05a2a'); break;
    case 'rime': b = new Buf(14, 18); for (const [x, h, w] of [[4, 12, 3], [7, 16, 3], [10, 10, 2]]) { b.rect(x, 17 - h, w, h, '#8ad0f0'); b.rect(x, 17 - h, 1, h, '#e0f8ff'); b.set(x + 1, 16 - h, '#c8f0ff'); } break;
    case 'herb': b = new Buf(12, 12); for (let k = 0; k < 5; k++) { const a = -1.2 + k * 0.6; b.line(6, 11, 6 + Math.sin(a) * 5, 11 - Math.cos(a) * 7, '#5ab048'); } b.set(6, 3, '#f0f0a0'); b.set(4, 5, '#f0f0a0'); break;
    case 'amber': b = new Buf(16, 12); b.sell(8, 8, 7, 4, '#6e4e36', 1.15, 0.75); b.rect(2, 5, 12, 1, '#8a6a4a'); b.sell(6, 5, 2, 2.5, '#f0a030'); b.sell(10, 4, 1.6, 2, '#ffc050'); b.set(6, 4, '#fff0b0'); break;
    case 'quill': b = new Buf(22, 10); b.sell(11, 7, 10, 2.6, '#6e5038', 1.15, 0.75); b.sell(2, 7, 1.6, 2.4, '#a88460'); for (let k = 0; k < 9; k++) { const x = 4 + k * 2; b.line(x, 6, x + 2, 1 + (k % 3), k % 2 ? '#f0e8d8' : '#d8ccb0'); b.set(x + 2, 1 + (k % 3), '#1e1418'); } break;
    case 'water': b = new Buf(14, 10); b.sell(7, 6, 6, 3, '#5d93b8', 1.3, 0.8); b.set(5, 5, '#e0f8ff'); b.set(9, 6, '#e0f8ff'); break;
    case 'reedFiber': b = new Buf(14, 18); for (let k = 0; k < 6; k++) { const x = 2 + k * 2; b.line(x, 17, x + (k % 2 ? 1 : -1), 2 + (k % 3) * 2, k % 2 ? '#8aa04a' : '#6a8a3a'); } b.rect(3, 10, 9, 2, '#c8a860'); b.rect(6, 1, 2, 3, '#7a5232'); break;
    default: b = new Buf(8, 8); b.rect(0, 0, 8, 8, '#f0f');
  }
  return b.outline(OUT);
}

// effects
function glow() { const b = new Buf(32, 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const d = Math.hypot(x + 0.5 - 16, y + 0.5 - 16) / 16; if (d < 1) { const a = Math.pow(1 - d, 2); b.set(x, y, [255, 255, 255, Math.round(a * 255)]); } } return b; }
function shadowBlob() { const b = new Buf(32, 16); for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) { const d = Math.hypot((x + 0.5 - 16) / 16, (y + 0.5 - 8) / 8); if (d < 1) b.set(x, y, [10, 6, 16, Math.round(Math.min(1, (1 - d) * 2.2) * 150)]); } return b; }
function ringFx() { const b = new Buf(48, 48); b.ring(24, 24, 23, '#ffffff', 2); b.ring(24, 24, 19, [255, 255, 255, 90], 1); return b; }
function discFx() { const b = new Buf(48, 48); for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) { const d = Math.hypot(x + 0.5 - 24, y + 0.5 - 24) / 24; if (d < 1) b.set(x, y, [255, 255, 255, Math.round((0.25 + 0.75 * d * d) * 200)]); } return b; }
function magicCircle() {
  const b = new Buf(48, 48); b.ring(24, 24, 23, '#ffffff', 1); b.ring(24, 24, 18, '#ffffff', 1); b.ring(24, 24, 9, '#ffffff', 1);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, a2 = a + (Math.PI * 2) / 3; b.line(24 + Math.cos(a) * 18, 24 + Math.sin(a) * 18, 24 + Math.cos(a2) * 18, 24 + Math.sin(a2) * 18, [255, 255, 255, 180]); }
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; b.rect(24 + Math.cos(a) * 20.5 - 1, 24 + Math.sin(a) * 20.5 - 1, 2, 2, '#fff'); }
  return b;
}
function slashFx() {
  const b = new Buf(40, 40);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const dx = x + 0.5 - 20, dy = y + 0.5 - 20, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (a < -2.2 || a > 0.4) continue;
    const t = (a + 2.2) / 2.6, inner = 13 - t * 4, outer = 19;
    if (d > inner && d < outer) { const e = 1 - Math.abs((d - (inner + outer) / 2) / ((outer - inner) / 2)); b.set(x, y, [255, 255, 255, Math.round(Math.min(1, e * 1.6) * t * 255)]); }
  }
  return b;
}
function sparkFx() { const b = new Buf(7, 7); b.rect(3, 0, 1, 7, '#fff'); b.rect(0, 3, 7, 1, '#fff'); b.rect(2, 2, 3, 3, '#fff'); return b; }
function emberFx() { const b = new Buf(3, 3); b.rect(0, 1, 3, 1, '#fff'); b.rect(1, 0, 1, 3, '#fff'); return b; }
function fireballFx() { const b = new Buf(14, 14); b.ell(7, 7, 6.5, 6.5, '#ff6a20'); b.ell(7, 7, 4.5, 4.5, '#ffb040'); b.ell(6.5, 6.5, 2.5, 2.5, '#fff6c0'); return b; }
function rockFx() { const b = new Buf(12, 12); b.sell(6, 6, 5.5, 5, '#8a7a6a', 1.25, 0.7); b.set(4, 4, '#b0a090'); b.set(7, 8, '#5a4a3a'); return b.outline(OUT); }
function frostFx() { const b = new Buf(8, 18); for (let y = 0; y < 18; y++) { const w = y < 6 ? y / 2 : (18 - y) / 4; for (let x = -w; x <= w; x++) b.set(4 + x, y, Math.abs(x) < w / 2 ? '#e8faff' : '#7ac8f0'); } return b; }
function healFx() { const b = new Buf(9, 9); b.rect(3, 0, 3, 9, '#b0ffb0'); b.rect(0, 3, 9, 3, '#b0ffb0'); b.rect(4, 1, 1, 7, '#fff'); b.rect(1, 4, 7, 1, '#fff'); return b; }
function debrisFx() { const b = new Buf(5, 5); b.brect(0, 0, 5, 5, '#7a7682'); return b; }
function boneShard() { const b = new Buf(6, 6); b.rect(0, 2, 6, 2, '#e8dcc0'); b.set(0, 1, '#e8dcc0'); b.set(5, 4, '#e8dcc0'); return b.outline(OUT); }
function boltFx() { const b = new Buf(8, 32); let x = 4; for (let y = 0; y < 32; y++) { x += Math.round(Math.sin(y * 1.7) * 1.4); b.set(x, y, '#fff'); b.set(x + 1, y, '#bfe0ff'); b.set(x - 1, y, [180, 210, 255, 140]); } return b; }

// porcupine (Quillback); S scales detail for the Great Quillback
function porcupine(pose, S = 1, tint = null) {
  const b = new Buf(Math.round(28 * S), Math.round(20 * S)), P = (v) => v * S;
  const walk = pose.walk ?? -1, l = walk >= 0 ? (walk % 2) * S : 0, raised = pose.act === 'attack' ? 1 : 0, roll = pose.act === 'roll';
  const body = tint || '#5a4434', rr = rng(7 + walk + (raised ? 50 : 0));
  if (!roll) { b.rect(P(8) + l, P(15), P(2.4), P(4), '#2e221c'); b.rect(P(17) - l, P(15), P(2.4), P(4), '#2e221c'); }
  const cx = P(13), cy = P(13), rx = P(roll ? 10 : 9.5), ry = P(roll ? 6.5 : 5.5);
  const n = Math.round(34 * S);
  const quill = (a, L, dk) => {
    const bx = cx + Math.cos(a) * rx * 0.75, by = cy + Math.sin(a) * ry * 0.75;
    const tx = bx + Math.cos(a) * L, ty = by + Math.sin(a) * L, m = Math.ceil(L);
    for (let i = 0; i <= m; i++) b.set(bx + ((tx - bx) * i) / m, by + ((ty - by) * i) / m, i > m * 0.72 ? '#1e1418' : dk ? '#b8a88c' : '#e8dcc0');
  };
  for (let k = 0; k < n; k++) { const t = k / (n - 1); const a = roll ? t * Math.PI * 2 : Math.PI * (0.95 + t * 0.78) + (raised ? -0.05 : 0); quill(a, P(4 + raised * 3 + rr() * 2.5) * (roll ? 0.7 : 1), k % 3 === 0); }
  b.sell(cx, cy, rx, ry, body, 1.15, 0.72);
  for (let k = 0; k < n * 0.7; k++) { const a = Math.PI * (1.0 + rr() * 0.75), d = rr() * 0.9; b.set(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, rr() < 0.5 ? '#e8dcc0' : '#2a1e1a'); }
  if (!roll) {
    b.sell(P(22.5), P(14), P(3.6), P(3), '#6e5646', 1.15, 0.8);
    b.rect(P(25.5), P(13.5), P(1.5), P(1.5), '#1a1010');
    b.rect(P(22.5), P(12.5), P(1.2), P(1.2), '#120a0a'); b.set(P(22.5), P(12.5), '#ffffff');
    if (raised) b.rect(P(24), P(16), P(2), P(1), '#e8dcc0');
  }
  return b.outline(OUT);
}
// Old Thunderhide: the great round ox-spirit
function ox(pose) {
  const b = new Buf(72, 52), walk = pose.walk ?? -1, r = rng(99);
  const fur = '#5e402c', dark = '#3a271c', shag = '#76523a', horn = '#efe4c8';
  const lf = (k) => (walk >= 0 ? [0, 2, 0, -2][(walk + k) % 4] : 0);
  const charge = pose.act === 'charge', stomp = pose.act === 'stomp';
  const by = stomp ? -3 : 0;
  b.line(9, 24 + by, 4, 36 + by, dark); b.sell(4, 37 + by, 1.8, 2.6, '#2a1c14');
  const legs = [[15, 0, dark, 0], [22, 2, fur, 0], [45, 2, dark, 1], [52, 0, fur, 1]];
  for (const [x, k, c, front] of legs) {
    const up = stomp && front ? -8 : 0, ox2 = charge ? (front ? 2 : -2) : lf(k);
    b.rect(x + ox2, 35 + up, 6, 12, c); b.rect(x + ox2 - 1, 46 + up, 8, 3, '#241812');
  }
  b.sell(32, 30 + by, 22, 13, fur, 1.14, 0.78);
  b.sell(46, 23 + by, 14, 13, shag, 1.18, 0.74);
  for (let k = 0; k < 120; k++) { const x = 34 + r() * 24, y = 12 + r() * 22 + by; if (b.alpha(Math.floor(x), Math.floor(y + 4))) b.set(x, y, r() < 0.5 ? shade(shag, 1.25) : shade(shag, 0.7)); }
  // spirit lightning markings
  const zig = [[16, 26], [21, 31], [25, 26], [30, 32], [35, 27], [40, 33]];
  for (let i = 0; i < zig.length - 1; i++) b.line(zig[i][0], zig[i][1] + by, zig[i + 1][0], zig[i + 1][1] + by, '#9ae4ff');
  for (const [x, y] of zig) b.set(x, y + by - 1, '#e8fbff');
  const hx = charge ? 5 : 0, hy = charge ? 7 : stomp ? -2 : 0;
  b.sell(60 + hx, 31 + by + hy, 7.5, 7.5, dark, 1.2, 0.8);
  b.rect(57 + hx, 36 + by + hy, 7, 6, shag); for (let i = 0; i < 4; i++) b.set(57 + hx + i * 2, 42 + by + hy, shag);
  b.rect(64 + hx, 32 + by + hy, 5, 6, '#4a3428'); b.set(67 + hx, 34 + by + hy, '#120a08');
  b.rect(60 + hx, 28 + by + hy, 2, 2, '#9ae4ff'); b.set(60 + hx, 28 + by + hy, '#ffffff');
  // horns
  const H = [[56, 26], [53, 22], [52, 17], [55, 14], [58, 15]];
  for (let i = 0; i < H.length - 1; i++) { b.line(H[i][0] + hx, H[i][1] + by + hy, H[i + 1][0] + hx, H[i + 1][1] + by + hy, horn); b.line(H[i][0] + hx + 1, H[i][1] + by + hy, H[i + 1][0] + hx + 1, H[i + 1][1] + by + hy, shade(horn, 0.85)); }
  b.set(58 + hx, 14 + by + hy, '#3a2a20');
  return b.outline('#120a08');
}
function lodgePoles() { const b = new Buf(16, 14); for (const [x0, x1] of [[8, 2], [8, 14], [8, 5], [8, 11], [8, 8]]) b.line(x0, 13, x1, 0, '#4a3424'); return b; }
function spiritPole() {
  const b = new Buf(26, 54);
  b.rect(10, 8, 6, 46, '#6a4a34'); b.rect(10, 8, 2, 46, '#7e5c42');
  b.rect(1, 10, 24, 4, '#6a4a34'); b.rect(1, 10, 24, 1, '#8a6a4e');
  for (const x of [2, 6, 18, 22]) { b.rect(x, 11, 2, 2, '#9a3428'); }
  b.sell(13, 6, 6, 6, '#7e5c42', 1.15, 0.8); b.sell(10.5, 6, 2, 2, '#f0c040'); b.sell(15.5, 6, 2, 2, '#f0c040'); b.set(10, 6, '#1a1010'); b.set(15, 6, '#1a1010'); b.rect(12, 8, 2, 2, '#c08a3a');
  b.rect(9, 20, 8, 10, '#5e4230'); b.rect(10, 23, 2, 2, '#f0e8d8'); b.rect(14, 23, 2, 2, '#f0e8d8'); b.rect(11, 27, 4, 1, '#9a3428');
  for (let y = 33; y < 52; y += 5) { b.rect(10, y, 6, 2, y % 10 === 3 ? '#2a8a84' : '#9a3428'); }
  return b.outline(OUT);
}
function dryingRack() {
  const b = new Buf(30, 24);
  b.rect(2, 2, 2, 22, '#5e4430'); b.rect(26, 2, 2, 22, '#5e4430'); b.rect(0, 3, 30, 2, '#6e5038');
  for (let y = 5; y < 18; y++) { const w = 9 + Math.round(Math.sin(y * 0.6) * 1.5); b.rect(15 - w, y, w * 2, 1, y % 4 === 0 ? '#c4a47c' : '#d4b48a'); }
  b.rect(7, 9, 16, 1, '#9a3428'); b.rect(9, 12, 12, 1, '#2a8a84');
  return b.outline(OUT);
}
function canoe() {
  const b = new Buf(44, 12);
  for (let x = 0; x < 44; x++) { const t = Math.abs(x - 22) / 22; const top = Math.round(3 + t * t * -3 + 2), bot = Math.round(9 - t * 3); b.rect(x, top, 1, Math.max(1, bot - top), x % 9 === 0 ? '#2a2420' : '#ece4d4'); b.set(x, bot - 1, '#a89c88'); }
  b.rect(4, 4, 36, 1, '#6a4a30'); b.rect(14, 5, 1, 3, '#2a2420'); b.rect(30, 5, 1, 3, '#2a2420');
  return b.outline(OUT);
}
function woodpile() { const b = new Buf(24, 14); for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) { const x = 4 + i * 5 + row * 2.5, y = 10 - row * 4; b.sell(x, y, 2.6, 2.4, '#8a6a48', 1.2, 0.8); b.set(Math.round(x), Math.round(y), '#c4a070'); } return b.outline(OUT); }
function pots() { const b = new Buf(20, 14); b.sell(6, 8, 5, 5.5, '#b0683e', 1.2, 0.72); b.rect(4, 2, 4, 2, '#9a5a34'); b.rect(2, 7, 8, 1, '#2a1e1a'); b.sell(15, 10, 4, 3.8, '#c07848', 1.2, 0.72); b.rect(12, 9, 6, 1, '#f0e8d8'); return b.outline(OUT); }
function pot1() { const b = new Buf(12, 14); b.sell(6, 8, 5, 5.5, '#b0683e', 1.22, 0.7); b.rect(3, 1, 6, 2, '#9a5a34'); b.rect(4, 3, 4, 1, '#6a3a20'); b.rect(1, 7, 10, 1, '#2a1e1a'); for (let x = 2; x < 11; x += 3) b.set(x, 9, '#f0e8d8'); b.set(3, 5, '#e09a68'); return b.outline(OUT); }
function tallGrass() { const b = new Buf(16, 16), r = rng(91); for (let k = 0; k < 11; k++) { const x0 = 1 + k * 1.35, h = 8 + Math.floor(r() * 7), lean = (r() - 0.5) * 4; for (let y = 0; y < h; y++) { const x = Math.round(x0 + lean * (y / h) ** 2); b.set(x, 15 - y, y > h - 3 ? '#c8d878' : k % 3 === 0 ? '#4e7a2e' : k % 3 === 1 ? '#6a9a3a' : '#86ac46'); } } return b.outline(OUT); }
function lilyPad(v) { const b = new Buf(12, 9), r = rng(40 + v); b.sell(6, 4.5, 5, 3.6, '#4e8a3a', 1, 1); b.sell(6, 4.5, 3.5, 2.4, '#5d9a46', 1, 1); for (let k = 0; k < 3; k++) b.line(6, 4, 6 + (k - 1) * 3, 1 + (k % 2) * 6, '#3e7030'); b.set(5, 3, '#86b86a'); if (v === 1) { b.sell(4, 3, 1.6, 1.6, '#f4e8ee'); b.set(4, 3, '#f0c060'); b.set(3, 2, '#e8a8c0'); } if (r() < 0.5) b.set(9, 5, '#86b86a'); return b.outline('#1e3220'); }
function reeds(v) { const b = new Buf(12, 18), r = rng(70 + v); for (let k = 0; k < 7; k++) { const x0 = 1 + k * 1.5 + r(), h = 9 + Math.floor(r() * 8), lean = (r() - 0.5) * 3; for (let y = 0; y < h; y++) b.set(Math.round(x0 + lean * (y / h) ** 2), 17 - y, y > h - 2 ? '#a8c070' : k % 2 ? '#5e8a3a' : '#4a7430'); if (k % 3 === 1) { const tx = Math.round(x0 + lean), ty = 17 - h; b.rect(tx, ty, 1, 3, '#6a4a2a'); b.set(tx, ty - 1, '#5e8a3a'); } } return b.outline(OUT); }
function fish() { const b = new Buf(10, 6); b.sell(4, 3, 3.6, 1.8, '#8aa8b8', 1, 1); b.rect(1, 3, 6, 1, '#c8dce6'); b.set(8, 2, '#8aa8b8'); b.set(9, 1, '#6a8898'); b.set(9, 4, '#6a8898'); b.set(8, 3, '#6a8898'); b.set(2, 2, '#1b1422'); b.rect(3, 4, 3, 1, '#e8b0a0'); return b.outline(OUT); }
function potShard() { const b = new Buf(5, 4); b.rect(0, 1, 4, 2, '#b0683e'); b.set(4, 2, '#9a5a34'); b.set(1, 0, '#c07848'); return b.outline(OUT); }
function grassBlade() { const b = new Buf(3, 6); for (let y = 0; y < 6; y++) b.set(1 + (y > 3 ? 1 : 0), y, y < 2 ? '#c8d878' : '#6a9a3a'); return b; }
function basket() { const b = new Buf(14, 11); b.sell(7, 6, 6, 4.5, '#b89a5a', 1.15, 0.75); for (let x = 2; x < 13; x += 2) b.rect(x, 3, 1, 7, '#8a6a3a'); b.rect(1, 3, 12, 1, '#7a5a30'); b.sell(7, 3, 4, 1, '#e05a2a'); return b.outline(OUT); }
function stakeFence() { const b = new Buf(18, 18); for (let i = 0; i < 5; i++) { const x = 1 + i * 3.5, h = 14 + (i % 2) * 2; b.rect(x, 18 - h, 3, h, i % 2 ? '#6e5038' : '#7a5a40'); b.set(x + 1, 17 - h, '#7a5a40'); } b.rect(0, 9, 18, 1, '#c4a070'); return b.outline(OUT); }
function hollowHut() {
  const b = new Buf(34, 26);
  for (let y = 0; y < 22; y++) { const w = Math.round(y * 0.72); for (let x = -w; x <= w; x++) b.set(17 + x, 3 + y, (x + y) % 7 === 0 ? '#2a2026' : x < 0 ? '#4a3a3e' : '#3a2e32'); }
  for (let k = 0; k < 5; k++) { b.line(17, 2, 6 + k * 5.5, 24, '#e0d4b8'); }
  for (let y = 12; y < 25; y++) { const w = Math.round((y - 12) * 0.32); for (let x = -w; x <= w; x++) b.set(17 + x, y, '#120c10'); }
  b.sell(17, 3, 2.6, 2.4, '#e8dcc0'); b.set(16, 3, '#1a1010'); b.set(18, 3, '#1a1010');
  return b.outline(OUT);
}
function boulder() { const b = new Buf(28, 24); b.sell(14, 14, 13, 9.5, '#7a6e64', 1.22, 0.7); b.sell(10, 10, 6, 4, '#8c8076', 1.15, 0.85); b.line(14, 6, 17, 13, '#4a423c'); b.line(17, 13, 15, 20, '#4a423c'); b.set(20, 8, '#5d7a45'); b.set(21, 8, '#6b8a4c'); return b.outline(OUT); }
function bench() { const b = new Buf(22, 15); b.sell(9, 10, 8, 4.5, '#7a5a3e', 1.15, 0.75); b.sell(9, 7, 8, 2.5, '#a88460'); b.ring(9, 7, 4, '#8a6a48'); b.rect(12, 5, 8, 1, '#e8dcc0'); b.rect(19, 4, 2, 3, '#e8dcc0'); b.rect(3, 4, 5, 2, '#d8ccb0'); b.rect(14, 2, 1, 4, '#c8d4e0'); b.rect(14, 6, 1, 2, '#5a3a2a'); return b.outline(OUT); }
function quillArrow() { const b = new Buf(3, 18); for (let y = 0; y < 18; y++) { const c = y < 4 ? '#1e1418' : y % 3 === 0 ? '#c8b898' : '#f0e8d8'; b.set(1, y, c); if (y > 1 && y < 15) b.set(y % 2 ? 0 : 2, y, shade(c, 0.85)); } return b; }

// Crag Hawk (side view, wings beat through 4 frames)
function hawk(f, dive) {
  const b = new Buf(32, 24), br = '#7a5232', dk = '#4e3220', cream = '#ecdcb8';
  if (dive) {
    b.sell(16, 13, 9, 4, br, 1.15, 0.75); b.sell(18, 14, 5, 2.5, cream);
    b.line(6, 10, 22, 12, dk); b.line(7, 11, 23, 13, br);
  } else {
    const wy = [-7, -3, 3, -1][f % 4];
    for (let i = 0; i < 12; i++) { const t = i / 11; b.line(12 + i * 0.6, 12, 6 + i * 1.3, 12 + wy * (1 - t * 0.4), i % 3 === 0 ? dk : br); }
    b.sell(16, 13, 8, 4, br, 1.15, 0.75); b.sell(18, 14.5, 4.5, 2.5, cream);
    for (let i = 0; i < 4; i++) b.set(15 + i * 2, 14, '#a07850');
  }
  b.rect(4, 12, 5, 2, dk); b.rect(3, 13, 2, 2, cream);
  b.sell(24, 11, 3.5, 3, br, 1.2, 0.8); b.rect(27, 11, 2, 2, '#e8b040'); b.set(28, 13, '#e8b040');
  b.set(24, 10, '#f0d040'); b.set(24, 9, '#1a1010');
  b.rect(18, 17, 1, 3, '#e8b040'); b.rect(21, 17, 1, 3, '#e8b040');
  return b.outline(OUT);
}
// Stoneback: a mossy rock-shelled tortoise
function stoneback(pose) {
  const b = new Buf(30, 20), walk = pose.walk ?? -1, l = walk >= 0 ? walk % 2 : 0, atk = pose.act === 'attack';
  for (const [x, o] of [[8, l], [19, -l]]) b.rect(x + o, 14, 3, 5, '#5a6648');
  b.sell(14, 11, 11, 7, '#7a7470', 1.2, 0.7);
  for (const [x, y] of [[9, 8], [14, 6], [19, 8], [11, 12], [17, 12]]) { b.ring(x, y, 2.4, '#5e5854', 1); }
  for (let k = 0; k < 9; k++) b.set(6 + k * 2.2, 5 + (k % 3), '#5d7a45');
  const hx = atk ? 28 : 26;
  b.sell(hx - 2, 13, 3.5, 2.6, '#6a7858', 1.15, 0.8); b.set(hx - 1, 12, '#f0d040'); b.set(hx - 1, 11, '#1a1010');
  if (atk) b.rect(hx - 1, 14, 3, 1, '#2a1a1a');
  b.rect(2, 13, 3, 2, '#5a6648');
  return b.outline(OUT);
}
// The Storm Eagle: glowing spirit-bird of the peaks (from the key art)
function stormEagle(pose) {
  const b = new Buf(80, 58), f = pose.f || 0, perch = pose.act === 'perch', dive = pose.act === 'dive';
  const wing = '#4a98e0', wing2 = '#78c0f8', body = '#a8dcff', white = '#f0fbff', dk = '#2a5c9a';
  const cx = 40, cy = 30;
  if (!perch) {
    const lift = dive ? -14 : [-20, -10, 6, -4][f % 4];
    for (const side of [-1, 1]) for (let i = 0; i < 26; i++) {
      const t = i / 25, x = cx + side * (6 + i * 1.25), y = cy - 2 + lift * t * (dive ? 0.4 : 1) * (side < 0 ? 1 : 0.85);
      for (let k = 0; k < 9 - t * 4; k++) b.set(x, y + k, k < 2 ? white : k % 3 === 0 ? dk : t > 0.7 && k > 4 ? wing2 : wing);
      if (i % 4 === 0) b.line(x, y + 8 - t * 4, x + side * 2, y + 13 - t * 4, wing2);
    }
  } else {
    for (const side of [-1, 1]) b.sell(cx + side * 7, cy + 3, 6, 11, wing, 1.15, 0.75);
    b.rect(cx - 3, cy + 16, 2, 6, '#e8b040'); b.rect(cx + 2, cy + 16, 2, 6, '#e8b040');
  }
  b.sell(cx, cy + 2, 8, 11, body, 1.2, 0.8);
  b.sell(cx, cy + 4, 5, 7, white);
  for (let k = 0; k < 3; k++) b.ring(cx + (k - 1) * 4, cy + 4 + k * 3, 1.8, wing, 1);
  b.rect(cx - 3, cy + 12, 6, 6, wing); for (let i = 0; i < 4; i++) b.set(cx - 3 + i * 2, cy + 18, white);
  b.sell(cx + 6, cy - 10, 6, 5.5, white, 1.1, 0.85);
  b.rect(cx + 11, cy - 11, 5, 3, '#f0c040'); b.rect(cx + 14, cy - 9, 2, 2, '#c89020');
  b.rect(cx + 7, cy - 12, 2, 2, '#1a3050'); b.set(cx + 7, cy - 12, '#ffffff');
  b.line(cx + 2, cy - 14, cx - 2, cy - 18, wing2); b.line(cx + 4, cy - 15, cx + 1, cy - 20, wing2);
  return b.outline('#14284a');
}
function watchtower() {
  const b = new Buf(40, 84);
  for (const [x0, x1] of [[6, 10], [33, 29]]) b.line(x0, 83, x1, 26, '#6a4a30'), b.line(x0 + 1, 83, x1 + 1, 26, '#5a3e28');
  for (let y = 40; y < 82; y += 12) b.line(8 + (y - 40) * -0.05, y, 31, y + 10, '#5a3e28');
  b.brect(4, 22, 32, 6, '#7a5a3e', 1.15, 0.7); b.rect(4, 14, 2, 9, '#6a4a30'); b.rect(34, 14, 2, 9, '#6a4a30'); b.rect(4, 14, 32, 2, '#6a4a30');
  b.rect(6, 16, 28, 6, '#b8302a'); for (let x = 8; x < 33; x += 6) { b.set(x, 18, '#f0e8d8'); b.set(x + 1, 19, '#f0e8d8'); b.set(x, 20, '#f0e8d8'); }
  for (let y = 0; y < 14; y++) { const w = Math.round(y * 1.4) + 2; b.rect(20 - w, y + 1, w * 2, 1, y % 3 === 0 ? '#a88848' : '#c4a058'); }
  b.rect(19, 0, 2, 2, '#efe4c8');
  return b.outline(OUT);
}
function horns() { const b = new Buf(22, 12); for (const s of [-1, 1]) { const P = [[11 + s * 2, 11], [11 + s * 6, 8], [11 + s * 9, 4], [11 + s * 8, 1]]; for (let i = 0; i < 3; i++) { b.line(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], '#efe4c8'); b.line(P[i][0], P[i][1] + 1, P[i + 1][0], P[i + 1][1] + 1, '#c8b898'); } } b.rect(9, 9, 4, 3, '#6a4a30'); return b.outline(OUT); }
function featherShot() { const b = new Buf(5, 14); for (let y = 0; y < 14; y++) { const w = y < 3 ? 0 : y > 11 ? 0 : 2; b.rect(2 - w, y, 1 + w * 2, 1, y % 3 ? '#78c0f8' : '#f0fbff'); } b.rect(2, 0, 1, 14, '#ffffff'); return b; }
function stall() { const b = new Buf(34, 30); b.rect(3, 8, 2, 22, '#6a4a30'); b.rect(29, 8, 2, 22, '#6a4a30'); for (let x = 0; x < 34; x++) b.rect(x, 4 + Math.round(Math.abs(x - 17) * 0.12), 1, 6, x % 6 < 3 ? '#b8302a' : '#f0e8d8'); b.brect(2, 20, 30, 6, '#8a6a48'); b.sell(9, 19, 3, 2, '#b0683e'); b.rect(15, 17, 4, 3, '#e8dcc0'); b.sell(24, 19, 3, 2, '#f0a030'); return b.outline(OUT); }

// weapons (drawn pointing up, grip at bottom)
function weaponSprite(id) {
  let b;
  switch (id) {
    case 'quillKnife': b = new Buf(8, 22); for (let y = 1; y < 15; y++) { const w = y < 4 ? 0 : 1; b.rect(4 - w, y, 1 + w * 2, 1, y < 4 ? '#1e1418' : y % 3 ? '#f0e8d8' : '#c8b898'); } b.rect(2, 15, 4, 1, '#2a8a84'); b.rect(3, 16, 2, 5, '#6a4a2e'); b.set(3, 17, '#9a3428'); b.set(4, 19, '#2a8a84'); break;
    case 'fangHatchet': b = new Buf(12, 24); b.rect(5, 6, 2, 18, '#7a5a3a'); b.rect(5, 6, 1, 18, '#9a7a52'); for (let y = 2; y < 11; y++) { const w = Math.round(4 - Math.abs(y - 6) * 0.6); b.rect(6, y, Math.max(1, w + 1), 1, '#f0e8d0'); } b.rect(4, 7, 4, 2, '#9a3428'); b.rect(4, 20, 4, 1, '#2a8a84'); break;
    case 'boneBow': b = new Buf(12, 32); for (let y = 1; y < 31; y++) { const t = (y - 16) / 15, x = Math.round(3 + (1 - t * t) * 5); b.rect(x, y, 2, 1, y % 5 ? '#efe4c8' : '#c8b898'); } b.line(3, 1, 3, 30, '#d8d0c0'); b.rect(7, 14, 3, 4, '#9a3428'); b.set(8, 15, '#2a8a84'); break;
    case 'shellMaul': b = new Buf(14, 26); b.rect(6, 9, 2, 17, '#e8dcc0'); b.sell(7, 6, 6, 5.5, '#7a7470', 1.2, 0.7); b.ring(7, 6, 3, '#5e5854', 1); b.set(4, 3, '#5d7a45'); b.rect(5, 20, 4, 2, '#b8302a'); break;
    case 'stormBow': b = new Buf(12, 32); for (let y = 1; y < 31; y++) { const t = (y - 16) / 15, x = Math.round(3 + (1 - t * t) * 5); b.rect(x, y, 2, 1, y % 5 ? '#a8dcff' : '#f0fbff'); } b.line(3, 1, 3, 30, '#e8fbff'); b.rect(7, 14, 3, 4, '#2a5c9a'); b.set(9, 6, '#78c0f8'); b.set(9, 26, '#78c0f8'); break;
    case 'cinderLance': b = new Buf(8, 32); b.rect(3, 8, 2, 24, '#2e2629'); b.line(4, 0, 4, 8, '#ff8a2a'); b.rect(2, 3, 4, 5, '#3a3034'); b.set(4, 1, '#fff0a0'); b.set(4, 4, '#ffd060'); b.rect(2, 9, 4, 1, '#e0602a'); b.rect(2, 12, 4, 1, '#2a8a84'); break;
    case 'ironQuill': b = new Buf(8, 22); for (let y = 2; y < 16; y++) { const w = y < 5 ? 1 : 2; b.rect(4 - w + (y < 8 ? 1 : 0), y, w * 2 - (y < 5 ? 0 : 1), 1, y % 3 ? '#c8d4e0' : '#e8f0f8'); } b.set(4, 1, '#fff'); b.rect(1, 15, 6, 1, '#c8a040'); b.rect(3, 16, 2, 5, '#5a3a2a'); b.set(3, 21, '#c8a040'); b.line(5, 4, 6, 12, '#7ab8c8'); break;
    case 'boneClub': b = new Buf(10, 22); b.rect(4, 10, 2, 11, '#d8ccb0'); b.sell(5, 6, 4, 5.5, '#e8dcc0', 1.15, 0.75); b.set(3, 3, '#2a2020'); b.set(6, 5, '#2a2020'); b.rect(3, 17, 4, 2, '#6a4a2e'); break;
    case 'fangSaber': b = new Buf(10, 24); for (let y = 1; y < 17; y++) { const off = Math.round(Math.sin((y / 17) * Math.PI) * 2); b.rect(3 + off, y, 3 - (y < 3 ? 1 : 0), 1, y % 4 ? '#f0e8d0' : '#d8ccb0'); b.set(3 + off, y, '#fffaf0'); } b.rect(1, 17, 8, 1, '#8a5a3a'); b.rect(4, 18, 2, 5, '#4a3020'); break;
    case 'cinderPike': b = new Buf(8, 32); b.rect(3, 8, 2, 24, '#2e2629'); b.line(4, 0, 4, 8, '#ff8a2a'); b.rect(2, 3, 4, 5, '#3a3034'); b.set(4, 1, '#fff0a0'); b.set(4, 4, '#ffd060'); b.rect(2, 9, 4, 1, '#e0602a'); break;
    case 'heronSpear': b = new Buf(8, 34); b.rect(3, 9, 2, 25, '#8a6a4a'); b.rect(3, 9, 1, 25, '#a8865e'); for (let y = 0; y < 9; y++) { const w = y < 2 ? 1 : y < 6 ? 2 : 1; b.rect(4 - Math.floor(w / 2), y, w, 1, y % 2 ? '#d8d0b8' : '#efe8d4'); } b.rect(2, 9, 4, 2, '#5ab068'); b.set(5, 12, '#c8a860'); break;
    case 'kingsboneMaul': b = new Buf(16, 28); b.rect(7, 10, 2, 18, '#e0d4b8'); b.sell(8, 6, 7, 6, '#e8dcc0', 1.15, 0.75); b.rect(3, 4, 10, 1, '#c8a040'); b.set(5, 6, '#2a2020'); b.set(10, 6, '#2a2020'); b.set(8, 2, '#f0d060'); b.rect(6, 22, 4, 2, '#3a2a5a'); break;
    case 'frostfangBlade': b = new Buf(10, 28); for (let y = 1; y < 19; y++) { const off = Math.round(Math.sin((y / 19) * Math.PI) * 2); b.rect(3 + off, y, 3 - (y < 3 ? 1 : 0), 1, y % 4 ? '#c8e8ff' : '#f4fbff'); b.set(3 + off, y, '#8ab8e0'); } b.rect(1, 19, 8, 2, '#6a8aa8'); b.rect(4, 21, 2, 7, '#e8dcc0'); b.set(5, 27, '#5aa8e0'); break;
    default: b = new Buf(6, 16); b.rect(2, 0, 2, 16, '#ccc');
  }
  return b.outline(OUT);
}

// ---------------------------------------------------------------- ICONS (DOM data URLs)
export const icons = {};
const iconBufs = {};
function icon(name, fn) { const b = new Buf(16, 16); fn(b); b.outline(OUT); iconBufs[name] = b; icons[name] = b.canvas().toDataURL(); }
function buildIcons() {
  icon('ash', (b) => { b.sell(8, 10, 6, 4, '#8a8486', 1.25, 0.7); b.sell(8, 8, 3.5, 2.5, '#a09a9c'); b.set(6, 9, '#ff8a3a'); b.set(10, 10, '#e05a2a'); });
  icon('emberMoss', (b) => { for (let k = 0; k < 9; k++) b.sell(4 + (k * 5) % 9, 7 + (k % 3) * 2, 2.2, 1.8, k % 2 ? '#c4402a' : '#ff8a3a'); b.set(7, 6, '#ffe070'); });
  icon('clay', (b) => { b.sell(8, 9, 6, 4.5, '#b0683e', 1.25, 0.72); b.rect(6, 6, 4, 2, '#c87a4a'); });
  icon('boneDust', (b) => { b.rect(4, 4, 8, 9, '#c8b890'); b.rect(5, 3, 6, 1, '#8a7a5a'); b.rect(5, 7, 6, 5, '#f0e8d4'); b.set(7, 8, '#d0c4a8'); });
  icon('rime', (b) => { b.rect(5, 4, 3, 10, '#8ad0f0'); b.rect(8, 2, 3, 12, '#a0e0ff'); b.rect(5, 4, 1, 10, '#e0f8ff'); b.rect(8, 2, 1, 12, '#ffffff'); });
  icon('water', (b) => { b.rect(5, 6, 6, 8, '#5d93b8'); b.rect(6, 3, 4, 3, '#a8c8d8'); b.rect(6, 2, 4, 1, '#6a4a2e'); b.rect(6, 7, 2, 4, '#a0d8f0'); });
  icon('herb', (b) => { for (let k = 0; k < 5; k++) { const a = -1.2 + k * 0.6; b.line(8, 14, 8 + Math.sin(a) * 6, 14 - Math.cos(a) * 9, '#5ab048'); } b.set(8, 5, '#f0f0a0'); });
  icon('amber', (b) => { b.sell(8, 8, 5, 6, '#f0a030', 1.3, 0.7); b.set(6, 5, '#fff0b0'); b.set(9, 10, '#a85a10'); });
  icon('bone', (b) => { b.line(3, 12, 12, 3, '#e8dcc0'); b.line(4, 12, 13, 3, '#d0c4a8'); b.sell(3, 12, 2, 2, '#e8dcc0'); b.sell(13, 3, 2, 2, '#e8dcc0'); b.sell(2, 10, 1.5, 1.5, '#e8dcc0'); b.sell(11, 2, 1.5, 1.5, '#e8dcc0'); });
  icon('fang', (b) => { for (let y = 2; y < 14; y++) { const w = Math.max(1, Math.round((14 - y) / 3)); b.rect(7 - w + Math.round(Math.sin(y / 4)), y, w * 2, 1, '#f4ecd8'); } b.rect(5, 2, 6, 2, '#b07a5a'); });
  icon('hide', (b) => { b.sell(8, 8, 6.5, 5, '#8a6448', 1.2, 0.75); b.rect(2, 5, 2, 2, '#8a6448'); b.rect(12, 10, 2, 2, '#8a6448'); b.line(4, 8, 12, 8, '#6a4a34'); });
  icon('quill', (b) => { for (let i = 0; i < 13; i++) { b.set(2 + i, 14 - i, i > 10 ? '#1e1418' : i % 2 ? '#f0e8d8' : '#c8b898'); b.set(3 + i, 14 - i, i > 10 ? '#1e1418' : '#d8ccb0'); } });
  icon('oxBone', (b) => { b.rect(3, 6, 10, 4, '#efe4c8'); b.sell(3, 6, 2.2, 2.2, '#efe4c8'); b.sell(3, 10, 2.2, 2.2, '#efe4c8'); b.sell(13, 6, 2.2, 2.2, '#efe4c8'); b.sell(13, 10, 2.2, 2.2, '#efe4c8'); b.rect(4, 7, 8, 1, '#fff'); b.line(6, 9, 9, 7, '#9ae4ff'); });
  icon('thunderHorn', (b) => { const P = [[3, 14], [4, 9], [7, 5], [11, 3], [14, 4]]; for (let i = 0; i < P.length - 1; i++) { b.line(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], '#efe4c8'); b.line(P[i][0] + 1, P[i][1], P[i + 1][0] + 1, P[i + 1][1], '#c8b898'); } b.set(10, 7, '#9ae4ff'); b.set(11, 8, '#e8fbff'); b.set(9, 9, '#9ae4ff'); });
  icon('cinderHeart', (b) => { b.sell(8, 9, 5.5, 5, '#2e2629'); b.sell(8, 9, 3.5, 3.2, '#e0602a'); b.sell(7.5, 8.5, 1.8, 1.6, '#ffe070'); b.set(8, 3, '#ff8a2a'); b.set(5, 4, '#ff8a2a'); });
  // spells
  icon('fireball', (b) => { b.ell(8, 8, 6, 6, '#ff6a20'); b.ell(8, 8, 4, 4, '#ffb040'); b.ell(7, 7, 2, 2, '#fff6c0'); });
  icon('hardball', (b) => { b.sell(8, 8, 6, 6, '#8a7a6a', 1.3, 0.65); b.set(5, 5, '#c0b0a0'); b.line(6, 9, 10, 11, '#5a4a3a'); });
  icon('frostLance', (b) => { b.line(3, 13, 12, 3, '#7ac8f0'); b.line(4, 13, 13, 3, '#e8faff'); b.line(3, 12, 12, 2, '#a0e0ff'); b.rect(11, 2, 3, 3, '#ffffff'); });
  icon('sparkJolt', (b) => { b.line(10, 1, 5, 8, '#ffe060'); b.line(5, 8, 10, 8, '#ffe060'); b.line(10, 8, 5, 15, '#ffe060'); b.line(11, 1, 6, 8, '#fff8c0'); });
  icon('mend', (b) => { b.rect(6, 2, 4, 12, '#6ae06a'); b.rect(2, 6, 12, 4, '#6ae06a'); b.rect(7, 3, 1, 10, '#d0ffd0'); b.rect(3, 7, 10, 1, '#d0ffd0'); });
  // elements
  icon('el_fire', (b) => { b.ell(8, 10, 5, 4.5, '#ff6a20'); b.line(8, 2, 5, 8, '#ff6a20'); b.line(8, 2, 11, 8, '#ff6a20'); b.ell(8, 10, 2.5, 2.5, '#ffe070'); });
  icon('el_frost', (b) => { b.line(8, 1, 8, 15, '#a0e0ff'); b.line(1, 8, 15, 8, '#a0e0ff'); b.line(3, 3, 13, 13, '#e0f8ff'); b.line(13, 3, 3, 13, '#e0f8ff'); });
  icon('el_stone', (b) => { b.sell(8, 9, 6, 5, '#8a7a6a', 1.3, 0.7); b.rect(4, 6, 8, 1, '#a89a8a'); });
  icon('el_storm', (b) => { b.line(10, 1, 5, 8, '#ffe060'); b.line(5, 8, 10, 8, '#ffe060'); b.line(10, 8, 5, 15, '#ffe060'); });
  icon('el_none', (b) => { b.ring(8, 8, 5, '#6a6470', 2); });
  // weapons
  for (const w of ['quillKnife', 'boneClub', 'fangHatchet', 'cinderLance', 'boneBow', 'shellMaul', 'stormBow', 'heronSpear', 'kingsboneMaul', 'frostfangBlade']) {
    const src = weaponSprite(w); const b = new Buf(16, 16);
    // draw diagonally
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const i = (y * src.w + x) * 4; if (!src.d[i + 3]) continue; const t = y / src.h; const px = Math.round(2 + (1 - t) * 12 + (x - src.w / 2) * 0.7), py = Math.round(1 + t * 13 + (x - src.w / 2) * 0.7); b.set(px, py, [src.d[i], src.d[i + 1], src.d[i + 2], 255]); }
    icons['w_' + w] = b.canvas().toDataURL(); iconBufs['w_' + w] = b;
  }
  // powers
  icon('fangRush', (b) => { b.sell(8, 8, 6.5, 6.5, '#e0602a'); for (let k = 0; k < 3; k++) { b.line(3 + k * 3, 4, 7 + k * 3, 8, '#fff0a0'); b.line(7 + k * 3, 8, 3 + k * 3, 12, '#fff0a0'); } });
  icon('heartRoot', (b) => { b.sell(8, 7, 4.5, 4, '#d84a5a', 1.25, 0.65); b.sell(5.5, 5.5, 2.5, 2.5, '#e86a78'); b.sell(10.5, 5.5, 2.5, 2.5, '#e86a78'); for (let i = 0; i < 4; i++) { b.set(7 - i, 11 + i, '#8a6a3a'); b.set(9 + i * 0.6, 11 + i, '#8a6a3a'); } b.set(8, 2, '#5d9a3a'); b.set(9, 1, '#5d9a3a'); b.set(5, 5, '#ffd8dc'); });
  icon('berry', (b) => { for (const [x, y] of [[6, 9], [10, 9], [8, 12], [8, 7]]) { b.sell(x, y, 2.6, 2.6, '#8a3ab0', 1.3, 0.6); b.set(x - 1, y - 1, '#e8c8ff'); } b.line(8, 5, 8, 2, '#4e7a2e'); b.sell(10, 3, 2.5, 1.2, '#6a9a3a'); });
  icon('feather', (b) => { for (let i = 0; i < 12; i++) { const w = Math.round(Math.sin((i / 12) * Math.PI) * 3); for (let k = -w; k <= w; k++) b.set(3 + i + k * 0.3, 13 - i + k, i % 3 === 0 ? '#4e3220' : (k + i) % 4 === 0 ? '#ecdcb8' : '#7a5232'); } b.line(2, 14, 14, 2, '#ecdcb8'); });
  icon('shell', (b) => { b.sell(8, 9, 6.5, 5, '#7a7470', 1.25, 0.7); b.ring(6, 8, 2, '#5e5854', 1); b.ring(10, 9, 2, '#5e5854', 1); b.set(7, 5, '#5d7a45'); });
  icon('stormPlume', (b) => { for (let i = 0; i < 12; i++) { const w = Math.round(Math.sin((i / 12) * Math.PI) * 3); for (let k = -w; k <= w; k++) b.set(3 + i + k * 0.3, 13 - i + k, k === 0 ? '#ffffff' : '#78c0f8'); } b.set(12, 3, '#ffffff'); b.set(4, 6, '#e8fbff'); b.set(11, 10, '#e8fbff'); });
  icon('stormCall', (b) => { b.sell(8, 4, 6, 3, '#4a5a7a'); b.line(9, 6, 6, 10, '#a8f0ff'); b.line(6, 10, 9, 10, '#a8f0ff'); b.line(9, 10, 6, 15, '#ffffff'); b.set(3, 12, '#78c0f8'); b.set(13, 11, '#78c0f8'); });
  icon('necklace', (b) => { for (let k = 0; k < 9; k++) { const a = Math.PI * (0.1 + k * 0.1); b.set(8 + Math.cos(a) * 6, 3 + Math.sin(a) * 7, '#6a4a30'); } for (const [x, y] of [[4, 8], [8, 10], [12, 8]]) { b.rect(x, y, 1, 4, '#efe4c8'); b.set(x, y + 4, '#c8b898'); } b.set(6, 9, '#b8302a'); b.set(10, 9, '#2a9a94'); });
  icon('trade', (b) => { b.sell(5, 8, 3.5, 3.5, '#e8b040'); b.sell(11, 9, 3.5, 3.5, '#b8302a'); b.line(4, 13, 12, 13, '#efe4c8'); });
  icon('quillBurst', (b) => { b.sell(8, 8, 3, 3, '#5a4434'); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.line(8 + Math.cos(a) * 3, 8 + Math.sin(a) * 3, 8 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, k % 2 ? '#f0e8d8' : '#d8ccb0'); b.set(8 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, '#1e1418'); } });
  icon('thunderStomp', (b) => { b.ring(8, 10, 6.5, '#9ae4ff', 1); b.rect(5, 3, 6, 6, '#3a271c'); b.rect(4, 8, 8, 3, '#241812'); b.rect(7, 8, 2, 3, '#120a08'); b.set(2, 6, '#e8fbff'); b.set(14, 6, '#e8fbff'); });
  icon('leaf', (b) => { b.sell(8, 8, 4, 6.5, '#5ab048', 1.2, 0.7); b.line(8, 2, 8, 14, '#2a6a2a'); b.line(8, 14, 6, 15, '#6a4a2e'); });
  icon('locked', (b) => { b.sell(8, 8, 6.5, 6.5, '#2a2430'); b.rect(6, 6, 4, 6, '#4a4450'); b.rect(7, 4, 2, 3, '#4a4450'); b.set(8, 8, '#8a8490'); });
  icon('chest', (b) => { b.blit(chest(false), -1, 0); });
  icon('flask', (b) => { b.rect(6, 2, 4, 4, '#a8c8d8'); b.sell(8, 10, 5.5, 4.5, '#7a5ac8', 1.3, 0.7); b.rect(6, 1, 4, 1, '#6a4a2e'); b.set(6, 9, '#e0d0ff'); });
  // ---- UI glyphs, painted to match the world (no system symbols/emoji anywhere in the HUD)
  icon('ui_arrow', (b) => { // knapped flint arrowhead pointing right
    for (let x = 0; x < 12; x++) { const hw = Math.max(0, Math.round((11 - x) * 0.45)); for (let y = -hw; y <= hw; y++) b.set(3 + x, 8 + y, (x + y) % 3 === 0 ? '#c8c0b8' : y < 0 ? '#9a9098' : '#6e6670'); }
    b.rect(1, 7, 3, 3, '#7a5232'); b.set(0, 8, '#5a3a22'); b.set(4, 5, '#e8e0d8'); b.set(6, 6, '#e8e0d8');
  });
  icon('ui_pouch', (b) => { // fringed medicine bag on a strap: the ring menu
    b.line(4, 1, 6, 5, '#5a3a22'); b.line(12, 1, 10, 5, '#5a3a22'); b.rect(4, 1, 9, 1, '#5a3a22');
    b.brect(4, 5, 9, 7, '#b07a48', 1.2, 0.7); b.rect(4, 5, 9, 3, '#8a5a34'); b.rect(4, 8, 9, 1, '#5a3a22');
    b.set(7, 9, '#e04a3a'); b.set(8, 10, '#4ab0c8'); b.set(9, 9, '#e04a3a'); b.set(8, 8, '#f4ecd8');
    for (let x = 4; x < 13; x += 2) { b.set(x, 12, '#8a5a34'); b.set(x, 13, '#8a5a34'); b.set(x, 14, x % 4 === 0 ? '#f4ecd8' : '#8a5a34'); }
  });
  icon('ui_close', (b) => { for (let i = 0; i < 12; i++) { b.set(2 + i, 2 + i, '#e8dcc0'); b.set(3 + i, 2 + i, '#c8b898'); b.set(13 - i, 2 + i, '#e8dcc0'); b.set(14 - i, 2 + i, '#c8b898'); } b.rect(7, 7, 3, 3, '#b0303a'); });
  icon('ui_drum', (b) => { b.sell(8, 8, 6, 6, '#7a5232'); b.sell(8, 8, 5, 5, '#e8d8b0', 1.1, 0.85); b.line(3, 8, 13, 8, '#b0303a'); b.line(8, 3, 8, 13, '#b0303a'); b.sell(8, 8, 1.5, 1.5, '#4ab0c8'); });
  icon('ui_rattle', (b) => { b.sell(6, 6, 4, 4.2, '#c88a4a', 1.25, 0.7); for (const [x, y] of [[5, 5], [7, 7], [5, 8]]) b.set(x, y, '#f4ecd8'); b.line(9, 9, 14, 14, '#7a5232'); b.line(10, 9, 14, 13, '#5a3a22'); b.set(3, 3, '#e04a3a'); });
  icon('ui_sun', (b) => { b.sell(8, 8, 3.8, 3.8, '#f0c060', 1.2, 0.8); for (let k = 0; k < 8; k++) { const an = (k / 8) * Math.PI * 2; b.set(Math.round(8 + Math.cos(an) * 6.5), Math.round(8 + Math.sin(an) * 6.5), '#e8a040'); b.set(Math.round(8 + Math.cos(an) * 5.5), Math.round(8 + Math.sin(an) * 5.5), '#f0c060'); } });
  icon('ui_moon', (b) => { b.sell(8, 8, 5.5, 5.5, '#e8e0c8', 1.1, 0.8); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - 10.8, y - 6.2) < 4.6) b.clear(x, y); });
  icon('ui_ripple', (b) => { for (const [r, c] of [[6, '#4ab0c8'], [4, '#8ad0e0'], [2, '#d8f0f8']]) for (let k = 0; k < 40; k++) { const an = (k / 40) * Math.PI * 2; b.set(Math.round(8 + Math.cos(an) * r), Math.round(8 + Math.sin(an) * r * 0.75), c); } });
  icon('ui_lodge', (b) => { for (let y = 2; y < 14; y++) { const w = Math.round((y - 1) * 0.55); b.rect(8 - w, y, w * 2 + 1, 1, y === 9 ? '#b0303a' : y === 10 ? '#4ab0c8' : '#e8d8b0'); } b.rect(7, 11, 3, 3, '#3a2418'); b.line(6, 0, 8, 3, '#7a5232'); b.line(10, 0, 8, 3, '#7a5232'); });
  icon('ui_tome', (b) => { b.rect(3, 3, 10, 11, '#c8a878'); b.rect(3, 3, 10, 1, '#7a5232'); b.rect(3, 13, 10, 1, '#7a5232'); for (let y = 5; y < 12; y += 2) b.rect(5, y, 6, 1, '#7a4a2a'); b.set(11, 5, '#b0303a'); });
  icon('ui_stakes', (b) => { for (const x of [3, 7, 11]) { b.rect(x, 5, 2, 10, '#8a5a34'); b.set(x, 4, '#c8a878'); b.set(x + 1, 3, '#c8a878'); } b.rect(2, 9, 12, 1, '#5a3a22'); });
  icon('ui_check', (b) => { b.line(3, 8, 6, 12, '#9ee07a'); b.line(4, 8, 7, 12, '#7ac05a'); b.line(6, 12, 13, 3, '#9ee07a'); b.line(7, 12, 13, 4, '#7ac05a'); });
  icon('reedFiber', (b) => { for (let k = 0; k < 5; k++) b.line(4 + k * 2, 14, 5 + k * 2 + (k % 2), 2 + (k % 3), k % 2 ? '#8aa04a' : '#6a8a3a'); b.rect(3, 8, 11, 2, '#c8a860'); });
  icon('snapperPlate', (b) => { b.sell(8, 9, 7, 5, '#5e6a3e', 1.25, 0.7); for (const [x, y] of [[5, 8], [8, 6], [11, 8], [8, 11]]) b.ring(x, y, 1.6, '#3e4a2a', 1); b.set(6, 6, '#a8b878'); });
  icon('kingsbone', (b) => { b.line(3, 13, 13, 3, '#e8dcc0'); b.line(4, 13, 13, 4, '#c8bc9c'); b.sell(3, 13, 2, 2, '#e8dcc0'); b.sell(13, 3, 2, 2, '#e8dcc0'); b.rect(6, 7, 4, 1, '#c8a040'); b.set(8, 6, '#f0d060'); });
  icon('frostFang', (b) => { for (let y = 2; y < 14; y++) { const w = Math.max(1, Math.round((14 - y) * 0.35)); b.rect(8 - Math.floor(w / 2) + Math.round((y - 2) * 0.15), y, w, 1, y < 5 ? '#c8e8ff' : '#e8f4ff'); } b.set(8, 4, '#ffffff'); });
  icon('reedSeal', (b) => { b.sell(8, 8, 6, 6, '#3a8a52', 1.25, 0.7); b.ring(8, 8, 3.5, '#c8e8a0', 1); b.line(8, 4, 8, 12, '#c8e8a0'); });
  icon('boneSeal', (b) => { b.sell(8, 8, 6, 6, '#c8bc9c', 1.25, 0.7); b.ring(8, 8, 3.5, '#5a3a8a', 1); b.rect(6, 7, 4, 2, '#5a3a8a'); });
  icon('frostSeal', (b) => { b.sell(8, 8, 6, 6, '#5a98d0', 1.25, 0.7); b.ring(8, 8, 3.5, '#e8f8ff', 1); b.line(5, 5, 11, 11, '#e8f8ff'); b.line(11, 5, 5, 11, '#e8f8ff'); });
  icon('shellGuard', (b) => { b.sell(8, 9, 6.5, 6, '#4e6236', 1.25, 0.7); for (const [x, y] of [[6, 8], [10, 8], [8, 11], [8, 5]]) b.ring(x, y, 1.7, '#a8b878', 1); b.ring(8, 9, 7, '#8ae0ff', 1); });
  icon('frostHowl', (b) => { b.sell(6, 9, 4, 3.5, '#dfe8f4', 1.2, 0.75); b.rect(9, 8, 3, 2, '#dfe8f4'); b.set(5, 8, '#1a1010'); for (let k = 0; k < 3; k++) b.ring(12, 9, 2 + k * 1.6, k % 2 ? '#8ad0f0' : '#e8f8ff', 1); });
  icon('quillStorm', (b) => { for (let k = 0; k < 10; k++) { const a = k * 0.63, r = 1.5 + k * 0.6; b.line(8 + Math.cos(a) * r, 8 + Math.sin(a) * r, 8 + Math.cos(a) * (r + 2), 8 + Math.sin(a) * (r + 2), k % 2 ? '#e8dcc0' : '#c8302a'); } b.sell(8, 8, 2, 2, '#ff8a3a'); });
  icon('ui_fire', (b) => { b.sell(8, 10, 4, 4.5, '#ff8a3a', 1.3, 0.75); b.sell(8, 7, 2.5, 4, '#ffd060'); b.set(8, 3, '#ff8a3a'); });
  icon('paw', (b) => { b.sell(8, 10, 3.5, 3, '#e8dcc0'); for (const [x, y] of [[4, 6], [7, 4], [10, 4], [12, 7]]) b.sell(x, y, 1.6, 1.8, '#e8dcc0'); });
  icon('candle', (b) => { b.rect(6, 6, 4, 9, '#f4ecd8'); b.rect(6, 6, 1, 9, '#fff'); b.rect(7, 3, 2, 3, '#ff9a30'); b.set(7, 2, '#ffe070'); });
}

// ---------------------------------------------------------------- BUILD
export function buildSpriteAtlas() {
  const atlas = new Atlas(2048);
  const add = (n, b) => { if (!atlas.frames[n]) atlas.add(n, OVR.sprites[n] || b); };
  const beads = ['#c8402a', '#2a9a94', '#f0e8d8', '#1e1820', '#e8b040'];
  const chars = {
    quill: { skin: '#d09a70', hair: '#5a3a24', spiky: true, ponytail: true, braidTie: '#c8302a', top: '#8a6444', sleeve: '#9a7050', trim: '#5a3e2a', legs: '#5a4434', boots: '#6a4a30', fur: '#ece4d4', cloak: '#b8302a', cloakPat: '#f0e8d8', beads: ['#c8302a', '#f0e8d8', '#2a9a94'], quiver: '#6a4a2e' },
    willow: { skin: '#b88058', hair: '#241a22', braids: true, braidTie: '#2a9a94', top: '#5e7a52', robe: '#4e6a46', trim: '#c8a040', beads, fringe: true, satchel: '#8a6a3a', boots: '#5a3e2a' },
    elder: { skin: '#a8785a', hair: '#d8d4d0', braids: true, braidTie: '#9a3428', top: '#7a4a3a', robe: '#6a3e32', trim: '#c8a040', beads, cloak: '#8a5a40', boots: '#4a3020' },
    smith: { skin: '#a06a48', hair: '#241a1a', longHair: true, top: '#8a6a48', sleeve: '#a06a48', apron: '#5a3e2a', legs: '#6a5038', boots: '#4a3020', headband: '#c8402a', beads: ['#e8dcc0', '#9a3428'] },
    villager: { skin: '#c08860', hair: '#2a1e1a', braids: true, braidTie: '#e8b040', top: '#9a6a48', robe: '#8a5c3e', trim: '#2a9a94', beads, fringe: true, boots: '#4a3020' },
    villager2: { skin: '#b07a58', hair: '#1e1a1a', top: '#a88860', legs: '#7a5c40', boots: '#4a3020', headband: '#e8b040', fringe: true },
    hunter: { skin: '#b07a58', hair: '#2a1e1a', ponytail: true, braidTie: '#b8302a', top: '#7a5a3e', sleeve: '#7a5a3e', legs: '#5a4434', boots: '#5a3e2a', fur: '#ece4d4', cloak: '#5a6a4a', quiver: '#6a4a2e', beads: ['#b8302a', '#f0e8d8'] },
    trader: { skin: '#c08860', hair: '#8a8480', braids: true, braidTie: '#e8b040', top: '#b8302a', robe: '#8a2420', trim: '#f0e8d8', beads, fringe: true, boots: '#4a3020', satchel: '#8a6a3a' },
    bonewalker: { skeleton: true, skin: '#e8dcc0', hair: '#000', top: '#000', legs: '#d8ccb0', boots: '#b8ac90', rag: '#4a3a3e', helm: null },
    bonecaptain: { skeleton: true, skin: '#e0d0b0', hair: '#000', top: '#000', legs: '#d0c4a8', boots: '#a89c80', rag: '#2a3a6a', helm: '#4a3a3e' },
  };
  for (const [name, o] of Object.entries(chars)) {
    for (const dir of ['down', 'up', 'side']) {
      for (let f = 0; f < 2; f++) add(`${name}_${dir}_idle${f}`, humanoid(o, dir, { act: 'idle', bob: f }));
      for (let f = 0; f < 4; f++) add(`${name}_${dir}_walk${f}`, humanoid(o, dir, { act: 'walk', walk: f, bob: f % 2 }));
      add(`${name}_${dir}_attack`, humanoid(o, dir, { act: 'attack' }));
      add(`${name}_${dir}_cast`, humanoid(o, dir, { act: 'cast' }));
      add(`${name}_${dir}_hurt`, humanoid(o, dir, { act: 'hurt' }));
    }
  }
  const bone = { fur: '#8e8c94', chest: '#ece6da', scarf: '#c0302a', eye: '#e8b040' };
  for (const dir of ['down', 'up', 'side']) {
    for (let f = 0; f < 2; f++) add(`bone_${dir}_idle${f}`, wolf(bone, dir, { act: 'idle' }));
    for (let f = 0; f < 4; f++) add(`bone_${dir}_walk${f}`, wolf(bone, dir, { act: 'walk', walk: f }));
    add(`bone_${dir}_attack`, wolf(bone, dir, { act: 'attack' }));
    add(`bone_${dir}_hurt`, wolf(bone, dir, { act: 'idle' }));
    add(`bone_${dir}_cast`, wolf(bone, dir, { act: 'idle' }));
  }
  for (let f = 0; f < 2; f++) add(`rat_side_idle${f}`, rat({}));
  for (let f = 0; f < 4; f++) add(`rat_side_walk${f}`, rat({ walk: f }));
  add('rat_side_attack', rat({ act: 'attack' })); add('rat_side_hurt', rat({}));
  for (let f = 0; f < 4; f++) add(`wisp_${f}`, wisp(f));
  for (const [nm, S, tint] of [['quillback', 1, null], ['quillking', 2, '#4a3426']]) {
    for (let f = 0; f < 2; f++) add(`${nm}_side_idle${f}`, porcupine({}, S, tint));
    for (let f = 0; f < 4; f++) add(`${nm}_side_walk${f}`, porcupine({ walk: f }, S, tint));
    add(`${nm}_side_attack`, porcupine({ act: 'attack' }, S, tint)); add(`${nm}_side_hurt`, porcupine({}, S, tint)); add(`${nm}_side_roll`, porcupine({ act: 'roll' }, S, tint));
  }
  for (let f = 0; f < 2; f++) add(`thunderhide_side_idle${f}`, ox({}));
  for (let f = 0; f < 4; f++) add(`thunderhide_side_walk${f}`, ox({ walk: f }));
  add('thunderhide_side_charge', ox({ act: 'charge' })); add('thunderhide_side_stomp', ox({ act: 'stomp' })); add('thunderhide_side_hurt', ox({}));
  for (let f = 0; f < 4; f++) add(`hawk_side_walk${f}`, hawk(f));
  for (let f = 0; f < 2; f++) add(`hawk_side_idle${f}`, hawk(f * 2));
  add('hawk_side_attack', hawk(0, true)); add('hawk_side_hurt', hawk(1));
  for (let f = 0; f < 2; f++) add(`stoneback_side_idle${f}`, stoneback({}));
  for (let f = 0; f < 4; f++) add(`stoneback_side_walk${f}`, stoneback({ walk: f }));
  add('stoneback_side_attack', stoneback({ act: 'attack' })); add('stoneback_side_hurt', stoneback({}));
  for (let f = 0; f < 4; f++) add(`stormEagle_side_walk${f}`, stormEagle({ f }));
  for (let f = 0; f < 2; f++) add(`stormEagle_side_idle${f}`, stormEagle({ f: f * 2 + 1 }));
  add('stormEagle_side_dive', stormEagle({ act: 'dive' })); add('stormEagle_side_perch', stormEagle({ act: 'perch' })); add('stormEagle_side_hurt', stormEagle({ act: 'perch' })); add('stormEagle_side_attack', stormEagle({ f: 0 }));
  add('watchtower', watchtower()); add('horns', horns()); add('featherShot', featherShot()); add('stall', stall());
  add('lodgePoles', lodgePoles()); add('spiritPole', spiritPole()); add('dryingRack', dryingRack()); add('canoe', canoe()); add('woodpile', woodpile()); add('pots', pots()); add('basket', basket()); add('pot1', pot1()); add('lily0', lilyPad(0)); add('lily1', lilyPad(1)); add('reeds0', reeds(0)); add('reeds1', reeds(1)); add('fish', fish()); add('tallgrass', tallGrass()); add('potShard', potShard()); add('grassBlade', grassBlade());
  add('stakes', stakeFence()); add('hut', hollowHut()); add('boulder', boulder()); add('bench', bench()); add('arrow', quillArrow());
  for (let f = 0; f < 2; f++) add(`cindermaw_side_idle${f}`, cindermaw({}));
  for (let f = 0; f < 4; f++) add(`cindermaw_side_walk${f}`, cindermaw({ walk: f }));
  add('cindermaw_side_pounce', cindermaw({ act: 'pounce' }));
  add('cindermaw_side_breath', cindermaw({ act: 'breath' }));
  add('cindermaw_side_hurt', cindermaw({}));
  // ---- Act II creatures (painted from the Act I painters, recoloured / doubled)
  const frostFur = { fur: '#9aaec8', chest: '#dce6f2', eye: '#60c8ff' }, maneFur = { fur: '#a8bcd6', chest: '#eef4fa', eye: '#7ad8ff', scarf: '#3a78c0' };
  for (const dir of ['down', 'up', 'side']) {
    for (let f = 0; f < 2; f++) add(`frostwolf_${dir}_idle${f}`, wolf(frostFur, dir, { act: 'idle' }));
    for (let f = 0; f < 4; f++) add(`frostwolf_${dir}_walk${f}`, wolf(frostFur, dir, { act: 'walk', walk: f }));
    add(`frostwolf_${dir}_attack`, wolf(frostFur, dir, { act: 'attack' })); add(`frostwolf_${dir}_hurt`, wolf(frostFur, dir, { act: 'idle' }));
  }
  for (let f = 0; f < 2; f++) add(`frostmane_side_idle${f}`, scale2x(wolf(maneFur, 'side', { act: 'idle' })));
  for (let f = 0; f < 4; f++) add(`frostmane_side_walk${f}`, scale2x(wolf(maneFur, 'side', { act: 'walk', walk: f })));
  add('frostmane_side_attack', scale2x(wolf(maneFur, 'side', { act: 'attack' }))); add('frostmane_side_hurt', scale2x(wolf(maneFur, 'side', { act: 'idle' })));
  for (let f = 0; f < 4; f++) { add(`fenwisp_${f}`, recolor(wisp(f), RAMP.fenWisp)); add(`shade_${f}`, recolor(wisp(f), RAMP.shade)); add(`frostwisp_${f}`, recolor(wisp(f), RAMP.frostWisp)); }
  for (let f = 0; f < 4; f++) add(`rimehawk_side_walk${f}`, recolor(hawk(f), RAMP.rime, 0.05));
  for (let f = 0; f < 2; f++) add(`rimehawk_side_idle${f}`, recolor(hawk(f * 2), RAMP.rime, 0.05));
  add('rimehawk_side_attack', recolor(hawk(0, true), RAMP.rime, 0.05)); add('rimehawk_side_hurt', recolor(hawk(1), RAMP.rime, 0.05));
  for (let f = 0; f < 2; f++) add(`toad_side_idle${f}`, toad({}));
  for (let f = 0; f < 4; f++) add(`toad_side_walk${f}`, toad({ walk: f }));
  add('toad_side_attack', toad({ act: 'attack' })); add('toad_side_hurt', toad({}));
  for (const [nm, ramp, big] of [['bogback', RAMP.bog, false], ['mossback', RAMP.moss, true]]) {
    const P = (p) => { const s = recolor(stoneback(p), ramp, 0.05); return big ? scale2x(s) : s; };
    for (let f = 0; f < 2; f++) add(`${nm}_side_idle${f}`, P({}));
    for (let f = 0; f < 4; f++) add(`${nm}_side_walk${f}`, P({ walk: f }));
    add(`${nm}_side_attack`, P({ act: 'attack' })); add(`${nm}_side_hurt`, P({}));
    add(`${nm}_side_hide`, big ? scale2x(shellOnly(recolor(stoneback({}), ramp, 0.05))) : shellOnly(recolor(stoneback({}), ramp, 0.05)));
  }
  for (let f = 0; f < 2; f++) add(`ashhound_side_idle${f}`, recolor(cindermaw({}), RAMP.ash, 0.04));
  for (let f = 0; f < 4; f++) add(`ashhound_side_walk${f}`, recolor(cindermaw({ walk: f }), RAMP.ash, 0.04));
  add('ashhound_side_attack', recolor(cindermaw({ act: 'pounce' }), RAMP.ash, 0.04)); add('ashhound_side_hurt', recolor(cindermaw({}), RAMP.ash, 0.04));
  const king = { skeleton: true, skin: '#e8dcc0', hair: '#000', top: '#000', legs: '#d8ccb0', boots: '#a89c80', rag: '#3a2a5a', helm: '#c8a040', cloak: '#3a2a5a' };
  for (const dir of ['down', 'up', 'side']) {
    for (let f = 0; f < 2; f++) add(`barrowKing_${dir}_idle${f}`, scale2x(humanoid(king, dir, { act: 'idle', bob: f })));
    for (let f = 0; f < 4; f++) add(`barrowKing_${dir}_walk${f}`, scale2x(humanoid(king, dir, { act: 'walk', walk: f, bob: f % 2 })));
    for (const act of ['attack', 'cast', 'hurt']) add(`barrowKing_${dir}_${act}`, scale2x(humanoid(king, dir, { act })));
  }
  const QE = (p) => recolor(porcupine(p, 3, '#2a1e2e'), RAMP.eater, 0.04);
  for (let f = 0; f < 2; f++) add(`quillEater_side_idle${f}`, QE({}));
  for (let f = 0; f < 4; f++) add(`quillEater_side_walk${f}`, QE({ walk: f }));
  add('quillEater_side_attack', QE({ act: 'attack' })); add('quillEater_side_hurt', QE({})); add('quillEater_side_roll', QE({ act: 'roll' }));
  // Act II props
  add('stele0', stele(0)); add('stele1', stele(1)); add('brazierCold', brazierCold()); add('crystal', crystal()); add('mushroom0', mushroom(0)); add('mushroom1', mushroom(1)); add('lavaRock', lavaRock());
  for (const k of ['reed', 'bone', 'frost']) add('seal_' + k, sealPillar(k));
  add('tree_snow0', snowify(tree('pine', rng(41)))); add('tree_snow1', snowify(tree('pine', rng(42)))); add('tree_snowdead', snowify(tree('dead', rng(43)), 1));
  add('rock_snow', snowify(rock(true))); add('node_reedFiber', nodeSprite('reedFiber'));
  // props
  const r = rng(77);
  for (let v = 0; v < 3; v++) { add('tree_ash' + v, tree('ash', rng(10 + v))); add('tree_green' + v, tree('green', rng(20 + v))); }
  add('tree_pine0', tree('pine', rng(31))); add('tree_pine1', tree('pine', rng(32))); add('tree_dead0', tree('dead', r));
  add('bush0', bush(false)); add('bush1', bush(true));
  add('tuft0', grassTuft(0)); add('tuft1', grassTuft(1)); add('flowers0', flowers(rng(5))); add('flowers1', flowers(rng(6)));
  add('rock0', rock(false)); add('rock1', rock(true));
  add('torch', torchPost()); add('lantern', lanternPost()); add('fence', fence()); add('sign', sign()); add('barrel', barrel()); add('crate', crate());
  add('tent', tent()); add('bones', bones()); add('cage', cage(false)); add('cage_broken', cage(true)); add('chest', chest(false)); add('chest_open', chest(true));
  add('campfire', campfire()); add('anvil', anvil()); add('forge', forgeHearth()); add('tome', tome()); add('brazier', brazier()); add('statue', statue()); add('shrine', shrine());
  add('grave', grave()); add('well', well()); add('banner', banner());
  for (const k of ['emberMoss', 'clay', 'ash', 'rime', 'herb', 'amber', 'water', 'quill']) add('node_' + k, nodeSprite(k));
  // fx
  add('glow', glow()); add('shadow', shadowBlob()); add('ring', ringFx()); add('disc', discFx()); add('magic', magicCircle()); add('slash', slashFx());
  add('spark', sparkFx()); add('ember', emberFx()); add('fireball', fireballFx()); add('rockball', rockFx()); add('frost', frostFx()); add('heal', healFx()); add('debris', debrisFx()); add('boneShard', boneShard()); add('bolt', boltFx());
  for (const w of ['quillKnife', 'boneClub', 'fangHatchet', 'cinderLance', 'boneBow', 'shellMaul', 'stormBow', 'heronSpear', 'kingsboneMaul', 'frostfangBlade']) add('wpn_' + w, weaponSprite(w));
  buildIcons();
  for (const [k, b] of Object.entries(iconBufs)) add('icon_' + k, b);
  // brand-new sprites from the studio, and studio-painted icons for the HUD
  for (const [n, b] of Object.entries(OVR.sprites)) {
    add(n, b);
    if (n.startsWith('icon_')) { const c = document.createElement('canvas'); c.width = b.w; c.height = b.h; c.getContext('2d').putImageData(new ImageData(b.d, b.w, b.h), 0, 0); icons[n.slice(5)] = c.toDataURL(); }
  }
  Object.assign(frames, atlas.frames);
  spriteAtlas = atlas;
  // portraits (head crops) for HUD
  for (const n of ['quill', 'willow', 'bone', 'elder', 'smith', 'hunter', 'trader']) {
    const f = frames[`${n}_down_idle0`];
    const c = document.createElement('canvas'); c.width = 16; c.height = 16;
    const cx = c.getContext('2d'); cx.imageSmoothingEnabled = false;
    cx.drawImage(atlas.canvas, f.x + (f.w - 16) / 2, f.y + (n === 'bone' ? 6 : 4), 16, 16, 0, 0, 16, 16);
    icons['portrait_' + n] = c.toDataURL();
  }
  return atlas;
}
export const getSpriteAtlas = () => spriteAtlas;
