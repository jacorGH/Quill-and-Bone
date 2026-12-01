// DOM UI: HUD, toasts, dialog, Secret of Evermore–style ring menu, carving stump, overlay numbers, banners.
import { icons } from './art.js';
import { REGIONS } from './regions.js';
import { clamp } from './math.js';
import { ITEMS, FORMULAS, WEAPONS, RECIPES, IMBUES, POWERS, ELEMENTS, LABELS, TRADES } from './data.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const img = (name, cls = 'px') => `<img class="${cls}" src="${icons[name] || ''}" alt="">`;
const costHtml = (cost, inv) => Object.entries(cost).map(([k, n]) => `<span class="chip ${(inv[k] || 0) >= n ? '' : 'lack'}">${img(k)}${inv[k] || 0}/${n}</span>`).join('');
const TAU = Math.PI * 2;

export class UI {
  constructor(g) {
    this.g = g;
    const gl = (n, c = '') => `<img class="gl ${c}" src="${icons[n]}" alt="">`;
    $('#btnMenu').innerHTML = gl('ui_pouch'); $('#ringClose').innerHTML = gl('ui_close');
    $('#ringL').innerHTML = gl('ui_arrow', 'left'); $('#ringR').innerHTML = gl('ui_arrow');
    $('#ringUp').innerHTML = gl('ui_arrow', 'up'); $('#ringDown').innerHTML = gl('ui_arrow', 'down');
    $('#dialog .next').innerHTML = gl('ui_arrow', 'down'); $('#objective b').innerHTML = `<img src="${icons.feather}" alt="">`;
    this.arrowImg = new Image(); this.arrowImg.src = icons.ui_arrow;
    this.ov = $('#overlay'); this.ctx = this.ov.getContext('2d');
    this.partyEl = $('#party'); this.toastsEl = $('#toasts');
    this.dialogEl = $('#dialog'); this.ringEl = $('#ring'); this.forgeEl = $('#forge');
    this.dialogEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.advance(); });
    // ring controls
    const closeBtn = $('#ringClose');
    closeBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.closeRing(); });
    $('#ringUp').onclick = () => this.switchRing(-1);
    $('#ringDown').onclick = () => this.switchRing(1);
    $('#ringL').onclick = () => this.rotate(-1);
    $('#ringR').onclick = () => this.rotate(1);
    $('#ringAction').onclick = () => this.ringActionFn?.();
    $('#ringAction2').onclick = () => this.ringAction2Fn?.();
    this.ringEl.addEventListener('pointerdown', (e) => { this.swipe = { x: e.clientX, y: e.clientY, bg: e.target === this.ringEl }; });
    this.ringEl.addEventListener('pointerup', (e) => {
      if (!this.swipe || this.g.input.twoFingerActive) { this.swipe = null; return; }
      const dx = e.clientX - this.swipe.x, dy = e.clientY - this.swipe.y, bg = this.swipe.bg; this.swipe = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) this.rotate(dx < 0 ? 1 : -1);
      else if (Math.abs(dy) > 50) this.switchRing(dy < 0 ? 1 : -1);
      else if (bg && Math.abs(dx) < 12 && Math.abs(dy) < 12) this.closeRing();
    });
    this.forgeEl.querySelector('.close').onclick = () => this.closeForge();
    this.forgeEl.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { this.forgeTab = b.dataset.tab; this.buildForge(); g.sound.sfx('ui'); }));
    this.cats = ['Weapons', 'Alchemy', 'Powers', 'Pouch', 'Quests', 'Options'];
    this.mapBox = $('#mapbox'); this.mm = $('#minimap'); this.mmCtx = this.mm.getContext('2d'); this.mmT = 0;
    this.mm.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.mapBox.classList.toggle('big'); this.g.sound.sfx('ui'); this.mmT = 0; });
    this.objEl = $('#objective span');
    this.ringCat = 0; this.forgeTab = 'craft'; this.lines = null; this.rot = 0; this.rotT = 0; this.sel = 0;
    this.bossEl = $('#boss'); this.bannerEl = $('#banner');
    this.iconImgs = {};
    window.addEventListener('resize', () => this.resize()); this.resize();
  }
  resize() { const d = Math.min(window.devicePixelRatio || 1, 2); this.ov.width = innerWidth * d; this.ov.height = innerHeight * d; this.dpr = d; }
  get modal() { return !!(this.lines || this.ringOpen || this.forgeOpen || this.cinematic); }
  iconImg(name) { let i = this.iconImgs[name]; if (!i) { i = new Image(); i.src = icons[name] || ''; this.iconImgs[name] = i; } return i; }

  // ------------------------------------------------------------ HUD
  buildParty() {
    this.partyEl.innerHTML = '';
    for (const m of this.g.party) {
      const hero = m === this.g.hero, c = el('div', 'card');
      c.innerHTML = `<div class="portrait">${img('portrait_' + m.sprite)}</div><div class="info"><div class="nm">${m.name}${hero ? ` <b class="lv">Lv${this.g.state.level}</b>` : ''}</div><div class="bar hp"><i></i></div>${hero ? '<div class="bar gauge"><i></i></div><div class="bar sp"><i></i></div><div class="bar xp"><i></i></div>' : ''}<div class="hpn"></div></div>`;
      m.card = c; this.partyEl.appendChild(c);
    }
  }
  updateHud() {
    { const h = this.g.hero, b = this.btnR || (this.btnR = document.getElementById('btnR'));
      if (h && b) { const pc = Math.round((h.stam / h.maxStam) * 100); if (pc !== this.lastSta) { this.lastSta = pc; b.style.setProperty('--sta', pc + '%'); } b.classList.toggle('on', !!h.sprint); b.classList.toggle('winded', !!h.stamLock); } }
    const g = this.g, s = g.state, h = g.hero;
    for (const m of g.party) {
      if (!m.card) continue;
      m.card.querySelector('.hp i').style.width = (100 * Math.max(0, m.hp)) / m.maxHp + '%';
      m.card.querySelector('.hpn').textContent = `${Math.max(0, Math.ceil(m.hp))}/${m.maxHp}`;
      m.card.classList.toggle('down', m.state === 'down' || m.hp <= 0);
      m.card.classList.toggle('low', m.hp / m.maxHp < 0.3);
      if (m === h) {
        const gi = m.card.querySelector('.gauge i'); gi.style.width = m.gauge * 100 + '%'; gi.parentElement.classList.toggle('full', m.gauge >= 1);
        m.card.querySelector('.sp i').style.width = (100 * m.sp) / m.maxSp + '%';
        m.card.querySelector('.xp i').style.width = (100 * s.xp) / g.nextXp() + '%';
        m.card.querySelector('.lv').textContent = 'Lv' + s.level;
      }
    }
    // quick-cast
    const q = s.quick, f = FORMULAS[q];
    const qi = $('#quickIcon'); if (qi.dataset.k !== q) { qi.src = icons[q]; qi.dataset.k = q; }
    const n = f ? Math.min(...Object.entries(f.cost).map(([k, c]) => Math.floor((s.inv[k] || 0) / c))) : 0;
    $('#quickCount').textContent = n; $('#btnC').classList.toggle('empty', n <= 0);
    // power button shows the readied beast power
    const bp = $('#btnP'), pw = POWERS.find((p) => p.id === s.power);
    bp.classList.toggle('hidden', !pw);
    if (pw) { const pi = $('#powerIcon'); if (pi.dataset.k !== pw.id) { pi.src = icons[pw.id]; pi.dataset.k = pw.id; } bp.classList.toggle('cool', h.sp < pw.sp); }
    // context label on the main button
    const it = g.nearInteract && !g.enemyNear(h, 2.2) ? g.nearInteract : null;
    const w = WEAPONS[s.equipped];
    let want = it ? LABELS[it.type] || 'Use' : w.ranged ? 'Shoot' : 'Strike';
    if (it?.type === 'node' && !it.ready) want = 'Look';
    const lbl = $('#btnA span'); if (lbl.textContent !== want) lbl.textContent = want;
    $('#btnA').classList.toggle('talk', !!it);
    const ammo = $('#ammo'); const showAmmo = w.ranged && !it;
    ammo.classList.toggle('hidden', !showAmmo); if (showAmmo) ammo.textContent = s.inv.quill || 0;
    if (g.activeBoss) $('#boss i').style.width = (100 * Math.max(0, g.activeBoss.hp)) / g.activeBoss.maxHp + '%';
  }
  toast(text, icon) {
    const t = el('div', 'toast', `${icon ? img(icon) : ''}<span>${text}</span>`);
    this.toastsEl.appendChild(t);
    while (this.toastsEl.children.length > 4) this.toastsEl.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 2800); setTimeout(() => t.remove(), 3400);
  }
  banner(text, sub = '') {
    this.bannerEl.innerHTML = `<div class="t">${text}</div>${sub ? `<div class="s">${sub}</div>` : ''}`;
    this.bannerEl.classList.remove('show'); void this.bannerEl.offsetWidth; this.bannerEl.classList.add('show');
  }
  bossBar(name) { if (!name) { this.bossEl.classList.add('hidden'); return; } this.bossEl.querySelector('.name').textContent = name; this.bossEl.classList.remove('hidden'); }

  // ------------------------------------------------------------ DIALOG
  dialog(lines, done) {
    this.lines = lines.map((l) => (typeof l === 'string' ? { who: '', text: l } : l)); this.li = 0; this.done = done;
    this.dialogEl.classList.remove('hidden'); this.showLine();
  }
  choice(text, options) { this.dialog([{ who: '', text, choices: options }]); }
  showLine() {
    const l = this.lines[this.li];
    let ch = this.dialogEl.querySelector('.choices'); if (!ch) { ch = el('div', 'choices'); this.dialogEl.appendChild(ch); }
    ch.innerHTML = '';
    if (l.choices) l.choices.forEach((c, i) => { const b = el('button', i === 0 ? 'primary' : '', c.label); b.onpointerdown = (e) => { e.stopPropagation(); e.preventDefault(); this.pick(i); }; ch.appendChild(b); });
    this.dialogEl.classList.toggle('has-choices', !!l.choices);
    this.dialogEl.querySelector('.who').innerHTML = l.who ? (l.icon ? img(l.icon) : '') + l.who : '';
    this.dialogEl.querySelector('.who').style.display = l.who ? '' : 'none';
    this.full = l.text; this.shown = 0; this.typeT = 0;
    this.dialogEl.querySelector('.text').textContent = '';
  }
  pick(i) {
    const l = this.lines?.[this.li]; if (!l?.choices) return;
    this.g.sound.sfx('ui'); this.lines = null; this.dialogEl.classList.add('hidden'); this.done = null;
    l.choices[i].fn?.();
  }
  advance() {
    if (!this.lines) return;
    if (this.lines[this.li].choices) { if (this.shown < this.full.length) { this.shown = this.full.length; this.dialogEl.querySelector('.text').textContent = this.full; } return; }
    if (this.shown < this.full.length) { this.shown = this.full.length; this.dialogEl.querySelector('.text').textContent = this.full; return; }
    this.g.sound.sfx('ui');
    this.li++;
    if (this.li >= this.lines.length) { this.lines = null; this.dialogEl.classList.add('hidden'); const d = this.done; this.done = null; d?.(); return; }
    this.showLine();
  }
  tick(dt) {
    if (this.lines && this.shown < this.full.length) {
      this.typeT += dt * 55; const n = Math.min(this.full.length, Math.floor(this.typeT));
      if (n !== this.shown) { this.shown = n; this.dialogEl.querySelector('.text').textContent = this.full.slice(0, n); }
    }
    const inp = this.g.input;
    if (this.lines && this.lines[this.li]?.choices && this.shown >= this.full.length && (inp.btn.confirm.pressed || inp.btn.back.pressed)) { this.pick(inp.btn.confirm.pressed ? 0 : this.lines[this.li].choices.length - 1); inp.btn.confirm.pressed = inp.btn.back.pressed = false; }
    else if (this.lines && (inp.btn.attack.pressed || inp.btn.confirm.pressed)) { this.advance(); inp.btn.attack.pressed = inp.btn.confirm.pressed = false; }
    else if (this.ringOpen) {
      if (inp.btn.back.pressed) this.closeRing();
      else if (inp.btn.attack.pressed || inp.btn.confirm.pressed) { inp.btn.attack.pressed = false; this.ringActionFn?.(); }
      // stick / keys: left-right spins the ring, up-down swaps rings (like Evermore)
      const ax = inp.mx, az = inp.mz;
      if (Math.abs(ax) > 0.6 && !this.stickHeld) { this.rotate(ax > 0 ? 1 : -1); this.stickHeld = true; }
      else if (Math.abs(az) > 0.6 && !this.stickHeld) { this.switchRing(az > 0 ? 1 : -1); this.stickHeld = true; }
      else if (Math.abs(ax) < 0.3 && Math.abs(az) < 0.3) this.stickHeld = false;
      this.layoutRing(dt);
    } else if (this.forgeOpen && inp.btn.back.pressed) this.closeForge();
  }

  // ------------------------------------------------------------ RING MENU (Secret of Evermore style)
  openRing() {
    if (this.modal) return;
    document.body.classList.add('ringopen'); this.ringOpen = true; this.ringEl.classList.remove('hidden'); this.stickHeld = true;
    this.buildRing(true); this.g.sound.sfx('ui');
  }
  closeRing() { document.body.classList.remove('ringopen'); this.ringOpen = false; this.ringEl.classList.add('hidden'); this.g.sound.sfx('ui'); }
  switchRing(d) { this.ringCat = (this.ringCat + d + this.cats.length) % this.cats.length; this.buildRing(true); this.g.sound.sfx('ui'); }
  rotate(d) { const n = this.items.length; if (n < 2) return; this.sel = (this.sel + d + n) % n; this.rotTarget += d; this.g.sound.sfx('ui'); this.refreshInfo(); }
  ringItems() {
    const g = this.g, s = g.state, cat = this.cats[this.ringCat];
    if (cat === 'Weapons') return s.weapons.map((id) => ({ id, icon: 'w_' + id, badge: s.imbues[id] || WEAPONS[id].innate ? img('el_' + (s.imbues[id] || WEAPONS[id].innate), 'px badgeimg') : WEAPONS[id].ranged ? '×' + (s.inv.quill || 0) : '', active: s.equipped === id }));
    if (cat === 'Alchemy') return Object.keys(s.formulas).map((id) => ({ id, icon: id, badge: 'Lv' + s.formulas[id].lvl, active: s.quick === id }));
    if (cat === 'Powers') return POWERS.map((p) => ({ id: p.id, icon: s.powers.includes(p.id) ? p.id : 'locked', locked: !s.powers.includes(p.id), active: s.power === p.id }));
    if (cat === 'Quests') return this.questList().map((q) => ({ id: q.id, icon: q.icon, done: q.done, badge: q.done ? 'done' : q.badge || '', active: q.main, q }));
    if (cat === 'Pouch') return Object.entries(s.inv).filter(([, n]) => n > 0).map(([id, n]) => ({ id, icon: id, badge: '×' + n }));
    return [
      { id: 'music', icon: 'ui_drum', badge: g.settings.music ? 'on' : 'off' },
      { id: 'sfx', icon: 'ui_rattle', badge: g.settings.sfx ? 'on' : 'off' },
      { id: 'quality', icon: 'ui_sun', badge: g.settings.quality },
      { id: 'ringLive', icon: 'ui_moon', badge: g.settings.ringLive ? 'live' : 'pause' },
      { id: 'sway', icon: 'feather', badge: g.settings.sway !== false ? 'on' : 'off' },
      { id: 'haptics', icon: 'ui_ripple', badge: g.settings.haptics !== false ? 'on' : 'off' },
      { id: 'help', icon: 'ui_tome' },
      { id: 'title', icon: 'ui_lodge' },
    ];
  }
  buildRing(resetSel) {
    const items = (this.items = this.ringItems());
    if (resetSel) { const a = items.findIndex((i) => i.active); this.sel = Math.max(0, a); this.rot = this.sel - 1.2; this.rotTarget = this.sel; this.openT = 0; }
    this.sel = Math.min(this.sel, Math.max(0, items.length - 1));
    $('#ringTitle').textContent = this.cats[this.ringCat];
    const box = $('#ringItems'); box.innerHTML = '';
    this.itemEls = items.map((it, i) => {
      const b = el('button', 'ritem' + (it.active ? ' active' : '') + (it.locked ? ' locked' : ''));
      b.innerHTML = (it.icon ? img(it.icon) : `<span class="glyph">${it.glyph}</span>`) + (it.done ? img('ui_check', 'px done') : '') + (it.badge ? `<span class="badge">${it.badge}</span>` : '');
      b.onpointerdown = (e) => e.stopPropagation();
      b.onclick = (e) => {
        e.stopPropagation();
        if (i === this.sel) { this.ringActionFn?.(); return; }
        const n = items.length; let d = i - this.sel; if (d > n / 2) d -= n; if (d < -n / 2) d += n;
        this.rotate(d);
      };
      box.appendChild(b); return b;
    });
    this.refreshInfo();
    this.layoutRing(0);
  }
  layoutRing(dt) {
    if (!this.items) return;
    this.rot += (this.rotTarget - this.rot) * Math.min(1, dt * 14 || 1);
    this.openT = Math.min(1, (this.openT || 0) + dt * 5);
    const g = this.g, h = g.hero, n = Math.max(1, this.items.length);
    const R = Math.max(84, Math.min(150, Math.min(innerWidth, innerHeight) * 0.24)) * (0.6 + 0.4 * this.openT);
    const p = g.R.project(h.x, h.y + 1.0, h.z);
    const side = innerWidth > innerHeight && innerHeight < 560;
    this.ringEl.classList.toggle('side', side);
    const maxX = side ? innerWidth * 0.6 - R - 40 : innerWidth - R - 46;
    const cx = Math.max(R + 46, Math.min(maxX, p[0] * innerWidth));
    const cy = side ? Math.max(R + 74, Math.min(innerHeight - R - 56, p[1] * innerHeight)) : Math.max(R + 84, Math.min(innerHeight - R - 170, p[1] * innerHeight));
    const step = TAU / Math.max(n, 3);
    this.itemEls.forEach((b, i) => {
      let k = i - this.rot; k = ((k % n) + n) % n; if (k > n / 2) k -= n;
      const a = -Math.PI / 2 + k * step;
      b.style.left = cx + Math.cos(a) * R + 'px'; b.style.top = cy + Math.sin(a) * R + 'px';
      const sel = i === this.sel; b.classList.toggle('sel', sel);
      b.style.opacity = String(Math.max(0.35, 1 - Math.abs(k) * 0.12) * this.openT);
    });
    const name = $('#ringName'); name.style.left = cx + 'px'; name.style.top = Math.max(22, cy - R - 52) + 'px';
    const cat = $('#ringCat'); cat.style.left = cx + 'px'; cat.style.top = cy + R + 40 + 'px';
    $('#ringL').style.left = cx - R - 34 + 'px'; $('#ringL').style.top = cy + 'px';
    $('#ringR').style.left = cx + R + 34 + 'px'; $('#ringR').style.top = cy + 'px';
  }
  refreshInfo() {
    const g = this.g, s = g.state, cat = this.cats[this.ringCat], items = this.items, it = items[this.sel];
    const info = $('#ringInfo'), act = $('#ringAction'), act2 = $('#ringAction2'); this.ringActionFn = null; this.ringAction2Fn = null; act.style.display = 'none'; act2.style.display = 'none'; act.classList.remove('done');
    let name = '', desc = '', extra = '';
    if (!it) { name = 'Empty'; desc = cat === 'Pouch' ? 'Gather medicine plants and what the hunt gives.' : ''; }
    else if (cat === 'Alchemy') {
      const f = FORMULAS[it.id], st = s.formulas[it.id];
      name = `${f.name} <small>Lv${st.lvl}</small>`; desc = f.desc; extra = costHtml(f.cost, s.inv);
      // tapping the formula (or the main button) puts it on the flask button; casting is a separate, smaller button
      act.style.display = '';
      if (s.quick === it.id) { act.textContent = 'On flask'; act.classList.add('done'); this.ringActionFn = () => { g.sound.sfx('ui'); this.toast(`${f.name} is already on your flask`, it.id); }; }
      else { act.textContent = 'Set on flask'; this.ringActionFn = () => { s.quick = it.id; g.sound.sfx('craft'); this.toast(`${f.name} set on your flask`, it.id); this.buildRing(); }; }
      act2.style.display = 'inline-block'; act2.textContent = 'Cast now';
      this.ringAction2Fn = () => { this.closeRing(); g.castFormula(it.id); };
    } else if (cat === 'Weapons') {
      const w = WEAPONS[it.id], im = s.imbues[it.id] || w.innate;
      name = w.name; desc = `${w.desc}<br><span class="dim">${w.ranged ? 'BOW • uses Quills' : w.type.toUpperCase()} • Power ${w.dmg}${w.ranged ? '' : ` • Reach ${w.range}`}${im ? ` • ${ELEMENTS[im].name}` : ''}</span>`;
      if (s.equipped !== it.id) { act.style.display = ''; act.textContent = 'Equip'; this.ringActionFn = () => { s.equipped = it.id; g.sound.sfx('craft'); this.toast(`Equipped ${w.name}`, 'w_' + it.id); this.buildRing(); }; }
    } else if (cat === 'Powers') {
      const p = POWERS.find((q) => q.id === it.id), has = s.powers.includes(it.id);
      name = has ? p.name : '???';
      desc = has ? `${p.desc}<br><span class="dim">Gift of ${p.from} • ${p.sp} Spirit</span>` : `<span class="dim">Face ${p.from}.</span><br>${p.desc}`;
      if (has && s.power !== it.id) { act.style.display = ''; act.textContent = 'Ready power'; this.ringActionFn = () => { g.selectPower(it.id); this.toast(`${p.name} readied on your power button`, p.id); this.buildRing(); }; }
    } else if (cat === 'Quests') {
      name = it.q.name; desc = it.q.desc;
    } else if (cat === 'Pouch') {
      const I = ITEMS[it.id]; name = I.name; desc = I.desc + `<br><span class="dim">${I.kind === 'part' ? 'Gift of the hunt — carve it at Flint’s.' : I.kind === 'ammo' ? 'Arrows for the bow.' : 'Medicine ingredient.'}</span>`;
    } else {
      const map = {
        music: ['Music', 'Toggle the score.', () => { g.setSetting('music', !g.settings.music); this.buildRing(); }],
        sfx: ['Sound', 'Toggle sound effects.', () => { g.setSetting('sfx', !g.settings.sfx); this.buildRing(); }],
        quality: ['Graphics', 'High: full shadows, depth of field and bloom. Low: best battery life.', () => { const o = ['high', 'med', 'low']; g.setSetting('quality', o[(o.indexOf(g.settings.quality) + 1) % 3]); this.buildRing(); }],
        sway: ['Camera sway', 'The camera drifts gently as you move and swings for big moments, so the diorama shows its depth. Turn it off for a fixed view.', () => { g.setSetting('sway', g.settings.sway === false); this.buildRing(); }],
        haptics: ['Vibration', 'Short buzzes on heavy hits, finishers and when you are struck (on phones that support it).', () => { g.setSetting('haptics', g.settings.haptics === false); this.buildRing(); g.vibrate(40); }],
        ringLive: ['Ring menu: pause or live', 'Pause: the world freezes while this ring is open (classic Mana/Evermore). Live: the world keeps moving \u2014 riskier, faster.', () => { g.setSetting('ringLive', !g.settings.ringLive); this.buildRing(); }],
        help: ['How to play', 'Left thumb: move. Run: tap to sprint (uses the stamina ring; tap again, stop, strike or dash to end it). Strike/Shoot: attack (tap again as a swing ends for a 3-hit combo; hold to charge). Dash: dodge through foes \u2014 dodge at the last instant for a PERFECT dodge, and press Strike right after a dash for a Dash Strike. Flask: cast your quick formula (pick it in the Alchemy ring with Set on flask). The glowing power button: your readied beast power (uses Spirit). Tap anything nearby to use it. Open this ring with the pouch button or a two-finger drag. Spin it with the arrowheads or a swipe, change rings with the arrowheads above and below, tap outside to close.', null],
        title: ['Title screen', 'Return to the title. Progress is kept from your last rest.', () => { this.closeRing(); g.toTitle(); }],
      };
      const m = map[it.id]; name = m[0]; desc = m[1]; if (m[2]) { act.style.display = ''; act.textContent = it.id === 'title' ? 'Return' : 'Change'; this.ringActionFn = m[2]; }
    }
    $('#ringName').innerHTML = name;
    info.querySelector('.desc').innerHTML = desc; info.querySelector('.cost').innerHTML = extra;
  }

  questList() {
    const g = this.g, s = g.state, f = s.flags, o = g.objective(), st = s.stats;
    const nC = Object.keys(s.caches || {}).length, nA = Object.keys(s.ambushDone || {}).length;
    const fq = f.questFeathers || 0;
    const where = o.region ? `<br><span class="dim">${REGIONS[o.region].name}</span>` : '';
    return [
      { id: 'main', main: true, icon: 'quill', name: f.sliceDone ? 'The Quill-Eater' : 'The Falling Ash', desc: `${o.text}.${where}<br><span class="dim">${f.sliceDone ? `Seals ${g.sealsHeld()}/3 \u2022 Guardians: Mossback (fen), the Barrow King (barrows), Frostmane (pass)` : 'Spirit-beasts: Great Quillback, Old Thunderhide, Cindermaw, Storm Eagle'} \u2022 Powers ${s.powers.length}/${7}</span>`, done: !o.region },
      { id: 'quillking', icon: 'quillBurst', name: 'The Great Quillback', desc: f.dead_quillking ? 'You calmed the Great Quillback in the Quill Den. Quill Burst is yours.' : 'Something enormous is rolling around the Quill Den, in the southwest of the Ashwood.', done: !!f.dead_quillking },
      { id: 'feathers', icon: 'feather', name: 'Feathers for Tamarack', desc: fq === 2 ? 'Tamarack gave you his grandfather\u2019s Bear-Claw Necklace.' : fq === 1 ? `Bring 5 Hawk Feathers to Tamarack in Hornhill. (${Math.min(5, s.inv.feather || 0)}/5)` : 'Someone in Hornhill needs a sharp-eyed archer.', badge: fq === 1 ? `${Math.min(5, s.inv.feather || 0)}/5` : '', done: fq === 2 },
      { id: 'caches', icon: 'paw', name: 'Buried Caches', desc: `Bone\u2019s nose finds what others buried. Walk the wilds with him and watch for golden sparkles. Found ${nC}/${g.totalCaches()}.`, badge: `${nC}/${g.totalCaches()}`, done: nC >= g.totalCaches() },
      { id: 'ambush', icon: 'ui_stakes', name: 'Ambush Grounds', desc: `Some clearings are traps. Survive every wave for rich spoils and a Heart Root. Cleared ${nA}/${g.totalAmbushes()}.`, badge: `${nA}/${g.totalAmbushes()}`, done: nA >= g.totalAmbushes() },
      { id: 'hunt', icon: 'fang', name: 'Hunter\u2019s Tally', desc: `Foes felled: ${st.kills} \u2022 Champions: ${st.champions || 0} \u2022 Best combo: ${st.maxHits || 0} hits \u2022 Max HP bonus: +${s.bonusHp || 0}. Gold-ringed Champions often carry Heart Roots.` },
    ];
  }

  // ------------------------------------------------------------ MINIMAP
  buildMinimap() {
    const w = this.g.world, c = document.createElement('canvas'); c.width = w.W; c.height = w.H;
    const x2 = c.getContext('2d'), img2 = x2.createImageData(w.W, w.H), d = img2.data;
    const COL = { water: [58, 110, 160], grass: [92, 128, 60], ashgrass: [110, 116, 92], ash: [120, 116, 110], dirt: [150, 116, 76], cobble: [150, 136, 112], flagstone: [150, 136, 112], logs: [130, 96, 60], planks: [130, 96, 60], stairs: [170, 150, 110], sand: [180, 160, 110] };
    for (let z = 0; z < w.H; z++) for (let x = 0; x < w.W; x++) {
      const i = w.i(x, z), s = w.surf[i];
      let c0 = COL[s] || (s.startsWith('grass') ? COL.grass : s.includes('ash') ? COL.ash : [120, 112, 96]);
      let k = 0.75 + w.h[i] * 0.12;
      if (w.block[i] > 0.6 || w.solid[i]) { c0 = [52, 40, 46]; k = 1; }
      const o = i * 4; d[o] = Math.min(255, c0[0] * k); d[o + 1] = Math.min(255, c0[1] * k); d[o + 2] = Math.min(255, c0[2] * k); d[o + 3] = 255;
    }
    x2.putImageData(img2, 0, 0); this.mmBase = c; this.mmT = 0;
  }
  drawMinimap(dt) {
    this.mmT -= dt; if (this.mmT > 0 || !this.mmBase) return; this.mmT = 1 / 15;
    const g = this.g, w = g.world, h = g.hero, big = this.mapBox.classList.contains('big');
    const css = this.mm.clientWidth || 104, d = Math.min(2, devicePixelRatio || 1), S = Math.round(css * d);
    if (this.mm.width !== S) { this.mm.width = S; this.mm.height = S; }
    const ctx = this.mmCtx; ctx.clearRect(0, 0, S, S); ctx.imageSmoothingEnabled = false;
    // small: 30-tile window round the hero; big: whole region
    const span = big ? Math.max(w.W, w.H) : 30, sc = S / span;
    const ox = big ? (w.W - span) / 2 : h.x - span / 2, oz = big ? (w.H - span) / 2 : h.z - span / 2;
    const M = (x, z) => [(x - ox) * sc, (z - oz) * sc];
    ctx.save();
    if (!big) { ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); ctx.clip(); }
    ctx.fillStyle = '#140e16'; ctx.fillRect(0, 0, S, S);
    ctx.globalAlpha = 0.92; ctx.drawImage(this.mmBase, -ox * sc, -oz * sc, w.W * sc, w.H * sc); ctx.globalAlpha = 1;
    const dot = (x, z, r, col, ring) => { const [px, py] = M(x, z); ctx.beginPath(); ctx.arc(px, py, r * d, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); if (ring) { ctx.lineWidth = 1.2 * d; ctx.strokeStyle = ring; ctx.stroke(); } };
    // exits: gold chevrons
    for (const ex of w.exits) { const cx = (ex.x0 + ex.x1) / 2, cz = (ex.z0 + ex.z1) / 2; dot(cx, cz, 3.2, '#f0c060', '#2a1e1a'); if (big) { const [px, py] = M(cx, cz); ctx.font = `${9 * d}px Georgia`; ctx.textAlign = 'center'; ctx.fillStyle = '#f4e4b8'; ctx.fillText(g.regionName(ex.to), Math.min(S - 30 * d, Math.max(30 * d, px)), Math.min(S - 4 * d, Math.max(10 * d, py + (cz < w.H / 2 ? 12 : -6) * d))); } }
    for (const c of g.interact) if (c.type === 'campfire') dot(c.x, c.z, 2.6, '#ff8a3a', '#2a1e1a');
    for (const n of g.npcs) dot(n.x, n.z, 2, '#8ad0ff');
    for (const e of g.enemies) if (!e.dead && (!e.def.boss || !g.state.flags['dead_' + e.type])) dot(e.x, e.z, e.def.boss ? 4 : e.elite ? 3 : 2, e.def.boss ? '#ff4a2a' : e.elite ? '#ffcc40' : '#e04a3a', e.def.boss ? '#2a0a0a' : null);
    const t = g.objectiveTarget(); if (t) { const [px, py] = M(t.x, t.z), p = 1 + 0.25 * Math.sin(g.time * 5); ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#fff0a8'; ctx.strokeStyle = '#2a1e1a'; ctx.lineWidth = 1.2 * d; const r = 3.4 * d * p; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.strokeRect(-r, -r, r * 2, r * 2); ctx.restore(); }
    for (const c of g.companions) dot(c.x, c.z, 2.4, c.kind === 'bone' ? '#d8c8a8' : '#a8e078', '#1b1422');
    // hero arrow
    { const [px, py] = M(h.x, h.z), a = Math.atan2(h.fz, h.fx); ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(5 * d, 0); ctx.lineTo(-3.5 * d, 3.2 * d); ctx.lineTo(-2 * d, 0); ctx.lineTo(-3.5 * d, -3.2 * d); ctx.closePath(); ctx.fillStyle = '#f4d890'; ctx.fill(); ctx.strokeStyle = '#1b1422'; ctx.lineWidth = 1.2 * d; ctx.stroke(); ctx.restore(); }
    ctx.restore();
    if (big) { ctx.font = `bold ${11 * d}px Georgia`; ctx.textAlign = 'left'; ctx.fillStyle = '#f0d890'; ctx.fillText(w.name, 6 * d, 14 * d); }
  }
  updateObjective() {
    const o = this.g.objective(), t = this.g.objectiveTarget();
    const txt = t && t.exit ? `${o.text} <span class="dim">by way of ${t.to}</span>` : o.text;
    if (txt !== this.objTxt) { const first = this.objTxt === undefined; this.objTxt = txt; this.objEl.innerHTML = txt; if (!first) { const b = this.objEl.parentElement; b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); } }
  }

  // ------------------------------------------------------------ CARVING STUMP (crafting)
  openForge() { this.forgeMode = 'forge'; this.forgeOpen = true; this.forgeEl.classList.remove('hidden'); this.forgeEl.querySelector('h2').innerHTML = 'Flint\u2019s Carving Stump'; this.forgeEl.querySelector('.tabs').style.display = ''; this.buildForge(); }
  openTrade() { this.forgeMode = 'trade'; this.forgeOpen = true; this.forgeEl.classList.remove('hidden'); this.forgeEl.querySelector('h2').innerHTML = 'Old Sorrel\u2019s Trades'; this.forgeEl.querySelector('.tabs').style.display = 'none'; this.buildForge(); }
  closeForge() { this.forgeOpen = false; this.forgeEl.classList.add('hidden'); this.g.sound.sfx('ui'); }
  buildForge() {
    const g = this.g, s = g.state, body = this.forgeEl.querySelector('.body');
    this.forgeEl.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.forgeTab));
    body.innerHTML = '';
    if (this.forgeMode === 'trade') {
      for (const t of TRADES) {
        const row = el('div', 'row');
        const gets = Object.entries(t.get).map(([k, n]) => `<span class="chip">${img(k)}\u00d7${n} ${ITEMS[k].name}</span>`).join(' ');
        row.innerHTML = `<div class="ic">${img(Object.keys(t.get)[0])}</div><div class="mid"><div class="costs">${costHtml(t.give, s.inv)}</div><div class="ds"><img class="gl" src="${icons.ui_arrow}" alt="">${gets}</div></div>`;
        const b = el('button', 'act', 'Trade'); b.disabled = !g.has(t.give);
        b.onclick = () => { g.trade(t); this.buildForge(); };
        row.appendChild(b); body.appendChild(row);
      }
      body.appendChild(el('p', 'hint', 'Sorrel always has more. Hunt, trade, carve.'));
      return;
    }
    if (this.forgeTab === 'craft') {
      for (const r of RECIPES) {
        const w = WEAPONS[r.id], owned = s.weapons.includes(r.id), can = g.has(r.cost);
        const row = el('div', 'row' + (owned ? ' owned' : ''));
        row.innerHTML = `<div class="ic">${img('w_' + r.id)}</div><div class="mid"><div class="nm">${w.name} <small>${w.ranged ? 'bow' : w.type}</small></div><div class="ds">${w.desc}</div><div class="costs">${costHtml(r.cost, s.inv)}</div></div>`;
        const b = el('button', 'act', owned ? 'Owned' : 'Carve'); b.disabled = owned || !can;
        b.onclick = () => { g.craft(r); this.buildForge(); };
        row.appendChild(b); body.appendChild(row);
      }
      body.appendChild(el('p', 'hint', 'The hunt gives the parts: Bone from the Hollow, Fang &amp; Hide from beasts, and the spirit-beasts leave greater gifts.'));
    } else {
      body.appendChild(el('p', 'hint', 'Work medicine into a weapon. Its hits carry that element — crushing foes weak to it. Replaces any earlier element. Arrows from an imbued bow carry it too.'));
      for (const id of s.weapons) {
        const w = WEAPONS[id], cur = s.imbues[id] || w.innate || 'none';
        const row = el('div', 'row');
        row.innerHTML = `<div class="ic">${img('w_' + id)}</div><div class="mid"><div class="nm">${w.name} <small>${img('el_' + cur)} ${ELEMENTS[cur].name}</small></div><div class="elems"></div></div>`;
        const box = row.querySelector('.elems');
        for (const [e, def] of Object.entries(IMBUES)) {
          const b = el('button', 'elbtn' + (cur === e ? ' on' : ''), `${img('el_' + e)}<span>${costHtml(def.cost, s.inv)}</span>`);
          b.disabled = cur === e || !g.has(def.cost) || !!w.innate;
          b.onclick = () => { g.imbue(id, e); this.buildForge(); };
          box.appendChild(b);
        }
        body.appendChild(row);
      }
    }
  }

  // ------------------------------------------------------------ CINEMATICS
  powerGet(p, done) {
    this.cinematic = true;
    const c = $('#powerget'); c.innerHTML = `<div class="flash"></div><div class="box"><div class="lbl">Gift of ${p.from}</div>${img(p.id, 'px big')}<div class="nm">${p.name}</div><div class="ds">${p.desc}</div><div class="tap">tap to continue</div></div>`;
    c.classList.remove('hidden');
    const go = () => { c.classList.add('hidden'); c.onpointerdown = null; this.cinematic = false; done?.(); };
    setTimeout(() => { c.onpointerdown = (e) => { e.stopPropagation(); go(); }; }, 900);
  }
  endCard(stats, final) {
    this.cinematic = true;
    const c = $('#endcard'), t = Math.floor(stats.time);
    c.querySelector('.lbl').textContent = final ? 'The End' : 'Act I Complete';
    c.querySelector('p').innerHTML = final
      ? 'The Quill-Eater is gone, and every spirit it swallowed is free. Mossback suns himself on the fen, Frostmane runs with her pack, and the old songs are sung again at Ember Creek. The ash will not fall again.'
      : 'Bone is home, the Thunderhide Bow sings, and four spirit-beasts have given you their strength. The ash has stopped falling &mdash; but the beasts were running from something. Talk to Grandmother Juniper.';
    c.querySelector('button').textContent = final ? 'Keep exploring' : 'Continue to Act II';
    c.querySelector('.stats').innerHTML = `Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} • Foes felled ${stats.kills} • Formulas cast ${stats.casts} • Weapons carved ${stats.crafted} • Powers ${this.g.state.powers.length}/7`;
    c.classList.remove('hidden');
    c.querySelector('button').onclick = () => { c.classList.add('hidden'); this.cinematic = false; };
  }

  // ------------------------------------------------------------ OVERLAY (2D canvas: numbers, bars, prompts)
  drawOverlay() {
    const g = this.g, ctx = this.ctx, d = this.dpr, W = this.ov.width, H = this.ov.height;
    ctx.clearRect(0, 0, W, H);
    if (g.mode !== 'play') return;
    const P = (x, y, z) => { const p = g.R.project(x, y, z); return [p[0] * W, p[1] * H, p[2]]; };
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const e of g.enemies) {
      if (e.dead || e.hpShow <= 0 || e.def.boss) continue;
      const [x, y] = P(e.x, e.y + e.lift + (e.def.h / 13) * e.scale + 0.15, e.z);
      const w = 34 * d, h = 4 * d;
      ctx.fillStyle = 'rgba(10,6,14,.8)'; ctx.fillRect(x - w / 2 - d, y - d, w + 2 * d, h + 2 * d);
      ctx.fillStyle = e.elite ? '#e0a020' : '#c33a2a'; ctx.fillRect(x - w / 2, y, (w * e.hp) / e.maxHp, h);
    }
    const hero = g.hero;
    if (hero.gauge < 1 && !this.modal) {
      const [x, y] = P(hero.x, hero.y + 2.45, hero.z);
      this.text(`${Math.floor(hero.gauge * 100)}%`, x, y, 13 * d, '#e8e0c8', 0.85);
    }
    const it = g.nearInteract;
    if (it && !this.modal) {
      const [x, y] = P(it.x, (it.y ?? 0) + (it.type === 'npc' ? 2.7 : 1.5), it.z);
      const b = Math.sin(g.time * 6) * 3 * d;
      ctx.fillStyle = '#f4ecd8'; ctx.strokeStyle = '#2a1e2e'; ctx.lineWidth = 3 * d;
      ctx.beginPath(); ctx.arc(x, y + b, 13 * d, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (it.type === 'node' && it.ready) { ctx.imageSmoothingEnabled = false; ctx.drawImage(this.iconImg(it.item), x - 9 * d, y + b - 9 * d, 18 * d, 18 * d); }
      else { ctx.fillStyle = '#2a1e2e'; ctx.font = `bold ${15 * d}px Georgia, serif`; ctx.textBaseline = 'middle'; ctx.fillText(it.type === 'npc' ? '…' : '!', x, y + b + d); ctx.textBaseline = 'alphabetic'; }
    }
    // road signs at region exits
    for (const ex of g.world.exits) {
      const cx = (ex.x0 + ex.x1) / 2, cz = (ex.z0 + ex.z1) / 2, dd = Math.hypot(cx - hero.x, cz - hero.z);
      if (dd > 9 || g.activeBoss) continue;
      const W0 = g.world.W, H0 = g.world.H;
      const lx = clamp(cx, 2.5, W0 - 2.5), lz = clamp(cz, 2.2, H0 - 1.2), [x, y] = P(lx, g.world.groundAt(lx, lz) + 1.4, lz);
      const al = clamp((9 - dd) / 3, 0, 1) * (g.ambush ? 0.35 : 1);
      const name = g.regionName(ex.to); ctx.font = `bold ${13 * d}px Georgia, serif`; const tw = ctx.measureText(name).width;
      this.text(name, x + 10 * d, y, 13 * d, g.ambush ? '#c08070' : '#f4e2b0', al);
      // arrowhead points the way along the screen: project a step past the exit
      const [qx, qy] = P(lx + (cx < 1.5 ? -1 : cx > W0 - 1.5 ? 1 : 0), g.world.groundAt(lx, lz) + 1.4, lz + (cz < 1.5 ? -1 : cz > H0 - 1.5 ? 1 : 0));
      if (this.arrowImg.complete) { ctx.save(); ctx.globalAlpha = al; ctx.imageSmoothingEnabled = false; ctx.translate(x - tw / 2 - 4 * d, y - 4 * d); ctx.rotate(Math.atan2(qy - y, qx - x)); const s = 16 * d; ctx.drawImage(this.arrowImg, -s / 2, -s / 2, s, s); ctx.restore(); }
    }
    // stamina wheel beside Quill while it's not full
    if (hero.stam < hero.maxStam - 0.5 && !this.modal) {
      const [sx, sy] = P(hero.x, hero.y + 1.9, hero.z), k = hero.stam / hero.maxStam, rr = 9 * d, cx = sx + 22 * d, cy = sy;
      ctx.globalAlpha = 0.9; ctx.lineWidth = 4 * d; ctx.strokeStyle = 'rgba(20,14,24,.7)'; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = hero.stamLock ? '#e07a4a' : k < 0.3 ? '#e8c050' : '#9ee07a'; ctx.beginPath(); ctx.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // combo counter
    if (g.hitCount >= 2 && g.hitT > 0) {
      const a = Math.min(1, g.hitT / 0.4), pop = 1 + (g.hitPop || 0) * 0.35, x = W - 70 * d, y = H * 0.42;
      const col = g.hitCount >= 20 ? '#ff7a4a' : g.hitCount >= 10 ? '#ffd860' : '#f4ecd8';
      ctx.textAlign = 'right'; this.text(String(g.hitCount), x + 26 * d, y, 34 * d * pop, col, a); this.text('HITS', x + 26 * d, y + 16 * d, 11 * d, '#e8d8b0', a); ctx.textAlign = 'center';
    }
    // elite names
    for (const e of g.enemies) if (e.elite && !e.dead && e.hpShow > 0) { const [x, y] = P(e.x, e.y + e.lift + (e.def.h / 13) * e.scale + 0.15, e.z); this.text(e.name, x, y - 6 * d, 10 * d, '#ffd860', 0.9); }
    for (const f of g.floaters) {
      const k = f.t / f.life, [x, y] = P(f.x, f.y + k * 0.9, f.z);
      const pop = k < 0.12 ? 1 + (0.12 - k) * 5 : 1;
      this.text(f.text, x, y, (f.big ? 22 : 16) * d * pop, f.col, 1 - Math.max(0, (k - 0.7) / 0.3));
      if (f.sub) this.text(f.sub, x, y - 16 * d, 10 * d, f.col, 1 - Math.max(0, (k - 0.7) / 0.3));
    }
  }
  text(s, x, y, size, col, a = 1) {
    const ctx = this.ctx; ctx.globalAlpha = a;
    ctx.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
    ctx.lineWidth = size * 0.28; ctx.strokeStyle = '#1b1422'; ctx.strokeText(s, x, y);
    ctx.fillStyle = col; ctx.fillText(s, x, y); ctx.globalAlpha = 1;
  }
}
