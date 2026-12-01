// Asset Studio: paint and animate the game's pixel art.
// Every sprite/tile the game paints in code can be opened, edited and saved as an override; new names add new art.
// Save keeps work in this browser (Playtest uses it); Export writes data/assets.json for the repo.
import { $, $$, el, toast, form, confirmBox, exportDialog, pickFile, blank, clonePx, pxCanvas, pxToPNG, pxFromAtlas, hex, rgb } from './common.js';
import { buildTileAtlas, buildSpriteAtlas, setArtOverrides } from '../art.js';
import { fetchJSON, readLocal, mergeAssets, decodePNG, DEV_ASSETS, emptyAssets } from '../content.js';

// ---------------------------------------------------------------- originals (painted in code)
setArtOverrides({});
const tAtlas = buildTileAtlas(), sAtlas = buildSpriteAtlas();
const ORIG = { sprites: { ...sAtlas.frames }, tiles: { ...tAtlas.frames } };
const ATLAS = { sprites: sAtlas.canvas, tiles: tAtlas.canvas };

// ---------------------------------------------------------------- saved work
const committed = (await fetchJSON('../data/assets.json')) || emptyAssets();
let store = mergeAssets(committed, readLocal(DEV_ASSETS));
const px = { sprites: {}, tiles: {} };
for (const k of ['sprites', 'tiles']) for (const [n, v] of Object.entries(store[k])) { try { px[k][n] = await decodePNG(v.png); } catch { /* skip broken */ } }
let unsaved = false;
const markDirty = () => { unsaved = true; $('#bSave').classList.add('primary'); };
addEventListener('beforeunload', (e) => { if (unsaved) { e.preventDefault(); e.returnValue = ''; } });

const getPx = (kind, name) => px[kind][name] || (ORIG[kind][name] ? pxFromAtlas(ATLAS[kind], ORIG[kind][name]) : null);
const allNames = (kind) => [...new Set([...Object.keys(ORIG[kind]), ...Object.keys(px[kind])])].filter((n) => !(kind === 'sprites' && n.startsWith('portrait')));

// ---------------------------------------------------------------- palette (from ART_DIRECTION + the painted sprites)
const GAME_PAL = ['#1b1422', '#2a1e1a', '#3a2418', '#5a3a22', '#7a5232', '#8a5a34', '#a8784a', '#c8a878', '#e8d8b0', '#f4ecd8',
  '#d09a70', '#b88058', '#a06a48', '#5a3a24', '#241a22', '#c8302a', '#e04a3a', '#ff8a3a', '#f0c060', '#e8b040',
  '#2a9a94', '#4ab0c8', '#8ad0e0', '#3e7030', '#4e7a2e', '#6a9a3a', '#86ac46', '#c8d878', '#8a8486', '#c8c0b8', '#6e6670', '#4a3a3e'];
let recent = [];

// ---------------------------------------------------------------- editor state
const cv = $('#cv'), ctx = cv.getContext('2d'), pv = $('#pv'), pctx = pv.getContext('2d');
let cur = null; // { kind, name, p }
let tool = 'pencil', color = [27, 20, 34, 255], mirror = false, onion = false, grid = true, playing = false;
let view = { z: 10, ox: 0, oy: 0 };
const hist = new Map(); // name -> { u: [], r: [] }
const H = () => { const k = cur.kind + ':' + cur.name; if (!hist.has(k)) hist.set(k, { u: [], r: [] }); return hist.get(k); };
const pushUndo = () => { const h = H(); h.u.push(clonePx(cur.p)); if (h.u.length > 60) h.u.shift(); h.r.length = 0; };

