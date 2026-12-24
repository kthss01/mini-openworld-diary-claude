import * as THREE from 'three';
import { paint, merge, paintMat, toon, rng, clamp, damp } from './util.js';

// 방 일곱 종류의 생김새. 방 가운데가 (0, 0), 문은 -z 쪽 벽에 있고 들어서면 +z를 바라본다. 바닥 높이는 0.
const STEP_UP = 0.45, TAU = Math.PI * 2;
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); // 등불처럼 스스로 밝은 것
export const viewMat = new THREE.MeshBasicMaterial({ vertexColors: true }); // 창밖 풍경. 시간에 따라 색이 바뀐다.

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
const ring = (r, t, n = 24) => new THREE.TorusGeometry(r, t, 6, n);
const plane = (w, h) => new THREE.PlaneGeometry(w, h);
const disc = (r, n = 28) => new THREE.CircleGeometry(r, n);
const FLAT = [-Math.PI / 2, 0, 0], LAY = [Math.PI / 2, 0, 0];
const WOOD = '#9c7355', OAK = '#c99a6b', PALE = '#dcb384', DARK = '#7a5b48', CREAM = '#fff6e4', TEAL = '#3f8a86', MINT = '#7cc2ac', CORAL = '#d9604c', PEACH = '#e59a78', GOLD = '#f0c66a', LEAF = '#5f9a55', LEAF2 = '#a7d277', STONE = '#a59b92', NAVY = '#4d6fa3', PINK = '#f2a7b6';
const GOODS = ['#d9604c', '#e59a78', '#f0c66a', '#7cc2ac', '#4d6fa3', '#8f8fdc', '#f2a7b6', '#5f9a55', '#fbf1dc'];

/** 안쪽에서만 보이게 뒤집는다. 카메라가 벽 밖에 있어도 벽이 앞을 가리지 않는다. */
function inward(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, n = g.attributes.normal.array;
  for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]]; [n[i + 3 + k], n[i + 6 + k]] = [n[i + 6 + k], n[i + 3 + k]]; }
  for (let i = 0; i < n.length; i++) n[i] = -n[i];
  return g;
}

class Room {
  /** r: 둥근 방의 반지름, 또는 w, d: 네모난 방의 크기. eye: 카메라가 올라갈 수 있는 높이 */
  constructor({ r = 0, w = 0, d = 0, h, eye = h - 0.35 }) {
    Object.assign(this, { r, w, d, h, eyeTop: eye });
    this.group = new THREE.Group();
    this.shell = []; this.parts = []; this.glows = []; this.views = [];
    this.solids = []; this.spots = []; this.live = [];
    this.door = [0, -(r || d / 2) + 0.75];
    this.lamp = { p: [0, h - 1, 0], color: '#ffc98a', power: 16 };
  }
  // ── 만들기 ───────────────────────────
  /** paint()로 만든 것들을 (x, z)에 yaw만큼 돌려 놓는다. */
  put(list, x = 0, z = 0, yaw = 0, y = 0, into = this.parts) {
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    for (const g of list) into.push(g.applyMatrix4(m));
    return this;
  }
  glow(list, x, z, yaw, y) { return this.put(list, x, z, yaw, y, this.glows); }
  solid(x, z, w, d, top, { yaw = 0, y = 0, bounce = false } = {}) { this.solids.push({ x, z, w, d, top, yaw, y, bounce }); }
  round(x, z, r, top, { y = 0, bounce = false } = {}) { this.solids.push({ x, z, r, top, y, bounce }); }
  seat(x, z, y, yaw, label = '앉기', r = 1.5) { this.spots.push({ x, z, y, yaw, label, r, seat: true }); }
  use(x, z, label, run, { r = 1.7, y = 0 } = {}) { this.spots.push({ x, z, y, label, run, r }); }
  /** 따로 움직일 물체 */
  moving(list, x, y, z, yaw = 0, mat = paintMat) {
    const m = new THREE.Mesh(merge(list), mat);
    m.position.set(x, y, z); m.rotation.y = yaw;
    m.castShadow = m.receiveShadow = mat === paintMat;
    this.group.add(m);
    return m;
  }
  done() {
    for (const [list, mat, cast] of [[this.shell, paintMat, false], [this.parts, paintMat, true], [this.glows, glowMat, false], [this.views, viewMat, false]]) {
      if (!list.length) continue;
      const m = new THREE.Mesh(merge(list), mat);
      m.castShadow = cast; m.receiveShadow = mat === paintMat;
      this.group.add(m);
    }
    this.shell = this.parts = this.glows = this.views = null;
    return this;
  }

