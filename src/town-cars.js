import * as THREE from 'three';
import { paint, merge, paintMat, clamp, lerp, damp, rng } from './util.js';
import { ROADS, SIGNALS, PLAN, TOP, along, signal } from './town-plan.js';

// 큰길을 스스로 다니는 자동차들. 오른쪽 차로로 달리고, 신호를 지키고, 앞차와 사람 앞에서 멈춘다.
// 길 하나를 양쪽 방향의 '선'으로 나누고, 교차로 안은 선과 선을 잇는 짧은 굽은 선으로 메운다. 차는 선을 따라 거리만 늘려 간다.
const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d), cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
/** 모서리가 둥근 상자. 위쪽 폭을 줄이면(taper) 자동차 지붕이 된다. */
function soft(w, h, d, r, taper = 0) {
  const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, r - w / 2, w / 2 - r), clamp(v.y, r - h / 2, h / 2 - r), clamp(v.z, r - d / 2, d / 2 - r));
    v.sub(c).normalize();
    const k = 1 - taper * (c.y / h + 0.5);
    n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, (c.x + v.x * r) * k, c.y + v.y * r, (c.z + v.z * r) * k);
  }
  return g;
}
const wheels = (track, axle, r = 0.38) => [1, -1].flatMap((q) => [-1, 1].flatMap((s) => [paint(cyl(r, r, 0.26, 16), '#5a5262', { p: [s * track, r, q * axle], r: [0, 0, Math.PI / 2] }), paint(cyl(r * 0.55, r * 0.55, 0.29, 12), '#fff8ea', { p: [s * track, r, q * axle], r: [0, 0, Math.PI / 2] })]));
const GLASS = '#8fb9c9', GLASS2 = '#d3ebee', CREAM = '#fff8ea';
const smile = (y, z, w = 0.5) => [paint(new THREE.TorusGeometry(0.13, 0.024, 6, 12, Math.PI), '#5a5262', { p: [0, y, z], r: [0, 0, Math.PI] }), ...[-1, 1].map((s) => paint(ball(1), '#f3a48f', { p: [s * w * 0.62, y - 0.02, z - 0.03], s: [0.1, 0.06, 0.04] }))];
const plate = (z) => paint(new THREE.BoxGeometry(0.5, 0.14, 0.03), CREAM, { p: [0, 0.46, z] });

const sedan = (c, top, extra = []) => ({ half: 1.95, geo: () => [paint(soft(1.76, 0.62, 3.8, 0.26), c, { p: [0, 0.66, 0], top }), paint(soft(1.62, 0.66, 2.1, 0.22, 0.16), GLASS, { p: [0, 1.2, -0.2], top: GLASS2 }), paint(soft(1.36, 0.13, 1.62, 0.06), top, { p: [0, 1.52, -0.2] }), ...[-1, 1].map((s) => paint(soft(0.09, 0.6, 0.12, 0.04), top, { p: [s * 0.74, 1.2, -0.2] })),
  ...wheels(0.8, 1.2), ...smile(0.7, 1.89), plate(1.92), plate(-1.92), ...extra], lamps: [[0.58, 0.76, 1.82, 0.15]], tails: [[0.6, 0.78, -1.86]] });