function open(kind, name, keepView) {
  const p = getPx(kind, name); if (!p) return toast('Not found: ' + name);
  cur = { kind, name, p: clonePx(p) };
  $('#name').textContent = name;
  $('#info').textContent = ` ${p.w}×${p.h}${ORIG[kind][name] ? '' : ' · new'}${px[kind][name] ? ' · edited' : ''}`;
  if (!keepView) fit();
  buildPalette(); buildAnim(); draw(); drawPreview();
  localStorage.setItem('qab_studio_last', JSON.stringify([kind, name]));
}
// write the working copy back into the store
function commit() {
  px[cur.kind][cur.name] = clonePx(cur.p); markDirty();
  $('#info').textContent = ` ${cur.p.w}×${cur.p.h}${ORIG[cur.kind][cur.name] ? '' : ' · new'} · edited`;
  buildAnim(); drawPreview(); buildPalette(true);
}

// ---------------------------------------------------------------- canvas view
function resize() { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); draw(); }
function fit() {
  if (!cur) return;
  const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1, W = r.width * d, Hh = r.height * d;
  view.z = Math.max(2, Math.floor(Math.min((W * 0.8) / cur.p.w, (Hh * 0.8) / cur.p.h)));
  view.ox = Math.round((W - cur.p.w * view.z) / 2); view.oy = Math.round((Hh - cur.p.h * view.z) / 2);
  draw();
}
addEventListener('resize', resize);

