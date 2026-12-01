// Map Editor: paint and populate the game's regions, make new ones, check them in 3D and playtest.
// Regions are edited as baked data (the same format World.serialize() writes); Export -> data/world.json.
import { $, $$, el, toast, form, confirmBox, exportDialog, pickFile } from './common.js';
import { buildTileAtlas, buildSpriteAtlas, frames, tileVariant } from '../art.js';
import { World, SURF } from '../world.js';
import { REGIONS, ENV } from '../regions.js';
import { fetchJSON, readLocal, mergeWorld, mergeAssets, applyAssets, DEV_WORLD, DEV_ASSETS, emptyWorld, emptyAssets } from '../content.js';
import { ITEMS, ENEMIES, FORMULAS } from '../data.js';
import { Renderer } from '../renderer.js';
import { clamp, rng } from '../math.js';

// ---------------------------------------------------------------- content
const CODE = { ...REGIONS }; // regions as written in regions.js (for "revert")
await applyAssets(mergeAssets((await fetchJSON('../data/assets.json')) || emptyAssets(), readLocal(DEV_ASSETS)));
const tAtlas = buildTileAtlas(), sAtlas = buildSpriteAtlas();
const committed = (await fetchJSON('../data/world.json')) || emptyWorld();
const edits = mergeWorld(committed, readLocal(DEV_WORLD)).regions; // id -> baked region
const dirty = new Set();
let unsaved = false;
addEventListener('beforeunload', (e) => { if (unsaved) { e.preventDefault(); e.returnValue = ''; } });

const defOf = (id) => {
  const b = edits[id];
  if (b) return { id: b.id, name: b.name, W: b.W, H: b.H, seed: b.seed, tier: b.tier, tier: b.tier, env: b.env, music: b.music, wild: b.wild, marginTrees: b.marginTrees, baked: b };
  return CODE[id];
};
const regionIds = () => [...new Set([...Object.keys(CODE), ...Object.keys(edits)])];
const entryCache = {};
function entriesOf(id) { if (id === world?.id) return Object.keys(world.entries); if (!entryCache[id]) { try { entryCache[id] = Object.keys(new World(defOf(id)).entries); } catch { entryCache[id] = []; } } return entryCache[id]; }

// ---------------------------------------------------------------- state
let world = null, BS = 16;
let gC, gX, dC, dX; // ground + decor layer canvases (16px per tile)
const cv = $('#cv'), ctx = cv.getContext('2d');
let view = { z: 16, ox: 0, oy: 0 };
let tool = 'select', brush = 1, sel = null;
const opt = { surf: 'grass', hmode: 'raise', hval: 1, cliffH: 1, cliffTex: 'cliff', water: 'add', ramp: 'on', treeKind: 'mix', treeDen: 0.5, treeMode: 'add', place: { kind: 'decor', frame: 'bush0' }, placeScale: 1, placeSolid: false, area: 'exit', collide: 'on' };
const layers = { grid: false, decor: true, objects: true, areas: true };
let undo = [], redo = [];
const snap = () => JSON.stringify(world.serialize());
function pushUndo() { undo.push(snap()); if (undo.length > 40) undo.shift(); redo.length = 0; markDirty(); }
function markDirty() { dirty.add(world.id); unsaved = true; $('#bSave').classList.add('primary'); }
function restore(s) { const b = JSON.parse(s); edits[b.id] = b; world = new World(defOf(b.id)); sel = null; renderAll(); }
$('#bUndo').onclick = () => { if (!undo.length) return; redo.push(snap()); restore(undo.pop()); markDirty(); };
$('#bRedo').onclick = () => { if (!redo.length) return; undo.push(snap()); restore(redo.pop()); markDirty(); };

function openRegion(id, keepView) {
  if (world && dirty.has(world.id)) edits[world.id] = world.serialize();
  world = new World(defOf(id)); sel = null; undo = []; redo = [];
  $('#rname').textContent = world.name + ` (${world.W}×${world.H})`;
  localStorage.setItem('qab_map_last', id);
  if (!keepView) fitView();
  renderAll(); closeDrawers();
}

// ---------------------------------------------------------------- 2D rendering
const tileF = (name) => tAtlas.frames[name] || tAtlas.frames.grass;
const topAt = (x, z) => (world.inb(x, z) ? world.h[world.i(x, z)] + world.block[world.i(x, z)] : -9);
function renderCell(x, z) {
  if (!world.inb(x, z)) return;
  const w = world, i = w.i(x, z), s = SURF[w.surf[i]] || SURF.grass, px = x * BS, pz = z * BS;
  const f = tileF(tileVariant(s.top, x, z));
  gX.drawImage(tAtlas.canvas, f.x, f.y, 16, 16, px, pz, BS, BS);
  const h = w.h[i], sh = clamp(h * 0.08, -0.4, 0.4);
  gX.fillStyle = sh > 0 ? `rgba(255,240,210,${sh})` : `rgba(0,0,0,${-sh})`; gX.fillRect(px, pz, BS, BS);
  if (w.block[i] > 0) {
    const bf = tileF(w.blockTex[i] || 'bricks'); gX.drawImage(tAtlas.canvas, bf.x, bf.y, 16, 16, px, pz, BS, BS);
    gX.fillStyle = `rgba(255,235,200,${clamp(0.08 + w.block[i] * 0.06, 0, 0.35)})`; gX.fillRect(px, pz, BS, BS);
    gX.strokeStyle = 'rgba(0,0,0,.5)'; gX.strokeRect(px + 0.5, pz + 0.5, BS - 1, BS - 1);
  }
  if (w.drop[i]) { const gr = gX.createLinearGradient(0, pz, 0, pz + BS); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.35)'); gX.fillStyle = gr; gX.fillRect(px, pz, BS, BS); gX.fillStyle = 'rgba(255,255,255,.25)'; for (let k = 3; k < BS; k += 5) gX.fillRect(px + 2, pz + k, BS - 4, 1); }
  if (w.solid[i] && layers.collide) { gX.fillStyle = 'rgba(224,80,60,.35)'; gX.fillRect(px, pz, BS, BS); }
  // cliff edges: a dark line where this cell stands above its neighbour
  const t = topAt(x, z) - w.drop[i] * 0.5;
  for (const [dx, dz, ex, ez, ew, eh] of [[0, -1, 0, 0, BS, 0], [0, 1, 0, BS, BS, 0], [-1, 0, 0, 0, 0, BS], [1, 0, BS, 0, 0, BS]]) {
    const nx = x + dx, nz = z + dz; if (!w.inb(nx, nz)) continue;
    const nt = topAt(nx, nz) - w.drop[w.i(nx, nz)] * 0.5, d = t - nt;
    if (d > 0.3) { gX.fillStyle = `rgba(14,8,16,${clamp(0.35 + d * 0.2, 0, 0.9)})`; const lw = clamp(d * 2, 1.5, 4); gX.fillRect(px + ex - (dx === 1 ? lw : 0), pz + ez - (dz === 1 ? lw : 0), ew || lw, eh || lw); }
  }
}
function renderGround() { gC.width = world.W * BS; gC.height = world.H * BS; gX.imageSmoothingEnabled = false; for (let z = 0; z < world.H; z++) for (let x = 0; x < world.W; x++) renderCell(x, z); }
function renderCells(cells) { const set = new Set(); for (const [x, z] of cells) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) set.add((x + a) + ',' + (z + b)); for (const k of set) { const [x, z] = k.split(',').map(Number); renderCell(x, z); } }
const SK = BS / 13; // sprite pixels -> base pixels
function drawSprite(c, name, x, z, s = 1, flip = false, k = SK, ox = 0, oy = 0, alpha = 1) {
  const f = frames[name]; if (!f) return;
  const w = f.w * k * s, h = f.h * k * s, X = ox + x * (k * 13) - w / 2, Y = oy + z * (k * 13) - h;
  c.globalAlpha = alpha;
  if (flip) { c.save(); c.translate(X + w, Y); c.scale(-1, 1); c.drawImage(sAtlas.canvas, f.x, f.y, f.w, f.h, 0, 0, w, h); c.restore(); }
  else c.drawImage(sAtlas.canvas, f.x, f.y, f.w, f.h, X, Y, w, h);
  c.globalAlpha = 1;
}
function renderDecor() {
  dC.width = world.W * BS; dC.height = world.H * BS; dX.imageSmoothingEnabled = false; dX.clearRect(0, 0, dC.width, dC.height);
  const w = world;
  for (const f of w.falls) { dX.fillStyle = 'rgba(140,200,240,.55)'; dX.fillRect(f.x0 * BS, (f.z - 0.5) * BS, (f.x1 - f.x0) * BS, BS); }
  for (const l of w.lodges) { dX.fillStyle = '#e8d8b0'; dX.strokeStyle = '#7a5232'; dX.lineWidth = 2; dX.beginPath(); dX.arc(l.cx * BS, l.cz * BS, l.R * BS, 0, 7); dX.fill(); dX.stroke(); }
  for (const r of w.rounds) { dX.fillStyle = '#9a6a40'; dX.strokeStyle = '#3a2418'; dX.lineWidth = 2; dX.beginPath(); dX.arc(r.cx * BS, r.cz * BS, r.R * BS, 0, 7); dX.fill(); dX.stroke(); }
  for (const hh of w.houses) { dX.fillStyle = '#b89060'; dX.strokeStyle = '#3a2418'; dX.lineWidth = 2; dX.fillRect(hh.x0 * BS, hh.z0 * BS, (hh.x1 - hh.x0) * BS, (hh.z1 - hh.z0) * BS); dX.strokeRect(hh.x0 * BS, hh.z0 * BS, (hh.x1 - hh.x0) * BS, (hh.z1 - hh.z0) * BS); }
  const items = [...w.decor.filter((d) => !d.margin && d.frame !== 'campfire').map((d) => [d.z, d.frame, d.x, d.s || 1, d.flip, d.flat]), ...w.breakables.map((b) => [b.z, b.kind === 'pot' ? 'pot1' : 'tallgrass', b.x, 1, false])];
  items.sort((a, b) => a[0] - b[0]);
  for (const [z, f, x, s, flip, flat] of items) drawSprite(dX, f, x, flat ? z + 0.3 : z, s * (flat ? 0.8 : 1), flip);
}
function renderAll() { renderGround(); renderDecor(); draw(); buildLayers(); }