  // ── 바닥과 벽 ───────────────────────────
  #in(s, x, z, pad = 0) {
    const dx = x - s.x, dz = z - s.z;
    if (s.r) return Math.hypot(dx, dz) < s.r + pad;
    const c = Math.cos(s.yaw), k = Math.sin(s.yaw);
    return Math.abs(dx * c - dz * k) < s.w / 2 + pad && Math.abs(dx * k + dz * c) < s.d / 2 + pad;
  }
  floorAt(x, z, y) {
    let top = Math.max(0, this.extra?.floorAt(x, z, y) ?? 0);
    for (const s of this.solids) if (s.top > top && y > s.top - STEP_UP && this.#in(s, x, z)) top = s.top;
    return top;
  }
  bouncy(x, z, y) { return this.solids.some((s) => s.bounce && Math.abs(y - s.top) < 0.1 && this.#in(s, x, z)); }
  roofAt(x, z, y) {
    let low = Math.min(this.h, this.extra?.roofAt(x, z, y) ?? 99);
    for (const s of this.solids) if (s.y > y && s.y < low && this.#in(s, x, z)) low = s.y;
    return low;
  }
  /** 물건에서 밀어낸다 */
  push(p, y, r) { this.extra?.push(p, y, r); this.pushOut(p, y, r); }
  pushOut(p, y, r) {
    for (const s of this.solids) {
      if (y > s.top - STEP_UP || y + 1.7 < s.y) continue;
      const dx = p.x - s.x, dz = p.z - s.z;
      if (s.r) {
        const d = Math.hypot(dx, dz), m = s.r + r;
        if (d < m && d > 1e-4) { p.x = s.x + (dx / d) * m; p.z = s.z + (dz / d) * m; }
        continue;
      }
      const c = Math.cos(s.yaw), k = Math.sin(s.yaw), hw = s.w / 2, hd = s.d / 2;
      let lx = dx * c - dz * k, lz = dx * k + dz * c;
      const qx = clamp(lx, -hw, hw), qz = clamp(lz, -hd, hd), d = Math.hypot(lx - qx, lz - qz);
      if (d >= r) continue;
      if (d > 1e-5) { lx = qx + ((lx - qx) / d) * r; lz = qz + ((lz - qz) / d) * r; }
      else if (hw - Math.abs(lx) < hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (hw + r);
      else lz = Math.sign(lz || 1) * (hd + r);
      p.x = s.x + lx * c + lz * k; p.z = s.z - lx * k + lz * c;
    }
  }
  /** 벽 안쪽에 머물게 한다 */
  keepIn(p, m) {
    if (this.r) {
      const d = Math.hypot(p.x, p.z), R = this.r - m;
      if (d > R) { p.x *= R / d; p.z *= R / d; }
    } else { p.x = clamp(p.x, m - this.w / 2, this.w / 2 - m); p.z = clamp(p.z, m - this.d / 2, this.d / 2 - m); }
  }
  /** a에서 (dx, dz) 쪽으로 벽까지의 거리 */
  toWall(a, dx, dz, m) {
    if (this.r) {
      const R = this.r - m, b = a.x * dx + a.z * dz, c = a.x * a.x + a.z * a.z - R * R;
      return c > 0 ? 0.02 : Math.max(0.02, -b + Math.sqrt(b * b - c));
    }
    const X = this.w / 2 - m, Z = this.d / 2 - m;
    return Math.max(0.02, Math.min(Math.abs(dx) < 1e-6 ? 99 : (Math.sign(dx) * X - a.x) / dx, Math.abs(dz) < 1e-6 ? 99 : (Math.sign(dz) * Z - a.z) / dz));
  }
  /** 카메라를 막는 물건인가 */
  hit(x, y, z) {
    if (this.extra?.hit(x, y, z)) return true;
    for (const s of this.solids) if (y < s.top + 0.12 && y > s.y - 0.12 && this.#in(s, x, z, 0.2)) return true;
    return false;
  }
}

// ── 방의 껍데기 ───────────────────────────
function planks(R, w, d, a, b, step = 0.8) {
  const chord = (x) => 2 * Math.sqrt(Math.max(0.2, R.r * R.r - x * x));
  R.put([paint(plane(w + 1, d + 1), '#6f5444', { p: [0, -0.02, 0], r: FLAT })], 0, 0, 0, 0, R.shell);
  for (let x = -w / 2 + step / 2, i = 0; x < w / 2 + step / 2; x += step, i++) {
    const len = R.r ? chord(Math.max(0, Math.abs(x) - step / 2)) + 0.3 : d;
    R.shell.push(paint(box(step - 0.025, 0.1, len), [a, b, a, a, b][i % 5], { p: [x, -0.05, 0] }));
  }
}
function roundShell(R, { wall, wallTop, low, trim, floor, roof, dome = 1.7 }) {
  const { r, h } = R, tube = (q, y0, y1) => inward(new THREE.CylinderGeometry(q, q, y1 - y0, 48, 1, true).translate(0, (y0 + y1) / 2, 0));
  planks(R, r * 2, r * 2, ...floor);
  R.shell.push(paint(tube(r, 0, h), wall, { top: wallTop }), paint(tube(r - 0.04, 0, 1.05), low), paint(ring(r - 0.03, 0.06, 48), trim, { p: [0, 1.08, 0], r: LAY }), paint(ring(r - 0.03, 0.1, 48), trim, { p: [0, 0.04, 0], r: LAY }));
  if (roof) {
    R.shell.push(paint(inward(new THREE.ConeGeometry(r + 0.1, dome, 48, 1, true)), roof[0], { p: [0, h + dome / 2, 0], top: roof[1] }), paint(ring(r - 0.05, 0.13, 48), trim, { p: [0, h, 0], r: LAY }));
    const tilt = Math.atan2(dome, r), len = Math.hypot(r, dome);
    for (let i = 0; i < 8; i++) R.put([paint(box(0.2, 0.22, len), trim, { p: [0, h + dome / 2 - 0.12, r / 2], r: [tilt, 0, 0] })], 0, 0, (i / 8) * TAU + 0.2, 0, R.shell);
  }
}
function rectShell(R, { wall, wallTop, low, trim, floor, roof, tile = false }) {
  const { w, d, h } = R;
  if (tile) {
    for (let i = 0; i * 1 < w; i++) for (let j = 0; j < d; j++) R.shell.push(paint(plane(1, 1), floor[(i + j) % 2], { p: [i - w / 2 + 0.5, 0, j - d / 2 + 0.5], r: FLAT }));
  } else planks(R, w, d, ...floor);
  for (const [len, off, yaw] of [[w, d / 2, 0], [w, d / 2, Math.PI], [d, w / 2, Math.PI / 2], [d, w / 2, -Math.PI / 2]]) {
    R.put([paint(plane(len, h), wall, { p: [0, h / 2, -off], top: wallTop }), paint(plane(len, 1.05), low, { p: [0, 0.525, -off + 0.04] }),
      paint(box(len, 0.09, 0.12), trim, { p: [0, 1.08, -off + 0.05] }), paint(box(len, 0.16, 0.14), trim, { p: [0, 0.08, -off + 0.05] }), paint(box(len, 0.18, 0.18), trim, { p: [0, h - 0.09, -off + 0.08] })], 0, 0, yaw, 0, R.shell);
  }
  R.shell.push(paint(plane(w, d), roof, { p: [0, h, 0], r: LAY }));
  for (let x = -w / 2 + 2; x < w / 2 - 1; x += 3) R.shell.push(paint(box(0.24, 0.24, d), trim, { p: [x, h - 0.12, 0] }));
}
/** 안쪽에서 본 문. 벽에서 방 안쪽(+z)을 본다. */
function doorway(R, color, arch = true) {
  const list = arch
    ? [paint(cyl(0.98, 0.98, 0.16, 24), WOOD, { p: [0, 1.75, 0], r: LAY }), paint(box(1.96, 1.75, 0.16), WOOD, { p: [0, 0.875, 0] }), paint(cyl(0.8, 0.8, 0.22, 24), color, { p: [0, 1.72, 0], r: LAY }), paint(box(1.6, 1.72, 0.22), color, { p: [0, 0.86, 0] })]
    : [paint(box(2, 2.7, 0.16), WOOD, { p: [0, 1.35, 0] }), paint(box(1.62, 2.48, 0.22), color, { p: [0, 1.24, 0] }), paint(box(1.2, 0.9, 0.26), CREAM, { p: [0, 1.75, 0] })];
  R.put([...list, paint(ball(1), GOLD, { p: [0.56, 1.1, 0.16], s: 0.09 })], 0, -(R.r || R.d / 2) + 0.06);
  R.put([paint(box(2, 0.05, 1.1), '#b7785f', { p: [0, 0.02, 0] }), paint(box(1.7, 0.055, 0.8), '#dba184', { p: [0, 0.022, 0] })], 0, R.door[1] + 0.05);
}
/** 창문. 유리에는 언덕이나 지붕이 보이는 그림을 넣는다. */
function windowAt(R, x, y, z, yaw, w, h, scene = 'hill', frame = CREAM) {
  const f = 0.11;
  R.put([paint(box(w + f * 2, f, 0.2), frame, { p: [0, h / 2, 0.02] }), paint(box(w + 0.45, f * 1.2, 0.36), frame, { p: [0, -h / 2, 0.08] }), paint(box(f, h, 0.2), frame, { p: [-w / 2, 0, 0.02] }), paint(box(f, h, 0.2), frame, { p: [w / 2, 0, 0.02] }),
    ...(w > 1 ? [paint(box(0.06, h, 0.12), frame, { p: [0, 0, 0.02] })] : []), paint(box(w, 0.06, 0.12), frame, { p: [0, h * 0.12, 0.02] })], x, z, yaw, y);
  const out = [paint(plane(w, h), '#e6f4f1', { p: [0, 0, 0], top: '#8ccbea' })], r = rng(Math.round((x + z) * 10) + 400);
  if (scene === 'hill') out.push(paint(plane(w, h * 0.3), '#9ccb80', { p: [0, -h * 0.35, 0.004], top: '#c2de98' }), paint(disc(h * 0.17), '#7fb473', { p: [w * 0.26, -h * 0.17, 0.006] }), paint(disc(h * 0.11), '#8fc07a', { p: [w * 0.4, -h * 0.19, 0.008] }));
  else for (let u = -w / 2; u < w / 2 - 0.1;) { const bw = Math.min(0.35 + r() * 0.5, w / 2 - u), bh = h * (0.25 + r() * 0.38); out.push(paint(plane(bw, bh), ['#e8b9a0', '#cdb4d6', '#f1d9ae', '#a9cfd0'][Math.floor(r() * 4)], { p: [u + bw / 2, -h / 2 + bh / 2, 0.004] })); u += bw; }
  R.put(out, x, z, yaw, y, R.views);
}

// ── 가구 ───────────────────────────
function chair(R, x, z, yaw, color = PEACH, label = '의자에 앉기', y = 0) {
  R.put([paint(box(0.86, 0.12, 0.8), OAK, { p: [0, 0.42, 0], top: PALE }), paint(box(0.74, 0.06, 0.68), color, { p: [0, 0.49, 0.02] }), paint(box(0.86, 0.3, 0.1), OAK, { p: [0, 1.12, -0.38], top: PALE }), paint(box(0.7, 0.09, 0.07), OAK, { p: [0, 0.78, -0.38] }),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(box(0.1, b < 0 ? 1.25 : 0.4, 0.1), WOOD, { p: [a * 0.37, b < 0 ? 0.62 : 0.2, b * 0.34] }))], x, z, yaw, y);
  R.solid(x, z, 0.86, 0.8, y + 0.5, { yaw, y });
  R.seat(x + Math.sin(yaw) * 0.06, z + Math.cos(yaw) * 0.06, y + 0.5, yaw, label);
}
function armchair(R, x, z, yaw, color, top) {
  R.put([paint(box(1.3, 0.42, 1.1), color, { p: [0, 0.3, 0] }), paint(box(0.86, 0.16, 0.86), top, { p: [0, 0.52, 0.08] }), paint(box(1.3, 1.1, 0.3), color, { p: [0, 0.85, -0.45], r: [-0.12, 0, 0], top }), ...[-1, 1].flatMap((s) => [paint(box(0.24, 0.42, 1), color, { p: [s * 0.55, 0.62, 0.02] }), paint(cyl(0.15, 0.15, 1.02), top, { p: [s * 0.55, 0.84, 0.02], r: LAY })]),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(cyl(0.06, 0.05, 0.12, 8), DARK, { p: [a * 0.5, 0.05, b * 0.42] }))], x, z, yaw);
  R.solid(x, z, 1.35, 1.15, 0.6, { yaw });
  R.seat(x + Math.sin(yaw) * 0.12, z + Math.cos(yaw) * 0.12, 0.6, yaw, '안락의자에 앉기');
}
function sofa(R, x, z, yaw, color, top, w = 3) {
  R.put([paint(box(w, 0.42, 1.15), color, { p: [0, 0.3, 0] }), ...[-1, 1].map((s) => paint(box(w / 2 - 0.3, 0.16, 0.9), top, { p: [s * (w / 4 - 0.12), 0.54, 0.08] })), paint(box(w, 1, 0.32), color, { p: [0, 0.82, -0.48], r: [-0.12, 0, 0], top }),
    ...[-1, 1].map((s) => paint(box(0.28, 0.75, 1.15), color, { p: [s * (w / 2 - 0.1), 0.48, 0], top })), paint(box(0.5, 0.5, 0.18), GOLD, { p: [-w / 2 + 0.55, 0.9, -0.12], r: [-0.3, 0.3, 0.1] })], x, z, yaw);
  R.solid(x, z, w + 0.1, 1.2, 0.62, { yaw, bounce: true });
  for (const s of [-1, 1]) { const o = s * w * 0.2; R.seat(x + Math.cos(yaw) * o + Math.sin(yaw) * 0.12, z - Math.sin(yaw) * o + Math.cos(yaw) * 0.12, 0.62, yaw, '소파에 앉기'); }
}
function roundTable(R, x, z, r = 0.95, cloth = null) {
  R.put([paint(cyl(r, r, 0.09, 28), OAK, { p: [0, 0.92, 0], top: PALE }), paint(cyl(0.1, 0.16, 0.9, 10), WOOD, { p: [0, 0.45, 0] }), paint(cyl(0.42, 0.5, 0.08, 14), WOOD, { p: [0, 0.04, 0] }), ...(cloth ? [paint(cyl(r * 0.72, r * 0.72, 0.02, 24), cloth, { p: [0, 0.975, 0] })] : [])], x, z);
  R.round(x, z, r - 0.05, 0.97);
}
function bed(R, x, z, yaw, quilt, w = 2) {
  const patch = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) patch.push(paint(box(w / 4 - 0.02, 0.05, 0.42), quilt[(i * 3 + j) % quilt.length], { p: [(i - 1.5) * (w / 4), 0.735, -0.02 + j * 0.43] }));
  R.put([paint(box(w + 0.1, 0.35, 3), WOOD, { p: [0, 0.25, 0], top: OAK }), paint(box(w, 0.3, 2.85), CREAM, { p: [0, 0.55, 0] }), paint(box(w + 0.06, 0.32, 1.76), quilt[0], { p: [0, 0.55, 0.6] }), ...patch,
    paint(box(w + 0.2, 1.5, 0.14), WOOD, { p: [0, 0.75, -1.5], top: OAK }), paint(box(w + 0.2, 0.75, 0.14), WOOD, { p: [0, 0.38, 1.5], top: OAK }), paint(box(w + 0.3, 0.12, 0.2), PALE, { p: [0, 1.52, -1.5] }),
    paint(ball(), '#ffffff', { p: [0, 0.8, -1.05], s: [w * 0.36, 0.17, 0.32] })], x, z, yaw);
  R.solid(x, z, w + 0.1, 3, 0.74, { yaw, bounce: true });
  R.use(x, z, (I) => (I.state.hour >= 19 || I.state.hour < 5.5 ? '아침까지 자기' : '밤까지 낮잠 자기'), (I) => I.sleep(), { r: 2.3, y: 0.3 });
}
function plant(R, x, z, s = 1, pot = PEACH) {
  R.put([paint(cyl(0.34, 0.25, 0.5, 14), pot, { p: [0, 0.25, 0], s: 1 }), ...[[0, 1.05, 0, 0.42], [0.28, 0.85, 0.1, 0.3], [-0.25, 0.9, 0.14, 0.32], [0.05, 0.85, -0.28, 0.3], [0, 1.4, 0, 0.28]].map(([a, b, c, q]) => paint(ball(), LEAF, { p: [a * s, 0.3 + (b - 0.3) * s, c * s], s: q * s, top: LEAF2 }))], x, z);
  R.round(x, z, 0.4, 1.3 * s);
}
function rug(R, x, z, r, a, b, sx = 1) {
  R.put([[r, a], [r * 0.82, b], [r * 0.55, a], [r * 0.3, b]].map(([q, c], i) => paint(cyl(q, q, 0.02, 36), c, { p: [0, 0.012 + i * 0.006, 0], s: [sx, 1, 1] })), x, z);
}
function pendant(R, x, y, z, color) {
  const top = R.r ? R.h + 0.6 : R.h;
  R.put([paint(cyl(0.025, 0.025, top - y, 6), DARK, { p: [0, (top - y) / 2, 0] }), paint(inward(new THREE.ConeGeometry(0.5, 0.42, 20, 1, true)), CREAM, { p: [0, 0.05, 0] }), paint(new THREE.ConeGeometry(0.51, 0.43, 20, 1, true), color, { p: [0, 0.06, 0] })], x, z, 0, y, R.shell);
  R.glow([paint(ball(1), '#ffe6a8', { s: 0.17 })], x, z, 0, y - 0.1);
}
const picture = (R, x, y, z, yaw, w, h, paints) => R.put([paint(box(w + 0.16, h + 0.16, 0.08), OAK), paint(box(w, h, 0.1), CREAM), ...paints.map(([geo, c, px, py, s = 1]) => paint(geo, c, { p: [px, py, 0.056], s }))], x, z, yaw, y);
/** 책이나 물건이 꽂힌 벽 선반 */
function shelf(R, x, z, yaw, w, h, rows, { seed = 1, kind = 'book', back = DARK, d = 0.55 } = {}) {
  const r = rng(seed * 97 + 5), list = [paint(box(w, h, 0.08), back, { p: [0, h / 2, -d / 2 + 0.04] }), ...[-1, 1].map((s) => paint(box(0.12, h, d), WOOD, { p: [s * (w / 2 - 0.06), h / 2, 0], top: OAK })), paint(box(w + 0.16, 0.14, d + 0.1), OAK, { p: [0, h, 0.02] })];
  const gap = (h - 0.1) / rows;
  for (let k = 0; k < rows; k++) {
    const y = 0.08 + k * gap;
    list.push(paint(box(w - 0.1, 0.08, d - 0.04), OAK, { p: [0, y, 0], top: PALE }));
    for (let u = -w / 2 + 0.2; u < w / 2 - 0.3;) {
      const c = GOODS[Math.floor(r() * 9)], c2 = GOODS[Math.floor(r() * 9)];
      if (kind === 'book') {
        const bw = 0.08 + r() * 0.09, bh = gap * (0.55 + r() * 0.27), lean = r() < 0.08 ? 0.18 : 0;
        if (r() < 0.07) { u += 0.22; continue; }
        list.push(paint(box(bw, bh, d * 0.6), c, { p: [u + bw / 2, y + 0.04 + bh / 2, 0.02], r: [0, 0, lean] }));
        u += bw + 0.012 + lean * 0.5;
      } else {
        const s = Math.min(0.2, gap * 0.3), q = Math.floor(r() * 4), p = [u + s, y + 0.04, 0.05];
        if (q === 0) list.push(paint(cyl(s * 0.8, s * 0.8, s * 1.7), c, { p: [p[0], p[1] + s * 0.85, p[2]] }), paint(cyl(s * 0.86, s * 0.86, s * 0.3), c2, { p: [p[0], p[1] + s * 1.8, p[2]] }));
        else if (q === 1) list.push(paint(box(s * 1.8, s * 1.4, s * 1.6), c, { p: [p[0], p[1] + s * 0.7, p[2]] }), paint(box(s * 0.3, s * 1.42, s * 1.64), c2, { p: [p[0], p[1] + s * 0.71, p[2]] }));
        else if (q === 2) list.push(paint(ball(), c, { p: [p[0], p[1] + s * 0.8, p[2]], s: s * 0.85 }), paint(cyl(s * 0.3, s * 0.4, s * 0.5, 8), c2, { p: [p[0], p[1] + s * 1.7, p[2]] }));
        else list.push(paint(cyl(s * 0.9, s * 0.6, s), c, { p: [p[0], p[1] + s * 0.5, p[2]] }), paint(ball(), LEAF, { p: [p[0], p[1] + s * 1.4, p[2]], s: s * 0.75, top: LEAF2 }));
        u += s * 2 + 0.1 + r() * 0.12;
      }
    }
  }
  R.put(list, x, z, yaw);
  R.solid(x, z, w, d + 0.1, h, { yaw });
}
/** 톱니바퀴. 축은 y 방향 */
function gear(r, teeth, thick, a, b) {
  const out = [paint(ring(r * 0.86, r * 0.12, 32), a, { r: LAY, s: [1, 1, thick / (r * 0.24)] }), paint(cyl(r * 0.2, r * 0.2, thick * 1.3), b)];
  for (let i = 0; i < 6; i++) out.push(paint(box(r * 1.6, thick * 0.6, r * 0.11), b, { r: [0, (i / 6) * Math.PI, 0] }));
  for (let i = 0; i < teeth; i++) { const q = (i / teeth) * TAU; out.push(paint(box(r * 0.16, thick, (r * 3.1) / teeth), b, { p: [Math.cos(q) * r * 1.02, 0, -Math.sin(q) * r * 1.02], r: [0, q, 0] })); }
  return out;
}
/** 모락모락 김이나 가루. go(양)를 부르면 피어오른다. */
function puffs(R, x, y, z, { n = 7, color = '#ffffff', spread = 0.25, rise = 0.9, size = 0.16, always = 0 } = {}) {
  const list = Array.from({ length: n }, (_, i) => {
    const m = new THREE.Mesh(ball(1), new THREE.MeshLambertMaterial({ color, transparent: true, depthWrite: false }));
    R.group.add(m);
    return Object.assign(m, { k: i / n, a: i * 2.4 });
  });
  const it = { power: always, go(p = 1) { it.power = p; } };
  R.live.push((dt) => {
    it.power = Math.max(always, it.power - dt * 0.35);
    for (const m of list) {
      m.k = (m.k + dt * 0.45) % 1;
      m.position.set(x + Math.cos(m.a) * spread * (0.3 + m.k), y + m.k * rise, z + Math.sin(m.a) * spread * (0.3 + m.k));
      m.scale.setScalar(size * (0.4 + m.k));
      m.material.opacity = Math.sin(m.k * Math.PI) * 0.6 * Math.min(1, it.power);
      m.visible = m.material.opacity > 0.01;
    }
  });
  return it;
}
const next = (list) => { let i = -1; return () => list[(i = (i + 1) % list.length)]; };
const onWall = (r, a) => [Math.sin(a) * r, Math.cos(a) * r, a + Math.PI]; // 둥근 벽의 각도 a에서 가운데를 보는 자리
const TUNE = [523, 659, 784, 659, 880, 784, 659, 587, 523, 587, 659, 523];
const chime = (I, notes, gap = 0.2, vol = 0.05) => notes.forEach((f, i) => { I.sound.tone(f, { at: i * gap, dur: 1.1, vol }); I.sound.tone(f * 2, { at: i * gap, dur: 0.5, vol: vol * 0.3 }); });

// ── 언덕 위의 집 ───────────────────────────
function home() {
  const R = new Room({ r: 6.6, h: 4.3 });
  roundShell(R, { wall: '#f6e6c8', wallTop: '#fff3da', low: '#a8cfc0', trim: WOOD, floor: ['#d4a878', '#c99a6b'], roof: ['#eed9b4', '#e2c493'] });
  doorway(R, '#d98f58');
  rug(R, 0, 0.4, 2.1, '#e59a78', '#fbe7c8');

  // 난로
  R.put([paint(box(2.7, 0.24, 1.5), '#b9aea3', { p: [0, 0.12, 0.2] }), ...[-1, 1].map((s) => paint(box(0.62, 1.7, 1), '#c9beb2', { p: [s * 0.95, 0.95, 0], top: '#ded3c4' })), paint(box(2.52, 0.6, 1), '#c9beb2', { p: [0, 1.95, 0], top: '#ded3c4' }), paint(box(1.4, 1.5, 0.2), '#4f4548', { p: [0, 0.9, -0.38] }),
    paint(box(2.9, 0.16, 1.25), OAK, { p: [0, 2.32, 0.05], top: PALE }), paint(box(1.7, 2.8, 0.75), '#d8ccbd', { p: [0, 3.7, -0.12], top: '#eee2d0' }),
    ...[0, 1, 2].map((i) => paint(cyl(0.11, 0.12, 1, 8), '#76594a', { p: [0, 0.36 + (i === 1 ? 0.18 : 0), 0.05 + (i - 1) * 0.2], r: [0, i * 0.5 - 0.5, Math.PI / 2] })),
    paint(cyl(0.16, 0.12, 0.34), NAVY, { p: [-1, 2.57, 0.1] }), ...[0, 1, 2].map((i) => paint(ball(1), [PINK, '#fbdc74', '#ffffff'][i], { p: [-1.1 + i * 0.11, 2.86 + (i % 2) * 0.1, 0.1], s: 0.1 })),
    paint(box(0.5, 0.42, 0.06), GOLD, { p: [0.95, 2.6, 0.05], r: [-0.15, 0, 0] }), paint(box(0.38, 0.3, 0.07), '#a9d8e6', { p: [0.95, 2.6, 0.06], r: [-0.15, 0, 0] })], ...onWall(5.95, 0));
  R.solid(0, 5.9, 2.7, 1.6, 5);
  const flames = ['#ff8a3d', '#ffb648', '#ffe9a0'].map((c, i) => { const m = R.moving([paint(cone(0.36 - i * 0.1, 0.95 - i * 0.22, 8), c)], 0, 0.85 - i * 0.07, 5.72, 0, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.92, depthWrite: false })); m.renderOrder = i; return m; });
  let blaze = 0;
  R.live.push((dt, t) => {
    blaze = Math.max(0, blaze - dt * 0.16);
    R.lamp.on = 1 + blaze * 0.5;
    flames.forEach((f, i) => { f.scale.set(1 + blaze * 0.35 + Math.sin(t * 9 + i) * 0.1, 1 + blaze * 0.45 + Math.sin(t * 11 + i * 2) * 0.16, 1); f.rotation.y = t * (1 + i); });
  });
  R.lamp = { p: [0, 3.1, 3.3], color: '#ffa860', power: 19, flicker: true, on: 1 };
  const log = next(['타닥, 하고 불꽃이 인사했다.', '장작에서 숲 냄새가 난다.', '코끝이 따뜻해졌다. 조금만 더 있다 가야지.']);
  R.use(0, 4.8, '장작 넣기', (I) => { blaze = 1; for (let i = 0; i < 5; i++) setTimeout(() => I.sound.puff(900 + Math.random() * 1500, 0.07, 0.12), i * 130); I.toast('불이 활활', log()); }, { r: 1.6 });
  // 장작 바구니
  R.put([paint(cyl(0.5, 0.42, 0.5, 14), '#c09a66', { p: [0, 0.25, 0], top: '#dcbb86' }), ...[[-0.15, 0.1], [0.16, 0.05], [0, -0.18]].map(([a, b]) => paint(cyl(0.1, 0.1, 0.8, 8), '#8a6a52', { p: [a, 0.55, b], r: [0.15, 0, a] }))], 2.05, 5.2);
  R.round(2.05, 5.2, 0.5, 0.8);

  const [bx, bz, byaw] = onWall(4.75, 1.45);
  bed(R, bx, bz, byaw, ['#7cc2ac', '#fbe7c8', '#e59a78', '#f0c66a']);
  roundTable(R, -3.1, -0.5, 0.95, '#fbe7c8');
  chair(R, -3.1, 1.05, Math.PI, MINT); chair(R, -3.1, -2.05, 0, PEACH);
  R.put([paint(ball(), '#5f8fc0', { p: [0, 0.2, 0], s: [0.25, 0.21, 0.25], top: '#a4c8e4' }), paint(cyl(0.04, 0.07, 0.3, 8), '#5f8fc0', { p: [0.28, 0.24, 0], r: [0, 0, -0.9] }), paint(ring(0.13, 0.03, 14), '#5f8fc0', { p: [-0.26, 0.22, 0] }), paint(ball(1), GOLD, { p: [0, 0.43, 0], s: 0.05 })], -3.1, -0.5, 0.6, 0.97);
  for (const [dx, dz] of [[0.1, 0.55], [-0.12, -0.55]]) R.put([paint(cyl(0.11, 0.08, 0.16), CREAM, { p: [0, 0.08, 0] }), paint(cyl(0.09, 0.09, 0.02), '#a8683f', { p: [0, 0.155, 0] })], -3.1 + dx, -0.5 + dz, 0, 0.97);
  const steam = puffs(R, -2.85, 1.45, -0.6, { size: 0.12, spread: 0.1, always: 0.25 });
  const tea = next(['쑥차 한 모금. 배 속까지 봄이 되었다.', '찻잔이 두 개다. 하나는 언제 올지 모르는 손님 것.', '주전자가 삐이, 하고 노래를 불렀다.']);
  R.use(-3.1, -0.5, '차 따르기', (I) => { steam.go(2.4); I.sound.tone(880, { dur: 0.7, vol: 0.03, to: 1320 }); I.toast('따뜻한 차', tea()); I.eat?.('tea'); }, { r: 1.9 });

  armchair(R, 3.0, 3.35, -2.45, '#c9705c', '#eb9f86');
  shelf(R, ...onWall(6.05, -0.72), 2, 2.2, 3, { seed: 4, kind: 'jar' });
  plant(R, ...onWall(5.8, 2.5).slice(0, 2)); plant(R, ...onWall(5.9, -2.45).slice(0, 2), 0.8, NAVY);
  for (const a of [0.72, 2.0, -1.35, -2.0]) { const [x, z, yaw] = onWall(6.52, a); windowAt(R, x, 2.3, z, yaw, 1.3, 1.25); }
  // 옷걸이와 우산
  R.put([paint(box(1.3, 0.14, 0.1), WOOD), ...[-0.45, 0, 0.45].map((q) => paint(cyl(0.03, 0.03, 0.2, 6), GOLD, { p: [q, -0.03, 0.12], r: LAY })), paint(cyl(0.26, 0.4, 0.75, 10), '#f0c66a', { p: [-0.45, -0.48, 0.16], s: [1, 1, 0.45] }), paint(cone(0.32, 0.3, 14), TEAL, { p: [0.45, 0, 0.2] })], onWall(6.5, 2.8)[0], onWall(6.5, 2.8)[1], onWall(6.5, 2.8)[2], 2.1);
  pendant(R, 0, 3.4, 0.2, TEAL);
  return R;
}

