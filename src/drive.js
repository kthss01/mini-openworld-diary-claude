import * as THREE from 'three';
import { paint, merge, clamp, damp, lerp, smoothstep, wrapAngle } from './util.js';

// 자동차마다 다른 성격, 그리고 운전할 때의 속도, 흔들림, 카메라, 엔진 소리. 부딪힘과 타고 내리기는 car.js가 맡는다.

/**
 * cruise: 그냥 달릴 때, top: Shift를 누를 때의 빠르기(m/s), gas: 붙는 힘, brake: 멈추는 힘, coast: 발을 뗐을 때 느려지는 정도,
 * turn: 잘 도는 정도, grip: 길을 붙잡는 힘(작으면 미끄러진다), rough: 풀밭에서 남는 빠르기, shove: 빈 차를 미는 힘, bounce·soft·lean: 통통거림·앞뒤 숙임·기울기, hz·rev·wave·vol·putt: 엔진 소리
 */
export const FEEL = [
  { line: '통통 튀는 만능 꼬마차', color: '#e0705d', cruise: 10, top: 14.5, gas: 7.5, brake: 18, coast: 0.9, turn: 1, grip: 11, rough: 0.78, shove: 1.8, bounce: 1, soft: 1, lean: 1, hz: 46, rev: 6.5, wave: 'triangle', vol: 1, putt: 0 },
  { line: '느릿느릿, 좁은 골목도 휙', color: '#7cc2ac', cruise: 7, top: 10, gas: 5, brake: 16, coast: 1.2, turn: 1.45, grip: 16, rough: 0.8, shove: 1.8, bounce: 0.25, soft: 0.7, lean: 0.6, hz: 62, rev: 4, wave: 'triangle', vol: 1, putt: 7 },
  { line: '묵직하고, 풀밭에서도 씩씩하게', color: '#ef9a5a', cruise: 9.5, top: 15, gas: 4.4, brake: 12, coast: 0.6, turn: 0.8, grip: 9, rough: 1, shove: 3.6, bounce: 0.15, soft: 1.7, lean: 1.5, hz: 31, rev: 4.6, wave: 'sawtooth', vol: 0.6, putt: 0 },
  { line: '가장 빠르고, 둥실둥실 미끄러져요', color: '#8fb7e0', cruise: 11, top: 16.5, gas: 6.5, brake: 11, coast: 0.42, turn: 1, grip: 3, rough: 0.9, shove: 1.8, bounce: 0, soft: 1.2, lean: 2, hz: 98, rev: 7, wave: 'sine', vol: 1.1, putt: 0 },
  { line: '골목을 요리조리, 가볍게 통통', color: '#5b9aa0', cruise: 8.5, top: 13, gas: 8, brake: 19, coast: 1, turn: 1.35, grip: 14, rough: 0.7, shove: 1.2, bounce: 0.5, soft: 0.8, lean: 2.6, hz: 74, rev: 8, wave: 'triangle', vol: 0.8, putt: 9 },
  { line: '느긋하고 듬직한 동네 한 바퀴', color: '#5fa877', cruise: 8, top: 12, gas: 3.6, brake: 12, coast: 0.6, turn: 0.78, grip: 12, rough: 0.75, shove: 3.6, bounce: 0.1, soft: 1.5, lean: 1.2, hz: 28, rev: 4, wave: 'sawtooth', vol: 0.7, putt: 0 },
  { line: '바람을 가르며, 뒤에 친구 한 명', color: '#f2b63c', cruise: 6.8, top: 11, gas: 6, brake: 16, coast: 0.55, turn: 1.5, grip: 15, rough: 0.72, shove: 0.8, bounce: 0.2, soft: 0.6, lean: 3, hz: 90, rev: 3, wave: 'triangle', vol: 0, putt: 0 },
  { line: '둘이 함께 밟으면 더 신나요', color: '#5b8fc9', cruise: 7.4, top: 12.5, gas: 5, brake: 14, coast: 0.45, turn: 1.1, grip: 14, rough: 0.72, shove: 0.8, bounce: 0.2, soft: 0.6, lean: 2.4, hz: 90, rev: 3, wave: 'triangle', vol: 0, putt: 0 },
];
/** 성격을 적어 두지 않은 탈것은 통통이처럼 움직인다 */
export const feelOf = (kind) => FEEL[kind] ?? FEEL[0];

/** 막 탔을 때 */
export function climbIn(c) {
  Object.assign(c, { slip: 0, touch: 0, hold: 0, pull: 0, braking: false, nod: 0, hop: 0, was: 0, swing: 1.1, far: 0, land: 1, look: 0 });
  c.cam.idle = 2;
}