const W2S = (x, z) => [view.ox + x * view.z, view.oy + z * view.z];
function draw() {
  if (!world) return;
  const d = devicePixelRatio || 1; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.imageSmoothingEnabled = view.z < BS;
  ctx.drawImage(gC, view.ox, view.oy, world.W * view.z, world.H * view.z);
  ctx.imageSmoothingEnabled = false;
  if (layers.decor) ctx.drawImage(dC, view.ox, view.oy, world.W * view.z, world.H * view.z);
  const z = view.z, k = z / 13;
  if (layers.grid && z >= 8) { ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.beginPath(); for (let x = 0; x <= world.W; x++) { const [a] = W2S(x, 0); ctx.moveTo(Math.round(a) + 0.5, view.oy); ctx.lineTo(Math.round(a) + 0.5, view.oy + world.H * z); } for (let y = 0; y <= world.H; y++) { const [, b] = W2S(0, y); ctx.moveTo(view.ox, Math.round(b) + 0.5); ctx.lineTo(view.ox + world.W * z, Math.round(b) + 0.5); } ctx.stroke(); }
  ctx.strokeStyle = 'rgba(232,194,122,.7)'; ctx.lineWidth = 1.5; ctx.strokeRect(view.ox, view.oy, world.W * z, world.H * z);
  const font = (px) => (ctx.font = `${Math.round(px * d)}px Georgia, serif`);
  const tag = (txt, x, y, col = '#f4dca4') => { font(11); ctx.textAlign = 'center'; ctx.lineWidth = 3 * d; ctx.strokeStyle = 'rgba(12,8,14,.85)'; ctx.strokeText(txt, x, y); ctx.fillStyle = col; ctx.fillText(txt, x, y); };
  if (layers.areas) {
    for (const l of world.labels) { const [a, b] = W2S(l.x0, l.z0), [c, e] = W2S(l.x1, l.z1); ctx.setLineDash([6 * d, 5 * d]); ctx.strokeStyle = 'rgba(200,180,240,.6)'; ctx.lineWidth = 1.5 * d; ctx.strokeRect(a, b, c - a, e - b); ctx.setLineDash([]); tag(l.name, (a + c) / 2, b + 14 * d, '#d8c8f8'); }
    for (const a of world.ambushes) { const [x, y] = W2S(a.cx, a.cz); ctx.strokeStyle = 'rgba(224,112,90,.8)'; ctx.lineWidth = 2 * d; ctx.beginPath(); ctx.ellipse(x, y, a.rx * z, a.rz * z, 0, 0, 7); ctx.stroke(); tag('Ambush ' + a.id, x, y, '#f0a090'); }
    if (world.arena) { const ar = world.arena; const [x0, y0] = W2S(0, 0), [, y1] = W2S(0, ar.zMax); ctx.fillStyle = 'rgba(224,80,40,.08)'; ctx.fillRect(x0, y0, world.W * z, y1 - y0); tag('Boss arena: ' + ar.boss, x0 + world.W * z / 2, y1 - 6 * d, '#f0a090'); }
    for (const e of world.exits) { const [a, b] = W2S(e.x0, e.z0), [c, f] = W2S(e.x1, e.z1); ctx.fillStyle = 'rgba(240,192,96,.35)'; ctx.fillRect(a, b, c - a, f - b); ctx.strokeStyle = '#f0c060'; ctx.lineWidth = 2 * d; ctx.strokeRect(a, b, c - a, f - b); tag('to ' + (REGIONS[e.to]?.name || e.to || '?') + (e.at ? ' · ' + e.at : ''), (a + c) / 2, Math.max(b, 14 * d) + 14 * d); }
    for (const [n, p] of Object.entries(world.entries)) { const [x, y] = W2S(p.x, p.z); ctx.fillStyle = '#9ee07a'; ctx.beginPath(); ctx.arc(x, y, 4 * d, 0, 7); ctx.fill(); ctx.fillRect(x - 1 * d, y - 16 * d, 2 * d, 16 * d); ctx.fillRect(x, y - 16 * d, 9 * d, 6 * d); tag(n, x, y + 14 * d, '#c8f0b0'); }
  }
  if (layers.objects) {
    for (const l of world.lights) { const [x, y] = W2S(l.x, l.z); ctx.strokeStyle = `rgba(${l.r * 255 | 0},${l.g * 255 | 0},${l.b * 255 | 0},.5)`; ctx.lineWidth = 1 * d; ctx.beginPath(); ctx.arc(x, y, l.rad * z * 0.5, 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(255,220,140,.9)'; ctx.beginPath(); ctx.arc(x, y, 2.5 * d, 0, 7); ctx.fill(); }
    for (const c of world.caches) { const [x, y] = W2S(c.x, c.z); ctx.strokeStyle = '#f0c060'; ctx.setLineDash([3 * d, 3 * d]); ctx.lineWidth = 1.5 * d; ctx.beginPath(); ctx.arc(x, y, 0.45 * z, 0, 7); ctx.stroke(); ctx.setLineDash([]); drawSprite(ctx, 'icon_paw', c.x, c.z + 0.35, 0.7, false, k, view.ox, view.oy, 0.85); }
    const objs = [...world.interact.map((o) => [o.z, () => drawInteract(o)]), ...world.spawns.map((s) => [s.z, () => drawSpawn(s)])].sort((a, b) => a[0] - b[0]);
    for (const [, f] of objs) f();
  }
  if (sel) drawSel();
  if (hover && tool !== 'select' && tool !== 'pan' && tool !== 'place' && tool !== 'area') { const r = (brush - 1) / 2, [a, b] = W2S(Math.floor(hover[0] - r), Math.floor(hover[1] - r)); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5 * d; ctx.strokeRect(a, b, brush * z, brush * z); }
  if (areaDrag) { const [a, b] = W2S(areaDrag.x0, areaDrag.z0), [c, e] = W2S(areaDrag.x1, areaDrag.z1); ctx.strokeStyle = '#f0c060'; ctx.setLineDash([5, 4]); ctx.strokeRect(a, b, c - a, e - b); ctx.setLineDash([]); }
  function drawInteract(o) {
    const fr = { node: 'node_' + o.item, chest: 'chest', npc: (o.sprite || o.id) + '_down_idle0', sign: 'sign', tome: 'dryingRack', campfire: 'campfire', forge: 'anvil', cage: 'cage', crack: null, boulder: 'boulder', trade: 'stall' }[o.type];
    if (fr && frames[fr]) drawSprite(ctx, fr, o.x, o.z, o.type === 'tome' ? 0.75 : 1, false, k, view.ox, view.oy);
    else { const [x, y] = W2S(o.x, o.z); ctx.fillStyle = 'rgba(240,160,90,.8)'; ctx.beginPath(); ctx.arc(x, y, 0.3 * z, 0, 7); ctx.fill(); }
    if (z >= 10) { const [x, y] = W2S(o.x, o.z); tag(o.type === 'npc' ? (o.name || o.id) : o.type === 'node' ? o.item : o.type === 'chest' ? 'chest ' + o.id : o.type, x, y + 12 * d, '#ffe6b0'); }
  }
  function drawSpawn(s) {
    const [x, y] = W2S(s.x, s.z); ctx.strokeStyle = ENEMIES[s.type]?.boss ? '#ff4a2a' : 'rgba(224,74,58,.9)'; ctx.lineWidth = 2 * d; ctx.beginPath(); ctx.ellipse(x, y, 0.45 * z, 0.25 * z, 0, 0, 7); ctx.stroke();
    const nm = [s.type + '_side_idle0', s.type + '_down_idle0', s.type + '_0'].find((n) => frames[n]); if (nm) drawSprite(ctx, nm, s.x, s.z, ENEMIES[s.type]?.boss ? 0.7 : 1, false, k, view.ox, view.oy);
    if (z >= 10) tag(s.type, x, y + 14 * d, '#f0a090');
  }
}
function drawSel() {
  const d = devicePixelRatio || 1, z = view.z, o = sel.ref; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * d; ctx.setLineDash([4 * d, 3 * d]);
  const r = rectOf(sel); if (r) { const [a, b] = W2S(r.x0, r.z0), [c, e] = W2S(r.x1, r.z1); ctx.strokeRect(a - 2, b - 2, c - a + 4, e - b + 4); }
  else { const [x, y] = W2S(o.x, o.z); ctx.beginPath(); ctx.arc(x, y, 0.6 * z, 0, 7); ctx.stroke(); }
  ctx.setLineDash([]);
}
function rectOf(s) {
  const o = s.ref;
  if (s.kind === 'exit' || s.kind === 'label') return { x0: o.x0, z0: o.z0, x1: o.x1, z1: o.z1 };
  if (s.kind === 'ambush') return { x0: o.cx - o.rx, z0: o.cz - o.rz, x1: o.cx + o.rx, z1: o.cz + o.rz };
  if (s.kind === 'decor') { const f = frames[o.frame]; if (!f) return null; const w = (f.w / 13) * (o.s || 1), h = (f.h / 13) * (o.s || 1); return { x0: o.x - w / 2, z0: o.z - h, x1: o.x + w / 2, z1: o.z }; }
  return null;
}

// ---------------------------------------------------------------- view
function resize() { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); draw(); }
function fitView() { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; view.z = Math.max(3, Math.min((r.width * d * 0.95) / world.W, (r.height * d * 0.95) / world.H)); view.ox = (r.width * d - world.W * view.z) / 2; view.oy = (r.height * d - world.H * view.z) / 2; draw(); }
addEventListener('resize', () => { resize(); R3?.resize(); });
const S2W = (e) => { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; return [((e.clientX - r.left) * d - view.ox) / view.z, ((e.clientY - r.top) * d - view.oy) / view.z]; };

// ---------------------------------------------------------------- hit testing
function hitTest(x, z) {
  const near = (o, r = 0.6) => Math.hypot(o.x - x, o.z - z) < r;
  if (layers.objects) {
    for (const o of [...world.interact].reverse()) if (near(o) || (o.type === 'npc' && Math.abs(o.x - x) < 0.6 && z < o.z + 0.2 && z > o.z - 2.4)) return { kind: 'interact', ref: o };
    for (const o of [...world.spawns].reverse()) if (near(o, 0.8)) return { kind: 'spawn', ref: o };
    for (const o of world.caches) if (near(o)) return { kind: 'cache', ref: o };
    for (const o of world.lights) if (near(o, 0.5)) return { kind: 'light', ref: o };
  }
  if (layers.areas) for (const [n, p] of Object.entries(world.entries)) if (Math.hypot(p.x - x, p.z - z) < 0.6) return { kind: 'entry', ref: p, name: n };
  if (layers.decor) {
    for (const b of world.breakables) if (Math.hypot(b.x - x, b.z - 0.3 - z) < 0.45) return { kind: 'breakable', ref: b };
    const ds = world.decor.filter((d) => !d.margin).sort((a, b) => b.z - a.z);
    for (const d of ds) { const r = rectOf({ kind: 'decor', ref: d }); if (r && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 + 0.15) return { kind: 'decor', ref: d }; }
  }
  if (layers.areas) {
    for (const e of world.exits) if (x >= e.x0 && x <= e.x1 && z >= e.z0 && z <= e.z1) return { kind: 'exit', ref: e };
    for (const a of world.ambushes) if (Math.hypot((x - a.cx) / a.rx, (z - a.cz) / a.rz) < 1) return { kind: 'ambush', ref: a };
    for (const l of world.labels) if (x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1) return { kind: 'label', ref: l };
  }
  return null;
}
function removeSel(s) {
  const w = world, o = s.ref;
  const del = (arr) => { const i = arr.indexOf(o); if (i >= 0) arr.splice(i, 1); };
  if (s.kind === 'decor') { del(w.decor); if (o.tree || o.solid) w.solid[w.i(o.tx ?? Math.floor(o.x), o.tz ?? Math.floor(o.z - 0.1))] = 0; if (o.frame === 'campfire') { w.lights = w.lights.filter((l) => Math.hypot(l.x - o.x, l.z - o.z) > 0.3); w.emitters = w.emitters.filter((m) => Math.hypot(m.x - o.x, m.z - o.z) > 0.3); w.interact = w.interact.filter((i) => !(i.type === 'campfire' && Math.hypot(i.x - o.x, i.z - o.z) < 0.3)); } }
  else if (s.kind === 'interact') { del(w.interact); if (o.type === 'campfire') { const dd = w.decor.find((d) => d.frame === 'campfire' && Math.hypot(d.x - o.x, d.z - o.z) < 0.3); if (dd) removeSel({ kind: 'decor', ref: dd }); } }
  else if (s.kind === 'spawn') del(w.spawns); else if (s.kind === 'cache') del(w.caches); else if (s.kind === 'light') del(w.lights); else if (s.kind === 'breakable') del(w.breakables);
  else if (s.kind === 'exit') del(w.exits); else if (s.kind === 'label') del(w.labels); else if (s.kind === 'ambush') del(w.ambushes);
  else if (s.kind === 'entry') delete w.entries[s.name];
}
function moveSel(s, dx, dz) {
  const o = s.ref, w = world;
  if (s.kind === 'exit' || s.kind === 'label') { o.x0 += dx; o.x1 += dx; o.z0 += dz; o.z1 += dz; return; }
  if (s.kind === 'ambush') { o.cx += dx; o.cz += dz; for (const wv of o.waves || []) for (const sp of wv) { sp[1] += dx; sp[2] += dz; } return; }
  if (s.kind === 'decor' && (o.tree || o.solid)) w.solid[w.i(o.tx ?? Math.floor(o.x), o.tz ?? Math.floor(o.z - 0.1))] = 0;
  o.x += dx; o.z += dz;
  if (s.kind === 'decor') { o.y = w.groundAt(o.x, o.z) + (o.dy || 0); if (o.tree || o.solid) { o.tx = Math.floor(o.x); o.tz = Math.floor(o.z - 0.1); w.solid[w.i(o.tx, o.tz)] = 1; } if (o.frame === 'campfire') for (const arr of [w.lights, w.emitters, w.interact]) for (const l of arr) if (Math.hypot(l.x - (o.x - dx), l.z - (o.z - dz)) < 0.35 && (arr !== w.interact || l.type === 'campfire')) { l.x += dx; l.z += dz; } }
  if (s.kind === 'light') o.y = w.groundAt(o.x, o.z) + 1.4;
}

// ---------------------------------------------------------------- painting tools
const ROAD = new Set(['dirt', 'cobble', 'flagstone', 'logs', 'planks', 'stairs', 'water', 'stone', 'stone2']);
function brushCells(x, z) { const r = (brush - 1) / 2, out = []; for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++) for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) if (world.inb(i, j)) out.push([i, j]); return out; }
function shiftDecorY(cells, before) { // keep props standing on the ground when it moves under them
  const keyset = new Set(cells.map(([x, z]) => x + ',' + z));
  for (const d of [...world.decor, ...world.breakables]) { const k = Math.floor(d.x) + ',' + Math.floor(d.z - 0.1); if (!keyset.has(k) || d.y === undefined) continue; d.y += world.groundAt(d.x, d.z) - before(d); }
}
function paint(x, z, first) {
  const w = world, cells = brushCells(x, z); if (!cells.length) return;
  const old = new Map(); for (const d of [...w.decor, ...w.breakables]) old.set(d, w.groundAt(d.x, d.z));
  let decorChanged = false;
  for (const [cx, cz] of cells) {
    const i = w.i(cx, cz);
    if (tool === 'ground') { if (w.surf[i] === 'water' && opt.surf !== 'water') w.h[i] = Math.round(w.h[i] + 0.3); w.surf[i] = opt.surf; }
    if (tool === 'height') {
      if (first && opt.hmode === 'level' && cx === cells[0][0] && cz === cells[0][1]) opt.hval = w.h[i];
      const isW = w.surf[i] === 'water', base = isW ? w.h[i] + 0.3 : w.h[i];
      const nb = opt.hmode === 'raise' ? base + 0.5 : opt.hmode === 'lower' ? base - 0.5 : opt.hval;
      w.h[i] = clamp(Math.round(nb * 2) / 2, -2, 12) - (isW ? 0.3 : 0);
    }
    if (tool === 'cliff') { w.block[i] = opt.cliffH; w.blockTex[i] = opt.cliffH ? opt.cliffTex : null; }
    if (tool === 'water') {
      if (opt.water === 'add' && w.surf[i] !== 'water') { w.surf[i] = 'water'; w.h[i] = Math.round(w.h[i]) - 0.3; w.block[i] = 0; }
      if (opt.water === 'remove' && w.surf[i] === 'water') { w.surf[i] = world.def.wild || 'grass'; w.h[i] = Math.round(w.h[i] + 0.3); }
    }
    if (tool === 'ramp') w.drop[i] = opt.ramp === 'on' ? 1 : 0;
    if (tool === 'collide') w.solid[i] = opt.collide === 'on' ? 1 : 0;
    if (tool === 'trees') {
      const has = w.decor.find((d) => d.tree && d.tx === cx && d.tz === cz);
      if (opt.treeMode === 'remove') { if (has) { w.decor.splice(w.decor.indexOf(has), 1); w.solid[i] = 0; decorChanged = true; } continue; }
      if (has || w.solid[i] || w.block[i] || ROAD.has(w.surf[i]) || Math.random() > opt.treeDen) continue;
      const R = Math.random, kind = opt.treeKind === 'mix' ? ['ash', 'green', 'pine', 'green'][Math.floor(R() * 4)] : opt.treeKind;
      const frame = kind === 'pine' ? 'tree_pine' + Math.floor(R() * 2) : kind === 'snow' ? 'tree_snow' + Math.floor(R() * 2) : kind === 'snowdead' ? 'tree_snowdead' : kind === 'dead' ? 'tree_dead0' : `tree_${kind}${Math.floor(R() * 3)}`;
      const tx = cx + 0.5 + (R() - 0.5) * 0.3, tz = cz + 0.6 + (R() - 0.5) * 0.2;
      w.decor.push({ frame, x: tx, z: tz, y: w.groundAt(tx, tz), s: 0.9 + R() * 0.3, flip: R() < 0.5, tree: true, tx: cx, tz: cz }); w.solid[i] = 1; decorChanged = true;
    }
    if (tool === 'erase') {
      const inC = (o) => Math.floor(o.x) === cx && Math.floor(o.z - 0.1) === cz;
      for (const d of w.decor.filter((d) => !d.margin && inC(d))) { removeSel({ kind: 'decor', ref: d }); decorChanged = true; }
      for (const b of w.breakables.filter(inC)) { w.breakables.splice(w.breakables.indexOf(b), 1); decorChanged = true; }
    }
  }
  if (tool === 'height' || tool === 'water' || tool === 'ground') shiftDecorY(cells, (d) => old.get(d) ?? w.groundAt(d.x, d.z));
  renderCells(cells);
  if (decorChanged || tool === 'collide') renderDecor();
  draw();
}

