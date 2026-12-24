import * as THREE from 'three';
import { paint, merge, paintMat, rng } from './util.js';
import { FOODS } from './food-data.js';

// 음식 모형과 음식이 놓인 모습. 음식은 바닥 가운데가 (0, 0, 0)이고 손에 들기 좋은 크기(약 0.35)다.
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
const ring = (r, t, n = 20, arc = 6.2832) => new THREE.TorusGeometry(r, t, 6, n, arc);
const LAY = [Math.PI / 2, 0, 0], SIDE = [0, 0, Math.PI / 2];
const LEAF = '#5f9a55', LEAF2 = '#a7d277', CREAM = '#fff6e4', CRUST = '#d9964f', CRUST2 = '#f3c583', WOOD = '#9c7355', OAK = '#c99a6b', PALE = '#dcb384', IRON = '#5a6472';

// ── 그릇 ───────────────────────────
/** 둥근 그릇과 안에 담긴 것 */
const bowl = (color, top, inside, r = 0.21) => [
  paint(new THREE.SphereGeometry(1, 20, 8, 0, 6.2832, Math.PI / 2, Math.PI / 2), color, { p: [0, 0.18, 0], s: [r, 0.16, r], top }), paint(cyl(r * 0.5, r * 0.55, 0.03), color, { p: [0, 0.02, 0] }),
  paint(ring(r, 0.014, 26), top, { p: [0, 0.18, 0], r: LAY }), paint(cyl(r * 0.96, r * 0.96, 0.02, 24), inside, { p: [0, 0.165, 0] }),
];
const cup = (color, liquid) => [paint(cyl(0.13, 0.095, 0.22, 18), color, { p: [0, 0.11, 0] }), paint(cyl(0.115, 0.115, 0.02, 18), liquid, { p: [0, 0.215, 0] }), paint(ring(0.065, 0.018, 14), color, { p: [0.15, 0.115, 0] })];
const glass = (color, top) => [paint(cyl(0.11, 0.09, 0.28, 16), color, { p: [0, 0.14, 0], top })];
/** 그릇 위에 흩뿌린 건더기 */
const bits = (n, r, y, make, seed = 3) => { const q = rng(seed); return Array.from({ length: n }, (_, i) => { const a = i * 2.4, d = Math.sqrt((i + 0.4) / n) * r; return make([Math.cos(a) * d, y + q() * 0.012, Math.sin(a) * d], q() * 6.28, i); }); };
const star = (p, c) => [0, 1, 2, 3, 4].map((i) => paint(cone(0.022, 0.05, 4), c, { p: [p[0] + Math.sin(i * 1.257) * 0.022, p[1], p[2] + Math.cos(i * 1.257) * 0.022], r: [Math.PI / 2, 0, -i * 1.257], s: [1, 1, 0.6] }));

