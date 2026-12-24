import * as THREE from 'three';
import { paint } from './util.js';
import { person } from './town-people.js';
import { Hero } from './hero.js';
import { SLOTS } from './wear.js';
import { part } from './looks.js';
import { PLANS, Room, rectShell, doorway, windowAt, chair, plant, pendant, picture, shelf, puffs, next, chime } from './rooms.js';

// 신설동 골목에서 들어갈 수 있는 곳들의 안쪽. 방 가운데가 (0, 0), 문은 -z 쪽 벽, 들어서면 +z를 본다.
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n), ball = (d = 2) => new THREE.IcosahedronGeometry(1, d), ring = (r, q, arc = 6.2832) => new THREE.TorusGeometry(r, q, 6, 20, arc), LAY = [Math.PI / 2, 0, 0];
const OAK = '#c99a6b', PALE = '#dcb384', WOOD = '#9c7355', CREAM = '#fff6e4', STEEL = '#c3c8d2', STEEL2 = '#eceff3', RED = '#d6523f', CORAL = '#e0705d', TEAL = '#3f8a86', MINT = '#7cc2ac', GOLD = '#f0c66a', LEAF = '#5f9a55', LEAF2 = '#a7d277', NAVY = '#4d6fa3', INK = '#40394a';

/** 글씨가 있는 판: 메뉴, 안내문. lines의 첫 줄은 제목 */
function sheet(R, x, y, z, yaw, w, h, lines, { bg = CREAM, fg = '#5a4a50', head = RED, size = 46, frame = OAK } = {}) {
  const cv = document.createElement('canvas'), k = 170;
  cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const draw = () => {
    const g = cv.getContext('2d'), font = (n) => `700 ${n}px Gaegu, "Malgun Gothic", sans-serif`, rows = lines.length + (lines.length > 1 ? 0.35 : 0), step = (cv.height - 24) / rows;
    g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); g.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const y0 = 12 + step * (i + 0.5 + (i ? 0.35 : 0.1)), [a, b] = l.split('|');
      g.fillStyle = i ? fg : head; g.font = font(Math.min(step * (i ? 0.82 : 0.98), i ? size : size * 1.4));
      if (b) { const half = Math.min(cv.width / 2 - 26, size * 4.6); g.textAlign = 'left'; g.fillText(a, cv.width / 2 - half, y0, half * 1.4); g.textAlign = 'right'; g.fillText(b, cv.width / 2 + half, y0); } else { g.textAlign = 'center'; g.fillText(a, cv.width / 2, y0, cv.width - 30); }
    });
    tex.needsUpdate = true;
  };
  draw();
  document.fonts?.load('700 40px Gaegu', '가나').then(draw).catch(() => {});
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: '#f2ece4' }));
  m.position.set(x + Math.sin(yaw) * 0.075, y, z + Math.cos(yaw) * 0.075); m.rotation.y = yaw;
  R.group.add(m);
  if (frame) R.put([paint(box(w + 0.16, h + 0.16, 0.08), frame)], x, z, yaw, y);
  return m;
}
/** 스테인리스 식탁과 동그란 의자 넷 */
function table(R, x, z, { top = STEEL2, seat = RED, w = 1.7, d = 1.05, label = '자리에 앉기', stools = 4 } = {}) {
  R.put([paint(box(w, 0.09, d), top, { p: [0, 0.9, 0], top: '#ffffff' }), paint(box(w + 0.05, 0.05, d + 0.05), STEEL, { p: [0, 0.85, 0] }), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(cyl(0.04, 0.04, 0.86, 8), STEEL, { p: [a * (w / 2 - 0.12), 0.43, b * (d / 2 - 0.12)] })),
    // 수저통, 물병, 휴지
    paint(box(0.3, 0.14, 0.18), OAK, { p: [-w / 2 + 0.24, 1.01, 0] }), ...[0, 1, 2, 3].map((i) => paint(box(0.02, 0.16, 0.02), STEEL, { p: [-w / 2 + 0.15 + i * 0.06, 1.13, 0] })), paint(cyl(0.075, 0.085, 0.3, 12), '#bfe0ea', { p: [w / 2 - 0.2, 1.09, 0.14], top: '#ffffff' })], x, z);
  R.solid(x, z, w, d, 0.95);
  for (const [a, b] of [[-0.42, -1], [0.42, -1], [-0.42, 1], [0.42, 1]].slice(0, stools)) stool(R, x + a, z + b * (d / 2 + 0.42), b > 0 ? Math.PI : 0, seat, label);
}
function stool(R, x, z, yaw, c = RED, label = '의자에 앉기', y = 0.5) {
  R.put([paint(cyl(0.27, 0.27, 0.1, 18), c, { p: [0, y - 0.05, 0] }), paint(cyl(0.05, 0.05, y - 0.1, 8), STEEL, { p: [0, y / 2 - 0.05, 0] }), paint(cyl(0.22, 0.25, 0.05, 16), STEEL, { p: [0, 0.03, 0] })], x, z);
  R.round(x, z, 0.24, y); R.seat(x, z, y, yaw, label, 1.2);
}
/** 주방 조리대. 뒤쪽 벽에 붙고 손님은 -z 쪽에 선다 */
function kitchen(R, x, z, w, front, { top = CREAM } = {}) {
  R.put([paint(box(w, 1, 0.95), front, { p: [0, 0.5, 0] }), paint(box(w + 0.16, 0.1, 1.1), top, { p: [0, 1.05, 0] }), ...Array.from({ length: Math.round(w / 0.9) }, (_, i, a = Math.round(w / 0.9)) => paint(box(w / a - 0.1, 0.72, 0.04), CREAM, { p: [-w / 2 + (i + 0.5) * (w / a), 0.52, -0.49] }))], x, z);
  R.solid(x, z, w + 0.1, 1.05, 1.1);
}
/** 유리문 냉장고 */
function fridge(R, x, z, yaw, w = 1.7, c = STEEL2) {
  const cans = ['#7cc2ac', '#e0705d', '#f0c66a', '#8fb0de', '#f2a7b6', '#ffffff'];
  R.put([paint(box(w, 2.5, 0.75), c, { p: [0, 1.25, 0] }), paint(box(w - 0.1, 0.3, 0.05), NAVY, { p: [0, 2.3, 0.38] }), paint(box(0.06, 1.95, 0.06), STEEL, { p: [0, 1.1, 0.42] }), ...[-1, 1].map((s) => paint(box(0.05, 0.5, 0.06), INK, { p: [s * 0.12, 1.15, 0.44] }))], x, z, yaw);
  R.glow([paint(box(w - 0.16, 1.92, 0.03), '#e3f4f2', { p: [0, 1.1, 0.38] }), ...Array.from({ length: 4 }, (_, j) => Array.from({ length: Math.floor((w - 0.3) / 0.17) }, (_, i) => paint(cyl(0.06, 0.06, 0.26, 9), cans[(i * 2 + j) % 6], { p: [-w / 2 + 0.24 + i * 0.17, 0.32 + j * 0.47, 0.42], s: [1, 1, 0.5] }))).flat()], x, z, yaw);
  R.solid(x, z, w, 0.8, 2.5, { yaw });
}
/** 음식 한 그릇. 시키면 나타났다가 잠시 뒤 비워진다 */
function dish(R, list, x, y, z) { const m = R.moving(list, x, y, z); m.visible = false; let left = 0; R.live.push((dt) => { left -= dt; m.visible = left > 0; }); return (sec = 60) => { left = sec; }; }
const bowl = (c, soup, bits = []) => [paint(cyl(0.21, 0.14, 0.17), c, { p: [0, 0.085, 0] }), paint(cyl(0.185, 0.185, 0.02), soup, { p: [0, 0.165, 0] }), ...bits.map(([col, a, b, s = 0.045]) => paint(ball(1), col, { p: [a, 0.18, b], s: [s, s * 0.5, s] }))];
function clock(R, x, y, z, yaw) {
  R.put([paint(cyl(0.36, 0.36, 0.08, 26), WOOD, { r: LAY }), paint(cyl(0.3, 0.3, 0.1, 26), CREAM, { r: LAY })], x, z, yaw, y);
  const f = new THREE.Group(), hand = (l, w) => { const m = new THREE.Mesh(box(w, l, 0.02).translate(0, l / 2 - 0.03, 0), new THREE.MeshBasicMaterial({ color: INK })); f.add(m); return m; };
  f.position.set(x + Math.sin(yaw) * 0.07, y, z + Math.cos(yaw) * 0.07); f.rotation.y = yaw; R.group.add(f);
  const h = hand(0.18, 0.035), m = hand(0.26, 0.022);
  R.live.push((dt, t, I) => { const q = I.state.hour; h.rotation.z = -(q / 12) * 6.2832; m.rotation.z = -(q % 1) * 6.2832; });
}
/** 가게 안의 이웃. 가까이 가면 돌아보고, 말을 걸면 lines를 차례로 건넨다 */
function host(R, x, z, yaw, [name, kind, wear, ...lines], { y = 0, at = [x, z], r = 1.7 } = {}) {
  const m = person(kind, wear, 1.15), say = next(lines), body = m.userData.body; m.position.set(x, y, z); m.rotation.y = yaw; R.group.add(m); let hop = 0;
  R.live.push((dt, t) => { hop = Math.max(0, hop - dt * 1.6); body.position.y = Math.sin(t * 2.1 + x) * 0.012 + Math.abs(Math.sin(hop * 9)) * hop * 0.16; m.rotation.y = yaw + Math.sin(t * 0.5 + z) * 0.35 * (hop ? 0 : 1); m.rotation.z = Math.sin(t * 1.3 + x) * 0.015; });
  if (!y) R.round(x, z, 0.42, 1.6);
  R.use(at[0], at[1], `${name}${(name.charCodeAt(name.length - 1) - 0xac00) % 28 ? '과' : '와'} 이야기하기`, (I) => { hop = 1; [0, 1, 2].forEach((i) => I.sound.tone(420 + ((i * 7) % 5) * 45, { at: i * 0.09, dur: 0.08, vol: 0.06, type: 'triangle' })); I.toast(name, say()); }, { r });
}
const sizzle = (I, n = 5) => { for (let i = 0; i < n; i++) setTimeout(() => I.sound.puff(2600 + Math.random() * 1200, 0.22, 0.07), i * 160); };