// ---------------------------------------------------------------- placing
let rid = () => Math.random().toString(36).slice(2, 7);
function place(x, z) {
  const w = world, p = opt.place, y = w.groundAt(x, z), sx = Math.round(x * 10) / 10, sz = Math.round(z * 10) / 10;
  pushUndo();
  let s = null;
  switch (p.kind) {
    case 'decor': { const isTree = p.frame.startsWith('tree_'); const d = { frame: p.frame, x: sx, z: sz, y, s: opt.placeScale, flip: false }; if (isTree || opt.placeSolid) { if (isTree) d.tree = true; else d.solid = true; d.tx = Math.floor(sx); d.tz = Math.floor(sz - 0.1); w.solid[w.i(d.tx, d.tz)] = 1; } w.decor.push(d); s = { kind: 'decor', ref: d }; renderDecor(); break; }
    case 'node': w.interact.push(s = { type: 'node', x: sx, z: sz, item: p.item }); s = { kind: 'interact', ref: s }; break;
    case 'chest': w.interact.push(s = { type: 'chest', x: sx, z: sz, id: w.id + '_' + rid(), loot: { quill: 6, berry: 1 } }); s = { kind: 'interact', ref: s }; break;
    case 'npc': w.interact.push(s = { type: 'npc', x: sx, z: sz, id: 'npc_' + rid(), sprite: p.sprite || 'villager', name: 'Stranger', lines: ['The wind is restless today.'], wander: false }); s = { kind: 'interact', ref: s }; break;
    case 'sign': w.interact.push(s = { type: 'sign', x: sx, z: sz, text: 'A carved post.' }); s = { kind: 'interact', ref: s }; break;
    case 'tome': w.interact.push(s = { type: 'tome', x: sx, z: sz, formula: 'fireball' }); s = { kind: 'interact', ref: s }; break;
    case 'campfire': { w.addCampfire(sx, sz, true, w.id + '_' + rid()); s = { kind: 'interact', ref: w.interact[w.interact.length - 1] }; renderDecor(); break; }
    case 'spawn': w.spawns.push(s = { type: p.type, x: sx, z: sz }); s = { kind: 'spawn', ref: s }; break;
    case 'pot': case 'grass': w.breakables.push(s = { kind: p.kind, x: sx, z: sz, y }); s = { kind: 'breakable', ref: s }; renderDecor(); break;
    case 'cache': w.caches.push(s = { id: w.id + '_' + rid(), x: sx, z: sz, loot: { quill: 6, amber: 1 } }); s = { kind: 'cache', ref: s }; break;
    case 'light': w.lights.push(s = { x: sx, y: y + 1.4, z: sz, r: 1, g: 0.65, b: 0.3, rad: 5, flick: 0.2, seed: Math.random() * 10, k: 1 }); s = { kind: 'light', ref: s }; break;
    case 'entry': { let n = 'point'; let k = 1; while (w.entries[n]) n = 'point' + ++k; w.entries[n] = { x: sx, z: sz }; s = { kind: 'entry', ref: w.entries[n], name: n }; break; }
  }
  sel = s; draw(); if (['npc', 'chest', 'sign', 'tome', 'entry'].includes(p.kind)) openInspector();
}

