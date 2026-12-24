import * as THREE from 'three';
import { paint, merge, paintMat, clamp, lerp, damp, rng } from './util.js';
import { ROADS, ROAD } from './city-plan.js';

// 도시 길을 스스로 다니는 자동차들. 오른쪽 차로로 달리고, 신호와 순서를 지키고, 사람과 사람이 탄 차 앞에서 멈춘다.
// 길 한 토막을 양쪽 방향의 '선'으로 나누고, 교차로 안은 선과 선을 잇는 굽은 선으로 메운다. 차는 선을 따라 거리만 늘려 간다.
// 세워 둔 차가 길을 막으면 옆으로 비켜 지나가고, 내 차가 뒤에서 빵빵하거나 빠르게 다가오면 오른쪽으로 비켜 준다. 다른 사람 화면과는 맞추지 않고 각자 따로 다닌다.
const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d), cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** 모서리가 둥근 상자. 위쪽 폭을 줄이면(taper) 지붕이 된다. */
function soft(w, h, d, r, taper = 0, n0 = 4) {
  const g = new THREE.BoxGeometry(w, h, d, n0, n0, n0), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, r - w / 2, w / 2 - r), clamp(v.y, r - h / 2, h / 2 - r), clamp(v.z, r - d / 2, d / 2 - r));
    v.sub(c).normalize();
    const k = 1 - taper * (c.y / h + 0.5);
    n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, (c.x + v.x * r) * k, c.y + v.y * r, (c.z + v.z * r) * k);
  }
  return g;
}
const wheels = (track, axle, r = 0.36) => [1, -1].flatMap((q) => [-1, 1].flatMap((s) => [paint(cyl(r, r, 0.24, 12), '#5a5262', { p: [s * track, r, q * axle], r: [0, 0, Math.PI / 2] }), paint(cyl(r * 0.55, r * 0.55, 0.27, 8), '#fff8ea', { p: [s * track, r, q * axle], r: [0, 0, Math.PI / 2] })]));
const smile = (y, z, w = 0.5) => [paint(new THREE.TorusGeometry(0.12, 0.022, 5, 10, Math.PI), '#5a5262', { p: [0, y, z], r: [0, 0, Math.PI] }), ...[-1, 1].map((s) => paint(ball(0), '#f3a48f', { p: [s * w * 0.6, y - 0.02, z - 0.03], s: [0.1, 0.06, 0.04] }))];
/** 운전하는 이웃: 창 너머로 얼굴이 보인다. ear 0 곰, 1 토끼, 2 고양이 */
const driver = (fur, coat, ear, x, y, z, fine = 2) => [paint(ball(fine), fur, { p: [x, y, z], s: [0.29, 0.26, 0.26], top: '#fff8ea' }), paint(ball(1), '#fff8ea', { p: [x, y - 0.07, z + 0.17], s: [0.14, 0.1, 0.12] }), paint(ball(0), '#5a4a50', { p: [x, y - 0.03, z + 0.29], s: 0.032 }), paint(ball(1), coat, { p: [x, y - 0.42, z - 0.02], s: [0.29, 0.26, 0.24] }),
  ...[-1, 1].flatMap((s) => [paint(ball(0), '#2d2a33', { p: [x + s * 0.11, y + 0.04, z + 0.235], s: 0.032 }), ear === 1 ? paint(ball(1), fur, { p: [x + s * 0.09, y + 0.34, z - 0.02], s: [0.055, 0.2, 0.045] }) : ear === 2 ? paint(new THREE.ConeGeometry(0.1, 0.18, 4), fur, { p: [x + s * 0.16, y + 0.24, z], r: [0, 0.78, -s * 0.22] }) : paint(ball(1), fur, { p: [x + s * 0.2, y + 0.21, z], s: [0.09, 0.09, 0.055] })])];
const CREAM = '#fff8ea', INSIDE = '#6a6078';

