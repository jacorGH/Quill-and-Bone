// HD-2D renderer: pixel-textured 3D diorama + upright pixel sprites, sun shadow map,
// dynamic point lights, bloom and tilt-shift depth of field. WebGL2, no dependencies.
import { compile, textureFromCanvas, colorTarget, shadowTarget, deleteTarget } from './gl.js';
import { perspective, lookAt, ortho, mul, project, clamp } from './math.js';

const MAXL = 16;
const LIGHT_GLSL = `
uniform highp sampler2DShadow uShadow;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uFogCol; uniform vec2 uFog; uniform vec3 uCam;
uniform vec4 uLP[${MAXL}]; uniform vec4 uLC[${MAXL}]; uniform int uLN; uniform float uTime; uniform float uShadowOn; uniform float uShadowTexel;
float shadowAt(vec4 lp){
  vec3 c = lp.xyz / lp.w * 0.5 + 0.5;
  if (uShadowOn < 0.5 || c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  float s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(uShadow, vec3(c.xy + vec2(i, j) * uShadowTexel, c.z - 0.0018));
  return s / 9.0;
}
vec3 pointLights(vec3 p, vec3 n, float sprite){
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uLN) break;
    vec3 d = uLP[i].xyz - p; float dist = length(d) + 1e-4;
    float att = clamp(1.0 - dist / uLP[i].w, 0.0, 1.0); att *= att;
    float nd = sprite > 0.5 ? 0.9 : max(dot(n, d / dist), 0.0) * 0.75 + 0.25;
    acc += uLC[i].rgb * uLC[i].a * att * nd;
  }
  return acc;
}
vec3 applyFog(vec3 c, vec3 p){
  float d = length(uCam - p); float f = clamp((d - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  return mix(c, uFogCol, f * f * 0.85);
}`;

