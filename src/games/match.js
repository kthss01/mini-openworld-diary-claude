import * as THREE from 'three';
import { clamp, damp, wrapAngle, toon } from '../util.js';
import { Hero } from '../hero.js';
import { TEAMS, Track, fits, isInt, newBody, r2, textMap } from './kit.js';
import { Controls, MatchHud } from './hud.js';

// 한 경기의 뼈대. 한 사람(심판)의 화면이 공, 점수, 맞음을 계산해 보내고 나머지는 이어 그린다.
// 자기 캐릭터는 각자 움직이고 위치를 심판에게 보낸다. 그래서 내 움직임은 언제나 바로 반응한다.
export const READY = 0, PLAY = 1, BREAK = 2, END = 3;
const SEND = 40, DELAY = 100; // 보내는 간격, 늦춰 그리는 시간 (ms)
const AWAY = 2500, SILENT = 3; // 이만큼 소식이 없는 사람은 컴퓨터가 대신 움직인다 (ms) / 심판이 조용하면 이어받는다 (초)
const POSE = [[-24, 24], [-1, 9], [-24, 24], [-3.2, 3.2], [-1.6, 1.6], [0, 16], [0, 15], [-1, 1e6]];
const PLAYER = [...POSE, [0, 9], [0, 999]];
const HEAD = [[0, 1e6], [0, 1e12], [0, 3], [0, 60], [0, 600], [0, 999], [0, 999]];
const TIME = 120, REST = 1.8; // 경기 시간, 끝나고 등수를 알리기까지 (초)
const BOTS = ['마루', '도담', '솔이', '깨비'];
export const BIT = { grounded: 1, act: 2, out: 4, safe: 8 };

const bibGeo = new THREE.SphereGeometry(1, 26, 8, 0, Math.PI * 2, 1.12, 0.72), ringGeo = new THREE.RingGeometry(0.5, 0.64, 30).rotateX(-Math.PI / 2), arrowGeo = new THREE.ConeGeometry(0.17, 0.3, 4).rotateX(Math.PI);
const bibMat = TEAMS.map((t) => toon({ color: t.color, side: THREE.DoubleSide })), ringMat = TEAMS.map((t) => new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.85, depthWrite: false }));