function draw() {
  if (!cur) return;
  const { z, ox, oy } = view, p = cur.p;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(ox, oy, p.w * z, p.h * z);
  if (onion) { const sib = siblings(); const i = sib.indexOf(cur.name); const prev = sib[(i - 1 + sib.length) % sib.length]; if (prev && prev !== cur.name) { const q = getPx(cur.kind, prev); if (q) { ctx.globalAlpha = 0.3; ctx.drawImage(pxCanvas(q), ox + ((p.w - q.w) / 2) * z, oy + (p.h - q.h) * z, q.w * z, q.h * z); ctx.globalAlpha = 1; } } }
  ctx.drawImage(pxCanvas(p), ox, oy, p.w * z, p.h * z);
  if (grid && z >= 6) {
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= p.w; x++) { ctx.moveTo(ox + x * z + 0.5, oy); ctx.lineTo(ox + x * z + 0.5, oy + p.h * z); }
    for (let y = 0; y <= p.h; y++) { ctx.moveTo(ox, oy + y * z + 0.5); ctx.lineTo(ox + p.w * z, oy + y * z + 0.5); }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(232,194,122,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(ox - 0.5, oy - 0.5, p.w * z + 1, p.h * z + 1);
  if (cur.kind === 'sprites') { // feet line + centre: sprites stand on their bottom row, centred
    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(158,224,122,0.5)';
    ctx.beginPath(); ctx.moveTo(ox + (p.w * z) / 2, oy - 6); ctx.lineTo(ox + (p.w * z) / 2, oy + p.h * z + 6); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(158,224,122,0.6)'; ctx.fillRect(ox, oy + p.h * z + 2, p.w * z, 2);
  }
  if (mirror) { ctx.strokeStyle = 'rgba(74,176,200,0.8)'; ctx.beginPath(); ctx.moveTo(ox + (p.w * z) / 2, oy); ctx.lineTo(ox + (p.w * z) / 2, oy + p.h * z); ctx.stroke(); }
}

// ---------------------------------------------------------------- painting
const idx = (x, y) => (y * cur.p.w + x) * 4;
const inside = (x, y) => x >= 0 && y >= 0 && x < cur.p.w && y < cur.p.h;
function plot(x, y, c) {
  const pts = [[x, y]]; if (mirror) pts.push([cur.p.w - 1 - x, y]);
  for (const [a, b] of pts) if (inside(a, b)) { const i = idx(a, b); cur.p.d[i] = c[0]; cur.p.d[i + 1] = c[1]; cur.p.d[i + 2] = c[2]; cur.p.d[i + 3] = c[3]; }
}
function line(x0, y0, x1, y1, c) { const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; for (;;) { plot(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } }
function fill(x, y, c) {
  if (!inside(x, y)) return; const d = cur.p.d, i0 = idx(x, y), t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
  if (t.every((v, k) => v === c[k])) return;
  const same = (i) => d[i] === t[0] && d[i + 1] === t[1] && d[i + 2] === t[2] && d[i + 3] === t[3];
  const st = [[x, y]];
  while (st.length) { const [a, b] = st.pop(); if (!inside(a, b)) continue; const i = idx(a, b); if (!same(i)) continue; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3]; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
}
const toPx = (e) => { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; return [Math.floor(((e.clientX - r.left) * d - view.ox) / view.z), Math.floor(((e.clientY - r.top) * d - view.oy) / view.z)]; };

const ptrs = new Map(); let stroke = null, pinch = null;
cv.addEventListener('pointerdown', (e) => {
  try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic or lost pointer */ } ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!cur) return;
  if (ptrs.size === 2) { // second finger: cancel a fresh stroke and pinch instead
    if (stroke && stroke.snap && performance.now() - stroke.t0 < 250) { cur.p = stroke.snap; H().u.pop(); draw(); }
    stroke = null; const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, z: view.z, ox: view.ox, oy: view.oy }; return;
  }
  const [x, y] = toPx(e);
  if (tool === 'pan') { stroke = { pan: true, sx: e.clientX, sy: e.clientY, ox: view.ox, oy: view.oy }; return; }
  if (tool === 'picker') { if (inside(x, y)) { const i = idx(x, y); if (cur.p.d[i + 3]) setColor([cur.p.d[i], cur.p.d[i + 1], cur.p.d[i + 2], 255]); setTool('pencil'); } return; }
  pushUndo(); stroke = { t0: performance.now(), snap: clonePx(cur.p), lx: x, ly: y, sx: x, sy: y };
  if (tool === 'fill') { fill(x, y, color); if (mirror) fill(cur.p.w - 1 - x, y, color); finish(); return; }
  if (tool === 'pencil' || tool === 'eraser') { plot(x, y, tool === 'eraser' ? [0, 0, 0, 0] : color); draw(); }
});
cv.addEventListener('pointermove', (e) => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const d = devicePixelRatio || 1;
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()], nd = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const z = Math.max(1, Math.min(64, Math.round(pinch.z * (nd / pinch.d)))), r = cv.getBoundingClientRect();
    const px0 = ((pinch.cx - r.left) * d - pinch.ox) / pinch.z, py0 = ((pinch.cy - r.top) * d - pinch.oy) / pinch.z;
    view.z = z; view.ox = (cx - r.left) * d - px0 * z; view.oy = (cy - r.top) * d - py0 * z; draw(); return;
  }
  if (!stroke) return;
  if (stroke.pan) { view.ox = stroke.ox + (e.clientX - stroke.sx) * d; view.oy = stroke.oy + (e.clientY - stroke.sy) * d; draw(); return; }
  const [x, y] = toPx(e);
  if (tool === 'pencil' || tool === 'eraser') { if (x !== stroke.lx || y !== stroke.ly) { line(stroke.lx, stroke.ly, x, y, tool === 'eraser' ? [0, 0, 0, 0] : color); stroke.lx = x; stroke.ly = y; draw(); } }
  if (tool === 'move') { const dx = x - stroke.sx, dy = y - stroke.sy, s = stroke.snap, p = blank(s.w, s.h); for (let yy = 0; yy < s.h; yy++) for (let xx = 0; xx < s.w; xx++) { const X = xx - dx, Y = yy - dy; if (X < 0 || Y < 0 || X >= s.w || Y >= s.h) continue; const a = (Y * s.w + X) * 4, b = (yy * s.w + xx) * 4; for (let k = 0; k < 4; k++) p.d[b + k] = s.d[a + k]; } cur.p = p; draw(); }
});
const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (stroke && !stroke.pan && ptrs.size === 0) finish(); else if (ptrs.size === 0) stroke = null; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1, mx = (e.clientX - r.left) * d, my = (e.clientY - r.top) * d; const z = Math.max(1, Math.min(64, view.z + (e.deltaY < 0 ? 1 : -1))); view.ox = mx - ((mx - view.ox) / view.z) * z; view.oy = my - ((my - view.oy) / view.z) * z; view.z = z; draw(); }, { passive: false });
function finish() { stroke = null; draw(); commit(); }

