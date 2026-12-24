// 함정 미로 탈출의 규칙. 화면과 통신을 전혀 모르는 순수한 계산만 둔다(three도 쓰지 않는다).
// 그래서 브라우저에서도, 자동 확인(tools/check-maze.mjs)에서도, 나중에 서버에서도 똑같이 쓸 수 있다.
// 좌표는 미로 한가운데(출구)를 0, 0으로 하는 미터 단위. 방향은 0:+x 1:+z 2:-x 3:-z.

export const CELL = 4, HALF_WALL = 0.3, BODY = 0.42;
export const WALK = 5, RUN = 7;
export const EXIT_R = 1.5; // 한가운데에서 이 안으로 들어오면 탈출
export const COUNTDOWN = 3.5;
const HOP = 5.6, GRAVITY = 22, PAD = 1.35, HOLE = 1.45, FALL_TIME = 0.75, HURRY = 15;
const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];

/** 난이도. path는 출발점에서 출구까지의 칸 수, loops와 traps는 네 구역마다의 수 */
export const LEVELS = {
  easy: { name: '쉬움', size: 11, limit: 120, path: [16, 26], loops: 3, traps: 5, kinds: ['spike', 'crumble', 'ice', 'gate', 'wind'], slow: 1.25, bot: { speed: 4.3, wit: 0.18, care: 0.25, pause: 1.3 } },
  normal: { name: '보통', size: 15, limit: 180, path: [24, 36], loops: 4, traps: 10, kinds: ['spike', 'crumble', 'ice', 'gate', 'wind', 'hammer'], slow: 1, bot: { speed: 5.3, wit: 0.3, care: 0.55, pause: 0.7 } },
  hard: { name: '어려움', size: 19, limit: 240, path: [38, 58], loops: 5, traps: 18, kinds: ['spike', 'crumble', 'ice', 'gate', 'wind', 'hammer'], slow: 0.85, bot: { speed: 6.2, wit: 0.4, care: 0.85, pause: 0.35 } },
};
/** 'easy' | 'normal' | 'hard' 또는 0, 1, 2. 모르는 값이면 보통 */
export function levelId(v) {
  if (typeof v === 'string' && Object.hasOwn(LEVELS, v)) return v;
  return Object.keys(LEVELS)[v] ?? 'normal';
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (list, r) => {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ── 미로 만들기 ───────────────────────────
/**
 * 미로 하나. 한가운데가 출구이고, 90도씩 돌려도 똑같은 모양이다.
 * 네 귀퉁이에서 출발하는 사람은 돌려 보면 같은 길, 같은 함정, 같은 때를 만나므로 완전히 공평하다.
 */
export class Maze {
  constructor(seed, level) {
    this.seed = seed >>> 0;
    this.level = levelId(level);
    const cfg = (this.cfg = LEVELS[this.level]);
    this.n = cfg.size;
    this.exit = (this.n * this.n - 1) / 2;
    // 길이가 알맞은 모양이 나올 때까지 다시 뽑는다. 끝내 없으면 가장 가까운 것을 쓴다.
    let best = null;
    for (let i = 0; i < 200; i++) {
      const open = this.#carve(rng(this.seed + i * 7919)), dist = this.#distances(open), len = dist[0];
      const off = Math.max(cfg.path[0] - len, len - cfg.path[1], 0);
      if (!best || off < best.off) best = { open, dist, off };
      if (!off) break;
    }
    this.open = best.open;
    this.dist = best.dist;
    this.length = this.dist[0]; // 출발점에서 출구까지의 칸 수 (네 곳이 모두 같다)
    this.starts = [0]; // 둘이 할 때 마주 보고 시작하도록 순서를 바꿔 둔다
    for (let i = 0, c = 0; i < 3; i++) this.starts.push((c = this.rot(c)));
    this.starts = [0, 2, 1, 3].map((i) => this.starts[i]);
    this.#posts();
    this.#place(rng(this.seed ^ 0x5bd1e995));
  }

  col(i) { return i % this.n; }
  row(i) { return Math.floor(i / this.n); }
  x(i) { return (this.col(i) - (this.n - 1) / 2) * CELL; }
  z(i) { return (this.row(i) - (this.n - 1) / 2) * CELL; }
  cellAt(x, z) {
    const c = clamp(Math.floor(x / CELL + this.n / 2), 0, this.n - 1), r = clamp(Math.floor(z / CELL + this.n / 2), 0, this.n - 1);
    return r * this.n + c;
  }
  /** 한가운데를 중심으로 90도 돌린 자리 (방향 d는 d + 1이 된다) */
  rot(i) { return this.col(i) * this.n + (this.n - 1 - this.row(i)); }
  step(i, d) {
    const c = this.col(i) + DX[d], r = this.row(i) + DZ[d];
    return c < 0 || r < 0 || c >= this.n || r >= this.n ? -1 : r * this.n + c;
  }
  isOpen(i, d) { return (this.open[i] >> d & 1) === 1; }
  ways(i) { return [0, 1, 2, 3].filter((d) => this.isOpen(i, d)); }
  /** 바람개비 모양으로 나눈 네 구역 0~3. 출구는 -1 */
  zone(i) {
    const h = (this.n - 1) / 2;
    let c = i;
    for (let k = 0; k < 4; k++) {
      if (this.col(c) <= h && this.row(c) < h) return (4 - k) % 4;
      c = this.rot(c);
    }
    return -1;
  }

  #carve(r) {
    const n = this.n, open = new Uint8Array(n * n), seen = new Uint8Array(n * n);
    const cut = (i, d) => { for (let k = 0; k < 4; k++) { open[i] |= 1 << d; open[this.step(i, d)] |= 1 << ((d + 2) & 3); i = this.rot(i); d = (d + 1) & 3; } };
    const mark = (i) => { for (let k = 0; k < 4; k++) { seen[i] = 1; i = this.rot(i); } };
    // 네 구역을 겹쳐 놓은 한 장에서 나무 모양으로 길을 뚫는다. 돌려 펼치면 모든 칸이 출구와 이어진다.
    const live = [this.exit];
    mark(this.exit);
    while (live.length) {
      const at = r() < 0.72 ? live.length - 1 : Math.floor(r() * live.length), i = live[at];
      const ds = [0, 1, 2, 3].filter((d) => { const j = this.step(i, d); return j >= 0 && !seen[j]; });
      if (!ds.length) { live.splice(at, 1); continue; }
      const d = ds[Math.floor(r() * ds.length)], j = this.step(i, d);
      cut(i, d); mark(j); live.push(j);
    }
    const [short, long] = this.cfg.path, tree = this.#distances(open)[0];
    if (tree < short || tree > long + 8) return open; // 어차피 다시 뽑는다
    // 벽을 조금 더 터서 돌아가는 길을 만든다. 구역끼리 이어지는 곳도 하나 이상 둔다. 너무 가까운 지름길은 내지 않는다.
    const walls = [];
    for (let i = 0; i < n * n; i++) for (const d of [0, 1]) { const j = this.step(i, d); if (j >= 0 && i !== this.exit && j !== this.exit && !(open[i] >> d & 1)) walls.push([i, d, j]); }
    shuffle(walls, r);
    const bits = (i) => { let k = 0; for (let d = 0; d < 4; d++) k += open[i] >> d & 1; return k; };
    let left = this.cfg.loops, border = 1;
    for (const [i, d, j] of walls) {
      if (!left) break;
      const across = this.zone(i) !== this.zone(j);
      if ((open[i] >> d & 1) || bits(i) > 2 || bits(j) > 2 || (!across && left <= border)) continue;
      const before = open.slice();
      cut(i, d);
      if (this.#distances(open)[0] < short) { open.set(before); continue; }
      left--;
      if (across) border = 0;
    }
    return open;
  }

  #distances(open) {
    const dist = new Int16Array(this.n * this.n).fill(-1), q = [this.exit];
    dist[this.exit] = 0;
    for (let h = 0; h < q.length; h++) for (let d = 0; d < 4; d++) if (open[q[h]] >> d & 1) { const j = this.step(q[h], d); if (dist[j] < 0) { dist[j] = dist[q[h]] + 1; q.push(j); } }
    return dist;
  }

  #posts() { // 벽이 닿는 모서리에는 둥근 기둥이 있다
    const m = this.n + 1;
    this.posts = new Uint8Array(m * m);
    for (let i = 0; i < this.n * this.n; i++) for (let d = 0; d < 4; d++) if (!this.isOpen(i, d)) {
      const c = this.col(i), r = this.row(i);
      for (const [a, b] of [[[1, 0], [1, 1]], [[0, 1], [1, 1]], [[0, 0], [0, 1]], [[0, 0], [1, 0]]][d]) this.posts[(r + b) * m + c + a] = 1;
    }
  }

  /** 출구 쪽으로 한 칸 가는 방향 */
  toward(i) { return this.ways(i).find((d) => this.dist[this.step(i, d)] < this.dist[i]) ?? this.ways(i)[0]; }
  route(i) { const out = [i]; while (this.dist[i] > 0) out.push((i = this.step(i, this.toward(i)))); return out; }
  /** 출구까지 남은 길이 (미터) */
  remain(x, z) {
    const i = this.cellAt(x, z);
    if (i === this.exit) return Math.hypot(x, z);
    const j = this.step(i, this.toward(i));
    return this.dist[j] * CELL + Math.hypot(x - this.x(j), z - this.z(j));
  }
  /** a에서 b까지 max칸 안에 걸어갈 수 있으면 칸 수, 아니면 -1 */
  walk(a, b, max) {
    if (a === b) return 0;
    const seen = new Set([a]);
    let ring = [a];
    for (let k = 1; k <= max && ring.length; k++) {
      const next = [];
      for (const i of ring) for (let d = 0; d < 4; d++) if (this.isOpen(i, d)) { const j = this.step(i, d); if (j === b) return k; if (!seen.has(j)) { seen.add(j); next.push(j); } }
      ring = next;
    }
    return -1;
  }

  #place(r) {
    const cfg = this.cfg, orbit = (i) => { let m = i; for (let k = 0; k < 3; k++) m = Math.min(m, (i = this.rot(i))); return m; };
    const nearStart = new Set();
    for (const s of this.starts) for (const d of this.ways(s)) { const j = this.step(s, d); nearStart.add(s).add(j); if (this.length > 14) for (const e of this.ways(j)) nearStart.add(this.step(j, e)); }
    const taken = new Map(); // 대표 칸 → 함정 종류
    const straight = (i) => { const w = this.ways(i); return w.length === 2 && w[1] - w[0] === 2; };
    const kindAt = (i) => taken.get(orbit(i));
    // 갈림길, 막다른 곳, 출발점과 출구 옆에는 두지 않는다. 함정끼리 붙지 않으니 언제나 기다릴 자리가 있다.
    const fits = (i) => this.ways(i).length === 2 && this.dist[i] > 1 && !nearStart.has(i) && !kindAt(i) && this.ways(i).every((d) => !kindAt(this.step(i, d)));
    const deck = [];
    const draw = (i) => {
      const find = () => deck.findIndex((kind) => straight(i) || kind === 'spike' || kind === 'crumble' || kind === 'ice');
      let k = find();
      if (k < 0) { deck.push(...shuffle([...cfg.kinds], r)); k = find(); }
      return deck.splice(k, 1)[0];
    };
    const put = (i) => {
      const kind = draw(i);
      taken.set(orbit(i), kind);
      if (kind === 'ice') for (const d of this.ways(i)) { // 얼음길은 이어서 조금 더 길게
        const j = this.step(i, d);
        if (this.ways(j).length === 2 && this.dist[j] > 1 && !nearStart.has(j) && !kindAt(j) && this.ways(j).every((e) => orbit(this.step(j, e)) === orbit(i) || !kindAt(this.step(j, e)))) taken.set(orbit(j), 'ice');
      }
    };
    const main = shuffle(this.route(0), r), all = shuffle([...Array(this.n * this.n).keys()], r);
    let left = cfg.traps;
    const onRoute = Math.ceil(left * 0.6);
    for (const i of main) if (left > cfg.traps - onRoute && fits(i)) { put(i); left--; }
    for (const i of all) if (left > 0 && fits(i)) { put(i); left--; }

    /** 함정 목록. 번호는 어느 화면에서나 같다. */
    this.traps = [];
    this.trapAt = new Map();
    for (const [first, kind] of [...taken].sort((a, b) => a[0] - b[0])) {
      const phase = r() * 20, spin = r() < 0.5 ? 1 : -1;
      let i = first, dir = this.toward(first);
      for (let k = 0; k < 4; k++) {
        const t = { id: this.traps.length, kind, cell: i, x: this.x(i), z: this.z(i), dir, turn: k, phase, spin, slow: cfg.slow };
        this.traps.push(t);
        this.trapAt.set(i, t);
        i = this.rot(i); dir = (dir + 1) & 3;
      }
    }
  }
}

