import * as THREE from 'three';
import { paint, merge, paintMat, clamp, damp, lerp } from './util.js';
import { climbIn, roll, nudge, pose, chase, brakeLamp, engineOn, engineRun, engineOff } from './drive.js';
import { DriveGuide } from './drive-guide.js';

// 타고 다니는 자동차. 모두 이 게임을 위해 새로 디자인했다. 앞은 +z.
// 순서가 곧 친구에게 보내는 번호라서, 새 탈것은 맨 뒤에 추가한다. 어떤 것이 어디에 서 있는지는 배경의 자료(CAR_SPOTS)가 정한다.
export const CAR_KINDS = ['통통이', '달팽이차', '당근 트럭', '구름차', '동네 스쿠터', '마을버스', '자전거', '둘이 타는 자전거'];
/** 타는 사람의 발이 놓이는 자리 (자동차 기준) */
export const SEAT = [0, 0.42, -0.12];
export const seatOf = (kind) => FORM[kind]?.seat ?? SEAT;
/** 함께 타는 친구들의 자리. 종류마다 앉는 곳이 다르다: 뒤 트렁크, 달팽이 껍데기 위, 당근 더미, 구름, 배달 상자, 버스 안과 지붕, 짐받이 */
export const GUESTS = [
  [[-0.42, 0.63, -1.2], [0.42, 0.63, -1.2]], [[0, 1.8, -1.3], [0, 0.62, 1.02]], [[-0.42, 1.12, -1.35], [0.42, 1.12, -1.35]], [[-0.45, 0.98, -1.3], [0.45, 0.98, -1.3]], [[0, 1.15, -0.98]],
  [[-0.45, 0.68, -1.45], [0.45, 0.68, -1.45], [-0.45, 2.25, 0.5], [0.45, 2.25, 0.5], [-0.45, 2.25, -0.7], [0.45, 2.25, -0.7], [0, 2.25, 1.5]], [[0, 0.6, -0.98]], [[0, 0.52, -0.82]],
];
export const isBike = (kind) => kind === 6 || kind === 7;
/** 페달을 밟는 다리와 손잡이를 잡은 팔 */
export function pedal(hero, turn) {
  hero.legs.forEach((l, i) => { l.rotation.x = -0.95 + Math.sin(turn + i * Math.PI) * 0.5; });
  for (const a of hero.arms) { a.rotation.x = -1.2; a.rotation.z = 0; }
}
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