// ── 국밥집 ───────────────────────────
function gukbap() {
  const R = new Room({ w: 12.5, d: 11.5, h: 4.2 });
  rectShell(R, { wall: '#f3e2c7', wallTop: '#fff6e2', low: '#c98f68', trim: '#9c6b4c', floor: ['#d9b48c', '#cfa67c'], roof: '#fdf4e0' });
  doorway(R, RED, false); R.lamp = { p: [0, 3.1, 0.5], color: '#ffc98a', power: 20 };
  kitchen(R, 0, 4.2, 7.6, '#b96551');
  for (const [x, lid] of [[-2.5, 0], [-0.9, 1]]) { // 커다란 솥 둘
    R.put([paint(cyl(0.68, 0.5, 0.62, 22), '#4f4a55', { p: [0, 1.4, 0], top: '#7b7480' }), paint(cyl(0.72, 0.72, 0.07, 22), '#8f8a94', { p: [0, 1.72, 0] }), ...(lid ? [paint(ball(), '#6b6572', { p: [0, 1.75, 0], s: [0.66, 0.2, 0.66], top: '#a9a3b0' }), paint(ball(1), GOLD, { p: [0, 1.99, 0], s: 0.09 })] : [paint(cyl(0.62, 0.62, 0.03, 22), '#f6ead2', { p: [0, 1.74, 0] }), paint(cyl(0.03, 0.03, 0.9, 7), PALE, { p: [0.3, 2, 0.1], r: [0, 0, -0.5] })])], x, 4.25);
  }
  puffs(R, -2.5, 1.85, 4.25, { always: 1, size: 0.24, rise: 1.5 });
  shelf(R, 1.9, 5.45, Math.PI, 3.6, 3, 4, { seed: 51, kind: 'jar', back: '#e8cfae' });
  sheet(R, -2.6, 3.05, 5.68, Math.PI, 3.4, 1.7, ['오늘의 국밥', '소고기국밥|뜨끈', '콩나물국밥|시원', '순대국밥|든든', '깍두기|마음껏'], { size: 40 });
  for (const [x, z] of [[-3.9, 0.9], [-3.9, -2.6], [0, -0.6], [3.9, 0.9], [3.9, -2.6]]) table(R, x, z, { seat: '#c8523f' });
  const serve = dish(R, [...bowl('#40394a', '#f3dcb4', [['#6fae6a', 0.05, 0.04], ['#6fae6a', -0.07, 0.02], ['#b5714f', 0, -0.07, 0.07], ['#c8523f', 0.08, -0.03]]), paint(cyl(0.13, 0.1, 0.1), '#ffffff', { p: [0.42, 0.05, 0.05] }), ...[0, 1, 2, 3].map((i) => paint(box(0.06, 0.06, 0.06), RED, { p: [0.38 + (i % 2) * 0.08, 0.12, 0.02 + Math.floor(i / 2) * 0.07] })), paint(cyl(0.14, 0.1, 0.11), STEEL2, { p: [-0.42, 0.055, 0.04] }), paint(ball(), '#ffffff', { p: [-0.42, 0.11, 0.04], s: [0.12, 0.07, 0.12] })], 2.2, 1.1, 4);
  const hot = puffs(R, 2.2, 1.3, 4, { size: 0.12, spread: 0.1 }), taste = next(['첫 숟가락에 어깨가 내려가고, 둘째 숟가락에 눈이 감겼다.', '밥을 마는 순간, 하루가 조금 넉넉해졌다.', '뚝배기 바닥이 보이자 이모가 말없이 국물을 더 부어 주었다.']);
  R.use(2.2, 3.4, '국밥 한 그릇 먹기', (I) => { serve(70); hot.go(6); I.sound.puff(1100, 0.7, 0.1); chime(I, [392, 523, 659], 0.16); I.toast('국밥 나왔습니다!', taste()); I.eat?.('gukbap'); }, { r: 1.6 });
  // 깍두기 항아리
  R.put([paint(cyl(0.36, 0.28, 0.7, 16), '#8a5240', { p: [0, 0.35, 0], top: '#b97a5c' }), paint(cyl(0.31, 0.31, 0.03, 16), RED, { p: [0, 0.71, 0] }), ...[0, 1, 2, 3, 4, 5].map((i) => paint(box(0.12, 0.1, 0.12), i % 2 ? '#f0674a' : '#f6c8b0', { p: [Math.cos(i) * 0.17, 0.75, Math.sin(i) * 0.17], r: [0, i, 0] }))], 5.4, 3.7); R.round(5.4, 3.7, 0.36, 0.8);
  R.use(5.4, 3.2, '깍두기 더 가져오기', (I) => { for (let i = 0; i < 3; i++) setTimeout(() => I.sound.puff(900, 0.05, 0.16), i * 130); I.toast('아삭, 아삭', '한 조각만 더. 이 말을 다섯 번째 하고 있다.'); }, { r: 1.4 });
  clock(R, 0, 3.4, 5.68, Math.PI);
  windowAt(R, -3.9, 2.35, -5.7, 0, 3, 1.8, 'town'); windowAt(R, 3.9, 2.35, -5.7, 0, 3, 1.8, 'town');
  picture(R, -6.18, 2.5, -0.8, Math.PI / 2, 1.5, 1, [[box(1.5, 0.4, 0.02), '#9ccb80', 0, -0.3], [ball(1), '#e28a4a', 0.35, 0.18, [0.16, 0.16, 0.02]]]); sheet(R, 6.18, 2.5, -0.8, -Math.PI / 2, 1.7, 1, ['물은 셀프', '정은 덤이에요'], { head: TEAL });
  for (const x of [-3.9, 0, 3.9]) pendant(R, x, 3.05, -0.8, RED);
  plant(R, -5.6, -5, 1, CORAL); plant(R, 5.6, -5, 0.9, TEAL);
  host(R, 0.4, 5, Math.PI, ['주방 삼촌', 'raccoon', 'cook', '국자질은 팔이 아니라 마음으로 하는 거야. 팔도 좀 아프고.', '새벽 네 시의 골목은 솥 끓는 소리밖에 없어. 그게 참 좋아.', '한 그릇 더? 밥은 언제든 더 있어.'], { y: 0.3, at: [0.4, 3.4], r: 1.3 });
  return R;
}

// ── 곱창집 ───────────────────────────
function gopchang() {
  const R = new Room({ w: 12, d: 11, h: 4.1 });
  rectShell(R, { wall: '#d9a78c', wallTop: '#f3d3b8', low: '#a8465a', trim: '#7a4a42', floor: ['#b9a79a', '#ad9b8f'], roof: '#ecd8c4' });
  doorway(R, '#a8465a', false); R.lamp = { p: [0, 2.9, 0], color: '#ffb070', power: 22, flicker: true };
  const spots = [[-3.6, -1.7], [3.6, -1.7], [-3.6, 1.9], [0, 0.2], [3.6, 1.9]];
  spots.forEach(([x, z], i) => { // 드럼통 탁자와 내려온 연통
    R.put([paint(cyl(0.45, 0.45, 0.86, 20), ['#c8523f', '#4f8f8a', '#d99a2f', '#c8523f', '#5570b5'][i], { p: [0, 0.43, 0] }), ...[0.2, 0.62].map((y) => paint(ring(0.45, 0.03), '#f3e4c8', { p: [0, y, 0], r: LAY })), paint(cyl(0.88, 0.88, 0.08, 28), STEEL, { p: [0, 0.9, 0], top: STEEL2 }), paint(cyl(0.38, 0.38, 0.05, 22), INK, { p: [0, 0.95, 0] }), ...Array.from({ length: 9 }, (_, k) => paint(new THREE.TorusGeometry(0.06, 0.03, 6, 10, 4.4), k % 3 ? '#d99a5e' : '#b5714f', { p: [Math.cos(k * 2.4) * 0.05 * (2 + (k % 4)), 0.99, Math.sin(k * 2.4) * 0.05 * (2 + (k % 4))], r: [Math.PI / 2, 0, k] })), paint(cyl(0.09, 0.07, 0.05), '#ffffff', { p: [0.6, 0.97, 0.1] }), paint(cyl(0.07, 0.07, 0.02), RED, { p: [0.6, 1, 0.1] })], x, z);
    R.glow([paint(ring(0.3, 0.035), '#ff9a4d', { p: [0, 0.975, 0], r: LAY })], x, z);
    R.put([paint(cyl(0.13, 0.13, 1.7, 14), STEEL, { p: [0, 3.25, 0] }), paint(cyl(0.16, 0.4, 0.3, 18), STEEL, { p: [0, 2.35, 0], top: STEEL2 })], x, z);
    R.round(x, z, 0.8, 0.95);
    for (let k = 0; k < 3; k++) { const a = i + k * 2.09; stool(R, x + Math.cos(a) * 1.35, z + Math.sin(a) * 1.35, Math.atan2(-Math.cos(a), -Math.sin(a)), ['#5570b5', '#d8452f', '#4f8f8a'][k], '불 앞에 앉기'); }
  });
  const smoke = puffs(R, 0, 1.05, 0.2, { always: 0.5, size: 0.16, rise: 1.1, spread: 0.3 }), done = next(['지글지글이 자글자글로 바뀌는 순간이 뒤집을 때다.', '바삭한 끝부분을 서로 양보하다가 결국 식기 전에 반씩 나눴다.', '연기가 내 옷을 좋아한다. 집까지 따라올 모양이다.']);
  R.use(0, -0.9, '곱창 뒤집기', (I) => { smoke.go(5); sizzle(I, 7); I.toast('지글지글!', done()); }, { r: 1.5 });
  kitchen(R, 1.4, 4.3, 5.4, '#8a5f45'); fridge(R, -4.6, 4.9, Math.PI, 2, '#5570b5');
  R.put([...Array.from({ length: 5 }, (_, i) => paint(cyl(0.2, 0.14, 0.12), STEEL2, { p: [-1.8 + i * 0.5, 1.16, 0] })), ...Array.from({ length: 5 }, (_, i) => paint(ball(1), ['#8fc48a', '#f3ead9', RED, '#f0c66a', '#6fae6a'][i], { p: [-1.8 + i * 0.5, 1.24, 0], s: [0.16, 0.08, 0.16] })), paint(box(0.7, 0.4, 0.5), CREAM, { p: [1.6, 1.3, 0], top: '#ffffff' })], 1.4, 4.2);
  R.use(0.2, 3.5, '볶음밥 부탁하기', (I) => { sizzle(I, 4); chime(I, [523, 659, 784], 0.12); I.toast('마무리는 볶음밥', '배부르다던 말은 잠깐 넣어 두었다. 볶음밥 배는 따로 있다.'); I.eat?.('bokkeumbap'); }, { r: 1.5 });
  // 낙서 벽
  sheet(R, 5.93, 2.2, 0.4, -Math.PI / 2, 4.4, 1.9, ['다녀간 손님들', '첫 월급 받은 날, 넷이서', '비 와서 더 맛있었음', '까치도 왔다 감', '내년에도 여기서!'], { bg: '#f6dcc0', head: '#a8465a', size: 40, frame: null });
  R.use(5.2, 0.4, '벽 낙서 읽기', (I) => { I.sound.page(); I.toast('벽에 빼곡한 글씨', '제일 구석에 작게 적혀 있었다. 「여기 앉은 사람, 오늘 수고했어요.」'); }, { r: 1.6 });
  sheet(R, 1.4, 3, 5.43, Math.PI, 4, 1.3, ['오늘 불 좋음', '곱창|구수', '막창|쫄깃', '볶음밥|필수'], { size: 38 });
  windowAt(R, -3.8, 2.3, -5.45, 0, 2.8, 1.7, 'town'); windowAt(R, 3.8, 2.3, -5.45, 0, 2.8, 1.7, 'town'); sheet(R, -5.93, 2.4, -0.6, Math.PI / 2, 2.2, 1.2, ['앞치마 입고', '맛있게!'], { bg: '#f0c66a', head: INK, fg: INK });
  host(R, 2.4, 5, Math.PI, ['불 담당 형님', 'bear', 'cook', '불은 세게, 말은 천천히. 이 집 규칙이야.', '연통이 왜 이렇게 기냐고? 하늘까지 냄새를 배달하거든.'], { y: 0.3, at: [2.4, 3.5], r: 1.2 });
  return R;
}