// ── 함정의 시각 ───────────────────────────
// 모두 시각 t만 넣으면 답이 나오므로, 시계만 맞으면 어느 화면에서나 똑같이 움직인다.
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
/** rest(쉼) → warn(곧 시작) → on(작동). k는 작동 세기 0~1 */
function cycle(t, rest, warn, on, fade = 0.14) {
  const len = rest + warn + on, u = ((t % len) + len) % len;
  if (u < rest) return { stage: 'rest', k: 1 - ease(u / fade), u: u / rest };
  if (u < rest + warn) return { stage: 'warn', k: 0, u: (u - rest) / warn };
  return { stage: 'on', k: ease((u - rest - warn) / fade), u: (u - rest - warn) / on };
}
export function trapState(trap, t) {
  const s = trap.slow, at = t + trap.phase;
  switch (trap.kind) {
    case 'spike': return cycle(at, 1.7 * s, 0.7, 1);
    case 'wind': return cycle(at, 1.7 * s, 0.7, 1.7, 0.3);
    case 'gate': return cycle(at, 2 * s, 0.7, 2.1, 0.25); // on이 닫힌 때
    case 'hammer': return { stage: 'on', k: 1, angle: (at * trap.spin * 2.3) / s + trap.turn * Math.PI / 2 };
    default: return { stage: 'rest', k: 0 };
  }
}
export const CRUMBLE = { shake: 0.8, back: 3.6 };
/** 꺼지는 바닥. t0은 밟은 때(없으면 undefined) */
export function crumbleState(t0, t) {
  const u = t - t0;
  if (!(u >= 0) || u > CRUMBLE.back) return { stage: 'rest', u: 0 };
  return u < CRUMBLE.shake ? { stage: 'warn', u: u / CRUMBLE.shake } : { stage: 'on', u: (u - CRUMBLE.shake) / (CRUMBLE.back - CRUMBLE.shake) };
}
export const HAMMER_LEN = 1.35;
export const WIND = 8;

