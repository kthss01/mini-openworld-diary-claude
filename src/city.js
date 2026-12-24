import * as THREE from 'three';
import { paint, toon, paintMat, rng } from './util.js';
import { PLACES } from './data.js';
import { CAR_SPOTS } from './city-data.js';
import { SLABS, BLOCKS, EDGES, ROADS, PLAN, SPANS, RIVER, ROAD, CURB, LAWN, HALF_ROAD, AWNINGS, CityTerrain, plantCity } from './city-plan.js';
import { Kit, Signs, raise } from './city-build.js';

export { CityTerrain, plantCity };

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
const sphere = (...a) => new THREE.SphereGeometry(1, ...a);
const X0 = SLABS[0].x1, X1 = SLABS[1].x0, SPAN = X1 - X0;
export const BRIDGE_TOP = CURB + 2.1;

/** 보도블록과 아스팔트의 잔무늬 */
function tile(draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  draw(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 도시의 길, 건물, 소품. 숲의 Props와 같은 이름의 함수들을 갖는다. */
export class CityProps {
  constructor(terrain, colliders) {
    this.T = terrain; this.col = colliders;
    this.group = new THREE.Group();
    this.platforms = [];
    this.doors = []; // 들어갈 수 있는 문 { id, name, x, z, yaw, room }
    this.glow = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.dark = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.signs = new Signs();
    this.misc = new Kit(); this.shine = new Kit();
    this.#ground(); this.#marks(); this.#buildings(); this.#lamps(); this.#street(); this.#bridges();
    this.#plaza(); this.#park(); this.#market(); this.#tram(); this.#dino(); this.#mural(); this.#garden(); this.#pier(); this.#hill();
    this.group.add(this.misc.mesh(paintMat), this.shine.mesh(this.glow, { cast: false, receive: false }));
    this.group.add(this.signs.kit.mesh(toon({ map: this.signs.tex }), { cast: false, uv: true }));
    this.signs.draw();
    // 손글씨 글꼴이 늦게 오면 간판을 다시 쓴다
    document.fonts?.load('700 62px Gaegu', '가나다').then(() => this.signs.draw()).catch(() => {});
  }

  #at(x, z, yaw = 0, y = null) { y ??= this.T.heightAt(x, z); this.misc.frame(x, y, z, yaw); this.shine.frame(x, y, z, yaw); return this.misc; }
  #mesh(parts, x, y, z, yaw = 0) {
    const k = new Kit(); k.add(...parts);
    const m = k.mesh(paintMat);
    m.position.set(x, y, z); m.rotation.y = yaw;
    this.group.add(m);
    return m;
  }

  // ── 바닥 ───────────────────────────
  #ground() {
    const road = new Kit(), walk = new Kit(), lawn = new Kit(), skirt = '#b8ab9c';
    for (const s of SLABS) {
      road.quad([s.x0, ROAD, s.z1], [s.x1, ROAD, s.z1], [s.x1, ROAD, s.z0], [s.x0, ROAD, s.z0], [0, 1, 0], '#a7a2b3');
      const w = s.x1 - s.x0, d = s.z1 - s.z0;
      road.frame((s.x0 + s.x1) / 2, 0, (s.z0 + s.z1) / 2);
      for (let i = 0; i < 4; i++) road.pane(i, w, d, 0, 1.4, i % 2 ? d : w, ROAD - 1.4, 0, skirt);
      road.frame(0, 0, 0);
    }
    for (const b of BLOCKS) walk.prism((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.x1 - b.x0, b.z1 - b.z0, 2.6, ROAD - 0.05, CURB, '#cfc3b6', '#e6dccd', b.kind === 'plaza' ? '#f3e3d0' : '#ebe1d2');
    for (const e of EDGES) walk.box((e.x0 + e.x1) / 2, 1.4, (e.z0 + e.z1) / 2, e.x1 - e.x0, CURB - 1.4, e.z1 - e.z0, '#cfc3b6', '#ebe1d2');
    for (const l of PLAN.lawns) lawn.prism((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2, l.x1 - l.x0, l.z1 - l.z0, 1.2, CURB - 0.02, LAWN, '#cdbfae', '#cdbfae', '#9ccb6c');
    const uv = (k, s) => { for (let i = 0; i < k.p.length; i += 3) k.uv.push(k.p[i] * s, k.p[i + 2] * s); };
    uv(road, 0.25); uv(walk, 0.4);
    const r = rng(6);
    const grit = tile((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 420; i++) { g.fillStyle = r() < 0.5 ? 'rgba(70,60,90,.07)' : 'rgba(255,255,255,.4)'; g.fillRect(r() * 128, r() * 128, 2, 2); } });
    const brick = tile((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.fillStyle = 'rgba(150,120,95,.05)'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); g.strokeStyle = 'rgba(150,125,105,.17)'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64); g.strokeRect(64, 64, 64, 64); g.strokeRect(64, 0, 64, 64); g.strokeRect(0, 64, 64, 64); });
    this.group.add(road.mesh(toon({ vertexColors: true, map: grit }), { cast: false, uv: true }), walk.mesh(toon({ vertexColors: true, map: brick }), { cast: false, uv: true }), lawn.mesh(paintMat, { cast: false }));
  }

  /** 가운데 점선과 횡단보도 */
  #marks() {
    const k = new Kit(), y = ROAD + 0.02, white = '#fbf6ea';
    const flat = (x0, x1, z0, z1, c) => k.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], c);
    const crossed = (r) => ROADS.filter((q) => q.v !== r.v && r.at >= q.a - 0.1 && r.at <= q.b + 0.1 && q.at >= r.a - 0.1 && q.at <= r.b + 0.1).map((q) => q.at).sort((a, b) => a - b);
    for (const r of ROADS) {
      const cuts = crossed(r), ends = [...cuts];
      if (r.b > ends.at(-1) + 6) ends.push(r.b + HALF_ROAD);
      for (let i = 0; i < ends.length - 1; i++) {
        const a = ends[i] + HALF_ROAD, b = ends[i + 1] - HALF_ROAD, n = Math.floor((b - a - 11) / 5);
        for (let j = 0; j < n; j++) {
          const t = (a + b) / 2 + (j - (n - 1) / 2) * 5;
          if (r.v) flat(r.at - 0.09, r.at + 0.09, t - 1.2, t + 1.2, '#f7e3a4'); else flat(t - 1.2, t + 1.2, r.at - 0.09, r.at + 0.09, '#f7e3a4');
        }
        for (const [c, on] of [[a + 2.4, true], [b - 2.4, cuts.includes(ends[i + 1])]]) if (on) for (let j = -3; j <= 3; j++) {
          const o = r.at + j * 1.3;
          if (r.v) flat(o - 0.36, o + 0.36, c - 1.5, c + 1.5, white); else flat(c - 1.5, c + 1.5, o - 0.36, o + 0.36, white);
        }
      }
    }
    // 광장의 주차 칸
    for (const [, x, z] of CAR_SPOTS.slice(0, 4)) for (const [x0, x1, z0, z1] of [[-1.45, -1.33, -2.4, 2.4], [1.33, 1.45, -2.4, 2.4], [-1.45, 1.45, -2.52, -2.4]]) k.quad([x + x0, CURB + 0.02, z + z1], [x + x1, CURB + 0.02, z + z1], [x + x1, CURB + 0.02, z + z0], [x + x0, CURB + 0.02, z + z0], [0, 1, 0], white);
    this.group.add(k.mesh(toon({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { cast: false }));
  }

  // ── 건물 ───────────────────────────
  #buildings() {
    const sets = new Map();
    for (const b of PLAN.buildings) {
      if (!sets.has(b.b)) sets.set(b.b, { body: new Kit(), lit: new Kit(), dim: new Kit(), signs: this.signs });
      const s = sets.get(b.b), y = b.kind === 'house' ? LAWN : CURB, h = raise(b, s, y);
      this.col.addBox(b.x, b.z, b.w, b.d, b.yaw, { tall: y + h });
      if (!b.door) continue;
      const u = b.kind === 'shop' ? 1.6 : 0, v = b.d / 2 + 1.5, cs = Math.cos(b.yaw), sn = Math.sin(b.yaw);
      this.doors.push({ id: b.door.id, name: b.door.name, x: b.x + u * cs + v * sn, z: b.z - u * sn + v * cs, yaw: Math.round(Math.atan2(-sn, -cs) * 1e4) / 1e4 + 0, room: b.door.room });
      for (const s2 of [-1, 1]) { const a = u + s2 * 1.95, c = b.d / 2 + 0.55; this.col.add(b.x + a * cs + c * sn, b.z - a * sn + c * cs, 0.38); }
    }
    for (const s of sets.values()) {
      this.group.add(s.body.mesh(paintMat));
      if (!s.lit.empty) this.group.add(s.lit.mesh(this.glow, { cast: false, receive: false }));
      if (!s.dim.empty) this.group.add(s.dim.mesh(this.dark, { cast: false, receive: false }));
    }
    const k = this.misc;
    for (const h of PLAN.hedges) {
      this.#at(h.x, h.z);
      if (h.c === 'hedge') k.prism(0, 0, h.w, h.d, 0.33, 0, 0.85, '#5f9a55', '#9acb6e');
      else { for (const y of [0.3, 0.65]) k.box(0, y, 0, h.w, 0.13, 0.08, '#f3ead9'); const n = Math.round(h.w / 0.55); for (let i = 0; i <= n; i++) k.box(-h.w / 2 + (i * h.w) / n, 0, 0, 0.16, 0.95, 0.12, '#f3ead9', '#ffffff'); }
      this.col.addBox(h.x, h.z, h.w, Math.max(0.3, h.d - 0.2), 0, { top: LAWN + 0.7 });
    }
  }

  #lamps() {
    const L = PLAN.lamps, n = L.length, m = new THREE.Matrix4();
    const pole = new Kit();
    pole.add(paint(cyl(0.16, 0.2, 0.4, 8), '#6b7488', { p: [0, 0.2, 0] }), paint(cyl(0.055, 0.075, 3.5, 7), '#7b8499', { p: [0, 1.9, 0] }), paint(new THREE.TorusGeometry(0.14, 0.035, 5, 12), '#7b8499', { p: [0, 3.3, 0], r: [Math.PI / 2, 0, 0] }), paint(new THREE.ConeGeometry(0.34, 0.26, 10), '#6b7488', { p: [0, 4.12, 0] }));
    const make = (geo, mat, cast) => { const q = new THREE.InstancedMesh(geo, mat, n); q.castShadow = cast; this.group.add(q); return q; };
    const poles = make(pole.mesh(paintMat).geometry, paintMat, true), bulbs = make(new THREE.SphereGeometry(0.25, 12, 8), this.glow, false);
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,176,84,.8)'); gr.addColorStop(0.45, 'rgba(255,160,72,.34)'); gr.addColorStop(1, 'rgba(255,150,64,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    this.poolMat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });
    this.pools = make(new THREE.CircleGeometry(5.6, 20).rotateX(-Math.PI / 2), this.poolMat, false);
    this.pools.renderOrder = 1;
    L.forEach(([x, z], i) => {
      const y = this.T.heightAt(x, z);
      poles.setMatrixAt(i, m.makeTranslation(x, y, z)); bulbs.setMatrixAt(i, m.makeTranslation(x, y + 3.78, z)); this.pools.setMatrixAt(i, m.makeTranslation(x, y + 0.08, z));
      this.col.add(x, z, 0.2, y + 3.6);
    });
  }

  #street() {
    const r = rng(77);
    for (const [x, z, yaw] of PLAN.benches) {
      const k = this.#at(x, z, yaw);
      k.box(0, 0.5, 0, 2, 0.12, 0.62, '#c99a6b', '#dcb384', true); k.box(0, 0.75, -0.3, 2, 0.45, 0.1, '#c99a6b', '#dcb384', true);
      for (const s of [-0.8, 0.8]) k.box(s, 0, 0, 0.13, 0.75, 0.5, '#7b8499');
      this.platforms.push({ x, z, w: 2, d: 0.7, yaw, top: this.T.heightAt(x, z) + 0.62 });
    }
    // 모퉁이마다 우체통, 소화전, 화분이 하나씩
    for (const b of BLOCKS) for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const x = (sx > 0 ? b.x1 : b.x0) - sx * 3.4, z = (sz > 0 ? b.z1 : b.z0) - sz * 3.4, k = this.#at(x, z, Math.atan2(sx, sz)), q = r();
      if (q < 0.2) k.add(paint(cyl(0.3, 0.34, 1, 12), '#d9534a', { p: [0, 0.55, 0], top: '#ea7263' }), paint(sphere(12, 6, 0, 6.2832, 0, 1.6), '#ea7263', { p: [0, 1.04, 0], s: [0.34, 0.24, 0.34] }), paint(box(0.32, 0.05, 0.05), '#7d2f2b', { p: [0, 0.86, 0.32] }));
      else if (q < 0.4) k.add(paint(cyl(0.17, 0.22, 0.6, 9), '#e2b04e', { p: [0, 0.3, 0], top: '#f5d480' }), paint(ball(1), '#f5d480', { p: [0, 0.62, 0], s: 0.18 }), paint(cyl(0.08, 0.08, 0.56, 7), '#c9923a', { p: [0, 0.42, 0], r: [0, 0, Math.PI / 2] }));
      else if (q < 0.75) { k.prism(0, 0, 1.2, 1.2, 0.3, 0, 0.5, '#c9825e', '#dd9c76'); k.prism(0, 0, 1.3, 1.3, 0.6, 0.5, 1, '#5f9a55', '#a7d277'); k.add(...[[0.3, 0.2], [-0.25, 0.35], [0.1, -0.3], [-0.35, -0.15]].map(([a, c], i) => paint(ball(1), ['#f2a7b6', '#fbdc74', '#ffffff', '#c9a2e4'][i], { p: [a, 1.03, c], s: 0.12 }))); }
      else continue;
      this.col.add(x, z, q < 0.4 ? 0.3 : 0.62, CURB + 1);
    }
    // 신호등: 번갈아 켜지는 두 묶음
    this.signals = [0, 1].map(() => ({ go: new THREE.MeshBasicMaterial(), stop: new THREE.MeshBasicMaterial() }));
    const lights = this.signals.map(() => [new Kit(), new Kit()]);
    for (const x of [-70, -10]) for (const z of [-120, -60, 0]) for (const [sx, sz, g] of [[1, 1, 0], [-1, -1, 0], [1, -1, 1], [-1, 1, 1]]) {
      const px = x + sx * 6.1, pz = z + sz * 6.1, yaw = [Math.PI / 2, 0][g] + (sx < 0 ? Math.PI : 0), k = this.#at(px, pz, yaw, CURB);
      k.box(0, 0, 0, 0.14, 3.4, 0.14, '#6b7488', '#7b8499'); k.box(0, 3.1, 0.06, 0.5, 1.05, 0.4, '#e2b04e', '#f5d480', true);
      lights[g].forEach((q, i) => { q.frame(px, CURB, pz, yaw); q.add(paint(cyl(0.15, 0.15, 0.06, 12), '#fff', { p: [0, 3.36 + i * 0.5, 0.28], r: [Math.PI / 2, 0, 0] })); });
      this.col.add(px, pz, 0.15);
    }
    lights.forEach(([go, stop], i) => this.group.add(go.mesh(this.signals[i].go, { cast: false }), stop.mesh(this.signals[i].stop, { cast: false })));
  }

  // ── 다리 ───────────────────────────
  #bridges() {
    const k = this.misc, cx = (X0 + X1) / 2;
    for (const z of SPANS) {
      this.#at(cx, z, 0, 0);
      k.box(0, ROAD - 0.6, 0, SPAN, 0.6, 2 * HALF_ROAD, '#8f8a9c', '#a7a2b3', true);
      for (const s of [-1, 1]) {
        k.box(0, ROAD - 0.6, s * 6.5, SPAN, CURB - ROAD + 0.6, 3, '#cfc3b6', '#ebe1d2', true);
        k.box(0, CURB, s * 7.85, SPAN, 0.9, 0.3, '#f3e4c8', '#fff8ea'); k.box(0, CURB + 0.9, s * 7.85, SPAN, 0.14, 0.5, '#e0705d');
        for (const x of [-12, 0, 12]) { this.shine.prism(x, s * 7.85, 0.5, 0.5, 0.24, CURB + 1.04, CURB + 1.5, '#ffffff'); k.box(x, -4, s * 5, 2, ROAD + 3.5, 2.4, '#b8ab9c', '#d8cbbb'); }
        this.col.addBox(cx, z + s * 7.85, SPAN, 0.3, 0, { top: CURB + 1, low: ROAD - 1 });
        this.platforms.push({ x: cx, z: z + s * 6.5, w: SPAN + 0.2, d: 3, yaw: 0, top: CURB });
      }
      for (let x = -17; x <= 17; x += 5) k.quad([x - 1.2, ROAD + 0.02, 0.09], [x + 1.2, ROAD + 0.02, 0.09], [x + 1.2, ROAD + 0.02, -0.09], [x - 1.2, ROAD + 0.02, -0.09], [0, 1, 0], '#f7e3a4');
      this.platforms.push({ x: cx, z, w: SPAN + 0.2, d: 10, yaw: 0, top: ROAD });
    }
    // 볼록 다리: 발로만 건넌다
    const n = 24, q = (SPAN + 1.6) / n, rise = (t) => CURB + Math.sin(Math.PI * t) * (BRIDGE_TOP - CURB);
    this.#at(RIVER, 0, 0, 0);
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, x0 = -(SPAN + 1.6) / 2 + i * q, x1 = x0 + q, a = rise(t0), b = rise(t1), c = i % 2 ? '#c99a6b' : '#d8ae7e', l = Math.hypot(q, b - a), nn = [-(b - a) / l, q / l, 0];
      k.quad([x0, a, 2.2], [x1, b, 2.2], [x1, b, -2.2], [x0, a, -2.2], nn, c);
      k.quad([x0, a - 0.35, -2.2], [x1, b - 0.35, -2.2], [x1, b - 0.35, 2.2], [x0, a - 0.35, 2.2], [0, -1, 0], '#a5795a');
      for (const s of [-1, 1]) {
        const z = s * 2.2, side = (y0, y1, zz, col) => (s > 0 ? k.quad([x0, a + y0, zz], [x1, b + y0, zz], [x1, b + y1, zz], [x0, a + y1, zz], [0, 0, 1], col) : k.quad([x1, b + y0, zz], [x0, a + y0, zz], [x0, a + y1, zz], [x1, b + y1, zz], [0, 0, -1], col));
        side(-0.4, 0.06, z + s * 0.02, '#e0705d'); side(0.8, 0.98, z + s * 0.08, '#e0705d');
        if (s > 0) k.quad([x1, b + 0.8, z - 0.08], [x0, a + 0.8, z - 0.08], [x0, a + 0.98, z - 0.08], [x1, b + 0.98, z - 0.08], [0, 0, -1], '#e0705d'); else k.quad([x0, a + 0.8, z + 0.08], [x1, b + 0.8, z + 0.08], [x1, b + 0.98, z + 0.08], [x0, a + 0.98, z + 0.08], [0, 0, 1], '#e0705d');
        k.quad([x0, a + 0.98, z + 0.1], [x1, b + 0.98, z + 0.1], [x1, b + 0.98, z - 0.1], [x0, a + 0.98, z - 0.1], [0, 1, 0], '#f39a80');
        k.box(x0, a, z, 0.12, 0.9, 0.12, '#f3e4c8');
        if (i % 6 === 3) { k.box(x0, a, z, 0.2, 1.7, 0.2, '#e0705d'); this.shine.prism(x0, z, 0.42, 0.42, 0.2, a + 1.7, a + 2.15, '#ffffff'); }
      }
      this.platforms.push({ x: RIVER + (x0 + x1) / 2, z: 0, w: q + 0.02, d: 4.4, yaw: 0, slope: b - a, top: (a + b) / 2 });
    }
    for (const s of [-1, 1]) {
      this.col.addBox(RIVER, s * 2.25, SPAN, 0.2, 0, { top: BRIDGE_TOP + 1.1, low: 2 });
      k.box(s * 11, -4, 0, 1.4, 8.6, 3, '#b8ab9c', '#d8cbbb');
      for (const z of [-0.75, 0.75]) { const x = RIVER + s * (SPAN / 2 + 1.6); this.#at(x, z); k.prism(0, 0, 0.36, 0.36, 0.17, 0, 0.8, '#e0705d', '#fff8ea'); this.col.add(x, z, 0.2, CURB + 0.8); }
      this.#at(RIVER, 0, 0, 0);
    }
  }

  // ── 광장: 시계탑, 고래 분수, 전화 부스 ───────────────────────────
  #plaza() {
    const c = { x: 20, z: -36 }, k = this.#at(c.x, c.z);
    k.prism(0, 0, 7, 7, 1.2, 0, 0.35, '#cfc3b6', '#e6dccd'); k.prism(0, 0, 4.8, 4.8, 0.6, 0.35, 1.6, '#a89f95', '#c4bbb0');
    k.prism(0, 0, 3.9, 3.9, 0.5, 1.6, 12, '#f3c9b8', '#fff2df'); k.prism(0, 0, 4.4, 4.4, 0.6, 7.6, 8, '#e0705d');
    k.prism(0, 0, 4.9, 4.9, 0.7, 12, 15.6, '#fff8ea', '#ffffff'); k.prism(0, 0, 5.4, 5.4, 0.8, 11.7, 12.1, '#e0705d'); k.prism(0, 0, 5.6, 5.6, 0.8, 15.5, 16, '#e0705d');
    k.hip(6, 6, 16, 4.2, '#5e8f9c', '#8fc0c8'); k.add(paint(ball(1), '#f5d480', { p: [0, 20.4, 0], s: 0.36 }));
    for (let s = 0; s < 4; s++) { for (const y of [3.4, 5.6, 9.2]) this.shine.pane(s, 3.9, 3.9, 0, y, 0.9, 1.4, 0.05, '#ffffff'); }
    k.box(0, 0.35, 2.3, 1.5, 2.4, 0.4, '#8a6a52');
    this.hands = [];
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2, g = new THREE.Group();
      g.position.set(c.x + Math.sin(a) * 2.47, CURB + 13.8, c.z + Math.cos(a) * 2.47); g.rotation.y = a;
      const face = new THREE.Mesh(cyl(1.4, 1.4, 0.1, 28).rotateX(Math.PI / 2), this.glow);
      const dots = new Kit(); dots.add(paint(new THREE.TorusGeometry(1.42, 0.12, 8, 32), '#e2b04e'), ...Array.from({ length: 12 }, (_, i) => paint(ball(1), '#5a5262', { p: [Math.sin((i * Math.PI) / 6) * 1.14, Math.cos((i * Math.PI) / 6) * 1.14, 0.08], s: i % 3 ? 0.05 : 0.09 })));
      const hand = (len, w, z) => { const q = new Kit(); q.box(0, -0.15, 0, w, len, 0.05, '#40394a'); const o = q.mesh(paintMat, { cast: false }); o.position.z = z; g.add(o); return o; };
      g.add(face, dots.mesh(paintMat));
      this.hands.push([hand(0.8, 0.15, 0.09), hand(1.15, 0.09, 0.14)]);
      this.group.add(g);
    }
    this.col.addBox(c.x, c.z, 4.8, 4.8, 0, { tall: CURB + 16 });

    // 고래 분수
    const f = { x: 45, z: -31 };
    this.#at(f.x, f.z).add(paint(cyl(5, 5.2, 0.7, 32), '#d8cbbb', { p: [0, 0.35, 0], top: '#f3e9da' }), paint(cyl(4.5, 4.5, 0.06, 32), '#7cc4cf', { p: [0, 0.71, 0] }), paint(new THREE.TorusGeometry(4.8, 0.24, 8, 36), '#efe3d2', { p: [0, 0.72, 0], r: [Math.PI / 2, 0, 0] }));
    k.frame(f.x, CURB, f.z, 0.7);
    k.add(paint(sphere(24, 16), '#6f9fcf', { p: [0, 1.7, 0.2], s: [1.7, 1.35, 2.2], top: '#a5cdee' }), paint(sphere(20, 12), '#f3f6f4', { p: [0, 1.25, 0.5], s: [1.45, 1, 1.95] }),
      paint(sphere(12, 8), '#6f9fcf', { p: [0, 1.9, -2.1], s: [0.5, 0.45, 1.1], r: [0.7, 0, 0], top: '#a5cdee' }),
      ...[-1, 1].flatMap((s) => [paint(sphere(12, 8), '#7fb0dc', { p: [s * 0.62, 2.85, -2.75], s: [0.72, 0.16, 0.42], r: [0.3, s * 0.5, s * 0.35] }), paint(sphere(12, 8), '#7fb0dc', { p: [s * 1.75, 1.15, 0.5], s: [0.75, 0.13, 0.4], r: [0, s * 0.4, -s * 0.6] }), paint(ball(2), '#33303d', { p: [s * 1.28, 1.95, 1.45], s: 0.13 }), paint(ball(1), '#ffffff', { p: [s * 1.34, 2.0, 1.53], s: 0.045 }), paint(ball(1), '#f3a48f', { p: [s * 1.3, 1.55, 1.6], s: [0.12, 0.13, 0.2] })]));
    this.col.add(f.x, f.z, 5.1, CURB + 3);
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#d6f3f7' }), 54);
    this.drops.position.set(f.x + Math.sin(0.7) * 0.3, CURB + 2.95, f.z + Math.cos(0.7) * 0.3);
    this.drops.frustumCulled = false;
    this.group.add(this.drops);

    // 전화 부스
    this.#at(60, -11, -2.4);
    k.prism(0, 0, 1.7, 1.7, 0.2, 0, 0.2, '#a89f95'); k.prism(0, 0, 1.7, 1.7, 0.3, 2.6, 3, '#e2b04e', '#f5d480'); k.add(paint(sphere(16, 6, 0, 6.2832, 0, 1.6), '#f5d480', { p: [0, 2.98, 0], s: [0.8, 0.35, 0.8] }));
    for (const [a, b] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) k.box(a, 0.2, b, 0.16, 2.4, 0.16, '#e2b04e', '#f5d480');
    k.box(0, 0.2, -0.72, 1.4, 2.4, 0.08, '#fff2d2'); for (const s of [-1, 1]) for (const y of [0.2, 1.2]) k.box(s * 0.76, y, 0, 0.07, 0.14, 1.4, '#e2b04e');
    k.box(0, 1.1, -0.55, 0.5, 0.7, 0.3, '#5b9aa0', '#8cc7c4'); k.box(-0.32, 1.15, -0.5, 0.12, 0.55, 0.16, '#40394a'); this.shine.box(0, 2.35, 0, 0.6, 0.12, 0.6, '#ffffff');
    this.signs.put(k, '전화', 0, 2.8, 0.87, 1.1, '#e2b04e');
    this.col.addBox(60, -11, 1.6, 1.6, -2.4);
    for (const [a, c2] of PLAN.holes) if (c2 < -5) { this.#at(a, c2); k.add(paint(new THREE.TorusGeometry(1.35, 0.2, 7, 22), '#d8cbbb', { p: [0, 0.12, 0], r: [Math.PI / 2, 0, 0] }), paint(cyl(1.3, 1.3, 0.12, 20), '#8fc06a', { p: [0, 0.08, 0] })); }
  }

  #park() {
    // 연못과 정자
    const k = this.#at(47.5, 41), r = rng(15);
    k.add(paint(cyl(7.2, 7.2, 0.05, 36), '#86cbd3', { p: [0, 0.03, 0] }));
    for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.2832, s = 0.5 + r() * 0.3; k.add(paint(ball(1), '#a9a29c', { p: [Math.cos(a) * 7.4, 0.12, Math.sin(a) * 7.4], s: [s, 0.34, s], r: [0, r() * 3, 0], top: '#d6d0c5' })); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = 2 + r() * 4, s = 0.4 + r() * 0.4; k.add(paint(cyl(1, 1, 0.04, 10), '#6fae6a', { p: [Math.cos(a) * d, 0.08, Math.sin(a) * d], s: [s, 1, s] })); if (i % 3 === 0) k.add(paint(new THREE.ConeGeometry(0.24, 0.3, 7), '#fbd3d8', { p: [Math.cos(a) * d, 0.24, Math.sin(a) * d], r: [Math.PI, 0, 0], top: '#ee9fb2' })); }
    this.col.add(47.5, 41, 7.3, LAWN + 0.5);
    this.#at(14, 19);
    k.add(paint(cyl(3.9, 4.1, 0.4, 8), '#cbbfae', { p: [0, 0.2, 0], top: '#efe3d2' }), paint(new THREE.ConeGeometry(4.6, 2.2, 8), '#e0705d', { p: [0, 4.3, 0], top: '#f6b49a' }), paint(cyl(4.55, 4.55, 0.12, 8), '#fff8ea', { p: [0, 3.18, 0] }), paint(ball(1), '#f5d480', { p: [0, 5.45, 0], s: 0.25 }));
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 6.2832, x = Math.cos(a) * 3.5, z = Math.sin(a) * 3.5; k.add(paint(cyl(0.12, 0.14, 2.8, 7), '#fff8ea', { p: [x, 1.8, z] })); this.col.add(14 + x, 19 + z, 0.16); }
    this.platforms.push({ x: 14, z: 19, w: 6, d: 6, yaw: 0, top: LAWN + 0.4 });
    this.shine.prism(0, 0, 0.5, 0.5, 0.24, 2.7, 3.12, '#ffffff');
  }

  #market() {
    const k = this.misc, r = rng(31);
    for (let i = 0; i < 8; i++) {
      const x = 6 + (i % 4) * 16.5, z = i < 4 ? 79 : 93, c = AWNINGS[i % 6];
      this.#at(x, z, i < 4 ? 0 : Math.PI);
      k.box(0, 0, 0, 4.6, 1, 1.8, '#c99a6b', '#dcb384');
      for (const [a, b] of [[-2.2, -1], [2.2, -1], [-2.2, 1.2], [2.2, 1.2]]) k.box(a, 0, b, 0.12, 2.9, 0.12, '#fff8ea');
      for (let j = 0; j < 7; j++) { const a = -2.5 + (j * 5) / 7, b = a + 5 / 7, col = j % 2 ? '#fff8ea' : c; k.quad([a, 2.6, 1.6], [b, 2.6, 1.6], [b, 3.35, 0], [a, 3.35, 0], [0, 0.9, 0.42], col); k.quad([b, 2.6, -1.4], [a, 2.6, -1.4], [a, 3.35, 0], [b, 3.35, 0], [0, 0.88, -0.47], col); k.quad([a, 2.3, 1.6], [b, 2.3, 1.6], [b, 2.6, 1.6], [a, 2.6, 1.6], [0, 0, 1], col); }
      k.quad([-2.5, 2.58, -1.4], [2.5, 2.58, -1.4], [2.5, 2.58, 1.6], [-2.5, 2.58, 1.6], [0, -1, 0], '#e9dcc6');
      for (let j = 0; j < 4; j++) { const bx = -1.65 + j * 1.1, col = ['#ef8d4a', '#e2674e', '#a7d277', '#f5d480', '#c9a2e4', '#f2a7b6'][Math.floor(r() * 6)]; k.box(bx, 1, 0.3, 0.95, 0.22, 0.95, '#a9805c', '#c99a6b'); for (let q = 0; q < 6; q++) k.add(paint(ball(1), col, { p: [bx - 0.25 + (q % 3) * 0.25, 1.3, 0.1 + Math.floor(q / 3) * 0.34], s: 0.16, top: '#fff2d2' })); }
      this.col.addBox(x, z, 4.7, 1.9, 0);
    }
    // 광장 위로 늘어진 전구 줄
    for (let i = 0; i < 5; i++) {
      const x = -1 + i * 16;
      for (const z of [86]) { this.#at(x, z); k.box(0, 0, 0, 0.14, 4.6, 0.14, '#7b8499'); this.col.add(x, z, 0.15); }
      if (i < 4) for (let j = 1; j < 9; j++) { const t = j / 9; this.shine.prism(t * 16, 0, 0.2, 0.2, 0.09, 4.5 - Math.sin(t * Math.PI) * 0.9, 4.72 - Math.sin(t * Math.PI) * 0.9, '#ffffff'); }
      if (i < 4) for (let j = 0; j < 9; j++) { const a = j / 9, b = (j + 1) / 9, ya = 4.62 - Math.sin(a * Math.PI) * 0.9, yb = 4.62 - Math.sin(b * Math.PI) * 0.9; k.quad([a * 16, ya + 0.09, 0], [b * 16, yb + 0.09, 0], [b * 16, yb + 0.13, 0], [a * 16, ya + 0.13, 0], [0, 0, 1], '#7b8499'); k.quad([b * 16, yb + 0.09, 0], [a * 16, ya + 0.09, 0], [a * 16, ya + 0.13, 0], [b * 16, yb + 0.13, 0], [0, 0, -1], '#7b8499'); }
    }
  }

  #tram() {
    const k = this.#at(-160, 27, 0, CURB);
    for (const s of [-0.75, 0.75]) k.box(0, 0, s, 48, 0.04, 0.12, '#8f93a8');
    for (let i = -23; i < 24; i += 1.6) k.box(i, 0, 0, 0.3, 0.02, 2.2, '#b99a7c');
    k.prism(0, 0, 10.5, 2.5, 0.9, 0.45, 1.75, '#e2b04e', '#f5d480'); k.prism(0, 0, 10.5, 2.5, 0.9, 1.75, 2.95, '#fff8ea'); k.prism(0, 0, 10.7, 2.7, 1, 1.68, 1.85, '#c8523f');
    k.prism(0, 0, 10.8, 2.8, 1.1, 2.95, 3.3, '#5b9aa0', '#8cc7c4'); k.prism(0, 0, 8, 1.6, 0.7, 3.3, 3.6, '#5b9aa0', '#8cc7c4');
    for (const s of [0, 2]) for (let i = 0; i < 6; i++) this.shine.pane(s, 10.5, 2.5, -4 + i * 1.6, 1.95, 1.25, 0.85, 0.04, '#ffffff');
    for (const s of [1, 3]) { this.shine.pane(s, 10.5, 2.5, 0, 1.95, 1.1, 0.85, 0.04, '#ffffff'); this.shine.pane(s, 10.5, 2.5, 0, 0.95, 0.4, 0.4, 0.08, '#ffffff'); }
    for (const x of [-3.4, 3.4]) for (const s of [-0.75, 0.75]) k.add(paint(cyl(0.42, 0.42, 0.16, 14), '#6b7488', { p: [x, 0.44, s], r: [Math.PI / 2, 0, 0] }));
    k.box(0, 3.6, 0, 0.1, 1.1, 0.1, '#6b7488'); k.box(0, 4.7, 0, 1.6, 0.08, 0.1, '#6b7488'); k.box(0, 4.85, 0, 48, 0.03, 0.03, '#6b7488');
    for (const s of [-22, 8, 22]) { k.box(s, 0, 2.9, 0.16, 5.2, 0.16, '#7b8499'); k.box(s, 4.95, 1.4, 0.1, 0.1, 3, '#7b8499'); this.col.add(-160 + s, 29.9, 0.16); }
    this.signs.put(k, '오늘은 쉬어요', 0, 1.18, 1.3, 3.4, '#c8523f');
    this.col.addBox(-160, 27, 10.5, 2.5, 0, { tall: CURB + 3.4 });
    // 정류장
    this.#at(-160, 21, 0, CURB);
    k.box(0, 0, -1, 9, 2.5, 0.12, '#cfe3d3', '#eaf3ea'); k.box(0, 2.6, 0, 10, 0.18, 3, '#5b9aa0', '#8cc7c4', true); for (const x of [-4.4, 4.4]) k.box(x, 0, 1.1, 0.14, 2.6, 0.14, '#7b8499');
    this.signs.put(k, '졸린 종점', 0, 2.35, 1.3, 3, '#5b9aa0'); k.box(0, 2.05, 1.2, 3.1, 0.6, 0.12, '#fff8ea');
    this.col.addBox(-160, 20, 9, 0.2);
    for (const x of [-4.4, 4.4]) this.col.add(-160 + x, 22.1, 0.14);
  }

  /** 엎드린 공룡 모양 미끄럼틀과 그네, 모래밭 */
  #dino() {
    const x = -100, z = 88, k = this.#at(x, z);
    k.add(paint(cyl(9, 9, 0.06, 36), '#f0dcae', { p: [0, 0.03, 0] }), paint(new THREE.TorusGeometry(9, 0.22, 7, 44), '#c99a6b', { p: [0, 0.1, 0], r: [Math.PI / 2, 0, 0] }));
    k.frame(x, CURB, z, 0.5);
    const G = '#79b77f', T = '#b5dc9a', Y = '#f3d98a';
    k.add(paint(sphere(24, 14), G, { p: [0, 1.05, 0], s: [1.5, 1.35, 2.3], top: T }), paint(sphere(20, 12), Y, { p: [0, 0.75, 0.15], s: [1.3, 0.95, 2.1] }));
    for (let i = 0; i < 6; i++) { const t = i / 5; k.add(paint(sphere(14, 10), G, { p: [0, 1.7 + t * 2.1, 1.7 + Math.sin(t * 2) * 0.75], s: [0.66 - t * 0.2, 0.62, 0.6 - t * 0.16], top: T })); }
    k.add(paint(sphere(18, 12), G, { p: [0, 4.1, 2.75], s: [0.62, 0.52, 0.85], top: T }), ...[-1, 1].flatMap((s) => [paint(ball(1), '#33303d', { p: [s * 0.45, 4.28, 3.12], s: 0.09 }), paint(ball(1), '#f3a48f', { p: [s * 0.47, 4.02, 3.2], s: [0.08, 0.1, 0.13] }), paint(sphere(12, 8), G, { p: [s * 1.25, 0.4, 1.2], s: [0.45, 0.42, 0.62] }), paint(sphere(12, 8), G, { p: [s * 1.25, 0.4, -1.1], s: [0.45, 0.42, 0.62] })]));
    for (let i = 0; i < 7; i++) k.add(paint(new THREE.ConeGeometry(0.26, 0.5, 4), '#ef8d4a', { p: [0, [3.9, 3.1, 2.55, 2.5, 2.35, 1.95, 1.35][i], [1.95, 1.75, 1.0, 0.1, -0.8, -1.7, -2.6][i]], top: '#f5b27a' }));
    // 꼬리 쪽 미끄럼판과 앞쪽 계단
    k.quad([-0.7, 0.12, -6], [-0.7, 2.35, -1.6], [0.7, 2.35, -1.6], [0.7, 0.12, -6], [0, 0.89, -0.45], T);
    for (const s of [-1, 1]) k.add(paint(cyl(0.16, 0.16, 5, 8), G, { p: [s * 0.75, 1.3, -3.8], r: [1.1, 0, 0] }));
    this.col.add(x, z, 1.9, CURB + 5); this.col.add(x + Math.sin(0.5) * 1.6, z + Math.cos(0.5) * 1.6, 1.3, CURB + 5); this.col.add(x - Math.sin(0.5) * 3.8, z - Math.cos(0.5) * 3.8, 1, CURB + 2);
    // 그네
    this.#at(-112, 90, Math.PI / 2);
    for (const s of [-2.6, 2.6]) for (const t of [-0.35, 0.35]) k.add(paint(cyl(0.08, 0.08, 3.5, 7), '#e0705d', { p: [s, 1.65, t * 2.1], r: [t * 1.1, 0, 0] }));
    k.add(paint(cyl(0.09, 0.09, 5.6, 7), '#e0705d', { p: [0, 3.2, 0], r: [0, 0, Math.PI / 2] }));
    this.swings = [-1.2, 1.2].map((o) => { const m = this.#mesh([paint(cyl(0.025, 0.025, 2.5, 5), '#8f93a8', { p: [-0.42, -1.25, 0] }), paint(cyl(0.025, 0.025, 2.5, 5), '#8f93a8', { p: [0.42, -1.25, 0] }), paint(box(1, 0.1, 0.42), '#5b9aa0', { p: [0, -2.5, 0] })], -112, CURB + 3.2, 90 + o); m.rotation.order = 'YXZ'; m.rotation.y = Math.PI / 2; return m; });
    for (const s of [-2.6, 2.6]) this.col.add(-112, 90 + s, 0.5);
  }

  #mural() {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256;
    const g = cv.getContext('2d'), blob = (x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
    const sky = g.createLinearGradient(0, 0, 0, 256); sky.addColorStop(0, '#fbe0c0'); sky.addColorStop(0.5, '#a9d8e0'); sky.addColorStop(1, '#5b9ab8');
    g.fillStyle = sky; g.fillRect(0, 0, 1024, 256);
    blob(860, 60, 40, 40, '#fff2cf');
    for (const [y, c] of [[120, '#8cc7d0'], [155, '#74b3c6'], [190, '#5f9fbb'], [225, '#4f8bab']]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, 256); for (let x = 0; x <= 1024; x += 8) g.lineTo(x, y + Math.sin(x * 0.024 + y) * 11); g.lineTo(1024, 256); g.fill(); }
    const fish = (x, y, s, c, d = 1) => { blob(x, y, 24 * s, 13 * s, c); g.beginPath(); g.moveTo(x - 20 * s * d, y); g.lineTo(x - 40 * s * d, y - 14 * s); g.lineTo(x - 40 * s * d, y + 14 * s); g.fill(); blob(x + 12 * s * d, y - 3 * s, 2.8 * s, 2.8 * s, '#40394a'); };
    [[120, 180], [190, 210], [260, 175], [330, 205], [610, 182], [690, 212], [770, 180], [940, 205]].forEach(([x, y], i) => fish(x, y, 1, ['#f5d480', '#f2b7a8', '#fff8ea', '#c9a2e4'][i % 4]));
    fish(480, 198, 0.8, '#e0705d', -1);
    blob(430, 90, 92, 44, '#6f8fc0'); blob(430, 104, 78, 28, '#f3f6f4'); blob(334, 62, 30, 11, '#6f8fc0', 0.7); blob(328, 96, 26, 10, '#6f8fc0', -0.6); blob(480, 84, 5, 5, '#33303d'); blob(462, 98, 9, 5, '#f3a48f');
    for (let i = 0; i < 9; i++) { const x = 40 + i * 118, y = 236; for (let q = 0; q < 5; q++) blob(x + Math.cos(q * 1.257) * 9, y + Math.sin(q * 1.257) * 9, 7, 7, ['#f2a7b6', '#fff8ea', '#f5d480'][i % 3]); blob(x, y, 5, 5, '#e0705d'); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 3.1), toon({ map: tex }));
    m.position.set(-198.08, CURB + 1.75, -90); m.rotation.y = Math.PI / 2; m.receiveShadow = true;
    this.group.add(m);
    const k = this.#at(-198.4, -90, Math.PI / 2, CURB);
    k.box(0, 0, 0, 13, 3.4, 0.6, '#e8d3c0', '#fff2df'); k.box(0, 3.4, 0, 13.4, 0.3, 0.9, '#c9705d', '#e59a78');
    for (const [x, c] of [[-5.6, '#5b9aa0'], [-5.1, '#e0705d'], [5.4, '#f5d480']]) k.add(paint(cyl(0.18, 0.18, 0.36, 10), c, { p: [x, 0.18, 0.75] }));
    this.col.addBox(-198.4, -90, 13, 0.6, Math.PI / 2, { tall: CURB + 3.6 });
  }

  #garden() {
    const { x, z } = PLACES.garden, k = this.misc, r = rng(3), crop = [['#ef8d4a', '#5f9a55'], ['#e2674e', '#6fae6a'], ['#f3e8f0', '#7cb56a'], ['#c9a2e4', '#5f9a55'], ['#f5d480', '#86bf74'], ['#a7d277', '#4f8f55']];
    this.#at(x, z); k.prism(0, 0, 26, 20, 1.5, 0, 0.05, '#dfc592', '#dfc592', '#e6d2a6');
    for (let i = 0; i < 6; i++) {
      const px = x - 8 + (i % 3) * 8, pz = z - 5 + Math.floor(i / 3) * 10, [a, b] = crop[i];
      this.#at(px, pz); k.prism(0, 0, 6, 5, 0.3, 0, 0.35, '#a9805c', '#c99a6b', '#8a6249');
      for (let u = 0; u < 5; u++) for (let v = 0; v < 3; v++) { if (i === 5 && (u + v) % 7) continue; const s = 0.26 + r() * 0.1, p = [u * 1.1 - 2.2, 0.5, v * 1.4 - 1.4]; k.add(paint(ball(1), b, { p, s: [s * 1.2, s, s * 1.2], top: '#b5dc8c' })); if (i !== 5) k.add(paint(ball(1), a, { p: [p[0] + 0.12, p[1] + 0.2, p[2] + 0.12], s: 0.12 })); }
      k.box(-2.2, 0.3, 2.9, 0.08, 0.7, 0.08, '#8a6a52'); this.signs.put(k, ['김당근', '박토마', '이하양', '보라네', '노랑이', '아직 비밀'][i], -2.2, 1.12, 2.97, 1.3, '#8a6a52'); k.box(-2.2, 1, 2.92, 1.35, 0.27, 0.06, '#8a6a52');
      this.col.addBox(px, pz, 6, 5, 0, { top: LAWN + 0.3 });
    }
    // 물뿌리개용 물통
    this.col.add(155.5, 41, 0.6); this.#at(155.5, 41); k.add(paint(cyl(0.6, 0.55, 1.1, 14), '#5b9aa0', { p: [0, 0.55, 0], top: '#8cc7c4' }), paint(cyl(0.5, 0.5, 0.05, 14), '#a9e0e6', { p: [0, 1.08, 0] }));
  }

  #pier() {
    const k = this.misc, x = -40, z0 = 144, z1 = 204, top = CURB;
    this.#at(x, 0, 0, 0);
    for (let z = z0 + 2.4, i = 0; z < z1; z += 0.8, i++) k.box(0, top - 0.16, z, 5, 0.16, 0.76, i % 2 ? '#c99a6b' : '#d8ae7e', i % 2 ? '#cfa273' : '#deb688', true);
    for (let z = 152; z <= z1; z += 8) for (const s of [-1, 1]) { k.add(paint(cyl(0.2, 0.2, 11, 8), '#8a6a52', { p: [s * 2.5, top - 4.4, z], top: '#c99a6b' })); this.col.add(x + s * 2.5, z, 0.22, top + 1.1); }
    this.platforms.push({ x, z: (z0 + z1) / 2, w: 5, d: z1 - z0, yaw: 0, top });
    for (const [bx, bz, c] of [[1.6, 186, '#e0705d'], [-1.7, 178, '#5b9aa0']]) { this.#at(x + bx, bz, 0.4, top); k.box(0, 0, 0, 1, 0.8, 1, c, '#f5d480'); this.col.addBox(x + bx, bz, 1, 1, 0.4, { top: top + 0.7, low: 2 }); }
    // 통통배
    this.boat = this.#mesh([
      paint(sphere(20, 10, 0, 6.2832, Math.PI / 2, Math.PI / 2), '#5b9aa0', { p: [0, 0.9, 0], s: [1.9, 1.6, 4.4], top: '#8cc7c4' }), paint(new THREE.TorusGeometry(1, 0.07, 6, 32), '#fff8ea', { p: [0, 0.92, 0], r: [Math.PI / 2, 0, 0], s: [1.9, 4.4, 1.5] }), paint(cyl(1, 1, 0.08, 28), '#d8ae7e', { p: [0, 0.72, 0], s: [1.8, 1, 4.2] }),
      paint(box(1.9, 1.5, 1.9), '#fff8ea', { p: [0, 1.5, -0.8] }), paint(box(2.3, 0.18, 2.4), '#e0705d', { p: [0, 2.32, -0.8] }), paint(box(1.5, 0.6, 0.08), '#7cc4cf', { p: [0, 1.75, 0.18] }), ...[-1, 1].map((s) => paint(box(0.08, 0.6, 1.2), '#7cc4cf', { p: [s * 0.96, 1.75, -0.8] })),
      paint(cyl(0.3, 0.34, 1.2, 12), '#e2b04e', { p: [0.4, 2.9, -1.3] }), paint(cyl(0.34, 0.34, 0.24, 12), '#40394a', { p: [0.4, 3.45, -1.3] }), paint(cyl(0.05, 0.05, 2, 6), '#8a6a52', { p: [0, 1.7, 2.4] }), ...[-1, 1].map((s) => paint(new THREE.TorusGeometry(0.34, 0.11, 7, 16), '#e0705d', { p: [s * 1.86, 0.75, 0.6], r: [0, Math.PI / 2, 0] })),
    ], -33.6, 0, 196, 0.12);
    this.col.addBox(-33.6, 196, 3.4, 8, 0.12, { top: 3 });
    // 파라솔
    for (const [px, pz, c] of [[-70, 158, '#f08a6c'], [-62, 162, '#8c7cc4'], [6, 157, '#5b9aa0'], [40, 160, '#e2b04e']]) {
      this.#at(px, pz); k.add(paint(cyl(0.06, 0.07, 3, 7), '#f3ead9', { p: [0, 1.4, 0] }), ...Array.from({ length: 8 }, (_, i) => paint(new THREE.ConeGeometry(1.9, 0.75, 4, 1, false, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? '#fff8ea' : c, { p: [0, 2.9, 0] })));
      k.box(1.5, 0.02, 0.8, 1.2, 0.06, 2.4, c, '#fff8ea');
    }
  }

  #hill() {
    const { x, z } = PLACES.hill, k = this.#at(x, z);
    k.add(paint(cyl(4.6, 4.8, 0.5, 24), '#c99a6b', { p: [0, 0.02, 0], top: '#deb688' }));
    for (let i = 0; i < 12; i++) { const a = (i / 16) * 6.2832 - 2.75, px = Math.cos(a) * 4.4, pz = -Math.sin(a) * 4.4; k.box(px, 0.2, pz, 0.16, 1, 0.16, '#fff8ea'); this.col.add(x + px, z + pz, 0.2, 18.2); }
    this.platforms.push({ x, z, w: 6.4, d: 6.4, yaw: 0, top: this.T.heightAt(x, z) + 0.27 });
    k.frame(x, this.T.heightAt(x, z) + 0.25, z, 0);
    k.add(paint(cyl(0.09, 0.14, 1.2, 9), '#7b8499', { p: [0, 0.6, 0] }), ...[-1, 1].map((s) => paint(cyl(0.16, 0.2, 0.75, 12), '#e0705d', { p: [s * 0.18, 1.4, 0.05], r: [Math.PI / 2 - 0.08, 0, 0], top: '#f39a80' })));
    this.col.add(x, z, 0.4, 19);
  }

  /** 특정 지점에서 밟을 수 있는 가장 높은 바닥 */
  floorAt(x, z, y) {
    let top = -1e9;
    for (const p of this.platforms) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) + Math.abs(dz) > p.w + p.d) continue;
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) > p.w / 2 || Math.abs(lz) > p.d / 2) continue;
      const h = p.top + (p.slope ? (lx / p.w) * p.slope : 0);
      if (y > h - 0.45) top = Math.max(top, h);
    }
    return top;
  }

  update(dt, t, night) {
    this.glow.color.lerpColors(DAY, LIT, night);
    this.dark.color.lerpColors(DAY2, DIM, night);
    this.poolMat.opacity = night * 0.6;
    this.pools.visible = night > 0.02;
    const ph = (t % 16) < 8;
    this.signals.forEach((s, i) => { const on = ph === !i; s.go.color.set(on ? '#7be0a0' : '#4c6a5c'); s.stop.color.set(on ? '#7a4a4a' : '#ff7d68'); });
    // 시곗바늘은 자기 마음대로: 빨랐다 느렸다 한다
    const m = t * 0.12 + Math.sin(t * 0.3) * 0.5;
    for (const [h, q] of this.hands) { h.rotation.z = -m / 12 - 1.1; q.rotation.z = -m; }
    for (let i = 0; i < this.drops.count; i++) {
      const k = (t * 0.62 + i / this.drops.count) % 1, a = i * 2.4, v = 0.9 + (i % 5) * 0.28;
      _p.set(Math.cos(a) * v * k * 1.5, k * 5.4 - k * k * 7.6, Math.sin(a) * v * k * 1.5);
      const s = 0.13 * (1 - k * 0.35) * (_p.y < -2.15 ? 0 : 1);
      this.drops.setMatrixAt(i, _m.makeScale(s, s * 1.25, s).setPosition(_p));
    }
    this.drops.instanceMatrix.needsUpdate = true;
    this.swings.forEach((s, i) => { s.rotation.x = Math.sin(t * 1.3 + i * 1.7) * 0.16; });
    this.boat.position.y = Math.sin(t * 1.1) * 0.09; this.boat.rotation.z = Math.sin(t * 0.8) * 0.045;
  }
}
const DAY = new THREE.Color('#bfe0e8'), LIT = new THREE.Color('#ffd98a'), DAY2 = new THREE.Color('#a9cedb'), DIM = new THREE.Color('#46548a');
const _p = new THREE.Vector3(), _m = new THREE.Matrix4();
