// DOM UI: HUD, toasts, dialog, Mana-style ring menu, Bone-Forge, overlay numbers, banners.
import { icons } from './art.js';
import { ITEMS, FORMULAS, WEAPONS, RECIPES, IMBUES, POWERS, ELEMENTS } from './data.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const img = (name, cls = 'px') => `<img class="${cls}" src="${icons[name] || ''}" alt="">`;
const costHtml = (cost, inv) => Object.entries(cost).map(([k, n]) => `<span class="chip ${(inv[k] || 0) >= n ? '' : 'lack'}">${img(k)}${inv[k] || 0}/${n}</span>`).join('');

export class UI {
  constructor(g) {
    this.g = g;
    this.ov = $('#overlay'); this.ctx = this.ov.getContext('2d');
    this.partyEl = $('#party'); this.toastsEl = $('#toasts');
    this.dialogEl = $('#dialog'); this.ringEl = $('#ring'); this.forgeEl = $('#forge');
    this.dialogEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.advance(); });
    $('#ringClose').onclick = () => this.closeRing();
    $('#ringPrev').onclick = () => { this.ringCat = (this.ringCat + this.cats.length - 1) % this.cats.length; this.sel = null; this.buildRing(); g.sound.sfx('ui'); };
    $('#ringNext').onclick = () => { this.ringCat = (this.ringCat + 1) % this.cats.length; this.sel = null; this.buildRing(); g.sound.sfx('ui'); };
    $('#ringAction').onclick = () => this.ringActionFn?.();
    this.forgeEl.querySelector('.close').onclick = () => this.closeForge();
    this.forgeEl.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { this.forgeTab = b.dataset.tab; this.buildForge(); g.sound.sfx('ui'); }));
    this.cats = ['Alchemy', 'Arsenal', 'Powers', 'Satchel', 'Options'];
    this.ringCat = 0; this.forgeTab = 'craft';
    this.queue = []; this.lines = null;
    this.bossEl = $('#boss'); this.bannerEl = $('#banner');
    window.addEventListener('resize', () => this.resize()); this.resize();
  }
  resize() { const d = Math.min(window.devicePixelRatio || 1, 2); this.ov.width = innerWidth * d; this.ov.height = innerHeight * d; this.dpr = d; }
  get modal() { return !!(this.lines || this.ringOpen || this.forgeOpen || this.cinematic); }

  // ------------------------------------------------------------ HUD
  buildParty() {
    this.partyEl.innerHTML = '';
    for (const m of this.g.party) {
      const c = el('div', 'card');
      c.innerHTML = `<div class="portrait">${img('portrait_' + m.sprite)}</div><div class="info"><div class="nm">${m.name}${m === this.g.hero ? ` <b class="lv">Lv${this.g.state.level}</b>` : ''}</div><div class="bar hp"><i></i></div>${m === this.g.hero ? '<div class="bar gauge"><i></i></div><div class="bar xp"><i></i></div>' : ''}<div class="hpn"></div></div>`;
      m.card = c; this.partyEl.appendChild(c);
    }
  }
  updateHud() {
    const g = this.g;
    for (const m of g.party) {
      if (!m.card) continue;
      m.card.querySelector('.hp i').style.width = (100 * Math.max(0, m.hp)) / m.maxHp + '%';
      m.card.querySelector('.hpn').textContent = `${Math.max(0, Math.ceil(m.hp))}/${m.maxHp}`;
      m.card.classList.toggle('down', m.state === 'down' || m.hp <= 0);
      m.card.classList.toggle('low', m.hp / m.maxHp < 0.3);
      if (m === g.hero) {
        const gi = m.card.querySelector('.gauge i'); gi.style.width = m.gauge * 100 + '%'; gi.parentElement.classList.toggle('full', m.gauge >= 1);
        m.card.querySelector('.xp i').style.width = (100 * g.state.xp) / g.nextXp() + '%';
        m.card.querySelector('.lv').textContent = 'Lv' + g.state.level;
      }
    }
    // quick cast button
    const q = g.state.quick, f = FORMULAS[q];
    const qi = $('#quickIcon'); if (qi.dataset.k !== q) { qi.src = icons[q]; qi.dataset.k = q; }
    const n = f ? Math.min(...Object.entries(f.cost).map(([k, c]) => Math.floor((g.state.inv[k] || 0) / c))) : 0;
    $('#quickCount').textContent = n; $('#btnC').classList.toggle('empty', n <= 0);
    $('#btnP').classList.toggle('hidden', !g.state.powers.includes('fangRush'));
    $('#btnP').classList.toggle('cool', g.hero.powerCd > 0);
    const near = g.nearInteract && !g.enemyNear(g.hero, 2.2);
    const lbl = $('#btnA span'); const want = near ? (g.nearInteract.type === 'npc' ? 'Talk' : g.nearInteract.type === 'campfire' ? 'Rest' : 'Use') : 'Strike';
    if (lbl.textContent !== want) lbl.textContent = want;
    $('#btnA').classList.toggle('talk', !!near);
    if (g.boss && g.bossActive) $('#boss i').style.width = (100 * Math.max(0, g.boss.hp)) / g.boss.maxHp + '%';
  }
  toast(text, icon) {
    const t = el('div', 'toast', `${icon ? img(icon) : ''}<span>${text}</span>`);
    this.toastsEl.appendChild(t);
    while (this.toastsEl.children.length > 4) this.toastsEl.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3200);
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
  showLine() {
    const l = this.lines[this.li];
    this.dialogEl.querySelector('.who').innerHTML = l.who ? (l.icon ? img(l.icon) : '') + l.who : '';
    this.dialogEl.querySelector('.who').style.display = l.who ? '' : 'none';
    this.full = l.text; this.shown = 0; this.typeT = 0;
    this.dialogEl.querySelector('.text').textContent = '';
  }
  advance() {
    if (!this.lines) return;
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
    if (this.lines && (inp.btn.attack.pressed || inp.btn.confirm.pressed)) { this.advance(); inp.btn.attack.pressed = inp.btn.confirm.pressed = false; }
    else if (this.ringOpen && inp.btn.back.pressed) this.closeRing();
    else if (this.forgeOpen && inp.btn.back.pressed) this.closeForge();
  }

  // ------------------------------------------------------------ RING MENU
  openRing() { if (this.modal) return; this.ringOpen = true; this.sel = null; this.ringEl.classList.remove('hidden'); this.buildRing(); this.g.sound.sfx('ui'); }
  closeRing() { this.ringOpen = false; this.ringEl.classList.add('hidden'); this.g.sound.sfx('ui'); }
  ringItems() {
    const g = this.g, s = g.state, cat = this.cats[this.ringCat];
    if (cat === 'Alchemy') return Object.keys(s.formulas).map((id) => ({ id, icon: id, badge: 'Lv' + s.formulas[id].lvl, active: s.quick === id }));
    if (cat === 'Arsenal') return s.weapons.map((id) => ({ id, icon: 'w_' + id, badge: s.imbues[id] || WEAPONS[id].innate ? img('el_' + (s.imbues[id] || WEAPONS[id].innate), 'px badgeimg') : '', active: s.equipped === id }));
    if (cat === 'Powers') return POWERS.map((p) => ({ id: p.id, icon: s.powers.includes(p.id) ? p.id : 'locked', locked: !s.powers.includes(p.id) }));
    if (cat === 'Satchel') return Object.entries(s.inv).filter(([, n]) => n > 0).map(([id, n]) => ({ id, icon: id, badge: '×' + n }));
    return [
      { id: 'music', glyph: '♫', badge: g.settings.music ? 'on' : 'off' },
      { id: 'sfx', glyph: '♪', badge: g.settings.sfx ? 'on' : 'off' },
      { id: 'quality', glyph: '◐', badge: g.settings.quality },
      { id: 'help', glyph: '?' },
      { id: 'title', glyph: '⌂' },
    ];
  }
  buildRing() {
    const g = this.g, s = g.state, items = this.ringItems(), cat = this.cats[this.ringCat];
    $('#ringTitle').textContent = cat;
    const box = $('#ringItems'); box.innerHTML = '';
    const R = Math.min(innerWidth, innerHeight) * 0.33;
    items.forEach((it, i) => {
      const a = -Math.PI / 2 + (i / Math.max(1, items.length)) * Math.PI * 2;
      const b = el('button', 'ritem' + (it.active ? ' active' : '') + (it.locked ? ' locked' : '') + (this.sel === it.id ? ' sel' : ''));
      b.style.left = `calc(50% + ${Math.cos(a) * R}px)`; b.style.top = `calc(50% + ${Math.sin(a) * R}px)`;
      b.innerHTML = (it.icon ? img(it.icon) : `<span class="glyph">${it.glyph}</span>`) + (it.badge ? `<span class="badge">${it.badge}</span>` : '');
      b.onclick = (e) => { e.stopPropagation(); if (this.sel === it.id && this.ringActionFn) { this.ringActionFn(); return; } this.sel = it.id; g.sound.sfx('ui'); this.buildRing(); };
      box.appendChild(b);
    });
    // info panel
    const info = $('#ringInfo'), act = $('#ringAction'); this.ringActionFn = null; act.style.display = 'none';
    const id = this.sel ?? items[0]?.id; if (this.sel == null && items[0]) this.sel = id;
    let name = '', desc = '', extra = '';
    if (!items.length) { name = 'Empty'; desc = cat === 'Satchel' ? 'Gather ingredients and monster parts.' : ''; }
    else if (cat === 'Alchemy') {
      const f = FORMULAS[id], st = s.formulas[id];
      name = `${f.name} <small>Lv${st.lvl}</small>`; desc = f.desc; extra = costHtml(f.cost, s.inv);
      act.style.display = ''; act.textContent = 'Cast • Set Quick';
      this.ringActionFn = () => { s.quick = id; this.closeRing(); g.castFormula(id); };
    } else if (cat === 'Arsenal') {
      const w = WEAPONS[id], im = s.imbues[id] || w.innate;
      name = w.name; desc = `${w.desc}<br><span class="dim">${w.type.toUpperCase()} • Power ${w.dmg} • Reach ${w.range}${im ? ` • ${ELEMENTS[im].name}` : ''}</span>`;
      if (s.equipped !== id) { act.style.display = ''; act.textContent = 'Equip'; this.ringActionFn = () => { s.equipped = id; g.sound.sfx('craft'); this.toast(`Equipped ${w.name}`, 'w_' + id); this.buildRing(); }; }
    } else if (cat === 'Powers') {
      const p = POWERS.find((q) => q.id === id), has = s.powers.includes(id);
      name = has ? p.name : '???'; desc = has ? p.desc + '<br><span class="dim">Taken from ' + p.from + '. Tap ⚡ to use.</span>' : `<span class="dim">Defeat ${p.from}.</span><br>${p.desc}`;
    } else if (cat === 'Satchel') {
      const it = ITEMS[id]; name = it.name; desc = it.desc + `<br><span class="dim">${it.kind === 'part' ? 'Monster part — forge it at Hesk’s.' : 'Alchemy ingredient.'}</span>`;
    } else {
      const map = {
        music: ['Music', 'Toggle the score.', () => { g.setSetting('music', !g.settings.music); this.buildRing(); }],
        sfx: ['Sound', 'Toggle sound effects.', () => { g.setSetting('sfx', !g.settings.sfx); this.buildRing(); }],
        quality: ['Graphics', 'High: full shadows, depth of field and bloom. Low: best battery life.', () => { const o = ['high', 'med', 'low']; g.setSetting('quality', o[(o.indexOf(g.settings.quality) + 1) % 3]); this.buildRing(); }],
        help: ['How to play', 'Left thumb: move. Strike: attack (wait for the gauge to fill for full power; hold to charge a spin). Dash: dodge. Flask: cast your quick formula. Ring: change formulas, weapons and more. Rest at campfires to heal and save.', null],
        title: ['Title screen', 'Return to the title. Progress is kept from your last rest.', () => { this.closeRing(); g.toTitle(); }],
      };
      const m = map[id]; name = m[0]; desc = m[1]; if (m[2]) { act.style.display = ''; act.textContent = id === 'title' ? 'Return' : 'Change'; this.ringActionFn = m[2]; }
    }
    info.querySelector('.name').innerHTML = name; info.querySelector('.desc').innerHTML = desc; info.querySelector('.cost').innerHTML = extra;
  }

  // ------------------------------------------------------------ FORGE
  openForge() { this.forgeOpen = true; this.forgeEl.classList.remove('hidden'); this.buildForge(); }
  closeForge() { this.forgeOpen = false; this.forgeEl.classList.add('hidden'); this.g.sound.sfx('ui'); }
  buildForge() {
    const g = this.g, s = g.state, body = this.forgeEl.querySelector('.body');
    this.forgeEl.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.forgeTab));
    body.innerHTML = '';
    if (this.forgeTab === 'craft') {
      for (const r of RECIPES) {
        const w = WEAPONS[r.id], owned = s.weapons.includes(r.id), can = g.has(r.cost);
        const row = el('div', 'row' + (owned ? ' owned' : ''));
        row.innerHTML = `<div class="ic">${img('w_' + r.id)}</div><div class="mid"><div class="nm">${w.name} <small>${w.type}</small></div><div class="ds">${w.desc}</div><div class="costs">${costHtml(r.cost, s.inv)}</div></div>`;
        const b = el('button', 'act', owned ? 'Owned' : 'Forge'); b.disabled = owned || !can;
        b.onclick = () => { g.craft(r); this.buildForge(); };
        row.appendChild(b); body.appendChild(row);
      }
      body.appendChild(el('p', 'hint', 'Parts drop from fallen foes: Bone from the dead, Fang & Hide from beasts.'));
    } else {
      body.appendChild(el('p', 'hint', 'Sear an element into a weapon. Hits deal that element — crushing foes weak to it. Replaces any previous imbue.'));
      for (const id of s.weapons) {
        const w = WEAPONS[id], cur = s.imbues[id] || w.innate || 'none';
        const row = el('div', 'row');
        row.innerHTML = `<div class="ic">${img('w_' + id)}</div><div class="mid"><div class="nm">${w.name} <small>${img('el_' + cur)} ${ELEMENTS[cur].name}</small></div><div class="elems"></div></div>`;
        const box = row.querySelector('.elems');
        for (const [e, def] of Object.entries(IMBUES)) {
          const b = el('button', 'elbtn' + (cur === e ? ' on' : ''), `${img('el_' + e)}<span>${costHtml(def.cost, s.inv)}</span>`);
          b.disabled = cur === e || !g.has(def.cost) || w.innate;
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
    const c = $('#powerget'); c.innerHTML = `<div class="flash"></div><div class="box"><div class="lbl">Power Taken</div>${img(p.id, 'px big')}<div class="nm">${p.name}</div><div class="ds">${p.desc}</div><div class="tap">tap to continue</div></div>`;
    c.classList.remove('hidden');
    const go = () => { c.classList.add('hidden'); c.onpointerdown = null; this.cinematic = false; done?.(); };
    setTimeout(() => { c.onpointerdown = (e) => { e.stopPropagation(); go(); }; }, 900);
  }
  endCard(stats) {
    this.cinematic = true;
    const c = $('#endcard'), t = Math.floor(stats.time);
    c.querySelector('.stats').innerHTML = `Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} • Foes felled ${stats.kills} • Formulas cast ${stats.casts} • Weapons forged ${stats.crafted}`;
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
    // enemy hp bars
    for (const e of g.enemies) {
      if (e.dead || e.hpShow <= 0 || e.def.boss) continue;
      const [x, y] = P(e.x, e.y + e.lift + (e.def.h / 13) * e.scale + 0.15, e.z);
      const w = 34 * d, h = 4 * d;
      ctx.fillStyle = 'rgba(10,6,14,.8)'; ctx.fillRect(x - w / 2 - d, y - d, w + 2 * d, h + 2 * d);
      ctx.fillStyle = '#c33a2a'; ctx.fillRect(x - w / 2, y, (w * e.hp) / e.maxHp, h);
    }
    // gauge text over hero (Mana style)
    const hero = g.hero;
    if (hero.gauge < 1 && !g.ui.modal) {
      const [x, y] = P(hero.x, hero.y + 2.45, hero.z);
      this.text(`${Math.floor(hero.gauge * 100)}%`, x, y, 13 * d, '#e8e0c8', 0.85);
    }
    // interact bubble
    const it = g.nearInteract;
    if (it && !g.ui.modal) {
      const [x, y] = P(it.x, (it.y ?? 0) + (it.type === 'npc' ? 2.7 : 1.5), it.z);
      const b = Math.sin(g.time * 6) * 3 * d;
      ctx.fillStyle = '#f4ecd8'; ctx.strokeStyle = '#2a1e2e'; ctx.lineWidth = 3 * d;
      ctx.beginPath(); ctx.arc(x, y + b, 11 * d, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2a1e2e'; ctx.font = `bold ${14 * d}px Georgia, serif`; ctx.textBaseline = 'middle';
      ctx.fillText(it.type === 'npc' ? '…' : '!', x, y + b + d); ctx.textBaseline = 'alphabetic';
    }
    // floaters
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
