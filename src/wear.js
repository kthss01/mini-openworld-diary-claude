import * as THREE from 'three';
import { toon } from './util.js';
import { part, pivot, sph } from './looks.js';

// 입고 쓰고 드는 것들. 모두 이 게임을 위해 새로 디자인했고, 어느 캐릭터에게나 맞는다.
// 입은 모습은 여섯 글자로 적는다: 칸마다 한 글자, 0은 빈칸, 그다음은 목록의 차례(36진수). 친구에게도 이 글자를 보내므로 새 물건은 칸의 맨 뒤에 더한다.
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 22, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
const cone = (r, h, n = 18) => new THREE.ConeGeometry(r, h, n);
const ring = (r, t, arc = 6.2832, n = 26) => new THREE.TorusGeometry(r, t, 8, n, arc);
const dome = (to = Math.PI / 2, from = 0) => new THREE.SphereGeometry(1, 28, 12, 0, 6.2832, from, to - from);
const flat = (points) => { const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }); };
const starShape = (r) => flat(Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, q = i % 2 ? r * 0.48 : r; return [Math.sin(a) * q, Math.cos(a) * q]; }));
const heartShape = (r) => flat(Array.from({ length: 26 }, (_, i) => { const t = (i / 26) * 6.2832; return [(16 * Math.sin(t) ** 3 * r) / 17, ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * r) / 17]; }));
const LAY = [Math.PI / 2, 0, 0];
const both = {}; const two = (c) => (both[c] ??= toon({ color: c, side: THREE.DoubleSide }));
const clear = new THREE.MeshToonMaterial({ color: '#cfeaf5', transparent: true, opacity: 0.45, depthWrite: false });

/** 옷: 몸을 감싸는 띠들 [색, 위, 아래]와 소매. 몸의 크기는 캐릭터마다 다르다. */
function shirt(h, P, bands, { sleeve = bands[0][0], cuff = null, fat = 1.1, skirt = null } = {}) {
  const [a, b, c] = h.body.children[0].scale.toArray().map((v) => v * fat);
  for (const [color, from, to] of bands) P(h.body, dome(to, from), two(color), [0, 0, 0], [a, b, c]);
  if (sleeve) h.arms.forEach((arm, i) => { const s = i ? 1 : -1; P(arm, new THREE.CapsuleGeometry(0.115, 0.13, 5, 12), sleeve, [s * 0.03, -0.09, 0], 1, [0, 0, s * 0.3]); if (cuff) P(arm, ring(0.105, 0.025), cuff, [s * 0.065, -0.2, 0], 1, [Math.PI / 2, s * 0.3, 0]); });
  if (skirt) P(h.body, cyl(a * 0.96, a * 1.2, 0.3, 28, true), two(skirt), [0, -0.27, 0], [1, 1, c / a]);
  return [a, b, c];
}
/** 두 눈 앞에 하나씩 */
const lenses = (h, P, make) => h.eyes.forEach((e, i) => { const g = pivot(h.head, e.position.toArray()); g.rotation.y = (i ? 1 : -1) * 0.3; h.worn.push(g); make(g, i ? 1 : -1); });
const bridge = (h, P, c) => { const e = h.eyes[1].position; P(h.head, new THREE.CapsuleGeometry(0.014, Math.max(0.02, e.x * 2 - 0.24), 3, 8), c, [0, e.y + 0.02, e.z + 0.085], 1, [0, 0, Math.PI / 2]); for (const s of [-1, 1]) P(h.head, new THREE.CapsuleGeometry(0.013, 0.24, 3, 8), c, [s * (e.x + 0.18), e.y + 0.03, e.z - 0.1], 1, [Math.PI / 2, 0, s * -0.35]); };
const boots = (h, P, make) => h.legs.forEach((l, i) => make(l, i ? 1 : -1));
/** 등에 메는 것이 놓이는 곳 */
const BACK = [0, 0.08, -0.42];
/** 오른손 자리 */
const HAND = [0.42, 0.74, 0.36];
const stick = (P, g, l, c, r = 0.016) => P(g, cyl(r, r, l, 8), c, [0, l / 2 - 0.12, 0]);