// ── 분식집 ───────────────────────────
function bunsik() {
  const R = new Room({ w: 11, d: 10, h: 4 });
  rectShell(R, { wall: '#ffe3b8', wallTop: '#fff5dc', low: '#f2a262', trim: '#c9783c', floor: ['#fff3dc', '#f6cfa4'], roof: '#fffaf0', tile: true });
  doorway(R, '#e08a3c', false); R.lamp = { p: [0, 3, 0.5], color: '#ffd09a', power: 18 };
  kitchen(R, -0.6, 3, 7.4, '#e08a3c', { top: STEEL2 });
  const tteok = Array.from({ length: 26 }, (_, i) => paint(cyl(0.05, 0.05, 0.28, 8), i % 4 ? '#f0674a' : '#ffb08c', { p: [-0.62 + (i % 7) * 0.2, 0.1 + (i % 3) * 0.02, -0.26 + Math.floor(i / 7) * 0.17], r: [Math.PI / 2, 0, i * 0.9] }));
  R.put([paint(box(1.7, 0.16, 0.86), STEEL, { p: [0, 0.03, 0] }), paint(box(1.55, 0.04, 0.72), '#d8452f', { p: [0, 0.1, 0] }), ...tteok], -2.9, 3, 0, 1.12);
  R.put([paint(box(1.7, 0.24, 0.86), STEEL, { p: [0, 0.08, 0] }), paint(box(1.55, 0.04, 0.72), '#e6bd7a', { p: [0, 0.2, 0] }), ...Array.from({ length: 9 }, (_, i) => paint(box(0.03, 0.6, 0.03), PALE, { p: [-0.66 + i * 0.165, 0.46, (i % 2) * 0.2 - 0.1] })), ...Array.from({ length: 9 }, (_, i) => paint(box(0.12, 0.28, 0.14), '#f0d19a', { p: [-0.66 + i * 0.165, 0.32, (i % 2) * 0.2 - 0.1], top: '#fff0cc' }))], -0.8, 3, 0, 1.12);
  R.put([paint(box(1.7, 0.08, 0.86), STEEL, { p: [0, 0, 0] }), ...Array.from({ length: 15 }, (_, i) => paint(ball(1), ['#e8a94c', '#d98f3a', '#f2c46a'][i % 3], { p: [-0.62 + (i % 5) * 0.31, 0.13 + (i % 2) * 0.04, -0.24 + Math.floor(i / 5) * 0.24], s: [0.16, 0.08, 0.1], r: [0, i, 0] }))], 1.4, 3, 0, 1.12);
  puffs(R, -2.9, 1.3, 3, { always: 0.8, size: 0.16 }); puffs(R, -0.8, 1.5, 3, { always: 1, size: 0.18, rise: 1.1 });
  const plate = dish(R, [paint(cyl(0.26, 0.2, 0.06), '#8fd6b8', { p: [0, 0.03, 0], top: '#c5f0dc' }), ...[0, 1, 2, 3, 4, 5, 6].map((i) => paint(cyl(0.04, 0.04, 0.2, 8), '#f0674a', { p: [Math.cos(i) * 0.1, 0.09 + (i % 2) * 0.03, Math.sin(i) * 0.1], r: [Math.PI / 2, 0, i * 1.1] })), paint(ball(), '#ffffff', { p: [0.1, 0.12, 0.08], s: [0.07, 0.055, 0.06] })], -2.4, 1.12, 2.45), eat = next(['맵다, 물! 그리고 한 입 더.', '떡 하나에 어묵 하나, 순서를 지켜야 끝까지 공평하다.', '포크 끝에 남은 양념까지 긁어 먹었다. 참새가 부러워했다.']);
  R.use(-2.7, 2.1, '떡볶이 한 접시 먹기', (I) => { plate(50); I.sound.puff(900, 0.3, 0.12); chime(I, [659, 784, 988], 0.12); I.toast('떡볶이 나왔어요', eat()); I.eat?.('tteokbokki'); }, { r: 1.3 });
  R.use(-0.6, 2.1, '어묵 국물 마시기', (I) => { I.sound.puff(700, 0.6, 0.1); I.toast('후후, 호로록', '종이컵이 손난로가 되었다. 국물은 바다에서 온 편지 같았다.'); }, { r: 1.1 });
  R.use(1.4, 2.1, '튀김 고르기', (I) => { sizzle(I, 3); I.toast('김말이로 결정!', '고구마 튀김이 조금 서운해하는 것 같아서 그것도 담았다.'); }, { r: 1.1 });
  sheet(R, -0.6, 2.9, 4.93, Math.PI, 5, 1.6, ['참새네 메뉴', '떡볶이|매콤', '어묵|포근', '튀김|바삭', '순대|쫀득'], { size: 40, head: '#d8452f' });
  for (const [x, z] of [[-3.5, -1], [0.3, 0.3], [3.7, -1.2]]) table(R, x, z, { top: '#ffe08a', seat: '#5f9a55', w: 1.5, d: 0.9 });
  fridge(R, 4.4, 4.4, Math.PI, 1.7, '#f2a7b6');
  // 참새 그림과 숙제 알림장
  picture(R, 5.42, 2.4, 0.6, -Math.PI / 2, 1.3, 1, [[ball(1), '#a5795a', 0, -0.05, [0.3, 0.24, 0.02]], [ball(1), CREAM, 0.03, -0.12, [0.18, 0.13, 0.03]], [ball(1), INK, 0.12, 0.05, [0.03, 0.03, 0.04]]]); sheet(R, -5.42, 2.3, -0.4, Math.PI / 2, 2.4, 1.6, ['단골 이름표', '참새 1호', '참새 2호', '참새 3호 (외상)'], { bg: '#d5ecd9', head: TEAL });
  R.use(-4.7, -0.4, '단골 이름표 읽기', (I) => { I.sound.page(); I.toast('참새 3호, 외상 있음', '세 번째 참새는 떡 부스러기 두 개를 다음 달에 갚기로 했다.'); }, { r: 1.4 });
  windowAt(R, -3.4, 2.3, -4.95, 0, 2.8, 1.7, 'town'); windowAt(R, 3.4, 2.3, -4.95, 0, 2.8, 1.7, 'town');
  for (const x of [-2.6, 0.8]) pendant(R, x, 3, 0.4, '#e08a3c');
  host(R, 2.7, 3.9, Math.PI, ['튀김 삼촌', 'tiger', 'cook', '튀김옷은 얇게, 인심은 두껍게!', '참새들이 자꾸 순대 간을 달라는데, 너무 어른 입맛 아니야?'], { y: 0.3, at: [2.7, 2.2], r: 1.1 });
  return R;
}

// ── 치킨집 ───────────────────────────
function chicken() {
  const R = new Room({ w: 12.5, d: 11, h: 4.3 });
  rectShell(R, { wall: '#cfd9ec', wallTop: '#eef3fb', low: '#4f74ad', trim: '#c08e64', floor: ['#d8b386', '#cda679'], roof: '#fbf6ec' });
  doorway(R, NAVY, false); R.lamp = { p: [0, 3.1, 0], color: '#ffd09a', power: 20 };
  kitchen(R, -1.6, 4, 6.4, '#5570b5', { top: PALE });
  const leg = (x, y, z, a) => [paint(ball(1), '#d98f3a', { p: [x, y, z], s: [0.13, 0.11, 0.11], top: '#f2bd62' }), paint(cyl(0.025, 0.035, 0.16, 7), CREAM, { p: [x + Math.cos(a) * 0.16, y, z - Math.sin(a) * 0.16], r: [0, a, Math.PI / 2] })];
  R.put([paint(box(1.3, 0.5, 0.8), STEEL, { p: [-1.9, 1.35, 0], top: STEEL2 }), paint(box(1.1, 0.04, 0.6), '#f0c66a', { p: [-1.9, 1.6, 0] }), ...[0, 1, 2, 3, 4].flatMap((i) => leg(-2.25 + i * 0.18, 1.64, (i % 2) * 0.2 - 0.1, i)), paint(cyl(0.12, 0.12, 0.9, 12), GOLD, { p: [1.9, 1.55, 0] }), paint(box(0.7, 0.2, 0.24), GOLD, { p: [1.9, 1.95, 0] }), ...[-0.22, 0, 0.22].map((x) => paint(cyl(0.03, 0.03, 0.24, 7), INK, { p: [1.9 + x, 2.14, -0.06] }))], -1.6, 4);
  puffs(R, -3.5, 1.75, 4, { always: 0.9, size: 0.18, rise: 1.2 });
  const half = dish(R, [paint(cyl(0.42, 0.36, 0.05, 22), PALE, { p: [0, 0.025, 0] }), ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.7, q = i < 7 ? 0.24 : 0.07; return leg(Math.cos(a) * q, 0.12 + (i > 6 ? 0.1 : 0), Math.sin(a) * q, a); }).flat(), ...[0, 1, 2, 3].map((i) => paint(ball(1), '#d8452f', { p: [0.1 + i * 0.06, 0.2, -0.1 + i * 0.05], s: [0.09, 0.05, 0.08] }))], -0.6, 1.1, 3.8);
  const bite = next(['바사삭. 옆자리 손님도 돌아볼 만큼 좋은 소리였다.', '다리는 양보하고 날개를 골랐다. 날 수 있을 것 같아서.', '양념 반 후라이드 반. 세상에서 제일 평화로운 협상이다.']);
  R.use(-0.8, 3.2, '반반 치킨 먹기', (I) => { half(60); for (let i = 0; i < 3; i++) setTimeout(() => I.sound.puff(3200, 0.06, 0.2), i * 170); chime(I, [523, 698, 880], 0.14); I.toast('반반 나왔습니다!', bite()); I.eat?.('chicken'); }, { r: 1.4 });
  R.use(-3.5, 3.2, '튀김 소리 듣기', (I) => { sizzle(I, 9); I.toast('타닥타닥, 자글자글', '눈을 감으면 빗소리랑 똑같다. 배가 고파지는 비다.'); }, { r: 1.3 });
  for (const [x, z] of [[-4, -1.6], [-4, 1.3], [0, 0.5], [4, -1.6]]) table(R, x, z, { top: PALE, seat: '#5570b5', w: 1.8 });
  // 벽 텔레비전: 축구 중계
  R.put([paint(box(3, 1.8, 0.12), INK)], 6.14, 1.6, -Math.PI / 2, 2.5); R.glow([paint(box(2.8, 1.6, 0.02), '#7fbf73', { p: [0, 0, 0.07], top: '#a9dc8c' }), paint(box(0.03, 1.6, 0.02), '#ffffff', { p: [0, 0, 0.08] }), paint(ring(0.3, 0.015), '#ffffff', { p: [0, 0, 0.08] }), ...[-1, 1].map((s) => paint(box(0.03, 0.7, 0.02), '#ffffff', { p: [s * 1.2, 0, 0.08] }))], 6.14, 1.6, -Math.PI / 2, 2.5);
  const lit = (c) => new THREE.MeshBasicMaterial({ color: c, fog: false }), dots = Array.from({ length: 8 }, (_, i) => { const m = new THREE.Mesh(ball(1), lit(i % 2 ? '#e0705d' : '#4f74ad')); m.scale.set(0.02, 0.09, 0.07); R.group.add(m); return m; }), goal = new THREE.Mesh(ball(1), lit('#ffffff')); goal.scale.set(0.02, 0.05, 0.05); R.group.add(goal);
  R.live.push((dt, t) => { dots.forEach((m, i) => m.position.set(6.05, 2.5 + Math.sin(t * 0.9 + i * 1.9) * 0.55, 1.6 + Math.cos(t * 0.7 + i * 2.3) * 1.15)); goal.position.set(6.04, 2.5 + Math.sin(t * 1.7) * 0.5, 1.6 + Math.sin(t * 1.1) * 1.2); });
  R.use(4.6, 1.6, '축구 중계 보기', (I) => { I.sound.puff(600, 1.1, 0.14); chime(I, [523, 523, 784], 0.13); I.toast('슛! …골대 옆', '온 가게가 함께 일어났다가 함께 앉았다. 모르는 사람과 손바닥도 마주쳤다.'); }, { r: 1.7 });
  sheet(R, -2.6, 3.05, 5.43, Math.PI, 4.2, 1.5, ['바사삭 차림표', '후라이드|바삭', '양념|달콤', '반반|현명'], { head: '#4f74ad', size: 40 }); fridge(R, 3.6, 4.9, Math.PI, 2, '#5570b5'); clock(R, -6.18, 2.9, 0, Math.PI / 2);
  windowAt(R, -3.9, 2.4, -5.45, 0, 2.8, 1.8, 'town'); windowAt(R, 3.9, 2.4, -5.45, 0, 2.8, 1.8, 'town'); for (const x of [-4, 0, 4]) pendant(R, x, 3.1, -1.6, NAVY);
  plant(R, 5.6, -4.8, 1, CORAL);
  host(R, 1.1, 4.85, Math.PI, ['치킨집 막내', 'dog', 'youth', '저는 무 담당이에요. 무가 없으면 치킨도 없죠.', '방금 골 넣을 뻔했죠? 골대가 조금만 넓었어도!'], { y: 0.3, at: [1.1, 3.3], r: 1.2 });
  return R;
}

