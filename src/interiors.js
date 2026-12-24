import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from './util.js';
import { buildRoom, glowMat, viewMat } from './rooms.js';

// 문으로 드나드는 규칙과 방 안에서의 바닥, 벽, 카메라, 빛. 방의 생김새는 rooms.js에 있다.
export const ROOM_Y = 150; // 방은 건물 바로 위 하늘에 떠 있고, 들어가 있는 동안에만 장면에 넣는다
const isGames = (v) => typeof v === 'string' && v.startsWith('games'); // 게임 방 건물은 문과 로비를 스스로 맡는다
const TALL = 1.9, NEAR = 1.5;
const OUT = 0.26, HOLD = 0.08, BACK = 0.34; // 화면이 어두워졌다 밝아지는 시간(초)

export class Interiors {
  /**
   * props.doors: { id, name, x, z, yaw, room }[]
   * hero, keep: 방 안에서도 보여야 하는 장면 속 물체들, ground(x, z): 바깥 바닥 높이
   */
  constructor({ scene, props, state, cam, sky, sound, hero, keep, ground, toast }) {
    Object.assign(this, { scene, props, state, cam, sky, sound, hero, ground, toast });
    state.room = null;
    this.rooms = new Map(); // 방 종류 → 만들어 둔 방. 같은 종류의 문들은 하나를 함께 쓴다.
    this.door = this.room = this.action = this.trip = null;
    this.hidden = [];
    this.reach = 9;
    this.fall = 0;
    // 등불은 모닥불 빛을 빌려 쓴다. 빛의 개수가 바뀌면 모든 재질을 다시 준비하느라 화면이 멈칫하기 때문이다.
    this.lamp = props.fire ?? new THREE.PointLight('#ffb871', 0, 22, 1.5);
    this.lampHome = { at: this.lamp.position.clone(), color: this.lamp.color.clone() };
    scene.add(this.lamp);
    this.keep = new Set([hero, ...keep, sky.light, sky.light.target, sky.hemi, this.lamp]);
    this.veil = document.createElement('div');
    this.veil.style.cssText = 'position:fixed;inset:0;z-index:2;background:#38313f;opacity:0;pointer-events:none';
    document.body.append(this.veil);
  }

  get doors() { return (this.props.doors ?? []).filter((d) => !isGames(d.id) && !isGames(d.room)); }
  /** 지금 있는 방의 이름 */
  get name() { return this.door?.name ?? null; }

  // ── 드나들기 ───────────────────────────
  /** 화면을 잠깐 가리고, 다 가려진 순간에 fn을 부른다. */
  #blink(fn) { this.trip = { t: 0, fn }; this.action = null; }

