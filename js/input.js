// Touch-first input: floating joystick (left side) + action buttons, plus keyboard & gamepad.
export class Input {
  constructor(root) {
    this.mx = 0; this.mz = 0;
    this.btn = {};
    for (const k of ['attack', 'dash', 'cast', 'power', 'menu', 'confirm', 'back', 'run']) this.btn[k] = { down: false, pressed: false, released: false, t: 0 };
    this.keys = new Set();
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.base = document.getElementById('stickBase'); this.knob = document.getElementById('stickKnob');
    this.enabled = true;
    root.addEventListener('pointerdown', (e) => this.onDown(e), { passive: false });
    window.addEventListener('pointermove', (e) => this.onMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e));
    window.addEventListener('keydown', (e) => { if (e.repeat) return; this.keys.add(e.code); const b = KEYMAP[e.code]; if (b) { this.press(b); e.preventDefault(); } });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); const b = KEYMAP[e.code]; if (b) this.release(b); });
    window.addEventListener('blur', () => { this.keys.clear(); for (const k in this.btn) this.release(k); this.stickEnd(); });
    document.querySelectorAll('[data-btn]').forEach((el) => {
      const name = el.dataset.btn;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture?.(e.pointerId); el.classList.add('down'); this.press(name); });
      const up = (e) => { el.classList.remove('down'); this.release(name); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    });
    this.gpPrev = {};
    // Two-finger drag toggles the ring menu. It must be deliberate: both fingers land
    // within 150 ms of each other, then both drag the same way (28px+) within 0.5 s.
    // A thumb that is already steering the joystick never counts.
    this.touches = new Map();
    const now = () => performance.now();
    const tdown = (e) => {
      if (e.pointerType !== 'touch') return;
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: now() });
      if (this.touches.size === 2) {
        const [a, b] = [...this.touches.values()];
        const together = Math.abs(a.t - b.t) < 150 && Math.hypot(a.x - a.sx, a.y - a.sy) < 14;
        if (together) {
          this.twoFingerActive = true; this.twoFired = false; this.twoStart = now();
          for (const id of this.touches.keys()) { if (id === this.stick.id) this.stickEnd(); if (id === this.tapAttackId) { this.release('attack'); this.tapAttackId = null; } }
        }
      } else if (this.touches.size > 2) this.twoFingerActive = false;
    };
    const tmove = (e) => {
      const t = this.touches.get(e.pointerId); if (!t) return; t.x = e.clientX; t.y = e.clientY;
      if (!this.twoFingerActive || this.twoFired || this.touches.size !== 2) return;
      if (now() - this.twoStart > 500) { this.twoFingerActive = false; return; }
      const [a, b] = [...this.touches.values()];
      const ax = a.x - a.sx, ay = a.y - a.sy, bx = b.x - b.sx, by = b.y - b.sy, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la > 28 && lb > 28 && (ax * bx + ay * by) / (la * lb) > 0.7) { this.twoFired = true; this.onTwoFinger?.(); }
    };
    const tup = (e) => { this.touches.delete(e.pointerId); if (this.touches.size === 0) setTimeout(() => { if (this.touches.size === 0) this.twoFingerActive = false; }, 60); };
    window.addEventListener('pointerdown', tdown, true); window.addEventListener('pointermove', tmove, true);
    window.addEventListener('pointerup', tup, true); window.addEventListener('pointercancel', tup, true);
  }
  press(name) { const b = this.btn[name]; if (!b || b.down) return; b.down = true; b.pressed = true; b.t = 0; this.onPress?.(name); }
  release(name) { const b = this.btn[name]; if (!b || !b.down) return; b.down = false; b.released = true; }
  onDown(e) {
    if (e.target.closest('.ui-block')) return;
    if (!this.enabled || this.twoFingerActive) return;
    if (this.onTap?.(e.clientX, e.clientY)) { e.preventDefault(); return; }
    if (this.stick.id === null && e.clientX < window.innerWidth * 0.55) {
      e.preventDefault();
      this.stick.id = e.pointerId; this.stick.ox = e.clientX; this.stick.oy = e.clientY; this.stick.x = this.stick.y = 0;
      this.base.style.display = 'block'; this.base.style.left = e.clientX + 'px'; this.base.style.top = e.clientY + 'px';
      this.knob.style.transform = 'translate(-50%,-50%)';
    } else if (e.clientX >= window.innerWidth * 0.55) {
      // tapping empty right side = attack (handy one-thumb play)
      e.preventDefault(); this.tapAttackId = e.pointerId; this.press('attack');
    }
  }
  onMove(e) {
    if (e.pointerId !== this.stick.id) return;
    e.preventDefault();
    const R = 52; let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy;
    const l = Math.hypot(dx, dy);
    if (l > R) { // drag origin along for comfort
      this.stick.ox += (dx / l) * (l - R); this.stick.oy += (dy / l) * (l - R);
      this.base.style.left = this.stick.ox + 'px'; this.base.style.top = this.stick.oy + 'px';
      dx = (dx / l) * R; dy = (dy / l) * R;
    }
    this.stick.x = dx / R; this.stick.y = dy / R;
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
  onUp(e) {
    if (e.pointerId === this.stick.id) this.stickEnd();
    if (e.pointerId === this.tapAttackId) { this.release('attack'); this.tapAttackId = null; }
  }
  stickEnd() { this.stick.id = null; this.stick.x = this.stick.y = 0; if (this.base) this.base.style.display = 'none'; }
  update(dt) {
    let x = this.stick.x, z = this.stick.y;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) z -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) z += 1;
    // gamepad
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g) : null;
    if (gp) {
      const ax = gp.axes[0] || 0, az = gp.axes[1] || 0;
      if (Math.hypot(ax, az) > 0.2) { x += ax; z += az; }
      const map = { 0: 'attack', 1: 'dash', 2: 'cast', 3: 'power', 9: 'menu', 8: 'back', 4: 'run', 10: 'run' };
      for (const [i, name] of Object.entries(map)) {
        const p = !!gp.buttons[i]?.pressed;
        if (p && !this.gpPrev[i]) this.press(name);
        if (!p && this.gpPrev[i]) this.release(name);
        this.gpPrev[i] = p;
      }
      if (gp.buttons[12]?.pressed) z -= 1; if (gp.buttons[13]?.pressed) z += 1; if (gp.buttons[14]?.pressed) x -= 1; if (gp.buttons[15]?.pressed) x += 1;
    }
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    this.mx = l < 0.15 ? 0 : x; this.mz = l < 0.15 ? 0 : z;
    for (const b of Object.values(this.btn)) if (b.down) b.t += dt;
  }
  endFrame() { for (const b of Object.values(this.btn)) { b.pressed = false; b.released = false; } }
}
const KEYMAP = {
  Space: 'attack', KeyJ: 'attack', KeyK: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyL: 'cast', KeyQ: 'cast',
  KeyI: 'power', KeyF: 'power', KeyR: 'run', Tab: 'menu', KeyE: 'menu', Escape: 'back', Enter: 'confirm',
};