const MODELS = {
  berry: () => [[0, 0.09, 0], [0.11, 0.08, 0.03], [-0.1, 0.08, 0.05], [0.02, 0.08, 0.12], [0.03, 0.2, 0.03]].flatMap(([x, y, z], i) => [paint(ball(), '#d63f5c', { p: [x, y, z], s: [0.075, 0.085, 0.075], top: '#f2798c' }), ...bits(6, 0.05, y + 0.045, (p) => paint(ball(0), '#f59aa6', { p: [x + p[0], p[1] - Math.hypot(p[0], p[2]) * 0.5, z + p[2]], s: 0.016 }), i + 1), paint(cone(0.045, 0.04, 5), LEAF, { p: [x, y + 0.085, z] })]),
  apple: () => [paint(ball(3), '#b92a2c', { p: [0, 0.15, 0], s: [0.165, 0.15, 0.165], top: '#dd4a3c' }), paint(cyl(0.012, 0.016, 0.1, 6), WOOD, { p: [0.01, 0.32, 0], r: [0, 0, -0.2] }), paint(ball(1), LEAF, { p: [0.07, 0.34, 0], s: [0.06, 0.016, 0.034], r: [0, 0, 0.35], top: LEAF2 })],
  carrot: () => [paint(cone(0.085, 0.36, 12), '#ee7b35', { p: [0, 0.18, 0], r: [Math.PI, 0, 0], top: '#f8a663' }), ...[0.13, 0.2, 0.27].map((y) => paint(ring(y * 0.232, 0.005, 12), '#dc6726', { p: [0, y, 0], r: LAY })), ...[-0.35, 0, 0.35].map((a) => paint(ball(1), LEAF, { p: [Math.sin(a) * 0.12, 0.44, 0], s: [0.03, 0.1, 0.03], r: [0, 0, -a], top: LEAF2 }))],
  tea: () => [...cup('#7fa7a0', '#a9b85c'), paint(ball(1), LEAF, { p: [0.03, 0.228, 0.02], s: [0.035, 0.006, 0.018] })],
  stew: () => [...bowl('#b5744e', '#d99a6c', '#efd9ab'), ...bits(6, 0.13, 0.18, (p, a, i) => (i % 2 ? paint(ball(1), '#8fb56b', { p, s: 0.02 }) : paint(new THREE.SphereGeometry(0.045, 12, 6, 0, 6.2832, 0, 1.6), ['#a8683f', '#c98f5e', '#8a5a3c'][i / 2 % 3], { p, r: [0.2, a, 0] })), 5)],
  bread: () => [paint(ball(3), '#b87a42', { p: [0, 0.1, 0], s: [0.24, 0.12, 0.15], top: '#e3b06b' }), ...[-0.1, 0, 0.1].map((x) => paint(ball(1), '#f8dfb0', { p: [x, 0.205, 0], s: [0.018, 0.018, 0.07], r: [0, 0.5, 0] }))],
  potato: () => [paint(ball(3), '#8e4a5e', { p: [0, 0.1, 0], s: [0.23, 0.1, 0.1], top: '#b06a78' }), paint(ball(2), '#f3b544', { p: [0.13, 0.13, 0], s: [0.105, 0.075, 0.078], top: '#ffd97a' }), paint(cone(0.03, 0.08, 6), '#8e4a5e', { p: [-0.24, 0.1, 0], r: SIDE })],
  milk: () => [paint(cyl(0.1, 0.1, 0.22, 16), '#fdfaf1', { p: [0, 0.11, 0] }), paint(cyl(0.055, 0.1, 0.08, 16), '#fdfaf1', { p: [0, 0.26, 0] }), paint(cyl(0.055, 0.055, 0.06, 12), '#fdfaf1', { p: [0, 0.32, 0] }), paint(cyl(0.064, 0.064, 0.035, 12), '#5b8fc0', { p: [0, 0.355, 0] }), paint(cyl(0.102, 0.102, 0.09, 16), '#a9cfe0', { p: [0, 0.12, 0] }), paint(ball(1), '#fff', { p: [0, 0.12, 0.1], s: [0.035, 0.026, 0.01] })],
  honey: () => { const out = []; for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1]]) out.push(paint(cyl(0.068, 0.068, 0.09, 6), '#e29a2c', { p: [x * 0.122, 0.17 + y * 0.106, 0], r: LAY, top: '#f8c653' }), paint(cyl(0.045, 0.045, 0.094, 6), '#ffdf8a', { p: [x * 0.122, 0.17 + y * 0.106, 0], r: LAY })); return [...out, paint(ball(1), '#f0a82e', { p: [0.06, 0.02, 0.03], s: [0.03, 0.05, 0.03] })]; },
  biscuit: () => [[0, 0.03, 0, 0], [0.03, 0.09, 0.02, 0.4], [-0.02, 0.15, 0, 0.9]].flatMap(([x, y, z, a]) => [paint(cyl(0.15, 0.15, 0.05, 20), CRUST, { p: [x, y, z], top: CRUST2 }), ...[0, 1, 2, 3, 4].map((i) => paint(ball(0), '#a8683f', { p: [x + Math.cos(a + i * 1.257) * 0.08, y + 0.026, z + Math.sin(a + i * 1.257) * 0.08], s: 0.012 }))]),
  coconut: () => [paint(new THREE.SphereGeometry(1, 20, 12, 0, 6.2832, 0.75, 2.4), '#7a5338', { p: [0, 0.15, 0], s: 0.165, top: '#a87850' }), paint(ring(0.112, 0.018, 20), '#fff8ea', { p: [0, 0.27, 0], r: LAY }), paint(cyl(0.105, 0.105, 0.02, 18), '#e4f1ec', { p: [0, 0.262, 0] }), paint(cyl(0.012, 0.012, 0.26, 6), '#e0705d', { p: [0.05, 0.36, 0], r: [0, 0, -0.3] })],

  cocoa: () => [...cup('#e0705d', '#8a5236'), ...[[0.03, 0.02], [-0.04, -0.01], [0.01, -0.05]].map(([x, z]) => paint(box(0.045, 0.035, 0.045), '#fffaf4', { p: [x, 0.235, z], r: [0, x * 20, 0] }))],
  cake: () => { const wedge = (y, h, c, top) => paint(new THREE.CylinderGeometry(0.34, 0.34, h, 10, 1, false, -0.42, 0.84), c, { p: [0, y, -0.2], top }), side = (y, h, c) => [-1, 1].map((s) => paint(box(0.012, h, 0.33), c, { p: [s * 0.066, y, -0.05], r: [0, s * 0.42, 0] })); return [wedge(0.05, 0.1, '#f3cd8d'), ...side(0.05, 0.1, '#f3cd8d'), wedge(0.115, 0.03, '#f2a7b6'), ...side(0.115, 0.03, '#f2a7b6'), wedge(0.18, 0.1, '#f3cd8d'), ...side(0.18, 0.1, '#f3cd8d'), wedge(0.25, 0.045, '#fffaf4'), ...side(0.25, 0.045, '#fffaf4'), paint(ball(), '#d8433c', { p: [0, 0.31, 0.02], s: [0.055, 0.06, 0.055], top: '#ee6a5a' }), paint(cone(0.035, 0.02, 5), LEAF, { p: [0, 0.37, 0.02] })]; },
  castella: () => [paint(box(0.3, 0.17, 0.2), '#fbdc82', { p: [0, 0.1, 0], top: '#fde9a8' }), paint(box(0.305, 0.03, 0.205), '#a8683f', { p: [0, 0.195, 0] }), paint(box(0.305, 0.02, 0.205), '#c98f5e', { p: [0, 0.012, 0] })],
  saltbread: () => [...[-0.17, -0.09, 0, 0.09, 0.17].map((x, i) => paint(ball(), CRUST, { p: [x, 0.09, -Math.abs(x) * 0.3], s: [0.065, [0.06, 0.09, 0.105, 0.09, 0.06][i], [0.06, 0.1, 0.12, 0.1, 0.06][i]], top: CRUST2 })), ...bits(8, 0.09, 0.185, (p) => paint(box(0.014, 0.014, 0.014), '#fff', { p: [p[0] * 1.3, p[1] - Math.abs(p[0]) * 0.25 - Math.abs(p[2]) * 0.2, p[2]] }), 8)],
  creambread: () => [paint(ball(3), CRUST, { p: [0, 0.085, 0], s: [0.2, 0.09, 0.17], top: CRUST2 }), paint(ball(2), '#fffaf0', { p: [0, 0.105, 0.09], s: [0.16, 0.045, 0.1] }), paint(ball(3), CRUST, { p: [0, 0.14, -0.01], s: [0.19, 0.09, 0.16], top: '#f0b96e' })],
  candy: () => [paint(cyl(0.014, 0.014, 0.26, 6), '#fffaf0', { p: [0, 0.13, 0] }), paint(cyl(0.13, 0.13, 0.05, 24), '#f2a7b6', { p: [0, 0.33, 0], r: LAY }), ...[[0.095, 0.022, '#fffaf0'], [0.045, 0.022, '#d9604c']].map(([r, t, c]) => paint(ring(r, t, 22), c, { p: [0, 0.33, 0], s: [1, 1, 1.35] }))],
  juice: () => [...glass('#f08a2e', '#ffc04f'), paint(cyl(0.112, 0.112, 0.02, 16), '#fff3d6', { p: [0, 0.285, 0] }), paint(cyl(0.012, 0.012, 0.3, 6), '#7cc2ac', { p: [0.03, 0.36, 0], r: [0, 0, -0.25] }), paint(cyl(0.07, 0.07, 0.018, 16), '#ffb03a', { p: [-0.1, 0.31, 0], r: LAY }), paint(cyl(0.05, 0.05, 0.022, 16), '#ffe09a', { p: [-0.1, 0.31, 0], r: LAY })],
  soup: () => [...bowl('#5b9aa0', '#a9d8d6', '#f6b765'), ...bits(4, 0.12, 0.182, (p) => p, 6).flatMap((p) => star(p, '#e8622c')), ...bits(5, 0.15, 0.18, (p) => paint(ball(0), '#8fb56b', { p, s: 0.015 }), 11)],
  icecream: () => [paint(cone(0.095, 0.27, 14), '#d99a55', { p: [0, 0.135, 0], r: [Math.PI, 0, 0], top: '#f3c583' }), paint(ball(), '#f7b9c6', { p: [0, 0.31, 0], s: 0.115, top: '#fddbe2' }), paint(ring(0.095, 0.026, 16), '#f7b9c6', { p: [0, 0.262, 0], r: LAY }), paint(ball(), '#fff6df', { p: [0, 0.44, 0], s: 0.09 }), paint(ball(1), '#d8433c', { p: [0, 0.54, 0], s: 0.034 })],
  mandarin: () => [paint(ball(3), '#ef8a24', { p: [0, 0.115, 0], s: [0.145, 0.115, 0.145], top: '#ffb650' }), paint(cyl(0.02, 0.028, 0.02, 5), LEAF, { p: [0, 0.232, 0] }), paint(ball(1), LEAF, { p: [0.05, 0.245, 0], s: [0.05, 0.012, 0.028], r: [0, 0, 0.25], top: LEAF2 })],
  corn: () => { const out = [paint(cyl(0.05, 0.075, 0.3, 14), '#e9a92f', { p: [0, 0.24, 0] }), paint(ball(1), '#f5c84c', { p: [0, 0.39, 0], s: [0.05, 0.04, 0.05] }), paint(cyl(0.013, 0.013, 0.14, 6), PALE, { p: [0, 0.05, 0] })]; for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + (j % 2) * 0.35, r = 0.078 - j * 0.0035; out.push(paint(ball(0), (i * 3 + j * 5) % 11 ? '#ffd75e' : '#a8683f', { p: [Math.cos(a) * r, 0.11 + j * 0.043, Math.sin(a) * r], s: 0.022 })); } return [...out, ...[-1, 1].map((s) => paint(ball(1), '#86bf74', { p: [s * 0.075, 0.12, -0.02], s: [0.025, 0.1, 0.055], r: [0, 0, -s * 0.25], top: LEAF2 }))]; },
  tomato: () => [paint(ball(3), '#dd4a35', { p: [0, 0.125, 0], s: [0.155, 0.125, 0.155], top: '#f27a58' }), ...[0, 1, 2, 3, 4].map((i) => paint(cone(0.018, 0.09, 4), LEAF, { p: [Math.sin(i * 1.257) * 0.045, 0.248, Math.cos(i * 1.257) * 0.045], r: [1.75 * Math.cos(i * 1.257), 0, -1.75 * Math.sin(i * 1.257)] })), paint(cyl(0.01, 0.012, 0.05, 5), LEAF, { p: [0, 0.27, 0] })],
  fishcake: () => [paint(cyl(0.012, 0.012, 0.52, 6), PALE, { p: [0, 0.26, 0] }), ...[0.2, 0.28, 0.36, 0.44].map((y, i) => paint(box(0.17, 0.055, 0.045), i % 2 ? '#e0ac6a' : '#eabf82', { p: [(i % 2 ? 1 : -1) * 0.014, y, 0], r: [0, 0, (i % 2 ? 1 : -1) * 0.32], top: '#f6dba8' }))],

  bungeo: () => [paint(ball(3), '#c57f3a', { p: [-0.02, 0.12, 0], s: [0.18, 0.11, 0.065], top: '#e8b063' }), ...[-1, 1].map((s) => paint(ball(1), '#d6924a', { p: [0.19, 0.12 + s * 0.055, 0], s: [0.075, 0.045, 0.035], r: [0, 0, s * 0.6], top: '#ecb96e' })), ...[-1, 1].flatMap((s) => [paint(ball(1), '#6f452b', { p: [-0.13, 0.145, s * 0.052], s: 0.015 }), ...[[-0.05, 0.12], [0.01, 0.15], [0.01, 0.09], [0.07, 0.12]].map(([x, y]) => paint(ring(0.026, 0.006, 8, 3.14), '#a4652b', { p: [x, y, s * 0.063], r: [0, 0, Math.PI / 2] }))]), paint(ball(1), '#d6924a', { p: [0, 0.225, 0], s: [0.07, 0.025, 0.02] })],
  hotteok: () => [paint(cyl(0.17, 0.165, 0.05, 24), '#c98540', { p: [0, 0.035, 0], top: '#edb868' }), paint(ring(0.165, 0.022, 24), '#e2a557', { p: [0, 0.035, 0], r: LAY }), paint(ball(2), '#a8622b', { p: [0.02, 0.06, 0.01], s: [0.11, 0.008, 0.1] }), ...bits(6, 0.09, 0.066, (p, a) => paint(ball(0), '#f4e2b6', { p, s: [0.016, 0.007, 0.01], r: [0, a, 0] }), 9)],
  gimbap: () => [[-0.13, 0.12, 0], [0.13, 0.12, 0], [0, 0.12, 0.05]].flatMap(([x, y, z], k) => [paint(cyl(0.115, 0.115, 0.075, 22), '#2f3d38', { p: [x, y, z * 2], r: LAY }), paint(cyl(0.1, 0.1, 0.08, 22), '#fdfaf0', { p: [x, y, z * 2], r: LAY }), ...[[0, 0.03, '#f5c842'], [0.035, -0.012, '#ee7b35'], [-0.035, -0.012, '#5f9a55'], [0, -0.04, '#d98a78']].map(([a, b, c]) => paint(box(0.034, 0.034, 0.084), c, { p: [x + a, y + b, z * 2], r: [0, 0, k + a * 9] }))]),
  tteokbokki: () => [...bowl('#7fae8a', '#cfe6c8', '#d2402c'), ...bits(7, 0.13, 0.19, (p, a) => paint(new THREE.CapsuleGeometry(0.024, 0.07, 3, 8), '#ee6a48', { p, r: [Math.PI / 2, 0, a], top: '#f9a283' }), 4), ...bits(3, 0.1, 0.212, (p, a) => paint(box(0.075, 0.012, 0.055), '#e8b873', { p, r: [0.1, a, 0.1] }), 13), ...bits(6, 0.15, 0.215, (p) => paint(cyl(0.012, 0.012, 0.012, 6), '#7fbf5e', { p }), 17)],
  mandu: () => [[-0.1, 0], [0.1, 0.02], [0, -0.1]].flatMap(([x, z], k) => [paint(ball(3), '#d6bd92', { p: [x, 0.07, z], s: [0.105, 0.075, 0.075], r: [0, k * 0.9, 0], top: '#f0e0c0' }), ...[-2, -1, 0, 1, 2].map((i) => paint(ball(1), '#fff6e2', { p: [x + Math.cos(k * 0.9) * i * 0.034, 0.142 - i * i * 0.007, z - Math.sin(k * 0.9) * i * 0.034], s: [0.014, 0.018, 0.03], r: [0, k * 0.9, 0] }))]),
  gukbap: () => [...bowl('#3f3a40', '#5b545c', '#f2e3c4', 0.215), ...bits(4, 0.1, 0.185, (p, a) => paint(box(0.085, 0.018, 0.05), '#b98468', { p, r: [0.1, a, 0], top: '#d8ab90' }), 5), paint(ball(2), '#fffaf0', { p: [-0.06, 0.18, 0.06], s: [0.075, 0.035, 0.065] }), ...bits(10, 0.14, 0.2, (p) => paint(cyl(0.014, 0.014, 0.012, 6), '#7fbf5e', { p }), 21), paint(ball(1), '#d2402c', { p: [0.07, 0.2, -0.05], s: [0.035, 0.014, 0.03] })],
  bibimbap: () => [...bowl('#c9b48c', '#efe0bd', '#fffaf0', 0.215), ...['#ee7b35', '#5f9a55', '#f5efd8', '#8a5a3c', '#a7d277', '#c96a55'].flatMap((c, i) => [0, 1, 2].map((k) => { const a = i * 1.047 + (k - 1) * 0.28; return paint(box(0.018, 0.018, 0.12), c, { p: [Math.sin(a) * 0.115, 0.188 + k * 0.004, Math.cos(a) * 0.115], r: [0, a, 0] }); })), paint(cyl(0.075, 0.08, 0.014, 18), '#ffffff', { p: [0, 0.2, 0] }), paint(ball(2), '#ffc53d', { p: [0, 0.206, 0], s: [0.04, 0.024, 0.04] }), paint(ball(1), '#c2331f', { p: [0.07, 0.212, 0.05], s: [0.028, 0.014, 0.024] })],
  kalguksu: () => [...bowl('#e6e0d2', '#ffffff', '#f3e6c2', 0.215), ...bits(6, 0.1, 0.18, (p, a, i) => paint(ring(0.045 + (i % 3) * 0.018, 0.009, 16, 4.6), '#fffaf0', { p, r: [Math.PI / 2, 0, a] }), 7), ...bits(4, 0.13, 0.19, (p, a) => paint(cyl(0.03, 0.03, 0.01, 12, 1), '#a7d277', { p, r: [0.1, a, 0] }), 15), ...bits(4, 0.09, 0.197, (p, a) => paint(box(0.012, 0.01, 0.07), '#ee7b35', { p, r: [0, a, 0] }), 19)],
  sikhye: () => [...bowl('#b98a52', '#dcb384', '#f0dcae', 0.17), ...bits(12, 0.12, 0.178, (p, a) => paint(ball(0), '#ffffff', { p, s: [0.012, 0.007, 0.007], r: [0, a, 0] }), 23), ...bits(3, 0.05, 0.182, (p) => paint(ball(0), '#d8433c', { p, s: 0.011 }), 25)],

  chicken: () => [[-0.09, '#c8482f', '#e8795a', 0.5], [0.1, '#d08a3c', '#f2c06c', -0.5]].flatMap(([x, c, top, a]) => [paint(ball(2), c, { p: [x, 0.13, 0.02], s: [0.1, 0.125, 0.09], r: [0, 0, a], top }), paint(cyl(0.02, 0.024, 0.17, 8), CREAM, { p: [x + Math.sin(a) * -0.17, 0.27, 0.02], r: [0, 0, a] }), paint(ball(1), CREAM, { p: [x + Math.sin(a) * -0.215, 0.35, 0.02], s: 0.032 }), ...bits(5, 0.06, 0.19, (p) => paint(ball(0), top, { p: [x + p[0], p[1], 0.05 + p[2]], s: 0.018 }), 31)]),
  bokkeumbap: () => [...bowl('#4a4550', '#6a6472', '#e59a4e', 0.215), paint(ball(2), '#eda65a', { p: [0, 0.175, 0], s: [0.17, 0.045, 0.17], top: '#f8c98a' }), ...bits(9, 0.13, 0.205, (p, a, i) => paint(box(0.026, 0.02, 0.026), ['#c8482f', '#5f9a55', '#f5c842'][i % 3], { p, r: [0, a, 0] }), 33), ...bits(5, 0.08, 0.222, (p, a) => paint(box(0.05, 0.006, 0.01), '#2f3d38', { p, r: [0, a, 0] }), 35)],
  ssanghwa: () => [...cup('#8a5a3c', '#4f3024'), paint(ball(2), '#f2a52e', { p: [0.01, 0.225, 0], s: [0.05, 0.022, 0.05], top: '#ffd05e' }), paint(ball(1), '#b5432e', { p: [-0.065, 0.227, 0.03], s: [0.018, 0.009, 0.013] }), paint(ball(1), '#f3dcb4', { p: [0.05, 0.227, 0.065], s: [0.012, 0.007, 0.02] })],
  hadeu: () => [paint(box(0.05, 0.16, 0.018), PALE, { p: [0, 0.08, 0] }), paint(cyl(0.21, 0.21, 0.06, 3), '#4f9a58', { p: [0, 0.27, 0], r: [Math.PI / 2, 0, 0] }), paint(cyl(0.175, 0.175, 0.066, 3), '#f6f2d8', { p: [0, 0.285, 0], r: [Math.PI / 2, 0, 0] }), paint(cyl(0.155, 0.155, 0.072, 3), '#e8505a', { p: [0, 0.295, 0], r: [Math.PI / 2, 0, 0], top: '#f57f86' }), ...[-1, 1].flatMap((s) => [[-0.05, 0.27], [0.05, 0.27], [0, 0.33]].map(([x, y]) => paint(ball(0), '#4a3230', { p: [x, y, s * 0.037], s: [0.011, 0.016, 0.006] })))],
  dalgona: () => [paint(cyl(0.17, 0.17, 0.028, 26), '#c98432', { p: [0, 0.27, 0], r: LAY, top: '#e6ab52' }), paint(ring(0.165, 0.014, 26), '#b8742a', { p: [0, 0.27, 0] }), ...[0, 1, 2, 3, 4].map((i) => paint(box(0.012, 0.13, 0.036), '#a8632a', { p: [Math.sin(i * 1.257) * 0.045, 0.27 + Math.cos(i * 1.257) * 0.045, 0], r: [0, 0, -i * 1.257 + 1.257] })), paint(cyl(0.011, 0.011, 0.2, 6), PALE, { p: [0, 0.06, 0] })],
  hobbang: () => [paint(ball(3), '#efe3cf', { p: [0, 0.1, 0], s: [0.185, 0.11, 0.185], top: '#fffaf2' }), ...[0, 1, 2, 3, 4].map((i) => paint(ball(1), '#fffdf8', { p: [Math.sin(i * 1.257) * 0.045, 0.203, Math.cos(i * 1.257) * 0.045], s: [0.016, 0.012, 0.045], r: [0, i * 1.257, 0] })), paint(cyl(0.12, 0.12, 0.012, 20), '#e3d2b4', { p: [0, 0.006, 0] })],
  samgak: () => [paint(cyl(0.2, 0.2, 0.12, 3), '#fdfaf0', { p: [0, 0.105, 0], r: [-Math.PI / 2, 0, 0], top: '#ffffff' }), paint(box(0.17, 0.125, 0.135), '#2f3d38', { p: [0, 0.066, 0], top: '#46564f' }), paint(ball(1), '#e8795a', { p: [0, 0.215, 0.05], s: [0.028, 0.022, 0.016] })],
  ramyeon: () => [paint(cyl(0.17, 0.125, 0.26, 22), '#fff6e4', { p: [0, 0.13, 0] }), paint(cyl(0.163, 0.142, 0.12, 22), '#d8452f', { p: [0, 0.14, 0], s: [1.015, 1, 1.015] }), paint(ring(0.17, 0.012, 24), '#ffffff', { p: [0, 0.26, 0], r: LAY }), paint(cyl(0.16, 0.16, 0.02, 22), '#e2793a', { p: [0, 0.245, 0] }), ...bits(7, 0.09, 0.258, (p, a, i) => paint(ring(0.035 + (i % 3) * 0.014, 0.009, 14, 4.8), '#f8d684', { p, r: [Math.PI / 2, 0, a] }), 37), ...bits(5, 0.11, 0.27, (p) => paint(cyl(0.012, 0.012, 0.01, 6), '#7fbf5e', { p }), 39)],
  gam: () => [paint(ball(3), '#e8792a', { p: [0, 0.115, 0], s: [0.16, 0.115, 0.16], top: '#f9a04a' }), ...[0, 1, 2, 3].map((i) => paint(ball(1), '#7a9a4a', { p: [Math.sin(i * 1.571) * 0.05, 0.228, Math.cos(i * 1.571) * 0.05], s: [0.034, 0.01, 0.045], r: [0, i * 1.571, 0], top: '#a9c46c' })), paint(cyl(0.013, 0.016, 0.04, 6), WOOD, { p: [0, 0.245, 0] })],

  naengmyeon: () => [...bowl('#c3cbd4', '#eef2f5', '#d9b98a', 0.22), ...[0, 1, 2, 3].map((i) => paint(ring(0.05 + i * 0.022, 0.012, 20), '#a98a6a', { p: [0, 0.2 - i * 0.008, 0], r: LAY, top: '#c9ab86' })), paint(ball(2), '#fffdf6', { p: [0.02, 0.225, 0.01], s: [0.055, 0.035, 0.045] }), paint(ball(1), '#f5b83c', { p: [0.02, 0.25, 0.01], s: [0.028, 0.014, 0.026] }), ...[-1, 0, 1].map((i) => paint(box(0.1, 0.012, 0.022), '#a9d08a', { p: [-0.1, 0.19, i * 0.035], r: [0, i * 0.2, 0] })), ...[[0.12, 0.1], [0.14, -0.06], [-0.02, -0.15]].map(([x, z]) => paint(box(0.045, 0.035, 0.045), '#e8f6fa', { p: [x, 0.185, z], r: [0, x * 9, 0], top: '#ffffff' }))],
  jjukkumi: () => [paint(cyl(0.24, 0.2, 0.06, 24), '#4a4550', { p: [0, 0.04, 0], top: '#6a6472' }), paint(cyl(0.21, 0.21, 0.03, 22), '#b9301f', { p: [0, 0.07, 0] }), ...bits(6, 0.13, 0.12, (p, a) => p.concat(a)).flatMap(([x, y, z, a]) => [paint(ball(2), '#d9452f', { p: [x, y, z], s: [0.045, 0.05, 0.045], top: '#f2806a' }), ...[0, 1, 2, 3].map((k) => paint(new THREE.CapsuleGeometry(0.01, 0.05, 2, 6), '#e25a42', { p: [x + Math.cos(a + k * 1.57) * 0.05, y - 0.02, z + Math.sin(a + k * 1.57) * 0.05], r: [Math.PI / 2, 0, a + k * 1.57] }))]), ...bits(7, 0.16, 0.105, (p, a, i) => paint(box(0.06, 0.012, 0.014), i % 2 ? '#8fc46a' : '#fff3cf', { p, r: [0, a, 0] }), 9)],
  gopchang: () => [paint(cyl(0.25, 0.22, 0.05, 26), '#3f3a40', { p: [0, 0.035, 0], top: '#5b545c' }), ...bits(9, 0.16, 0.085, (p, a) => paint(ring(0.032, 0.02, 12), '#c98a4e', { p, r: [Math.PI / 2, 0, a], top: '#eebd80' }), 5), ...bits(4, 0.18, 0.09, (p, a) => paint(cyl(0.028, 0.028, 0.022, 10), '#f3e2b0', { p, r: [0.3, a, 0] }), 8), ...bits(4, 0.12, 0.115, (p, a) => paint(box(0.09, 0.012, 0.02), '#6fae5a', { p, r: [0, a, 0.1] }), 12)],
  dakhanmari: () => [paint(cyl(0.26, 0.22, 0.13, 26), '#d9b44a', { p: [0, 0.075, 0], top: '#f3da86' }), ...[-1, 1].map((q) => paint(ring(0.05, 0.014, 12), '#d9b44a', { p: [q * 0.28, 0.11, 0], r: LAY })), paint(cyl(0.24, 0.24, 0.02, 24), '#f6e6b4', { p: [0, 0.14, 0] }), paint(ball(3), '#f0d2a4', { p: [0, 0.18, 0], s: [0.12, 0.09, 0.15], top: '#fdebca' }), ...[-1, 1].flatMap((q) => [paint(ball(2), '#ecc894', { p: [q * 0.1, 0.19, 0.09], s: [0.05, 0.05, 0.075], top: '#fbe4bc' }), paint(cyl(0.013, 0.016, 0.09, 6), CREAM, { p: [q * 0.1, 0.21, 0.18], r: [1.2, 0, 0] })]), ...bits(5, 0.2, 0.155, (p, a) => paint(cyl(0.018, 0.018, 0.05, 8), '#8fc46a', { p, r: [Math.PI / 2, 0, a], top: '#dff0c0' }), 3)],
  gamjatang: () => [...bowl('#3f3a40', '#5b545c', '#c4522c', 0.235), paint(ball(3), '#f0cd6a', { p: [-0.09, 0.2, 0.05], s: [0.075, 0.06, 0.07], top: '#ffe79c' }), paint(ball(2), '#a8694a', { p: [0.07, 0.2, 0], s: [0.09, 0.055, 0.07], top: '#c98b68' }), paint(cyl(0.028, 0.032, 0.17, 8), CREAM, { p: [0.1, 0.23, -0.02], r: [0.3, 0.4, 1.1] }), ...bits(5, 0.14, 0.215, (p, a) => paint(ball(1), '#5f9a55', { p, s: [0.04, 0.008, 0.022], r: [0, a, 0.2], top: '#8fc46a' }), 6), ...bits(8, 0.16, 0.19, (p) => paint(ball(0), '#fff3cf', { p, s: 0.008 }), 9)],
  samgyeop: () => [paint(cyl(0.26, 0.25, 0.04, 26), '#4a4550', { p: [0, 0.03, 0], top: '#6a6472' }), ...[-0.1, 0, 0.1].flatMap((z, i) => [paint(box(0.3, 0.022, 0.07), '#d98a72', { p: [0.01 * i, 0.065, z], r: [0.05, 0.12 * (i - 1), 0], top: '#f0b09a' }), ...[-0.02, 0.012].map((q) => paint(box(0.3, 0.024, 0.012), '#fff1e0', { p: [0.01 * i, 0.067, z + q], r: [0.05, 0.12 * (i - 1), 0] }))]), paint(ball(1), '#6fae5a', { p: [-0.17, 0.09, 0.14], s: [0.09, 0.02, 0.07], r: [0.2, 0, 0.3], top: '#a7d277' }), paint(ball(1), '#fff6dc', { p: [0.18, 0.07, 0.13], s: [0.026, 0.02, 0.02] }), paint(ball(1), '#b5432e', { p: [0.14, 0.07, 0.17], s: [0.035, 0.02, 0.03] })],
  galbi: () => [paint(box(0.46, 0.03, 0.3), '#8a5a3c', { p: [0, 0.02, 0], top: '#b07a52' }), ...[-0.08, 0.06].flatMap((z, i) => [paint(ball(2), '#8f3f22', { p: [0.03, 0.075, z], s: [0.15, 0.045, 0.06], r: [0, i * 0.2, 0], top: '#c8693a' }), paint(cyl(0.022, 0.026, 0.13, 8), CREAM, { p: [-0.16, 0.075, z - i * 0.03], r: [0, i * 0.2, Math.PI / 2] }), ...[-0.05, 0.03, 0.11].map((x) => paint(box(0.012, 0.012, 0.09), '#5a2a18', { p: [x, 0.118, z], r: [0, 0.4, 0] }))]), ...bits(6, 0.12, 0.125, (p) => paint(ball(0), '#fff3cf', { p, s: [0.012, 0.007, 0.007] }), 8), paint(cyl(0.014, 0.014, 0.11, 6), '#6fae5a', { p: [0.16, 0.06, 0.1], r: [Math.PI / 2, 0, 0.6] })],
  jokbal: () => [paint(cyl(0.27, 0.22, 0.035, 26), CREAM, { p: [0, 0.02, 0] }), ...Array.from({ length: 8 }, (_, i) => { const a = -1.1 + i * 0.31; return paint(ball(2), '#8a4a2e', { p: [Math.sin(a) * 0.14, 0.075 + (i % 2) * 0.01, Math.cos(a) * 0.12 - 0.03], s: [0.05, 0.028, 0.07], r: [0.35, a, 0], top: '#d99a78' }); }), ...[0, 1, 2].map((i) => paint(cyl(0.026, 0.026, 0.02, 10), '#fff1e0', { p: [-0.1 + i * 0.1, 0.06, 0.16], r: [0.4, 0, 0] })), paint(cyl(0.05, 0.04, 0.045, 14), '#ffffff', { p: [0, 0.06, -0.15] }), paint(cyl(0.043, 0.043, 0.01, 14), '#e8a0a0', { p: [0, 0.084, -0.15] })],
  hoe: () => [paint(box(0.5, 0.04, 0.3), '#5a4a3c', { p: [0, 0.03, 0], top: '#7a6452' }), paint(box(0.44, 0.02, 0.24), '#ffffff', { p: [0, 0.06, 0] }), ...Array.from({ length: 12 }, (_, i) => paint(ball(1), ['#f7a58a', '#fff1ec', '#e8705a'][Math.floor(i / 4)], { p: [-0.165 + (i % 4) * 0.045 + Math.floor(i / 4) * 0.1, 0.09, -0.06 + (i % 2) * 0.02 + Math.floor(i / 4) * 0.03], s: [0.018, 0.035, 0.06], r: [0, 0, 0.5], top: ['#ffcdb8', '#ffffff', '#f7a08c'][Math.floor(i / 4)] })), paint(ball(1), '#6fae5a', { p: [0.18, 0.08, -0.08], s: [0.05, 0.02, 0.04], top: '#a7d277' }), paint(cone(0.03, 0.04, 8), '#a7cf6a', { p: [-0.18, 0.09, 0.08] })],
  chobap: () => [paint(box(0.46, 0.035, 0.22), '#a5795a', { p: [0, 0.05, 0], top: PALE }), ...[-0.15, 0.15].map((x) => paint(box(0.03, 0.035, 0.2), '#8a5f45', { p: [x, 0.018, 0] })), ...[['#f2805c', '#ffb394'], ['#fff1ec', '#ffffff'], ['#f5c842', '#ffe07a']].flatMap(([c, top], i) => [paint(ball(2), '#fffdf6', { p: [-0.14 + i * 0.14, 0.1, 0], s: [0.05, 0.038, 0.085] }), paint(ball(2), c, { p: [-0.14 + i * 0.14, 0.13, 0], s: [0.055, 0.024, 0.1], top })]), paint(box(0.105, 0.05, 0.022), '#2f3d38', { p: [0.14, 0.12, 0] })],
  budae: () => [paint(cyl(0.26, 0.23, 0.11, 26), '#c3cbd4', { p: [0, 0.065, 0], top: '#eef2f5' }), paint(cyl(0.24, 0.24, 0.02, 24), '#d8502c', { p: [0, 0.12, 0] }), ...[0, 1, 2].map((i) => paint(ring(0.035 + i * 0.022, 0.011, 18), '#f0c050', { p: [0, 0.14 - i * 0.004, 0.02], r: LAY, top: '#ffe08a' })), ...bits(6, 0.19, 0.145, (p, a) => paint(cyl(0.028, 0.028, 0.02, 12), '#e0705d', { p, r: [0.3, a, 0], top: '#f7a898' }), 4), ...[[0.12, 0.12], [-0.14, 0.09], [0.02, -0.16]].map(([x, z]) => paint(box(0.07, 0.025, 0.055), '#f2a7a0', { p: [x, 0.15, z], r: [0.1, x * 6, 0], top: '#ffc9c2' })), paint(box(0.08, 0.01, 0.08), '#ffd05e', { p: [0, 0.17, 0.02], r: [0, 0.6, 0.06] })],
  jjajang: () => [...bowl('#e6e0d2', '#ffffff', '#4a2a1c', 0.22), ...[0, 1, 2].map((i) => paint(ring(0.09 + i * 0.035, 0.014, 22), '#f3dc9a', { p: [0, 0.172, 0], r: LAY })), paint(ball(2), '#3f2216', { p: [0, 0.18, 0], s: [0.13, 0.045, 0.13], top: '#6a3f2a' }), ...bits(7, 0.1, 0.215, (p, a, i) => paint(box(0.028, 0.02, 0.028), i % 2 ? '#7a4a30' : '#5a3322', { p, r: [0, a, 0], top: '#a87050' }), 5), ...[-1, 0, 1].map((i) => paint(box(0.1, 0.01, 0.01), '#a9d08a', { p: [0.02, 0.23, i * 0.02], r: [0, 0.3 + i * 0.2, 0.1] })), ...[0, 1].map((i) => paint(cyl(0.024, 0.024, 0.012, 12), '#f7e04a', { p: [0.3, 0.015, 0.05 + i * 0.05] }))],
  jjamppong: () => [...bowl('#e6e0d2', '#ffffff', '#d23a22', 0.22), ...[0, 1, 2].map((i) => paint(ring(0.04 + i * 0.03, 0.012, 20), '#f8e3a8', { p: [-0.02, 0.18, 0.02], r: LAY })), ...[[0.1, 0.05, 0.4], [-0.08, 0.1, 2], [0.02, -0.12, 4]].flatMap(([x, z, a]) => [0.3, -0.3].map((q) => paint(ball(1), '#2f3448', { p: [x, 0.205, z + q * 0.06], s: [0.055, 0.018, 0.032], r: [q * 2, a, 0], top: '#5a6280' }))), ...[[0.1, 0.05], [-0.08, 0.1], [0.02, -0.12]].map(([x, z]) => paint(ball(1), '#f7a55a', { p: [x, 0.21, z], s: [0.03, 0.016, 0.018] })), ...bits(4, 0.15, 0.19, (p, a) => paint(box(0.06, 0.012, 0.02), '#8fc46a', { p, r: [0, a, 0] }), 3)],
  pajeon: () => [paint(cyl(0.27, 0.22, 0.03, 26), '#c9a47a', { p: [0, 0.018, 0], top: '#e8cfa6' }), paint(cyl(0.22, 0.225, 0.028, 22), '#d99a3c', { p: [0, 0.048, 0], top: '#f5cd72' }), ...[-3, -2, -1, 0, 1, 2, 3].map((i) => paint(box(0.36 - Math.abs(i) * 0.05, 0.012, 0.016), i % 2 ? '#6fae5a' : '#8fc46a', { p: [i * 0.005, 0.066, i * 0.05], r: [0, i * 0.05, 0] })), ...bits(6, 0.16, 0.07, (p, a) => paint(ring(0.018, 0.007, 10), '#f0826a', { p, r: [Math.PI / 2, 0, a] }), 8), paint(cyl(0.05, 0.04, 0.05, 14), '#ffffff', { p: [0.28, 0.03, 0.16] }), paint(cyl(0.042, 0.042, 0.01, 14), '#5a3322', { p: [0.28, 0.056, 0.16] })],
  sundae: () => [paint(cyl(0.26, 0.2, 0.035, 26), '#8fc0b4', { p: [0, 0.02, 0], top: '#cfe8df' }), ...Array.from({ length: 9 }, (_, i) => { const x = -0.12 + (i % 3) * 0.12, z = -0.1 + Math.floor(i / 3) * 0.1; return [paint(cyl(0.05, 0.05, 0.035, 14), '#5a3a3c', { p: [x, 0.06 + (i % 2) * 0.008, z], r: [0.25, 0, 0.12], top: '#7a5254' }), paint(cyl(0.038, 0.038, 0.037, 12), '#8f6664', { p: [x, 0.061 + (i % 2) * 0.008, z], r: [0.25, 0, 0.12] }), paint(ball(0), '#f3dcd0', { p: [x + 0.01, 0.084, z], s: 0.01 })]; }).flat()],
  pizza: () => [paint(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 12, 1, false, -0.42, 0.84), '#d9a050', { p: [0, 0.04, -0.22], top: '#f8d06a' }), paint(new THREE.TorusGeometry(0.41, 0.032, 8, 10, 0.84), '#c98540', { p: [0, 0.055, -0.22], r: [Math.PI / 2, 0, Math.PI / 2 - 0.42], top: '#eebd7a' }), ...[[0, 0.1], [-0.08, 0.02], [0.07, 0], [0, -0.1]].map(([x, z]) => paint(cyl(0.034, 0.034, 0.014, 14), '#c8392b', { p: [x, 0.062, z], top: '#e8604c' })), ...[[0.05, 0.08], [-0.03, -0.04], [-0.05, 0.1]].map(([x, z], i) => paint(ring(0.018, 0.006, 10), i % 2 ? '#40394a' : '#6fae5a', { p: [x, 0.062, z], r: LAY }))],
  burger: () => [paint(cyl(0.17, 0.155, 0.06, 22), '#d99a4e', { p: [0, 0.035, 0], top: '#f3d09a' }), paint(cyl(0.178, 0.178, 0.045, 20), '#7a432a', { p: [0, 0.09, 0], top: '#96583a' }), paint(box(0.27, 0.014, 0.27), '#ffc23c', { p: [0, 0.118, 0], r: [0, 0.5, 0] }), paint(cyl(0.165, 0.165, 0.022, 18), '#e0503c', { p: [0, 0.136, 0] }), ...Array.from({ length: 9 }, (_, i) => paint(ball(1), '#7fbf5a', { p: [Math.cos(i * 0.698) * 0.155, 0.155, Math.sin(i * 0.698) * 0.155], s: [0.055, 0.016, 0.055], top: '#b4e08a' })), paint(new THREE.SphereGeometry(0.175, 22, 10, 0, 6.2832, 0, Math.PI / 2), '#d08a3c', { p: [0, 0.165, 0], s: [1, 0.72, 1], top: '#f0bc74' }), ...bits(9, 0.1, 0.27, ([x, , z]) => paint(ball(0), '#fff3cf', { p: [x, 0.168 + Math.sqrt(Math.max(0, 0.0306 - x * x - z * z)) * 0.72, z], s: [0.012, 0.007, 0.008] }), 4)],
  toast: () => [...[0, 0.13].map((y) => paint(box(0.3, 0.04, 0.27), '#d9964f', { p: [0, 0.03 + y, 0], top: '#f6d59a' })), paint(box(0.31, 0.03, 0.28), '#f7cf5a', { p: [0, 0.07, 0], r: [0, 0.05, 0] }), paint(box(0.3, 0.02, 0.27), '#f2a7a0', { p: [0, 0.095, 0], r: [0, -0.06, 0] }), ...Array.from({ length: 8 }, (_, i) => paint(box(0.05, 0.016, 0.02), i % 2 ? '#cfe6a8' : '#ee7b35', { p: [-0.13 + i * 0.037, 0.118, 0.13], r: [0, i, 0.2] })), ...bits(8, 0.1, 0.182, (p) => paint(ball(0), '#ffffff', { p, s: 0.007 }), 2), paint(box(0.32, 0.12, 0.13), '#fffaf0', { p: [0, 0.075, -0.09], top: '#ffffff' }), paint(box(0.324, 0.03, 0.134), '#e0705d', { p: [0, 0.08, -0.09] })],
  coffee: () => [paint(cyl(0.12, 0.09, 0.27, 20), '#fffaf0', { p: [0, 0.135, 0] }), paint(cyl(0.118, 0.1, 0.11, 20), '#a5795a', { p: [0, 0.14, 0], s: [1.03, 1, 1.03] }), paint(cyl(0.128, 0.128, 0.03, 20), '#5a4238', { p: [0, 0.285, 0], top: '#7a5c4e' }), paint(cyl(0.1, 0.105, 0.025, 20), '#5a4238', { p: [0, 0.31, 0], top: '#7a5c4e' }), paint(ball(1), '#fff2df', { p: [0, 0.14, 0.112], s: [0.03, 0.04, 0.012] })],
  kkwabaegi: () => [0, 1].flatMap((q) => Array.from({ length: 11 }, (_, i) => { const t = i / 10, a = t * 9 + q * Math.PI, r = 0.036 * (0.55 + Math.sin(t * Math.PI) * 0.6); return paint(ball(1), '#c98540', { p: [-0.2 + t * 0.4, 0.075 + Math.sin(a) * r, Math.cos(a) * r], s: [0.042, 0.04 * (0.7 + Math.sin(t * Math.PI) * 0.4), 0.04 * (0.7 + Math.sin(t * Math.PI) * 0.4)], top: '#eebd7a' }); })).concat(bits(16, 0.15, 0.125, ([x, y, z]) => paint(ball(0), '#ffffff', { p: [x, y, z * 0.35], s: 0.008 }), 6)),
  tteok: () => [paint(cyl(0.25, 0.2, 0.03, 26), '#8a5f45', { p: [0, 0.018, 0], top: '#a8785a' }), ...[[-0.09, 0, 0.1], [0.1, 0, -0.15], [0, 0.11, 0.35]].flatMap(([x, y, a]) => [0, 1].flatMap((k) => [paint(box(0.17, 0.035, 0.14), '#fffaf0', { p: [x, 0.055 + y + k * 0.055, 0], r: [0, a, 0] }), paint(box(0.172, 0.02, 0.142), '#8a4a44', { p: [x, 0.082 + y + k * 0.055, 0], r: [0, a, 0], top: '#b06e64' })]))],
};

