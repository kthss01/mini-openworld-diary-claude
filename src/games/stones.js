import * as THREE from 'three';
import { toon, clamp, lerp, damp, wrapAngle } from '../util.js';
import { Hero } from '../hero.js';
import { EMOTES } from '../emotes.js';
import { LOOKS, part, pivot } from '../looks.js';
import * as R from './stones-rules.js';
import { Arena, place } from './stones-view.js';

const COLORS = ['#4f74ad', '#d9604c', '#d99a2b', '#4d9160'];
const SEND = 0.066;    // 내 자세와 심판의 판정을 보내는 간격 (초당 15번씩)
const DELAY = 0.14;    // 다른 사람은 이만큼 늦춰 그려 사이를 매끄럽게 잇는다
const STALE = 1.2;     // 소식이 이만큼 끊긴 사람은 그 자리에 서 있는 것으로 본다
const SILENT = 8;      // 심판의 소식이 이만큼 없으면 다음 사람이 이어받는다
const DANCE = EMOTES.findIndex((e) => e.id === 'dance'), WOW = EMOTES.findIndex((e) => e.id === 'wow');
const FOV = 52;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

function addStyle() {
  if (document.getElementById('games-stones-css')) return;
  const l = el('link');
  l.id = 'games-stones-css'; l.rel = 'stylesheet'; l.href = new URL('../../css/games-stones.css', import.meta.url);
  document.head.append(l);
}

function nameTag(name, color) {
  const cv = el('canvas'), c = cv.getContext('2d');
  cv.width = 256; cv.height = 80;
  c.font = '700 42px Gaegu, "Malgun Gothic", sans-serif';
  const w = Math.min(248, c.measureText(name).width + 70), x = (256 - w) / 2;
  c.fillStyle = '#fffaf0'; c.beginPath(); c.roundRect(x, 10, w, 60, 22); c.fill();
  c.fillStyle = color; c.beginPath(); c.arc(x + 27, 40, 9, 0, 7); c.fill();
  c.fillStyle = '#40394a'; c.textBaseline = 'middle'; c.fillText(name, x + 46, 42, 190);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, transparent: true, depthWrite: false }));
}
/** 한 번 막아 주는 도토리 모자 */
function acorn(hero) {
  const g = pivot(hero.head, [0, hero.look.crownY - 0.1, 0]);
  part(g, new THREE.SphereGeometry(1, 20, 10, 0, 6.2832, 0, 1.62), toon({ color: '#a8744a', side: THREE.DoubleSide }), [0, 0, 0], [0.43, 0.3, 0.41]);
  part(g, new THREE.TorusGeometry(0.42, 0.05, 8, 24), '#8a5c3b', [0, 0, 0], [1, 0.96, 1], [Math.PI / 2, 0, 0]);
  part(g, new THREE.CylinderGeometry(0.035, 0.05, 0.17, 7), '#7c5236', [0.02, 0.35, 0], 1, [0, 0, -0.25]);
  return g;
}

/** 경기장에 있는 한 사람(컴퓨터 포함)의 모습 */
class Actor {
  constructor(p, i, me, parent) {
    this.p = p; this.i = i; this.color = COLORS[i % COLORS.length];
    this.root = new THREE.Group(); this.spin = pivot(this.root, [0, 0.7, 0]);
    this.hero = new Hero(p.look);
    this.hero.root.position.y = -0.7;
    this.spin.add(this.hero.root);
    this.cap = acorn(this.hero);
    this.tag = me ? null : nameTag(p.name, this.color);
    if (this.tag) { this.tag.renderOrder = 5; this.root.add(this.tag); } // 바닥에 칠한 길보다 나중에
    this.buf = []; this.hits = 0; this.out = null; this.yaw = Math.PI; this.air = 0;
    this.now = { ...p.body, vh: 0 };
    this.prev = { x: p.body.x, z: p.body.z, h: 0 };
    parent.add(this.root);
  }
  /** 받은 자세들 사이를 이어 시각 t의 자세를 구한다 */
  sample(t) {
    const q = this.buf;
    if (!q.length) return this.now;
    while (q.length > 1 && q[1].t <= t) q.shift();
    const a = q[0], b = q[1] ?? a, k = b === a ? 1 : clamp((t - a.t) / Math.max(b.t - a.t, 1e-3), 0, 1), n = this.now;
    for (const key of ['x', 'z', 'h', 'speed', 'vh']) n[key] = lerp(a[key], b[key], k);
    n.yaw = a.yaw + wrapAngle(b.yaw - a.yaw) * k;
    n.grounded = (k > 0.5 ? b : a).grounded;
    return n;
  }
  push(t, pose) {
    if (this.buf.length && t <= this.buf.at(-1).t) return;
    this.buf.push({ ...pose, t });
    if (this.buf.length > 40) this.buf.shift();
  }
  dispose() {
    if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); }
    this.cap.children[0].material.dispose();
    this.hero.dispose();
    this.root.removeFromParent();
  }
}