// ── 느림보 풍차 ───────────────────────────
function windmill() {
  const R = new Room({ r: 6.5, h: 6.8, eye: 4.4 });
  roundShell(R, { wall: '#f0dfc3', wallTop: '#fff2dc', low: '#cbbba8', trim: '#8a6a52', floor: ['#cba37a', '#bd9269'], roof: ['#d9b48c', '#b98f6d'], dome: 2 });
  doorway(R, '#8a6a52');
  R.lamp = { p: [-2.4, 3.2, -0.6], color: '#ffc27e', power: 18 };
  const X = 0, Z = 2.4, A = '#b98a5c', B = '#8a6a52';
  // 맷돌과 세로축
  R.put([paint(cyl(1.6, 1.7, 0.6, 24), OAK, { p: [0, 0.3, 0], top: PALE }), paint(cyl(1.35, 1.35, 0.3, 24), '#aaa29a', { p: [0, 0.72, 0] }), paint(box(0.7, 0.12, 0.9), OAK, { p: [0, 0.52, -1.85], r: [0.35, 0, 0] })], X, Z);
  R.round(X, Z, 1.65, 1.15);
  const stone = R.moving([paint(cyl(1.25, 1.25, 0.32, 24), '#bdb5ab', { p: [0, 1.04, 0], top: '#d5cec4' }), ...[0, 1, 2, 3].map((i) => paint(box(1.9, 0.02, 0.07), '#948b82', { p: [0, 1.205, 0], r: [0, (i * Math.PI) / 4, 0] })), paint(cyl(0.17, 0.17, 5.4, 10), DARK, { p: [0, 3.7, 0] }), ...gear(2.1, 28, 0.28, A, B).map((g) => g.translate(0, 5, 0))], X, 0, Z);
  // 지붕 아래 바람을 받는 큰 바퀴 (가로축)
  const wheel = R.moving([...gear(1.7, 22, 0.26, A, B), paint(cyl(0.2, 0.2, 5.5, 10), DARK, { p: [0, 1.6, 0] })], X, 6.75, Z - 2.05);
  const axle = new THREE.Group(); axle.position.copy(wheel.position); axle.rotation.x = -Math.PI / 2; wheel.position.set(0, 0, 0); axle.add(wheel); R.group.add(axle);
  // 벽에서 맞물려 도는 톱니 셋
  const [gx, gz, gyaw] = onWall(6.1, 1.35), wall = new THREE.Group();
  wall.position.set(gx, 2.5, gz); wall.rotation.set(0, gyaw, 0); R.group.add(wall);
  const cogs = [[-0.35, 0, 1.0, 20, '#d98f58', '#a86f55'], [1.18, 0.62, 0.62, 12, '#7cc2ac', '#3f8a86'], [0.75, -1.0, 0.42, 8, '#f0c66a', '#c79a3e']].map(([x, y, r, n, a, b]) => {
    const h = new THREE.Group(), m = R.moving(gear(r, n, 0.2, a, b), 0, 0, 0);
    h.position.set(x, y, 0.1); h.rotation.x = Math.PI / 2; h.add(m); wall.add(h);
    return { m, k: 20 / n };
  });
  R.put([paint(box(3.4, 0.16, 0.12), WOOD, { p: [0.2, 1.35, -0.12] }), paint(box(3.4, 0.16, 0.12), WOOD, { p: [0.2, -1.55, -0.12] }), ...[-1.4, 1.8].map((q) => paint(box(0.16, 3, 0.12), WOOD, { p: [q, -0.1, -0.12] }))], gx, gz, gyaw, 2.5);
  let speed = 0.5, want = 0.5, ang = 0, tick = 0;
  // 레버
  const [lx, lz, lyaw] = onWall(5.6, 0.72);
  R.put([paint(box(0.5, 0.75, 0.5), WOOD, { p: [0, 0.37, 0], top: OAK }), paint(cyl(0.2, 0.2, 0.3), STONE, { p: [0, 0.78, 0], r: [0, 0, Math.PI / 2] })], lx, lz, lyaw);
  R.round(lx, lz, 0.4, 1.3);
  const lever = R.moving([paint(cyl(0.05, 0.06, 1, 8), DARK, { p: [0, 0.5, 0] }), paint(ball(1), CORAL, { p: [0, 1.02, 0], s: 0.13 })], lx, 0.78, lz, lyaw);
  R.live.push((dt, t, I) => {
    speed = damp(speed, want, 1.2, dt); ang += speed * dt;
    stone.rotation.y = ang; wheel.rotation.y = -ang * 1.27;
    cogs.forEach((c, i) => { c.m.rotation.y = ang * (i ? -1.2 : 1.2) * c.k + (i ? 0.13 : 0); });
    lever.rotation.x = damp(lever.rotation.x, want > 1 ? 0.6 : -0.35, 8, dt);
    if (ang - tick > 0.45) { tick = ang; I.sound.puff(240, 0.06, 0.045); }
    flour.power = Math.max(flour.power, want > 1 ? 0.5 : 0);
  });
  const flour = puffs(R, X, 0.6, Z - 1.95, { color: '#fff8ea', rise: 0.5, spread: 0.45 });
  R.use(lx, lz, () => (want > 1 ? '톱니 천천히 돌리기' : '톱니 힘차게 돌리기'), (I) => { want = want > 1 ? 0.5 : 2.2; I.sound.puff(300, 0.2, 0.2); I.sound.tone(want > 1 ? 196 : 294, { dur: 0.5, vol: 0.06, type: 'triangle', to: want > 1 ? 330 : 175 }); I.toast(want > 1 ? '드르륵, 드르륵' : '다시 느릿느릿', want > 1 ? '커다란 톱니가 작은 톱니를 깨우고, 작은 톱니가 맷돌을 깨웠다.' : '역시 이 풍차는 이 빠르기가 어울린다.'); }, { r: 1.8 });

  // 밀가루 자루
  const sack = (x, z, y, s, yaw) => { R.put([paint(ball(), '#ead9b8', { p: [0, 0.42 * s, 0], s: [0.55 * s, 0.46 * s, 0.45 * s], top: '#fbf0d6' }), paint(cyl(0.13 * s, 0.24 * s, 0.24 * s, 10), '#fbf0d6', { p: [0, 0.93 * s, 0] }), paint(ring(0.14 * s, 0.03, 12), CORAL, { p: [0, 0.86 * s, 0], r: LAY }), paint(box(0.3 * s, 0.22 * s, 0.03), MINT, { p: [0, 0.42 * s, 0.44 * s] })], x, z, yaw, y); };
  for (const [x, z, s, yaw] of [[-4.9, 0.9, 1.1, 1.4], [-4.7, 2.1, 1, 2], [-3.9, 3.3, 1.15, 2.5], [-3.7, 1.6, 0.9, 1.8]]) { sack(x, z, 0, s, yaw); R.round(x, z, 0.5 * s, 0.8 * s, { bounce: true }); }
  sack(-4.75, 1.5, 0.78, 0.85, 1.6);
  const dust = puffs(R, -4.1, 0.8, 1.9, { color: '#fffaf0', n: 10, spread: 0.7, size: 0.28 });
  const pat = next(['푸슉! 코가 하얘졌다. 오늘은 조금 멋진 것 같다.', '자루가 폭신해서 위로 뛰어 보고 싶어졌다.', '밀가루에서 햇볕에 말린 들판 냄새가 난다.']);
  R.use(-4.1, 1.9, '밀가루 자루 토닥이기', (I) => { dust.go(1.8); I.sound.puff(260, 0.28, 0.25); I.toast('푹신푹신', pat()); }, { r: 1.9 });

  // 작업대와 의자, 궤짝, 빗자루
  R.put([paint(box(1.9, 0.12, 0.95), OAK, { p: [0, 0.92, 0], top: PALE }), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(box(0.12, 0.88, 0.12), WOOD, { p: [a * 0.82, 0.44, b * 0.36] })), paint(cyl(0.3, 0.22, 0.2), PEACH, { p: [-0.5, 1.07, 0] }), paint(cyl(0.27, 0.27, 0.03), CREAM, { p: [-0.5, 1.17, 0] }), paint(ball(), '#e3b06b', { p: [0.35, 1.07, 0.05], s: [0.3, 0.16, 0.2], top: '#f3cd8d' }), paint(cyl(0.05, 0.05, 0.5, 8), PALE, { p: [0.65, 1.02, -0.25], r: [0, 0.4, Math.PI / 2] })], ...onWall(5.3, 2.15));
  { const [x, z, yaw] = onWall(5.3, 2.15); R.solid(x, z, 1.9, 0.95, 0.98, { yaw }); }
  chair(R, ...onWall(4.1, 2.15).slice(0, 2), 2.15, CORAL);
  for (const [a, q, s] of [[-2.0, 5.6, 1], [-2.2, 5.5, 0.8]]) { const [x, z, yaw] = onWall(q, a); R.put([paint(box(s, s * 0.8, s), OAK, { p: [0, s * 0.4, 0], top: PALE }), ...[0.12, 0.68].map((k) => paint(box(s * 1.04, 0.1, s * 1.04), WOOD, { p: [0, s * k, 0] }))], x, z, yaw + 0.2); R.solid(x, z, s, s, s * 0.8, { yaw: yaw + 0.2 }); }
  R.put([paint(cyl(0.03, 0.03, 1.9, 6), OAK, { p: [0, 1.05, 0] }), paint(cone(0.22, 0.45, 10), '#e3bf62', { p: [0, 0.22, 0] })], onWall(6.1, -2.55)[0], onWall(6.1, -2.55)[1], 0);
  for (const a of [-0.55, -1.15, -1.75, 2.45]) { const [x, z, yaw] = onWall(6.42, a); windowAt(R, x, 2.9, z, yaw, 0.95, 1.2, 'hill', '#c9a27c'); }
  pendant(R, -2.4, 4.3, -0.6, CORAL);
  return R;
}

