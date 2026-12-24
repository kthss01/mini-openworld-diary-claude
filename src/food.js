import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from './util.js';
import { timeLabel } from './data.js';
import { MAPS } from './maps.js';
import { FOODS, SPOTS, SERVED, foodsIn, known, menuOf, priceOf } from './food-data.js';
import { buildSpot, crumbColor, foodMesh, spoonMesh } from './food-models.js';

// 배고픔과 음식. 음식의 종류와 자리는 food-data.js, 모형은 food-models.js, 화면 모양은 css/food.css에 있다.
export const BAG = 5; // 들고 다닐 수 있는 음식 수
const PER_HOUR = 4, START = 80, HUNGRY = 35, STARVING = 12, FULL = 80; // 배부름은 0..100, 게임 속 하루에 두세 끼
const REST = 0.35; // 앉아서 쉬거나 자는 동안은 천천히 배가 고파진다
const MOODS = [[FULL, '든든해요'], [55, '괜찮아요'], [HUNGRY, '조금 출출해요'], [STARVING, '배가 고파요'], [-1, '너무 배고파요']];
const GRUMBLE = ['꼬르륵…', '배에서 소리가 났다', '뭐 좀 먹고 갈까?'], WEAK = ['꼬르르르륵…', '배고파서 힘이 안 나…', '한 입만 먹으면 좋겠다…'], YUM = ['냠냠, 맛있다!', '음~ 이 맛이야', '잘 먹었습니다!', '배가 따뜻해졌다'];
/** 먹는 몸짓: 한 번에 걸리는 시간과 횟수 */
const HOW = { bite: { beat: 0.8, n: 3 }, sip: { beat: 1.05, n: 2 }, spoon: { beat: 0.9, n: 4 } };
const LEFT = [1, 0.8, 0.58, 0]; // 베어 물 때마다 남는 크기

/** 값을 받는 방. 집에서 차려 준 음식은 값을 받지 않는다. */
const PAID = ['gukbap', 'gopchang', 'bunsik', 'chicken', 'dabang', 'super', 'store', 'station', 'cafe'];
const won = (n) => `${n.toLocaleString('ko-KR')}원`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; };
const picture = (src) => { const im = el('img'); im.src = src; im.alt = ''; return im; };
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const ease = (x) => smoothstep(0, 1, x);

/** 저장된 값을 확인해서 읽는다. 음식이 생기기 전의 기록이거나 값이 이상하면 기본값으로 시작한다. */
function readSave(s) {
  const o = s && typeof s === 'object' ? s : {}, eaten = {};
  for (const [id, e] of Object.entries(o.eaten && typeof o.eaten === 'object' ? o.eaten : {})) if (e && typeof e === 'object') eaten[id] = { n: Number.isInteger(e.n) && e.n > 0 ? e.n : 1, when: String(e.when ?? '') };
  return { full: Number.isFinite(o.full) ? clamp(o.full, 0, 100) : START, bag: Array.isArray(o.bag) ? o.bag.filter(known).slice(0, BAG) : [], eaten };
}

