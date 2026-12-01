// Shared helpers for the build tools (Asset Studio, Map Editor).
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e[k] = v; else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};

let toastT;
export function toast(msg, ms = 1800) {
  let t = $('.toast'); if (!t) { t = el('div', { class: 'toast' }); document.body.append(t); }
  t.textContent = msg; t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (t.style.opacity = 0), ms);
}

// small modal form: fields [{key,label,type:'text'|'number'|'select'|'check'|'textarea',value,options}]
export function form(title, fields, { ok = 'OK', note } = {}) {
  return new Promise((res) => {
    const box = el('div', { class: 'box' }, el('h2', {}, title));
    if (note) box.append(el('div', { class: 'dim', style: 'font-size:12px' }, note));
    const inputs = {};
    for (const f of fields) {
      let inp;
      if (f.type === 'select') { inp = el('select', {}); for (const o of f.options) { const [v, l] = Array.isArray(o) ? o : [o, o]; inp.append(el('option', { value: v, selected: v === f.value }, l)); } }
      else if (f.type === 'check') inp = el('input', { type: 'checkbox', checked: !!f.value });
      else if (f.type === 'textarea') { inp = el('textarea', {}); inp.value = f.value ?? ''; }
      else inp = el('input', { type: f.type || 'text', value: f.value ?? '', step: f.step || 'any' });
      inputs[f.key] = inp;
      box.append(f.type === 'check' ? el('label', {}, inp, f.label) : el('label', { style: 'flex-direction:column;align-items:stretch;gap:3px' }, el('span', { class: 'dim', style: 'font-size:12px' }, f.label), inp));
    }
    const close = (v) => { m.remove(); res(v); };
    const okB = el('button', { class: 'primary', onclick: () => {
      const o = {}; for (const f of fields) { const i = inputs[f.key]; o[f.key] = f.type === 'check' ? i.checked : f.type === 'number' ? +i.value : i.value; } close(o);
    } }, ok);
    box.append(el('div', { class: 'row', style: 'justify-content:flex-end' }, el('button', { onclick: () => close(null) }, 'Cancel'), okB));
    const m = el('div', { class: 'modal', onclick: (e) => { if (e.target === m) close(null); } }, box);
    document.body.append(m);
    setTimeout(() => Object.values(inputs)[0]?.focus?.(), 50);
  });
}
export const confirmBox = (title, note, ok = 'Yes') => form(title, [], { ok, note }).then((r) => !!r);

export function download(name, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
export async function copyText(text) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }

// export dialog: download the file, or copy it (handy on iPhone when pasting into Textastic / a git app)
export async function exportDialog(fileName, text, path) {
  const kb = Math.round(text.length / 1024);
  const box = el('div', { class: 'box' },
    el('h2', {}, 'Export ' + fileName),
    el('div', { class: 'dim', style: 'font-size:12px' }, `Save this file into the game repo as `, el('code', {}, path), ` and push. Everyone will see it. (${kb} KB)`),
    el('div', { class: 'row' },
      el('button', { class: 'primary', onclick: () => download(fileName, text) }, 'Download file'),
      el('button', { onclick: async () => toast((await copyText(text)) ? 'Copied to clipboard' : 'Copy failed — use Download') }, 'Copy text'),
      el('button', { onclick: () => m.remove() }, 'Close')));
  const m = el('div', { class: 'modal', onclick: (e) => { if (e.target === m) m.remove(); } }, box);
  document.body.append(m);
}
export function pickFile(accept = '.json,application/json') {
  return new Promise((res) => { const i = el('input', { type: 'file', accept }); i.onchange = () => { const f = i.files[0]; if (!f) return res(null); const r = new FileReader(); r.onload = () => res(r.result); r.readAsText(f); }; i.click(); });
}

// pixels: {w, h, d: Uint8ClampedArray}
export const blank = (w, h) => ({ w, h, d: new Uint8ClampedArray(w * h * 4) });
export const clonePx = (p) => ({ w: p.w, h: p.h, d: new Uint8ClampedArray(p.d) });
export function pxCanvas(p, scale = 1) {
  const c = document.createElement('canvas'); c.width = p.w; c.height = p.h;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.d), p.w, p.h), 0, 0);
  if (scale !== 1) { c.style.width = p.w * scale + 'px'; c.style.height = p.h * scale + 'px'; }
  return c;
}
export const pxToPNG = (p) => pxCanvas(p).toDataURL('image/png');
export function pxFromAtlas(canvas, f) { const d = canvas.getContext('2d').getImageData(f.x, f.y, f.w, f.h).data; return { w: f.w, h: f.h, d: new Uint8ClampedArray(d) }; }
export const hex = (r, g, b) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
export const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
