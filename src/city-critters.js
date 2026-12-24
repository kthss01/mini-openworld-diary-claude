import * as THREE from 'three';
import { paint, toon, paintMat, rng, damp, dampAngle, smoothstep } from './util.js';
import { Kit } from './city-build.js';
import { BLOCKS, CURB, RIVER } from './city-plan.js';
import { BRIDGE_TOP } from './city.js';
import { Traffic } from './city-traffic.js';

const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
const mesh = (parts) => { const k = new Kit(); k.add(...parts); return k.mesh(paintMat, { receive: false }); };
const INK = '#2d2a33';

function pigeon(c, top) {
  const g = new THREE.Group(), body = mesh([paint(ball(), c, { p: [0, 0.2, 0], s: [0.15, 0.14, 0.24], top }), paint(ball(1), c, { p: [0, 0.2, -0.26], s: [0.1, 0.04, 0.16], r: [0.25, 0, 0] }), ...[-1, 1].map((s) => paint(cyl(0.014, 0.014, 0.12, 5), '#ef8d4a', { p: [s * 0.06, 0.05, 0] }))]);
  const head = mesh([paint(ball(), '#7f9ab0', { p: [0, 0.12, 0.06], s: 0.09, top: '#a9c2b8' }), paint(ball(1), '#8a86ae', { p: [0, 0.02, 0.02], s: [0.09, 0.1, 0.09] }), paint(new THREE.ConeGeometry(0.025, 0.09, 6), '#f5b27a', { p: [0, 0.11, 0.17], r: [Math.PI / 2, 0, 0] }), ...[-1, 1].map((s) => paint(ball(1), INK, { p: [s * 0.07, 0.14, 0.1], s: 0.018 }))]);
  head.position.set(0, 0.26, 0.16);
  const wings = [-1, 1].map((s) => { const w = mesh([paint(ball(1), top, { p: [s * 0.2, 0, -0.03], s: [0.22, 0.02, 0.12] })]); w.position.set(s * 0.1, 0.27, 0); return w; });
  g.add(body, head, ...wings);
  return Object.assign(g, { head, wings });
}

function cat() {
  const F = '#e8a765', T = '#f6cf9a', W = '#fff8ea', g = new THREE.Group();
  const body = mesh([paint(ball(), F, { p: [0, 0.3, -0.02], s: [0.17, 0.18, 0.33], top: T }), paint(ball(), W, { p: [0, 0.25, 0.12], s: [0.13, 0.15, 0.2] }), ...[[-0.09, 0.2], [0.09, 0.2], [-0.09, -0.2], [0.09, -0.2]].map(([x, z]) => paint(cyl(0.045, 0.045, 0.22, 7), W, { p: [x, 0.1, z] })), ...[-0.14, 0, -0.27].map((z) => paint(new THREE.TorusGeometry(0.165, 0.022, 5, 14, Math.PI), '#c9824a', { p: [0, 0.32, z] }))]);
  const head = mesh([paint(ball(), F, { s: [0.2, 0.17, 0.17], top: T }), paint(ball(), W, { p: [0, -0.05, 0.1], s: [0.1, 0.07, 0.08] }), paint(ball(1), '#e0705d', { p: [0, -0.01, 0.175], s: 0.02 }),
    ...[-1, 1].flatMap((s) => [paint(new THREE.ConeGeometry(0.07, 0.14, 4), F, { p: [s * 0.12, 0.17, 0], r: [0, 0.78, -s * 0.2] }), paint(ball(1), INK, { p: [s * 0.08, 0.03, 0.155], s: 0.024 })]), paint(new THREE.TorusGeometry(0.13, 0.03, 6, 16), '#5b9aa0', { p: [0, -0.13, -0.03], r: [1.4, 0, 0] })]);
  head.position.set(0, 0.52, 0.3);
  const tail = mesh([paint(new THREE.CapsuleGeometry(0.035, 0.34, 4, 8), F, { p: [0, 0.2, 0], top: '#c9824a' })]);
  tail.position.set(0, 0.36, -0.32);
  g.add(body, head, tail);
  return Object.assign(g, { head, tail });
}