// ---------------------------------------------------------------- pointer input
const ptrs = new Map(); let act = null, pinch = null, hover = null, areaDrag = null;
cv.addEventListener('pointerdown', (e) => {
  try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic or lost pointer */ } ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!world) return;
  if (ptrs.size === 2 || e.button === 1 || e.button === 2) {
    if (act?.undoTaken && performance.now() - act.t0 < 250) { restore(undo.pop()); }
    act = null; areaDrag = null;
    const v = [...ptrs.values()]; const a = v[0], b = v[1] || v[0]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, z: view.z, ox: view.ox, oy: view.oy, one: ptrs.size === 1 }; return;
  }
  const [x, z] = S2W(e);
  if (tool === 'pan') { pinch = { d: 1, cx: e.clientX, cy: e.clientY, z: view.z, ox: view.ox, oy: view.oy, one: true }; return; }
  if (tool === 'select') {
    const h = hitTest(x, z); sel = h; draw(); if (h) { act = { move: true, lx: x, lz: z, t0: performance.now(), moved: false }; if ($('#insp').classList.contains('open')) openInspector(); } return;
  }
  if (tool === 'place') { place(x, z); return; }
  if (tool === 'area') { areaDrag = { x0: x, z0: z, x1: x, z1: z, sx: x, sz: z }; return; }
  if (tool === 'erase' && brush === 1) { const h = hitTest(x, z); if (h) { pushUndo(); removeSel(h); sel = null; renderDecor(); draw(); return; } }
  pushUndo(); act = { paint: true, undoTaken: true, t0: performance.now(), lx: x, lz: z }; paint(x, z, true);
});
cv.addEventListener('pointermove', (e) => {
  const [x, z] = S2W(e); hover = [x, z];
  $('#coords').textContent = world && world.inb(Math.floor(x), Math.floor(z)) ? `${x.toFixed(1)}, ${z.toFixed(1)}  h ${world.h[world.i(Math.floor(x), Math.floor(z))].toFixed(1)}${world.block[world.i(Math.floor(x), Math.floor(z))] ? ' +' + world.block[world.i(Math.floor(x), Math.floor(z))] : ''}  ${world.surf[world.i(Math.floor(x), Math.floor(z))]}` : '';
  if (!ptrs.has(e.pointerId)) { if (e.pointerType === 'mouse') draw(); return; }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const d = devicePixelRatio || 1;
  if (pinch) {
    const v = [...ptrs.values()], a = v[0], b = v[1] || v[0], nd = pinch.one ? 1 : Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const zz = clamp(pinch.z * (nd / pinch.d), 2, 96), r = cv.getBoundingClientRect();
    const wx = ((pinch.cx - r.left) * d - pinch.ox) / pinch.z, wz = ((pinch.cy - r.top) * d - pinch.oy) / pinch.z;
    view.z = zz; view.ox = (cx - r.left) * d - wx * zz; view.oy = (cy - r.top) * d - wz * zz; draw(); return;
  }
  if (act?.move && sel) {
    const snapv = sel.kind === 'exit' || sel.kind === 'label' || sel.kind === 'ambush' ? 0.5 : 0.1;
    let dx = Math.round((x - act.lx) / snapv) * snapv, dz = Math.round((z - act.lz) / snapv) * snapv;
    if (dx || dz) { if (!act.moved) { pushUndo(); act.moved = true; } if (sel.kind === 'entry') { sel.ref.x += dx; sel.ref.z += dz; } else moveSel(sel, dx, dz); act.lx += dx; act.lz += dz; if (sel.kind === 'decor' || sel.kind === 'breakable') renderDecor(); draw(); }
    return;
  }
  if (act?.paint) { const st = Math.max(0.5, brush / 2), n = Math.ceil(Math.hypot(x - act.lx, z - act.lz) / st); for (let k = 1; k <= n; k++) paint(act.lx + ((x - act.lx) * k) / n, act.lz + ((z - act.lz) * k) / n); act.lx = x; act.lz = z; return; }
  if (areaDrag) { areaDrag.x0 = Math.min(areaDrag.sx, x); areaDrag.x1 = Math.max(areaDrag.sx, x); areaDrag.z0 = Math.min(areaDrag.sz, z); areaDrag.z1 = Math.max(areaDrag.sz, z); draw(); }
});
const up = (e) => {
  ptrs.delete(e.pointerId);
  // one finger of a pinch lifted first: carry on as a pan with the finger that's left, from where the view is now
  if (ptrs.size === 1 && pinch && !pinch.one) { const p = [...ptrs.values()][0]; pinch = { d: 1, cx: p.x, cy: p.y, z: view.z, ox: view.ox, oy: view.oy, one: true }; }
  if (ptrs.size === 0) {
    if (areaDrag) finishArea();
    if (act?.paint && tool === 'ground') renderDecor();
    pinch = null; act = null; areaDrag = null; draw();
  }
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1, mx = (e.clientX - r.left) * d, my = (e.clientY - r.top) * d, zz = clamp(view.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 2, 96); view.ox = mx - ((mx - view.ox) / view.z) * zz; view.oy = my - ((my - view.oy) / view.z) * zz; view.z = zz; draw(); }, { passive: false });
function finishArea() {
  const a = areaDrag, r2 = (v) => Math.round(v * 2) / 2, x0 = r2(a.x0), x1 = Math.max(r2(a.x1), x0 + 0.5), z0 = r2(a.z0), z1 = Math.max(r2(a.z1), z0 + 0.5);
  if (x1 - x0 < 0.5 && z1 - z0 < 0.5) return;
  pushUndo();
  if (opt.area === 'exit') { const e = { x0: clamp(x0, 0, world.W), z0: clamp(z0, 0, world.H), x1: clamp(x1, 0, world.W), z1: clamp(z1, 0, world.H), to: '', at: '' }; world.exits.push(e); sel = { kind: 'exit', ref: e }; }
  if (opt.area === 'label') { const l = { name: 'New Place', x0, z0, x1, z1 }; world.labels.push(l); sel = { kind: 'label', ref: l }; }
  if (opt.area === 'ambush') { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, am = { id: world.id + '_' + rid(), cx, cz, rx: Math.max(2, (x1 - x0) / 2), rz: Math.max(2, (z1 - z0) / 2), waves: [[['rat', cx - 1.5, cz], ['rat', cx + 1.5, cz]], [['quillback', cx, cz - 1.5], ['rat', cx, cz + 1.5]]], loot: { quill: 8, amber: 1 } }; world.ambushes.push(am); sel = { kind: 'ambush', ref: am }; }
  openInspector();
}

