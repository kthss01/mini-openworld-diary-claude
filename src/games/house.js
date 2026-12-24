import * as THREE from 'three';
import { merge, paint, paintMat } from '../util.js';
import { Ground, TEAMS, ball, box, cube, cyl, sign } from './kit.js';

const [CORAL, BLUE] = TEAMS.map((t) => t.color), CREAM = '#fff5e0';
const solid = (parts) => { const m = new THREE.Mesh(merge(parts), paintMat); m.castShadow = m.receiveShadow = true; return m; };

/** 축구공 무늬: 정이십면체 꼭짓점마다 짙은 점 */
export function footballGeo(r) {
  const g = new THREE.IcosahedronGeometry(1, 0).attributes.position, seen = new Set(), parts = [paint(ball(3), '#f4ead8', { s: r, top: '#ffffff' })];
  for (let i = 0; i < g.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(g, i).normalize(), k = v.toArray().map((n) => n.toFixed(2)).join();
    if (seen.has(k)) continue;
    seen.add(k);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v));
    parts.push(paint(new THREE.SphereGeometry(1.012, 10, 3, 0, Math.PI * 2, 0, 0.36), '#5b6b8c', { s: r, r: [e.x, e.y, e.z] }));
  }
  return merge(parts);
}

/** 지붕 위의 커다란 조종기 */
function controller() {
  const g = new THREE.Group(), y = 0.42;
  g.add(solid([
    paint(new THREE.CapsuleGeometry(0.95, 2.3, 6, 20), '#7cc2ac', { r: [0, 0, Math.PI / 2], s: [1, 0.42, 1], top: '#a9dec9' }),
    ...[-1, 1].map((s) => paint(ball(3), '#74b8a3', { p: [s * 1.62, -0.03, 0.85], s: [0.72, 0.42, 1.05], r: [0, s * 0.35, 0], top: '#a9dec9' })),
    cube(0.95, 0.16, 0.3, '#4a4152', -1.45, y, -0.1), cube(0.3, 0.16, 0.95, '#4a4152', -1.45, y, -0.1),
    ...[[0, -0.36, '#f3d36b'], [0.36, 0, CORAL], [0, 0.36, BLUE], [-0.36, 0, '#b48ad0']].map(([x, z, c]) => paint(cyl(0.17, 0.18, 0.2), c, { p: [1.45 + x, y, -0.1 + z] })),
    ...[-0.55, 0.55].flatMap((x) => [paint(cyl(0.2, 0.26, 0.3), '#4a4152', { p: [x, y, 0.42] }), paint(ball(2), '#6b6076', { p: [x, y + 0.2, 0.42], s: [0.3, 0.12, 0.3] })]),
    paint(cyl(0.12, 0.12, 0.12), '#fffaf0', { p: [0, y, -0.25] }),
    paint(cyl(0.05, 0.05, 0.9, 8), '#4a4152', { p: [0, 0.2, -1.2], r: [-1, 0, 0] }),
  ]));
  return g;
}

/**
 * 게임 방 건물. 어느 배경에나 세울 수 있게 위치를 받는다. 앞쪽(문)은 yaw 방향.
 * ground(x, z): 바닥 높이, colliders: 부딪힘을 넣을 곳(없어도 됨)
 */