/** 콩차: 동글동글한 작은 차 */
const bean = (c, top, who, extra = []) => ({ half: 1.75, geo: () => [paint(soft(1.72, 0.66, 3.4, 0.3), c, { p: [0, 0.66, 0], top }), paint(soft(1.4, 0.2, 1.7, 0.09, 0, 2), INSIDE, { p: [0, 0.96, -0.2] }), paint(soft(1.62, 0.32, 2.05, 0.155, 0.12), c, { p: [0, 1.78, -0.25], top }),
  ...[-1, 1].flatMap((s) => [0.62, -0.32, -1.1].map((z, i) => paint(cyl(0.05, 0.06, 0.82, 5), top, { p: [s * 0.7, 1.32, z], r: [i === 0 ? -0.28 : i === 2 ? 0.16 : 0, 0, 0] }))), ...driver(...who, 0.34, 1.4, -0.12), paint(soft(1.8, 0.14, 0.24, 0.06, 0, 2), CREAM, { p: [0, 0.44, 1.64] }), paint(soft(1.8, 0.14, 0.24, 0.06, 0, 2), CREAM, { p: [0, 0.44, -1.64] }), ...wheels(0.78, 1.06), ...smile(0.72, 1.69), ...extra] });
const KINDS = [
  bean('#8fcdb4', '#c4ebd6', ['#c9a98c', '#e0705d', 0]), bean('#efc659', '#fbe6a0', ['#f3ead9', '#5b9aa0', 1]), bean('#b7a2dc', '#dccff2', ['#a9b1bd', '#d99a45', 2]),
  bean('#f08f45', '#fbbd7c', ['#b98a6a', '#6f9a72', 0], [paint(cyl(0.035, 0.05, 0.22, 6), '#7a9a55', { p: [0, 2.0, -0.25] }), paint(ball(1), '#7fb765', { p: [0.24, 2.1, -0.25], s: [0.3, 0.05, 0.16], r: [0, 0, 0.3], top: '#b7dd8c' })]), // 귤 택시: 지붕에 잎사귀
  { half: 2, geo: () => [paint(soft(1.76, 0.5, 3.9, 0.22), '#c98f58', { p: [0, 0.6, 0], top: '#e0ae74' }), paint(soft(1.8, 1.5, 2.3, 0.4), '#e9bd80', { p: [0, 1.5, -0.8], top: '#f9e3b4' }), paint(soft(1.96, 0.56, 2.34, 0.27), '#c98f58', { p: [0, 2.22, -0.8], top: '#dba566' }), // 식빵 배달차
    paint(soft(1.4, 0.2, 1.1, 0.09, 0, 2), INSIDE, { p: [0, 0.88, 0.75] }), ...[-1, 1].map((s) => paint(cyl(0.05, 0.06, 0.95, 6), '#e0ae74', { p: [s * 0.72, 1.32, 1.22], r: [-0.22, 0, 0] })), paint(soft(1.62, 0.16, 1.2, 0.07), '#c98f58', { p: [0, 1.82, 0.72] }), ...driver('#f3ead9', '#e08aa0', 2, 0.34, 1.38, 0.62), ...[-1, 1].flatMap((s) => [paint(ball(0), '#5a5262', { p: [s * 0.905, 1.62, -0.55], s: [0.02, 0.06, 0.05] }), paint(ball(0), '#5a5262', { p: [s * 0.905, 1.62, -1.05], s: [0.02, 0.06, 0.05] }), paint(new THREE.TorusGeometry(0.11, 0.022, 5, 10, Math.PI), '#5a5262', { p: [s * 0.905, 1.5, -0.8], r: [0, Math.PI / 2, Math.PI] })]),
    paint(soft(1.84, 0.14, 0.24, 0.06, 0, 2), CREAM, { p: [0, 0.42, 1.9] }), ...wheels(0.8, 1.25), ...smile(0.66, 1.94)] },
  { half: 3.1, bus: true, geo: () => [paint(soft(2.04, 1.0, 6, 0.44), '#6f9fcf', { p: [0, 0.88, 0], top: '#8db8e0' }), paint(soft(1.8, 0.5, 5.4, 0.22), '#f3f6f4', { p: [0, 0.56, 0.16] }), paint(soft(1.6, 0.2, 4.6, 0.09, 0, 2), INSIDE, { p: [0, 1.36, 0] }), paint(soft(2.06, 0.56, 5.7, 0.27, 0.06), '#6f9fcf', { p: [0, 2.44, -0.05], top: '#a5cdee' }), // 고래 버스
    ...[-1, 1].flatMap((s) => [2.44, 1.1, -0.2, -1.5, -2.6].map((z) => paint(cyl(0.07, 0.08, 1.0, 5), '#8db8e0', { p: [s * 0.9, 1.82, z] }))), ...driver('#c9a98c', '#5d83bd', 0, 0.42, 1.82, 1.95), ...[[-0.42, 0.55, 1], [0.42, -0.75, 2], [-0.42, -1.85, 0]].flatMap(([x, z, e], i) => driver(['#f3ead9', '#a9b1bd', '#b98a6a'][i], ['#e0705d', '#6f9a72', '#8c7cc4'][i], e, x, 1.8, z, 1)),
    ...[-1, 1].flatMap((s) => [paint(ball(1), '#7fb0dc', { p: [s * 0.6, 2.5, -3.02], s: [0.62, 0.12, 0.34], r: [0.35, s * 0.5, s * 0.3], top: '#a5cdee' }), paint(ball(1), '#33303d', { p: [s * 0.98, 1.14, 2.36], s: [0.05, 0.1, 0.09] })]), paint(cyl(0.05, 0.07, 0.24, 6), '#8db8e0', { p: [0, 2.8, 0.9] }), ...[-1, 0, 1].map((s) => paint(ball(1), '#e8f7fa', { p: [s * 0.2, 3.02 - Math.abs(s) * 0.07, 0.9], s: 0.13 })), ...wheels(0.94, 1.85, 0.42), ...smile(0.86, 2.99, 0.9)] },
];
const FLEET = [0, 3, 5, 1, 4, 2, 0, 3, 1, 5, 2, 4, 3, 0, 1, 2, 5, 4]; // 다니는 차의 종류