// ── 달리는 사람 ───────────────────────────
export function newRunner(maze, start) {
  const x = maze.x(start), z = maze.z(start), d = maze.toward(start);
  return { x, z, y: 0, vx: 0, vz: 0, vy: 0, yaw: Math.atan2(DX[d], DZ[d]), speed: 0, ground: true, stun: 0, shield: 0, fall: 0, home: start };
}
/** 몸이 벽에 닿지 않는 자리인가 (slack만큼은 봐준다) */
export function clearOf(maze, x, z, slack = 0.15) {
  const edge = (maze.n * CELL) / 2;
  if (!(Math.abs(x) < edge && Math.abs(z) < edge)) return false;
  const p = { x, z };
  pushOut(maze, p);
  return Math.hypot(p.x - x, p.z - z) <= slack;
}
function pushOut(maze, p) {
  const i = maze.cellAt(p.x, p.z), cx = maze.x(i), cz = maze.z(i), lim = CELL / 2 - HALF_WALL - BODY;
  if (!maze.isOpen(i, 0)) p.x = Math.min(p.x, cx + lim);
  if (!maze.isOpen(i, 2)) p.x = Math.max(p.x, cx - lim);
  if (!maze.isOpen(i, 1)) p.z = Math.min(p.z, cz + lim);
  if (!maze.isOpen(i, 3)) p.z = Math.max(p.z, cz - lim);
  const a = p.x > cx ? 1 : 0, b = p.z > cz ? 1 : 0;
  if (maze.posts[(maze.row(i) + b) * (maze.n + 1) + maze.col(i) + a]) round(p, cx + (a - 0.5) * CELL, cz + (b - 0.5) * CELL, HALF_WALL + BODY);
}
function round(p, x, z, r) {
  const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
  if (d >= r) return;
  if (d < 1e-6) { p.x += r; return; }
  p.x = x + (dx / d) * r; p.z = z + (dz / d) * r;
}
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

