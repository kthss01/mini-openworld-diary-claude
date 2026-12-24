import * as THREE from 'three';
import { paint, merge, paintMat, toon, rng, dampAngle, damp } from './util.js';
import { PLACES } from './data.js';

const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
const mesh = (parts) => { const m = new THREE.Mesh(merge(parts), paintMat); m.castShadow = true; return m; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/** 정해진 구역 안에서 걷다 쉬다 하는 동물 */
class Wanderer {
  constructor(obj, cx, cz, r, { speed = 1, rest = [2, 6], hop = 0, sideways = false } = {}) {
    Object.assign(this, { obj, cx, cz, r, speed, rest, hop, sideways });
    this.pos = new THREE.Vector3(cx + (Math.random() - 0.5) * r, 0, cz + (Math.random() - 0.5) * r);
    this.wait = Math.random() * 3; this.yaw = Math.random() * 6; this.ph = Math.random() * 6;
    this.#aim();
  }
  #aim() { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * this.r; this.tx = this.cx + Math.cos(a) * d; this.tz = this.cz + Math.sin(a) * d; }
  update(dt, T, player, shy = 0) {
    const pd = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
    let v = 0;
    if (shy && pd < shy && pd > 0.01) {
      this.tx = this.pos.x + ((this.pos.x - player.x) / pd) * 3; this.tz = this.pos.z + ((this.pos.z - player.z) / pd) * 3;
      if (Math.hypot(this.tx - this.cx, this.tz - this.cz) > this.r * 1.3) this.#aim();
      this.wait = 0;
    }
    if (this.wait > 0) this.wait -= dt;
    else {
      const dx = this.tx - this.pos.x, dz = this.tz - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.25) { this.wait = this.rest[0] + Math.random() * (this.rest[1] - this.rest[0]); this.#aim(); }
      else {
        v = this.speed;
        this.pos.x += (dx / d) * v * dt; this.pos.z += (dz / d) * v * dt;
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz) + (this.sideways ? Math.PI / 2 : 0), 5, dt);
      }
    }
    this.ph += dt * (v ? 9 : 0);
    this.pos.y = T.heightAt(this.pos.x, this.pos.z);
    this.obj.position.copy(this.pos);
    this.obj.position.y += Math.abs(Math.sin(this.ph)) * this.hop * (v ? 1 : 0);
    this.obj.rotation.y = this.yaw;
    this.moving = v > 0;
  }
}

