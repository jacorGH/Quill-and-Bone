// Content loader: committed content (data/*.json) plus, in dev mode, unsaved work from the build tools in this browser.
import { setArtOverrides } from './art.js';
import { registerBaked } from './regions.js';
import { addSurface } from './world.js';

export const DEV_WORLD = 'qab_dev_world', DEV_ASSETS = 'qab_dev_assets';
export const emptyWorld = () => ({ v: 1, regions: {} });
export const emptyAssets = () => ({ v: 1, sprites: {}, tiles: {}, anims: {} });

export async function fetchJSON(url) {
  try { const r = await fetch(url, { cache: 'no-cache' }); if (r.ok) return await r.json(); } catch { /* offline or missing */ }
  return null;
}
export function readLocal(key) { try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; } }

// local edits sit on top of the committed files, entry by entry
export function mergeWorld(a, b) { return { v: 1, regions: { ...(a?.regions || {}), ...(b?.regions || {}) } }; }
export function mergeAssets(a, b) {
  const o = emptyAssets();
  for (const k of ['sprites', 'tiles', 'anims']) o[k] = { ...(a?.[k] || {}), ...(b?.[k] || {}) };
  return o;
}

export function decodePNG(url) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); res({ w: im.width, h: im.height, d: x.getImageData(0, 0, im.width, im.height).data }); };
    im.onerror = rej; im.src = url;
  });
}

export async function applyAssets(a) {
  const sprites = {}, tiles = {};
  await Promise.all([
    ...Object.entries(a.sprites || {}).map(async ([n, v]) => { try { sprites[n] = await decodePNG(v.png); } catch { console.warn('bad sprite', n); } }),
    ...Object.entries(a.tiles || {}).map(async ([n, v]) => { try { tiles[n] = await decodePNG(v.png); if (v.surface) addSurface(n, v); } catch { console.warn('bad tile', n); } }),
  ]);
  setArtOverrides({ sprites, tiles, anims: a.anims || {} });
}
export function applyWorld(w) { for (const b of Object.values(w?.regions || {})) registerBaked(b); }

export async function loadContent(base = '', { dev = false } = {}) {
  let world = (await fetchJSON(base + 'data/world.json')) || emptyWorld();
  let assets = (await fetchJSON(base + 'data/assets.json')) || emptyAssets();
  if (dev) { world = mergeWorld(world, readLocal(DEV_WORLD)); assets = mergeAssets(assets, readLocal(DEV_ASSETS)); }
  await applyAssets(assets);
  applyWorld(world);
  return { world, assets };
}