export function buildHouse({ x, z, yaw = 0, ground, colliders = null }) {
  const g = new THREE.Group(), y = ground(x, z), W = 7, D = 5.2, H = 3.5;
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const f = D / 2;
  g.add(solid([
    cube(W + 0.5, 1.2, D + 0.5, '#a89f95', 0, -0.42, 0, '#c4bbb0'),
    cube(W, H, D, '#f6e5c8', 0, H / 2 + 0.1, 0, CREAM),
    cube(W + 0.08, 0.42, D + 0.08, CORAL, 0, 0.75, 0), cube(W + 0.08, 0.2, D + 0.08, BLUE, 0, 1.12, 0),
    cube(W + 0.5, 0.34, D + 0.5, '#3f8a86', 0, H + 0.2, 0, '#7cc2ac'), cube(W - 0.1, 0.1, D - 0.1, '#e9dcc3', 0, H + 0.36, 0),
    ...[-1, 1].flatMap((s) => [-1, 1].map((q) => paint(cyl(0.24, 0.26, H + 0.3), '#fffaf0', { p: [s * W / 2, H / 2 + 0.1, q * D / 2] }))),
    // 문과 차양
    cube(2.1, 2.45, 0.24, '#9c7355', 0, 1.3, f), cube(1.74, 2.2, 0.3, '#4f86c6', 0, 1.2, f, '#7fb0e2'),
    cube(0.06, 2.2, 0.32, '#3a6496', 0, 1.2, f), ...[-1, 1].map((s) => paint(ball(1), '#f3d36b', { p: [s * 0.2, 1.15, f + 0.2], s: 0.08 })),
    ...[0, 1, 2, 3, 4, 5].map((i) => cube(0.45, 0.1, 1.15, i % 2 ? '#fffaf0' : CORAL, (i - 2.5) * 0.45, 2.72, f + 0.52, null, [0.32, 0, 0])),
    cube(2.6, 0.14, 1.3, '#cbbfae', 0, 0.02, f + 0.75, '#ded3c2'),
    // 물감 통과 튄 자국
    paint(cyl(0.5, 0.42, 0.8), '#fffaf0', { p: [-2.45, 0.4, f + 0.75] }), paint(cyl(0.45, 0.45, 0.06), '#b48ad0', { p: [-2.45, 0.8, f + 0.75] }),
    paint(cyl(0.04, 0.04, 1.2, 6), '#b9774e', { p: [-2.2, 1.0, f + 0.75], r: [0, 0, -0.45] }),
    ...[[-2.5, 2.2, 0.36, '#b48ad0'], [-2.15, 1.9, 0.2, '#b48ad0'], [-2.8, 1.75, 0.16, '#b48ad0'], [2.7, 2.6, 0.26, '#f3c64f'], [2.95, 2.3, 0.12, '#f3c64f']].map(([a, b, r, c]) => paint(cyl(r, r, 0.04, 20), c, { p: [a, b, f + 0.02], r: [Math.PI / 2, 0, 0] })),
    paint(cyl(0.62, 0.7, 0.24), '#6fa556', { p: [2.45, 0.1, f + 0.75] }),
  ]));
  const football = new THREE.Mesh(footballGeo(0.62), paintMat);
  football.position.set(2.45, 0.78, f + 0.75); football.castShadow = true;
  const pad = controller();
  pad.position.set(0, H + 1.5, 0.35); pad.rotation.x = 0.72; pad.scale.setScalar(1.12);
  const stand = solid([paint(cyl(0.22, 0.3, 1.3), '#4a4152', { p: [0, H + 0.8, -0.1] })]);
  const board = sign('게임 방', 2.9, 0.78, { bg: '#4a4152', color: '#ffe3a0', size: 104, round: 40 });
  board.position.set(0, H - 0.12, f + 0.36);
  // 줄에 매단 알전구
  const lamps = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(ball(1), new THREE.MeshBasicMaterial({ color: ['#ffd98a', '#ff9d8a', '#9fd2ea'][i % 3] })), k = i / 4 - 1;
    m.scale.setScalar(0.1); m.position.set(k * (W / 2 - 0.1), H - 0.35 - (1 - k * k) * 0.22 - (Math.abs(k) < 0.5 ? 9 : 0), f + 0.12);
    lamps.add(m);
  }
  g.add(football, pad, stand, board, lamps);

  const c = Math.cos(yaw), s = Math.sin(yaw), at = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  if (colliders) for (const [a, b, r] of [[-0.95, 0, 2.6], [0.95, 0, 2.6], ...[-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [[i * 3.05, j * 2.15, 0.5], [i * 2.2, j * 2.15, 0.5], [i * 1.3, j * 2.15, 0.5]])), [-2.45, f + 0.75, 0.5], [2.45, f + 0.75, 0.62]]) colliders.add(...at(a, b), r);
  const [dx, dz] = at(0, f + 1.3);
  return { group: g, door: { x: dx, z: dz, y: ground(dx, dz), yaw }, update(time) { pad.position.y = H + 1.5 + Math.sin(time * 1.3) * 0.06; pad.rotation.z = Math.sin(time * 0.9) * 0.05; lamps.children.forEach((m, i) => m.scale.setScalar(0.1 + Math.max(0, Math.sin(time * 3 + i * 2.1)) * 0.03)); } };
}