function sheep(tint) {
  const g = new THREE.Group();
  const wool = [[0, 0.85, 0, 0.62], [0.28, 0.95, 0.3, 0.42], [-0.28, 0.95, 0.28, 0.42], [0.3, 0.92, -0.3, 0.42], [-0.3, 0.92, -0.32, 0.42], [0, 1.15, 0, 0.48], [0, 0.95, -0.55, 0.36]];
  g.add(mesh([...wool.map(([x, y, z, s]) => paint(ball(), '#e6dfd6', { p: [x, y, z], s, top: tint })), ...[[-0.25, 0.3], [0.25, 0.3], [-0.25, -0.32], [0.25, -0.32]].map(([x, z]) => paint(cyl(0.08, 0.07, 0.55), '#5f5563', { p: [x, 0.22, z] }))]));
  g.children[0].castShadow = true;
  const head = mesh([paint(ball(), '#6f6473', { s: [0.22, 0.25, 0.28], top: '#8a7d8d' }), paint(ball(), tint, { p: [0, 0.2, -0.05], s: [0.22, 0.15, 0.2] }),
    ...[-1, 1].flatMap((s) => [paint(ball(1), '#6f6473', { p: [s * 0.27, 0.04, -0.03], s: [0.14, 0.05, 0.08], r: [0, 0, -s * 0.35] }), paint(ball(1), '#fff', { p: [s * 0.11, 0.05, 0.225], s: 0.05 }), paint(ball(1), '#2d2a33', { p: [s * 0.11, 0.05, 0.262], s: 0.028 })])]);
  head.position.set(0, 0.98, 0.72);
  g.add(head);
  g.userData.head = head;
  return g;
}
function duck(s, body, top) {
  const g = mesh([paint(ball(), body, { p: [0, 0.14, 0], s: [0.24, 0.19, 0.36], top }), paint(new THREE.ConeGeometry(0.13, 0.3, 7), body, { p: [0, 0.25, -0.36], r: [-0.9, 0, 0], top }),
    paint(ball(), body === '#e9cf72' ? '#f4e08c' : '#4d8f7b', { p: [0, 0.46, 0.24], s: 0.165 }), paint(ball(1), '#f0a04b', { p: [0, 0.43, 0.42], s: [0.075, 0.03, 0.1] }),
    ...[-1, 1].flatMap((k) => [paint(ball(1), '#2d2a33', { p: [k * 0.105, 0.5, 0.345], s: 0.026 }), paint(ball(1), top, { p: [k * 0.21, 0.19, -0.04], s: [0.06, 0.12, 0.23] })])]);
  g.scale.setScalar(s);
  return g;
}
function crab() {
  const g = mesh([paint(ball(), '#e2674e', { p: [0, 0.17, 0], s: [0.26, 0.13, 0.18], top: '#f59a76' }),
    ...[-1, 1].flatMap((k) => [paint(cyl(0.012, 0.012, 0.12, 5), '#e2674e', { p: [k * 0.08, 0.32, 0.1] }), paint(ball(1), '#2d2a33', { p: [k * 0.08, 0.39, 0.1], s: 0.034 }), paint(ball(1), '#ee7d5f', { p: [k * 0.31, 0.24, 0.16], s: [0.095, 0.075, 0.06] }),
      ...[-0.1, 0, 0.1].map((z) => paint(cyl(0.017, 0.012, 0.22, 5), '#d65c45', { p: [k * 0.28, 0.08, z], r: [0, 0, k * 0.85] }))])]);
  return g;
}
function snail() {
  return mesh([paint(ball(), '#e6c79a', { p: [0, 0.07, 0.02], s: [0.1, 0.07, 0.3], top: '#f5dfb8' }), paint(ball(), '#e6c79a', { p: [0, 0.17, 0.27], s: [0.08, 0.12, 0.08], top: '#f5dfb8' }),
    paint(new THREE.TorusGeometry(0.13, 0.085, 10, 18), '#b8779f', { p: [0, 0.27, -0.05], r: [0, Math.PI / 2, 0], top: '#e2a8c4' }), paint(ball(), '#f3cadb', { p: [0, 0.27, -0.05], s: [0.105, 0.09, 0.09] }),
    ...[-1, 1].flatMap((k) => [paint(cyl(0.009, 0.012, 0.15, 5), '#e6c79a', { p: [k * 0.05, 0.32, 0.31], r: [0.25, 0, -k * 0.3] }), paint(ball(1), '#2d2a33', { p: [k * 0.075, 0.4, 0.33], s: 0.022 })])]);
}

export class Critters {
  constructor(terrain, colliders) {
    this.T = terrain;
    this.group = new THREE.Group();
    this.live = {}; // 관찰 대상 id → 현재 위치
    const add = (o) => { this.group.add(o); return o; };

    const M = PLACES.meadow;
    this.sheep = Array.from({ length: 6 }, (_, i) => { const w = new Wanderer(add(sheep(['#fffaf0', '#fdf0e2', '#f6f3f8'][i % 3])), M.x, M.z, M.r - 7, { speed: 0.9, rest: [3, 9], hop: 0.07 }); if (i === 5) { w.obj.scale.setScalar(0.62); w.speed = 1.6; } return w; });

    const L = PLACES.lake;
    this.ducks = [duck(1.15, '#a58365', '#c7a688'), duck(0.62, '#e9cf72', '#fbeaa0'), duck(0.6, '#e9cf72', '#fbeaa0'), duck(0.62, '#e9cf72', '#fbeaa0'), duck(0.56, '#e9cf72', '#fbeaa0')].map(add);
    this.lake = L;

    const B = PLACES.beach;
    this.crabs = Array.from({ length: 5 }, () => new Wanderer(add(crab()), B.x, B.z + 3, 11, { speed: 1.7, rest: [0.6, 2.6], hop: 0.03, sideways: true }));
    this.snail = new Wanderer(add(snail()), 1, -14.5, 1.6, { speed: 0.07, rest: [2, 5] });
    this.snail.obj.scale.setScalar(1.5);

    // 나비
    const wing = new THREE.Shape();
    wing.moveTo(0, -0.02); wing.bezierCurveTo(0.08, 0.2, 0.3, 0.22, 0.24, 0.05); wing.bezierCurveTo(0.3, -0.05, 0.16, -0.22, 0, -0.02);
    const wg = new THREE.ShapeGeometry(wing, 6).rotateX(-Math.PI / 2);
    const cols = ['#f7f0dc', '#f4b942', '#f0907a', '#8fb7ea', '#c9a2e4'].map((c) => toon({ color: c, side: THREE.DoubleSide }));
    const F = PLACES.flowers, r = rng(31);
    this.butterflies = Array.from({ length: 26 }, (_, i) => {
      const g = add(new THREE.Group()), m = cols[i % 5];
      const a = new THREE.Mesh(wg, m), b = new THREE.Mesh(wg, m);
      b.scale.x = -1;
      g.add(a, b);
      const near = i < 17, home = near ? [F.x, F.z] : pick([[0, 6], [72, 98], [-40, 60], [30, -20]]);
      g.userData = { a, b, x: home[0], z: home[1], r: near ? 2 + r() * 9 : 6 + r() * 8, o: r() * 100, v: 0.25 + r() * 0.35, h: 0.7 + r() * 1.3 };
      return g;
    });

    // 반딧불
    const n = 70, fp = new Float32Array(n * 3);
    this.fly = Array.from({ length: n }, (_, i) => ({ o: r() * 100, r: Math.sqrt(r()) * 13, a: r() * 6.28, h: 0.5 + r() * 2.6, lake: i > 50 }));
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.18, 'rgba(240,255,140,.95)'); gr.addColorStop(0.45, 'rgba(200,245,100,.25)'); gr.addColorStop(1, 'rgba(200,245,100,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.flies = new THREE.Points(fg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 1.05, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 }));
    this.flies.frustumCulled = false;
    add(this.flies);

    // 새
    const bm = toon({ color: '#fbf6ec', side: THREE.DoubleSide });
    const wingB = new THREE.BufferGeometry();
    wingB.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, 0, 0, -0.2, 1.05, 0, -0.16], 3));
    wingB.computeVertexNormals();
    this.birds = Array.from({ length: 11 }, (_, i) => {
      const g = add(new THREE.Group()), body = new THREE.Mesh(ball(1), bm);
      body.scale.set(0.12, 0.1, 0.36);
      const l = new THREE.Mesh(wingB, bm), q = new THREE.Mesh(wingB, bm);
      q.scale.x = -1;
      g.add(body, l, q);
      const f = i < 6 ? 0 : 1;
      g.userData = { l, q, f, k: f ? i - 6 : i, o: i * 0.7 };
      return g;
    });
  }

  update(dt, t, player, night) {
    const T = this.T;
    let best = null, bd = 1e9;
    const nearest = (list) => { best = null; bd = 1e9; for (const w of list) { const d = Math.hypot(w.pos.x - player.x, w.pos.z - player.z); if (d < bd) { bd = d; best = w; } } return best.pos; };
    for (const s of this.sheep) {
      s.update(dt, T, player);
      const h = s.obj.userData.head, eat = !s.moving && Math.sin(t * 0.5 + s.ph) > -0.2;
      h.position.y = damp(h.position.y, eat ? 0.5 : 0.98, 4, dt);
      h.rotation.x = damp(h.rotation.x, eat ? 0.7 + Math.sin(t * 7) * 0.05 : 0, 4, dt);
    }
    this.live.sheep = nearest(this.sheep);
    for (const c of this.crabs) c.update(dt, T, player, 2.2);
    this.live.crab = nearest(this.crabs);
    this.snail.update(dt, T, player);
    this.live.snail = this.snail.pos;

    this.ducks.forEach((d, i) => {
      const lag = i === 4 ? 0.07 + Math.max(0, Math.sin(t * 0.35)) * 0.09 : 0;
      const a = t * 0.075 - i * 0.075 - lag, R = 17 + Math.sin(a * 3) * 3.5;
      const px = this.lake.x + Math.cos(a) * R, pz = this.lake.z + Math.sin(a) * R;
      const b = a + 0.02, R2 = 17 + Math.sin(b * 3) * 3.5;
      d.position.set(px, 0.02 + Math.sin(t * 2.2 + i) * 0.025, pz);
      d.rotation.set(0, Math.atan2(this.lake.x + Math.cos(b) * R2 - px, this.lake.z + Math.sin(b) * R2 - pz) + (i === 4 ? Math.sin(t * 0.8) * 0.6 : 0), Math.sin(t * 3 + i) * 0.05);
    });
    this.live.ducks = this.ducks[1].position;

    for (const g of this.butterflies) {
      const u = g.userData, a = t * u.v + u.o;
      const x = u.x + Math.cos(a) * u.r + Math.sin(a * 2.7) * 1.2, z = u.z + Math.sin(a * 1.13) * u.r + Math.cos(a * 2.1) * 1.2;
      g.rotation.y = Math.atan2(x - g.position.x, z - g.position.z);
      g.position.set(x, T.heightAt(x, z) + u.h + Math.sin(t * 2.3 + u.o) * 0.3, z);
      const f = Math.sin(t * 15 + u.o * 9) * 0.95;
      u.a.rotation.z = f; u.b.rotation.z = -f;
      g.visible = night < 0.6;
    }

    this.flies.material.opacity = night * (0.8 + Math.sin(t * 2) * 0.12);
    this.flies.visible = night > 0.02;
    if (this.flies.visible) {
      const p = this.flies.geometry.attributes.position;
      this.fly.forEach((f, i) => {
        const cx = f.lake ? 62 : -62, cz = f.lake ? -58 : -52;
        const x = cx + Math.cos(f.a + t * 0.05) * f.r + Math.sin(t * 0.6 + f.o) * 1.4, z = cz + Math.sin(f.a + t * 0.05) * f.r + Math.cos(t * 0.5 + f.o) * 1.4;
        const blink = Math.sin(t * 1.4 + f.o * 3) > -0.55;
        p.setXYZ(i, x, blink ? Math.max(0, T.heightAt(x, z)) + f.h + Math.sin(t + f.o) * 0.4 : -50, z);
      });
      p.needsUpdate = true;
    }

    for (const g of this.birds) {
      const u = g.userData, a = t * (u.f ? -0.06 : 0.05) - u.k * 0.035 * (u.f ? -1 : 1), R = (u.f ? 120 : 175) + (u.k % 2 ? 1 : -1) * u.k * 1.4;
      g.position.set((u.f ? 60 : -20) + Math.cos(a) * R, (u.f ? 42 : 58) + Math.sin(t * 0.7 + u.o), (u.f ? 60 : 10) + Math.sin(a) * R);
      g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)) + (u.f ? Math.PI : 0);
      const f = Math.sin(t * 6 + u.o) * 0.5 * (Math.sin(t * 0.6 + u.o) > -0.2 ? 1 : 0.15);
      u.l.rotation.z = f; u.q.rotation.z = -f;
      g.visible = night < 0.7;
    }
  }
}
