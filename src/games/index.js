import * as THREE from 'three';
import { clamp, damp } from '../util.js';
import { LOOKS } from '../looks.js';
import { BASE, SITES, TEAMS, isInt, newBody, walk } from './kit.js';
import { buildHouse, buildLobby } from './house.js';
import { GamesUI, INFO, LEVELS, MODES, el } from './ui.js';
import { END, PLAY } from './match.js';
import { Soccer, buildPitch } from './soccer.js';
import { Paint, buildArena } from './paint.js';

// 게임 방: 건물 드나들기, 로비, 친구 모으기, 경기 시작과 끝. 친구에게 받는 값은 모두 여기와 match.js에서 검사한다.
const KINDS = ['soccer', 'fps'], GAMES = { soccer: Soccer, fps: Paint }, STAGES = { soccer: buildPitch, fps: buildArena };
const TIME = 120, TEAM_SIZE = 2, LOOK_IDS = Object.keys(LOOKS);
const $ = (id) => document.getElementById(id);
const SID = 2 ** 31;

export class Games {
  /** env: main.js가 빌려주는 것들. party()는 지금 함께 걷기 연결(없으면 null), rank()는 내 번호 */
  constructor(env) {
    Object.assign(this, env);
    this.ui = new GamesUI(this.coarse);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.houses = []; this.door = null; this.action = null; this.time = 0;
    this.stages = {}; this.lobby = null; this.match = null; this.trip = null; this.hidden = [];
    this.body = newBody(); this.view = { yaw: 0, pitch: 0.35, dist: 6 };
    this.room = null; // 친구를 모으는 중인 경기 { sid, game, level, mode, hostN, roster: [n, team][] }
    this.invites = new Map(); this.told = new Set();
    this.pick = { mode: 'cpu', level: 1 };
    this.state.room = null;
    this.#controls();
    this.ui.invite.addEventListener('click', () => { const i = this.#open(); if (i) this.join(i.sid); });
    // 화면이 가려져도 이어지도록 그리기와 따로 알린다
    setInterval(() => this.#beat(), 1000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.match?.hide(); });
    addEventListener('pagehide', () => this.#bye());
    this.ctx = {
      scene: this.scene, camera: this.camera, hero: this.hero, state: this.state, input: this.input, sound: this.sound, above: this.above, calm: this.calm, coarse: this.coarse, ui: this.ui, press: this.press, aim: this.aim,
      myN: this.rank(), peer: (n) => this.peer(n), send: (d, to) => this.send(d, to), onEnd: (m) => { this.endAt = this.time + 1.8; void m; document.exitPointerLock?.(); },
    };
  }

  // ── 건물 ───────────────────────────
  /** 게임 방 건물을 세운다. 배경을 바꾸면 clearHouses()로 치우고 다시 세우면 된다. */
  addHouse({ x, z, yaw = 0, ground, colliders = null, parent = this.scene }) {
    const h = buildHouse({ x, z, yaw, ground, colliders });
    h.x = x; h.z = z;
    parent.add(h.group);
    this.houses.push(h);
    return h;
  }
  clearHouses() { for (const h of this.houses.splice(0)) h.group.removeFromParent(); }

  get inside() { return this.state.room === 'games' || !!this.match; }
  /** 저장할 위치: 안에 있으면 문 앞 */
  savePos() { const d = this.inside && this.door; return d ? [d.x, d.y, d.z] : this.state.pos.toArray(); }

  #blink(fn) { if (!this.trip) this.trip = { t: 0, fn }; }
  enter(door) {
    this.sound.puff(520, 0.22, 0.14); this.sound.tone(392, { dur: 0.3, vol: 0.07, type: 'triangle', to: 587 });
    this.#blink(() => this.#toLobby(door));
  }
  #toLobby(door = this.door ?? this.houses[0]?.door) {
    this.door = door;
    if (!this.lobby) { this.lobby = buildLobby(); this.#site(this.lobby.group, 'games'); }
    if (!this.hidden.length) this.#hideWorld();
    this.onEnter?.();
    document.body.classList.add('in-games');
    document.body.classList.remove('in-match', 'in-soccer', 'in-fps');
    this.state.room = 'games';
    for (const s of Object.values(this.stages)) s.group.visible = false;
    this.lobby.group.visible = true;
    this.body = newBody(0, 1.8, Math.PI); this.turnYaw = Math.PI;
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
    for (const o of this.hidden.splice(0)) o.visible = true;
    document.body.classList.remove('in-games', 'in-match', 'in-soccer', 'in-fps');
    const s = this.state, c = this.cam, d = this.door;
    s.pos.set(d.x, d.y, d.z); s.pos.yV = 0; s.vel.set(0, 0, 0); s.view.copy(s.pos);
    Object.assign(s, { yaw: d.yaw, viewYaw: d.yaw, yawV: 0, lift: 0, speed: 0, grounded: true, swim: false, glide: false, sit: false });
    Object.assign(c, { yaw: d.yaw + 0.7, toYaw: d.yaw + 0.7, yawV: 0, pitch: 0.24, toPitch: 0.24, pitchV: 0, idle: 0, room: 1 });
    c.at.set(d.x, d.y + 1.25, d.z); c.atV.set(0, 0, 0);
    this.action = null;
    $('prompt').classList.remove('on');
  }
  /** 친구 곁으로 갈 때: 게임 방에 있는 친구면 로비로 들어가고 true, 아니면 (안에 있었다면 나온 뒤) false */
  visit(s) {
    const here = s.y > 100 && Object.values(SITES).some(([x, z]) => Math.hypot(s.x - x, s.z - z) < 40);
    if (here) { if (!this.match) this.#blink(() => this.#toLobby()); return true; }
    this.leave();
    return false;
  }
  #site(g, name) { const [x, z] = SITES[name]; g.position.set(x, BASE, z); this.root.add(g); }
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

  // ── 조작: 마우스 조준, 화면 단추 ───────────────────────────
  #controls() {
    const edges = new Set(), press = this.press = { fire: false, second: false, take: (k) => edges.delete(k), clear() { this.fire = this.second = false; edges.clear(); } }, aim = this.aim = { x: 0, y: 0 };
    const { canvas, ui } = this;
    this.noLock = this.coarse || !canvas.requestPointerLock; this.wasLocked = false;
    const locked = () => document.pointerLockElement === canvas, fps = () => this.match?.game === 'fps' && this.match.phase !== END;
    this.lock = async () => {
      if (this.noLock || locked()) return;
      try { await canvas.requestPointerLock(); } catch { if (!this.wasLocked) this.noLock = true; } // 막힌 브라우저에서는 끌어서 조준한다
    };
    addEventListener('mousemove', (e) => { if (locked() && fps()) { aim.x += clamp(e.movementX, -300, 300); aim.y += clamp(e.movementY, -300, 300); } });
    addEventListener('pointerdown', (e) => {
      if (locked()) { e.stopPropagation(); if (e.button === 0) { press.fire = true; edges.add('fire'); } return; }
      if (e.target === canvas && fps() && e.pointerType === 'mouse' && e.button === 0) { press.fire = this.noLock; if (this.noLock && !this.coarse) canvas.requestPointerLock?.()?.catch?.(() => {}); } // 막혔던 잠금은 누를 때마다 다시 해 본다
    }, true);
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') press.fire = false; }, true);
    addEventListener('blur', () => press.clear());
    ui.click.addEventListener('click', () => { ui.click.blur(); this.lock(); });
    document.addEventListener('pointerlockchange', () => {
      if (locked()) { this.wasLocked = true; this.noLock = false; ui.click.hidden = true; return; }
      press.clear();
      if (fps() && !ui.busy) this.#pause();
    });
    for (const [b, k] of [[ui.fire, 'fire'], [ui.second, 'second']]) {
      let last = null;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); press[k] = true; edges.add(k); last = e; });
      b.addEventListener('pointermove', (e) => { if (press[k] && last) { aim.x += (e.clientX - last.clientX) * 1.5; aim.y += (e.clientY - last.clientY) * 1.5; last = e; } }); // 쏘면서 밀면 조준도 된다
      for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => { press[k] = false; last = null; });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    ui.pause.addEventListener('click', () => { ui.pause.blur(); this.#pause(); });
  }

  // ── 매 프레임 ───────────────────────────
  /** 안에 있으면 이동, 카메라, 화면 글까지 맡고 true를 돌려준다. */
  update(dt, time, paused) {
    this.time = time;
    this.#veil(dt);
    this.#drawInvite();
    if (!this.inside) {
      for (const h of this.houses) h.update(time);
      const p = this.state.pos, h = !this.trip && this.state.grounded && this.houses.find((o) => Math.hypot(o.door.x - p.x, o.door.z - p.z) < 1.6 && Math.abs(o.door.y - p.y) < 1.5);
      this.action = h ? { label: '게임 방 들어가기', run: () => this.enter(h.door) } : null;
      return false;
    }
    if (this.match) this.#play(dt, time, paused); else this.#stroll(dt, paused);
    const s = this.match ? SITES[this.match.game] : null;
    this.sky.update(this.match?.game === 'fps' ? 9 : 11, dt, time, s && this.match.game === 'soccer' ? _f.set(s[0], BASE, s[1]) : this.state.view, this.camera.position);
    this.above.position.copy(this.state.view);
    this.sound.update(0, this.state.speed);
    this.camera.updateProjectionMatrix();
    return true;
  }
  #veil(dt) {
    const T = this.trip;
    if (!T) return;
    T.t += Math.min(dt, 0.05);
    if (T.fn && T.t > 0.22) { T.fn(); T.fn = null; }
    this.ui.veil.style.opacity = T.fn ? T.t / 0.22 : clamp(1 - (T.t - 0.3) / 0.3, 0, 1);
    if (T.t > 0.6) { this.trip = null; this.ui.veil.style.opacity = 0; }
  }
  #mirror() {
    const s = this.state, b = this.body, [ox, oz] = SITES.games;
    s.pos.set(ox + b.x, BASE + b.y, oz + b.z); s.view.copy(s.pos); s.vel.set(b.vx, clamp(b.vy, -30, 16), b.vz);
    this.turnYaw += Math.atan2(Math.sin(b.yaw - this.turnYaw), Math.cos(b.yaw - this.turnYaw));
    Object.assign(s, { yaw: this.turnYaw, viewYaw: this.turnYaw, speed: b.speed, grounded: b.grounded });
  }
  #stroll(dt, paused) {
    const { input: I, view: v, body: b, lobby: L, hero, camera } = this, still = paused || this.ui.busy || !!this.trip?.fn;
    v.yaw -= I.look.x * 0.0048; v.pitch = clamp(v.pitch + I.look.y * 0.0038, 0.05, 1.2); v.dist = clamp(v.dist + I.look.zoom, 3, 9);
    const ax = still ? { x: 0, y: 0 } : I.axis(), sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
    walk(b, dt, { x: -sy * ax.y + cy * ax.x, z: -cy * ax.y - sy * ax.x, top: I.run ? 7.4 : 4.6, jump: !still && I.hit('Space') }, L.ground);
    if (b.hop) { b.hop = false; this.sound.jump(); }
    if (b.fell > 4) { hero.land(b.fell); this.sound.land(); }
    this.#mirror();
    const s = this.state;
    hero.root.visible = true;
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
      for (const k of KINDS) if (Math.hypot(b.x - L.gates[k].x, b.z - L.gates[k].z) < 1.9) {
        const i = this.#open(k);
        act = i ? { label: `${this.#name(i.hostN)}의 ${INFO[k].name} 함께 하기`, run: () => this.join(i.sid) } : { label: `${INFO[k].name} 하기`, run: () => this.setup(k) };
      }
    }
    this.action = act;
    if (act && I.hit('KeyE')) act.run();
    $('prompt').classList.toggle('on', !!act);
    if (act) $('prompt-name').textContent = act.label;
    $('place').textContent = '게임 방'; $('clock').textContent = this.walkers.here.length ? `${this.walkers.here.length + 1}명이 있어요` : '문 앞에서 골라요';
  }
  #play(dt, time, paused) {
    const m = this.match, I = this.input;
    if (m.game === 'fps' && (this.noLock || this.coarse)) { this.aim.x += I.look.x; this.aim.y += I.look.y; }
    if (I.hit('Escape') && m.phase !== END) this.#pause();
    const stop = paused || this.ui.busy || (m.game === 'fps' && !this.ui.click.hidden);
    m.update(dt, time, stop);
    if (this.match !== m) return;
    const mine = new Set(m.slots.map((s) => s.draw?.f));
    for (const f of this.walkers.list.values()) if (!mine.has(f)) f.group.visible = false; // 경기에 없는 친구
    if (m.phase === END) {
      if (this.endAt !== null && time > this.endAt && !this.trip) { this.endAt = null; this.#result(); } else if (this.resultOf !== null && this.resultOf !== m.host) this.#result();
    }
  }

  // ── 창 ───────────────────────────
  setup(game) {
    this.sound.page();
    const { ui, pick } = this, info = INFO[game];
    ui.open(info.name, [
      el('p', { text: info.line }),
      ui.choice('누구와 할까요?', 'g-mode', MODES, pick.mode, (v) => { pick.mode = v; }),
      ui.choice('컴퓨터 실력', 'g-level', LEVELS.map((t, i) => [i, t]), pick.level, (v) => { pick.level = v; }),
      ui.help(game),
      el('div', { class: 'g-go' }, el('button', { type: 'button', class: 'g-yes', text: '시작하기', on: () => (pick.mode === 'cpu' ? this.#solo(game) : this.#gather(game)) })),
    ]);
  }
  #solo(game) {
    const sid = Math.floor(Math.random() * SID), n = this.rank();
    this.#begin({ sid, game, level: this.pick.level, slots: this.#slots([[n, 0]], 'cpu'), hostN: n, epoch: 0, time: TIME });
  }
  #gather(game) {
    if (!this.party()) {
      this.ui.open('먼저 친구를 불러 주세요', [
        el('p', { text: '「친구」 창에서 함께 걷기를 시작하고 링크를 보내면, 온 친구와 여기서 겨룰 수 있어요.' }),
        el('div', { class: 'g-go' }, el('button', { type: 'button', class: 'g-yes', text: '친구 창 열기', on: () => { this.ui.shut(); this.openFriends(); } }), el('button', { type: 'button', text: '뒤로', on: () => this.setup(game) })),
      ]);
      return;
    }
    const n = this.rank();
    this.room = { sid: Math.floor(Math.random() * SID), game, level: this.pick.level, mode: this.pick.mode, hostN: n, roster: [[n, 0]] };
    this.#beat();
    this.#drawRoom();
  }
  #drawRoom() {
    const r = this.room, mine = r.hostN === this.rank();
    const team = (t) => {
      const list = r.roster.filter((m) => m[1] === t), counts = [0, 1].map((k) => r.roster.filter((m) => m[1] === k).length), size = r.mode === 'mix' ? TEAM_SIZE : Math.max(1, ...counts);
      return el('section', { class: 'g-team', style: `--c:${TEAMS[t].color};--d:${TEAMS[t].dark}` }, el('h3', { text: `${TEAMS[t].name}색 편` }),
        el('ul', {}, ...list.map(([n]) => el('li', { text: this.#name(n) })), ...Array.from({ length: Math.max(0, size - list.length) }, () => el('li', { class: 'cpu', text: r.roster.length < 2 && r.mode === 'friends' ? '친구를 기다려요' : '컴퓨터' }))));
    };
    const go = el('button', { type: 'button', class: 'g-yes', text: '시작하기', on: () => this.#startRoom() });
    go.disabled = r.roster.length < 2;
    this.ui.open(INFO[r.game].name, [
      el('p', { text: mine ? (r.roster.length < 2 ? '게임 방에 온 친구에게 초대가 보여요. 친구가 들어오면 시작할 수 있어요.' : '편을 정하고 시작하세요.') : `${this.#name(r.hostN)}의 시작을 기다리고 있어요.` }),
      el('div', { class: 'g-teams' }, team(0), team(1)),
      this.ui.help(r.game),
      el('div', { class: 'g-go' }, mine ? go : null, el('button', { type: 'button', text: '편 바꾸기', on: () => this.#swap() })),
    ], { closeText: mine ? '그만 모으기' : '나가기', closed: () => this.#closeRoom() });
  }
  #pause() {
    const m = this.match;
    if (!m || m.phase === END || this.ui.busy) return;
    document.exitPointerLock?.();
    this.press.clear(); this.input.reset();
    const back = () => { if (m.game === 'fps' && !this.noLock) this.ui.click.hidden = false; };
    this.ui.open(m.solo ? '잠깐 멈췄어요' : '경기는 계속되고 있어요', [
      this.ui.help(m.game),
      el('div', { class: 'g-go' }, el('button', { type: 'button', class: 'g-yes', text: '계속하기', on: () => { this.ui.shut(); back(); this.lock(); } }), el('button', { type: 'button', text: '로비로 나가기', on: () => this.quit() })),
    ], { closed: back });
    if (m.game !== 'fps') this.ui.onClose = null;
  }
  #result() {
    const m = this.match, [us, them] = [m.score[m.team], m.score[1 - m.team]];
    this.resultOf = m.host;
    const others = m.others.length;
    this.ui.open(us > them ? '이겼어요!' : us < them ? '아쉽게 졌어요' : '비겼어요', [
      el('div', { class: 'g-final' }, el('span', { text: '우리', style: `color:${TEAMS[m.team].dark}` }), el('b', { text: us }), el('span', { text: ':' }), el('b', { text: them }), el('span', { text: '상대', style: `color:${TEAMS[1 - m.team].dark}` })),
      m.host || !others ? null : el('p', { text: `${this.#name(m.slots[m.hostI].n)}의 화면에서 「다시 하기」를 누르면 이어서 해요.` }),
      el('div', { class: 'g-go' }, m.host ? el('button', { type: 'button', class: 'g-yes', text: '다시 하기', on: () => this.#again() }) : null, el('button', { type: 'button', text: '로비로', on: () => this.quit() })),
    ], { closeText: null, closed: () => this.quit() });
  }

  // ── 경기 시작과 끝 ───────────────────────────
  /** 사람들 [n, 편]으로 자리를 만들고 빈자리를 컴퓨터로 채운다 */
  #slots(roster, mode) {
    const count = (t) => roster.filter((r) => r[1] === t).length, size = mode === 'friends' ? Math.max(1, count(0), count(1)) : TEAM_SIZE, out = [];
    let look = Math.floor(Math.random() * LOOK_IDS.length);
    for (const t of [0, 1]) {
      for (const [n] of roster.filter((r) => r[1] === t)) out.push({ n, team: t, look: n === this.rank() ? this.hero.id : this.peer(n)?.hero.id ?? LOOK_IDS[0] });
      for (let k = count(t); k < size; k++) { do look++; while (LOOK_IDS[look % LOOK_IDS.length] === this.hero.id); out.push({ n: 0, team: t, look: LOOK_IDS[look % LOOK_IDS.length] }); }
    }
    return out;
  }
  #launch(info) { // 심판: 모두에게 알리고 시작
    const { sid, game, level, slots, epoch } = info;
    this.send(['g', sid, KINDS.indexOf(game), level, epoch, slots.map((s) => [s.n, s.team, LOOK_IDS.indexOf(s.look)])], slots.map((s) => s.n).filter((n) => n && n !== this.rank()));
    this.#begin(info);
  }
  #startRoom() {
    const r = this.room;
    r.roster = r.roster.filter(([n]) => n === this.rank() || this.peer(n));
    if (r.roster.length < 2) return this.#drawRoom();
    this.mode = r.mode;
    this.#launch({ sid: r.sid, game: r.game, level: r.level, slots: this.#slots(r.roster, r.mode), hostN: this.rank(), epoch: 0, time: TIME });
  }
  #again() {
    const m = this.match, roster = m.slots.filter((s) => s.n).map((s) => [s.n, s.team]), solo = roster.length < 2;
    this.#launch({ sid: m.sid, game: m.game, level: m.level, slots: this.#slots(roster, solo ? 'cpu' : this.mode ?? 'mix'), hostN: this.rank(), epoch: m.epoch + 1, time: TIME });
  }
  #begin(info) {
    this.ui.shut();
    this.room = null;
    this.resultOf = this.endAt = null;
    if (this.debugTime) info.time = this.debugTime;
    this.sound.tone(523, { dur: 0.35, vol: 0.08, type: 'triangle', to: 784 });
    if (info.game === 'fps') this.lock(); // 누른 순간에만 마우스를 잠글 수 있다
    this.trip = null;
    this.#blink(() => {
      this.match?.dispose();
      const g = info.game;
      if (!this.stages[g]) { this.stages[g] = STAGES[g](); this.#site(this.stages[g].group, g); }
      for (const [k, s] of Object.entries(this.stages)) s.group.visible = k === g;
      this.lobby.group.visible = false;
      this.state.room = `games:${g}`;
      this.press.clear(); this.input.reset(); this.aim.x = this.aim.y = 0;
      this.hero.root.visible = this.above.visible = true;
      document.body.classList.remove('in-soccer', 'in-fps');
      document.body.classList.add('in-match', `in-${g}`);
      const me = info.slots.find((s) => s.n === this.rank());
      this.ui.start(g, me.team, TEAMS.map((t) => t.color));
      this.match = new GAMES[g](this.ctx, this.stages[g], info);
      this.ui.click.hidden = g !== 'fps' || this.noLock || document.pointerLockElement === this.canvas;
    });
  }
  /** 경기에서 나와 로비로 */
  quit() {
    if (!this.match) return;
    this.ui.shut();
    this.#blink(() => { this.#bye(); this.#toLobby(); });
  }
  /** 경기를 정리한다. 남은 사람에게는 나간다고 알린다. */
  #bye() {
    const m = this.match;
    if (!m) return;
    this.send(['b', m.sid], m.others.map((s) => s.n));
    m.dispose();
    this.match = null;
    this.resultOf = this.endAt = null;
    this.ui.stop();
    this.press.clear();
    document.exitPointerLock?.();
    for (const f of this.walkers.list.values()) f.yaw = null;
  }

  // ── 친구 모으기 ───────────────────────────
  peer(n) { for (const f of this.walkers.list.values()) if (f.n === n) return f; return null; }
  #name(n) { return n === this.rank() ? '나' : this.peer(n)?.name ?? '친구'; }
  /** to: 사람 번호들. 없으면 모두에게 */
  send(d, to = null) {
    const p = this.party();
    if (!p) return;
    if (!to) { p.game(d); return; }
    for (const n of to) { const f = this.peer(n); if (f) p.game(d, f.id); }
  }
  /** 들어갈 수 있는 초대 */
  #open(game = null) {
    if (this.room || this.match) return null;
    for (const i of this.invites.values()) if ((!game || i.game === game) && !i.playing && i.roster.length < TEAM_SIZE * 2) return i;
    return null;
  }
  #drawInvite() {
    const i = this.inside && !this.ui.busy ? this.#open() : null, text = i ? `${this.#name(i.hostN)}의 ${INFO[i.game].name}, 같이 하기` : '';
    this.ui.invite.hidden = !i;
    if (i && this.ui.invite.textContent !== text) this.ui.invite.textContent = text;
  }
  #beat() {
    const now = performance.now(), r = this.room, m = this.match, me = this.rank();
    for (const [sid, i] of this.invites) if (now - i.at > 5000 || !this.peer(i.hostN)) { this.invites.delete(sid); if (r?.sid === sid) this.#lost(); }
    if (r?.hostN === me) {
      const n = r.roster.length;
      r.roster = r.roster.filter(([k]) => k === me || this.peer(k));
      if (r.roster.length !== n) this.#drawRoom();
      this.#post();
    } else if (m?.host && !m.solo && m.phase === PLAY) this.send(['o', m.sid, KINDS.indexOf(m.game), m.level, 1, 1, []]);
  }
  #post() { const r = this.room; this.send(['o', r.sid, KINDS.indexOf(r.game), r.level, r.mode === 'mix' ? 1 : 0, 0, r.roster]); }
  #lost() {
    this.room = null;
    this.ui.shut();
    this.toast('모임이 끝났어요', '친구가 게임 모으기를 그만두었어요.');
  }
  join(sid) {
    const i = this.invites.get(sid);
    if (!i || !this.inside) return;
    this.sound.jump();
    this.room = { ...i, roster: i.roster.concat([[this.rank(), i.roster.filter((m) => m[1] === 0).length > i.roster.filter((m) => m[1] === 1).length ? 1 : 0]]), asked: performance.now() };
    this.send(['j', sid], [i.hostN]);
    this.#drawRoom();
  }
  #swap(n = this.rank()) {
    const r = this.room, m = r?.roster.find((k) => k[0] === n);
    if (!m) return;
    if (r.hostN !== this.rank()) { this.send(['t', r.sid], [r.hostN]); return; }
    if (r.roster.filter((k) => k[1] === 1 - m[1]).length >= TEAM_SIZE) return;
    m[1] = 1 - m[1];
    this.#post(); this.#drawRoom();
  }
  #closeRoom() {
    const r = this.room;
    if (!r) return;
    this.room = null;
    if (r.hostN === this.rank()) this.send(['x', r.sid]); else this.send(['l', r.sid], [r.hostN]);
  }

  /** 친구가 보낸 게임 메시지. 형태를 모두 확인하고, 아는 경기의 것만 받는다. */
  receive(id, d) {
    const f = this.walkers.list.get(id), me = this.rank();
    if (!f || !Array.isArray(d) || typeof d[0] !== 'string' || !isInt(d[1], 0, SID)) return;
    const [k, sid] = d, r = this.room, mine = r && r.sid === sid && r.hostN === me;
    if (k === 'o') return this.#invited(f, d);
    if (k === 'x') { const i = this.invites.get(sid); if (i?.hostN === f.n) { this.invites.delete(sid); if (r?.sid === sid) this.#lost(); } return; }
    if (k === 'g') return this.#called(f, d);
    if (k === 'j') { if (mine && r.roster.length < TEAM_SIZE * 2 && !r.roster.some((m) => m[0] === f.n)) { r.roster.push([f.n, r.roster.filter((m) => m[1] === 0).length > r.roster.filter((m) => m[1] === 1).length ? 1 : 0]); this.sound.jump(); this.#post(); this.#drawRoom(); } return; }
    if (k === 'l') { if (mine) { r.roster = r.roster.filter((m) => m[0] !== f.n); this.#post(); this.#drawRoom(); } return; }
    if (k === 't') { if (mine) this.#swap(f.n); return; }
    if (this.match?.sid === sid) this.match.receive(f.n, d);
  }
  #invited(f, d) {
    const [, sid, game, level, mix, playing, roster] = d, me = this.rank();
    if (d.length !== 7 || !isInt(game, 0, 1) || !isInt(level, 0, 2) || !isInt(mix, 0, 1) || !isInt(playing, 0, 1) || !this.#roster(roster)) return;
    const old = this.invites.get(sid);
    if (old ? old.hostN !== f.n && !playing : this.invites.size >= 6) return;
    if (!playing && !roster.some((m) => m[0] === f.n)) return;
    const i = { sid, game: KINDS[game], level, mode: mix ? 'mix' : 'friends', playing: !!playing, roster, hostN: f.n, at: performance.now() };
    this.invites.set(sid, i);
    const r = this.room;
    if (r?.sid === sid && r.hostN === f.n && r.hostN !== me) {
      if (!roster.some((m) => m[0] === me)) { if (performance.now() - r.asked > 2500) this.#lost(); return; }
      if (JSON.stringify(r.roster) !== JSON.stringify(roster)) { r.roster = roster; this.#drawRoom(); }
      return;
    }
    if (!playing && !this.told.has(sid) && !this.match) { // 밖에 있는 친구에게는 한 번만 살짝 알린다
      this.told.add(sid);
      if (!this.inside) this.toast(`${f.name}, 게임 방에서 친구를 모아요`, `${INFO[i.game].name} · 언덕 위의 집 남쪽에 게임 방이 있어요.`);
      else this.sound.chat();
    }
  }
  #roster(list) { return Array.isArray(list) && list.length <= TEAM_SIZE * 2 && list.every((m) => Array.isArray(m) && m.length === 2 && isInt(m[0], 1, SID) && isInt(m[1], 0, 1)) && new Set(list.map((m) => m[0])).size === list.length; }
  #called(f, d) {
    const [, sid, game, level, epoch, slots] = d, me = this.rank(), r = this.room, m = this.match;
    if (d.length !== 6 || !isInt(game, 0, 1) || !isInt(level, 0, 2) || !isInt(epoch, 0, 1e6) || !Array.isArray(slots) || slots.length < 2 || slots.length > TEAM_SIZE * 2) return;
    if (!slots.every((s) => Array.isArray(s) && s.length === 3 && isInt(s[0], 0, SID) && isInt(s[1], 0, 1) && isInt(s[2], 0, LOOK_IDS.length - 1))) return;
    const ns = slots.map((s) => s[0]).filter(Boolean);
    if (new Set(ns).size !== ns.length || !ns.includes(me) || !ns.includes(f.n) || [0, 1].some((t) => { const c = slots.filter((s) => s[1] === t).length; return c < 1 || c > TEAM_SIZE; })) return;
    // 내가 들어가 있는 모임이나, 지금 하는 경기의 심판이 부른 것만
    if (!(r?.sid === sid && r.hostN === f.n) && !(m?.sid === sid && m.slots[m.hostI].n === f.n)) return;
    this.mode = r?.mode ?? this.mode;
    this.#begin({ sid, game: KINDS[game], level, slots: slots.map(([n, team, look]) => ({ n, team, look: LOOK_IDS[look] })), hostN: f.n, epoch, time: TIME });
  }
}
const _f = new THREE.Vector3();