/** 자전거의 관 하나: (y, z)에서 (y, z)까지 */
const tube = (y1, z1, y2, z2, r, c, x = 0) => paint(cyl(r, r, Math.hypot(y2 - y1, z2 - z1), 8), c, { p: [x, (y1 + y2) / 2, (z1 + z2) / 2], r: [Math.atan2(z2 - z1, y2 - y1), 0, 0] });
/** 두 자전거의 공통 부분: 앞 포크, 손잡이, 종, 바구니, 흙받기 */
const bike = (c, top, a) => [
  ...[-1, 1].map((q) => tube(0.38, a, 0.86, a - 0.24, 0.022, c, q * 0.07)), tube(0.8, a - 0.24, 1.18, a - 0.38, 0.032, '#8f93a8'), paint(cyl(0.026, 0.026, 0.72, 8), '#8f93a8', { p: [0, 1.18, a - 0.38], r: [0, 0, Math.PI / 2] }),
  ...[-1, 1].map((q) => paint(cyl(0.045, 0.045, 0.18, 10), '#8a5a4a', { p: [q * 0.36, 1.18, a - 0.38], r: [0, 0, Math.PI / 2] })), paint(ball(1), '#e2b04e', { p: [0.2, 1.24, a - 0.38], s: [0.05, 0.04, 0.05], top: '#ffe08a' }),
  paint(soft(0.5, 0.3, 0.34, 0.06), '#c99a6b', { p: [0, 1.0, a + 0.08], top: '#e6c791' }), paint(box3(0.4, 0.02, 0.25), '#8a6a4a', { p: [0, 1.152, a + 0.08] }), ...[-0.06, 0.06].map((y) => paint(box3(0.52, 0.02, 0.36), '#a87f4e', { p: [0, 1.0 + y, a + 0.08] })),
  ...[a, -a].map((z) => paint(torus(0.43, 0.035, 14, Math.PI * 0.8), top, { p: [0, 0.4, z], r: [0, Math.PI / 2, 0.3] })), paint(cyl(0.11, 0.11, 0.03, 16), '#8f93a8', { p: [0.07, 0.32, a > 1 ? 0.18 : -0.05], r: [0, 0, Math.PI / 2] }),
];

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
  () => [...bike('#f2b63c', '#ffd982', 0.78), // 자전거: 앞 바구니와 짐받이
    paint(soft(0.34, 0.09, 0.36, 0.04), '#8a5a4a', { p: [0, 0.9, -0.2], top: '#b07a62' }), tube(0.32, -0.05, 0.86, -0.2, 0.032, '#f2b63c'), tube(0.32, -0.05, 0.86, 0.5, 0.036, '#f2b63c'), tube(0.78, -0.2, 0.82, 0.5, 0.032, '#f2b63c'), tube(0.32, -0.05, 0.38, -0.78, 0.026, '#f2b63c'), tube(0.78, -0.2, 0.38, -0.78, 0.024, '#f2b63c'),
    paint(soft(0.4, 0.05, 0.62, 0.022), '#c99a6b', { p: [0, 0.94, -0.95], top: '#dcb384' }), ...[-1, 1].map((q) => tube(0.38, -0.78, 0.92, -1.1, 0.014, '#8f93a8', q * 0.16)), paint(ball(1), '#e0705d', { p: [0, 0.8, -1.24], s: [0.07, 0.05, 0.03] })],
  () => [...bike('#5b8fc9', '#9cc3ec', 1.12), // 둘이 타는 자전거: 안장 둘, 손잡이 둘
    ...[0.12, -0.92].map((z) => paint(soft(0.34, 0.09, 0.36, 0.04), '#8a5a4a', { p: [0, 0.9, z], top: '#b07a62' })), ...[[0.18, 0.12], [-0.78, -0.92]].map(([a, b]) => tube(0.32, a, 0.86, b, 0.032, '#5b8fc9')),
    tube(0.32, 0.18, 0.86, 0.84, 0.036, '#5b8fc9'), tube(0.78, 0.12, 0.82, 0.84, 0.032, '#5b8fc9'), tube(0.32, 0.18, 0.32, -0.78, 0.034, '#5b8fc9'), tube(0.78, 0.12, 0.7, -0.88, 0.032, '#5b8fc9'), tube(0.32, 0.18, 0.7, -0.88, 0.026, '#9cc3ec'), tube(0.32, -0.78, 0.38, -1.12, 0.026, '#5b8fc9'), tube(0.7, -0.92, 0.38, -1.12, 0.024, '#5b8fc9'),
    tube(0.86, 0.06, 1.16, -0.32, 0.022, '#8f93a8'), paint(cyl(0.024, 0.024, 0.6, 8), '#8f93a8', { p: [0, 1.16, -0.34], r: [0, 0, Math.PI / 2] }), ...[-1, 1].map((q) => paint(cyl(0.04, 0.04, 0.16, 10), '#8a5a4a', { p: [q * 0.3, 1.16, -0.34], r: [0, 0, Math.PI / 2] })), paint(ball(1), '#e0705d', { p: [0, 0.8, -1.36], s: [0.07, 0.05, 0.03] })],
];
/** 바퀴와 전조등 자리가 다른 탈것. 적지 않은 것은 처음 값을 쓴다. */
const FORM = { 4: { track: [0], axle: 0.86, wide: 0.55, lamps: [[0, 1.12, 0.78, 0.12]] }, 6: { track: [0], axle: 0.78, seat: [0, 0.48, -0.16], spokes: true, lamps: [[0, 0.84, 1.06, 0.07]] }, 7: { track: [0], axle: 1.12, seat: [0, 0.48, 0.14], spokes: true, lamps: [[0, 0.84, 1.4, 0.07]] }, 5: { axle: 1.18, track: [-0.9, 0.9], lamps: [[-0.62, 0.8, 1.9, 0.16], [0.62, 0.8, 1.9, 0.16]] } };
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
  const { track = [-TRACK, TRACK], axle = AXLE, wide = 1, spokes = false, lamps: at = [-1, 1].map((q) => [q * 0.52, 0.84, 1.58, 0.17]) } = FORM[kind] ?? {};
  const lamps = new THREE.Mesh(once(`lamp${kind}`, () => merge(at.map(([x, y, z, r]) => paint(ball(2), '#fff', { p: [x, y, z], s: [r, r, r * 0.6] })))), lampMat);
  body.castShadow = body.receiveShadow = true;
  g.add(body, lamps);
  const wheel = spokes ? once('spokes', () => merge([paint(torus(0.35, 0.035, 26), '#5a5262', { r: [0, Math.PI / 2, 0] }), paint(torus(0.31, 0.014, 24), '#d9dde4', { r: [0, Math.PI / 2, 0] }), paint(cyl(0.05, 0.05, 0.12, 10), '#8f93a8', { r: [0, 0, Math.PI / 2] }), ...[0, 1, 2, 3, 4].map((i) => paint(cyl(0.007, 0.007, 0.62, 4), '#d9dde4', { r: [i * 0.628, 0, 0] }))])) : once('wheel', () => merge([paint(cyl(WHEEL, WHEEL, 0.26, 20), '#5a5262', { r: [0, 0, Math.PI / 2] }), paint(cyl(0.23, 0.23, 0.29, 14), '#fff8ea', { r: [0, 0, Math.PI / 2] }), ...[0, 1, 2, 3, 4].map((i) => paint(ball(1), '#e2b04e', { p: [0, Math.cos(i * 1.257) * 0.14, Math.sin(i * 1.257) * 0.14], s: [0.16, 0.035, 0.035] }))]));
  const wheels = [], steer = [];
  for (const q of [1, -1]) for (const x of track) {
    const hub = new THREE.Group(), m = new THREE.Mesh(wheel, paintMat);
    hub.position.set(x, WHEEL, q * axle); m.scale.x = wide; m.castShadow = true;
    hub.add(m); g.add(hub); wheels.push(m);
    if (q > 0) steer.push(hub);
  }
  g.userData = { wheels, steer, seat: seatOf(kind), body };
  return g;
}

