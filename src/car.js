import * as THREE from 'three';
import { paint, merge, paintMat, clamp, damp, lerp } from './util.js';

// 타고 다니는 자동차. 모두 이 게임을 위해 새로 디자인했다. 앞은 +z.
// 순서가 곧 친구에게 보내는 번호라서, 새 탈것은 맨 뒤에 추가한다. 앞의 넷은 도시, 뒤의 둘은 신설동 골목에 서 있다.
export const CAR_KINDS = ['통통이', '달팽이차', '당근 트럭', '구름차', '동네 스쿠터', '마을버스'];
/** 타는 사람의 발이 놓이는 자리 (자동차 기준) */
export const SEAT = [0, 0.42, -0.12];
const WHEEL = 0.38, AXLE = 1.12, TRACK = 0.86;

const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
const cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
const torus = (r, q, a = 20, arc = 6.2832) => new THREE.TorusGeometry(r, q, 8, a, arc);
const box3 = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** 모서리가 둥근 상자 */
function soft(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 6, 6, 6), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, r - w / 2, w / 2 - r), clamp(v.y, r - h / 2, h / 2 - r), clamp(v.z, r - d / 2, d / 2 - r));
    v.sub(c).normalize();
    n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
  }
  return g;
}

/** 지붕 없는 차의 공통 부분: 앞뒤 몸통, 옆면, 좌석, 창틀, 운전대 */
const shell = (c, top, trim) => [
  paint(soft(1.86, 0.5, 3.3, 0.24), c, { p: [0, 0.52, 0], top }),
  paint(soft(1.74, 0.5, 1.12, 0.24), c, { p: [0, 0.82, 1.04], top }),
  paint(soft(1.74, 0.46, 0.86, 0.22), c, { p: [0, 0.82, -1.2], top }),
  ...[-1, 1].map((s) => paint(soft(0.2, 0.42, 1.7, 0.1), c, { p: [s * 0.82, 0.84, -0.1], top })),
  paint(soft(1.3, 0.62, 0.24, 0.11), '#fff2df', { p: [0, 0.98, -0.72], r: [-0.14, 0, 0] }), paint(soft(1.3, 0.16, 0.8, 0.07), '#f3e4c8', { p: [0, 0.76, -0.4] }),
  paint(soft(1.96, 0.16, 0.3, 0.075), trim, { p: [0, 0.4, 1.64] }), paint(soft(1.96, 0.16, 0.3, 0.075), trim, { p: [0, 0.4, -1.64] }),
  paint(torus(0.23, 0.036), '#5a5262', { p: [0, 1.05, 0.42], r: [-0.5, 0, 0] }), paint(cyl(0.03, 0.03, 0.4, 6), '#5a5262', { p: [0, 0.95, 0.54], r: [1.07, 0, 0] }),
  ...[-1, 1].map((s) => paint(cyl(0.035, 0.035, 0.5, 6), trim, { p: [s * 0.68, 1.22, 0.72], r: [-0.3, 0, 0] })), paint(cyl(0.035, 0.035, 1.42, 6), trim, { p: [0, 1.46, 0.65], r: [0, 0, Math.PI / 2] }),
  ...[-1, 1].flatMap((s) => [1, -1].map((q) => paint(torus(0.46, 0.11, 14, Math.PI), top, { p: [s * 0.86, 0.42, q * AXLE], r: [0, Math.PI / 2, 0] }))),
  ...[-1, 1].map((s) => paint(ball(1), '#e0705d', { p: [s * 0.62, 0.76, -1.62], s: [0.13, 0.09, 0.05] })),
];
const face = (x, y, z) => [...[-1, 1].map((s) => paint(ball(1), '#f3a48f', { p: [s * (x + 0.2), y - 0.2, z - 0.04], s: [0.11, 0.07, 0.05] })), paint(torus(0.12, 0.02, 12, Math.PI), '#5a5262', { p: [0, y - 0.12, z + 0.03], r: [0, 0, Math.PI] })];