// ── 다방 ───────────────────────────
function dabang() {
  const R = new Room({ w: 12.5, d: 11, h: 4.2 });
  rectShell(R, { wall: '#d9b99a', wallTop: '#f0dcc0', low: '#7a5b48', trim: '#5f4638', floor: ['#8f6a50', '#85614a'], roof: '#ecd9bf' });
  doorway(R, '#8a6a52', false); R.lamp = { p: [0, 2.9, 0], color: '#ffb871', power: 22 };
  // 마주 보는 빌로드 의자
  for (const [x, z, c, top] of [[-4, -1.8, '#a8465a', '#cf7285'], [-4, 1.7, '#3f7a6f', '#6fae9e'], [3.9, -1.8, '#3f7a6f', '#6fae9e']]) {
    for (const s of [-1, 1]) { R.put([paint(box(2.2, 0.44, 0.85), c, { p: [0, 0.28, 0], top }), paint(box(2.2, 1.05, 0.26), c, { p: [0, 0.82, -0.36], top }), ...[-0.7, 0, 0.7].map((u) => paint(ball(1), GOLD, { p: [u, 1.02, -0.22], s: 0.035 }))], x, z + s * 1.15, s > 0 ? Math.PI : 0); R.solid(x, z + s * 1.2, 2.2, 0.9, 0.5); for (const u of [-0.5, 0.5]) R.seat(x + u, z + s * 1.05, 0.5, s > 0 ? Math.PI : 0, '푹신한 의자에 앉기', 1.2); }
    R.put([paint(box(1.5, 0.08, 0.75), '#6f4f3c', { p: [0, 0.72, 0], top: '#a5795a' }), paint(cyl(0.08, 0.3, 0.7, 12), '#5f4638', { p: [0, 0.35, 0] }), paint(cyl(0.1, 0.08, 0.1), CREAM, { p: [-0.35, 0.81, 0] }), paint(cyl(0.17, 0.17, 0.02, 18), CREAM, { p: [-0.35, 0.765, 0] }), paint(box(0.2, 0.26, 0.03), '#f0c66a', { p: [0.4, 0.89, 0] })], x, z); R.solid(x, z, 1.5, 0.7, 0.78);
  }
  kitchen(R, -1, 4.1, 6, '#6f4f3c', { top: '#c99a6b' }); shelf(R, -1, 5.2, Math.PI, 5.4, 3, 4, { seed: 71, kind: 'jar', back: '#a5795a' });
  R.put([paint(cyl(0.22, 0.26, 0.36), STEEL, { p: [-1.6, 1.3, 0], top: STEEL2 }), paint(cyl(0.03, 0.05, 0.3, 8), STEEL, { p: [-1.32, 1.38, 0], r: [0, 0, -0.8] }), ...[0.6, 1, 1.4].flatMap((x) => [paint(cyl(0.13, 0.09, 0.14), '#e8d9c0', { p: [x, 1.17, 0], top: '#ffffff' })])], -1, 4);
  puffs(R, -2.3, 1.6, 4, { always: 0.7, size: 0.13 });
  const tea = dish(R, [paint(cyl(0.22, 0.22, 0.03, 20), WOOD, { p: [0, 0.015, 0] }), paint(cyl(0.16, 0.11, 0.18), '#8fb8a0', { p: [0, 0.12, 0], top: '#c9e0cf' }), paint(cyl(0.14, 0.14, 0.02), '#5a3a2c', { p: [0, 0.2, 0] }), paint(ball(1), '#f6b43c', { p: [0, 0.21, 0], s: [0.06, 0.03, 0.06] }), ...[0, 1, 2].map((i) => paint(ball(1), '#e6c48a', { p: [Math.cos(i * 2) * 0.09, 0.21, Math.sin(i * 2) * 0.09], s: 0.022 }))], -0.6, 1.1, 3.75), hot = puffs(R, -0.6, 1.4, 3.75, { size: 0.1, spread: 0.08 });
  const sip = next(['검은 밤에 노란 달이 떠 있다. 저으면 달이 풀리며 새벽이 된다.', '쌉쌀하다가 달다가 고소하다. 할머니의 옛날이야기 같은 맛이다.', '잣을 세 알 건졌다. 오늘 운이 좋다.']);
  R.use(-0.7, 3.2, '쌍화차 주문하기', (I) => { tea(70); hot.go(6); I.sound.puff(1300, 0.6, 0.08); chime(I, [440, 554, 659], 0.3); I.toast('달이 뜬 쌍화차', sip()); I.eat?.('ssanghwa'); }, { r: 1.5 });
  // 어항
  R.put([paint(box(2, 0.85, 0.7), '#6f4f3c', { p: [0, 0.42, 0], top: '#8a6a52' }), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => paint(box(0.06, 1, 0.06), GOLD, { p: [s * 0.95, 1.36, q * 0.3] }))), paint(box(2, 0.1, 0.7), '#8a6a52', { p: [0, 1.88, 0] }), paint(box(1.86, 0.1, 0.56), '#e6cf9a', { p: [0, 0.92, 0] }), ...[-0.6, 0.1, 0.62].map((x, i) => paint(new THREE.ConeGeometry(0.09, 0.5 + i * 0.1, 6), LEAF, { p: [x, 1.2, -0.12], top: LEAF2 }))], 5.7, 2.6, -Math.PI / 2); R.solid(5.7, 2.6, 0.75, 2, 1.95);
  const water = new THREE.Mesh(box(0.58, 0.86, 1.88), new THREE.MeshBasicMaterial({ color: '#8fd6de', transparent: true, opacity: 0.38, depthWrite: false })); water.position.set(5.7, 1.38, 2.6); R.group.add(water);
  const fish = ['#ef8d4a', '#e0705d', '#f5d480', '#ffffff', '#ef8d4a'].map((c, i) => R.moving([paint(ball(1), c, { s: [0.05, 0.07, 0.12], top: '#fff2df' }), paint(new THREE.ConeGeometry(0.07, 0.11, 4), c, { p: [0, 0, -0.15], r: [Math.PI / 2, 0, 0], s: [0.3, 1, 1] })], 5.7, 1.2 + i * 0.12, 2.6));
  let feed = 0; R.live.push((dt, t) => { feed = Math.max(0, feed - dt); fish.forEach((f, i) => { const a = t * (0.4 + i * 0.09) + i * 1.7, up = Math.min(1, feed); f.position.set(5.6 + Math.sin(a * 1.7) * 0.14, THREE.MathUtils.lerp(1.12 + i * 0.12 + Math.sin(a * 2) * 0.05, 1.7 - i * 0.03, up), 2.6 + Math.sin(a) * 0.7); f.rotation.y = Math.cos(a) > 0 ? 0 : Math.PI; }); });
  R.use(4.8, 2.6, '금붕어 밥 주기', (I) => { feed = 7; [880, 988, 784].forEach((f, i) => I.sound.tone(f, { at: i * 0.12, dur: 0.12, vol: 0.05, to: f * 1.4 })); I.toast('뻐끔, 뻐끔', '다섯 마리가 한꺼번에 인사했다. 밥 때문만은 아니라고 믿는다.'); }, { r: 1.5 });
  // 전축
  R.put([paint(box(1.7, 0.85, 0.7), '#6f4f3c', { p: [0, 0.42, 0], top: '#a5795a' }), paint(box(1, 0.14, 0.62), WOOD, { p: [0, 0.92, 0] }), ...[-1, 1].map((s) => paint(box(0.55, 1, 0.5), '#8a6a52', { p: [s * 1.2, 0.5, 0] })), ...[-1, 1].flatMap((s) => [paint(cyl(0.18, 0.18, 0.05, 18), INK, { p: [s * 1.2, 0.38, 0.25], r: LAY }), paint(cyl(0.1, 0.1, 0.05, 14), INK, { p: [s * 1.2, 0.76, 0.25], r: LAY })]), paint(box(0.04, 0.04, 0.34), STEEL, { p: [0.4, 1.05, 0.05], r: [0, -0.5, 0] })], 4, 4.9, Math.PI); R.solid(4, 4.9, 3, 0.75, 1);
  const disc = R.moving([paint(cyl(0.29, 0.29, 0.02, 26), INK), paint(cyl(0.1, 0.1, 0.03, 18), CORAL), paint(box(0.05, 0.035, 0.02), CREAM, { p: [0.06, 0.005, 0] })], 4, 1.02, 4.9);
  let play = 0; R.live.push((dt) => { play = Math.max(0, play - dt); if (play) disc.rotation.y += dt * 3.4; });
  const songs = next([['느린 왈츠', [392, 494, 587, 494, 440, 523, 659, 523, 392, 494, 587, 784], '바늘이 지나간 자리마다 노란 불빛이 번졌다.'], ['비 오는 골목', [440, 523, 659, 587, 523, 440, 392, 440, 523, 587, 523, 440], '지직거리는 소리까지 노래의 일부다.']]);
  R.use(4, 4.1, '음반 틀기', (I) => { if (play) return; play = 5; const [n, notes, text] = songs(); I.sound.puff(3000, 0.5, 0.05); chime(I, notes, 0.4, 0.045); I.toast(`♪ ${n}`, text); }, { r: 1.6 });
  sheet(R, -6.18, 2.6, 0, Math.PI / 2, 2, 1.5, ['옥이네 차림', '쌍화차|진함', '유자차|새콤', '커피|둘둘둘'], { bg: '#f3e2c0', head: '#8a5240' });
  windowAt(R, -3.9, 2.35, -5.45, 0, 3, 1.8, 'town', '#8a6a52'); windowAt(R, 3.9, 2.35, -5.45, 0, 3, 1.8, 'town', '#8a6a52'); for (const [x, z] of [[-4, -1.8], [-4, 1.7], [3.9, -1.8], [0, 0.6]]) pendant(R, x, 2.9, z, '#d99a2f');
  plant(R, 5.6, -4.9, 1.1, '#8a6a52'); plant(R, -5.7, -4.9, 1, '#a8465a');
  host(R, 1.4, 4.85, Math.PI, ['다방 단골 디제이', 'fox', 'youth', '신청곡은 냅킨에 적어 주세요. 답장은 노래로 할게요.', '이 음반, 저보다 나이가 많아요. 그래서 존댓말로 틀어요.'], { y: 0.3, at: [1.4, 3.3], r: 1.1 }); host(R, -1.2, -0.2, 0.5, ['신문 읽는 할아버지', 'tiger', 'grandpa', '여긴 사십 년째 같은 자리야. 의자가 나를 기억해.', '커피는 둘 둘 둘. 자네도 언젠가 알게 돼.']);
  return R;
}