export class Food {
  /**
   * main.js가 빌려주는 것들. save: 저장된 음식 기록, persist(): 지금 상태 저장, busy(): 손을 쓰고 있어서 먹을 수 없는가
   * 바깥의 음식 자리는 rooms.action이 비어 있을 때 그 자리에 안내를 얹으므로, E 키와 안내 버튼은 문이나 방 안의 물건과 똑같이 동작한다.
   */
  constructor({ map, scene, above, bubble, state, input, sound, hero, rooms, props, terrain, colliders, blocks, pictures, toast, save, persist, busy }) {
    Object.assign(this, { map, state, input, sound, hero, rooms, props, bubble, pictures, toast, persist, busy });
    Object.assign(this, readSave(save));
    this.meal = null; this.glow = 0; this.growl = 12; this.belly = 0; this.told = false;
    this.clock = null; // 마지막으로 본 게임 속 시각
    this.root = new THREE.Group();
    scene.add(this.root);
    this.outside = []; this.inside = [];
    this.place = { terrain, colliders, blocks };
    this.addSpots(SPOTS[map] ?? []);
    rooms.eat = (id) => { if (this.#buy(PAID.includes(rooms.door?.room) ? priceOf(id) : 0, id)) this.serve(id); };
    this.shop = null; // 용돈 (shop.js)
    this.crumbs = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial()); m.visible = false; m.userData = { life: 0, v: new THREE.Vector3() }; above.add(m); return m; });
    this.steam = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#fff', transparent: true, depthWrite: false })); m.userData.k = i / 6; return m; });
    this.#buildHud(); this.#buildMenu(); this.#buildBook();
    this.#draw();
  }

  /** 저장할 값 */
  get data() { return { full: Math.round(this.full * 10) / 10, bag: this.bag, eaten: this.eaten }; }
  /** 달리기 빠르기에 곱하는 값. 많이 고프면 느려지고, 막 든든하게 먹었으면 조금 빨라진다. */
  get pace() { return this.full < STARVING ? 0.68 : this.glow > 0 ? 1.1 : 1; }

  // ── 음식 자리 ───────────────────────────
  /** SPOTS와 같은 모양의 목록을 더한다. 배경 파일에서 직접 불러도 된다. */
  addSpots(list) {
    for (const spot of list) {
      if (!menuOf(spot).every(known)) { console.warn('모르는 음식', spot.food); continue; }
      const s = { ...spot, ...buildSpot(spot) };
      s.reach = spot.r ?? s.look.reach;
      if (spot.room) { this.inside.push(s); s.group.position.set(spot.at[0], spot.y ?? 0, spot.at[1]); s.group.rotation.y = spot.yaw ?? 0; continue; }
      const p = this.#clear(...spot.at, s.look, spot.loose), { colliders } = this.place;
      if (!p) continue;
      Object.assign(s, p);
      s.group.position.set(p.x, p.y, p.z); s.group.rotation.y = spot.yaw ?? (spot.loose ? p.x * 1.7 : 0);
      const top = p.y + (s.look.top ?? 99);
      if (s.look.box) colliders.addBox(p.x, p.z, ...s.look.box, spot.yaw ?? 0, { top }); else if (s.look.r) colliders.add(p.x, p.z, s.look.r, top);
      this.root.add(s.group);
      this.outside.push(s);
    }
  }
  /** 놓을 자리. loose면 나무, 바위, 지은 블록과 겹치지 않는 가까운 곳을 찾고, 끝내 없으면 null */
  #clear(x0, z0, look, loose) {
    const { terrain: T, colliders, blocks } = this.place, at = (x, z) => ({ x, y: T.heightAt(x, z), z }), q = new THREE.Vector3(), built = [...blocks.all()];
    const rad = Math.max(look.r ?? 0, ...(look.box ?? [])) || 0.1, near = (x, z) => built.some((b) => Math.hypot(b.x + 0.5 - x, b.z + 0.5 - z) < rad + 1.2);
    if (!loose) return near(x0, z0) && rad > 0.1 ? null : at(x0, z0);
    for (let i = 0; i < 90; i++) {
      const a = i * 2.4, d = Math.sqrt(i) * 0.9, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, y = T.heightAt(x, z);
      if (y < 0.8 || T.pathAt(x, z) > 0.05 || T.slopeAt(x, z) > 0.24 || near(x, z)) continue;
      if (this.props.doors.some((o) => Math.hypot(o.x - x, o.z - z) < 3)) continue;
      colliders.resolve(q.set(x, y, z), rad + 0.7);
      if (Math.hypot(q.x - x, q.z - z) < 0.01) return { x, y, z };
    }
    return null;
  }
  #ripe(s) { return !s.grow || s.fruit.some((m) => m.visible); }
  /** 값을 치른다. 0이면 그냥 받는다. */
  #buy(cost, id) { return !cost || !this.shop || this.shop.pay(cost, FOODS[id].name); }
  /** 자리마다 받는 값. 숲에서 난 것, 나무에서 딴 것, 나눔 바구니는 그냥 받는다. */
  #cost(s, id) { return this.map === 'forest' || s.grow || s.look?.free || s.food === 'gam' ? 0 : priceOf(id); }
  /** 이 자리에서 할 일 { label, run }. 다 따서 없으면 null */
  #offer(s) {
    if (this.meal || !this.#ripe(s)) return null; // 먹는 중이면 다 먹은 다음에 또 고른다
    const list = menuOf(s), f = FOODS[list[0]];
    if (list.length > 1) return { label: s.label ?? '먹을 것 고르기', run: () => this.openMenu(s.name ?? this.rooms.name ?? '무엇을 먹을까요?', list, (id) => this.#cost(s, id)) };
    const cost = this.#cost(s, list[0]), tail = cost ? ` (${won(cost)})` : '';
    if (f.sit || this.bag.length >= BAG) return { label: (f.sit && s.label ? s.label : `${f.name} 먹기`) + tail, run: () => { if (!this.#buy(cost, list[0])) return; this.#pluck(s); this.serve(list[0]); } };
    return { label: (s.label ?? `${f.name} ${s.verb ?? '챙기기'}`) + tail, run: () => { if (!this.#buy(cost, list[0])) return; this.#pluck(s); this.take(list[0]); } };
  }
  #pluck(s) {
    const m = s.grow && s.fruit.find((o) => o.visible);
    if (m) { m.visible = false; m.userData.back = this.#hours() + s.grow; }
  }
  #hours() { return this.state.day * 24 + this.state.hour; }
  /** 방에 들어가면 그 방의 음식 자리를 붙이고, 같은 방을 쓰는 다른 건물의 것은 뗀다. */
  #furnish() {
    const { room, door } = this.rooms;
    if (door === this.lastDoor) return;
    this.lastDoor = door;
    if (!room) return;
    room.spots = room.spots.filter((q) => !q.food); room.solids = room.solids.filter((q) => !q.food);
    for (const s of this.inside) {
      s.group.removeFromParent();
      if (s.room !== door.id && s.room !== door.room) continue;
      const [x, z] = s.at, y = s.y ?? 0, { box, r, top = 99 } = s.look, base = { x, z, y, top: y + top, yaw: s.yaw ?? 0, bounce: false, food: true };
      room.group.add(s.group);
      if (box) room.solids.push({ ...base, w: box[0], d: box[1] }); else if (r) room.solids.push({ ...base, r });
      room.spots.push({ x, z, y, r: s.reach, food: true, label: () => this.#offer(s)?.label, run: () => this.#offer(s)?.run() });
    }
  }
  #nearest() {
    const p = this.state.pos;
    let best = null, bd = 1e9;
    for (const s of this.outside) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      s.group.visible = d < 130;
      if (d < s.reach && d < bd && Math.abs(s.y - p.y) < 1.4 && this.#offer(s)) { best = s; bd = d; }
    }
    return best;
  }

  // ── 챙기기와 먹기 ───────────────────────────
  take(id) {
    if (this.bag.length >= BAG) return false;
    this.bag.push(id);
    this.sound.take();
    this.toast(`${FOODS[id].name} 하나`, `가방에 넣었어요 (${this.bag.length}/${BAG}). G를 누르면 꺼내 먹어요.`);
    this.#draw(); this.persist();
    return true;
  }
  /** 가방에서 꺼내 먹는다. i를 비우면 마지막에 넣은 것 */
  eatFromBag(i = this.bag.length - 1) {
    if (this.meal || this.busy()) return;
    if (!this.bag.length) return this.toast('가방이 비어 있어요', '지도의 주황색 점에 가면 먹을 것을 구할 수 있어요.');
    const id = this.bag[i];
    if (this.full > 94 && this.eaten[id]) return this.toast('지금은 배가 불러요', '조금 걷고 나서 먹으면 더 맛있을 거예요.');
    this.bag.splice(i, 1);
    this.serve(id);
  }
  /** 음식 하나를 바로 먹기 시작한다 */
  serve(id) {
    if (!known(id)) return;
    this.rest();
    const f = FOODS[id], mesh = foodMesh(id), how = HOW[f.how];
    this.meal = { id, f, mesh, spoon: f.how === 'spoon' ? spoonMesh() : null, t: 0, done: 0, end: how.beat * how.n + 0.35, crumb: crumbColor(id) };
    this.#draw();
  }
  /** 먹던 것을 얼른 삼킨다. 다른 일을 시작하거나 게임 방에 들어갈 때 */
  rest() {
    if (this.meal) this.#finish(true);
    this.belly = 0;
    for (const c of this.crumbs) { c.visible = false; c.userData.life = 0; }
    this.clock = null; // 게임 방에서 흐른 시간만큼 한꺼번에 배고파지지 않게
  }
  #finish(quick = false) {
    const { id, f, mesh, spoon } = this.meal, first = !this.eaten[id];
    mesh.removeFromParent(); spoon?.removeFromParent(); spoon?.geometry.dispose();
    this.meal = null;
    this.hero.head.scale.set(1, 1, 1);
    this.full = Math.min(100, this.full + f.fill);
    const e = (this.eaten[id] ??= { n: 0, when: `${this.state.day}일째, ${timeLabel(this.state.hour)}` });
    e.n++;
    if (this.full >= FULL) this.glow = 45;
    this.growl = 40;
    if (!quick) {
      this.sound.tone(220, { dur: 0.16, vol: 0.09, to: 130 });
      if (first) { this.bubble.show(1); [523, 659, 880].forEach((q, i) => this.sound.tone(q, { at: 0.12 + i * 0.09, dur: 0.6, vol: 0.07, type: 'triangle' })); } else this.bubble.say(pick(YUM));
    }
    if (first) { this.newest = `처음 먹어 본 「${f.name}」`; this.toast(this.newest, f.note, this.pictures[id]); this.sel = id; }
    this.#draw(); this.persist();
  }
  /** 한 입 */
  #bite() {
    const m = this.meal, S = this.sound;
    m.done++;
    if (m.f.how === 'sip') { S.puff(900, 0.22, 0.05); S.tone(260, { at: 0.12, dur: 0.12, vol: 0.06, to: 190 }); S.tone(250, { at: 0.3, dur: 0.12, vol: 0.05, to: 180 }); return; }
    if (m.f.how === 'spoon') { S.puff(1900, 0.18, 0.045); S.tone(1250, { dur: 0.08, vol: 0.012 }); return; }
    if (m.f.crisp) { S.puff(2600, 0.07, 0.24); setTimeout(() => S.puff(1900, 0.06, 0.15), 70); } else S.puff(700, 0.09, 0.16);
    for (const d of [230, 380]) setTimeout(() => S.puff(m.f.crisp ? 1500 : 480, 0.05, 0.07), d);
    const y = this.state.viewYaw;
    for (const c of this.crumbs.filter((q) => q.userData.life <= 0).slice(0, 4)) {
      const a = y + (Math.random() - 0.5) * 2.4;
      c.material.color.copy(m.crumb); c.visible = true; c.userData.life = 1;
      c.position.set(Math.sin(y) * 0.62, 1.02, Math.cos(y) * 0.62); c.scale.setScalar(0.018 + Math.random() * 0.014);
      c.userData.v.set(Math.sin(a) * 0.7, 0.8 + Math.random() * 0.6, Math.cos(a) * 0.7);
    }
  }

  // ── 매 프레임 ───────────────────────────
  /** hero.update 뒤에 부른다. 게임 방 안에서는 부르지 않으므로 배고픔도 멈춘다. */
  update(dt, time) {
    if (!this.state.playing) return;
    const { state: s, input, rooms } = this;
    this.#furnish();
    this.#hunger(dt);
    if (this.meal && this.busy()) this.rest();
    if (input.hit('KeyG') && !this.busy()) this.eatFromBag();
    if (input.hit('KeyN') && !this.busy()) this.openBook();
    for (const q of this.outside) if (q.grow) for (const m of q.fruit) if (!m.visible && this.#hours() >= m.userData.back) m.visible = true;
    const spot = s.room ? null : this.#nearest();
    if (spot && !rooms.action && !rooms.trip && !s.ride && s.grounded && !s.swim && s.observing <= 0) rooms.action = this.#offer(spot);
    this.#animate(dt);
    this.#smoke(dt);
  }
  #hunger(dt) {
    const s = this.state, now = this.#hours(), dh = this.clock === null ? 0 : now - this.clock;
    this.clock = now;
    if (dh <= 0 || dh > 48) return;
    const moving = s.speed > 0.5 && !s.ride, tired = s.sit || dh > 0.5 ? REST : s.ride ? 0.7 : s.glide ? 1.5 : s.swim ? 1.9 : moving && s.speed > 5.4 ? 1.7 : 1;
    const was = this.full;
    this.full = Math.max(0, was - dh * PER_HOUR * tired);
    this.glow = Math.max(0, this.glow - dt);
    if (this.glow > 0) this.hero.wagT += dt * 9; // 배가 든든하면 꼬리를 더 힘차게 흔든다
    if (Math.ceil(was) !== Math.ceil(this.full)) this.#draw();
    if (this.full >= HUNGRY) return;
    this.growl -= dt * (was >= HUNGRY ? 1e3 : 1);
    if (this.growl > 0 || this.meal || s.observing > 0 || this.bubble.t < this.bubble.life) return;
    const weak = this.full < STARVING;
    this.growl = weak ? 32 : 55; this.belly = 1.5;
    this.#rumble(weak);
    this.bubble.say(this.bag.length && Math.random() < 0.6 ? `가방에 ${FOODS[this.bag.at(-1)].name}, 있었지!` : pick(weak ? WEAK : GRUMBLE));
    if (!this.told) { this.told = true; this.toast('배가 고파요', this.bag.length ? 'G를 누르면 가방에서 꺼내 먹어요.' : '지도의 주황색 점에 가면 먹을 것을 구할 수 있어요.'); }
  }
  #rumble(weak) { for (let i = 0; i < (weak ? 9 : 6); i++) { const f = 66 + Math.random() * 46; this.sound.tone(f, { at: i * 0.12 + Math.random() * 0.03, dur: 0.2, vol: weak ? 0.17 : 0.13, type: 'sawtooth', to: f * (i % 2 ? 1.35 : 0.72) }); } }

  /** 음식을 든 손, 입, 부스러기 */
  #animate(dt) {
    for (const c of this.crumbs) { const u = c.userData; if (u.life <= 0) { c.visible = false; continue; } u.life -= dt * 1.9; u.v.y -= 7 * dt; c.position.addScaledVector(u.v, dt); }
    this.hero.eating = !!this.meal || this.belly > 0;
    const h = this.hero, arm = (i, x, z, w) => { const a = h.arms[i], k = i ? 1 : -1; a.rotation.x = lerp(a.rotation.x, x, w); a.rotation.z = lerp(a.rotation.z, k * z, w); };
    if (this.belly > 0) { // 배를 감싸 쥔다
      this.belly -= dt;
      const w = clamp(Math.min(this.belly / 0.3, (1.5 - this.belly) / 0.2), 0, 1);
      for (const i of [0, 1]) arm(i, -1.05, -0.55, w);
      h.head.rotation.x += 0.22 * w;
    }
    const m = this.meal;
    if (!m) return;
    m.t += dt;
    const { beat, n } = HOW[m.f.how], q = Math.max(0, m.t - 0.2) / beat, k = Math.min(q, n) % 1, on = m.t > 0.2 && q < n;
    if (on && k > 0.42 && m.done <= Math.floor(q)) this.#bite();
    const up = on ? ease(k / 0.36) * (1 - ease((k - 0.56) / 0.4)) : 0, w = clamp(Math.min(m.t / 0.16, (m.end - m.t) / 0.16), 0, 1), chew = m.done && k > 0.5 ? Math.sin(m.t * 24) : 0;
    if (m.mesh.parent !== h.rig) { h.rig.add(m.mesh); if (m.spoon) h.rig.add(m.spoon); } // 먹는 중에 캐릭터를 바꿔도 이어진다
    const size = m.f.how === 'bite' ? LEFT[Math.min(m.done, 3)] : 1;
    m.size = damp(m.size ?? 0.2, size, 22, dt);
    m.mesh.scale.setScalar(Math.max(0.001, m.size * w));
    if (m.f.how === 'spoon') {
      m.mesh.position.set(-0.03, 0.62, 0.56);
      m.spoon.position.set(0.05 - up * 0.03, lerp(0.82, 1.03, up), lerp(0.56, 0.64, up)); m.spoon.rotation.set(0.5 - up * 0.2, 0, -0.75); m.spoon.scale.setScalar(w || 0.001);
      arm(0, -1.12, -0.42, w); arm(1, lerp(-1.35, -1.95, up), -0.25, w);
      h.head.rotation.x += 0.16 * w;
    } else {
      const sip = m.f.how === 'sip';
      m.mesh.position.set(0, lerp(0.66, sip ? 0.9 : 0.86, up), lerp(0.54, sip ? 0.7 : 0.68, up));
      m.mesh.rotation.set(sip ? -0.75 * up : 0.12, -0.25, 0);
      for (const i of [0, 1]) arm(i, lerp(-1.15, -1.8, up), -0.38, w);
      h.head.rotation.x += (sip ? -0.14 : 0.1) * up * w;
    }
    h.head.rotation.y *= 1 - w; // 먹는 동안은 두리번거리지 않는다
    h.head.scale.set(1 + chew * 0.012, 1 - chew * 0.014, 1);
    if (m.t >= m.end) this.#finish();
  }
  /** 수레와 냄비에서 나는 김. 가까운 한 곳만 */
  #smoke(dt) {
    const p = this.state.pos, room = this.rooms.room, list = room ? this.inside.filter((s) => s.group.parent === room.group) : this.outside;
    let best = null, bd = 34;
    for (const s of list) if (s.look.steam && s.food !== 'icecream') { const d = room ? 1 : Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { best = s; bd = d; } }
    for (const m of this.steam) {
      if (!best) { m.removeFromParent(); continue; }
      if (m.parent !== best.group) best.group.add(m);
      const k = (m.userData.k = (m.userData.k + dt * 0.4) % 1), [x, y, z] = best.look.steam;
      m.position.set(x + Math.sin(k * 9) * 0.07, y + k * 0.8, z); m.scale.setScalar(0.06 + k * 0.13); m.material.opacity = Math.sin(k * Math.PI) * 0.5;
    }
  }

  // ── 지도 ───────────────────────────
  /** 먹을 것이 있는 곳에 주황색 점을 찍는다. X, Y: 세계 좌표를 지도 좌표로 바꾸는 함수 */
  /** 큰 지도에 쓸 이름과 설명 */
  pin(s) { const names = menuOf(s).map((id) => FOODS[id].name), name = s.name ?? s.look?.name; return { name: name ?? names[0], sub: name ? names.slice(0, 3).join(', ') : '' }; }
  drawMap(c, X, Y) {
    const p = this.state.pos, dot = (x, z, full = true) => {
      if (Math.hypot(x - p.x, z - p.z) > 90) return;
      c.globalAlpha = full ? 1 : 0.4;
      c.beginPath(); c.arc(X(x), Y(z), 8, 0, 7); c.fillStyle = '#f2993f'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#4a4152'; c.stroke();
      c.beginPath(); c.ellipse(X(x) + 4, Y(z) - 9, 4, 2.2, -0.6, 0, 7); c.fillStyle = '#6fa556'; c.fill();
      c.globalAlpha = 1;
    };
    for (const s of this.outside) {
      if (!s.quiet) { dot(s.x, s.z, this.#ripe(s)); continue; }
      if (Math.hypot(s.x - p.x, s.z - p.z) > 90) continue;
      c.beginPath(); c.arc(X(s.x), Y(s.z), 4, 0, 7); c.fillStyle = '#f2993f'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#fffaf0'; c.stroke();
    }
    const served = (SERVED[this.map] ?? []).map((q) => q[1]);
    for (const d of this.rooms.doors) if (served.includes(d.room) || this.inside.some((s) => s.room === d.id || s.room === d.room)) dot(d.x, d.z);
  }

  // ── 화면 ───────────────────────────
  #buildHud() {
    const b = this.hud = button('', null, () => { b.blur(); if (!this.busy()) this.openBook(); });
    b.id = 'food-hud';
    b.innerHTML = '<svg viewBox="0 0 44 44" aria-hidden="true"><clipPath id="food-clip"><circle cx="22" cy="22" r="18"/></clipPath><circle cx="22" cy="22" r="18" fill="#efe4cf"/><rect id="food-level" x="4" y="4" width="36" height="36" clip-path="url(#food-clip)"/><circle cx="22" cy="22" r="18" fill="none" stroke="#40394a" stroke-width="3"/><circle cx="15.5" cy="20" r="2.3" fill="#40394a"/><circle cx="28.5" cy="20" r="2.3" fill="#40394a"/><path id="food-mouth" fill="none" stroke="#40394a" stroke-width="2.6" stroke-linecap="round"/></svg><span id="food-mood"></span><span id="food-bag"></span>';
    document.getElementById('hud').append(b);
  }
  #draw() {
    const mood = MOODS.find(([v]) => this.full >= v)[1], q = (id) => document.getElementById(id), low = this.full < HUNGRY;
    // 원 안의 채움은 옮기지 않고 크기만 바꾼다 (clip-path가 함께 움직이지 않게)
    q('food-level').setAttribute('y', 40 - this.full * 0.36); q('food-level').setAttribute('height', this.full * 0.36);
    q('food-level').setAttribute('fill', low ? '#ee8a70' : this.full >= FULL ? '#f5c451' : '#f3b27a');
    q('food-mouth').setAttribute('d', low ? 'M17 30q5-5 10 0' : this.full >= FULL ? 'M15 26q7 9 14 0' : 'M17 28q5 3 10 0');
    q('food-mood').textContent = mood;
    q('food-bag').replaceChildren(...this.bag.map((id) => picture(this.pictures[id])), ...(this.bag.length ? [el('kbd', '', 'G')] : []));
    this.hud.classList.toggle('low', low);
    this.hud.setAttribute('aria-label', `배부름 ${Math.round(this.full)}, ${mood}. 가방에 음식 ${this.bag.length}개. 맛 수첩 열기`);
  }
  #dialog(id, label) {
    const d = el('dialog');
    d.id = id; d.setAttribute('aria-labelledby', label);
    d.addEventListener('close', () => { this.state.paused = false; this.input.reset(); });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    document.body.append(d);
    return d;
  }
  #show(d) { this.input.reset(); this.state.paused = true; this.sound.page(); if (!d.open) d.showModal(); }

  // ── 고르는 창 ───────────────────────────
  #buildMenu() { this.menu = this.#dialog('food-menu', 'food-menu-title'); }
  openMenu(title, list, cost = () => 0) {
    const head = el('header'), h = el('h2', '', title), grid = el('div', 'food-cards'), full = this.bag.length >= BAG;
    h.id = 'food-menu-title';
    head.append(h, button('food-close', '닫기', () => this.menu.close()));
    for (const id of list) {
      const f = FOODS[id], price = cost(id), card = el('section', 'food-card'), go = el('div', 'food-go'), keep = button('', full ? '가방이 꽉 찼어요' : '챙기기', () => { if (!this.#buy(price, id)) return; this.menu.close(); this.take(id); });
      go.append(button('main', '먹기', () => { if (!this.#buy(price, id)) return; this.menu.close(); this.serve(id); }));
      if (!f.sit) { keep.disabled = full; go.append(keep); }
      card.append(picture(this.pictures[id]), el('h3', '', f.name), ...(price ? [el('p', 'price', won(price))] : []), el('p', '', this.eaten[id] ? `${this.eaten[id].n}번 먹어 봤어요` : '아직 안 먹어 봤어요'), go);
      grid.append(card);
    }
    const sheet = el('div', 'sheet');
    sheet.append(head, grid);
    this.menu.replaceChildren(sheet);
    this.#show(this.menu);
  }

  // ── 맛 수첩 ───────────────────────────
  #buildBook() {
    this.book = this.#dialog('food-book', 'food-title');
    // 새 음식을 알리는 글을 누르면 관찰 수첩 대신 맛 수첩을 연다
    document.getElementById('toast').addEventListener('click', (e) => {
      if (!this.newest || document.getElementById('toast-title').textContent !== this.newest || !this.state.playing || this.state.paused) return;
      e.stopImmediatePropagation();
      document.getElementById('toast').classList.remove('on');
      this.openBook();
    }, true);
  }
  openBook() { this.#drawBook(); this.#show(this.book); }
  #drawBook() {
    const maps = Object.keys(MAPS).map((m) => [m, foodsIn(m)]).filter(([, l]) => l.length), all = new Set(maps.flatMap(([, l]) => l));
    const extra = Object.keys(this.eaten).filter((id) => known(id) && !all.has(id)); // 자리가 없어진 음식도 먹은 기록은 보여 준다
    if (extra.length) { maps.push([null, extra]); extra.forEach((id) => all.add(id)); }
    if (!this.sel || !all.has(this.sel)) this.sel = foodsIn(this.map).find((id) => this.eaten[id]) ?? foodsIn(this.map)[0] ?? [...all][0];
    maps.sort((a, b) => (b[0] === this.map) - (a[0] === this.map));

    const left = el('section', 'leaf-l'), head = el('header'), h2 = el('h2', '', '맛 수첩');
    h2.id = 'food-title';
    head.append(h2, el('span', 'food-count', `${[...all].filter((id) => this.eaten[id]).length} / ${all.size}`));
    left.append(head);
    for (const [m, list] of maps) {
      const grid = el('div', 'food-grid');
      grid.append(...list.map((id) => {
        const b = button(`stamp${this.eaten[id] ? '' : ' unknown'}`, null, () => { this.sel = id; const at = b.dataset.at; this.#drawBook(); this.book.querySelector(`[data-at="${at}"]`).focus(); });
        b.dataset.at = `${m}-${id}`;
        b.setAttribute('aria-pressed', id === this.sel); b.setAttribute('aria-label', this.eaten[id] ? FOODS[id].name : '아직 못 먹어 본 음식');
        b.append(picture(this.pictures[id]));
        return b;
      }));
      left.append(el('h3', '', m ? MAPS[m].name : '그 밖에'), grid);
    }

    const right = el('section', 'leaf-r'), bag = el('div', 'food-slots');
    for (let i = 0; i < BAG; i++) {
      const id = this.bag[i];
      if (!id) { bag.append(el('span', 'slot')); continue; }
      const b = button('slot', null, () => { this.book.close(); this.eatFromBag(i); });
      b.title = `${FOODS[id].name} 먹기`; b.setAttribute('aria-label', b.title);
      b.append(picture(this.pictures[id]));
      bag.append(b);
    }
    right.append(el('h3', '', '가방'), bag, el('p', 'food-tip', this.bag.length ? '누르면 꺼내 먹어요.' : '비어 있어요. 열매를 따거나 가게에 들러 보세요.'));
    const f = FOODS[this.sel], e = this.eaten[this.sel], fig = el('figure', `photo${e ? '' : ' unknown'}`);
    fig.append(picture(this.pictures[this.sel]));
    right.append(fig, el('h3', '', e ? f.name : '아직 못 먹어 본 맛'), el('p', 'when', e ? `${e.when}에 처음, 모두 ${e.n}번` : '어디에 있을까요?'), el('p', 'note', e ? f.note : f.hint));

    const book = el('div', 'book');
    book.append(left, right, button('food-close', '덮기', () => this.book.close()));
    const y = this.book.querySelector('.leaf-l')?.scrollTop ?? 0;
    this.book.replaceChildren(book);
    left.scrollTop = y;
  }
}
