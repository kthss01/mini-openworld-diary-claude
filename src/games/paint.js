import * as THREE from 'three';
import { clamp, damp, merge, paint, paintMat, wrapAngle } from '../util.js';
import { cloudRing, Confetti, Ground, TEAMS, ball as blob, cube, cyl, fits, r2, walk } from './kit.js';
import { BIT, END, Match, PLAY, READY, makeGame } from './match.js';

// 물감 퐁퐁: 1인칭 물감 총싸움. 네 번 물들면 3초 쉬었다가 자기 편 자리에서 다시 나온다.
const HX = 20, HZ = 14, EYE = 1.32, HP = 4, OUT = 3, SAFE = 1.6;
const MOVE = 6.3, GAP = 0.19, SPEED = 36, DROP = 7, LIFE = 1.5, TANK = 22, REWIND = 350;
// react: 보고 나서 쏘기까지(초), err: 조준이 흔들리는 정도, turn: 돌아보는 빠르기, rest: 쏘고 쉬는 시간
const LEVEL = [{ react: 0.95, err: 0.115, turn: 4, rest: 1.5, speed: 3.9 }, { react: 0.5, err: 0.06, turn: 7, rest: 0.85, speed: 4.9 }, { react: 0.24, err: 0.028, turn: 12, rest: 0.4, speed: 5.7 }];
const SHOT = [[0, 1e12], [-21, 21], [0, 6], [-15, 15], [-1.01, 1.01], [-1.01, 1.01], [-1.01, 1.01]];

const HALF = [ // 한쪽 절반. 반대쪽은 반 바퀴 돌려 똑같이 놓는다.
  { x: -6, z: -5.2, w: 4.4, d: 1.1, h: 1.15 }, { x: -6.6, z: 4.6, w: 1.4, d: 4.2, h: 2.5 }, { x: -12.4, z: 0, w: 1.2, d: 4.6, h: 1.15 },
  { x: -12.6, z: 9, w: 3.6, d: 1.4, h: 2.5 }, { x: -12.8, z: -8.8, w: 1.6, d: 3.4, h: 2.5 }, { x: -1.6, z: -10.4, w: 3, d: 1.6, h: 1.15 }, { x: -1, z: 4.9, w: 2, d: 1.2, h: 1.15 },
];
const BOXES = [{ x: 0, z: 0, w: 2.6, d: 2.6, h: 2.5 }, ...HALF, ...HALF.map((b) => ({ ...b, x: -b.x, z: -b.z }))];

function buildArena() {
  const g = new THREE.Group(), parts = [], trim = [], ground = new Ground(HX, HZ, BOXES);
  parts.push(cube(HX * 2 + 1, 0.4, HZ * 2 + 1, '#efe3cf', 0, -0.2, 0, '#fbf3e4'), cube(HX * 2 + 3, 1.6, HZ * 2 + 3, '#b9a7d0', 0, -1.25, 0, '#d9cbe8'));
  for (let i = -4; i <= 4; i++) parts.push(cube(0.05, 0.01, HZ * 2, '#e2d3ba', i * 4, 0.006, 0));
  for (let i = -3; i <= 3; i++) parts.push(cube(HX * 2, 0.01, 0.05, '#e2d3ba', 0, 0.006, i * 4));
  for (const s of [-1, 1]) {
    const c = TEAMS[s < 0 ? 0 : 1];
    parts.push(cube(3, 0.02, HZ * 2, s < 0 ? '#f3c3b6' : '#b9d3ee', s * (HX - 1.5), 0.005, 0));
    parts.push(cube(0.3, 2.9, HZ * 2 + 0.6, c.color, s * (HX + 0.15), 1.45, 0, '#fff5e4'), cube(HX * 2, 2.9, 0.3, '#cfe3dc', 0, 1.45, s * (HZ + 0.15), '#fff8ea'));
    trim.push(cube(0.42, 0.16, HZ * 2 + 0.7, '#fffaf0', s * (HX + 0.15), 2.95, 0), cube(HX * 2, 0.16, 0.42, '#fffaf0', 0, 2.95, s * (HZ + 0.15)));
  }
  BOXES.forEach((b, i) => {
    const tall = b.h > 2, tint = tall ? ['#f0c768', '#8fc3b1', '#e9a6b5', '#b7a2dc'][i % 4] : '#d9b98c';
    parts.push(cube(b.w, b.h, b.d, tint, b.x, b.h / 2, b.z, tall ? '#fff3dc' : '#f5e3c4'));
    trim.push(cube(b.w + 0.1, 0.14, b.d + 0.1, '#fffaf0', b.x, b.h - 0.07, b.z), cube(b.w + 0.1, 0.18, b.d + 0.1, tall ? tint : '#b98f62', b.x, 0.09, b.z));
    for (const [a, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) trim.push(cube(0.16, b.h, 0.16, tall ? '#fffaf0' : '#c49c6d', b.x + a * (b.w / 2 - 0.04), b.h / 2, b.z + q * (b.d / 2 - 0.04)));
  });
  const mat = paintMat.clone(); mat.shadowSide = THREE.FrontSide; // 그늘진 벽에 줄무늬가 생기지 않게
  const m = new THREE.Mesh(merge(parts), mat), t = new THREE.Mesh(merge(trim), mat);
  m.castShadow = m.receiveShadow = t.receiveShadow = true; // 테두리는 그림자를 만들지 않는다 (벽에 얼룩이 진다)
  g.add(m, t, cloudRing(30, 25));
  return { group: g, ground, grid: makeGrid(ground) };
}

// ── 컴퓨터가 길을 찾는 1m 칸 ───────────────────────────
const NX = HX * 2, NZ = HZ * 2, cellOf = (x, z) => clamp(Math.floor(z + HZ), 0, NZ - 1) * NX + clamp(Math.floor(x + HX), 0, NX - 1), midOf = (c) => [(c % NX) + 0.5 - HX, Math.floor(c / NX) + 0.5 - HZ];
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function makeGrid(ground) {
  const open = new Uint8Array(NX * NZ).fill(1);
  for (let c = 0; c < open.length; c++) {
    const [x, z] = midOf(c);
    if (Math.abs(x) > HX - 0.6 || Math.abs(z) > HZ - 0.6 || ground.boxes.some((b) => x > b.x0 - 0.42 && x < b.x1 + 0.42 && z > b.z0 - 0.42 && z < b.z1 + 0.42)) open[c] = 0;
  }
  return { open, free: [...open.keys()].filter((c) => open[c]) };
}
/** 목적지에서부터 물이 번지듯 잰 거리 */
function flood(open, goal) {
  const d = new Int16Array(open.length).fill(-1), q = [goal];
  d[goal] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i], cx = c % NX, cz = Math.floor(c / NX);
    for (let k = 0; k < 4; k++) {
      const x = cx + STEPS[k][0], z = cz + STEPS[k][1], n = z * NX + x;
      if (x >= 0 && z >= 0 && x < NX && z < NZ && d[n] < 0 && open[n]) { d[n] = d[c] + 1; q.push(n); }
    }
  }
  return d;
}

/** 물감 총. 앞은 +z. */
const guns = new Map();
function gun(team) {
  if (!guns.has(team)) {
    const c = TEAMS[team].color;
    guns.set(team, merge([
      cube(0.2, 0.24, 0.62, '#fffaf0', 0, 0, 0, '#ffffff'), cube(0.22, 0.08, 0.5, c, 0, -0.04, 0.02), paint(cyl(0.075, 0.09, 0.42, 14), '#7cc2ac', { p: [0, 0.03, 0.48], r: [Math.PI / 2, 0, 0], top: '#a9dec9' }),
      paint(cyl(0.12, 0.1, 0.1, 14), '#f3d36b', { p: [0, 0.03, 0.7], r: [Math.PI / 2, 0, 0] }), cube(0.12, 0.3, 0.15, '#4a4152', 0, -0.23, -0.16, null, [0.25, 0, 0]),
      paint(blob(2), c, { p: [0, 0.27, -0.06], s: [0.17, 0.17, 0.21] }), paint(cyl(0.07, 0.07, 0.1, 10), '#4a4152', { p: [0, 0.13, -0.06] }), paint(blob(1), '#ffffff', { p: [0.07, 0.34, 0.03], s: 0.035 }),
    ]));
  }
  const m = new THREE.Mesh(guns.get(team), paintMat);
  m.castShadow = true;
  return m;
}

const splatGeo = merge([[0, 0, 0.5], [0.42, 0.2, 0.2], [-0.32, 0.36, 0.17], [-0.38, -0.28, 0.2], [0.18, -0.46, 0.16], [0.6, -0.2, 0.09], [-0.05, 0.62, 0.09]].map(([x, y, r]) => paint(new THREE.CircleGeometry(r, 14), '#ffffff', { p: [x, y, 0] })));
const MAX = 90, SPLATS = 320;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _z = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1);

