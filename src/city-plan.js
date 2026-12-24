import * as THREE from 'three';
import { clamp, lerp, smoothstep, noise2, fbm, rng } from './util.js';
import { Terrain, SIZE } from './terrain.js';

// 도시의 땅과 배치. 길, 블록, 건물 자리를 모두 여기서 계산하고 city.js가 그대로 짓는다.
// 도시 바닥은 평평한 판(SLABS)이고, 판 바깥은 숲 섬과 같은 지형 격자로 만든다.

export const ROAD = 3, CURB = 3.15, LAWN = 3.2, HALF_ROAD = 5;
const R = (x0, x1, z0, z1, o = {}) => ({ x0, x1, z0, z1, ...o });
const inside = (r, x, z, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;

export const SLABS = [R(-200, 82, -190, 146), R(126, 242, -130, 70)];
const VW = [-190, -130, -70, -10, 72], HW = [-180, -120, -60, 0, 60, 130], VE = [136, 196], HE = [-120, -60, 0, 60];
export const RIVER = 104, SPANS = [-60, 60]; // 강의 가운데 x, 차가 건너는 다리의 z

/** 길의 중심선. 세로는 x가, 가로는 z가 일정하다. */
export const ROADS = [
  ...VW.map((x) => ({ v: true, at: x, a: -180, b: 130 })), ...VE.map((x) => ({ v: true, at: x, a: -120, b: 60 })),
  ...HW.map((z) => ({ v: false, at: z, a: -190, b: SPANS.includes(z) ? 136 : 72 })), ...HE.map((z) => ({ v: false, at: z, a: 136, b: 233 })),
];

const KIND_W = [
  ['house', 'flat', 'flat', 'flat'],
  ['house', 'tower', 'tower', 'library'],
  ['flat', 'tower', 'mixed', 'plaza'],
  ['tram', 'shop', 'shop', 'park'],
  ['house', 'play', 'shop', 'market'],
];
const KIND_E = [['house', 'house'], ['house', 'house'], ['garden', 'house']];
const gaps = (list) => list.slice(1).map((v, i) => [list[i] + HALF_ROAD, v - HALF_ROAD]);
export const BLOCKS = [
  ...gaps(HW).flatMap(([z0, z1], j) => gaps(VW).map(([x0, x1], i) => R(x0, x1, z0, z1, { id: `w${i}${j}`, kind: KIND_W[j][i] }))),
  ...gaps(HE).flatMap(([z0, z1], j) => [...gaps(VE), [201, 238]].map(([x0, x1], i) => R(x0, x1, z0, z1, { id: `e${i}${j}`, kind: KIND_E[j][i] }))),
];
/** 블록이 아닌 보도: 도시 가장자리와 강변, 바닷가 산책로 */
export const EDGES = [
  R(-200, -195, -190, 146), R(-195, 82, -190, -185), R(-195, 82, 135, 146),
  R(77, 82, -185, -65), R(77, 82, -55, 55), R(77, 82, 65, 135),
  R(126, 131, -130, -65), R(126, 131, -55, 55), R(126, 131, 65, 70), R(131, 242, -130, -125), R(131, 242, 65, 70), R(238, 242, -125, 65),
];
const WALKS = [...BLOCKS, ...EDGES];

// ── 블록 채우기 ───────────────────────────
export const PLAN = { buildings: [], lawns: [], trees: [], lamps: [], benches: [], hedges: [], holes: [] };
const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2; // 건물이 바라보는 쪽
const WALLS = ['#f6dcc6', '#f3c9c0', '#dfe6c8', '#c9dfe2', '#d9cfe6', '#f7e6b5', '#ecd6c6', '#cfe3d3', '#fbeedd'];
const TOWERS = ['#d3dcee', '#f1d6cf', '#ded8ec', '#cde4de', '#f3e4c8', '#c9d9e6'];
const ROOFS = ['#c9705d', '#5e8f9c', '#8a78a8', '#d29350', '#6f9a72', '#b8626c'];
export const AWNINGS = ['#e0705d', '#5b9aa0', '#d99a45', '#8c7cc4', '#6f9a72', '#e08aa0'];

{
  const r = rng(412), pick = (a) => a[Math.floor(r() * a.length)];
  const add = (o) => { PLAN.buildings.push(o); return o; };
  const tree = (kind, x, z, s = 1) => PLAN.trees.push({ kind, x, z, s });
  const lawn = (x0, x1, z0, z1) => PLAN.lawns.push(R(x0, x1, z0, z1));
  const row = (b, n, d, yaw, make) => {
    const x0 = b.x0 + 5, w = (b.x1 - b.x0 - 10) / n;
    for (let i = 0; i < n; i++) make(x0 + w * (i + 0.5), yaw === N ? b.z0 + 5 + d / 2 : b.z1 - 5 - d / 2, w, i);
  };
  const shops = (b, n, yaw, doors = {}) => row(b, n, 11, yaw, (x, z, w, i) => add({ kind: 'shop', b: b.id, x, z, yaw, w: w - 0.5, d: 11, floors: doors[i] ? 2 : 2 + Math.floor(r() * 2), wall: pick(WALLS), roof: pick(ROOFS), awning: doors[i]?.awning ?? pick(AWNINGS), gable: r() < 0.5, door: doors[i] }));
  const flats = (b, n, yaw) => row(b, n, 12, yaw, (x, z, w) => add({ kind: 'flat', b: b.id, x, z, yaw, w: w - 3, d: 12, floors: 4 + Math.floor(r() * 3), wall: pick(WALLS), roof: pick(ROOFS) }));
  const houses = (b, n, yaw) => row(b, n, 14, yaw, (x, z, w) => {
    const f = Math.cos(yaw), hw = Math.min(8.6, w - 3.4);
    add({ kind: 'house', b: b.id, x, z: z - f * 1.6, yaw, w: hw, d: 7.4, floors: r() < 0.55 ? 1 : 2, wall: pick(WALLS), roof: pick(ROOFS), hip: r() < 0.35 });
    // 앞마당 울타리: 문 앞만 비워 둔다
    for (const s of [-1, 1]) PLAN.hedges.push({ x: x + s * (w / 4 + 0.6), z: z + f * 6.6, w: w / 2 - 1.8, d: 0.8, c: r() < 0.5 ? 'hedge' : 'fence' });
    PLAN.hedges.push({ x: x + w / 2, z, w: 0.7, d: 13, c: 'hedge' });
    tree(pick(['round', 'blossom', 'birch']), x + (r() < 0.5 ? -1 : 1) * w * 0.32, z + f * 4.3, 0.62 + r() * 0.12);
    if (r() < 0.7) tree('bush', x + (r() - 0.5) * 5, z - f * 6, 0.9);
  });

  for (const b of BLOCKS) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, ix0 = b.x0 + 5, ix1 = b.x1 - 5, iz0 = b.z0 + 5, iz1 = b.z1 - 5;
    if (b.kind === 'tower' || b.kind === 'mixed') {
      const lw = (ix1 - ix0 - 5) / 2, ld = (iz1 - iz0 - 5) / 2;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = cx + (sx * (lw + 5)) / 2, z = cz + (sz * (ld + 5)) / 2;
        if (b.kind === 'mixed' && sx > 0) add({ kind: 'flat', b: b.id, x: ix1 - 6.5, z, yaw: E, w: ld, d: 13, floors: sz > 0 ? 5 : 6, wall: sz > 0 ? '#f7e6b5' : '#f3c9c0', roof: sz > 0 ? '#c9705d' : '#5e8f9c', door: sz > 0 ? { id: 'city-apartment', name: '포근 아파트', room: 'apartment' } : null });
        else add({ kind: 'tower', b: b.id, x, z, yaw: sz < 0 ? N : S, w: lw - r() * 1.5, d: ld - r() * 1.5, floors: 5 + Math.floor(r() * 6), wall: pick(TOWERS), roof: pick(ROOFS), awning: pick(AWNINGS), tier: r() < 0.6 });
      }
      PLAN.benches.push([cx, cz, 0]);
      for (const s of [-1, 1]) tree('round', cx, cz + s * 8, 0.8);
    } else if (b.kind === 'flat') {
      flats(b, 2, N); flats(b, 2, S);
      lawn(ix0, ix1, cz - 7, cz + 7);
      for (let i = 0; i < 5; i++) tree(i % 2 ? 'blossom' : 'round', ix0 + 4 + i * ((ix1 - ix0 - 8) / 4), cz + (i % 2 ? 4.5 : -4.5), 0.85);
      PLAN.benches.push([cx - 8, cz, 0], [cx + 8, cz, Math.PI]);
    } else if (b.kind === 'house') {
      lawn(ix0 - 1, ix1 + 1, iz0 - 1, iz1 + 1);
      const n = Math.round((ix1 - ix0) / 13);
      houses(b, n, N); houses(b, n, S);
      // 뒷마당이 넓은 블록에는 과일나무를 심는다
      if (iz1 - iz0 > 45) for (let i = 0; i < 6; i++) tree(i % 2 ? 'blossom' : 'round', ix0 + 4 + (i % 3) * 16, cz + (i < 3 ? -4 : 4), 0.95);
    } else if (b.kind === 'shop') {
      const doors = {
        w23: { n: { 1: { id: 'city-shop', name: '도토리 잡화점', room: 'shop', awning: '#d99a45' }, 3: { id: 'city-cafe', name: '구름 한 모금', room: 'cafe', awning: '#5b9aa0' } }, s: { 2: { id: 'city-bakery-shop', name: '말랑 빵집', room: 'shop', awning: '#e0705d' } } },
        w24: { s: { 1: { id: 'city-teahouse', name: '파도 찻집', room: 'cafe', awning: '#5b9aa0' } } },
      }[b.id] ?? {};
      shops(b, 4, N, doors.n); shops(b, 4, S, doors.s);
      lawn(ix0 + 4, ix1 - 4, cz - 6, cz + 6);
      for (const [a, c] of [[-13, -4], [13, 4], [-13, 4.4], [13, -4.4]]) tree('blossom', cx + a, cz + c, 0.85);
      PLAN.benches.push([cx - 6, cz + 4, Math.PI], [cx + 6, cz - 4, 0]);
    } else if (b.kind === 'library') {
      add({ kind: 'library', b: b.id, x: cx, z: iz1 - 14, yaw: S, w: 30, d: 14, floors: 2, wall: '#f4ead6', roof: '#5e8f9c', door: { id: 'city-library', name: '느린 도서관', room: 'library' } });
      for (const s of [-1, 1]) add({ kind: 'tower', b: b.id, x: cx + s * 24.5, z: iz0 + 9, yaw: N, w: 13, d: 17, floors: 6 + (s > 0 ? 3 : 0), wall: pick(TOWERS), roof: pick(ROOFS), awning: pick(AWNINGS), tier: s > 0 });
      lawn(cx - 15, cx + 15, iz0, iz0 + 15);
      for (const s of [-1, 1]) { lawn(cx + s * 24.5 - 6, cx + s * 24.5 + 6, iz1 - 16, iz1 - 2); tree('round', cx + s * 26, iz1 - 11, 1.15); tree('blossom', cx + s * 22, iz1 - 5, 0.9); PLAN.benches.push([cx + s * 11, iz1 - 3, Math.PI]); }
      for (let i = 0; i < 4; i++) tree('birch', cx - 11 + i * 7.3, iz0 + 6 + (i % 2) * 4, 0.95);
    } else if (b.kind === 'plaza') {
      for (const [a, c] of [[5, -50], [57, -50], [3, -30], [59, -44], [5, -11], [62, -26]]) { tree(c < -40 ? 'round' : 'blossom', a, c, 1); PLAN.holes.push([a, c, 1.6]); }
      PLAN.benches.push([31, -48, 0], [12, -26, Math.PI / 2], [38, -42, 0.5], [52, -20, 3.7]);
    } else if (b.kind === 'park') {
      lawn(ix0, 29, iz0, 28); lawn(33, ix1, iz0, 28); lawn(ix0, 29, 32, iz1); lawn(33, ix1, 32, iz1);
      PLAN.holes.push([47.5, 41, 8.4], [14, 19, 4.4]);
      for (const [a, c, k, s] of [[4, 13, 'blossom', 1.1], [24, 13, 'round', 1.1], [5, 25, 'round', 0.9], [38, 13, 'blossom', 1.15], [46, 21, 'blossom', 1], [57, 13, 'round', 1.2], [58, 25, 'birch', 1], [4, 36, 'round', 1.15], [13, 45, 'birch', 1], [24, 47, 'blossom', 1.1], [37, 48, 'round', 0.95], [59, 47, 'blossom', 1.05], [18, 36, 'blossom', 0.9]]) tree(k, a, c, s);
      for (const [a, c] of [[9, 47], [27, 25], [35, 35], [60, 34], [43, 14], [2, 30]]) tree('bush', a, c, 1);
      PLAN.benches.push([31, 12, 0], [22, 30.9, Math.PI], [40, 29.1, 0], [36.5, 41, Math.PI / 2]);
    } else if (b.kind === 'tram') {
      shops(b, 4, S);
      lawn(ix0, ix1, iz0, iz0 + 8);
      for (let i = 0; i < 5; i++) tree(i % 2 ? 'birch' : 'round', ix0 + 4 + i * 8, iz0 + 4, 0.95);
      PLAN.benches.push([-168, 21.2, 0], [-152, 21.2, 0]);
    } else if (b.kind === 'play') {
      houses(b, 3, S);
      lawn(ix0, ix1, iz1 - 15, iz1 + 1); lawn(ix0, ix1, iz0, iz0 + 6);
      for (let i = 0; i < 5; i++) tree(i % 2 ? 'round' : 'blossom', ix0 + 3 + i * 8.5, iz0 + 3, 1);
      PLAN.benches.push([-113, 79, 0.5], [-87, 79, -0.5]);
    } else if (b.kind === 'market') {
      shops(b, 6, S);
      for (const a of [4, 58]) tree('round', a, iz0 + 3, 1);
    } else if (b.kind === 'garden') {
      lawn(ix0, ix1, iz0, iz1);
      PLAN.holes.push([166, 30, 13.5]);
      for (const [a, c, k] of [[149, 13, 'blossom'], [183, 13, 'round'], [149, 47, 'round'], [183, 47, 'blossom'], [166, 13, 'birch'], [184, 30, 'birch']]) tree(k, a, c, 1.05);
      PLAN.benches.push([152, 30, Math.PI / 2]);
    }
    // 길가의 가로등과 가로수
    const kind = b.id[0] === 'e' ? 'birch' : ['shop', 'park', 'plaza'].includes(b.kind) ? 'blossom' : 'round';
    for (const [len, px, pz, dx, dz] of [[b.x1 - b.x0, b.x0, b.z0 + 1.1, 1, 0], [b.x1 - b.x0, b.x0, b.z1 - 1.1, 1, 0], [b.z1 - b.z0, b.x0 + 1.1, b.z0, 0, 1], [b.z1 - b.z0, b.x1 - 1.1, b.z0, 0, 1]]) {
      const n = Math.round((len - 14) / 9);
      for (let i = 0; i <= n; i++) {
        const t = 7 + (i * (len - 14)) / n, x = px + dx * t, z = pz + dz * t;
        if (i % 3 === 0) PLAN.lamps.push([x, z]); else tree(kind, x, z, 0.78 + r() * 0.12);
      }
    }
  }
  for (let x = -190; x < 80; x += 13) { PLAN.lamps.push([x, 144.6]); if (Math.abs(x + 6.5 + 40) > 4) tree('palm', x + 6.5, 144, 0.95); }
  for (let z = -178; z < 130; z += 22) if (![-60, 60, 0].some((s) => Math.abs(z - s) < 10)) { PLAN.lamps.push([80.8, z]); tree('birch', 80.4, z + 10, 0.9); }
  for (let z = -120; z < 66; z += 22) if (![-60, 60, 0].some((s) => Math.abs(z - s) < 10)) { PLAN.lamps.push([127.2, z]); tree('birch', 127.6, z + 10, 0.9); }
  PLAN.lamps.push([-100, 30], [31, 30], [-34, -230]);
  // 들어갈 수 있는 문 앞은 가로등과 나무가 가리지 않게 비운다
  for (const b of PLAN.buildings) if (b.door) {
    const u = b.kind === 'shop' ? 1.6 : 0, cs = Math.cos(b.yaw), sn = Math.sin(b.yaw);
    const side = (x, z) => { const dx = x - b.x, dz = z - b.z, a = dx * cs - dz * sn - u, c = dx * sn + dz * cs - b.d / 2; return c > 0 && c < 10 && Math.abs(a) < 2.4 ? a : null; };
    for (const l of PLAN.lamps) { const a = side(l[0], l[1]); if (a !== null) { const m = (a < 0 ? -3.4 : 3.4) - a; l[0] += m * cs; l[1] -= m * sn; } }
    PLAN.trees = PLAN.trees.filter((t) => side(t.x, t.z) === null);
  }
}