const BODY = [
  () => [...shell('#e0705d', '#f39a80', '#fff8ea'), ...face(0.5, 0.82, 1.6), // 통통이
    paint(soft(0.34, 0.06, 1.0, 0.028), '#fff8ea', { p: [0, 1.08, 1.02] }), paint(torus(0.34, 0.12), '#5a5262', { p: [0, 0.86, -1.72] }), paint(ball(1), '#fff8ea', { p: [0, 0.86, -1.78], s: [0.2, 0.2, 0.09] })],
  () => [...shell('#7cc2ac', '#b5e2cd', '#fff8ea'), ...face(0.5, 0.82, 1.6), // 달팽이차: 등에 진 껍데기와 더듬이
    paint(cyl(0.72, 0.72, 0.62, 26), '#b8779f', { p: [0, 1.5, -1.3], r: [0, 0, Math.PI / 2], top: '#e2a8c4' }),
    ...[-1, 1].flatMap((s) => [paint(torus(0.64, 0.13, 26), '#c98bb0', { p: [s * 0.3, 1.5, -1.3], r: [0, Math.PI / 2, 0], top: '#eebcd2' }), paint(torus(0.36, 0.12, 22), '#e2a8c4', { p: [s * 0.36, 1.45, -1.27], r: [0, Math.PI / 2, 0], top: '#f6d3e2' }), paint(ball(1), '#f6d3e2', { p: [s * 0.36, 1.43, -1.25], s: [0.12, 0.17, 0.17] }), paint(cyl(0.025, 0.035, 0.6, 6), '#7cc2ac', { p: [s * 0.42, 1.36, 1.3], r: [0.3, 0, -s * 0.25] }), paint(ball(1), '#fff8ea', { p: [s * 0.5, 1.68, 1.4], s: 0.09 })])],
  () => [...shell('#ef9a5a', '#f9c48e', '#6f9a72'), ...face(0.5, 0.82, 1.6), // 당근 트럭: 짐칸 가득 당근
    paint(soft(1.8, 0.16, 1.1, 0.07), '#c99a6b', { p: [0, 1.08, -1.35] }), ...[-1, 1].map((s) => paint(soft(0.1, 0.42, 1.1, 0.045), '#dcb384', { p: [s * 0.86, 1.28, -1.35] })), ...[-1, 1].map((s) => paint(soft(1.8, 0.42, 0.1, 0.045), '#dcb384', { p: [0, 1.28, -1.35 + s * 0.52] })),
    ...[[-0.5, 1.4, -1.5, 0.5], [0.05, 1.46, -1.25, -0.4], [0.5, 1.4, -1.5, 0.9], [-0.2, 1.55, -1.5, 2.3], [0.42, 1.52, -1.15, 1.6], [-0.55, 1.42, -1.12, 2.9]].flatMap(([x, y, z, a]) => [paint(new THREE.ConeGeometry(0.15, 0.62, 10), '#ef7d3a', { p: [x, y, z], r: [Math.PI / 2, 0, a], top: '#f5a35f' }), paint(ball(1), '#6fae6a', { p: [x + Math.sin(a) * 0.36, y + 0.06, z - Math.cos(a) * 0.02], s: [0.15, 0.13, 0.15], top: '#b5dc8c' })])],
  () => [...shell('#8fb7e0', '#c3dcf3', '#fff8ea'), ...face(0.5, 0.82, 1.6), // 구름차: 몽실몽실한 앞뒤 구름
    ...[-1, 1].flatMap((s) => [1, -1].flatMap((q) => [[0, 0.72, 0, 0.36], [0.02, 0.62, 0.36, 0.27], [0.02, 0.62, -0.36, 0.27], [-0.12, 0.9, 0.1, 0.24]].map(([x, y, z, r]) => paint(ball(), '#e6eef6', { p: [s * (0.84 + x), y + 0.06, q * AXLE + z], s: [r * 0.8, r * 0.85, r], top: '#ffffff' })))),
    ...[[-0.5, 0.3], [0, 0.38], [0.5, 0.3]].map(([x, r]) => paint(ball(), '#e6eef6', { p: [x, 1.12, -1.36], s: [r * 1.15, r, r], top: '#ffffff' }))],
  () => [ // 동네 스쿠터: 둥근 앞가리개와 웃는 배달 상자
    paint(soft(0.52, 0.16, 1.1, 0.07), '#fff8ea', { p: [0, 0.4, 0.1] }), paint(soft(0.56, 0.5, 0.92, 0.2), '#5b9aa0', { p: [0, 0.6, -0.52], top: '#8fcdc6' }), paint(soft(0.46, 0.14, 0.86, 0.065), '#8a5a4a', { p: [0, 0.86, -0.36], top: '#b07a62' }),
    paint(soft(0.6, 0.86, 0.2, 0.09), '#5b9aa0', { p: [0, 0.78, 0.62], r: [-0.22, 0, 0], top: '#8fcdc6' }), paint(soft(0.38, 0.4, 0.3, 0.14), '#fff8ea', { p: [0, 1.12, 0.6] }), paint(cyl(0.045, 0.045, 0.8, 8), '#8f93a8', { p: [0, 0.68, 0.76], r: [-0.3, 0, 0] }),
    paint(cyl(0.032, 0.032, 0.86, 8), '#5a5262', { p: [0, 1.2, 0.5], r: [0, 0, Math.PI / 2] }), ...[-1, 1].flatMap((s) => [paint(cyl(0.05, 0.05, 0.2, 10), '#8a5a4a', { p: [s * 0.4, 1.2, 0.5], r: [0, 0, Math.PI / 2] }), paint(cyl(0.012, 0.012, 0.32, 5), '#8f93a8', { p: [s * 0.32, 1.36, 0.52], r: [0, 0, -s * 0.3] }), paint(ball(1), '#fff8ea', { p: [s * 0.38, 1.54, 0.53], s: [0.12, 0.09, 0.03] })]),
    paint(torus(0.42, 0.09, 14, Math.PI), '#8fcdc6', { p: [0, 0.42, 0.86], r: [0, Math.PI / 2, 0] }), paint(soft(0.7, 0.62, 0.62, 0.1), '#e0705d', { p: [0, 1.2, -0.98], top: '#f39a80' }), paint(soft(0.74, 0.1, 0.66, 0.045), '#fff8ea', { p: [0, 1.52, -0.98] }), paint(box3(0.5, 0.06, 0.5), '#8f93a8', { p: [0, 0.87, -0.98] }),
    ...[-1, 1].map((s) => paint(ball(1), '#5a5262', { p: [s * 0.13, 1.26, -1.29], s: [0.04, 0.05, 0.02] })), paint(torus(0.09, 0.018, 12, Math.PI), '#5a5262', { p: [0, 1.17, -1.295], r: [0, 0, Math.PI] }), paint(ball(1), '#e0705d', { p: [0, 0.72, -0.98], s: [0.12, 0.07, 0.05] })],
  () => { // 마을버스: 창이 트인 작은 초록 버스
    const c = '#5fa877', top = '#93cf9f', cream = '#fff8ea';
    return [paint(soft(1.96, 0.74, 3.9, 0.26), c, { p: [0, 0.72, 0], top }), paint(soft(2, 0.14, 3.94, 0.06), cream, { p: [0, 0.98, 0] }), paint(soft(2.04, 0.22, 4.1, 0.1), c, { p: [0, 2.5, 0], top }), paint(soft(1.7, 0.1, 3.6, 0.04), cream, { p: [0, 2.62, 0] }),
      ...[-1, 1].flatMap((s) => [1.82, 0.72, -0.5, -1.82].map((z) => paint(soft(0.1, 1.5, 0.12, 0.045), z === 1.82 ? cream : top, { p: [s * 0.92, 1.74, z] }))), ...[-1, 1].map((s) => paint(soft(0.07, 0.07, 3.7, 0.03), cream, { p: [s * 0.94, 1.36, 0] })),
      paint(soft(1.3, 0.62, 0.22, 0.1), '#e8b84a', { p: [0, 1.0, -0.72], r: [-0.14, 0, 0], top: '#f5d480' }), paint(soft(1.3, 0.16, 0.8, 0.07), '#e8b84a', { p: [0, 0.98 - 0.2, -0.4] }), paint(soft(1.6, 0.5, 0.5, 0.1), '#e8b84a', { p: [0, 1.12, -1.5], top: '#f5d480' }),
      paint(torus(0.23, 0.036), '#5a5262', { p: [0, 1.2, 0.5], r: [-0.5, 0, 0] }), paint(cyl(0.03, 0.03, 0.5, 6), '#5a5262', { p: [0, 1.06, 0.66], r: [1.07, 0, 0] }), paint(soft(1.7, 0.36, 0.5, 0.12), cream, { p: [0, 1.06, 1.5] }),
      paint(soft(1.3, 0.34, 0.12, 0.05), '#40394a', { p: [0, 2.78, 1.72] }), ...[-0.34, 0, 0.34].map((x, i) => paint(box3(i === 2 ? 0.07 : 0.16, 0.18, 0.03), i === 2 ? '#ffd98a' : '#8fe0a8', { p: [x, 2.78, 1.79] })),
      ...face(0.52, 0.72, 1.93), paint(soft(2.06, 0.18, 0.3, 0.08), cream, { p: [0, 0.4, 1.88] }), paint(soft(2.06, 0.18, 0.3, 0.08), cream, { p: [0, 0.4, -1.88] }), ...[-1, 1].map((s) => paint(ball(1), '#e0705d', { p: [s * 0.66, 0.78, -1.93], s: [0.13, 0.1, 0.05] })),
      ...[-1, 1].flatMap((s) => [1, -1].map((q) => paint(torus(0.46, 0.09, 14, Math.PI), top, { p: [s * 0.94, 0.42, q * 1.18], r: [0, Math.PI / 2, 0] }))), ...[-1, 1].map((s) => paint(soft(0.08, 0.3, 0.16, 0.04), '#5a5262', { p: [s * 1.12, 1.9, 1.86] }))];
  },
];
/** 바퀴와 전조등 자리가 다른 탈것. 적지 않은 것은 처음 값을 쓴다. */
const FORM = { 4: { track: [0], axle: 0.86, wide: 0.55, lamps: [[0, 1.12, 0.78, 0.12]] }, 5: { axle: 1.18, track: [-0.9, 0.9], lamps: [[-0.62, 0.8, 1.9, 0.16], [0.62, 0.8, 1.9, 0.16]] } };
const lampMat = new THREE.MeshBasicMaterial({ color: '#fff3c8' });
const cache = {};
const once = (key, make) => (cache[key] ??= make());