// ── 차로 ───────────────────────────
const LANE = 2.3, TRIM = 8, HOLD = 1.55; // 길 가운데에서 차로까지, 교차로 가운데에서 선이 끝나는 곳까지, 선 끝에서 정지선(횡단보도 앞)까지
const SLIM = 0.92, REACH = 18; // 차 폭의 절반, 앞을 내다보는 거리
const SEEN = 170, SHADE = 60; // 이보다 멀면 그리지 않고, 그림자를 그리지 않는다
/** 신호등이 있는 교차로 (city.js의 신호등 자리와 같다) */
const LIT = (x, z) => (x === -70 || x === -10) && (z === -120 || z === -60 || z === 0);
const line = (pts) => { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, s, len: s.at(-1) }; };
const NODES = new Map();
const EDGES = [];
{
  const hits = (r) => [...new Set(ROADS.filter((q) => q.v !== r.v && r.at >= q.a && r.at <= q.b && q.at >= r.a && q.at <= r.b).map((q) => q.at))].sort((a, b) => a - b);
  const node = (x, z) => { const k = `${x},${z}`; if (!NODES.has(k)) NODES.set(k, { x, z, lit: LIT(x, z), ways: [], busy: [] }); return NODES.get(k); };
  for (const r of ROADS) {
    const at = hits(r).map((v) => (r.v ? node(r.at, v) : node(v, r.at)));
    for (let i = 1; i < at.length; i++) for (const [a, b] of [[at[i - 1], at[i]], [at[i], at[i - 1]]]) {
      const l = Math.hypot(b.x - a.x, b.z - a.z), fx = (b.x - a.x) / l, fz = (b.z - a.z) / l, ox = -fz * LANE, oz = fx * LANE;
      EDGES.push({ ...line([[a.x + fx * TRIM + ox, a.z + fz * TRIM + oz], [b.x - fx * TRIM + ox, b.z - fz * TRIM + oz]]), road: r, from: a, to: b, cars: [] });
    }
  }
}
/** 교차로 안의 굽은 선 */
function bend(a, b) {
  const [ax, az] = a.pts.at(-1), [bx, bz] = b.pts[0], [ux, uz] = heading(a, 0), [vx, vz] = heading(b, 0), k = Math.hypot(bx - ax, bz - az) * 0.4, pts = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14, q = 1 - t, w = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t]; pts.push([ax * w[0] + (ax + ux * k) * w[1] + (bx - vx * k) * w[2] + bx * w[3], az * w[0] + (az + uz * k) * w[1] + (bz - vz * k) * w[2] + bz * w[3]]); }
  return { ...line(pts), turn: ux * vz - uz * vx, cars: [], from: a, to: b, cross: new Set() };
}
function part(e, s) { let i = 0; while (i < e.pts.length - 2 && e.s[i + 1] < s) i++; return i; }
function heading(e, s) { const i = part(e, s), [ax, az] = e.pts[i], [bx, bz] = e.pts[i + 1], l = Math.hypot(bx - ax, bz - az) || 1; return [(bx - ax) / l, (bz - az) / l]; }
function spot(e, s, out) {
  const i = part(e, s), k = (s - e.s[i]) / (e.s[i + 1] - e.s[i] || 1);
  out.x = lerp(e.pts[i][0], e.pts[i + 1][0], k); out.z = lerp(e.pts[i][1], e.pts[i + 1][1], k);
  return out;
}
for (const e of EDGES) { e.next = EDGES.filter((o) => o.from === e.to && o.to !== e.from).map((o) => bend(e, o)); e.to.ways.push(...e.next); }
// 함께 지나가면 부딪히는 길끼리 미리 적어 둔다
for (const n of NODES.values()) for (const a of n.ways) for (const b of n.ways) if (a.from !== b.from && a.pts.some(([x, z]) => b.pts.some(([u, w]) => Math.hypot(x - u, z - w) < 2.4))) a.cross.add(b);

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _t = new THREE.Matrix4(), _o = { x: 0, z: 0 };
const DAY = new THREE.Color('#fff3c8'), NIGHT = new THREE.Color('#ffffff'), DIM = new THREE.Color('#c25548'), RED = new THREE.Color('#ff6a4a');
const NONE = { cars: null, walkers: null, blocks: null };