export const SLOTS = [
  { id: 'hat', name: '모자', shop: 'clothes', items: [
    { name: '밀짚모자', price: 6000, line: '햇볕 냄새가 나요', build(h, P, g) { P(g, cyl(0.62, 0.66, 0.045, 32), '#e9c46c', [0, 0.0, 0]); P(g, dome(), '#f3d684', [0, 0, 0], [0.33, 0.27, 0.33]); P(g, cyl(0.335, 0.345, 0.075), '#d65f4c', [0, 0.05, 0]); } },
    { name: '동네 야구모자', price: 7000, line: '챙을 앞으로, 마음도 앞으로', build(h, P, g) { P(g, dome(1.62), '#4f74ad', [0, -0.05, -0.02], [0.4, 0.32, 0.4]); P(g, cyl(0.3, 0.32, 0.035, 24), '#d65f4c', [0, 0.0, 0.32], [1, 1, 0.95]); P(g, sph, '#fffaf0', [0, 0.27, -0.02], 0.035); P(g, starShape(0.09), '#ffe08a', [0, 0.1, 0.34], 1, [-0.35, 0, 0]); } },
    { name: '방울 털모자', price: 9000, line: '귀까지 따끈따끈', build(h, P, g) { P(g, dome(1.6), '#d65f4c', [0, -0.05, -0.02], [0.41, 0.36, 0.41]); P(g, ring(0.39, 0.06), '#fffaf0', [0, -0.05, -0.02], 1, LAY); P(g, sph, '#fffaf0', [0, 0.36, -0.02], 0.11); for (const a of [0, 1, 2, 3, 4, 5]) P(g, sph, '#fffaf0', [Math.sin(a * 1.047) * 0.37, 0.09, Math.cos(a * 1.047) * 0.37 - 0.02], 0.028); } },
    { name: '화가의 베레모', price: 9000, line: '쓰는 순간 구름이 그림으로', build(h, P, g) { P(g, sph, '#a8465a', [0.05, 0.06, -0.02], [0.43, 0.12, 0.41], [0, 0, -0.16]); P(g, ring(0.3, 0.035), '#7d3143', [0, -0.02, 0], 1, LAY); P(g, cyl(0.018, 0.024, 0.09, 8), '#7d3143', [0.07, 0.2, -0.02]); } },
    { name: '토끼 머리띠', price: 5000, line: '귀가 네 개가 되는 마법', build(h, P, g) { P(g, ring(0.42, 0.024, Math.PI), '#fffaf0', [0, -0.12, 0]); for (const s of [-1, 1]) { P(g, sph, '#fffaf0', [s * 0.14, 0.42, 0], [0.085, 0.27, 0.05], [0, 0, -s * 0.16]); P(g, sph, '#f7b9c6', [s * 0.14, 0.41, 0.03], [0.045, 0.2, 0.03], [0, 0, -s * 0.16]); } } },
    { name: '커다란 리본', price: 5000, line: '오늘의 주인공 표시', build(h, P, g) { for (const s of [-1, 1]) { P(g, cone(0.16, 0.27), '#f2a7b6', [s * 0.17, 0.1, 0.04], [1, 1, 0.55], [0, 0, s * Math.PI / 2]); P(g, cone(0.07, 0.2), '#e58ba0', [s * 0.09, -0.02, 0.08], [1, 1, 0.4], [0.3, 0, s * 0.55]); } P(g, sph, '#e0708a', [0, 0.1, 0.06], [0.07, 0.075, 0.06]); } },
    { name: '선비의 갓', price: 15000, line: '바람도 예의 바르게 지나가요', build(h, P, g) { P(g, cyl(0.7, 0.7, 0.018, 36), '#33303d', [0, 0, 0]); P(g, cyl(0.23, 0.28, 0.36, 24), '#40394a', [0, 0.18, 0]); P(g, cyl(0.285, 0.285, 0.05, 24), '#7b6f90', [0, 0.04, 0]); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) P(g, sph, i % 2 ? '#e2b04e' : '#a8465a', [s * (0.4 - i * 0.012), -0.07 - i * 0.075, 0.12 + i * 0.03], 0.024); } },
    { name: '꼬마 요리사 모자', price: 8000, line: '냄새만 맡아도 간이 맞아요', build(h, P, g) { P(g, cyl(0.31, 0.29, 0.2), '#f3ede2', [0, 0.05, 0]); for (let i = 0; i < 6; i++) P(g, sph, '#fffdf8', [Math.sin(i * 1.047) * 0.2, 0.26, Math.cos(i * 1.047) * 0.2], 0.17); P(g, sph, '#fffdf8', [0, 0.32, 0], 0.2); } },
    { name: '배달 헬멧', price: 12000, line: '스쿠터 탈 땐 꼭 써요', build(h, P, g) { P(g, dome(1.72), '#f2b63c', [0, -0.1, -0.02], [0.47, 0.42, 0.47]); P(g, dome(1.72, 1.5), '#fffaf0', [0, -0.1, -0.02], [0.485, 0.43, 0.485]); P(g, box(0.1, 0.05, 0.6), '#fffaf0', [0, 0.28, -0.02], [1, 1, 0.8], [0, 0, 0]); P(g, cyl(0.42, 0.44, 0.04, 26), '#5a5262', [0, 0.0, 0.14], [0.86, 1, 0.92], [0.18, 0, 0]); } },
    { name: '새싹 머리핀', price: 3000, line: '물을 주지 않아도 자라요', build(h, P, g) { P(g, cyl(0.014, 0.018, 0.2, 7), '#6fa556', [0, 0.1, 0]); for (const s of [-1, 1]) P(g, sph, s < 0 ? '#8fc46a' : '#a7d277', [s * 0.1, 0.22, 0], [0.12, 0.03, 0.07], [0, 0, s * 0.45]); } },
    { name: '생일 고깔', price: 4000, line: '날마다 누군가의 생일이니까', build(h, P, g) { P(g, cone(0.23, 0.5, 24), '#7cc2ac', [0, 0.23, 0]); [[0.1, 0.18], [0.24, 0.12], [0.36, 0.07]].forEach(([y, r]) => P(g, ring(r + 0.03, 0.02), '#fffaf0', [0, y, 0], 1, LAY)); P(g, sph, '#ffe08a', [0, 0.5, 0], 0.07); } },
    { name: '작은 왕관', price: 30000, line: '무겁지만 고개는 가볍게', build(h, P, g) { P(g, cyl(0.29, 0.27, 0.13, 26, true), two('#e8b53c'), [0, 0.05, 0]); for (let i = 0; i < 7; i++) { const a = i * 0.8976; P(g, cone(0.075, 0.16, 4), '#e8b53c', [Math.sin(a) * 0.275, 0.17, Math.cos(a) * 0.275], [1, 1, 0.4], [0, a, 0]); P(g, sph, ['#d65f4c', '#5b8fc9', '#7cc2ac'][i % 3], [Math.sin(a) * 0.29, 0.06, Math.cos(a) * 0.29], 0.036); } } },
  ] },
  { id: 'face', name: '안경', shop: 'goods', items: [
    { name: '동그란 안경', price: 5000, line: '간판 글씨가 또렷해져요', build(h, P) { lenses(h, P, (g) => { P(g, ring(0.115, 0.017), '#5a4238', [0, 0, 0.085]); P(g, cyl(0.105, 0.105, 0.008, 22), clear, [0, 0, 0.085], 1, LAY); }); bridge(h, P, '#5a4238'); } },
    { name: '까만 선글라스', price: 8000, line: '비밀 산책 중', build(h, P) { lenses(h, P, (g) => { P(g, sph, '#33303d', [0, -0.01, 0.08], [0.135, 0.105, 0.035]); P(g, sph, '#7b8499', [-0.04, 0.035, 0.108], [0.035, 0.018, 0.01], [0, 0, 0.5]); }); bridge(h, P, '#33303d'); } },
    { name: '하트 안경', price: 7000, line: '보는 것마다 좋아져요', build(h, P) { lenses(h, P, (g) => P(g, heartShape(0.145), '#e8607a', [0, 0.005, 0.07])); bridge(h, P, '#c8435f'); } },
    { name: '별 안경', price: 7000, line: '낮에도 별이 떠요', build(h, P) { lenses(h, P, (g) => P(g, starShape(0.165), '#f5c33c', [0, 0, 0.07])); bridge(h, P, '#d99a2f'); } },
    { name: '물안경', price: 6000, line: '청계천의 물고기와 눈인사', build(h, P) { lenses(h, P, (g) => { P(g, ring(0.125, 0.034), '#3f8fa8', [0, 0, 0.075]); P(g, sph, clear, [0, 0, 0.075], [0.12, 0.12, 0.04]); }); bridge(h, P, '#3f8fa8'); } },
  ] },
  { id: 'top', name: '옷', shop: 'clothes', items: [
    { name: '줄무늬 티셔츠', price: 9000, line: '바다가 없어도 바닷가 기분', build(h, P) { shirt(h, P, [0, 1, 2, 3, 4, 5, 6].map((i) => [i % 2 ? '#4f74ad' : '#fffaf0', 0.4 + i * 0.22, 0.62 + i * 0.22]), { sleeve: '#fffaf0', cuff: '#4f74ad' }); } },
    { name: '노란 비옷', price: 14000, line: '비가 오기를 기다리게 돼요', build(h, P) { const [, , c] = shirt(h, P, [['#f5c33c', 0.35, 1.85]], { sleeve: '#f5c33c', cuff: '#ffe08a', fat: 1.13, skirt: '#f5c33c' }); for (const y of [0.16, 0.02, -0.12]) P(h.body, sph, '#4f74ad', [0, y, c * Math.sqrt(1 - (y / 0.52) ** 2) + 0.005], [0.03, 0.03, 0.02]); P(h.body, ring(0.3, 0.07), '#ffd75e', [0, 0.36, -0.02], 1, [Math.PI / 2 + 0.15, 0, 0]); } },
    { name: '청 멜빵바지', price: 13000, line: '주머니에 도토리가 들어가요', build(h, P) { const [, , c] = shirt(h, P, [['#fffaf0', 0.4, 1.35], ['#5b7fb5', 1.35, 2.35]], { sleeve: '#fffaf0', fat: 1.1 }); P(h.body, box(0.36, 0.27, 0.05), '#5b7fb5', [0, 0.1, c * 0.985], 1, [-0.24, 0, 0]); P(h.body, box(0.17, 0.12, 0.03), '#6f95cd', [0, 0.08, c * 0.985 + 0.035], 1, [-0.24, 0, 0]); for (const s of [-1, 1]) { P(h.body, new THREE.CapsuleGeometry(0.03, 0.2, 3, 8), '#5b7fb5', [s * 0.17, 0.32, c * 0.76], 1, [-0.95, 0, s * -0.1]); P(h.body, sph, '#e2b04e', [s * 0.14, 0.215, c * 0.99], 0.028); } } },
    { name: '색동 저고리', price: 18000, line: '설날이 아니어도 고운 날', build(h, P) { const [, , c] = shirt(h, P, [['#f7d9e2', 0.4, 1.5]], { sleeve: null, fat: 1.12 }); const hues = ['#d65f4c', '#f5c33c', '#5b8fc9', '#7cc2ac', '#f2a7b6']; h.arms.forEach((arm, i) => { const s = i ? 1 : -1; hues.forEach((q, k) => P(arm, cyl(0.115, 0.12, 0.052, 16), q, [s * (0.015 + k * 0.014), -0.0 - k * 0.05, 0], 1, [0, 0, s * 0.3])); }); P(h.body, ring(0.27, 0.045), '#fffaf0', [0, 0.36, 0.02], 1, [Math.PI / 2 + 0.2, 0, 0]); for (const [x, y, r] of [[0.05, 0.05, 0.12], [-0.03, 0.0, -0.18]]) P(h.body, box(0.06, 0.34, 0.025), '#a8465a', [x, y, c + 0.012], 1, [0, 0, r]); P(h.body, box(0.15, 0.07, 0.04), '#a8465a', [0, 0.2, c * 0.95], 1, [-0.2, 0, 0.2]); } },
    { name: '포근한 후드티', price: 15000, line: '주머니 속이 제일 따뜻해요', build(h, P) { const [, , c] = shirt(h, P, [['#8fb98a', 0.35, 2.0]], { sleeve: '#8fb98a', cuff: '#6f9d6c', fat: 1.13 }); P(h.body, sph, '#6f9d6c', [0, 0.32, -0.27], [0.29, 0.17, 0.15]); P(h.body, ring(0.29, 0.065), '#a7cf9f', [0, 0.36, 0], 1, [Math.PI / 2 + 0.12, 0, 0]); P(h.body, sph, '#7aa876', [0, -0.12, c * 0.88], [0.22, 0.12, 0.08]); for (const s of [-1, 1]) P(h.body, cyl(0.012, 0.012, 0.17, 6), '#fffaf0', [s * 0.07, 0.21, c * 0.95], 1, [-0.3, 0, 0]); } },
    { name: '가게 앞치마', price: 8000, line: '어서 오세요, 하고 말하고 싶어져요', keep: true, build(h, P) { const [a, , c] = h.body.children[0].scale.toArray(); P(h.body, new THREE.SphereGeometry(1, 20, 14, Math.PI * 0.18, Math.PI * 0.64, 0.95, 1.35), two('#c8523f'), [0, 0, 0], [a * 1.12, 0.52, c * 1.14]); P(h.body, ring(a * 1.05, 0.022), '#fffaf0', [0, 0.02, 0], [1, c / a, 1], LAY); P(h.body, starShape(0.09), '#ffe08a', [0, 0.1, c * 1.09], 1, [-0.12, 0, 0]); } },
    { name: '영웅 망토', price: 16000, line: '달릴 때 가장 멋져요', keep: true, build(h, P) { P(h.body, new THREE.CylinderGeometry(0.3, 0.62, 0.8, 26, 1, true, Math.PI * 0.62, Math.PI * 0.76), two('#d6483c'), [0, -0.02, 0], [1, 1, 0.95]); P(h.body, ring(0.31, 0.05), '#f5c33c', [0, 0.36, 0.01], 1, LAY); P(h.body, sph, '#ffe08a', [0, 0.3, 0.33], [0.06, 0.06, 0.035]); } },
    { name: '빨간 목도리', price: 6000, line: '첫눈을 기다리는 색', keep: true, build(h, P) { P(h.body, ring(0.31, 0.085), '#d65f4c', [0, 0.35, 0.01], 1, LAY); P(h.body, box(0.15, 0.34, 0.07), '#d65f4c', [0.19, 0.13, 0.36], 1, [-0.1, 0.3, 0.05]); for (const y of [0.05, 0.13]) P(h.body, box(0.155, 0.035, 0.075), '#fffaf0', [0.19, y, 0.36 + (0.13 - y) * 0.1], 1, [-0.1, 0.3, 0.05]); } },
  ] },
  { id: 'shoes', name: '신발', shop: 'clothes', items: [
    { name: '빨간 장화', price: 7000, line: '웅덩이를 찾아다니게 돼요', build(h, P) { boots(h, P, (l) => { P(l, sph, '#d6483c', [0, -0.225, 0.055], [0.155, 0.095, 0.2]); P(l, cyl(0.15, 0.14, 0.17, 18), '#d6483c', [0, -0.1, -0.01]); P(l, ring(0.15, 0.022), '#f39a80', [0, -0.02, -0.01], 1, LAY); }); } },
    { name: '하늘 운동화', price: 9000, line: '한 걸음이 반 걸음 더 커요', build(h, P) { boots(h, P, (l) => { P(l, sph, '#7fb2e0', [0, -0.215, 0.055], [0.15, 0.095, 0.195]); P(l, sph, '#ffffff', [0, -0.27, 0.055], [0.158, 0.035, 0.205]); for (const z of [0.1, 0.15]) P(l, box(0.1, 0.014, 0.018), '#ffffff', [0, -0.125 - (z - 0.1) * 0.5, z], 1, [0.4, 0, 0]); }); } },
    { name: '꽃 고무신', price: 6000, line: '벗어 두면 배가 되어요', build(h, P) { boots(h, P, (l) => { P(l, sph, '#f7f3ea', [0, -0.24, 0.06], [0.15, 0.065, 0.2]); P(l, cone(0.04, 0.09, 10), '#f7f3ea', [0, -0.215, 0.255], 1, [0.9, 0, 0]); for (const [x, z] of [[0, 0], [0.032, 0], [-0.032, 0], [0, 0.032], [0, -0.032]]) P(l, sph, x || z ? '#f2a7b6' : '#ffe08a', [x, -0.18, 0.16 + z], 0.02); }); } },
    { name: '토끼 슬리퍼', price: 8000, line: '걸을 때마다 귀가 까딱', build(h, P) { boots(h, P, (l) => { P(l, sph, '#fbdce3', [0, -0.215, 0.07], [0.16, 0.1, 0.205]); for (const s of [-1, 1]) { P(l, sph, '#fbdce3', [s * 0.06, -0.09, 0.09], [0.035, 0.105, 0.025], [-0.45, 0, -s * 0.2]); P(l, sph, '#40394a', [s * 0.05, -0.18, 0.245], 0.014); } P(l, sph, '#f2869c', [0, -0.205, 0.272], [0.018, 0.013, 0.012]); }); } },
    { name: '바퀴 달린 신', price: 16000, line: '또르르, 마음이 먼저 굴러가요', build(h, P) { boots(h, P, (l) => { P(l, sph, '#7cc2ac', [0, -0.185, 0.045], [0.145, 0.1, 0.19]); P(l, cyl(0.14, 0.135, 0.13, 18), '#7cc2ac', [0, -0.09, -0.01]); P(l, box(0.18, 0.03, 0.34), '#fffaf0', [0, -0.245, 0.05]); for (const x of [-0.075, 0.075]) for (const z of [-0.07, 0.17]) P(l, cyl(0.045, 0.045, 0.04, 12), '#f2b63c', [x, -0.275, z], 1, [0, 0, Math.PI / 2]); }); } },
  ] },
  { id: 'back', name: '등', shop: 'goods', items: [
    { name: '노란 책가방', price: 12000, line: '숙제는 넣지 않았어요', build(h, P, g) { P(g, box(0.5, 0.5, 0.22), '#f5c33c', [0, 0, -0.06]); P(g, box(0.52, 0.27, 0.25), '#ffdc6e', [0, 0.13, -0.06]); for (const s of [-1, 1]) P(g, box(0.06, 0.12, 0.03), '#c8523f', [s * 0.13, 0.0, -0.19]); P(g, ring(0.07, 0.018, Math.PI), '#c8523f', [0, 0.26, -0.06]); } },
    { name: '하얀 날개', price: 25000, line: '날지는 못해도 기분은 둥실', build(h, P, g) { for (const s of [-1, 1]) [[0.24, 0.2, 0.3, 0.13, 0.75], [0.33, 0.04, 0.27, 0.11, 0.25], [0.29, -0.11, 0.2, 0.09, -0.25]].forEach(([x, y, a, b, r]) => P(g, sph, '#fffdf8', [s * x, y, -0.03], [a, b, 0.05], [0, s * 0.35, s * r])); } },
    { name: '나비 날개', price: 22000, line: '꽃밭에서 인기가 많아져요', build(h, P, g) { for (const s of [-1, 1]) { P(g, sph, '#f2a03c', [s * 0.33, 0.2, -0.03], [0.32, 0.25, 0.03], [0, s * 0.3, s * 0.45]); P(g, sph, '#ffd98a', [s * 0.36, 0.22, -0.045], [0.18, 0.14, 0.035], [0, s * 0.3, s * 0.45]); P(g, sph, '#e0705d', [s * 0.26, -0.13, -0.03], [0.21, 0.18, 0.03], [0, s * 0.3, -s * 0.4]); P(g, sph, '#fffaf0', [s * 0.5, 0.3, -0.05], 0.04); } P(g, new THREE.CapsuleGeometry(0.045, 0.32, 4, 10), '#5a4238', [0, 0.03, 0]); } },
    { name: '거북이 등딱지', price: 14000, line: '서두르지 않아도 괜찮아요', build(h, P, g) { P(g, sph, '#6fa556', [0, 0, -0.02], [0.36, 0.4, 0.2]); P(g, ring(0.36, 0.05), '#f3dfae', [0, 0, 0], [1, 1.1, 1]); for (const [x, y] of [[0, 0], [0, 0.21], [0, -0.21], [0.19, 0.1], [-0.19, 0.1], [0.19, -0.1], [-0.19, -0.1]]) P(g, cyl(0.075, 0.09, 0.05, 6), '#8fc46a', [x, y, -0.02 - 0.19 * Math.sqrt(1 - (x / 0.4) ** 2 - (y / 0.44) ** 2)], 1, [Math.PI / 2 - y * 1.4, 0, x * 1.4]); } },
    { name: '작은 기타', price: 20000, line: '세 줄이면 충분해요', build(h, P, g) { const q = pivot(g, [0, 0, -0.04]); q.rotation.z = -0.7; P(q, sph, '#c98a4e', [0, -0.16, 0], [0.23, 0.2, 0.075]); P(q, sph, '#c98a4e', [0, 0.05, 0], [0.17, 0.15, 0.07]); P(q, cyl(0.065, 0.065, 0.02, 18), '#5a4238', [0, -0.03, -0.068], 1, LAY); P(q, box(0.06, 0.5, 0.04), '#7a4f35', [0, 0.36, -0.01]); P(q, box(0.11, 0.13, 0.045), '#5a4238', [0, 0.64, -0.01]); for (const x of [-0.015, 0, 0.015]) P(q, box(0.004, 0.72, 0.004), '#fffaf0', [x, 0.2, -0.078]); } },
  ] },
  { id: 'hand', name: '손', shop: 'goods', items: [
    { name: '빨간 풍선', price: 3000, line: '놓치지 않게 꼭', build(h, P, g) { P(g, cyl(0.006, 0.006, 1.1, 5), '#fffaf0', [0, 0.45, 0]); P(g, sph, '#d6483c', [0, 1.24, 0], [0.25, 0.3, 0.25]); P(g, sph, '#f7a898', [-0.08, 1.35, 0.17], [0.05, 0.08, 0.03], [0, 0, 0.4]); P(g, cone(0.045, 0.06, 8), '#b93a30', [0, 0.95, 0]); } },
    { name: '솜사탕', price: 2500, line: '구름을 빌려 왔어요', build(h, P, g) { stick(P, g, 0.42, '#fffaf0'); for (const [x, y, z, r] of [[0, 0.42, 0, 0.18], [0.1, 0.5, 0.03, 0.13], [-0.1, 0.5, -0.02, 0.13], [0, 0.6, 0, 0.14], [0.02, 0.48, 0.11, 0.12]]) P(g, sph, y > 0.55 ? '#fbdce3' : '#f7b9c6', [x, y, z], r); } },
    { name: '꽃다발', price: 5000, line: '누구에게 줄까요?', build(h, P, g) { P(g, cone(0.17, 0.4, 16), '#fbe3b0', [0, 0.05, 0], 1, [Math.PI, 0, 0]); P(g, ring(0.09, 0.025), '#d65f4c', [0, -0.03, 0], 1, LAY); [['#f2a7b6', 0, 0.3, 0], ['#ffe08a', 0.11, 0.27, 0.03], ['#fffaf0', -0.11, 0.27, 0.03], ['#d65f4c', 0.04, 0.26, 0.11], ['#b79ad6', -0.05, 0.27, -0.1]].forEach(([c, x, y, z]) => { for (let i = 0; i < 5; i++) P(g, sph, c, [x + Math.sin(i * 1.257) * 0.045, y, z + Math.cos(i * 1.257) * 0.045], [0.034, 0.025, 0.034]); P(g, sph, '#f2b63c', [x, y + 0.02, z], 0.022); }); } },
    { name: '파란 우산', price: 8000, line: '맑은 날에는 그늘이 돼요', build(h, P, g) { P(g, cyl(0.016, 0.016, 1.35, 8), '#8a6a4a', [-0.1, 0.55, -0.08]); P(g, ring(0.055, 0.016, Math.PI), '#8a6a4a', [-0.045, -0.12, -0.08], 1, [Math.PI, 0, 0]); for (let i = 0; i < 8; i++) P(g, new THREE.SphereGeometry(1, 5, 8, (i / 8) * 6.2832, 0.7854, 0, 1.25), two(i % 2 ? '#fffaf0' : '#5b8fc9'), [-0.1, 0.84, -0.08], [0.82, 0.42, 0.82]); P(g, sph, '#5b8fc9', [-0.1, 1.28, -0.08], 0.03); } },
    { name: '별 요술봉', price: 10000, line: '소원은 하루에 하나씩', build(h, P, g) { stick(P, g, 0.5, '#f2a7b6', 0.02); P(g, starShape(0.17), '#ffd75e', [0, 0.52, -0.015]); for (const s of [-1, 1]) P(g, cone(0.05, 0.16, 8), '#fffaf0', [s * 0.07, 0.36, 0], [1, 1, 0.4], [0, 0, s * 2.4]); } },
    { name: '둥근 부채', price: 4000, line: '살랑, 한 번에 여름이 물러나요', build(h, P, g) { stick(P, g, 0.3, '#a5795a', 0.02); P(g, cyl(0.21, 0.21, 0.016, 28), '#fff6e4', [0, 0.38, 0], 1, LAY); P(g, ring(0.21, 0.016), '#a5795a', [0, 0.38, 0]); P(g, sph, '#d65f4c', [0, 0.4, 0.004], [0.09, 0.09, 0.012]); P(g, sph, '#4f74ad', [0, 0.355, 0.006], [0.09, 0.045, 0.012]); } },
    { name: '작은 등불', price: 9000, line: '밤 골목이 다정해져요', build(h, P, g) { P(g, cyl(0.014, 0.014, 0.5, 6), '#8a6a4a', [0, 0.1, 0.08], 1, [0.9, 0, 0]); P(g, cyl(0.1, 0.12, 0.22, 8), new THREE.MeshBasicMaterial({ color: '#ffd98a' }), [0, 0.06, 0.29]); for (const y of [0.18, -0.06]) P(g, cyl(0.13, 0.13, 0.03, 8), '#a8465a', [0, y, 0.29]); } },
  ] },
];
const EMPTY = '0'.repeat(SLOTS.length);