// ---------------------------------------------------------------- tools & toggles
function setTool(t) { tool = t; $$('#tools [data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); }
$$('#tools [data-t]').forEach((b) => (b.onclick = () => setTool(b.dataset.t)));
$('#bMirror').onclick = (e) => { mirror = !mirror; e.target.classList.toggle('on', mirror); draw(); };
$('#bOnion').onclick = (e) => { onion = !onion; e.target.classList.toggle('on', onion); draw(); };
$('#bGrid').onclick = (e) => { grid = !grid; e.target.classList.toggle('on', grid); draw(); };
$('#bFit').onclick = fit;
$('#bUndo').onclick = () => { const h = H(); if (!h.u.length) return; h.r.push(clonePx(cur.p)); cur.p = h.u.pop(); draw(); commit(); };
$('#bRedo').onclick = () => { const h = H(); if (!h.r.length) return; h.u.push(clonePx(cur.p)); cur.p = h.r.pop(); draw(); commit(); };
addEventListener('keydown', (e) => {
  if (e.target.matches('input,textarea,select')) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); (e.shiftKey ? $('#bRedo') : $('#bUndo')).onclick(); return; }
  const map = { b: 'pencil', e: 'eraser', g: 'fill', i: 'picker', m: 'move', h: 'pan' }; if (map[k]) setTool(map[k]);
  if (k === 'x') $('#bMirror').click(); if (k === 'o') $('#bOnion').click(); if (k === 'f') fit();
});

// ---------------------------------------------------------------- palette
function setColor(c) { color = c; const h = hex(c[0], c[1], c[2]); recent = [h, ...recent.filter((x) => x !== h)].slice(0, 10); buildPalette(true); }
let picker;
function buildPalette(keep) {
  const pal = $('#pal'); pal.innerHTML = '';
  const curEl = el('div', { id: 'cur', title: 'Tap for any colour', onclick: () => { picker ||= el('input', { type: 'color', style: 'position:fixed;left:-99px', oninput: (e) => setColor([...rgb(e.target.value), 255]) }); document.body.append(picker); picker.value = hex(color[0], color[1], color[2]); picker.click(); } }, el('i', { style: `background:${hex(color[0], color[1], color[2])}` }));
  pal.append(curEl);
  const cHex = hex(color[0], color[1], color[2]);
  const sw = (h) => el('div', { class: 'sw' + (h === cHex ? ' sel' : ''), style: `background:${h}`, onclick: () => { setColor([...rgb(h), 255]); if (tool === 'eraser' || tool === 'picker') setTool('pencil'); } });
  if (recent.length) { pal.append(el('span', { class: 'lbl' }, 'recent')); recent.forEach((h) => pal.append(sw(h))); }
  // colours already in this sprite: keeps edits on-model
  if (cur) { const cnt = new Map(), d = cur.p.d; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) { const h = hex(d[i], d[i + 1], d[i + 2]); cnt.set(h, (cnt.get(h) || 0) + 1); } const top = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map((e) => e[0]); if (top.length) { pal.append(el('span', { class: 'lbl' }, 'in sprite')); top.forEach((h) => pal.append(sw(h))); } }
  pal.append(el('span', { class: 'lbl' }, 'game')); GAME_PAL.forEach((h) => pal.append(sw(h)));
}

