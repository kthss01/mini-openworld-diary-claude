import * as THREE from 'three';
import { clamp, lerp, smoothstep, noise2, fbm, rng } from './util.js';
import { Terrain, SIZE } from './terrain.js';
import { ALLEYS, HOMES, SHOPS, EXITS } from './town-real.js';

// 신설동역 둘레의 길, 하천, 땅, 건물 자리. 실제 자료(town-real.js, © OpenStreetMap contributors)를 0.62배로 옮겼다.
// 북쪽은 -z, 동쪽은 +x. 큰길은 여기 LINES에, 골목과 건물과 가게는 town-real.js에 있다. 자료에 없는 빈 터는 길을 따라 자동으로 채운다.

export const G = 3, TOP = 3.07, PATH_Y = 0.5, BED = -0.32, RIM = 286;
/** hw: 차도 반폭, walk: 보도 폭 */
const KINDS = { big: { hw: 6.5, walk: 3.6 }, mid: { hw: 4.6, walk: 2.8 }, alley: { hw: 2.1, walk: 0 }, steps: { hw: 1.8, walk: 0 }, foot: { hw: 1.6, walk: 0 } };

// ── 특별한 땅 ───────────────────────────
/** 건물이 자동으로 들어서지 않는 곳. green이면 풀밭 */
export const ZONES = {
  park: { x: -9.5, z: 72, w: 35, d: 76, green: true },
  market: { x: 46, z: 119, w: 50, d: 42 },
  school: { x: -40, z: -226, w: 40, d: 62 },
  hanok: { x: -128, z: -88, w: 24, d: 20 },
  yard: { x: -122, z: 136, w: 30, d: 22 },
  lotA: { x: 27, z: 41, w: 21, d: 17 },
  lotB: { x: -40, z: 22, w: 17, d: 13 },
};
/** 우산각어린이공원 안의 자리 */
export const PARK = { pavilion: [-1, 88], slide: [-17, 93], pitch: [-17, 57, 15, 24], hall: [1, 56] };

// ── 길 ───────────────────────────
/** 큰길이 만나는 곳과 동네 끝. 셋 이상 만나면 신호등이 서고, 끝에서는 차가 돌아 나온다. */
export const NODES = { O: [-67, -76], W: [-262, 14], N: [-80, -256], NE: [207, -184], E: [268, 35], S: [-69, 170], SB: [-69, 203], SS: [-66, 262], WS: [-212, 171], ES: [128, 240], WB: [-190, 199], EB: [75, 258] };
const LINES = [
  // [이름, 종류, 꼴, 지나는 점들, 길 이름]  꼴: 길가에 어떤 건물이 서는가. 점을 바꾸면 tools/town-big.json도 바꾼다.
  ['jongno', 'big', 'main', ['O', [-98, -66], [-165, -32], [-206, -14], 'W'], '종로'],
  ['wangsan', 'big', 'main', ['O', [-48, -92], [7, -112], [64, -134], [161, -169], 'NE'], '왕산로'],
  ['cheonho', 'big', 'main', ['O', [-49, -60], [-10, -38], [79, 18], [122, 35], [180, 38], 'E'], '천호대로'],
  ['bomun', 'big', 'main', ['O', [-75, -102], [-78, -180], 'N'], '보문로'],
  ['nangye', 'big', 'main', ['O', [-73, -50], [-73, 0], [-71, 99], 'S'], '난계로'],
  ['nangye2', 'big', 'main', ['S', 'SB'], '난계로'],
  ['nangye3', 'big', 'main', ['SB', 'SS'], '난계로'],
  ['cheong1', 'mid', 'side', ['WS', [-184, 161], [-124, 158], 'S'], '청계천로'],
  ['cheong2', 'mid', 'side', ['S', [-20, 184], [30, 201], 'ES'], '청계천로'],
  ['south1', 'mid', 'side', ['WB', [-150, 197], [-93, 199], 'SB'], '청계천로'],
  ['south2', 'mid', 'side', ['SB', [-50, 212], [30, 242], 'EB'], '청계천로'],
];
/** 먹는 집이 많은 골목은 식당가가 된다 */
const looks = (pts) => { const n = SHOPS.filter(([x, z, , eat]) => eat && pts.some((p, i) => i && Math.hypot((p[0] + pts[i - 1][0]) / 2 - x, (p[1] + pts[i - 1][1]) / 2 - z) < 16)).length; return n > 5 ? 'food' : n > 1 ? 'mixed' : 'home'; };
// 골목이 공원이나 시장, 학교 안으로 들어가는 부분은 잘라 낸다
ALLEYS.forEach(([name, steps, pts], i) => {
  const runs = [[]], inn = ([x, z]) => Object.values(ZONES).some((q) => Math.abs(x - q.x) < q.w / 2 + 2.6 && Math.abs(z - q.z) < q.d / 2 + 2.6);
  pts.forEach((p, j) => {
    const a = pts[j - 1] ?? p, n = Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 2));
    for (let k = j ? 1 : n; k <= n; k++) { const q = [a[0] + ((p[0] - a[0]) * k) / n, a[1] + ((p[1] - a[1]) * k) / n]; if (inn(q)) { if (runs.at(-1).length) runs.push([]); } else runs.at(-1).push(k === n || !runs.at(-1).length ? q : Object.assign(q, { mid: true })); }
  });
  runs.map((l) => l.filter((q, k) => !q.mid || k === l.length - 1)).forEach((l, k) => { const len = l.reduce((v, q, m) => (m ? v + Math.hypot(q[0] - l[m - 1][0], q[1] - l[m - 1][1]) : 0), 0); if (len > 16) LINES.push([`a${i}${k ? 'b'.repeat(k) : ''}`, steps ? 'steps' : 'alley', steps ? 'old' : looks(l), l, name]); });
});