// ── 땅 ───────────────────────────
const outside = (x, z) => {
  let best = 1e9;
  for (const s of SLABS) best = Math.min(best, Math.hypot(Math.max(s.x0 - x, 0, x - s.x1), Math.max(s.z0 - z, 0, z - s.z1)));
  return best;
};
const HILL = [-30, -236], TRAIL = [[-10, -190], [2, -206], [-12, -222], HILL];
const C = (h) => new THREE.Color(h);
const PAL = { a: C('#a5cf72'), b: C('#86bd66'), c: C('#c9dc83'), sand: C('#f0dcae'), bed: C('#b9b389'), rock: C('#a69f98'), path: C('#dfc592') };

const LAND = {
  height(x, z) {
    const ds = outside(x, z);
    if (ds <= 0) return CURB;
    let h = 4.2 + fbm(x * 0.012, z * 0.012, 3, 3) * 6 + 17 * Math.exp(-((x + 40) ** 2 + (z + 246) ** 2) / (2 * 30 * 30)) + 7 * Math.exp(-((x - 190) ** 2 + (z + 175) ** 2) / (2 * 26 * 26));
    h = Math.max(h, 2.6);
    h = lerp(h, 17, 1 - smoothstep(8, 24, Math.hypot(x - HILL[0], z - HILL[1])));
    h = lerp(h, -9, smoothstep(264, 308, Math.hypot(x, z) + fbm(x * 0.014, z * 0.014, 3, 5) * 26));
    h = lerp(h, -8, smoothstep(150, 214, z + noise2(x * 0.04, z * 0.04, 7) * 6));
    h = lerp(CURB, h, smoothstep(0.5, 22, ds));
    if (z > 146) h = lerp(Math.min(h, 2.85), h, smoothstep(4, 9, Math.abs(x + 40))); // 부두 밑은 조금 낮게
    return Math.min(h, lerp(h, -3.6, 1 - smoothstep(8, 20, Math.abs(x - RIVER) + noise2(x * 0.05, z * 0.05, 31) * 1.5)));
  },
  path(x, z) {
    if (Math.abs(x + 40) < 3.6 && z > 146) return 1;
    let best = 1e9;
    for (let i = 0; i < TRAIL.length - 1; i++) {
      const [ax, az] = TRAIL[i], [bx, bz] = TRAIL[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return 1 - smoothstep(1.3, 3, best);
  },
  color(x, z, h, steep, path, c) {
    const fine = noise2(x * 0.21, z * 0.21, 67);
    c.lerpColors(PAL.a, PAL.b, smoothstep(-0.25, 0.3, fbm(x * 0.022, z * 0.022, 3, 61)));
    c.lerp(PAL.c, smoothstep(0.15, 0.5, fbm(x * 0.03, z * 0.03, 2, 71)) * 0.7);
    c.lerp(PAL.rock, smoothstep(0.3, 0.42, steep));
    if (outside(x, z) > 0) {
      c.lerp(PAL.path, path * 0.92);
      c.lerp(PAL.sand, z > 146 && x < 90 ? 1 - smoothstep(2.6, 3.1, h + fine * 0.2) : 1 - smoothstep(0.9, 1.7, h + fine * 0.3));
      c.lerp(PAL.bed, smoothstep(0, -4, h));
    }
    return c.multiplyScalar(1 + fine * 0.035);
  },
  /** 도시 판과 다리 밑의 격자를 낮춰서 바닥 위로 뚫고 나오지 않게 한다 */
  sink(H) {
    const n = Math.sqrt(H.length), step = SIZE / (n - 1);
    for (let k = 0; k < H.length; k++) {
      const x = (k % n) * step - SIZE / 2, z = Math.floor(k / n) * step - SIZE / 2;
      if (SLABS.some((s) => inside(s, x, z, -0.5))) H[k] = 2.2;
      else if (x >= 82 && x <= 126 && SPANS.some((s) => Math.abs(z - s) <= 9)) H[k] = Math.min(H[k], 2.2);
    }
  },
};

/** 도시 판 위의 바닥 높이. 판 바깥이면 null */
function slabAt(x, z) {
  if (!SLABS.some((s) => inside(s, x, z))) return null;
  if (!WALKS.some((w) => inside(w, x, z))) return ROAD;
  return PLAN.lawns.some((l) => inside(l, x, z)) ? LAWN : CURB;
}

export class CityTerrain extends Terrain {
  constructor() { super(LAND); }
  heightAt(x, z) { return slabAt(x, z) ?? super.heightAt(x, z); }
  /** 포장된 곳이면 1 (풀이 자라지 않는다) */
  pathAt(x, z) {
    const h = slabAt(x, z);
    if (h === null) return super.pathAt(x, z);
    return h === LAWN && !PLAN.holes.some(([a, b, r]) => Math.hypot(x - a, z - b) < r) ? 0 : 1;
  }
  isPaved(x, z) { return slabAt(x, z) !== null; }

  mapCanvas() {
    const k = 2, base = super.mapCanvas(), cv = document.createElement('canvas');
    cv.width = cv.height = SIZE * k;
    const g = cv.getContext('2d'), X = (v) => (v + SIZE / 2) * k;
    g.drawImage(base, 0, 0, cv.width, cv.height);
    const fill = (r, c) => { g.fillStyle = c; g.fillRect(X(r.x0), X(r.z0), (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); };
    for (const s of SLABS) fill(s, '#a9a3b5');
    for (const z of SPANS) { fill(R(80, 128, z - 8, z + 8), '#eadfce'); fill(R(80, 128, z - 5, z + 5), '#a9a3b5'); }
    fill(R(80, 128, -2.5, 2.5), '#d4a878');
    for (const w of WALKS) fill(w, '#efe6d6');
    for (const l of PLAN.lawns) fill(l, '#b5d488');
    g.fillStyle = '#8cc7d0'; g.beginPath(); g.arc(X(47.5), X(41), 7.5 * k, 0, 7); g.arc(X(45), X(-31), 5 * k, 0, 7); g.fill();
    fill(R(-42.5, -37.5, 144, 204), '#d4a878');
    for (const b of PLAN.buildings) {
      g.save();
      g.translate(X(b.x), X(b.z)); g.rotate(-b.yaw);
      g.fillStyle = b.door ? '#e0705d' : b.kind === 'tower' ? '#b9b7cf' : b.roof; g.globalAlpha = b.door ? 1 : 0.75;
      g.fillRect((-b.w / 2) * k, (-b.d / 2) * k, b.w * k, b.d * k);
      g.restore();
    }
    return cv;
  }
}

// ── 심기 ───────────────────────────
export function plantCity(S, T, colliders) {
  const r = rng(8841);
  for (const t of PLAN.trees) {
    S[t.kind].add(t.x, T.heightAt(t.x, t.z) - 0.08, t.z, r() * 6.28, [t.s, t.s * (0.95 + r() * 0.15), t.s]);
    if (t.kind !== 'bush') colliders.add(t.x, t.z, 0.36 * t.s);
  }
  for (let gx = -310; gx < 310; gx += 6.5) for (let gz = -310; gz < 310; gz += 6.5) {
    const x = gx + r() * 6, z = gz + r() * 6, k = r(), q = r(), s = 0.85 + r() * 0.5, h = T.heightAt(x, z), ds = outside(x, z);
    if (ds < 5 || h < 1.8 || T.slopeAt(x, z) > 0.24 || T.pathAt(x, z) > 0.1 || Math.hypot(x - HILL[0], z - HILL[1]) < 11) continue;
    if (z > 146 && x < 90) { if (h > 2 && q < 0.1) { S.palm.add(x, h - 0.1, z, k * 6, s); colliders.add(x, z, 0.36 * s); } continue; }
    if (Math.abs(x - RIVER) < 24) { if (q < 0.12) { S.birch.add(x, h - 0.1, z, k * 6, s * 0.9); colliders.add(x, z, 0.3); } continue; }
    if (q > 0.12 + smoothstep(-0.05, 0.3, fbm(x * 0.02, z * 0.02, 2, 83)) * 0.5) continue;
    S[k < 0.45 ? 'round' : k < 0.7 ? 'pine' : k < 0.86 ? 'birch' : 'blossom'].add(x, h - 0.1, z, k * 60, s);
    colliders.add(x, z, 0.38 * s);
  }
  for (let i = 0; i < 700; i++) {
    const x = (r() - 0.5) * 600, z = (r() - 0.5) * 600, h = T.heightAt(x, z), k = r(), s = r();
    if (outside(x, z) < 2 || h < 0.3 || T.pathAt(x, z) > 0.05) continue;
    if (k < 0.3) { const q = 0.35 + s * s * 1.1; S.rock.add(x, h + q * 0.12, z, s * 9, q, k * 0.6); if (q > 0.6) colliders.add(x, z, q * 0.85, h + q * 0.7); }
    else if (h > 2.3 && T.slopeAt(x, z) < 0.25) S.bush.add(x, h - 0.05, z, s * 9, 0.7 + s * 0.6);
  }
  const flower = (x, z) => {
    const h = T.heightAt(x, z);
    if (h < 2.3 || T.pathAt(x, z) > 0.15 || T.slopeAt(x, z) > 0.2) return;
    S[`f${clamp(Math.floor((fbm(x * 0.07, z * 0.07, 2, 101) + 0.5) * 4 + r() * 0.9), 0, 3)}`].add(x, h, z, r() * 6.28, 0.85 + r() * 0.6);
  };
  for (const l of PLAN.lawns) { const n = ((l.x1 - l.x0) * (l.z1 - l.z0)) / 14; for (let i = 0; i < n; i++) flower(l.x0 + 0.5 + r() * (l.x1 - l.x0 - 1), l.z0 + 0.5 + r() * (l.z1 - l.z0 - 1)); }
  for (let i = 0; i < 1800; i++) { const x = (r() - 0.5) * 560, z = (r() - 0.5) * 560; if (outside(x, z) > 1 && fbm(x * 0.05, z * 0.05, 2, 97) > 0) flower(x, z); }
}