// ---------------------------------------------------------------- animation strip
// frames named like quill_down_walk0..3 are one animation; the strip shows every frame of this character & view
const animOf = (n) => { const m = n.match(/^(.*?)(\d+)$/); return m ? { prefix: m[1], i: +m[2] } : null; };
const dirOf = (n) => n.match(/^(.+?)_(down|up|side)_(.+)$/);
function siblings() { const a = animOf(cur.name); if (!a) return [cur.name]; const out = []; for (let i = 0; ; i++) { const n = a.prefix + i; if (!getPx(cur.kind, n)) break; out.push(n); } return out; }
function buildAnim() {
  const box = $('#anim'); box.innerHTML = '';
  if (!cur) return;
  const dm = dirOf(cur.name), names = allNames(cur.kind);
  let strip;
  if (dm) { // tabs for the other views, and every frame of this view
    for (const d of ['down', 'up', 'side']) { const alt = `${dm[1]}_${d}_${dm[3]}`; if (getPx(cur.kind, alt)) box.append(el('button', { class: 'small' + (d === dm[2] ? ' on' : ''), onclick: () => open(cur.kind, alt, true) }, d)); }
    box.append(el('span', { class: 'sep' }));
    const pre = `${dm[1]}_${dm[2]}_`; strip = names.filter((n) => n.startsWith(pre)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  } else { const a = animOf(cur.name); strip = a ? siblings() : [cur.name]; }
  for (const n of strip) {
    const p = getPx(cur.kind, n); if (!p) continue;
    const c = pxCanvas(p); c.style.width = Math.round((40 * p.w) / p.h) + 'px';
    box.append(el('div', { class: 'f' + (n === cur.name ? ' sel' : ''), onclick: () => open(cur.kind, n, true) }, c, n.replace(dm ? `${dm[1]}_${dm[2]}_` : '', '')));
  }
  const a = animOf(cur.name);
  if (a) {
    const sib = siblings(), fps = store.anims[a.prefix]?.fps || defaultFps(a.prefix);
    box.append(el('span', { class: 'sep' }),
      el('button', { class: 'small', onclick: addFrame }, 'Add frame'),
      el('button', { class: 'small', onclick: () => shiftFrame(-1) }, 'Earlier'), el('button', { class: 'small', onclick: () => shiftFrame(1) }, 'Later'),
      el('button', { class: 'small danger', onclick: removeFrame, disabled: !(a.i === sib.length - 1 && !ORIG[cur.kind][cur.name]) }, 'Remove'),
      el('label', { class: 'dim', style: 'font-size:12px' }, 'fps', el('input', { type: 'number', value: fps, min: 1, max: 30, style: 'width:56px', onchange: (e) => { store.anims[a.prefix] = { fps: Math.max(1, Math.min(30, +e.target.value || fps)) }; markDirty(); } })));
  }
}
const defaultFps = (p) => (p.endsWith('_idle') ? 2 : p.startsWith('wisp') ? 10 : 8);
function addFrame() { const a = animOf(cur.name), n = a.prefix + siblings().length; px[cur.kind][n] = clonePx(cur.p); markDirty(); open(cur.kind, n, true); toast('Added ' + n); }
function removeFrame() { delete px[cur.kind][cur.name]; delete store[cur.kind][cur.name]; markDirty(); const a = animOf(cur.name); open(cur.kind, a.prefix + Math.max(0, a.i - 1), true); }
function shiftFrame(dir) { // swap pixels with the neighbour frame (frame order = name order)
  const a = animOf(cur.name), sib = siblings(), j = a.i + dir; if (j < 0 || j >= sib.length) return;
  const other = a.prefix + j, o = clonePx(getPx(cur.kind, other)); px[cur.kind][other] = clonePx(cur.p); px[cur.kind][cur.name] = o; markDirty(); open(cur.kind, other, true);
}

// ---------------------------------------------------------------- preview (in-game scale, animated)
let pvT = 0, pvLast = performance.now();
function drawPreview(now = performance.now()) {
  if (!cur) return;
  const dt = (now - pvLast) / 1000; pvLast = now; if (playing) pvT += dt;
  pctx.imageSmoothingEnabled = false;
  if (cur.kind === 'tiles') { const s = 2, n = 3, w = cur.p.w * s; pv.width = pv.height = w * n; const c = pxCanvas(cur.p); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) pctx.drawImage(c, x * w, y * w, w, w); $('#pvLbl').textContent = 'tiled ×2'; return; }
  let p = cur.p; const a = animOf(cur.name);
  if (playing && a) { const sib = siblings(), fps = store.anims[a.prefix]?.fps || defaultFps(a.prefix); p = getPx(cur.kind, sib[Math.floor(pvT * fps) % sib.length]) || p; if (sib[Math.floor(pvT * fps) % sib.length] === cur.name) p = cur.p; }
  const s = Math.max(1, Math.min(3, Math.floor(150 / Math.max(p.w, p.h)))), W = Math.max(64, p.w * s + 24), Hh = p.h * s + 22;
  if (pv.width !== W || pv.height !== Hh) { pv.width = W; pv.height = Hh; }
  pctx.fillStyle = '#4e7a2e'; pctx.fillRect(0, 0, W, Hh); pctx.fillStyle = '#5d8a3a'; for (let i = 0; i < 30; i++) pctx.fillRect((i * 37) % W, (i * 53) % Hh, 2, 1);
  pctx.fillStyle = 'rgba(0,0,0,0.3)'; pctx.beginPath(); pctx.ellipse(W / 2, Hh - 12, p.w * s * 0.32, 4 * s * 0.6, 0, 0, 7); pctx.fill();
  pctx.drawImage(pxCanvas(p), Math.round((W - p.w * s) / 2), Hh - 12 - p.h * s, p.w * s, p.h * s);
  $('#pvLbl').textContent = `in game ×${s}`;
}
(function tick(t) { if (playing) drawPreview(t); else pvLast = t; requestAnimationFrame(tick); })(performance.now());
$('#bPlayAnim').onclick = (e) => { playing = !playing; e.target.textContent = playing ? 'Stop' : 'Play'; e.target.classList.toggle('on', playing); drawPreview(); };