function gull() {
  const g = mesh([paint(ball(), '#fbf6ec', { p: [0, 0.28, 0], s: [0.17, 0.17, 0.32], top: '#ffffff' }), paint(ball(), '#a9b6c6', { p: [0, 0.33, -0.08], s: [0.18, 0.13, 0.31] }), paint(ball(1), '#40394a', { p: [0, 0.3, -0.4], s: [0.07, 0.04, 0.12] }), paint(ball(), '#ffffff', { p: [0, 0.53, 0.2], s: 0.14 }), paint(new THREE.ConeGeometry(0.035, 0.16, 6), '#f0a04b', { p: [0, 0.51, 0.38], r: [Math.PI / 2, 0, 0] }), ...[-1, 1].flatMap((s) => [paint(cyl(0.018, 0.018, 0.16, 5), '#f0a04b', { p: [s * 0.07, 0.07, 0] }), paint(ball(1), INK, { p: [s * 0.1, 0.57, 0.28], s: 0.022 })])]);
  return g;
}

/** 도시 주민: 둥근 몸에 귀 모양만 다른 동물들 */
function resident(kind, coat, i) {
  const fur = ['#c9a98c', '#f3ead9', '#a9b1bd', '#b98a6a'][kind], light = '#fff8ea', H = 1.18;
  const parts = [paint(ball(), coat, { p: [0, 0.62, 0], s: [0.36, 0.42, 0.33], top: '#fff2df' }), paint(ball(), fur, { p: [0, H, 0], s: [0.38, 0.34, 0.34], top: light }), paint(ball(), light, { p: [0, H - 0.09, 0.2], s: [0.19, 0.13, 0.17] }), paint(ball(1), '#5a4a50', { p: [0, H - 0.03, 0.36], s: [0.045, 0.035, 0.03] }),
    ...[-1, 1].flatMap((s) => [paint(ball(1), INK, { p: [s * 0.15, H + 0.06, 0.3], s: 0.042 }), paint(ball(1), '#f3a48f', { p: [s * 0.24, H - 0.06, 0.25], s: [0.06, 0.045, 0.04] }), paint(ball(), fur, { p: [s * 0.14, 0.14, 0.03], s: [0.12, 0.14, 0.16] }), paint(ball(), coat, { p: [s * 0.36, 0.68, 0.04], s: [0.1, 0.23, 0.11], r: [0, 0, s * 0.35] })])];
  for (const s of [-1, 1]) {
    if (kind === 0) parts.push(paint(ball(), fur, { p: [s * 0.26, H + 0.29, 0], s: [0.12, 0.12, 0.07] })); // 곰
    if (kind === 1) parts.push(paint(ball(), fur, { p: [s * 0.13, H + 0.5, -0.02], s: [0.08, 0.3, 0.06], r: [0, 0, -s * 0.16], top: '#f2b7a8' })); // 토끼
    if (kind === 2) parts.push(paint(new THREE.ConeGeometry(0.13, 0.24, 4), fur, { p: [s * 0.21, H + 0.33, 0], r: [0, 0.78, -s * 0.22] })); // 고양이
    if (kind === 3) parts.push(paint(ball(), '#9c7355', { p: [s * 0.36, H + 0.02, 0], s: [0.08, 0.2, 0.13] })); // 처진 귀
  }
  if (i % 3 === 0) parts.push(paint(cyl(0.02, 0.02, 0.3, 5), '#8a6a52', { p: [0.42, 0.42, 0.12] }), paint(ball(1), '#c99a6b', { p: [0.42, 0.24, 0.12], s: [0.16, 0.12, 0.2], top: '#e2674e' })); // 장바구니
  else if (i % 3 === 1) parts.push(paint(new THREE.ConeGeometry(0.34, 0.2, 14), '#e2b04e', { p: [0, H + 0.33, 0] }), paint(cyl(0.42, 0.42, 0.03, 16), '#f5d480', { p: [0, H + 0.25, 0] })); // 밀짚모자
  return mesh(parts);
}

const COATS = ['#e0705d', '#5b9aa0', '#d99a45', '#8c7cc4', '#6f9a72', '#e08aa0', '#5d83bd'];