// ── 끝자락 등대 ───────────────────────────
function lighthouse() {
  const R = new Room({ r: 6.5, h: 11.4, eye: 9.8 }), { r, h } = R;
  R.open = true;
  const DECK = 6.4, IN = 4.5, WELL = 3.1, N = 26, A0 = Math.PI + 0.62, SWEEP = 4.3, GAP = 0.64 * SWEEP, A1 = A0 + SWEEP, LEN = TAU - (SWEEP - GAP);
  const SILL = 7.35, TOP = 10.6, mod = (a) => ((a % TAU) + TAU) % TAU;
  planks(R, r * 2, r * 2, '#c4ab8e', '#b59a7d');
  const tube = (q, y0, y1, t0 = 0, len = TAU, n = 48) => inward(new THREE.CylinderGeometry(q, q, y1 - y0, n, 1, true, t0, len).translate(0, (y0 + y1) / 2, 0));
  for (let i = 0; i < 4; i++) R.shell.push(paint(tube(r, (SILL / 4) * i, (SILL / 4) * (i + 1)), i % 2 ? '#e88a76' : '#fbf1e0', { top: i % 2 ? '#ef9d88' : '#fff8ea' }));
  R.shell.push(paint(ring(r - 0.03, 0.1, 48), '#5a6472', { p: [0, 0.04, 0], r: LAY }), paint(cyl(r + 0.3, r + 0.3, 0.12, 48).toNonIndexed(), '#fff8ea', { p: [0, -0.2, 0] }));
  // 창이 빙 둘러 난 위층과 지붕
  R.shell.push(paint(ring(r - 0.05, 0.14, 48), OAK, { p: [0, SILL, 0], r: LAY }), paint(ring(r - 0.05, 0.14, 48), '#5a6472', { p: [0, TOP, 0], r: LAY }), paint(tube(r, TOP, h), '#5a6472'), paint(inward(new THREE.ConeGeometry(r + 0.1, 2, 32, 1, true)), '#e88a76', { p: [0, h + 1, 0], top: '#c95f4c' }));
  for (let i = 0; i < 14; i++) R.put([paint(box(0.12, TOP - SILL, 0.14), '#5a6472', { p: [0, (TOP + SILL) / 2, r - 0.04] })], 0, 0, (i / 14) * TAU + 0.1, 0, R.shell);

  // 나선 계단
  const stepTop = (i) => ((i + 1) / N) * DECK, stepAt = (a) => { const q = mod(a - A0); return q < SWEEP ? stepTop(Math.floor((q / SWEEP) * N)) : null; };
  for (let i = 0; i < N; i++) {
    const a = A0 + ((i + 0.5) / N) * SWEEP, y = stepTop(i);
    R.put([paint(box(1.1, 0.14, r - IN + 0.1), i % 2 ? '#d4a878' : '#c99a6b', { p: [0, y - 0.07, (r + IN) / 2], top: PALE }), paint(box(0.12, 0.2, r - IN), WOOD, { p: [0, y - 0.22, (r + IN) / 2] })], 0, 0, a);
    if (i > 2 && i % 2) R.put([paint(cyl(0.035, 0.035, 0.95, 6), '#5a6472', { p: [0, y + 0.45, IN + 0.06] })], 0, 0, a);
    if (i > 2) { const b = a - SWEEP / N, q = IN + 0.06, y0 = stepTop(i - 1), p0 = [Math.sin(b) * q, y0 + 0.92, Math.cos(b) * q], p1 = [Math.sin(a) * q, y + 0.92, Math.cos(a) * q], g = cyl(0.05, 0.05, Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) + 0.04, 6);
      const dir = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
      R.parts.push(paint(g, CORAL, { p: [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2] })); }
  }
  // 위층 둘레 마루
  const arc = (q0, q1, flip) => { const g = new THREE.RingGeometry(q0, q1, 44, 1, A1 - Math.PI / 2, LEN).rotateX(-Math.PI / 2); return flip ? inward(g) : g; };
  for (const [q0, q1, c] of [[WELL, 4.2, '#d4a878'], [4.2, 5.35, '#c99a6b'], [5.35, r, '#dcb384']]) R.put([paint(arc(q0, q1), c, { p: [0, DECK, 0] })]);
  R.put([paint(arc(WELL, r, true), '#b08a66', { p: [0, DECK - 0.3, 0] }), paint(tube(WELL, DECK - 0.3, DECK, A1, LEN, 40), WOOD)]);
  for (const y of [0.5, 0.92]) R.put([paint(new THREE.TorusGeometry(WELL + 0.08, y > 0.6 ? 0.055 : 0.03, 6, 44, LEN).rotateZ(A1 - Math.PI / 2).rotateX(-Math.PI / 2), y > 0.6 ? CORAL : '#5a6472', { p: [0, DECK + y, 0] })]);
  for (let i = 0; i <= 14; i++) R.put([paint(cyl(0.035, 0.035, 0.92, 6), '#5a6472', { p: [0, DECK + 0.46, WELL + 0.08] })], 0, 0, A1 + (i / 14) * LEN);
  const fence = (a, q0, q1) => { const m = (q0 + q1) / 2, w = q1 - q0; R.put([paint(box(0.09, 0.09, w), CORAL, { p: [0, DECK + 0.92, m] }), paint(box(0.05, 0.05, w), '#5a6472', { p: [0, DECK + 0.5, m] }), ...[q0, m, q1].map((q) => paint(cyl(0.035, 0.035, 0.92, 6), '#5a6472', { p: [0, DECK + 0.46, q] })), paint(box(0.08, 0.3, w), WOOD, { p: [0, DECK - 0.15, m] })], 0, 0, a); R.solid(Math.sin(a) * m, Math.cos(a) * m, 0.16, w, DECK + 0.95, { yaw: a, y: DECK - 0.3 }); };
  fence(A0 + GAP, WELL, r); fence(A1, WELL, IN);
  R.put([paint(box(0.08, 0.3, r - IN), WOOD, { p: [0, DECK - 0.15, (r + IN) / 2] })], 0, 0, A1);
  R.shell.push(...R.parts.splice(0)); // 계단과 마루는 그림자를 드리우지 않아야 벽이 깨끗하다

  const onDeck = (x, z) => Math.hypot(x, z) > WELL && mod(Math.atan2(x, z) - A1) < LEN;
  R.extra = {
    floorAt(x, z, y) {
      if (y > DECK - STEP_UP && onDeck(x, z)) return DECK;
      const top = Math.hypot(x, z) > IN ? stepAt(Math.atan2(x, z)) : null;
      return top !== null && y > top - STEP_UP ? top : 0;
    },
    roofAt(x, z, y) {
      const top = Math.hypot(x, z) > IN ? stepAt(Math.atan2(x, z)) : null;
      return Math.min(top !== null && y < top - 0.3 ? top - 0.3 : 99, y < DECK - 0.3 && onDeck(x, z) ? DECK - 0.3 : 99);
    },
    push(p, y, rad) {
      const q = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z), to = (k) => { p.x = Math.sin(a) * k; p.z = Math.cos(a) * k; };
      if (y > DECK - 0.4 && y < DECK + 0.55 && q > WELL - 0.1 && q < WELL + rad + 0.1 && onDeck(p.x, p.z)) return to(WELL + rad + 0.1); // 위층 난간
      const top = q > IN - rad ? stepAt(a) : null;
      if (top === null) return;
      if (y <= top - STEP_UP && y + 1.75 > top - 0.3) to(IN - rad); // 계단 아래로는 낮아서 못 지나간다
      else if (top > 0.9 && y > top - STEP_UP && y < top + 0.5 && q > IN && q < IN + rad) to(IN + rad); // 계단 난간
    },
    hit(x, y, z) {
      if (y > DECK - 0.42 && y < DECK + 0.12 && onDeck(x, z)) return true;
      const top = Math.hypot(x, z) > IN - 0.1 ? stepAt(Math.atan2(x, z)) : null;
      return top !== null && y > top - 0.45 && y < top + 0.12;
    },
  };

  // 가운데 매달린 등불: 천천히 도는 렌즈
  const lens = R.moving([paint(ball(1), '#ffe9ae', { s: 0.5 })], 0, 11.5, 0, 0, glowMat);
  const cage = R.moving([...[0, 1, 2, 3].map((i) => paint(ring(1.05, 0.05, 30), GOLD, { r: [0, (i * Math.PI) / 4, 0] })), paint(ring(1.05, 0.07, 30), GOLD, { r: LAY }), paint(cyl(0.06, 0.06, 2.6, 8), '#5a6472', { p: [0, 2.2, 0] }), paint(cyl(0.35, 0.5, 0.25), '#5a6472', { p: [0, 1.1, 0] })], 0, 11.5, 0);
  cage.scale.setScalar(0.8);
  R.lamp = { p: [0, 9.6, 0], color: '#ffd793', power: 40, on: 1 };
  let spin = 0.4;
  R.live.push((dt, t) => { spin = damp(spin, 0.4, 0.5, dt); cage.rotation.y += dt * spin; lens.scale.setScalar(1 + Math.sin(t * 2) * 0.03 + (spin - 0.4) * 0.06); R.lamp.on = 1 + (spin - 0.4) * 0.16; });

  // 아래층: 조타륜, 밧줄, 통, 상자, 의자
  { const [x, z, yaw] = onWall(6.25, 0.0);
    const helm = new THREE.Group(); helm.position.set(x, 1.75, z - 0.35); helm.rotation.set(Math.PI / 2, 0, 0); R.group.add(helm);
    const m = R.moving([paint(ring(0.72, 0.08, 30), WOOD, { r: LAY }), paint(cyl(0.16, 0.16, 0.2), GOLD), ...[0, 1, 2, 3].map((i) => paint(cyl(0.045, 0.045, 2.1, 8), OAK, { r: [0, (i * Math.PI) / 4, Math.PI / 2] }))], 0, 0, 0); helm.add(m);
    R.put([paint(box(0.5, 1.75, 0.4), WOOD, { p: [0, 0.87, 0], top: OAK })], x, z - 0.05, yaw); R.solid(x, z - 0.15, 1.2, 0.8, 2.4);
    let v = 0; R.live.push((dt) => { v *= 1 - dt * 0.7; m.rotation.y += v * dt; });
    const say = next(['섬이 조금 왼쪽으로 돌아간 것 같다. 기분 탓일까?', '선장님이 된 기분. 목적지는 저녁밥.', '옛날에 어느 배가 두고 간 바퀴라고 한다. 아직도 바다 쪽으로만 돌고 싶어 한다.']);
    R.use(x, z - 0.6, '조타륜 돌리기', (I) => { v = 9; for (let i = 0; i < 6; i++) setTimeout(() => I.sound.puff(420, 0.05, 0.1), i * i * 28); I.toast('영차, 뱃머리를 돌려라', say()); }, { r: 1.6 }); }
  R.put([0, 1, 2, 3].map((i) => paint(ring(0.5 - i * 0.03, 0.08, 22), i % 2 ? '#d9c49a' : '#e6d4ae', { p: [0, 0.08 + i * 0.14, 0], r: LAY })), 3.1, -3.0); R.round(3.1, -3.0, 0.58, 0.58);
  for (const [x, z] of [[1.9, 4.6]]) { R.put([paint(cyl(0.45, 0.45, 1.1, 16), '#a87850', { p: [0, 0.55, 0], top: '#c99a6b' }), ...[0.25, 0.85].map((y) => paint(ring(0.465, 0.035, 20), '#5a6472', { p: [0, y, 0], r: LAY }))], x, z); R.round(x, z, 0.46, 1.1); }
  roundTable(R, -2.0, 1.0, 0.8, '#a9d8e6'); chair(R, -2.0, 2.4, Math.PI, NAVY); chair(R, -3.0, -0.2, 0.75, NAVY);
  R.put([paint(cyl(0.18, 0.22, 0.08), '#5a6472', { p: [0, 0.04, 0] }), paint(cyl(0.16, 0.19, 0.08), '#5a6472', { p: [0, 0.46, 0] }), paint(ring(0.12, 0.02, 12), '#5a6472', { p: [0, 0.6, 0] })], -1.85, 0.8, 0, 0.97); R.glow([paint(cyl(0.13, 0.13, 0.34), '#ffe3a0', { p: [0, 0.25, 0] })], -1.85, 0.8, 0, 0.97);
  doorway(R, '#8a6a52');

  // 위층: 망원경과 긴 의자
  { const a = A1 + 1.55, x = Math.sin(a) * 5.4, z = Math.cos(a) * 5.4;
    R.put([...[0, 2.1, 4.2].map((q) => paint(cyl(0.045, 0.055, 1.2, 6), WOOD, { p: [Math.cos(q) * 0.28, 0.55, Math.sin(q) * 0.28], r: [Math.sin(q) * 0.4, 0, Math.cos(q) * 0.4] })), paint(cyl(0.17, 0.12, 1.3, 14), NAVY, { p: [0, 1.32, 0.1], r: [1.35, 0, 0], top: '#7f9fd0' }), paint(cyl(0.2, 0.2, 0.14, 14), GOLD, { p: [0, 1.46, 0.72], r: [1.35, 0, 0] })], x, z, a, DECK);
    R.round(x, z, 0.4, DECK + 1.6, { y: DECK });
    const see = next(['저 멀리 하얀 돛단배가 물수제비처럼 톡톡 건너간다.', '수평선 끝에 아주 작은 섬이 있다. 거기에도 누가 이쪽을 보고 있을까?', '갈매기와 눈이 마주쳤다. 갈매기가 먼저 고개를 돌렸다.']);
    R.use(x, z, '망원경 들여다보기', (I) => { I.sound.tone(587, { dur: 0.5, vol: 0.05, to: 880 }); I.toast('바다가 성큼', see()); }, { r: 1.7, y: DECK }); }
  { const a = A1 + 3.1, x = Math.sin(a) * 5.55, z = Math.cos(a) * 5.55;
    R.put([paint(box(2.3, 0.14, 0.75), OAK, { p: [0, 0.48, 0], top: PALE }), ...[-0.95, 0.95].map((q) => paint(box(0.14, 0.44, 0.6), WOOD, { p: [q, 0.22, 0] })), paint(box(2.1, 0.06, 0.62), '#7f9fd0', { p: [0, 0.57, 0] })], x, z, a, DECK);
    R.solid(x, z, 2.3, 0.75, DECK + 0.6, { yaw: a, y: DECK });
    for (const q of [-0.55, 0.55]) R.seat(x + Math.cos(a) * q, z - Math.sin(a) * q, DECK + 0.6, a, '바다 보며 앉기'); }
  R.use(Math.sin(A1 + 0.75) * 3.6, Math.cos(A1 + 0.75) * 3.6, '등불 빙글 돌리기', (I) => { spin = 5; chime(I, [392, 523, 659, 784], 0.14); I.toast('빙그르르', '불빛이 바다 위를 한 바퀴 달려갔다. 누군가 길을 찾았으면 좋겠다.'); }, { r: 1.7, y: DECK });

  // 창밖 바다
  const sea = [paint(disc(430, 64), '#5fb3bd', { p: [0, -13, 0], r: FLAT })], q = rng(41);
  for (let i = 0; i < 90; i++) { const a = q() * TAU, d = 14 + q() * q() * 190; sea.push(paint(box(2 + q() * 5, 0.02, 0.22 + q() * 0.2), '#d6f1ee', { p: [Math.sin(a) * d, -12.9, Math.cos(a) * d], r: [0, a + (q() - 0.5) * 0.3, 0] })); }
  for (const [a, d, s] of [[A1 + 1.3, 150, 1], [A1 + 2.9, 190, 1.4], [A1 + 4.2, 130, 0.7]]) sea.push(...[[0, 0, 16, 5], [13, 4, 9, 3.4], [-12, -3, 8, 2.6]].map(([x, z, w, t]) => paint(ball(2), '#e6d3a4', { p: [Math.sin(a) * d + x * s, -13, Math.cos(a) * d + z * s], s: [w * s, t * s, w * 0.8 * s], top: '#8fc07a' })));
  const water = R.moving(sea, 0, 0, 0, 0, viewMat);
  const boat = R.moving([paint(new THREE.SphereGeometry(1, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2), '#c86452', { s: [1.4, 1.2, 3] }), paint(cyl(0.1, 0.1, 6, 6), WOOD, { p: [0, 3, 0] }), paint(cone(2.2, 4.6, 3), '#fffaf0', { p: [0, 3.6, -0.6], s: [0.12, 1, 1] })], 0, -12.8, 0, 0, viewMat);
  R.live.push((dt, t) => { water.position.y = Math.sin(t * 0.7) * 0.12; water.position.x = Math.sin(t * 0.23) * 1.6; const b = t * 0.018 + A1 + 1.2; boat.position.set(Math.sin(b) * 62, -12.9 + Math.sin(t * 1.3) * 0.15, Math.cos(b) * 62); boat.rotation.set(0, b + Math.PI / 2, Math.sin(t) * 0.07); });
  return R;
}