// ---------------------------------------------------------------- library
let libKind = 'sprites';
const FX = new Set(['glow', 'shadow', 'ring', 'disc', 'magic', 'slash', 'spark', 'ember', 'fireball', 'rockball', 'frost', 'heal', 'debris', 'boneShard', 'arrow', 'featherShot', 'potShard', 'grassBlade']);
function groupOf(n) {
  const dm = dirOf(n); if (dm) return 'Character · ' + dm[1];
  if (n.startsWith('icon_')) return 'Icons'; if (n.startsWith('wpn_')) return 'Weapons'; if (n.startsWith('node_')) return 'Gather nodes';
  if (/^(wisp_)/.test(n)) return 'Character · wisp';
  if (/^(tree_|bush|tuft|flowers|rock\d|reeds|lily|tallgrass)/.test(n)) return 'Plants & rocks';
  if (FX.has(n)) return 'Effects'; return 'Props';
}
function buildLib() {
  const list = $('#libList'), q = $('#search').value.trim().toLowerCase(); list.innerHTML = '';
  const kind = libKind === 'tiles' ? 'tiles' : 'sprites';
  let names = libKind === 'edited' ? [...Object.keys(px.sprites).map((n) => ['sprites', n]), ...Object.keys(px.tiles).map((n) => ['tiles', n])] : allNames(kind).map((n) => [kind, n]);
  if (q) names = names.filter(([, n]) => n.toLowerCase().includes(q));
  const groups = new Map();
  for (const [k, n] of names) { const g = k === 'tiles' ? (n.includes('#') ? 'Tile variants' : 'Tiles') : libKind === 'edited' ? 'Edited' : groupOf(n); if (!groups.has(g)) groups.set(g, []); groups.get(g).push([k, n]); }
  const order = [...groups.keys()].sort((a, b) => (a.startsWith('Character') ? 0 : 1) - (b.startsWith('Character') ? 0 : 1) || a.localeCompare(b));
  if (!names.length) list.append(el('div', { class: 'dim' }, libKind === 'edited' ? 'Nothing edited yet.' : 'No matches.'));
  for (const g of order) {
    list.append(el('div', { class: 'group-title' }, g));
    const grid = el('div', { class: 'thumbs' });
    for (const [k, n] of groups.get(g).sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }))) {
      const p = getPx(k, n); if (!p) continue; const c = pxCanvas(p); const sc = Math.min(48 / p.h, 56 / p.w, 3); c.style.width = p.w * sc + 'px'; c.style.height = p.h * sc + 'px';
      grid.append(el('div', { class: 'thumb' + (cur && cur.name === n ? ' sel' : ''), onclick: () => { open(k, n); $('#lib').classList.remove('open'); } }, c, el('span', {}, n), px[k][n] ? el('i', { class: 'mark' }) : null));
    }
    list.append(grid);
  }
}
$('#bLib').onclick = () => { $('#lib').classList.add('open'); buildLib(); };
$('#bLibClose').onclick = () => $('#lib').classList.remove('open');
$$('#lib [data-k]').forEach((b) => (b.onclick = () => { libKind = b.dataset.k; $$('#lib [data-k]').forEach((x) => x.classList.toggle('on', x === b)); buildLib(); }));
$('#search').oninput = buildLib;