/**
 * 한 사람을 dt(1/30초 이하)만큼 움직인다. want: { x, z(길이 1 이하의 방향), speed, hop }
 * steps는 꺼지는 바닥을 밟은 때(함정 번호 → 시각). 처음 밟으면 여기에 적는다.
 * 일어난 일을 돌려준다: null | 'spike' | 'hammer' | 'fall' | 'crumble' | 'back' | 'hop' | 'land'
 */
export function moveRunner(maze, r, want, t, dt, steps) {
  let event = null;
  r.shield = Math.max(0, r.shield - dt);
  if (r.fall > 0) { // 구멍에 퐁당 → 바로 앞 칸으로 돌아온다
    r.fall -= dt; r.vy -= GRAVITY * dt; r.y += r.vy * dt; r.speed = 0;
    if (r.fall > 0) return null;
    Object.assign(r, { x: maze.x(r.home), z: maze.z(r.home), y: 1.6, vx: 0, vz: 0, vy: 0, fall: 0, stun: 0.55, shield: 0.9, ground: false });
    return 'back';
  }
  const busy = r.stun > 0;
  if (busy) r.stun = Math.max(0, r.stun - dt);
  const here = maze.trapAt.get(maze.cellAt(r.x, r.z)), kind = here?.kind;
  const wx = busy ? 0 : want.x * want.speed, wz = busy ? 0 : want.z * want.speed;
  const grip = !r.ground ? 3 : kind === 'ice' ? 1.05 : busy ? 4.5 : 11;
  r.vx = damp(r.vx, wx, grip, dt);
  r.vz = damp(r.vz, wz, grip, dt);
  const ox = r.x, oz = r.z;
  r.x += r.vx * dt; r.z += r.vz * dt;
  if (kind === 'wind') { const s = trapState(here, t); if (s.stage !== 'warn') { r.x -= DX[here.dir] * WIND * s.k * dt; r.z -= DZ[here.dir] * WIND * s.k * dt; } }
  const bx = r.x, bz = r.z;
  pushOut(maze, r);

  if (kind === 'gate' || kind === 'hammer') {
    const s = trapState(here, t);
    if (kind === 'gate' && s.stage === 'on') {
      const ux = DX[here.dir], uz = DZ[here.dir], along = (r.x - here.x) * ux + (r.z - here.z) * uz, was = (ox - here.x) * ux + (oz - here.z) * uz;
      const reach = 0.25 + BODY, side = was >= 0 ? 1 : -1;
      if (along * side < reach) { r.x += ux * (side * reach - along); r.z += uz * (side * reach - along); }
    } else if (kind === 'hammer') {
      round(r, here.x, here.z, 0.3 + BODY);
      if (!r.shield && r.y < 1) {
        const ax = Math.cos(s.angle), az = Math.sin(s.angle), q = clamp((r.x - here.x) * ax + (r.z - here.z) * az, 0.3, HAMMER_LEN);
        if (Math.hypot(r.x - here.x - ax * q, r.z - here.z - az * q) < 0.62) event = knock(maze, r, 'hammer');
      }
    }
  }
  // 벽에 부딪힌 만큼의 속도는 없앤다
  const nx = r.x - bx, nz = r.z - bz, push = Math.hypot(nx, nz);
  if (push > 1e-6 && !event) { const into = (r.vx * nx + r.vz * nz) / push; if (into < 0) { r.vx -= (into * nx) / push; r.vz -= (into * nz) / push; } }

  if (r.ground && want.hop && !busy && !event) { r.vy = HOP; r.ground = false; event = 'hop'; }
  if (!r.ground) {
    r.vy -= GRAVITY * dt; r.y += r.vy * dt;
    if (r.y <= 0) { r.y = 0; r.vy = 0; r.ground = true; event ??= 'land'; }
  }
  if (here) {
    const dx = Math.abs(r.x - here.x), dz = Math.abs(r.z - here.z);
    if (kind === 'spike' && !r.shield && dx < PAD && dz < PAD && r.y < 0.9 && trapState(here, t).stage === 'on') event = knock(maze, r, 'spike');
    if (kind === 'crumble' && r.ground && dx < HOLE && dz < HOLE) {
      const s = crumbleState(steps.get(here.id), t);
      if (s.stage === 'rest') { steps.set(here.id, t); event ??= 'crumble'; }
      else if (s.stage === 'on') { r.fall = FALL_TIME; r.ground = false; r.vy = 0; event = 'fall'; }
    }
  } else if (r.ground && !r.stun) r.home = maze.cellAt(r.x, r.z);

  r.speed = Math.hypot(r.vx, r.vz);
  if (!busy && Math.hypot(want.x, want.z) > 0.1) {
    const a = Math.atan2(want.x, want.z) - r.yaw;
    r.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-13 * dt));
  }
  return event;
}
/** 함정에 걸리면 들어온 쪽으로 통 튕겨 나가 잠깐 어질어질하다 */
function knock(maze, r, kind) {
  const dx = maze.x(r.home) - r.x, dz = maze.z(r.home) - r.z, d = Math.hypot(dx, dz) || 1;
  Object.assign(r, { vx: (dx / d) * 8, vz: (dz / d) * 8, vy: 3.6, ground: false, stun: 1.35, shield: 1.75 });
  return kind;
}