const geos = new Map();
const parts = (id) => (MODELS[id] ?? MODELS.apple)();
const geoOf = (id) => { if (!geos.has(id)) geos.set(id, merge(parts(id))); return geos.get(id); };
/** 음식 하나. 모양은 함께 쓰고 자리만 다르다. */
export function foodMesh(id) {
  const m = new THREE.Mesh(geoOf(id), paintMat);
  m.castShadow = true;
  return m;
}
export const spoonMesh = () => new THREE.Mesh(merge([paint(cyl(0.012, 0.014, 0.26, 6), '#c9ced6', { p: [0, 0.14, 0] }), paint(ball(1), '#dfe4ea', { p: [0, 0, 0.005], s: [0.036, 0.048, 0.014] })]), paintMat);
/** 먹을 때 튀는 부스러기의 색 */
export const crumbColor = (id) => { const c = geoOf(id).attributes.color; const k = Math.floor(c.count / 3) * 3; return new THREE.Color(c.array[k], c.array[k + 1], c.array[k + 2]); };

/** 목록에 보여 줄 음식 그림. 한 화면에 모두 늘어놓고 검은 바탕과 흰 바탕으로 두 번 찍어, 그 차이로 배경을 비운다. */
export function takeFoodPictures(renderer) {
  const size = 160, cols = 8, ids = Object.keys(FOODS), W = size * cols, H = size * Math.ceil(ids.length / cols), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20), sun = new THREE.DirectionalLight('#fff3dc', 2.4), out = {};
  sun.position.set(2, 5, 4);
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#d8cdb8', 1.7));
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), b = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3(), meshes = ids.map((id) => foodMesh(id));
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setScissorTest(true);
  const canvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv.getContext('2d', { willReadFrequently: true }); };
  const [dark, light] = ['#000000', '#ffffff'].map((color) => {
    renderer.setClearColor(color, 1);
    meshes.forEach((m, i) => {
      const at = [(i % cols) * size, H - (Math.floor(i / cols) + 1) * size, size, size];
      m.rotation.y = -0.3;
      b.setFromObject(m); b.getCenter(c); b.getSize(s);
      const far = s.length() * 2.15, up = FOODS[ids[i]].how === 'spoon' ? 0.85 : 0.42;
      cam.position.set(c.x + far * 0.12, c.y + far * Math.sin(up), c.z + far * Math.cos(up));
      cam.lookAt(c);
      scene.add(m);
      renderer.setViewport(...at); renderer.setScissor(...at);
      renderer.render(scene, cam);
      scene.remove(m);
    });
    const g = canvas(W, H);
    g.drawImage(renderer.domElement, 0, 0, W, H);
    return g.getImageData(0, 0, W, H);
  });
  renderer.setScissorTest(false);
  renderer.setClearColor(clear, alpha);
  const d = dark.data, l = light.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = 255 - (l[i + 1] - d[i + 1]);
    if (a > 0) for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, (d[i + k] * 255) / a);
    d[i + 3] = a;
  }
  const one = canvas(size, size);
  ids.forEach((id, i) => { one.putImageData(dark, -(i % cols) * size, -Math.floor(i / cols) * size); out[id] = one.canvas.toDataURL('image/png'); });
  return out;
}