// ---------------------------------------------------------------- new / frame menu
const validName = (n) => /^[a-zA-Z0-9_#]+$/.test(n);
$('#bNew').onclick = async () => {
  const r = await form('New asset', [
    { key: 'kind', label: 'Kind', type: 'select', options: [['sprites', 'Sprite (character, prop, icon)'], ['tiles', 'Ground tile (16×16)']], value: 'sprites' },
    { key: 'name', label: 'Name (letters, numbers, _). For animations end with a number: totem_idle0', value: '' },
    { key: 'w', label: 'Width (px)', type: 'number', value: cur?.kind === 'sprites' ? cur.p.w : 24 },
    { key: 'h', label: 'Height (px)', type: 'number', value: cur?.kind === 'sprites' ? cur.p.h : 32 },
    { key: 'copy', label: 'Start from the open asset', type: 'check', value: false },
    { key: 'surface', label: 'Tiles: paintable as ground in the Map Editor', type: 'check', value: true },
  ], { ok: 'Create', note: 'About 13 sprite pixels = 1 tile in the world. Quill is 20×32.' });
  if (!r) return;
  if (!validName(r.name)) return toast('Use letters, numbers and _ only');
  if (getPx(r.kind, r.name)) return toast('That name already exists');
  const p = r.copy && cur ? clonePx(cur.p) : r.kind === 'tiles' ? blank(16, 16) : blank(Math.max(1, Math.min(160, r.w | 0)), Math.max(1, Math.min(160, r.h | 0)));
  px[r.kind][r.name] = p; if (r.kind === 'tiles' && r.surface) store.tiles[r.name] = { surface: true, side: 'cliff' };
  markDirty(); $('#lib').classList.remove('open'); open(r.kind, r.name);
};
$('#bMore').onclick = () => {
  if (!cur) return;
  const isOrig = !!ORIG[cur.kind][cur.name], edited = !!px[cur.kind][cur.name];
  const act = (label, fn, cls = '') => el('button', { class: cls, onclick: () => { m.remove(); fn(); } }, label);
  const box = el('div', { class: 'box' }, el('h2', {}, cur.name),
    el('div', { class: 'row' },
      act('Duplicate as…', dupAs), act('Resize canvas', resizeCanvas), act('Add outline', outline), act('Flip horizontal', flipH), act('Clear', () => { pushUndo(); cur.p.d.fill(0); draw(); commit(); }),
      isOrig && edited ? act('Revert to original', revert, 'danger') : null,
      !isOrig ? act('Delete asset', del, 'danger') : null,
      cur.kind === 'tiles' && !isOrig ? act(store.tiles[cur.name]?.surface ? 'Ground surface: on' : 'Ground surface: off', () => { const t = (store.tiles[cur.name] ||= {}); t.surface = !t.surface; markDirty(); toast('Ground surface ' + (t.surface ? 'on' : 'off')); }) : null,
      act('Import JSON…', importJSON), act('Close', () => {})));
  const m = el('div', { class: 'modal', onclick: (e) => { if (e.target === m) m.remove(); } }, box); document.body.append(m);
};
async function dupAs() { const r = await form('Duplicate as', [{ key: 'name', label: 'New name', value: cur.name + '_b' }]); if (!r || !validName(r.name)) return; if (getPx(cur.kind, r.name) && !(await confirmBox('Replace?', `${r.name} exists. Replace its pixels?`))) return; px[cur.kind][r.name] = clonePx(cur.p); markDirty(); open(cur.kind, r.name); }
async function resizeCanvas() {
  const r = await form('Resize canvas', [{ key: 'w', label: 'Width', type: 'number', value: cur.p.w }, { key: 'h', label: 'Height', type: 'number', value: cur.p.h }], { note: 'Keeps the art centred and standing on the bottom row.' });
  if (!r) return; const w = Math.max(1, Math.min(160, r.w | 0)), h = Math.max(1, Math.min(160, r.h | 0)), s = cur.p, p = blank(w, h), dx = Math.floor((w - s.w) / 2), dy = h - s.h;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; for (let k = 0; k < 4; k++) p.d[(Y * w + X) * 4 + k] = s.d[(y * s.w + x) * 4 + k]; }
  pushUndo(); cur.p = p; fit(); commit();
}
function outline() { // the game's dark outline round every opaque shape
  pushUndo(); const s = clonePx(cur.p), w = s.w, h = s.h, o = [27, 20, 34, 255];
  const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && s.d[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!op(x, y) && (op(x + 1, y) || op(x - 1, y) || op(x, y + 1) || op(x, y - 1))) { const i = (y * w + x) * 4; for (let k = 0; k < 4; k++) cur.p.d[i + k] = o[k]; }
  draw(); commit();
}
function flipH() { pushUndo(); const s = clonePx(cur.p); for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) for (let k = 0; k < 4; k++) cur.p.d[(y * s.w + x) * 4 + k] = s.d[(y * s.w + (s.w - 1 - x)) * 4 + k]; draw(); commit(); }
async function revert() { if (!(await confirmBox('Revert to the original?', 'Your edits to this frame are thrown away.', 'Revert'))) return; delete px[cur.kind][cur.name]; delete store[cur.kind][cur.name]; markDirty(); open(cur.kind, cur.name); }
async function del() { if (!(await confirmBox('Delete this asset?', cur.name, 'Delete'))) return; delete px[cur.kind][cur.name]; delete store[cur.kind][cur.name]; markDirty(); const n = allNames('sprites')[0]; open('sprites', 'quill_down_idle0'); }
async function importJSON() {
  const t = await pickFile(); if (!t) return;
  try { const a = JSON.parse(t); store = mergeAssets(store, a); for (const k of ['sprites', 'tiles']) for (const [n, v] of Object.entries(a[k] || {})) if (v.png) px[k][n] = await decodePNG(v.png); markDirty(); toast('Imported'); buildLib(); open(cur.kind, cur.name); } catch { toast('That file is not an assets.json'); }
}