class Hud {
  constructor() {
    this.root = el('div', 'stones');
    this.time = el('strong', '', '0.0초'); this.stage = el('span', '', '준비');
    const clock = el('div', 'st-clock'); clock.append(this.time, this.stage);
    this.left = el('p', 'st-left'); this.list = el('ol', 'st-list');
    const board = el('section', 'st-board'); board.setAttribute('aria-label', '순위'); board.append(this.left, this.list);
    this.title = el('strong'); this.sub = el('span');
    this.banner = el('div', 'st-banner'); this.banner.setAttribute('role', 'status'); this.banner.append(this.title, this.sub);
    this.hint = el('p', 'st-hint'); this.flash = el('div', 'st-flash');
    this.root.append(clock, board, this.banner, this.hint, this.flash);
    document.body.append(this.root);
    this.life = 0; this.text = '';
  }
  say(title, sub = '', secs = 2.2, big = false) {
    this.title.textContent = title; this.sub.textContent = sub; this.life = secs;
    this.banner.classList.toggle('big', big); this.banner.classList.add('on');
  }
  hit() { this.flash.classList.remove('on'); void this.flash.offsetWidth; this.flash.classList.add('on'); }
  tick(dt) { if (this.life > 0 && (this.life -= dt) <= 0) this.banner.classList.remove('on'); }
  draw(m, me, colors) {
    this.time.textContent = `${Math.max(0, m.over ? m.endAt : m.t).toFixed(1)}초`;
    this.stage.textContent = m.t < 0 ? '준비' : `${m.stage}단계`;
    const rows = m.standings(), key = rows.map(({ p, place }) => `${p.id}${place}${p.hits}${p.outAt}${p.gone}`).join() + m.over;
    if (key === this.text) return;
    this.text = key;
    this.left.textContent = `남은 사람 ${m.alive.length} / ${m.players.length}`;
    this.list.replaceChildren(...rows.map(({ p, place }) => {
      const li = el('li', p.outAt === null ? '' : 'out'), dot = el('i'), known = p.outAt !== null || m.over;
      dot.style.background = colors.get(p.id);
      li.append(el('b', '', known ? `${place}등` : '·'), dot, el('span', '', p.id === me ? `${p.name} (나)` : p.name));
      li.append(el('small', '', p.gone ? '나감' : p.outAt !== null ? `${p.outAt.toFixed(1)}초` : p.hits ? '모자 없음' : '모자 있음'));
      if (p.id === me) li.classList.add('me');
      return li;
    }));
  }
  dispose() { this.root.remove(); }
}

