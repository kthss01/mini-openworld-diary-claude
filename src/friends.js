import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from './util.js';
import { Hero } from './hero.js';
import { Bubble } from './emotes.js';
import { blockMesh } from './blocks.js';
import { carMesh, seatOf, isBike, pedal, CAR_KINDS, GUESTS } from './car.js';

const INDOORS = 100; // 건물 안은 이보다 높은 곳에 있다. 안과 밖에서는 서로 보이지 않는다.

const DELAY = 150; // 이만큼 늦춰 그려서, 띄엄띄엄 오는 위치 사이를 매끄럽게 잇는다 (ms)
const LOST = 6000; // 이만큼 소식이 없으면 잠시 숨긴다 (ms)
const COLORS = ['#d9604c', '#d99a2b', '#4d9160', '#8a68b0', '#3f8fa8', '#c65f95', '#7d6a4f'];

function nameTag(name, color) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = 256; cv.height = 80;
  c.font = '700 42px Gaegu, "Malgun Gothic", sans-serif';
  const w = Math.min(248, c.measureText(name).width + 70), x = (256 - w) / 2;
  c.fillStyle = '#fffaf0';
  c.beginPath(); c.roundRect(x, 10, w, 60, 22); c.fill();
  c.fillStyle = color;
  c.beginPath(); c.arc(x + 27, 40, 9, 0, 7); c.fill();
  c.fillStyle = '#40394a'; c.textBaseline = 'middle';
  c.fillText(name, x + 46, 42);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, transparent: true, depthWrite: false }));
}

/** 같은 방 사람들의 캐릭터. 받은 위치를 살짝 늦춰 이어 그린다. */
export class Friends {
  /** cars: 이 배경에 서 있는 자동차들. 없으면 null */
  constructor(cars = null) {
    this.cars = cars; if (cars) cars.walkers = this;
    this.me = () => 0; this.myRide = () => 0; // 내 번호와, 내가 얻어 탄 차 주인의 번호 (main.js가 정한다)
    this.group = new THREE.Group(); this.list = new Map();
  }
  /** n번이 모는 차에 얻어 탄 사람들의 번호. 순서가 곧 자리라서 모든 화면에서 같다. */
  crew(n) { return [...[...this.list.values()].filter((f) => f.on === n).map((f) => f.n), ...(this.myRide() === n ? [this.me()] : [])].sort((a, b) => a - b); }
  get count() { return this.list.size; }
  /** 지금 보이는 사람들 */
  get here() { return [...this.list.values()].filter((f) => f.group.visible); }

  /** 새로 온 사람이면 true */
  hello(id, { look, crown, n, on = 0, wear = '' }) {
    let f = this.list.get(id);
    const isNew = !f;
    if (isNew) {
      const used = [...this.list.values()].map((o) => o.color);
      f = { id, color: COLORS.find((c) => !used.includes(c)) ?? COLORS[0], hero: new Hero(look), group: new THREE.Group(), buf: [], off: null, heard: 0, yaw: null, air: 0, held: 0, ride: 0, pitch: 0 };
      f.group.visible = false;
      f.group.add(f.hero.root);
      f.bubble = new Bubble(f.group);
      this.group.add(f.group);
      this.list.set(id, f);
    } else if (f.hero.id !== look) { f.hero.wear(look); f.hero.land(6); }
    f.hero.setCrown(crown);
    f.n = n; f.on = on; f.hero.dress(wear);
    this.#label();
    return isNew;
  }

