import * as THREE from 'three';
import { paint, toon, rng, damp, dampAngle, clamp, smoothstep } from './util.js';
import { Bubble } from './emotes.js';
import { G, TOP, PLAN, RIVERS, ZONES, PARK, along, asphalt, road, riverLevel, lotFree } from './town-plan.js';
import { SPOTS } from './town.js';
import { Traffic } from './town-cars.js';
import { person, solidOf, WALKERS, KEEPERS, SELLERS } from './town-people.js';

// 신설동 골목을 돌아다니는 것들: 이웃, 고양이, 새, 그리고 자동차. 이웃의 모습과 말은 town-people.js에 있다.
const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d), cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n), cone = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n);
const INK = '#2d2a33';

function cat(F, T, W, stripe, scarf) {
  const g = new THREE.Group();
  const body = solidOf([paint(ball(), F, { p: [0, 0.3, -0.02], s: [0.17, 0.18, 0.33], top: T }), paint(ball(), W, { p: [0, 0.25, 0.12], s: [0.13, 0.15, 0.2] }), ...[[-0.09, 0.2], [0.09, 0.2], [-0.09, -0.2], [0.09, -0.2]].map(([x, z]) => paint(cyl(0.045, 0.045, 0.22, 7), W, { p: [x, 0.1, z] })), ...(stripe ? [-0.14, 0, -0.27].map((z) => paint(new THREE.TorusGeometry(0.165, 0.022, 5, 14, Math.PI), stripe, { p: [0, 0.32, z] })) : [])]);
  const head = solidOf([paint(ball(), F, { s: [0.2, 0.17, 0.17], top: T }), paint(ball(), W, { p: [0, -0.05, 0.1], s: [0.1, 0.07, 0.08] }), paint(ball(1), '#e0705d', { p: [0, -0.01, 0.175], s: 0.02 }), ...[-1, 1].flatMap((s) => [paint(cone(0.07, 0.14, 4), F, { p: [s * 0.12, 0.17, 0], r: [0, 0.78, -s * 0.2] }), paint(ball(1), INK, { p: [s * 0.08, 0.03, 0.155], s: 0.024 })]), ...(scarf ? [paint(new THREE.TorusGeometry(0.13, 0.035, 6, 16), scarf, { p: [0, -0.13, -0.03], r: [1.4, 0, 0] })] : [])]);
  head.position.set(0, 0.52, 0.3);
  const tail = solidOf([paint(new THREE.CapsuleGeometry(0.035, 0.34, 4, 8), F, { p: [0, 0.2, 0], top: stripe ?? T })]);
  tail.position.set(0, 0.36, -0.32);
  g.add(body, head, tail);
  return Object.assign(g, { head, tail });
}
/** 작은 새: 참새, 비둘기, 까치. c 몸, top 등, belly 배 */
function bird(c, top, belly, { tail = 0.16, size = 1, head = c, beak = '#f0a04b' } = {}) {
  const g = new THREE.Group(), body = solidOf([paint(ball(), c, { p: [0, 0.2, 0], s: [0.14, 0.13, 0.22], top }), paint(ball(), belly, { p: [0, 0.165, 0.05], s: [0.115, 0.1, 0.17] }), paint(ball(1), top, { p: [0, 0.22, -0.2 - tail * 0.6], s: [0.06, 0.028, tail], r: [0.22, 0, 0] }), ...[-1, 1].map((s) => paint(cyl(0.012, 0.012, 0.12, 5), '#c98a50', { p: [s * 0.055, 0.05, 0] }))]);
  const h = solidOf([paint(ball(), head, { p: [0, 0.08, 0.05], s: 0.1, top }), paint(ball(1), belly, { p: [0, 0.05, 0.09], s: [0.07, 0.05, 0.065] }), paint(cone(0.028, 0.09), beak, { p: [0, 0.075, 0.17], r: [Math.PI / 2, 0, 0] }), ...[-1, 1].map((s) => paint(ball(1), INK, { p: [s * 0.07, 0.11, 0.1], s: 0.018 }))]);
  h.position.set(0, 0.25, 0.13);
  const wings = [-1, 1].map((s) => { const w = solidOf([paint(ball(1), top, { p: [s * 0.18, 0, -0.03], s: [0.2, 0.02, 0.11] })]); w.position.set(s * 0.09, 0.26, 0); w.rotation.z = -s * 1.25; return w; });
  g.add(body, h, ...wings); g.scale.setScalar(size);
  return Object.assign(g, { head: h, wings });
}
function heron() {
  const g = new THREE.Group(), c = '#a9b6c6', w = '#f6f4ee';
  const body = solidOf([paint(ball(), c, { p: [0, 0.98, -0.05], s: [0.17, 0.19, 0.38], r: [0.28, 0, 0], top: '#c9d3de' }), paint(ball(1), '#7f8ba0', { p: [0, 0.86, -0.4], s: [0.09, 0.07, 0.2], r: [0.5, 0, 0] }), paint(ball(), w, { p: [0, 0.98, 0.18], s: [0.12, 0.16, 0.18] }), paint(cyl(0.02, 0.02, 0.86, 6), '#d9a35c', { p: [0.05, 0.42, 0] }), paint(cyl(0.02, 0.02, 0.36, 6), '#d9a35c', { p: [-0.06, 0.72, 0.1], r: [0.9, 0, 0] }), paint(cyl(0.02, 0.02, 0.3, 6), '#d9a35c', { p: [-0.06, 0.55, 0.12], r: [-0.8, 0, 0] })]);
  const neck = solidOf([paint(new THREE.CapsuleGeometry(0.055, 0.34, 4, 8), w, { p: [0, 0.16, 0.05], r: [0.35, 0, 0] }), paint(new THREE.CapsuleGeometry(0.05, 0.26, 4, 8), w, { p: [0, 0.44, 0.07], r: [-0.2, 0, 0] }), paint(ball(), w, { p: [0, 0.62, 0.08], s: [0.085, 0.085, 0.12] }), paint(ball(1), '#40394a', { p: [0, 0.68, -0.04], s: [0.03, 0.025, 0.17], r: [0.35, 0, 0] }), paint(cone(0.03, 0.34, 7), '#f0b04b', { p: [0, 0.6, 0.33], r: [Math.PI / 2 + 0.05, 0, 0] }), ...[-1, 1].map((s) => paint(ball(1), INK, { p: [s * 0.065, 0.64, 0.14], s: 0.018 }))]);
  neck.position.set(0, 1.06, 0.24);
  g.add(body, neck);
  return Object.assign(g, { neck });
}
const duck = (small) => { const c = small ? '#f2d06a' : '#b08a62', t = small ? '#ffeaa6' : '#d6b78c'; const m = solidOf([paint(ball(), c, { p: [0, 0.1, 0], s: [0.17, 0.13, 0.26], top: t }), paint(ball(), small ? '#ffeaa6' : '#4f8f6a', { p: [0, 0.33, 0.19], s: 0.11, top: small ? '#fff6cf' : '#7fbf94' }), paint(ball(1), '#f0a04b', { p: [0, 0.31, 0.32], s: [0.05, 0.022, 0.07] }), paint(cone(0.08, 0.16, 5), t, { p: [0, 0.18, -0.26], r: [-1, 0, 0] }), ...[-1, 1].map((s) => paint(ball(1), INK, { p: [s * 0.075, 0.37, 0.26], s: 0.017 }))]); if (small) m.scale.setScalar(0.55); return m; };

