import * as THREE from 'three';
import { paint, merge, paintMat, clamp } from './util.js';

// 쌓아서 건물을 만드는 블록. 가로세로 1m 칸에 놓이고, 높이는 0.5m 단위(y)로 센다.
export const MAX_BLOCKS = 800;
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** 네 옆면에 똑같이 붙이는 장식 */
const sides = (fn) => [0, 1, 2, 3].flatMap((i) => fn(i * Math.PI / 2));
const turned = (geo, color, yaw, x, y, z) => paint(geo, color, { p: [Math.cos(yaw) * x + Math.sin(yaw) * z, y, -Math.sin(yaw) * x + Math.cos(yaw) * z], r: [0, yaw, 0] });

function wedge() {
  const s = new THREE.Shape([[-0.5, 0], [0.5, 0], [-0.5, 1]].map(([x, y]) => new THREE.Vector2(x, y)));
  // +z 쪽으로 갈수록 높아지는 경사
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
}

/** 순서는 저장과 통신에 쓰는 번호라서, 새 블록은 맨 뒤에 추가한다. h: 높이(0.5m 단위) */
export const KINDS = [
  { name: '나무', h: 2, make: () => [paint(box(0.96, 0.96, 0.96), '#c79a6b', { p: [0, 0.5, 0], top: '#dcb585' }),
    ...sides((a) => [turned(box(1, 0.13, 0.05), '#a97c50', a, 0, 0.065, 0.475), turned(box(1, 0.13, 0.05), '#b98a5c', a, 0, 0.935, 0.475), turned(box(0.13, 1, 0.052), '#a97c50', a, 0.435, 0.5, 0.474), turned(box(0.13, 1, 0.052), '#a97c50', a, -0.435, 0.5, 0.474)])] },
  { name: '벽돌', h: 2, make: () => [paint(box(0.98, 1, 0.98), '#efd9c6', { p: [0, 0.5, 0] }),
    ...sides((a) => [0, 1, 2, 3].flatMap((r) => (r % 2 ? [[-0.25, 0.47], [0.25, 0.47]] : [[-0.375, 0.22], [0, 0.47], [0.375, 0.22]]).map(([x, w], i) => turned(box(w, 0.215, 0.03), (r + i) % 3 ? '#c9705a' : '#d98570', a, x, 0.125 + r * 0.25, 0.486))))] },
  { name: '돌', h: 2, make: () => [paint(box(0.97, 1, 0.97), '#8f8a86', { p: [0, 0.5, 0] }),
    ...sides((a) => [[-0.22, 0.26, 0.52, 0.48], [0.27, 0.22, 0.42, 0.4], [0.2, 0.71, 0.56, 0.52], [-0.29, 0.77, 0.38, 0.42]].map(([x, y, w, h], i) => turned(box(w, h, 0.04), i % 2 ? '#b3ada6' : '#c4beb6', a, x, y, 0.48))),
    paint(box(0.95, 0.03, 0.95), '#cbc6bc', { p: [0, 0.99, 0] })] },
  { name: '흰 벽', h: 2, make: () => [paint(box(1, 1, 1), '#efe0c4', { p: [0, 0.5, 0], top: '#fff5e0' })] },
  { name: '창문', h: 2, make: () => [paint(box(0.94, 1, 0.94), '#a9d8e6', { p: [0, 0.5, 0], top: '#d4eef2' }),
    ...sides((a) => [turned(box(1, 0.14, 0.05), '#fffaf0', a, 0, 0.07, 0.475), turned(box(1, 0.14, 0.05), '#fffaf0', a, 0, 0.93, 0.475), turned(box(0.14, 1, 0.052), '#fffaf0', a, 0.43, 0.5, 0.474), turned(box(0.14, 1, 0.052), '#fffaf0', a, -0.43, 0.5, 0.474), turned(box(0.07, 0.8, 0.04), '#fffaf0', a, 0, 0.5, 0.47), turned(box(0.8, 0.07, 0.04), '#fffaf0', a, 0, 0.5, 0.47)]),
    paint(box(1, 0.02, 1), '#fffaf0', { p: [0, 0.99, 0] })] },
  { name: '지붕', h: 2, slope: true, make: () => [paint(wedge(), '#3f8a86', { top: '#7cc2ac' }), ...[0.12, 0.38, 0.64, 0.9].map((t) => paint(box(1.02, 0.05, 0.27), '#357873', { p: [0, t + 0.005, t - 0.5], r: [-Math.PI / 4, 0, 0], top: '#5aa594' }))] },
  { name: '반 칸', h: 1, make: () => [paint(box(1, 0.5, 1), '#b98a5c', { p: [0, 0.25, 0], top: '#e3c196' }), ...[-0.25, 0, 0.25].map((x) => paint(box(0.02, 0.012, 1), '#b98a5c', { p: [x, 0.5, 0] }))] },
  { name: '등불', h: 2, glow: () => box(0.74, 0.7, 0.74).translate(0, 0.5, 0), make: () => [paint(box(0.96, 0.16, 0.96), '#5a4a52', { p: [0, 0.08, 0] }), paint(box(0.96, 0.16, 0.96), '#5a4a52', { p: [0, 0.92, 0], top: '#7b6872' }),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => paint(box(0.11, 0.8, 0.11), '#5a4a52', { p: [x * 0.42, 0.5, z * 0.42] }))] },
];
for (const k of KINDS) k.geo = merge(k.make());
const glowMat = new THREE.MeshBasicMaterial({ color: '#ffdf94' });

