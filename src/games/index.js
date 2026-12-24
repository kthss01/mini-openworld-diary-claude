import * as THREE from 'three';
import { clamp, damp } from '../util.js';
import { LOOKS } from '../looks.js';
import { BASE, SITES, TEAMS, isInt, newBody, walk } from './kit.js';
import { buildHouse, buildLobby } from './house.js';
import { el } from './hud.js';
import { GamesUI, LEVELS, MODES } from './ui.js';

// ── 게임 목록 ───────────────────────────
// 한 줄을 더하면 로비에 문이 생긴다: [id, 문에 적을 이름, 불러오기]. 파일은 게임을 골랐을 때만 불러온다.
const LIST = [
  ['soccer', '구름 축구', () => import('./soccer.js')],
  ['fps', '물감 퐁퐁', () => import('./paint.js')],
  ['stones', '굴러오는 돌 피하기', () => import('./stones.js')],
  ['maze', '함정 미로 탈출', () => import('./maze.js')],
];
// 게임 파일의 규격: export default { id, name, line, maxPlayers, create(ctx) }
//   create(ctx) → { group, start({ players, level, seed, referee }), update(dt), receive(fromId, data), left(id), stop() }
//   players: [{ id, name, look, bot, team }], level: 0 | 1 | 2, seed: 모두 같은 난수 번호, referee: 심판의 id
//   ctx: { scene, camera, input, sound, state, hero, origin, me, send(data, toId = null), finish(ranking) }
//   ranking: [{ id, name, look, bot, place, detail }]
// 없어도 되는 것: teams(둘씩 편을 가르는 게임), hour(하늘의 시각), keys·touch(조작 안내 [[키, 설명]]), create가 돌려주는 resume()(멈춤이 끝났을 때)
//   ctx.friend(id)(친구의 캐릭터), ctx.above(내 말풍선), ctx.pause()(멈춤 창 열기)

const IDS = LIST.map((g) => g[0]), MAX = 4, SIDE = 2, LOOK_IDS = Object.keys(LOOKS), BOTS = ['마루', '도담', '솔이', '깨비'];
const $ = (id) => document.getElementById(id);
const NUM = 2 ** 31, random = () => crypto.getRandomValues(new Uint32Array(1))[0] % NUM;
const nameOf = (id) => LIST[IDS.indexOf(id)][1];
const loaded = new Map();
async function load(id) {
  if (!loaded.has(id)) loaded.set(id, (await LIST[IDS.indexOf(id)][2]()).default);
  return loaded.get(id);
}