const KINDS = [
  sedan('#f3ead9', '#ffffff'), sedan('#7fa8cf', '#b9d5ea'), sedan('#e08a7a', '#f6b8a6'), sedan('#6b7488', '#97a1b5'),
  sedan('#e79a3c', '#f9c069', [paint(soft(0.62, 0.2, 0.3, 0.08), CREAM, { p: [0, 1.68, -0.1] }), ...[-1, 1].map((s) => paint(soft(0.03, 0.12, 2.8, 0.012), CREAM, { p: [s * 0.885, 0.8, 0] }))]), // 주황 택시
  { half: 2.3, geo: () => [paint(soft(1.8, 1.3, 1.5, 0.24), '#5d83bd', { p: [0, 1.05, 1.4], top: '#8fb0de' }), paint(soft(1.62, 0.56, 0.3, 0.1), GLASS, { p: [0, 1.4, 2.05], top: GLASS2 }), ...[-1, 1].map((s) => paint(soft(0.1, 0.5, 0.8, 0.04), GLASS, { p: [s * 0.88, 1.38, 1.4], top: GLASS2 })), paint(soft(1.84, 0.2, 2.9, 0.06), '#5d83bd', { p: [0, 0.76, -0.8] }), ...[-1, 1].map((s) => paint(soft(0.1, 0.42, 2.8, 0.04), '#8fb0de', { p: [s * 0.88, 1.02, -0.8] })), paint(soft(1.8, 0.42, 0.1, 0.04), '#8fb0de', { p: [0, 1.02, -2.2] }), // 파란 짐차: 배추를 싣고 간다
    ...Array.from({ length: 14 }, (_, i) => paint(ball(1), '#8fc48a', { p: [-0.58 + (i % 3) * 0.58, 1.12 + (i > 8 ? 0.34 : 0), -1.9 + Math.floor(i / 3) * 0.55 + (i > 8 ? -1.5 : 0)], s: [0.3, 0.26, 0.3], top: '#f3f0cf' })), ...wheels(0.8, 1.4), ...smile(0.72, 2.16)], lamps: [[0.6, 0.78, 2.1, 0.14]], tails: [[0.66, 0.78, -2.26]] },
  { half: 3.7, bus: true, geo: () => [paint(soft(2.2, 2.2, 7.2, 0.3), '#4f74ad', { p: [0, 1.6, 0], top: '#87a8dc' }), paint(soft(2.24, 0.16, 7.24, 0.06), CREAM, { p: [0, 1.36, 0] }), paint(soft(1.98, 1.02, 0.3, 0.12), GLASS, { p: [0, 1.98, 3.52], top: GLASS2 }), ...[-1, 1].flatMap((s) => [-2.7, -1.62, -0.54, 0.54, 1.62, 2.7].map((z) => paint(soft(0.08, 0.76, 0.94, 0.035), GLASS, { p: [s * 1.09, 2, z], top: GLASS2 }))), paint(soft(1.7, 0.72, 0.1, 0.04), GLASS, { p: [0, 2.04, -3.58], top: GLASS2 }), paint(soft(1.9, 0.12, 5.6, 0.05), CREAM, { p: [0, 2.74, 0] }), // 파란 시내버스
    paint(soft(1.5, 0.3, 0.1, 0.04), '#40394a', { p: [0, 2.6, 3.64] }), ...[-0.42, -0.14, 0.14, 0.42].map((x) => paint(new THREE.BoxGeometry(0.16, 0.17, 0.02), '#ffd98a', { p: [x, 2.6, 3.7] })), ...wheels(1, 2.3, 0.46), ...smile(0.84, 3.6, 0.8)], lamps: [[0.82, 0.86, 3.52, 0.17]], tails: [[0.86, 0.9, -3.58]] },
  { half: 1.15, geo: () => [paint(soft(0.5, 0.44, 1.5, 0.18), '#e0705d', { p: [0, 0.62, -0.1], top: '#f39a80' }), paint(soft(0.52, 0.76, 0.18, 0.08), '#e0705d', { p: [0, 0.8, 0.66], r: [-0.2, 0, 0], top: '#f39a80' }), paint(cyl(0.035, 0.035, 0.8, 7), '#5a5262', { p: [0, 1.16, 0.52], r: [0, 0, Math.PI / 2] }), ...[1, -1].map((q) => paint(cyl(0.36, 0.36, 0.16, 16), '#5a5262', { p: [0, 0.36, q * 0.82], r: [0, 0, Math.PI / 2] })), paint(soft(0.72, 0.66, 0.6, 0.1), '#5b9aa0', { p: [0, 1.26, -0.86], top: '#8fcdc6' }), // 배달 오토바이와 기사
    paint(ball(), '#f2c14e', { p: [0, 1.22, -0.1], s: [0.32, 0.4, 0.3], top: '#fbe08a' }), paint(ball(), '#f3ead9', { p: [0, 1.76, -0.02], s: [0.33, 0.3, 0.3] }), paint(ball(), '#5570b5', { p: [0, 1.86, -0.06], s: [0.37, 0.31, 0.35], top: '#8fa7dc' }), paint(soft(0.5, 0.2, 0.14, 0.06), '#40394a', { p: [0, 1.76, 0.24] }), ...[-1, 1].map((s) => paint(ball(1), '#f2c14e', { p: [s * 0.3, 1.24, 0.22], s: [0.1, 0.1, 0.3], r: [-0.2, 0, 0] })), ...[-1, 1].map((s) => paint(ball(1), '#6b7488', { p: [s * 0.24, 0.78, 0.18], s: [0.12, 0.13, 0.3] }))], lamps: [[0, 1.06, 0.78, 0.12]], tails: [[0, 0.78, -0.9]] },
];
const FLEET = [0, 4, 1, 6, 2, 7, 3, 4, 5, 0, 1, 6, 4, 2, 7, 3, 0, 5, 1, 4, 2, 6, 3, 0]; // 다니는 차의 종류

