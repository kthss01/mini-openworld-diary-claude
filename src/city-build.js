import * as THREE from 'three';
import { rng, paint } from './util.js';
import { AWNINGS } from './city-plan.js';

const cols = new Map();
const rgb = (hex) => { if (!cols.has(hex)) cols.set(hex, new THREE.Color(hex)); return cols.get(hex); };

/** 많은 도형을 한 덩어리로 바로 쌓는 도구. frame()으로 정한 자리와 방향 안에서 그린다. */
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; this.frame(0, 0, 0); }
  frame(x, y, z, yaw = 0) { this.ox = x; this.oy = y; this.oz = z; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); return this; }
  #v([x, y, z], [a, b, c], q) {
    const { cs, sn } = this;
    this.p.push(this.ox + x * cs + z * sn, this.oy + y, this.oz - x * sn + z * cs);
    this.n.push(a * cs + c * sn, b, -a * sn + c * cs);
    this.c.push(q.r, q.g, q.b);
  }
  tri(a, b, c, n, col) { const q = rgb(col); this.#v(a, n, q); this.#v(b, n, q); this.#v(c, n, q); }
  /** 왼쪽 아래부터 반시계 방향. 아래와 위의 색이 다를 수 있고, 양쪽 끝의 방향도 다르게 줄 수 있다. */
  quad(a, b, c, d, n, col, top = col, n2 = n) {
    const q = rgb(col), t = rgb(top);
    this.#v(a, n, q); this.#v(b, n2, q); this.#v(c, n2, t); this.#v(a, n, q); this.#v(c, n2, t); this.#v(d, n, t);
  }
  /** 밑면이 y에 놓인 상자 */
  box(x, y, z, w, h, d, col, top = col, under = false) {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, top);
    this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, top);
    this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, top);
    this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, top);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], top);
    if (under) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], col);
  }
  /** 모서리가 둥근 기둥. 건물 몸통과 보도에 쓴다. */
  prism(x, z, w, d, r, y0, y1, col, top = col, cap = top) {
    const pts = [], seg = 4;
    for (const [i, sx, sz] of [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]]) for (let k = 0; k <= seg; k++) {
      const a = (i + k / seg) * (Math.PI / 2), c = Math.cos(a), s = Math.sin(a);
      pts.push([x + sx * (w / 2 - r) + c * r, z + sz * (d / 2 - r) + s * r, [c, 0, s]]);
    }
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      this.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], q[2], col, top, p[2]);
      if (cap) this.tri([x, y1, z], [q[0], y1, q[1]], [p[0], y1, p[1]], [0, 1, 0], cap);
    });
  }
  /** 박공지붕: 용마루가 x 방향. turn이면 z 방향. wall은 양 끝 세모의 색 */
  gable(w, d, y, h, col, top, wall, turn = false) {
    if (turn) [w, d] = [d, w];
    const V = turn ? (x, yy, z) => [z, yy, -x] : (x, yy, z) => [x, yy, z];
    const a = w / 2, b = d / 2, l = Math.hypot(b, h), n1 = V(0, b / l, h / l), n2 = V(0, b / l, -h / l);
    this.quad(V(-a, y, b), V(a, y, b), V(a, y + h, 0), V(-a, y + h, 0), n1, col, top);
    this.quad(V(a, y, -b), V(-a, y, -b), V(-a, y + h, 0), V(a, y + h, 0), n2, col, top);
    const e = a - 0.35;
    this.tri(V(e, y, b), V(e, y, -b), V(e, y + h - 0.06, 0), V(1, 0, 0), wall);
    this.tri(V(-e, y, -b), V(-e, y, b), V(-e, y + h - 0.06, 0), V(-1, 0, 0), wall);
    this.quad(V(-a, y, -b), V(a, y, -b), V(a, y, b), V(-a, y, b), [0, -1, 0], wall);
  }
  hip(w, d, y, h, col, top) {
    const a = w / 2, b = d / 2, k = Math.max(0, a - b) , P = [-k, y + h, 0], Q = [k, y + h, 0], l = Math.hypot(b, h), n = [b / l, h / l];
    this.quad([-a, y, b], [a, y, b], Q, P, [0, n[0], n[1]], col, top);
    this.quad([a, y, -b], [-a, y, -b], P, Q, [0, n[0], -n[1]], col, top);
    this.tri([a, y, b], [a, y, -b], Q, [n[1], n[0], 0], col);
    this.tri([-a, y, -b], [-a, y, b], P, [-n[1], n[0], 0], col);
    this.quad([-a, y, -b], [a, y, -b], [a, y, b], [-a, y, b], [0, -1, 0], col);
  }
  /** paint()로 만든 도형을 지금 자리에 넣는다 */
  add(...geos) {
    for (const g of geos) {
      const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array;
      for (let i = 0; i < p.length; i += 3) this.#v([p[i], p[i + 1], p[i + 2]], [n[i], n[i + 1], n[i + 2]], { r: c[i], g: c[i + 1], b: c[i + 2] });
      g.dispose();
    }
  }
  /** 건물 s번째 면(0 앞, 1 오른쪽, 2 뒤, 3 왼쪽)에 붙는 네모. u는 면 가운데에서 옆으로 */
  pane(s, w, d, u, y, pw, ph, out, col, top = col) {
    const a = (s * Math.PI) / 2, nx = Math.round(Math.sin(a)), nz = Math.round(Math.cos(a)), o = (s % 2 ? w : d) / 2 + out;
    const P = (q, yy) => [nx * o + nz * q, yy, nz * o - nx * q];
    this.quad(P(u - pw / 2, y), P(u + pw / 2, y), P(u + pw / 2, y + ph), P(u - pw / 2, y + ph), [nx, 0, nz], col, top);
  }
  mesh(mat, { cast = true, receive = true, uv = false, order = 0 } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = cast; m.receiveShadow = receive; m.renderOrder = order;
    return m;
  }
  get empty() { return !this.p.length; }
}

/** 간판 글씨를 한 장의 그림에 모아 그린다 */
export class Signs {
  constructor() {
    this.kit = new Kit(); this.list = [];
    this.cv = document.createElement('canvas'); this.cv.width = 1024; this.cv.height = 2048;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
  }
  /** kit과 같은 자리에 간판을 단다. 앞면 기준 (x, y는 가운데, z는 튀어나온 만큼), 너비 w */
  put(frame, text, x, y, z, w, bg, fg = '#fffaf0') {
    let i = this.list.findIndex((s) => s.text === text && s.bg === bg);
    if (i < 0) i = this.list.push({ text, bg, fg }) - 1;
    const k = this.kit, h = w * 0.1875, a = w / 2, b = h / 2, u = (i % 2) * 0.5, v = 1 - Math.floor(i / 2) * (96 / 2048);
    k.frame(frame.ox, frame.oy, frame.oz); k.cs = frame.cs; k.sn = frame.sn;
    k.quad([x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z], [0, 0, 1], '#ffffff');
    const v1 = v - 96 / 2048;
    k.uv.push(u, v1, u + 0.5, v1, u + 0.5, v, u, v1, u + 0.5, v, u, v);
  }
  draw() {
    const g = this.cv.getContext('2d');
    this.list.forEach((s, i) => {
      const x = (i % 2) * 512, y = Math.floor(i / 2) * 96;
      g.fillStyle = s.bg; g.fillRect(x, y, 512, 96);
      g.strokeStyle = s.fg; g.lineWidth = 5; g.globalAlpha = 0.55; g.strokeRect(x + 9, y + 9, 494, 78); g.globalAlpha = 1;
      g.fillStyle = s.fg; g.font = '700 62px Gaegu, "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(s.text, x + 256, y + 51, 460);
    });
    this.tex.needsUpdate = true;
  }
}

const NAMES = ['반달 문구', '초록 꽃집', '단추 수선소', '느티 이발소', '종이비행기', '솜사탕 사진관', '뽀득 세탁소', '하나둘 철물', '달콤 과일', '라디오 병원', '우산 가게', '만두 한 판', '털실 창고', '보름달 국수', '연필 한 자루', '소풍 도시락'];
let nameAt = 0;