// ---------------------------------------------------------------- save / playtest / export
function pack() {
  const out = { v: 1, sprites: {}, tiles: {}, anims: { ...store.anims } };
  for (const [n, p] of Object.entries(px.sprites)) out.sprites[n] = { png: pxToPNG(p) };
  for (const [n, p] of Object.entries(px.tiles)) out.tiles[n] = { ...(store.tiles[n] || {}), png: pxToPNG(p) };
  return out;
}
function save() {
  store = pack();
  try { localStorage.setItem(DEV_ASSETS, JSON.stringify(store)); unsaved = false; $('#bSave').classList.remove('primary'); toast('Saved in this browser — Playtest uses it'); return true; }
  catch { toast('Browser storage is full — Export instead'); return false; }
}
$('#bSave').onclick = save;
$('#bPlay').onclick = () => { if (save()) window.open('../index.html?dev=1&region=village', '_blank'); };
$('#bExport').onclick = () => { store = pack(); exportDialog('assets.json', JSON.stringify(store), 'data/assets.json'); };

// ---------------------------------------------------------------- go
resize();
let last = ['sprites', 'quill_down_idle0']; try { const l = JSON.parse(localStorage.getItem('qab_studio_last')); if (l && getPx(l[0], l[1])) last = l; } catch { /* first visit */ }
open(last[0], last[1]);