export class Match {
  /**
   * ctx: 로비가 주는 것들(index.js 참고)에 makeGame이 화면과 조작을 더한 것, stage: 경기장 그림 { group, ground }
   * players: [{ id, name, look, bot, team }]. 자리(slot)의 n은 사람이면 id, 컴퓨터면 0이다.
   */
  constructor(ctx, stage, { players, level, referee }) {
    Object.assign(this, { ctx, stage, ground: stage.ground, level: isInt(level, 0, 2) ? level : Math.max(0, ['easy', 'normal', 'hard'].indexOf(level)), epoch: 0 });
    this.site = [ctx.origin.x, ctx.origin.z]; this.base = ctx.origin.y;
    this.phase = READY; this.phaseT = 3; this.clock = this.length = ctx.time ?? TIME; this.over = 0; this.score = [0, 0];
    this.group = new THREE.Group();
    stage.group.add(this.group);
    const now = performance.now();
    this.slots = players.map(({ id, name, look, bot, team }, i) => ({ i, id, n: bot ? 0 : id, team: team ?? i % 2, look, called: name, pts: 0, body: newBody(), life: 0, hp: 0, bits: 1, act: 0, track: new Track(3), want: null, heard: now, away: false, brain: {}, draw: null, kind: '' }));
    this.me = this.slots.find((s) => s.n === ctx.me);
    this.team = this.me.team;
    this.hostI = this.slots.find((s) => s.n === referee).i;
    this.host = this.hostI === this.me.i;
    this.off = null; this.quiet = 0; this.sent = 0; this.seen = now; this.out = []; this.time = 0;
    for (const s of this.slots) {
      s.name = this.#nameOf(s);
      s.ring = new THREE.Mesh(ringGeo, ringMat[s.team]);
      this.group.add(s.ring);
    }
    this.arrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: '#ffe08a' }));
    this.group.add(this.arrow);
  }
  #nameOf(s) { return s === this.me ? '나' : s.n || s.called ? s.called : BOTS.find((b) => !this.slots.some((o) => o !== s && (o.name === b || (!o.n && o.called === b)))) ?? BOTS[0]; }
  get others() { return this.slots.filter((s) => s.n && s !== this.me); }
  get solo() { return !this.slots.some((s) => s.n && s !== this.me); }
  mates(s) { return this.slots.filter((o) => o !== s && o.team === s.team); }
  foes(s) { return this.slots.filter((o) => o.team !== s.team); }

  // ── 심판 정하기 ───────────────────────────
  /** 지금 심판이 아닌 사람 중 다음 차례 */
  #next() { return this.slots.filter((s) => s.n && s.i !== this.hostI); }
  #elect() {
    const [c] = this.#next();
    if (!c || c === this.me) this.becomeHost(); else { this.hostI = c.i; this.quiet = 0; }
  }
  becomeHost() {
    if (this.host) return;
    this.host = true; this.hostI = this.me.i; this.epoch++; this.quiet = 0;
    const now = performance.now();
    for (const s of this.slots) { s.want = null; s.heard = now; s.brain = {}; s.track.clear(); if (s !== this.me && s.life < 0) s.life = 0; }
    this.out.length = 0; this.sent = 0;
    this.takeOver();
    if (!this.solo && this.phase !== END) this.ctx.ui.news('이제 내 화면이 심판이에요');
  }
  /** 화면이 가려지면 계산이 멈추므로 다른 사람에게 심판을 넘긴다 */
  hide() {
    if (!this.host) return;
    const [c] = this.#next().filter((s) => !s.away);
    if (!c) return;
    this.ctx.send(['h'], c.n);
    this.host = false; this.hostI = c.i; this.quiet = 0; this.off = null;
  }
  /** 나간 사람의 자리는 컴퓨터가 잇는다 */
  drop(s) {
    const name = s.name, wasHost = s.i === this.hostI;
    s.n = 0; s.called = null; s.away = false; s.brain = {}; s.name = this.#nameOf(s);
    if (this.phase !== END) this.ctx.ui.news(`${name} 대신 ${s.name}(컴퓨터)가 뛰어요`);
    if (wasHost) this.#elect();
  }

  // ── 받기 ───────────────────────────
  receive(id, d) {
    const s = this.slots.find((o) => o.n === id);
    if (!s || s === this.me || !Array.isArray(d)) return;
    if (d[0] === 's') this.#snapshot(s, d);
    else if (d[0] === 'h') { if (s.i === this.hostI) this.becomeHost(); }
    else if (this.host) {
      s.heard = performance.now();
      if (d[0] === 'p') { const v = d.slice(1); if (fits(v, POSE) && v[7] === s.life && this.phase !== READY) s.want = v; } else if (this.phase === PLAY) this.action(s, d);
    }
  }
  #snapshot(s, d) {
    const [, epoch, t, phase, phaseT, clock, a, b, players, world, events] = d;
    if (d.length !== 11 || !fits([epoch, t, phase, phaseT, clock, a, b], HEAD) || ![epoch, phase, a, b].every(Number.isInteger)) return;
    if (!Array.isArray(players) || players.length !== this.slots.length || !players.every((p) => fits(p, PLAYER)) || !Array.isArray(events) || events.length > 40) return;
    const w = this.readWorld(world);
    if (!w || epoch < this.epoch || (epoch === this.epoch && s.i !== this.hostI && (this.quiet < 1 && s.i > this.hostI))) return;
    if (epoch > this.epoch || s.i !== this.hostI) { // 새 심판
      this.epoch = epoch; this.hostI = s.i; this.host = false; this.off = null;
      for (const o of this.slots) o.track.clear();
      this.newHost?.();
    }
    if (this.host) return;
    this.quiet = 0;
    const now = performance.now(), gap = now - t;
    this.off = this.off === null || Math.abs(gap - this.off) > 1500 ? gap : Math.min(this.off + 0.2, gap);
    const was = this.phase;
    Object.assign(this, { phase, phaseT, clock });
    this.score = [a, b];
    players.forEach((p, i) => {
      const o = this.slots[i];
      if (o !== this.me) { o.track.push(t, p); o.bits = p[6]; o.life = p[7]; o.hp = p[8]; o.pts = p[9]; return; }
      o.hp = p[8]; o.pts = p[9]; o.bits = (o.bits & ~(BIT.out | BIT.safe)) | (p[6] & (BIT.out | BIT.safe));
      if (p[7] !== o.life) { o.life = p[7]; Object.assign(o.body, newBody(p[0], p[2], p[3])); this.placed?.(); } // 심판이 자리를 옮겨 주었다
    });
    this.world(t, w);
    for (const e of events) if (Array.isArray(e) && typeof e[0] === 'string' && e.every((v) => typeof v === 'string' ? v.length < 3 : Number.isFinite(v))) this.event(e);
    if (was !== phase) this.turned(phase);
  }
  /** 심판이 일어난 일을 알린다. 내 화면에도 바로 나타난다. */
  emit(...e) { if (this.out.length < 30) this.out.push(e); this.event(e); }
  /** 심판: 선수를 새 자리로 옮긴다 */
  put(s, x, z, yaw) { s.life++; s.want = null; Object.assign(s.body, newBody(x, z, yaw)); if (s === this.me) this.placed?.(); }
  turn(phase, t = 0) { this.phase = phase; this.phaseT = t; this.turned(phase); }
  /** 받은 번호가 실제 자리인지 */
  slot(i) { return isInt(i, 0, this.slots.length - 1) ? this.slots[i] : null; }

  // ── 매 프레임 ───────────────────────────
  update(dt, paused) {
    const now = performance.now();
    if (now - this.seen > 1500 && !this.host) { this.me.life = -1; this.quiet = 0; } // 한참 가려져 있었으면 심판이 아는 자리에서 다시 시작
    this.seen = now;
    this.time += paused && this.solo ? 0 : dt;
    const stop = paused && this.solo;
    if (!stop) {
      this.control(dt, paused);
      if (this.host) this.#referee(dt, now);
      else this.#follow(dt, now);
      this.#send(now);
    }
    this.#dress(stop ? 0 : dt, now);
    this.show(stop ? 0 : dt);
    if (this.phase === END && this.over < REST && (this.over += dt) >= REST) this.ctx.finish(this.ranking());
  }

  #referee(dt, now) {
    for (const s of this.others) {
      s.away = now - s.heard > AWAY;
      if (s.away || !s.want) continue;
      const [x, y, z, yaw, pitch, speed, bits] = s.want, b = s.body, d = Math.hypot(x - b.x, z - b.z), k = Math.min(1 - Math.exp(-28 * dt), (13 * dt) / Math.max(d, 0.01)); // 너무 빠르게 옮겨 가지는 못한다
      b.vx = damp(b.vx, ((x - b.x) * k) / dt, 14, dt); b.vz = damp(b.vz, ((z - b.z) * k) / dt, 14, dt);
      b.x += (x - b.x) * k; b.z += (z - b.z) * k; b.y = damp(b.y, y, 28, dt);
      this.ground.push(b);
      b.yaw += wrapAngle(yaw - b.yaw) * (1 - Math.exp(-28 * dt)); b.pitch = pitch; b.speed = speed; b.grounded = (bits & 1) !== 0; s.act = bits & BIT.act ? 1 : 0;
    }
    for (let left = dt; left > 1e-6;) {
      const h = Math.min(left, 1 / 60);
      left -= h;
      if (this.phase === PLAY) { this.clock = Math.max(0, this.clock - h); if (!this.clock) this.turn(END); }
      else if (this.phase !== END) { this.phaseT = Math.max(0, this.phaseT - h); if (!this.phaseT) this.next(); }
      this.sim(h);
    }
  }
  #follow(dt, now) {
    this.quiet += Math.min(dt, 0.1);
    const rank = this.#next().indexOf(this.me);
    if (this.quiet > SILENT + rank * 2) return this.becomeHost();
    if (this.phase === PLAY) this.clock = Math.max(0, this.clock - dt); else this.phaseT = Math.max(0, this.phaseT - dt);
    if (this.off === null) return;
    this.view = now - this.off - DELAY; // 지금 그리는 순간 (심판의 시계)
    for (const s of this.slots) {
      const v = s !== this.me && s.track.at(this.view);
      if (!v) continue;
      const b = s.body;
      b.vx = damp(b.vx, (v[0] - b.x) / Math.max(dt, 1e-3), 12, dt); b.vz = damp(b.vz, (v[2] - b.z) / Math.max(dt, 1e-3), 12, dt);
      b.x = v[0]; b.y = v[1]; b.z = v[2]; b.yaw += wrapAngle(v[3] - b.yaw); b.pitch = v[4]; b.speed = v[5]; b.grounded = (s.bits & 1) !== 0; s.act = s.bits & BIT.act ? 1 : 0;
    }
    this.replay(dt);
  }
  #pose(s) { const b = s.body; return [r2(b.x), r2(clamp(b.y, 0, 8)), r2(b.z), r2(wrapAngle(b.yaw)), r2(clamp(b.pitch, -1.5, 1.5)), r2(Math.min(b.speed, 15)), (b.grounded ? 1 : 0) | (s.act ? BIT.act : 0) | (s.bits & 12), s.life]; }
  #send(now) {
    if (this.solo) { this.out.length = 0; return; }
    if (now - this.sent < (this.phase === END && !this.out.length ? 500 : SEND) - 4) return;
    this.sent = now;
    if (this.host) {
      this.ctx.send(['s', this.epoch, Math.round(now), this.phase, r2(this.phaseT), r2(this.clock), ...this.score, this.slots.map((s) => [...this.#pose(s), s.hp, s.pts]), this.packWorld(), this.out.splice(0)]);
    } else this.ctx.send(['p', ...this.#pose(this.me)], this.slots[this.hostI].n);
  }
  /** 심판에게 내 행동을 알린다 */
  tell(...d) { this.ctx.send(d, this.slots[this.hostI].n); }
  /** 등수. 이긴 편이 공동 1등이고, 비기면 모두 1등이다. detail은 게임마다 다른 개인 기록. */
  ranking() {
    const S = this.score, best = Math.max(...S), draw = S[0] === S[1];
    return this.slots.map((s) => ({ id: s.id, name: s.n ? s.called : s.name, look: s.look, bot: !s.n, place: S[s.team] === best ? 1 : 2, detail: `${S[s.team]} : ${S[1 - s.team]} ${draw ? '비김' : S[s.team] === best ? '이김' : '짐'}, ${this.record(s)}` }))
      .sort((a, b) => a.place - b.place);
  }

  // ── 그리기 ───────────────────────────
  #actor(s) {
    const f = s !== this.me && s.n ? this.ctx.friend?.(s.n) : null, kind = s === this.me ? 'me' : f ? f.id : 'bot';
    if (s.kind === kind) return s.draw;
    this.#undress(s);
    s.kind = kind;
    if (kind === 'me') s.draw = { hero: this.ctx.hero, group: null };
    else if (f) s.draw = { hero: f.hero, group: f.group, f };
    else {
      const group = new THREE.Group(), hero = new Hero(s.look), tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: textMap(s.name, { w: 256, h: 64, bg: '#fffaf0', size: 42, round: 24, dot: TEAMS[s.team].color }), fog: false, transparent: true, depthWrite: false }));
      group.add(hero.root, tag);
      this.ctx.scene.add(group);
      s.draw = { hero, group, tag };
    }
    return s.draw;
  }
  #undress(s) {
    const d = s.draw;
    if (!d) return;
    s.bib?.removeFromParent();
    this.disarm?.(s, d.hero);
    if (s.kind === 'bot') { d.group.removeFromParent(); d.hero.dispose(); d.tag.material.map.dispose(); d.tag.material.dispose(); }
    s.draw = null; s.kind = '';
  }
  #dress(dt, now) {
    const [ox, oz] = this.site, { camera, calm, state } = this.ctx;
    for (const s of this.slots) {
      const d = this.#actor(s), b = s.body, h = d.hero, p = _p.set(ox + b.x, this.base + b.y, oz + b.z), out = (s.bits & BIT.out) !== 0;
      if (s.bib?.parent !== h.body) { s.bib?.removeFromParent(); s.bib = new THREE.Mesh(bibGeo, bibMat[s.team]); s.bib.scale.set(0.485, 0.5, 0.455); h.body.add(s.bib); this.arm?.(s, h); }
      s.turn = (s.turn ?? b.yaw) + wrapAngle(b.yaw - (s.turn ?? b.yaw));
      if (s === this.me) {
        state.pos.copy(p); state.view.copy(p); state.vel.set(b.vx, clamp(b.vy, -30, 16), b.vz);
        Object.assign(state, { yaw: s.turn, viewYaw: s.turn, speed: b.speed, grounded: b.grounded });
        h.root.position.copy(p); h.root.rotation.y = s.turn;
      } else {
        d.group.visible = true;
        d.group.position.copy(p);
        h.root.rotation.y = s.turn;
        const tag = d.tag ?? d.f.tag, far = camera.position.distanceTo(p), size = clamp(far * 0.085, 0.75, 3);
        tag.visible = this.tagged(s);
        tag.scale.set(size * 1.6, size * (d.tag ? 0.4 : 0.5), 1);
        tag.position.y = 2.15 + size * 0.2;
        d.f?.bubble.update(dt, tag.position.y + size * 0.22, far, calm.matches);
      }
      const air = b.grounded ? 0 : 1;
      if (s.air && !air) h.land(5);
      s.air = air;
      if (dt) h.update(dt, { speed: out ? 0 : b.speed, vy: air ? b.vy || -1 : 0, yaw: s.turn, grounded: b.grounded, sit: out, calm: calm.matches });
      s.ring.position.set(b.x, this.ground.floorAt(b.x, b.z, b.y) + 0.03, b.z);
      this.pose(s, h, dt);
    }
    this.arrow.position.set(this.me.body.x, this.me.body.y + 2.35 + Math.sin(this.time * 4) * 0.07, this.me.body.z);
    this.arrow.rotation.y = this.time * 2;
  }
  dispose() {
    for (const s of this.slots) this.#undress(s);
    this.group.removeFromParent();
    this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
  }
  // 게임마다 채우는 것: control, sim, next, turned, action, event, packWorld, readWorld, world, replay, show, takeOver, record
  tagged() { return true; }
  pose() {}
  replay() {}
  takeOver() {}
}
const _p = new THREE.Vector3();