export class Traffic {
  constructor(colliders) {
    this.group = new THREE.Group(); this.world = NONE;
    const r = rng(77), free = [...EDGES];
    this.cars = FLEET.map((kind) => {
      const { half, bus } = KINDS[kind], c = { kind, half, bus, v: 0, max: (bus ? 6.6 : 7.4) + r() * 1.6, yaw: 0, tilt: 0, wait: 0, stuck: 0, side: 0, aside: 0, rub: 0, back: 0, late: 0, d: 0, x: 0, z: 0, slow: false, wall: false, peek: r(), hits: [], held: null };
      c.on = free.splice(Math.floor(r() * free.length), 1)[0]; c.s = 6 + r() * (c.on.len - 22);
      c.on.cars.push(c); this.#choose(c);
      const n = bus ? 4 : 2;
      for (let k = 0; k < n; k++) c.hits.push({ x: 0, y: ROAD, z: 0, r: 0.98, off: false, k: lerp(-half + 0.95, half - 0.95, k / (n - 1)) });
      colliders.live.push(...c.hits);
      this.#place(c, 1);
      return c;
    });
    const set = (geo, mat, n, cast) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = m.receiveShadow = cast; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); return m; };
    this.sets = KINDS.map((K, kind) => {
      const m = set(merge(K.geo()), paintMat, FLEET.filter((k) => k === kind).length, true);
      // 그림자는 가까이 있는 차만 그린다. 가까운 차가 앞쪽 칸에 들어 있다.
      let all = 0;
      m.onBeforeShadow = () => { all = m.count; m.count = m.userData.near; };
      m.onAfterShadow = () => { m.count = all; };
      return m;
    });
    const pair = (x, y, q) => merge([-1, 1].map((s) => paint(ball(1), '#fff', { p: [s * x, y, 0], s: [q, q, 0.07] })));
    this.lampMat = new THREE.MeshBasicMaterial({ color: '#fff3c8' });
    this.lamps = set(pair(0.58, 0.78, 0.15), this.lampMat, FLEET.length, false);
    this.tails = set(pair(0.62, 0.78, 0.12), new THREE.MeshBasicMaterial(), FLEET.length, false);
    // 밤에 길을 비추는 빛
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,200,120,.75)'); gr.addColorStop(0.5, 'rgba(255,184,100,.3)'); gr.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    this.beamMat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });
    this.beams = set(new THREE.PlaneGeometry(3.6, 8).rotateX(-Math.PI / 2).translate(0, 0.2, 3.9), this.beamMat, FLEET.length, false);
    this.beams.renderOrder = 1;
  }
  /** 피해야 할 것들: { cars: 세워 둔 차와 내 차, walkers: 함께 걷는 친구, blocks: 쌓아 둔 블록 } */
  meet(world) {
    this.world = { ...NONE, ...world };
    this.home = new Map((world.cars?.list ?? []).map((q) => [q, { x: q.x, y: q.y, z: q.z, yaw: q.yaw }]));
  }
  /** 길을 오래 막고 있는 빈 차는, 사람이 멀리 있을 때 처음 자리로 돌려보낸다 */
  #tow(c, player) {
    const { cars } = this.world, far = (a, b, d) => Math.hypot(a.x - b.x, a.z - b.z) > d;
    for (const q of cars?.list ?? []) {
      const h = this.home.get(q);
      if (q !== cars.now && !q.lent && !far(q, c, c.half + 8) && far(q, h, 3) && far(q, player, 40) && far(h, player, 12) && !cars.list.some((o) => o !== q && !far(o, h, 3))) cars.giveBack(q, h, h.yaw);
    }
  }

  /** 다음에 갈 길을 미리 고른다. 너무 멀어지면 사람이 있는 쪽으로 돌아온다. */
  #choose(c) {
    const p = this.player, list = c.on.next, far = (w) => (p ? Math.hypot(w.to.to.x - p.x, w.to.to.z - p.z) : 0);
    if (p && Math.hypot(c.x - p.x, c.z - p.z) > 105 && Math.random() < 0.75) c.way = list.reduce((a, b) => (far(b) < far(a) ? b : a));
    else c.way = c.bus && Math.random() < 0.6 ? list.reduce((a, b) => (Math.abs(b.turn) < Math.abs(a.turn) ? b : a)) : list[Math.floor(Math.random() * list.length)];
  }
  #place(c, dt) {
    spot(c.on, c.s, c);
    const [dx, dz] = heading(c.on, c.s), to = Math.atan2(dx, dz) - clamp((c.drift ?? 0) / Math.max(c.v, 2), -0.4, 0.4), d = Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw));
    c.x -= dz * c.side; c.z += dx * c.side;
    c.yaw += Math.abs(d) > 1.6 ? d : d * (1 - Math.exp(-9 * dt));
    for (const h of c.hits) { h.x = c.x + Math.sin(c.yaw) * h.k; h.z = c.z + Math.cos(c.yaw) * h.k; }
  }

  /** 길에 있는 것들을 원으로 모은다. who: 사람이나 사람이 탄 차라서 기다려야 하는지 */
  #things(player) {
    const list = [], { cars, walkers } = this.world, add = (x, z, r, who) => list.push({ x, z, r, who }), ride = (x, z, yaw, v) => {
      const sn = Math.sin(yaw), cs = Math.cos(yaw);
      for (const k of [-0.85, 0.85]) add(x + sn * k, z + cs * k, 0.95, true);
      if (Math.abs(v) > 1.5) for (const t of [0.4, 0.8]) add(x + sn * v * t, z + cs * v * t, 0.9, true); // 곧 지나갈 자리도 비워 준다
    };
    if (Math.abs(player.y - ROAD) < 2) { if (cars?.now) ride(player.x, player.z, cars.state.yaw, cars.v); else add(player.x, player.z, 0.55, true); }
    for (const f of walkers?.here ?? []) { const p = f.group.position; if (Math.abs(p.y - ROAD) < 2) { if (f.ride) ride(p.x, p.z, f.yaw ?? 0, 0); else add(p.x, p.z, 0.55, true); } }
    for (const c of cars?.list ?? []) if (c !== cars.now && !c.lent && Math.abs(c.y - ROAD) < 1) for (const h of c.hit) add(h.x, h.z, h.r, false);
    return list;
  }

  /** 앞으로 막힘없이 갈 수 있는 거리 */
  #gap(c, t, things, dt) {
    let gap = 60;
    c.blocked = false; c.jam = false;
    const seen = (list, base) => { for (const o of list) if (o !== c && base + o.s > c.s) gap = Math.min(gap, base + o.s - o.half - c.s - c.half - 1.6); };
    seen(c.on.cars, 0);
    if (c.on.road) {
      const way = c.way, node = c.on.to, left = c.on.len - c.s, stop = left - HOLD - c.half;
      for (const w of c.on.next) seen(w.cars, c.on.len); // 같은 차로에서 갈라져 나간 앞차의 꼬리도 본다
      seen(way.to.cars, c.on.len + way.len);
      if (!c.held) {
        const first = !c.on.cars.some((o) => o !== c && o.s > c.s);
        if (first && stop < Math.max(5, c.v * 1.4) && this.#clear(c, way, node, t)) { c.held = way; node.busy.push(c); }
        else if (stop > -1.5) gap = Math.min(gap, Math.max(0, stop));
      }
    } else {
      for (const w of c.on.from.next) if (w !== c.on) seen(w.cars.filter((o) => o.s < 9), 0);
      seen(c.on.to.cars, c.on.len);
    }

    // 세워 둔 차는 비켜 갈 자리를 고르고, 나머지는 그 앞에서 멈춘다
    const near = things.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < REACH + c.half);
    let aim = c.aside > 0 ? 1.5 : 0;
    if (c.on.road && near.length) {
      const [fx, fz] = heading(c.on, c.s), [ax, az] = c.on.pts[0];
      let low = Infinity, high = -Infinity;
      for (const o of near) {
        const along = (o.x - ax) * fx + (o.z - az) * fz - c.s, side = -(o.x - ax) * fz + (o.z - az) * fx;
        if (o.who || along < -c.half - o.r - 1.2 || side + o.r + SLIM < -LANE + 0.1 || side - o.r - SLIM > 1.75) continue;
        low = Math.min(low, side - o.r); high = Math.max(high, side + o.r);
      }
      if (low < Infinity) {
        const l = low - SLIM - 0.12, h = high + SLIM + 0.12;
        aim = l >= 0 || h <= 0 ? 0 : l >= -LANE + 0.05 && (-l <= h || h > 1.75) ? l : h <= 1.75 ? h : 0; // 가운데선을 크게 넘지 않는 쪽으로
      }
    }
    const want = clamp(aim - c.side, -1, 1) * Math.max(c.v * 0.32, near.length ? 0.35 : 0);
    c.drift = Math.abs(aim - c.side) < 0.02 ? 0 : want;
    c.side += c.drift * dt;

    if (near.length) for (let q = 0; q < Math.min(REACH, gap + 2); q += 1.2) {
      // 차 머리가 지나갈 자리를 따라가며 본다
      let e = c.on, s = c.s + c.half + q;
      for (let k = 0; k < 2 && s > e.len; k++) { s -= e.len; e = e.road ? c.way : e.to; }
      spot(e, Math.min(s, e.len), _o);
      const [fx, fz] = heading(e, s), side = q < 5 ? c.side : lerp(c.side, aim, Math.min(1, (q - 5) / 5)), x = _o.x - fz * side, z = _o.z + fx * side;
      const hit = near.find((o) => Math.hypot(o.x - x, o.z - z) < o.r + SLIM - (o.who ? 0 : 0.06));
      if (!hit) continue;
      gap = Math.min(gap, q - (hit.who ? 1.6 : 0.8)); c.blocked = hit.who; c.jam = !hit.who;
      break;
    }
    if (c.wall) { gap = Math.min(gap, 0); c.jam = true; }
    return gap;
  }
  /** 내 차가 바로 뒤에 붙었는가 */
  #behind(c) {
    const { cars } = this.world, p = this.player;
    if (!cars?.now || Math.abs(p.y - ROAD) > 2 || !c.on.road) return false;
    const [fx, fz] = heading(c.on, c.s), back = (c.x - p.x) * fx + (c.z - p.z) * fz, off = Math.abs((c.x - p.x) * fz - (c.z - p.z) * fx), v = cars.v * (Math.sin(cars.state.yaw) * fx + Math.cos(cars.state.yaw) * fz);
    return off < 3.5 && back > 0 && back < (cars.honk > 0 ? 26 : 9 + Math.max(0, v - c.v) * 1.6) && (cars.honk > 0 || v > c.v + 1);
  }
  /** 내 차와 코를 맞대고 서로 막고 있으면 조금 물러나 준다. 뒤가 막혀 있으면 그대로 선다 */
  #giveWay(c, things, dt) {
    const { cars } = this.world, p = this.player;
    c.rub = cars?.now && cars.touch > 0 && c.v < 0.1 && Math.hypot(c.x - p.x, c.z - p.z) < c.half + 3.4 ? c.rub + dt : 0;
    if (c.rub > 1) { c.rub = 0; c.back = 2.6; }
    if ((c.back -= dt) <= 0) return false;
    const x = c.x - Math.sin(c.yaw) * (c.half + 0.6), z = c.z - Math.cos(c.yaw) * (c.half + 0.6);
    if (c.s < (c.on.road ? c.half : 0.3) || things.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + SLIM) || this.cars.some((o) => o !== c && o.hits.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + SLIM))) { c.back = 0; return false; }
    c.v = 0; c.slow = true; c.s -= 1.7 * dt;
    this.#place(c, dt);
    return true;
  }
  /** 교차로에 들어가도 되는가: 신호, 먼저 들어간 차, 나갈 자리 */
  #clear(c, way, node, t) {
    if (node.lit) { const flat = !c.on.road.v; if (((t % 16) < 8) !== flat || 8 - (t % 8) < 1.6) return false; }
    if (node.busy.some((o) => o !== c && way.cross.has(o.held))) return false;
    return !way.to.cars.some((o) => o.s - o.half < c.half * 2 + 2.5 && o.v < 3);
  }
  #leave(c) { if (c.held) { const { busy } = c.held.from.to; busy.splice(busy.indexOf(c), 1); c.held = null; } }
  /** 오래 갇힌 차는, 보이지 않을 만큼 멀 때 다른 길로 옮긴다 */
  #move(c, player) {
    const far = EDGES.filter((e) => !e.cars.length && Math.min(...e.pts.map(([x, z]) => Math.hypot(x - player.x, z - player.z))) > 110);
    if (!far.length) return;
    this.#leave(c);
    c.on.cars.splice(c.on.cars.indexOf(c), 1);
    c.on = far[Math.floor(Math.random() * far.length)]; c.s = c.on.len * 0.4; c.v = c.side = c.stuck = 0; c.wall = false;
    c.on.cars.push(c); this.#choose(c); this.#place(c, 1);
  }

  update(dt, t, player, night, sound = this.world.cars?.sound) {
    this.player = player;
    this.lampMat.color.lerpColors(DAY, NIGHT, night); this.beamMat.opacity = night * 0.6; this.beams.visible = night > 0.02;
    const things = this.#things(player), { blocks, cars } = this.world;
    if (cars?.honk > 0) cars.honk -= dt;
    const step = dt;
    for (const c of this.cars) {
      const d = c.d = Math.hypot(c.x - player.x, c.z - player.z);
      dt = step;
      if (d > 80) { if ((c.late += dt) < 0.03) continue; dt = Math.min(c.late, 0.1); c.late = 0; } // 먼 차는 띄엄띄엄 움직여도 된다
      c.aside = this.#behind(c) ? 2.5 : c.aside - dt;
      if (this.#giveWay(c, things, dt)) continue;
      if ((c.peek -= dt) < 0) { // 쌓아 둔 블록이 길을 막았는가
        c.peek = 0.3; c.wall = false;
        const [fx, fz] = heading(c.on, c.s);
        if (blocks && c.on.road) for (let q = 0.6; q < 5; q += 0.8) if (blocks.solid(c.x + fx * (c.half + q), ROAD + 0.6, c.z + fz * (c.half + q))) c.wall = true;
      }
      const gap = this.#gap(c, t, things, dt), curve = c.on.road ? 1 : lerp(1, 0.58, Math.min(1, Math.abs(c.on.turn)));
      // 굽은 길에 들어서기 전에 미리 늦춘다
      const soon = c.on.road ? Math.sqrt((c.max * lerp(1, 0.58, Math.min(1, Math.abs(c.way.turn)))) ** 2 + 5 * (c.on.len - c.s)) : 99;
      const want = gap <= 0.05 ? 0 : Math.min(c.max * curve * (c.aside > 0 ? 0.6 : 1), soon, Math.sqrt(2 * 3.6 * gap)), was = c.v;
      c.v = want > c.v ? Math.min(want, c.v + 2.8 * dt) : Math.max(want, c.v - (gap < 0.6 ? 40 : 10) * dt);
      c.slow = want < was - 0.02 || (c.v < 0.3 && gap < 2);
      c.tilt = damp(c.tilt, clamp((was - c.v) / Math.max(dt, 1e-3) * 0.006, -0.03, 0.05), 6, dt);
      c.wait = c.blocked && c.v < 0.1 ? c.wait + dt : Math.min(c.wait, 0);
      if (c.wait > 5) { c.wait = -9; if (d < 30) for (const f of [c.bus ? 262 : 392, c.bus ? 330 : 494]) sound?.tone(f, { dur: 0.16, vol: 0.035, type: 'triangle' }); } // 살짝 빵
      c.stuck = c.v < 0.1 && !c.blocked ? c.stuck + dt : 0;
      if (c.stuck > 12 && c.jam && !c.wall) this.#tow(c, player);
      if (c.stuck > 25 && d > 90) { this.#move(c, player); continue; }
      c.s += c.v * dt;
      if (c.s >= c.on.len) {
        c.s -= c.on.len;
        c.on.cars.splice(c.on.cars.indexOf(c), 1);
        if (c.on.road) c.on = c.way; else { c.on = c.on.to; this.#choose(c); }
        c.on.cars.push(c);
      }
      if (c.held && c.on === c.held.to && c.s > c.half + 0.5) this.#leave(c); // 꼬리까지 빠져나왔다
      this.#place(c, dt);
    }
    const n = KINDS.map(() => 0);
    let all = 0;
    for (const close of [true, false]) {
      this.cars.forEach((c, i) => {
        if (c.d > SEEN || c.d < SHADE !== close) return; // 너무 먼 차는 그리지 않는다
        _m.compose(_p.set(c.x, ROAD + Math.sin(t * 17 + i) * 0.006 * Math.min(1, c.v), c.z), _q.setFromEuler(_e.set(c.tilt, c.yaw, 0)), _s);
        this.sets[c.kind].setMatrixAt(n[c.kind]++, _m);
        this.lamps.setMatrixAt(all, _t.makeTranslation(0, 0, c.half - 0.1).premultiply(_m));
        this.tails.setMatrixAt(all, _t.makeTranslation(0, 0, -c.half + 0.08).premultiply(_m)); this.tails.setColorAt(all, c.slow ? RED : DIM);
        this.beams.setMatrixAt(all++, _t.makeTranslation(0, 0, c.half).premultiply(_m));
      });
      if (close) this.sets.forEach((m, k) => { m.userData.near = n[k]; });
    }
    this.sets.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; });
    for (const m of [this.lamps, this.tails, this.beams]) { m.count = all; m.instanceMatrix.needsUpdate = true; }
    this.tails.instanceColor.needsUpdate = true;
  }
}