/** 한 걸음 굴린다. go: 앞(1)이나 뒤(-1)로 밟은 정도 */
export function roll(c, go, dt) {
  const s = c.state, p = s.pos, f = feelOf(c.now.kind), side = c.input.axis().x, boost = c.input.run;
  // 풀밭에서는 느려진다. 자주 볼 필요는 없다.
  if ((c.look -= dt) <= 0) { c.look = 0.1; c.ground = c.T.pathAt(p.x, p.z) < 0.4 && c.props.floorAt(p.x, p.z, p.y + 0.4) < p.y - 0.2 ? f.rough : 1; }
  c.land = damp(c.land, c.ground, 3, dt);
  const top = (boost ? f.top : f.cruise) * c.land * Math.abs(go);
  c.pull = damp(c.pull, go > 0.05 ? 1 : 0.35, 4, dt); // 부드럽게 출발
  c.braking = c.stopping || (go < -0.05 && c.v > 0.3) || (go > 0.05 && c.v < -0.3);
  if (go > 0.05) {
    if (c.v < 0) c.v = Math.min(0, c.v + f.brake * dt);
    else if (c.v < top) c.v = Math.min(top, c.v + f.gas * (boost ? 1.3 : 1) * c.pull * (1.3 - 0.8 * (c.v / top)) * dt); // 빨라질수록 천천히 붙는다
    else c.v = damp(c.v, top, 1.6, dt);
  } else if (go < -0.05) {
    // 먼저 멈추고, 멈춘 뒤에도 계속 밟고 있으면 뒤로 간다
    if (c.v > 0) { c.v = Math.max(0, c.v - f.brake * dt); c.hold = 0.18; }
    else if ((c.hold -= dt) <= 0) c.v = Math.max(c.v - 5 * dt, 4.8 * go);
  } else {
    c.v = damp(c.v, 0, c.stopping ? 5 : f.coast, dt);
    c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 0.7 * dt); // 끝에서 스르르 기어가지 않고 멈춘다
  }
  // 핸들은 빨리 달릴수록 덜 꺾인다. 벽에 코를 댄 채로도 돌릴 수 있어야 빠져나온다.
  c.steer = damp(c.steer, side, Math.abs(side) > 0.1 ? 5.5 : 9, dt);
  c.touch = Math.max(0, c.touch - dt);
  const fast = Math.abs(c.v), bite = Math.max(clamp(fast / 3.5, 0, 1), c.touch > 0 && Math.abs(go) > 0.05 ? 0.55 : 0);
  const spin = c.steer * (Math.sign(c.v) || Math.sign(go)) * bite * lerp(2, 1.12, clamp(fast / 14, 0, 1)) * f.turn * (c.braking ? 1.12 : 1) * dt;
  s.yaw -= spin;
  c.slip = damp(c.slip + c.v * spin, 0, f.grip, dt); // 도는 동안 바깥으로 밀린다
  const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
  p.x += (sn * c.v + cs * c.slip) * dt; p.z += (cs * c.v - sn * c.slip) * dt;
}

/** 세워 둔 빈 차에 닿으면 막히지 않고 스르르 밀어낸다. 그 뒤가 벽이나 나무이면 밀리지 않는다. */
export function nudge(c, dt) {
  const s = c.state, p = s.pos, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
  for (const q of c.list) {
    if (q === c.now || q.lent || Math.abs(q.y - p.y) > 1 || Math.hypot(q.x - p.x, q.z - p.z) > 4) continue;
    let dx = 0, dz = 0, deep = 0;
    for (const k of [0.8, -0.8]) for (const h of q.hit) {
      const x = h.x - p.x - sn * k, z = h.z - p.z - cs * k, d = Math.hypot(x, z), over = h.r + 0.98 - d;
      if (over > deep) { deep = over; dx = x / d; dz = z / d; }
    }
    if (!deep) continue;
    deep = Math.min(deep, 0.15) + 0.001;
    const y = c.floor(q.x + dx * deep, q.z + dz * deep, q.y + 0.4);
    q.hit.forEach((h) => { h.off = true; });
    const free = y > 0.55 && Math.abs(y - q.y) < 0.4 && q.hit.every((h) => { _v.set(h.x + dx * deep, q.y, h.z + dz * deep); const { x, z } = _v; c.col.resolve(_v, 0.9); return Math.hypot(_v.x - x, _v.z - z) < 0.004; });
    q.hit.forEach((h) => { h.off = false; });
    c.touch = 0.25;
    if (!free) continue;
    c.giveBack(q, { x: q.x + dx * deep, y: q.y, z: q.z + dz * deep }, q.yaw);
    const into = (sn * dx + cs * dz) * Math.sign(c.v), max = feelOf(c.now.kind).shove;
    if (into < 0.2 || Math.abs(c.v) < max) continue;
    if (Math.abs(c.v) * into > 4 && c.shake < 0.3) { c.sound.puff(180, 0.18, 0.25); c.shake = 1; }
    c.v = damp(c.v, Math.sign(c.v) * max, 14 * into, dt);
  }
}
const _v = new THREE.Vector3();