/** 점들을 부드럽게 잇고 일정한 간격으로 나눈다. s: 처음부터 잰 거리 */
function curve(pts, step = 2) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const n = Math.max(2, Math.round(c.getLength() / step)), list = c.getSpacedPoints(n).map((p) => [p.x, p.z]), s = [0];
  for (let i = 1; i < list.length; i++) s.push(s[i - 1] + Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]));
  // 점마다의 방향
  const t = list.map((_, i) => { const a = list[Math.max(0, i - 1)], b = list[Math.min(list.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  return { p: list, s, t, len: s.at(-1) };
}
/** 선 위의 거리 s에서의 자리와 방향. off만큼 오른쪽으로 비켜선 점 */
export function along(line, s, off = 0) {
  s = clamp(s, 0, line.len);
  let i = Math.min(line.p.length - 2, Math.floor((s / line.len) * (line.p.length - 1)));
  while (i > 0 && line.s[i] > s) i--;
  while (i < line.p.length - 2 && line.s[i + 1] < s) i++;
  const k = (s - line.s[i]) / (line.s[i + 1] - line.s[i]), a = line.p[i], b = line.p[i + 1], ta = line.t[i], tb = line.t[i + 1];
  const tx = lerp(ta[0], tb[0], k), tz = lerp(ta[1], tb[1], k), l = Math.hypot(tx, tz);
  return { x: lerp(a[0], b[0], k) - (tz / l) * off, z: lerp(a[1], b[1], k) + (tx / l) * off, tx: tx / l, tz: tz / l };
}

export const ROADS = LINES.map(([id, kind, look, pts, name]) => ({
  id, kind, look, name, ...KINDS[kind], ends: [pts[0], pts.at(-1)].map((p) => (typeof p === 'string' ? p : null)), ...curve(pts.map((p) => (typeof p === 'string' ? NODES[p] : p))),
}));
/** 이웃들이 다니는 골목의 옛 이름 → 지나는 곳. 가장 가까운 골목을 쓴다. */
const NEAR = { meokja: [-12, 12], west3: [-140, 66], west2: [-120, 30], ha3: [50, -40], north1: [20, -140], hill1: [-150, -80], muhak1: [110, -80], west1: [-100, 60], sijang: [40, 90], south3: [20, 160], bankW1: [120, 30], bankE1: [215, -70], east3: [90, 110] };
export function nearRoad(x, z, ok = () => true) {
  let best = null;
  for (const r of ROADS) if (r.kind !== 'steps' && ok(r)) for (let i = 0; i < r.p.length; i++) { const [a, b] = r.p[i], gap = Math.hypot(a - x, b - z) - r.hw - r.walk; if (!best || gap < best.gap) best = { r, s: r.s[i], gap, side: (x - a) * -r.t[i][1] + (z - b) * r.t[i][0] > 0 ? 1 : -1, x: a, z: b }; }
  return best;
}
export const road = (id) => ROADS.find((r) => r.id === id) ?? nearRoad(...(NEAR[id] ?? [0, 0]), (r) => r.kind === 'alley').r;
const wide = (r) => r.kind === 'big' || r.kind === 'mid';

// ── 하천 ───────────────────────────
/** w: 물길에서 돌벽까지, bed: 물이 흐르는 반폭 */
export const RIVERS = [
  { id: 'seongbuk', name: '성북천', w: 6.4, bed: 3.6, ...curve([[-37, -345], [68, -309], [120, -262], [165, -212], [180, -130], [185, -12], [183, 60], [181, 136], [165, 275], [160, 340]]) },
  { id: 'cheonggye', name: '청계천', w: 7.4, bed: 4.4, ...curve([[-420, 300], [-299, 229], [-212, 186], [-149, 178], [-69, 186.5], [-14, 206], [63, 234], [200, 284], [330, 326]]) },
];
export const DECK = 5.9; // 돌벽 위에 까는 판의 폭

/** 가까운 선을 빨리 찾기 위한 칸 나누기 */
function buckets(lines, pad) {
  const cell = 16, map = new Map();
  lines.forEach((line) => {
    for (let i = 0; i < line.p.length - 1; i++) {
      const [ax, az] = line.p[i], [bx, bz] = line.p[i + 1];
      for (let u = Math.floor((Math.min(ax, bx) - pad) / cell); u <= Math.floor((Math.max(ax, bx) + pad) / cell); u++) for (let v = Math.floor((Math.min(az, bz) - pad) / cell); v <= Math.floor((Math.max(az, bz) + pad) / cell); v++) {
        const k = u * 1000 + v;
        if (!map.has(k)) map.set(k, []);
        map.get(k).push({ line, i, ax, az, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2 });
      }
    }
  });
  return (x, z) => map.get(Math.floor(x / cell) * 1000 + Math.floor(z / cell)) ?? [];
}
const gapTo = (g, x, z) => { const t = clamp(((x - g.ax) * g.dx + (z - g.az) * g.dz) / g.l2, 0, 1); return Math.hypot(x - g.ax - g.dx * t, z - g.az - g.dz * t); };
/** best보다 가까울 수 있는가. 제곱만 비교해서, 먼 선은 거리를 재지 않고 넘긴다 */
const closer = (g, x, z, w, best) => {
  const t = clamp(((x - g.ax) * g.dx + (z - g.az) * g.dz) / g.l2, 0, 1), a = x - g.ax - g.dx * t, b = z - g.az - g.dz * t, r = best + w;
  return r > 0 && a * a + b * b < r * r * 1.000001;
};
const roadsNear = buckets(ROADS, 46), roadsHere = buckets(ROADS, 11), riversNear = buckets(RIVERS, 18);

/** 가장 가까운 길의 바깥 끝(보도 포함)까지의 거리. 길 위면 0보다 작다. 멀면 99 */
export function roadEdge(x, z, skip = null) {
  let best = 99;
  for (const g of roadsNear(x, z)) if (g.line !== skip && closer(g, x, z, g.line.hw + g.line.walk, best)) best = Math.min(best, gapTo(g, x, z) - g.line.hw - g.line.walk);
  return best;
}
/** 길(보도 포함) 위인가. 매 프레임 여러 번 불러서 바로 곁의 길만 본다 */
export const onRoad = (x, z) => { for (const g of roadsHere(x, z)) if (gapTo(g, x, z) < g.line.hw + g.line.walk) return true; return false; };
/** 차가 다니는 길의 차도까지의 거리 */
export function asphalt(x, z, skip = null) {
  let best = 99;
  for (const g of roadsNear(x, z)) if (g.line !== skip && wide(g.line) && closer(g, x, z, g.line.hw, best)) best = Math.min(best, gapTo(g, x, z) - g.line.hw);
  return best;
}
/** 하천 단면: 0 물, 1 산책로, 2 돌벽 위의 판, 3 바깥 */
export function riverLevel(x, z, skip = null) {
  let best = 3;
  if (Math.hypot(x, z) > RIM) return 3;
  for (const g of riversNear(x, z)) {
    if (g.line === skip) continue;
    const d = gapTo(g, x, z), { bed, w } = g.line;
    best = Math.min(best, d < bed ? 0 : d < w ? 1 : d < w + DECK ? 2 : 3);
  }
  return best;
}
const riverGap = (x, z) => { let best = 99; for (const g of riversNear(x, z)) if (closer(g, x, z, g.line.w, best)) best = Math.min(best, gapTo(g, x, z) - g.line.w); return best; };

// ── 특별한 땅 ───────────────────────────
const inZone = (q, x, z, m = 0) => Math.abs(x - q.x) < q.w / 2 + m && Math.abs(z - q.z) < q.d / 2 + m;
const zoneAt = (x, z, m) => Object.values(ZONES).find((q) => inZone(q, x, z, m));

export const HILL = { x: -212, z: -158, h: 19, s: 27 };
const PADS = [[HILL.x, HILL.z, 9, 21.6], [ZONES.hanok.x, ZONES.hanok.z - 1, 14, G + 0.2]]; // 평평하게 다듬을 곳 [x, z, 반지름, 높이]
const hillAt = (x, z) => HILL.h * Math.exp(-((x - HILL.x) ** 2 + (z - HILL.z) ** 2) / (2 * HILL.s ** 2));

const C = (h) => new THREE.Color(h);
const PAL = { a: C('#a5cf72'), b: C('#86bd66'), c: C('#d9cf7c'), sand: C('#f0dcae'), bed: C('#b9b389'), rock: C('#a69f98'), lot: C('#d9cebf'), lot2: C('#cfc4b8'), fall: C('#e3b765') };
/** 집과 가게가 들어선 땅인가 */
const built = (x, z) => { const q = zoneAt(x, z, 0); return q ? !q.green : roadEdge(x, z) < 17 && hillAt(x, z) < 6; };

const LAND = {
  height(x, z) {
    const wild = Math.max(2.6, 4.6 + fbm(x * 0.012, z * 0.012, 3, 3) * 7), K = ZONES.park, off = Math.hypot(Math.max(0, Math.abs(x - K.x) - K.w / 2), Math.max(0, Math.abs(z - K.z) - K.d / 2)); // 공원은 축구장과 모래밭이 묻히지 않게 평평하다
    const flat = Math.max(1 - smoothstep(20, 44, roadEdge(x, z)), 1 - smoothstep(1, 9, off));
    let h = lerp(wild, G, flat) + hillAt(x, z);
    for (const [px, pz, r, top] of PADS) h = lerp(h, top, 1 - smoothstep(r, r + 7, Math.hypot(x - px, z - pz)));
    const R = Math.hypot(x, z);
    h = lerp(h, -9, smoothstep(287, 316, R + (R > 280 ? fbm(x * 0.03, z * 0.03, 2, 5) * 9 : 0)));
    return R > RIM - 4 ? lerp(h, Math.min(h, -2.5), 1 - smoothstep(-2, 7, riverGap(x, z))) : h;
  },
  path: (x, z) => (built(x, z) ? 1 : 0),
  color(x, z, h, steep, path, c) {
    const fine = noise2(x * 0.21, z * 0.21, 67);
    c.lerpColors(PAL.a, PAL.b, smoothstep(-0.25, 0.3, fbm(x * 0.022, z * 0.022, 3, 61)));
    c.lerp(PAL.c, smoothstep(0, 0.45, fbm(x * 0.03, z * 0.03, 2, 71)) * 0.7);
    c.lerp(PAL.fall, smoothstep(0.1, 0.4, fbm(x * 0.05, z * 0.05, 2, 77)) * 0.45);
    c.lerp(PAL.rock, smoothstep(0.3, 0.42, steep));
    if (path) c.lerpColors(PAL.lot, PAL.lot2, fine * 0.5 + 0.5);
    if (riverLevel(x, z) < 2) c.copy(PAL.bed);
    else if (Math.hypot(x, z) > RIM - 14) c.lerp(PAL.sand, 1 - smoothstep(0.9, 1.9, h + fine * 0.3));
    c.lerp(PAL.bed, smoothstep(0, -4, h));
    return c.multiplyScalar(1 + fine * 0.035);
  },
  /** 하천 바닥의 격자를 낮춘다. 벽과 판은 town.js가 따로 만든다. */
  sink(H) {
    const n = Math.sqrt(H.length), step = SIZE / (n - 1);
    for (let k = 0; k < H.length; k++) {
      const x = (k % n) * step - SIZE / 2, z = Math.floor(k / n) * step - SIZE / 2;
      if (Math.hypot(x, z) < RIM + 3 && riverGap(x, z) < 2.9) H[k] = BED;
    }
  },
};

export class TownTerrain extends Terrain {
  constructor() { super(LAND); }
  /** 길을 깔 높이. 다리 위에서는 하천을 무시한다. */
  roadY(x, z) { return riverLevel(x, z) < 3 ? G : super.heightAt(x, z); }
  heightAt(x, z) {
    const q = riverLevel(x, z);
    if (q < 2) return q ? PATH_Y : BED;
    return (q === 2 ? G : super.heightAt(x, z)) + (onRoad(x, z) ? 0.07 : 0);
  }
  /** 포장된 곳이면 1 (풀이 자라지 않는다) */
  pathAt(x, z) { return riverLevel(x, z) < 3 || roadEdge(x, z) < 0.2 || PLAN.bare.some(([a, b, r]) => Math.hypot(x - a, z - b) < r) ? 1 : super.pathAt(x, z); }

  /** 얕은 하천이 물거품으로 하얗게 덮이지 않도록 물 색만 더 깊은 물로 칠한다 */
  depthTexture() {
    const t = super.depthTexture(), d = t.image.data;
    for (let k = 0; k < d.length; k++) if (Math.abs(this.height[k] - BED) < 1e-3) d[k] = ((-1.5 + 8) / 16) * 255;
    return t;
  }

  mapCanvas() {
    const k = 2, base = super.mapCanvas(), cv = document.createElement('canvas');
    cv.width = cv.height = SIZE * k;
    const g = cv.getContext('2d'), X = (v) => (v + SIZE / 2) * k;
    g.drawImage(base, 0, 0, cv.width, cv.height);
    g.lineCap = g.lineJoin = 'round';
    const stroke = (line, w, c, cap = 'round') => { g.lineCap = cap; g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); line.p.forEach(([x, z], i) => (Math.hypot(x, z) < RIM + 14 ? (i ? g.lineTo(X(x), X(z)) : g.moveTo(X(x), X(z))) : 0)); g.stroke(); };
    for (const r of RIVERS) stroke(r, r.w * 2, '#dccfb2');
    for (const r of RIVERS) stroke(r, r.bed * 2, '#8cc7d0');
    for (const r of ROADS) if (r.walk) stroke(r, (r.hw + r.walk) * 2, '#efe6d6');
    for (const r of ROADS) if (!wide(r)) stroke(r, r.hw * 2, r.kind === 'steps' ? '#d8b98a' : '#f7f0e2');
    for (const r of ROADS) if (wide(r)) stroke(r, r.hw * 2, '#a9a3b5');
    const rect = (q, c) => { g.save(); g.translate(X(q.x), X(q.z)); g.rotate(-(q.yaw ?? 0)); g.fillStyle = c; g.fillRect((-q.w / 2) * k, (-q.d / 2) * k, q.w * k, q.d * k); g.restore(); };
    rect(ZONES.market, '#e7b98c'); rect({ ...ZONES.school, w: 30, d: 30, z: ZONES.school.z + 13 }, '#e3c79a'); rect({ x: PARK.pitch[0], z: PARK.pitch[1], w: PARK.pitch[2], d: PARK.pitch[3] }, '#d98f6d'); rect(ZONES.lotA, '#b7b1c0'); rect(ZONES.lotB, '#b7b1c0');
    for (const b of PLAN.buildings) rect(b, b.door ? '#e0705d' : { office: '#b9b7cf', apt: '#c5c9dd', eatery: '#eeb48c', house: '#c98f74', villa: '#cf8b74' }[b.kind] ?? '#c9b6a4');
    return cv;
  }
}

// ── 건물 채우기 ───────────────────────────
export const PLAN = { buildings: [], trees: [], lamps: [], poles: [], benches: [], cross: [], stops: [], stations: [], carts: [], rides: [], bridges: [], stairs: [], bare: [], keep: [] };
const BRICK = ['#c4705a', '#b96551', '#cf8066', '#a95f50', '#d39a7e'], TILE = ['#f3e2c7', '#e9d3c0', '#dfe3d6', '#f6d9c4', '#d9e2e6', '#efe0ea'], GLASS = ['#cfdae6', '#d9d3e4', '#c9dfdc', '#ecdfd0', '#e6cfc7'];
export const AWNING = ['#e0705d', '#4f8f8a', '#d99a45', '#6f7fc0', '#6f9a72', '#d9789a'];

/** 길가의 자리: road의 처음부터 s만큼, side(1 오른쪽, -1 왼쪽)에 앞면이 길을 보도록 */
function front(r, side, s, d, gap = 0.5) {
  const q = along(r, s, side * (r.hw + r.walk + gap + d / 2));
  return { x: q.x, z: q.z, yaw: Math.atan2(q.tz * side, -q.tx * side) };
}
const world = (b, u, v) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [b.x + u * c + v * s, b.z - u * s + v * c]; };
function overlaps(a, b, m) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (a.w + a.d + b.w + b.d) / 2) return false;
  for (const o of [a, b]) for (const yaw of [o.yaw, o.yaw + Math.PI / 2]) {
    const ax = Math.cos(yaw), az = -Math.sin(yaw), span = (q) => (Math.abs(Math.cos(q.yaw) * ax - Math.sin(q.yaw) * az) * q.w + Math.abs(Math.sin(q.yaw) * ax + Math.cos(q.yaw) * az) * q.d) / 2;
    if (Math.abs((a.x - b.x) * ax + (a.z - b.z) * az) > span(a) + span(b) + m) return false;
  }
  return true;
}
const grid = new Map(), near = (b) => { const out = new Set(); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const o of grid.get(`${Math.floor(b.x / 20) + i},${Math.floor(b.z / 20) + j}`) ?? []) out.add(o); return out; };
function fits(b, free = false, m = 0.35) {
  let lo = 1e9, hi = -1e9;
  for (const u of [-0.5, -0.17, 0.17, 0.5]) for (const v of [-0.5, 0, 0.5]) {
    const [x, z] = world(b, u * b.w, v * b.d);
    if (Math.hypot(x, z) > RIM - 8 || roadEdge(x, z) < 0.25 || riverGap(x, z) < DECK + 0.3 || (!free && zoneAt(x, z, 0.6))) return false;
    const h = hillAt(x, z);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  if (hi - lo > 2.6) return false;
  for (const o of near(b)) if (overlaps(b, o, m)) return false;
  return true;
}
function add(b) {
  PLAN.buildings.push(b);
  const k = `${Math.floor(b.x / 20)},${Math.floor(b.z / 20)}`;
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(b);
  return b;
}

/** 들어갈 수 있는 곳: [x, z, 건물, 문]. 가까운 골목에 앞면을 맞추고, 자리가 겹치면 옆으로 조금씩 옮겨 본다. */
const FIXED = [
  [8, 8, { kind: 'eatery', w: 9.5, d: 9, floors: 2, wall: '#f3e2c7', color: '#c8523f', stall: 'pots' }, { id: 'town-gukbap', name: '보글보글 국밥', room: 'gukbap' }],
  [-20, -2, { kind: 'eatery', w: 9.5, d: 9, floors: 1, wall: '#e9d3c0', color: '#a8465a', stall: 'drums' }, { id: 'town-gopchang', name: '지글지글 곱창', room: 'gopchang' }],
  [-38, 48, { kind: 'eatery', w: 8.5, d: 8.5, floors: 2, wall: '#f6d9c4', color: '#e08a3c', stall: 'fishcake' }, { id: 'town-bunsik', name: '참새네 분식', room: 'bunsik' }],
  [74, -26, { kind: 'eatery', w: 9, d: 9, floors: 2, wall: '#efe0ea', color: '#4f74ad', stall: 'tables' }, { id: 'town-chicken', name: '바사삭 치킨', room: 'chicken' }],
  [36, -48, { kind: 'eatery', w: 9, d: 9, floors: 2, wall: '#dfe3d6', color: '#8a6a52', stall: 'plants' }, { id: 'town-dabang', name: '옥이네 다방', room: 'dabang' }],
  [-140, 68, { kind: 'eatery', w: 9.5, d: 9, floors: 1, wall: '#f3e2c7', color: '#4f8f8a', stall: 'pyeongsang' }, { id: 'town-super', name: '감나무 슈퍼', room: 'super' }],
  [-22, 20, { kind: 'eatery', w: 10, d: 10, floors: 3, wall: '#d9e2e6', color: '#6f7fc0', stall: 'parasol' }, { id: 'town-store', name: '밤새 편의점', room: 'store' }],
  [12, 128, { kind: 'eatery', w: 10, d: 10, floors: 2, wall: '#f6d9e2', color: '#b5587f', stall: 'plants' }, { id: 'town-clothes', name: '두 번째 옷장', room: 'clothes' }],
  [52, 60, { kind: 'eatery', w: 9.5, d: 9.5, floors: 2, wall: '#e2e6f3', color: '#5570b5', stall: 'crates' }, { id: 'town-goods', name: '모퉁이 잡화점', room: 'goods' }],
];

/** 큰길 가운데 만나는 곳을 지나 보도가 시작되는 거리. from: 0 처음부터, 1 끝에서부터 */
function clearOf(r, end) {
  for (let s = 0; s < r.len; s += 0.5) {
    const q = end ? r.len - s : s;
    if ([-1, 0, 1].every((o) => { const p = along(r, q, o * r.hw); return asphalt(p.x, p.z, r) > 3.4; })) return s;
  }
  return r.len;
}

{
  const r = rng(1974), pick = (a) => a[Math.floor(r() * a.length)];
  // 횡단보도: 큰길이 만나는 곳마다. 동네 끝에서는 돌아 나올 자리만 남긴다.
  for (const q of ROADS) if (wide(q)) q.ends.forEach((node, end) => {
    q.cut ??= [0, 0];
    if (ROADS.filter((o) => o.ends.includes(node)).length < 2) { q.cut[end] = 5; return; }
    const s = clearOf(q, end) + 2.2;
    q.cut[end] = s;
    PLAN.cross.push({ road: q, node, end, s: end ? q.len - s : s });
  });
  // 신설동역 출구: 실제 자리에서 가까운 큰길의 보도로 옮긴다
  for (const [no, x, z] of EXITS) {
    const n = nearRoad(x, z, wide), q = n.r;
    let p = null;
    for (const ds of [0, 3, -3, 6, -6, 9, -9, 12, -12, 16, -16, 20, -20]) {
      const s = clamp(n.s + ds, q.cut[0] + 6, q.len - q.cut[1] - 6), o = along(q, s, n.side * (q.hw + 2.1));
      if (asphalt(o.x, o.z, q) > 2.6 && PLAN.stations.every((t) => Math.hypot(t.x - o.x, t.z - o.z) > 8)) { p = o; break; }
    }
    if (!p) continue;
    const [ox, oz] = NODES.O, sg = (ox - p.x) * p.tx + (oz - p.z) * p.tz > 0 ? 1 : -1;
    PLAN.stations.push({ no, x: p.x, z: p.z, yaw: Math.atan2(p.tx * sg, p.tz * sg), line: q.id });
    PLAN.keep.push([p.x, p.z, 5.2]);
  }
  // 버스 정류장
  for (const [id, side, s] of [['wangsan', -1, 96], ['cheonho', 1, 120], ['jongno', 1, 78], ['nangye', -1, 128], ['bomun', 1, 120]]) {
    const q = road(id), p = along(q, s, side * (q.hw + 2.5));
    PLAN.stops.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tz * side, -p.tx * side) });
    PLAN.keep.push([p.x, p.z, 3.6]);
  }

  // 길가 수레: 붕어빵과 포장마차
  for (const [kind, id, side, s, r2] of [['bungeo', 'wangsan', -1, 108, 3], ['pocha', 'cheonho', 1, 142, 4.4], ['pocha2', 'nangye', -1, 150, 4.4]]) {
    const q = road(id), p = along(q, s, side * (q.hw + 2.15));
    PLAN.carts.push({ kind, x: p.x, z: p.z, yaw: Math.atan2(-p.tz * side, p.tx * side) });
    PLAN.keep.push([p.x, p.z, r2]);
  }

  // 스쿠터와 자전거 대여소: 역 출구 둘레와 공원, 시장, 하천 옆의 보도. 자동차는 주차장에 선다.
  for (const [id, side, s, kinds] of [['wangsan', 1, 65, [6, 6, 7, 4]], ['cheonho', 1, 81, [6, 6, 7, 4, 4]], ['cheonho', -1, 145, [6, 7, 4]], ['jongno', -1, 88, [6, 6, 4]], ['bomun', 1, 78, [6, 7, 4]], ['nangye', -1, 88, [6, 6, 7, 4]], ['cheong2', -1, 96, [6, 6, 7]], ['cheong1', 1, 60, [6, 6, 4]]]) {
    const q = road(id);
    kinds.forEach((kind, i) => { const p = along(q, s + (i - kinds.length / 2) * 2.1, side * (q.hw + q.walk - 1.5)); PLAN.rides.push([kind, p.x, p.z, Math.atan2(p.tz * side, -p.tx * side)]); PLAN.keep.push([p.x, p.z, 1.6]); });
  }
  [[0, -7, 0], [3, -3.5, 0], [2, 0, 0], [1, 3.5, 0], [5, 7.4, 0]].forEach(([k, u]) => PLAN.rides.push([k, ZONES.lotA.x + u, ZONES.lotA.z + 2, 0]));
  [[2, -5], [3, -1.4], [0, 2.2], [4, 5.4], [6, 7]].forEach(([k, u]) => PLAN.rides.push([k, ZONES.lotB.x + u, ZONES.lotB.z + 1, 0]));

  const M = ZONES.market;
  PLAN.keep.push([M.x, M.z + M.d / 2 + 4, 4]);
  for (const [x, z, b, door] of FIXED) {
    const n = nearRoad(x, z, (q) => q.kind === 'alley'), q = n.r;
    let o = null;
    for (const ds of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 8, -8, 10, -10, 12, -12, 15, -15, 18, -18, 22, -22]) for (const side of [n.side, -n.side]) {
      const c = { ...b, ...front(q, side, n.s + ds, b.d, 0.7), road: q.id, door };
      if (!o && n.s + ds > 6 && n.s + ds < q.len - 6 && fits(c)) o = c;
    }
    if (!o) { console.warn('자리 없음', door.id); continue; }
    add(o);
    const [a, c] = world(o, 1.9, o.d / 2 + 1.4);
    PLAN.keep.push([a, c, 2.6], [...world(o, -2.4, o.d / 2 + 1.2), 2.6]);
  }
  // 대광고등학교: 운동장과 본관은 놀 수 있게 새로 짓는다
  add({ kind: 'school', x: ZONES.school.x, z: ZONES.school.z - 22, yaw: 0, w: 30, d: 11, floors: 4, wall: '#f3dcc0', roof: '#5e8f9c', free: true });

  // 실제 건물
  const WALL = { apt: ['#f3ead9', '#ecdfd6', '#e6e8ee'], office: [...GLASS, ...TILE], sangga: [...TILE, ...BRICK], villa: BRICK, house: TILE, eatery: [...TILE, ...BRICK] };
  for (const [x, z, w0, d0, yaw0, lv, home, name] of HOMES) {
    if (/풍물시장|메가몰/.test(name)) continue;
    const n = nearRoad(x, z), k = [0, 1, 2, 3].reduce((a, i) => { const y = yaw0 + (i * Math.PI) / 2, v = Math.sin(y) * (n.x - x) + Math.cos(y) * (n.z - z); return v > a.v ? { v, i, y } : a; }, { v: -1e9 });
    let w = k.i % 2 ? d0 : w0, d = k.i % 2 ? w0 : d0, yaw = k.y;
    const big = wide(n.r) && n.gap < 14, floors = lv > 5 ? Math.min(24, 5 + Math.round((lv - 5) * 0.68)) : lv || (big ? 3 + Math.floor(r() * 3) : w * d > 150 ? 3 : 2 + Math.floor(r() * 2));
    const kind = home && floors > 7 ? 'apt' : floors > 5 || (big && w * d > 110) ? 'office' : big ? 'sangga' : w * d < 46 && r() < 0.35 ? 'house' : home || r() < 0.5 ? 'villa' : 'sangga';
    if (kind === 'apt' && d > w) { [w, d] = [d, w]; yaw += Math.PI / 2; }
    const base = { kind, yaw, floors: kind === 'house' ? 1 : floors, wall: pick(WALL[kind]), roof: pick(['#c9705d', '#5e8f9c', '#8a6a5a', '#6f7f9a']), color: pick(AWNING), real: true, no: name.match(/\d+/)?.[0] ?? '' };
    w = Math.max(w, 5.6); d = Math.max(d, 5.2);
    for (const [f, back] of [[1, 0], [0.94, 0.4], [0.88, 0.9], [0.8, 1.4], [0.74, 2], [0.66, 2.6]]) {
      const o = { ...base, w: Math.max(5.2, w * f), d: Math.max(5, d * f), x: x - Math.sin(yaw) * back, z: z - Math.cos(yaw) * back };
      if (fits(o, false, 0.06)) { add(o); break; }
    }
  }
  // 청계천 남쪽의 큰 상가 건물
  { const o = { kind: 'office', x: -112, z: 231, yaw: Math.PI, w: 46, d: 26, floors: 4, wall: '#ecdfd0', color: '#5570b5', shops: [['메가몰', 0], ['마트', 0], ['영화관', 0]], real: true }; for (const b of PLAN.buildings.filter((q) => overlaps(q, o, 0))) PLAN.buildings.splice(PLAN.buildings.indexOf(b), 1); add(o); }

  const upstairs = [];
  // 가게 이름은 그 자리의 건물에 단다. 건물 자료가 없으면 길가에 새로 짓는다.
  const gapOf = (b, x, z) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - b.w / 2), Math.max(0, Math.abs(dx * s + dz * c) - b.d / 2)); };
  for (const [x, z, name, eat] of SHOPS) {
    let b = null, bd = 5;
    for (const o of near({ x, z })) { const g = gapOf(o, x, z); if (g < bd && !o.door && !/apt|school|house/.test(o.kind) && (o.shops?.length ?? 0) < (o.w > 13 ? 4 : o.floors > 1 ? 2 : 1)) { b = o; bd = g; } }
    if (b) { (b.shops ??= []).push([name, eat]); if (b.shops.length === 1 && eat && b.floors < 4 && b.w < 11 && b.kind !== 'office') { b.kind = 'eatery'; b.stall = pick(['tables', 'pots', 'drums', 'plants', 'crates']); } else if (b.shops.length > 1 && b.kind !== 'office') { b.kind = 'sangga'; b.stall = null; } else if (b.kind === 'villa') b.kind = 'sangga'; continue; }
    const n = nearRoad(x, z), w = 6.6 + r() * 1.6;
    let done = false;
    if (n.gap < 14)
    for (const ds of [0, 2, -2, 4, -4, 6, -6, 8, -8, 11, -11]) {
      const o = { kind: eat ? 'eatery' : 'sangga', w: eat ? w : w + 1, d: 8, floors: eat ? 1 + Math.floor(r() * 2.6) : 2 + Math.floor(r() * 2), wall: pick(WALL.sangga), ...front(n.r, n.side, n.s + ds, 8), road: n.r.id, roof: '#8a6a5a', color: pick(AWNING), stall: eat ? pick(['tables', 'pots', 'drums', 'plants', 'crates', 'tank']) : null, shops: [[name, eat]] };
      if (n.s + ds > 3 && n.s + ds < n.r.len - 3 && fits(o, false, 0.2)) { add(o); done = true; break; }
    }
    if (!done) upstairs.push([x, z, name, eat]);
  }
  for (const [x, z, name] of upstairs) { // 자리가 모자란 가게는 가까운 건물의 위층에 간판을 단다
    let b = null, bd = 16;
    for (const o of near({ x, z })) { const g = gapOf(o, x, z); if (g < bd && !o.door && o.floors > 1 && /sangga|office|eatery/.test(o.kind) && (o.ups?.length ?? 0) < Math.min(o.floors - 1, 4)) { b = o; bd = g; } }
    if (b) (b.ups ??= []).push(name);
  }

  const make = (look, k) => {
    const q = r();
    if (look === 'main') return q < 0.14 ? { kind: 'office', w: 15 + r() * 3, d: 14, floors: 10 + Math.floor(r() * 5), wall: pick(GLASS) } : q < 0.5 ? { kind: 'office', w: 12 + r() * 4, d: 12.5, floors: 5 + Math.floor(r() * 4), wall: pick([...GLASS, ...TILE]) } : { kind: 'sangga', w: 9 + r() * 4, d: 11, floors: 3 + Math.floor(r() * 3), wall: pick([...TILE, ...BRICK]) };
    if (look === 'side') return q < 0.12 ? { kind: 'office', w: 13, d: 12, floors: 6 + Math.floor(r() * 4), wall: pick(GLASS) } : q < 0.78 ? { kind: 'sangga', w: 8.5 + r() * 3.5, d: 10, floors: 2 + Math.floor(r() * 3), wall: pick([...TILE, ...BRICK]) } : { kind: 'villa', w: 10 + r() * 2, d: 10, floors: 3 + Math.floor(r() * 2), wall: pick(BRICK) };
    if (look === 'food') return q < 0.86 ? { kind: 'eatery', w: 6.8 + r() * 2.2, d: 8.4, floors: 1 + Math.floor(r() * 2.5), wall: pick([...TILE, ...BRICK]), stall: pick(['tables', 'pots', 'drums', 'plants', 'crates', 'tank']) } : { kind: 'sangga', w: 8, d: 9, floors: 3, wall: pick(TILE) };
    if (look === 'mixed') return q < 0.34 ? { kind: 'eatery', w: 7 + r() * 2, d: 8.4, floors: 1 + Math.floor(r() * 2), wall: pick(TILE), stall: pick(['tables', 'plants', 'crates']) } : q < 0.74 ? { kind: 'villa', w: 9.4 + r() * 2, d: 9.6, floors: 3 + Math.floor(r() * 2), wall: pick(BRICK) } : { kind: 'house', w: 8.6, d: 7.6, floors: 1, wall: pick(TILE) };
    if (look === 'old') return q < 0.55 ? { kind: 'house', w: 8.4 + r(), d: 7.6, floors: 1, wall: pick([...TILE, ...BRICK]) } : { kind: 'villa', w: 9 + r(), d: 8.6, floors: 2 + Math.floor(r() * 2), wall: pick(BRICK) };
    return q < 0.72 || k % 3 ? { kind: 'villa', w: 9.6 + r() * 2.2, d: 9.6, floors: 3 + Math.floor(r() * 2), wall: pick(BRICK) } : { kind: 'house', w: 8.6, d: 7.6, floors: 1, wall: pick(TILE) };
  };
  let k = 0;
  for (const kind of ['big', 'mid', 'alley', 'steps']) for (const q of ROADS) if (q.kind === kind) for (const side of [1, -1]) {
    let b = make(q.look, k++), miss = 0;
    for (let s = 2; s < q.len - 2;) {
      const o = { ...b, ...front(q, side, s + b.w / 2, b.d, kind === 'steps' ? 1 : 0.5 + (b.kind === 'house' ? 0.5 : 0)), road: q.id, roof: pick(['#c9705d', '#5e8f9c', '#8a6a5a', '#6f7f9a']), color: pick(AWNING), seed: k * 31 + PLAN.buildings.length };
      if (fits(o)) { add(o); s += b.w + 0.5 + (r() < 0.12 ? 1.6 : 0); b = make(q.look, k++); miss = 0; } else { s += 1; if (++miss % 7 === 0) b = make(q.look, k++); }
    }
  }

  // 가로수와 가로등: 은행나무
  const open = (x, z, m) => PLAN.keep.every(([a, b, q]) => Math.hypot(x - a, z - b) > q + m);
  for (const q of ROADS) if (wide(q)) for (const side of [1, -1]) {
    const n = Math.floor(q.len / 8.5);
    for (let i = 1; i < n; i++) {
      const s = (i * q.len) / n, p = along(q, s, side * (q.hw + 0.85));
      if (asphalt(p.x, p.z, q) < 4.5 || riverLevel(p.x, p.z) < 2 || Math.hypot(p.x, p.z) > RIM - 6 || ROADS.some((o) => o.kind !== 'steps' && !wide(o) && [0, o.len].some((e) => { const a = along(o, e); return Math.hypot(a.x - p.x, a.z - p.z) < q.hw + 3.6; }))) continue;
      if (i % 3 === 0) PLAN.lamps.push([p.x, p.z, Math.atan2(-p.tz * -side, p.tx * -side)]);
      else if (open(p.x, p.z, 0.4)) PLAN.trees.push({ kind: q.kind === 'big' ? 'ginkgo' : r() < 0.5 ? 'ginkgo' : 'zelkova', x: p.x, z: p.z, s: 0.82 + r() * 0.2 });
    }
  }
  // 골목의 전봇대: 길 한쪽에 줄지어 선다
  for (const q of ROADS) if (q.kind === 'alley') {
    const n = Math.max(1, Math.round(q.len / 21)), row = [];
    for (let i = 0; i <= n; i++) {
      const s = clamp((i * q.len) / n, 11, q.len - 11), p = along(q, s, q.hw - 0.12);
      if (roadEdge(p.x, p.z, q) < 0.6 || riverLevel(p.x, p.z) < 2 || !open(p.x, p.z, 0.2)) continue;
      row.push({ x: p.x, z: p.z, yaw: Math.atan2(-p.tz, p.tx) });
    }
    if (row.length) PLAN.poles.push(row);
  }

  // 다리: 길이 하천을 건너는 구간
  for (const q of ROADS) {
    let from = null;
    for (let s = 0; s <= q.len + 1; s += 0.5) {
      const over = s <= q.len && [-1, 0, 1].some((o) => { const e = along(q, s, o * (q.hw + q.walk)); return riverLevel(e.x, e.z) < 2; });
      if (over && from === null) from = s;
      if (!over && from !== null) { PLAN.bridges.push({ road: q, a: Math.max(0, from - 0.8), b: Math.min(q.len, s + 0.8) }); from = null; }
    }
  }
  // 하천으로 내려가는 계단: [하천, 쪽, 거리의 비율, 내려가는 방향]
  for (const [i, side, k2, dir] of [[0, -1, 0.42, 1], [0, 1, 0.54, 1], [0, -1, 0.785, 1], [0, 1, 0.83, -1], [1, -1, 0.3, 1], [1, 1, 0.36, 1], [1, -1, 0.52, 1], [1, 1, 0.6, -1], [1, -1, 0.66, -1]]) PLAN.stairs.push({ river: RIVERS[i], side, s: RIVERS[i].len * k2, dir });

  // 풀밭의 나무
  const T = (kind, x, z, s = 1) => PLAN.trees.push({ kind, x, z, s });
  const P = ZONES.park;
  for (const [u, v, kind, s] of [[-15, -35, 'ginkgo', 1.15], [-5, -35.5, 'zelkova', 1.2], [6, -35, 'ginkgo', 1], [15, -33, 'maple', 1.05], [15.5, 2, 'zelkova', 1.15], [15, 12, 'ginkgo', 1], [15, 33, 'maple', 0.95], [4, 34, 'ginkgo', 1.1], [-6, 35, 'zelkova', 1], [-15, 35, 'maple', 0.9], [-15.5, 3, 'ginkgo', 0.9]]) T(kind, P.x + u, P.z + v, s);
  for (const [u, v] of [[14, 20], [-15, 8], [14, 27], [-2, 3], [10, 34]]) T('bush', P.x + u, P.z + v, 1);
  for (const b of PLAN.buildings.filter((o) => o.kind === 'apt')) for (let i = 0; i < 3; i++) { const x = b.x + (r() - 0.5) * 34, z = b.z + (r() - 0.5) * 34; if (Math.hypot(x, z) < RIM - 14 && roadEdge(x, z) > 1.5 && riverGap(x, z) > DECK && PLAN.buildings.every((o) => !overlaps({ x, z, yaw: 0, w: 4, d: 4 }, o, 0.2))) T(pick(['maple', 'zelkova', 'ginkgo', 'bush']), x, z, 0.9); }
  T('persimmon', ZONES.hanok.x - 7, ZONES.hanok.z - 5.5, 1.05);
  PLAN.benches.push([P.x - 14.5, P.z + 1.5, 0], [P.x + 3, P.z + 2, 0], [P.x + 13.5, P.z + 8, -Math.PI / 2], [P.x + 3, P.z + 33, Math.PI], [HILL.x + 6, HILL.z + 4.5, -2.4], [HILL.x - 6, HILL.z + 7, 2.6]);
  PLAN.bare.push([PARK.pitch[0], PARK.pitch[1] - 5, 10], [PARK.pitch[0], PARK.pitch[1] + 6, 10], [PARK.hall[0], PARK.hall[1], 10], [...PARK.slide, 7.5], [...PARK.pavilion, 6], [HILL.x, HILL.z, 7], [ZONES.hanok.x, ZONES.hanok.z, 14], [ZONES.yard.x, ZONES.yard.z, 17]);
}
/** 신호등: 큰길이 셋 이상 만나는 곳에서 한 길씩 차례로 초록불이 된다. */
export const SIGNALS = Object.fromEntries(Object.keys(NODES).map((n) => [n, PLAN.cross.filter((c) => c.node === n)]).filter(([, list]) => list.length > 2));
const GO = 6.5, CLEAR = 1.8;
/** 2 초록, 1 노랑, 0 빨강 */
export function signal(node, cross, t) {
  const list = SIGNALS[node];
  if (!list) return 2;
  const k = (t / (GO + CLEAR)) % list.length, i = list.indexOf(cross), u = (k - Math.floor(k)) * (GO + CLEAR);
  return Math.floor(k) !== i ? 0 : u < GO - 1.2 ? 2 : u < GO ? 1 : 0;
}
export const isWild = (x, z) => roadEdge(x, z) > 5 && riverGap(x, z) > 7 && !zoneAt(x, z, 1);
export const lotFree = (x, z, m) => { for (const b of near({ x, z })) if (overlaps({ x, z, yaw: 0, w: m * 2, d: m * 2 }, b, 0)) return false; return true; };