// 문 색깔 [문틀, 밝은 쪽, 간판]. 차례로 돌려 쓴다.
const DOORS = [['#6fa556', '#9ccb79', '#4f8a45'], ['#9a78c4', '#c3a4e2', '#7a59a6'], ['#cf8a55', '#efbb8d', '#a05f34'], ['#5f93bd', '#9cc6e6', '#3f6f99'], ['#d07a94', '#efaabd', '#a24f6b']];
const dot = (x, y, r, c, z = 0.36) => paint(cyl(r, r, 0.04, 20), c, { p: [x, y, z], r: [Math.PI / 2, 0, 0] }), pic = (w, h, c, x, y, top = null, z = 0.32) => cube(w, h, 0.04, c, x, y, z, top);
/** 문 속 그림 (폭 2.8, 높이 2.5). 없는 게임은 별 하나를 그린다. */
const ART = {
  soccer: () => [pic(2.8, 1.1, '#6fae5c', 0, 0.6, '#8fc873'), pic(2.8, 1.4, '#a9d8ec', 0, 1.9, '#d4eef6'), pic(0.09, 1.1, '#fffaf0', -0.8, 1.3, null, 0.36), pic(0.09, 1.1, '#fffaf0', 0.8, 1.3, null, 0.36), pic(1.7, 0.09, '#fffaf0', 0, 1.85, null, 0.36)],
  fps: () => [pic(2.8, 2.5, '#f6ecdc', 0, 1.3, '#fffaf0'), ...[[-0.8, 1.7, 0.42, CORAL], [-0.35, 1.35, 0.2, CORAL], [0.55, 1.9, 0.34, BLUE], [0.95, 1.5, 0.18, BLUE], [0.1, 0.8, 0.4, '#f3c64f'], [-0.6, 0.6, 0.16, '#f3c64f'], [0.8, 0.7, 0.24, '#7cc2ac']].map((d) => dot(...d))],
  stones: () => [pic(2.8, 2.5, '#a9d8ec', 0, 1.3, '#d4eef6'), ...[0, 1, 2, 3, 4, 5, 6].map((i) => pic(0.42, 0.3 + i * 0.2, '#8fc873', -1.2 + i * 0.4, 0.2 + i * 0.1, '#b4dc93', 0.34)), dot(0.75, 1.98, 0.42, '#a89f95'), dot(-0.2, 1.22, 0.27, '#b9b0a5'), dot(-0.85, 0.75, 0.18, '#a89f95')],
  maze: () => [pic(2.8, 2.5, '#fbe9d6', 0, 1.3, '#fffaf0'), ...[[2.3, 0.12, 0, 2.35], [2.3, 0.12, 0, 0.3], [0.12, 2.1, -1.1, 1.32], [0.12, 1.4, 1.1, 1.65], [1.5, 0.12, -0.3, 1.9], [0.12, 1, 0.55, 1.45], [1, 0.12, -0.55, 0.8], [0.12, 0.6, -0.6, 1.4]].map(([w, h, x, y]) => pic(w, h, '#5f9a55', x, y, '#8fc873', 0.36)), star(0, 1.35, 0.26)],
};
const star = (x, y, r) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, k = i % 2 ? r * 0.5 : r; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * k, Math.cos(a) * k); } return paint(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }), '#f3c64f', { p: [x, y, 0.36] }); };

