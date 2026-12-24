import * as THREE from 'three';
import { toon, paint, merge, paintMat, noise2, rng, clamp } from '../util.js';
import { HALF_W, TOP, BOTTOM, GATE, END, BEAT, KINDS, partsAt } from './stones-rules.js';

// 경기장, 돌, 길 표시, 먼지. 규칙이 준 값을 그리기만 한다.
export const SLOPE = THREE.MathUtils.degToRad(14);
const SIN = Math.sin(SLOPE), COS = Math.cos(SLOPE);
/** 비탈 좌표(x, z, h) → 경기장 좌표. 사람은 곧게 선다. */
export const place = (out, x, z, h = 0) => out.set(x, h - z * SIN, z * COS);

const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
/** 울퉁불퉁하지만 부드러운 돌. 반지름은 1 */
function rock(seed, bump = 0.09) {
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    v.multiplyScalar(1 + noise2(v.x * 1.7 + seed, v.y * 1.7 + v.z * 1.3, seed) * bump);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
/** 돌의 얼굴. 구르는 앞쪽(+z)에 붙는다. */
function face(k = 1, y = 0.1) {
  const out = [];
  for (const s of [-1, 1]) {
    out.push(paint(ball(), '#3d3746', { p: [s * 0.3 * k, y, 0.93], s: [0.085 * k, 0.12 * k, 0.07] }));
    out.push(paint(ball(), '#f3a59b', { p: [s * 0.5 * k, y - 0.2 * k, 0.83], s: [0.11 * k, 0.07 * k, 0.07] }));
  }
  out.push(paint(ball(), '#3d3746', { p: [0, y - 0.18 * k, 0.96], s: [0.07 * k, 0.045 * k, 0.05] }));
  return out;
}
const spots = (color, n, seed, size = 0.24) => {
  const r = rng(seed), out = [];
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() * 0.8 - 0.75).normalize(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), v)), k = size * (0.7 + r() * 0.6);
    out.push(paint(ball(), color, { p: v.multiplyScalar(0.94).toArray(), r: [e.x, e.y, e.z], s: [k, k, 0.09] }));
  }
  return out;
};
const ring = (color, r, tube, rot, arc = 6.2832) => paint(new THREE.TorusGeometry(r, tube, 6, 30, arc), color, { r: rot });

const SHAPES = {
  pebble: () => [paint(rock(3), '#b9add0', { top: '#d3c9e4' }), ...face(1.1)],
  boulder: () => [paint(rock(8, 0.13), '#a7b3cc', { top: '#c3cde0' }), ...spots('#93a0bb', 5, 4), ...face()],
  bounce: () => [paint(rock(5, 0.03), '#8fcfb7', { top: '#b4e4cf' }), ring('#fdf4dc', 0.96, 0.09, [0, Math.PI / 2, 0]), ...face(1.1, 0.05)],
  zig: () => [paint(rock(6, 0.05), '#f0c971', { top: '#f8dfa0', s: [0.92, 1.08, 1] }), ...spots('#fff2cc', 6, 9, 0.2), ...face(1, 0.12)],
  split: () => [paint(rock(11, 0.08), '#e6a98f', { top: '#f2c4ac' }), ...[[0.4, 0.3, 0], [1.9, 0.9, 0.4], [0.9, 2.2, 1]].map((r, i) => ring('#7a4a4c', 1, 0.045, r, 2.6 + i * 0.4)), ...face(0.9)],
  shard: () => [paint(rock(13, 0.2), '#e6a98f', { top: '#f2c4ac' }), ...spots('#c9826e', 2, 5, 0.4), ...face(1)],
  giant: () => [paint(rock(17, 0.12), '#9c97b8', { top: '#bcb8d3' }), ...spots('#8fbf86', 5, 12, 0.34), ...spots('#88839f', 6, 21, 0.2), ...face(0.85, 0.12), ...[-1, 1].map((s) => paint(new THREE.CapsuleGeometry(0.035, 0.18, 4, 8), '#3d3746', { p: [s * 0.27, 0.32, 0.93], r: [0, 0, Math.PI / 2 - s * 0.45] }))],
};
/** 가로 절반이 1인 돌기둥. 가로로 늘려 쓴다. */
function pillar() {
  const out = [paint(new THREE.CylinderGeometry(1, 1, 2, 22), '#d9bf98', { r: [0, 0, Math.PI / 2] })];
  for (let i = -4; i <= 4; i++) out.push(paint(new THREE.CylinderGeometry(1.05, 1.05, 0.045, 22), i % 4 ? '#c7aa80' : '#8fc4c9', { p: [i * 0.23, 0, 0], r: [0, 0, Math.PI / 2] }));
  for (let i = 0; i < 6; i++) out.push(paint(new THREE.BoxGeometry(1.7, 0.07, 0.16), '#f0dcb8', { p: [0, Math.cos(i * 1.047) * 0.99, Math.sin(i * 1.047) * 0.99], r: [i * 1.047, 0, 0] }));
  return out;
}