// ── 음식이 놓인 모습 ───────────────────────────
// 돌려주는 것: parts(모형), shows(음식이 놓이는 자리 [x, y, z, 크기, 방향]), r(부딪히는 반지름, 0이면 없음) 또는 box([폭, 깊이]), top(부딪히는 높이), reach(다가가는 거리)
const spread = (n, w, y, z = 0, s = 1) => Array.from({ length: n }, (_, i) => [((i - (n - 1) / 2) * w) / Math.max(1, n - 1), y, z, s, i * 0.9]);
export const LOOKS_AT = {
  none: () => ({ parts: [], shows: [], r: 0, reach: 1.7 }),
  bush: () => ({
    parts: [[0, 0.42, 0, 0.62], [0.48, 0.34, 0.12, 0.44], [-0.46, 0.36, 0.05, 0.46], [0.05, 0.36, -0.4, 0.44], [0.02, 0.78, -0.02, 0.4]].map(([x, y, z, s]) => paint(ball(), '#4f8a4c', { p: [x, y, z], s: [s, s * 0.86, s], top: '#8cc168' })),
    shows: [[0.22, 0.62, 0.45, 1.1, 0.4], [-0.32, 0.5, 0.45, 1.1, 1.4], [0.02, 0.98, 0.2, 1.1, 2.2], [0.62, 0.5, 0.36, 1.1, 0.9], [-0.68, 0.52, 0.2, 1.1, 0.2]], r: 0.7, top: 1.2, reach: 1.75,
  }),
  tree: () => ({
    parts: [paint(cyl(0.16, 0.26, 1.7, 9), '#86674f', { p: [0, 0.8, 0], top: '#a08068' }), ...[-1, 1].map((s) => paint(cyl(0.07, 0.11, 0.9, 7), '#927260', { p: [s * 0.3, 1.65, 0], r: [0, 0, -s * 0.8] })),
      ...[[0, 2.7, 0, 1.12], [0.82, 2.35, 0.1, 0.72], [-0.8, 2.4, -0.05, 0.76], [0.1, 2.32, 0.72, 0.68], [-0.05, 2.35, -0.72, 0.7], [0.1, 3.3, 0.05, 0.72]].map(([x, y, z, s]) => paint(ball(), '#5c9a58', { p: [x, y, z], s: [s, s * 0.85, s], top: '#a9d57c' }))],
    shows: [[0.5, 1.62, 0.95, 1, 0.4], [-0.55, 1.7, 0.82, 1, 1.4], [1.25, 1.75, 0.3, 1, 2.2], [-1.25, 1.85, 0.25, 1, 0.3], [0.05, 2.35, 1.28, 1, 0.8], [0.3, 1.7, -1.1, 1, 0]], r: 0.3, reach: 1.7,
  }),
  pile: () => ({ parts: [], shows: [[-0.32, 0, 0.1, 1.5, 0], [0.3, 0, 0.14, 1.5, 1], [0.02, 0, -0.34, 1.5, 2], [0, 0.34, -0.02, 1.4, 3]], r: 0.55, top: 0.6, reach: 1.7 }),
  coals: () => ({
    parts: [...Array.from({ length: 9 }, (_, i) => paint(ball(1), '#97928f', { p: [Math.cos(i * 0.698) * 0.6, 0.08, Math.sin(i * 0.698) * 0.6], s: [0.19, 0.14, 0.19], top: '#c4bfb6' })), paint(cyl(0.52, 0.55, 0.08, 18), '#4f4548', { p: [0, 0.05, 0] }), ...bits(9, 0.44, 0.11, (p, a, i) => paint(ball(0), i % 3 ? '#5e5055' : '#f0813c', { p, s: 0.09, r: [a, a, 0] }), 3)],
    shows: [[-0.22, 0.1, 0.12, 1.15, 0.5], [0.24, 0.1, 0.02, 1.15, 2.2], [0, 0.12, -0.24, 1.15, 1.2]], r: 0.72, top: 0.5, reach: 1.75,
  }),
  can: () => ({
    parts: [...[[-0.36, 0, 1], [0.38, 0.12, 0.86]].flatMap(([x, z, s]) => [paint(cyl(0.3 * s, 0.33 * s, 0.75 * s, 18), '#b9c3cc', { p: [x, 0.38 * s, z], top: '#dfe6ec' }), paint(cyl(0.17 * s, 0.3 * s, 0.2 * s, 18), '#c9d2da', { p: [x, 0.85 * s, z] }), paint(cyl(0.2 * s, 0.2 * s, 0.09 * s, 18), '#5b8fc0', { p: [x, 0.98 * s, z] }), paint(ring(0.325 * s, 0.022, 20), '#8e9aa3', { p: [x, 0.2 * s, z], r: LAY })]), paint(box(1.3, 0.08, 0.55), OAK, { p: [0, 0.36, 0.72], top: PALE }), ...[-0.5, 0.5].map((x) => paint(box(0.1, 0.34, 0.45), WOOD, { p: [x, 0.17, 0.72] }))],
    shows: spread(4, 0.9, 0.4, 0.72, 1), r: 0.85, top: 1, reach: 1.9,
  }),
  hive: () => ({
    parts: [paint(box(0.8, 0.1, 0.7), WOOD, { p: [0, 0.35, 0] }), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(box(0.09, 0.35, 0.09), WOOD, { p: [a * 0.3, 0.17, b * 0.25] })), paint(box(0.72, 0.42, 0.62), '#f0d28a', { p: [0, 0.61, 0], top: '#fbe6ae' }), paint(box(0.74, 0.3, 0.64), '#f7dfa0', { p: [0, 0.98, 0], top: '#fdeec2' }), paint(box(0.86, 0.1, 0.76), '#5b9aa0', { p: [0, 1.18, 0], top: '#8cc7c4' }), paint(box(0.4, 0.06, 0.04), '#5a4a52', { p: [0, 0.46, 0.32] }), paint(box(0.76, 0.03, 0.66), '#c99a6b', { p: [0, 0.82, 0] }),
      paint(cyl(0.4, 0.4, 0.05, 16), OAK, { p: [0.95, 0.5, 0.15], top: PALE }), paint(cyl(0.09, 0.12, 0.5, 8), WOOD, { p: [0.95, 0.25, 0.15] })],
    shows: [[0.82, 0.53, 0.1, 0.9, 0.3], [1.08, 0.53, 0.2, 0.9, 1.2]], r: 0.75, top: 1.2, reach: 1.9,
  }),
  basket: () => ({
    free: true,
    parts: [paint(cyl(0.5, 0.4, 0.4, 18), '#c09a66', { p: [0, 0.2, 0], top: '#dcbb86' }), ...[0.12, 0.27].map((y) => paint(ring(0.43 + y * 0.2, 0.025, 22), '#a87f4e', { p: [0, y, 0], r: LAY })), paint(ring(0.5, 0.045, 22), '#e6c791', { p: [0, 0.4, 0], r: LAY }), paint(cyl(0.46, 0.46, 0.02, 18), '#fbf1dc', { p: [0, 0.36, 0] })],
    shows: [[-0.2, 0.36, 0.12, 1, 0], [0.2, 0.36, 0.14, 1, 1], [0, 0.36, -0.2, 1, 2], [0, 0.52, 0.03, 1, 3]], r: 0.5, top: 0.7, reach: 1.7,
  }),
  table: ({ color = '#e59a78' }) => ({
    parts: [paint(box(1.9, 0.1, 0.9), OAK, { p: [0, 0.84, 0], top: PALE }), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(box(0.11, 0.8, 0.11), WOOD, { p: [a * 0.82, 0.4, b * 0.35] })), paint(box(1.3, 0.02, 0.93), color, { p: [0, 0.9, 0] }), ...[-1, 1].map((s) => paint(box(1.3, 0.24, 0.02), color, { p: [0, 0.79, s * 0.46] })), ...[-0.45, 0.45].map((x) => paint(cyl(0.4, 0.34, 0.04, 22), CREAM, { p: [x, 0.93, 0], s: [1, 1, 0.8] }))],
    shows: [[-0.62, 0.95, 0.05, 1, 0.3], [-0.3, 0.95, -0.04, 1, 0.9], [0.3, 0.95, 0.05, 1, 0.2], [0.62, 0.95, -0.03, 1, 1]], box: [1.9, 0.9], top: 0.95, reach: 1.9,
  }),
  plate: ({ h = 0 }) => ({ parts: [paint(cyl(0.38, 0.3, 0.035, 22), CREAM, { p: [0, h + 0.02, 0] })], shows: [[-0.13, h + 0.04, 0.05, 0.95, 0.2], [0.15, h + 0.04, -0.04, 0.95, 1.1]], r: 0, reach: 1.7 }),
  pot: () => ({
    parts: [...[0, 2.1, 4.2].map((a) => paint(cyl(0.04, 0.05, 0.45, 6), IRON, { p: [Math.cos(a) * 0.36, 0.2, Math.sin(a) * 0.36], r: [Math.sin(a) * -0.2, 0, Math.cos(a) * 0.2] })), ...bits(6, 0.25, 0.07, (p, a, i) => paint(ball(0), i % 2 ? '#5e5055' : '#f0813c', { p, s: 0.09, r: [a, 0, a] }), 4),
      paint(new THREE.SphereGeometry(1, 22, 10, 0, 6.2832, Math.PI / 2, Math.PI / 2), '#454c58', { p: [0, 0.82, 0], s: [0.5, 0.48, 0.5], top: '#6b7488' }), paint(ring(0.5, 0.045, 26), '#7b8499', { p: [0, 0.82, 0], r: LAY }), paint(cyl(0.47, 0.47, 0.02, 24), '#efd9ab', { p: [0, 0.78, 0] }), ...[-1, 1].map((s) => paint(ring(0.09, 0.022, 12), '#7b8499', { p: [s * 0.56, 0.8, 0] })), ...bits(8, 0.36, 0.8, (p, a, i) => (i % 2 ? paint(ball(1), '#8fb56b', { p, s: 0.035 }) : paint(new THREE.SphereGeometry(0.08, 12, 6, 0, 6.2832, 0, 1.6), i % 4 ? '#a8683f' : '#c98f5e', { p, r: [0.2, a, 0] })), 5), paint(cyl(0.02, 0.02, 0.6, 6), OAK, { p: [0.2, 1.02, -0.1], r: [0.25, 0, -0.5] })],
    shows: [], r: 0.52, top: 1, reach: 1.7, steam: [0, 0.95, 0],
  }),
  /** 시장 좌판 위에 얹는다. at은 좌판의 가운데 */
  stall: () => ({ parts: [paint(box(1.1, 0.12, 0.5), '#b98a62', { p: [0, 1.42, 0.62], r: [0.25, 0, 0], top: '#dcb384' })], shows: [-0.38, -0.13, 0.13, 0.38].flatMap((x, i) => [[x, 1.5, 0.54, 0.85, i], [x + 0.05, 1.43, 0.75, 0.85, i + 2]]), r: 0, reach: 2.3 }),
  cart: ({ color = '#e0705d' }) => {
    const roof = [];
    for (let i = 0; i < 8; i++) roof.push(paint(box(0.275, 0.05, 1.5), i % 2 ? '#fff8ea' : color, { p: [-0.963 + i * 0.275, 2.34, 0], r: [0.1, 0, 0] }), paint(cyl(0.137, 0.137, 0.05, 12, 1), i % 2 ? '#fff8ea' : color, { p: [-0.963 + i * 0.275, 2.24, 0.74], r: LAY }));
    return {
      parts: [paint(box(1.9, 0.62, 0.95), color, { p: [0, 0.72, 0], top: '#fff2df' }), paint(box(2.05, 0.09, 1.1), OAK, { p: [0, 1.07, 0], top: PALE }), paint(box(1.92, 0.12, 0.97), '#fff8ea', { p: [0, 0.5, 0] }), ...roof,
        ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(cyl(0.035, 0.035, 1.3, 7), '#fff8ea', { p: [a * 0.93, 1.7, b * 0.46] })),
        ...[-1, 1].flatMap((s) => [paint(ring(0.3, 0.045, 22), WOOD, { p: [s * 0.62, 0.34, 0.52] }), paint(ring(0.3, 0.045, 22), WOOD, { p: [s * 0.62, 0.34, -0.52] }), ...[0, 1, 2].map((i) => paint(cyl(0.02, 0.02, 0.58, 5), OAK, { p: [s * 0.62, 0.34, 0.52], r: [0, 0, i * 1.047] })), paint(ball(1), '#f5d480', { p: [s * 0.62, 0.34, 0.56], s: 0.06 })]),
        paint(box(1.2, 0.05, 0.5), IRON, { p: [0, 1.14, 0.12] }), paint(box(0.6, 0.42, 0.35), '#fff2df', { p: [0.6, 1.32, -0.3] }), paint(box(0.5, 0.3, 0.02), color, { p: [0.6, 1.33, -0.12] })],
      shows: spread(4, 1.0, 1.17, 0.14, 1), box: [2.05, 1.15], top: 1.6, reach: 2.1, steam: [-0.2, 1.4, 0.1],
    };
  },
};

/** 음식 자리 하나의 모형. fruit은 따면 하나씩 숨기는 음식들 */
export function buildSpot(spot) {
  const look = (LOOKS_AT[spot.look] ?? LOOKS_AT.none)(spot), group = new THREE.Group(), ids = [spot.food].flat(), fruit = [], still = look.parts;
  look.shows.forEach(([x, y, z, s, a], i) => {
    const id = ids[Math.floor((i * ids.length) / look.shows.length)];
    if (!spot.grow) { still.push(...parts(id).map((g) => g.scale(s, s, s).rotateY(a).translate(x, y, z))); return; }
    const m = foodMesh(id);
    m.position.set(x, y, z); m.rotation.y = a; m.scale.setScalar(s);
    group.add(m); fruit.push(m);
  });
  if (still.length) { const m = new THREE.Mesh(merge(still), paintMat); m.castShadow = m.receiveShadow = true; group.add(m); }
  return { group, fruit, look };
}
