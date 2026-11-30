// DOM UI: HUD, toasts, dialog, Secret of Evermore–style ring menu, carving stump, overlay numbers, banners.
import { icons } from './art.js';
import { ITEMS, FORMULAS, WEAPONS, RECIPES, IMBUES, POWERS, ELEMENTS, LABELS, TRADES } from './data.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const img = (name, cls = 'px') => `<img class="${cls}" src="${icons[name] || ''}" alt="">`;
const costHtml = (cost, inv) => Object.entries(cost).map(([k, n]) => `<span class="chip ${(inv[k] || 0) >= n ? '' : 'lack'}">${img(k)}${inv[k] || 0}/${n}</span>`).join('');
const TAU = Math.PI * 2;

export class UI {
  constructor(g) {
    this.g = g;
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
    this.cats = ['Weapons', 'Alchemy', 'Powers', 'Pouch', 'Options'];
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
    this.ringOpen = true; this.ringEl.classList.remove('hidden'); this.stickHeld = true;
    this.buildRing(true); this.g.sound.sfx('ui');
  }
  closeRing() { this.ringOpen = false; this.ringEl.classList.add('hidden'); this.g.sound.sfx('ui'); }
  switchRing(d) { this.ringCat = (this.ringCat + d + this.cats.length) % this.cats.length; this.buildRing(true); this.g.sound.sfx('ui'); }
  rotate(d) { const n = this.items.length; if (n < 2) return; this.sel = (this.sel + d + n) % n; this.rotTarget += d; this.g.sound.sfx('ui'); this.refreshInfo(); }
  ringItems() {
    const g = this.g, s = g.state, cat = this.cats[this.ringCat];
    if (cat === 'Weapons') return s.weapons.map((id) => ({ id, icon: 'w_' + id, badge: s.imbues[id] || WEAPONS[id].innate ? img('el_' + (s.imbues[id] || WEAPONS[id].innate), 'px badgeimg') : WEAPONS[id].ranged ? '×' + (s.inv.quill || 0) : '', active: s.equipped === id }));
    if (cat === 'Alchemy') return Object.keys(s.formulas).map((id) => ({ id, icon: id, badge: 'Lv' + s.formulas[id].lvl, active: s.quick === id }));
    if (cat === 'Powers') return POWERS.map((p) => ({ id: p.id, icon: s.powers.includes(p.id) ? p.id : 'locked', locked: !s.powers.includes(p.id), active: s.power === p.id }));
    if (cat === 'Pouch') return Object.entries(s.inv).filter(([, n]) => n > 0).map(([id, n]) => ({ id, icon: id, badge: '×' + n }));
    return [
      { id: 'music', glyph: '♫', badge: g.settings.music ? 'on' : 'off' },
      { id: 'sfx', glyph: '♪', badge: g.settings.sfx ? 'on' : 'off' },
      { id: 'quality', glyph: '◐', badge: g.settings.quality },
      { id: 'ringLive', glyph: '\u23F8', badge: g.settings.ringLive ? 'live' : 'pause' },
      { id: 'help', glyph: '?' },
      { id: 'title', glyph: '⌂' },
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
      b.innerHTML = (it.icon ? img(it.icon) : `<span class="glyph">${it.glyph}</span>`) + (it.badge ? `<span class="badge">${it.badge}</span>` : '');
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
    const info = $('#ringInfo'), act = $('#ringAction'); this.ringActionFn = null; act.style.display = 'none';
    let name = '', desc = '', extra = '';
    if (!it) { name = 'Empty'; desc = cat === 'Pouch' ? 'Gather medicine plants and what the hunt gives.' : ''; }
    else if (cat === 'Alchemy') {
      const f = FORMULAS[it.id], st = s.formulas[it.id];
      name = `${f.name} <small>Lv${st.lvl}</small>`; desc = f.desc; extra = costHtml(f.cost, s.inv);
      act.style.display = ''; act.textContent = 'Cast';
      this.ringActionFn = () => { s.quick = it.id; this.closeRing(); g.castFormula(it.id); };
    } else if (cat === 'Weapons') {
      const w = WEAPONS[it.id], im = s.imbues[it.id] || w.innate;
      name = w.name; desc = `${w.desc}<br><span class="dim">${w.ranged ? 'BOW • uses Quills' : w.type.toUpperCase()} • Power ${w.dmg}${w.ranged ? '' : ` • Reach ${w.range}`}${im ? ` • ${ELEMENTS[im].name}` : ''}</span>`;
      if (s.equipped !== it.id) { act.style.display = ''; act.textContent = 'Equip'; this.ringActionFn = () => { s.equipped = it.id; g.sound.sfx('craft'); this.toast(`Equipped ${w.name}`, 'w_' + it.id); this.buildRing(); }; }
    } else if (cat === 'Powers') {
      const p = POWERS.find((q) => q.id === it.id), has = s.powers.includes(it.id);
      name = has ? p.name : '???';
      desc = has ? `${p.desc}<br><span class="dim">Gift of ${p.from} • ${p.sp} Spirit</span>` : `<span class="dim">Face ${p.from}.</span><br>${p.desc}`;
      if (has && s.power !== it.id) { act.style.display = ''; act.textContent = 'Ready ⚡'; this.ringActionFn = () => { g.selectPower(it.id); this.toast(`${p.name} readied on ⚡`, p.id); this.buildRing(); }; }
    } else if (cat === 'Pouch') {
      const I = ITEMS[it.id]; name = I.name; desc = I.desc + `<br><span class="dim">${I.kind === 'part' ? 'Gift of the hunt — carve it at Flint’s.' : I.kind === 'ammo' ? 'Arrows for the bow.' : 'Medicine ingredient.'}</span>`;
    } else {
      const map = {
        music: ['Music', 'Toggle the score.', () => { g.setSetting('music', !g.settings.music); this.buildRing(); }],
        sfx: ['Sound', 'Toggle sound effects.', () => { g.setSetting('sfx', !g.settings.sfx); this.buildRing(); }],
        quality: ['Graphics', 'High: full shadows, depth of field and bloom. Low: best battery life.', () => { const o = ['high', 'med', 'low']; g.setSetting('quality', o[(o.indexOf(g.settings.quality) + 1) % 3]); this.buildRing(); }],
        ringLive: ['Ring menu: pause or live', 'Pause: the world freezes while this ring is open (classic Mana/Evermore). Live: the world keeps moving \u2014 riskier, faster.', () => { g.setSetting('ringLive', !g.settings.ringLive); this.buildRing(); }],
        help: ['How to play', 'Left thumb: move. Strike/Shoot: attack (let the gauge fill for full power; hold to charge). Dash: dodge through foes \u2014 dodge at the last instant for a PERFECT dodge, and press Strike right after a dash for a Dash Strike. Flask: cast your quick formula. ⚡: your readied beast power (uses Spirit). Tap anything nearby to use it. Open this ring with ◈ or a two-finger drag. Spin it with ◀ ▶ or a swipe, change rings with ▲ ▼, tap outside to close.', null],
        title: ['Title screen', 'Return to the title. Progress is kept from your last rest.', () => { this.closeRing(); g.toTitle(); }],
      };
      const m = map[it.id]; name = m[0]; desc = m[1]; if (m[2]) { act.style.display = ''; act.textContent = it.id === 'title' ? 'Return' : 'Change'; this.ringActionFn = m[2]; }
    }
    $('#ringName').innerHTML = name;
    info.querySelector('.desc').innerHTML = desc; info.querySelector('.cost').innerHTML = extra;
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
        row.innerHTML = `<div class="ic">${img(Object.keys(t.get)[0])}</div><div class="mid"><div class="costs">${costHtml(t.give, s.inv)}</div><div class="ds">\u2192 ${gets}</div></div>`;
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
  endCard(stats) {
    this.cinematic = true;
    const c = $('#endcard'), t = Math.floor(stats.time);
    c.querySelector('.stats').innerHTML = `Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} • Foes felled ${stats.kills} • Formulas cast ${stats.casts} • Weapons carved ${stats.crafted} • Powers ${this.g.state.powers.length}/4`;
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
      ctx.fillStyle = '#c33a2a'; ctx.fillRect(x - w / 2, y, (w * e.hp) / e.maxHp, h);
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