// ── 카페 ───────────────────────────
function cafe() {
  const R = new Room({ w: 13, d: 11.5, h: 4.7 });
  rectShell(R, { wall: '#f7dcc4', wallTop: '#fff0dc', low: '#b9d8c4', trim: '#b98a62', floor: ['#fbefd9', '#e8b79c'], roof: '#fff3e0', tile: true });
  doorway(R, TEAL, false);
  R.lamp = { p: [0.5, 3.3, 0.5], color: '#ffc68a', power: 20 };
  // 계산대와 진열장
  R.put([paint(box(6, 1, 1), '#c98f68', { p: [0, 0.5, 0], top: '#dba67c' }), paint(box(6.2, 0.12, 1.15), CREAM, { p: [0, 1.06, 0] }), ...[-2.4, -1.2, 0, 1.2, 2.4].map((x) => paint(box(0.95, 0.7, 0.05), '#e8b48c', { p: [x, 0.52, -0.5] })),
    // 코코아 기계
    paint(box(1.2, 0.85, 0.7), CORAL, { p: [-1.9, 1.55, 0.1], top: '#ea8a76' }), paint(box(1.24, 0.12, 0.74), GOLD, { p: [-1.9, 2, 0.1] }), paint(box(0.9, 0.3, 0.1), CREAM, { p: [-1.9, 1.75, -0.28] }), ...[-0.25, 0.25].map((q) => paint(cyl(0.05, 0.05, 0.22, 8), '#5a6472', { p: [-1.9 + q, 1.45, -0.32] })), paint(box(1, 0.06, 0.4), '#5a6472', { p: [-1.9, 1.16, -0.35] }),
    // 케이크 진열대
    ...[0.9, 1.75, 2.55].flatMap((x, i) => [paint(cyl(0.34, 0.34, 0.04, 20), CREAM, { p: [x, 1.36, 0] }), paint(cyl(0.05, 0.14, 0.24, 10), CREAM, { p: [x, 1.22, 0] }), paint(cyl(0.27, 0.27, 0.24, 18), ['#f2a7b6', '#a8683f', '#fbe39a'][i], { p: [x, 1.5, 0] }), paint(cyl(0.28, 0.28, 0.06, 18), ['#fff', '#fbe7c8', '#fff'][i], { p: [x, 1.64, 0] }), paint(ball(1), CORAL, { p: [x, 1.72, 0], s: 0.07 })])], -1.2, 3.4);
  R.solid(-1.2, 3.4, 6.1, 1.1, 1.12);
  shelf(R, -1.2, 5.4, Math.PI, 5, 2.9, 4, { seed: 8, kind: 'jar', back: '#e6c39c' });
  picture(R, 4.2, 2.8, 5.68, Math.PI, 2.6, 1.5, [[box(2.6, 1.5, 0.02), '#4f5f5b', 0, 0], ...[0, 1, 2, 3].flatMap((i) => [[box(1.1, 0.06, 0.03), '#fbf1dc', -0.35, 0.45 - i * 0.3], [ball(1), GOODS[i], 0.75, 0.45 - i * 0.3, [0.09, 0.09, 0.03]]])]);
  const cup = R.moving([paint(cyl(0.17, 0.12, 0.24), CREAM, { p: [0, 0.12, 0] }), paint(cyl(0.15, 0.15, 0.02), '#a8683f', { p: [0, 0.24, 0] }), paint(ring(0.09, 0.025, 12), CREAM, { p: [0.2, 0.13, 0] }), paint(ball(1), '#fff', { p: [0.03, 0.26, 0.02], s: [0.07, 0.04, 0.07] })], -1.6, 1.12, 3.05);
  cup.visible = false;
  const steam = puffs(R, -1.6, 1.4, 3.05, { size: 0.13, spread: 0.1 });
  let warm = 0; R.live.push((dt) => { warm -= dt; cup.visible = warm > 0; });
  const sip = next(['마시멜로가 배처럼 떠 있다. 선장은 나다.', '첫 모금은 언제나 조금 뜨겁고, 둘째 모금은 언제나 딱 좋다.', '컵 바닥에 웃는 얼굴이 그려져 있었다.']);
  R.use(-1.6, 2.6, '코코아 주문하기', (I) => { warm = 45; steam.go(6); I.sound.puff(1400, 0.8, 0.09); chime(I, [659, 880], 0.7); I.toast('따끈한 코코아 나왔습니다', sip()); I.eat?.('cocoa'); }, { r: 1.6 });

  for (const [x, z, c] of [[-4.2, -0.4, CORAL], [-3.6, -3.5, GOLD], [3.7, -3.4, MINT]]) {
    roundTable(R, x, z, 0.85, CREAM);
    chair(R, x - 1.4, z, Math.PI / 2, c); chair(R, x + 1.4, z, -Math.PI / 2, c);
    R.put([paint(cyl(0.09, 0.07, 0.22), '#a9d8e6', { p: [0, 0.11, 0] }), paint(ball(1), c, { p: [0, 0.34, 0], s: 0.12 }), paint(ball(1), LEAF, { p: [0.08, 0.24, 0.02], s: 0.06 })], x, z, 0, 0.97);
  }
  sofa(R, 5.7, 0.4, -Math.PI / 2, TEAL, MINT, 3.4);
  // 오르골
  R.put([paint(box(0.9, 0.95, 0.7), WOOD, { p: [0, 0.47, 0], top: OAK }), paint(box(0.7, 0.34, 0.5), CORAL, { p: [0, 1.12, 0], top: '#ea8a76' }), paint(box(0.74, 0.05, 0.54), GOLD, { p: [0, 1.3, 0] })], 3.2, 4.9, Math.PI);
  R.solid(3.2, 4.9, 0.9, 0.7, 1.4);
  const doll = R.moving([paint(cone(0.17, 0.32, 14), PINK, { p: [0, 0.16, 0] }), paint(ball(1), '#fbe3cf', { p: [0, 0.4, 0], s: 0.11 }), paint(ball(1), GOLD, { p: [0, 0.52, 0], s: 0.05 }), paint(cyl(0.22, 0.22, 0.03), CREAM)], 3.2, 1.34, 4.9);
  let play = 0; R.live.push((dt) => { play = Math.max(0, play - dt); if (play) doll.rotation.y += dt * 2.4; });
  R.use(3.2, 4.4, '오르골 감기', (I) => { if (play) return; play = 5; chime(I, TUNE, 0.38, 0.045); I.toast('또르르, 또르르', '작은 인형이 빙글빙글 돈다. 아는 노래 같은데 제목이 떠오르지 않는다.'); }, { r: 1.5 });
  for (const [x, yaw] of [[-3.8, 0], [3.8, 0]]) windowAt(R, x, 2.45, -5.7, yaw, 2.5, 1.9, 'town');
  windowAt(R, -6.45, 2.45, -1.6, Math.PI / 2, 2.6, 1.9, 'town');
  for (const x of [-4.2, 0, 3.7]) pendant(R, x, 3.5, -1.8, [CORAL, TEAL, GOLD][Math.round((x + 4.2) / 4)]);
  plant(R, -5.9, -5.1, 1.1); plant(R, 5.9, -5.1, 1.1, TEAL); plant(R, 5.8, 5, 1, CORAL);
  return R;
}