const WORLD_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNorm; layout(location=2) in vec2 aUV; layout(location=3) in float aAO; layout(location=4) in float aKind;
uniform mat4 uVP; uniform mat4 uLightVP;
out vec3 vPos; out vec3 vN; out vec2 vUV; out float vAO; out float vKind; out vec4 vLight;
void main(){ vPos = aPos; vN = aNorm; vUV = aUV; vAO = aAO; vKind = aKind; vLight = uLightVP * vec4(aPos + aNorm * 0.04, 1.0); gl_Position = uVP * vec4(aPos, 1.0); }`;
const WORLD_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex;
${LIGHT_GLSL}
in vec3 vPos; in vec3 vN; in vec2 vUV; in float vAO; in float vKind; in vec4 vLight;
out vec4 o;
void main(){
  vec3 base = texture(uTex, vUV).rgb; vec3 n = normalize(vN);
  bool water = vKind > 0.5 && vKind < 1.5, fall = vKind > 1.5 && vKind < 2.5, lava = vKind > 2.5;
  if (fall) { float st = fract(vPos.y * 1.3 + uTime * 2.4 + sin(vPos.x * 9.0) * 0.35); float st2 = fract(vPos.y * 2.7 + uTime * 3.1 + vPos.x * 3.0); base = mix(vec3(0.42, 0.68, 0.88), vec3(0.95, 1.0, 1.0), max(smoothstep(0.55, 0.95, st), smoothstep(0.8, 1.0, st2) * 0.7)); }
  float ao = vAO;
  if (water) {
    float shore = clamp(vAO - 1.0, 0.0, 1.0); ao = 1.0;
    float w = sin(vPos.x * 2.3 + uTime * 1.5) * sin(vPos.z * 3.1 - uTime * 1.1) + sin((vPos.x + vPos.z) * 4.0 + uTime * 2.2) * 0.4;
    base = mix(base * 0.82, vec3(0.42, 0.7, 0.74), shore * 0.3);
    base = mix(base, vec3(0.55, 0.78, 0.9), smoothstep(0.7, 1.2, w) * 0.55);
    // drifting current streaks + lapping foam along the banks
    float st = smoothstep(0.93, 1.0, sin(vPos.x * 1.7 + vPos.z * 0.6 + uTime * 1.6) * sin(vPos.z * 2.9 - uTime * 0.9 + vPos.x * 0.4));
    base = mix(base, vec3(0.85, 0.95, 1.0), st * 0.5);
    float lap = 0.5 + 0.5 * sin(shore * 10.0 - uTime * 2.6 + vPos.x * 1.3 + vPos.z * 1.1);
    base = mix(base, vec3(0.95, 0.98, 1.0), smoothstep(0.8, 1.0, shore) * (0.2 + 0.45 * smoothstep(0.55, 0.95, lap)));
    n = normalize(vec3(sin(vPos.x * 5.0 + uTime) * 0.08, 1.0, cos(vPos.z * 4.0 + uTime * 1.3) * 0.08));
  }
  if (lava) { // molten rock: slow crawling crust over a glowing core, brightest where it meets the bank
    float shore = clamp(vAO - 1.0, 0.0, 1.0); ao = 1.0;
    float f1 = sin(vPos.x * 1.6 + uTime * 0.45 + sin(vPos.z * 1.3 + uTime * 0.3) * 1.5) * sin(vPos.z * 2.1 - uTime * 0.35);
    float crust = smoothstep(0.15, 0.7, f1 * 0.5 + 0.5 + (texture(uTex, vUV).r - 0.5) * 0.6);
    vec3 hot = mix(vec3(1.0, 0.85, 0.35), vec3(1.0, 0.42, 0.08), crust);
    vec3 lc = mix(hot, vec3(0.22, 0.08, 0.06), crust * 0.75) + vec3(1.0, 0.5, 0.15) * shore * 0.35;
    o = vec4(applyFog(lc * (1.05 + 0.15 * sin(uTime * 2.0 + vPos.x)), vPos), 1.0); return;
  }
  float sh = shadowAt(vLight);
  float ndl = max(dot(n, -uSunDir), 0.0);
  vec3 light = uAmb * ao + uSunCol * ndl * sh * mix(0.55, 1.0, ao) + pointLights(vPos, n, 0.0) * mix(0.7, 1.0, ao);
  vec3 c = base * light;
  if (water) { vec3 v = normalize(uCam - vPos); c += uSunCol * pow(max(dot(reflect(uSunDir, n), v), 0.0), 40.0) * 0.6 * sh; }
  if (fall) c = c * 0.75 + base * 0.35;
  o = vec4(applyFog(c, vPos), 1.0);
}`;