  /** 같은 캐릭터가 둘 이상이면 이름 뒤에 번호를 붙인다 */
  #label() {
    const seen = {};
    for (const f of this.list.values()) {
      const base = f.hero.look.name, n = (seen[base] = (seen[base] ?? 0) + 1), name = n > 1 ? `${base} ${n}` : base;
      if (f.name === name) continue;
      f.name = name;
      this.#dropTag(f);
      f.tag = nameTag(name, f.color);
      f.group.add(f.tag);
    }
  }
  #dropTag(f) { if (f.tag) { f.group.remove(f.tag); f.tag.material.map.dispose(); f.tag.material.dispose(); } }

  state(id, s, now = performance.now()) {
    const f = this.list.get(id);
    if (!f) return;
    const last = f.buf.at(-1), d = now - s.t;
    // 상대 시계와의 차이. 가장 빨리 도착한 메시지를 기준으로 삼고 조금씩 따라간다.
    if (f.off === null || Math.abs(d - f.off) > 2500) { f.off = d; f.buf.length = 0; }
    else if (last && s.t <= last.t) return;
    f.off = Math.min(f.off + 0.5, d);
    f.heard = now;
    f.buf.push(s);
    if (f.buf.length > 40) f.buf.shift();
  }

  remove(id) {
    const f = this.list.get(id);
    if (!f) return null;
    this.#ride(f, 0);
    this.#dropTag(f);
    f.bubble.dispose();
    f.hero.hold(null);
    f.hero.dispose();
    this.group.remove(f.group);
    this.list.delete(id);
    this.#label();
    return f.name;
  }
  clear() { for (const id of [...this.list.keys()]) this.remove(id); }

  /** 자동차에 타거나(종류 + 1) 내린다(0) */
  #ride(f, ride) {
    if (f.car) { f.group.remove(f.car); f.car = null; }
    if (f.lent) { this.cars.giveBack(f.lent, f.group.position, f.yaw ?? 0); f.lent = null; }
    f.ride = ride;
    f.hero.root.position.set(0, 0, 0); f.hero.root.rotation.x = 0;
    if (!ride) return;
    f.car = carMesh(ride - 1);
    f.car.rotation.order = 'YXZ';
    f.group.add(f.car);
    f.lent = this.cars?.lend(ride - 1, f.group.position) ?? null;
  }
  emote(id, i) { const f = this.list.get(id); if (f) { f.hero.play(i); f.bubble.show(i); } return f; }
  say(id, text) { const f = this.list.get(id); f?.bubble.say(text); return f; }

  showTags(on) { for (const f of this.list.values()) { if (f.tag) f.tag.visible = on; if (!on) f.bubble.sprite.visible = false; } }

  update(dt, camera, calm, y = 0, now = performance.now()) {
    for (const f of this.list.values()) {
      f.group.visible = f.buf.length > 0 && now - f.heard < LOST && (f.buf.at(-1).y > INDOORS) === (y > INDOORS);
      if (!f.group.visible) { f.yaw = null; continue; }
      const at = now - f.off - DELAY;
      while (f.buf.length > 1 && f.buf[1].t <= at) f.buf.shift();
      const a = f.buf[0], b = f.buf[1] ?? a;
      // 한동안 멈춰 있다가 움직이면, 쉬던 시간이 아니라 마지막 한 걸음만 잇는다
      const from = Math.max(a.t, b.t - DELAY);
      let k = b === a ? 1 : clamp((at - from) / Math.max(b.t - from, 1), 0, 1);
      if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 12) k = k < 1 ? 0 : 1; // 순간 이동은 잇지 않는다
      const mix = (key) => lerp(a[key], b[key], k), s = k > 0.5 ? b : a, p = f.group.position, ride = s.ride <= CAR_KINDS.length ? s.ride : 0;
      if (f.ride && f.ride !== ride) this.#ride(f, 0); // 내린 자리는 옮기기 전의 위치
      p.set(mix('x'), mix('y'), mix('z'));
      if (f.ride !== ride) this.#ride(f, ride);
      const yaw = a.yaw + wrapAngle(b.yaw - a.yaw) * k;
      f.yaw = f.yaw === null ? yaw : f.yaw + wrapAngle(yaw - f.yaw);
      f.hero.root.rotation.y = f.yaw;
      const vy = mix('vy');
      if (s.grounded && f.air < -4) f.hero.land(-f.air);
      f.air = s.grounded ? 0 : Math.min(f.air, vy);
      f.hero.update(dt, { speed: ride ? 0 : mix('speed'), vy, yaw: f.yaw, grounded: s.grounded, swim: s.swim, glide: s.glide, sit: s.sit || !!ride, write: s.write, calm });
      if (f.car) {
        const run = Math.hypot(b.x - a.x, b.z - a.z), v = mix('speed');
        f.pitch = damp(f.pitch, run > 0.15 ? -Math.atan2(b.y - a.y, run) : f.pitch, 8, dt);
        f.car.rotation.set(f.pitch, f.yaw, 0);
        for (const w of f.car.userData.wheels) w.rotation.x += (v * dt) / 0.38;
        f.hero.root.position.set(...seatOf(ride - 1)).applyEuler(f.car.rotation);
        f.v = v; f.spin = ((f.spin ?? 0) + v * dt * 1.5) % 6.2832;
        if (isBike(ride - 1)) pedal(f.hero, f.spin);
      }
      // 이름표는 멀어져도 읽을 수 있게 조금씩 커진다
      if (f.held !== s.held) { f.held = s.held; f.hero.hold(s.held ? blockMesh(s.held - 1) : null); }
      const far = camera.position.distanceTo(p);
      const size = clamp(camera.position.distanceTo(p) * 0.085, 0.75, 6);
      f.tag.scale.set(size * 1.6, size * 0.5, 1);
      f.tag.position.y = (s.glide ? 2.85 : 2.25) - (s.sit ? 0.2 : 0) + (ride ? 0.35 : 0) + size * 0.2;
      f.bubble.update(dt, f.tag.position.y + size * 0.22, far, calm);
    }
  }

  /** 얻어 탄 친구들을 차 위의 자리로 옮긴다. 차들이 모두 움직인 다음에 부른다. */
  seatGuests() {
    for (const f of this.list.values()) {
      if (!f.on && !f.seated) continue;
      const mine = f.on === this.me(), host = mine ? null : [...this.list.values()].find((o) => o.n === f.on), car = !f.on || !f.group.visible ? null : mine ? this.cars?.now?.mesh : host?.group.visible && host.car;
      const kind = mine ? this.cars?.now?.kind : (host?.ride ?? 0) - 1, seat = car && GUESTS[kind]?.[this.crew(f.on).indexOf(f.n)];
      if (!seat) { if (f.seated) { f.seated = false; f.hero.root.rotation.set(0, f.yaw ?? 0, 0); } continue; }
      f.seated = true;
      car.updateWorldMatrix(true, false);
      f.group.position.set(...seat).applyMatrix4(car.matrixWorld);
      car.getWorldQuaternion(f.hero.root.quaternion);
      if (kind === 7) pedal(f.hero, mine ? this.cars.spin ?? 0 : host.spin ?? 0);
    }
  }
}