// ── 구멍가게 ───────────────────────────
function superMart() {
  const R = new Room({ w: 11.5, d: 10, h: 3.9 });
  rectShell(R, { wall: '#e3ecd6', wallTop: '#f8fbea', low: '#7fb8ae', trim: '#a5795a', floor: ['#d3bfa4', '#c9b498'], roof: '#fbf6e6' });
  doorway(R, TEAL, false); R.lamp = { p: [0, 2.9, 0], color: '#ffd9a0', power: 18 };
  shelf(R, -3.2, 4.6, Math.PI, 4.4, 2.6, 4, { seed: 81, kind: 'jar', back: '#f1dcc0' }); shelf(R, -5.4, 0.4, Math.PI / 2, 5, 2.3, 4, { seed: 82, kind: 'jar', back: '#f1dcc0' }); fridge(R, 1, 4.5, Math.PI, 2, TEAL);
  const snack = ['#e0705d', '#f0c66a', '#7cc2ac', '#8fb0de', '#f2a7b6', '#d99a2f'];
  R.put([paint(box(3, 0.5, 1.3), OAK, { p: [0, 0.25, 0], top: PALE }), paint(box(3, 0.08, 1.3), CREAM, { p: [0, 0.52, 0] }), paint(box(3, 0.34, 0.5), OAK, { p: [0, 0.72, 0] }), ...Array.from({ length: 24 }, (_, i) => paint(box(0.28, 0.36, 0.12), snack[(i * 5) % 6], { p: [-1.3 + (i % 8) * 0.37, i < 16 ? 0.74 : 1.06, i < 8 ? -0.45 : i < 16 ? 0.45 : 0], r: [i < 8 ? 0.25 : i < 16 ? -0.25 : 0, 0, 0] }))], -1, 0.6); R.solid(-1, 0.6, 3, 1.3, 1.1);
  // 계산대, 라디오
  R.put([paint(box(1, 0.95, 2.6), '#8a6a52', { p: [0, 0.47, 0], top: OAK }), paint(box(1.1, 0.08, 2.7), PALE, { p: [0, 0.98, 0] }), paint(box(0.3, 0.36, 0.6), CORAL, { p: [0.1, 1.2, 0.7], top: '#f39a80' }), paint(cyl(0.12, 0.12, 0.03, 16), INK, { p: [-0.06, 1.2, 0.82], r: [0, 0, Math.PI / 2] }), paint(box(0.02, 0.5, 0.02), STEEL, { p: [0.1, 1.6, 0.92] }), ...[0, 1, 2].flatMap((i) => [paint(cyl(0.14, 0.14, 0.3), '#dff0ee', { p: [0, 1.17, -0.9 + i * 0.36] }), paint(ball(1), snack[i], { p: [0, 1.15, -0.9 + i * 0.36], s: [0.11, 0.1, 0.11] }), paint(cyl(0.15, 0.15, 0.05), snack[i + 2], { p: [0, 1.34, -0.9 + i * 0.36] })])], 4.4, 0.6); R.solid(4.4, 0.6, 1.1, 2.7, 1.05);
  R.use(3.4, 1.2, '라디오 켜기', (I) => { I.sound.puff(2400, 0.6, 0.06); chime(I, [523, 587, 659, 784, 659, 587], 0.24, 0.045); I.toast('지직… 다음 노래입니다', '할머니가 콧노래로 먼저 후렴에 도착했다.'); }, { r: 1.4 });
  // 아이스크림 통
  R.put([paint(box(1.9, 0.95, 1), '#8fb0de', { p: [0, 0.48, 0], top: '#c9dcf2' }), paint(box(1.95, 0.06, 1.05), STEEL2, { p: [0, 0.98, 0] }), ...[-1, 1].map((s) => paint(box(0.86, 0.03, 0.8), '#dff3f6', { p: [s * 0.46, 1.02, 0] }))], 3.9, -3.2); R.solid(3.9, -3.2, 1.95, 1.05, 1.05);
  const pop = next([['수박 모양 하드', '씨까지 있다. 초콜릿 씨라서 뱉지 않아도 된다.'], ['둘로 쪼개는 하드', '똑 잘라 반을 내밀 때가 제일 맛있다.'], ['팥 하드', '할머니가 「그게 뭘 아는 맛이지」 하고 웃었다.']]);
  R.use(3, -2.6, '하드 하나 고르기', (I) => { const [n, t] = pop(); I.sound.puff(2000, 0.3, 0.1); chime(I, [1047, 1319], 0.1); I.toast(n, t); I.eat?.('hadeu'); }, { r: 1.5 });
  // 달고나
  R.put([paint(cyl(0.5, 0.44, 0.7, 18), '#c98f68', { p: [0, 0.35, 0], top: '#e0b088' }), paint(cyl(0.58, 0.58, 0.05, 22), STEEL, { p: [0, 0.73, 0] }), ...[0, 1, 2, 3].flatMap((i) => [paint(cyl(0.15, 0.15, 0.025, 18), '#d99a3e', { p: [Math.cos(i * 1.57) * 0.3, 0.77, Math.sin(i * 1.57) * 0.3], top: '#efbd62' }), paint(i % 2 ? ring(0.07, 0.012) : new THREE.TorusGeometry(0.075, 0.012, 5, i ? 5 : 3), '#a86a24', { p: [Math.cos(i * 1.57) * 0.3, 0.785, Math.sin(i * 1.57) * 0.3], r: LAY })])], -3.6, -2.7); R.round(-3.6, -2.7, 0.55, 0.78); stool(R, -2.5, -2.9, -Math.PI / 2, '#d8452f', '달고나 앞에 앉기', 0.36);
  const cut = next([['톡… 별 모양 성공!', '숨을 참은 보람이 있다. 할머니가 하나를 더 주셨다.'], ['톡… 앗, 우산이 부러졌다', '손잡이부터 먹었다. 부러져도 단맛은 그대로다.'], ['톡톡… 동그라미 성공!', '제일 쉬운 모양이라는 건 비밀로 하기로 했다.']]);
  R.use(-3.6, -1.9, '달고나 뽑기', (I) => { const [n, t] = cut(); for (let i = 0; i < 4; i++) setTimeout(() => I.sound.puff(3000, 0.03, 0.14), i * 210); chime(I, [784, 988], 0.5); I.toast(n, t); I.eat?.('dalgona'); }, { r: 1.4 });
  sheet(R, 5.68, 2.5, 0.6, -Math.PI / 2, 2.2, 1.2, ['외상은', '달님에게만'], { bg: '#fff2b8', head: '#a8465a' }); clock(R, 3.6, 2.9, 4.93, Math.PI);
  windowAt(R, -3.4, 2.2, -4.95, 0, 2.6, 1.6, 'town'); windowAt(R, 3.6, 2.4, -4.95, 0, 2.4, 1.5, 'town'); pendant(R, -1, 2.9, 0.6, TEAL); pendant(R, 3.6, 2.9, -0.8, TEAL);
  host(R, 5.2, 0.4, -Math.PI / 2, ['심부름 온 아이', 'mouse', 'kid', '두부 한 모랑요… 하나가 뭐였더라?', '거스름돈으로 하드 사도 된다고 했어요. 진짜로요!'], { y: 0.2, at: [3.4, 0], r: 1.2 });
  return R;
}

// ── 편의점 ───────────────────────────
function store() {
  const R = new Room({ w: 13, d: 11, h: 4 });
  rectShell(R, { wall: '#dfe5f3', wallTop: '#f1f4fb', low: '#8f9fd0', trim: '#b9c3dd', floor: ['#e9e6e0', '#d5dae8'], roof: '#ffffff', tile: true });
  doorway(R, '#6f7fc0', false); R.lamp = { p: [0, 3.2, 0], color: '#ffe6c4', power: 18 };
  for (const x of [-4.6, -2.7, -0.8]) fridge(R, x, 5, Math.PI, 1.85);
  R.glow([paint(box(9, 0.06, 0.3), '#fffdf2', { p: [0, 0, 0] })], 0, 1.4, 0, 3.9); R.glow([paint(box(9, 0.06, 0.3), '#fffdf2')], 0, -2, 0, 3.9);
  const c = ['#e0705d', '#f0c66a', '#7cc2ac', '#8fb0de', '#f2a7b6', '#b9a3dc'];
  for (const [z, seed] of [[1.6, 0], [-1, 3]]) { R.put([paint(box(5, 1.35, 0.9), '#c9d0e4', { p: [0, 0.68, 0] }), ...[0.3, 0.75, 1.2].flatMap((y, j) => [-1, 1].flatMap((s) => [paint(box(5, 0.05, 0.3), '#aeb8d6', { p: [0, y - 0.16, s * 0.52] }), ...Array.from({ length: 13 }, (_, i) => paint(j === 2 ? cyl(0.13, 0.1, 0.26, 12) : box(0.3, 0.3, 0.16), c[(i * 5 + j + seed) % 6], { p: [-2.25 + i * 0.375, y + 0.02, s * 0.54] }))]))], -3.4, z); R.solid(-3.4, z, 5.1, 1.35, 1.45); }
  // 계산대와 호빵 찜기
  R.put([paint(box(1.1, 1, 3.8), '#6f7fc0', { p: [0, 0.5, 0], top: '#97a5dc' }), paint(box(1.25, 0.1, 3.95), CREAM, { p: [0, 1.05, 0] }), paint(box(0.4, 0.34, 0.5), INK, { p: [0, 1.28, -0.4] }), paint(cyl(0.36, 0.36, 0.1, 20), CORAL, { p: [0, 1.15, 1.1] }), paint(cyl(0.38, 0.36, 0.1, 20), CORAL, { p: [0, 2.05, 1.1] }), ...[0, 1, 2].flatMap((j) => [paint(cyl(0.32, 0.32, 0.03, 20), STEEL, { p: [0, 1.25 + j * 0.27, 1.1] }), ...[0, 1, 2, 3].map((i) => paint(ball(1), i === j ? '#f2b7c4' : '#fffaf0', { p: [Math.cos(i * 1.57) * 0.18, 1.33 + j * 0.27, 1.1 + Math.sin(i * 1.57) * 0.18], s: [0.12, 0.09, 0.12] }))])], 5, 1.4); R.solid(5, 1.4, 1.25, 3.95, 1.1);
  const bun = next(['반으로 가르자 팥이 김을 뿜었다. 작은 화산이다.', '볼에 대고 있으니 겨울이 조금 멀어졌다.']); puffs(R, 5, 2.15, 2.5, { always: 0.4, size: 0.12 });
  R.use(4, 2.5, '호빵 하나 사기', (I) => { I.sound.puff(1000, 0.4, 0.1); chime(I, [784, 988, 1175], 0.1); I.toast('띵동, 호빵 나왔습니다', bun()); I.eat?.('hobbang'); }, { r: 1.3 });
  // 라면 먹는 창가 자리
  R.put([paint(box(4.4, 0.09, 0.7), PALE, { p: [0, 1.02, 0] }), ...[-2, 0, 2].map((x) => paint(box(0.1, 1, 0.5), STEEL, { p: [x, 0.5, 0] })), paint(cyl(0.2, 0.22, 0.42, 16), STEEL, { p: [-1.7, 1.28, 0], top: STEEL2 }), paint(cyl(0.03, 0.03, 0.14, 7), INK, { p: [-1.7, 1.2, 0.24], r: LAY })], 4, -4.75); R.solid(4, -4.75, 4.4, 0.75, 1.07);
  for (const x of [3.6, 4.7, 5.8]) stool(R, x, -3.95, Math.PI, '#6f7fc0', '창가에 앉기', 0.62);
  const cup = dish(R, [paint(cyl(0.15, 0.11, 0.24), RED, { p: [0, 0.12, 0], top: CREAM }), paint(cyl(0.155, 0.155, 0.02), CREAM, { p: [0, 0.25, 0] }), paint(box(0.02, 0.02, 0.36), PALE, { p: [0.03, 0.27, 0], r: [0, 0.4, 0] })], 3, 1.07, -4.7), steam = puffs(R, 3, 1.35, -4.7, { size: 0.1, spread: 0.08 });
  let boil = 0, who = null; R.live.push((dt) => { if (boil <= 0) return; boil -= dt; if (boil <= 0 && who) { steam.go(6); chime(who, [880, 880, 1175], 0.14); who.toast('컵라면이 다 됐다!', '삼 분이 이렇게 길 줄이야. 첫 젓가락은 언제나 조금 덜 익었고, 그래서 맛있다.'); who.eat?.('ramyeon'); } });
  R.use(2.7, -3.9, (I) => (boil > 0 ? `${Math.ceil(boil)}초만 더 기다리기` : '컵라면에 물 붓기'), (I) => { if (boil > 0) return I.toast('아직이야!', '뚜껑을 살짝 열었다가 얼른 닫았다.'); who = I; boil = 8; cup(70); steam.go(3); I.sound.puff(800, 1.1, 0.12); I.toast('쪼르르…', '뚜껑 위에 젓가락을 올려 두고 숫자를 센다.'); }, { r: 1.4 });
  const roll = next([['참치마요 삼각김밥', '번호 순서대로 뜯었는데도 김이 조금 남았다. 매번 그렇다.'], ['전주비빔 삼각김밥', '세 모서리 중에 어디부터 먹을지가 오늘의 고민.'], ['김치볶음 삼각김밥', '뒷맛이 매콤해서 바나나우유도 집었다.']]);
  R.use(-0.8, 4, '냉장고에서 고르기', (I) => { const [n, t] = roll(); I.sound.puff(500, 0.2, 0.14); chime(I, [659, 880], 0.12); I.toast(n, t); I.eat?.('samgak'); }, { r: 1.5 });
  sheet(R, 6.43, 2.8, 1.4, -Math.PI / 2, 3.4, 0.9, ['밤새 편의점', '달과 함께 엽니다'], { bg: '#6f7fc0', head: '#ffffff', fg: '#fff2b8', frame: CREAM }); windowAt(R, 4, 2.4, -5.45, 0, 4.2, 1.9, 'town', '#b9c3dd'); windowAt(R, -3.9, 2.3, -5.45, 0, 3.6, 2, 'town', '#b9c3dd');
  host(R, 5.95, 0.4, -Math.PI / 2, ['밤새 아르바이트생', 'cat', 'youth', '어서 오세요~ 봉투 필요하세요? 달빛은 그냥 드려요.', '새벽 세 시에 오는 고양이 손님이 있어요. 늘 참치만 봐요.'], { y: 0.2, at: [4, 0.4], r: 1.4 });
  return R;
}