// ── 가게 ───────────────────────────
function shop() {
  const R = new Room({ w: 12.5, d: 11, h: 4.6 });
  rectShell(R, { wall: '#d6e6ec', wallTop: '#f2f8f4', low: '#f3c9a2', trim: '#c08e64', floor: ['#dcb88c', '#d0a878'], roof: '#fdf4e4' });
  doorway(R, CORAL, false);
  R.lamp = { p: [0, 3.3, 0], color: '#ffd09a', power: 20 };
  shelf(R, -3.6, 5.15, Math.PI, 3.6, 2.7, 4, { seed: 21, kind: 'jar', back: '#f1dcc0' });
  shelf(R, 5.9, 1.4, -Math.PI / 2, 4.2, 2.4, 3, { seed: 22, kind: 'jar', back: '#f1dcc0' });
  shelf(R, -5.9, -1.2, Math.PI / 2, 4.2, 2.4, 3, { seed: 23, kind: 'jar', back: '#f1dcc0' });
  // 가운데 진열대
  R.put([paint(box(2.6, 0.6, 1.6), '#e0a27c', { p: [0, 0.3, 0], top: '#f0c09a' }), paint(box(2.8, 0.1, 1.8), CREAM, { p: [0, 0.63, 0] }), paint(box(1.6, 0.4, 0.8), '#e0a27c', { p: [0, 0.86, 0] }), paint(box(1.75, 0.08, 0.95), CREAM, { p: [0, 1.08, 0] }),
    ...[-1.05, -0.55, 0.55, 1.05].flatMap((x, i) => [paint(ball(), GOODS[i + 1], { p: [x, 0.83, -0.65], s: 0.16 }), paint(cone(0.12, 0.2, 10), GOODS[i + 4], { p: [x, 0.78, 0.65] })]), ...[-0.5, 0, 0.5].map((x, i) => paint(cyl(0.16, 0.2, 0.36), GOODS[i * 2], { p: [x, 1.3, 0] })), ...[-0.5, 0, 0.5].map((x, i) => paint(ball(1), GOODS[i * 2 + 1], { p: [x, 1.55, 0], s: 0.13 }))], 0, 0.7);
  R.solid(0, 0.7, 2.8, 1.8, 1.12);
  // 계산대와 종
  R.put([paint(box(3.2, 1, 0.95), '#8fb8b0', { p: [0, 0.5, 0], top: '#a9cfc4' }), paint(box(3.4, 0.12, 1.1), OAK, { p: [0, 1.04, 0], top: PALE }), paint(box(0.8, 0.45, 0.6), GOLD, { p: [0.95, 1.32, 0.05], top: '#fbe0a0' }), paint(box(0.6, 0.3, 0.1), CREAM, { p: [0.95, 1.65, 0.1], r: [0.2, 0, 0] }), paint(cyl(0.2, 0.22, 0.05), WOOD, { p: [-0.6, 1.12, -0.2] })], 1.6, 3.5);
  R.solid(1.6, 3.5, 3.3, 1.05, 1.1);
  const bell = R.moving([paint(new THREE.SphereGeometry(0.17, 16, 8, 0, TAU, 0, Math.PI / 2), GOLD), paint(cyl(0.03, 0.03, 0.08, 8), CORAL, { p: [0, 0.2, 0] })], 1, 1.15, 3.3);
  let ding = 0; R.live.push((dt, t) => { ding = Math.max(0, ding - dt * 1.6); bell.rotation.z = Math.sin(t * 42) * 0.18 * ding; });
  const hello = next(['주인은 잠깐 산책 중이래요. 구경은 얼마든지!', '맑은 소리에 선반의 유리병들도 같이 울렸다.', '한 번 더 누르고 싶은 걸 꾹 참았다. 아주 조금만.']);
  R.use(1, 2.9, '종 울리기', (I) => { ding = 1; I.sound.tone(1568, { dur: 1.3, vol: 0.07 }); I.sound.tone(3140, { dur: 0.7, vol: 0.02 }); I.toast('땡!', hello()); }, { r: 1.4 });
  // 뽑기 기계
  const mx = -1.6 - 2.6, mz = -4.6;
  R.put([paint(box(1, 0.9, 0.8), CORAL, { p: [0, 0.45, 0], top: '#ea8a76' }), paint(cyl(0.16, 0.16, 0.1), GOLD, { p: [0, 0.62, 0.42], r: LAY }), paint(box(0.4, 0.22, 0.06), '#5a4a52', { p: [0, 0.22, 0.4] }), paint(cyl(0.42, 0.42, 0.16, 20), CORAL, { p: [0, 1.76, 0] }),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(cyl(0.03, 0.03, 0.85, 6), GOLD, { p: [a * 0.3, 1.3, b * 0.3] })), ...Array.from({ length: 20 }, (_, i) => paint(ball(1), GOODS[i % 8], { p: [Math.cos(i * 2.4) * 0.24 * (0.4 + (i % 3) * 0.35), 1 + Math.floor(i / 5) * 0.16, Math.sin(i * 2.4) * 0.24 * (0.4 + (i % 3) * 0.35)], s: 0.105 }))], mx, mz);
  R.solid(mx, mz, 1, 0.8, 1.8);
  const prizes = [['유리구슬', '안에 아주 작은 구름이 들어 있다.'], ['도토리 팽이', '세 바퀴 돌고 꾸벅 인사하듯 넘어진다.'], ['조개 단추', '귀에 대면 파도 소리가, 아주 조금 난다.'], ['나무 새', '꼬리를 누르면 짹, 하고 운다. 진짜 새가 대답했다.'], ['별 모양 지우개', '아까워서 못 쓸 것 같다.']], prize = next(prizes);
  const balls = GOODS.slice(0, 5).map((c) => { const m = R.moving([paint(ball(), c, { s: 0.15 }), paint(ring(0.15, 0.02, 18), CREAM, { r: LAY })], mx, 0.2, mz + 0.4); m.visible = false; return m; });
  let roll = 9, which = 0; R.live.push((dt) => { if (roll > 8) return; roll += dt; const k = Math.min(roll / 1.1, 1), e = 1 - (1 - k) ** 2; balls.forEach((m, i) => { m.visible = i === which && roll < 8; }); balls[which].position.set(mx + e * 0.3, 0.17 + Math.abs(Math.sin(k * 9)) * 0.16 * (1 - k), mz + 0.45 + e * 0.95); balls[which].rotation.x = e * 8; });
  R.use(mx, mz + 0.8, '뽑기 기계 돌리기', (I) => { which = (which + 1) % 5; roll = 0; const [n, t] = prize(); for (let i = 0; i < 4; i++) setTimeout(() => I.sound.puff(700, 0.05, 0.14), i * 90); chime(I, [523, 784, 1047], 0.13); I.toast(`데구르르… ${n}!`, t); }, { r: 1.5 });
  // 모자 걸이와 우산꽂이, 의자
  R.put([paint(cyl(0.05, 0.06, 2.1, 8), WOOD, { p: [0, 1.05, 0] }), paint(cyl(0.4, 0.45, 0.08), WOOD, { p: [0, 0.04, 0] }), ...[[0.32, 1.9, 0, CORAL], [-0.3, 1.65, 0.1, GOLD], [0.05, 1.45, 0.33, TEAL], [0, 2.15, 0, NAVY]].flatMap(([x, y, z, c]) => [paint(cyl(0.34, 0.34, 0.03, 18), c, { p: [x, y, z] }), paint(cyl(0.18, 0.21, 0.2, 14), c, { p: [x, y + 0.11, z] })])], 4.9, -4.3); R.round(4.9, -4.3, 0.45, 2.2);
  chair(R, 3.1, -4.6, 0, CORAL, '의자에 앉아 구경하기'); plant(R, 5.6, 4.8, 1, CORAL); plant(R, -5.6, -4.9, 0.9);
  for (const x of [-3.9, 3.7]) windowAt(R, x, 2.6, -5.45, 0, 2.3, 1.7, 'town');
  for (const x of [-3, 0, 3]) pendant(R, x, 3.45, 0.4, x ? TEAL : CORAL);
  // 천장에 건 깃발
  for (let i = 0; i < 18; i++) R.put([paint(cone(0.17, 0.34, 3), GOODS[i % 8], { r: [Math.PI, 0, 0], s: [1, 1, 0.12] })], -5.6 + i * 0.66, -2.6, 0, 3.85 - Math.sin((i / 17) * Math.PI) * 0.45);
  return R;
}