const SPR_VS = `#version 300 es
layout(location=0) in vec3 aBase; layout(location=1) in vec2 aOff; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aCol; layout(location=4) in vec4 aPar;
uniform mat4 uVP; uniform mat4 uLightVP; uniform vec3 uUp; uniform vec3 uRight; uniform float uShadowPass; uniform vec3 uCam;
out vec3 vPos; out vec2 vUV; out vec4 vCol; out vec4 vPar; out vec4 vLight;
void main(){
  vec3 up = aPar.y > 0.5 ? vec3(0.0, 0.0, -1.0) : uUp;
  vec3 p = aBase + (aPar.y > 0.5 ? vec3(1.0, 0.0, 0.0) : uRight) * aOff.x + up * aOff.y;
  if (aPar.y > 0.5) p.y += 0.02;
  vPos = p; vUV = aUV; vCol = aCol; vPar = aPar;
  vLight = uLightVP * vec4(p + vec3(0.0, 0.0, 0.08), 1.0);
  gl_Position = uVP * vec4(p, 1.0);
  // HD-2D layering: an upright sprite takes the depth of its foot (nudged toward the camera), so leaned
  // billboards never slice into each other. Nearer feet draw on top, like a painter's diorama.
  if (uShadowPass < 0.5 && aPar.y < 0.5) {
    vec4 a = uVP * vec4(aBase + normalize(uCam - aBase) * 0.22, 1.0);
    if (a.w > 0.01) gl_Position.z = clamp(a.z / a.w, -1.0, 1.0) * gl_Position.w;
  }
  if (uShadowPass > 0.5 && (aPar.y > 0.5 || aPar.w > 0.5)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const SPR_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform int uMode; uniform float uShadowPass; uniform vec4 uOcc; uniform vec4 uOccW;
float bayer2(vec2 q) { return q.x * 2.0 + 3.0 * q.y - 4.0 * q.x * q.y; }
float bayer4(vec2 p) { vec2 q = mod(p, 2.0), r = floor(mod(p, 4.0) / 2.0); return (bayer2(q) * 4.0 + bayer2(r) + 0.5) / 16.0; }
${LIGHT_GLSL}
in vec3 vPos; in vec2 vUV; in vec4 vCol; in vec4 vPar; in vec4 vLight;
out vec4 o;
void main(){
  vec4 t = texture(uTex, vUV) * vCol;
  if (uShadowPass > 0.5) { if (t.a < 0.5) discard; o = vec4(1.0); return; }
  if (uMode == 0 && t.a < 0.5) discard;
  // HD-2D see-through: scenery standing between the camera and the hero is dithered away
  if (uOcc.w > 0.5 && dot(vPos.xz - uOccW.xy, uOccW.zw) > 0.35) {
    vec2 dv = (gl_FragCoord.xy - uOcc.xy) / uOcc.w; dv.y *= 0.85;
    float dd = length(dv);
    if (dd < 1.0 && bayer4(floor(gl_FragCoord.xy)) < 0.86 * (1.0 - smoothstep(0.5, 1.0, dd))) discard;
  }
  vec3 c = t.rgb;
  if (vPar.z < 0.5) {
    float sh = shadowAt(vLight);
    float ndl = max(dot(normalize(vec3(0.0, 0.6, 1.0)), -uSunDir), 0.0) * 0.5 + 0.5;
    c *= uAmb * 1.0 + uSunCol * ndl * sh * 0.62 + pointLights(vPos, vec3(0.0), 1.0) * 0.8;
  } else { c *= 1.0 + (vPar.z - 1.0); }
  c = mix(c, vec3(1.0, 0.97, 0.92), vPar.x * 0.8);
  if (uMode == 2) { o = vec4(c * t.a, 1.0); return; }
  c = applyFog(c, vPos);
  o = vec4(c, uMode == 1 ? t.a : 1.0);
}`;

