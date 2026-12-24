import * as THREE from 'three';
import { clamp, damp, lerp, spring, smoothstep, wrapAngle } from '../util.js';
import { EMOTES } from '../emotes.js';
import { Maze, Match, moveRunner, packRunner, readRunner, levelId, WALK, RUN, EXIT_R, COUNTDOWN } from './maze-rules.js';
import { Bot } from './maze-bot.js';
import { MazeView, Avatar } from './maze-view.js';
import { MazeHud, record } from './maze-hud.js';

// 규칙(maze-rules.js), 화면(maze-view.js, maze-hud.js), 친구와의 통신을 잇는 곳.
// 내 캐릭터는 내 화면에서 바로 움직이고, 함정의 시각과 탈출 순서, 컴퓨터, 등수는 심판의 화면이 정한다.

const COLORS = ['#4f74ad', '#d9604c', '#c98a1c', '#4d9160'];
const SEND = 1 / 12, DELAY = 0.14; // 받은 위치는 이만큼 늦춰서 매끄럽게 잇는다 (초)
const TICK = 1 / 60, DANCE = EMOTES.findIndex((e) => e.id === 'dance');
const HINT = {
  spike: '가시에 콕! 판이 노랗게 바뀌면 곧 솟아올라요.',
  hammer: '뿅망치에 뿅! 도는 방향을 보고 옆으로 돌아가요.',
  fall: '비스킷 바닥이 꺼졌어요! 밟으면 멈추지 말고 건너가요.',
  wind: '바람개비가 빨라지면 바람이 불어요. 멎을 때 지나가요.',
  gate: '등이 초록색일 때 문이 열려요.',
  ice: '얼음길은 미끄러워요. 미리 방향을 바꿔요.',
};
const pose = (r) => ({ x: r.x, z: r.z, y: r.y, yaw: r.yaw, speed: r.speed, ground: r.ground, dizzy: r.stun > 0, falling: r.fall > 0 });

/** 다른 화면에서 온 위치들을 살짝 늦춰 잇는다 */
class Ghost {
  constructor(first) { this.buf = []; this.off = null; this.last = first; }
  push(s, t, now) {
    const d = now - t, end = this.buf.at(-1);
    if (this.off === null || Math.abs(d - this.off) > 2) { this.off = d; this.buf.length = 0; }
    else if (end && t <= end.t) return;
    this.off = Math.min(this.off + 0.0006, d);
    this.buf.push({ t, s });
    if (this.buf.length > 40) this.buf.shift();
  }
  at(now) {
    if (!this.buf.length) return this.last;
    const t = now - this.off - DELAY, b = this.buf;
    while (b.length > 1 && b[1].t <= t) b.shift();
    const p = b[0].s, q = (b[1] ?? b[0]).s;
    let k = b.length > 1 ? clamp((t - b[0].t) / Math.max(b[1].t - b[0].t, 1e-3), 0, 1) : 1;
    if (Math.hypot(p.x - q.x, p.z - q.z) > 4 || (p.falling && !q.falling)) k = k < 1 ? 0 : 1; // 순간 이동은 잇지 않는다
    const near = k > 0.5 ? q : p;
    return (this.last = { ...near, x: lerp(p.x, q.x, k), z: lerp(p.z, q.z, k), y: lerp(p.y, q.y, k), speed: lerp(p.speed, q.speed, k), yaw: p.yaw + wrapAngle(q.yaw - p.yaw) * k });
  }
}

class MazeGame {
  constructor(ctx) { this.ctx = ctx; this.group = new THREE.Group(); this.match = null; }

