import * as THREE from 'three';
import { clamp, lerp, smoothstep, noise2, fbm, rng } from './util.js';
import { Terrain, SIZE } from './terrain.js';

// 신설동 골목의 길, 하천, 땅, 건물 자리. 실제 길 모양을 게임 크기로 줄여 새로 그린 것이다.
// 북쪽은 -z, 동쪽은 +x. 길은 꺾은선으로 적고, 건물은 길을 따라 자동으로 들어선다.
// 배치를 바꾸려면 NODES, LINES, RIVERS, ZONES, FIXED만 고치면 된다.

export const G = 3, TOP = 3.07, PATH_Y = 0.5, BED = -0.32, RIM = 286;
/** hw: 차도 반폭, walk: 보도 폭 */
const KINDS = { big: { hw: 6.5, walk: 3.6 }, mid: { hw: 4.6, walk: 2.8 }, alley: { hw: 2.3, walk: 0 }, steps: { hw: 1.8, walk: 0 }, foot: { hw: 1.6, walk: 0 } };

// ── 길 ───────────────────────────
/** 큰길이 만나는 곳. 셋 이상 만나면 신호등이 선다. */
export const NODES = { O: [-20, -50], W: [-228, 38], WS: [-222, 146], S: [-16, 120], SB: [-15, 157], SS: [-14, 224], SE: [215, 152], E: [215, 28], NE: [215, -135], N: [-30, -198] };
const LINES = [
  // [이름, 종류, 꼴, 지나는 점들]  꼴: 길가에 어떤 건물이 서는가
  ['jongno', 'big', 'main', ['O', [-108, -10], [-170, 16], 'W']],
  ['wangsan', 'big', 'main', ['O', [60, -78], [140, -108], 'NE']],
  ['cheonho', 'big', 'main', ['O', [40, -14], [98, 20], [140, 28], 'E']],
  ['bomun', 'big', 'main', ['O', [-24, -120], 'N']],
  ['nangye', 'big', 'main', ['O', [-19, 40], 'S']],
  ['nangye2', 'big', 'main', ['S', 'SB']],
  ['nangye3', 'mid', 'side', ['SB', 'SS']],
  ['jibong', 'mid', 'side', ['W', 'WS']],
  ['muhak1', 'mid', 'side', ['NE', [217, -50], 'E']],
  ['muhak2', 'mid', 'side', ['E', 'SE']],
  ['cheong1', 'mid', 'side', ['WS', [-170, 128], [-110, 116], [-60, 116], 'S']],
  ['cheong2', 'mid', 'side', ['S', [40, 128], [90, 142], [150, 155], 'SE']],
  ['north', 'mid', 'side', ['N', [0, -238], [80, -255], [150, -235], [200, -190], 'NE']],
  ['south1', 'mid', 'side', [[-216, 183], [-170, 165], [-110, 153], [-60, 153], 'SB']],
  ['south2', 'mid', 'side', ['SB', [40, 165], [90, 179], [146, 194], [200, 192]]],

  // 역 남동쪽: 식당가와 풍물시장 둘레
  ['meokja', 'alley', 'food', [[62, 1], [57, 34], [55, 80], [53, 128]]],
  ['usan', 'alley', 'mixed', [[-19, 20], [20, 23], [57, 27], [104, 42], [141, 48]]],
  ['sijang', 'alley', 'mixed', [[-17, 104], [20, 105], [54, 105], [105, 108], [139, 112]]],
  ['nan30', 'alley', 'food', [[103, 22], [105, 44], [106, 108], [107, 146]]],
  ['bankW2', 'alley', 'home', [[143, 28], [141, 60], [139, 112], [135, 150]]],
  // 왕산로와 천호대로 사이 쐐기 땅
  ['ha1', 'alley', 'food', [[46, -72], [62, -34], [74, 6]]],
  ['ha2', 'alley', 'home', [[96, -91], [106, -40], [110, 23]]],
  ['ha3', 'alley', 'food', [[16, -28], [57, -45], [104, -52], [139, -62]]],
  ['ha4', 'alley', 'home', [[70, -12], [108, -18], [140, -22]]],
  ['bankW1', 'alley', 'home', [[127, -102], [137, -62], [140, -22], [143, 27]]],
  ['bankE1', 'alley', 'home', [[158, -114], [165, -60], [167, -10], [170, 28]]],
  ['school1', 'alley', 'home', [[164, -78], [216, -80]]],
  ['school2', 'alley', 'mixed', [[168, -2], [216, -4]]],
  ['bankE2', 'alley', 'home', [[171, 28], [168, 64], [165, 112], [161, 154]]],
  ['east3', 'alley', 'home', [[168, 64], [215, 66]]],
  ['foot1', 'foot', null, [[140, -22], [166, -20]]],
  ['foot2', 'foot', null, [[139, 112], [165, 112]]],
  // 난계로 서쪽
  ['west1', 'alley', 'food', [[-62, -29], [-59, 40], [-57, 116]]],
  ['west2', 'alley', 'home', [[-120, -4], [-117, 60], [-112, 116]]],
  ['west3', 'alley', 'mixed', [[-19, 46], [-59, 48], [-117, 58], [-172, 72], [-225, 86]]],
  ['west4', 'alley', 'home', [[-172, 17], [-171, 72], [-168, 128]]],
  ['west5', 'alley', 'home', [[-17, 82], [-58, 84], [-115, 90], [-169, 104]]],
  // 종로 북쪽과 언덕
  ['hill1', 'alley', 'old', [[-25, -84], [-62, -80], [-102, -66], [-150, -44], [-192, -14], [-204, 27]]],
  ['hill2', 'alley', 'mixed', [[-72, -26], [-64, -79]]],
  ['hill3', 'alley', 'old', [[-134, 1], [-150, -44]]],
  ['hill4', 'alley', 'old', [[-63, -80], [-68, -128], [-29, -148]]],
  ['stairs', 'steps', 'old', [[-108, -64], [-122, -88], [-140, -112]]],
  // 북동쪽
  ['north1', 'alley', 'mixed', [[4, -60], [34, -112], [62, -156], [67, -190]]],
  ['north2', 'alley', 'home', [[-24, -118], [34, -114], [84, -118], [121, -101]]],
  ['north3', 'alley', 'home', [[-28, -160], [30, -166], [67, -180]]],
  // 청계천 남쪽
  ['south3', 'alley', 'food', [[-160, 163], [-140, 210], [-70, 222], [-14, 224], [60, 228], [120, 222], [146, 194]]],
  ['south4', 'alley', 'mixed', [[-74, 153], [-70, 222]]],
  ['south5', 'alley', 'mixed', [[54, 168], [58, 228]]],
];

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

