import * as THREE from 'three';
import { paint, rng } from './util.js';
import { Kit } from './city-build.js';
import { FOODS, menuFor, priceOf } from './food-data.js';

// 우리 동네 건물의 생김새: 빌라, 상가, 식당, 단층집, 한옥, 아파트, 학교. 자리는 town-plan.js가 정한다.
const CREAM = '#fff8ea', BASE = '#a89f95', GREEN = '#7dbb92', GOLD = '#f5d480';
const ball = (d = 1) => new THREE.IcosahedronGeometry(1, d);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);

// ── 간판 ───────────────────────────
// 그림 한 장(4096 x 4096)에 모두 그린다. 위쪽은 가로 간판 420칸(384 x 72), 아래쪽은 세로 간판 126칸(96 x 352).
const COLS = 10, ROWS = 42, FW = 384, FH = 72, VC = 42, VR = 3, VTOP = ROWS * FH, W = 4096, H = 4096;
export class Boards {
  constructor() {
    this.flat = []; this.tall = [];
    this.cv = document.createElement('canvas'); this.cv.width = W; this.cv.height = H;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex });
  }
  #slot(list, max, text, bg, fg) {
    let i = list.findIndex((s) => s.text === text && s.bg === bg);
    if (i < 0) i = list.length < max ? list.push({ text, bg, fg }) - 1 : Math.abs(text.length * 7) % max; // 칸이 차면 있는 것을 다시 쓴다
    return i;
  }
  #quad(kit, frame, a, b, c, d, n, u0, u1, v0, v1) {
    kit.frame(frame.ox, frame.oy, frame.oz); kit.cs = frame.cs; kit.sn = frame.sn;
    kit.quad(a, b, c, d, n, '#ffffff');
    kit.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  /** 앞면(z 방향)에 붙는 가로 간판. (x, y)는 가운데, w는 너비 */
  put(kit, frame, text, x, y, z, w, bg, fg = '#fffdf6') {
    const i = this.#slot(this.flat, COLS * ROWS, text, bg, fg), h = w * 0.1875, u = ((i % COLS) * FW) / W, v = 1 - (Math.floor(i / COLS) * FH) / H;
    this.#quad(kit, frame, [x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], [0, 0, 1], u, u + FW / W, v - FH / H, v);
  }
  /** 벽에서 튀어나온 세로 간판. 양옆에서 읽힌다. w는 튀어나온 폭 */
  hang(kit, frame, text, x, y, z, w, bg, fg = '#fffdf6') {
    const i = this.#slot(this.tall, VC * VR, text, bg, fg), h = w * (352 / 96), u = ((i % VC) * 96) / W, v = 1 - (VTOP + Math.floor(i / VC) * 352) / H, t = 0.12;
    const uv = [u, u + 96 / W, v - 352 / H, v];
    this.#quad(kit, frame, [x + t, y - h / 2, z + w], [x + t, y - h / 2, z], [x + t, y + h / 2, z], [x + t, y + h / 2, z + w], [1, 0, 0], ...uv);
    this.#quad(kit, frame, [x - t, y - h / 2, z], [x - t, y - h / 2, z + w], [x - t, y + h / 2, z + w], [x - t, y + h / 2, z], [-1, 0, 0], ...uv);
    return h;
  }
  draw() {
    const g = this.cv.getContext('2d'), font = (n) => `700 ${n}px Gaegu, "Malgun Gothic", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    this.flat.forEach((s, i) => {
      const x = (i % COLS) * FW, y = Math.floor(i / COLS) * FH;
      g.fillStyle = s.bg; g.fillRect(x, y, FW, FH);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x, y, FW, 10);
      g.fillStyle = s.fg; g.font = font(53); g.fillText(s.text, x + FW / 2, y + 40, FW - 26);
    });
    this.tall.forEach((s, i) => {
      const x = (i % VC) * 96, y = VTOP + Math.floor(i / VC) * 352, ch = [...s.text.replaceAll(' ', '')], step = Math.min(82, 328 / ch.length);
      g.fillStyle = s.bg; g.fillRect(x, y, 96, 352);
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 4; g.strokeRect(x + 5, y + 5, 86, 342);
      g.fillStyle = s.fg; g.font = font(Math.min(74, step + 4));
      ch.forEach((c, k) => g.fillText(c, x + 48, y + 176 + (k - (ch.length - 1) / 2) * step + 3));
    });
    this.tex.needsUpdate = true;
  }
}

/** 음식점 앞의 음식 그림판. 음식마다 그림, 이름, 값이 적힌 카드 한 장이고, 그림은 게임을 열 때 음식 모형을 찍은 것이다. */
const CARDS = Object.keys(FOODS), CC = 10, CW = 204, CH = 255, CR = Math.ceil(CARDS.length / CC);
export class FoodCards {
  constructor() {
    this.cv = document.createElement('canvas'); this.cv.width = CC * CW; this.cv.height = CR * CH;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex });
  }
  /** 건물 앞면(z)에 카드 한 장. (x, y)는 가운데, w는 너비 */
  put(kit, frame, id, x, y, z, w) {
    const i = CARDS.indexOf(id), h = w * (CH / CW), u = ((i % CC) * CW) / this.cv.width, v = 1 - (Math.floor(i / CC) * CH) / this.cv.height, U = u + CW / this.cv.width, V = v - CH / this.cv.height;
    kit.frame(frame.ox, frame.oy, frame.oz); kit.cs = frame.cs; kit.sn = frame.sn;
    kit.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], [0, 0, 1], '#ffffff');
    kit.uv.push(u, V, U, V, U, v, u, V, U, v, u, v);
    return h;
  }
  async draw(pictures) {
    const g = this.cv.getContext('2d'), load = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
    const images = await Promise.all(CARDS.map((id) => load(pictures[id])));
    g.textAlign = 'center'; g.textBaseline = 'middle';
    CARDS.forEach((id, i) => {
      const x = (i % CC) * CW, y = Math.floor(i / CC) * CH, back = ['#ffe9b8', '#ffd9c2', '#e3efd0', '#d8ebf0'][i % 4];
      g.fillStyle = '#fffaf0'; g.fillRect(x, y, CW, CH); g.fillStyle = back; g.fillRect(x + 7, y + 7, CW - 14, 176);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x + CW / 2, y + 102, 84, 70, 0, 0, 7); g.fill();
      if (images[i]) g.drawImage(images[i], 12, 12, 136, 136, x + 12, y + 6, 180, 180);
      g.fillStyle = '#40394a'; g.font = '700 34px Gaegu, "Malgun Gothic", sans-serif'; g.fillText(FOODS[id].name, x + CW / 2, y + 204, CW - 16);
      g.fillStyle = '#c8412f'; g.font = '700 27px Gaegu, "Malgun Gothic", sans-serif'; g.fillText(`${priceOf(id).toLocaleString()}원`, x + CW / 2, y + 236, CW - 16);
    });
    this.tex.needsUpdate = true;
  }
}

// 자료에 이름이 없는 가게에 붙이는 지어낸 이름: [이름, 세로 간판 글]
const FOOD = [['할매손 칼국수', '칼국수'], ['콩닥 콩나물국', '해장국'], ['뜨끈뜨끈 순대국', '순대국'], ['불타는 주꾸미', '주꾸미'], ['비 오는 날 파전', '파전'], ['둥글둥글 족발', '족발'], ['겨울에도 냉면', '냉면'], ['김 모락 만두', '손만두'], ['연탄불 돼지갈비', '돼지갈비'], ['한 잔 더 호프', '호프'], ['엄마 백반', '백반'], ['춘장이네 짜장', '중화요리'], ['펄떡 횟집', '횟집'], ['닭 한 마리 반', '닭한마리'], ['구름 두부', '순두부'], ['밤톨 돈까스', '돈까스'], ['세 그릇 비빔밥', '비빔밥'], ['매콤 닭갈비', '닭갈비']];
const SHOP = [['다나아 약국', '약국'], ['볕드는 부동산', '부동산'], ['찰랑 미용실', '미용실'], ['뽀송 세탁소', '세탁'], ['나사 하나 철물', '철물'], ['몽당연필 문구', '문구'], ['가죽 한 장', '가죽'], ['단추와 지퍼', '단추'], ['부릉 오토바이', '오토바이'], ['또박 인쇄소', '인쇄'], ['느린 커피', '커피'], ['방긋 사진관', '사진'], ['꽃 한 송이', '꽃집'], ['반짝 안경', '안경']];
const UP = [['얍얍 태권도', '태권도'], ['딸깍 피시방', '피시방'], ['메아리 노래방', '노래방'], ['하얀이 치과', '치과'], ['쓱싹 미술학원', '미술'], ['백점 말고 학원', '학원'], ['딱딱 당구장', '당구장'], ['도레미 피아노', '피아노'], ['허리 쭉 한의원', '한의원'], ['가위바위보 기원', '기원']];
const SIGN = ['#d65f4c', '#3f8a86', '#d99a2f', '#5570b5', '#5f9a55', '#b5587f', '#8a6a52', '#40394a'];
let at = { FOOD: 0, SHOP: 0, UP: 0 };
const take = (key, list) => list[at[key]++ % list.length];
const signColor = (text) => SIGN[[...text].reduce((n, c) => n + c.charCodeAt(0), 0) % SIGN.length];

/** 세로 간판에 쓸 짧은 이름: 무엇을 파는 집인지가 드러나는 뒷부분 */
const WORD = ['칼국수', '콩나물국밥', '소머리국밥', '순대국밥', '부대찌개', '쭈꾸미', '주꾸미', '닭한마리', '닭국수', '닭갈비', '감자탕', '해장국', '홍어', '추어탕', '갈비찜', '숯불갈비', '왕만두', '손만두', '김밥', '냉면', '밀면', '족발', '보쌈', '짬뽕', '곱창', '파전', '분식', '국수', '국밥', '치킨', '피자', '토스트', '커피', '떡방앗간', '꽈배기', '삼겹살', '편의점', '은행', '약국', '빵집'];
export const short = (name) => WORD.find((w) => name.includes(w)) ?? (name.replaceAll(' ', '').length > 6 ? name.split(' ').at(-1).slice(0, 5) : name);

/** 들어갈 수 있는 문이 앞면에서 옆으로 비켜난 거리 */
export const DOOR_U = 1.9;

/** 건물 하나를 짓는다. K: { body, lit, dim, board, boards }. 꼭대기 높이를 돌려준다. */
export function raise(b, K, y0) {
  const { body, lit, dim } = K, { w, d } = b, r = rng(Math.round(b.x * 31 + b.z * 97 + 9000)), pick = (a) => a[Math.floor(r() * a.length)];
  for (const k of [body, lit, dim]) k.frame(b.x, y0, b.z, b.yaw);
  const glass = (p) => (r() < p ? lit : dim);
  const win = (s, u, y, pw, ph, p = 0.5, frame = CREAM) => { body.pane(s, w, d, u, y - 0.1, pw + 0.24, ph + 0.2, 0.05, frame); glass(p).pane(s, w, d, u, y, pw, ph, 0.09, '#ffffff'); if (pw > 1.3) body.pane(s, w, d, u, y, 0.07, ph, 0.11, frame); };
  const rowOf = (s, y, pw, ph, gap, p, skip = () => false, frame) => { const span = (s % 2 ? d : w) - 1.2, n = Math.max(1, Math.floor(span / gap)); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (span / n); if (!skip(u)) win(s, u, y, pw, ph, p, frame); } };
  const sign = (text, x, y, sw, c = signColor(text)) => { body.box(x, y - sw * 0.094 - 0.09, d / 2 + 0.16, sw + 0.18, sw * 0.1875 + 0.18, 0.32, CREAM); K.boards.put(K.board, body, text, x, y, d / 2 + 0.34, sw, c); };
  const hang = (text, x, y, c = signColor(text), sw = 0.8) => { const h = K.boards.hang(K.board, body, text, x, y, d / 2 + 0.24, sw, c); body.box(x, y - h / 2 - 0.05, d / 2 + 0.24 + sw / 2, 0.2, h + 0.1, sw + 0.1, CREAM); for (const q of [-1, 1]) body.box(x, y + q * h * 0.32, d / 2 + 0.12, 0.08, 0.08, 0.26, '#7b8499'); };
  /** 가게 앞의 음식 그림판: u가 가운데, wide 안에 들어가는 만큼. 그 앞에 서면 차림표를 볼 수 있다. */
  const cards = (name, u, wide, z = d / 2 + 0.17) => {
    const list = menuFor(name).slice(0, Math.max(1, Math.min(3, Math.floor(wide / 1.04)))), n = list.length;
    body.box(u, 0.5, z - 0.05, n * 0.98 + 0.12, 1.36, 0.1, '#6f5444', '#8a6a52', true);
    list.forEach((id, i) => K.cards.put(K.food, body, id, u + (i - (n - 1) / 2) * 0.98, 1.18, z + 0.02, 0.94));
    K.fronts.push({ b, name, u, list: menuFor(name) });
  };
  /** 멀리서도 보이는 커다란 음식 그림 */
  const poster = (name, u, y, pw) => { const h = pw * 1.25; body.box(u, y - h / 2 - 0.08, d / 2 + 0.1, pw + 0.16, h + 0.16, 0.16, CREAM); K.cards.put(K.food, body, menuFor(name)[0], u, y, d / 2 + 0.2, pw); };
  const awning = (x, y, aw, out, c) => {
    const n = Math.max(3, Math.round(aw / 0.8)), q = aw / n, z = d / 2, l = Math.hypot(out, 0.6);
    for (let i = 0; i < n; i++) { const a = x - aw / 2 + i * q, col = i % 2 ? CREAM : c; body.quad([a, y - 0.6, z + out], [a + q, y - 0.6, z + out], [a + q, y, z], [a, y, z], [0, out / l, 0.6 / l], col); body.quad([a, y - 0.85, z + out], [a + q, y - 0.85, z + out], [a + q, y - 0.6, z + out], [a, y - 0.6, z + out], [0, 0, 1], col); body.quad([a, y - 0.02, z], [a + q, y - 0.02, z], [a + q, y - 0.62, z + out], [a, y - 0.62, z + out], [0, -out / l, -0.6 / l], '#e9dcc6'); }
  };
  /** 옥상: 초록 바닥, 난간, 옥탑, 물탱크, 빨래와 화분 */
  const roof = (y, wall, rich = 1) => {
    body.box(0, y, 0, w + 0.24, 0.22, d + 0.24, wall, CREAM, true);
    for (const s of [-1, 1]) { body.box(0, y + 0.22, s * (d / 2 - 0.02), w + 0.2, 0.7, 0.24, wall, CREAM); body.box(s * (w / 2 - 0.02), y + 0.22, 0, 0.24, 0.7, d - 0.24, wall, CREAM); }
    body.quad([-w / 2 + 0.1, y + 0.25, d / 2 - 0.1], [w / 2 - 0.1, y + 0.25, d / 2 - 0.1], [w / 2 - 0.1, y + 0.25, -d / 2 + 0.1], [-w / 2 + 0.1, y + 0.25, -d / 2 + 0.1], [0, 1, 0], GREEN);
    const f = y + 0.25, rx = -w * 0.24, rz = -d * 0.22;
    body.box(rx, f, rz, w * 0.36, 2.3, d * 0.36, wall, CREAM); body.box(rx, f + 2.3, rz, w * 0.42, 0.16, d * 0.42, BASE, '#cfc3b6', true); body.box(rx + w * 0.02, f, rz + d * 0.18 + 0.03, 0.9, 1.85, 0.08, '#5b9aa0');
    const c = pick(['#5d83bd', '#e8b84a', '#5d83bd']), tx = w * 0.27, tz = -d * 0.26;
    for (const [a, q] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) body.box(tx + a, f, tz + q, 0.12, 0.8, 0.12, '#8f93a8');
    body.prism(tx, tz, 1.7, 1.7, 0.8, f + 0.8, f + 2.1, c, c); body.prism(tx, tz, 0.9, 0.9, 0.42, f + 2.1, f + 2.35, c, '#ffffff');
    if (!rich) return;
    if (r() < 0.6) { // 빨랫줄
      for (const q of [-1, 1]) body.box(w * 0.12 + q * w * 0.26, f, d * 0.22, 0.08, 1.8, 0.08, '#8f93a8');
      for (let i = 0; i < 5; i++) body.box(w * 0.12 + (i - 2) * w * 0.1, f + 0.85 + (i % 2) * 0.12, d * 0.22, w * 0.075, 0.85 - (i % 2) * 0.12, 0.05, pick(['#ffffff', '#a9cfe0', '#f2b7a8', '#f5d480', '#c4dba6', '#d9c2e6']), '#ffffff', true);
      body.box(w * 0.12, f + 1.7, d * 0.22, w * 0.52, 0.03, 0.03, '#ffffff');
    } else if (r() < 0.55) { body.box(w * 0.14, f, d * 0.2, w * 0.34, 0.05, d * 0.24, '#e7cf9a'); for (let i = 0; i < 9; i++) body.box(w * 0.14 + (i % 3 - 1) * w * 0.1, f + 0.05, d * 0.2 + (Math.floor(i / 3) - 1) * d * 0.07, w * 0.08, 0.07, d * 0.05, '#c8483a', '#e0604c'); } // 고추 말리기
    for (let i = 0; i < 4; i++) { const x = -w * 0.38 + i * 0.75; body.box(x, f, d * 0.4, 0.5, 0.36, 0.4, pick(['#c9825e', '#5d83bd', '#e0705d']), '#dd9c76'); body.prism(x, d * 0.4, 0.5, 0.45, 0.2, f + 0.34, f + 0.75, '#5f9a55', '#a7d277'); }
  };
  const door = (x) => { // 들어갈 수 있는 문: 도시와 같은 금빛 테두리, 산호색 문, 등불 두 개
    const z = d / 2;
    body.box(x, 0, z + 0.12, 2.7, 2.75, 0.24, '#e2b04e', GOLD); body.box(x, 0.02, z + 0.18, 2.15, 2.45, 0.22, '#c8523f', '#e4705a');
    for (const s of [-1, 1]) { lit.pane(0, w, d, x + s * 0.52, 0.95, 0.74, 1.25, 0.31, '#ffffff'); body.box(x + s * 0.12, 0.9, z + 0.33, 0.07, 0.4, 0.07, GOLD); body.box(x + s * 1.62, 2.15, z + 0.2, 0.08, 0.08, 0.4, '#6f5444'); lit.prism(x + s * 1.62, z + 0.42, 0.34, 0.34, 0.16, 1.62, 2.1, '#ffffff'); }
    body.box(x, 0, z + 0.95, 2.1, 0.045, 1.1, '#c8523f'); body.box(x, 0, z + 0.95, 1.7, 0.055, 0.8, GOLD);
  };
  /** 유리문이 달린 1층 가게. u0..u1 사이 */
  const shopfront = (u0, u1, c) => {
    const sw = u1 - u0, cx = (u0 + u1) / 2, n = Math.max(2, Math.round(sw / 1.5));
    body.pane(0, w, d, cx, 0.1, sw, 2.6, 0.06, c);
    for (let i = 0; i < n; i++) (r() < 0.85 ? lit : dim).pane(0, w, d, u0 + (i + 0.5) * (sw / n), 0.35, sw / n - 0.2, 2.2, 0.11, '#ffffff');
    body.pane(0, w, d, cx, 1.15, sw, 0.1, 0.13, c);
  };
  const cooler = (s, u, y) => { const a = (s * Math.PI) / 2, nx = Math.round(Math.sin(a)), nz = Math.round(Math.cos(a)), o = (s % 2 ? w : d) / 2 + 0.28; body.box(nx * o + nz * u, y, nz * o - nx * u, nx ? 0.45 : 0.95, 0.65, nx ? 0.95 : 0.45, '#e6e8ea', '#ffffff', true); };
  const skirt = () => body.box(0, -1.9, 0, w + 0.1, 2, d + 0.1, BASE); // 비탈에서도 밑이 뜨지 않게

  // ── 붉은 벽돌 빌라: 1층은 기둥만 있는 주차장이거나 반지하, 층마다 발코니
  if (b.kind === 'villa') {
    const f = 2.75, piloti = b.floors > 2 && r() < 0.5, g = piloti ? 2.5 : 0.7, h = g + b.floors * f, light = pick(['#efe0cc', '#e6d6c6']);
    skirt();
    if (piloti) {
      body.box(-w * 0.32, 0, -d * 0.1, w * 0.36, g, d * 0.8, b.wall); for (const x of [0.06, 0.46]) for (const z of [-0.44, 0.44]) body.box(w * x, 0, d * z, 0.5, g, 0.5, light);
      body.box(w * 0.26, 0.45, 0, 1.7, 0.7, 3.4, pick(['#e6e8ea', '#8fa7c4', '#d9c27a']), '#ffffff', true); body.box(w * 0.26, 1.1, -0.2, 1.45, 0.55, 1.9, '#6f7f94', '#a9bccb'); for (const [a, q] of [[-0.75, -1.1], [0.75, -1.1], [-0.75, 1.1], [0.75, 1.1]]) body.box(w * 0.26 + a, 0.05, q, 0.24, 0.6, 0.6, '#5a5262');
    } else { for (const u of [-w * 0.3, w * 0.3]) win(0, u, 0.12, 1.3, 0.42, 0.4, light); }
    body.box(0, g, 0, w, h - g, d, b.wall, b.wall, true);
    // 벽돌 줄눈과 층 사이 띠
    for (let i = 0; i <= b.floors; i++) body.box(0, g + i * f - 0.12, 0, w + 0.12, 0.2, d + 0.12, light, light, true);
    for (let y = g + 0.5; y < h - 0.3; y += 0.62) for (const s of [0, 1, 3]) body.pane(s, w, d, 0, y, (s % 2 ? d : w) - 0.1, 0.045, 0.02, '#d8a08a');
    const sx = b.w * (r() < 0.5 ? -0.06 : 0.06); // 가운데 계단실
    body.box(sx, 0, d / 2 + 0.12, 1.9, h + 0.3, 0.26, light); body.box(sx, 0, d / 2 + 0.24, 1.25, 2.15, 0.1, '#5b7f86', '#7ca4a8'); body.box(sx, 2.35, d / 2 + 0.65, 2.3, 0.14, 1.1, light, CREAM, true);
    for (let i = 0; i < b.floors; i++) {
      const y = g + i * f + 0.85;
      if (y > 3) { body.pane(0, w, d, sx, y, 1, 1.1, 0.26, CREAM); glass(0.5).pane(0, w, d, sx, y + 0.08, 0.8, 0.94, 0.29, '#ffffff'); }
      for (const u of [-w * 0.31, w * 0.31]) {
        win(0, u, y, 2, 1.35, 0.55);
        body.box(u, y - 0.5, d / 2 + 0.3, 2.5, 0.1, 0.6, light, light, true); for (let k = 0; k < 7; k++) body.box(u - 1.2 + k * 0.4, y - 0.4, d / 2 + 0.56, 0.05, 0.6, 0.05, '#7b8499'); body.box(u, y + 0.2, d / 2 + 0.56, 2.5, 0.07, 0.07, '#7b8499');
        if (r() < 0.35) cooler(0, u + 0.6, y - 0.4); else if (r() < 0.4) for (const k of [-0.7, -0.1]) body.box(u + k, y - 0.4, d / 2 + 0.36, 0.4, 0.45, 0.3, '#c9825e', '#a7d277');
      }
      rowOf(1, y, 1.2, 1.1, 3.6, 0.5); rowOf(3, y, 1.2, 1.1, 3.6, 0.5); rowOf(2, y, 1.2, 1.1, 3, 0.45);
    }
    body.box(w / 2 - 0.25, 0, d / 2 + 0.1, 0.12, h, 0.12, '#d9b04e'); // 가스관
    roof(h, b.wall);
    return y0 + h + 0.9;
  }

  // ── 골목 상가와 큰길 건물: 1층 가게, 층마다 다른 간판
  if (b.kind === 'sangga' || b.kind === 'office') {
    const big = b.kind === 'office', g = 3.5, f = big ? 3.1 : 2.9, h = g + (b.floors - 1) * f;
    skirt();
    body.prism(0, 0, w, d, 0.3, 0, h, b.wall, b.wall); body.prism(0, 0, w + 0.1, d + 0.1, 0.3, 0, 0.3, BASE);
    const n = Math.max(b.shops?.length > 1 && w > 9 ? 2 : 1, Math.min(b.shops?.length ?? 0, Math.floor(w / 5)), w > 11.5 ? 2 : 1, Math.floor(w / 9)), stair = 1.7, span = (w - 0.8 - stair) / n;
    for (let i = 0; i < n; i++) {
      const [name] = b.shops ? b.shops[i % b.shops.length] : r() < 0.4 ? take('FOOD', FOOD) : take('SHOP', SHOP), c = signColor(name), u0 = -w / 2 + 0.4 + i * span;
      shopfront(u0 + 0.12, u0 + span - 0.12, c); sign(name, u0 + span / 2, 3.18, Math.min(span - 0.4, 4.6), c);
      const eats = b.shops && b.shops[i % b.shops.length][1];
      if (eats) cards(name, u0 + Math.min(span / 2, 1.8), Math.min(3.2, span - 0.5)); else if (r() < 0.4) awning(u0 + span / 2, 2.72, span - 0.5, 1, c);
    }
    const sx = w / 2 - 0.4 - stair / 2; body.box(sx, 0, d / 2 + 0.05, stair - 0.2, 2.6, 0.1, '#6f7488'); lit.pane(0, w, d, sx, 0.9, 0.8, 1.3, 0.12, '#ffffff');
    const banded = big && r() < 0.6;
    for (let i = 1; i < b.floors; i++) {
      const y = g + (i - 1) * f + 0.75;
      if (banded) { for (const s of [0, 1, 3]) { const len = (s % 2 ? d : w) - 0.9, m = Math.round(len / 1.7); body.pane(s, w, d, 0, y - 0.1, len + 0.1, 1.85, 0.04, '#8f9bb0'); for (let k = 0; k < m; k++) glass(0.55).pane(s, w, d, (k - (m - 1) / 2) * (len / m), y, len / m - 0.14, 1.65, 0.08, '#ffffff'); } } else { rowOf(0, y + (i < 3 ? 0.35 : 0), 1.7, 1.3, 2.3, 0.55); rowOf(1, y, 1.5, 1.35, 3, 0.45); rowOf(3, y, 1.5, 1.35, 3, 0.45); }
      rowOf(2, y, 1.2, 1.2, 3, 0.45);
      const up = b.ups?.[i - 1]; if (up || (i < (big ? 4 : b.floors) && r() < (b.shops ? 0.4 : 0.72))) { const name = up ?? take('UP', UP)[0]; sign(name, (r() - 0.5) * (w - 5), y - 0.42, Math.min(3.4, w * 0.36)); }
      if (r() < 0.3) cooler(1, (r() - 0.5) * (d - 3), y - 0.4);
    }
    // 세로로 달린 돌출 간판들
    let y = g + 1.9; const side = r() < 0.5 ? -1 : 1;
    for (let i = 0; i < Math.min(b.floors - 1, big ? 3 : 2) && y + 1.6 < h; i++, y += 3.15) hang(b.shops?.[i] ? short(b.shops[i][0]) : (r() < 0.45 ? take('FOOD', FOOD) : take('UP', UP))[1], side * (w / 2 - 0.5), y);
    roof(h, b.wall, !big);
    if (big && b.floors > 9) { body.box(w * 0.2, h + 0.4, -d * 0.1, 0.16, 4.2, 0.16, '#8f93a8'); lit.box(w * 0.2, h + 4.6, -d * 0.1, 0.4, 0.4, 0.4, '#ffffff'); }
    return y0 + h + 0.9;
  }

  // ── 식당: 유리문, 큰 간판, 가게 앞 물건
  if (b.kind === 'eatery') {
    const g = 3.3, f = 2.8, h = g + (b.floors - 1) * f, [name, tall] = b.door ? [b.door.name, { gukbap: '국밥', gopchang: '곱창', bunsik: '떡볶이', chicken: '치킨', dabang: '다방', super: '슈퍼', store: '편의점', clothes: '옷가게', goods: '잡화' }[b.door.room]] : b.shops ? [b.shops[0][0], short(b.shops[0][0])] : take('FOOD', FOOD), c = b.door ? b.color : signColor(name);
    skirt();
    body.box(0, 0, 0, w, h, d, b.wall, b.wall); body.box(0, 0, 0, w + 0.1, 0.35, d + 0.1, BASE);
    if (b.door) { door(DOOR_U); shopfront(-w / 2 + 0.25, DOOR_U - 1.5, c); if (w / 2 > DOOR_U + 1.9) body.pane(0, w, d, (w / 2 + DOOR_U + 1.4) / 2, 0.35, w / 2 - DOOR_U - 1.6, 2.2, 0.05, '#ffffff'); } else shopfront(-w / 2 + 0.25, w / 2 - 0.25, c);
    body.box(0, 2.78, d / 2 + 0.14, w, 1.08, 0.28, c); K.boards.put(K.board, body, name, 0, 3.32, d / 2 + 0.3, Math.min(w - 0.5, 5.4), c);
    if (b.door || r() < 0.55) awning(b.door ? (-w / 2 + DOOR_U - 1.5) / 2 : 0, 2.74, b.door ? w / 2 + DOOR_U - 1.7 : w - 0.6, 1.15, c);
    { // 음식 그림판은 가게 앞 물건의 반대쪽에
      const q = b.door ? -1 : (rng(Math.round(b.x * 13 + b.z * 7 + 700))() - 0.5) * (w - 3.4) > 0 ? -1 : 1, menu = b.shops || ['gukbap', 'gopchang', 'chicken', 'bunsik', 'dabang'].includes(b.door?.room);
      if (menu && !b.door) cards(name, q * (w / 2 - 1.75), 3.1);
      if (menu && b.floors > 1 && w > 6) poster(name, -q * (w / 2 - 1.35), g + 1.45, 1.55);
    }
    if (h > 5) hang(tall, (r() < 0.5 ? -1 : 1) * (w / 2 - 0.4), 5.55, c, 0.72); else hang(tall, w / 2 - 0.35, 4.75, c, 0.55);
    for (let i = 1; i < b.floors; i++) { const y = g + (i - 1) * f + 1; for (const s of [0, 1, 2, 3]) rowOf(s, y, 1.5, 1.15, 2.4, 0.5); if (b.ups?.[i - 1]) sign(b.ups[i - 1], 0, y + 1.42, Math.min(3.4, w * 0.5)); if (r() < 0.5) cooler(0, (r() - 0.5) * (w - 3), y - 0.85); }
    if (b.floors === 1 && r() < 0.5) { body.gable(w + 0.6, d + 0.8, h, 1.7, '#5f7f92', '#86a8b6', b.wall); return y0 + h + 1; }
    roof(h, b.wall, b.floors > 1);
    body.box(w * 0.42, 0.6, -d / 2 - 0.2, 0.5, h + 0.6, 0.4, '#b9bcc6', '#e6e8ea'); // 환기통
    return y0 + h + 0.9;
  }

  // ── 단층집: 기와나 슬레이트 지붕, 초록 대문과 담
  if (b.kind === 'house') {
    const h = 2.85, tile = r() < 0.6, roofC = tile ? pick(['#5f6a80', '#6f7f9a', '#7a6a72']) : pick(['#c9705d', '#4f8f8a', '#d29350']), hd = d - 2.2;
    skirt();
    for (const k of [body, lit, dim]) k.frame(b.x - Math.sin(b.yaw) * 1.1, y0, b.z - Math.cos(b.yaw) * 1.1, b.yaw);
    const W2 = w - 0.6, wall2 = (u, y, pw, ph, s = 0) => { body.pane(s, W2, hd, u, y - 0.1, pw + 0.24, ph + 0.2, 0.05, '#a5795a'); glass(0.6).pane(s, W2, hd, u, y, pw, ph, 0.09, '#ffffff'); body.pane(s, W2, hd, u, y, 0.07, ph, 0.11, '#a5795a'); };
    body.box(0, 0, 0, W2, h, hd, b.wall, CREAM); body.box(0, 0, 0, W2 + 0.1, 0.4, hd + 0.1, BASE);
    wall2(-W2 * 0.27, 1.05, 1.9, 1.2); wall2(W2 * 0.3, 1.05, 1.5, 1.2); wall2(0, 1.1, 1.3, 1.1, 1); wall2(0, 1.1, 1.3, 1.1, 3); wall2(0, 1.1, 1.6, 1, 2); body.box(W2 * 0.04, 0, hd / 2 + 0.05, 1.05, 2.1, 0.1, '#a5795a', '#c99a6b');
    if (tile) giwa(body, W2 + 1.1, hd + 1.3, h, 1.75, roofC); else body.gable(W2 + 0.9, hd + 1, h, 1.7, roofC, roofC, b.wall);
    for (const k of [body, lit, dim]) k.frame(b.x, y0, b.z, b.yaw);
    // 담과 대문
    const z = d / 2 - 0.12, gx = W2 * 0.05, c = pick(['#4f8f8a', '#5d83bd', '#a8465a', '#6f9a72']);
    for (const [a, e] of [[-w / 2, gx - 0.95], [gx + 0.95, w / 2]]) { body.box((a + e) / 2, 0, z, e - a, 1.55, 0.24, b.wall === '#f3e2c7' ? '#c4705a' : '#e6d6c6', CREAM); body.box((a + e) / 2, 1.55, z, e - a + 0.06, 0.16, 0.42, roofC, roofC, true); }
    for (const s of [-1, 1]) { body.box(gx + s * 0.95, 0, z, 0.34, 2.25, 0.34, CREAM); body.box(s * (w / 2 - 0.12), 0, d / 2 - 0.9, 0.22, 1.5, 1.6, '#e6d6c6', CREAM); body.box(gx + s * 0.42, 0.08, z, 0.78, 1.95, 0.14, c, c); body.box(gx + s * 0.12, 1, z + 0.1, 0.1, 0.16, 0.08, GOLD); }
    body.box(gx, 2.25, z, 2.6, 0.18, 0.75, roofC, roofC, true);
    if (r() < 0.6) for (let i = 0; i < 3; i++) { body.box(-w / 2 + 0.6 + i * 0.7, 0, d / 2 + 0.16, 0.5, 0.34, 0.34, '#c9825e', '#dd9c76'); body.prism(-w / 2 + 0.6 + i * 0.7, d / 2 + 0.16, 0.46, 0.4, 0.18, 0.32, 0.75, '#5f9a55', '#a7d277'); }
    return y0 + h + 1.4;
  }

  // ── 아파트: 긴 판상형, 복도와 발코니, 옆면의 동 번호
  if (b.kind === 'apt') {
    const f = 2.8, h = 0.8 + b.floors * f, n = Math.round(w / 4.6), q = (w - 0.6) / n;
    body.box(0, 0, 0, w, h, d, b.wall, '#ffffff'); body.box(0, 0, 0, w + 0.2, 0.8, d + 0.2, BASE);
    for (let i = 0; i <= n; i++) body.box(-w / 2 + 0.3 + i * q, 0, d / 2 + 0.25, 0.28, h, 0.5, CREAM, '#ffffff');
    for (let j = 0; j < b.floors; j++) { const y = 0.8 + j * f; body.box(0, y - 0.1, d / 2 + 0.3, w, 0.2, 0.6, CREAM, CREAM, true); for (let i = 0; i < n; i++) { const u = -w / 2 + 0.3 + (i + 0.5) * q; glass(0.55).pane(0, w, d, u, y + 0.75, q - 0.5, 1.45, 0.06, '#ffffff'); body.pane(0, w, d, u, y + 0.75, 0.08, 1.45, 0.08, CREAM); win(2, u, y + 0.9, 1.3, 1.1, 0.4); } }
    for (const s of [1, 3]) { body.pane(s, w, d, 0, h - 9, d * 0.5, 7.4, 0.04, b.roof); }
    for (const [yaw, o] of [[Math.PI / 2, 1], [-Math.PI / 2, -1]]) { const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), fr = new Kit().frame(b.x + o * (w / 2) * cs, y0, b.z - o * (w / 2) * sn, b.yaw + yaw); K.boards.put(K.board, fr, String(b.no), 0, h - 4, 0.12, d * 0.46, b.roof); }
    body.box(0, h, 0, w + 0.5, 0.5, d + 0.9, b.roof, b.roof, true); body.box(0, h + 0.5, -0.5, w * 0.3, 2.6, d * 0.5, b.wall, '#ffffff'); body.box(0, h + 3.1, -0.5, w * 0.34, 0.3, d * 0.6, b.roof, b.roof, true);
    body.box(0, 0, d / 2 + 0.9, 3, 2.7, 1.6, b.roof, CREAM); lit.box(0, 0.1, d / 2 + 1.72, 1.8, 2.1, 0.04, '#ffffff');
    return y0 + h + 1;
  }

  // ── 학교: 나란한 창, 둥근 시계, 현관
  const f = 3.1, h = 0.6 + b.floors * f;
  body.box(0, 0, 0, w, h, d, b.wall, CREAM); body.box(0, 0, 0, w + 0.2, 0.6, d + 0.2, BASE);
  for (let i = 0; i < b.floors; i++) { const y = 0.6 + i * f; for (const s of [0, 2]) rowOf(s, y + 0.8, 1.9, 1.5, 2.35, 0.35, (u) => s === 0 && Math.abs(u) < 2.4); for (const s of [1, 3]) rowOf(s, y + 0.8, 1.3, 1.4, 3, 0.35); body.box(0, y - 0.1, 0, w + 0.24, 0.2, d + 0.24, b.roof, b.roof, true); }
  body.box(0, 0, d / 2 + 0.5, 5.2, h + 1.4, 1, '#e59a78', '#f3c9a2'); body.box(0, 0, d / 2 + 2, 7, 0.25, 3, BASE, '#d8cbbb'); body.box(0, 3, d / 2 + 2, 7, 0.3, 3, b.roof, CREAM, true); for (const s of [-1, 1]) body.box(s * 3.1, 0, d / 2 + 3.2, 0.4, 3, 0.4, CREAM);
  lit.box(0, 0.25, d / 2 + 1.02, 3, 2.4, 0.04, '#ffffff'); body.add(paint(cyl(1.15, 1.15, 0.2, 28), GOLD, { p: [0, h - 0.6, d / 2 + 1.02], r: [Math.PI / 2, 0, 0] }), paint(cyl(0.98, 0.98, 0.24, 28), '#ffffff', { p: [0, h - 0.6, d / 2 + 1.03], r: [Math.PI / 2, 0, 0] }), paint(new THREE.BoxGeometry(0.09, 0.7, 0.05), '#40394a', { p: [0, h - 0.3, d / 2 + 1.18] }), paint(new THREE.BoxGeometry(0.5, 0.09, 0.05), '#40394a', { p: [0.22, h - 0.6, d / 2 + 1.18] }));
  K.boards.put(K.board, body, '대광고등학교', 0, 3.55, d / 2 + 3.54, 5, '#3f8a86'); body.box(0, 3.05, d / 2 + 3.4, 5.2, 1, 0.24, CREAM);
  roof(h, b.wall, 0);
  return y0 + h + 1;
}

/** 기와지붕: 골이 진 팔작지붕 느낌. 밑면이 y에 놓이고 처마 끝이 살짝 들린다. */
export function giwa(k, w, d, y, h, c = '#5f6a80', top = '#8b97ad') {
  const n = Math.max(6, Math.round(w / 0.55)), q = w / n, steps = 4;
  const prof = (t) => y + h * (1 - Math.pow(1 - t, 1.55)) + 0; // t 0 처마, 1 용마루. 아래로 갈수록 완만하다
  for (const s of [-1, 1]) for (let j = 0; j < steps; j++) {
    const t0 = j / steps, t1 = (j + 1) / steps, z0 = s * (d / 2) * (1 - t0), z1 = s * (d / 2) * (1 - t1), l = Math.hypot(z1 - z0, prof(t1) - prof(t0)), nn = [0, Math.abs(z1 - z0) / l, (s * (prof(t1) - prof(t0))) / l];
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + i * q, x1 = x0 + q, lift = (x) => Math.pow(Math.abs(x) / (w / 2), 4) * 0.34 * (1 - t0), P = (x, z, t, up = 0) => [x, prof(t) + lift(x) + up, z];
      const a = P(x0, z0, t0), b = P(x1, z0, t0), e = P(x1, z1, t1), g = P(x0, z1, t1), col = i % 2 ? c : top;
      if (s > 0) k.quad(a, b, e, g, nn, col, i % 2 ? c : top); else k.quad(b, a, g, e, nn, col);
      if (!j) { if (s > 0) k.quad([x0, a[1] - 0.2, z0], [x1, b[1] - 0.2, z0], b, a, [0, 0, 1], i % 2 ? '#4f586c' : '#d8cbbb'); else k.quad([x1, b[1] - 0.2, z0], [x0, a[1] - 0.2, z0], a, b, [0, 0, -1], i % 2 ? '#4f586c' : '#d8cbbb'); }
    }
  }
  k.box(0, y + h - 0.05, 0, w + 0.1, 0.3, 0.34, '#e9e0d2', '#4f586c');
  for (const s of [-1, 1]) {
    k.box(s * (w / 2), y + h - 0.02, 0, 0.3, 0.5, 0.42, c, top);
    const e = s * (w / 2 - 0.45), A = [e, y, d / 2 - 0.35], B = [e, y, -d / 2 + 0.35], T = [e, y + h - 0.1, 0];
    if (s > 0) k.tri(A, B, T, [1, 0, 0], '#f3e2c7'); else k.tri(B, A, T, [-1, 0, 0], '#f3e2c7');
  }
  k.quad([-w / 2, y - 0.02, -d / 2], [w / 2, y - 0.02, -d / 2], [w / 2, y - 0.02, d / 2], [-w / 2, y - 0.02, d / 2], [0, -1, 0], '#a5795a');
}

/** 한옥 한 채와 마당. (0, 0)은 마당 가운데, 앞은 +z. y0는 마당 높이 */
export function hanok(body, lit) {
  const W = '#8a5f45', T = '#a8785a', P = '#fbf1dc';
  const wing = (x, z, w, d, turn) => {
    const old = { ox: body.ox, oy: body.oy, oz: body.oz, cs: body.cs, sn: body.sn }, cs = old.cs, sn = old.sn, yaw = Math.atan2(sn, cs) + turn;
    for (const k of [body, lit]) k.frame(old.ox + x * cs + z * sn, old.oy, old.oz - x * sn + z * cs, yaw);
    body.box(0, 0, 0, w + 1, 0.5, d + 1, '#b9aea3', '#d8cbbb'); body.box(0, 0.5, 0, w, 2.5, d, P, '#fff8ea');
    const n = Math.round(w / 2.3);
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) body.box(-w / 2 + (i * w) / n, 0.5, s * d / 2, 0.26, 2.55, 0.26, W, T);
    body.box(0, 2.75, d / 2, w, 0.3, 0.26, W, T); body.box(0, 0.5, d / 2 + 0.55, w, 0.26, 1.1, '#c99a6b', '#deb688', true);
    for (let i = 0; i < n; i++) { const u = -w / 2 + ((i + 0.5) * w) / n, pw = w / n - 0.4; lit.pane(0, w, d, u, 0.85, pw, 1.85, 0.05, '#fff6de'); for (let j = -2; j <= 2; j++) body.pane(0, w, d, u + (j * pw) / 4, 0.85, 0.06, 1.85, 0.09, T); for (const y of [0.85, 1.3, 1.75, 2.2, 2.65]) body.pane(0, w, d, u, y, pw, 0.06, 0.09, T); }
    giwa(body, w + 2, d + 2.6, 3, 1.9);
    for (const k of [body, lit]) { k.frame(old.ox, old.oy, old.oz); k.cs = old.cs; k.sn = old.sn; }
  };
  wing(0.5, -4.2, 11.5, 4.4, 0);
  wing(-7.6, 1.2, 6.4, 3.8, Math.PI / 2);
}

// ── 이 동네의 나무 ───────────────────────────
let fine = 2;
const leaf = (c, top, p, s) => paint(ball(fine), c, { p, s, top });
const stem = (h, a, b, c = '#8a6a52') => paint(cyl(b, a, h, 7), c, { p: [0, h / 2 - 0.3, 0], top: '#a78467' });
const TREES = {
  ginkgo: () => [stem(2.8, 0.26, 0.15), leaf('#e2a92f', '#fbdc66', [0, 3.5, 0], [1.35, 1.35, 1.35]), leaf('#e8b437', '#ffe780', [0.35, 4.7, 0.1], [1, 1.1, 1]), leaf('#dda22c', '#f7d357', [-0.75, 3.1, 0.3], [0.8, 0.75, 0.8]), leaf('#e2a92f', '#fff0a0', [0, 5.7, 0], [0.58, 0.8, 0.58])],
  zelkova: () => [stem(2.6, 0.32, 0.2), leaf('#b9853f', '#e6bf63', [0, 3.6, 0], [1.9, 1.25, 1.8]), leaf('#a9743a', '#dda857', [1, 3.1, 0.4], [1.05, 0.85, 1]), leaf('#c28d45', '#efcf78', [-0.9, 3.3, -0.4], [1.1, 0.9, 1.05]), leaf('#bf8a42', '#f3d98a', [0.1, 4.5, 0], [1.15, 0.8, 1.1])],
  maple: () => [stem(2.2, 0.24, 0.15), leaf('#c4523f', '#ef8a5c', [0, 3, 0], [1.45, 1.15, 1.4]), leaf('#b84a3c', '#e8774f', [0.85, 2.7, 0.3], [0.85, 0.75, 0.85]), leaf('#cc5a43', '#f6a26c', [-0.7, 2.8, -0.3], [0.9, 0.75, 0.9]), leaf('#d0613f', '#f9b87c', [0.1, 3.9, 0.05], [0.85, 0.75, 0.85])],
  persimmon: () => [stem(2.6, 0.26, 0.16, '#6f5a4c'), leaf('#8f9a4a', '#c9c266', [0, 3.3, 0], [1.6, 1.1, 1.5]), leaf('#9c8a40', '#d9b95e', [0.8, 3.9, 0.2], [0.9, 0.7, 0.9]), leaf('#86914a', '#bdbb60', [-0.8, 3.8, -0.2], [0.9, 0.7, 0.9]), ...Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, k = ((i * 7) % 11) / 11; return paint(ball(1), '#ee7a2c', { p: [Math.cos(a) * (1.25 + k * 0.4), 2.7 + k * 1.9, Math.sin(a) * (1.2 + k * 0.4)], s: [0.2, 0.17, 0.2], top: '#ffa64d' }); })],
};
export function treeGeo(kind, merge) { fine = 2; const near = merge(TREES[kind]()); fine = 1; const far = merge(TREES[kind]()); fine = 2; return [near, far]; }
export const TREE_KINDS = Object.keys(TREES);