  start({ players, level, seed, referee }) {
    if (this.match) this.stop();
    const { ctx } = this, { state, hero } = ctx;
    this.origin = new THREE.Vector3(ctx.origin.x, ctx.origin.y, ctx.origin.z);
    this.players = players.slice(0, 4).map((p, i) => ({ ...p, color: COLORS[i] }));
    const maze = (this.maze = new Maze(Number(seed) || 0, levelId(level)));
    this.round = maze.seed % 65536; // 지난 판의 늦은 메시지를 거른다
    this.me = this.players.findIndex((p) => p.id === ctx.me);
    this.ref = Math.max(0, this.players.findIndex((p) => p.id === referee));
    if (this.players[this.ref]?.bot) this.ref = this.players.findIndex((p) => !p.bot);
    this.match = new Match(maze, this.players, { judge: this.ref === this.me, makeBot: (m, i) => new Bot(m, i) });
    this.friends = this.players.filter((p, i) => !p.bot && i !== this.me).length;

    this.group.position.copy(this.origin);
    if (!this.group.parent) ctx.scene.add(this.group);
    this.view = new MazeView(maze);
    this.group.add(this.view.group);
    this.hud = new MazeHud(maze, { onWatch: (d) => this.#nextWatch(d) });
    this.saved = { pos: state.pos.clone(), view: state.view.clone(), yaw: state.yaw, viewYaw: state.viewYaw, root: hero.root.position.clone(), rootYaw: hero.root.rotation.y };
    this.avatars = this.players.map((p, i) => new Avatar(this.group, { ...p, hero: i === this.me ? hero : null }));
    this.ghosts = this.match.list.map((p) => new Ghost(pose(p.r)));
    this.poses = this.match.list.map((p) => pose(p.r));

    const d = (1 + maze.zone(maze.starts[Math.max(this.me, 0)])) & 3;
    const yaw = Math.atan2(-[1, 0, -1, 0][d], -[0, 1, 0, -1][d]); // 네 사람 모두 자기 구역이 똑같은 모습으로 보인다
    this.cam = { yaw, toYaw: yaw, pitch: 0.95, toPitch: 0.95, dist: 11, want: 11, at: null, atV: new THREE.Vector3() };
    this.watch = this.me; this.limit = this.match.limit; this.escaped = false; this.steps = 0; this.sendT = 0; this.beep = -9; this.ending = null; this.told = {}; this.doneSeen = new Set(); this.buffer = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.last = performance.now();
    this.hud.say('반짝이는 별이 있는 한가운데가 출구예요. 함정을 피해 먼저 탈출하세요!', 6);
    // 창을 가려 화면이 멈춰도, 함께하는 친구를 위해 심판과 내 위치는 계속 이어 간다
    this.timer = setInterval(() => {
      const now = performance.now(), gap = (now - this.last) / 1000;
      if (this.friends && gap > 0.4) { this.last = now; this.#advance(Math.min(gap, 3), false); }
    }, 250);
  }

  // ── 진행 ───────────────────────────
  update(dt) {
    if (!this.match) return;
    this.last = performance.now();
    this.#advance(dt, true);
    if (this.match) this.#draw(dt);
  }

  #advance(dt, active) {
    const { match, maze, ctx, me } = this, { input, sound } = ctx, mine = match.list[me];
    const jump = active && input.hit('Space');
    this.buffer = jump ? 0.14 : this.buffer - dt;
    let want = { x: 0, z: 0, speed: 0, hop: false };
    if (active && mine && !this.escaped) {
      const a = input.axis(), fx = -Math.sin(this.cam.yaw), fz = -Math.cos(this.cam.yaw);
      want = { x: fx * a.y - fz * a.x, z: fz * a.y + fx * a.x, speed: input.run ? RUN : WALK, hop: this.buffer > 0 };
    }
    this.steps = Math.min(this.steps + dt, 3.2);
    while (this.steps >= TICK && !match.over) {
      this.steps -= TICK;
      match.tick(TICK);
      if (!mine || mine.gone || this.escaped || match.t < 0) continue;
      const event = moveRunner(maze, mine.r, want, match.t, TICK, match.steps);
      if (event) this.#felt(event);
      if (event === 'hop') { want.hop = false; this.buffer = 0; }
      if (Math.hypot(mine.r.x, mine.r.z) < EXIT_R) { this.escaped = true; this.escapedAt = match.t; }
      if (match.judge) match.place(me, mine.r);
    }
    if (match.over) this.steps = 0;
    // 출발 신호
    const left = Math.ceil(-match.t);
    if (match.t < 0 && left <= 3 && left !== this.beep) { this.beep = left; this.hud.shout(`${left}`); sound.tone?.(523, { dur: 0.16, vol: 0.08, type: 'triangle' }); }
    if (match.t >= 0 && this.beep !== 0) { this.beep = 0; if (match.t < 2) { this.hud.shout('출발!'); sound.tone?.(784, { dur: 0.4, vol: 0.09, type: 'triangle' }); } }

    if (match.limit < this.limit && !match.over) { this.limit = match.limit; this.hud.say(`이제 컴퓨터만 남아서 ${Math.round(match.limit - match.t)}초 뒤에 끝나요.`, 5); }
    this.#talk(dt);
    // 심판의 소식이 끊긴 채 시간이 다 지났으면 여기서 아는 만큼으로 마친다
    if (!match.judge && !this.ending && match.t > match.limit + 6) this.#conclude(match.rank());
    if (match.judge && match.over && !this.ending) {
      if (this.friends) ctx.send({ g: 'e', r: this.round, k: match.packRank() });
      this.#conclude(match.rank());
    }
    if (this.ending && !this.ending.sent && (this.ending.wait -= dt) <= 0) {
      this.ending.sent = true;
      ctx.finish(this.ending.rows.map((o) => {
        const { id, name, look, bot } = this.players[o.i];
        return { id, name, look, bot: !!bot, place: o.place, detail: o.time !== null ? `${record(o.time)} 만에 탈출` : o.gone ? '중간에 나갔어요' : `출구까지 ${o.left}칸 남음` };
      }));
    }
  }
  #conclude(rows) {
    this.ending = { rows, wait: 2, sent: false };
    this.match.over = true;
    for (const o of rows) if (o.time !== null) this.match.list[o.i].done = o.time;
    this.hud.shout('끝!', 2);
    this.ctx.sound.found?.();
  }

  /** 내 캐릭터에게 일어난 일 */
  #felt(event) {
    const { sound } = this.ctx, r = this.match.list[this.me].r, tell = (k) => { this.told[k] = (this.told[k] ?? 0) + 1; if (this.told[k] <= 2) this.hud.say(HINT[k]); };
    if (event === 'spike' || event === 'hammer') { sound.tone?.(640, { dur: 0.28, vol: 0.12, type: 'triangle', to: 190 }); sound.puff?.(700, 0.12, 0.2); this.view.puff(r.x, 0.6, r.z, 8, '#ffe08a', 2); tell(event); }
    if (event === 'fall') { sound.tone?.(560, { dur: 0.6, vol: 0.09, type: 'triangle', to: 130 }); tell('fall'); }
    if (event === 'back') { sound.jump?.(); this.view.puff(r.x, 0, r.z, 6); }
    if (event === 'crumble') sound.puff?.(900, 0.3, 0.12);
    if (event === 'hop') { sound.jump?.(); this.view.puff(r.x, 0, r.z, 3, '#fff3d8', 0.8); }
    if (event === 'land') sound.puff?.(260, 0.1, 0.12);
  }