// ── 옷가게와 잡화점 ───────────────────────────
/** 진열한 물건 하나. slot은 모자(0), 등(4), 손(5)처럼 혼자 놓을 수 있는 칸 */
function ware(R, slot, n, x, y, z, yaw = 0, s = 1) {
  const g = new THREE.Group();
  SLOTS[slot].items[n].build(null, part, g);
  g.position.set(x, y, z); g.rotation.y = yaw; g.scale.setScalar(s); R.group.add(g);
}
/** 옷을 입고 서 있는 마네킹 */
function model(R, look, code, x, z, yaw) {
  const h = new Hero(look); h.dress(code); h.blink = 9; h.update(0.2, { speed: 0, vy: 0, yaw: 0, grounded: true, calm: true });
  h.root.position.set(x, 0.34, z); h.root.rotation.y = yaw; R.group.add(h.root);
  R.put([paint(cyl(0.72, 0.8, 0.34, 24), PALE, { p: [0, 0.17, 0], top: CREAM })], x, z); R.round(x, z, 0.78, 2);
}
/** 옷걸이에 걸린 옷들 */
function rack(R, x, z, yaw, colors) {
  const n = colors.length, w = n * 0.34 + 0.4;
  R.put([paint(cyl(0.035, 0.035, w, 8), STEEL, { p: [0, 1.75, 0], r: [0, 0, Math.PI / 2] }), ...[-1, 1].flatMap((s) => [paint(cyl(0.035, 0.035, 1.75, 8), STEEL, { p: [s * w / 2, 0.88, 0] }), paint(box(0.08, 0.06, 0.8), STEEL, { p: [s * w / 2, 0.04, 0] })]),
    ...colors.flatMap((c, i) => { const u = -w / 2 + 0.4 + i * 0.34; return [paint(box(0.13, 0.75, 0.66), c, { p: [u, 1.2, 0], top: '#fffaf0' }), paint(box(0.1, 0.3, 0.98), c, { p: [u, 1.42, 0] }), paint(ring(0.05, 0.012), STEEL, { p: [u, 1.68, 0] })]; })], x, z, yaw);
  R.solid(x, z, w, 0.8, 1.7, { yaw });
}
/** 거울. 앞에 서면 옷장이 열린다 */
function mirror(R, x, z, yaw) {
  R.put([paint(box(1.7, 2.7, 0.12), WOOD, { p: [0, 1.4, 0], top: OAK })], x, z, yaw); R.glow([paint(box(1.45, 2.42, 0.02), '#cfe6ee', { p: [0, 1.42, 0.07], top: '#f3fbfb' }), paint(box(0.1, 1.7, 0.01), '#ffffff', { p: [-0.35, 1.5, 0.085], r: [0, 0, -0.35] })], x, z, yaw);
  R.use(x + Math.sin(yaw) * 1.1, z + Math.cos(yaw) * 1.1, '거울 앞에서 갈아입기', (I) => I.shop?.('closet'), { r: 1.3 });
}
function counter(R, x, z, label, kind) {
  R.put([paint(box(3.4, 1, 0.9), '#b9826a', { p: [0, 0.5, 0], top: '#d9a68a' }), paint(box(3.6, 0.09, 1.05), CREAM, { p: [0, 1.04, 0] }), paint(box(0.62, 0.34, 0.46), MINT, { p: [-1.1, 1.26, 0] }), paint(box(0.5, 0.26, 0.05), CREAM, { p: [-1.1, 1.5, 0.1], r: [-0.3, 0, 0] }), ...[0, 1, 2].map((i) => paint(box(0.42, 0.13, 0.34), ['#f2a7b6', '#f0c66a', '#8fb0de'][i], { p: [1.05, 1.15 + i * 0.13, 0], r: [0, i * 0.2, 0] }))], x, z);
  R.solid(x, z, 3.5, 1, 1.1); R.use(x, z - 1.15, label, (I) => I.shop?.(kind), { r: 1.7 });
}
function clothes() {
  const R = new Room({ w: 13, d: 11, h: 4.1 });
  rectShell(R, { wall: '#f8dfe4', wallTop: '#fff3f0', low: '#d99aa8', trim: '#9c6b5c', floor: ['#dcb890', '#d2ac82'], roof: '#fff8f0' });
  doorway(R, '#b5587f', false); R.lamp = { p: [0, 3.2, 0], color: '#ffdcb4', power: 19 };
  counter(R, 0, 3.6, '옷과 모자 고르기', 'clothes');
  host(R, 0, 4.7, Math.PI, ['옷가게 주인', 'rabbit', 'shopper', '어서 오세요. 옷이 먼저 고르기도 하고, 사람이 먼저 고르기도 해요.', '단추가 하나 없으면 다른 색으로 달아 드려요. 그게 더 예뻐요.', '색동 저고리는 제 할머니의 솜씨예요.'], { at: [1.5, 2.4], r: 1 });
  model(R, 'pati', '103200', -4.9, 2.6, Math.PI * 0.78); model(R, 'seori', '702300', 4.9, 2.6, -Math.PI * 0.78); model(R, 'chapssal', '604100', -4.9, -3.4, Math.PI * 0.3);
  rack(R, -4.6, -0.4, 0, ['#d65f4c', '#f5c33c', '#8fb98a', '#5b7fb5', '#f2a7b6', '#fffaf0']); rack(R, 4.4, -0.6, 0, ['#4f74ad', '#e8b84a', '#a8465a', '#7cc2ac', '#c9b48c']);
  R.put([paint(box(2.6, 0.8, 1.3), '#c9826a', { p: [0, 0.4, 0], top: PALE })], 0, -0.6); R.solid(0, -0.6, 2.6, 1.3, 0.85);
  [0, 1, 2, 6, 7, 10].forEach((n, i) => ware(R, 0, n, -0.85 + (i % 3) * 0.85, 0.86, -0.9 + Math.floor(i / 3) * 0.62, 0.3, 0.62));
  mirror(R, 6.38, -3.4, -Math.PI / 2);
  sheet(R, 0, 2.9, 5.42, Math.PI, 4.6, 0.9, ['두 번째 옷장', '헌 옷에도 새날이 있어요'], { bg: '#b5587f', head: '#ffffff', fg: '#ffe3ea', frame: CREAM });
  windowAt(R, -3.9, 2.3, -5.45, 0, 3, 1.8, 'town'); windowAt(R, 3.9, 2.3, -5.45, 0, 3, 1.8, 'town'); pendant(R, -2.6, 3, 0.6, '#b5587f'); pendant(R, 2.6, 3, 0.6, '#b5587f'); plant(R, 5.8, 4.8, 1, CORAL);
  return R;
}
function goods() {
  const R = new Room({ w: 12.5, d: 10.5, h: 4 });
  rectShell(R, { wall: '#dfe6f5', wallTop: '#f6f8ff', low: '#8fa3d0', trim: '#8a6a52', floor: ['#cdb79a', '#c3ac8e'], roof: '#fbf7ee' });
  doorway(R, '#5570b5', false); R.lamp = { p: [0, 3.1, 0], color: '#ffdfb0', power: 19 };
  counter(R, 0, 3.4, '안경과 소품 고르기', 'goods');
  host(R, 0, 4.45, Math.PI, ['잡화점 주인', 'raccoon', 'grandpa', '없는 것 빼고 다 있다네. 있는 것 중에 고르게나.', '날개는 반품이 안 돼. 다들 돌려주러 와서는 도로 메고 가거든.', '풍선은 비행기 표가 아니라네. 여러 번 말했어.'], { at: [1.5, 2.2], r: 1 });
  // 벽의 진열대: 등에 메는 것과 손에 드는 것
  for (const [x, yaw, slot, list] of [[-5.85, Math.PI / 2, 4, [0, 2, 3, 4]], [5.85, -Math.PI / 2, 5, [1, 2, 4, 5, 6]]]) {
    R.put([paint(box(6.4, 2.9, 0.12), WOOD, { p: [0, 1.6, -0.2], top: OAK }), paint(box(6.4, 0.1, 0.8), OAK, { p: [0, 0.8, 0.1], top: PALE }), paint(box(6.4, 0.75, 0.7), '#a5795a', { p: [0, 0.4, 0.05] })], x, 0.2, yaw); R.solid(x, 0.2, 6.4, 0.9, 2.6, { yaw });
    list.forEach((n, i) => { const u = (i - (list.length - 1) / 2) * 1.4; ware(R, slot, n, x + Math.sin(yaw) * (slot === 4 ? 0.12 : 0.2), slot === 4 ? 1.7 : 1.02, 0.2 - Math.sin(yaw) * u, slot === 4 ? yaw + Math.PI : yaw, slot === 4 ? 1.15 : 1.1); });
  }
  model(R, 'hodu', '020025', -3.9, -3.2, 0.5); model(R, 'jogak', '010031', 3.9, -3.2, -0.5);
  R.put([paint(cyl(1.05, 1.15, 0.85, 26), '#c9826a', { p: [0, 0.42, 0], top: PALE }), paint(cyl(1.12, 1.12, 0.06, 26), CREAM, { p: [0, 0.87, 0] })], 0, -0.7); R.round(0, -0.7, 1.15, 0.92);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; ware(R, 5, 0, Math.sin(a) * 0.5, 1.05, -0.7 + Math.cos(a) * 0.5, a, 0.8); }
  mirror(R, -3.4, 5.1, Math.PI);
  sheet(R, 0.4, 2.85, 5.17, Math.PI, 4.2, 0.9, ['모퉁이 잡화점', '어제 찾던 것이 오늘 있어요'], { bg: '#5570b5', head: '#ffffff', fg: '#dfe8ff', frame: CREAM });
  windowAt(R, -3.7, 2.3, -5.2, 0, 2.8, 1.8, 'town'); windowAt(R, 3.7, 2.3, -5.2, 0, 2.8, 1.8, 'town'); pendant(R, -2.4, 3, 0.4, '#5570b5'); pendant(R, 2.4, 3, 0.4, '#5570b5'); plant(R, 5.5, 4.5, 1, MINT);
  return R;
}