// ── 도서관 ───────────────────────────
function library() {
  const R = new Room({ w: 14.5, d: 12.5, h: 5.6 });
  rectShell(R, { wall: '#e9dcc6', wallTop: '#fbf2de', low: '#9db7a4', trim: '#8a6a52', floor: ['#b98f68', '#ad825b'], roof: '#f7ecd6' });
  doorway(R, '#6f8f7c', false);
  R.lamp = { p: [0, 3.4, 0.4], color: '#ffce94', power: 24 };
  for (const [x, i] of [[-5, 1], [-1.7, 2], [1.7, 3], [5, 4]]) shelf(R, x, 5.9, Math.PI, 3.1, 3.8, 6, { seed: 30 + i });
  for (const s of [-1, 1]) for (const [z, i] of [[2.7, 1], [-0.7, 2]]) shelf(R, s * 6.9, z, -s * Math.PI / 2, 3.1, 3.8, 6, { seed: 40 + i + s });
  // 사다리
  R.put([...[-1, 1].map((s) => paint(box(0.08, 3.9, 0.1), PALE, { p: [s * 0.3, 1.9, 0], r: [0.2, 0, 0] })), ...[0.4, 0.9, 1.4, 1.9, 2.4, 2.9, 3.4].map((y) => paint(box(0.6, 0.07, 0.1), PALE, { p: [0, y, (y - 1.9) * 0.2] }))], 3.35, 5.0); R.solid(3.35, 5.1, 0.8, 0.7, 3.7);
  // 긴 책상
  R.put([paint(box(4.2, 0.12, 1.6), OAK, { p: [0, 0.92, 0], top: PALE }), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(box(0.16, 0.88, 0.16), WOOD, { p: [a * 1.9, 0.44, b * 0.62] })), ...[-1.1, 1.1].flatMap((x) => [paint(cyl(0.15, 0.18, 0.05), GOLD, { p: [x, 1, 0] }), paint(cyl(0.03, 0.03, 0.42, 6), GOLD, { p: [x, 1.2, 0] }), paint(cyl(0.12, 0.27, 0.2, 16), LEAF, { p: [x, 1.45, 0] })]),
    paint(box(0.5, 0.08, 0.36), CORAL, { p: [0.4, 1.02, 0.4], r: [0, 0.3, 0] }), paint(box(0.44, 0.08, 0.34), NAVY, { p: [0.42, 1.1, 0.4], r: [0, 0.1, 0] })], 0, 1.4);
  R.glow([-1.1, 1.1].map((x) => paint(ball(1), '#ffe9b0', { p: [x, 1.35, 0], s: 0.1 })), 0, 1.4);
  R.solid(0, 1.4, 4.2, 1.6, 0.98);
  for (const x of [-1.2, 1.2]) { chair(R, x, 2.75, Math.PI, LEAF, '책상에 앉기'); chair(R, x, 0.05, 0, LEAF, '책상에 앉기'); }
  // 펼친 책
  const mx = -3.6, mz = -3.6;
  R.put([paint(cyl(0.3, 0.4, 0.12), WOOD, { p: [0, 0.06, 0] }), paint(cyl(0.07, 0.09, 1.1, 8), WOOD, { p: [0, 0.6, 0] }), paint(box(1, 0.08, 0.72), OAK, { p: [0, 1.18, 0], r: [-0.45, 0, 0] }), ...[-1, 1].map((s) => paint(box(0.42, 0.05, 0.56), CREAM, { p: [s * 0.215, 1.26, 0.02], r: [-0.45, 0, s * 0.1] }))], mx, mz, Math.PI); R.round(mx, mz, 0.45, 1.4);
  const page = R.moving([paint(box(0.4, 0.012, 0.54), '#fffdf6', { p: [0.2, 0, 0] })], 0, 0, 0), hinge = new THREE.Group();
  hinge.position.set(mx, 1.31, mz); hinge.rotation.set(0.45, Math.PI, 0, 'YXZ'); hinge.rotation.x = -0.45; hinge.add(page); R.group.add(hinge);
  let turn = 9; R.live.push((dt) => { turn += dt; page.rotation.z = clamp(turn / 0.7, 0, 1) * Math.PI; page.visible = turn < 0.8; });
  const read = next(['「비 오는 날의 달팽이」 1쪽. 달팽이는 우산을 사러 갔습니다. 도착하니 날이 개어 있었습니다.', '「구름 요리책」 12쪽. 뭉게구름은 약한 불에 오래 저어 주세요. 간은 노을로 합니다.', '「잃어버린 양말 이야기」 마지막 쪽. 그리하여 두 짝은 서랍 뒤에서 오래오래 행복했습니다.', '「길 잃는 방법」 3쪽. 우선 서두르지 않는다. 이것만 지키면 절반은 성공이다.']);
  R.use(mx, mz, '책장 넘겨 보기', (I) => { turn = 0; I.sound.page(); const t = read(), k = t.indexOf('」') + 1; I.toast(t.slice(0, k), t.slice(k).trim()); }, { r: 1.7 });
  // 지구본
  const gx = 3.6, gz = -3.6;
  R.put([paint(cyl(0.36, 0.44, 0.1), WOOD, { p: [0, 0.05, 0] }), paint(cyl(0.06, 0.08, 0.75, 8), WOOD, { p: [0, 0.45, 0] }), paint(new THREE.TorusGeometry(0.62, 0.035, 6, 24, Math.PI), GOLD, { p: [0, 1.4, 0], r: [0, 0, -Math.PI / 2 - 0.4] })], gx, gz); R.round(gx, gz, 0.6, 2);
  const tilt = new THREE.Group(); tilt.position.set(gx, 1.4, gz); tilt.rotation.z = -0.4; R.group.add(tilt);
  const lands = rng(7), globe = R.moving([paint(ball(3), '#7fb9d6', { s: 0.55, top: '#a6d4e4' }), ...Array.from({ length: 11 }, () => { const a = lands() * TAU, e = (lands() - 0.5) * 2, c = Math.cos(e); return paint(ball(1), '#8fc07a', { p: [Math.sin(a) * c * 0.47, Math.sin(e) * 0.47, Math.cos(a) * c * 0.47], s: 0.1 + lands() * 0.09 }); })], 0, 0, 0); tilt.add(globe);
  let gv = 0.2; R.live.push((dt) => { gv = damp(gv, 0.2, 0.7, dt); globe.rotation.y += gv * dt; });
  R.use(gx, gz, '지구본 돌리기', (I) => { gv = 11; I.sound.puff(1200, 0.5, 0.06); I.toast('빙그르르 톡', '손가락이 멈춘 곳은 바다 한가운데. 다음 여행은 헤엄 연습부터.'); }, { r: 1.7 });
  armchair(R, -5.4, -4.6, 0.85, '#5f8f7c', '#8fbda2'); armchair(R, 5.4, -4.6, -0.85, '#c9705c', '#eb9f86');
  rug(R, 0, -2.6, 1.7, '#7f9a86', '#efe2c4', 1.5);
  for (const x of [-3.6, 3.6]) windowAt(R, x, 3, -6.2, 0, 2, 2.3, 'town', PALE);
  for (const s of [-1, 1]) windowAt(R, s * 7.2, 3, -4.3, -s * Math.PI / 2, 1.8, 2.1, 'town', PALE);
  for (const x of [-4, 0, 4]) pendant(R, x, 4.2, -0.8, '#6f8f7c');
  return R;
}

