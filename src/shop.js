import * as THREE from 'three';
import { Hero } from './hero.js';
import { SLOTS, readWear, wornAt, withItem } from './wear.js';

// 용돈, 옷가게와 잡화점, 옷장. 물건의 종류와 값은 wear.js, 화면 모양은 css/shop.css에 있다.
const START = 30000, MOST = 9999999;
const COINS = 26, COIN = 500, NEAR = 1.3; // 길에 떨어진 동전
export const won = (n) => `${n.toLocaleString('ko-KR')}원`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; };
/** 칸마다 물건이 잘 보이는 사진 자리: [바라보는 높이, 거리, 도는 각도] */
const FRAME = { hat: [1.52, 3.1, 0.35], face: [1.24, 2.4, 0.2], top: [0.72, 2.7, 0.3], shoes: [0.2, 2, 0.45], back: [0.78, 3.3, 2.75], hand: [1.2, 4.4, 0.45], all: [1.0, 4.9, 0.4] };
const TINT = ['#ffe9b8', '#d8ebf0', '#ffd9c2', '#e3efd0', '#e6dcf2', '#fbdce3'];

/** 저장된 값을 확인해서 읽는다. 용돈이 생기기 전의 기록이면 처음 용돈을 준다. */
function readSave(s) {
  const o = s && typeof s === 'object' ? s : {}, own = new Set();
  for (const k of Array.isArray(o.own) ? o.own : []) { const [i, n] = String(k).split(':').map(Number); if (SLOTS[i]?.items[n - 1]) own.add(`${i}:${n}`); }
  const worn = [...readWear(o.worn)].map((_, i) => wornAt(readWear(o.worn), i)).reduce((c, n, i) => (own.has(`${i}:${n}`) ? withItem(c, i, n) : c), '');
  return { coins: Number.isFinite(o.coins) ? Math.max(0, Math.min(MOST, Math.floor(o.coins))) : START, own, worn };
}

export class Shop {
  /** main.js가 빌려주는 것들. restore(): 사진을 찍은 뒤 화면 크기를 되돌린다, onWear(): 옷이 바뀌었을 때 친구에게 알린다 */
  constructor({ scene, renderer, terrain, colliders, hero, state, input, sound, toast, restore, save, persist, busy, onWear }) {
    Object.assign(this, { renderer, terrain, colliders, hero, state, input, sound, toast, restore, persist, busy, onWear });
    Object.assign(this, readSave(save));
    this.pictures = new Map(); this.sel = null; this.slot = 0; this.kind = 'closet';
    hero.dress(this.worn);
    this.#buildStudio(); this.#buildHud(); this.#buildDialog(); this.#scatter(scene);
  }
  /** 저장할 값 */
  get data() { return { coins: this.coins, own: [...this.own], worn: this.worn }; }

  // ── 용돈 ───────────────────────────
  /** 값을 치른다. 모자라면 false */
  pay(n, what) {
    if (n > this.coins) {
      this.sound.tone(196, { dur: 0.2, vol: 0.06, to: 160 });
      this.toast('용돈이 조금 모자라요', `${what} ${won(n)}, 지금은 ${won(this.coins)}이 있어요. 길에 반짝이는 동전을 줍거나 게임을 해 보세요.`);
      return false;
    }
    this.coins -= n; this.#draw(-n);
    [988, 1319].forEach((f, i) => this.sound.tone(f, { at: i * 0.07, dur: 0.18, vol: 0.05, type: 'triangle' }));
    this.persist();
    return true;
  }
  earn(n) {
    this.coins = Math.min(MOST, this.coins + n); this.#draw(n);
    [1319, 1760].forEach((f, i) => this.sound.tone(f, { at: i * 0.08, dur: 0.25, vol: 0.05, type: 'triangle' }));
    this.persist();
  }