  enter(door, before = null) {
    this.sound.puff(520, 0.22, 0.14); this.sound.tone(294, { dur: 0.25, vol: 0.06, type: 'triangle', to: 392 });
    this.#blink(() => {
      before?.(); this.warp(door.id);
      const [x, z] = this.room.door, p = this.#world(x, z + 3.2);
      this.#stand(p.x, ROOM_Y, p.z, door.yaw, door.yaw + Math.PI, 0.4);
    });
  }
  /** to: 들어온 문이 아닌 다른 문으로 나갈 때 (지하철역의 여러 출구) */
  exit(to = this.door) {
    const d = to;
    this.sound.puff(420, 0.22, 0.14); this.sound.tone(392, { dur: 0.25, vol: 0.06, type: 'triangle', to: 294 });
    this.#blink(() => {
      this.warp(null);
      this.#stand(d.x, this.ground(d.x, d.z), d.z, d.yaw + Math.PI, this.outlook(d), 0.22);
    });
  }
  /** 지도에서 고른 곳으로 순간 이동. before(): 화면이 가려진 순간에 먼저 할 일(차에서 내리기), at(): 설 자리 [x, y, z, yaw] */
  hop(before, at) {
    this.sound.puff(700, 0.3, 0.14); this.sound.tone(392, { dur: 0.35, vol: 0.06, type: 'triangle', to: 784 });
    this.#blink(() => {
      before(); this.warp(null);
      const [x, y, z, yaw] = at();
      let best = yaw + Math.PI, far = 0;
      for (const a of [Math.PI, 2.5, -2.5, 1.8, -1.8, 1.1, -1.1]) { const n = this.open?.({ x, z }, yaw + a) ?? 9; if (n > far + 1) { far = n; best = yaw + a; } }
      this.#stand(x, y, z, yaw, best, 0.26);
    });
  }
  /** 문을 나설 때 카메라가 설 쪽. 벽이나 간판에 박히지 않게 가장 트인 쪽을 고른다. */
  outlook(d) {
    let best = d.yaw + 1.2, far = 0;
    for (const a of [1.7, -1.7, 2.2, -2.2, 1.3, -1.3, Math.PI]) { const n = this.open?.(d, d.yaw + a) ?? 0; if (n > far + 0.6) { far = n; best = d.yaw + a; } }
    return best;
  }
  /** 침대에서 자기. 밤이면 아침까지, 낮이면 밤까지. */
  sleep() {
    const s = this.state, night = s.hour >= 19 || s.hour < 5.5;
    this.sound.tone(392, { dur: 1.4, vol: 0.06, to: 196 });
    this.#blink(() => {
      if (night && s.hour >= 19) s.day++;
      s.hour = night ? 6.8 : 19.6;
      s.sit = false;
      this.toast(night ? '잘 잤다!' : '푹 자고 일어났다', night ? '이불에서 햇볕 냄새가 난다. 오늘은 어디로 가 볼까.' : '눈을 떠 보니 창밖이 어둡다. 밤에만 만날 수 있는 것들이 있을지도.');
    });
    this.trip.hold = 0.9;
  }

  #stand(x, y, z, yaw, camYaw, pitch) {
    const s = this.state, c = this.cam;
    s.pos.set(x, y, z); s.pos.yV = 0; s.vel.set(0, 0, 0);
    Object.assign(s, { yaw, viewYaw: yaw, yawV: 0, lift: 0, grounded: true, swim: false, glide: false, sit: false, observing: 0 });
    s.view.copy(s.pos);
    Object.assign(c, { yaw: camYaw, toYaw: camYaw, yawV: 0, pitch, toPitch: pitch, pitchV: 0, idle: 0, room: 1 });
    c.at.set(x, y + 1.25, z); c.atV.set(0, 0, 0);
    this.reach = 9;
  }

  /** 바로 그 방(문의 id) 또는 바깥(null)으로 장면을 바꾼다. 캐릭터 위치는 부른 쪽이 정한다. */
  warp(id) {
    const door = this.doors.find((d) => d.id === id) ?? null;
    if (door === this.door) return;
    if (this.room) this.#close();
    this.door = door;
    this.state.room = door?.id ?? null;
    this.action = null;
    if (door) this.#open(door);
  }
  #open(door) {
    if (!this.rooms.has(door.room)) this.rooms.set(door.room, buildRoom(door.room));
    const r = this.room = this.rooms.get(door.room), g = r.group, L = this.sky.light, cam = L.shadow.camera;
    g.rotation.y = door.yaw;
    const o = this.#turn(-r.door[0], -r.door[1]);
    g.position.set(door.x + o.x, ROOM_Y, door.z + o.z);
    // 바깥은 통째로 숨긴다. 등대처럼 창이 트인 방에서는 하늘만 남긴다.
    this.hidden = this.scene.children.filter((c) => c.visible && !this.keep.has(c) && !(r.open && (c === this.sky.dome || c === this.sky.stars)));
    for (const c of this.hidden) c.visible = false;
    this.scene.add(g);
    this.was = { side: cam.right, bias: L.shadow.normalBias, ground: this.sky.hemi.groundColor.clone(), bg: this.scene.background };
    this.#shadow(11, 0.03);
    this.sky.hemi.groundColor.set('#d8c2a8');
    this.scene.background = BACKDROP;
    this.fall = 0;
  }
  #close() {
    this.scene.remove(this.room.group);
    for (const c of this.hidden) c.visible = true;
    this.hidden = [];
    this.hero.visible = true;
    this.#shadow(this.was.side, this.was.bias);
    this.sky.hemi.groundColor.copy(this.was.ground);
    this.scene.background = this.was.bg;
    this.lamp.position.copy(this.lampHome.at);
    this.lamp.color.copy(this.lampHome.color);
    this.room = null;
  }
  #shadow(side, bias) {
    const c = this.sky.light.shadow.camera;
    c.left = c.bottom = -side; c.right = c.top = side;
    c.updateProjectionMatrix();
    this.sky.light.shadow.normalBias = bias;
  }

  /** 저장할 위치. 안에 있을 때는 문 앞. */
  savePos() {
    const d = this.door;
    return d ? [d.x, this.ground(d.x, d.z), d.z] : this.state.pos.toArray();
  }
  /** 친구가 보낸 상태로 어느 방에 있는지 알아낸다. room이 없으면 높이와 위치로 짐작한다. */
  roomOf(s) {
    if (s.room !== undefined) return s.room;
    if (s.y < ROOM_Y - 5) return null;
    let best = null, bd = 16;
    for (const d of this.doors) { const q = Math.hypot(d.x - s.x, d.z - s.z); if (q < bd) { best = d.id; bd = q; } }
    return best;
  }

  // ── 방 좌표 ↔ 세계 좌표 ───────────────────────────
  #turn(x, z) { const c = Math.cos(this.door.yaw), s = Math.sin(this.door.yaw); return { x: x * c + z * s, z: -x * s + z * c }; }
  #world(x, z) { const g = this.room.group.position, o = this.#turn(x, z); return { x: g.x + o.x, z: g.z + o.z }; }
  #local(x, z) {
    const g = this.room.group.position, c = Math.cos(this.door.yaw), s = Math.sin(this.door.yaw), dx = x - g.x, dz = z - g.z;
    return { x: dx * c - dz * s, z: dx * s + dz * c };
  }

  // ── 걷기 (방 안이 아니면 null이나 false를 돌려준다) ───────────────────────────
  floorAt(pos) {
    if (!this.room) return null;
    const l = this.#local(pos.x, pos.z);
    return ROOM_Y + this.room.floorAt(l.x, l.z, pos.y - ROOM_Y);
  }
  resolve(pos, radius) {
    const R = this.room, s = this.state;
    if (!R) return false;
    const l = this.#local(pos.x, pos.z), y = pos.y - ROOM_Y;
    R.push(l, y, radius);
    R.keepIn(l, radius);
    const w = this.#world(l.x, l.z);
    pos.x = w.x; pos.z = w.z;
    // 천장에 머리를 부딪히면 거기서 멈춘다
    const roof = R.roofAt(l.x, l.z, y + 1) - TALL;
    if (y > roof && s.vel.y > 0) { pos.y = ROOM_Y + roof; s.vel.y = 0; }
    // 침대처럼 푹신한 곳에 내려앉으면 통통 튄다
    if (s.grounded) {
      if (this.fall < -3.5 && R.bouncy(l.x, l.z, y)) {
        s.vel.y = Math.min(-this.fall * 0.86, 9.6); s.grounded = false; pos.y += 0.02;
        this.sound.tone(180, { dur: 0.22, vol: 0.09, type: 'triangle', to: 340 });
      }
      this.fall = 0;
    } else this.fall = s.vel.y;
    return true;
  }

  // ── 카메라 ───────────────────────────
  /** 방 안에서는 벽 앞에서 멈추고, 너무 가까워지면 그만큼 위로 올라가 내려다본다. 좌우 방향은 그대로 둔다. */
  frame(camera, at, dt) {
    const R = this.room, eye = camera.position;
    if (!R) return;
    const a = this.#local(at.x, at.z), ay = at.y - ROOM_Y;
    R.pushOut(a, ay, 0.25);
    R.keepIn(a, 0.42);
    const w = this.#world(a.x, a.z), sx = Math.sin(this.cam.yaw), sz = Math.cos(this.cam.yaw), h = Math.max(Math.hypot(eye.x - at.x, eye.z - at.z), 0.01);
    const c = Math.cos(this.door.yaw), s = Math.sin(this.door.yaw), dx = sx * c - sz * s, dz = sx * s + sz * c;
    const rise = eye.y - at.y, wall = R.toWall(a, dx, dz, 0.4);
    at.x = w.x; at.z = w.z;
    let free = Math.min(h, wall);
    for (let q = 0.45; q < free; q += 0.12) if (R.hit(a.x + dx * q, ay + (rise * q) / h, a.z + dz * q)) { free = Math.max(0.3, q - 0.3); break; }
    this.reach = damp(this.reach, free, free < this.reach ? 16 : 3, dt);
    const lag = Math.min(this.reach, wall, h);
    if (lag > free && R.hit(a.x + dx * lag, ay + (rise * lag) / h, a.z + dz * lag)) this.reach = free; // 빨리 돌릴 때 물건 속을 지나지 않게
    const d = Math.min(this.reach, wall, h), want = Math.min(3.4, Math.hypot(h, rise)), up = Math.sqrt(Math.max(0, want * want - d * d));
    let y = (rise * d) / h;
    const near = clamp((up / want) * 1.6, 0, 1) * (up / want);
    y += Math.max(0, up - y) * clamp((up / want) * 1.6, 0, 1);
    const ex = a.x + dx * d, ez = a.z + dz * d;
    eye.set(at.x + sx * d, ROOM_Y + clamp(ay + y, 0.35, Math.min(R.eyeTop, R.roofAt(ex, ez, ay) - 0.25)), at.z + sz * d);
    // 벽에 등을 대고 있을 때는 발밑만 보이지 않게 방 안쪽을 함께 본다
    camera.lookAt(at.x - sx * near * 1.15, at.y, at.z - sz * near * 1.15);
    this.hero.visible = eye.distanceTo(at) > 0.8; // 천장과 벽 사이에 끼어 코앞까지 왔을 때
  }

  // ── 빛 ───────────────────────────
  /** sky.update 뒤에 부른다. 방 안에서는 해 대신 천장 쪽의 부드러운 빛으로 바꾼다. */
  light(time) {
    const R = this.room, S = this.sky, n = S.night;
    if (!R) return;
    const g = R.group.position, d = this.#turn(-0.42, -0.5);
    S.light.target.position.set(g.x, ROOM_Y, g.z);
    S.light.position.set(g.x + d.x * 40, ROOM_Y + 40, g.z + d.z * 40);
    S.light.color.lerpColors(DAY, EVE, n);
    S.light.intensity = lerp(1.6, 1.15, n);
    S.hemi.color.lerpColors(AIR, AIR_EVE, n);
    S.hemi.intensity = lerp(1.75, 1.45, n);
    const L = R.lamp, p = this.#world(L.p[0], L.p[2]);
    this.lamp.position.set(p.x, ROOM_Y + L.p[1], p.z);
    this.lamp.color.set(L.color);
    this.lamp.intensity = (L.on ?? 1) * lerp(L.power * 0.22, L.power * 0.8, n) * (L.flicker ? 0.88 + Math.sin(time * 13) * 0.07 + Math.sin(time * 7.3) * 0.06 : 1);
    viewMat.color.lerpColors(WHITE, S.now.low, 0.3).lerp(NIGHT, n * 0.85);
    glowMat.color.setScalar(lerp(0.96, 1, n));
  }

  // ── 매 프레임 ───────────────────────────
  update(dt, time) {
    const T = this.trip, s = this.state;
    if (T) {
      T.t += dt;
      const hold = T.hold ?? HOLD;
      s.vel.x = s.vel.z = 0;
      if (T.fn && T.t >= OUT) { T.fn(); T.fn = null; T.t = OUT; }
      this.veil.style.opacity = T.t < OUT ? smoothstep(0, OUT, T.t) : 1 - smoothstep(OUT + hold, OUT + hold + BACK, T.t);
      if (T.t >= OUT + hold + BACK) { this.trip = null; this.veil.style.opacity = 0; }
    }
    if (this.room) for (const f of this.room.live) f(dt, time, this);
    this.action = this.trip?.fn || s.observing > 0 ? null : this.room ? this.#inside() : this.#outside();
  }
  #outside() {
    const s = this.state, p = s.pos;
    if (s.room || s.swim || !s.grounded) return null; // 게임 방처럼 다른 곳이 맡은 방에서는 나서지 않는다
    let best = null, bd = NEAR;
    for (const d of this.doors) {
      const q = Math.hypot(d.x - p.x, d.z - p.z);
      if (q < bd && Math.abs(this.ground(d.x, d.z) - p.y) < 1.5) { best = d; bd = q; }
    }
    return best && { label: `${best.name} 들어가기`, run: () => this.enter(best) };
  }
  #inside() {
    const s = this.state, l = this.#local(s.pos.x, s.pos.z), y = s.pos.y - ROOM_Y, face = s.yaw - this.door.yaw;
    const [ex, ez] = this.room.door;
    if (Math.hypot(l.x - ex, l.z - ez) < 1.4 && y < 1) return { label: '밖으로 나가기', run: () => this.exit() };
    let best = null, bs = 1e9;
    for (const q of this.room.spots) {
      if (q.seat && s.sit) continue;
      const dx = q.x - l.x, dz = q.z - l.z, d = Math.hypot(dx, dz);
      if (d > q.r || Math.abs(q.y - y) > 1.3) continue;
      const score = d / q.r - (d > 0.2 ? ((dx * Math.sin(face) + dz * Math.cos(face)) / d) * 0.45 : 0); // 바라보는 쪽을 먼저
      if (score < bs) { best = q; bs = score; }
    }
    if (!best) return null;
    return { label: typeof best.label === 'function' ? best.label(this) : best.label, run: () => (best.seat ? this.#sit(best) : best.run(this)) };
  }
  #sit(q) {
    const s = this.state, p = this.#world(q.x, q.z);
    s.pos.set(p.x, ROOM_Y + q.y, p.z); s.pos.yV = 0; s.vel.set(0, 0, 0);
    Object.assign(s, { yaw: this.door.yaw + q.yaw, yawV: 0, lift: 0, grounded: true, sit: true });
    this.sound.puff(300, 0.14, 0.12);
  }

  /** E나 안내 버튼. 할 일이 있었으면 true */
  use() {
    if (this.trip?.fn) return true;
    if (!this.action) return false;
    this.action.run();
    return true;
  }
}
const C = (h) => new THREE.Color(h);
const BACKDROP = C('#4a4152'), WHITE = C('#ffffff'), NIGHT = C('#4d5a94'), DAY = C('#fff1da'), EVE = C('#ffd6a6'), AIR = C('#f3ecea'), AIR_EVE = C('#cdb9cf');