const DEPTH_VS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; void main(){ gl_Position = uVP * vec4(aPos, 1.0); }`;
const DEPTH_FS = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }`;
const FS_VS = `#version 300 es
out vec2 v; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); v = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const DOWN_FS = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform vec2 uTexel; in vec2 v; out vec4 o;
void main(){ vec3 c = texture(uSrc, v + uTexel * vec2(-0.5,-0.5)).rgb + texture(uSrc, v + uTexel * vec2(0.5,-0.5)).rgb + texture(uSrc, v + uTexel * vec2(-0.5,0.5)).rgb + texture(uSrc, v + uTexel * vec2(0.5,0.5)).rgb; o = vec4(c * 0.25, 1.0); }`;
const BLUR_FS = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform vec2 uDir; in vec2 v; out vec4 o;
void main(){ vec3 c = texture(uSrc, v).rgb * 0.227;
  c += (texture(uSrc, v + uDir * 1.38).rgb + texture(uSrc, v - uDir * 1.38).rgb) * 0.316;
  c += (texture(uSrc, v + uDir * 3.23).rgb + texture(uSrc, v - uDir * 3.23).rgb) * 0.07;
  o = vec4(c, 1.0); }`;
const BRIGHT_FS = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform float uThresh; in vec2 v; out vec4 o;
void main(){ vec3 c = texture(uSrc, v).rgb; float l = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(uThresh, uThresh + 0.25, l), 1.0); }`;
const COMP_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene, uBlur, uBloom, uDepth; uniform vec2 uNF; uniform float uFocus, uDof, uBloomK, uFade, uTime, uSat; uniform vec4 uFlash; uniform vec3 uTint;
in vec2 v; out vec4 o;
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
void main(){
  vec3 s = texture(uScene, v).rgb; vec3 b = texture(uBlur, v).rgb;
  float d = lin(texture(uDepth, v).r);
  float coc = clamp((abs(d - uFocus) - 1.6) / (uFocus * 0.5), 0.0, 1.0);
  float tilt = smoothstep(0.66, 1.0, v.y) + smoothstep(0.22, 0.0, v.y) * 0.75;
  coc = clamp(max(coc, tilt), 0.0, 1.0) * uDof;
  vec3 c = mix(s, b, coc);
  if (texture(uDepth, v).r > 0.99999) { float sy = clamp(v.y * 1.4 - 0.2, 0.0, 1.0); c = mix(mix(vec3(0.98, 0.62, 0.32), vec3(0.95, 0.42, 0.36), sy * 0.6), vec3(0.32, 0.44, 0.82), sy * sy) * 0.9; }
  c += texture(uBloom, v).rgb * uBloomK;
  float L = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(L), c, uSat) * uTint;
  c = c * (1.0 + 0.12 * (c - 0.5));
  vec2 q = v - 0.5; c *= 1.0 - dot(q, q) * 0.95;
  float g = fract(sin(dot(v * 913.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
  c += (g - 0.5) * 0.018;
  c = mix(c, uFlash.rgb, uFlash.a);
  o = vec4(c * uFade, 1.0);
}`;

const FLOATS = 15;
export const PX = 13; // sprite pixels per world unit
export class SpriteBatch {
  constructor(gl, cap, usage) {
    this.gl = gl; this.cap = cap; this.usage = usage || gl.DYNAMIC_DRAW;
    this.f = new Float32Array(cap * 4 * FLOATS); this.n = 0;
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, this.f.byteLength, this.usage);
    const st = FLOATS * 4; let off = 0;
    for (const [loc, size] of [[0, 3], [1, 2], [2, 2], [3, 4], [4, 4]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, st, off); off += size * 4; }
    const idx = new Uint32Array(cap * 6);
    for (let i = 0; i < cap; i++) { const b = i * 4; idx.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6); }
    this.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }
  clear() { this.n = 0; }
  // o: {s, ax, ay, flip, rot, col:[r,g,b,a], flash, flat, em, noShadow, w, h}
  push(fr, x, y, z, o = {}) {
    if (!fr || this.n >= this.cap) return;
    const s = o.s ?? 1, w = o.w ?? (fr.w / PX) * s, h = o.h ?? (fr.h / PX) * s;
    const ax = o.ax ?? 0.5, ay = o.ay ?? 0, rot = o.rot || 0;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const u0 = o.flip ? fr.u1 : fr.u0, u1 = o.flip ? fr.u0 : fr.u1;
    const c = o.col || [1, 1, 1, 1];
    const corners = [[-ax * w, -ay * h, u0, fr.v1], [(1 - ax) * w, -ay * h, u1, fr.v1], [(1 - ax) * w, (1 - ay) * h, u1, fr.v0], [-ax * w, (1 - ay) * h, u0, fr.v0]];
    let k = this.n * 4 * FLOATS; const F = this.f;
    for (const [cx, cy, u, v] of corners) {
      F[k++] = x; F[k++] = y; F[k++] = z;
      F[k++] = cx * cs - cy * sn; F[k++] = cx * sn + cy * cs;
      F[k++] = u; F[k++] = v;
      F[k++] = c[0]; F[k++] = c[1]; F[k++] = c[2]; F[k++] = c[3];
      F[k++] = o.flash || 0; F[k++] = o.flat ? 1 : 0; F[k++] = o.em || 0; F[k++] = o.noShadow ? 1 : 0;
    }
    this.n++;
  }
  upload() { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.f, 0, this.n * 4 * FLOATS); }
  draw() { if (!this.n) return; const gl = this.gl; gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.n * 6, gl.UNSIGNED_INT, 0); }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 not supported on this device.');
    this.gl = gl;
    this.world = compile(gl, WORLD_VS, WORLD_FS, 'world');
    this.spr = compile(gl, SPR_VS, SPR_FS, 'sprite');
    this.down = compile(gl, FS_VS, DOWN_FS, 'down');
    this.blur = compile(gl, FS_VS, BLUR_FS, 'blur');
    this.bright = compile(gl, FS_VS, BRIGHT_FS, 'bright');
    this.comp = compile(gl, FS_VS, COMP_FS, 'comp');
    this.depthP = compile(gl, DEPTH_VS, DEPTH_FS, 'depth');
    this.dummyShadow = shadowTarget(gl, 1);
    this.emptyVao = gl.createVertexArray();
    this.quality = { scale: 1, shadows: true, shadowSize: 2048, dof: true, bloom: true };
    this.sunDir = norm([-0.42, -1.0, -0.62]);
    this.lp = new Float32Array(MAXL * 4); this.lc = new Float32Array(MAXL * 4); this.ln = 0;
    this.cut = new SpriteBatch(gl, 4000); this.alpha = new SpriteBatch(gl, 800); this.add = new SpriteBatch(gl, 3000);
    this.post = { fade: 1, flash: [1, 1, 1, 0], tint: [1, 1, 1], sat: 1.08 };
    this.env = { amb: [0.5, 0.48, 0.55], sun: [1.1, 0.9, 0.7], fog: [0.6, 0.55, 0.58] };
    this.cam = { x: 18, y: 0, z: 50, dist: 14, pitch: 0.68, fov: 0.6, yaw: 0 };
    this.resize();
  }
  setAtlases(tileCanvas, spriteCanvas) { const gl = this.gl; this.tileTex = textureFromCanvas(gl, tileCanvas); this.sprTex = textureFromCanvas(gl, spriteCanvas); }
  setWorldMesh({ verts, idx }) {
    const gl = this.gl;
    if (!this.wvao) { this.wvao = gl.createVertexArray(); this.wvbo = gl.createBuffer(); this.wibo = gl.createBuffer(); }
    gl.bindVertexArray(this.wvao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wvbo); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const st = 40;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, st, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, st, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, st, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, st, 32);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, st, 36);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.wibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.wcount = idx.length;
  }
  setStatic(fill) { // fill(batch) once
    if (!this.stat) this.stat = new SpriteBatch(this.gl, 6000, this.gl.STATIC_DRAW);
    this.stat.clear(); fill(this.stat); this.stat.upload();
  }
  resize() {
    const gl = this.gl, dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality.scale;
    const w = Math.max(2, Math.floor(this.canvas.clientWidth * dpr)), h = Math.max(2, Math.floor(this.canvas.clientHeight * dpr));
    if (this.w === w && this.h === h && this.shadow?.size === (this.quality.shadows ? this.quality.shadowSize : 1)) return;
    this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h;
    for (const t of [this.scene, this.half, this.half2, this.q1, this.q2]) deleteTarget(gl, t);
    this.scene = colorTarget(gl, w, h, true);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.half = colorTarget(gl, hw, hh); this.half2 = colorTarget(gl, hw, hh);
    this.q1 = colorTarget(gl, qw, qh); this.q2 = colorTarget(gl, qw, qh);
    const ss = this.quality.shadows ? this.quality.shadowSize : 1;
    if (!this.shadow || this.shadow.size !== ss) { if (this.shadow) { gl.deleteFramebuffer(this.shadow.fb); gl.deleteTexture(this.shadow.depth); } this.shadow = shadowTarget(gl, ss); }
  }
  setLights(list) { // list of {x,y,z,rad,r,g,b,i}
    this.ln = Math.min(list.length, MAXL);
    for (let i = 0; i < this.ln; i++) { const l = list[i]; this.lp.set([l.x, l.y, l.z, l.rad], i * 4); this.lc.set([l.r, l.g, l.b, l.i], i * 4); }
  }
  matrices() {
    const c = this.cam, aspect = this.w / this.h;
    let fovy = c.fov; if (aspect < 1) fovy = 2 * Math.atan(Math.tan(c.fov / 2) * Math.min(1.75, 1 / aspect) * 0.95);
    this.fovy = fovy;
    // orbit: yaw turns the camera round the target (0 = looking north). Sprites face the camera, so any yaw works.
    const yaw = c.yaw || 0, sY = Math.sin(yaw), cY = Math.cos(yaw), hd = Math.cos(c.pitch) * c.dist;
    const ex = c.x + sY * hd, ey = c.y + Math.sin(c.pitch) * c.dist, ez = c.z + cY * hd;
    this.eye = [ex, ey, ez];
    this.toCam = [sY, cY];                       // ground direction pointing at the camera
    this.right = [cY, 0, -sY];                   // screen-right on the ground plane
    this.up = norm([-0.5 * sY, 1, -0.5 * cY]);   // upright sprites lean back, away from the camera
    this.near = 2; this.far = 80;
    this.view = lookAt(ex, ey, ez, c.x, c.y, c.z);
    this.proj = perspective(fovy, aspect, this.near, this.far);
    this.vp = mul(this.proj, this.view);
    // light matrix with texel snapping
    const s = this.sunDir, half = 17, size = this.shadow.size;
    const lv = lookAt(-s[0] * 100, -s[1] * 100, -s[2] * 100, 0, 0, 0, 0, 0, -1);
    const cx = lv[0] * c.x + lv[4] * c.y + lv[8] * c.z + lv[12], cy = lv[1] * c.x + lv[5] * c.y + lv[9] * c.z + lv[13], cz = lv[2] * c.x + lv[6] * c.y + lv[10] * c.z + lv[14];
    const tex = (half * 2) / size, sx = Math.round(cx / tex) * tex, sy = Math.round(cy / tex) * tex;
    this.lightVP = mul(ortho(sx - half, sx + half, sy - half, sy + half, -cz - 40, -cz + 40), lv);
  }
  project(x, y, z) { return project(this.vp, x, y, z); }
  setCommon(P, isWorld, dummy = false) {
    const gl = this.gl, u = P.u;
    gl.uniformMatrix4fv(u.uVP, false, this.vp);
    gl.uniformMatrix4fv(u.uLightVP, false, this.lightVP);
    gl.uniform3fv(u.uSunDir, this.sunDir); gl.uniform3fv(u.uSunCol, this.env.sun); gl.uniform3fv(u.uAmb, this.env.amb);
    gl.uniform3fv(u.uFogCol, this.env.fog); gl.uniform2f(u.uFog, this.cam.dist + 4, this.cam.dist + 30); gl.uniform3fv(u.uCam, this.eye);
    gl.uniform4fv(u.uLP, this.lp); gl.uniform4fv(u.uLC, this.lc); gl.uniform1i(u.uLN, this.ln); gl.uniform1f(u.uTime, this.time || 0);
    gl.uniform1f(u.uShadowOn, this.quality.shadows ? 1 : 0); gl.uniform1f(u.uShadowTexel, 1 / this.shadow.size);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, isWorld ? this.tileTex : this.sprTex); gl.uniform1i(u.uTex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dummy ? this.dummyShadow.depth : this.shadow.depth); gl.uniform1i(u.uShadow, 1);
  }
  fsPass(P, target, setup) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    gl.viewport(0, 0, target ? target.w : this.w, target ? target.h : this.h);
    gl.useProgram(P.p); setup(P.u);
    gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  bindTex(unit, tex, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); }
  render(time) {
    const gl = this.gl; this.time = time;
    this.resize(); this.matrices();
    this.cut.upload(); this.alpha.upload(); this.add.upload();
    if (this.focus) { const p = project(this.vp, this.focus[0], this.focus[1] + 0.9, this.focus[2]); this.occ = [p[0] * this.w, (1 - p[1]) * this.h, this.focus[2], Math.min(this.w, this.h * 1.4) * 0.23]; } else this.occ = null;
    gl.disable(gl.CULL_FACE);
    // shadow pass
    if (this.quality.shadows) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fb); gl.viewport(0, 0, this.shadow.size, this.shadow.size);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.useProgram(this.depthP.p); gl.uniformMatrix4fv(this.depthP.u.uVP, false, this.lightVP);
      gl.bindVertexArray(this.wvao); gl.drawElements(gl.TRIANGLES, this.wcount, gl.UNSIGNED_INT, 0);
      gl.useProgram(this.spr.p); this.setCommon(this.spr, false, true);
      gl.uniformMatrix4fv(this.spr.u.uVP, false, this.lightVP); gl.uniform1f(this.spr.u.uShadowPass, 1); gl.uniform3fv(this.spr.u.uUp, this.up); gl.uniform3fv(this.spr.u.uRight, this.right); gl.uniform1i(this.spr.u.uMode, 0);
      gl.uniform1f(this.spr.u.uShadowOn, 0); gl.uniform4fv(this.spr.u.uOcc, [0, 0, 0, 0]);
      this.stat?.draw(); this.cut.draw();
    }
    // scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb); gl.viewport(0, 0, this.w, this.h);
    const f = this.env.fog; gl.clearColor(f[0] * 0.55, f[1] * 0.5, f[2] * 0.55, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS);
    gl.useProgram(this.world.p); this.setCommon(this.world, true);
    gl.bindVertexArray(this.wvao); gl.drawElements(gl.TRIANGLES, this.wcount, gl.UNSIGNED_INT, 0);
    gl.depthFunc(gl.LEQUAL);
    gl.useProgram(this.spr.p); this.setCommon(this.spr, false); gl.uniform1f(this.spr.u.uShadowPass, 0); gl.uniform3fv(this.spr.u.uUp, this.up); gl.uniform3fv(this.spr.u.uRight, this.right);
    gl.uniform1i(this.spr.u.uMode, 0);
    gl.uniform4fv(this.spr.u.uOcc, this.occ ? [this.occ[0], this.occ[1], this.occ[2], this.occ[3]] : [0, 0, 0, 0]);
    if (this.focus) gl.uniform4fv(this.spr.u.uOccW, [this.focus[0], this.focus[2], this.toCam[0], this.toCam[1]]);
    this.stat?.draw();
    gl.uniform4fv(this.spr.u.uOcc, [0, 0, 0, 0]); this.cut.draw();
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1i(this.spr.u.uMode, 1); this.alpha.draw();
    gl.blendFunc(gl.ONE, gl.ONE); gl.uniform1i(this.spr.u.uMode, 2); this.add.draw();
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
    // post
    const q = this.quality;
    this.fsPass(this.down, this.half, (u) => { this.bindTex(0, this.scene.tex, u.uSrc); gl.uniform2f(u.uTexel, 1 / this.w, 1 / this.h); });
    if (q.dof || q.bloom) {
      const r = Math.max(1, this.h / 720);
      this.fsPass(this.blur, this.half2, (u) => { this.bindTex(0, this.half.tex, u.uSrc); gl.uniform2f(u.uDir, r / this.half.w, 0); });
      this.fsPass(this.blur, this.half, (u) => { this.bindTex(0, this.half2.tex, u.uSrc); gl.uniform2f(u.uDir, 0, r / this.half.h); });
    }
    if (q.bloom) {
      this.fsPass(this.bright, this.q1, (u) => { this.bindTex(0, this.half.tex, u.uSrc); gl.uniform1f(u.uThresh, 0.62); });
      for (let k = 0; k < 2; k++) {
        this.fsPass(this.blur, this.q2, (u) => { this.bindTex(0, this.q1.tex, u.uSrc); gl.uniform2f(u.uDir, (1.5 + k) / this.q1.w, 0); });
        this.fsPass(this.blur, this.q1, (u) => { this.bindTex(0, this.q2.tex, u.uSrc); gl.uniform2f(u.uDir, 0, (1.5 + k) / this.q1.h); });
      }
    }
    this.fsPass(this.comp, null, (u) => {
      this.bindTex(0, this.scene.tex, u.uScene); this.bindTex(1, this.half.tex, u.uBlur); this.bindTex(2, this.q1.tex, u.uBloom); this.bindTex(3, this.scene.depth, u.uDepth);
      gl.uniform2f(u.uNF, this.near, this.far); gl.uniform1f(u.uFocus, this.cam.dist); gl.uniform1f(u.uDof, q.dof ? 1 : 0); gl.uniform1f(u.uBloomK, q.bloom ? 0.75 : 0);
      gl.uniform1f(u.uFade, this.post.fade); gl.uniform4fv(u.uFlash, this.post.flash); gl.uniform3fv(u.uTint, this.post.tint); gl.uniform1f(u.uTime, (time % 10)); gl.uniform1f(u.uSat, this.post.sat);
    });
  }
}
function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }
