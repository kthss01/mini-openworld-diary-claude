import * as THREE from 'three';
import { paint, merge, toon, paintMat, rng, clamp, fbm, noise2 } from './util.js';
import { Scatter } from './nature.js';
import { Kit } from './city-build.js';
import { G, TOP, PATH_Y, RIM, DECK, NODES, ROADS, RIVERS, ZONES, PARK, HILL, PLAN, SIGNALS, AWNING, along, asphalt, riverLevel, roadEdge, isWild, lotFree, signal } from './town-plan.js';
import { Boards, FoodCards, raise, hanok, giwa, treeGeo, TREE_KINDS, DOOR_U } from './town-build.js';

// 신설동 골목의 바닥, 하천, 건물, 소품을 짓는다. 배치는 town-plan.js, 건물 모양은 town-build.js.
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (d = 1) => new THREE.IcosahedronGeometry(1, d);
const yawOf = (p) => Math.atan2(-p.tz, p.tx); // 상자의 긴 쪽(x)을 길 방향에 맞춘다
const CREAM = '#fff8ea', STEEL = '#8f93a8', WOOD = '#c99a6b', PALE = '#deb688', STONE = '#c9beb0';
/** 움직이거나 자리가 계산되는 관찰 대상의 위치 */
export const SPOTS = {};

function tile(draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  draw(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class TownProps {
  constructor(terrain, colliders) {
    this.T = terrain; this.col = colliders;
    this.group = new THREE.Group();
    this.platforms = []; this.doors = []; this.steam = [];
    this.glow = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.dark = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.boards = new Boards(); this.cards = new FoodCards(); this.fronts = [];
    this.gates = []; // 게임하러 가는 문 { game, x, y, z, yaw } (games/index.js의 addGate)
    this.menus = []; // 바깥에서 음식을 사는 자리 (food.js의 addSpots에 넘긴다)
    this.cells = new Map();
    this.#ground(); this.#marks(); this.#rivers(); this.#bridges(); this.#buildings(); this.#stairs(); this.#lamps(); this.#poles(); this.#signals();
    this.#stations(); this.#stops(); this.#carts(); this.#park(); this.#market(); this.#school(); this.#hanok(); this.#hill(); this.#yard(); this.#lots(); this.#benches(); this.#menus(); this.#gates();
    for (const s of this.cells.values()) {
      if (!s.body.empty) this.group.add(s.body.mesh(paintMat));
      if (!s.lit.empty) this.group.add(s.lit.mesh(this.glow, { cast: false, receive: false }));
      if (!s.dim.empty) this.group.add(s.dim.mesh(this.dark, { cast: false, receive: false }));
      if (!s.food.empty) this.group.add(s.food.mesh(this.cards.mat, { cast: false, receive: false, uv: true }));
      if (!s.board.empty) this.group.add(s.board.mesh(this.boards.mat, { cast: false, receive: false, uv: true }));
    }
    this.cells = null;
    this.#steam();
    this.boards.draw();
    document.fonts?.load('700 70px Gaegu', '가나다').then(() => this.boards.draw()).catch(() => {}); // 글꼴이 늦게 오면 간판을 다시 쓴다
  }

  /** (x, z)가 있는 칸의 도구 묶음. 칸마다 한 덩어리라서 안 보이는 칸은 그리지 않는다. */
  #cell(x, z) {
    const k = `${Math.floor(x / 76)},${Math.floor(z / 76)}`;
    if (!this.cells.has(k)) this.cells.set(k, { body: new Kit(), lit: new Kit(), dim: new Kit(), board: new Kit(), food: new Kit(), boards: this.boards, cards: this.cards, fronts: this.fronts });
    return this.cells.get(k);
  }
  #at(x, z, yaw = 0, y = this.T.heightAt(x, z)) {
    const s = this.#cell(x, z);
    for (const k of [s.body, s.lit, s.dim]) k.frame(x, y, z, yaw);
    return s;
  }
  /** #at 자리 기준의 옆(u), 앞(v)을 세계 좌표로 */
  #to(x, z, yaw, u, v) { const c = Math.cos(yaw), s = Math.sin(yaw); return [x + u * c + v * s, z - u * s + v * c]; }

  // ── 바닥 ───────────────────────────
  /** 길을 따라 a..b(오른쪽이 +) 폭으로 깐 띠 */
  #ribbon(k, line, a, b, y, col, { from = 0, to = line.len, split = 1, skip = null } = {}) {
    const n = Math.max(1, Math.ceil((to - from) / 1.6));
    let p = along(line, from, a), q = along(line, from, b);
    for (let i = 1; i <= n; i++) {
      const s = from + ((to - from) * i) / n, p1 = along(line, s, a), q1 = along(line, s, b);
      if (!skip?.(p, q, p1, q1)) for (let j = 0; j < split; j++) {
        const mix = (m, o, f) => [m.x + (o.x - m.x) * f, m.z + (o.z - m.z) * f], V = ([x, z]) => [x, (typeof y === 'function' ? y(x, z) : y), z], f0 = j / split, f1 = (j + 1) / split;
        k.quad(V(mix(p, q, f0)), V(mix(p, q, f1)), V(mix(p1, q1, f1)), V(mix(p1, q1, f0)), [0, 1, 0], col);
      }
      p = p1; q = q1;
    }
  }
  #ground() {
    // 보도 → 경계석 → 골목 → 차도 순서로 조금씩 높게 겹쳐 깔면 만나는 곳이 저절로 이어진다
    const L = [new Kit(), new Kit(), new Kit(), new Kit()], T = this.T, up = (d) => (x, z) => T.roadY(x, z) + d;
    const disc = (k, x, z, r, y, c) => { for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.2832, b = ((i + 1) / 28) * 6.2832; k.tri([x, y, z], [x + Math.cos(b) * r, y, z + Math.sin(b) * r], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], [0, 1, 0], c); } };
    for (const r of ROADS) {
      const w = r.hw + r.walk;
      if (r.walk) { this.#ribbon(L[0], r, -w, w, up(0.03), '#ebe1d2', { split: 4 }); this.#ribbon(L[1], r, -r.hw - 0.32, r.hw + 0.32, up(0.042), '#f7f0e2', { split: 2 }); this.#ribbon(L[3], r, -r.hw, r.hw, up(0.06), '#a7a2b3', { split: 3 }); }
      else if (r.kind !== 'steps') this.#ribbon(L[2], r, -r.hw, r.hw, up(0.05), r.kind === 'foot' ? PALE : r.look === 'food' ? '#d8c4b4' : '#c6bfc0', { split: 3 });
    }
    for (const [id, [x, z]] of Object.entries(NODES)) { const list = ROADS.filter((r) => r.ends.includes(id)), hw = Math.max(...list.map((r) => r.hw)), w = id === 'O' ? hw + 5 : hw; disc(L[0], x, z, w + 3.6, G + 0.03, '#ebe1d2'); disc(L[1], x, z, w + 0.32, G + 0.042, '#f7f0e2'); disc(L[3], x, z, w, G + 0.06, '#a7a2b3'); }
    for (const k of L) for (let i = 0; i < k.p.length; i += 3) k.uv.push(k.p[i] * 0.72, k.p[i + 2] * 0.72);
    const r = rng(6);
    const grit = tile((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 420; i++) { g.fillStyle = r() < 0.5 ? 'rgba(70,60,90,.07)' : 'rgba(255,255,255,.4)'; g.fillRect(r() * 128, r() * 128, 2, 2); } });
    const brick = tile((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(150,125,105,.2)'; g.lineWidth = 2; for (let j = 0; j < 4; j++) for (let i = -1; i < 2; i++) g.strokeRect(i * 64 + (j % 2) * 32, j * 32, 64, 32); });
    L.forEach((k, i) => this.group.add(k.mesh(toon({ vertexColors: true, map: i === 0 || i === 2 ? brick : grit, polygonOffset: true, polygonOffsetFactor: -(i + 1), polygonOffsetUnits: -(i + 1) * 3 }), { cast: false, uv: true })));
  }
  /** 차선, 횡단보도, 정지선, 골목 글씨 */
  #marks() {
    const k = new Kit(), W = '#fbf6ea', Y = '#f2c14e', y = (x, z) => this.T.roadY(x, z) + 0.072, busy = (r) => (p) => asphalt(p.x, p.z, r) < 1.2;
    for (const r of ROADS) {
      if (!r.walk) { if (r.kind === 'alley') for (const s of [-1, 1]) this.#ribbon(k, r, s * (r.hw - 0.42) - 0.05, s * (r.hw - 0.42) + 0.05, y, '#f3ead9', { skip: (p) => asphalt(p.x, p.z) < 0.6 || roadEdge(p.x, p.z, r) < 0.4 }); continue; }
      const a = (r.cut?.[0] ?? 0) + 2.4, b = r.len - (r.cut?.[1] ?? 0) - 2.4, skip = busy(r);
      if (b - a < 4) continue;
      if (r.kind === 'big') for (const o of [-0.16, 0.16]) this.#ribbon(k, r, o - 0.06, o + 0.06, y, Y, { from: a, to: b, skip });
      for (let s = a; s < b - 2; s += 5) for (const o of r.kind === 'big' ? [-3.25, 3.25] : [0]) this.#ribbon(k, r, o - 0.07, o + 0.07, y, o ? W : Y, { from: s, to: s + 2.4, skip });
    }
    for (const c of PLAN.cross) {
      const r = c.road, n = Math.floor((r.hw * 2) / 1.15), sgn = c.end ? -1 : 1;
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 1.15; this.#ribbon(k, r, o - 0.32, o + 0.32, y, W, { from: c.s - 1.5, to: c.s + 1.5 }); }
      const e = c.s + sgn * 2.5; this.#ribbon(k, r, c.end ? 0.3 : -r.hw + 0.3, c.end ? r.hw - 0.3 : -0.3, y, W, { from: e - 0.17, to: e + 0.17 });
    }
    this.group.add(k.mesh(toon({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -16 }), { cast: false }));
  }

  // ── 하천 ───────────────────────────
  #rivers() {
    const deck = new Kit(), wall = new Kit(), rail = new Kit(), bricks = ['#cdbfae', '#d8ccbc', '#c2b5a6'];
    for (const r of RIVERS) for (const s of [-1, 1]) {
      const other = (p) => riverLevel(p.x, p.z, r) < 2, off = r.w, far = (p) => Math.hypot(p.x, p.z) > RIM, open = (q) => PLAN.stairs.some((t) => t.river === r && t.side === s && (q - t.s) * t.dir > -1.9 && (q - t.s) * t.dir < 0.4);
      const lay = (k, a, b, y, c, o = {}) => this.#ribbon(k, r, Math.min(s * a, s * b), Math.max(s * a, s * b), y, c, { skip: (p, q) => far(p) || far(q) || o.skip?.(p, q), split: o.split ?? 1 });
      lay(deck, off, off + DECK, G + 0.012, '#e3d6c4', { split: 2, skip: (p, q) => other(p) || other(q) });
      lay(wall, r.bed, off, PATH_Y, '#d9c3a0', { skip: (p, q) => riverLevel(p.x, p.z, r) === 0 || riverLevel(q.x, q.z, r) === 0 });
      const n = Math.ceil(r.len / 2);
      for (let i = 0; i < n; i++) {
        const s0 = (i * r.len) / n, s1 = ((i + 1) * r.len) / n, face = (o, y0, y1, c, c2 = c) => { const A = along(r, s0, s * o), B = along(r, s1, s * o), nn = [A.tz * s, 0, -A.tx * s]; if (far(A)) return; if (s > 0) wall.quad([B.x, y0, B.z], [A.x, y0, A.z], [A.x, y1, A.z], [B.x, y1, B.z], nn, c, c2); else wall.quad([A.x, y0, A.z], [B.x, y0, B.z], [B.x, y1, B.z], [A.x, y1, A.z], nn, c, c2); };
        const m = along(r, (s0 + s1) / 2, s * off);
        if (riverLevel(m.x, m.z, r) > 0) face(r.bed, -1, PATH_Y, '#b8a88f', '#cbb994');
        if (other(m) || far(m)) continue;
        for (let j = 0; j < 5; j++) face(off, PATH_Y + j * 0.5, PATH_Y + (j + 1) * 0.5 + (j === 4 ? 0.02 : 0), bricks[(i + j * 2) % 3], bricks[(i + j * 2 + 1) % 3]);
        // 돌벽은 아래에서만 막고, 난간은 위에서만 막는다
        const len = s1 - s0 + 0.15, yaw = yawOf(m), e = along(r, (s0 + s1) / 2, s * (off + 0.18));
        this.col.addBox(e.x, e.z, len, 0.36, yaw, { top: G - 0.5, low: -4 });
        if (roadEdge(m.x, m.z) < 0.2 || open((s0 + s1) / 2)) continue;
        rail.frame(e.x, G, e.z, yaw);
        rail.box(0, 0, 0, len, 0.16, 0.36, CREAM, CREAM); rail.box(0, 0.98, 0, len, 0.1, 0.14, '#4f8f8a', '#7fb8ae', true); rail.box(0, 0.5, 0, len, 0.06, 0.06, '#7fa8a4'); rail.box(0, 0.1, 0, 0.12, 0.95, 0.12, '#4f8f8a');
        this.col.addBox(e.x, e.z, len, 0.3, yaw, { top: G + 0.95, low: G - 0.5 });
      }
    }
    this.group.add(deck.mesh(toon({ vertexColors: true }), { cast: false }), wall.mesh(paintMat), rail.mesh(paintMat));
    // 물가로 내려가는 계단
    const run = 6.6, n = 11;
    for (const t of PLAN.stairs) {
      const a = along(t.river, t.s, t.side * (t.river.w - 0.9)), b = along(t.river, t.s + t.dir * run, t.side * (t.river.w - 0.9)), yaw = Math.atan2(-(b.z - a.z), b.x - a.x), { body } = this.#at((a.x + b.x) / 2, (a.z + b.z) / 2, yaw, 0), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, drop = TOP - PATH_Y;
      const inner = -t.side * t.dir; // 물 쪽
      body.box(-run / 2 - 0.85, 0, 0, 1.7, TOP, 1.8, STONE, '#e6dccd');
      for (let i = 0; i < n; i++) { const h = TOP - ((i + 0.6) * drop) / n; body.box(-run / 2 + ((i + 0.5) * run) / n, 0, 0, run / n, h, 1.8, i % 2 ? STONE : '#d4c9ba', '#efe5d6'); }
      for (const q of [-1.65, 0, 1.65, 3.3, 4.95, 6.6]) { const h = q < 0 ? TOP : TOP - (q / run) * drop; body.box(-run / 2 + q, h - 0.2, inner * 0.84, 0.1, 1.1, 0.1, '#4f8f8a'); }
      for (let i = 0; i < 8; i++) { const q0 = (i * run) / 8, h = TOP - ((i + 0.5) / 8) * drop; body.box(-run / 2 + q0 + run / 16, h + 0.84, inner * 0.84, run / 8 + 0.03, 0.1, 0.12, '#7fb8ae', '#7fb8ae', true); }
      body.box(-run / 2 - 0.85, TOP + 0.84, inner * 0.84, 1.7, 0.1, 0.12, '#7fb8ae', '#7fb8ae', true);
      this.platforms.push({ x, z, w: run, d: 1.8, yaw, top: (TOP + PATH_Y) / 2, slope: PATH_Y - TOP });
      const at = (u, v) => this.#to(x, z, yaw, u, v), [lx, lz] = at(-run / 2 - 0.85, 0), [rx, rz] = at(-0.85, inner * 0.9), [ex, ez] = at(-run / 2 - 1.7, 0);
      this.platforms.push({ x: lx, z: lz, w: 1.75, d: 1.8, yaw, top: TOP });
      this.col.addBox(rx, rz, run + 1.7, 0.12, yaw); this.col.addBox(ex, ez, 0.14, 1.8, yaw);
    }
    // 징검다리
    [[0, 0.5], [0, 0.79], [1, 0.42], [1, 0.57]].forEach(([i, f], j) => {
      const r = RIVERS[i], s = r.len * f, m = Math.round((r.bed * 2) / 1.05);
      for (let q = 0; q < m; q++) for (const o of i ? [-0.55, 0.55] : [0]) {
        const p = along(r, s + o * 1.1, -r.bed + (q + 0.5) * ((r.bed * 2) / m)), { body } = this.#at(p.x, p.z, yawOf(p) + q * 0.7, -0.8);
        body.prism(0, 0, 0.92, 0.8, 0.28, 0, 1.16, '#a59b92', '#d6cec2'); this.platforms.push({ x: p.x, z: p.z, w: 1.05, d: 1.1, yaw: yawOf(p), top: 0.36 });
      }
      if (j === 1) { const p = along(r, s); SPOTS['town-steps'] = new THREE.Vector3(p.x, 0.3, p.z); }
    });
  }
  #bridges() {
    for (const { road: r, a, b } of PLAN.bridges) {
      const w = r.hw + r.walk, foot = r.kind === 'foot', n = Math.ceil((b - a) / 2.5), len = (b - a) / n;
      for (let i = 0; i < n; i++) {
        const p = along(r, a + (i + 0.5) * len), yaw = yawOf(p), { body, lit } = this.#at(p.x, p.z, yaw, 0);
        body.box(0, G - 0.62, 0, len + 0.08, 0.63, w * 2 + 0.3, foot ? '#a5795a' : STONE, foot ? WOOD : '#e6dccd', true);
        this.platforms.push({ x: p.x, z: p.z, w: len + 0.1, d: w * 2, yaw, top: TOP });
        for (const s of [-1, 1]) {
          const z = s * (w - 0.05);
          body.box(0, G, z, len + 0.05, foot ? 0.12 : 0.3, 0.26, CREAM); body.box(0, G + 1, z, len + 0.05, 0.14, 0.24, foot ? '#a5795a' : '#c9705d', foot ? WOOD : '#e59a78', true); for (const q of [-0.8, 0, 0.8]) body.box(q, G + 0.1, z, 0.12, 0.95, 0.12, foot ? '#a5795a' : CREAM);
          if (!foot && i % 3 === 1) { body.box(0, G + 1.1, z, 0.3, 0.3, 0.3, '#c9705d'); lit.prism(0, z, 0.42, 0.42, 0.2, G + 1.4, G + 1.82, '#ffffff'); }
          const [cx, cz] = this.#to(p.x, p.z, yaw, 0, z);
          this.col.addBox(cx, cz, len + 0.1, 0.26, yaw, { top: G + 1, low: G - 0.7 });
        }
      }
    }
  }

  // ── 건물 ───────────────────────────
  #buildings() {
    for (const b of PLAN.buildings) {
      const K = this.#cell(b.x, b.z), cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), f = this.T.heightAt(b.x + sn * (b.d / 2 + 0.3), b.z + cs * (b.d / 2 + 0.3)), y = Math.max(f, this.T.heightAt(b.x, b.z)) - 0.02, top = raise(b, K, y);
      this.col.addBox(b.x, b.z, b.w, b.d, b.yaw, { tall: top });
      if (b.stall) this.#stall(b, y);
      if (!b.door) continue;
      const [x, z] = this.#to(b.x, b.z, b.yaw, DOOR_U, b.d / 2 + 1.25);
      this.doors.push({ id: b.door.id, name: b.door.name, x, z, yaw: Math.atan2(-sn, -cs), room: b.door.room });
    }
  }
  /** 음식 그림이 준비되면 가게 앞 그림판에 그린다 */
  showFoods(pictures) {
    const go = () => this.cards.draw(pictures);
    go(); document.fonts?.load('700 34px Gaegu', '가나다').then(go).catch(() => {});
  }
  /** 게임하러 가는 문: 줄무늬 기둥 둘과 간판, 그 위에 게임마다 다른 장식 */
  #gates() {
    const S = ZONES.school, M = ZONES.market;
    for (const [game, name, x, z, yaw, c, c2] of [['soccer', '구름 축구장', PARK.pitch[0], PARK.pitch[1] + 14.6, 0, '#4f8f8a', '#7fb8ae'], ['stones', '구르는 돌 언덕', -9, 103.5, Math.PI, '#a5795a', '#c99a6b'], ['fps', '물감 퐁퐁 운동장', S.x, S.z + 27, 0, '#7d6bb0', '#a899d6'], ['maze', '시장 속 미로', M.x - 14, M.z + M.d / 2 + 2.6, 0, '#a8465a', '#cf7486']]) {
      const y = this.T.heightAt(x, z), K = this.#at(x, z, yaw, y), k = K.body;
      for (const q of [-1.9, 1.9]) { for (let i = 0; i < 6; i++) k.prism(q, 0, 0.42, 0.42, 0.21, i * 0.5, i * 0.5 + 0.5, i % 2 ? CREAM : c); k.add(paint(ball(), '#ffd98a', { p: [q, 3.2, 0], s: 0.27, top: '#fff2c4' })); this.col.add(...this.#to(x, z, yaw, q, 0), 0.28, y + 3); }
      k.box(0, 2.35, 0, 3.5, 0.78, 0.22, c, c2, true); this.boards.put(K.board, k, name, 0, 2.74, 0.13, 3.2, c);
      k.quad([-1.7, 0.05, 1.3], [1.7, 0.05, 1.3], [1.7, 0.05, -1.3], [-1.7, 0.05, -1.3], [0, 1, 0], c2);
      if (game === 'soccer') { k.add(paint(ball(), '#ffffff', { p: [0, 3.62, 0], s: 0.5 })); for (let i = 0; i < 7; i++) { const a = i * 2.4, h = 1 - i / 3.4, r = Math.sqrt(Math.max(0, 1 - h * h)); k.add(paint(ball(1), '#40394a', { p: [Math.cos(a) * r * 0.45, 3.62 + h * 0.45, Math.sin(a) * r * 0.45], s: 0.13 })); } }
      if (game === 'stones') for (const [a, b, r] of [[-0.75, 3.45, 0.38], [0.15, 3.65, 0.56], [0.98, 3.4, 0.31]]) k.add(paint(ball(1), '#a69f98', { p: [a, b, 0], s: [r, r * 0.92, r], top: '#d3cbc0' }));
      if (game === 'fps') for (const [a, b, r, q] of [[-0.9, 3.4, 0.34, '#e0705d'], [-0.2, 3.62, 0.5, '#f5c33c'], [0.62, 3.45, 0.38, '#5b8fc9'], [1.15, 3.32, 0.22, '#6fae5a']]) k.add(paint(ball(), q, { p: [a, b, 0], s: r }));
      if (game === 'maze') { for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) if ((i * 3 + j * 2) % 4) k.box(-1.2 + i * 0.6, 3.13 + j * 0.3, 0, 0.56, 0.28, 0.3, '#6fa556', '#9acb6e', true); k.add(paint(ball(1), '#ffe08a', { p: [1.2, 4.2, 0], s: 0.18 })); }
      const [dx, dz] = this.#to(x, z, yaw, 0, 1.2); this.gates.push({ game, x: dx, y: this.T.heightAt(dx, dz), z: dz, yaw });
    }
  }
  /** 음식을 사는 자리: 그림판 앞, 수레, 시장 */
  #menus() {
    for (const { b, name, u, list } of this.fronts) this.menus.push({ food: list, look: 'none', at: this.#to(b.x, b.z, b.yaw, u, b.d / 2 + 1.15), r: 1.7, label: `${name} 차림표 보기`, name, quiet: true });
    const by = (id) => PLAN.buildings.find((b) => b.door?.id === id), bun = by('town-bunsik');
    if (bun) this.menus.push({ food: ['fishcake', 'tteokbokki', 'sundae'], look: 'none', at: this.#to(bun.x, bun.z, bun.yaw, -bun.w / 2 + 2, bun.d / 2 + 1.5), r: 2, label: '분식 고르기', name: '참새네 분식' });
    const cart = (kind) => { const c = PLAN.carts.find((q) => q.kind === kind); return this.#to(c.x, c.z, c.yaw, 0, 1.2); };
    this.menus.push({ food: ['bungeo', 'hotteok'], look: 'none', at: cart('bungeo'), r: 2.2, label: '붕어빵 수레 구경하기', name: '붕어빵 세 마리' }, { food: ['fishcake', 'gimbap', 'mandu'], look: 'none', at: cart('pocha'), r: 2.8, label: '포장마차 차림표 보기', name: '한 그릇만 더' }, { food: ['tteokbokki', 'sundae', 'kalguksu'], look: 'none', at: cart('pocha2'), r: 2.8, label: '포장마차 차림표 보기', name: '달 뜨면 여는 집' });
    const M = ZONES.market;
    [[19.5, 9, ['mandarin', 'apple', 'corn'], '#e0705d', '시장 과일 수레'], [19.5, -2, ['hotteok', 'kkwabaegi', 'tteok'], '#d99a45', '시장 간식 수레'], [19.5, -13, ['pajeon', 'sundae', 'jokbal'], '#4f8f8a', '시장 부침 수레']].forEach(([u, v, food, color, name]) => this.menus.push({ food, look: 'cart', at: [M.x + u, M.z + v], yaw: -Math.PI / 2, r: 2.3, color, label: `${name} 구경하기`, name }));
  }
  /** 가게 앞에 내놓은 것들 */
  #stall(b, y) {
    const r = rng(Math.round(b.x * 13 + b.z * 7 + 700)), z = b.d / 2 + 0.55, x = b.door ? -b.w / 2 + 2 : (r() - 0.5) * (b.w - 3.4), k = this.#at(b.x, b.z, b.yaw, y).body, L = this.#cell(b.x, b.z).lit;
    const spot = (u, v) => this.#to(b.x, b.z, b.yaw, u, v), stop = (u, rad, top = 1.4) => this.col.add(...spot(u, z), rad, y + top);
    const mark = (id, h = 0.6) => { const [a, c] = spot(x, z); SPOTS[id] = new THREE.Vector3(a, y + h - 0.6, c); };
    if (b.stall === 'pots') {
      for (const u of [-0.62, 0.62]) { k.box(x + u, 0, z, 1.1, 0.62, 0.95, '#b96551', '#d07d66'); k.box(x + u, 0.12, z + 0.48, 0.5, 0.3, 0.03, '#ff9d4d'); k.add(paint(cyl(0.5, 0.36, 0.42, 16), '#4f4a55', { p: [x + u, 0.82, z], top: '#7b7480' }), paint(cyl(0.54, 0.54, 0.06, 16), '#8f8a94', { p: [x + u, 1.04, z] })); if (u > 0) k.add(paint(cyl(0.42, 0.42, 0.04, 14), '#f6ead2', { p: [x + u, 1.07, z] })); else k.add(paint(ball(), '#6b6572', { p: [x + u, 1.06, z], s: [0.5, 0.16, 0.5], top: '#a9a3b0' }), paint(ball(), '#e2b04e', { p: [x + u, 1.25, z], s: 0.08 })); }
      const [a, c] = spot(x + 0.62, z); this.steam.push([a, y + 1.1, c]); stop(x - 0.62, 0.5); stop(x + 0.62, 0.5);
      if (b.door?.id === 'town-gukbap') mark('town-pots');
    } else if (b.stall === 'drums') { // 드럼통 탁자
      for (const u of [-0.9, 0.95]) { k.add(paint(cyl(0.42, 0.42, 0.85, 16), '#c8523f', { p: [x + u, 0.43, z], top: '#e0705d' }), paint(cyl(0.6, 0.6, 0.07, 18), '#c9ccd6', { p: [x + u, 0.89, z], top: '#eef0f4' }), paint(cyl(0.22, 0.22, 0.04, 12), '#ff8f45', { p: [x + u, 0.93, z] })); stop(x + u, 0.55, 0.9); }
      const [a, c] = spot(x - 0.9, z); this.steam.push([a, y + 0.95, c]);
    } else if (b.stall === 'fishcake') {
      k.box(x, 0, z, 2.6, 0.85, 1, '#e08a3c', '#f2ab62'); k.box(x, 0.85, z, 2.7, 0.08, 1.1, '#eef0f4');
      k.box(x - 0.65, 0.9, z, 1.15, 0.16, 0.8, '#c9ccd6', '#d9a860'); for (let i = 0; i < 6; i++) { k.box(x - 1.08 + i * 0.17, 1, z + (i % 2 ? 0.12 : -0.12), 0.03, 0.62, 0.03, WOOD); k.box(x - 1.08 + i * 0.17, 1.02, z + (i % 2 ? 0.12 : -0.12), 0.09, 0.3, 0.13, '#efcf94', '#fbe6b8'); }
      k.box(x + 0.62, 0.9, z, 1.1, 0.14, 0.8, '#c9ccd6', '#d8452f'); for (let i = 0; i < 12; i++) k.add(paint(cyl(0.055, 0.055, 0.26, 7), '#f0674a', { p: [x + 0.25 + (i % 4) * 0.24, 1.07, z - 0.22 + Math.floor(i / 4) * 0.22], r: [Math.PI / 2, 0, i * 0.7], top: '#ff8a63' }));
      const [a, c] = spot(x - 0.65, z); this.steam.push([a, y + 1.1, c]); this.col.addBox(...spot(x, z), 2.6, 1, b.yaw, { top: y + 1.2 }); mark('town-fishcake', 0.5);
    } else if (b.stall === 'tables' || b.stall === 'parasol') {
      const c = b.stall === 'parasol' ? '#5570b5' : '#d8452f';
      k.add(paint(cyl(0.55, 0.55, 0.06, 18), CREAM, { p: [x, 0.74, z] }), paint(cyl(0.05, 0.05, 0.74, 7), STEEL, { p: [x, 0.37, z] })); for (const u of [-0.9, 0.9]) { k.add(paint(cyl(0.24, 0.2, 0.44, 12), c, { p: [x + u, 0.22, z], top: '#ef8a72' })); stop(x + u, 0.26, 0.5); } stop(x, 0.5, 0.9);
      if (b.stall === 'parasol') for (let i = 0; i < 8; i++) k.add(paint(new THREE.ConeGeometry(1.15, 0.5, 4, 1, false, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? CREAM : c, { p: [x, 2.35, z] })); else k.add(paint(cyl(0.07, 0.08, 0.26, 9), '#5f9a55', { p: [x + 0.15, 0.9, z] }), paint(cyl(0.07, 0.05, 0.09, 9), '#ffffff', { p: [x - 0.12, 0.81, z + 0.1] }));
    } else if (b.stall === 'pyeongsang') { // 평상
      k.box(x, 0.36, z + 0.15, 2.7, 0.14, 1.4, WOOD, PALE, true); for (let i = -4; i <= 4; i++) k.box(x + i * 0.3, 0.5, z + 0.15, 0.02, 0.012, 1.4, '#a5795a'); for (const u of [-1.2, 1.2]) for (const v of [-0.4, 0.7]) k.box(x + u, 0, z + v, 0.14, 0.36, 0.14, '#a5795a'); k.add(paint(ball(), '#5f9a55', { p: [x - 0.8, 0.72, z], s: [0.3, 0.24, 0.26], top: '#a7d277' }));
      const [a, c] = spot(x, z + 0.15); this.platforms.push({ x: a, z: c, w: 2.7, d: 1.4, yaw: b.yaw, top: y + 0.5 });
    } else if (b.stall === 'crates') { for (let i = 0; i < 4; i++) k.box(x - 0.5 + (i % 2) * 0.62 + (i > 1 ? 0.1 : 0), i > 1 ? 0.36 : 0, z, 0.56, 0.34, 0.5, i % 3 ? '#5f9a55' : '#d99a2f', i % 3 ? '#8fc48a' : '#f2c76a'); stop(x - 0.2, 0.5, 0.8); }
    else if (b.stall === 'tank') { k.box(x, 0, z, 1.8, 0.55, 0.8, '#5570b5', '#7f98d0'); k.box(x, 0.55, z, 1.7, 0.8, 0.72, '#8fd0dc', '#c5ecee'); k.box(x, 1.35, z, 1.8, 0.08, 0.8, '#5570b5'); for (let i = 0; i < 5; i++) k.add(paint(ball(), ['#ef8d4a', '#e0705d', '#f5d480'][i % 3], { p: [x - 0.6 + i * 0.3, 0.8 + (i % 3) * 0.18, z + 0.37], s: [0.13, 0.07, 0.03] })); this.col.addBox(...spot(x, z), 1.8, 0.8, b.yaw, { top: y + 1.4 }); }
    else for (let i = 0; i < 4; i++) { const u = x - 0.9 + i * 0.6; k.box(u, 0, z - 0.1, 0.46, 0.42, 0.42, ['#c9825e', '#5d83bd', CREAM, '#e0705d'][i], '#dd9c76'); k.prism(u, z - 0.1, 0.5, 0.46, 0.2, 0.4, 0.8 + (i % 2) * 0.3, '#5f9a55', '#a7d277'); if (i % 2) k.add(paint(ball(), '#f2a7b6', { p: [u, 1.12, z], s: 0.1 })); stop(u, 0.25, 0.9); }
    if (r() < 0.45 && !b.door) { const u = clamp(x + 2, -b.w / 2 + 0.5, b.w / 2 - 0.5); k.box(u, 0, z, 0.6, 1, 0.34, '#40394a', '#5a5262'); L.box(u, 0.12, z + 0.18, 0.48, 0.76, 0.02, '#ffffff'); stop(u, 0.3, 1.1); } // 입간판
  }

  /** 언덕 골목의 계단 */
  #stairs() {
    for (const r of ROADS) if (r.kind === 'steps') {
      const n = Math.round(r.len / 0.62), T = this.T;
      for (let i = 0; i < n; i++) { const s = ((i + 0.5) * r.len) / n, p = along(r, s), h = T.heightAt(p.x, p.z), { body } = this.#at(p.x, p.z, yawOf(p), h); body.box(0, -0.9, 0, r.len / n + 0.03, 0.98, r.hw * 2, i % 2 ? '#c9beb0' : '#d6cbbd', '#efe5d6'); if (i % 4 === 0) { body.box(0, 0, r.hw - 0.12, 0.08, 1.05, 0.08, '#4f8f8a'); } body.box(0, 0.98, r.hw - 0.12, r.len / n + 0.12, 0.08, 0.1, '#7fb8ae', '#7fb8ae', true); }
      // 벽화처럼 칠한 화분
      for (let s = 3; s < r.len; s += 5.5) { const p = along(r, s, -r.hw - 0.35), { body } = this.#at(p.x, p.z); body.prism(0, 0, 0.6, 0.6, 0.18, -0.3, 0.45, AWNING[Math.round(s) % 6], CREAM); body.prism(0, 0, 0.6, 0.6, 0.27, 0.43, 0.95, '#5f9a55', '#a7d277'); this.col.add(p.x, p.z, 0.32, T.heightAt(p.x, p.z) + 1); }
    }
  }

  #lamps() {
    const L = PLAN.lamps, m = new THREE.Matrix4(), e = new THREE.Euler();
    const pole = merge([paint(cyl(0.15, 0.2, 0.5, 8), '#5f6a80', { p: [0, 0.25, 0] }), paint(cyl(0.06, 0.09, 5, 7), '#7b8499', { p: [0, 2.8, 0] }), paint(box(0.08, 0.08, 1.5), '#7b8499', { p: [0, 5.25, 0.65] }), paint(box(0.3, 0.14, 0.8), '#5f6a80', { p: [0, 5.28, 1.35] })]);
    const make = (geo, mat, cast) => { const q = new THREE.InstancedMesh(geo, mat, L.length); q.castShadow = cast; q.frustumCulled = false; this.group.add(q); return q; };
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,186,94,.8)'); gr.addColorStop(0.45, 'rgba(255,166,78,.34)'); gr.addColorStop(1, 'rgba(255,150,64,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    this.poolMat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -24 });
    const poles = make(pole, paintMat, true), bulbs = make(box(0.24, 0.06, 0.66).translate(0, 5.19, 1.35), this.glow, false);
    this.pools = make(new THREE.CircleGeometry(6, 20).rotateX(-Math.PI / 2).translate(0, 0.09, 1.4), this.poolMat, false); this.pools.renderOrder = 1;
    L.forEach(([x, z, yaw], i) => { m.makeRotationFromEuler(e.set(0, yaw + Math.PI / 2, 0)).setPosition(x, this.T.heightAt(x, z), z); for (const q of [poles, bulbs, this.pools]) q.setMatrixAt(i, m); this.col.add(x, z, 0.2, G + 5); });
  }
  /** 전봇대와 전깃줄 */
  #poles() {
    const wire = new Kit(), C = '#5a5262';
    const line = (a, b, sag) => { const n = 7, V = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]; for (let i = 0; i < n; i++) { const p = V(i / n), q = V((i + 1) / n), h = 0.035, up = ([x, y, z]) => [x, y + h, z], nn = [0, 0.4, 0.9]; wire.quad(p, q, up(q), up(p), nn, C); wire.quad(q, p, up(p), up(q), nn, C); } };
    PLAN.poles.forEach((row, j) => {
      let was = null;
      row.forEach((p, i) => {
        const y = this.T.heightAt(p.x, p.z), { body: k } = this.#at(p.x, p.z, p.yaw, y);
        k.add(paint(cyl(0.13, 0.19, 7.4, 9), '#b9b2ac', { p: [0, 3.6, 0], top: '#d3cdc6' }));
        for (let q = 0; q < 3; q++) k.add(paint(cyl(0.195, 0.2, 0.22, 9), q % 2 ? '#40394a' : '#f2c14e', { p: [0, 0.55 + q * 0.22, 0] }));
        k.box(0, 6.7, 0, 0.12, 0.12, 1.7, STEEL); k.box(0, 6.2, 0, 0.1, 0.1, 1.2, STEEL); for (const s of [-0.75, 0.75]) k.box(0, 6.8, s, 0.12, 0.2, 0.12, '#c9705d');
        if ((i + j) % 3 === 0) k.add(paint(cyl(0.3, 0.3, 0.8, 12), '#8f9bb0', { p: [0.42, 5.7, 0], top: '#b9c3d3' })); if ((i + j) % 2) { k.box(0, 1.55, 0.17, 0.34, 0.46, 0.05, ['#fff2b8', '#f6d3e2', '#d5ecd9'][j % 3], CREAM); }
        const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), ends = [[-0.75, 6.98], [0.75, 6.98], [-0.5, 6.32], [0.5, 6.32]].map(([v, h]) => [p.x + v * sn, y + h, p.z + v * cs]);
        if (was && Math.hypot(was.x - p.x, was.z - p.z) < 48) ends.forEach((e, q) => line(was.ends[q], e, 0.55 + (q % 3) * 0.12));
        // 집으로 들어가는 줄
        const home = PLAN.buildings.filter((b) => Math.hypot(b.x - p.x, b.z - p.z) < 13).slice(0, 3);
        for (const b of home) { const d = Math.hypot(b.x - p.x, b.z - p.z); line(ends[2], [b.x + ((p.x - b.x) * (b.d / 2)) / d, y + 4.6, b.z + ((p.z - b.z) * (b.d / 2)) / d], 0.3); }
        this.col.add(p.x, p.z, 0.2, y + 7);
        was = { x: p.x, z: p.z, ends };
        SPOTS.poles ??= []; SPOTS.poles.push([p.x, y + 7.02, p.z]);
      });
    });
    this.group.add(wire.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }), { cast: false, receive: false }));
  }
  /** 신호등: 길마다 정지선 오른쪽에 하나씩 */
  #signals() {
    this.lights = [];
    const m = new THREE.Matrix4(), list = [];
    for (const [node, cs] of Object.entries(SIGNALS)) for (const c of cs) {
      const sgn = c.end ? 1 : -1, p = along(c.road, c.s + sgn * -1, sgn * (c.road.hw + 0.7)), dx = -p.tx * sgn, dz = -p.tz * sgn, yaw = Math.atan2(dx, dz), { body: k } = this.#at(p.x, p.z, yaw, TOP); // 앞면(+z)이 다가오는 차를 본다
      k.box(0, 0, 0, 0.3, 0.4, 0.3, '#5f6a80'); k.box(0, 0, 0, 0.16, 5.7, 0.16, '#7b8499'); k.box(-1.7, 5.45, 0, 3.4, 0.13, 0.13, '#7b8499', '#7b8499', true); k.box(-2.8, 5.05, 0.02, 1.75, 0.6, 0.34, '#40394a', '#5a5262', true); k.box(0, 2.5, 0.1, 0.42, 0.85, 0.3, '#40394a', '#5a5262', true);
      const at = (u, y, v) => { const [x, z] = this.#to(p.x, p.z, yaw, u, v); return [x, TOP + y, z, yaw]; };
      this.lights.push({ node, c, i: list.length }); list.push(at(-2.28, 5.35, 0.22), at(-2.8, 5.35, 0.22), at(-3.32, 5.35, 0.22), at(0, 2.72, 0.27), at(0, 3.1, 0.27));
      this.col.add(p.x, p.z, 0.18);
    }
    this.bulbs = new THREE.InstancedMesh(cyl(0.19, 0.19, 0.06, 14).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), list.length);
    list.forEach(([x, y, z, yaw], i) => { m.makeRotationY(yaw).setPosition(x, y, z); this.bulbs.setMatrixAt(i, m); this.bulbs.setColorAt(i, OFF); });
    this.bulbs.frustumCulled = false;
    this.group.add(this.bulbs);
  }

  // ── 역, 정류장, 수레 ───────────────────────────
  #stations() {
    PLAN.stations.forEach((s) => {
      const K = this.#at(s.x, s.z, s.yaw, TOP), { body: k, lit } = K, L = 5.4, W = 2.3; // +z가 내려가는 쪽
      k.box(0, -0.04, 0, W, 0.05, L, '#5a5262'); for (let j = 0; j < 7; j++) k.box(0, 0, -L / 2 + 0.35 + j * 0.62, W - 0.3, 0.16 - j * 0.02, 0.6, j % 2 ? '#8f8a94' : '#a7a2ac', j % 2 ? '#a7a2ac' : '#c4bfc8');
      k.box(0, 0, L / 2 - 0.4, W - 0.3, 2.2, 0.6, '#40394a', '#5a5262'); lit.box(0, 0.5, L / 2 - 0.72, W - 0.7, 1.4, 0.03, '#ffffff');
      for (const q of [-1, 1]) { k.box(q * (W / 2), 0, 0, 0.18, 1.05, L, '#cfd6dc', '#eef2f4'); k.box(q * (W / 2), 1.05, 0, 0.1, 1.3, L, '#a9d2da', '#d4eef0'); for (const z of [-L / 2 + 0.1, 0, L / 2 - 0.1]) k.box(q * (W / 2), 0, z, 0.2, 2.5, 0.2, '#7b8499'); }
      k.box(0, 2.42, 0.1, W + 0.6, 0.2, L + 0.9, '#4f8f8a', '#7fb8ae', true); k.box(0, 2.62, 0.1, W + 0.1, 0.12, L + 0.3, CREAM);
      k.box(0, 2.2, -L / 2 - 0.44, W + 0.4, 0.72, 0.16, '#40394a');
      const f = new Kit().frame(s.x, TOP, s.z, s.yaw + Math.PI); this.boards.put(K.board, f, `${s.no}  신설동역`, 0, 2.56, L / 2 + 0.54, 2.5, '#3b4a78');
      // 노선 색 기둥
      const [px, pz] = this.#to(s.x, s.z, s.yaw, -W / 2 - 0.1, -L / 2 - 0.5), P = this.#at(px, pz, s.yaw, TOP); P.body.box(0, 0, 0, 0.16, 3.6, 0.16, '#7b8499'); ['#3b5fa8', '#4fae6a', '#b5c43c'].forEach((c, j) => P.body.box(0, 3.5 - j * 0.42, 0, 0.62, 0.36, 0.24, c, c, true));
      for (const q of [-1, 1]) this.col.addBox(...this.#to(s.x, s.z, s.yaw, q * W / 2, 0), 0.24, L, s.yaw); this.col.addBox(...this.#to(s.x, s.z, s.yaw, 0, 0.4), W, L - 1.6, s.yaw, { top: TOP + 2.4 });
      const [x, z] = this.#to(s.x, s.z, s.yaw, 0, -L / 2 - 0.55);
      this.doors.push({ id: `town-station-${s.no}`, name: `신설동역 ${s.no}번 출구`, x, z, yaw: s.yaw, room: 'station', exit: s.no });
      if (s.no === 5) SPOTS['town-exit'] = new THREE.Vector3(x, TOP, z);
    });
  }
  #stops() {
    PLAN.stops.forEach((s, i) => {
      const K = this.#at(s.x, s.z, s.yaw, TOP), { body: k, lit } = K;
      for (const q of [-2, 2]) k.box(q, 0, -0.55, 0.12, 2.5, 0.12, '#7b8499'); k.box(0, 2.5, -0.1, 4.6, 0.14, 1.6, '#5570b5', '#8fa7dc', true); k.box(0, 0.5, -0.58, 3.9, 1.7, 0.06, '#bfdfe4', '#dff2f2');
      k.box(-0.4, 0.42, -0.3, 2.6, 0.1, 0.5, WOOD, PALE, true); for (const q of [-1.5, 0.7]) k.box(q, 0, -0.3, 0.1, 0.42, 0.4, STEEL);
      k.box(1.55, 0.55, -0.5, 0.85, 1.55, 0.14, '#40394a'); lit.box(1.55, 0.7, -0.41, 0.7, 1.25, 0.02, '#ffffff');
      this.boards.put(K.board, k, ['신설동역 (왕산로)', '신설동역 (천호대로)', '종로 끝', '어린이공원 앞', '보문로'][i], 0, 2.72, 0.72, 2.6, '#5570b5'); k.box(0, 2.45, 0.62, 2.7, 0.54, 0.16, CREAM);
      this.platforms.push({ x: this.#to(s.x, s.z, s.yaw, -0.4, -0.3)[0], z: this.#to(s.x, s.z, s.yaw, -0.4, -0.3)[1], w: 2.6, d: 0.5, yaw: s.yaw, top: TOP + 0.52 });
      this.col.addBox(...this.#to(s.x, s.z, s.yaw, 0, -0.62), 4.1, 0.14, s.yaw, { top: TOP + 2.6 });
    });
  }
  #carts() {
    for (const c of PLAN.carts) {
      const K = this.#at(c.x, c.z, c.yaw, TOP), { body: k, lit } = K;
      if (c.kind === 'bungeo') {
        k.box(0, 0.35, 0, 2.6, 0.7, 1.3, '#e08a3c', '#f2ab62', true); k.box(0, 1.05, 0, 2.8, 0.08, 1.5, '#eef0f4'); for (const q of [-1, 1]) k.add(paint(cyl(0.34, 0.34, 0.12, 14), '#5a5262', { p: [q * 1.05, 0.34, 0.7], r: [Math.PI / 2, 0, 0] }));
        for (const [a, b] of [[-1.25, -0.6], [1.25, -0.6], [-1.25, 0.6], [1.25, 0.6]]) k.box(a, 1.1, b, 0.07, 1.4, 0.07, STEEL);
        for (let i = 0; i < 7; i++) { const x = -1.5 + (i * 3) / 7; k.box(x + 0.214, 2.45, 0, 0.43, 0.16, 1.9, i % 2 ? CREAM : '#d65f4c', i % 2 ? '#ffffff' : '#ea8a76', true); }
        for (let i = 0; i < 8; i++) { const x = -0.9 + (i % 4) * 0.42, z = -0.2 + Math.floor(i / 4) * 0.42; k.add(paint(ball(), '#d99a4e', { p: [x, 1.17, z], s: [0.18, 0.06, 0.11], top: '#f2c47c' }), paint(new THREE.ConeGeometry(0.1, 0.14, 4), '#c98a40', { p: [x + 0.2, 1.17, z], r: [0, 0, Math.PI / 2], s: [1, 1, 0.5] }), paint(ball(0), '#5a4a50', { p: [x - 0.1, 1.215, z + 0.04], s: 0.018 })); }
        lit.prism(0.9, 0, 0.22, 0.22, 0.1, 2.1, 2.4, '#ffffff'); this.boards.put(K.board, k, '붕어빵 세 마리', 0, 2.2, 0.98, 2.2, '#d65f4c'); k.box(0, 1.98, 0.9, 2.3, 0.44, 0.12, CREAM);
        this.col.addBox(c.x, c.z, 2.7, 1.4, c.yaw, { top: TOP + 1.3 }); SPOTS['town-bungeo'] = new THREE.Vector3(c.x, TOP, c.z); this.steam.push([c.x, TOP + 1.2, c.z]);
      } else { // 포장마차
        const O = '#ef7f3a', O2 = '#ffa964', w = 5.4, d = 2.7;
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(a * w / 2, 0, b * d / 2, 0.09, 2.3, 0.09, STEEL);
        k.gable(w + 0.4, d + 0.6, 2.3, 0.75, O, O2, O2); lit.box(0, 1.1, -d / 2, w, 1.2, 0.04, '#ffffff'); k.box(0, 0, -d / 2, w, 1.1, 0.06, O, O2);
        for (const q of [-1, 1]) { k.box(q * w / 2, 0, -d * 0.2, 0.06, 1.1, d * 0.6, O, O2); lit.box(q * w / 2, 1.1, -d * 0.2, 0.05, 1.2, d * 0.6, '#ffffff'); }
        k.box(0, 0, -0.35, 4, 0.85, 0.75, '#c8523f', '#e0705d'); k.box(0, 0.85, -0.35, 4.2, 0.07, 0.95, '#eef0f4');
        for (let i = 0; i < 5; i++) k.box(-1.6 + i * 0.62, 0.92, -0.45, 0.5, 0.14, 0.4, ['#d8452f', '#f2c76a', '#8fc48a', '#e8e0d0', '#d99a4e'][i], ['#f0674a', '#fbe08a', '#b5dca0', '#ffffff', '#f2c47c'][i]);
        for (let i = 0; i < 5; i++) { const x = -1.7 + i * 0.85; k.add(paint(cyl(0.2, 0.17, 0.48, 12), i % 2 ? '#5570b5' : '#d8452f', { p: [x, 0.24, 0.65] })); const [a, b] = this.#to(c.x, c.z, c.yaw, x, 0.65); this.platforms.push({ x: a, z: b, w: 0.5, d: 0.5, yaw: c.yaw, top: TOP + 0.48 }); }
        for (const q of [-1.5, 0, 1.5]) lit.prism(q, 0.4, 0.24, 0.24, 0.11, 1.85, 2.15, '#ffffff');
        this.boards.put(K.board, k, c.kind === 'pocha' ? '한 그릇만 더' : '달 뜨면 여는 집', 0, 2.42, d / 2 + 0.5, 3, '#c8523f'); k.box(0, 2.12, d / 2 + 0.4, 3.1, 0.62, 0.1, CREAM);
        this.col.addBox(...this.#to(c.x, c.z, c.yaw, 0, -0.5), 5.2, 1.4, c.yaw, { top: TOP + 1.2 }); this.steam.push([c.x, TOP + 1, c.z]);
        if (c.kind === 'pocha') SPOTS['town-pocha'] = new THREE.Vector3(c.x, TOP, c.z);
      }
    }
  }

  /** 기와 정자. 마루에 올라설 수 있다. */
  #pavilion(x, z, yaw = 0) {
    const y = this.T.heightAt(x, z), { body: k, lit } = this.#at(x, z, yaw, y);
    k.box(0, -0.6, 0, 6.6, 0.75, 6.6, '#b9aea3', '#d8cbbb'); k.box(0, 0.15, 0, 5.8, 0.38, 5.8, WOOD, PALE); for (let i = -6; i <= 6; i++) k.box(i * 0.44, 0.53, 0, 0.03, 0.012, 5.8, '#a5795a');
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.add(paint(cyl(0.17, 0.2, 2.9, 10), '#b9533f', { p: [a * 2.6, 2, b * 2.6], top: '#d0705a' })); this.col.add(...this.#to(x, z, yaw, a * 2.6, b * 2.6), 0.24); }
    for (const s of [-1, 1]) { k.box(0, 3.3, s * 2.6, 5.6, 0.28, 0.24, '#4f8f6a', '#79b88a', true); k.box(s * 2.6, 3.3, 0, 0.24, 0.28, 5.6, '#4f8f6a', '#79b88a', true); if (s < 0) { k.box(0, 0.95, s * 2.6, 5, 0.12, 0.12, '#b9533f'); } k.box(s * 2.6, 0.95, 0, 0.12, 0.12, 5, '#b9533f'); }
    k.hip(8.4, 8.4, 3.5, 1, '#5f6a80', '#6f7b92'); k.hip(5.6, 5.6, 4.1, 1.5, '#5f6a80', '#8b97ad'); k.add(paint(ball(), '#e2b04e', { p: [0, 5.75, 0], s: 0.26, top: '#f5d480' }));
    lit.prism(0, 0, 0.5, 0.5, 0.24, 2.75, 3.2, '#ffffff');
    this.platforms.push({ x, z, w: 5.8, d: 5.8, yaw, top: y + 0.53 }, { x, z, w: 6.6, d: 6.6, yaw, top: y + 0.15 });
    return y + 0.53;
  }
  #park() {
    const [ax, az] = PARK.pavilion, y = this.#pavilion(ax, az), { body: k } = this.#at(ax, az, 0.2, y);
    // 장기판
    k.box(0, 0, 0, 1.1, 0.34, 1, '#a5795a', '#deb688'); for (let i = 0; i < 5; i++) { k.box(-0.4 + i * 0.2, 0.34, 0, 0.015, 0.006, 0.85, '#7a5b48'); k.box(0, 0.34, -0.36 + i * 0.18, 0.95, 0.006, 0.015, '#7a5b48'); }
    for (let i = 0; i < 11; i++) k.add(paint(cyl(0.065, 0.065, 0.05, 8), '#fbf1dc', { p: [-0.4 + ((i * 3) % 5) * 0.2, 0.37, -0.36 + (i % 5) * 0.18], top: i % 2 ? '#e0705d' : '#5b9aa0' }));
    this.col.add(ax, az, 0.6, y + 0.4); SPOTS['town-janggi'] = new THREE.Vector3(ax, y, az);
    // 놀이터: 미끄럼틀, 시소, 철봉, 모래밭
    const [px, pz] = PARK.slide, P = this.#at(px, pz).body;
    P.add(paint(cyl(7, 7, 0.05, 32), '#f0dcae', { p: [0, 0.03, 0] }), paint(new THREE.TorusGeometry(7, 0.18, 6, 40), '#c9705d', { p: [0, 0.08, 0], r: [Math.PI / 2, 0, 0] }));
    for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) P.box(a - 1.6, 0, b, 0.14, 3.4, 0.14, '#5570b5'); P.box(-1.6, 1.6, 0, 1.9, 0.14, 1.9, '#f2c14e', '#fbe08a', true); P.hip(2.4, 2.4, 3.4, 1.1, '#d65f4c', '#f08a72');
    { const f = this.#at(px - 1.6 + 0.8 + 1.7, pz).body; f.quad([-1.8, 1.7, 0.55], [1.8, 0.15, 0.55], [1.8, 0.15, -0.55], [-1.8, 1.7, -0.55], [0.4, 0.9, 0], '#4f8f8a', '#7fb8ae'); for (const s of [-1, 1]) { f.quad(s > 0 ? [-1.8, 1.7, 0.6] : [1.8, 0.15, -0.6], s > 0 ? [1.8, 0.15, 0.6] : [-1.8, 1.7, -0.6], s > 0 ? [1.8, 0.45, 0.6] : [-1.8, 2, -0.6], s > 0 ? [-1.8, 2, 0.6] : [1.8, 0.45, -0.6], [0, 0, s], '#d65f4c'); f.quad(s < 0 ? [-1.8, 1.7, -0.54] : [1.8, 0.15, 0.54], s < 0 ? [1.8, 0.15, -0.54] : [-1.8, 1.7, 0.54], s < 0 ? [1.8, 0.45, -0.54] : [-1.8, 2, 0.54], s < 0 ? [-1.8, 2, -0.54] : [1.8, 0.45, 0.54], [0, 0, -s], '#d65f4c'); } }
    this.col.addBox(px - 0.2, pz, 4.4, 1.9, 0, { top: G + 1.5 });
    { const f = this.#at(px + 1, pz + 4.2, 0.4).body; f.box(0, 0, 0, 0.3, 0.55, 0.3, '#7b8499'); f.quad([-2, 0.85, 0.18], [2, 0.35, 0.18], [2, 0.35, -0.18], [-2, 0.85, -0.18], [0.1, 1, 0], '#f2c14e'); f.quad([-2, 0.75, -0.18], [2, 0.25, -0.18], [2, 0.25, 0.18], [-2, 0.75, 0.18], [0, -1, 0], '#d99a2f'); for (const s of [-1.6, 1.6]) f.box(s, s < 0 ? 0.8 : 0.4, 0, 0.05, 0.35, 0.3, '#d65f4c'); this.col.add(px + 1, pz + 4.2, 0.5, G + 0.8); }
    { const f = this.#at(px - 1, pz - 4.6, 0.2).body; [[-2.4, 1.3], [-0.8, 1.6], [0.8, 1.9]].forEach(([u, h]) => { f.box(u, 0, 0, 0.1, h, 0.1, '#5570b5'); f.box(u + 1.6, 0, 0, 0.1, h, 0.1, '#5570b5'); f.box(u + 0.8, h - 0.08, 0, 1.6, 0.08, 0.08, CREAM, CREAM, true); }); for (const u of [-2.4, -0.8, 0.8, 2.4]) this.col.add(...this.#to(px - 1, pz - 4.6, 0.2, u, 0), 0.14, G + 2); }
    // 낮은 울타리: 네 변의 가운데는 비워 둔다
    const Z = ZONES.park;
    for (const s of [-1, 1]) {
      for (let v = -Z.d / 2 + 1; v < Z.d / 2; v += 2.2) if (Math.abs(v) > 4 && Math.abs(Math.abs(v) - 24) > 2.5) this.#hedge(Z.x + s * Z.w / 2, Z.z + v, 0);
      for (let v = -Z.w / 2 + 1; v < Z.w / 2; v += 2.2) if (Math.abs(v) > 3.4) this.#hedge(Z.x + v, Z.z + s * Z.d / 2, Math.PI / 2);
    }
    // 작은 축구장: 붉은 바닥, 흰 줄, 골대
    const [fx, fz, fw, fd] = PARK.pitch, F = this.#at(fx, fz, 0).body, L = '#fffaf0', y0 = 0.05;
    F.box(0, -0.12, 0, fw + 1.4, 0.16, fd + 1.4, '#c9826a', '#d98f6d'); F.box(0, -0.1, 0, fw, 0.16, fd, '#8fb98a', '#9cc795', true);
    for (const s of [-1, 1]) { F.box(0, y0, s * (fd / 2 - 0.1), fw, 0.02, 0.14, L); F.box(s * (fw / 2 - 0.1), y0, 0, 0.14, 0.02, fd, L); F.box(0, y0, s * (fd / 2 - 3), 7, 0.02, 0.12, L); for (const q of [-1, 1]) F.box(q * 3.5, y0, s * (fd / 2 - 1.5), 0.12, 0.02, 3, L); }
    F.box(0, y0, 0, fw, 0.02, 0.12, L); for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.2832; F.box(Math.cos(a) * 2.4, y0, Math.sin(a) * 2.4, 0.34, 0.02, 0.34, L); }
    for (const s of [-1, 1]) {
      for (const q of [-1.7, 1.7]) { F.box(q, 0, s * (fd / 2 - 0.1), 0.13, 2, 0.13, L); F.box(q, 0, s * (fd / 2 + 0.85), 0.07, 1.5, 0.07, STEEL); this.col.add(fx + q, fz + s * (fd / 2 - 0.1), 0.14, G + 2); }
      F.box(0, 1.92, s * (fd / 2 - 0.1), 3.5, 0.13, 0.13, L, L, true); for (let i = -4; i <= 4; i++) F.box(i * 0.4, 0, s * (fd / 2 + 0.85), 0.03, 1.5, 0.03, '#cfd6dc'); for (let i = 0; i < 4; i++) F.box(0, 0.3 + i * 0.38, s * (fd / 2 + 0.85), 3.4, 0.03, 0.03, '#cfd6dc');
    }
  }
  #hedge(x, z, yaw) { this.#at(x, z, yaw).body.box(0, 0, 0, 0.5, 0.5, 2.1, '#5f9a55', '#9acb6e'); this.col.addBox(x, z, 0.5, 2.2, yaw, { top: G + 0.45 }); }
  /** 주차장: 바닥, 칸을 나누는 흰 줄, 파란 표지 */
  #lots() {
    for (const [q, rows, name] of [[ZONES.lotA, 6, '타도 되는 차'], [ZONES.lotB, 6, '누구나 자동차']]) {
      const K = this.#at(q.x, q.z, 0), k = K.body, n = rows - 1;
      k.box(0, -0.12, 0, q.w - 1, 0.17, q.d - 1, '#a7a2b3', '#b7b1c0');
      for (let i = 0; i <= n; i++) k.box(-(q.w - 2) / 2 + (i * (q.w - 2)) / n, 0.05, 1.4, 0.14, 0.02, q.d - 6, '#fbf6ea');
      const [sx, sz] = [-(q.w / 2) + 0.7, -(q.d / 2) + 0.9];
      k.box(sx, 0, sz, 0.14, 3, 0.14, STEEL); k.box(sx, 2.3, sz, 1.1, 1.1, 0.12, '#4f74ad', '#6f94cd'); this.boards.put(K.board, k, name, sx + 1.7, 2.1, sz + 0.1, 2.4, '#4f74ad'); k.box(sx + 1.7, 1.8, sz, 2.5, 0.56, 0.1, CREAM);
      this.boards.put(K.board, k, 'P', sx, 2.86, sz + 0.08, 1, '#4f74ad'); this.col.add(q.x + sx, q.z + sz, 0.2);
    }
  }

  // ── 풍물시장 ───────────────────────────
  #market() {
    const { x, z, w, d } = ZONES.market, r = rng(31), K = this.#at(x, z, 0), { body: k } = K;
    k.quad([-w / 2, 0.03, d / 2 + 5], [w / 2, 0.03, d / 2 + 5], [w / 2, 0.03, -d / 2], [-w / 2, 0.03, -d / 2], [0, 1, 0], '#e3cdb4'); k.quad([-w / 2 - 10, 0.028, 5], [-w / 2, 0.028, 5], [-w / 2, 0.028, -1], [-w / 2 - 10, 0.028, -1], [0, 1, 0], '#e3cdb4');
    // 둥근 천막 지붕
    const span = 9.2, H = 5;
    for (const ax of [-9.6, 0, 9.6]) for (let j = 0; j <= 7; j++) {
      const zz = -d / 2 + 2.5 + j * 5.2;
      if (zz > d / 2) continue;
      for (const s of [-1, 1]) { k.box(ax + s * span / 2, 0, zz, 0.2, H, 0.2, '#4f8f8a', '#7fb8ae'); this.col.add(x + ax + s * span / 2, z + zz, 0.2); }
      for (let i = 0; i < 10; i++) {
        const a0 = Math.PI - (i / 10) * Math.PI, a1 = Math.PI - ((i + 1) / 10) * Math.PI, P = (a, o = 0) => [ax + Math.cos(a) * (span / 2), H + Math.sin(a) * 2.1 + o], [x0, y0] = P(a0), [x1, y1] = P(a1), nn = [Math.cos((a0 + a1) / 2) * 0.5, 0.85, 0];
        k.quad([x0, y0, zz + 0.12], [x1, y1, zz + 0.12], [x1, y1, zz - 0.12], [x0, y0, zz - 0.12], nn, '#7fb8ae'); k.quad([x0, y0 - 0.12, zz - 0.12], [x1, y1 - 0.12, zz - 0.12], [x1, y1 - 0.12, zz + 0.12], [x0, y0 - 0.12, zz + 0.12], [0, -1, 0], '#4f8f8a');
        if (zz + 5.2 < d / 2 && i % 3 !== 1) { const c = [CREAM, '#f3c9a2', '#cfe3d3'][(i + j) % 3]; k.quad([x0, y0, zz + 5.1], [x1, y1, zz + 5.1], [x1, y1, zz + 0.12], [x0, y0, zz + 0.12], nn, c); k.quad([x0, y0 - 0.04, zz + 0.12], [x1, y1 - 0.04, zz + 0.12], [x1, y1 - 0.04, zz + 5.1], [x0, y0 - 0.04, zz + 5.1], [0, -1, 0], c); }
      }
    }
    // 좌판: 시계, 옷, 라디오, 그릇, 음반, 등, 신발, 책
    const goods = {
      clock: (q) => { for (let i = 0; i < 12; i++) { const a = -1.6 + (i % 6) * 0.64, big = i % 3 === 0; q.box(a, 0.9, -0.55 + Math.floor(i / 6) * 0.62, 0.42, big ? 0.62 : 0.42, 0.2, ['#a5795a', '#5570b5', '#d99a2f', '#c8523f'][i % 4], '#deb688'); q.add(paint(cyl(0.16, 0.16, 0.04, 16), '#fffaf0', { p: [a, big ? 1.3 : 1.12, -0.43 + Math.floor(i / 6) * 0.62], r: [Math.PI / 2, 0, 0] }), paint(box(0.02, 0.12, 0.02), '#40394a', { p: [a, big ? 1.33 : 1.15, -0.4 + Math.floor(i / 6) * 0.62], r: [0, 0, i * 1.3] })); } },
      cloth: (q) => { q.box(0, 2, 0.5, 4, 0.06, 0.06, STEEL); for (let i = 0; i < 12; i++) q.box(-1.8 + i * 0.33, 1.05, 0.5, 0.1, 0.95, 0.6, AWNING[i % 6], '#fff2df', true); for (let i = 0; i < 6; i++) q.box(-1.5 + i * 0.6, 0.9, -0.3, 0.5, 0.2 + (i % 3) * 0.1, 0.5, AWNING[(i + 2) % 6], CREAM); },
      radio: (q) => { for (let i = 0; i < 7; i++) { const a = -1.7 + i * 0.57; q.box(a, 0.9, (i % 2) * 0.4 - 0.3, 0.48, 0.34 + (i % 3) * 0.12, 0.3, ['#c8523f', '#5b9aa0', '#d9b98a', '#40394a'][i % 4], '#efe0cc'); q.add(paint(cyl(0.1, 0.1, 0.03, 12), '#5a5262', { p: [a - 0.1, 1.08, (i % 2) * 0.4 - 0.14], r: [Math.PI / 2, 0, 0] })); q.box(a + 0.18, 1.2, (i % 2) * 0.4 - 0.3, 0.02, 0.6, 0.02, STEEL); } },
      bowl: (q) => { for (let i = 0; i < 18; i++) q.add(paint(cyl(0.17, 0.1, 0.14, 12), ['#8fb8c8', '#f3ead9', '#b9d3b0', '#d9a78a'][i % 4], { p: [-1.75 + (i % 9) * 0.44, 0.98 + ((i * 5) % 3) * 0.08, -0.4 + Math.floor(i / 9) * 0.6], top: '#ffffff' })); q.add(paint(cyl(0.2, 0.14, 0.7, 14), '#8fb8c8', { p: [1.8, 1.25, 0], top: '#d6e8ec' })); },
      record: (q) => { for (let i = 0; i < 4; i++) { q.box(-1.5 + i, 0.9, 0.1, 0.8, 0.28, 0.7, '#a5795a', WOOD); for (let j = 0; j < 7; j++) q.box(-1.5 + i, 0.95, -0.15 + j * 0.09, 0.68, 0.46, 0.05, AWNING[(i + j) % 6], CREAM); } q.add(paint(cyl(0.34, 0.34, 0.03, 22), '#40394a', { p: [0, 1.65, -0.7], r: [Math.PI / 2, 0, 0] }), paint(cyl(0.1, 0.1, 0.04, 14), '#e0705d', { p: [0, 1.65, -0.68], r: [Math.PI / 2, 0, 0] })); },
      lamp: (q, l) => { for (let i = 0; i < 6; i++) { q.add(paint(cyl(0.05, 0.13, 0.4, 9), '#d9b04e', { p: [-1.6 + i * 0.64, 1.1, (i % 2) * 0.4 - 0.2] })); l.prism(-1.6 + i * 0.64, (i % 2) * 0.4 - 0.2, 0.36, 0.36, 0.16, 1.28, 1.58, '#ffffff'); } },
      shoe: (q) => { for (let i = 0; i < 20; i++) q.add(paint(ball(), AWNING[i % 6], { p: [-1.8 + (i % 10) * 0.4, 0.98, -0.45 + Math.floor(i / 10) * 0.55], s: [0.09, 0.08, 0.17], top: '#f3ead9' })); },
      book: (q) => { for (let i = 0; i < 9; i++) for (let j = 0; j < 2 + ((i * 5) % 4); j++) q.box(-1.75 + i * 0.44, 0.9 + j * 0.1, (i % 2) * 0.35 - 0.2, 0.36, 0.09, 0.5, AWNING[(i + j) % 6], CREAM); },
    };
    const kinds = Object.keys(goods), names = { clock: '째깍 시계', cloth: '두 번째 옷장', radio: '지직 라디오', bowl: '이 빠진 그릇', record: '빙글 음반', lamp: '노란 등불', shoe: '짝 있는 신발', book: '밑줄 친 책' };
    [-9.6, 0, 9.6].forEach((ax, i) => [-13.5, -3.6, 7, 16].forEach((zz, j) => {
      if (i === 0 && j === 2) return; // 서쪽 입구
      const kind = kinds[(i * 4 + j) % kinds.length], sx = x + ax, sz = z + zz, face = j % 2 ? 0 : Math.PI, Q = this.#at(sx, sz, face), c = AWNING[(i + j * 2) % 6];
      Q.body.box(0, 0, 0, 4.4, 0.86, 1.7, WOOD, PALE); Q.body.box(0, 0.12, 0.87, 4.4, 0.6, 0.04, c); for (const q of [-2.1, 2.1]) Q.body.box(q, 0, -0.75, 0.1, 2.8, 0.1, CREAM);
      for (let q = 0; q < 6; q++) { const a = -2.3 + (q * 4.6) / 6, b = a + 4.6 / 6, col = q % 2 ? CREAM : c; Q.body.quad([a, 2.3, 1.1], [b, 2.3, 1.1], [b, 2.85, -0.8], [a, 2.85, -0.8], [0, 0.95, 0.3], col); Q.body.quad([b, 2.28, 1.1], [a, 2.28, 1.1], [a, 2.83, -0.8], [b, 2.83, -0.8], [0, -0.95, -0.3], '#e9dcc6'); }
      goods[kind](Q.body, Q.lit); this.boards.put(Q.board, Q.body, names[kind], 0, 2.12, 1.12, 2.3, c); this.col.addBox(sx, sz, 4.4, 1.7, face, { top: G + 1.2 });
      if (kind === 'clock' && !SPOTS['town-clocks']) SPOTS['town-clocks'] = new THREE.Vector3(sx, G, sz);
      SPOTS.sellers ??= []; SPOTS.sellers.push([...this.#to(sx, sz, face, (r() - 0.5) * 2, -1.5), face, kind]);
    }));
    // 문
    for (const [gx, gz, yaw, gw] of [[x, z + d / 2 + 1.4, 0, 9], [x - w / 2 - 8.6, z + 2, -Math.PI / 2, 5.4]]) {
      const Q = this.#at(gx, gz, yaw); for (const s of [-1, 1]) { Q.body.box(s * gw / 2, 0, 0, 0.6, 4.6, 0.6, '#c8523f', '#e4705a'); Q.body.box(s * gw / 2, 0, 0, 0.9, 0.5, 0.9, '#a89f95'); this.col.add(...this.#to(gx, gz, yaw, s * gw / 2, 0), 0.45); }
      const f = Q.body, o = { ox: f.ox, oy: f.oy, oz: f.oz }; f.frame(o.ox, o.oy, o.oz, yaw); giwa(f, gw + 2.2, 2.2, 5.2, 1.05); f.box(0, 4.2, 0, gw + 0.6, 1, 0.4, '#4f8f6a', '#79b88a', true); this.boards.put(Q.board, f, '풍물시장', 0, 4.7, 0.22, Math.min(4.6, gw - 0.8), '#c8523f');
    }
  }
  #school() {
    const { x, z } = ZONES.school, { body: k } = this.#at(x, z + 13, 0);
    k.quad([-15, 0.035, 15], [15, 0.035, 15], [15, 0.035, -16], [-15, 0.035, -16], [0, 1, 0], '#ecd2a4');
    for (const [a, b, w, d] of [[0, -10, 18, 0.12], [0, 10, 18, 0.12], [-9, 0, 0.12, 20], [9, 0, 0.12, 20], [0, 0, 18, 0.12]]) k.box(a, 0.03, b, w, 0.012, d, '#fffaf0');
    for (const s of [-1, 1]) { for (const q of [-1.6, 1.6]) k.box(q, 0, s * 10, 0.12, 2, 0.12, CREAM); k.box(0, 1.9, s * 10, 3.3, 0.12, 0.12, CREAM, CREAM, true); for (let i = -3; i <= 3; i++) k.box(i * 0.45, 0, s * 10.5, 0.03, 1.9, 0.03, '#cfd6dc'); for (const q of [-1.6, 1.6]) this.col.add(x + q, z + 13 + s * 10, 0.14, G + 2); }
    k.box(0, 0, -14, 6, 0.6, 2.4, STONE, '#e6dccd'); this.platforms.push({ x, z: z - 1, w: 6, d: 2.4, yaw: 0, top: G + 0.6 });
    for (const q of [-2.4, 2.4]) k.box(q, 0, -15.6, 0.1, 6, 0.1, STEEL); k.box(-1.9, 5, -15.6, 0.95, 0.65, 0.03, '#f2c14e', CREAM, true); k.box(2.9, 5, -15.6, 0.95, 0.65, 0.03, '#7fb8ae', CREAM, true);
  }
  #hanok() {
    const { x, z } = ZONES.hanok, y = this.T.heightAt(x, z), yaw = 0, K = this.#at(x, z, yaw, y), { body: k, lit } = K;
    hanok(k, lit);
    k.box(4.5, 0, 3.4, 2.8, 0.4, 1.8, WOOD, PALE); // 평상. 도구는 칸마다 함께 쓰므로 다른 곳으로 옮기기 전에 그린다
    this.col.addBox(x + 0.5, z - 4.2, 11.5, 4.4, 0, { tall: y + 4.8 }); this.col.addBox(x - 7.6, z + 1.2, 3.8, 6.4, 0, { tall: y + 4.6 }); this.platforms.push({ x: x + 0.5, z: z - 1.45, w: 11.5, d: 1.1, yaw: 0, top: y + 0.76 });
    // 기와 담장: 앞쪽 문만 비운다
    const wall = (a, b, w, turn) => { const Q = this.#at(x + a, z + b, turn, y).body; Q.box(0, -0.5, 0, w, 1.1, 0.5, '#a59b92', '#c4b9ab'); Q.box(0, 0.6, 0, w, 0.95, 0.42, '#f3e2c7', CREAM); for (let i = 0; i < w / 0.6; i++) Q.box(-w / 2 + 0.3 + i * 0.6, 0.72 + (i % 2) * 0.3, 0.22, 0.34, 0.16, 0.02, '#c9a98c'); giwa(Q, w + 0.2, 1, 1.55, 0.34); this.col.addBox(x + a, z + b, w, 0.5, turn, { top: y + 1.6 }); };
    wall(-6, 8.4, 9.6, 0); wall(7, 8.4, 7.6, 0); wall(-10.8, -0.4, 17.6, Math.PI / 2); wall(10.8, -0.4, 17.6, Math.PI / 2); wall(0, -9.2, 21.6, 0);
    { const Q = this.#at(x + 1, z + 8.4, 0, y), q = Q.body; for (const s of [-1, 1]) { q.box(s * 1.75, 0, 0, 0.34, 2.75, 0.34, '#8a5f45', '#a8785a'); q.box(s * 1.55, 0.05, -0.75, 0.12, 2.4, 1.35, '#a5795a', WOOD); } q.box(0, 2.6, 0, 4, 0.28, 0.4, '#8a5f45', '#a8785a', true); giwa(q, 5, 2.2, 2.9, 0.9); this.boards.put(Q.board, q, '감나무집', 0, 2.36, 0.24, 1.7, '#8a5f45'); this.col.add(x - 0.75, z + 8.4, 0.24); this.col.add(x + 2.75, z + 8.4, 0.24); }
    // 장독대
    const J = this.#at(x + 8, z - 5.9, 0, y).body; J.box(0, 0, 0, 4.6, 0.3, 3.4, '#b9aea3', '#d8cbbb');
    for (let i = 0; i < 11; i++) { const u = -1.75 + (i % 4) * 1.15, v = -1.15 + Math.floor(i / 4) * 1.1, s = 0.42 - Math.floor(i / 4) * 0.08; J.add(paint(ball(2), '#8a5240', { p: [u, 0.3 + s * 1.05, v], s: [s, s * 1.1, s], top: '#b97a5c' }), paint(cyl(s * 0.8, s * 0.66, s * 0.3, 14), '#7a4636', { p: [u, 0.3 + s * 2.1, v], top: '#a5674e' })); }
    this.col.addBox(x + 8, z - 5.9, 4.6, 3.4, 0, { top: y + 1 });
    this.platforms.push({ x: x + 4.5, z: z + 3.4, w: 2.8, d: 1.8, yaw: 0, top: y + 0.4 });
    { const q = this.#at(x + 1, z - 1.3, 0, y).body; q.box(0, 0, 0.45, 1.5, 0.35, 0.6, '#a59b92', '#d6cec2'); for (const s of [-0.25, 0.25]) q.add(paint(ball(), CREAM, { p: [s, 0.42, 0.45], s: [0.1, 0.07, 0.2], top: '#e0705d' })); }
    this.doors.push({ id: 'town-hanok', name: '감나무집', x: x + 1, z: z - 0.2, yaw: Math.PI, room: 'hanok' });
  }
  #hill() {
    this.#pavilion(HILL.x, HILL.z);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.2832; if (Math.abs(Math.atan2(Math.sin(a - 0.75), Math.cos(a - 0.75))) < 0.5) continue; const px = HILL.x + Math.cos(a) * 9.4, pz = HILL.z + Math.sin(a) * 9.4, { body } = this.#at(px, pz, -a); body.box(0, -0.4, 0, 0.18, 1.35, 0.18, '#a5795a', WOOD); body.box(0, 0.7, 0, 0.1, 0.12, 4.1, WOOD, PALE, true); this.col.add(px, pz, 0.2, this.T.heightAt(px, pz) + 1); }
  }
  /** 청계천 남쪽의 만물 마당 */
  #yard() {
    const { x, z } = ZONES.yard, r = rng(88), Q = this.#at(x, z, 0), pile = [];
    Q.body.quad([-14, 0.03, 10], [14, 0.03, 10], [14, 0.03, -10], [-14, 0.03, -10], [0, 1, 0], '#d8c4b4');
    for (const [a, b, yaw] of [[-8, -5, 0.2], [2, -5.5, -0.1], [10, -3, -0.5], [-9, 4, 2.9], [0, 4.5, 3.2], [9, 5, 3.5]]) {
      const s = this.#at(x + a, z + b, yaw).body, c = AWNING[Math.floor(r() * 6)];
      s.box(0, 0.02, 0, 4.4, 0.05, 2.8, ['#5570b5', '#4f8f8a', '#d99a2f'][Math.floor(r() * 3)], CREAM);
      for (let i = 0; i < 16; i++) { const u = -1.8 + (i % 6) * 0.72, v = -0.9 + Math.floor(i / 6) * 0.85, q = r(), col = AWNING[Math.floor(r() * 6)]; if (q < 0.3) s.box(u, 0.07, v, 0.5, 0.3 + r() * 0.4, 0.4, col, CREAM); else if (q < 0.55) s.add(paint(cyl(0.2, 0.16, 0.4, 12), col, { p: [u, 0.27, v], top: CREAM })); else if (q < 0.8) s.add(paint(ball(), col, { p: [u, 0.25, v], s: 0.2, top: CREAM })); else s.add(paint(new THREE.TorusGeometry(0.24, 0.07, 7, 16), col, { p: [u, 0.14, v], r: [Math.PI / 2, 0, 0] })); }
      s.box(-2.3, 0, -1.2, 0.08, 2.5, 0.08, STEEL); for (let i = 0; i < 6; i++) s.add(paint(new THREE.ConeGeometry(1.5, 0.6, 4, 1, false, (i * Math.PI) / 3, Math.PI / 3), i % 2 ? CREAM : c, { p: [-2.3, 2.6, -1.2] }));
      this.col.add(...this.#to(x + a, z + b, yaw, -2.3, -1.2), 0.12); pile.push([x + a, z + b, yaw]);
    }
    SPOTS.yard = pile;
  }
  #benches() {
    for (const [x, z, yaw] of PLAN.benches) {
      const k = this.#at(x, z, yaw).body;
      k.box(0, 0.42, 0, 2, 0.12, 0.6, WOOD, PALE, true); k.box(0, 0.68, -0.28, 2, 0.42, 0.1, WOOD, PALE, true); for (const s of [-0.8, 0.8]) k.box(s, 0, 0, 0.12, 0.66, 0.5, '#5f6a80');
      this.platforms.push({ x, z, w: 2, d: 0.7, yaw, top: this.T.heightAt(x, z) + 0.54 });
    }
  }
  /** 솥과 수레에서 오르는 김 */
  #steam() {
    this.puffs = new THREE.InstancedMesh(ball(1), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }), this.steam.length * 5);
    this.puffs.frustumCulled = false;
    this.group.add(this.puffs);
  }

  /** 밟을 수 있는 가장 높은 바닥 */
  floorAt(x, z, y) {
    let top = -1e9;
    for (const p of this.platforms) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) + Math.abs(dz) > p.w + p.d) continue;
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) > p.w / 2 || Math.abs(lz) > p.d / 2) continue;
      const h = p.top + (p.slope ? (lx / p.w) * p.slope : 0);
      if (y > h - 0.45) top = Math.max(top, h);
    }
    return top;
  }

  update(dt, t, night) {
    this.glow.color.lerpColors(DAY, LIT, night); this.dark.color.lerpColors(DAY2, DIM, night);
    this.boards.mat.color.lerpColors(PLAIN, WHITE, night); this.cards.mat.color.copy(this.boards.mat.color);
    this.poolMat.opacity = night * 0.62; this.pools.visible = night > 0.02;
    for (const { node, c, i } of this.lights) {
      const s = signal(node, c, t);
      this.bulbs.setColorAt(i, s === 2 ? GO : OFF); this.bulbs.setColorAt(i + 1, s === 1 ? WAIT : OFF); this.bulbs.setColorAt(i + 2, s === 0 ? STOP : OFF); this.bulbs.setColorAt(i + 3, s === 0 ? GO : OFF); this.bulbs.setColorAt(i + 4, s ? STOP : OFF);
    }
    this.bulbs.instanceColor.needsUpdate = true;
    this.steam.forEach(([x, y, z], j) => { for (let i = 0; i < 5; i++) { const k = (t * 0.32 + i / 5 + j * 0.37) % 1, a = i * 2.4 + j, s = Math.sin(k * Math.PI) * (0.12 + k * 0.24); this.puffs.setMatrixAt(j * 5 + i, _m.makeScale(s, s, s).setPosition(x + Math.cos(a) * 0.2 * (0.4 + k) + k * 0.25, y + k * 1.7, z + Math.sin(a) * 0.2 * (0.4 + k))); } });
    this.puffs.instanceMatrix.needsUpdate = true;
  }
}
const C = (h) => new THREE.Color(h), _m = new THREE.Matrix4();
const DAY = C('#c9e3e8'), LIT = C('#ffd98a'), DAY2 = C('#a9cedb'), DIM = C('#46548a'), PLAIN = C('#ece6de'), WHITE = C('#ffffff'), OFF = C('#5a5262'), GO = C('#6fe39a'), WAIT = C('#ffd05a'), STOP = C('#ff6f5c');

// ── 심기 ───────────────────────────
export function plantTown(S, T, colliders) {
  for (const k of TREE_KINDS) S[k] = new Scatter(treeGeo(k, merge), S.round.mat, 330, true);
  const r = rng(5150);
  for (const t of PLAN.trees) {
    S[t.kind].add(t.x, T.heightAt(t.x, t.z) - 0.08, t.z, r() * 6.28, [t.s, t.s * (0.95 + r() * 0.15), t.s]);
    if (t.kind !== 'bush') colliders.add(t.x, t.z, 0.34 * t.s);
  }
  for (let gx = -310; gx < 310; gx += 6.5) for (let gz = -310; gz < 310; gz += 6.5) {
    const x = gx + r() * 6, z = gz + r() * 6, k = r(), q = r(), s = 0.85 + r() * 0.5, h = T.heightAt(x, z);
    if (h < 1.9 || !isWild(x, z) || T.slopeAt(x, z) > 0.26 || !lotFree(x, z, 1.8) || Math.hypot(x - HILL.x, z - HILL.z) < 13 || Math.hypot(x, z) > 306) continue;
    if (q > 0.26 + Math.max(0, fbm(x * 0.02, z * 0.02, 2, 83)) * 0.9 + (h > 6 ? 0.25 : 0)) continue;
    S[k < 0.24 ? 'maple' : k < 0.42 ? 'zelkova' : k < 0.56 ? 'ginkgo' : k < 0.8 ? 'pine' : 'round'].add(x, h - 0.1, z, k * 60, s);
    colliders.add(x, z, 0.36 * s);
  }
  const flower = (x, z) => { if (T.pathAt(x, z) > 0.15 || T.slopeAt(x, z) > 0.2 || T.heightAt(x, z) < 2.3) return; S[`f${clamp(Math.floor((fbm(x * 0.07, z * 0.07, 2, 101) + 0.5) * 4 + r() * 0.9), 0, 3)}`].add(x, T.heightAt(x, z), z, r() * 6.28, 0.85 + r() * 0.6); };
  for (const q of Object.values(ZONES)) if (q.green) for (let i = 0; i < (q.w * q.d) / 9; i++) { const x = q.x + (r() - 0.5) * q.w, z = q.z + (r() - 0.5) * q.d; if (lotFree(x, z, 0.4)) flower(x, z); }
  for (let i = 0; i < 1500; i++) { const x = (r() - 0.5) * 600, z = (r() - 0.5) * 600; if (isWild(x, z)) { if (i % 6) flower(x, z); else if (T.heightAt(x, z) > 2.3 && lotFree(x, z, 1) && T.slopeAt(x, z) < 0.25) S.bush.add(x, T.heightAt(x, z) - 0.05, z, r() * 9, 0.7 + r() * 0.6); } }
  // 물가의 풀숲과 돌
  for (const v of RIVERS) for (let s = 0; s < v.len; s += 1.7) for (const e of [-1, 1]) {
    const p = along(v, s + r(), e * (v.bed + (r() - 0.3) * 0.7));
    if (Math.hypot(p.x, p.z) > RIM - 4 || riverLevel(p.x, p.z, v) < 3 || roadEdge(p.x, p.z) < 0 || noise2(p.x * 0.12, p.z * 0.12, 4) < -0.05) continue;
    if (r() < 0.62) S.bush.add(p.x, PATH_Y - 0.35 - r() * 0.2, p.z, r() * 6, 0.45 + r() * 0.35); else { const q = 0.24 + r() * 0.3; S.rock.add(p.x, 0.05, p.z, r() * 9, q, 0.2); }
  }
}