// ---------------------------------------------------------------- tool bar + options
const TOOLS = [['select', 'Select'], ['ground', 'Ground'], ['height', 'Height'], ['cliff', 'Cliff'], ['water', 'Water'], ['ramp', 'Ramp'], ['trees', 'Trees'], ['place', 'Place'], ['area', 'Area'], ['erase', 'Erase'], ['collide', 'Collide'], ['pan', 'Pan']];
const HINTS = {
  select: 'Tap a thing to select it, drag to move it. Two fingers pan and zoom.', ground: 'Paint the ground type.', height: 'Raise or lower the land in half steps. Level copies the first tile you touch.',
  cliff: 'Stand a wall or rock pillar on tiles. Height 0 removes it.', water: 'Water sits a little below the bank. Paint banks with Height.', ramp: 'A ramp slopes down toward the south (bottom of the map) by 1.',
  trees: 'Scatter trees. Trees block movement.', place: 'Tap to place what you chose. Tap Choose to pick something else.', area: 'Drag a box: an exit to another region, a place name, or an ambush.',
  erase: 'Tap a thing to remove it, or brush over props and trees.', collide: 'Mark tiles you can’t walk through (red when the Collide layer is on).', pan: 'Drag to move around.',
};
function buildTools() { const t = $('#tools'); t.innerHTML = ''; for (const [k, n] of TOOLS) t.append(el('button', { class: k === tool ? 'on' : '', onclick: () => setTool(k) }, n)); }
function setTool(k) { tool = k; buildTools(); buildOpts(); $('#hint').textContent = HINTS[k] || ''; if (k === 'collide' && !layers.collide) { layers.collide = true; renderGround(); buildLayers(); } draw(); }
const seg = (label, key, vals) => [el('span', { class: 'lbl' }, label), ...vals.map(([v, n]) => el('button', { class: 'small' + (opt[key] === v ? ' on' : ''), onclick: () => { opt[key] = v; buildOpts(); } }, n))];
const brushSeg = () => [el('span', { class: 'lbl' }, 'brush'), ...[1, 2, 3, 5].map((b) => el('button', { class: 'small' + (brush === b ? ' on' : ''), onclick: () => { brush = b; buildOpts(); } }, String(b)))];
const selectOf = (key, opts, onch) => { const s = el('select', { onchange: (e) => { opt[key] = isNaN(+e.target.value) || e.target.value === '' ? e.target.value : +e.target.value; onch?.(); } }); for (const o of opts) { const [v, n] = Array.isArray(o) ? o : [o, o]; s.append(el('option', { value: v, selected: opt[key] == v }, n)); } return s; };
function buildOpts() {
  const o = $('#opts'); o.innerHTML = '';
  const add = (...a) => o.append(...a.flat());
  if (tool === 'select') add(el('button', { class: 'small', onclick: openInspector, disabled: !sel }, 'Inspect'), el('button', { class: 'small', disabled: !sel, onclick: duplicateSel }, 'Duplicate'), el('button', { class: 'small danger', disabled: !sel, onclick: () => { if (!sel) return; pushUndo(); removeSel(sel); sel = null; renderDecor(); draw(); buildOpts(); } }, 'Delete'), el('button', { class: 'small', onclick: openSettings }, 'Region settings'), el('button', { class: 'small', onclick: checkRegion }, 'Check'));
  if (tool === 'ground') add(brushSeg(), el('span', { class: 'lbl' }, 'surface'), selectOf('surf', Object.keys(SURF).filter((s) => s !== 'water')));
  if (tool === 'height') add(brushSeg(), seg('', 'hmode', [['raise', 'Raise'], ['lower', 'Lower'], ['set', 'Set'], ['level', 'Level']]), opt.hmode === 'set' ? el('input', { type: 'number', step: 0.5, value: opt.hval, onchange: (e) => (opt.hval = +e.target.value) }) : null);
  if (tool === 'cliff') add(brushSeg(), el('span', { class: 'lbl' }, 'height'), selectOf('cliffH', [0, 0.5, 1, 1.5, 2, 3, 4].map((v) => [v, v === 0 ? 'none' : String(v)])), el('span', { class: 'lbl' }, 'look'), selectOf('cliffTex', ['cliff', 'bricks', 'wood', 'plaster', 'logs', 'stone', 'basalt', 'iceCliff', 'barrowStone'].filter((n) => tAtlas.frames[n])));
  if (tool === 'water') add(brushSeg(), seg('', 'water', [['add', 'Add'], ['remove', 'Remove']]));
  if (tool === 'ramp') add(brushSeg(), seg('', 'ramp', [['on', 'Ramp'], ['off', 'Flat']]));
  if (tool === 'collide') add(brushSeg(), seg('', 'collide', [['on', 'Block'], ['off', 'Clear']]));
  if (tool === 'trees') add(brushSeg(), seg('', 'treeMode', [['add', 'Add'], ['remove', 'Remove']]), el('span', { class: 'lbl' }, 'kind'), selectOf('treeKind', ['mix', 'green', 'ash', 'pine', 'dead', 'snow', 'snowdead']), el('span', { class: 'lbl' }, 'density'), selectOf('treeDen', [[0.2, 'light'], [0.5, 'medium'], [0.9, 'dense']]));
  if (tool === 'erase') add(brushSeg());
  if (tool === 'place') {
    const p = opt.place, lab = p.kind === 'decor' ? p.frame : p.kind === 'node' ? 'node: ' + p.item : p.kind === 'spawn' ? 'enemy: ' + p.type : p.kind === 'npc' ? 'NPC: ' + p.sprite : p.kind;
    const fr = p.kind === 'decor' ? p.frame : p.kind === 'node' ? 'node_' + p.item : p.kind === 'npc' ? p.sprite + '_down_idle0' : p.kind === 'spawn' ? [p.type + '_side_idle0', p.type + '_down_idle0', p.type + '_0'].find((n) => frames[n]) : { chest: 'chest', sign: 'sign', campfire: 'campfire', pot: 'pot1', grass: 'tallgrass', cache: 'icon_paw', tome: 'dryingRack', light: 'glow' }[p.kind];
    const thumb = fr && frames[fr] ? thumbOf(fr, 30) : null;
    add(el('button', { class: 'small primary', onclick: openPalette }, 'Choose…'), thumb, el('span', { style: 'font:12px ui-monospace,Menlo,monospace;color:var(--gold2)' }, lab));
    if (p.kind === 'decor') add(el('span', { class: 'lbl' }, 'size'), selectOf('placeScale', [[0.75, '75%'], [1, '100%'], [1.25, '125%'], [1.5, '150%']]), el('label', { class: 'lbl' }, el('input', { type: 'checkbox', checked: opt.placeSolid, onchange: (e) => (opt.placeSolid = e.target.checked) }), 'blocks movement'));
  }
  if (tool === 'area') add(seg('', 'area', [['exit', 'Exit'], ['label', 'Place name'], ['ambush', 'Ambush']]));
}
function duplicateSel() {
  if (!sel || ['exit', 'label', 'entry'].includes(sel.kind)) return; pushUndo();
  const c = JSON.parse(JSON.stringify(sel.ref)); c.x += 1; if (c.id && sel.kind !== 'spawn') c.id = c.id.replace(/_[a-z0-9]{5}$/, '') + '_' + rid();
  const arr = { decor: world.decor, interact: world.interact, spawn: world.spawns, cache: world.caches, light: world.lights, breakable: world.breakables, ambush: world.ambushes }[sel.kind];
  if (sel.kind === 'ambush') { delete c.x; c.cx += 1; for (const wv of c.waves || []) for (const sp of wv) sp[1] += 1; }
  if (c.tree || c.solid) { c.tx = Math.floor(c.x); world.solid[world.i(c.tx, c.tz)] = 1; }
  arr.push(c); sel = { kind: sel.kind, ref: c }; renderDecor(); draw();
}

// ---------------------------------------------------------------- layers
function buildLayers() {
  const box = $('#layers'); box.innerHTML = '';
  for (const [k, n] of [['decor', 'Props'], ['objects', 'Objects'], ['areas', 'Areas'], ['grid', 'Grid'], ['collide', 'Collide']]) box.append(el('button', { class: 'small' + (layers[k] ? ' on' : ''), onclick: () => { layers[k] = !layers[k]; if (k === 'collide') renderGround(); buildLayers(); draw(); } }, n));
  box.append(el('button', { class: 'small', onclick: fitView }, 'Fit'));
}