/**
 * 자동차 한 대의 모양. userData: { wheels: 굴릴 바퀴들, steer: 방향을 트는 앞바퀴 축, seat }
 * 바퀴 굴리기: wheels[i].rotation.x += 속도 * dt / 0.38, 조향: steer[i].rotation.y = 각도
 */
export function carMesh(kind = 0) {
  kind = Number.isInteger(kind) && BODY[kind] ? kind : 0;
  const g = new THREE.Group(), body = new THREE.Mesh(once(`b${kind}`, () => merge(BODY[kind]())), paintMat);
  const { track = [-TRACK, TRACK], axle = AXLE, wide = 1, lamps: at = [-1, 1].map((q) => [q * 0.52, 0.84, 1.58, 0.17]) } = FORM[kind] ?? {};
  const lamps = new THREE.Mesh(once(`lamp${kind}`, () => merge(at.map(([x, y, z, r]) => paint(ball(2), '#fff', { p: [x, y, z], s: [r, r, r * 0.6] })))), lampMat);
  body.castShadow = body.receiveShadow = true;
  g.add(body, lamps);
  const wheel = once('wheel', () => merge([paint(cyl(WHEEL, WHEEL, 0.26, 20), '#5a5262', { r: [0, 0, Math.PI / 2] }), paint(cyl(0.23, 0.23, 0.29, 14), '#fff8ea', { r: [0, 0, Math.PI / 2] }), ...[0, 1, 2, 3, 4].map((i) => paint(ball(1), '#e2b04e', { p: [0, Math.cos(i * 1.257) * 0.14, Math.sin(i * 1.257) * 0.14], s: [0.16, 0.035, 0.035] }))]));
  const wheels = [], steer = [];
  for (const q of [1, -1]) for (const x of track) {
    const hub = new THREE.Group(), m = new THREE.Mesh(wheel, paintMat);
    hub.position.set(x, WHEEL, q * axle); m.scale.x = wide; m.castShadow = true;
    hub.add(m); g.add(hub); wheels.push(m);
    if (q > 0) steer.push(hub);
  }
  g.userData = { wheels, steer, seat: SEAT, body };
  return g;
}