class Paint extends Match {
  constructor(ctx, stage, info) {
    super(ctx, stage, info);
    this.grid = stage.grid;
    this.shots = Array.from({ length: MAX }, () => ({ life: 0 }));
    this.si = 0;
    this.beads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 2), new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: paintMat.gradientMap }), MAX);
    this.splats = new THREE.InstancedMesh(splatGeo, new THREE.MeshLambertMaterial({ color: '#ffffff', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), SPLATS);
    for (const m of [this.beads, this.splats]) { m.frustumCulled = false; m.setColorAt(0, _c); this.group.add(m); }
    this.splats.receiveShadow = true;
    this.splats.count = 0; this.pi = 0;
    this.fx = new Confetti(this.group);
    this.hold = new THREE.Group(); // 내 손에 든 총 (화면에 붙어 다닌다)
    this.hold.add(gun(this.team));
    ctx.scene.add(this.hold);
    this.yaw = 0; this.pitch = 0; this.kick = 0; this.bob = 0; this.hurt = 0; this.wait = 0; this.idle = 9; this.tank = TANK; this.fov = 0; this.downFor = 0;
    for (const s of this.slots) { s.hp = HP; s.out = 0; s.safe = 0; s.heal = 0; s.past = []; s.gap = 0; s.tank = TANK; s.tag = 0; }
    ctx.hero.root.visible = false; if (ctx.above) ctx.above.visible = false;
    if (this.host) for (const s of this.slots) this.#spawn(s);
    else { const d = this.team ? -1 : 1; Object.assign(this.me.body, { x: -d * (HX - 1.6), yaw: (d * Math.PI) / 2 }); this.me.life = -1; this.placed(); }
    this.turned(READY);
  }
  dispose() {
    this.hold.removeFromParent();
    this.ctx.hero.root.visible = true;
    if (this.ctx.above) this.ctx.above.visible = true;
    super.dispose();
    this.beads.material.dispose(); this.splats.material.dispose();
  }
  placed() { this.yaw = this.me.body.yaw; this.pitch = 0; this.hurt = 0; this.tank = TANK; }
  tagged(s) { return s.team === this.team; } // 상대편 이름표는 숨는 데 방해가 되어 띄우지 않는다
  arm(s, h) { if (s === this.me) return; h.hold(gun(s.team)); h.held.position.set(0.06, 0.8, 0.52); h.held.scale.setScalar(0.95); s.armed = h; }
  disarm(s, h) { if (s.armed) { h.hold(null); s.armed = null; h.root.visible = true; } }

  // ── 심판이 하는 일 ───────────────────────────
  #spawn(s) {
    const d = s.team ? -1 : 1, k = this.slots.filter((o) => o.team === s.team).indexOf(s);
    s.out = 0; s.hp = HP; s.safe = SAFE; s.past.length = 0; s.brain = {}; s.tank = TANK;
    this.put(s, -d * (HX - 1.5), (k ? 5 : -5) * d + (Math.random() - 0.5) * 2, (d * Math.PI) / 2);
  }
  next() { this.turn(PLAY); }
  takeOver() { for (const s of this.slots) { s.out = s.bits & BIT.out ? OUT * 0.6 : 0; s.safe = 0; s.past.length = 0; s.hp ||= s.out ? 0 : HP; } }
  sim(h) {
    const now = performance.now();
    for (const s of this.slots) {
      if (s.out > 0) { s.out -= h; if (s.out <= 0 && this.phase === PLAY) this.#spawn(s); }
      s.safe = Math.max(0, s.safe - h); s.gap = Math.max(-0.4, s.gap - h);
      if (s.hp > 0 && s.hp < HP && (s.heal += h) > 4) { s.hp++; s.heal = 3; } // 한동안 안 맞으면 물감이 마른다
      s.bits = (s.bits & ~12) | (s.out > 0 ? BIT.out : 0) | (s.safe > 0 ? BIT.safe : 0);
      if (!s.n || s.away) this.#think(s, h);
      s.past.push([now, s.body.x, s.body.y, s.body.z]);
      if (s.past.length > 60) s.past.shift();
    }
    this.#fly(h, now);
  }
  /** 그 순간의 위치. 쏜 사람이 보던 화면을 기준으로 맞았는지 본다. */
  #was(s, t) {
    const P = s.past;
    let i = P.length - 1;
    while (i > 0 && P[i][0] > t) i--;
    return P[i];
  }
  action(s, d) {
    if (d[0] !== 'f' || d.length !== 8 || !fits(d.slice(1), SHOT) || s.out > 0 || s.gap > 0.06) return;
    const [, t, x, y, z, dx, dy, dz] = d, l = Math.hypot(dx, dy, dz), b = s.body;
    if (l < 0.9 || Math.hypot(x - b.x, z - b.z) > 2.2) return;
    s.gap = Math.max(0, s.gap) + GAP * 0.92;
    const lag = clamp(performance.now() - t, 0, REWIND);
    this.#shoot(s, x, y, z, dx / l, dy / l, dz / l, lag);
    this.emit('f', s.i, ...[x, y, z, dx / l, dy / l, dz / l].map(r2));
  }
  #shoot(s, x, y, z, dx, dy, dz, lag = 0, real = this.host) {
    Object.assign(this.shots[this.si++ % MAX], { life: LIFE, x, y, z, vx: dx * SPEED, vy: dy * SPEED, vz: dz * SPEED, s, team: s.team, lag, real });
    s.puff = 0.07;
  }
  #fly(h, now) {
    for (const q of this.shots) {
      if (q.life <= 0) continue;
      q.life -= h;
      q.vy -= DROP * h;
      const nx = q.x + q.vx * h, ny = q.y + q.vy * h, nz = q.z + q.vz * h, wall = this.ground.hit(q.x, q.y, q.z, nx, ny, nz);
      let t = wall ? wall.t : 2, who = null;
      for (const o of this.slots) {
        if (o.team === q.team || (o.bits & BIT.out)) continue;
        const p = q.real ? this.#was(o, now - q.lag) : null, px = p ? p[1] : o.body.x, py = p ? p[2] : o.body.y, pz = p ? p[3] : o.body.z;
        for (const [cy, r] of [[0.55, 0.56], [1.22, 0.56]]) { // 몸통과 머리
          const ax = px - q.x, ay = py + cy - q.y, az = pz - q.z, bx = nx - q.x, by = ny - q.y, bz = nz - q.z, u = clamp((ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz), 0, 1);
          if (u < t && Math.hypot(ax - bx * u, ay - by * u, az - bz * u) < r) { t = u; who = o; }
        }
      }
      if (t > 1) { q.x = nx; q.y = ny; q.z = nz; if (ny > 9) q.life = 0; continue; }
      q.life = 0;
      const x = q.x + (nx - q.x) * t, y = q.y + (ny - q.y) * t, z = q.z + (nz - q.z) * t, color = TEAMS[q.team].color;
      this.fx.burst(x, y, z, color, { n: who ? 9 : 4, speed: 2.4, up: 1.8, size: 0.07, life: 0.45 });
      if (who) { if (q.real) this.#hit(who, q.s); } else { this.#splat(x, y, z, wall.n, color); if (Math.hypot(x - this.me.body.x, z - this.me.body.z) < 9) this.ctx.sound.puff(620, 0.06, 0.05); }
    }
  }
  #hit(o, by) {
    if (o.safe > 0 || o.out > 0 || o.hp <= 0 || this.phase !== PLAY) return;
    o.hp--; o.heal = 0;
    if (o.hp > 0) { this.emit('h', o.i, by.i); if (!o.n && o.brain.seen === undefined) o.brain.look = by; return; }
    o.out = OUT; o.bits |= BIT.out;
    this.score[by.team]++; by.pts++;
    this.emit('o', o.i, by.i);
  }

  // ── 컴퓨터 선수 ───────────────────────────
  #sees(a, b) { return !this.ground.hit(a.body.x, a.body.y + EYE, a.body.z, b.body.x, b.body.y + 1.1, b.body.z); }
  #think(s, h) {
    const m = s.brain, p = s.body, L = LEVEL[this.level];
    if (this.phase !== PLAY || s.out > 0) { walk(p, h, { x: 0, z: 0, top: 0 }, this.ground); return; }
    s.tank = Math.min(TANK, s.tank + h * 5);
    m.scan = (m.scan ?? Math.random() * 0.2) - h;
    if (m.scan <= 0) {
      m.scan = 0.15;
      // 가장 가까운, 보이는 상대. 등 뒤는 잘 못 본다.
      let best = null, bd = 1e9;
      for (const o of this.foes(s)) {
        if (o.out > 0 || o.bits & BIT.out) continue;
        const dx = o.body.x - p.x, dz = o.body.z - p.z, d = Math.hypot(dx, dz), side = Math.abs(wrapAngle(Math.atan2(dx, dz) - p.yaw));
        if (d < bd && (side < 1.25 || d < 4 || m.look === o || m.foe === o) && this.#sees(s, o)) { best = o; bd = d; }
      }
      if (best !== m.foe) { if (best && m.foe !== best) m.seen = 0; m.foe = best; }
      if (best) m.last = [best.body.x, best.body.z];
      m.look = null;
    }
    const foe = m.foe;
    if (foe) m.seen = (m.seen ?? 0) + h; else m.seen = undefined;
    // 어디로 갈까
    m.plan = (m.plan ?? 0) - h;
    if (m.plan <= 0 || !m.map || m.map[cellOf(p.x, p.z)] === 0) {
      m.plan = 1.6 + Math.random() * 1.6;
      const shy = s.hp <= 1 || s.tank < 4, foes = this.foes(s).filter((o) => !(o.out > 0)), near = m.last ?? (foes[0] ? [foes[0].body.x * 0.6, foes[0].body.z] : [0, 0]);
      let goal = null, gs = 1e9;
      for (let i = 0; i < 14; i++) {
        const c = this.grid.free[Math.floor(Math.random() * this.grid.free.length)], [x, z] = midOf(c), away = Math.hypot(x - near[0], z - near[1]), walkFar = Math.hypot(x - p.x, z - p.z);
        const hidden = foes.some((o) => !this.ground.hit(x, EYE, z, o.body.x, o.body.y + 1.1, o.body.z)) ? 0 : 1;
        const score = shy ? walkFar + (hidden ? 0 : 25) : Math.abs(away - 8) * 1.4 + walkFar * 0.5 + (hidden ? 3 : 0) + Math.random() * 3;
        if (score < gs) { gs = score; goal = c; }
      }
      m.map = flood(this.grid.open, goal);
      m.side = Math.random() < 0.5 ? -1 : 1;
    }
    // 지금 칸에서 목적지에 더 가까운 이웃 칸으로
    const c = cellOf(p.x, p.z), cx = c % NX, cz = Math.floor(c / NX);
    let bx = 0, bz = 0, bd = m.map[c] < 0 ? 1e9 : m.map[c];
    for (const [i, j] of STEPS) {
      const x = cx + i, z = cz + j, n = z * NX + x;
      if (x < 0 || z < 0 || x >= NX || z >= NZ || m.map[n] < 0 || (i && j && (!this.grid.open[cz * NX + x] || !this.grid.open[z * NX + cx]))) continue;
      const v = m.map[n] + (i && j ? 0.4 : 0);
      if (v < bd) { bd = v; const [wx, wz] = midOf(n); bx = wx - p.x; bz = wz - p.z; }
    }
    const l = Math.hypot(bx, bz) || 1;
    let x = bx / l, z = bz / l, top = L.speed;
    let yaw = Math.hypot(p.vx, p.vz) > 0.5 ? Math.atan2(p.vx, p.vz) : p.yaw, pitch = 0;
    if (foe) {
      const f = foe.body, dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz), fly = d / SPEED;
      m.wob = (m.wob ?? Math.random() * 9) + h;
      const calm = clamp(1.5 - m.seen * 0.35, 0.55, 1.5), ex = (Math.sin(m.wob * 2.3) + Math.sin(m.wob * 5.1) * 0.6) * L.err * calm, ey = Math.sin(m.wob * 3.1) * L.err * 0.5 * calm;
      yaw = Math.atan2(dx + f.vx * fly * 0.7, dz + f.vz * fly * 0.7) + ex;
      pitch = Math.atan2(f.y + 0.95 - (p.y + EYE) + 0.5 * DROP * fly * fly, d) + ey;
      if (d < 5 && s.hp > 1) { x = (dz / d) * m.side; z = (-dx / d) * m.side; } // 가까우면 옆으로 돌며 쏜다
      top *= 0.8;
      m.rest = (m.rest ?? 0) - h;
      if (m.seen > L.react && m.rest <= 0 && s.gap <= 0 && s.tank >= 1 && Math.abs(wrapAngle(yaw - p.yaw)) < 0.16) {
        const mates = this.mates(s).some((o) => !(o.out > 0) && Math.hypot(o.body.x - p.x, o.body.z - p.z) < 0.9);
        const ch = Math.cos(p.pitch), dir = [Math.sin(p.yaw) * ch, Math.sin(p.pitch), Math.cos(p.yaw) * ch], o = [p.x + dir[0] * 0.7, p.y + 1.02, p.z + dir[2] * 0.7];
        if (!mates || Math.random() < 0.5) { this.#shoot(s, ...o, ...dir); this.emit('f', s.i, ...o.map(r2), ...dir.map(r2)); }
        s.gap = GAP * 1.25; s.tank--;
        m.burst = (m.burst ?? 3) - 1;
        if (m.burst <= 0) { m.burst = 2 + Math.floor(Math.random() * 4); m.rest = L.rest * (0.6 + Math.random() * 0.8); }
      }
    } else if (m.last && Math.hypot(m.last[0] - p.x, m.last[1] - p.z) < 2) m.last = null;
    p.pitch = damp(p.pitch, pitch, L.turn, h);
    p.yaw += wrapAngle(yaw - p.yaw) * (1 - Math.exp(-L.turn * h));
    walk(p, h, { x, z, top, face: p.yaw }, this.ground);
  }

  // ── 내 조작 ───────────────────────────
  control(dt, paused) {
    const { input: I, press, coarse } = this.ctx, p = this.me.body, look = this.ctx.aim, out = this.phase === END || (this.me.bits & BIT.out) !== 0, off = paused || this.phase !== PLAY || out;
    const k = coarse ? 0.0042 : 0.0024;
    if (!paused) { this.yaw -= look.x * k; this.pitch = clamp(this.pitch - look.y * k, -1.35, 1.35); }
    look.x = look.y = 0;
    const ax = off ? { x: 0, y: 0 } : I.axis(), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    p.pitch = this.pitch;
    walk(p, dt, { x: sy * ax.y - cy * ax.x, z: cy * ax.y + sy * ax.x, top: MOVE, jump: !off && I.hit('Space'), face: this.yaw }, this.ground);
    p.yaw = this.yaw;
    if (p.hop) { p.hop = false; this.ctx.sound.jump(); }
    this.wait -= dt; this.idle += dt;
    if (this.idle > 0.45) this.tank = Math.min(TANK, this.tank + dt * 17);
    this.me.act = 0;
    if (!off && press.fire && this.wait <= 0) {
      if (this.tank >= 1) { this.wait = Math.max(this.wait + GAP, GAP * 0.6); this.tank--; this.idle = 0; this.#trigger(p); } else if (this.idle > 0.3) { this.idle = 0; this.ctx.sound.puff(1500, 0.05, 0.06); }
    }
  }
  #aimDir() { const c = Math.cos(this.pitch); return [Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c]; }
  #trigger(p) {
    let [fx, fy, fz] = this.#aimDir();
    const ex = p.x, ey = p.y + EYE, ez = p.z;
    // 조준점 끝이 어디에 닿는지 보고, 총구에서 그곳으로 쏜다
    const end = this.ground.hit(ex, ey, ez, ex + fx * 45, ey + fy * 45, ez + fz * 45);
    let far = end ? end.t * 45 : 45;
    let best = this.ctx.coarse ? 0.09 : 0.035; // 상대 가까이를 겨누면 살짝 당겨 준다 (휴대폰은 조금 더)
    for (const o of this.foes(this.me)) {
      if (o.bits & BIT.out) continue;
      const dx = o.body.x - ex, dy = o.body.y + 0.95 - ey, dz = o.body.z - ez, d = Math.hypot(dx, dy, dz), off = Math.acos(clamp((dx * fx + dy * fy + dz * fz) / d, -1, 1));
      if (off < best && d < far + 0.5) { best = off; far = d; [fx, fy, fz] = [dx / d, dy / d, dz / d]; }
      else if (off < 0.5 / d + 0.02 && d < far) far = d;
    }
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), o = [ex + fx * 0.45 - cy * 0.16, ey - 0.13 + fy * 0.45, ez + fz * 0.45 + sy * 0.16];
    let dx = ex + fx * far - o[0], dy = ey + fy * far - o[1], dz = ez + fz * far - o[2];
    const d = Math.hypot(dx, dy, dz) || 1, t = d / SPEED;
    dy += 0.5 * DROP * t * t; // 떨어지는 만큼 위로
    const l = Math.hypot(dx, dy, dz), v = [dx / l, dy / l, dz / l], blocked = this.ground.hit(ex, ey, ez, ...o);
    if (blocked) { o[0] = ex; o[1] = ey - 0.05; o[2] = ez; }
    this.kick = 1; this.me.act = 1;
    this.ctx.sound.tone(520 + Math.random() * 60, { dur: 0.09, vol: 0.08, type: 'triangle', to: 190 }); this.ctx.sound.puff(900, 0.06, 0.12);
    this.#shoot(this.me, ...o, ...v);
    const out = [...o, ...v].map((n) => Math.round(n * 1e3) / 1e3);
    if (this.host) this.emit('f', this.me.i, ...out.map(r2)); else this.tell('f', Math.max(0, Math.round(this.view ?? 0)), ...out);
  }

  // ── 주고받기 ───────────────────────────
  packWorld() { return 0; }
  readWorld() { return true; }
  world() {}
  replay(dt) { for (let left = dt; left > 1e-6;) { const h = Math.min(left, 1 / 60); left -= h; this.#fly(h, 0); } }
  event(e) {
    const [k, a, b] = e, s = this.slot(a), S = this.ctx.sound, ui = this.ctx.ui;
    if (!s) return;
    if (k === 'f') {
      if (s === this.me) return;
      if (!this.host) { if (e.length !== 8 || !fits(e.slice(1), [[0, 9], ...SHOT.slice(1)])) return; this.#shoot(s, ...e.slice(2)); }
      const far = Math.hypot(s.body.x - this.me.body.x, s.body.z - this.me.body.z);
      S.tone(430, { dur: 0.08, vol: 0.05 / (1 + far * 0.12), type: 'triangle', to: 170 });
      return;
    }
    const by = this.slot(b);
    if (!by) return;
    if (k === 'h' || k === 'o') {
      const color = TEAMS[by.team].color;
      if (s === this.me) { this.hurt = 1; ui.setHurt(1, color); ui.splash(color); S.puff(340, 0.16, 0.35); }
      if (by === this.me) { ui.hitMark(); S.tone(k === 'o' ? 880 : 1250, { dur: k === 'o' ? 0.4 : 0.09, vol: 0.09, type: 'triangle', to: k === 'o' ? 1320 : 1500 }); }
      if (k === 'o') {
        ui.news(s === this.me ? `${by.name}에게 물들었어요` : by === this.me ? `${s.name}, 물들이기 성공!` : `${by.name} → ${s.name}`);
        this.fx.burst(s.body.x, s.body.y + 0.9, s.body.z, [color, '#fffaf0'], { n: 34, speed: 4.5, up: 4.5, size: 0.12, life: 0.9 });
        for (let i = 0; i < 4; i++) this.#splat(s.body.x + (Math.random() - 0.5) * 1.6, 0.0 + this.ground.floorAt(s.body.x, s.body.z, s.body.y), s.body.z + (Math.random() - 0.5) * 1.6, [0, 1, 0], color, 1.5);
        if (s === this.me) this.downFor = OUT;
      }
    }
  }
  turned(phase) {
    if (phase === PLAY) { this.ctx.sound.tone(784, { dur: 0.4, vol: 0.1, type: 'triangle', to: 1047 }); this.go = 0.8; }
    if (phase === END) { this.ctx.sound.found(); this.ctx.onEnd(this); }
  }

  // ── 그리기 ───────────────────────────
  #splat(x, y, z, n, color, size = 1) {
    const i = this.pi++ % SPLATS;
    this.splats.count = Math.max(this.splats.count, i + 1);
    _q.setFromUnitVectors(Z, _v.set(...n)).multiply(_z.setFromAxisAngle(Z, Math.random() * 6.28));
    const s = (0.32 + Math.random() * 0.3) * size;
    this.splats.setMatrixAt(i, _m.compose(_v.set(x + n[0] * 0.012, y + n[1] * (0.012 + (i % 9) * 0.0012), z + n[2] * 0.012), _q, _s.set(s, s, 1)));
    this.splats.setColorAt(i, _c.set(color).multiplyScalar(0.92 + (i % 5) * 0.04));
    this.splats.instanceMatrix.needsUpdate = this.splats.instanceColor.needsUpdate = true;
  }
  pose(s, h, dt) {
    s.puff = Math.max(0, (s.puff ?? 0) - dt);
    s.ring.visible = s !== this.me && !(s.bits & BIT.out);
    if (s === this.me) return;
    // 막 나온 사람은 깜빡인다
    h.root.visible = !(s.bits & BIT.safe) || Math.sin(this.time * 26) > -0.4;
    if (h.held) { h.held.rotation.x = -s.body.pitch; h.held.position.z = 0.52 - s.puff * 1.2; h.held.visible = !(s.bits & BIT.out); }
    h.head.rotation.x -= s.body.pitch * 0.6;
  }
  record(s) { return `${s.pts}번 물들임`; }
  show(dt) {
    const { camera, ui, calm } = this.ctx, p = this.me.body, out = (this.me.bits & BIT.out) !== 0, [ox, oz] = this.site;
    this.shots.forEach((q, i) => {
      const s = q.life > 0 ? Math.min(1, (LIFE - q.life) * 26 + 0.25) : 0;
      this.beads.setMatrixAt(i, _m.makeScale(s, s, s).setPosition(q.x ?? 0, q.y ?? 0, q.z ?? 0));
      if (s) this.beads.setColorAt(i, _c.set(TEAMS[q.team].color));
    });
    this.beads.instanceMatrix.needsUpdate = this.beads.instanceColor.needsUpdate = true;
    this.fx.update(dt);
    this.arrow.visible = false;

    // 카메라는 눈 높이. 물들면 천천히 올라가 내려다본다.
    this.up = damp(this.up ?? 0, out || this.phase === END ? 1 : 0, 4, dt);
    this.bob += dt * p.speed * (p.grounded ? 1.7 : 0);
    const move = calm.matches ? 0 : clamp(p.speed / MOVE, 0, 1), tall = innerWidth < innerHeight;
    this.level2 = damp(this.level2 ?? p.y, p.y, 18, dt);
    const [fx, fy, fz] = this.#aimDir(), y = this.base + this.level2 + EYE + Math.abs(Math.sin(this.bob)) * 0.035 * move + this.up * 1.7;
    camera.position.set(ox + p.x - fx * this.up * 2.2, y, oz + p.z - fz * this.up * 2.2);
    camera.position.x = clamp(camera.position.x, ox - HX + 0.3, ox + HX - 0.3); camera.position.z = clamp(camera.position.z, oz - HZ + 0.3, oz + HZ - 0.3);
    camera.lookAt(camera.position.x + fx, y + fy - this.up * 0.55, camera.position.z + fz);
    camera.fov = tall ? 82 : 66;
    this.ctx.hero.root.visible = this.up > 0.25;
    this.kick = damp(this.kick, 0, 14, dt);
    this.hold.visible = this.up < 0.1;
    const side = tall ? 0.2 : 0.36;
    this.hold.position.copy(camera.position); this.hold.quaternion.copy(camera.quaternion);
    const g = this.hold.children[0];
    g.position.set(side + Math.sin(this.bob) * 0.008 * move, -0.3 + Math.abs(Math.cos(this.bob)) * 0.01 * move - (this.phase === READY ? 0.03 : 0), -0.86 + this.kick * 0.07);
    g.rotation.set(-this.kick * 0.09 + 0.02, Math.PI + 0.06, 0); g.scale.setScalar(0.5); g.castShadow = false;

    this.hurt = Math.max(0, this.hurt - dt * 1.4);
    ui.setHurt(out ? 0.85 : this.hurt * 0.8);
    ui.health(this.me.hp, HP, this.tank / TANK);
    ui.cross.style.visibility = out || this.phase === END ? 'hidden' : '';
    this.go = Math.max(0, (this.go ?? 0) - dt); this.downFor = Math.max(0, this.downFor - dt);
    ui.board(this.score[this.team], this.score[1 - this.team], this.clock);
    if (this.phase === READY) ui.say(String(Math.max(1, Math.ceil(this.phaseT))), `${TEAMS[1 - this.team].name}색 편을 물들이세요`);
    else if (out && this.phase === PLAY) ui.say('철퍼덕!', `${Math.max(1, Math.ceil(this.downFor))}초 뒤에 다시 나가요`);
    else ui.say(this.phase === PLAY && this.go ? '시작!' : '');
  }
}

let arena = null;
export default {
  id: 'fps', name: '물감 퐁퐁', line: '물감 총으로 상대편을 물들여요. 네 번 맞으면 3초 쉬고 다시 나와요. 2분 동안 많이 물들인 편이 이겨요.', maxPlayers: 4, teams: true, hour: 9,
  keys: [['마우스', '조준'], ['왼쪽 버튼', '물감 쏘기'], ['WASD', '움직이기'], ['Space', '점프'], ['Esc', '잠깐 멈추기']],
  touch: [['왼쪽 밀기', '움직이기'], ['오른쪽 밀기', '조준'], ['발사 꾹', '쏘면서 밀면 조준도 돼요'], ['점프', '낮은 상자에 올라가기']],
  create: (ctx) => makeGame(Paint, 'fps', () => (arena ??= buildArena()), ctx),
};