function create(ctx) {
  const { camera, input, sound, state } = ctx, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const group = new THREE.Group();
  group.position.copy(ctx.origin);
  let arena = new Arena(), m = null, me = null, referee = null, actors = new Map(), hud = null, before = null, timer = 0;
  group.add(arena.group);
  const cam = { yaw: 0, pitch: 0.32, dist: 15, x: 0, z: 0, h: 0, shake: 0, target: 0 };
  let rest = 0, lastAt = 0, lastSend = 0, lastTell = 0, tellNow = false, heard = null, shown = {}, done = 0, finished = false, watch = 0, hudT = 0, rushing = false, skip = false, rumble = 0;
  const _v = new THREE.Vector3(), _at = new THREE.Vector3(), _eye = new THREE.Vector3();

  const judging = () => referee === ctx.me;
  const online = () => m.players.some((p) => !p.bot && !p.gone && p.id !== ctx.me);

  function start({ players, level, seed, referee: first }) {
    if (m) stop();
    if (!arena) { arena = new Arena(); group.add(arena.group); }
    if (!group.parent) ctx.scene.add(group);
    addStyle();
    const list = players.slice(0, 4).map((p) => ({ id: String(p.id), name: String(p.name).slice(0, 20), look: Object.hasOwn(LOOKS, p.look) ? p.look : 'bori', bot: p.bot === true }));
    m = new R.Match({ players: list, level, seed });
    me = m.get(ctx.me) ?? null;
    referee = first;
    actors = new Map(m.players.map((p, i) => [p.id, new Actor(p, i, p === me, arena.group)]));
    const { pos, view, vel } = state;
    before = { pos: pos.clone(), view: view.clone(), viewYaw: state.viewYaw, yaw: state.yaw, speed: state.speed, grounded: state.grounded, heroOn: ctx.hero.root.visible, fov: camera.fov };
    vel.set(0, 0, 0);
    Object.assign(state, { swim: false, glide: false, sit: false, observing: 0 });
    ctx.hero.root.visible = false; // 경기장에서는 따로 만든 모습으로 그린다
    if (me) actors.get(me.id).hero.crown.visible = false;
    document.body.classList.add('in-stones');
    hud = new Hud();
    rest = lastSend = lastTell = done = watch = hudT = rumble = 0; heard = null; finished = rushing = skip = tellNow = false; shown = { count: 9, stage: 1 };
    Object.assign(cam, { yaw: 0, pitch: 0.32, dist: 15, x: me?.body.x ?? 0, z: 4, h: 0, shake: 0, target: 0 });
    lastAt = performance.now();
    heard = { t: null, at: lastAt };
    input.reset();
    hud.hint.textContent = '파란 길의 돌은 뛰어넘고, 붉은 길에서는 비켜요. 도토리 모자가 한 번은 막아 줘요.';
    // 화면이 가려지면 그리기가 멈추므로, 함께 할 때는 계산과 소식만이라도 따로 이어 간다
    timer = setInterval(() => { if (m && online() && performance.now() - lastAt > 350) advance(0, false); }, 250);
  }

  // ── 계산 ───────────────────────────
  function advance(dt, keys = true) {
    const now = performance.now(), real = (now - lastAt) / 1000;
    lastAt = now;
    let step = online() ? clamp(real, 0, 3) : dt; // 함께 할 때는 모두 진짜 시계를 따른다
    if (!judging() && heard.t !== null) {
      const off = heard.t + (now - heard.at) / 1000 - m.t;
      if (Math.abs(off) > 0.6) { m.t += off; } else step *= 1 + clamp(off * 0.6, -0.12, 0.12);
    }
    const yaw = cam.yaw, ax = keys ? input.axis() : { x: 0, y: 0 };
    const inp = { x: -Math.sin(yaw) * ax.y + Math.cos(yaw) * ax.x, z: -Math.cos(yaw) * ax.y - Math.sin(yaw) * ax.x, run: input.run, jump: keys && input.hit('Space'), hold: input.jumpHeld };
    if (inp.jump && (!me || me.outAt !== null) && m.onlyBots) skip = true;
    if (m.t < 0 || m.over) inp.x = inp.z = 0, inp.jump = false;
    rest += step;
    while (rest >= R.TICK) {
      rest -= R.TICK;
      for (const p of m.players) { const a = actors.get(p.id), b = p.body; a.prev.x = b.x; a.prev.z = b.z; a.prev.h = b.h; }
      m.tick(R.TICK, judging());
      if (me && me.outAt === null) {
        R.stepBody(me.body, inp, R.TICK);
        inp.jump = false;
        const a = actors.get(me.id);
        if (me.body.jumped) { sound.jump(); arena.puff(me.body.x, 0.1, me.body.z, 4, { spread: 0.9, size: 0.18 }); }
        if (me.body.fell > 4) { a.hero.land(me.body.fell); sound.land(); arena.puff(me.body.x, 0.1, me.body.z, 6, { spread: 1.5, size: 0.2 }); }
        if (m.touch(me.body, m.t) && m.hurt(me, m.t)) lastSend = lastTell = 0;
      }
      if (judging()) for (const p of m.players) { // 소식이 끊긴 사람은 그 자리에 서 있는 것으로 본다
        if (p.bot || p === me || p.outAt !== null || m.t - (p.last?.t ?? 0) < STALE) continue;
        if (m.touch(p.last?.pose ?? p.body, m.t - STALE, 0.8)) m.hurt(p, m.t - STALE);
      }
    }
    // 컴퓨터끼리만 남으면 잠깐 구경한 뒤 빨리 감는다
    watch = m.onlyBots && !m.over ? watch + step : 0;
    if (judging() && m.onlyBots && !m.over && (skip || watch > 6)) {
      rushing = true;
      const until = performance.now() + 7;
      do m.tick(1 / 60, true); while (!m.over && performance.now() < until);
    }
    if (online()) talk(now);
    if (!judging() && !m.over && (now - heard.at) / 1000 > SILENT) left(referee);
  }

  // ── 통신 ───────────────────────────
  function talk(now) {
    if (me && now - lastSend > (me.outAt === null ? SEND : 0.5) * 1000) { lastSend = now; ctx.send(R.packState(m.t, me)); }
    const key = m.players.map((p) => `${p.hits}${p.outAt}`).join() + m.over;
    if (key !== tellNow) lastTell = 0; // 누가 맞으면 바로 알린다
    if (judging() && now - lastTell > SEND * 1000) { lastTell = now; tellNow = key; ctx.send(R.packReferee(m)); }
  }
  function receive(from, data) {
    if (!m || !Array.isArray(data)) return;
    const p = m.get(from);
    if (!p || p.bot || p.gone || p === me) return;
    if (data[0] === 's') onState(p, R.readState(data));
    else if (data[0] === 'r' && from === referee) onReferee(R.readReferee(data, m.players.length));
  }
  function onState(p, s) {
    const was = p.last;
    if (!s || s.t > m.t + 1.5 || (was && s.t <= was.t)) return;
    // 있을 수 없는 빠르기로 옮겨 가면 옮기지 않은 것으로 본다
    if (was && Math.hypot(s.pose.x - was.pose.x, s.pose.z - was.pose.z) > (s.t - was.t) * 14 + 1) Object.assign(s.pose, { x: was.pose.x, z: was.pose.z });
    p.last = s;
    actors.get(p.id).push(s.t, s.pose);
    if (!judging() || m.over) return;
    while (p.hits < s.hits && m.hurt(p, clamp(s.hitAt, 0, m.t), true)); // 본인이 맞았다고 하면 그대로 믿는다
    for (let t = Math.max(was?.t ?? s.t, s.t - 0.5); t <= s.t; t += 1 / 60) { // 심판은 조금 너그럽게 다시 본다
      const k = was ? clamp((t - was.t) / Math.max(s.t - was.t, 1e-3), 0, 1) : 1, a = was?.pose ?? s.pose;
      if (m.touch({ x: lerp(a.x, s.pose.x, k), z: lerp(a.z, s.pose.z, k), h: lerp(a.h, s.pose.h, k) }, t, 0.8)) { m.hurt(p, t); break; }
    }
  }
  function onReferee(d) {
    if (!d || m.over) return;
    heard = { t: d.t, at: performance.now() };
    const end = d.endAt !== null;
    m.players.forEach((p, i) => {
      const e = d.list[i];
      if (p === me) while (p.hits < e.hits && m.hurt(p, e.hitAt, true)); else if (e.hits > p.hits) { p.hits = e.hits; p.hitAt = e.hitAt; }
      if (end || e.outAt !== null) p.outAt = e.outAt;
      if (e.gone && p !== me) p.gone = true;
      if (p.bot && e.pose) actors.get(p.id).push(d.t, e.pose);
    });
    if (end) { m.over = true; m.endAt = d.endAt; }
  }
  function left(id) {
    const p = m?.get(id);
    if (!p || p.bot || p.gone || p === me) return;
    m.leave(id);
    if (!m.over) hud.say(`${p.name}, 경기장을 나갔어요`);
    if (id !== referee) return;
    // 심판이 나가면 참여자 순서에서 다음 사람이 이어받는다. 모두 같은 순서를 알고 있어 따로 정하지 않아도 된다.
    referee = m.players.find((o) => !o.bot && !o.gone)?.id ?? ctx.me;
    heard = { t: null, at: performance.now() };
    m.lone = null; lastTell = 0;
    if (!judging()) return;
    for (const b of m.players) {
      const pose = b.bot && actors.get(b.id).buf.at(-1);
      if (pose) Object.assign(b.body, R.newBody(pose.x, pose.z), { h: pose.h, vh: pose.vh, yaw: pose.yaw, grounded: pose.grounded });
    }
    for (const a of actors.values()) if (a.p.bot) a.buf.length = 0;
  }

  // ── 그리기 ───────────────────────────
  function event(kind, s) {
    if (kind === 'warn') { sound.puff(260, 0.25, 0.05); if (s.fresh && !m.over) hud.say(R.KINDS[s.kind].hint, '', 2.6); }
    if (kind === 'go') sound.puff(s.r > 2 ? 70 : 150 - s.r * 40, s.r > 2 ? 1.6 : 0.5, s.r > 2 ? 0.5 : 0.1 + s.r * 0.06);
    if (kind === 'split') { sound.puff(700, 0.14, 0.3); sound.puff(180, 0.3, 0.25); }
    if (kind === 'land') sound.puff(240, 0.1, 0.07);
  }
  function drawActor(a, dt, alpha) {
    const p = a.p, local = p === me || (p.bot && judging()), t = m.t;
    let b = a.now;
    if (local) {
      const q = p.body;
      Object.assign(b, { x: lerp(a.prev.x, q.x, alpha), z: lerp(a.prev.z, q.z, alpha), h: lerp(a.prev.h, q.h, alpha), yaw: q.yaw, speed: q.speed, vh: q.vh, grounded: q.grounded });
    } else if (p.outAt === null) b = a.sample(t - DELAY);

    if (a.hits < p.hits) { // 방금 맞았다
      a.hits = p.hits;
      arena.puff(b.x, b.h + 1.4, b.z, 9, { spread: 3, up: 4, size: 0.16, color: '#c79a6c', fall: 10 });
      sound.puff(320, 0.2, p === me ? 0.45 : 0.18);
      if (p === me) { hud.hit(); cam.shake = 0.5; }
      if (p.outAt === null) { a.hero.play(WOW); if (p === me) hud.say('모자가 벗겨졌어요!', '한 번 더 맞으면 탈락이에요', 2); }
    }
    a.cap.visible = p.hits < 1;
    if (p.outAt !== null && a.out === null) {
      a.out = 0;
      if (!p.gone && !m.over) {
        const at = m.standings().find((o) => o.p === p).place;
        if (p === me) hud.say(`탈락! ${at}등`, m.alive.length ? '남은 사람을 구경해요. A, D로 볼 사람을 바꿔요' : '', 3.4, true);
        else hud.say(`${p.name} 탈락, ${at}등`);
        sound.tone(p === me ? 420 : 340, { dur: 0.45, vol: 0.09, type: 'triangle', to: 150 });
      }
    }
    const h = a.hero, root = a.root;
    a.spin.rotation.x = damp(a.spin.rotation.x, 0, 12, dt);
    h.root.visible = true;
    if (a.out !== null) {
      const was = a.out; a.out += dt;
      const fly = p.gone ? 0 : 1.15;
      if (a.out < fly) { // 돌에 튕겨 날아간다
        const k = a.out;
        place(root.position, b.x, b.z + k * 7, Math.max(0, b.h + 8.5 * k - 8 * k * k));
        a.spin.rotation.x = calm.matches ? 0.6 : k * 11;
        h.update(dt, { speed: 0, vy: 4, yaw: a.yaw, grounded: false, calm: calm.matches });
      } else {
        const x = -R.HALF_W - 3.8, z = -1.8 + a.i * 2.2, yaw = Math.PI / 2 - 0.25;
        if (was < fly || (fly === 0 && was === 0)) {
          if (fly) arena.puff(b.x, 1, b.z + fly * 7, 10, { spread: 2.4, size: 0.4 });
          arena.puff(x, 1.2, z, 8, { spread: 1.6, size: 0.34 });
          a.spin.rotation.x = 0;
        }
        root.visible = !p.gone;
        place(root.position, x, z, 0.98);
        h.root.rotation.y = a.yaw = yaw;
        h.update(dt, { speed: 0, vy: 0, yaw, grounded: true, sit: !h.em, calm: calm.matches });
      }
    } else {
      if (m.over) { // 끝나면 멈춰 서서 앞을 본다
        a.rest ??= { h: b.h, yaw: a.yaw };
        a.rest.h = damp(a.rest.h, 0, 12, dt); a.rest.yaw += wrapAngle(0.25 - a.rest.yaw) * (1 - Math.exp(-7 * dt));
        Object.assign(b, { h: a.rest.h, yaw: a.rest.yaw, speed: 0, vh: 0, grounded: true });
      }
      place(root.position, b.x, b.z, b.h);
      a.yaw += wrapAngle(b.yaw - a.yaw);
      h.root.rotation.y = a.yaw;
      if (!local) { if (b.grounded && a.air < -4) h.land(-a.air); a.air = b.grounded ? 0 : Math.min(a.air, b.vh); }
      const fresh = m.over ? 9 : t - p.hitAt;
      if (p.hits && fresh < R.SAFE) { h.root.visible = Math.floor(fresh * 9) % 2 === 0 || fresh < 0.3; if (fresh < 0.45) a.spin.rotation.x = -0.5; }
      const stepped = h.update(dt, { speed: b.speed, vy: b.vh, yaw: a.yaw, grounded: b.grounded, calm: calm.matches });
      if (stepped && b.speed > 5) arena.puff(b.x, 0.08, b.z, 1, { spread: 0.4, up: 0.6, size: 0.13 });
      if (stepped && p === me) sound.footstep(false);
    }
    if (a.tag) {
      const size = clamp(camera.position.distanceTo(root.getWorldPosition(_v)) * 0.075, 0.75, 4);
      a.tag.scale.set(size * 1.6, size * 0.5, 1);
      a.tag.position.y = 2.2 + size * 0.2;
    }
    return b;
  }

  function look(dt) {
    const l = input.look;
    cam.yaw = clamp(cam.yaw - l.x * 0.0042, -0.8, 0.8);
    cam.pitch = clamp(cam.pitch + l.y * 0.0034, 0.18, 0.95);
    cam.dist = clamp(cam.dist + l.zoom, 8, 19);
    let to = me && (me.outAt === null || actors.get(me.id).out < 1.1) ? actors.get(me.id) : null, close = false;
    if (!to) {
      const list = m.alive;
      if (list.length) {
        if (input.hit('KeyA') || input.hit('ArrowLeft')) cam.target--;
        if (input.hit('KeyD') || input.hit('ArrowRight')) cam.target++;
        to = actors.get(list[((cam.target % list.length) + list.length) % list.length].id);
      }
    }
    if (m.over) { to = actors.get(m.standings()[0].p.id); close = true; }
    const root = to ? to.root.position : place(_v, 0, 3);
    const y = close ? root.y : root.y - (to?.now.h ?? 0) * (to?.out === null ? 0.75 : 0); // 뛰어도 화면은 조금만 따라간다
    const rate = me?.outAt === null && !m.over ? 9 : 4;
    cam.x = damp(cam.x, close ? root.x : root.x * 0.8, rate, dt); cam.z = damp(cam.z, root.z, rate, dt); cam.h = damp(cam.h, y, rate, dt);
    cam.zoom = damp(cam.zoom ?? 1, close ? 0.5 : 1, 3, dt);
    const d = cam.dist * cam.zoom, cp = Math.cos(cam.pitch), ahead = close ? 0 : 4;
    _at.set(cam.x, cam.h + 1 + ahead * 0.3, cam.z - ahead);
    _eye.set(_at.x + Math.sin(cam.yaw) * cp * d, _at.y + Math.sin(cam.pitch) * d, _at.z + Math.cos(cam.yaw) * cp * d);
    cam.shake = damp(cam.shake, 0, 5, dt);
    const s = calm.matches ? 0 : Math.max(cam.shake * 0.35, rumble * 0.07);
    if (s > 0.002) _eye.add(_v.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, 0));
    camera.position.copy(_eye).add(group.position);
    camera.lookAt(_at.add(group.position));
    if (camera.view?.enabled) camera.clearViewOffset();
    camera.fov = camera.aspect < 1 ? 68 : FOV;
    camera.updateProjectionMatrix();
  }

  function update(dt) {
    if (!m) return;
    advance(dt);
    const t = m.t, alpha = clamp(rest / R.TICK, 0, 1), count = Math.ceil(-t);
    if (t < 0 && count !== shown.count) { shown.count = count; if (count <= 3) { hud.say(String(count), '', 1.1, true); sound.tone(440, { dur: 0.16, vol: 0.09, type: 'triangle' }); } else hud.say('굴러오는 돌 피하기', '끝까지 버티면 1등!', 1.2); }
    if (t >= 0 && !shown.go) { shown.go = true; hud.say('출발!', '', 1, true); sound.tone(880, { dur: 0.4, vol: 0.1, type: 'triangle' }); }
    if (m.stage > shown.stage) { shown.stage = m.stage; if (!m.over && !rushing) hud.say(`${m.stage}단계`, '돌이 더 빠르고 많아져요', 1.6); }
    if (rushing && !shown.rush && !m.over) { shown.rush = true; hud.say('빨리 감는 중', '컴퓨터끼리 순위를 가리고 있어요', 9); }
    hud.hint.classList.toggle('off', t > 7 && !(m.onlyBots && !rushing && !m.over && judging()));
    if (me?.outAt != null && m.onlyBots) hud.hint.textContent = 'Space를 누르면 바로 결과를 볼 수 있어요.';

    const bodies = [];
    for (const a of actors.values()) { const b = drawActor(a, dt, alpha); if (a.out === null) bodies.push(b); }
    let stones = m.track.update(t);
    if (m.over) { // 남은 돌은 먼지가 되어 사라진다
      if (!done) for (const s of stones) if (t > s.go && t < s.end) for (const q of R.partsAt(s, t)) arena.puff(q.x, q.h + q.r, q.z, 5, { spread: 1.5 + q.r, size: 0.25 + q.r * 0.2 });
      stones = [];
    }
    arena.update(dt, t, stones, bodies, event);
    rumble = damp(rumble, stones.some((s) => s.kind === 'giant' && t > s.go && t < s.end) ? 1 : 0, 4, dt);

    if (m.over) {
      if (!done) {
        const top = m.standings().filter((o) => o.place === 1).map((o) => o.p);
        for (const p of top) actors.get(p.id).hero.play(DANCE);
        hud.say(top.includes(me) ? (m.players.length > 1 ? '1등! 끝까지 버텼어요' : '잘 버텼어요!') : `${top.map((p) => p.name).join(', ')} 1등!`, `${m.endAt.toFixed(1)}초`, 9, true);
        sound.found();
      }
      done += dt;
      if (done > 3.4 && !finished) { finished = true; hud.banner.classList.remove('on'); ctx.finish(m.ranking()); if (!m) return; }
    }

    // 햇빛 그림자와 다른 곳에 보내는 위치가 따라오도록 내 자리를 알려 준다
    const mine = me ? actors.get(me.id) : null, spot = mine?.root.position ?? place(_v, 0, 3);
    state.view.copy(spot).add(group.position); state.pos.copy(state.view);
    if (mine) Object.assign(state, { yaw: mine.yaw, viewYaw: mine.yaw, speed: mine.out === null ? me.body.speed : 0, grounded: mine.out !== null || me.body.grounded });

    look(dt);
    hud.tick(dt);
    if ((hudT -= dt) <= 0) { hudT = 0.1; hud.draw(m, ctx.me, new Map([...actors].map(([id, a]) => [id, a.color]))); }
  }

  function stop() {
    clearInterval(timer);
    group.removeFromParent();
    if (m) {
      for (const a of actors.values()) a.dispose();
      actors.clear();
      hud.dispose();
      document.body.classList.remove('in-stones');
      const { pos, view, heroOn, fov, ...rest } = before;
      state.pos.copy(pos); state.view.copy(view); state.vel.set(0, 0, 0);
      Object.assign(state, rest);
      ctx.hero.root.visible = heroOn;
      camera.fov = fov; camera.updateProjectionMatrix();
      input.reset();
    }
    m = me = hud = null;
    arena?.dispose();
    arena?.group.removeFromParent();
    arena = null;
  }

  // debug는 시험용 실행기만 쓴다
  return { group, start, update, receive, left, stop, get debug() { return { match: m, me, referee, actors, cam, arena }; } };
}

export default { id: 'stones', name: '굴러오는 돌 피하기', line: '비탈을 굴러 내려오는 돌을 피해 끝까지 버텨요', maxPlayers: 4, create };