// ── 심판 ───────────────────────────
const TOP = 9.5; // 어떤 경우에도 1초에 이보다 멀리는 못 간다 (바람과 튕김까지)

/**
 * 한 판의 진행. 심판의 화면에서는 이것이 결정을 내리고(judge = true),
 * 다른 화면에서는 심판이 보낸 내용을 담아 두었다가 심판이 나가면 그대로 이어받는다.
 * players: [{ bot }] — 사람은 id 대신 번호(순서)로 가리킨다.
 */
export class Match {
  constructor(maze, players, { judge, makeBot }) {
    this.maze = maze; this.judge = judge;
    this.t = -COUNTDOWN;
    this.limit = maze.cfg.limit;
    this.over = false;
    this.steps = new Map(); // 꺼지는 바닥을 밟은 때
    this.list = players.map((p, i) => ({ i, bot: p.bot ? makeBot(maze, i) : null, isBot: !!p.bot, r: newRunner(maze, maze.starts[i]), done: null, gone: false, budget: 6, at: -COUNTDOWN }));
  }

  /** 시간을 흐르게 한다. 심판이면 컴퓨터도 움직인다. */
  tick(dt) {
    if (this.over) return;
    this.t += dt;
    for (const [id, t0] of this.steps) if (this.t - t0 > CRUMBLE.back) this.steps.delete(id);
    if (!this.judge) return;
    if (this.t >= 0) for (const p of this.list) if (p.isBot && p.done === null) {
      const want = p.bot.think(p.r, this.t, dt, this.steps);
      p.bot.felt(moveRunner(this.maze, p.r, want, this.t, dt, this.steps));
      if (Math.hypot(p.r.x, p.r.z) < EXIT_R) this.#escape(p, this.t);
    }
    const left = this.list.filter((p) => p.done === null && !p.gone);
    // 사람이 모두 빠져나왔으면 컴퓨터를 오래 기다리지 않는다
    if (left.length && left.every((p) => p.isBot) && this.list.some((p) => !p.isBot && p.done !== null)) this.limit = Math.min(this.limit, Math.max(this.t, this.lastHuman ?? 0) + HURRY);
    if (this.t >= this.limit || !left.length) this.over = true;
  }

