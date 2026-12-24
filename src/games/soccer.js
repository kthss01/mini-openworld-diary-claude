import * as THREE from 'three';
import { clamp, damp, merge, paint, paintMat, smoothstep } from '../util.js';
import { BASE, Confetti, Ground, TEAMS, Track, ball as blob, cube, cyl, fits, isInt, r2, walk } from './kit.js';
import { footballGeo } from './house.js';
import { BREAK, END, Match, PLAY, READY } from './match.js';

// 구름 축구: 2대2. 편 0은 +x, 편 1은 -x 골대를 노린다.
const HX = 17, HZ = 10.5, MOUTH = 2.5, BAR = 2.35, DEEP = 1.7, R = 0.32;
const JOG = 5, RUN = 7.6, LUNGE = 10.5;
// speed: 빠르기, think: 생각하는 간격(초), miss: 슛이 빗나가는 정도(m), grab: 뺏고 나서 다시 뺏기까지, dash: 발 뻗을 확률
const LEVEL = [{ speed: 4.4, think: 0.55, miss: 3, grab: 1.5, dash: 0.12, keep: 0.5 }, { speed: 6.2, think: 0.28, miss: 1.5, grab: 0.9, dash: 0.35, keep: 0.8 }, { speed: 7.3, think: 0.14, miss: 0.6, grab: 0.55, dash: 0.7, keep: 1 }];
const WORLD = [[-22, 22], [0, 12], [-14, 14], [-1, 7]], KICK = [[0, 1], [0, 1], [-1.01, 1.01], [-1.01, 1.01]];
const dirOf = (team) => (team ? -1 : 1);

/** 구름 위의 작은 경기장 */
export function buildPitch() {
  const g = new THREE.Group(), parts = [], wall = [];
  for (let i = 0; i < 10; i++) parts.push(cube((HX * 2 + 0.02) / 10, 0.3, HZ * 2 + 0.6, i % 2 ? '#8fcb72' : '#7fbd66', -HX + (i + 0.5) * (HX / 5), -0.15, 0));
  for (const s of [-1, 1]) parts.push(cube(DEEP + 0.4, 0.3, MOUTH * 2 + 0.6, '#7fbd66', s * (HX + DEEP / 2 + 0.2), -0.15, 0));
  const line = (w, d, x, z) => parts.push(cube(w, 0.012, d, '#fdfaf0', x, 0.008, z));
  line(0.12, HZ * 2, 0, 0);
  for (const s of [-1, 1]) { line(HX * 2, 0.12, 0, s * (HZ - 0.25)); line(0.12, HZ * 2 - 0.5, s * (HX - 0.12), 0); line(0.12, 9, s * (HX - 4), 0); for (const q of [-1, 1]) line(4, 0.12, s * (HX - 2), q * 4.5); }
  parts.push(paint(new THREE.RingGeometry(2.6, 2.72, 48).rotateX(-Math.PI / 2), '#fdfaf0', { p: [0, 0.014, 0] }), paint(cyl(0.18, 0.18, 0.012), '#fdfaf0', { p: [0, 0.01, 0] }));
  // 둘레 벽. 색 띠로 어느 편 골대인지 알 수 있다.
  const board = (w, d, x, z, c) => wall.push(cube(w, 1.05, d, c, x, 0.5, z, '#fffaf0'), cube(w + 0.04, 0.12, d + 0.04, '#fffaf0', x, 1.06, z));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) board(HX / 4, 0.24, -HX + (i + 0.5) * (HX / 4), s * (HZ + 0.12), ['#f3b8a8', '#f6d98e', '#a9dec9', '#a9c8ea'][(i + (s > 0 ? 2 : 0)) % 4]);
    for (const q of [-1, 1]) board(0.24, HZ - MOUTH, s * (HX + 0.12), q * (MOUTH + (HZ - MOUTH) / 2), TEAMS[s < 0 ? 0 : 1].color);
    // 골대
    for (const q of [-1, 1]) wall.push(paint(cyl(0.1, 0.1, BAR + 0.1), '#ffffff', { p: [s * HX, BAR / 2, q * MOUTH] }), paint(cyl(0.05, 0.05, BAR, 8), '#ffffff', { p: [s * (HX + DEEP), BAR / 2 - 0.2, q * MOUTH] }));
    wall.push(paint(cyl(0.1, 0.1, MOUTH * 2 + 0.2), '#ffffff', { p: [s * HX, BAR, 0], r: [Math.PI / 2, 0, 0] }));
    const net = new THREE.MeshBasicMaterial({ map: netMap(), transparent: true, side: THREE.DoubleSide, depthWrite: false }), put = (w, h, x, y, z, r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), net); m.position.set(x, y, z); m.rotation.set(...r); g.add(m); };
    put(MOUTH * 2, BAR, s * (HX + DEEP), BAR / 2, 0, [0, Math.PI / 2, 0]);
    put(DEEP, MOUTH * 2, s * (HX + DEEP / 2), BAR, 0, [Math.PI / 2, 0, 0]);
    for (const q of [-1, 1]) put(DEEP, BAR, s * (HX + DEEP / 2), BAR / 2, q * MOUTH, [0, 0, 0]);
  }
  // 받침 섬과 구름
  parts.push(cube(HX * 2 + 4.4, 1.4, HZ * 2 + 2.4, '#c9b58d', 0, -1.05, 0, '#b7d98d'));
  const field = new THREE.Mesh(merge(parts), paintMat), boards = new THREE.Mesh(merge(wall), paintMat);
  field.receiveShadow = boards.receiveShadow = boards.castShadow = true;
  g.add(field, boards, cloudRing(27, 21));
  return { group: g, ground: new Ground(HX, HZ) };
}
/** 경기장 둘레의 뭉게구름 */
export function cloudRing(rx, rz) {
  const parts = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2, k = 1 + (i % 3) * 0.13, x = Math.cos(a) * rx * k, z = Math.sin(a) * rz * k, s = 3.4 + ((i * 7) % 5) * 0.6;
    parts.push(paint(blob(2), '#dfe9f3', { top: '#ffffff', p: [x, -3.6, z], s: [s * 1.5, s * 0.8, s * 1.2] }), paint(blob(2), '#e6eef6', { top: '#ffffff', p: [x + s, -2.9, z + 1], s: [s * 0.9, s * 0.62, s * 0.8] }));
  }
  return new THREE.Mesh(merge(parts), new THREE.MeshBasicMaterial({ vertexColors: true }));
}
let net;
function netMap() {
  if (net) return net;
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = cv.height = 64;
  c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 5; c.strokeRect(0, 0, 64, 64);
  net = new THREE.CanvasTexture(cv);
  net.wrapS = net.wrapT = THREE.RepeatWrapping; net.repeat.set(12, 7);
  return net;
}