function thumbOf(name, size) {
  const f = frames[name], c = el('canvas', { width: f.w, height: f.h }), x = c.getContext('2d'); x.drawImage(sAtlas.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
  const sc = Math.min(size / f.h, size / f.w, 3); c.style.cssText = `width:${f.w * sc}px;height:${f.h * sc}px;image-rendering:pixelated`; return c;
}
// ---------------------------------------------------------------- palette
const PLANT = /^(tree_|bush|tuft|flowers|rock\d|reeds|lily|tallgrass)/;
const NOT_DECOR = /(_(down|up|side)_|^icon_|^wpn_|^portrait|^node_|^wisp_\d)/;
const FXS = new Set(['glow', 'shadow', 'ring', 'disc', 'magic', 'slash', 'spark', 'ember', 'fireball', 'rockball', 'frost', 'heal', 'debris', 'boneShard', 'arrow', 'featherShot', 'potShard', 'grassBlade', 'fish', 'pot1']);
function openPalette() {
  const body = $('#palBody'), q = $('#psearch').value.trim().toLowerCase(); body.innerHTML = '';
  const gridOf = (title, items) => { const its = items.filter((it) => !q || it.label.toLowerCase().includes(q)); if (!its.length) return; body.append(el('div', { class: 'group-title' }, title)); const g = el('div', { class: 'pick' }); for (const it of its) g.append(it.node()); body.append(g); };
  const pick = (p, label, frame) => ({ label, node: () => { const t = el('div', { class: 'thumb' + (frame ? '' : ' txt'), onclick: () => { opt.place = p; closeDrawers(); setTool('place'); } }); if (frame && frames[frame]) { const f = frames[frame], c = el('canvas', { width: f.w, height: f.h }); const x = c.getContext('2d'); x.drawImage(sAtlas.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); const sc = Math.min(44 / f.h, 60 / f.w, 3); c.style.width = f.w * sc + 'px'; c.style.height = f.h * sc + 'px'; t.append(c); } t.append(el('span', {}, label)); return t; } });
  const all = Object.keys(frames).filter((n) => !NOT_DECOR.test(n) && !FXS.has(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const custom = new Set(Object.keys(readLocal(DEV_ASSETS)?.sprites || {}));
  gridOf('Gameplay', [
    pick({ kind: 'npc', sprite: 'villager' }, 'NPC (talks)', 'villager_down_idle0'), pick({ kind: 'chest' }, 'Chest', 'chest'), pick({ kind: 'sign' }, 'Sign', 'sign'), pick({ kind: 'campfire' }, 'Campfire (rest & save)', 'campfire'),
    pick({ kind: 'pot' }, 'Breakable pot', 'pot1'), pick({ kind: 'grass' }, 'Tall grass', 'tallgrass'), pick({ kind: 'cache' }, 'Buried cache', 'icon_paw'), pick({ kind: 'tome' }, 'Recipe (formula)', 'dryingRack'),
    pick({ kind: 'light' }, 'Light', 'glow'), pick({ kind: 'entry' }, 'Arrival point', null),
  ]);
  gridOf('Gather nodes', Object.keys(frames).filter((n) => n.startsWith('node_')).map((n) => pick({ kind: 'node', item: n.slice(5) }, n.slice(5), n)));
  gridOf('Enemies', Object.keys(ENEMIES).map((t) => pick({ kind: 'spawn', type: t }, ENEMIES[t].name || t, [t + '_side_idle0', t + '_down_idle0', t + '_0'].find((n) => frames[n]))));
  gridOf('NPC looks', [...new Set(Object.keys(frames).filter((n) => /_down_idle0$/.test(n)).map((n) => n.replace('_down_idle0', '')))].map((s) => pick({ kind: 'npc', sprite: s }, s, s + '_down_idle0')));
  if (custom.size) gridOf('Your new sprites', all.filter((n) => custom.has(n)).map((n) => pick({ kind: 'decor', frame: n }, n, n)));
  gridOf('Trees & plants', all.filter((n) => PLANT.test(n)).map((n) => pick({ kind: 'decor', frame: n }, n, n)));
  gridOf('Props', all.filter((n) => !PLANT.test(n)).map((n) => pick({ kind: 'decor', frame: n }, n, n)));
  closeDrawers(); $('#palette').classList.add('open');
}
$('#psearch').oninput = openPalette;

// ---------------------------------------------------------------- inspector
function field(label, input) { return el('div', { class: 'f' }, el('span', {}, label), input); }
function inp(o, key, type = 'text', after) {
  const i = el(type === 'area' ? 'textarea' : 'input', type === 'area' ? {} : { type, step: 'any' });
  i.value = o[key] ?? '';
  i.onchange = () => { pushUndo(); o[key] = type === 'number' ? +i.value : i.value; after?.(); draw(); };
  return i;
}
function sel_(o, key, options, after) { const s = el('select', { onchange: () => { pushUndo(); o[key] = s.value; after?.(); draw(); } }); for (const op of options) { const [v, n] = Array.isArray(op) ? op : [op, op]; s.append(el('option', { value: v, selected: o[key] === v }, n)); } return s; }
function jsonInp(o, key) { const t = el('textarea', {}); t.value = JSON.stringify(o[key] ?? {}, null, 1); t.onchange = () => { try { const v = JSON.parse(t.value); pushUndo(); o[key] = v; t.style.borderColor = ''; } catch { t.style.borderColor = 'var(--red)'; toast('Not valid JSON'); } }; return t; }
function openInspector() {
  if (!sel) return;
  const b = $('#inspBody'); b.innerHTML = ''; const o = sel.ref, k = sel.kind;
  const title = k === 'interact' ? ({ npc: 'NPC', node: 'Gather node', tome: 'Recipe' }[o.type] || o.type) : { decor: 'Prop', spawn: 'Enemy', cache: 'Buried cache', light: 'Light', breakable: 'Breakable', exit: 'Exit', label: 'Place name', ambush: 'Ambush', entry: 'Arrival point' }[k] || k;
  $('#inspTitle').textContent = title.charAt(0).toUpperCase() + title.slice(1);
  const pos = () => b.append(el('div', { class: 'row' }, field('x', inp(o, 'x', 'number', () => moveSel(sel, 0, 0))), field('z', inp(o, 'z', 'number', () => moveSel(sel, 0, 0)))));
  const items = Object.keys(ITEMS);
  if (k === 'decor') { b.append(field('Sprite', sel_(o, 'frame', Object.keys(frames).filter((n) => !NOT_DECOR.test(n)).sort(), renderDecor)), field('Size', inp(o, 's', 'number', renderDecor))); b.append(el('label', {}, el('input', { type: 'checkbox', checked: o.flip, onchange: (e) => { pushUndo(); o.flip = e.target.checked; renderDecor(); } }), 'Mirror')); pos(); }
  if (k === 'interact') {
    if (o.type === 'npc') {
      b.append(field('Name shown in dialogue', inp(o, 'name')), field('Look', sel_(o, 'sprite', [...new Set(Object.keys(frames).filter((n) => /_down_idle0$/.test(n)).map((n) => n.replace('_down_idle0', '')))])), field('Id (unique; built-in NPCs keep their scripted talk)', inp(o, 'id')));
      const t = el('textarea', { style: 'min-height:140px' }); t.value = (o.lines || []).join('\n\n'); t.onchange = () => { pushUndo(); o.lines = t.value.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean); };
      b.append(field('What they say (leave a blank line between pages; pages play in order)', t));
      b.append(el('label', {}, el('input', { type: 'checkbox', checked: !!o.wander, onchange: (e) => { pushUndo(); o.wander = e.target.checked ? 1.5 : false; } }), 'Wanders a little'));
    }
    if (o.type === 'node') b.append(field('Gives', sel_(o, 'item', items)));
    if (o.type === 'chest') b.append(field('Id (unique; remembers if opened)', inp(o, 'id')), field('Loot {item: count}', jsonInp(o, 'loot')), el('div', { class: 'dim', style: 'font-size:11px' }, 'Items: ' + items.join(', ')));
    if (o.type === 'sign') b.append(field('Text', inp(o, 'text', 'area')));
    if (o.type === 'tome') b.append(field('Teaches', sel_(o, 'formula', Object.keys(FORMULAS))));
    if (o.type === 'campfire') b.append(field('Camp id', inp(o, 'id')), el('div', { class: 'dim' }, 'Resting here saves the game and becomes where Quill wakes after a defeat.'));
    pos();
  }
  if (k === 'spawn') { b.append(field('Enemy', sel_(o, 'type', Object.keys(ENEMIES))), el('div', { class: 'dim', style: 'font-size:12px' }, 'About 1 in 8 normal enemies spawns as a gold Champion. Beaten bosses never return.')); pos(); }
  if (k === 'cache') { b.append(field('Id (unique)', inp(o, 'id')), field('Loot {item: count}', jsonInp(o, 'loot')), el('div', { class: 'dim', style: 'font-size:12px' }, 'Bone sniffs these out when he’s in the party.')); pos(); }
  if (k === 'light') { const c = el('input', { type: 'color', value: '#' + [o.r, o.g, o.b].map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('') }); c.onchange = () => { pushUndo(); const n = parseInt(c.value.slice(1), 16); o.r = ((n >> 16) & 255) / 255; o.g = ((n >> 8) & 255) / 255; o.b = (n & 255) / 255; draw(); }; b.append(field('Colour', c), field('Reach', inp(o, 'rad', 'number')), field('Flicker 0–0.5', inp(o, 'flick', 'number')), field('Height above ground', inp({ get dy() { return +(o.y - world.groundAt(o.x, o.z)).toFixed(2); }, set dy(v) { o.y = world.groundAt(o.x, o.z) + v; } }, 'dy', 'number'))); pos(); }
  if (k === 'breakable') { b.append(field('Kind', sel_(o, 'kind', ['pot', 'grass'], renderDecor))); pos(); }
  if (k === 'entry') {
    const nm = el('input', { type: 'text', value: sel.name }); nm.onchange = () => { const v = nm.value.trim(); if (!v || world.entries[v]) return toast('Pick a new, unique name'); pushUndo(); world.entries[v] = world.entries[sel.name]; delete world.entries[sel.name]; sel.name = v; draw(); };
    b.append(field('Name (exits in other regions arrive here; "start" is the default)', nm)); pos();
  }
  if (k === 'exit') {
    const ids = regionIds().filter((r) => r !== world.id);
    const atSel = () => { const s = el('select', { onchange: () => { pushUndo(); o.at = s.value; draw(); } }); s.append(el('option', { value: '' }, '(pick)')); for (const n of o.to ? entriesOf(o.to) : []) s.append(el('option', { value: n, selected: o.at === n }, n)); return s; };
    let atBox = field('Arrive at', atSel());
    b.append(field('Leads to', sel_(o, 'to', [['', '(pick a region)'], ...ids.map((r) => [r, REGIONS[r]?.name || edits[r]?.name || r])], () => { o.at = ''; const n = field('Arrive at', atSel()); atBox.replaceWith(n); atBox = n; })), atBox);
    b.append(el('div', { class: 'dim', style: 'font-size:12px' }, 'Walking into this box moves the party to the arrival point in the other region. Put one on each side of a road, and remember the way back.'));
    b.append(el('div', { class: 'row' }, ...['x0', 'z0', 'x1', 'z1'].map((q) => field(q, inp(o, q, 'number')))));
  }
  if (k === 'label') b.append(field('Name (shown when you walk in)', inp(o, 'name')), el('div', { class: 'row' }, ...['x0', 'z0', 'x1', 'z1'].map((q) => field(q, inp(o, q, 'number')))));
  if (k === 'ambush') b.append(field('Id', inp(o, 'id')), el('div', { class: 'row' }, field('centre x', inp(o, 'cx', 'number')), field('centre z', inp(o, 'cz', 'number')), field('radius x', inp(o, 'rx', 'number')), field('radius z', inp(o, 'rz', 'number'))), field('Waves [[type, x, z], …] per wave', jsonInp(o, 'waves')), field('Reward {item: count}', jsonInp(o, 'loot')), el('div', { class: 'dim', style: 'font-size:11px' }, 'Enemies: ' + Object.keys(ENEMIES).join(', ')));
  b.append(el('div', { class: 'row', style: 'margin-top:12px' }, el('button', { class: 'small', onclick: duplicateSel }, 'Duplicate'), el('button', { class: 'small danger', onclick: () => { pushUndo(); removeSel(sel); sel = null; renderDecor(); draw(); closeDrawers(); } }, 'Delete')));
  closeDrawers(); $('#insp').classList.add('open');
}

// ---------------------------------------------------------------- regions drawer, settings, new, check
function buildRegions() {
  const list = $('#regList'); list.innerHTML = '';
  for (const id of regionIds()) {
    const d = defOf(id), state = dirty.has(id) ? 'unsaved' : readLocal(DEV_WORLD)?.regions?.[id] ? 'saved here' : committed.regions[id] ? 'in repo' : 'built-in';
    const extra = edits[id] ? el('button', { class: 'small danger', onclick: (e) => { e.stopPropagation(); discard(id); } }, CODE[id] ? 'Revert' : 'Delete') : null;
    list.append(el('div', { class: 'reg' + (world?.id === id ? ' sel' : ''), onclick: () => openRegion(id) }, el('b', {}, d.name), el('small', {}, `${id} · ${d.W}×${d.H} · ${state}`), extra));
  }
  list.append(el('div', { class: 'row', style: 'margin-top:10px' }, el('button', { class: 'small', onclick: importWorld }, 'Import world.json…')));
}
$('#bRegions').onclick = () => { closeDrawers(); buildRegions(); $('#regions').classList.add('open'); };
$('#bNewReg').onclick = async () => {
  const r = await form('New region', [
    { key: 'id', label: 'Id (short, letters only: riverbend)', value: '' }, { key: 'name', label: 'Name shown in game', value: 'New Lands' },
    { key: 'W', label: 'Width (tiles)', type: 'number', value: 48 }, { key: 'H', label: 'Height (tiles)', type: 'number', value: 40 },
    { key: 'surf', label: 'Ground', type: 'select', options: Object.keys(SURF).filter((s) => s !== 'water'), value: 'grass' },
    { key: 'env', label: 'Light', type: 'select', options: Object.keys(ENV), value: 'camp' },
    { key: 'music', label: 'Music', type: 'select', options: ['wild', 'village', 'ruins', 'fen', 'frost', 'maw'], value: 'wild' },
  ], { ok: 'Create', note: 'Then add an Exit (Area tool) on an edge, and a matching exit in the region you come from.' });
  if (!r) return;
  const id = r.id.trim(); if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(id) || defOf(id)) return toast('Pick a new id: letters and numbers');
  const W = clamp(r.W | 0, 16, 128), H = clamp(r.H | 0, 16, 128);
  const w = new World({ id, name: r.name, W, H, seed: Math.floor(Math.random() * 1e6), env: ENV[r.env], music: r.music, wild: r.surf, build: (t) => { for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) t.set(x, z, r.surf, 0); t.entry('start', W / 2, H / 2); } });
  edits[id] = w.serialize(); dirty.add(id); markDirty(); openRegion(id);
};
async function openSettings() {
  const w = world, envName = Object.entries(ENV).find(([, v]) => JSON.stringify(v) === JSON.stringify(w.env))?.[0] || 'camp';
  const r = await form('Region settings', [
    { key: 'name', label: 'Name', value: w.name }, { key: 'W', label: 'Width', type: 'number', value: w.W }, { key: 'H', label: 'Height', type: 'number', value: w.H },
    { key: 'env', label: 'Light', type: 'select', options: Object.keys(ENV), value: envName }, { key: 'music', label: 'Music', type: 'select', options: ['wild', 'village', 'ruins', 'fen', 'frost', 'maw'], value: w.music },
    { key: 'wild', label: 'Wild ground (beyond the edge)', type: 'select', options: Object.keys(SURF).filter((s) => s !== 'water'), value: w.def.wild || 'grass' },
    { key: 'trees', label: 'Edge forest trees (comma list: ash, green, pine, dead)', value: (w.def.marginTrees || ['ash', 'pine', 'green']).join(', ') },
  ], { ok: 'Apply', note: 'Resizing keeps the top-left corner; things outside the new size are dropped.' });
  if (!r) return;
  pushUndo();
  const b = w.serialize(); b.name = r.name; b.env = ENV[r.env]; b.music = r.music; b.wild = r.wild; b.marginTrees = r.trees.split(',').map((s) => s.trim()).filter(Boolean);
  const nW = clamp(r.W | 0, 16, 128), nH = clamp(r.H | 0, 16, 128);
  edits[w.id] = nW !== w.W || nH !== w.H ? resized(b, nW, nH) : b; openRegion(w.id, true); markDirty();
}
function resized(b, nW, nH) {
  const old = new World({ ...defOf(b.id), baked: b }), nw = new World({ id: b.id, name: b.name, W: nW, H: nH, seed: b.seed, env: b.env, music: b.music, wild: b.wild, marginTrees: b.marginTrees, build: () => {} });
  for (let z = 0; z < nH; z++) for (let x = 0; x < nW; x++) { const j = nw.i(x, z); if (old.inb(x, z)) { const i = old.i(x, z); for (const k of ['h', 'drop', 'block', 'solid', 'gate', 'crack', 'boulder', 'keep']) nw[k][j] = old[k][i]; nw.surf[j] = old.surf[i]; nw.blockTex[j] = old.blockTex[i]; } else nw.surf[j] = b.wild || 'grass'; }
  const ok = (o) => o.x < nW && o.z < nH;
  for (const k of ['decor', 'lights', 'emitters', 'interact', 'spawns', 'breakables', 'caches', 'rocksInWater']) nw[k] = old[k].filter((o) => !o.margin && ok(o));
  nw.exits = old.exits.filter((e) => e.x0 < nW && e.z0 < nH); nw.labels = old.labels; nw.ambushes = old.ambushes.filter((a) => a.cx < nW && a.cz < nH);
  nw.lodges = old.lodges.filter((l) => l.cx < nW && l.cz < nH); nw.rounds = old.rounds.filter((l) => l.cx < nW && l.cz < nH); nw.houses = old.houses.filter((l) => l.x1 <= nW && l.z1 <= nH); nw.falls = old.falls;
  nw.entries = Object.fromEntries(Object.entries(old.entries).filter(([, p]) => p.x < nW && p.z < nH)); nw.arena = old.arena;
  return nw.serialize();
}
function checkRegion() {
  const w = world, out = [];
  if (!Object.keys(w.entries).length) out.push('No arrival points: add one (Place > Arrival point) named "start".');
  for (const e of w.exits) {
    if (!e.to) out.push('An exit leads nowhere: select it and pick a region.');
    else if (!defOf(e.to)) out.push(`Exit to "${e.to}": that region doesn't exist.`);
    else if (!e.at || !entriesOf(e.to).includes(e.at)) out.push(`Exit to ${e.to}: pick an arrival point there.`);
    for (const [n, p] of Object.entries(w.entries)) if (p.x >= e.x0 - 0.6 && p.x <= e.x1 + 0.6 && p.z >= e.z0 - 1.2 && p.z <= e.z1 + 1.2) out.push(`Arrival point "${n}" is too close to an exit; players would bounce straight back.`);
  }
  for (const id of regionIds()) { if (id === w.id) continue; let wd; try { wd = id === w.id ? w : new World(defOf(id)); } catch { continue; } if (wd.exits.some((e) => e.to === w.id) && !w.exits.some((e) => e.to === id)) out.push(`${wd.name} has a road here, but there's no road back to it.`); }
  const ids = new Set(); for (const i of w.interact) if (i.id && ['npc', 'chest'].includes(i.type)) { if (ids.has(i.id)) out.push(`Two things share the id "${i.id}".`); ids.add(i.id); }
  for (const i of w.interact) if (i.type === 'npc' && !i.lines?.length && !['elder', 'willow', 'smith', 'hunter', 'trader', 'kid', 'villager', 'villager2', 'fisher', 'cattail', 'moss', 'larkspur'].includes(i.id)) out.push(`NPC ${i.name || i.id} has nothing to say.`);
  for (const s of w.spawns) { const t = w.i(Math.floor(s.x), Math.floor(s.z)); if (w.solid[t] || w.block[t] > 0.5) out.push(`${s.type} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)} starts inside a wall.`); }
  form(out.length ? `${out.length} thing${out.length > 1 ? 's' : ''} to look at` : 'All good', [], { ok: 'OK', note: out.length ? out.join('\n') : 'Exits, arrival points, ids and spawns look fine.' }).then(() => {});
  if (out.length) setTimeout(() => { const n = $('.modal .box .dim'); if (n) n.style.whiteSpace = 'pre-line'; }, 0);
}
async function discard(id) {
  const built = !!CODE[id];
  if (!(await confirmBox(built ? `Revert ${defOf(id).name}?` : `Delete ${defOf(id).name}?`, built ? 'Throws away every edit to this region (in this browser) and goes back to the built-in version. If it is in data/world.json, export afterwards to remove it there too.' : 'Removes this region from this browser. Export afterwards to remove it from data/world.json.', built ? 'Revert' : 'Delete'))) return;
  delete edits[id]; dirty.delete(id);
  const local = readLocal(DEV_WORLD) || emptyWorld(); delete local.regions[id]; localStorage.setItem(DEV_WORLD, JSON.stringify(local));
  if (committed.regions[id]) toast('Still in data/world.json until you export');
  if (world?.id === id) { world = null; openRegion(built ? id : 'village'); } else buildRegions();
}
async function importWorld() {
  const t = await pickFile(); if (!t) return;
  try { const w = JSON.parse(t); for (const [id, b] of Object.entries(w.regions || {})) { edits[id] = b; dirty.add(id); } markDirty(); buildRegions(); toast('Imported'); if (world && w.regions?.[world.id]) openRegion(world.id, true); } catch { toast('That file is not a world.json'); }
}