  /** 사람이 알려 온 위치. 말이 되는 움직임일 때만 받아들이고 true를 돌려준다. */
  place(i, { x, z }, at = this.t) {
    const p = this.list[i], maze = this.maze;
    if (!p || p.isBot || p.gone || this.over) return false;
    p.budget = Math.min(p.budget + Math.max(0, this.t - p.at) * TOP, 200);
    p.at = this.t;
    if (!clearOf(maze, x, z)) return false;
    const straight = Math.hypot(x - p.r.x, z - p.r.z), a = maze.cellAt(p.r.x, p.r.z), b = maze.cellAt(x, z);
    if (straight > p.budget) return false;
    const cells = maze.walk(a, b, Math.ceil(p.budget / CELL) + 1), cost = Math.max(straight, (cells - 1) * CELL);
    if (cells < 0 || cost > p.budget) return false;
    if (this.t < 0 && b !== maze.starts[i]) return false; // 출발 신호 전
    p.budget = Math.min(p.budget - cost, 12);
    p.r.x = x; p.r.z = z;
    // 심판은 이 위치로 꺼지는 바닥과 탈출을 정한다
    if (this.judge && p.done === null) {
      const trap = maze.trapAt.get(b);
      if (trap?.kind === 'crumble' && !this.steps.has(trap.id) && Math.abs(x - trap.x) < HOLE && Math.abs(z - trap.z) < HOLE) this.steps.set(trap.id, this.t);
      if (this.t >= 0 && Math.hypot(x, z) < EXIT_R) { this.#escape(p, clamp(at, this.t - 0.4, this.t)); this.lastHuman = this.t; }
    }
    return true;
  }
  #escape(p, t) { if (p.done === null) p.done = Math.max(0, Math.round(t * 10) / 10); }
  leave(i) { const p = this.list[i]; if (p && !p.isBot) p.gone = true; }

  /** 지금까지의 순위: [{ i, place, time(못 나왔으면 null), left(남은 칸), gone }] */
  rank() {
    const rows = this.list.map((p) => ({ i: p.i, time: p.done, left: p.done === null ? Math.max(1, Math.ceil(this.maze.remain(p.r.x, p.r.z) / CELL)) : 0, gone: p.gone && p.done === null }));
    const key = (o) => (o.time !== null ? o.time : o.gone ? 1e7 : 1e5 + o.left);
    rows.sort((a, b) => key(a) - key(b) || a.i - b.i);
    rows.forEach((o, k) => { o.place = k && key(rows[k - 1]) === key(o) ? rows[k - 1].place : k + 1; });
    return rows;
  }

  // 심판이 보내는 내용과, 받은 쪽의 검사 ──────────────
  pack() {
    const f = (v, k = 100) => Math.round(v * k) / k;
    return {
      t: f(this.t, 1000), l: f(this.limit),
      b: this.list.filter((p) => p.isBot && p.done === null).map((p) => [p.i, ...packRunner(p.r)]),
      d: this.list.filter((p) => p.done !== null).map((p) => [p.i, p.done]),
      c: [...this.steps].map(([id, t0]) => [id, f(t0)]),
    };
  }
  /** 형태와 범위를 모두 확인한 뒤에만 바꾼다. 컴퓨터들의 위치 [{ i, s }]를 돌려주고, 이상하면 null */
  take(m) {
    const n = this.list.length, max = this.maze.cfg.limit;
    if (!m || typeof m !== 'object' || !num(m.t, -COUNTDOWN - 1, max + 5) || !num(m.l, 0, max)) return null;
    if (![m.b, m.d].every((a) => Array.isArray(a) && a.length <= n) || !Array.isArray(m.c) || m.c.length > this.maze.traps.length) return null;
    const bots = [];
    for (const row of m.b) {
      const s = Array.isArray(row) && at(this.list, row[0])?.isBot ? readRunner(row.slice(1), this.maze) : null;
      if (!s) return null;
      bots.push({ i: row[0], s });
    }
    for (const row of m.d) if (!Array.isArray(row) || row.length !== 2 || !at(this.list, row[0]) || !num(row[1], 0, max)) return null;
    for (const row of m.c) if (!Array.isArray(row) || row.length !== 2 || at(this.maze.traps, row[0])?.kind !== 'crumble' || !num(row[1], -1, max)) return null;
    this.limit = m.l;
    for (const { i, s } of bots) Object.assign(this.list[i].r, s, { home: this.maze.cellAt(s.x, s.z) });
    for (const [i, t] of m.d) this.list[i].done = t;
    for (const [id, t0] of m.c) if (this.t - t0 <= CRUMBLE.back) this.steps.set(id, t0);
    return bots;
  }
  packRank() { return this.rank().map((o) => [o.i, o.place, o.time ?? -1, o.left, o.gone ? 1 : 0]); }
  readRank(rows) {
    const n = this.list.length;
    if (!Array.isArray(rows) || rows.length !== n) return null;
    const seen = new Set();
    let last = 1;
    for (const o of rows) {
      if (!Array.isArray(o) || o.length !== 5 || !Number.isInteger(o[0]) || o[0] < 0 || o[0] >= n || seen.has(o[0])) return null;
      if (!Number.isInteger(o[1]) || o[1] < last || o[1] > n || !(o[2] === -1 || num(o[2], 0, this.maze.cfg.limit)) || !Number.isInteger(o[3]) || !num(o[3], 0, 400) || (o[4] !== 0 && o[4] !== 1)) return null;
      seen.add(o[0]); last = o[1];
    }
    if (rows[0][1] !== 1) return null;
    return rows.map(([i, place, time, left, gone]) => ({ i, place, time: time < 0 ? null : time, left, gone: gone === 1 }));
  }
}
const at = (list, i) => (Number.isInteger(i) && i >= 0 ? list[i] : undefined); // '__proto__' 같은 번호를 막는다
const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;

/** 위치 한 줄: [x, z, y, 방향, 빠르기, 상태] 상태는 1 땅, 2 어질어질, 4 떨어지는 중 */
export function packRunner(r) {
  const f = (v) => Math.round(v * 100) / 100;
  return [f(r.x), f(r.z), f(clamp(r.y, -9, 4)), f(Math.atan2(Math.sin(r.yaw), Math.cos(r.yaw))), f(Math.min(r.speed, 15)), (r.ground ? 1 : 0) | (r.stun > 0 ? 2 : 0) | (r.fall > 0 ? 4 : 0)];
}
export function readRunner(d, maze) {
  const edge = (maze.n * CELL) / 2;
  if (!Array.isArray(d) || d.length !== 6 || !num(d[0], -edge, edge) || !num(d[1], -edge, edge) || !num(d[2], -9, 4) || !num(d[3], -3.2, 3.2) || !num(d[4], 0, 15) || !Number.isInteger(d[5]) || !num(d[5], 0, 7)) return null;
  if (!clearOf(maze, d[0], d[1])) return null;
  return { x: d[0], z: d[1], y: d[2], yaw: d[3], speed: d[4], ground: (d[5] & 1) !== 0, dizzy: (d[5] & 2) !== 0, falling: (d[5] & 4) !== 0 };
}