function scenery() {
  const r = rng(2024), flat = [], tall = [], W = HALF_W + 0.6; // flat은 그림자를 드리우지 않는다
  let out = flat;
  const box = (w, h, d, c, p, top, rot) => out.push(paint(new THREE.BoxGeometry(w, h, d), c, { p, top, r: rot }));
  const blob = (c, p, s, top) => out.push(paint(ball(2), c, { p, s, top }));
  // 굴러 내려오는 길: 번갈아 칠한 띠
  for (let z = GATE - 3, i = 0; z < END; z += 3, i++) box(W * 2, 1.4, 3, i % 2 ? '#f1deba' : '#ead3a9', [0, -0.7, z + 1.5]);
  // 사람이 다니는 곳의 선
  for (const z of [TOP - 0.9, BOTTOM + 0.7]) for (let x = -HALF_W + 0.5; x <= HALF_W; x += 1.5) box(0.9, 0.05, 0.16, '#fffaf0', [x, 0.012, z]);
  // 양옆 풀밭 둔덕
  const len = END - GATE + 4, mid = (END + GATE) / 2 - 1;
  for (const s of [-1, 1]) {
    box(8, 2.2, len, '#a5cf8c', [s * (W + 4), -0.75, mid], '#bfe0a0');
    for (let z = GATE - 1; z < END; z += 1.25) { const k = 0.62 + r() * 0.3; blob(r() < 0.5 ? '#8fc27c' : '#9dcc86', [s * (W + 0.35 + r() * 0.2), 0.35, z], [k, k * 0.95, k], '#c1e3a2'); }
    for (let z = GATE + 1; z < END - 1; z += 1.1) blob(['#f7b8c0', '#fbe08a', '#ffffff', '#c9b6e6'][Math.floor(r() * 4)], [s * (W + 1.4 + r() * 5.4), 0.42, z + r()], 0.13);
    out = tall;
    for (let i = 0; i < 9; i++) { // 나무
      const z = GATE + 3 + i * 5.4 + r() * 2, x = s * (W + 4.6 + r() * 2.4), h = 1 + r() * 0.7, c = ['#8cc48f', '#a8d38a', '#f3b7bd'][Math.floor(r() * 3)];
      if (z > TOP - 1 && z < BOTTOM + 3 && s < 0) continue; // 구경하는 자리
      out.push(paint(new THREE.CylinderGeometry(0.16, 0.22, h * 1.6, 7), '#a77d5f', { p: [x, 0.3 + h * 0.8, z] }));
      blob(c, [x, h * 1.6 + 1, z], [1.15, 1.25, 1.15], '#f3f3cf');
      blob(c, [x + 0.7, h * 1.6 + 0.5, z + 0.2], 0.7, '#f3f3cf');
    }
    out = flat;
    blob('#b9a4b4', [s * 6, -5.8, mid], [9, 4, len * 0.46], '#cfbcc4');
  }
  blob('#a892a8', [0, -8.8, mid], [9, 7, len * 0.36], '#cfbcc4');
  out = tall;
  // 통나무 구경석
  for (const [x, y] of [[-W - 3.2, 0.62], [-W - 4.9, 1.05]]) out.push(paint(new THREE.CylinderGeometry(0.34, 0.34, 9, 12), '#c39470', { p: [x, y, 1.5], r: [Math.PI / 2, 0, 0], top: '#dbb08a' }));
  // 돌이 나오는 굴
  const gz = GATE - 2.6;
  box(W * 2, 6.4, 0.6, '#574a63', [0, 3.2, gz], '#463b54');
  for (const s of [-1, 1]) { blob('#bba7bb', [s * (W + 1.6), 2.6, gz + 1.2], [2.6, 5.4, 2.8], '#d8c7d2'); blob('#a5cf8c', [s * (W + 2), 7, gz + 0.6], [3, 1.6, 2.6], '#cbe8ab'); }
  for (let i = -4; i <= 4; i++) blob(i % 2 ? '#c4b1c2' : '#b7a3b8', [i * 2.3, 7.1 + Math.cos(i * 0.35) * 0.8, gz + 0.9], [1.7, 1.5, 1.7], '#dccbd6');
  for (let i = -3; i <= 3; i++) blob('#a5cf8c', [i * 3, 8.7 + Math.cos(i * 0.4), gz], [2.5, 1.5, 2.3], '#cbe8ab');
  // 깃발 줄
  for (const [z, y] of [[GATE + 4, 7.4], [-14, 5.6]]) {
    for (const s of [-1, 1]) out.push(paint(new THREE.CylinderGeometry(0.1, 0.13, y, 8), '#fff4e0', { p: [s * (W + 0.9), y / 2, z] }));
    for (let i = 0; i < 15; i++) {
      const k = (i / 14) * 2 - 1;
      out.push(paint(new THREE.ConeGeometry(0.36, 0.7, 3), ['#f0907a', '#fbdc74', '#8fcfb7', '#a9b9e6'][i % 4], { p: [k * (W + 0.5), y - 1.5 + k * k * 1.1, z], r: [Math.PI, 0, 0], s: [1, 1, 0.2] }));
    }
  }
  return [merge(flat), merge(tall)];
}
function clouds() {
  const r = rng(5), out = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.28, d = 34 + r() * 22, x = Math.cos(a) * d, z = Math.sin(a) * d * 1.25 - 8, y = -14 - r() * 8;
    for (let k = -2; k <= 2; k++) out.push(paint(ball(2), '#e3ebf5', { top: '#ffffff', p: [x + k * 4, y + 1.6 - Math.abs(k), z + r() * 3], s: [5 - Math.abs(k), 3.4 - Math.abs(k) * 0.8, 4] }));
  }
  return merge(out);
}