// ---------------------------------------------------------------- save / playtest / export
function saveAll() {
  if (world && dirty.has(world.id)) edits[world.id] = world.serialize();
  const local = { v: 1, regions: {} };
  for (const id of Object.keys(edits)) if (dirty.has(id) || readLocal(DEV_WORLD)?.regions?.[id]) local.regions[id] = edits[id];
  try { localStorage.setItem(DEV_WORLD, JSON.stringify(local)); unsaved = false; $('#bSave').classList.remove('primary'); toast('Saved in this browser — Playtest uses it'); return true; }
  catch { toast('Browser storage is full — Export instead'); return false; }
}
$('#bSave').onclick = saveAll;
$('#bPlay').onclick = () => {
  if (!saveAll()) return;
  let p = sel?.ref && sel.ref.x !== undefined ? { x: sel.ref.x, z: sel.ref.z + 1 } : null;
  if (!p) { const c = cv.getBoundingClientRect(), d = devicePixelRatio || 1; p = { x: clamp((c.width * d / 2 - view.ox) / view.z, 1, world.W - 1), z: clamp((c.height * d / 2 - view.oy) / view.z, 1, world.H - 1) }; }
  window.open(`../index.html?dev=1&region=${world.id}&x=${p.x.toFixed(1)}&z=${p.z.toFixed(1)}`, '_blank');
};
$('#bExport').onclick = () => { if (world && dirty.has(world.id)) edits[world.id] = world.serialize(); exportDialog('world.json', JSON.stringify({ v: 1, regions: edits }), 'data/world.json'); };

