// Tiny pixel-buffer painter used to generate all game art at boot.
const cache = new Map();
export function col(c) {
  if (Array.isArray(c)) return c;
  let v = cache.get(c);
  if (v) return v;
  let s = c.replace('#', '');
  if (s.length === 3) s = s.split('').map((ch) => ch + ch).join('');
  const a = s.length === 8 ? parseInt(s.slice(6, 8), 16) : 255;
  v = [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), a];
  cache.set(c, v);
  return v;
}
export function shade(c, f) {
  const [r, g, b, a] = col(c);
  const k = (x) => Math.max(0, Math.min(255, Math.round(f >= 1 ? x + (255 - x) * (f - 1) : x * f)));
  return [k(r), k(g), k(b), a];
}
export function mix(c1, c2, t) {
  const a = col(c1), b = col(c2);
  return [0, 1, 2, 3].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
}

export class Buf {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  set(x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || c == null) return;
    const v = col(c), i = (y * this.w + x) * 4;
    if (v[3] === 255 || this.d[i + 3] === 0) { this.d[i] = v[0]; this.d[i + 1] = v[1]; this.d[i + 2] = v[2]; this.d[i + 3] = v[3]; return; }
    const t = v[3] / 255;
    this.d[i] += (v[0] - this.d[i]) * t; this.d[i + 1] += (v[1] - this.d[i + 1]) * t; this.d[i + 2] += (v[2] - this.d[i + 2]) * t;
    this.d[i + 3] = Math.max(this.d[i + 3], v[3]);
  }
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    const i = (y * this.w + x) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]];
  }
  alpha(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0; return this.d[(y * this.w + x) * 4 + 3]; }
  clear(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.d[(y * this.w + x) * 4 + 3] = 0; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  // rect with simple bevel shading: light top-left, dark bottom-right
  brect(x, y, w, h, c, hi = 1.18, lo = 0.72) {
    this.rect(x, y, w, h, c);
    for (let i = 0; i < w; i++) { this.set(x + i, y + h - 1, shade(c, lo)); }
    for (let j = 0; j < h - 1; j++) { this.set(x + w - 1, y + j, shade(c, lo)); }
    for (let i = 0; i < w - 1; i++) this.set(x + i, y, shade(c, hi));
    return this;
  }
  ell(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    return this;
  }
  // shaded ellipse: base + highlight (upper-left) + shadow (lower-right)
  sell(cx, cy, rx, ry, c, hi = 1.22, lo = 0.7) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
        if (d > 1) continue;
        const l = -dx * 0.6 - dy * 0.8;
        this.set(x, y, l > 0.45 ? shade(c, hi) : l < -0.35 ? shade(c, lo) : c);
      }
    return this;
  }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
    return this;
  }
  ring(cx, cy, r, c, th = 1) {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++)
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r && d > r - th) this.set(x, y, c);
      }
    return this;
  }
  outline(c = '#1b1422') {
    const o = col(c), w = this.w, h = this.h, src = new Uint8ClampedArray(this.d);
    const A = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[(y * w + x) * 4 + 3]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (A(x, y) > 0) continue;
      if (A(x - 1, y) > 128 || A(x + 1, y) > 128 || A(x, y - 1) > 128 || A(x, y + 1) > 128) {
        const i = (y * w + x) * 4; this.d[i] = o[0]; this.d[i + 1] = o[1]; this.d[i + 2] = o[2]; this.d[i + 3] = 255;
      }
    }
    return this;
  }
  // darken pixels along bottom edge of opaque shapes (cheap form shading)
  rim(f = 0.78) {
    const w = this.w, h = this.h, src = new Uint8ClampedArray(this.d);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] < 200) continue;
      const below = y + 1 < h ? src[((y + 1) * w + x) * 4 + 3] : 0;
      const right = x + 1 < w ? src[(y * w + x + 1) * 4 + 3] : 0;
      if (below < 100 || right < 100) { this.d[i] *= f; this.d[i + 1] *= f; this.d[i + 2] *= f; }
    }
    return this;
  }
  flipX() {
    const o = new Buf(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const s = (y * this.w + x) * 4, t = (y * this.w + (this.w - 1 - x)) * 4;
      for (let k = 0; k < 4; k++) o.d[t + k] = this.d[s + k];
    }
    return o;
  }
  blit(src, ox, oy) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const i = (y * src.w + x) * 4;
      if (src.d[i + 3] === 0) continue;
      this.set(ox + x, oy + y, [src.d[i], src.d[i + 1], src.d[i + 2], src.d[i + 3]]);
    }
    return this;
  }
  canvas() {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    c.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
    return c;
  }
}

// Shelf packer for building a texture atlas from many Bufs
export class Atlas {
  constructor(size) {
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d');
    this.x = 1; this.y = 1; this.rowH = 0;
    this.frames = {};
  }
  add(name, buf) {
    const pad = 2;
    if (this.x + buf.w + pad > this.size) { this.x = 1; this.y += this.rowH + pad; this.rowH = 0; }
    if (this.y + buf.h > this.size) throw new Error('atlas full at ' + name);
    this.ctx.putImageData(new ImageData(buf.d, buf.w, buf.h), this.x, this.y);
    const s = this.size;
    this.frames[name] = { x: this.x, y: this.y, w: buf.w, h: buf.h, u0: this.x / s, v0: this.y / s, u1: (this.x + buf.w) / s, v1: (this.y + buf.h) / s };
    this.x += buf.w + pad;
    this.rowH = Math.max(this.rowH, buf.h);
    return this.frames[name];
  }
}