/** 도시의 동물과 주민. 숲의 Critters와 같은 모양으로 쓴다. */
export class CityCritters {
  constructor(terrain, colliders) {
    this.T = terrain; this.group = new THREE.Group();
    const add = (o) => { this.group.add(o); return o; }, r = rng(19);
    this.traffic = new Traffic(colliders); add(this.traffic.group);
    this.pigeons = Array.from({ length: 9 }, (_, i) => { const m = add(pigeon(['#9aa5b8', '#b3a9b8', '#d9d3cc'][i % 3], ['#c3ccd8', '#d3cad6', '#f3efe8'][i % 3])), p = this.#spot(); m.position.set(p.x, CURB, p.z); return { m, yaw: r() * 6, wait: r() * 3, o: r() * 9, fly: 0, from: p, to: p }; });
    this.cat = { m: add(cat()), yaw: 0, wait: 2, tx: -40, tz: 30, o: 0 };
    this.cat.m.position.set(-40, CURB, 30); this.cat.m.scale.setScalar(1.15);
    this.gulls = [[-42.5, 200, 2.6], [-37.5, 200, 3.5], [-42.5, 192, 1.4]].map(([x, z, yaw]) => { const m = add(gull()); m.position.set(x, CURB + 1.1, z); return { m, yaw }; });
    const homes = BLOCKS.filter((b) => ['w22', 'w32', 'w23', 'w33', 'w24', 'w31', 'w13', 'w34', 'w21', 'e01', 'e02', 'w03'].includes(b.id));
    this.people = Array.from({ length: 15 }, (_, i) => {
      const b = homes[i % homes.length], q = 2.5, w = b.x1 - b.x0 - 2 * q, d = b.z1 - b.z0 - 2 * q;
      return { m: add(resident(i % 4, COATS[i % 7], i)), x: b.x0 + q, z: b.z0 + q, w, d, at: r() * 2 * (w + d), dir: i % 2 ? 1 : -1, v: 1 + r() * 0.5, wait: r() * 4, yaw: 0, ph: r() * 6, side: 0, hop: 0 };
    });
    // 바다 위를 도는 새
    const bm = toon({ color: '#fffaf0', side: THREE.DoubleSide }), wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, 0, 0, -0.2, 1.05, 0, -0.16], 3)); wing.computeVertexNormals();
    this.birds = Array.from({ length: 9 }, (_, i) => { const g = add(new THREE.Group()), b = new THREE.Mesh(ball(1), bm), l = new THREE.Mesh(wing, bm), q = new THREE.Mesh(wing, bm); b.scale.set(0.12, 0.1, 0.36); q.scale.x = -1; g.add(b, l, q); g.userData = { l, q, k: i, o: i * 0.8 }; return g; });
    // 가로등 나방
    const n = 26, pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.moths = add(new THREE.Points(pg, new THREE.PointsMaterial({ color: '#fff2cf', size: 0.17, transparent: true, opacity: 0, depthWrite: false })));
    this.moths.frustumCulled = false;
    this.live = {
      'city-pigeons': this.pigeons[0].m.position, 'city-cat': this.cat.m.position, 'city-gulls': this.gulls[0].m.position,
      'city-bridge': new THREE.Vector3(RIVER, BRIDGE_TOP, 0), 'city-boat': new THREE.Vector3(-33.6, 0.6, 196),
    };
  }
  #spot() { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * 6; return new THREE.Vector3(30 + Math.cos(a) * d, CURB, -24 + Math.sin(a) * d); }

  update(dt, t, player, night) {
    this.traffic.update(dt, t, player, night);
    let best = 1e9;
    for (const p of this.pigeons) {
      const { m } = p, near = Math.hypot(m.position.x - player.x, m.position.z - player.z);
      if (p.fly > 0) {
        p.fly = Math.max(0, p.fly - dt / 1.5);
        const k = smoothstep(0, 1, 1 - p.fly);
        m.position.lerpVectors(p.from, p.to, k); m.position.y = CURB + Math.sin(k * Math.PI) * 2.4;
        m.wings.forEach((w, i) => { w.rotation.z = Math.sin(t * 34) * 0.9 * (i ? 1 : -1); });
      } else {
        if (near < 2.1) { p.fly = 1; p.from = m.position.clone(); do p.to = this.#spot(); while (Math.hypot(p.to.x - player.x, p.to.z - player.z) < 4); p.yaw = Math.atan2(p.to.x - p.from.x, p.to.z - p.from.z); }
        p.wait -= dt;
        if (p.wait < 0) { p.wait = 1.5 + Math.random() * 4; p.yaw += (Math.random() - 0.5) * 2.4; p.go = Math.random() < 0.5 ? 0.9 : 0; }
        if (p.go > 0) { p.go -= dt; const x = m.position.x + Math.sin(p.yaw) * dt * 0.5, z = m.position.z + Math.cos(p.yaw) * dt * 0.5; if (Math.hypot(x - 30, z + 24) < 7) { m.position.x = x; m.position.z = z; } }
        const peck = p.go > 0 ? 0 : Math.max(0, Math.sin(t * 5 + p.o * 7)) * (Math.sin(t * 0.7 + p.o) > -0.3 ? 1 : 0);
        m.head.rotation.x = peck * 0.9; m.head.position.y = 0.26 - peck * 0.12; m.head.position.z = 0.16 + (p.go > 0 ? Math.sin(t * 18) * 0.03 : 0);
        m.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * 1.25; });
        if (near < best) { best = near; this.live['city-pigeons'] = m.position; }
      }
      m.rotation.y = dampAngle(m.rotation.y, p.yaw, 6, dt);
    }

    const c = this.cat, cp = c.m.position, dx = c.tx - cp.x, dz = c.tz - cp.z, cd = Math.hypot(dx, dz);
    if (c.wait > 0) { c.wait -= dt; } else if (cd < 0.15) { c.wait = 2.5 + Math.random() * 6; const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * 5; c.tx = -40 + Math.cos(a) * q; c.tz = 30 + Math.sin(a) * q; }
    else { cp.x += (dx / cd) * dt * 0.95; cp.z += (dz / cd) * dt * 0.95; c.yaw = Math.atan2(dx, dz); c.o += dt * 9; }
    cp.y = this.T.heightAt(cp.x, cp.z) + (c.wait > 0 ? 0 : Math.abs(Math.sin(c.o)) * 0.035);
    c.m.rotation.y = dampAngle(c.m.rotation.y, c.yaw, 5, dt);
    c.m.tail.rotation.set(-0.35, 0, Math.sin(t * 2.2) * 0.35);
    c.m.head.rotation.y = c.wait > 0 ? Math.sin(t * 0.8) * 0.5 : 0;

    this.gulls.forEach((g, i) => { g.m.rotation.y = g.yaw + Math.sin(t * 0.5 + i * 2) * 0.5; g.m.scale.y = 1 + Math.sin(t * 2 + i) * 0.025; });

    for (const p of this.people) {
      const { m, w, d } = p, L = 2 * (w + d);
      if (p.wait > 0) p.wait -= dt;
      else { p.at = (p.at + p.dir * p.v * dt + L) % L; p.ph += dt * 7.5; if (Math.random() < dt * 0.05) p.wait = 1 + Math.random() * 3; }
      // 네모난 보도를 따라 도는 길 위의 자리
      const a = p.at, [x, z, nx, nz, yaw] = a < w ? [a, 0, 0, 1, Math.PI / 2] : a < w + d ? [w, a - w, -1, 0, 0] : a < 2 * w + d ? [2 * w + d - a, d, 0, -1, -Math.PI / 2] : [0, L - a, 1, 0, Math.PI];
      const px = p.x + x, pz = p.z + z, gap = Math.hypot(px - player.x, pz - player.z);
      // 가까이 오면 안쪽으로 비켜서서 바라본다
      const shy = gap < 2.6 ? 1 : 0;
      p.side = damp(p.side, shy * 1.1, 7, dt);
      if (shy) p.wait = Math.max(p.wait, 0.4);
      m.position.set(px + nx * p.side, CURB + (p.wait > 0 ? 0 : Math.abs(Math.sin(p.ph)) * 0.09), pz + nz * p.side);
      p.yaw = dampAngle(p.yaw, shy ? Math.atan2(player.x - px, player.z - pz) : yaw + (p.dir < 0 ? Math.PI : 0), 6, dt);
      m.rotation.set(0, p.yaw, p.wait > 0 ? Math.sin(t * 1.6 + p.ph) * 0.02 : Math.sin(p.ph) * 0.06);
      m.visible = gap < 130;
    }

    for (const g of this.birds) {
      const u = g.userData, a = t * 0.055 - u.k * 0.05, R = 95 + (u.k % 2 ? 1 : -1) * u.k * 2;
      g.position.set(-30 + Math.cos(a) * R, 44 + Math.sin(t * 0.7 + u.o) * 1.5, 150 + Math.sin(a) * R * 0.7);
      g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a) * 0.7);
      const f = Math.sin(t * 5 + u.o) * 0.45 * (Math.sin(t * 0.6 + u.o) > -0.2 ? 1 : 0.15);
      u.l.rotation.z = f; u.q.rotation.z = -f; g.visible = night < 0.7;
    }

    this.moths.visible = night > 0.02; this.moths.material.opacity = night;
    if (this.moths.visible) {
      const p = this.moths.geometry.attributes.position, y = this.T.heightAt(-100, 30) + 3.75;
      for (let i = 0; i < p.count; i++) { const a = t * (1.3 + (i % 5) * 0.35) * (i % 2 ? 1 : -1) + i * 1.7, R = 0.45 + (i % 7) * 0.13 + Math.sin(t * 2.1 + i) * 0.15; p.setXYZ(i, -100 + Math.cos(a) * R, y + Math.sin(t * 2.7 + i * 2.3) * 0.45, 30 + Math.sin(a) * R); }
      p.needsUpdate = true;
    }
  }
}