// 게임 방: 건물 드나들기, 로비, 친구 모으기, 한 판의 시작과 등수. 친구에게 받는 로비 메시지는 여기서, 게임 메시지는 게임이 검사한다.
export class Games {
  /** env: main.js가 빌려주는 것들. party()는 지금 함께 걷기 연결(없으면 null), rank()는 내 번호 */
  constructor(env) {
    Object.assign(this, env);
    this.ui = new GamesUI(this.coarse);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.houses = []; this.gates = []; this.door = null; this.action = null;
    this.lobby = null; this.play = null; this.next = null; this.trip = null; this.hidden = [];
    this.body = newBody(); this.view = { yaw: 0, pitch: 0.2, dist: 5.6 };
    this.room = null; // 친구를 모으는 중인 게임 { sid, game, level, mode, hostN, roster: [사람 번호, 편][] }
    this.invites = new Map(); this.told = new Set();
    this.pick = { mode: 'cpu', level: 1 };
    this.state.room = null;
    this.ui.invite.addEventListener('click', () => { const i = this.#open(); if (i) this.join(i.sid); });
    this.ui.pause.addEventListener('click', () => { this.ui.pause.blur(); this.pause(); });
    setInterval(() => this.#beat(), 1000); // 화면이 가려져도 이어지도록 그리기와 따로 알린다
    addEventListener('pagehide', () => this.#bye());
  }
  /** 내 id. 사람의 id는 함께 걷기에서 인사할 때 주고받은 번호를 글자로 쓴다. */
  get me() { return String(this.rank()); }

  // ── 건물 ───────────────────────────
  /** 게임 방 건물을 세운다. 배경을 바꾸면 clearHouses()로 치우고 다시 세우면 된다. */
  addHouse({ x, z, yaw = 0, name = '', ground, colliders = null, parent = this.scene }) {
    const h = buildHouse({ x, z, yaw, ground, colliders });
    h.x = x; h.z = z; h.name = name;
    parent.add(h.group);
    this.houses.push(h);
    return h;
  }
  /** 한 가지 게임으로 바로 이어지는 바깥의 자리(축구장, 시장 입구). 끝나면 로비로 가고, 나오면 이 앞에 선다. */
  addGate({ game, x, y, z, yaw = 0, r = 2.4 }) { if (IDS.includes(game)) this.gates.push({ game, name: nameOf(game), r, door: { x, y, z, yaw } }); }
  clearHouses() { for (const h of this.houses.splice(0)) h.group.removeFromParent(); }

  get inside() { return this.state.room === 'games' || !!this.play; }
  /** 저장할 위치: 안에 있으면 문 앞 */
  savePos() { const d = this.inside && this.door; return d ? [d.x, d.y, d.z] : this.state.pos.toArray(); }

  #blink(fn) { if (!this.trip) this.trip = { t: 0, fn }; }
  /** game: 들어가자마자 시작 창을 열 게임, before(): 화면이 가려진 뒤 먼저 할 일 */
  enter(door, game = null, before = null) {
    this.sound.puff(520, 0.22, 0.14); this.sound.tone(392, { dur: 0.3, vol: 0.07, type: 'triangle', to: 587 });
    this.#blink(() => { before?.(); this.#toLobby(door); if (game) setTimeout(() => { if (this.state.room === 'games' && !this.play && !this.room && !this.ui.busy) this.setup(game); }, 420); });
  }
  #toLobby(door = this.door ?? this.houses[0]?.door) {
    this.door = door;
    if (!this.lobby) {
      this.lobby = buildLobby(LIST.map(([id, name]) => ({ id, name })));
      this.lobby.group.position.set(SITES.games[0], BASE, SITES.games[1]);
      this.root.add(this.lobby.group);
    }
    if (!this.hidden.length) this.#hideWorld();
    this.onEnter?.();
    document.body.classList.add('in-games');
    document.body.classList.remove('in-match');
    this.ui.pause.hidden = true;
    this.state.room = 'games';
    this.lobby.group.visible = this.hero.root.visible = this.above.visible = true;
    this.body = newBody((Math.random() - 0.5) * 5, 1 + Math.random() * 2, Math.PI); this.turnYaw = Math.PI; // 친구와 한자리에 겹쳐 서지 않게
    Object.assign(this.view, { yaw: 0, pitch: 0.2, dist: 5.6, at: null, near: null });
    Object.assign(this.state, { sit: false, glide: false, swim: false, observing: 0 });
    this.#mirror();
  }
  exit() {
    this.sound.puff(420, 0.22, 0.14); this.sound.tone(587, { dur: 0.3, vol: 0.07, type: 'triangle', to: 392 });
    this.#blink(() => this.leave());
  }
  /** 바로 밖으로. 문 앞에 선다. */
  leave() {
    if (!this.inside) return;
    this.#bye();
    this.#closeRoom();
    this.ui.shut();
    this.state.room = null;
    this.lobby.group.visible = false;
    this.ui.pause.hidden = true;
    for (const o of this.hidden.splice(0)) o.visible = true;
    document.body.classList.remove('in-games', 'in-match');
    const s = this.state, c = this.cam, d = this.door;
    this.hero.root.visible = this.above.visible = true;
    s.pos.set(d.x, d.y, d.z); s.pos.yV = 0; s.vel.set(0, 0, 0); s.view.copy(s.pos);
    Object.assign(s, { yaw: d.yaw, viewYaw: d.yaw, yawV: 0, lift: 0, speed: 0, grounded: true, swim: false, glide: false, sit: false });
    Object.assign(c, { yaw: d.yaw + 0.7, toYaw: d.yaw + 0.7, yawV: 0, pitch: 0.24, toPitch: 0.24, pitchV: 0, idle: 0, room: 1 });
    c.at.set(d.x, d.y + 1.25, d.z); c.atV.set(0, 0, 0);
    this.action = null;
    $('prompt').classList.remove('on');
  }
  /** 친구 곁으로 갈 때: 게임 방에 있는 친구면 로비로 들어가고 true, 아니면 (안에 있었다면 나온 뒤) false */
  visit(s) {
    const here = s.y > 100 && Object.values(SITES).some(([x, z]) => Math.hypot(s.x - x, s.z - z) < 60);
    if (here) { if (!this.play) this.#blink(() => this.#toLobby()); return true; }
    this.leave();
    return false;
  }
  /** 안에 있는 동안 바깥은 그리지 않는다. 빛은 개수가 바뀌면 모든 재질을 다시 준비하므로 남겨 둔다. */
  #hideWorld() {
    const { sky } = this, keep = new Set([this.hero.root, this.walkers.group, this.above, this.root, sky.dome]);
    const hide = (o) => {
      if (keep.has(o) || !o.visible || o.isLight || o === sky.light.target) return;
      if (o.children.some((c) => c.isLight)) { o.children.forEach(hide); return; }
      o.visible = false; this.hidden.push(o);
    };
    this.scene.children.forEach(hide);
  }

  // ── 매 프레임 ───────────────────────────
  /** 안에 있으면 이동, 카메라, 화면 글까지 맡고 true를 돌려준다. */
  update(dt, time, paused) {
    this.#veil(dt);
    this.#drawInvite();
    if (!this.inside) {
      for (const h of this.houses) h.update(time);
      const p = this.state.pos, h = !this.trip && this.state.grounded && this.houses.find((o) => Math.hypot(o.door.x - p.x, o.door.z - p.z) < 1.6 && Math.abs(o.door.y - p.y) < 1.5);
      this.action = h ? { label: '게임 방 들어가기', run: () => this.enter(h.door) } : null;
      const g = !h && !this.trip && this.state.grounded && !this.state.ride && this.gates.find((o) => Math.hypot(o.door.x - p.x, o.door.z - p.z) < o.r && Math.abs(o.door.y - p.y) < 1.5);
      if (g) this.action = { label: `${nameOf(g.game)} 하러 가기`, run: () => this.enter(g.door, g.game) };
      return false;
    }
    if (this.play) this.#play(dt, paused); else this.#stroll(dt, paused);
    this.sky.update(this.play?.mod.hour ?? 11, dt, time, this.state.view, this.camera.position);
    this.above.position.copy(this.state.view);
    this.sound.update(0, this.state.speed);
    this.camera.updateProjectionMatrix();
    return true;
  }
  #veil(dt) {
    const T = this.trip;
    if (!T) return;
    T.t += Math.min(dt, 0.05);
    if (T.fn && T.t > 0.22) { const { fn } = T; T.fn = null; fn(); }
    this.ui.veil.style.opacity = T.fn ? T.t / 0.22 : clamp(1 - (T.t - 0.3) / 0.3, 0, 1);
    if (T.t > 0.6) { if (this.trip === T) this.trip = null; this.ui.veil.style.opacity = 0; }
  }
  #mirror() {
    const s = this.state, b = this.body, [ox, oz] = SITES.games;
    s.pos.set(ox + b.x, BASE + b.y, oz + b.z); s.view.copy(s.pos); s.vel.set(b.vx, clamp(b.vy, -30, 16), b.vz);
    this.turnYaw += Math.atan2(Math.sin(b.yaw - this.turnYaw), Math.cos(b.yaw - this.turnYaw));
    Object.assign(s, { yaw: this.turnYaw, viewYaw: this.turnYaw, speed: b.speed, grounded: b.grounded });
  }
  #stroll(dt, paused) {
    const { input: I, view: v, body: b, lobby: L, hero, camera } = this, still = paused || this.ui.busy || !!this.next || !!this.trip?.fn;
    v.yaw -= I.look.x * 0.0048; v.pitch = clamp(v.pitch + I.look.y * 0.0038, 0.05, 1.2); v.dist = clamp(v.dist + I.look.zoom, 3, 9);
    const ax = still ? { x: 0, y: 0 } : I.axis(), sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
    walk(b, dt, { x: -sy * ax.y + cy * ax.x, z: -cy * ax.y - sy * ax.x, top: I.run ? 7.4 : 4.6, jump: !still && I.hit('Space') }, L.ground);
    if (b.hop) { b.hop = false; this.sound.jump(); }
    if (b.fell > 4) { hero.land(b.fell); this.sound.land(); }
    this.#mirror();
    const s = this.state;
    hero.root.position.copy(s.view); hero.root.rotation.y = s.viewYaw;
    if (hero.update(dt, { speed: b.speed, vy: b.vy, yaw: s.viewYaw, grounded: b.grounded, calm: this.calm.matches })) this.sound.footstep(false);
    this.walkers.update(dt, camera, this.calm.matches, s.pos.y);
    for (const f of this.walkers.list.values()) if (f.group.position.distanceTo(s.view) > 30) f.group.visible = false; // 경기 중인 친구

    // 카메라는 벽 안쪽에 머물고, 가까워진 만큼 위로 올라간다
    const [ox, oz] = SITES.games, at = (v.at ??= new THREE.Vector3(b.x, b.y + 1.2, b.z)), cp = Math.cos(v.pitch);
    at.set(damp(at.x, b.x, 12, dt), damp(at.y, b.y + 1.2, 9, dt), damp(at.z, b.z, 12, dt));
    const far = v.dist * cp, room = Math.min(far, ((sy > 0 ? L.hx - 0.4 - at.x : L.hx - 0.4 + at.x) / Math.max(Math.abs(sy), 1e-3)), ((cy > 0 ? L.hz - 0.4 - at.z : L.hz - 0.4 + at.z) / Math.max(Math.abs(cy), 1e-3)));
    v.near = damp(v.near ?? room, room, room < (v.near ?? room) ? 16 : 4, dt);
    const d = Math.max(0.6, Math.min(v.near, room));
    camera.position.set(ox + at.x + sy * d, BASE + at.y + Math.sin(v.pitch) * v.dist + (far - d) * 0.45, oz + at.z + cy * d);
    camera.lookAt(ox + at.x - sy * 1.2, BASE + at.y + 0.3, oz + at.z - cy * 1.2);
    camera.fov = innerWidth < innerHeight ? 64 : 52;

    // 할 수 있는 일
    let act = null;
    if (!still) {
      if (Math.hypot(b.x - L.door.x, b.z - L.door.z) < 1.5) act = { label: '밖으로 나가기', run: () => this.exit() };
      for (const id of IDS) if (Math.hypot(b.x - L.gates[id].x, b.z - L.gates[id].z) < 1.9) {
        const i = this.#open(id);
        act = i ? { label: `${this.#name(i.hostN)}의 ${nameOf(id)} 함께 하기`, run: () => this.join(i.sid) } : { label: `${nameOf(id)} 하기`, run: () => this.setup(id) };
      }
    }
    this.action = act;
    if (act && I.hit('KeyE')) act.run();
    $('prompt').classList.toggle('on', !!act);
    if (act) $('prompt-name').textContent = act.label;
    $('place').textContent = '게임 방'; $('clock').textContent = this.walkers.here.length ? `${this.walkers.here.length + 1}명이 있어요` : '문 앞에서 골라요';
  }
  #play(dt, paused) {
    const P = this.play, I = this.input;
    this.sweep();
    for (const f of this.walkers.list.values()) f.group.visible = false; // 게임이 스스로 그리거나 다시 켠다
    if (!P.ranking && I.hit('Escape')) this.pause();
    const stop = paused || this.ui.busy;
    if (stop) { I.reset(); I.look.x = I.look.y = I.look.zoom = 0; }
    if (!stop || P.ranking || this.#humans(P).length > 1) P.live.update(dt); // 혼자 할 때만 멈춘다
    if (this.play === P && P.ranking && P.shown !== this.#leader(P)) this.#result(P);
  }

  // ── 창 ───────────────────────────
  /** 게임을 불러온다. 못 불러오면 알리고 null */
  async #load(id) {
    try { return await load(id); } catch (e) {
      console.error(e);
      this.toast('게임을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 해 보세요.');
      return null;
    }
  }
  async setup(id) {
    this.sound.page();
    const mod = await this.#load(id), { ui, pick } = this;
    if (!mod || this.state.room !== 'games' || this.next) return;
    ui.open(mod.name, [
      el('p', { text: mod.line }),
      ui.choice('누구와 할까요?', 'g-mode', MODES, pick.mode, (v) => { pick.mode = v; }),
      ui.choice('컴퓨터 실력', 'g-level', LEVELS.map((t, i) => [i, t]), pick.level, (v) => { pick.level = v; }),
      ui.help(mod),
      ui.go(['시작하기', () => (pick.mode === 'cpu' ? this.#launch({ sid: random(), game: id, level: pick.level, mode: 'cpu', roster: [[this.rank(), 0]] }) : this.#gather(id)), true]),
    ]);
  }
  #gather(game) {
    if (!this.party()) {
      this.ui.open('먼저 친구를 불러 주세요', [
        el('p', { text: '「친구」 창에서 함께 걷기를 시작하고 링크를 보내면, 온 친구와 여기서 겨룰 수 있어요.' }),
        this.ui.go(['친구 창 열기', () => { this.ui.shut(); this.openFriends(); }, true], ['뒤로', () => this.setup(game)]),
      ]);
      return;
    }
    const n = this.rank();
    this.room = { sid: random(), game, level: this.pick.level, mode: this.pick.mode, hostN: n, roster: [[n, 0]] };
    this.#post();
    this.#drawRoom();
  }
  #drawRoom() {
    const r = this.room, mod = loaded.get(r.game), mine = r.hostN === this.rank(), alone = r.roster.length < 2, max = mod.maxPlayers;
    const spare = (n) => Array.from({ length: Math.max(0, n) }, () => el('li', { class: 'cpu', text: alone && r.mode === 'friends' ? '친구를 기다려요' : '컴퓨터' }));
    const team = (t) => {
      const list = r.roster.filter((m) => m[1] === t), size = r.mode === 'mix' ? SIDE : Math.max(1, ...[0, 1].map((k) => r.roster.filter((m) => m[1] === k).length));
      return el('section', { class: 'g-team', style: `--c:${TEAMS[t].color};--d:${TEAMS[t].dark}` }, el('h3', { text: `${TEAMS[t].name}색 편` }), el('ul', {}, ...list.map(([n]) => el('li', { text: this.#name(n) })), ...spare(size - list.length)));
    };
    const go = this.ui.go(mine ? ['시작하기', () => this.#startRoom(), true] : null, mod.teams ? ['편 바꾸기', () => this.#swap()] : null);
    if (mine) go.firstChild.disabled = alone;
    this.ui.open(mod.name, [
      el('p', { text: mine ? (alone ? '게임 방에 온 친구에게 초대가 보여요. 친구가 들어오면 시작할 수 있어요.' : mod.teams ? '편을 정하고 시작하세요.' : '모두 모이면 시작하세요.') : `${this.#name(r.hostN)}의 시작을 기다리고 있어요.` }),
      mod.teams ? el('div', { class: 'g-teams' }, team(0), team(1)) : el('ul', { class: 'g-solo' }, ...r.roster.map(([n]) => el('li', { text: this.#name(n) })), ...spare((r.mode === 'mix' ? max : 2) - r.roster.length)),
      this.ui.help(mod), go,
    ], { closeText: mine ? '그만 모으기' : '나가기', closed: () => this.#closeRoom() });
  }
  pause() {
    const P = this.play;
    if (!P || P.ranking || this.ui.busy) return;
    if (document.pointerLockElement) document.exitPointerLock();
    this.input.reset();
    this.ui.open(this.#humans(P).length < 2 ? '잠깐 멈췄어요' : '놀이는 계속되고 있어요', [
      this.ui.help(P.mod),
      this.ui.go(['계속하기', () => { this.ui.shut(); P.live.resume?.(); }, true], ['로비로 나가기', () => this.quit()]),
    ], { closed: () => P.live.resume?.() });
  }
  /** 모든 게임이 함께 쓰는 등수 화면 */
  #result(P) {
    const lead = (P.shown = this.#leader(P)), mine = P.ranking.find((r) => r.id === this.me), all = P.ranking.every((r) => r.place === 1) && P.ranking.length > 1;
    if (document.pointerLockElement) document.exitPointerLock();
    const prize = mine && !P.paid ? [5000, 3000, 2000][mine.place - 1] ?? 1000 : 0;
    if (prize) { P.paid = prize; this.onPrize?.(prize); }
    this.ui.open(all ? '모두 1등!' : mine ? (mine.place === 1 ? '1등이에요!' : `${mine.place}등이에요`) : '놀이가 끝났어요', [
      this.ui.ranks(P.ranking, this.me, this.portraits),
      P.paid ? el('p', { text: `상금 ${P.paid.toLocaleString('ko-KR')}원을 받았어요.` }) : null,
      lead === this.me ? null : el('p', { text: `${this.#name(Number(lead))}의 화면에서 「다시 하기」를 누르면 이어서 해요.` }),
      this.ui.go(lead === this.me ? ['다시 하기', () => this.#again(P), true] : null, ['로비로', () => this.quit()]),
    ], { closeText: null, closed: () => this.quit() });
  }

  // ── 한 판 ───────────────────────────
  /** 아직 남아 있는 사람들. 맨 앞사람이 「다시 하기」를 누른다. */
  #humans(P) { return P.players.filter((p) => !p.bot && !P.gone.has(p.id)); }
  #leader(P) { return this.#humans(P)[0].id; }
  /** 연결이 끊긴 참여자를 게임에 알린다 */
  sweep() { for (const P of [this.play, this.next]) if (P) for (const p of this.#humans(P)) if (p.id !== this.me && !this.peer(p.id)) this.#gone(P, p.id); }
  #gone(P, id) { if (P.gone.has(id)) return; P.gone.add(id); P.live?.left(id); }

  /** 사람들 [번호, 편]을 참여자로 만들고 빈자리를 컴퓨터로 채운다 */
  #players(roster, mode, mod) {
    const out = roster.map(([n, team]) => this.#human(n, team)), count = (t) => out.filter((p) => p.team === t).length;
    const bot = (team) => { // 아직 아무도 안 고른 모습부터
      const i = out.filter((p) => p.bot).length, left = LOOK_IDS.filter((l) => !out.some((p) => p.look === l)), looks = left.length ? left : LOOK_IDS;
      out.push({ id: `bot${i}`, name: BOTS[i], look: looks[random() % looks.length], bot: true, team });
    };
    if (mod.teams) { const size = mode === 'friends' ? Math.max(1, count(0), count(1)) : SIDE; for (const t of [0, 1]) while (count(t) < size) bot(t); } else if (mode !== 'friends') while (out.length < mod.maxPlayers) bot(0);
    return out;
  }
  #human(n, team) {
    const f = n === this.rank() ? null : this.peer(String(n));
    return { id: String(n), name: f ? f.name : n === this.rank() ? this.hero.look.name : '친구', look: f ? f.hero.id : n === this.rank() ? this.hero.id : LOOK_IDS[0], bot: false, team };
  }
  /** 심판: 참여자를 정해 모두에게 알리고 시작한다 */
  #launch({ sid, game, level, mode, roster }) {
    const info = { sid, run: random(), game, level, mode, seed: random(), referee: this.me, players: this.#players(roster, mode, loaded.get(game)) };
    this.#tell(info, ['g', sid, info.run, game, level, info.seed, mode, info.players.map((p) => [p.bot ? 0 : Number(p.id), p.team, LOOK_IDS.indexOf(p.look)])]);
    if (roster.length > 1) this.send(['x', sid]);
    this.#begin(info);
  }
  #startRoom() {
    const r = this.room;
    r.roster = r.roster.filter(([n]) => n === this.rank() || this.peer(String(n)));
    if (r.roster.length < 2) return this.#drawRoom();
    this.#launch(r);
  }
  #again(P) {
    const roster = this.#humans(P).map((p) => [Number(p.id), p.team]);
    this.#launch({ ...P, roster, mode: roster.length < 2 ? 'cpu' : P.mode });
  }
  async #begin(info) {
    this.ui.shut();
    this.room = null;
    this.next = info; info.gone = new Set();
    this.sound.tone(523, { dur: 0.35, vol: 0.08, type: 'triangle', to: 784 });
    const mod = await this.#load(info.game);
    if (this.next !== info) return;
    if (!mod || !this.inside || info.players.length > mod.maxPlayers || (mod.teams && [0, 1].some((t) => { const c = info.players.filter((p) => p.team === t).length; return c < 1 || c > SIDE; }))) { this.next = null; this.send(['b', info.run]); if (this.play) this.quit(); return; }
    this.trip = null;
    this.#blink(() => {
      if (this.next !== info) return;
      this.next = null;
      this.#stop();
      this.lobby.group.visible = false;
      this.ui.pause.hidden = false;
      this.state.room = `games:${info.game}`;
      document.body.classList.add('in-match');
      $('prompt').classList.remove('on');
      this.action = null;
      this.input.reset();
      const origin = new THREE.Vector3(SITES.arena[0], BASE, SITES.arena[1]), P = (this.play = Object.assign(info, { mod, ranking: null, shown: null }));
      this.state.pos.copy(origin); this.state.view.copy(origin); // 로비에 남은 친구에게 내가 서 있는 것처럼 보이지 않게
      P.live = mod.create({
        scene: this.scene, camera: this.camera, input: this.input, sound: this.sound, state: this.state, hero: this.hero,
        origin, me: this.me, time: this.debugTime,
        send: (data, to = null) => { if (this.play === P) this.#tell(P, ['m', P.run, data], to); },
        finish: (ranking) => { if (this.play === P && !P.ranking) P.ranking = ranking; },
        friend: (id) => this.peer(id), above: this.above, pause: () => this.pause(),
      });
      try { P.live.start({ players: P.players.map((p) => ({ ...p })), level: P.level, seed: P.seed, referee: P.referee }); } catch (e) {
        console.error(e);
        this.#bye(); this.#toLobby();
        this.toast('게임을 시작하지 못했어요', '잠시 뒤에 다시 해 보세요.');
        return;
      }
      if (!P.live.group.parent) this.scene.add(P.live.group);
      for (const id of P.gone) P.live.left(id); // 준비하는 사이에 나간 사람
    });
  }
  /** 로비로 */
  quit() {
    if (!this.play) return;
    this.ui.shut();
    this.trip = null;
    this.#blink(() => { this.#bye(); this.#toLobby(); });
  }
  #stop() {
    const P = this.play;
    if (!P) return;
    P.live.stop();
    P.live.group.removeFromParent();
    this.play = null;
    this.hero.em = null;
    this.hero.root.visible = this.above.visible = true;
    for (const f of this.walkers.list.values()) { f.yaw = null; f.group.visible = false; }
  }
  /** 하던 것을 정리한다. 남은 사람에게는 나간다고 알린다. */
  #bye() {
    for (const P of [this.play, this.next]) if (P) this.#tell(P, ['b', P.run]);
    this.next = null;
    this.#stop();
  }

  // ── 주고받기 ───────────────────────────
  /** 이 id를 쓰는 친구 (walkers의 값) */
  peer(id) { for (const f of this.walkers.list.values()) if (String(f.n) === id) return f; return null; }
  #name(n) { return n === this.rank() ? '나' : this.peer(String(n))?.name ?? '친구'; }
  /** to: 친구 번호. 없으면 같은 방 모두에게 */
  send(d, to = null) {
    const p = this.party();
    if (!p) return;
    if (to === null) return void p.game(d);
    const f = this.peer(String(to));
    if (f) p.game(d, f.id);
  }
  /** 한 판의 참여자에게만. 구경하는 친구에게는 가지 않는다. */
  #tell(P, d, to = null) {
    for (const p of P.players) if (!p.bot && p.id !== this.me && !P.gone?.has(p.id) && (to === null || p.id === to)) this.send(d, p.id);
  }

  /** 들어갈 수 있는 초대 */
  #open(game = null) {
    if (this.room || this.play || this.next) return null;
    for (const i of this.invites.values()) if ((!game || i.game === game) && i.roster.length < (loaded.get(i.game)?.maxPlayers ?? MAX)) return i;
    return null;
  }
  #drawInvite() {
    const i = this.inside && !this.ui.busy ? this.#open() : null, text = i ? `${this.#name(i.hostN)}의 ${nameOf(i.game)}, 같이 하기` : '';
    this.ui.invite.hidden = !i;
    if (i && this.ui.invite.textContent !== text) this.ui.invite.textContent = text;
  }
  #beat() {
    const now = performance.now(), r = this.room, me = this.rank();
    for (const [sid, i] of this.invites) if (now - i.at > 5000 || !this.peer(String(i.hostN))) { this.invites.delete(sid); if (r?.sid === sid) this.#lost(); }
    if (r?.hostN !== me) return;
    const n = r.roster.length;
    r.roster = r.roster.filter(([k]) => k === me || this.peer(String(k)));
    if (r.roster.length !== n) this.#drawRoom();
    this.#post();
  }
  #post() { const r = this.room; this.send(['o', r.sid, r.game, r.level, r.mode, r.roster]); }
  #lost() {
    this.room = null;
    this.ui.shut();
    this.toast('모임이 끝났어요', '친구가 게임 모으기를 그만두었어요.');
  }
  async join(sid) {
    if (!this.invites.has(sid) || !(await this.#load(this.invites.get(sid).game))) return;
    const i = this.invites.get(sid);
    if (!i || this.state.room !== 'games' || this.room || this.next || this.play) return;
    this.sound.jump();
    this.room = { ...i, roster: i.roster.concat([[this.rank(), this.#smaller(i)]]), asked: performance.now() };
    this.send(['j', sid], i.hostN);
    this.#drawRoom();
  }
  /** 사람이 적은 편 */
  #smaller(r) { const [a, b] = [0, 1].map((t) => r.roster.filter((m) => m[1] === t).length); return loaded.get(r.game)?.teams && a > b ? 1 : 0; }
  #swap(n = this.rank()) {
    const r = this.room, m = r?.roster.find((k) => k[0] === n);
    if (!m || !loaded.get(r.game).teams) return;
    if (r.hostN !== this.rank()) { this.send(['t', r.sid], r.hostN); return; }
    if (r.roster.filter((k) => k[1] === 1 - m[1]).length >= SIDE) return;
    m[1] = 1 - m[1];
    this.#post(); this.#drawRoom();
  }
  #closeRoom() {
    const r = this.room;
    if (!r) return;
    this.room = null;
    if (r.hostN === this.rank()) this.send(['x', r.sid]); else this.send(['l', r.sid], r.hostN);
  }

  /** 친구가 보낸 메시지. 형태를 모두 확인하고, 아는 모임과 판의 것만 받는다. */
  receive(peerId, d) {
    const f = this.walkers.list.get(peerId);
    if (!f || !Array.isArray(d) || typeof d[0] !== 'string' || !isInt(d[1], 0, NUM)) return;
    const [k, id] = d, r = this.room, mine = r && r.sid === id && r.hostN === this.rank(), who = String(f.n);
    if (k === 'm' || k === 'b') { // 한 판 안의 일
      const P = [this.play, this.next].find((p) => p?.run === id && p.players.some((q) => !q.bot && q.id === who) && !p.gone.has(who));
      if (P && k === 'b') this.#gone(P, who); else if (P && P === this.play && d.length === 3) P.live.receive(who, d[2]);
    } else if (k === 'o') this.#invited(f, d);
    else if (k === 'g') this.#called(f, d);
    else if (k === 'x') { if (this.invites.get(id)?.hostN === f.n) { this.invites.delete(id); if (r?.sid === id) this.#lost(); } } else if (!mine) return;
    else if (k === 'j') { if (r.roster.length < loaded.get(r.game).maxPlayers && !r.roster.some((m) => m[0] === f.n)) { r.roster.push([f.n, this.#smaller(r)]); this.sound.jump(); this.#post(); this.#drawRoom(); } } else if (k === 'l') { r.roster = r.roster.filter((m) => m[0] !== f.n); this.#post(); this.#drawRoom(); } else if (k === 't') this.#swap(f.n);
  }
  #invited(f, d) {
    const [, sid, game, level, mode, roster] = d, me = this.rank();
    if (d.length !== 6 || !IDS.includes(game) || !isInt(level, 0, 2) || !['friends', 'mix'].includes(mode)) return;
    if (!Array.isArray(roster) || roster.length > MAX || !roster.every((m) => Array.isArray(m) && m.length === 2 && isInt(m[0], 1, NUM) && isInt(m[1], 0, 1)) || new Set(roster.map((m) => m[0])).size !== roster.length || !roster.some((m) => m[0] === f.n)) return;
    const old = this.invites.get(sid);
    if (old ? old.hostN !== f.n || old.game !== game : this.invites.size >= 6) return;
    const i = { sid, game, level, mode, roster, hostN: f.n, at: performance.now() }, r = this.room;
    this.invites.set(sid, i);
    if (r?.sid === sid && r.hostN === f.n) {
      if (!roster.some((m) => m[0] === me)) { if (performance.now() - r.asked > 2500) this.#lost(); return; }
      if (JSON.stringify(r.roster) !== JSON.stringify(roster)) { r.roster = roster; this.#drawRoom(); }
      return;
    }
    if (this.told.has(sid) || this.play) return;
    this.told.add(sid);
    if (!this.inside) this.toast(`${f.name}, 게임 방에서 친구를 모아요`, `${nameOf(game)} · 지도(M)에서 가까운 게임방을 고르면 바로 갈 수 있어요.`); // 밖에 있는 친구에게는 한 번만 살짝 알린다
    else this.sound.chat();
  }
  #called(f, d) {
    const [, sid, run, game, level, seed, mode, list] = d, me = this.rank(), r = this.room, P = this.play, who = String(f.n);
    if (d.length !== 8 || !isInt(run, 0, NUM) || !IDS.includes(game) || !isInt(level, 0, 2) || !isInt(seed, 0, NUM) || !['cpu', 'friends', 'mix'].includes(mode)) return;
    if (!Array.isArray(list) || list.length < 2 || list.length > MAX || !list.every((s) => Array.isArray(s) && s.length === 3 && isInt(s[0], 0, NUM) && isInt(s[1], 0, 1) && isInt(s[2], 0, LOOK_IDS.length - 1))) return;
    const ns = list.map((s) => s[0]).filter(Boolean);
    if (new Set(ns).size !== ns.length || !ns.includes(me) || !ns.includes(f.n)) return;
    // 내가 들어가 있는 모임의 주인이나, 방금 끝난 판을 함께 한 맨 앞사람이 부른 것만
    if (!(r?.sid === sid && r.hostN === f.n && r.game === game) && !(P?.sid === sid && P.live && (P.ranking ? this.#humans(P).some((p) => p.id === who) : this.#leader(P) === who))) return;
    let b = 0;
    this.#begin({ sid, run, game, level, mode, seed, referee: who, players: list.map(([n, team, look]) => (n ? this.#human(n, team) : { id: `bot${b}`, name: BOTS[b++], look: LOOK_IDS[look], bot: true, team })) });
  }
}