/** 서 있는 자동차들과 운전. 타는 동안 state.pos와 state.yaw가 곧 자동차의 위치와 방향이다. */
export class Cars {
  constructor({ spots, terrain, props, colliders, state, input, cam, sound, hero, toast }) {
    Object.assign(this, { T: terrain, props, col: colliders, state, input, cam, sound, hero });
    this.group = new THREE.Group();
    this.walkers = null; this.host = null; this.onGuest = () => {}; // host: 지금 얻어 탄 차의 주인(함께 걷는 친구)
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
    this.beams.push(this.stopLamp = brakeLamp());
    this.guide = new DriveGuide(this, toast);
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
  /** 친구가 몰고 있고 빈자리가 남은 탈것 */
  #hostNear() {
    const p = this.state.pos;
    let best = null, bd = 3.6;
    for (const f of this.walkers?.here ?? []) {
      if (!f.car || this.walkers.crew(f.n).length >= GUESTS[f.ride - 1].length) continue;
      const q = f.group.position, d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd && Math.abs(q.y - p.y) < 1.5) { best = f; bd = d; }
    }
    return best;
  }
  /** 친구의 뒷자리에 앉는다 */
  #join(f) {
    const s = this.state;
    this.host = f; this.v = 0;
    Object.assign(s, { ride: f.ride, on: f.n, yawV: 0, lift: 0, grounded: true, swim: false, glide: false, sit: false, speed: 0, buffer: 0 });
    s.vel.set(0, 0, 0);
    this.wasWant = this.cam.want; this.cam.want = Math.max(this.cam.want, 9.5); this.cam.idle = 2;
    this.sound.jump(); this.onGuest();
  }
  /** 얻어 탄 차에서 내린다. 차 옆의 빈자리를 찾고, 없으면 차가 있던 곳에 선다. */
  #hopOff() {
    const s = this.state, f = this.host, c = f.group.position, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
    s.pos.copy(c); s.pos.y = this.floor(c.x, c.z, c.y + 0.4);
    const spot = [[1.75, 0], [-1.75, 0], [1.75, -0.8], [-1.75, -0.8], [0, -2.7], [0, 2.7], [2.6, 0], [-2.6, 0]].map(([a, b]) => [c.x + cs * a + sn * b, c.z - sn * a + cs * b]).find(([x, z]) => this.#free(x, z));
    if (spot) { s.pos.x = spot[0]; s.pos.z = spot[1]; s.pos.y = this.floor(spot[0], spot[1], s.pos.y + 0.3); }
    this.host = null;
    s.vel.set(0, 0, 0); s.view.copy(s.pos);
    Object.assign(s, { ride: 0, on: 0, speed: 0, yawV: 0, lift: 0, grounded: true });
    this.hero.root.rotation.set(0, s.yaw, 0); this.hero.root.position.copy(s.pos);
    this.cam.want = this.wasWant;
    this.sound.land(); this.onGuest();
  }
  /** 얻어 탄 동안: 친구가 모는 차의 내 자리를 따라간다 */
  #along() {
    const s = this.state, f = this.host, seat = GUESTS[f.ride - 1]?.[this.walkers.crew(f.n).indexOf(this.walkers.me())];
    if (!f.car || !f.group.visible || this.walkers.list.get(f.id) !== f || !seat) return this.#hopOff();
    f.car.updateWorldMatrix(true, false);
    s.view.set(...seat).applyMatrix4(f.car.matrixWorld); s.pos.copy(s.view);
    s.yaw = s.viewYaw = f.yaw; s.speed = Math.min(15, f.v ?? 0);
    this.hero.root.position.copy(s.view);
    f.car.getWorldQuaternion(this.hero.root.quaternion);
    if (f.ride === 8) pedal(this.hero, f.spin ?? 0);
  }
  /** 안내 글. 할 일이 없으면 null */
  ask() {
    if (this.host) return `${this.host.name}의 ${CAR_KINDS[this.host.ride - 1] ?? '차'}에서 내리기`;
    if (this.now) return this.stopping ? '세우는 중…' : '내리기';
    const s = this.state, ok = !s.swim && s.grounded && s.observing <= 0, h = ok && !this.now && this.#hostNear(), c = ok && this.near();
    if (h) return `${h.name}의 ${CAR_KINDS[h.ride - 1]} 함께 타기`;
    return c ? `${c.name} 타기` : null;
  }
  /** E를 눌렀을 때. 자동차 일로 처리했으면 true */
  use() {
    if (this.host) { this.#hopOff(); return true; }
    if (this.now) { this.stopping = true; if (Math.abs(this.v) < 2.5) this.leave(); return true; }
    if (!this.ask()) return false;
    const h = this.#hostNear();
    if (h) this.#join(h); else this.#board(this.near());
    return true;
  }

  #board(car) {
    const s = this.state;
    this.now = car; this.v = this.steer = 0; this.stopping = false; this.pitch = car.pitch ?? 0; this.roll = car.roll ?? 0;
    car.hit.forEach((h) => { h.off = true; });
    s.pos.set(car.x, car.y, car.z); s.pos.yV = 0; s.vel.set(0, 0, 0);
    Object.assign(s, { ride: car.kind + 1, yaw: car.yaw, yawV: 0, lift: 0, grounded: true, swim: false, glide: false, sit: false, speed: 0, buffer: 0 });
    this.wasWant = this.cam.want; this.cam.want = Math.max(this.cam.want, 9.5);
    climbIn(this);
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
      this.now?.hit.forEach((h) => { h.off = true; });
      this.col.resolve(p, 0.05);
      this.now?.hit.forEach((h) => { h.off = false; });
      if (Math.hypot(p.x - a, p.z - b) > 0.01) return false;
    }
    return true;
  }
  /** 내린다. 옆자리부터 차례로 안전한 곳을 찾고, 정말 없으면 내리지 않는다(force면 차만 두고 떠난다). */
  leave(force = false) {
    const car = this.now, s = this.state;
    if (this.host) { this.#hopOff(); return true; }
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
    if (this.host) return;
    if (this.input.hit('Space')) { this.#horn(); this.honk = 1.5; } // honk: 스스로 달리는 차가 듣고 비켜 준다
    // 조이스틱은 옆으로 밀어도 천천히 나아가며 돈다
    let go = touch && ax.y > -0.35 ? Math.max(ax.y, Math.abs(ax.x) * 0.55) : ax.y;
    if (this.stopping) go = 0;
    const oldX = p.x, oldZ = p.z, oldYaw = s.yaw;
    roll(this, go, dt);
    nudge(this, dt);
    const fast = Math.abs(this.v);
    let fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);

    // 앞뒤 두 개의 원으로 부딪힘을 본다. 비스듬히 닿으면 밀려나며 미끄러지고 차 머리가 벽을 따라 돈다.
    for (const k of [0.8, -0.8]) {
      const a = p.x + fx * k, b = p.z + fz * k, q = _q.set(a, p.y, b);
      this.col.resolve(q, 0.98);
      const dx = q.x - a, dz = q.z - b, d = Math.hypot(dx, dz);
      if (d < 1e-5) continue;
      p.x += dx; p.z += dz;
      this.touch = 0.25;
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
    this.guide.update(dt);
    const car = this.now, s = this.state;
    if (this.host) return this.#along();
    if (!car) return;
    const { wheels, steer, body } = car.mesh.userData;
    car.mesh.position.copy(s.view);
    this.shake = damp(this.shake, 0, 7, dt);
    car.mesh.rotation.set(this.pitch, s.viewYaw, this.roll);
    pose(this, body, dt);
    chase(this, dt);
    for (const m of wheels) m.rotation.x += (this.v * dt) / WHEEL;
    for (const h of steer) h.rotation.y = -this.steer * 0.45;
    car.mesh.updateMatrixWorld();
    this.hero.root.position.set(...seatOf(car.kind)).applyMatrix4(car.mesh.matrixWorld);
    this.hero.root.quaternion.copy(car.mesh.quaternion);
    this.spin = ((this.spin ?? 0) + this.v * dt * 1.5) % 6.2832;
    if (isBike(car.kind)) pedal(this.hero, this.spin);
    if (this.eng) engineRun(this.eng, this.sound, s.speed, s.paused);
  }

  #engine(on) {
    if (this.eng) engineOff(this.eng, this.sound);
    this.eng = on ? engineOn(this.sound, this.now.kind) : null;
  }
  /** 휴대폰의 점프 버튼은 타는 동안 경적이 된다 */
  #jumpLabel(label) { document.getElementById('btn-jump').textContent = label; }
  #horn() {
    if (isBike(this.now.kind)) { for (const at of [0, 0.13, 0.42, 0.55]) this.sound.tone(this.now.kind === 6 ? 2093 : 1760, { at, dur: 0.35, vol: 0.045 }); return; } // 따르릉
    const base = [392, 330, 294, 440, 494, 262][this.now.kind];
    for (const [f, at] of [[base, 0], [base * 1.26, 0], [base, 0.17], [base * 1.26, 0.17]]) this.sound.tone(f, { at, dur: 0.15, vol: 0.07, type: 'triangle' });
  }
}
const _q = new THREE.Vector3();