export class Soccer extends Match {
  constructor(ctx, stage, info) {
    super(ctx, stage, info);
    this.ball = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, last: -1 };
    this.ballTrack = new Track();
    this.mesh = new THREE.Mesh(footballGeo(R), paintMat);
    this.mesh.castShadow = true;
    this.group.add(this.mesh);
    this.fx = new Confetti(this.group);
    this.shown = { x: 0, y: R, z: 0 };
    this.eye = { x: 0, z: 0, tall: null };
    this.charge = 0; this.lunge = 0; this.kicked = 0; this.fly = null;
    for (const s of this.slots) { s.cool = 0; s.leg = 0; }
    this.kickoff(Math.random() < 0.5 ? 0 : 1);
    this.turned(READY);
  }
  get flip() { return dirOf(this.team); }

  // ── 심판이 하는 일 ───────────────────────────
  kickoff(team) {
    Object.assign(this.ball, { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, last: -1 });
    for (const t of [0, 1]) this.slots.filter((s) => s.team === t).forEach((s, k) => {
      const d = dirOf(t), first = t === team;
      this.put(s, d * (k ? -8.5 : first ? -1.3 : -5), k ? (t ? -3 : 3) : 0, d > 0 ? Math.PI / 2 : -Math.PI / 2);
      s.cool = 0; s.brain = {};
    });
  }
  next() { if (this.phase === BREAK) { this.kickoff(this.lost); this.turn(READY, 1.6); } else this.turn(PLAY); }
  takeOver() { for (const s of this.slots) s.cool = 0; this.fly = null; this.lost ??= 0; }

  sim(h) {
    for (const s of this.slots) {
      s.cool = Math.max(0, s.cool - h);
      if (!s.n || s.away) this.#think(s, h);
    }
    // 선수끼리는 살짝 밀어낸다 (컴퓨터만)
    for (const s of this.slots) if (!s.n || s.away) for (const o of this.slots) {
      const dx = s.body.x - o.body.x, dz = s.body.z - o.body.z, d = Math.hypot(dx, dz);
      if (o !== s && d < 0.78 && d > 1e-3) { s.body.x += (dx / d) * (0.78 - d) * 0.5; s.body.z += (dz / d) * (0.78 - d) * 0.5; }
    }
    if (this.phase === PLAY || this.phase === BREAK) this.#roll(h);
  }
  #front(b) { const d = 0.6 + Math.min(b.speed, 8) * 0.05; return [b.x + Math.sin(b.yaw) * d, b.z + Math.cos(b.yaw) * d]; }
  #take(s) {
    const b = this.ball, from = this.slots[b.owner];
    b.owner = b.last = s.i;
    if (from) { from.cool = 0.75; this.emit('t', s.i); }
    s.since = 0;
  }
  #roll(h) {
    const b = this.ball, o = this.slots[b.owner];
    if (o) {
      const [tx, tz] = this.#front(o.body), k = 1 - Math.exp(-24 * h);
      o.since = (o.since ?? 0) + h;
      b.x += (tx - b.x) * k; b.z += (tz - b.z) * k; b.y = damp(b.y, R, 20, h);
      b.vx = o.body.vx; b.vz = o.body.vz; b.vy = 0;
      if (this.phase === PLAY && o.since > 0.3) for (const q of this.foes(o)) {
        if (q.cool <= 0 && Math.hypot(q.body.x - b.x, q.body.z - b.z) < (q.act ? 1.15 : 0.6)) { this.#take(q); if (!q.n) q.cool = 0; break; }
      }
      if (b.owner !== o.i) return;
      if (Math.hypot(o.body.x - b.x, o.body.z - b.z) > 2.2) b.owner = -1; // 벽에 걸려 멀어졌다
    } else {
      b.vy -= 18 * h;
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      if (b.y < R) { b.y = R; if (b.vy < -1.4) { b.vy *= -0.55; if (b.vy > 1.5) this.emit('b'); } else b.vy = 0; }
      const f = Math.exp(-(b.y > R + 0.05 ? 0.12 : 0.85) * h);
      b.vx *= f; b.vz *= f;
      if (this.phase === PLAY) for (const s of this.slots) {
        const p = s.body, d = Math.hypot(p.x - b.x, p.z - b.z), fast = Math.hypot(b.vx, b.vz);
        if (s.cool > 0 || b.y - p.y > 1.45 || d > (s.act ? 1.1 : 0.74)) continue;
        if (fast > 15 && b.last >= 0 && this.slots[b.last].team !== s.team) { // 센 슛은 몸에 맞고 튄다
          const nx = (b.x - p.x) / (d || 1), nz = (b.z - p.z) / (d || 1), into = b.vx * nx + b.vz * nz;
          if (into < 0) { b.vx = (b.vx - 1.5 * into * nx) * 0.4; b.vz = (b.vz - 1.5 * into * nz) * 0.4; b.vy = 3.4; b.last = s.i; s.cool = 0.25; this.emit('w', 1); }
        } else { this.#take(s); break; }
      }
    }
    this.#walls(b);
  }
  #walls(b) {
    const inside = Math.abs(b.z) < MOUTH - R * 0.3 && b.y < BAR - R * 0.3, past = Math.abs(b.x) > HX;
    const bounce = (k, v, lim) => { if (Math.abs(b[k]) > lim) { b[k] = Math.sign(b[k]) * lim; if (Math.abs(b[v]) > 4 && b.owner < 0) this.emit('w', 0); b[v] *= -0.7; } };
    if (past && (inside || this.phase === BREAK)) { // 골대 안
      if (this.phase === PLAY && Math.abs(b.x) > HX + R * 0.6) this.#goal(b.x > 0 ? 0 : 1);
      if (Math.abs(b.x) > HX + DEEP - R) { b.x = Math.sign(b.x) * (HX + DEEP - R); b.vx *= -0.15; b.vz *= 0.4; }
      if (Math.abs(b.z) > MOUTH - R) { b.z = Math.sign(b.z) * (MOUTH - R); b.vz *= -0.2; }
      if (b.y > BAR - R) { b.y = BAR - R; b.vy = Math.min(b.vy, 0); }
      return;
    }
    bounce('z', 'vz', HZ - R);
    if (!inside) {
      if (Math.abs(b.x) > HX - R && Math.abs(b.z) < MOUTH + 0.2 && b.y < BAR + 0.25 && b.owner < 0 && Math.abs(b.vx) > 5) this.emit('p');
      bounce('x', 'vx', HX - R);
    }
    if (b.y > 7) { b.y = 7; b.vy *= -0.5; }
  }
  #goal(team) {
    const b = this.ball, k = this.slots[b.last];
    this.score[team]++;
    this.lost = 1 - team;
    b.owner = -1;
    this.emit('g', team, k ? k.i : -1);
    this.turn(BREAK, 2.8);
  }
  /** type 0: 패스, 1: 슛. 방향은 단위 벡터. */
  #kick(s, type, power, dx, dz) {
    const b = this.ball, p = s.body, near = Math.hypot(p.x - b.x, p.z - b.z);
    if (this.phase !== PLAY || !(b.owner === s.i || (b.owner < 0 && near < 1.4 && b.y < 1.8 && s.cool < 0.2))) return false;
    const l = Math.hypot(dx, dz) || 1, d = dirOf(s.team);
    dx /= l; dz /= l;
    let v, up;
    if (type) {
      // 골대 근처를 겨누면 골문 안으로 살짝 당겨 준다
      if (dx * d > 0.25) {
        const run = (d * HX - b.x) / dx, z = b.z + dz * run, to = clamp(z, -(MOUTH - 0.55), MOUTH - 0.55);
        if (Math.abs(z) < MOUTH + 4.5) { const ex = d * HX - b.x, ez = z + (to - z) * (s.n ? 0.8 : 0) - b.z, e = Math.hypot(ex, ez); dx = ex / e; dz = ez / e; }
      }
      v = 13 + 12 * power; up = 1.2 + 4.6 * power * power;
    } else {
      let best = null, bs = 1e9;
      for (const m of this.mates(s)) {
        const mx = m.body.x + m.body.vx * 0.35 - b.x, mz = m.body.z + m.body.vz * 0.35 - b.z, q = Math.hypot(mx, mz), off = Math.acos(clamp((mx * dx + mz * dz) / (q || 1), -1, 1));
        if (off + q * 0.02 < bs) { bs = off + q * 0.02; best = [mx / q, mz / q, q]; }
      }
      v = 11; up = 0.5;
      if (best) { [dx, dz] = best; v = clamp(best[2] * 1.15 + 6, 8, 18); }
    }
    Object.assign(b, { owner: -1, last: s.i, vx: dx * v, vz: dz * v, vy: up });
    s.cool = 0.4;
    this.emit('k', s.i, type ? power : 0);
    return true;
  }
  action(s, d) { if (d[0] === 'k' && d.length === 6 && fits(d.slice(2), KICK) && isInt(d[2], 0, 1)) this.#kick(s, d[2], d[3], d[4], d[5]); }

  // ── 컴퓨터 선수 ───────────────────────────
  #think(s, h) {
    const m = s.brain, b = this.ball, p = s.body, L = LEVEL[this.level], d = dirOf(s.team), goal = d * HX;
    if (this.phase !== PLAY) { walk(p, h, { x: 0, z: 0, top: 0 }, this.ground); s.act = 0; return; }
    m.t = (m.t ?? Math.random() * L.think) - h;
    m.dash = Math.max(0, (m.dash ?? 0) - h); m.hold = Math.max(0, (m.hold ?? 0) - h);
    const owner = this.slots[b.owner];
    if (m.t <= 0) {
      m.t = L.think * (0.7 + Math.random() * 0.6);
      m.miss = (Math.random() * 2 - 1) * L.miss;
      const foes = this.foes(s), close = foes.reduce((a, o) => Math.min(a, Math.hypot(o.body.x - p.x, o.body.z - p.z)), 99);
      if (owner === s) {
        const far = Math.abs(goal - p.x), mate = this.mates(s)[0], range = 11 - Math.abs(p.z) * 0.35;
        const open = mate && Math.min(...foes.map((o) => Math.hypot(o.body.x - mate.body.x, o.body.z - mate.body.z))) > 2.6 && (mate.body.x - p.x) * d > -3;
        // 막히면 옆으로 비켜 몬다
        const wall = foes.find((o) => (o.body.x - p.x) * d > 0 && (o.body.x - p.x) * d < 3.6 && Math.abs(o.body.z - p.z) < 1.5);
        m.x = goal; m.z = wall ? clamp(p.z + (p.z > wall.body.z || (p.z === wall.body.z && s.i % 2) ? 4 : -4), -HZ + 1, HZ - 1) : p.z * 0.35;
        if (far < range && s.since > 0.25 + L.think && Math.random() < 0.75) this.#shoot(s, goal, L);
        else if (open && (close < 1.9 || (mate.n && s.since > 1.6)) && s.since > 0.35 && Math.random() < 0.7) this.#kick(s, 0, 0, mate.body.x - p.x, mate.body.z - p.z);
      } else {
        const lead = owner ? 0.25 : 0.4, bx = b.x + b.vx * lead, bz = b.z + b.vz * lead;
        const mine = Math.hypot(bx - p.x, bz - p.z), chaser = !this.mates(s).some((o) => (!o.n || o.away || owner?.team !== s.team) && Math.hypot(bx - o.body.x, bz - o.body.z) < mine - 0.4);
        if (owner?.team === s.team) { m.x = clamp(b.x + d * 6, -HX + 3, HX - 3); m.z = clamp(b.z > 0 ? -4.5 : 4.5, -HZ + 1.5, HZ - 1.5); } // 빈 곳에서 받을 준비
        else if (chaser || Math.hypot(goal + b.x, b.z) < 6) {
          m.x = bx; m.z = bz;
          if (owner && mine < 2.3 && m.dash <= 0 && m.hold <= 0 && Math.random() < L.dash) { m.dash = 0.28; m.hold = 1.1 + L.grab; }
        } else { m.x = -goal + (b.x + goal) * 0.36; m.z = b.z * 0.45 * L.keep; } // 골대 앞 지키기
      }
    }
    if (m.x === undefined) { m.x = 0; m.z = 0; }
    let x = m.x - p.x, z = m.z - p.z;
    const l = Math.hypot(x, z), full = owner === s ? 1 : smoothstep(0.1, 1, l);
    x = (x / (l || 1)) * full; z = (z / (l || 1)) * full;
    if (m.dash > 0) { x = Math.sin(p.yaw); z = Math.cos(p.yaw); }
    s.act = m.dash > 0 ? 1 : 0;
    const face = owner !== s && l < 0.8 ? Math.atan2(b.x - p.x, b.z - p.z) : undefined;
    walk(p, h, { x, z, top: m.dash > 0 ? LUNGE * 0.9 : L.speed * (owner === s ? 0.88 : m.hold > 1.1 + L.grab - 0.75 && m.hold > 0 ? 0.35 : 1), face }, this.ground);
  }
  #shoot(s, goal, L) {
    const b = this.ball, far = Math.abs(goal - b.x), aim = (Math.random() < 0.5 ? -1 : 1) * (MOUTH - 0.8) * Math.random();
    this.#kick(s, 1, clamp(far / 15 + Math.random() * 0.2, 0.15, 0.85), goal - b.x, aim + s.brain.miss * (far / 10) - b.z);
  }

  // ── 내 조작 ───────────────────────────
  control(dt, paused) {
    const I = this.ctx.input, ui = this.ctx.ui, p = this.me.body, free = this.phase === PLAY || this.phase === BREAK, off = paused || !free;
    const ax = off ? { x: 0, y: 0 } : I.axis(), tall = this.eye.tall, f = this.flip;
    // 화면 기준 → 경기장 기준. 가로 화면은 옆에서, 세로 화면은 우리 골대 뒤에서 본다.
    let x = tall ? ax.y * f : ax.x * f, z = tall ? ax.x * f : -ax.y * f;
    const has = this.owner() === this.me.i, near = has || (this.owner() < 0 && Math.hypot(this.shown.x - p.x, this.shown.z - p.z) < 1.4);
    const held = !off && (I.keys.has('Space') || this.ctx.press.fire), hit = !off && (I.hit('Space') | this.ctx.press.take('fire')), pass = !off && (I.hit('KeyE') | this.ctx.press.take('second'));
    this.lunge = Math.max(0, this.lunge - dt); this.rest = Math.max(0, (this.rest ?? 0) - dt); this.kicked = Math.max(0, this.kicked - dt);
    if (near && held && !this.lunge) { this.charge = Math.min(1, this.charge + dt / 0.75); this.armed = true; }
    else if (this.armed) { // 떼는 순간 찬다
      if (near && !off) this.#send(1, this.charge, x, z);
      this.charge = 0; this.armed = false;
    } else if (hit && !near && !this.rest) { this.lunge = 0.28; this.rest = 0.95; this.ctx.sound.puff(700, 0.14, 0.12); }
    if (pass && near) this.#send(0, 0, x, z);
    this.me.act = this.lunge > 0 ? 1 : 0;
    ui.setGauge(this.armed ? Math.max(0.04, this.charge) : 0);
    if (this.ctx.coarse) ui.fire.textContent = near ? '슛' : '뺏기';
    let top = (I.run ? RUN : JOG) * (has ? 0.92 : 1) * (this.armed ? 0.8 : 1);
    if (this.lunge) { x = Math.sin(p.yaw); z = Math.cos(p.yaw); top = LUNGE; } else if (this.rest > 0.25) top *= 0.45;
    walk(p, dt, { x, z, top }, this.ground);
  }
  #send(type, power, x, z) {
    const p = this.me.body;
    if (Math.hypot(x, z) < 0.2) { x = Math.sin(p.yaw); z = Math.cos(p.yaw); }
    const l = Math.hypot(x, z), v = [type, r2(power), r2(x / l), r2(z / l)];
    if (this.host) { this.#kick(this.me, ...v); return; }
    if (this.phase !== PLAY || this.kicked) return;
    this.kicked = 0.3;
    this.tell('k', ...v);
    // 심판의 답이 올 때까지 내 화면에서 먼저 날린다
    const s = type ? 13 + 12 * power : 11;
    this.fly = { t: 0, x: this.shown.x, y: this.shown.y, z: this.shown.z, vx: v[2] * s, vz: v[3] * s, vy: type ? 1.2 + 4.6 * power * power : 0.5 };
    this.#kickFx(this.me, type ? power : 0);
  }
  /** 지금 화면에서 공을 가진 사람 */
  owner() { return this.fly ? -1 : this.ball.owner; }

  // ── 주고받기 ───────────────────────────
  packWorld() { const b = this.ball; return [r2(b.x), r2(b.y), r2(b.z), b.owner, r2(b.vx), r2(b.vy), r2(b.vz), b.last]; }
  readWorld(w) { return Array.isArray(w) && w.length === 8 && fits(w.slice(0, 4), WORLD) && fits(w.slice(4, 7), [[-40, 40], [-40, 40], [-40, 40]]) && isInt(w[3], -1, this.slots.length - 1) && isInt(w[7], -1, this.slots.length - 1) ? w : null; }
  world(t, w) { this.ballTrack.push(t, w); const b = this.ball; b.last = w[7]; [b.vx, b.vy, b.vz] = w.slice(4, 7); b.owner = w[3]; }
  newHost() { this.ballTrack.clear(); }
  replay(dt) {
    const v = this.ballTrack.at(this.view), b = this.ball;
    if (!v) return;
    if (b.owner === this.me.i && this.phase === PLAY) { // 내가 몰 때는 내 발 앞에
      const [x, z] = this.#front(this.me.body);
      b.x = damp(b.x, x, 24, dt); b.z = damp(b.z, z, 24, dt); b.y = damp(b.y, R, 20, dt);
    } else { b.x = v[0]; b.y = v[1]; b.z = v[2]; }
  }
  event(e) {
    const { ctx } = this, S = ctx.sound, b = this.shown, [k, a, c] = e;
    if (k === 'k') { const s = this.slot(a); if (s && !(s === this.me && !this.host)) this.#kickFx(s, clamp(c || 0, 0, 1)); }
    else if (k === 't') { S.puff(520, 0.08, 0.16); if (a === this.me.i) S.take(); }
    else if (k === 'w') S.puff(260, 0.1, 0.16);
    else if (k === 'b') S.puff(200, 0.07, 0.07);
    else if (k === 'p') { S.tone(740, { dur: 0.5, vol: 0.12, type: 'triangle', to: 700 }); ctx.ui.news('골대에 맞았어요!'); }
    else if (k === 'g' && isInt(a, 0, 1)) {
      const s = this.slot(c), own = s && s.team !== a, us = a === this.team;
      this.cheer = us ? '골!' : '먹혔어요';
      this.cheerBy = s ? (own ? `${s.name}의 자책골` : `${s.name}의 골`) : '';
      this.fx.burst(dirOf(a) * HX, 1.6, clamp(b.z, -2, 2), [TEAMS[a].color, '#ffd54a', '#fffaf0', '#a9dec9'], { n: 90, speed: 7, up: 8, size: 0.13, life: 1.7 });
      if (us) S.found(); else S.tone(330, { dur: 0.6, vol: 0.1, type: 'triangle', to: 220 });
      if (s?.draw && !own) s.draw.hero.play(4);
    }
  }
  #kickFx(s, power) {
    s.leg = 0.22;
    this.ctx.sound.puff(300 + power * 260, 0.1, 0.2 + power * 0.25);
    if (power > 0.55) this.fx.burst(this.shown.x, 0.2, this.shown.z, '#fffaf0', { n: 8, speed: 2.5, up: 2 });
  }
  turned(phase) {
    if (phase === PLAY) { this.ctx.sound.tone(1175, { dur: 0.28, vol: 0.09, type: 'square', to: 1240 }); this.go = 0.8; }
    if (phase === END) { this.ctx.sound.tone(1175, { dur: 0.9, vol: 0.09, type: 'square', to: 1100 }); this.charge = 0; this.ctx.ui.setGauge(0); this.ctx.onEnd(this); }
    if (phase === READY) this.fly = null;
  }

  // ── 그리기 ───────────────────────────
  pose(s, h, dt) {
    s.leg = Math.max(0, s.leg - dt);
    if (s.leg) h.legs[1].rotation.x = -1.5 * Math.sin((s.leg / 0.22) * Math.PI);
    if (s.act) { h.legs[0].rotation.x = -1.3; h.rig.rotation.x = -0.32; h.rig.position.y -= 0.08; }
  }
  show(dt, time) {
    const b = this.ball, q = this.shown, p = this.me.body, ui = this.ctx.ui;
    const was = { x: q.x, z: q.z };
    if (this.fly) {
      const f = this.fly;
      f.t += dt; f.vy -= 18 * dt;
      f.x = clamp(f.x + f.vx * dt, -HX - DEEP, HX + DEEP); f.y = Math.max(R, f.y + f.vy * dt); f.z = clamp(f.z + f.vz * dt, R - HZ, HZ - R);
      const k = smoothstep(0.22, 0.42, f.t);
      q.x = f.x + (b.x - f.x) * k; q.y = f.y + (b.y - f.y) * k; q.z = f.z + (b.z - f.z) * k;
      if (k >= 1) this.fly = null;
    } else Object.assign(q, { x: b.x, y: b.y, z: b.z });
    this.mesh.position.set(q.x, q.y, q.z);
    const dx = q.x - was.x, dz = q.z - was.z, l = Math.hypot(dx, dz);
    if (l > 1e-4 && l < 3) this.mesh.quaternion.premultiply(_q.setFromAxisAngle(_v.set(dz / l, 0, -dx / l), l / R));
    this.fx.update(dt);

    this.go = Math.max(0, (this.go ?? 0) - dt);
    ui.board(this.score[this.team], this.score[1 - this.team], this.clock);
    if (this.phase === READY) ui.say(this.clock >= this.length ? String(Math.max(1, Math.ceil(this.phaseT))) : '다시 시작', this.clock >= this.length ? (this.eye.tall ? '위쪽 골대에 넣으세요' : '오른쪽 골대에 넣으세요') : '');
    else if (this.phase === BREAK) ui.say(this.cheer ?? '', this.cheerBy ?? '');
    else ui.say(this.phase === PLAY && this.go ? '시작!' : '');
    this.#camera(dt, p, q);
  }
  #camera(dt, p, q) {
    const { camera } = this.ctx, tall = innerWidth < innerHeight, e = this.eye, f = this.flip, snap = e.tall !== tall;
    e.tall = tall;
    const tx = clamp(q.x * 0.6 + p.x * 0.4, -HX + 5, HX - 5), tz = clamp((q.z * 0.5 + p.z * 0.5) * 0.6, -5, 5);
    e.x = snap ? tx : damp(e.x, tx, 4, dt); e.z = snap ? tz : damp(e.z, tz, 4, dt);
    const [ox, oz] = this.site, back = innerHeight < 480 ? 14 : 16.5;
    if (tall) { camera.position.set(ox + e.x - f * 11.5, BASE + 14.5, oz + e.z); camera.lookAt(ox + e.x + f * 2.2, BASE, oz + e.z); }
    else { camera.position.set(ox + e.x, BASE + back * 0.86, oz + e.z + f * back); camera.lookAt(ox + e.x, BASE + 0.4, oz + e.z - f * 0.6); }
    camera.fov = tall ? 60 : 47;
  }
}
const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