/** 받은 글자를 다듬는다. 모르는 물건은 빈칸으로, 아무것도 없으면 '' */
export function readWear(t) {
  const code = SLOTS.map((s, i) => { const n = Number.parseInt(String(t ?? '')[i] ?? '0', 36); return n > 0 && n <= s.items.length ? n.toString(36) : '0'; }).join('');
  return code === EMPTY ? '' : code;
}
/** 그 칸에 입은 물건의 번호 (0이면 없음) */
export const wornAt = (code, slot) => Number.parseInt(code?.[slot] ?? '0', 36) || 0;
export const withItem = (code, slot, n) => { const c = [...(code || EMPTY)]; c[slot] = n.toString(36); return readWear(c.join('')); };

/** 캐릭터에게 입힌다. hero.worn에 만든 것들을 적어 두었다가 벗길 때 치운다. */
export function putOn(hero, code) {
  const { body, head, rig, look } = hero;
  const P = (parent, geo, m, p, s, r) => { const o = part(parent, geo, m, p, s, r); hero.worn.push(o); return o; };
  const spot = (parent, p) => { const g = pivot(parent, p); hero.worn.push(g); return g; };
  const pick = SLOTS.map((s, i) => s.items[wornAt(code, i) - 1]), [hat, face, top, shoes, back, hand] = pick;
  body.children.forEach((o, i) => { if (o.isMesh && i) o.visible = !top || !!top.keep; });
  hero.scarf.visible = !top;
  body.children.forEach((o) => { if (o.name === 'bag') o.visible = !back; });
  hat?.build(hero, P, spot(head, [0, look.crownY - 0.02, 0]));
  face?.build(hero, P);
  top?.build(hero, P);
  shoes?.build(hero, P);
  back?.build(hero, P, spot(body, BACK));
  hero.carry = hand ? spot(rig, HAND) : null;
  hand?.build(hero, P, hero.carry);
  hero.crown.visible = hero.crowned && !hat;
}