/** 손에 들거나 목록 그림에 쓰는 블록 하나 */
export function blockMesh(k) {
  const g = new THREE.Group(), m = new THREE.Mesh(KINDS[k].geo, paintMat);
  m.castShadow = true;
  g.add(m);
  if (KINDS[k].glow) g.add(new THREE.Mesh((KINDS[k].glowGeo ??= KINDS[k].glow()), glowMat));
  return g;
}

/** 저장하거나 친구에게 받은 값 검사: [x, y, z, 종류, 방향] */
export function readBlock(d) {
  if (!Array.isArray(d) || d.length !== 5 || !d.every(Number.isInteger)) return null;
  const [x, y, z, k, r] = d;
  return Math.abs(x) <= 330 && Math.abs(z) <= 330 && y >= -60 && y <= 400 && k >= 0 && k < KINDS.length && r >= 0 && r < 4 ? { x, y, z, k, r } : null;
}
export const packBlock = (b) => [b.x, b.y, b.z, b.k, b.r];

const key = (x, z) => x * 1000 + z;
const bottom = (b) => b.y / 2;
const top = (b) => (b.y + KINDS[b.k].h) / 2;
/** 블록 위 한 지점의 높이. 지붕은 비스듬하다. */
function topAt(b, x, z) {
  if (!KINDS[b.k].slope) return top(b);
  const u = b.r === 0 ? z - b.z : b.r === 1 ? x - b.x : b.r === 2 ? 1 - (z - b.z) : 1 - (x - b.x);
  return bottom(b) + clamp(u, 0, 1);
}

export class Blocks {
  constructor(terrain, colliders, props) {
    Object.assign(this, { terrain, colliders, props });
    this.group = new THREE.Group();
    this.cols = new Map(); // 칸 → 그 칸에 쌓인 블록들
    this.count = 0;
    this.rev = 0; // 바뀐 횟수. 친구와 맞출 때 어느 쪽이 최신인지 본다.
    this.sets = KINDS.map(() => null);
    this.dirty = new Set();
  }
  *all() { for (const c of this.cols.values()) yield* c; }
  at(x, z) { return this.cols.get(key(x, z)) ?? []; }
  pack() { return [...this.all()].map(packBlock); }

