import * as THREE from 'three';
import { clamp, damp, lerp, merge, wrapAngle, paint, toon } from '../util.js';

// 두 게임과 로비가 함께 쓰는 것: 자리, 걷기와 부딪힘, 받은 값 검사, 위치 이어 그리기, 색종이.
export const BASE = 150; // 게임 방과 경기장은 섬에서 보이지 않는 이 높이에 있다
export const SITES = { games: [-260, -260], arena: [260, -260] }; // 로비, 경기장(한 번에 한 게임만 쓴다)
export const TEAMS = [{ color: '#e0705d', dark: '#a8402f', name: '산호' }, { color: '#4f86c6', dark: '#2f5f98', name: '하늘' }];
export const BODY = 0.36, GRAVITY = 23, JUMP = 8.6;

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
export const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
export const cube = (w, h, d, color, x, y, z, top = null, r = [0, 0, 0]) => paint(box(w, h, d), color, { p: [x, y, z], top, r });

/** 받은 숫자 묶음이 정해진 범위 안에 있는지. rule: [최소, 최대][] */
export function fits(d, rule) {
  if (!Array.isArray(d) || d.length !== rule.length) return false;
  for (let i = 0; i < rule.length; i++) if (!Number.isFinite(d[i]) || d[i] < rule[i][0] || d[i] > rule[i][1]) return false;
  return true;
}
export const isInt = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
export const r2 = (n) => Math.round(n * 100) / 100;

/** 네모난 바닥과 그 위의 네모 상자들. 좌표는 모두 경기장 가운데가 0이다. */
export class Ground {
  /** boxes: { x, z, w, d, h }[] */
  constructor(hx, hz, boxes = []) {
    this.hx = hx; this.hz = hz;
    this.boxes = boxes.map((b) => ({ ...b, x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 }));
  }
  push(b, r = BODY) {
    for (const q of this.boxes) {
      if (b.y > q.h - 0.3) continue;
      const cx = clamp(b.x, q.x0, q.x1), cz = clamp(b.z, q.z0, q.z1), dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-4) { b.x = cx + (dx / d) * r; b.z = cz + (dz / d) * r; continue; }
      // 상자 안으로 들어갔으면 가까운 옆면으로 나온다
      const out = [[b.x - q.x0, -1, 0], [q.x1 - b.x, 1, 0], [b.z - q.z0, 0, -1], [q.z1 - b.z, 0, 1]].sort((m, n) => m[0] - n[0])[0];
      if (out[1]) b.x = out[1] < 0 ? q.x0 - r : q.x1 + r; else b.z = out[2] < 0 ? q.z0 - r : q.z1 + r;
    }
    b.x = clamp(b.x, r - this.hx, this.hx - r);
    b.z = clamp(b.z, r - this.hz, this.hz - r);
  }
  floorAt(x, z, y) {
    let f = 0;
    for (const q of this.boxes) if (q.h > f && q.h <= y + 0.32 && x > q.x0 - 0.15 && x < q.x1 + 0.15 && z > q.z0 - 0.15 && z < q.z1 + 0.15) f = q.h;
    return f;
  }
  /** 선분이 처음 닿는 곳: { t: 0..1, n: [x, y, z] } 또는 null */
  hit(ax, ay, az, bx, by, bz) {
    let best = null;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    for (const q of this.boxes) {
      let t0 = 0, t1 = 1, n = null, miss = false;
      for (const [o, d, lo, hi, axis] of [[ax, dx, q.x0, q.x1, 0], [ay, dy, 0, q.h, 1], [az, dz, q.z0, q.z1, 2]]) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { miss = true; break; } continue; }
        let a = (lo - o) / d, b = (hi - o) / d;
        if (a > b) [a, b] = [b, a];
        if (a > t0) { t0 = a; n = [0, 0, 0]; n[axis] = -Math.sign(d); }
        t1 = Math.min(t1, b);
        if (t0 > t1) { miss = true; break; }
      }
      if (!miss && n && (!best || t0 < best.t)) best = { t: t0, n };
    }
    const wall = (o, d, lim, n) => { const t = (Math.sign(d) * lim - o) / d; if (d && t >= 0 && t <= 1 && (!best || t < best.t)) best = { t, n }; };
    wall(ax, dx, this.hx, [-Math.sign(dx), 0, 0]);
    wall(az, dz, this.hz, [0, 0, -Math.sign(dz)]);
    if (dy < 0 && by <= 0 && ay > 0) { const t = ay / -dy; if (!best || t < best.t) best = { t, n: [0, 1, 0] }; }
    return best;
  }
}

export const newBody = (x = 0, z = 0, yaw = 0) => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, speed: 0, grounded: true, fell: 0 });