// ── 한옥 방 ───────────────────────────
function hanokRoom() {
  const R = new Room({ w: 11.5, d: 9.5, h: 3.7 });
  rectShell(R, { wall: '#f6ecd6', wallTop: '#fffaf0', low: '#efe0c2', trim: '#8a5f45', floor: ['#e6c178', '#dfb96e'], roof: '#f9efdb' });
  doorway(R, '#a8785a', false); R.lamp = { p: [-1, 2.7, 0], color: '#ffc27a', power: 20 };
  const door = (x, z, yaw, w = 2.6, h = 2) => { R.put([paint(box(w + 0.2, h + 0.2, 0.08), '#8a5f45', { p: [0, h / 2 + 0.2, 0] }), ...[-3, -2, -1, 0, 1, 2, 3].map((i) => paint(box(0.045, h, 0.05), '#a8785a', { p: [(i * w) / 7, h / 2 + 0.2, 0.08] })), ...[0.15, 0.4, 0.65, 0.9].map((q) => paint(box(w, 0.045, 0.05), '#a8785a', { p: [0, h * q + 0.2, 0.08] })), paint(ring(0.07, 0.018), GOLD, { p: [0.14, h / 2 + 0.15, 0.14] })], x, z, yaw); R.put([paint(box(w, h, 0.02), '#fff6e0', { p: [0, h / 2 + 0.2, 0.05] })], x, z, yaw, 0, R.views); };
  door(-3.6, -4.7, 0); door(3.6, -4.7, 0); door(5.7, -0.6, -Math.PI / 2, 3);
  // 여덟 폭 병풍
  for (let i = 0; i < 8; i++) { const x = -5 + 0.42 + i * 0.82, a = i % 2 ? 0.32 : -0.32; R.put([paint(box(0.84, 1.9, 0.06), '#8a5240', { p: [0, 0.95, 0] }), paint(box(0.7, 1.7, 0.08), '#fbf3de', { p: [0, 0.98, 0] }), paint(box(0.7, 0.4 + (i % 3) * 0.15, 0.085), ['#b9d3b0', '#a9cfd0', '#d9cfa8'][i % 3], { p: [0, 0.38, 0], top: '#fbf3de' }), paint(cyl(0.02, 0.03, 0.8, 6), '#7a5b48', { p: [0.05, 0.9, 0.05], r: [0, 0, 0.2 * (i % 2 ? 1 : -1)] }), ...[0, 1, 2, 3].map((k) => paint(ball(1), ['#e0705d', '#f2a7b6', '#5f9a55', '#f0c66a'][i % 4], { p: [Math.sin(k * 2 + i) * 0.2, 1 + k * 0.17, 0.05], s: [0.09, 0.07, 0.03] }))], x, 4.2, Math.PI + a); }
  R.solid(-2.1, 4.25, 6.7, 0.4, 1.9);
  // 이부자리
  R.put([paint(box(1.9, 0.16, 2.9), '#e0705d', { p: [0, 0.08, 0] }), paint(box(1.96, 0.14, 1.9), '#7cc2ac', { p: [0, 0.2, 0.45], top: '#a9dccb' }), paint(box(1.96, 0.15, 0.34), CREAM, { p: [0, 0.21, -0.55] }), ...[-0.6, 0, 0.6].map((x) => paint(ball(1), '#fbe08a', { p: [x, 0.28, 0.6], s: [0.12, 0.02, 0.12] })), paint(cyl(0.17, 0.17, 0.9, 16), '#f2a7b6', { p: [0, 0.32, -1.1], r: [0, 0, Math.PI / 2] }), ...[-1, 1].map((s) => paint(cyl(0.175, 0.175, 0.05, 16), '#f0c66a', { p: [s * 0.45, 0.32, -1.1], r: [0, 0, Math.PI / 2] }))], -3.7, 1.9); R.solid(-3.7, 1.9, 1.95, 2.9, 0.27, { bounce: true });
  R.use(-3.7, 1.9, (I) => (I.state.hour >= 19 || I.state.hour < 5.5 ? '아침까지 자기' : '밤까지 낮잠 자기'), (I) => I.sleep(), { r: 2, y: 0.2 });
  // 소반과 방석, 감
  R.put([paint(cyl(0.72, 0.72, 0.08, 8), '#8a4a34', { p: [0, 0.5, 0], top: '#b5674a' }), ...[0, 1, 2, 3].map((i) => paint(box(0.09, 0.48, 0.09), '#8a4a34', { p: [Math.cos(i * 1.57 + 0.78) * 0.46, 0.24, Math.sin(i * 1.57 + 0.78) * 0.46] })), paint(cyl(0.3, 0.22, 0.08), CREAM, { p: [0, 0.58, 0] }), ...[0, 1, 2, 3, 4].flatMap((i) => { const a = i * 1.57, q = i < 4 ? 0.14 : 0, y = i < 4 ? 0.7 : 0.86; return [paint(ball(1), '#ee7a2c', { p: [Math.cos(a) * q, y, Math.sin(a) * q], s: [0.12, 0.1, 0.12], top: '#ffa64d' }), paint(ball(1), '#5f9a55', { p: [Math.cos(a) * q, y + 0.09, Math.sin(a) * q], s: [0.06, 0.02, 0.06] })]; })], 1.6, 0.6); R.round(1.6, 0.6, 0.68, 0.55);
  for (const [i, c] of [[0, '#a8465a'], [1, '#4f8f8a'], [2, '#d99a2f'], [3, '#5570b5']]) { const a = i * 1.57, x = 1.6 + Math.cos(a) * 1.35, z = 0.6 + Math.sin(a) * 1.35; R.put([paint(box(0.8, 0.13, 0.8), c, { p: [0, 0.065, 0] }), paint(box(0.5, 0.02, 0.5), '#f3d9c0', { p: [0, 0.14, 0] })], x, z, -a); R.solid(x, z, 0.8, 0.8, 0.13); R.seat(x, z, 0.13, Math.atan2(-Math.cos(a), -Math.sin(a)), '방석에 앉기', 1.1); }
  const gam = next(['껍질을 끊지 않고 끝까지 깎으셨다. 숨도 안 쉬고 봤다.', '달다. 가을을 한 조각씩 나눠 먹는 기분이다.', '씨를 반으로 가르면 숟가락이 들어 있다. 겨울이 푸근하다는 뜻이란다.']);
  R.use(1.6, 0.6, '감 한 조각 먹기', (I) => { I.sound.puff(1500, 0.25, 0.1); I.toast('사각사각', gam()); I.eat?.('gam'); }, { r: 1.1 });
  // 가야금: 다가가서 줄을 고르면 다섯 음이 이어진다
  R.put([paint(box(0.62, 0.14, 2.7), '#b5734a', { p: [0, 0.3, 0], top: '#dba06a' }), ...[-1, 1].map((s) => paint(box(0.62, 0.24, 0.14), '#7a4a34', { p: [0, 0.14, s * 1.15] })), ...Array.from({ length: 12 }, (_, i) => paint(box(0.012, 0.012, 2.5), CREAM, { p: [-0.26 + i * 0.047, 0.45, 0] })), ...Array.from({ length: 12 }, (_, i) => paint(new THREE.ConeGeometry(0.035, 0.1, 4), CREAM, { p: [-0.26 + i * 0.047, 0.41, -0.8 + i * 0.13] }))], 4.2, 2.6, 0.5); R.solid(4.2, 2.6, 0.62, 2.7, 0.4, { yaw: 0.5 });
  const tune = next([[294, 330, 392, 440, 494, 440, 392, 330, 294], [392, 440, 494, 587, 494, 440, 392], [220, 294, 330, 392, 440, 587, 440, 392, 294]]), feel = next(['줄이 떨리는 동안 방 안의 먼지도 천천히 춤을 췄다.', '마지막 음이 문풍지에 잠깐 머물다 나갔다.', '마당의 까치가 박자를 맞췄다. 조금 빨랐지만.']);
  R.use(3.5, 2.2, '가야금 타기', (I) => { tune().forEach((f, i) => { I.sound.tone(f, { at: i * 0.3, dur: 1.6, vol: 0.07, type: 'triangle' }); I.sound.tone(f * 2, { at: i * 0.3, dur: 0.5, vol: 0.02 }); }); I.toast('둥기당, 둥당', feel()); }, { r: 1.4 });
  // 반닫이와 도자기
  R.put([paint(box(0.75, 0.95, 1.9), '#7a4a34', { p: [0, 0.48, 0], top: '#a5674a' }), ...[-0.6, 0, 0.6].map((z) => paint(box(0.03, 0.5, 0.14), GOLD, { p: [0.38, 0.6, z] })), paint(ball(), '#f6f4ee', { p: [0, 1.28, -0.45], s: [0.3, 0.32, 0.3], top: '#ffffff' }), paint(cyl(0.12, 0.16, 0.1), '#f6f4ee', { p: [0, 1.6, -0.45] }), paint(cyl(0.09, 0.2, 0.6, 16), '#9fc4b4', { p: [0, 1.25, 0.45], top: '#cfe6da' })], -5.3, -1.6); R.solid(-5.3, -1.6, 0.8, 1.9, 1);
  R.use(-4.5, -1.6, '달항아리 바라보기', (I) => { chime(I, [440, 659], 0.5, 0.04); I.toast('조금 찌그러진 달', '한쪽이 살짝 기울어 있다. 그래서 자꾸 보게 된다.'); }, { r: 1.3 });
  sheet(R, -5.68, 2.45, 1.6, Math.PI / 2, 0.8, 1.6, ['느긋', '하게'], { bg: '#fbf3de', head: INK, fg: INK, size: 90, frame: '#a8785a' }); pendant(R, 1.6, 2.7, 0.6, '#d99a2f');
  host(R, 0.6, 3, Math.PI, ['바느질하는 할머니', 'cat', 'grandma', '조각보는 남은 천으로 만들어. 남은 하루도 그렇게 이어 붙이면 되지.', '아랫목으로 와. 거기가 제일 따뜻해.', '병풍에 핀 꽃은 사철 안 져. 물도 안 줘도 되고.']);
  return R;
}

