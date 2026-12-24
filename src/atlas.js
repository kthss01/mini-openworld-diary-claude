import { feelOf } from './drive.js';
import { CAR_KINDS } from './car.js';

// 지도의 표시와 M으로 여는 큰 지도. 큰 지도에서는 고른 곳으로 바로 이동한다.
const INK = '#4a4152', PAPER = '#fffaf0', FONT = 'Gaegu, "Malgun Gothic", sans-serif';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; };
const shapeOf = (kind) => (kind === 5 ? 'bus' : kind === 4 ? 'scooter' : kind === 6 || kind === 7 ? 'bike' : 'car');

/** 탈것 표시. 자동차, 버스, 스쿠터, 자전거의 그림이 서로 다르다. n: 한자리에 모인 수 */
export function vehicle(g, x, y, r, kind, n = 1) {
  const c = feelOf(kind).color, shape = shapeOf(kind), w = r * 0.62;
  const wheel = (a, b, q, open) => { g.beginPath(); g.arc(a * w, b * w, q * w, 0, 7); if (open) g.stroke(); else g.fill(); };
  const line = (...p) => { g.beginPath(); p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a * w, b * w)); g.stroke(); };
  g.save(); g.translate(x, y); g.lineJoin = g.lineCap = 'round';
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = PAPER; g.fill(); g.lineWidth = r * 0.2; g.strokeStyle = c; g.stroke();
  g.strokeStyle = g.fillStyle = INK; g.lineWidth = r * 0.12;
  if (shape === 'bike') {
    wheel(-0.62, 0.3, 0.42, true); wheel(0.62, 0.3, 0.42, true);
    g.strokeStyle = c; g.lineWidth = r * 0.16; line([-0.62, 0.3], [-0.28, -0.35], [0.36, -0.35], [0, 0.3], [-0.62, 0.3]); line([0.62, 0.3], [0.32, -0.62], [0.58, -0.7]); g.strokeStyle = INK; line([-0.48, -0.5], [-0.12, -0.5]);
  } else if (shape === 'scooter') {
    g.strokeStyle = c; g.lineWidth = r * 0.24; line([-0.75, 0.05], [-0.1, 0.05], [0.05, 0.38], [0.4, 0.38], [0.62, -0.5]); g.lineWidth = r * 0.13; g.strokeStyle = INK; line([0.38, -0.72], [0.72, -0.6]); line([-0.8, -0.2], [-0.2, -0.2]); wheel(-0.6, 0.5, 0.27); wheel(0.66, 0.5, 0.27);
  } else {
    g.fillStyle = c; g.beginPath();
    if (shape === 'bus') g.roundRect(-w, -w * 0.72, w * 2, w * 1.2, w * 0.2); else { g.moveTo(-w, w * 0.4); [[-1, -0.1], [-0.62, -0.18], [-0.36, -0.7], [0.4, -0.7], [0.64, -0.18], [1, -0.05], [1, 0.4]].forEach(([a, b]) => g.lineTo(a * w, b * w)); g.closePath(); }
    g.fill(); g.fillStyle = PAPER;
    if (shape === 'bus') for (const a of [-0.78, -0.24, 0.3]) g.fillRect(a * w, -w * 0.48, w * 0.42, w * 0.38); else g.fillRect(-w * 0.26, -w * 0.52, w * 0.56, w * 0.32);
    g.fillStyle = INK; wheel(-0.52, 0.46, 0.26); wheel(0.52, 0.46, 0.26);
  }
  if (n > 1) { g.beginPath(); g.arc(r * 0.82, -r * 0.78, r * 0.52, 0, 7); g.fillStyle = INK; g.fill(); g.fillStyle = PAPER; g.font = `700 ${r * 0.88}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, r * 0.82, -r * 0.74); }
  g.restore();
}
/** 게임방 표시. small: 한 가지 게임으로 가는 문 */
export function gamepad(g, x, y, w) {
  g.beginPath(); g.roundRect(x - w, y - w * 0.62, w * 2, w * 1.24, w * 0.6);
  g.fillStyle = '#7cc2ac'; g.fill(); g.lineWidth = w * 0.2; g.strokeStyle = INK; g.stroke();
  g.fillStyle = INK; g.fillRect(x - w * 0.75, y - w * 0.09, w * 0.56, w * 0.18); g.fillRect(x - w * 0.56, y - w * 0.28, w * 0.18, w * 0.56);
  g.fillStyle = '#d65f4c'; g.beginPath(); g.arc(x + w * 0.5, y, w * 0.2, 0, 7); g.fill();
}
/** 나란히 선 탈것들을 한 무리로 묶는다 → [{ x, z, kind(가장 많은 것), list }] */
export function racks(list) {
  const left = [...list], out = [];
  while (left.length) {
    const rack = [left.pop()];
    for (let i = 0; i < rack.length; i++) for (let j = left.length - 1; j >= 0; j--) if (Math.hypot(left[j].x - rack[i].x, left[j].z - rack[i].z) < 4.6) rack.push(...left.splice(j, 1));
    const shapes = Map.groupBy ? [...Map.groupBy(rack, (c) => shapeOf(c.kind)).values()] : [rack], most = shapes.sort((a, b) => b.length - a.length)[0];
    out.push({ x: rack.reduce((s, c) => s + c.x, 0) / rack.length, z: rack.reduce((s, c) => s + c.z, 0) / rack.length, kind: most[0].kind, list: rack });
  }
  return out;
}

const TABS = [['all', '전체'], ['ride', '탈것'], ['game', '게임'], ['door', '건물'], ['food', '음식'], ['place', '장소'], ['friend', '친구']];
const GO = { ride: '옆으로 이동', game: '앞으로 이동', door: '문 앞으로 이동', food: '앞으로 이동', place: '여기로 이동', friend: '곁으로 이동', spot: '여기로 이동' };

export class Atlas {
  /**
   * image: 배경 지도, size: 세상의 한 변(m), state, input, sound
   * pins(): 고를 수 있는 곳들 [{ tab, name, sub, x, z, kind, n, color, far, go(), enter() }], extra(g, X, Y): 관찰 거리처럼 보여 주기만 하는 것
   * go(x, z): 빈 곳을 골랐을 때의 이동
   */
  constructor({ image, size, state, input, sound, pins, extra, go }) {
    Object.assign(this, { image, size, state, input, sound, pins, extra, go, tab: 'all', pick: null, zoom: 1, cx: 0, cz: 0 });
    this.#build();
  }
  get isOpen() { return this.box.open; }

  #build() {
    const d = (this.box = el('dialog')), sheet = el('div', 'sheet'), left = el('section', 'atlas-map'), right = el('section', 'atlas-side'), cv = (this.cv = el('canvas')), head = el('header'), h2 = el('h2', '', '지도');
    d.id = 'atlas'; h2.id = 'atlas-title'; d.setAttribute('aria-labelledby', h2.id);
    cv.width = cv.height = 1280; this.g = cv.getContext('2d');
    const zoom = el('div', 'atlas-zoom'), bigger = button('', '+', () => this.#zoom(1.6)), smaller = button('', '−', () => this.#zoom(1 / 1.6));
    bigger.setAttribute('aria-label', '크게'); smaller.setAttribute('aria-label', '작게');
    zoom.append(bigger, smaller); left.append(cv, zoom);
    head.append(h2, button('food-close', '닫기', () => d.close()));
    this.tabs = el('div', 'atlas-tabs'); this.tabs.setAttribute('role', 'group');
    for (const [id, name] of TABS) { const b = button('', name, () => { this.tab = id; this.pick = null; this.#paint(true); }); b.dataset.tab = id; this.tabs.append(b); }
    this.list = el('div', 'atlas-list'); this.card = el('div', 'atlas-card');
    right.append(head, this.tabs, this.list, this.card); sheet.append(left, right); d.append(sheet);
    d.addEventListener('close', () => { this.state.paused = false; this.input.reset(); });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) { e.preventDefault(); d.close(); } });
    // 끌면 움직이고, 누르면 고르고, 휠로 크게 본다
    const at = (e) => { const r = cv.getBoundingClientRect(), k = cv.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
    let from = null, moved = 0;
    cv.addEventListener('pointerdown', (e) => { from = at(e); moved = 0; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      const p = at(e);
      if (!from) { cv.style.cursor = this.#hit(...p) ? 'pointer' : 'crosshair'; return; }
      const dx = p[0] - from[0], dy = p[1] - from[1]; moved += Math.hypot(dx, dy);
      if (moved < 10) return;
      this.cx -= dx / this.k; this.cz -= dy / this.k; from = p; this.#keep(); this.draw();
    });
    cv.addEventListener('pointercancel', () => { from = null; });
    cv.addEventListener('pointerup', (e) => {
      if (!from) return;
      from = null;
      if (moved >= 10) return;
      const p = at(e), pin = this.#hit(...p);
      if (pin) this.#choose(pin); else { const x = this.cx + (p[0] - cv.width / 2) / this.k, z = this.cz + (p[1] - cv.height / 2) / this.k; this.#choose({ tab: 'spot', name: '지도에서 고른 자리', sub: '이 근처의 설 수 있는 곳에 내려요', x, z, go: () => this.go(x, z) }); }
    });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.#zoom(e.deltaY < 0 ? 1.25 : 0.8, at(e)); }, { passive: false });
    document.body.append(d);
  }
  get k() { return (this.cv.width / this.size) * this.zoom; }
  #keep() { const m = (this.size / 2) * (1 - 1 / this.zoom); this.cx = Math.max(-m, Math.min(m, this.cx)); this.cz = Math.max(-m, Math.min(m, this.cz)); }
  /** p의 자리를 그대로 두고 크기를 바꾼다 */
  #zoom(by, p = [this.cv.width / 2, this.cv.height / 2]) {
    const ox = p[0] - this.cv.width / 2, oy = p[1] - this.cv.height / 2, x = this.cx + ox / this.k, z = this.cz + oy / this.k;
    this.zoom = Math.max(1, Math.min(5, this.zoom * by));
    this.cx = x - ox / this.k; this.cz = z - oy / this.k; this.#keep(); this.draw();
  }

  open(tab = this.tab) {
    this.tab = tab; this.pick = null; this.zoom = 1; this.cx = this.cz = 0;
    this.all = this.pins(); const p = this.state.pos;
    for (const q of this.all) q.far = Math.hypot(q.x - p.x, q.z - p.z);
    this.all.sort((a, b) => a.far - b.far);
    this.input.reset(); this.state.paused = true; this.sound.page();
    this.#paint(true);
    if (!this.box.open) this.box.showModal();
    this.box.querySelector('.atlas-side header button').blur();
  }
  get shown() { return this.tab === 'all' ? this.all : this.all.filter((q) => q.tab === this.tab); }
  #hit(px, py) {
    let best = null, bd = 30;
    for (const q of this.shown) { const d = Math.hypot((q.x - this.cx) * this.k + this.cv.width / 2 - px, (q.z - this.cz) * this.k + this.cv.height / 2 - py) + (q.tab === 'food' ? 9 : q.tab === 'place' ? 12 : 0); if (d < bd) { best = q; bd = d; } }
    return best;
  }
  #choose(pin) {
    this.pick = pin;
    const X = (pin.x - this.cx) * this.k, Y = (pin.z - this.cz) * this.k, m = this.cv.width / 2 - 60;
    if (Math.abs(X) > m || Math.abs(Y) > m) { this.cx = pin.x; this.cz = pin.z; this.#keep(); }
    this.#paint();
  }
  #leave(run) { this.box.close(); this.state.paused = false; this.input.reset(); run(); }

  #paint(top = false) {
    for (const b of this.tabs.children) b.setAttribute('aria-pressed', b.dataset.tab === this.tab);
    const list = this.tab === 'all' ? this.all.filter((q) => q.tab !== 'food') : this.shown;
    this.list.replaceChildren(...list.map((q) => {
      const b = button('', null, () => this.#choose(q)), cv = el('canvas'), t = el('span'), s = 56;
      cv.width = cv.height = s; this.#icon(cv.getContext('2d'), q, s / 2, s / 2, 1.1);
      t.append(el('strong', '', q.name), ...(q.sub ? [el('small', '', q.sub)] : []));
      b.append(cv, t, el('em', '', this.#meters(q.far))); b.setAttribute('aria-pressed', q === this.pick);
      return b;
    }));
    if (!list.length) this.list.append(el('p', '', { friend: '지금 함께 걷는 친구가 없어요.', ride: '이 배경에는 탈것이 없어요. 도시와 신설동에 있어요.' }[this.tab] ?? '표시할 곳이 없어요.'));
    if (top) this.list.scrollTop = 0; else this.list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
    const q = this.pick;
    if (q) {
      const b = button('main', GO[q.tab], () => this.#leave(q.go));
      this.card.replaceChildren(el('strong', '', q.name), ...(q.sub ? [el('p', '', q.sub)] : []), b, ...(q.enter ? [button('', '바로 들어가기', () => this.#leave(q.enter))] : []));
      b.focus({ preventScroll: true });
    } else this.card.replaceChildren(el('p', '', '지도나 목록에서 가고 싶은 곳을 고르세요.'));
    this.draw();
  }
  #meters(m) { return `${Math.max(1, Math.round(m))}m`; }
  #icon(g, q, x, y, s = 1) {
    if (q.tab === 'ride') vehicle(g, x, y, 19 * s, q.kind, q.n);
    else if (q.tab === 'game') gamepad(g, x, y, (q.small ? 17 : 23) * s);
    else {
      const small = q.tab === 'food';
      g.beginPath(); g.arc(x, y, (small ? 7 : q.tab === 'place' ? 9 : 13) * s, 0, 7);
      g.fillStyle = q.color ?? { food: '#f2993f', place: '#e0705d', door: '#9a78c4' }[q.tab]; g.fill(); g.lineWidth = (small ? 2.5 : 4) * s; g.strokeStyle = PAPER; g.stroke();
      if (q.tab === 'door') { g.fillStyle = PAPER; g.beginPath(); g.roundRect(x - 4.5 * s, y - 6.5 * s, 9 * s, 13 * s, [4.5 * s, 4.5 * s, 0, 0]); g.fill(); }
    }
  }
  draw() {
    const { g, cv, k } = this, X = (x) => (x - this.cx) * k + cv.width / 2, Y = (z) => (z - this.cz) * k + cv.height / 2, half = this.size / 2;
    g.fillStyle = '#7fb9c9'; g.fillRect(0, 0, cv.width, cv.height);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(this.image, X(-half), Y(-half), this.size * k, this.size * k);
    if (this.tab === 'all') this.extra(g, X, Y);
    const order = ['food', 'place', 'door', 'game', 'ride', 'friend'], list = [...this.shown].sort((a, b) => order.indexOf(a.tab) - order.indexOf(b.tab));
    const label = (q, dy, size) => { g.font = `700 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = 'rgba(255,250,240,.94)'; g.fillStyle = INK; const w = g.measureText(q.name).width / 2 + 8, x = Math.max(w, Math.min(cv.width - w, X(q.x))); g.strokeText(q.name, x, Y(q.z) + dy); g.fillText(q.name, x, Y(q.z) + dy); };
    // 장소 이름은 탈것과 게임방 표시의 밑에, 서로 겹치면 먼저 온 것만
    const front = (q) => q.tab === 'ride' || q.tab === 'game' || q.tab === 'friend', taken = [];
    for (const q of list) if (!front(q)) this.#icon(g, q, X(q.x), Y(q.z));
    if (this.tab === 'all' || this.tab === 'place') for (const q of this.all) if (q.tab === 'place') { const x = X(q.x), y = Y(q.z); if (taken.some(([a, b]) => Math.abs(a - x) < 170 && Math.abs(b - y) < 30)) continue; taken.push([x, y]); label(q, 34, 30); }
    for (const q of list) if (front(q)) this.#icon(g, q, X(q.x), Y(q.z));
    if (this.tab === 'door' || (this.tab === 'food' && this.zoom > 2.4)) for (const q of list) label(q, 36, 25);
    const me = this.state.pos;
    g.save(); g.translate(X(me.x), Y(me.z)); g.rotate(Math.PI - this.state.yaw); g.beginPath(); g.moveTo(0, -30); g.lineTo(20, 21); g.lineTo(0, 11); g.lineTo(-20, 21); g.closePath(); g.fillStyle = '#3f6fb5'; g.fill(); g.lineWidth = 6; g.strokeStyle = PAPER; g.stroke(); g.restore();
    const q = this.pick;
    if (q) { g.beginPath(); g.arc(X(q.x), Y(q.z), 34, 0, 7); g.lineWidth = 12; g.strokeStyle = PAPER; g.stroke(); g.lineWidth = 6; g.strokeStyle = '#d65f4c'; g.stroke(); if (q.tab !== 'spot') label(q, -46, 32); }
  }
}
/** 탈것 무리의 이름: 「자전거 2, 동네 스쿠터 1」. 종류가 많으면 「자동차 4, 버스 1」처럼 묶는다 */
export function rackName(list) {
  if (list.length === 1) return CAR_KINDS[list[0].kind];
  const many = new Set(list.map((c) => c.kind)).size > 3, n = new Map();
  for (const c of list) { const k = many ? { car: '자동차', bus: '마을버스', scooter: '스쿠터', bike: '자전거' }[shapeOf(c.kind)] : CAR_KINDS[c.kind]; n.set(k, (n.get(k) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${c}`).join(', ');
}