/** 경기를 로비의 공통 규격으로 감싼다. Kind: Match를 이은 것, stage(): 경기장(한 번만 만든다) */
export function makeGame(Kind, name, stage, ctx) {
  const group = new THREE.Group(), coarse = matchMedia('(pointer: coarse)').matches;
  let m = null, hud = null, pad = null;
  const hide = () => { if (document.hidden) m?.hide(); };
  const stop = () => {
    if (!m) return;
    m.dispose(); pad.dispose(); hud.dispose();
    m = hud = pad = null;
    stage().group.removeFromParent(); group.removeFromParent();
    document.removeEventListener('visibilitychange', hide);
    document.body.classList.remove(`in-${name}`);
  };
  return {
    group, stop,
    start({ players, level, referee }) {
      stop();
      const team = players.find((p) => p.id === ctx.me).team ?? players.findIndex((p) => p.id === ctx.me) % 2;
      group.position.copy(ctx.origin);
      group.add(stage().group);
      if (!group.parent) ctx.scene.add(group);
      document.body.classList.add(`in-${name}`);
      document.addEventListener('visibilitychange', hide);
      hud = new MatchHud(name, [TEAMS[team].color, TEAMS[1 - team].color], coarse);
      pad = new Controls(hud, { mouse: name === 'fps', onFree: () => { if (ctx.pause) ctx.pause(); else hud.click.hidden = false; } });
      m = new Kind({ ...ctx, coarse, ui: hud, press: pad.press, aim: pad.aim, onEnd: () => pad.end(), calm: matchMedia('(prefers-reduced-motion: reduce)') }, stage(), { players, level, referee });
    },
    update(dt) {
      if (!m) return;
      const I = ctx.input;
      if (pad.mouse && pad.drag) { pad.aim.x += I.look.x; pad.aim.y += I.look.y; }
      m.update(dt, !hud.click.hidden || !!document.querySelector('dialog[open]'));
    },
    receive(id, d) { m?.receive(id, d); },
    left(id) { const s = m?.slots.find((o) => o.n === id); if (s && s !== m.me) m.drop(s); },
    resume() { pad?.resume(); }, // 멈춤 창을 닫았을 때 (있으면 로비가 부른다)
    get debug() { return m; },
  };
}