// ── 차로 ───────────────────────────
const wide = (r) => r.kind === 'big' || r.kind === 'mid';
let net = ROADS.filter((r) => wide(r) && r.ends[0] && r.ends[1]);
for (let n = -1; n !== net.length;) { n = net.length; net = net.filter((r) => r.ends.every((e) => net.filter((o) => o.ends.includes(e)).length > 1)); } // 막다른 길은 뺀다
const line = (pts) => { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, s, len: s.at(-1) }; };
const lane = (r) => (r.kind === 'big' ? 4.75 : 2.3);
const crossOf = (r, end) => PLAN.cross.find((c) => c.road === r && c.end === end);
const EDGES = net.flatMap((r) => [0, 1].map((back) => {
  const a = r.cut[0], b = r.len - r.cut[1], n = Math.ceil((b - a) / 2), o = lane(r) * (back ? -1 : 1), pts = [];
  for (let i = 0; i <= n; i++) { const p = along(r, back ? b - ((b - a) * i) / n : a + ((b - a) * i) / n, o); pts.push([p.x, p.z]); }
  return { ...line(pts), road: r, from: r.ends[back], to: r.ends[1 - back], cross: crossOf(r, 1 - back), cars: [] };
}));
const heading = (e, s) => { const i = clamp(e.s.findIndex((v) => v > s), 1, e.pts.length - 1), [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i], l = Math.hypot(bx - ax, bz - az) || 1; return [(bx - ax) / l, (bz - az) / l]; };
/** 교차로 안의 굽은 선 */
function bend(a, b) {
  const [ax, az] = a.pts.at(-1), [bx, bz] = b.pts[0], [ux, uz] = heading(a, a.len), [vx, vz] = heading(b, 0), k = Math.hypot(bx - ax, bz - az) * 0.42, pts = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14, q = 1 - t, w = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t]; pts.push([ax * w[0] + (ax + ux * k) * w[1] + (bx - vx * k) * w[2] + bx * w[3], az * w[0] + (az + uz * k) * w[1] + (bz - vz * k) * w[2] + bz * w[3]]); }
  return { ...line(pts), turn: ux * vz - uz * vx, cars: [], to: b };
}
for (const e of EDGES) e.next = EDGES.filter((o) => o.from === e.to && o.road !== e.road).map((o) => bend(e, o));
function spot(e, s, out) {
  let i = Math.min(e.pts.length - 2, Math.floor((s / e.len) * (e.pts.length - 1)));
  while (i > 0 && e.s[i] > s) i--;
  while (i < e.pts.length - 2 && e.s[i + 1] < s) i++;
  const k = (s - e.s[i]) / (e.s[i + 1] - e.s[i] || 1);
  out.x = lerp(e.pts[i][0], e.pts[i + 1][0], k); out.z = lerp(e.pts[i][1], e.pts[i + 1][1], k);
  return out;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
const DAY = new THREE.Color('#fff3c8'), NIGHT = new THREE.Color('#ffffff');

export class Traffic {
  constructor(colliders) {
    this.group = new THREE.Group();
    const r = rng(77), room = EDGES.map((e) => ({ e, s: 6 }));
    this.cars = FLEET.map((kind, i) => {
      const half = KINDS[kind].half, c = { kind, half, v: 0, max: (KINDS[kind].bus ? 7.6 : 8.6) + r() * 1.8, yaw: 0, tilt: 0, wait: 0, x: 0, z: 0, hits: [] };
      // 길이가 남은 차로에 고르게 세운다
      const q = room.sort((a, b) => b.e.len - b.s - (a.e.len - a.s))[Math.floor(r() * 3)];
      c.on = q.e; c.s = q.s + half; q.s += half * 2 + 16 + r() * 14;
      q.e.cars.push(c); this.#choose(c);
      const n = kind === 6 ? 4 : kind === 7 ? 1 : 2;
      for (let k = 0; k < n; k++) c.hits.push({ x: 0, y: TOP, z: 0, r: kind === 7 ? 0.7 : 1.02, off: false, k: n === 1 ? 0 : lerp(-half + 1, half - 1, k / (n - 1)) });
      colliders.live.push(...c.hits);
      this.#place(c, 1);
      return c;
    });
    this.lampMat = new THREE.MeshBasicMaterial({ color: '#fff3c8' });
    this.tailMat = new THREE.MeshBasicMaterial({ color: '#d8564a' });
    this.sets = KINDS.map((K, kind) => {
      const n = this.cars.filter((c) => c.kind === kind).length;
      const set = (geo, mat, cast) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = cast; m.receiveShadow = cast; m.frustumCulled = false; this.group.add(m); return m; };
      const both = ([x, y, z, q = 0.13]) => (x ? [-1, 1] : [1]).map((s) => paint(ball(1), '#fff', { p: [s * x, y, z], s: [q, q, 0.07] }));
      return [set(merge(K.geo()), paintMat, true), set(merge(K.lamps.flatMap(both)), this.lampMat, false), set(merge(K.tails.flatMap(both)), this.tailMat, false)];
    });
    // 밤에 길을 비추는 빛
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,200,120,.75)'); gr.addColorStop(0.5, 'rgba(255,184,100,.3)'); gr.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    this.beamMat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -28 });
    this.beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.6, 8).rotateX(-Math.PI / 2).translate(0, 0.1, 3.9), this.beamMat, this.cars.length);
    this.beams.frustumCulled = false; this.beams.renderOrder = 1;
    this.group.add(this.beams);
  }
  /** 다음에 갈 길을 미리 고른다. 버스는 되도록 곧장 간다. */
  #choose(c) {
    const list = c.on.next;
    c.way = KINDS[c.kind].bus && Math.random() < 0.6 ? list.reduce((a, b) => (Math.abs(b.turn) < Math.abs(a.turn) ? b : a)) : list[Math.floor(Math.random() * list.length)];
  }
  #place(c, dt) {
    spot(c.on, c.s, c);
    const [dx, dz] = heading(c.on, c.s), to = Math.atan2(dx, dz), d = Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw));
    c.yaw += Math.abs(d) > 1.6 ? d : d * (1 - Math.exp(-9 * dt));
    for (const h of c.hits) { h.x = c.x + Math.sin(c.yaw) * h.k; h.z = c.z + Math.cos(c.yaw) * h.k; }
  }
  /** 앞으로 막힘없이 갈 수 있는 거리 */
  #gap(c, t, player) {
    let gap = 60;
    const seen = (list, base) => { for (const o of list) { if (o === c) continue; const d = base + o.s - o.half - c.s - c.half; if (base + o.s > c.s && d < gap) gap = d; } };
    seen(c.on.cars, 0);
    if (c.on.road) {
      const left = c.on.len - c.s, stop = left + 2.4 - 5 - c.half; // 정지선은 횡단보도 앞에 있다
      seen(c.way.cars, c.on.len); seen(c.way.to.cars, c.on.len + c.way.len);
      if (stop > -1.4) {
        const full = c.way.to.cars.some((o) => o.s - o.half < c.half * 2 + 2.5 && o.v < 2) || c.on.next.some((w) => w !== c.way && w.cars.length);
        if (full || (c.on.cross && SIGNALS[c.on.to] && signal(c.on.to, c.on.cross, t) < (c.v * c.v > stop * 9 ? 1 : 2))) gap = Math.min(gap, Math.max(0, stop));
      }
    } else seen(c.on.to.cars, c.on.len);
    // 사람(또는 사람이 탄 차)이 앞에 있으면 멈춘다
    const dx = player.x - c.x, dz = player.z - c.z, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), f = dx * sn + dz * cs, side = Math.abs(dx * cs - dz * sn);
    c.blocked = Math.abs(player.y - TOP) < 2 && f > 0 && f < c.half + 9 && side < 1.75;
    if (c.blocked) gap = Math.min(gap, f - c.half - 1.4);
    return gap;
  }

  update(dt, t, player, night, sound = null) {
    this.lampMat.color.lerpColors(DAY, NIGHT, night); this.beamMat.opacity = night * 0.6; this.beams.visible = night > 0.02;
    for (const c of this.cars) {
      const gap = this.#gap(c, t, player) - 1.6, curve = c.on.road ? 1 : lerp(1, 0.55, Math.min(1, Math.abs(c.on.turn) * 1.3));
      const want = gap <= 0 ? 0 : Math.min(c.max * curve, Math.sqrt(2 * 4.2 * gap));
      const was = c.v;
      c.v = want > c.v ? Math.min(want, c.v + 3.2 * dt) : Math.max(want, c.v - 11 * dt);
      if (gap <= 0) c.v = Math.max(0, c.v - 14 * dt);
      c.tilt = damp(c.tilt, clamp((was - c.v) / Math.max(dt, 1e-3) * 0.006, -0.03, 0.05), 6, dt);
      c.wait = c.blocked && c.v < 0.1 ? c.wait + dt : 0;
      if (c.wait > 4) { c.wait = -5; sound?.tone(KINDS[c.kind].bus ? 262 : 349, { dur: 0.16, vol: 0.05, type: 'triangle' }); sound?.tone(KINDS[c.kind].bus ? 330 : 440, { dur: 0.16, vol: 0.05, type: 'triangle' }); } // 빵
      c.s += c.v * dt;
      if (c.s >= c.on.len) {
        c.s -= c.on.len;
        c.on.cars.splice(c.on.cars.indexOf(c), 1);
        c.on = c.on.road ? c.way : c.on.to;
        c.on.cars.push(c);
        if (c.on.road) this.#choose(c);
      }
      this.#place(c, dt);
    }
    const n = KINDS.map(() => 0);
    this.cars.forEach((c, i) => {
      _m.compose(_p.set(c.x, TOP + Math.sin(t * 17 + i) * 0.006 * Math.min(1, c.v), c.z), _q.setFromEuler(_e.set(c.tilt, c.yaw, 0)), _s);
      const k = n[c.kind]++;
      for (const m of this.sets[c.kind]) m.setMatrixAt(k, _m);
      this.beams.setMatrixAt(i, _m.multiply(_t.makeTranslation(0, 0, c.half)));
    });
    for (const set of this.sets) for (const m of set) m.instanceMatrix.needsUpdate = true;
    this.beams.instanceMatrix.needsUpdate = true;
  }
}
const _t = new THREE.Matrix4();