/** 차체의 흔들림: 출발하고 멈출 때의 숙임, 통통거림, 기울기 */
export function pose(c, body, dt) {
  const f = feelOf(c.now.kind), t = performance.now() / 1000, push = (c.v - c.was) / Math.max(dt, 1e-3), fast = Math.abs(c.v);
  c.was = c.v;
  c.nod = damp(c.nod, clamp(-push * 0.0042 * f.soft, -0.05, 0.06), 7, dt);
  c.hop += Math.min(fast, 9) * 0.95 * dt;
  body.position.y = Math.sin(t * (fast > 0.3 ? 30 : 45)) * 0.005 - c.shake * 0.05 + Math.abs(Math.sin(c.hop)) * 0.075 * f.bounce * smoothstep(1, 7, fast) + (f.wave === 'sine' ? 0.05 + Math.sin(t * 1.9) * 0.035 : 0);
  body.rotation.x = c.nod;
  body.rotation.z = c.steer * clamp(c.v / 14, -1, 1) * 0.05 * f.lean;
  c.stopLamp.visible = c.braking && ![4, 6, 7].includes(c.now.kind); // 스쿠터와 자전거는 등 자리가 달라 켜지 않는다
  c.stopLamp.position.z = c.now.kind === 5 ? -0.31 : 0;
}

/** 운전하는 동안의 카메라. main.js의 카메라가 바라볼 방향과 거리만 살짝 민다. */
export function chase(c, dt) {
  const { cam, state: s } = c;
  if (s.paused || !s.playing) return;
  const back = s.viewYaw + Math.PI;
  if (cam.idle < 0.05) c.swing = 0; // 직접 돌리면 그대로 따른다
  if (c.swing > 0) { // 막 탔을 때 차 뒤로 돌아간다
    c.swing -= dt;
    cam.toYaw += wrapAngle(back - cam.toYaw) * (1 - Math.exp(-4.5 * dt));
    cam.toPitch = damp(cam.toPitch, 0.27, 4, dt);
  } else if (cam.idle > 1.1 && c.v > 0.5) cam.toYaw += Math.sin(back - c.steer * 0.26 - cam.toYaw) * 1.9 * smoothstep(0.5, 6, c.v) * dt; // 도는 쪽을 조금 내다본다
  const far = damp(c.far, Math.max(0, c.v) * 0.13 + (c.v < -0.8 ? 1.6 : 0), 1.8, dt); // 빠르거나 뒤로 갈 때는 조금 물러난다
  cam.want += far - c.far; c.far = far;
}

/** 멈출 때 켜지는 빨간 불 */
export function brakeLamp() {
  const m = new THREE.Mesh(merge([-1, 1].map((s) => paint(new THREE.IcosahedronGeometry(1, 1), '#fff', { p: [s * 0.62, 0.76, -1.64], s: [0.16, 0.115, 0.06] }))), new THREE.MeshBasicMaterial({ color: '#ff5a3c', fog: false }));
  m.visible = false;
  return m;
}

// ── 엔진 소리 ───────────────────────────
export function engineOn(sound, kind) {
  const c = sound.ctx;
  if (!c) return null;
  const f = feelOf(kind), o = c.createOscillator(), low = c.createBiquadFilter(), g = c.createGain(), eng = { f, o, g, all: [o] };
  o.type = f.wave; o.frequency.value = f.hz; low.type = 'lowpass'; low.frequency.value = 260; g.gain.value = 0;
  o.connect(low).connect(g).connect(sound.out); o.start();
  if (f.putt) { // 통, 통, 통
    const p = c.createOscillator(), d = c.createGain();
    p.type = 'square'; p.frequency.value = f.putt; d.gain.value = 0.02; p.connect(d).connect(g.gain); p.start();
    eng.putt = p; eng.all.push(p);
  }
  return eng;
}
export function engineRun({ f, o, g, putt }, sound, v, quiet) {
  const t = sound.ctx.currentTime;
  o.frequency.setTargetAtTime(f.hz + v * f.rev, t, 0.08);
  putt?.frequency.setTargetAtTime(f.putt + v * 0.9, t, 0.1);
  g.gain.setTargetAtTime(quiet ? 0 : (0.035 + v * 0.0035) * f.vol, t, 0.1);
}
export function engineOff({ g, all }, sound) {
  const t = sound.ctx.currentTime;
  g.gain.setTargetAtTime(0, t, 0.08);
  for (const o of all) o.stop(t + 0.5);
}