/** 서 있는 자동차들과 운전. 타는 동안 state.pos와 state.yaw가 곧 자동차의 위치와 방향이다. */
export class Cars {
  constructor({ spots, terrain, props, colliders, state, input, cam, sound, hero }) {
    Object.assign(this, { T: terrain, props, col: colliders, state, input, cam, sound, hero });
    this.group = new THREE.Group();
    this.now = null; this.v = 0; this.steer = 0; this.pitch = 0; this.roll = 0; this.stopping = false; this.shake = 0;
    this.list = spots.map(([kind, x, z, yaw]) => {
      const mesh = carMesh(kind), car = { kind, name: CAR_KINDS[kind], mesh, x, z, yaw, y: 0, hit: [{ r: 0.95 }, { r: 0.95 }] };
      mesh.rotation.order = 'YXZ';
      colliders.live.push(...car.hit);
      this.group.add(mesh);
      car.y = this.floor(x, z, 99);
      this.#park(car);
      return car;
    });
    // 전조등이 길에 비친 빛
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,196,110,.9)'); gr.addColorStop(0.5, 'rgba(255,180,90,.35)'); gr.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    const beam = new THREE.PlaneGeometry(3.4, 8.5).rotateX(-Math.PI / 2);
    this.beamMat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });
    this.beams = [-1, 1].map((s) => { const m = new THREE.Mesh(beam, this.beamMat); m.position.set(s * 0.75, 0.22, 5.4); m.renderOrder = 1; return m; });
  }

  floor(x, z, y) { return Math.max(this.T.heightAt(x, z), this.props.floorAt(x, z, y)); }
  #park(car) {
    car.mesh.position.set(car.x, car.y, car.z);
    car.mesh.rotation.set(car.pitch ?? 0, car.yaw, car.roll ?? 0);
    car.hit.forEach((h, i) => { const k = i ? -0.85 : 0.85; h.x = car.x + Math.sin(car.yaw) * k; h.z = car.z + Math.cos(car.yaw) * k; h.y = car.y; h.off = false; });
  }
  /** 차에 탄 채 저장했다가 다시 시작하면 차와 겹쳐 서게 된다. 옆으로 비켜 세운다. */
  stepAside(p) {
    const car = this.list.find((c) => Math.abs(c.y - p.y) < 2 && c.hit.some((h) => !h.off && Math.hypot(h.x - p.x, h.z - p.z) < h.r + 0.3));
    if (!car) return;
    this.now = car; // #free가 이 차는 빼고 막힌 곳을 살피도록
    const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw), spot = [[1.75, 0], [-1.75, 0], [1.75, -0.8], [-1.75, -0.8], [0, -2.7], [0, 2.7]].map(([a, b]) => [car.x + cs * a + sn * b, car.z - sn * a + cs * b]).find(([x, z]) => this.#free(x, z));
    this.now = null;
    if (spot) { p.x = spot[0]; p.z = spot[1]; }
  }
  near() {
    const p = this.state.pos;
    let best = null, bd = 2.9;
    for (const c of this.list) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (!c.lent && d < bd && Math.abs(c.y - p.y) < 1.5) { best = c; bd = d; } }
    return best;
  }
  /** 안내 글. 할 일이 없으면 null */
  ask() {
    if (this.now) return this.stopping ? '세우는 중…' : '내리기';
    const s = this.state, c = !s.swim && s.grounded && s.observing <= 0 && this.near();
    return c ? `${c.name} 타기` : null;
  }
  /** E를 눌렀을 때. 자동차 일로 처리했으면 true */
  use() {
    if (this.now) { this.stopping = true; if (Math.abs(this.v) < 2.5) this.leave(); return true; }
    if (!this.ask()) return false;
    this.#board(this.near());
    return true;
  }

  #board(car) {
    const s = this.state;
    this.now = car; this.v = this.steer = 0; this.stopping = false; this.pitch = car.pitch ?? 0; this.roll = car.roll ?? 0;
    car.hit.forEach((h) => { h.off = true; });
    s.pos.set(car.x, car.y, car.z); s.pos.yV = 0; s.vel.set(0, 0, 0);
    Object.assign(s, { ride: car.kind + 1, yaw: car.yaw, yawV: 0, lift: 0, grounded: true, swim: false, glide: false, sit: false, speed: 0, buffer: 0 });
    this.wasWant = this.cam.want; this.cam.want = Math.max(this.cam.want, 9.5);
    car.mesh.add(...this.beams);
    this.sound.jump();
    this.#jumpLabel('빵빵');
    this.#engine(true);
  }

  /** 벽, 물, 다른 차를 피해 설 수 있는 자리인가 */
  #free(x, z, r = 0.42) {
    const s = this.state.pos, y = s.y, f = this.floor(x, z, y + 0.3);
    if (f < 0.1 || Math.abs(f - y) > 1.1) return false;
    const q = _q.set(x, f, z);
    this.col.resolve(q, r);
    if (Math.hypot(q.x - x, q.z - z) > 0.02) return false;
    // 차와 그 자리 사이를 벽이나 담장이 가로막고 있으면 안 된다
    for (let k = 1; k < 6; k++) {
      const a = lerp(s.x, x, k / 6), b = lerp(s.z, z, k / 6), p = _q.set(a, y, b);
      this.now.hit.forEach((h) => { h.off = true; });
      this.col.resolve(p, 0.05);
      this.now.hit.forEach((h) => { h.off = false; });
      if (Math.hypot(p.x - a, p.z - b) > 0.01) return false;
    }
    return true;
  }
  /** 내린다. 옆자리부터 차례로 안전한 곳을 찾고, 정말 없으면 내리지 않는다(force면 차만 두고 떠난다). */
  leave(force = false) {
    const car = this.now, s = this.state;
    if (!car) return false;
    Object.assign(car, { x: s.pos.x, y: s.pos.y, z: s.pos.z, yaw: s.yaw, pitch: this.pitch, roll: this.roll });
    this.#park(car);
    const f = [Math.sin(s.yaw), Math.cos(s.yaw)], tries = [[1.75, 0], [-1.75, 0], [1.75, -0.8], [-1.75, -0.8], [0, -2.7], [0, 2.7]];
    for (let r = 2.8; r < 7; r += 0.8) for (let i = 0; i < 12; i++) tries.push([Math.cos(i * 0.5236) * r, Math.sin(i * 0.5236) * r]);
    const spot = tries.map(([a, b]) => [s.pos.x + f[1] * a + f[0] * b, s.pos.z - f[0] * a + f[1] * b]).find(([x, z]) => this.#free(x, z));
    if (!spot && !force) { car.hit.forEach((h) => { h.off = true; }); this.stopping = false; return false; }
    this.now = null; this.v = 0; this.stopping = false;
    if (spot) { s.pos.x = spot[0]; s.pos.z = spot[1]; s.pos.y = this.floor(spot[0], spot[1], s.pos.y + 0.3); }
    s.vel.set(0, 0, 0);
    Object.assign(s, { ride: 0, speed: 0, yawV: 0, lift: 0, grounded: true });
    this.hero.root.rotation.set(0, s.yaw, 0);
    this.cam.want = this.wasWant;
    this.group.remove(...this.beams); car.mesh.remove(...this.beams);
    this.#engine(false);
    this.#jumpLabel('점프');
    this.sound.land();
    return true;
  }

  /** 친구가 탄 차는 서 있던 자리에서 치우고, 내린 자리에 다시 세운다. */
  lend(kind, p) {
    let best = null, bd = 1e9;
    for (const c of this.list) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (c.kind === kind && c !== this.now && !c.lent && d < bd) { best = c; bd = d; } }
    if (!best) return null;
    best.lent = true; best.mesh.visible = false;
    best.hit.forEach((h) => { h.off = true; });
    return best;
  }
  giveBack(car, p, yaw) {
    Object.assign(car, { x: p.x, y: this.floor(p.x, p.z, p.y + 0.4), z: p.z, yaw, pitch: 0, roll: 0, lent: false });
    car.mesh.visible = true;
    this.#park(car);
  }

  /** 고정 간격으로 부르는 운전. 걷기의 move() 대신 쓴다. */
  drive(dt) {
    const s = this.state, p = s.pos, ax = this.input.axis(), touch = Math.hypot(this.input.stick.x, this.input.stick.y) > 0.1;
    s.sit = false;
    if (this.input.hit('Space')) this.#horn();
    // 조이스틱은 옆으로 밀어도 천천히 나아가며 돈다
    let go = touch && ax.y > -0.35 ? Math.max(ax.y, Math.abs(ax.x) * 0.55) : ax.y;
    if (this.stopping) go = 0;
    const top = this.input.run ? 14.5 : 9.5;
    if (go > 0.05) this.v = this.v < 0 ? this.v + 18 * dt : this.v < top * go ? Math.min(this.v + (this.input.run ? 8.5 : 6.5) * dt, top * go) : damp(this.v, top * go, 1.8, dt);
    else if (go < -0.05) this.v = this.v > 0 ? this.v - 17 * dt : Math.max(this.v - 5 * dt, 4.6 * go);
    else { this.v = damp(this.v, 0, this.stopping ? 5 : 1.1, dt); if (Math.abs(this.v) < 0.12) this.v = 0; }
    this.steer = damp(this.steer, ax.x, Math.abs(ax.x) > 0.1 ? 6 : 9, dt);
    const fast = Math.abs(this.v), oldX = p.x, oldZ = p.z, oldYaw = s.yaw;
    s.yaw -= this.steer * Math.sign(this.v) * clamp(fast / 3.5, 0, 1) * lerp(1.95, 1.15, clamp(fast / 14, 0, 1)) * dt;
    let fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    p.x += fx * this.v * dt; p.z += fz * this.v * dt;

    // 앞뒤 두 개의 원으로 부딪힘을 본다. 비스듬히 닿으면 밀려나며 미끄러지고 차 머리가 벽을 따라 돈다.
    for (const k of [0.8, -0.8]) {
      const a = p.x + fx * k, b = p.z + fz * k, q = _q.set(a, p.y, b);
      this.col.resolve(q, 0.98);
      const dx = q.x - a, dz = q.z - b, d = Math.hypot(dx, dz);
      if (d < 1e-5) continue;
      p.x += dx; p.z += dz;
      s.yaw += clamp((fz * dx - fx * dz) * Math.sign(k) * 0.5, -0.03, 0.03);
      const into = ((fx * dx + fz * dz) / d) * Math.sign(this.v);
      if (into < 0) { const lost = into * into; if (lost * fast > 3) { this.sound.puff(180, 0.18, 0.25); this.shake = 1; } this.v *= 1 - lost; }
    }
    const edge = Math.hypot(p.x, p.z);
    if (edge > 306) { p.x *= 306 / edge; p.z *= 306 / edge; this.v *= 0.9; }

    // 네 바퀴 밑의 바닥으로 높이와 기울기를 정한다. 물가와 낭떠러지는 넘지 못한다.
    fx = Math.sin(s.yaw); fz = Math.cos(s.yaw);
    const at = (a, b) => this.floor(p.x + fz * a + fx * b, p.z - fx * a + fz * b, p.y + 0.4);
    const w = [at(TRACK, AXLE), at(-TRACK, AXLE), at(TRACK, -AXLE), at(-TRACK, -AXLE)], low = Math.min(...w), high = Math.max(...w);
    if (low < 0.55 || high - low > 1.9) { p.x = oldX; p.z = oldZ; s.yaw = oldYaw; this.v *= -0.2; }
    else {
      p.y = damp(p.y, (w[0] + w[1] + w[2] + w[3]) / 4, 16, dt);
      this.pitch = damp(this.pitch, Math.atan2(w[2] + w[3] - w[0] - w[1], 4 * AXLE), 12, dt);
      this.roll = damp(this.roll, Math.atan2(w[0] + w[2] - w[1] - w[3], 4 * TRACK), 12, dt);
    }
    s.speed = Math.min(Math.abs(this.v), 15);
    s.vel.set(fx * this.v, 0, fz * this.v);
    s.grounded = true;
    if (this.stopping && Math.abs(this.v) < 1.2) this.leave();
  }

  /** 화면에 그릴 자리. 타고 있으면 주인공도 자리에 앉힌다. */
  update(dt, night) {
    this.beamMat.opacity = night * 0.75;
    const car = this.now, s = this.state;
    if (!car) return;
    const { wheels, steer, body } = car.mesh.userData;
    car.mesh.position.copy(s.view);
    this.shake = damp(this.shake, 0, 7, dt);
    const hum = s.speed > 0.3 ? Math.sin(performance.now() * 0.03) * 0.006 : Math.sin(performance.now() * 0.045) * 0.004;
    car.mesh.rotation.set(this.pitch, s.viewYaw, this.roll);
    body.position.y = hum - this.shake * 0.05;
    body.rotation.z = this.steer * clamp(this.v / 14, -1, 1) * 0.05;
    for (const m of wheels) m.rotation.x += (this.v * dt) / WHEEL;
    for (const h of steer) h.rotation.y = -this.steer * 0.45;
    car.mesh.updateMatrixWorld();
    this.hero.root.position.set(...SEAT).applyMatrix4(car.mesh.matrixWorld);
    this.hero.root.quaternion.copy(car.mesh.quaternion);
    if (this.eng) { const c = this.sound.ctx, v = s.speed; this.eng.o.frequency.setTargetAtTime(46 + v * 6.5, c.currentTime, 0.08); this.eng.g.gain.setTargetAtTime(s.paused ? 0 : 0.035 + v * 0.0035, c.currentTime, 0.1); }
  }

  #engine(on) {
    const c = this.sound.ctx;
    if (this.eng) { const { o, g } = this.eng; g.gain.setTargetAtTime(0, c.currentTime, 0.08); o.stop(c.currentTime + 0.5); this.eng = null; }
    if (!on || !c) return;
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = 46; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0;
    o.connect(f).connect(g).connect(this.sound.out); o.start();
    this.eng = { o, g };
  }
  /** 휴대폰의 점프 버튼은 타는 동안 경적이 된다 */
  #jumpLabel(label) { document.getElementById('btn-jump').textContent = label; }
  #horn() {
    const base = [392, 330, 294, 440, 494, 262][this.now.kind];
    for (const [f, at] of [[base, 0], [base * 1.26, 0], [base, 0.17], [base * 1.26, 0.17]]) this.sound.tone(f, { at, dur: 0.15, vol: 0.07, type: 'triangle' });
  }
}
const _q = new THREE.Vector3();