  // ── 통신 ───────────────────────────
  #talk(dt) {
    if (!this.friends || (this.sendT -= dt) > 0) return;
    this.sendT = SEND;
    const { match, ctx, me } = this, mine = match.list[me], t = Math.round(match.t * 1000) / 1000;
    if (this.ending) return;
    if (mine && !mine.gone && mine.done === null) ctx.send({ g: 'p', r: this.round, t, s: packRunner(mine.r) });
    if (match.judge) ctx.send({ g: 's', r: this.round, ...match.pack() });
  }
  receive(fromId, d) {
    const { match } = this;
    if (!match || this.ending || !d || typeof d !== 'object' || d.r !== this.round) return;
    const i = this.players.findIndex((p) => p.id === fromId && !p.bot);
    if (i < 0 || i === this.me) return;
    const now = performance.now() / 1000;
    if (d.g === 'p') {
      const s = Number.isFinite(d.t) && Math.abs(d.t) < 1000 ? readRunner(d.s, this.maze) : null;
      if (s && match.place(i, s, d.t)) { Object.assign(match.list[i].r, { y: s.y, yaw: s.yaw, speed: s.speed, ground: s.ground }); this.ghosts[i].push(s, d.t, now); }
      return;
    }
    if (i !== this.ref || match.judge) return; // 아래는 심판만 보낼 수 있다
    if (d.g === 's') {
      const bots = match.take(d);
      if (!bots) return;
      const ahead = d.t - match.t; // 심판의 시계에 맞춘다. 가장 빨리 온 소식을 믿고, 늦은 소식에는 조금만 따라간다.
      match.t += Math.abs(ahead) > 0.6 || ahead > 0 ? ahead : ahead * 0.04;
      for (const b of bots) this.ghosts[b.i].push(b.s, d.t, now);
      if (match.list[this.me]?.done != null) this.escaped = true;
    } else if (d.g === 'e') {
      const rows = match.readRank(d.k);
      if (rows) this.#conclude(rows);
    }
  }
  left(id) {
    const i = this.players?.findIndex((p) => p.id === id && !p.bot) ?? -1;
    if (!this.match || i < 0 || i === this.me || this.match.list[i].gone) return;
    this.match.leave(i);
    this.friends--;
    if (this.ending) return;
    let note = `${this.players[i].name}, 먼저 나갔어요.`;
    if (i === this.ref) { // 남은 사람 가운데 맨 앞사람이 심판을 이어받는다. 모두 같은 순서를 보므로 따로 정할 필요가 없다.
      this.ref = this.match.list.findIndex((p) => !p.isBot && !p.gone);
      if (this.ref === this.me) this.match.judge = true;
      note += ' 놀이는 그대로 이어져요.';
    }
    this.hud.say(note);
  }

  // ── 그리기 ───────────────────────────
  #draw(dt) {
    const { match, maze, ctx, me, cam, hud, view } = this, { state, camera, sound, input } = ctx, now = performance.now() / 1000, calm = this.calm.matches;
    const doneAt = (i) => match.list[i].done ?? (i === me && this.escaped ? Math.max(0, Math.round(this.escapedAt * 10) / 10 || 0) : null);
    match.list.forEach((p, i) => {
      const done = doneAt(i) !== null, avatar = this.avatars[i];
      avatar.visible = !p.gone;
      if (done && !this.doneSeen.has(i)) {
        this.doneSeen.add(i);
        view.puff(0, 0.3, 0, 12, ['#ffd257', '#f7a6b2', '#a9dcc3'][i % 3], 2.6);
        sound.found?.();
        if (i === me) { hud.shout('탈출!', 1.6); hud.say('탈출했어요! 남은 사람들을 구경해요.', 4); } else hud.say(`${this.players[i].name}, 탈출!`);
      }
      let s;
      if (done) { // 별 둘레에 서서 기뻐한다
        const a = (i / 4) * 6.283 + 0.8, from = this.poses[i], x = damp(from.x, Math.sin(a) * 1.15, 6, dt), z = damp(from.z, Math.cos(a) * 1.15, 6, dt);
        s = { x, z, y: damp(from.y, 0.13, 10, dt), yaw: a, speed: 0, ground: true, dizzy: false, falling: false };
        if (!avatar.hero.em) avatar.hero.play(DANCE);
      } else s = i === me || (p.isBot && match.judge) ? pose(p.r) : this.ghosts[i].at(now);
      if (this.ending) s = { ...s, speed: 0 };
      this.poses[i] = s;
      const stepped = avatar.draw(dt, s, calm, camera, this.origin);
      if (stepped && i === me && !done) sound.footstep?.(false);
    });

    // 구경: 내가 탈출했으면 아직 헤매는 사람을 따라다닌다
    const running = match.list.filter((p, i) => i !== me && !p.gone && doneAt(i) === null).map((p) => p.i), watching = (me < 0 || this.escaped) && running.length > 0 && now > (this.watchFrom ??= now + 2.2);
    if (watching) {
      if (input.hit('KeyA') || input.hit('ArrowLeft')) this.#nextWatch(-1);
      if (input.hit('KeyD') || input.hit('ArrowRight') || input.hit('Space')) this.#nextWatch(1);
      if (!running.includes(this.watch)) this.watch = running[0];
    } else if (me >= 0) this.watch = me;
    if (!this.escaped && me >= 0) this.watchFrom = null;
    this.running = running;
    const target = this.poses[Math.max(this.watch, 0)];

    this.#camera(dt, target);
    view.update(match.t, dt, match.steps, target, (trap, stage, far) => {
      if (match.t < 0 || trap.kind === 'hammer') return;
      if (stage === 'warn') sound.tone?.(trap.kind === 'wind' ? 440 : 990, { dur: 0.08, vol: 0.035 * (1 - far / 9), type: 'triangle' });
      if (stage === 'on') sound.puff?.({ spike: 1500, gate: 300, wind: 700, crumble: 240 }[trap.kind], trap.kind === 'wind' ? 1.2 : 0.14, 0.1 * (1 - far / 9));
    });
    view.aim(camera.position, _v.set(target.x, Math.max(target.y, 0), target.z).add(this.origin));

    const here = maze.cellAt(target.x, target.z), trap = maze.trapAt.get(here);
    if (this.watch === me && me >= 0) {
      hud.look(here);
      if (trap && ['ice', 'wind', 'gate'].includes(trap.kind) && !this.told[trap.kind] && match.t > 0) { this.told[trap.kind] = 1; hud.say(HINT[trap.kind]); }
    }
    const rows = match.list.map((p, i) => ({ i, time: doneAt(i), gone: p.gone })).sort((a, b) => (a.time ?? 1e6 + a.i) - (b.time ?? 1e6 + b.i));
    rows.forEach((o, k) => { o.place = k && rows[k - 1].time === o.time ? rows[k - 1].place : k + 1; });
    hud.people(rows.map((o) => ({ name: o.i === me ? `${this.players[o.i].name} (나)` : this.players[o.i].name, color: this.players[o.i].color, me: o.i === me, done: o.time !== null, place: o.place, text: o.time !== null ? record(o.time) : o.gone ? '나갔어요' : '헤매는 중' })));
    hud.update(dt, {
      left: match.limit - Math.max(match.t, 0), cell: here, yaw: cam.yaw, watching: watching ? `${this.players[this.watch].name} 구경 중` : null,
      me: me >= 0 ? { ...this.poses[me], color: COLORS[me] } : null,
      others: watching ? running.map((i) => ({ x: this.poses[i].x, z: this.poses[i].z, color: this.players[i].color })) : [],
    });

    // 그림자와 하늘이 따라오도록 산책 쪽 상태에도 자리를 알려 둔다
    state.view.set(target.x, Math.max(target.y, 0), target.z).add(this.origin);
    state.pos.copy(state.view);
    if (me >= 0) Object.assign(state, { yaw: this.poses[me].yaw, viewYaw: this.poses[me].yaw, speed: this.poses[me].speed });
    state.vel.set(0, 0, 0);
    Object.assign(state, { grounded: true, swim: false, glide: false, sit: false, lift: 0, yawV: 0 });
  }
  #nextWatch(d) {
    const list = this.running ?? [];
    if (list.length) this.watch = list[(Math.max(list.indexOf(this.watch), 0) + d + list.length) % list.length];
  }

  /** 언제나 벽보다 높은 곳에서 내려다본다. 그래서 벽 속에 들어갈 일이 없고, 가리는 벽은 비쳐 보인다. */
  #camera(dt, target) {
    const { cam } = this, { input, camera } = this.ctx, l = input.look;
    cam.toYaw -= l.x * 0.0048;
    if (input.hit('KeyQ')) cam.toYaw = (Math.round(cam.toYaw / (Math.PI / 2)) + 1) * (Math.PI / 2);
    if (input.hit('KeyE')) cam.toYaw = (Math.round(cam.toYaw / (Math.PI / 2)) - 1) * (Math.PI / 2);
    cam.toPitch = clamp(cam.toPitch + l.y * 0.0038, 0.74, 1.3);
    cam.want = clamp(cam.want + l.zoom, 8, 14);
    spring(cam, 'yaw', cam.toYaw, input.dragging ? 30 : 12, dt);
    spring(cam, 'pitch', cam.toPitch, 30, dt);
    const intro = this.calm.matches ? 0 : 1 - smoothstep(-COUNTDOWN + 0.3, -0.6, this.match.t); // 시작할 때 높은 곳에서 내려온다
    spring(cam, 'dist', cam.want + intro * 16, 7, dt);
    const to = _v.set(target.x, Math.max(target.y, -0.4) * 0.5 + 1, target.z).add(this.origin);
    if (!cam.at) cam.at = to.clone();
    for (const k of ['x', 'y', 'z']) { const x = cam.at[k] - to[k], w = 9, q = (cam.atV[k] + w * x) * dt, e = Math.exp(-w * dt); cam.atV[k] = (cam.atV[k] - w * q) * e; cam.at[k] = to[k] + (x + q) * e; }
    const cp = Math.cos(cam.pitch);
    camera.position.set(cam.at.x + Math.sin(cam.yaw) * cp * cam.dist, cam.at.y + Math.sin(cam.pitch) * cam.dist, cam.at.z + Math.cos(cam.yaw) * cp * cam.dist);
    camera.position.y = Math.max(camera.position.y, this.origin.y + 4);
    camera.lookAt(cam.at);
    camera.fov = innerWidth < innerHeight ? 62 : 50;
    if (camera.view?.enabled) camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  stop() {
    clearInterval(this.timer);
    if (!this.match) return;
    this.match = null;
    const { state, hero } = this.ctx, s = this.saved;
    for (const a of this.avatars) a.dispose();
    this.view.dispose(); this.hud.dispose();
    this.group.removeFromParent();
    state.pos.copy(s.pos); state.view.copy(s.view); state.vel.set(0, 0, 0);
    Object.assign(state, { yaw: s.yaw, viewYaw: s.viewYaw, speed: 0 });
    hero.em = null; hero.root.visible = true;
    hero.root.position.copy(s.root); hero.root.rotation.y = s.rootYaw;
    this.players = this.avatars = this.view = this.hud = this.maze = this.ending = null;
  }
}
const _v = new THREE.Vector3();

export default { id: 'maze', name: '함정 미로 탈출', line: '함정을 피해 가운데 별까지 먼저 가요', maxPlayers: 4, create: (ctx) => new MazeGame(ctx) };