/** 한 사람을 dt만큼 걷게 한다. want: { x, z(방향, 길이 1까지), top(속도), jump, face(없으면 가는 쪽) } */
export function walk(b, dt, want, ground) {
  b.fell = 0;
  for (let left = dt; left > 1e-6;) {
    const h = Math.min(left, 1 / 60), mag = Math.hypot(want.x, want.z), acc = b.grounded ? (mag > 0.1 ? 10 : 12) : 3.2;
    left -= h;
    b.vx = damp(b.vx, want.x * want.top, acc, h);
    b.vz = damp(b.vz, want.z * want.top, acc, h);
    const px = b.x, pz = b.z;
    b.x += b.vx * h; b.z += b.vz * h;
    const fx = b.x, fz = b.z;
    ground.push(b);
    if (b.x !== fx) b.vx = (b.x - px) / h;
    if (b.z !== fz) b.vz = (b.z - pz) / h;
    if (want.jump && b.grounded) { b.vy = JUMP; b.grounded = false; want.jump = false; b.hop = true; }
    const floor = ground.floorAt(b.x, b.z, b.y);
    if (b.grounded && floor < b.y - 0.05) b.grounded = false;
    if (b.grounded) b.y = floor;
    else {
      b.vy = Math.max(b.vy - GRAVITY * h, -24);
      b.y += b.vy * h;
      if (b.y <= floor) { b.fell = -b.vy; b.y = floor; b.vy = 0; b.grounded = true; }
    }
    const to = want.face ?? (mag > 0.1 ? Math.atan2(want.x, want.z) : null);
    if (to !== null) b.yaw += wrapAngle(to - b.yaw) * (1 - Math.exp(-14 * h));
  }
  b.speed = Math.min(Math.hypot(b.vx, b.vz), 15);
}

/** 띄엄띄엄 받은 값들을 시간 순서로 두고 그 사이를 잇는다. 값은 숫자 배열이고 angle번째는 각도. */
export class Track {
  constructor(angle = -1) { this.list = []; this.angle = angle; }
  clear() { this.list.length = 0; }
  push(t, v) {
    const last = this.list.at(-1);
    if (last && t <= last.t) return;
    this.list.push({ t, v });
    if (this.list.length > 50) this.list.shift();
  }
  at(t) {
    const L = this.list;
    if (!L.length) return null;
    let i = L.length - 1;
    while (i > 0 && L[i].t > t) i--;
    const a = L[i], b = L[i + 1];
    if (!b || t <= a.t) return a.v;
    const k = (t - a.t) / (b.t - a.t);
    if (Math.hypot(b.v[0] - a.v[0], b.v[2] - a.v[2]) > 5) return k < 1 ? a.v : b.v; // 제자리로 옮겨진 순간은 잇지 않는다
    return a.v.map((n, j) => (j === this.angle ? n + wrapAngle(b.v[j] - n) * k : lerp(n, b.v[j], k)));
  }
}

/** 색종이와 물방울. 한 번에 그린다. */
export class Confetti {
  constructor(parent, max = 260) {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), toon({ color: '#ffffff' }), max);
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new THREE.Color());
    this.bits = Array.from({ length: max }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 }));
    this.i = 0;
    parent.add(this.mesh);
    this.update(0);
  }
  burst(x, y, z, colors, { n = 14, speed = 4, up = 3, size = 0.09, life = 0.8 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = this.i++ % this.bits.length, b = this.bits[i], a = Math.random() * 6.28, q = Math.random() * speed;
      b.p.set(x, y, z);
      b.v.set(Math.cos(a) * q, up * (0.3 + Math.random()), Math.sin(a) * q);
      b.s = size * (0.5 + Math.random()); b.life = b.full = life * (0.6 + Math.random() * 0.8);
      this.mesh.setColorAt(i, _c.set(Array.isArray(colors) ? colors[k % colors.length] : colors));
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    this.bits.forEach((b, i) => {
      if (b.life > 0) { b.life -= dt; b.v.y -= 12 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < 0.04) { b.p.y = 0.04; b.v.set(0, 0, 0); } }
      const s = b.life > 0 ? b.s * Math.min(1, (b.life / b.full) * 2.5) : 0;
      this.mesh.setMatrixAt(i, _m.makeScale(s, s, s).setPosition(b.p));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const _c = new THREE.Color(), _m = new THREE.Matrix4();

/** 글자 간판이나 이름표 그림 */
export function textMap(text, { w = 512, h = 128, bg = null, color = '#40394a', size = 72, round = 30, dot = null } = {}) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = w; cv.height = h;
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const draw = () => {
    c.clearRect(0, 0, w, h);
    c.font = `700 ${size}px Gaegu, "Malgun Gothic", sans-serif`;
    if (bg) {
      const bw = dot ? Math.min(w, c.measureText(text).width + size * 1.7) : w;
      c.fillStyle = bg; c.beginPath(); c.roundRect((w - bw) / 2, 0, bw, h, round); c.fill();
      if (dot) { c.fillStyle = dot; c.beginPath(); c.arc((w - bw) / 2 + size * 0.7, h / 2, size * 0.24, 0, 7); c.fill(); }
    }
    c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w / 2 + (dot ? size * 0.3 : 0), h / 2 + size * 0.05);
    map.needsUpdate = true;
  };
  draw();
  document.fonts?.load(`700 ${size}px Gaegu`, text).then(draw, () => {}); // 글꼴이 늦게 오면 다시 그린다
  return map;
}
export function sign(text, w, h, opts) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textMap(text, { w: 512, h: Math.round((512 * h) / w), ...opts }), transparent: true }));
}

/** 경기장 둘레의 뭉게구름 */
export function cloudRing(rx, rz) {
  const parts = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2, k = 1 + (i % 3) * 0.13, x = Math.cos(a) * rx * k, z = Math.sin(a) * rz * k, s = 3.4 + ((i * 7) % 5) * 0.6;
    parts.push(paint(ball(2), '#dfe9f3', { top: '#ffffff', p: [x, -3.6, z], s: [s * 1.5, s * 0.8, s * 1.2] }), paint(ball(2), '#e6eef6', { top: '#ffffff', p: [x + s, -2.9, z + 1], s: [s * 0.9, s * 0.62, s * 0.8] }));
  }
  return new THREE.Mesh(merge(parts), new THREE.MeshBasicMaterial({ vertexColors: true }));
}