/** 건물 하나를 짓는다. b는 city-plan.js의 buildings 항목. 꼭대기 높이를 돌려준다. */
export function raise(b, { body, lit, dim, signs }, y0) {
  const r = rng(Math.round(b.x * 31 + b.z * 97 + 5000));
  for (const k of [body, lit, dim]) k.frame(b.x, y0, b.z, b.yaw);
  const { w, d } = b, cream = '#fff8ea';
  const glass = (chance) => (r() < chance ? lit : dim);
  const window1 = (s, u, y, pw, ph, chance, frame = cream) => {
    body.pane(s, w, d, u, y - 0.12, pw + 0.3, ph + 0.24, 0.05, frame);
    glass(chance).pane(s, w, d, u, y, pw, ph, 0.1, '#ffffff');
  };
  /** 한 층에 창을 고르게 놓는다 */
  const floor = (s, y, pw, ph, gap, chance, skip = () => false) => {
    const span = (s % 2 ? d : w) - 1.8, n = Math.max(1, Math.floor(span / gap));
    for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (span / n); if (!skip(u)) window1(s, u, y, pw, ph, chance); }
  };
  const awning = (x, y, aw, out, c) => {
    const n = Math.max(3, Math.round(aw / 0.75)), q = aw / n, z = d / 2;
    for (let i = 0; i < n; i++) {
      const a = x - aw / 2 + i * q, col = i % 2 ? cream : c, l = Math.hypot(out, 0.75), nn = [0, out / l, 0.75 / l];
      body.quad([a, y - 0.75, z + out], [a + q, y - 0.75, z + out], [a + q, y, z], [a, y, z], nn, col);
      body.quad([a, y - 1.05, z + out], [a + q, y - 1.05, z + out], [a + q, y - 0.75, z + out], [a, y - 0.75, z + out], [0, 0, 1], col);
      body.quad([a, y, z - 0.02], [a + q, y, z - 0.02], [a + q, y - 0.77, z + out], [a, y - 0.77, z + out], [0, -out / l, -0.75 / l], '#e9dcc6');
    }
  };
  /** 들어갈 수 있는 문: 금빛 테두리, 산호색 문, 등불 두 개, 화분, 문 앞 깔개 */
  const door = (x) => {
    const z = d / 2;
    body.box(x, 0, z + 0.14, 2.9, 3.05, 0.28, '#e2b04e', '#f5d480');
    body.box(x, 0.02, z + 0.2, 2.3, 2.72, 0.24, '#c8523f', '#e4705a');
    for (const s of [-1, 1]) {
      lit.pane(0, w, d, x + s * 0.55, 1.15, 0.72, 1.2, 0.34, '#ffffff');
      body.box(x + s * 0.13, 0.95, z + 0.36, 0.08, 0.4, 0.08, '#f5d480');
      body.prism(x + s * 1.95, z + 0.55, 0.7, 0.7, 0.2, 0, 0.55, '#c9825e', '#dd9c76');
      body.prism(x + s * 1.95, z + 0.55, 0.85, 0.85, 0.36, 0.55, 1.15, '#5f9a55', '#a7d277');
      body.box(x + s * 1.75, 2.35, z + 0.22, 0.1, 0.1, 0.44, '#6f5444');
      lit.box(x + s * 1.75, 1.95, z + 0.42, 0.26, 0.4, 0.26, '#ffffff');
    }
    body.box(x, 0, z + 1.5, 2.3, 0.045, 1.5, '#c8523f'); body.box(x, 0, z + 1.5, 1.9, 0.055, 1.1, '#f5d480');
    return x;
  };
  const plainDoor = (x, c) => { body.box(x, 0, d / 2 + 0.05, 1.5, 2.45, 0.1, cream); body.box(x, 0, d / 2 + 0.09, 1.15, 2.25, 0.1, c); lit.pane(0, w, d, x, 1.35, 0.6, 0.6, 0.16, '#ffffff'); };
  const tank = (x, z, y) => { body.prism(x, z, 2, 2, 0.95, y + 0.7, y + 2.5, '#b98a62', '#d4a878'); for (const [a, c] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) body.box(x + a, y, z + c, 0.14, 0.7, 0.14, '#8a6a52'); body.prism(x, z, 2.2, 2.2, 1.05, y + 2.5, y + 2.75, '#8a6a52'); };
  const garden = (x, z, y, gw, gd) => { body.prism(x, z, gw, gd, 0.5, y, y + 0.35, '#c99a6b', '#dcb384', '#6d9c55'); for (let i = 0; i < 4; i++) { const s = 0.9 + r() * 0.6; body.prism(x + (r() - 0.5) * (gw - 1.4), z + (r() - 0.5) * (gd - 1.4), s, s, s / 2 - 0.04, y + 0.3, y + 0.7 + r() * 0.5, '#5f9a55', '#a7d277'); } };

  if (b.kind === 'tower') {
    const g = 4.4, f = 3.3, h = g + b.floors * f;
    body.prism(0, 0, w + 0.5, d + 0.5, 1.4, 0, 0.5, '#a59eac');
    body.prism(0, 0, w, d, 1.3, 0, g - 0.4, '#8f93a8', '#a4a8bd');
    body.prism(0, 0, w + 0.3, d + 0.3, 1.4, g - 0.4, g, cream);
    body.prism(0, 0, w, d, 1.3, g, h, b.wall, cream);
    for (let s = 0; s < 4; s++) {
      const span = (s % 2 ? d : w) - 3, n = Math.floor(span / 2.6);
      for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (span / n); if (s || Math.abs(u) > 1.3) lit.pane(s, w, d, u, 0.7, 2, 2.7, 0.08, '#ffffff'); }
    }
    plainDoor(0, b.roof); awning(0, 3.5, 4.5, 1.3, b.awning);
    for (let i = 0; i < b.floors; i++) {
      const y = g + i * f + 0.8;
      for (let s = 0; s < 4; s++) floor(s, y, 1.5, 1.85, 2.7, 0.55);
      if (i && i % 3 === 0) body.prism(0, 0, w + 0.24, d + 0.24, 1.4, y - 0.95, y - 0.7, cream);
    }
    body.prism(0, 0, w + 0.4, d + 0.4, 1.45, h, h + 0.55, cream, '#ffffff', '#cfc6d2');
    let top = h + 0.55;
    if (b.tier) {
      const tw = w * 0.56, td = d * 0.56, th = 3.6 + r() * 3;
      body.prism(0, 0, tw, td, 1.1, top, top + th, b.wall, cream);
      for (let s = 0; s < 4; s++) for (const u of [-2, 0, 2]) lit.pane(s, tw, td, u, top + 0.9, 1.3, 1.7, 0.08, '#ffffff');
      body.prism(0, 0, tw + 0.4, td + 0.4, 1.2, top + th, top + th + 0.4, b.roof, b.roof);
      body.box(0, top + th + 0.4, 0, 0.16, 3, 0.16, '#8f93a8'); lit.box(0, top + th + 3.4, 0, 0.4, 0.4, 0.4, '#ffffff');
      garden(w * 0.36, 0, top - 0.1, 2.4, d * 0.6);
    } else { tank(-w * 0.25, -d * 0.2, top); garden(w * 0.2, d * 0.18, top - 0.1, w * 0.4, d * 0.4); }
    return h + 0.6;
  }

  if (b.kind === 'flat') {
    const f = 3, h = 0.4 + b.floors * f;
    body.prism(0, 0, w + 0.4, d + 0.4, 0.8, 0, 0.5, '#a89f95');
    body.prism(0, 0, w, d, 0.7, 0.4, h, b.wall, cream);
    for (let i = 0; i < b.floors; i++) {
      const y = 0.4 + i * f + 0.85, near = b.door ? 2.6 : 1.4;
      for (let s = 0; s < 4; s++) floor(s, y, 1.4, 1.5, s % 2 ? 3.4 : 2.9, 0.6, (u) => i === 0 && s === 0 && Math.abs(u) < near);
      if (!i) continue;
      // 발코니와 빨래
      for (const u of w > 14 ? [-w * 0.27, w * 0.27] : [0]) {
        body.box(u, y - 1.05, d / 2 + 0.6, 3.4, 0.16, 1.2, cream, cream, true);
        body.box(u, y - 0.9, d / 2 + 1.14, 3.4, 0.85, 0.1, b.roof, b.roof, true);
        if (r() < 0.6) for (let k = 0; k < 3; k++) body.box(u - 1.1 + k * 1.1, y - 0.15, d / 2 + 1.26, 0.8, 0.75 + r() * 0.3, 0.05, ['#ffffff', '#a9cfe0', '#f2b7a8', '#f5d480', '#c4dba6'][Math.floor(r() * 5)], '#ffffff', true);
      }
    }
    body.prism(0, 0, w + 0.5, d + 0.5, 0.9, h, h + 0.5, b.roof, b.roof, '#d8cbbb');
    tank(-w * 0.28, 0, h + 0.5); garden(w * 0.2, 0, h + 0.4, w * 0.36, d * 0.5);
    if (b.door) { door(0); signs.put(body, b.door.name, 0, 3.55, d / 2 + 0.42, 4.2, '#4f74ad'); body.box(0, 3.12, d / 2 + 0.2, 4.4, 0.86, 0.4, '#e2b04e'); }
    else { plainDoor(0, b.roof); body.box(0, 2.6, d / 2 + 0.6, 2.4, 0.16, 1.2, b.roof, b.roof, true); }
    return h + 0.5;
  }

  if (b.kind === 'shop') {
    const g = 3.7, f = 3, h = g + (b.floors - 1) * f, c = b.awning, name = b.door?.name ?? NAMES[nameAt++ % NAMES.length], dx = b.door ? 1.6 : w * 0.28;
    body.prism(0, 0, w, d, 0.35, 0, h, b.wall, cream);
    body.prism(0, 0, w + 0.15, d + 0.15, 0.4, 0, 0.45, '#a89f95');
    const sw = b.door ? w - 6 : w - 4.4, sx = -w / 2 + 0.6 + sw / 2;
    body.pane(0, w, d, sx, 0.5, sw + 0.4, 2.25, 0.09, c); lit.pane(0, w, d, sx, 0.68, sw, 1.9, 0.14, '#ffffff');
    // 진열창 안의 물건들
    for (let i = 0; i < 4; i++) { const s = 0.3 + r() * 0.25; body.box(sx + (i - 1.5) * (sw / 4), 0.68, d / 2 + 0.16, s, s + r() * 0.3, 0.06, AWNINGS[Math.floor(r() * 6)], cream); }
    if (b.door) door(dx); else plainDoor(dx, c);
    if (b.door) { awning(sx - 0.2, 3.35, sw + 0.6, 1.4, c); signs.put(body, name, 0.4, 3.78, d / 2 + 0.36, 5, c); body.box(0.4, 3.28, d / 2 + 0.17, 5.2, 1.0, 0.34, '#e2b04e'); }
    else { awning(0, 3.3, w - 0.8, 1.4, c); signs.put(body, name, 0, 3.62, d / 2 + 0.24, 3.4, c); body.box(0, 3.26, d / 2 + 0.1, 3.55, 0.72, 0.24, cream); }
    for (let i = 1; i < b.floors; i++) { const y = g + (i - 1) * f + 0.95; for (const s of [0, 2]) { floor(s, y, 1.25, 1.4, 2.6, 0.6); if (s === 0) body.box(0, y - 0.42, d / 2 + 0.2, w * 0.8, 0.24, 0.32, '#c9825e', '#7fb56a'); } }
    floor(2, 1, 1.2, 1.3, 3, 0.5);
    if (b.gable) body.gable(w + 0.5, d + 0.9, h, 2.7, b.roof, b.roof, b.wall, false);
    else { body.prism(0, 0, w + 0.3, d + 0.3, 0.45, h, h + 0.6, b.roof, b.roof, '#d8cbbb'); garden(0, -1, h + 0.5, w * 0.6, d * 0.4); }
    return h + (b.gable ? 1.6 : 0.6);
  }

  if (b.kind === 'house') {
    const f = 2.9, h = 0.3 + b.floors * f;
    body.prism(0, 0, w + 0.3, d + 0.3, 0.5, 0, 0.4, '#a89f95');
    body.prism(0, 0, w, d, 0.45, 0.3, h, b.wall, cream);
    if (b.hip) body.hip(w + 1.1, d + 1.1, h, 2.6, b.roof, b.roof); else body.gable(w + 0.9, d + 1.1, h, 2.9, b.roof, b.roof, b.wall, r() < 0.4 && w <= 8.7);
    const cx = w * 0.27; body.box(cx, h + 0.5, -1.2, 0.75, 2.9, 0.75, '#c58a6d'); body.box(cx, h + 3.4, -1.2, 0.95, 0.2, 0.95, '#a86f55');
    plainDoor(-w * 0.2, b.roof);
    body.box(-w * 0.2, 2.55, d / 2 + 0.55, 1.9, 0.14, 1.1, b.roof, b.roof, true);
    body.box(-w * 0.2, 0, d / 2 + 2.6, 1.3, 0.03, 4.6, '#e2d6c2');
    for (let i = 0; i < b.floors; i++) {
      const y = 0.3 + i * f + 0.9;
      window1(0, w * 0.22, y, 1.5, 1.3, 0.7);
      body.box(w * 0.22, y - 0.4, d / 2 + 0.2, 1.8, 0.28, 0.34, '#c9825e', '#e8909c');
      if (i) window1(0, -w * 0.22, y, 1.2, 1.3, 0.6);
      window1(1, 0, y, 1.3, 1.2, 0.5); window1(3, 0, y, 1.3, 1.2, 0.5); floor(2, y, 1.2, 1.2, 3, 0.5);
    }
    // 우편함
    body.box(-w * 0.2 + 1.3, 0, d / 2 + 4.6, 0.1, 0.95, 0.1, '#8a6a52'); body.box(-w * 0.2 + 1.3, 0.95, d / 2 + 4.6, 0.36, 0.34, 0.5, '#d9534a', '#ea7263');
    return h + 1.5;
  }

  // 도서관: 기둥 여섯 개와 둥근 지붕
  const h = 9;
  body.prism(0, 0, w + 0.8, d + 0.8, 0.6, 0, 0.5, '#b5aca4');
  body.prism(0, -1, w, d - 2, 0.5, 0, h, b.wall, cream);
  body.prism(0, 0, w + 0.6, d + 0.6, 0.5, h, h + 0.8, cream, '#ffffff', '#d8cbbb');
  body.gable(15, 5, h + 0.8, 2.8, b.roof, '#86b4bf', cream, false);
  body.prism(0, -2.6, 9, 9, 4.3, h + 0.8, h + 2.6, cream);
  body.add(paint(new THREE.SphereGeometry(4.2, 22, 8, 0, 6.2832, 0, Math.PI / 2), b.roof, { p: [0, h + 2.6, -2.6], s: [1, 0.85, 1], top: '#9cc6cf' }));
  body.prism(0, d / 2 - 1, 7, 2, 0.3, 0, 4.7, cream);
  for (const x of [-13, -8.4, -4.2, 4.2, 8.4, 13]) { body.prism(x, d / 2 - 0.3, 1, 1, 0.48, 0.3, h, cream, '#ffffff'); body.box(x, 0, d / 2 - 0.3, 1.4, 0.5, 1.4, '#d8cbbb'); body.box(x, h - 0.4, d / 2 - 0.3, 1.4, 0.4, 1.4, cream); }
  const put = (s, u, y, pw, ph, c) => { body.pane(s, w, d - 2, u, y - 0.15, pw + 0.4, ph + 0.3, 0.05, '#d9b98a'); (r() < c ? lit : dim).pane(s, w, d - 2, u, y, pw, ph, 0.1, '#ffffff'); };
  for (const k of [body, lit, dim]) k.frame(b.x, y0, b.z - 1, b.yaw);
  for (const x of [-10.7, -6.3, 6.3, 10.7]) { put(0, x, 1.2, 1.9, 2.5, 1); put(0, x, 5, 1.9, 2.5, 0.8); }
  put(0, 0, 5, 3.4, 2.5, 1);
  for (const s of [1, 3]) for (const u of [-3.4, 0, 3.4]) { put(s, u, 1.2, 1.7, 2.5, 0.7); put(s, u, 5, 1.7, 2.5, 0.6); }
  for (const u of [-11, -6.6, -2.2, 2.2, 6.6, 11]) { put(2, u, 1.2, 1.7, 2.5, 0.6); put(2, u, 5, 1.7, 2.5, 0.6); }
  for (const k of [body, lit, dim]) k.frame(b.x, y0, b.z, b.yaw);
  door(0);
  signs.put(body, b.door.name, 0, 3.85, d / 2 + 0.44, 6, '#4f74ad'); body.box(0, 3.24, d / 2 + 0.2, 6.3, 1.24, 0.42, '#e2b04e');
  return h + 0.8;
}