// ── 지하철역 ───────────────────────────
function station() {
  const R = new Room({ w: 24, d: 18, h: 5 });
  rectShell(R, { wall: '#e6ecee', wallTop: '#f9fbfa', low: '#a9c4c9', trim: '#8fa9b5', floor: ['#ece7dd', '#ded8cd'], roof: '#f6f7f5', tile: true });
  doorway(R, TEAL, false); R.lamp = { p: [0, 4, 0], color: '#fff2df', power: 30 };
  for (const z of [-5, -1, 3]) R.glow([paint(box(20, 0.06, 0.34), '#fffdf2')], 0, z, 0, 4.9);
  for (const [x, z] of [[-7, -4.4], [7, -4.4], [-7, 3.2], [0, 3.2], [7, 3.2]]) { R.put([paint(cyl(0.42, 0.42, 5, 20), '#cfd9da', { p: [0, 2.5, 0], top: '#f3f6f4' }), paint(cyl(0.45, 0.45, 0.5, 20), x ? '#4fae6a' : '#3b5fa8', { p: [0, 3.2, 0] })], x, z); R.round(x, z, 0.42, 5); }
  // 개찰구
  for (let i = -4; i <= 4; i++) { const x = i * 1.35; R.put([paint(box(0.36, 1.05, 1.7), STEEL, { p: [0, 0.52, 0], top: STEEL2 }), paint(box(0.38, 0.08, 0.6), TEAL, { p: [0, 1.08, -0.4] }), ...(i < 4 ? [paint(box(0.42, 0.5, 0.06), CORAL, { p: [0.38, 0.65, 0.2], r: [0, 0.7, 0] })] : [])], x, -0.8); R.solid(x, -0.8, 0.36, 1.7, 1.1); }
  for (const s of [-1, 1]) { R.put([paint(box(5.6, 1.1, 0.1), '#bfdfe4', { p: [0, 0.55, 0], top: '#e3f2f2' }), paint(box(5.6, 0.08, 0.16), STEEL, { p: [0, 1.12, 0] })], s * 8.9, -0.8); R.solid(s * 8.9, -0.8, 5.6, 0.16, 1.15); }
  const beep = next(['환승입니다. 어디로든 갈 수 있다는 뜻 같다.', '삑, 소리에 뒷사람도 앞사람도 같은 박자로 걸었다.']);
  R.use(0.7, -2.1, '교통카드 대기', (I) => { I.sound.tone(1319, { dur: 0.12, vol: 0.08 }); I.sound.tone(1760, { at: 0.12, dur: 0.2, vol: 0.08 }); I.toast('삑!', beep()); }, { r: 1.3 });
  // 승강장: 안전문 너머로 열차가 드나든다
  R.put([paint(box(24, 0.04, 0.5), '#f2c14e', { p: [0, 0.02, 0] }), ...Array.from({ length: 48 }, (_, i) => paint(cyl(0.06, 0.06, 0.03, 8), '#ffe08a', { p: [-11.75 + i * 0.5, 0.05, 0] }))], 0, 5);
  R.put([paint(box(24, 0.5, 0.2), '#7b8fa0', { p: [0, 3.05, 0] }), paint(box(24, 0.2, 0.2), '#7b8fa0', { p: [0, 0.1, 0] }), ...Array.from({ length: 13 }, (_, i) => paint(box(0.12, 2.9, 0.18), i % 3 === 1 ? '#4fae6a' : '#a9b9c4', { p: [-12 + i * 2, 1.5, 0] }))], 0, 5.75); R.solid(0, 6, 24, 0.6, 3.3); R.solid(0, 7.7, 24, 2.6, 4.4, { y: 0 });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(24, 2.7), new THREE.MeshBasicMaterial({ color: '#cfe9ee', transparent: true, opacity: 0.22, depthWrite: false })); pane.position.set(0, 1.5, 5.7); pane.rotation.y = Math.PI; R.group.add(pane);
  R.put([paint(box(24, 0.1, 3), '#5a5262', { p: [0, 0.03, 0] }), ...[-0.6, 0.6].map((z) => paint(box(24, 0.12, 0.1), STEEL, { p: [0, 0.14, z] }))], 0, 7.5);
  const car = (x) => [paint(box(9.6, 2.5, 2.1), '#eef0ee', { p: [x, 1.5, 0], top: '#ffffff' }), paint(box(9.62, 0.36, 2.12), '#4fae6a', { p: [x, 0.8, 0] }), ...[-3.6, -1.2, 1.2, 3.6].map((q) => paint(box(1.1, 1.9, 2.14), '#cfd9dc', { p: [x + q, 1.35, 0] })), ...[-4.4, -2.4, 0, 2.4, 4.4].map((q) => paint(box(0.86, 0.8, 2.16), '#fff0c4', { p: [x + q, 1.85, 0] })), ...[-3.6, -1.2, 1.2, 3.6].flatMap((q) => [-0.27, 0.27].map((o) => paint(box(0.42, 0.9, 2.17), '#fff0c4', { p: [x + q + o, 1.75, 0] })))];
  const train = R.moving([...car(-10), ...car(0), ...car(10)], 60, 0, 7.5); train.castShadow = false;
  // 0~4초 들어오고, 12초까지 서 있다가, 16초까지 나간다. 34초마다 한 번
  let clockT = 26; R.live.push((dt, t, I) => {
    const was = clockT; clockT = (clockT + dt) % 34;
    if (was > clockT) { chime(I, [784, 988, 1175, 988], 0.16, 0.04); I.sound.puff(200, 3, 0.16); }
    if (was < 4 && clockT >= 4) I.sound.puff(1500, 0.5, 0.08);
    const k = clockT < 4 ? 1 - (1 - (1 - clockT / 4) ** 2) : 0;
    train.position.x = clockT < 4 ? 46 * k : clockT < 12 ? 0 : clockT < 16.5 ? -46 * ((clockT - 12) / 4.5) ** 2 : 60;
    train.visible = clockT < 16.5;
  });
  const ride = next(['문이 열리자 여름 냄새 같은 에어컨 바람이 나왔다. 오늘은 배웅만 했다.', '창문마다 다른 얼굴이 지나갔다. 다들 어딘가의 주인공이다.', '「안전문이 닫힙니다」 하는 목소리를 혼자 따라 해 봤다.']);
  for (const x of [-4, 4]) R.use(x, 4.6, (I) => (train.visible && clockT > 3 && clockT < 12 ? '열차에 손 흔들기' : '열차 기다리기'), (I) => { if (!train.visible) clockT = 33.9; I.toast(train.visible && clockT < 12 ? '안녕, 잘 가!' : '곧 열차가 들어옵니다', ride()); }, { r: 1.7 });
  for (const x of [-8.8, 9]) { R.put([paint(box(3, 0.12, 0.6), OAK, { p: [0, 0.46, 0], top: PALE }), paint(box(3, 0.4, 0.1), OAK, { p: [0, 0.8, 0.28], top: PALE }), ...[-1.2, 1.2].map((q) => paint(box(0.12, 0.46, 0.5), STEEL, { p: [q, 0.23, 0] }))], x, 2.4, Math.PI); R.solid(x, 2.4, 3, 0.65, 0.52); for (const q of [-0.8, 0.8]) R.seat(x + q, 2.4, 0.52, 0, '긴 의자에 앉기', 1.3); }
  fridge(R, -10.4, -4.8, Math.PI / 2, 2.2, '#5570b5');
  const can = next([['식혜', '밥알이 동동. 마지막 한 알까지 먹으려고 캔을 톡톡 두드렸다.'], ['따뜻한 코코아', '주머니에 넣었더니 작은 난로가 되었다.'], ['배 맛 음료', '목을 넘어가는 소리까지 시원했다.']]);
  R.use(-9.3, -4.8, '자판기 누르기', (I) => { const [n, t] = can(); I.sound.puff(300, 0.15, 0.3); chime(I, [988, 784], 0.1); I.toast(`덜컹! ${n}`, t); I.eat?.({ 식혜: 'sikhye', '따뜻한 코코아': 'cocoa' }[n] ?? 'juice'); }, { r: 1.5 });
  // 노선도: 세 노선이 만난다
  sheet(R, 11.93, 2.7, 2.3, -Math.PI / 2, 4.2, 0.8, ['세 노선이 만나는 곳'], { head: '#3b4a78' });
  const map = [[NAVY, -0.5, 0], ['#4fae6a', 0, 0.35], ['#b5c43c', 0.45, -0.3]];
  R.put([paint(box(4.2, 1.5, 0.06), CREAM), ...map.flatMap(([c, y, tilt], i) => [paint(box(3.9, 0.07, 0.04), c, { p: [0, i === 1 ? 0 : y * 0.4, 0.05], r: [0, 0, tilt] }), ...[-1.6, -0.8, 0.8, 1.6].map((x) => paint(cyl(0.07, 0.07, 0.03, 12), '#ffffff', { p: [x * Math.cos(tilt), (i === 1 ? 0 : y * 0.4) + x * Math.sin(tilt), 0.075], r: LAY }))]), paint(cyl(0.17, 0.17, 0.04, 18), RED, { p: [0, 0, 0.09], r: LAY }), paint(cyl(0.11, 0.11, 0.05, 18), '#ffffff', { p: [0, 0, 0.1], r: LAY })], 11.93, 2.3, -Math.PI / 2, 1.5);
  // 다른 출구로 이어지는 계단
  const outs = [1, 3, 5, 8, 10], where = { 1: '종로 쪽', 3: '한옥길 쪽', 5: '왕산로 쪽', 8: '식당가 쪽', 10: '쉼터 쪽' };
  outs.forEach((no, i) => {
    const [x, z, yaw] = [[-8.6, -8.85, 0], [-4.4, -8.85, 0], [4.4, -8.85, 0], [8.6, -8.85, 0], [11.85, -5, -Math.PI / 2]][i], fx = Math.sin(yaw), fz = Math.cos(yaw);
    R.put([paint(box(2.7, 2.9, 0.1), '#5a6472', { p: [0, 1.45, 0] }), ...Array.from({ length: 7 }, (_, k) => paint(box(2.3, 0.22, 0.1 + 0.5 * (1 - k / 7)), k % 2 ? '#b9c3c9' : '#d3dadd', { p: [0, 0.11 + k * 0.24, 0.1 + 0.25 * (1 - k / 7)] })), ...[-1, 1].map((s) => paint(box(0.12, 2.9, 0.7), STEEL, { p: [s * 1.35, 1.45, 0.3] }))], x, z, yaw);
    R.glow([paint(box(2.3, 1.1, 0.04), '#fff6dc', { p: [0, 2.25, 0.08], top: '#cfe9f2' })], x, z, yaw);
    R.solid(x + fx * 0.3, z + fz * 0.3, yaw ? 0.7 : 2.8, yaw ? 2.8 : 0.7, 3);
    sheet(R, x + fx * 0.3, 3.35, z + fz * 0.3, yaw, 2.9, 0.66, [`${no}번  ${where[no]}`], { bg: '#f2c14e', head: INK, frame: INK, size: 60 });
    R.use(x + fx * 1.4, z + fz * 1.4, `${no}번 출구로 나가기`, (I) => { const d = I.doors.find((o) => o.exit === no); if (d) I.exit(d); }, { r: 1.5 });
  });
  chair(R, 10.8, 0.6, -Math.PI / 2, MINT); plant(R, -11.2, -8, 1.1, TEAL); plant(R, 11.2, -8, 1.1, CORAL); clock(R, 0, 3.9, -8.9, 0);
  host(R, 3, -3.4, Math.PI, ['역무원', 'dog', 'cook', '길을 잃으면 노선도를 보고, 마음을 잃으면 벤치에 앉으세요.', '마지막 열차가 지나가면 역도 이불을 덮어요.', '5번 출구로 나가시면 붕어빵이 있습니다. 공식 안내는 아닙니다.']); host(R, -5.2, 3.6, 0.2, ['열차 기다리는 학생', 'rabbit', 'student', '세 정거장만 가면 바다 냄새가 날 것 같지 않아요?', '저는 늘 첫 번째 칸이요. 앞이 제일 먼저 보이니까.']);
  return R;
}

Object.assign(PLANS, { gukbap, gopchang, bunsik, chicken, dabang, super: superMart, store, clothes, goods, hanok: hanokRoom, station });