/** 로비: 게임마다 문이 하나씩 있는 방. games: [{ id, name }]. 나가는 문은 앞쪽(+z). */
export function buildLobby(games) {
  const gap = Math.max(4.4, 8 - Math.max(0, games.length - 2) * 1.8), X = Math.max(8, (games.length * gap) / 2 + 0.4), side = X - 8;
  const g = new THREE.Group(), Z = 7.5, H = 4.2, back = -Z;
  const wall = (w, x, z, r) => { const m = solid([cube(w, H, 0.3, '#f3e3c8', 0, H / 2, 0, '#fff6e4'), cube(w, 0.5, 0.36, '#7cc2ac', 0, 0.25, 0, '#a9dec9'), cube(w, 0.16, 0.4, '#fffaf0', 0, H - 0.08, 0)]); m.position.set(x, 0, z); m.rotation.y = r; g.add(m); return m; };
  const walls = [[wall(X * 2, 0, back - 0.15, 0), 0, -1], [wall(X * 2, 0, Z + 0.15, 0), 0, 1], [wall(Z * 2, -X - 0.15, 0, Math.PI / 2), -1, 0], [wall(Z * 2, X + 0.15, 0, Math.PI / 2), 1, 0]];
  const parts = [cube(X * 2 + 0.6, 0.4, Z * 2 + 0.6, '#d8a873', 0, -0.2, 0, '#e8c08e')];
  for (let i = -Math.floor(X) + 1; i < X; i++) parts.push(cube(0.03, 0.01, Z * 2, '#cf9d68', i + 0.5 > X ? X : i + 0.5, 0.005, 0));
  // 게임 문
  const gates = {};
  games.forEach(({ id }, i) => {
    const x = (i - (games.length - 1) / 2) * gap, [c, d] = DOORS[i % DOORS.length];
    gates[id] = { x, z: back + 1.1 };
    parts.push(cube(3.6, 3.1, 0.3, c, x, 1.55, back + 0.1, d), cube(3, 2.7, 0.36, '#4a4152', x, 1.35, back + 0.12), cube(4, 0.12, 1.4, d, x, 0.03, back + 0.9, c));
    for (const p of ART[id]?.() ?? [pic(2.8, 2.5, '#fbe9d6', 0, 1.3, '#fffaf0'), star(0, 1.4, 0.8)]) parts.push(p.translate(x, 0, back));
  });
  // 나가는 문, 깔개
  parts.push(cube(2.1, 2.6, 0.24, '#9c7355', 0, 1.3, Z - 0.08), cube(1.74, 2.35, 0.3, '#d98f58', 0, 1.18, Z - 0.1, '#e8a970'), paint(ball(1), '#f3d36b', { p: [0.6, 1.1, Z - 0.32], s: 0.09 }));
  parts.push(paint(cyl(2.5, 2.5, 0.03, 40), '#e9b7a4', { p: [0, 0.02, -0.4] }), paint(cyl(2.1, 2.1, 0.04, 40), '#fbe9d6', { p: [0, 0.025, -0.4] }), paint(cyl(0.9, 0.9, 0.05, 32), '#8fc3b1', { p: [0, 0.03, -0.4] }));
  // 오락기 세 대, 빈백, 화분
  const boxes = [];
  [[-7.2 - side, -2.6, CORAL], [-7.2 - side, -0.8, '#f3c64f'], [-7.2 - side, 1, BLUE]].forEach(([x, z, c]) => {
    parts.push(cube(1.1, 1.9, 1.3, c, x, 0.95, z), cube(0.1, 0.62, 0.95, '#3d3650', x + 0.56, 1.42, z, '#5b5478'), cube(0.5, 0.12, 1.2, '#fffaf0', x + 0.72, 0.98, z, null, [0, 0, -0.15]), paint(ball(1), CORAL, { p: [x + 0.78, 1.2, z - 0.25], s: 0.08 }), paint(cyl(0.02, 0.02, 0.2, 6), '#4a4152', { p: [x + 0.78, 1.1, z - 0.25] }), cube(1, 0.34, 1.2, '#fffaf0', x + 0.05, 2.05, z));
    boxes.push({ x: x + 0.1, z, w: 1.5, d: 1.3, h: 2 });
  });
  [[6.4 + side, -0.6, '#e9a6b5'], [6.6 + side, 1.5, '#8fc3b1'], [5.6 + side, 3.6, '#f0c768']].forEach(([x, z, c]) => { parts.push(paint(ball(3), c, { p: [x, 0.36, z], s: [0.85, 0.46, 0.85] }), paint(ball(3), c, { p: [x + 0.35, 0.72, z], s: [0.5, 0.5, 0.75] })); boxes.push({ x: x + 0.1, z, w: 1.3, d: 1.3, h: 0.6 }); });
  if (games.length === 2) for (const x of [-1.2, 1.2]) { parts.push(paint(cyl(0.42, 0.32, 0.6), '#cf7d5c', { p: [x, 0.3, back + 0.7] }), paint(ball(2), '#5f9a55', { p: [x, 0.95, back + 0.7], s: [0.5, 0.6, 0.5], top: '#a7d277' })); boxes.push({ x, z: back + 0.7, w: 0.7, d: 0.7, h: 1.4 }); }
  g.add(solid(parts));
  const put = (text, x, y, z, w, h, o, ry = 0) => { const s = sign(text, w, h, o); s.position.set(x, y, z); s.rotation.y = ry; g.add(s); return s; };
  games.forEach(({ id, name }, i) => put(name, gates[id].x, 3.45, back + 0.3, 3.4, 0.62, { bg: DOORS[i % DOORS.length][2], color: '#fffaf0', size: Math.min(80, 640 / name.length) }));
  put('나가는 문', 0, 2.95, Z - 0.05, 1.9, 0.46, { bg: '#4a4152', color: '#ffe3a0', size: 84 }, Math.PI);
  return { group: g, ground: new Ground(X, Z, boxes), hx: X, hz: Z, h: H, walls, gates, door: { x: 0, z: Z - 0.9 } };
}