// ---------------------------------------------------------------- 3D preview (the game's own renderer)
let R3 = null, three = false, orbit = { yaw: 0, pitch: 0.68, dist: 16, x: 0, z: 0 }, t0 = performance.now();
const gl = $('#gl');
function enter3D() {
  if (!R3) { R3 = new Renderer(gl); R3.setAtlases(tAtlas.canvas, sAtlas.canvas); R3.quality = { scale: 0.8, shadows: true, shadowSize: 1024, dof: false, bloom: true }; }
  world.decor = world.decor.filter((d) => !d.margin); world.dressMargin(rng(world.def.seed || 1337));
  R3.setWorldMesh(world.buildMesh());
  R3.setStatic((b) => { for (const d of world.decor) b.push(frames[d.frame], d.x, d.y, d.z, d.flat ? { s: d.s, flip: d.flip, flat: 1, ay: 0.5 } : { s: d.s, flip: d.flip }); });
  R3.env = { amb: [...world.env.amb], sun: [...world.env.sun], fog: [...world.env.fog] }; R3.post.fade = 1;
  const c = cv.getBoundingClientRect(), d = devicePixelRatio || 1; orbit.x = clamp((c.width * d / 2 - view.ox) / view.z, 0, world.W); orbit.z = clamp((c.height * d / 2 - view.oy) / view.z, 0, world.H);
  document.body.classList.add('three'); three = true; R3.resize(); $('#b3d').classList.add('on');
  $('#hint').textContent = 'Drag to look around, two fingers to move and zoom. 3D again to go back.';
  requestAnimationFrame(loop3D);
}
function exit3D() { three = false; document.body.classList.remove('three'); $('#b3d').classList.remove('on'); $('#hint').textContent = HINTS[tool]; world.decor = world.decor.filter((d) => !d.margin); }
function loop3D(now) {
  if (!three) return;
  const R = R3, t = (now - t0) / 1000; R.cut.clear(); R.alpha.clear(); R.add.clear();
  for (const o of world.interact) { const y = world.groundAt(o.x, o.z), fr = { node: 'node_' + o.item, chest: 'chest', npc: (o.sprite || o.id) + '_down_idle0', tome: 'dryingRack', cage: 'cage' }[o.type]; if (fr && frames[fr]) R.cut.push(frames[fr], o.x, y, o.z, {}); }
  for (const s of world.spawns) { const nm = [s.type + '_side_idle0', s.type + '_down_idle0', s.type + '_0'].find((n) => frames[n]); if (nm) R.cut.push(frames[nm], s.x, world.groundAt(s.x, s.z), s.z, {}); }
  for (const b of world.breakables) R.cut.push(frames[b.kind === 'pot' ? 'pot1' : 'tallgrass'], b.x, world.groundAt(b.x, b.z), b.z, {});
  const c = R.cam; c.x = orbit.x; c.z = orbit.z; c.y = world.groundAt(clamp(orbit.x, 0, world.W - 0.01), clamp(orbit.z, 0, world.H - 0.01)); c.yaw = orbit.yaw; c.pitch = orbit.pitch; c.dist = orbit.dist;
  const L = world.lights.map((l) => ({ ...l, i: 1.15 * (l.k || 1), d: Math.hypot(l.x - c.x, l.z - c.z) })).sort((a, b) => a.d - b.d).slice(0, 16);
  R.setLights(L); R.focus = null; R.render(t);
  requestAnimationFrame(loop3D);
}
const g3 = new Map(); let g3s = null;
gl.addEventListener('pointerdown', (e) => { try { gl.setPointerCapture(e.pointerId); } catch { /* lost pointer */ } g3.set(e.pointerId, { x: e.clientX, y: e.clientY }); g3s = { ...orbit, pts: [...g3.values()].map((p) => ({ ...p })) }; });
gl.addEventListener('pointermove', (e) => {
  if (!g3.has(e.pointerId)) return; g3.set(e.pointerId, { x: e.clientX, y: e.clientY }); const v = [...g3.values()];
  if (v.length === 1) { const a = g3s.pts[0]; orbit.yaw = g3s.yaw - (v[0].x - a.x) * 0.008; orbit.pitch = clamp(g3s.pitch + (v[0].y - a.y) * 0.005, 0.25, 1.35); }
  else if (g3s.pts.length >= 2) {
    const [a0, b0] = g3s.pts, [a, b] = v, d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y), d1 = Math.hypot(a.x - b.x, a.y - b.y);
    orbit.dist = clamp(g3s.dist * (d0 / Math.max(1, d1)), 6, 60);
    const mx = ((a.x + b.x) - (a0.x + b0.x)) / 2, my = ((a.y + b.y) - (a0.y + b0.y)) / 2, s = orbit.dist / 400, cs = Math.cos(orbit.yaw), sn = Math.sin(orbit.yaw);
    orbit.x = g3s.x - (mx * cs + my * sn) * s; orbit.z = g3s.z - (-mx * sn + my * cs) * s;
  }
});
const g3up = (e) => { g3.delete(e.pointerId); g3s = { ...orbit, pts: [...g3.values()].map((p) => ({ ...p })) }; };
gl.addEventListener('pointerup', g3up); gl.addEventListener('pointercancel', g3up);
gl.addEventListener('wheel', (e) => { e.preventDefault(); orbit.dist = clamp(orbit.dist * (e.deltaY > 0 ? 1.1 : 0.9), 6, 60); }, { passive: false });
$('#b3d').onclick = () => (three ? exit3D() : enter3D());

// ---------------------------------------------------------------- keys, drawers, go
addEventListener('keydown', (e) => {
  if (e.target.matches('input,textarea,select')) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); (e.shiftKey ? $('#bRedo') : $('#bUndo')).onclick(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { pushUndo(); removeSel(sel); sel = null; renderDecor(); draw(); }
  const map = { v: 'select', g: 'ground', h: 'height', c: 'cliff', w: 'water', t: 'trees', p: 'place', a: 'area', e: 'erase' }; if (map[k] && !e.metaKey && !e.ctrlKey) setTool(map[k]);
  if (k === '[') { brush = Math.max(1, brush - 1); buildOpts(); } if (k === ']') { brush = Math.min(5, brush + 1); buildOpts(); }
});
function closeDrawers() { $$('.drawer').forEach((d) => d.classList.remove('open')); }
$$('[data-close]').forEach((b) => (b.onclick = closeDrawers));

gC = document.createElement('canvas'); gX = gC.getContext('2d'); dC = document.createElement('canvas'); dX = dC.getContext('2d');
buildTools(); resize();
let first = localStorage.getItem('qab_map_last'); if (!first || !defOf(first)) first = 'village';
openRegion(first); setTool('select');