  load(list, rev = 0) {
    this.cols.clear();
    this.count = 0;
    for (const d of list) { const b = readBlock(d); if (b && !this.clash(b).length) this.#put({ ...b, n: 0 }); }
    this.rev = rev;
    for (let i = 0; i < KINDS.length; i++) this.dirty.add(i);
  }
  #put(b) {
    if (this.count >= MAX_BLOCKS) return;
    const k = key(b.x, b.z);
    if (!this.cols.has(k)) this.cols.set(k, []);
    this.cols.get(k).push(b);
    this.count++;
    this.dirty.add(b.k);
  }
  #drop(b) {
    const c = this.at(b.x, b.z), i = c.indexOf(b);
    if (i < 0) return;
    c.splice(i, 1);
    if (!c.length) this.cols.delete(key(b.x, b.z));
    this.count--;
    this.dirty.add(b.k);
  }
  /** 겹치는 블록들 */
  clash(b) { const t = b.y + KINDS[b.k].h; return this.at(b.x, b.z).filter((o) => b.y < o.y + KINDS[o.k].h && o.y < t); }

  /** 놓기. 둘이 같은 자리에 동시에 놓았으면 n이 작은 쪽이 남는다 (모두에게 같은 결과). */
  add(b) {
    const hit = this.clash(b);
    if (hit.some((o) => o.n <= b.n) || this.count >= MAX_BLOCKS) return false;
    hit.forEach((o) => this.#drop(o));
    this.#put(b);
    this.rev++;
    return true;
  }
  remove(b) {
    const o = this.at(b.x, b.z).find((q) => q.y === b.y && q.k === b.k && q.r === b.r);
    if (!o) return false;
    this.#drop(o);
    this.rev++;
    return true;
  }

  /** 이 칸의 땅에 바로 놓을 때의 높이 */
  ground(x, z, h = 2) {
    const T = this.terrain, mid = T.heightAt(x + 0.5, z + 0.5), deck = this.props.floorAt(x + 0.5, z + 0.5, 1e3);
    if (deck > mid) return Math.floor(deck * 2 + 0.01);
    const low = Math.min(mid, T.heightAt(x, z), T.heightAt(x + 1, z), T.heightAt(x, z + 1), T.heightAt(x + 1, z + 1));
    return Math.max(Math.floor(low * 2 + 0.01), Math.ceil((mid + 0.15) * 2) - h); // 비탈에서는 파묻히되 다 묻히지는 않게
  }
  /** 땅에서부터 위로 처음 비는 높이 */
  stack(x, z, k, r) {
    const b = { x, z, k, r, y: this.ground(x, z, KINDS[k].h) };
    for (let hit; (hit = this.clash(b)).length;) b.y = Math.max(...hit.map((o) => o.y + KINDS[o.k].h));
    return b;
  }

  /** 놓을 수 있는지. 안 되면 이유를 돌려준다. bodies: 사람들의 위치 */
  refuse(b, bodies) {
    if (this.count >= MAX_BLOCKS) return `블록은 ${MAX_BLOCKS}개까지 놓을 수 있어요`;
    if (Math.hypot(b.x, b.z) > 312 || b.y > 390) return '여기에는 놓을 수 없어요';
    if (this.clash(b).length) return '이미 블록이 있어요';
    const lo = bottom(b), hi = top(b);
    for (const p of bodies) {
      const dx = p.x - clamp(p.x, b.x, b.x + 1), dz = p.z - clamp(p.z, b.z, b.z + 1);
      if (Math.hypot(dx, dz) < 0.34 && lo < p.y + 1.5 && hi > p.y + 0.1) return '누가 서 있는 자리예요';
    }
    if (this.colliders.touches(b.x, b.z, lo)) return '나무나 물건이 있는 자리예요';
    for (const d of this.props.doors ?? []) if (Math.hypot(d.x - b.x - 0.5, d.z - b.z - 0.5) < 1.5 && lo < this.terrain.heightAt(d.x, d.z) + 3) return '문 앞은 비워 두어야 해요';
    const g = this.ground(b.x, b.z, KINDS[b.k].h);
    if (hi <= this.terrain.heightAt(b.x + 0.5, b.z + 0.5)) return '땅속에는 놓을 수 없어요';
    if (b.y <= g) return null;
    // 지붕은 모서리만 닿아도 계단처럼 이어 올릴 수 있다
    const t = b.y + KINDS[b.k].h, edge = KINDS[b.k].slope ? 1 : 0;
    const touch = (o, side) => side ? o.y < t + edge && b.y < o.y + KINDS[o.k].h + edge : o.y + KINDS[o.k].h === b.y || o.y === t;
    if (this.at(b.x, b.z).some((o) => touch(o, false))) return null;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => this.at(b.x + dx, b.z + dz).some((o) => touch(o, true)))) return null;
    return '다른 블록이나 땅에 붙여 주세요';
  }

  // ── 부딪힘 ───────────────────────────
  *#near(x, z, r) {
    for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++) yield* this.at(i, j);
  }
  /** 발밑에서 밟을 수 있는 가장 높은 블록. step: 한 번에 올라설 수 있는 높이 */
  floorAt(x, z, y, step = 0.55) {
    let best = -1e9;
    if (this.count) for (const b of this.#near(x, z, 0.2)) {
      const t = topAt(b, clamp(x, b.x, b.x + 1), clamp(z, b.z, b.z + 1));
      if (t <= y + step && t > best) best = t;
    }
    return best;
  }
  /** 옆에서 부딪히면 밀어낸다 */
  resolve(p, r, step = 0.55) {
    if (!this.count) return;
    for (const b of this.#near(p.x, p.z, r)) {
      const qx = clamp(p.x, b.x, b.x + 1), qz = clamp(p.z, b.z, b.z + 1);
      if (bottom(b) > p.y + 1.45 || topAt(b, qx, qz) <= p.y + step) continue;
      const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-5) { p.x = qx + (dx / d) * r; p.z = qz + (dz / d) * r; continue; }
      // 블록 안에 갇혔으면 가까운 쪽으로 내보낸다
      const out = [[b.x - r - p.x, 0], [b.x + 1 + r - p.x, 0], [0, b.z - r - p.z], [0, b.z + 1 + r - p.z]].sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]))[0];
      p.x += out[0]; p.z += out[1];
    }
  }
  /** 머리 위 블록의 바닥 높이 */
  ceiling(x, z, y) {
    let low = 1e9;
    if (this.count) for (const b of this.#near(x, z, 0.2)) if (bottom(b) >= y + 1 && bottom(b) < low) low = bottom(b);
    return low;
  }
  solid(x, y, z) {
    for (const b of this.at(Math.floor(x), Math.floor(z))) if (y > bottom(b) - 0.12 && y < topAt(b, x, z) + 0.12) return true;
    return false;
  }

  /** 화면에서 가리킨 곳. 블록이면 {hit, x,y,z(놓을 칸)}, 땅이면 {x, z} */
  pick(ray, from, reach, k) {
    const o = ray.origin, d = ray.direction, h = KINDS[k].h;
    let best = null, bt = 60;
    for (const b of this.all()) {
      if (Math.hypot(b.x + 0.5 - from.x, b.z + 0.5 - from.z) > reach + 2) continue;
      let t0 = 0, t1 = bt, axis = -1;
      const lo = [b.x, bottom(b), b.z], hi = [b.x + 1, top(b), b.z + 1], O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
      for (let i = 0; i < 3 && t0 <= t1; i++) {
        const inv = 1 / (D[i] || 1e-9), a = (lo[i] - O[i]) * inv, c = (hi[i] - O[i]) * inv;
        if (Math.min(a, c) > t0) { t0 = Math.min(a, c); axis = i; }
        t1 = Math.min(t1, Math.max(a, c));
      }
      if (t0 > t1 || axis < 0) continue;
      bt = t0;
      const s = D[axis] > 0 ? -1 : 1, y = O[1] + D[1] * t0;
      best = { hit: b, x: b.x + (axis === 0 ? s : 0), z: b.z + (axis === 2 ? s : 0),
        y: axis === 1 ? (s > 0 ? b.y + KINDS[b.k].h : b.y - h) : b.y + (h === 1 && KINDS[b.k].h === 2 && y > bottom(b) + 0.5 ? 1 : 0) };
    }
    for (let t = 0.5; t < bt; t += 0.2) {
      const x = o.x + d.x * t, z = o.z + d.z * t;
      if (o.y + d.y * t <= Math.max(this.terrain.heightAt(x, z), this.props.floorAt(x, z, 1e3))) return { hit: null, x: Math.floor(x), z: Math.floor(z) };
    }
    return best;
  }

  // ── 그리기 ───────────────────────────
  update() {
    if (!this.dirty.size) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), lists = KINDS.map(() => []);
    for (const b of this.all()) if (this.dirty.has(b.k)) lists[b.k].push(b);
    for (const k of this.dirty) {
      const list = lists[k], old = this.sets[k];
      if (list.length && (!old || old[0].instanceMatrix.count < list.length)) {
        old?.forEach((o) => { this.group.remove(o); o.dispose(); });
        const room = Math.min(MAX_BLOCKS, Math.max(32, list.length * 2)), K = KINDS[k];
        this.sets[k] = [new THREE.InstancedMesh(K.geo, paintMat, room)];
        if (K.glow) this.sets[k].push(new THREE.InstancedMesh((K.glowGeo ??= K.glow()), glowMat, room));
        this.sets[k][0].castShadow = this.sets[k][0].receiveShadow = true;
        this.group.add(...this.sets[k]);
      }
      for (const s of this.sets[k] ?? []) {
        list.forEach((b, i) => s.setMatrixAt(i, m.compose(p.set(b.x + 0.5, bottom(b), b.z + 0.5), q.setFromAxisAngle(up, b.r * Math.PI / 2), one)));
        s.count = list.length;
        s.visible = list.length > 0;
        s.instanceMatrix.needsUpdate = true;
        if (list.length) s.computeBoundingSphere();
      }
    }
    this.dirty.clear();
  }
}