/** 이웃이 걸어도 되는 구간. 큰길은 보도, 골목은 가장자리 */
function beat(id, side) {
  const q = road(id), off = side * (q.walk ? q.hw + q.walk - 0.75 : q.hw * 0.52), n = Math.floor(q.len), ok = [];
  for (let s = 0; s <= n; s++) {
    const p = along(q, s, off);
    ok.push(asphalt(p.x, p.z) > 0.7 && Math.hypot(p.x, p.z) < 274 && riverLevel(p.x, p.z) > 1 && lotFree(p.x, p.z, 0.25) && PLAN.keep.every(([a, b, r]) => r < 2.8 || Math.hypot(p.x - a, p.z - b) > r - 1.2));
  }
  let best = [0, 0], from = null;
  ok.forEach((v, s) => { if (v && from === null) from = s; if ((!v || s === n) && from !== null) { if (s - from > best[1] - best[0]) best = [from, s]; from = null; } });
  return { q, off, a: best[0] + 0.6, b: best[1] - 0.6 };
}

export class TownCritters {
  constructor(terrain, colliders) {
    this.T = terrain; this.col = colliders; this.group = new THREE.Group();
    this.neighbor = null;
    const add = (o) => { this.group.add(o); return o; }, r = rng(41);
    this.traffic = new Traffic(colliders); add(this.traffic.group);

    // ── 이웃 ──
    this.people = [];
    const join = (name, kind, wear, lines, call, more) => { const kid = wear.startsWith('kid'), m = add(person(kind, wear, kid ? 0.78 : wear === 'grandma' ? 0.92 : 1)); const p = { name, m, lines, call, line: -1, yaw: 0, ph: r() * 6, wait: r() * 3, hush: 4 + r() * 14, look: 0, step: 0, tall: (kid ? 1.35 : 1.75) + (kind === 'rabbit' ? 0.25 : 0), ...more }; this.people.push(p); return p; };
    for (const [name, kind, wear, id, side, lines] of WALKERS) {
      const b = beat(id, side), long = Math.min(b.b, b.a + 90);
      if (long - b.a > 5) join(name, kind, wear, lines, null, { walk: { ...b, b: long }, s: b.a + r() * (long - b.a), dir: r() < 0.5 ? 1 : -1, v: wear === 'jogger' ? 3.2 : wear.startsWith('grand') ? 0.8 : 1.05 + r() * 0.5, side: 0 });
    }
    const stand = (p, x, z, yaw, y = null) => { p.home = yaw; p.yaw = yaw; p.m.position.set(x, y ?? this.T.heightAt(x, z), z); if (y === null) colliders.add(x, z, 0.3, p.m.position.y + 1.4); };
    for (const [name, kind, wear, at, lines, call] of KEEPERS) {
      const [what, arg] = at.split(':'), p = () => join(name, kind, wear, lines, call);
      if (what === 'door') { const b = PLAN.buildings.find((o) => o.door?.id === arg); if (b) { const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), u = 3.75, v = b.d / 2 + 0.75; stand(p(), b.x + u * cs + v * sn, b.z - u * sn + v * cs, b.yaw - 0.35); } }
      else if (what === 'cart') { const c = PLAN.carts.find((o) => o.kind === arg), v = arg === 'bungeo' ? -1.05 : -1; stand(p(), c.x + Math.sin(c.yaw) * v, c.z + Math.cos(c.yaw) * v, c.yaw, TOP); }
      else if (what === 'janggi') { const v = Number(arg) * 1.15, y = SPOTS['town-janggi'].y; stand(p(), PARK.pavilion[0] + Math.sin(0.2) * v, PARK.pavilion[1] + Math.cos(0.2) * v, 0.2 + (v > 0 ? Math.PI : 0), y - 0.16); this.people.at(-1).sit = true; }
      else if (what === 'stop') { const s = PLAN.stops[Number(arg)], u = 1; stand(p(), s.x + u * Math.cos(s.yaw) + 0.35 * Math.sin(s.yaw), s.z - u * Math.sin(s.yaw) + 0.35 * Math.cos(s.yaw), s.yaw, TOP); }
      else if (what === 'hanok') { const { x, z } = ZONES.hanok; stand(p(), x + 3.4, z - 1.5, 0, this.T.heightAt(x, z) + 0.72); this.people.at(-1).sit = true; }
      else { const [x, z, yaw] = arg.split(',').map(Number); stand(p(), x, z, yaw); }
    }
    const goods = Object.keys(SELLERS);
    for (const [x, z, face, kind] of SPOTS.sellers) { const [name, a, w, lines, call] = SELLERS[kind]; stand(join(name, a, w, lines, call), x, z, face); }
    SPOTS.yard.forEach(([x, z, yaw], i) => { const [name, a, w, lines, call] = SELLERS[goods[(i * 3 + 1) % 8]]; stand(join(name, a, w, lines, call), x - Math.sin(yaw) * 2.1, z - Math.cos(yaw) * 2.1, yaw); });