export const ROADS = LINES.map(([id, kind, look, pts]) => ({
  id, kind, look, ...KINDS[kind], ends: [pts[0], pts.at(-1)].map((p) => (typeof p === 'string' ? p : null)), ...curve(pts.map((p) => (typeof p === 'string' ? NODES[p] : p))),
}));
export const road = (id) => ROADS.find((r) => r.id === id);
const wide = (r) => r.kind === 'big' || r.kind === 'mid';

// ── 하천 ───────────────────────────
/** w: 물길에서 돌벽까지, bed: 물이 흐르는 반폭 */
export const RIVERS = [
  { id: 'seongbuk', name: '성북천', w: 7, bed: 3.7, ...curve([[4, -330], [18, -262], [34, -226], [84, -204], [120, -166], [142, -110], [152, -40], [156, 28], [153, 92], [148, 170]]) },
  { id: 'cheonggye', name: '청계천', w: 9, bed: 5, ...curve([[-345, 196], [-222, 165], [-165, 146], [-110, 135], [-60, 135], [-15, 138], [40, 147], [90, 160], [150, 174], [215, 172], [340, 150]]) },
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
/** 건물이 자동으로 들어서지 않는 곳. green이면 풀밭 */
export const ZONES = {
  park: { x: 24, z: 65, w: 36, d: 64, green: true },
  parkGate: { x: 47, z: 66, w: 14, d: 6 },
  market: { x: 82.5, z: 78, w: 31, d: 42 },
  marketGate: { x: 62, z: 80, w: 14, d: 6 },
  school: { x: 189, z: -41, w: 34, d: 60 },
  aptN: { x: 166, z: -168, w: 46, d: 46, green: true },
  aptS: { x: 189, z: 105, w: 34, d: 62, green: true },
  hanok: { x: -84, z: -88, w: 22, d: 18 },
  yard: { x: -45, z: 192, w: 30, d: 22 },
};
const inZone = (q, x, z, m = 0) => Math.abs(x - q.x) < q.w / 2 + m && Math.abs(z - q.z) < q.d / 2 + m;
const zoneAt = (x, z, m) => Object.values(ZONES).find((q) => inZone(q, x, z, m));

export const HILL = { x: -160, z: -128, h: 21, s: 36 };
const PADS = [[-160, -128, 9, 23.6], [-84, -89, 13, 4.1]]; // 평평하게 다듬을 곳 [x, z, 반지름, 높이]
const hillAt = (x, z) => HILL.h * Math.exp(-((x - HILL.x) ** 2 + (z - HILL.z) ** 2) / (2 * HILL.s ** 2));

const C = (h) => new THREE.Color(h);
const PAL = { a: C('#a5cf72'), b: C('#86bd66'), c: C('#d9cf7c'), sand: C('#f0dcae'), bed: C('#b9b389'), rock: C('#a69f98'), lot: C('#d9cebf'), lot2: C('#cfc4b8'), fall: C('#e3b765') };
/** 집과 가게가 들어선 땅인가 */
const built = (x, z) => { const q = zoneAt(x, z, 0); return q ? !q.green : roadEdge(x, z) < 17 && hillAt(x, z) < 6; };

const LAND = {
  height(x, z) {
    const wild = Math.max(2.6, 4.6 + fbm(x * 0.012, z * 0.012, 3, 3) * 7), flat = 1 - smoothstep(20, 44, roadEdge(x, z));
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
    rect(ZONES.market, '#e7b98c'); rect({ ...ZONES.school, w: 30, d: 30, z: ZONES.school.z + 13 }, '#e3c79a');
    for (const b of PLAN.buildings) rect(b, b.door ? '#e0705d' : { office: '#b9b7cf', apt: '#c5c9dd', eatery: '#eeb48c', house: '#c98f74', villa: '#cf8b74' }[b.kind] ?? '#c9b6a4');
    return cv;
  }
}

// ── 건물 채우기 ───────────────────────────
export const PLAN = { buildings: [], trees: [], lamps: [], poles: [], benches: [], cross: [], stops: [], stations: [], carts: [], bridges: [], stairs: [], bare: [], keep: [] };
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
function fits(b, free = false) {
  let lo = 1e9, hi = -1e9;
  for (const u of [-0.5, -0.17, 0.17, 0.5]) for (const v of [-0.5, 0, 0.5]) {
    const [x, z] = world(b, u * b.w, v * b.d);
    if (Math.hypot(x, z) > RIM - 8 || roadEdge(x, z) < 0.25 || riverGap(x, z) < DECK + 0.3 || (!free && zoneAt(x, z, 0.6))) return false;
    const h = hillAt(x, z);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  if (hi - lo > 2.6) return false;
  for (const o of near(b)) if (overlaps(b, o, 0.35)) return false;
  return true;
}
function add(b) {
  PLAN.buildings.push(b);
  const k = `${Math.floor(b.x / 20)},${Math.floor(b.z / 20)}`;
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(b);
  return b;
}

/** 들어갈 수 있는 곳: [길, 쪽, 거리, 건물, 문]. 자리가 겹치면 옆으로 조금씩 옮겨 본다. */
const FIXED = [
  ['meokja', 1, 24, { kind: 'eatery', w: 9.5, d: 9, floors: 2, wall: '#f3e2c7', color: '#c8523f', stall: 'pots' }, { id: 'town-gukbap', name: '보글보글 국밥', room: 'gukbap' }],
  ['meokja', -1, 34, { kind: 'eatery', w: 9.5, d: 9, floors: 1, wall: '#e9d3c0', color: '#a8465a', stall: 'drums' }, { id: 'town-gopchang', name: '지글지글 곱창', room: 'gopchang' }],
  ['meokja', 1, 40, { kind: 'eatery', w: 8.5, d: 8.5, floors: 2, wall: '#f6d9c4', color: '#e08a3c', stall: 'fishcake' }, { id: 'town-bunsik', name: '참새네 분식', room: 'bunsik' }],
  ['ha1', 1, 40, { kind: 'eatery', w: 9, d: 9, floors: 2, wall: '#efe0ea', color: '#4f74ad', stall: 'tables' }, { id: 'town-chicken', name: '바사삭 치킨', room: 'chicken' }],
  ['ha3', -1, 36, { kind: 'eatery', w: 9, d: 9, floors: 2, wall: '#dfe3d6', color: '#8a6a52', stall: 'plants' }, { id: 'town-dabang', name: '옥이네 다방', room: 'dabang' }],
  ['west3', 1, 62, { kind: 'eatery', w: 9.5, d: 9, floors: 1, wall: '#f3e2c7', color: '#4f8f8a', stall: 'pyeongsang' }, { id: 'town-super', name: '감나무 슈퍼', room: 'super' }],
  ['wangsan', 1, 92, { kind: 'eatery', w: 10, d: 10, floors: 3, wall: '#d9e2e6', color: '#6f7fc0', stall: 'parasol' }, { id: 'town-store', name: '밤새 편의점', room: 'store' }],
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
  // 횡단보도: 큰길이 만나는 곳마다
  for (const q of ROADS) if (wide(q)) q.ends.forEach((node, end) => {
    if (!node) return;
    const s = clearOf(q, end) + 2.2;
    q.cut ??= [0, 0]; q.cut[end] = s;
    PLAN.cross.push({ road: q, node, end, s: end ? q.len - s : s });
  });
  // 지하철 출구: [길, 쪽, 오거리에서의 거리, 번호]
  for (const [id, side, s, no] of [['jongno', 1, 34, 1], ['bomun', 1, 34, 3], ['wangsan', 1, 34, 5], ['cheonho', 1, 30, 8], ['nangye', -1, 36, 10]]) {
    const q = road(id), p = along(q, s, side * (q.hw + 2.3)), yaw = Math.atan2(-p.tx, -p.tz); // 오거리 쪽으로 내려간다
    PLAN.stations.push({ no, x: p.x, z: p.z, yaw, line: id });
    PLAN.keep.push([p.x, p.z, 5.2]);
  }
  // 버스 정류장
  for (const [id, side, s] of [['wangsan', -1, 74], ['cheonho', -1, 74], ['jongno', 1, 92], ['nangye', 1, 92], ['bomun', -1, 84]]) {
    const q = road(id), p = along(q, s, side * (q.hw + 2.5));
    PLAN.stops.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tz * side, -p.tx * side) });
    PLAN.keep.push([p.x, p.z, 3.6]);
  }

  // 길가 수레: 붕어빵과 포장마차
  for (const [kind, id, side, s, r2] of [['bungeo', 'wangsan', -1, 86, 3], ['pocha', 'cheonho', -1, 98, 4.4], ['pocha2', 'nangye', 1, 118, 4.4]]) {
    const q = road(id), p = along(q, s, side * (q.hw + 2.15));
    PLAN.carts.push({ kind, x: p.x, z: p.z, yaw: Math.atan2(-p.tz * side, p.tx * side) });
    PLAN.keep.push([p.x, p.z, r2]);
  }

  for (const [id, side, s0, b, door] of FIXED) {
    const q = road(id);
    for (const ds of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 8, -8, 10, 12, 15]) {
      const o = { ...b, ...front(q, side, s0 + ds, b.d, 0.7), road: id, door };
      if (!fits(o)) continue;
      add(o);
      const [x, z] = world(o, 1.9, o.d / 2 + 1.4);
      PLAN.keep.push([x, z, 2.6], [...world(o, -2.4, o.d / 2 + 1.2), 2.6]);
      break;
    }
  }
  // 학교, 아파트, 한옥처럼 자리를 정해 둔 건물
  add({ kind: 'school', x: 189, z: -62, yaw: 0, w: 30, d: 11, floors: 4, wall: '#f3dcc0', roof: '#5e8f9c', free: true });
  [[155, -180, 0], [177, -166, 0], [158, -152, 0]].forEach(([x, z, yaw], i) => add({ kind: 'apt', x, z, yaw, w: 19, d: 9.5, floors: 12 + (i % 3) * 2, wall: ['#f3ead9', '#ecdfd6', '#e6e8ee'][i], roof: ['#c9705d', '#5e8f9c', '#8a78a8'][i], no: 101 + i }));
  [[189, 83, Math.PI], [189, 105, 0], [189, 127, 0]].forEach(([x, z, yaw], i) => add({ kind: 'apt', x, z, yaw, w: 28, d: 9.5, floors: 14 - i * 2, wall: ['#e6e8ee', '#f3ead9', '#ecdfd6'][i], roof: ['#6f9a72', '#5e8f9c', '#d29350'][i], no: 201 + i }));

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
  for (const [x, z, kind, s] of [[10, 53, 'ginkgo', 1.15], [39, 38, 'zelkova', 1.2], [39, 56, 'ginkgo', 1], [11, 78, 'zelkova', 1.15], [39, 92, 'maple', 1.05], [30, 93, 'ginkgo', 1.1], [12, 93, 'maple', 0.95], [39, 77, 'maple', 0.9], [30, 37, 'maple', 0.85]]) T(kind, x, z, s);
  for (const [x, z] of [[22, 95], [9, 65], [40, 48], [35, 95], [10, 86]]) T('bush', x, z, 1);
  for (const q of [ZONES.aptN, ZONES.aptS]) for (let i = 0; i < 12; i++) {
    const x = q.x + (r() - 0.5) * (q.w - 4), z = q.z + (r() - 0.5) * (q.d - 4);
    if (PLAN.buildings.every((b) => !overlaps({ x, z, yaw: 0, w: 4, d: 4 }, b, 0.2)) && roadEdge(x, z) > 1.5) T(pick(['maple', 'zelkova', 'ginkgo', 'bush']), x, z, 0.9);
  }
  for (const [x, z] of [[176, -14], [176, -28], [176, -42], [203, -14], [203, -42]]) T('ginkgo', x, z, 0.95);
  T('persimmon', -91, -93.5, 1.05);
  PLAN.benches.push([16, 60, Math.PI / 2], [34, 48, -2.4], [20, 90, Math.PI], [-154, -123.5, -2.4], [-166, -121, 2.6]);
  PLAN.bare.push([25, 62, 8.5], [15.5, 40, 6], [31, 82, 7.5], [-160, -128, 7], [-84, -88, 13], [-45, 192, 17]);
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