  // ── 길에 떨어진 동전 ───────────────────────────
  /** 날마다 다른 자리에 다시 생긴다 */
  #scatter(scene) {
    const geo = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 20).rotateX(Math.PI / 2), mat = new THREE.MeshToonMaterial({ color: '#ffcf4a', emissive: '#a86a10', emissiveIntensity: 0.35 });
    this.money = new THREE.InstancedMesh(geo, mat, COINS); this.money.frustumCulled = false; this.money.castShadow = true;
    this.spots = []; this.day = null;
    scene.add(this.money);
  }
  #place() {
    const { terrain: T, colliders } = this, q = new THREE.Vector3(), out = [];
    for (let i = 0; i < 1500 && out.length < COINS; i++) {
      const a = Math.random() * 6.2832, r = Math.sqrt(Math.random()) * 210, x = Math.cos(a) * r, z = Math.sin(a) * r, y = T.heightAt(x, z);
      if (y < 0.7 || T.pathAt(x, z) < 0.5 || T.slopeAt(x, z) > 0.3 || out.some((o) => Math.hypot(o.x - x, o.z - z) < 14)) continue;
      colliders.resolve(q.set(x, y, z), 0.8);
      if (Math.hypot(q.x - x, q.z - z) < 0.01) out.push({ x, y, z });
    }
    this.spots = out;
  }
  /** 매 프레임 */
  update(dt, time) {
    const s = this.state, p = s.pos, m = _m;
    if (this.day !== s.day) { this.day = s.day; this.#place(); }
    for (let i = 0; i < COINS; i++) {
      const c = this.spots[i];
      if (c && s.playing && Math.abs(c.y - p.y) < 2 && Math.hypot(c.x - p.x, c.z - p.z) < (s.ride ? 2 : NEAR)) { this.spots[i] = null; this.earn(COIN); m.makeScale(0, 0, 0); } else if (c) m.makeRotationY(time * 2.4 + i).setPosition(c.x, c.y + 0.55 + Math.sin(time * 2.2 + i) * 0.08, c.z); else m.makeScale(0, 0, 0);
      this.money.setMatrixAt(i, m);
    }
    this.money.instanceMatrix.needsUpdate = true;
    if (s.playing && this.input.hit('KeyO') && !this.busy()) this.open('closet');
  }

  // ── 사진 ───────────────────────────
  #buildStudio() {
    const scene = (this.studio = new THREE.Scene()), sun = new THREE.DirectionalLight('#fff3dc', 2.3);
    sun.position.set(2, 4, 5);
    scene.add(sun, new THREE.HemisphereLight('#ffffff', '#d8cdb8', 1.7));
    this.eye = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  }
  /** 여러 장을 한 번에 찍는다. shots: [옷, 칸의 id, 크기, 바탕색][] */
  #shoot(shots) {
    const { renderer: r, eye, studio } = this, h = new Hero(this.hero.id), out = [];
    h.blink = 9; studio.add(h.root); h.setCrown(this.hero.crowned);
    r.setPixelRatio(1);
    let last = 0;
    for (const [code, id, size, tint] of shots) {
      if (size !== last) r.setSize((last = size), size, false);
      const [y, d, a] = FRAME[id];
      h.dress(code); h.update(0.3, { speed: 0, vy: 0, yaw: 0, grounded: true, calm: true });
      eye.position.set(Math.sin(a) * d, y + d * 0.13, Math.cos(a) * d); eye.lookAt(0, y, 0);
      studio.background = new THREE.Color(tint);
      r.shadowMap.needsUpdate = true;
      r.render(studio, eye);
      const cv = document.createElement('canvas'); cv.width = cv.height = size;
      cv.getContext('2d').drawImage(r.domElement, 0, 0, size, size);
      out.push(cv.toDataURL('image/jpeg', 0.88));
    }
    studio.remove(h.root); h.dispose();
    this.restore();
    return out;
  }
  /** 이 칸에 있는 물건들의 사진. 캐릭터마다 한 번만 찍는다. */
  #photos(slot) {
    const key = `${this.hero.id}${slot}`;
    if (!this.pictures.has(key)) this.pictures.set(key, this.#shoot(SLOTS[slot].items.map((_, n) => [withItem('', slot, n + 1), SLOTS[slot].id, 150, TINT[slot]])));
    return this.pictures.get(key);
  }

  // ── 화면 ───────────────────────────
  #buildHud() {
    const b = (this.purse = button('', null, () => { b.blur(); if (!this.busy()) this.open('closet'); }));
    b.id = 'purse';
    this.amount = el('b'); this.change = el('i');
    b.append(el('span', 'coin'), this.amount, el('small', '', '옷장'), el('kbd', '', 'O'), this.change);
    document.getElementById('hud').append(b);
    this.#draw();
  }
  #draw(n = 0) {
    this.amount.textContent = won(this.coins);
    this.purse.setAttribute('aria-label', `용돈 ${won(this.coins)}. 옷장 열기`);
    if (!n) return;
    this.change.textContent = `${n > 0 ? '+' : '−'}${Math.abs(n).toLocaleString('ko-KR')}`;
    this.change.className = n > 0 ? 'plus' : 'minus';
    void this.change.offsetWidth; // 같은 움직임을 처음부터 다시
    this.change.classList.add('on');
  }
  #buildDialog() {
    const d = (this.box = el('dialog'));
    d.id = 'shop'; d.setAttribute('aria-labelledby', 'shop-title');
    d.addEventListener('close', () => { this.state.paused = false; this.input.reset(); });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    document.body.append(d);
  }
  /** kind: 'clothes'(옷가게) | 'goods'(잡화점) | 'closet'(내 옷장) */
  open(kind) {
    this.kind = kind;
    this.tabs = SLOTS.map((s, i) => i).filter((i) => kind === 'closet' || SLOTS[i].shop === kind);
    if (!this.tabs.includes(this.slot) || kind === 'closet') this.slot = this.tabs.find((i) => kind !== 'closet' || wornAt(this.worn, i)) ?? this.tabs[0];
    this.sel = null;
    this.input.reset(); this.state.paused = true; this.sound.page();
    this.#paint();
    if (!this.box.open) this.box.showModal();
  }
  #wear(slot, n) {
    this.worn = withItem(this.worn, slot, n);
    this.hero.dress(this.worn); this.hero.land(4); this.sound.jump();
    this.persist(); this.onWear();
  }
  #paint() {
    const { kind, slot } = this, S = SLOTS[slot], closet = kind === 'closet', shown = S.items.map((it, i) => ({ ...it, n: i + 1, mine: this.own.has(`${slot}:${i + 1}`) })).filter((it) => !closet || it.mine), photos = shown.length ? this.#photos(slot) : [];
    const pick = shown.find((it) => it.n === this.sel) ?? null, on = wornAt(this.worn, slot), code = pick ? withItem(this.worn, slot, pick.n) : this.worn;
    const focus = document.activeElement?.dataset?.at;

    const left = el('section', 'shop-look'), im = el('img');
    im.src = this.#shoot([[code, pick && S.id === 'back' ? 'back' : 'all', 360, TINT[slot]]])[0]; im.alt = pick ? `${pick.name}을 걸친 모습` : '지금 내 모습';
    left.append(im, el('h3', '', pick ? pick.name : this.hero.look.name), el('p', '', pick ? pick.line : closet ? '무엇을 걸치고 나갈까요?' : '고르면 바로 입어 볼 수 있어요.'));
    const go = el('div', 'shop-go');
    if (pick && !pick.mine) {
      const b = button('main', `${won(pick.price)}에 사기`, () => { if (!this.pay(pick.price, pick.name)) { this.#paint(); return; } this.own.add(`${slot}:${pick.n}`); this.#wear(slot, pick.n); this.#paint(); });
      b.dataset.at = 'go'; b.disabled = pick.price > this.coins;
      if (b.disabled) b.textContent = `${won(pick.price - this.coins)} 모자라요`;
      go.append(b);
    } else if (pick) { const b = button('main', on === pick.n ? '벗기' : '입기', () => { this.#wear(slot, on === pick.n ? 0 : pick.n); this.#paint(); }); b.dataset.at = 'go'; go.append(b); }
    left.append(go);

    const right = el('section', 'shop-list'), head = el('header'), h2 = el('h2', '', { clothes: '두 번째 옷장', goods: '모퉁이 잡화점', closet: '내 옷장' }[kind]), tabs = el('div', 'shop-tabs'), grid = el('div', 'shop-grid');
    h2.id = 'shop-title';
    head.append(h2, el('span', 'shop-coins', won(this.coins)), button('food-close', '닫기', () => this.box.close()));
    tabs.setAttribute('role', 'group');
    for (const i of this.tabs) { const b = button('', SLOTS[i].name, () => { this.slot = i; this.sel = null; this.#paint(); }); b.dataset.at = `t${i}`; b.setAttribute('aria-pressed', i === slot); tabs.append(b); }
    for (const it of shown) {
      const b = button('shop-item', null, () => { this.sel = it.n; this.#paint(); }), pic = el('img');
      b.dataset.at = `i${it.n}`; b.setAttribute('aria-pressed', it.n === this.sel);
      pic.src = photos[it.n - 1]; pic.alt = '';
      b.append(pic, el('strong', '', it.name), el('small', it.mine ? 'mine' : '', on === it.n ? '입는 중' : it.mine ? '내 것' : won(it.price)));
      grid.append(b);
    }
    if (!shown.length) grid.append(el('p', 'shop-none', '아직 비어 있어요. 신설동의 옷가게 「두 번째 옷장」과 「모퉁이 잡화점」에 들러 보세요.'));
    right.append(head, tabs, grid);
    const y = this.box.querySelector('.shop-grid')?.scrollTop ?? 0, sheet = el('div', 'sheet');
    sheet.append(left, right);
    this.box.replaceChildren(sheet);
    grid.scrollTop = y;
    if (focus) this.box.querySelector(`[data-at="${focus}"]`)?.focus();
  }
}
const _m = new THREE.Matrix4();