const ROWS = 80, QUADS = ROWS * 3;
/** 돌이 지나갈 길을 미리 바닥에 칠한다 */
class Trail {
  constructor(parent) {
    this.geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(QUADS * 18), 3);
    this.geo.setAttribute('position', this.pos);
    this.mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 1;
    this.starts = new Array(ROWS + 1);
    parent.add(this.mesh);
  }
  set(s) {
    const a = this.pos.array, wide = (p) => (p.w + p.r) * (s.kind === 'bounce' ? 1.25 - 0.95 * clamp(p.h / 1.3, 0, 1) : 1);
    let n = 0, before = partsAt(s, s.go);
    for (let j = 0; j < ROWS; j++) {
      this.starts[j] = n;
      const now = partsAt(s, s.go + ((s.end - s.go) * (j + 1)) / ROWS);
      now.forEach((q, i) => {
        const p = before[i] ?? before[0], u = wide(p), v = wide(q);
        if (Math.abs(q.x - p.x) > 4) return;
        a.set([p.x - u, 0.02, p.z, q.x - v, 0.02, q.z, p.x + u, 0.02, p.z, p.x + u, 0.02, p.z, q.x - v, 0.02, q.z, q.x + v, 0.02, q.z], n * 18);
        n++;
      });
      before = now;
    }
    this.starts[ROWS] = n;
    this.pos.needsUpdate = true;
    this.s = s;
    this.mat.color.set(KINDS[s.kind].jump ? '#5fb4d8' : '#ef7a62');
    this.mesh.visible = true;
  }
  update(t) {
    const s = this.s, j = clamp(Math.floor(((t - s.go) / (s.end - s.go)) * ROWS), 0, ROWS), from = this.starts[j];
    this.geo.setDrawRange(from * 6, (this.starts[ROWS] - from) * 6);
    const k = clamp((t - s.t0) / 0.25, 0, 1);
    this.mat.opacity = t < s.go ? k * (0.34 + 0.16 * Math.sin((t - s.t0) * 13)) : 0.24;
  }
  free() { this.s = null; this.mesh.visible = false; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

export class Arena {
  constructor() {
    this.group = new THREE.Group();
    this.tilt = new THREE.Group(); // 이 안에서는 y가 비탈에서 뜬 높이
    this.tilt.rotation.x = SLOPE;
    this.group.add(this.tilt);
    const [ground, props] = scenery().map((g) => new THREE.Mesh(g, paintMat)), sky = new THREE.Mesh(clouds(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    ground.receiveShadow = props.receiveShadow = props.castShadow = true;
    this.tilt.add(ground, props); this.group.add(sky);
    this.owned = [ground.geometry, props.geometry, sky.geometry, sky.material];

    this.geos = { roller: merge(pillar()) };
    for (const [k, f] of Object.entries(SHAPES)) this.geos[k] = merge(f());
    this.pool = {}; this.live = new Map(); this.free = []; this.trails = [];
    this.owned.push(...Object.values(this.geos));

    // 돌과 사람 밑의 둥근 그림자
    const disc = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
    this.discs = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: '#4b3f5c', transparent: true, opacity: 0.26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 96);
    this.discs.frustumCulled = false; this.discs.renderOrder = 2;
    this.tilt.add(this.discs);
    // 먼지와 돌 조각
    this.dust = new THREE.InstancedMesh(ball(1), toon({ color: '#ffffff' }), 160);
    this.dust.frustumCulled = false;
    this.bits = Array.from({ length: 160 }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, fall: 0, fade: 1 }));
    this.bi = 0;
    for (let i = 0; i < 160; i++) this.dust.setColorAt(i, _c.set('#fff')); // 색 버퍼를 미리 만든다
    this.tilt.add(this.dust);
    this.owned.push(disc, this.discs.material, this.dust.geometry, this.dust.material);
    this.heard = 0;
  }

  puff(x, y, z, n, { spread = 1.4, up = 1.2, size = 0.3, color = '#fff1d6', fall = 0, time = 0.7 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = this.bi++ % 160, b = this.bits[i], a = Math.random() * 6.28, q = spread * (0.4 + Math.random() * 0.6);
      Object.assign(b, { life: 1, x, y, z, vx: Math.cos(a) * q, vz: Math.sin(a) * q, vy: up * (0.5 + Math.random() * 0.8), size: size * (0.6 + Math.random() * 0.6), fall, fade: 1 / (time * (0.7 + Math.random() * 0.6)) });
      this.dust.setColorAt(i, _c.set(color));
    }
    this.dust.instanceColor.needsUpdate = true;
  }

  #mesh(kind) {
    const m = this.pool[kind]?.pop() ?? new THREE.Mesh(this.geos[kind], paintMat);
    m.castShadow = true; m.visible = true;
    this.tilt.add(m);
    return m;
  }
  #drop(kind, m) { m.removeFromParent(); (this.pool[kind] ??= []).push(m); }

  /** on(일어난 일, 돌): warn 길 표시, go 출발, split 갈라짐, land 튀는 돌이 땅에 닿음 */
  update(dt, t, stones, bodies, on) {
    let n = 0;
    const disc = (x, z, h, r) => { if (n < 96) this.discs.setMatrixAt(n++, _m.compose(_p.set(x, 0.03, z), _q.identity(), _s.setScalar(r * clamp(1 - h * 0.13, 0.45, 1)))); };
    const seen = new Set();
    for (const s of stones) {
      if (t < s.t0 || t > s.end + 1) continue;
      seen.add(s.i);
      let v = this.live.get(s.i);
      if (!v) {
        const trail = this.free.pop() ?? (this.trails.push(new Trail(this.tilt)), this.trails.at(-1));
        trail.set(s);
        v = { s, trail, gone: false, parts: [this.#mesh(s.kind)], shape: s.kind, beat: 0 };
        this.live.set(s.i, v);
        on('warn', s);
      }
      if (!v.gone && t >= s.go) { v.gone = true; on('go', s); this.puff(s.x, 0.4, GATE + 0.6, 7, { spread: 2 + s.r, size: 0.3 + s.r * 0.25 }); }
      const parts = partsAt(s, t);
      if (parts.length > v.parts.length) {
        this.#drop(v.shape, v.parts[0]);
        v.shape = 'shard'; v.parts = parts.map(() => this.#mesh('shard'));
        this.puff(s.x, s.r, parts[0].z, 14, { spread: 4, up: 4, size: 0.24, color: '#e9b39b', fall: 9 });
        on('split', s);
      }
      if (s.kind === 'bounce') { const beat = Math.floor((t - s.go) / BEAT); if (t > s.go && beat > v.beat) { v.beat = beat; if (parts[0].z < END) { this.puff(parts[0].x, 0.1, parts[0].z, 5, { spread: 2.4, size: 0.24 }); on('land', s, parts[0]); } } }
      const shaking = t < s.go;
      parts.forEach((p, i) => {
        const m = v.parts[i], over = p.z - END; // 끝을 지나면 아래로 떨어진다
        m.position.set(p.x, p.h + p.r - (over > 0 ? over * over * 0.35 : 0), p.z);
        if (shaking) { m.position.x += Math.sin(t * 46) * 0.05; m.position.y += Math.abs(Math.sin(t * 23)) * 0.09; }
        if (p.w) m.scale.set(p.w + p.r, p.r, p.r); else m.scale.setScalar(p.r);
        const spin = (p.z - GATE) / p.r;
        m.rotation.set(spin, 0, 0);
        if (!p.w) { m.rotation.order = 'YXZ'; m.rotation.y = shaking ? 0 : Math.sin(s.spin + i * 2) * 0.35; }
        if (over <= 0 && !p.w) disc(p.x, p.z, p.h, p.r * 0.95);
        if (over <= 0 && !shaking && Math.random() < dt * (p.r > 2 ? 26 : 5)) this.puff(p.x + (Math.random() - 0.5) * (p.w + p.r), 0.1, p.z - p.r * 0.5, 1, { spread: 0.5, size: 0.14 + p.r * 0.13 });
      });
      if (shaking && Math.random() < dt * 9) this.puff(s.x + (Math.random() - 0.5) * (s.w + s.r) * 1.6, 0.2, GATE + 1, 1, { spread: 1, size: 0.3 + s.r * 0.12 });
      v.trail.update(t);
    }
    for (const [i, v] of this.live) if (!seen.has(i)) { for (const m of v.parts) this.#drop(v.shape, m); v.trail.free(); this.free.push(v.trail); this.live.delete(i); }

    for (const b of bodies) disc(b.x, b.z, b.h, 0.46);
    this.discs.count = n; this.discs.instanceMatrix.needsUpdate = true;
    this.bits.forEach((b, i) => {
      b.life = Math.max(0, b.life - dt * b.fade);
      if (b.life > 0) { b.vy -= b.fall * dt; b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt; b.vx *= 1 - dt * 1.8; b.vz *= 1 - dt * 1.8; }
      const k = b.life > 0 ? b.size * Math.sin(Math.PI * Math.min(1, 0.25 + (1 - b.life) * 0.75)) : 0;
      this.dust.setMatrixAt(i, _m.compose(_p.set(b.x, b.y, b.z), _q.identity(), _s.setScalar(k)));
    });
    this.dust.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const t of this.trails) t.dispose();
    for (const o of this.owned) o.dispose();
    this.discs.dispose(); this.dust.dispose();
    this.live.clear();
    this.group.clear();
  }
}
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