    // ── 고양이 ──
    const poles = PLAN.poles.flat().filter((p) => Math.hypot(p.x + 137, p.z - 66) < 34).sort((a, b) => a.x - b.x);
    this.cats = [
      { m: add(cat('#e8a765', '#f6cf9a', '#fff8ea', '#c9824a', '#d65f4c')), stops: poles.length > 1 ? poles.map((p) => [p.x + Math.sin(p.yaw) * -0.7, p.z + Math.cos(p.yaw) * -0.7]) : [[-137, 76], [-130, 78]] },
      { m: add(cat('#4f4a58', '#7b7488', '#fff8ea', null, '#7cc2ac')), stops: [[2, 74], [5, 80], [-6, 78], [-7, 72], [3, 71]] },
      { m: add(cat('#f3ead9', '#ffffff', '#ffffff', '#c9a98c', '#5570b5')), stops: [[5, 9], [-4, 6], [2, 3.5], [8, 5]].map(([u, v]) => [ZONES.hanok.x + u, ZONES.hanok.z + v]) },
    ].map((c) => { c.m.position.set(c.stops[0][0], G, c.stops[0][1]); c.m.scale.setScalar(1.12); return { ...c, at: 0, dir: 1, wait: 1, yaw: 0, o: 0 }; });

    // ── 새 ──
    const sparrow = () => bird('#a5795a', '#c99a6b', '#fbf1dc', { size: 0.72, tail: 0.1, head: '#8a5240', beak: '#5a4a50' }), pigeon = (i) => bird(['#9aa5b8', '#b3a9b8', '#d9d3cc'][i % 3], ['#c3ccd8', '#d3cad6', '#f3efe8'][i % 3], ['#8a86ae', '#a9c2b8', '#efe8df'][i % 3], { beak: '#f5b27a' });
    const bun = PLAN.buildings.find((b) => b.door?.id === 'town-bunsik'), bx = bun ? bun.x + Math.sin(bun.yaw) * (bun.d / 2 + 2.6) : 52, bz = bun ? bun.z + Math.cos(bun.yaw) * (bun.d / 2 + 2.6) : 41;
    this.flock = [[sparrow, 7, bx, bz, 2], [pigeon, 8, -2, 75, 3.6], [sparrow, 6, ZONES.hanok.x + 4, ZONES.hanok.z + 4.5, 2.4], [pigeon, 5, ZONES.school.x, ZONES.school.z + 14, 5]].flatMap(([make, n, x, z, R]) => Array.from({ length: n }, (_, i) => { const b = { m: add(make(i)), x, z, R, yaw: r() * 6, wait: r() * 3, o: r() * 9, fly: 0, go: 0 }; this.#perch(b, b.m.position); return b; }));
    const hz = ZONES.hanok, wire = SPOTS.poles.reduce((a, b) => (Math.hypot(b[0] - hz.x, b[2] - hz.z) < Math.hypot(a[0] - hz.x, a[2] - hz.z) ? b : a));
    this.magpies = [0, 1].map((i) => { const m = add(bird('#40394a', '#5f6a90', '#fffaf0', { size: 1.25, tail: 0.3, beak: '#40394a' })); m.position.set(wire[0] + (i ? 0.55 : -0.1), wire[1] - (i ? 0.02 : 0), wire[2] + (i ? 0.2 : 0)); return { m, yaw: i ? 2.4 : 0.6, o: i * 3 }; });
    const [sb] = RIVERS, hp = along(sb, sb.len * 0.7, 1.9);
    this.heron = add(heron()); this.heron.position.set(hp.x, -0.3, hp.z); this.heron.rotation.y = Math.atan2(hp.tx, hp.tz) + 2.4; this.heron.scale.setScalar(1.1);
    this.ducks = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ m: add(duck(i % 4 > 0)), river: RIVERS[i > 3 ? 1 : 0], base: RIVERS[i > 3 ? 1 : 0].len * (i > 3 ? 0.48 : 0.62), k: i % 4 }));
    // 멀리 도는 새 떼
    const bm = toon({ color: '#fffaf0', side: THREE.DoubleSide }), wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, 0, 0, -0.2, 1.05, 0, -0.16], 3)); wing.computeVertexNormals();
    this.birds = Array.from({ length: 9 }, (_, i) => { const g = add(new THREE.Group()), b = new THREE.Mesh(ball(1), bm), l = new THREE.Mesh(wing, bm), q = new THREE.Mesh(wing, bm); b.scale.set(0.12, 0.1, 0.36); q.scale.x = -1; g.add(b, l, q); g.userData = { l, q, k: i, o: i * 0.8 }; return g; });

    const { sellers, yard, poles: _, ...fixed } = SPOTS;
    this.live = { ...fixed, 'town-cat': this.cats[0].m.position, 'town-magpie': this.magpies[0].m.position, 'town-heron': this.heron.position };
  }
  #perch(b, out) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * b.R; out.set(b.x + Math.cos(a) * d, 0, b.z + Math.sin(a) * d); out.y = this.T.heightAt(out.x, out.z); return out; }
  #say(p, text) { (p.bubble ??= new Bubble(p.m)).say(text); }
  /** 앞에 있는 이웃에게 말을 건다 */
  talk(sound) {
    const p = this.neighbor;
    if (!p) return;
    p.line = (p.line + 1) % p.lines.length;
    this.#say(p, p.lines[p.line]);
    p.wait = Math.max(p.wait, 5); p.hush = 16; p.nod = 1;
    const base = 300 + (p.tall < 1.7 ? 160 : 0) + (p.name.length % 4) * 28;
    for (let i = 0; i < 4; i++) sound.tone(base * [1, 1.19, 0.94, 1.12][(i + p.line) % 4], { at: i * 0.09, dur: 0.1, vol: 0.05, type: 'triangle' });
    this.sound = sound;
  }

  update(dt, t, player, night) {
    const me = player;
    this.traffic.update(dt, t, me, night, this.sound);
    let best = null, bd = 2.15;
    for (const p of this.people) {
      const { m } = p, w = p.walk;
      let x = m.position.x, z = m.position.z, walking = false, face = p.home;
      if (w) {
        const at = along(w.q, p.s, w.off), gap = Math.hypot(at.x - me.x, at.z - me.z);
        if (gap > 135 && m.visible === false) { p.s = clamp(p.s + p.dir * p.v * dt, w.a, w.b); if (p.s === w.a || p.s === w.b) p.dir *= -1; m.position.set(at.x, TOP, at.z); continue; }
        if (p.wait > 0) p.wait -= dt;
        else { walking = true; p.s += p.dir * p.v * dt; if (p.s < w.a || p.s > w.b) { p.s = clamp(p.s, w.a, w.b); p.dir *= -1; p.wait = 0.6 + Math.random() * 2; } else if (Math.random() < dt * 0.04) p.wait = 1.5 + Math.random() * 3; }
        const q = along(w.q, p.s, w.off);
        x = q.x; z = q.z; face = Math.atan2(q.tx * p.dir, q.tz * p.dir);
      }
      const dx = me.x - x, dz = me.z - z, gap = Math.hypot(dx, dz), y = w ? this.T.heightAt(x, z) : m.position.y, level = Math.abs(me.y - y) < 1.6;
      m.visible = gap < 70;
      if (!m.visible) { m.position.x = x; m.position.z = z; continue; }
      const near = gap < 2.7 && level;
      if (w && near) { p.wait = Math.max(p.wait, 0.5); walking = false; }
      if (near) face = Math.atan2(dx, dz);
      p.yaw = dampAngle(p.yaw, face, near ? 7 : 5, dt);
      p.step = damp(p.step, walking ? 1 : 0, 10, dt); p.ph += dt * (4.5 + p.v * 3 || 7);
      p.nod = Math.max(0, (p.nod ?? 0) - dt * 0.9);
      const sw = Math.sin(p.ph) * p.step, [a, b] = m.userData.legs;
      a.rotation.x = p.sit ? -1.35 : sw * 0.75; b.rotation.x = p.sit ? -1.35 : -sw * 0.75;
      m.userData.body.rotation.set(Math.sin(p.nod * 9) * 0.07 * p.nod, 0, sw * 0.045);
      m.userData.body.scale.y = 1 + Math.sin(t * 2.1 + p.ph * 0.1) * 0.012 * (1 - p.step);
      m.position.set(x, y + Math.abs(Math.cos(p.ph)) * 0.05 * p.step, z);
      m.rotation.y = p.yaw;
      if (gap < bd && level) { best = p; bd = gap; }
      // 가게 앞을 지나면 먼저 말을 건넨다
      p.hush -= dt;
      if (p.call && p.hush < 0 && gap < 8 && gap > 2.3 && level) { p.hush = 22 + Math.random() * 20; this.#say(p, p.call); }
      p.bubble?.update(dt, p.tall, gap + 6, false);
    }
    this.neighbor = best;

    for (const c of this.cats) {
      const p = c.m.position, [tx, tz] = c.stops[c.at], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), near = Math.hypot(me.x - p.x, me.z - p.z);
      if (c.wait > 0) c.wait -= dt;
      else if (d < 0.2) { c.wait = 2 + Math.random() * 5; if (c.at + c.dir < 0 || c.at + c.dir >= c.stops.length) c.dir *= -1; c.at += c.dir; }
      else if (near > 0.9) { p.x += (dx / d) * dt * 0.95; p.z += (dz / d) * dt * 0.95; c.yaw = Math.atan2(dx, dz); c.o += dt * 9; }
      const h = this.T.heightAt(p.x, p.z);
      p.y = h + (c.wait > 0 ? 0 : Math.abs(Math.sin(c.o)) * 0.035);
      c.m.rotation.y = dampAngle(c.m.rotation.y, c.wait > 0 && near < 3 ? Math.atan2(me.x - p.x, me.z - p.z) : c.yaw, 5, dt);
      c.m.tail.rotation.set(-0.35, 0, Math.sin(t * 2.2 + c.at) * 0.35);
      c.m.head.rotation.y = c.wait > 0 ? Math.sin(t * 0.8) * 0.5 : 0;
      c.m.visible = near < 60;
    }

    for (const b of this.flock) {
      const { m } = b, near = Math.hypot(m.position.x - me.x, m.position.z - me.z);
      m.visible = near < 45;
      if (!m.visible) continue;
      if (b.fly > 0) {
        b.fly = Math.max(0, b.fly - dt / 1.4);
        const k = smoothstep(0, 1, 1 - b.fly);
        m.position.lerpVectors(b.from, b.to, k); m.position.y += Math.sin(k * Math.PI) * 2.2;
        m.wings.forEach((w, i) => { w.rotation.z = Math.sin(t * 38 + b.o) * 0.95 * (i ? 1 : -1); });
      } else {
        if (near < 1.9 && Math.abs(me.y - m.position.y) < 2) { b.fly = 1; b.from = m.position.clone(); b.to = new THREE.Vector3(); for (let i = 0; i < 6; i++) { this.#perch(b, b.to); if (Math.hypot(b.to.x - me.x, b.to.z - me.z) > 2.4) break; } b.yaw = Math.atan2(b.to.x - b.from.x, b.to.z - b.from.z); }
        b.wait -= dt;
        if (b.wait < 0) { b.wait = 1 + Math.random() * 3; b.yaw += (Math.random() - 0.5) * 2.4; b.go = Math.random() < 0.55 ? 0.7 : 0; }
        let hop = 0;
        if (b.go > 0) { b.go -= dt; const x = m.position.x + Math.sin(b.yaw) * dt * 0.55, z = m.position.z + Math.cos(b.yaw) * dt * 0.55; if (Math.hypot(x - b.x, z - b.z) < b.R) { m.position.x = x; m.position.z = z; hop = Math.abs(Math.sin(t * 16)) * 0.05; } }
        m.position.y = this.T.heightAt(m.position.x, m.position.z) + hop;
        const peck = b.go > 0 ? 0 : Math.max(0, Math.sin(t * 6 + b.o * 7)) * (Math.sin(t * 0.7 + b.o) > -0.2 ? 1 : 0);
        m.head.rotation.x = peck * 0.9; m.head.position.y = 0.25 - peck * 0.11;
        m.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * 1.25; });
      }
      m.rotation.y = dampAngle(m.rotation.y, b.yaw, 7, dt);
    }
    for (const g of this.magpies) { g.m.rotation.y = g.yaw + (Math.sin(t * 0.5 + g.o) > 0.3 ? 0.9 : 0) + Math.sin(t * 0.9 + g.o) * 0.1; g.m.head.rotation.y = Math.sin(t * 1.3 + g.o) * 0.6; g.m.head.rotation.x = Math.max(0, Math.sin(t * 7 + g.o)) * (Math.sin(t * 0.4 + g.o) > 0.6 ? 0.5 : 0); }
    this.heron.neck.rotation.y = Math.sin(t * 0.35) * 0.5; this.heron.neck.rotation.x = Math.sin(t * 0.21) * 0.08;
    for (const d of this.ducks) {
      const w = t * 0.055 + (d.river === RIVERS[1] ? 2 : 0) - d.k * 0.045, s = d.base + Math.sin(w) * 22, p = along(d.river, s, Math.sin(w * 2.3) * d.river.bed * 0.45 + (d.k ? Math.sin(d.k * 2) * 0.22 : 0)), f = Math.cos(w) >= 0 ? 1 : -1;
      d.m.position.set(p.x, -0.03 + Math.sin(t * 2.4 + d.k) * 0.015, p.z);
      d.m.rotation.y = dampAngle(d.m.rotation.y, Math.atan2(p.tx * f, p.tz * f), 3, dt);
    }
    for (const g of this.birds) {
      const u = g.userData, a = t * 0.05 - u.k * 0.05, R = 90 + (u.k % 2 ? 1 : -1) * u.k * 2;
      g.position.set(20 + Math.cos(a) * R, 60 + Math.sin(t * 0.7 + u.o) * 1.5, 20 + Math.sin(a) * R * 0.8);
      g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a) * 0.8);
      const f = Math.sin(t * 5 + u.o) * 0.45 * (Math.sin(t * 0.6 + u.o) > -0.2 ? 1 : 0.15);
      u.l.rotation.z = f; u.q.rotation.z = -f; g.visible = night < 0.7;
    }
  }
}