// ── 아파트 ───────────────────────────
function apartment() {
  const R = new Room({ w: 13, d: 11, h: 4.5 });
  rectShell(R, { wall: '#e6dcec', wallTop: '#fbf4f2', low: '#c9bfdc', trim: '#b8967a', floor: ['#e2c096', '#d8b386'], roof: '#fffaf0' });
  doorway(R, NAVY, false);
  bed(R, 5.2, 3.7, Math.PI, ['#8f9fd0', '#fbe7c8', '#f2a7b6', '#c9bfdc']);
  sofa(R, -3.6, -1.6, 0, '#d98a78', '#f2b09c', 3.2);
  R.put([paint(box(1.9, 0.1, 0.9), OAK, { p: [0, 0.5, 0], top: PALE }), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(box(0.1, 0.45, 0.1), WOOD, { p: [a * 0.8, 0.22, b * 0.32] })), paint(box(0.5, 0.05, 0.36), MINT, { p: [-0.4, 0.58, 0], r: [0, 0.3, 0] }), paint(cyl(0.1, 0.08, 0.16), CORAL, { p: [0.5, 0.63, 0.1] })], -3.6, 0.6); R.solid(-3.6, 0.6, 1.9, 0.9, 0.55);
  rug(R, -3.6, 0.2, 1.7, '#8f9fd0', '#f3ecf6', 1.35);
  // 부엌
  R.put([paint(box(4.4, 1, 0.9), '#a9cfc4', { p: [0, 0.5, 0], top: '#c0dfd3' }), paint(box(4.5, 0.1, 1), CREAM, { p: [0, 1.04, 0] }), ...[-1.6, -0.55, 0.55, 1.6].flatMap((x) => [paint(box(0.96, 0.78, 0.04), '#c0dfd3', { p: [x, 0.5, 0.45] }), paint(ball(1), GOLD, { p: [x + 0.34, 0.72, 0.5], s: 0.045 })]), paint(box(0.9, 0.04, 0.6), '#5a6472', { p: [-1.4, 1.1, 0] }), paint(cyl(0.28, 0.26, 0.3), CORAL, { p: [-1.4, 1.26, 0] }), paint(cyl(0.3, 0.3, 0.04), '#ea8a76', { p: [-1.4, 1.43, 0] }), paint(ball(1), GOLD, { p: [-1.4, 1.49, 0], s: 0.05 }), paint(box(0.8, 0.05, 0.5), '#bcc6cc', { p: [0.4, 1.1, 0] }), paint(new THREE.TorusGeometry(0.16, 0.03, 6, 12, Math.PI), '#8e9aa3', { p: [0.4, 1.3, -0.28] }), ...[0, 1, 2].map((i) => paint(cyl(0.12, 0.12, 0.26 + i * 0.08), GOODS[i + 2], { p: [1.3 + i * 0.3, 1.24, -0.12] })),
    paint(box(4.4, 0.08, 0.4), OAK, { p: [0, 2.35, -0.25] }), ...[-1.7, -1.2, -0.6, 0.2, 0.8, 1.5].map((x, i) => paint(cyl(0.13, 0.1, 0.24), GOODS[i], { p: [x, 2.5, -0.25] }))], -3.9, 5, Math.PI); R.solid(-3.9, 5, 4.5, 1, 1.09);
  const soup = puffs(R, -2.5, 1.6, 5, { size: 0.15, spread: 0.12, always: 0.3 });
  const taste = next(['당근이 별 모양으로 썰려 있다. 누가 그랬을까. 나다.', '조금 싱겁다. 소금을 한 꼬집, 콧노래를 두 꼬집.', '보글보글 소리는 집에서 나는 소리 중에 제일 좋다.']);
  R.use(-2.5, 4.1, '수프 맛보기', (I) => { soup.go(3); I.sound.puff(700, 0.4, 0.07); I.toast('보글보글', taste()); I.eat?.('soup'); }, { r: 1.4 });
  // 어항
  const fx = 5.9, fz = -1.2;
  R.put([paint(box(0.8, 0.95, 1.9), WOOD, { p: [0, 0.47, 0], top: OAK }), paint(box(0.7, 0.1, 1.7), '#e6d4ae', { p: [0, 1.05, 0] }), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(box(0.05, 1, 0.05), '#5a6472', { p: [a * 0.34, 1.5, b * 0.84] })), paint(box(0.76, 0.1, 1.76), '#5a6472', { p: [0, 2.03, 0] }), paint(ball(1), STONE, { p: [0.05, 1.12, 0.5], s: [0.16, 0.13, 0.2] }), ...[-0.6, -0.45, 0.2].map((q, i) => paint(cone(0.07, 0.4 + i * 0.12, 6), LEAF, { p: [0.1, 1.3, q], top: LEAF2 }))], fx, fz); R.solid(fx, fz, 0.8, 1.9, 2.1);
  R.put([paint(plane(1.72, 0.96), '#8fd0dc', { p: [0, 0, 0], top: '#c4ecee' })], fx + 0.33, fz, -Math.PI / 2, 1.52);
  const fish = [CORAL, GOLD, '#8f8fdc'].map((c, i) => ({ m: R.moving([paint(ball(1), c, { s: [0.05, 0.08, 0.13] }), paint(cone(0.07, 0.12, 4), c, { p: [0, 0, -0.16], r: [Math.PI / 2, 0, 0], s: [0.4, 1, 1] })], fx, 1.5, fz), i }));
  let hungry = 0; R.live.push((dt, t) => { hungry = Math.max(0, hungry - dt * 0.2); for (const { m, i } of fish) { const s = t * (0.5 + i * 0.13) * 1.2 + i * 2; m.position.set(fx - 0.12 - i * 0.05, 1.35 + i * 0.16 + Math.sin(t * 1.4 + i) * 0.05 + hungry * 0.2, fz + Math.sin(s) * 0.66 * (1 - hungry * 0.6)); m.rotation.y = damp(m.rotation.y, Math.cos(s) > 0 ? 0 : Math.PI, 6, dt); } });
  R.use(fx - 0.7, fz, '물고기에게 밥 주기', (I) => { hungry = 1; chime(I, [784, 988, 1175], 0.12, 0.035); I.toast('뻐끔뻐끔', '셋이 나란히 올라왔다. 맨 앞이 아침이, 가운데가 점심이, 끝이 저녁이다.'); }, { r: 1.5 });
  // 스탠드
  let on = true; const lx = -6 + 0.2, lz = -1.5;
  R.put([paint(cyl(0.3, 0.34, 0.08), DARK, { p: [0, 0.04, 0] }), paint(cyl(0.035, 0.035, 1.9, 8), DARK, { p: [0, 1, 0] })], lx, lz); R.round(lx, lz, 0.3, 2.2);
  const shade = R.moving([paint(cyl(0.28, 0.46, 0.5, 20), '#ffe6ae')], lx, 2.05, lz, 0, glowMat), off = R.moving([paint(cyl(0.28, 0.46, 0.5, 20), '#d9c8a4')], lx, 2.05, lz);
  R.lamp = { p: [-4.6, 2.5, -0.9], color: '#ffc68c', power: 20, on: 1 };
  R.live.push(() => { shade.visible = on; off.visible = !on; });
  R.use(lx, lz, () => (on ? '스탠드 끄기' : '스탠드 켜기'), (I) => { on = !on; R.lamp.on = on ? 1 : 0.12; I.sound.puff(1800, 0.04, 0.2); }, { r: 1.3 });
  // 책상
  R.put([paint(box(2.2, 0.1, 0.95), OAK, { p: [0, 0.92, 0], top: PALE }), ...[-0.95, 0.95].map((x) => paint(box(0.1, 0.88, 0.85), WOOD, { p: [x, 0.44, 0] })), paint(box(0.5, 0.04, 0.36), CREAM, { p: [0, 0.99, 0.1], r: [0, 0.2, 0] }), paint(cyl(0.08, 0.07, 0.2), NAVY, { p: [0.7, 1.07, -0.2] }), ...[0, 1, 2].map((i) => paint(cyl(0.012, 0.012, 0.28, 5), GOODS[i], { p: [0.68 + i * 0.03, 1.22, -0.2], r: [0, 0, (i - 1) * 0.2] }))], 1.2, 4.95, Math.PI); R.solid(1.2, 4.95, 2.2, 0.95, 0.97);
  chair(R, 1.2, 3.8, 0, NAVY, '책상에 앉기');
  windowAt(R, 1.2, 2.6, 5.45, Math.PI, 2.4, 1.6, 'town'); windowAt(R, -3.9, 2.6, -5.45, 0, 3.2, 1.9, 'town'); windowAt(R, 3.9, 2.6, -5.45, 0, 2.6, 1.9, 'town'); windowAt(R, -6.45, 2.6, 1.9, Math.PI / 2, 2.4, 1.7, 'town');
  picture(R, 6.42, 2.6, 1.5, -Math.PI / 2, 1.2, 0.9, [[box(1.2, 0.4, 0.02), '#9ccb80', 0, -0.25], [ball(1), GOLD, 0.3, 0.2, [0.12, 0.12, 0.02]]]);
  plant(R, -5.7, -4.8, 1.1, NAVY); plant(R, 5.8, -4.7, 1, CORAL); plant(R, 3.4, 4.9, 0.8);
  pendant(R, 0.8, 3.4, 0.6, '#d98a78');
  return R;
}

const PLANS = { home, windmill, lighthouse, cafe, shop, library, apartment };
export const ROOM_KINDS = Object.keys(PLANS);
/** 모르는 이름이면 아파트로 만든다 */
export const buildRoom = (kind) => (PLANS[kind] ?? apartment)().done();
// 다른 배경이 방을 더할 때 쓰는 도구 (town-rooms.js)
export { PLANS, Room, rectShell, doorway, windowAt, chair, roundTable, plant, pendant, picture, shelf, puffs, next, chime };
