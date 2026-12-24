// 미로를 헤매는 컴퓨터 상대. 정답을 바로 따라가지 않고, 갈림길마다 가끔 잘못 고르며 가 본 길을 기억한다.
import { CELL, WALK, moveRunner, rng, crumbleState } from './maze-rules.js';

export class Bot {
  constructor(maze, i) {
    const cfg = maze.cfg.bot, r = (this.r = rng(maze.seed * 31 + i * 1013 + 7));
    this.maze = maze;
    // 같은 난이도라도 저마다 조금씩 다르다
    this.speed = cfg.speed * (0.93 + r() * 0.14);
    this.wit = cfg.wit + (r() - 0.5) * 0.14;
    this.care = cfg.care;
    this.pause = cfg.pause;
    this.seen = new Map(); // 지나간 길 → 횟수
    this.from = -1; this.to = -1; this.path = [];
    this.rest = 0.15 + r() * 0.6; // 출발 신호에 반응하는 시간
    this.wait = 0; this.check = 0; this.stuck = 0; this.sure = false; this.still = false;
  }

  /** 다음에 갈 칸을 고른다 */
  #choose(i) {
    const { maze, r } = this, ways = maze.ways(i).map((d) => maze.step(i, d)), key = (j) => i * 1000 + j;
    let next;
    const ahead = ways.filter((j) => j !== this.from);
    if (!ahead.length) next = this.from;
    else if (ahead.length === 1 && ways.length === 2 && this.from >= 0) next = ahead[0]; // 외길은 앞으로
    else if (r() < this.wit) next = maze.step(i, maze.toward(i));
    else {
      const least = Math.min(...ahead.map((j) => this.seen.get(key(j)) ?? 0)), pick = ahead.filter((j) => (this.seen.get(key(j)) ?? 0) === least);
      next = pick[Math.floor(r() * pick.length)];
    }
    if (ways.length > 2 && r() < 0.55) this.rest = (0.3 + r() * 0.9) * this.pause; // 갈림길에서 두리번
    this.seen.set(key(next), (this.seen.get(key(next)) ?? 0) + 1);
    this.from = i; this.to = next;
    this.trap = maze.trapAt.get(next);
    this.wait = 0; this.stuck = 0;
    this.careful = r() < this.care || this.sure;
    this.daze = !this.careful && r() < 0.5 ? 0.5 + r() * 0.8 : 0;
    this.sure = false;
    this.path = [{ x: maze.x(next) + (r() - 0.5) * 0.7, z: maze.z(next) + (r() - 0.5) * 0.7 }];
  }

  /** 지금 떠나면 함정을 무사히 지날까? 머릿속으로 미리 걸어 본다. */
  #tryPass(run, t, steps, side) {
    const { maze, trap } = this, out = maze.ways(trap.cell).map((d) => maze.step(trap.cell, d)).find((j) => j !== maze.cellAt(run.x, run.z)) ?? this.from;
    const px = -Math.sin(this.#angle(trap)), pz = Math.cos(this.#angle(trap));
    const path = [{ x: trap.x + px * side, z: trap.z + pz * side }, { x: maze.x(out), z: maze.z(out) }], ghost = { ...run }, ghostSteps = new Map(steps);
    let k = 0;
    for (let q = 0; q < 2.4; q += 1 / 30) {
      if (k === 0 && Math.hypot(path[0].x - ghost.x, path[0].z - ghost.z) < 0.5) k = 1;
      const event = moveRunner(maze, ghost, aim(ghost, path[k], this.speed), t + q, 1 / 30, ghostSteps);
      if (event === 'spike' || event === 'hammer' || event === 'fall') return null;
      if (maze.cellAt(ghost.x, ghost.z) === out) return path;
    }
    return null;
  }
  #angle(trap) { return (trap.dir * Math.PI) / 2; }

  think(run, t, dt, steps) {
    const stop = { x: 0, z: 0, speed: 0, hop: false }, { maze } = this, here = maze.cellAt(run.x, run.z);
    if (run.stun > 0 || run.fall > 0) return stop;
    if (this.rest > 0) { this.rest -= dt; return stop; }
    this.stuck += dt;
    const goal = this.path[0];
    if (this.to < 0 || (here !== this.to && here !== this.from) || this.stuck > 9) { this.from = -1; this.#choose(here); }
    else if (here === this.to && goal && Math.hypot(goal.x - run.x, goal.z - run.z) < 0.55) { this.path.shift(); if (!this.path.length || here !== this.trap?.cell) this.#choose(here); }
    if (this.rest > 0) return stop;

    // 함정 앞에서는 지나갈 때를 본다. 덜렁대는 상대는 그냥 간다.
    if (this.trap && here === this.from && this.trap.kind !== 'ice' && !this.ready) {
      this.wait += dt; this.check -= dt;
      if (this.check > 0) return aim(run, { x: maze.x(here), z: maze.z(here) }, WALK * 0.4, 0.35);
      this.check = 0.09;
      const sides = this.trap.kind === 'hammer' ? [0.98, -0.98] : [0], blind = !this.careful && !(this.trap.kind === 'crumble' && crumbleState(steps.get(this.trap.id), t).stage === 'on');
      let plan = null;
      for (const s of sides) plan ??= this.#tryPass(run, t, steps, s);
      if (!plan && !blind && this.wait < 7) return aim(run, { x: maze.x(here), z: maze.z(here) }, WALK * 0.4, 0.35);
      if (plan) this.path = plan.slice(0, 1);
      this.ready = true;
    }
    if (here === this.to) {
      this.ready = false;
      if (this.daze > 0 && this.trap?.cell === here && Math.hypot(this.trap.x - run.x, this.trap.z - run.z) < 1.1) { this.daze -= dt; return stop; } // 함정 위에서 멍하니
    }
    return aim(run, this.path[0] ?? { x: maze.x(this.to), z: maze.z(this.to) }, this.speed);
  }
  /** 걸린 함정은 기억해서 다음번에는 조심한다 */
  felt(event) { if (event === 'spike' || event === 'hammer' || event === 'back') { this.sure = true; this.to = -1; this.ready = false; } }
}

function aim(run, p, speed, near = 0.05) {
  const dx = p.x - run.x, dz = p.z - run.z, d = Math.hypot(dx, dz);
  return d < near ? { x: 0, z: 0, speed: 0, hop: false } : { x: dx / d, z: dz / d, speed: Math.min(speed, d * CELL + 0.6), hop: false };
}
