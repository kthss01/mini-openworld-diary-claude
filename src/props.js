import * as THREE from 'three';
import { paint, merge, paintMat, toon, rng, fbm } from './util.js';
import { PLACES } from './data.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);

/** 섬 위의 건물과 소품. 움직이는 부분은 update에서 돌린다. */
export class Props {
  constructor(terrain, colliders) {
    this.T = terrain;
    this.col = colliders;
    this.group = new THREE.Group();
    this.platforms = []; // 올라설 수 있는 사각 바닥 {x,z,w,d,yaw,top}
    this.doors = []; // 들어갈 수 있는 문 {id,name,x,z,yaw,room}. x,z는 문 앞에 서는 자리, yaw는 문을 바라보는 방향
    this.glow = new THREE.MeshBasicMaterial({ color: '#ffd98a' });
    this.#home(); this.#windmill(); this.#dock(); this.#oldTree(); this.#mushrooms();
    this.#stones(); this.#peak(); this.#telescope(); this.#meadow(); this.#camp(); this.#lighthouse(); this.#beach();
  }

  #place(parts, x, z, yaw = 0, y = null) {
    const m = new THREE.Mesh(merge(parts), paintMat);
    m.position.set(x, y ?? this.T.heightAt(x, z), z);
    m.rotation.y = yaw;
    m.castShadow = m.receiveShadow = true;
    this.group.add(m);
    return m;
  }
  /** 건물 가운데(x, z)에서 yaw 쪽으로 난 문. far: 가운데에서 문 앞에 서는 자리까지의 거리 */
  #door(id, name, x, z, yaw, far, room = id) {
    this.doors.push({ id, name, x: x + Math.sin(yaw) * far, z: z + Math.cos(yaw) * far, yaw: yaw + Math.PI, room });
  }
  #lit(geo, parent, p, r = [0, 0, 0]) {
    const m = new THREE.Mesh(geo, this.glow);
    m.position.set(...p); m.rotation.set(...r);
    parent.add(m);
    return m;
  }

  #home() {
    const x = -3, z = -7;
    const wood = '#9c7355', wall = '#f4e6cb';
    const house = this.#place([
      paint(cyl(3.1, 3.3, 2.9, 20), wall, { p: [0, 1.4, 0], top: '#fff5e0' }),
      paint(cyl(3.4, 3.5, 0.4, 20), '#a89f95', { p: [0, 0.1, 0] }),
      paint(new THREE.SphereGeometry(4.1, 24, 10, 0, 6.2832, 0, 1.5), '#3f8a86', { p: [0, 2.6, 0], s: [1, 0.72, 1], top: '#7cc2ac' }),
      paint(new THREE.TorusGeometry(3.95, 0.2, 8, 28), '#357873', { p: [0, 2.75, 0], r: [Math.PI / 2, 0, 0] }),
      paint(cyl(0.38, 0.42, 1.7, 8), '#c58a6d', { p: [1.8, 5.1, -0.8] }),
      paint(cyl(0.5, 0.5, 0.2, 8), '#a86f55', { p: [1.8, 5.95, -0.8] }),
      paint(cyl(0.95, 0.95, 0.3, 20), wood, { p: [0, 1.55, 3.12], r: [Math.PI / 2, 0, 0] }),
      paint(box(1.9, 1.6, 0.3), wood, { p: [0, 0.8, 3.12] }),
      paint(cyl(0.75, 0.75, 0.34, 20), '#d98f58', { p: [0, 1.5, 3.16], r: [Math.PI / 2, 0, 0] }),
      paint(box(1.5, 1.5, 0.34), '#d98f58', { p: [0, 0.75, 3.16] }),
      paint(ball(1), '#f3d36b', { p: [0.48, 1.05, 3.4], s: 0.09 }),
      paint(cyl(0.62, 0.62, 0.2, 16), wood, { p: [2.12, 1.7, 2.3], r: [Math.PI / 2, 0, -0.75] }),
      paint(cyl(0.62, 0.62, 0.2, 16), wood, { p: [-2.12, 1.7, 2.3], r: [Math.PI / 2, 0, 0.75] }),
      paint(box(2.2, 0.16, 1.3), '#cbbfae', { p: [0, 0.06, 4.1] }),
      ...[[-2.7, 3.2], [2.7, 3.2]].flatMap(([a, b]) => [paint(cyl(0.38, 0.28, 0.5, 10), '#cf7d5c', { p: [a, 0.25, b] }), paint(ball(1), '#5f9a55', { p: [a, 0.7, b], s: 0.42, top: '#a7d277' }), paint(ball(1), '#f2a7b6', { p: [a + 0.15, 0.98, b + 0.2], s: 0.12 }), paint(ball(1), '#fbdc74', { p: [a - 0.2, 0.9, b + 0.22], s: 0.1 })]),
    ], x, z, 0.12);
    this.col.add(x, z, 3.5);
    this.#door('home', '언덕 위의 집', x, z, 0.12, 4.3);
    for (const s of [-1, 1]) this.#lit(new THREE.CircleGeometry(0.46, 16), house, [s * 2.21, 1.7, 2.4], [0, s * 0.75, 0]);

    // 굴뚝 연기
    this.smoke = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(ball(1), new THREE.MeshLambertMaterial({ color: '#fff', transparent: true, depthWrite: false }));
      m.userData.o = i / 6;
      house.add(m);
      return m;
    });

    this.#place([
      paint(box(0.18, 1.3, 0.18), '#8a6a52', { p: [0, 0.6, 0] }),
      paint(box(0.62, 0.45, 0.85), '#d9534a', { p: [0, 1.35, 0], top: '#ea7263' }),
      paint(cyl(0.31, 0.31, 0.85, 14), '#ea7263', { p: [0, 1.57, 0], r: [Math.PI / 2, 0, 0] }),
      paint(box(0.4, 0.05, 0.04), '#7d2f2b', { p: [0, 1.52, 0.44] }),
      paint(box(0.06, 0.4, 0.06), '#f3d36b', { p: [0.36, 1.7, -0.15] }), paint(box(0.06, 0.18, 0.3), '#f3d36b', { p: [0.36, 1.85, 0] }),
    ], 7.5, 9, 0.5);
    this.col.add(7.5, 9, 0.45);

    // 울타리
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2, fx = Math.cos(a) * 17.5, fz = Math.sin(a) * 17.5;
      if (this.T.pathAt(fx, fz) > 0.02 || this.T.pathAt(fx + 1.6, fz) > 0.02 || this.T.pathAt(fx - 1.6, fz) > 0.02) continue;
      this.#place([paint(box(0.2, 1.1, 0.2), '#cdb08a', { p: [-1.6, 0.45, 0], top: '#e9d4b0' }), paint(box(3.5, 0.15, 0.09), '#dcc29b', { p: [0, 0.72, 0] }), paint(box(3.5, 0.15, 0.09), '#dcc29b', { p: [0, 0.35, 0] })], fx, fz, -a + Math.PI / 2);
      this.col.add(fx, fz, 0.8, this.T.heightAt(fx, fz) + 0.7);
    }
    // 텃밭, 벤치, 길 안내판
    const g = [];
    for (let i = 0; i < 3; i++) {
      g.push(paint(box(4, 0.25, 0.8), '#94694d', { p: [0, 0.05, i * 1.3], top: '#ab7f5f' }));
      for (let k = 0; k < 5; k++) g.push(paint(cone(0.16, 0.4, 6), '#ef8d4a', { p: [k * 0.8 - 1.6, 0.22, i * 1.3], r: [Math.PI, 0, 0] }), paint(ball(1), '#5f9a55', { p: [k * 0.8 - 1.6, 0.5, i * 1.3], s: [0.2, 0.22, 0.2], top: '#a7d277' }));
    }
    this.#place(g, -11, 4, 0.3);
    this.#bench(4, 3.5, -0.4);
    this.#place([
      paint(cyl(0.1, 0.13, 2.3, 7), '#8a6a52', { p: [0, 1.1, 0] }),
      ...[[1.95, 0.5, '#e8c98f'], [1.5, -1.9, '#dfb67c'], [1.05, 2.6, '#e8c98f']].map(([y, r, c]) => paint(box(1.3, 0.32, 0.09), c, { p: [Math.cos(r) * 0.5, y, -Math.sin(r) * 0.5], r: [0, r, 0] })),
    ], 5.5, -3.5);
    this.col.add(5.5, -3.5, 0.3);
  }

  #bench(x, z, yaw) {
    this.#place([paint(box(2, 0.13, 0.62), '#c99a6b', { p: [0, 0.55, 0], top: '#dcb384' }), paint(box(2, 0.45, 0.1), '#c99a6b', { p: [0, 0.98, -0.3], r: [-0.15, 0, 0] }),
      paint(box(0.14, 0.6, 0.5), '#8a6a52', { p: [-0.8, 0.25, 0] }), paint(box(0.14, 0.6, 0.5), '#8a6a52', { p: [0.8, 0.25, 0] })], x, z, yaw);
    this.platforms.push({ x, z, w: 2, d: 0.7, yaw, top: this.T.heightAt(x, z) + 0.62 });
  }

  #windmill() {
    const { x, z } = PLACES.windmill, yaw = 1.0;
    const body = this.#place([
      paint(cyl(1.7, 2.9, 8, 12), '#f2e4cc', { p: [0, 4, 0], top: '#fff6e4' }), paint(cyl(2.95, 3.1, 0.7, 12), '#a59b92', { p: [0, 0.3, 0] }),
      paint(cone(2.3, 2.4, 12), '#c96a55', { p: [0, 9.1, 0], top: '#e59a78' }), paint(cyl(2.2, 2.2, 0.25, 12), '#a4523f', { p: [0, 7.95, 0] }),
      paint(box(1.3, 2.2, 0.4), '#8a6a52', { p: [0, 1.4, 2.65], r: [-0.14, 0, 0] }), paint(cyl(0.2, 0.2, 1.6, 8), '#6f5444', { p: [0, 6.9, 2.1], r: [Math.PI / 2, 0, 0] }),
    ], x, z, yaw);
    this.#lit(new THREE.CircleGeometry(0.42, 14), body, [0, 4.6, 2.36], [-0.15, 0, 0]);
    const parts = [paint(ball(1), '#8a6a52', { s: 0.38 })];
    for (let i = 0; i < 4; i++) {
      const g = [paint(box(0.16, 4.6, 0.12), '#8a6a52', { p: [0, 2.4, 0] }), paint(box(1.05, 3.4, 0.05), '#fbf1dc', { p: [0.55, 2.9, 0.02] }),
        ...[1.5, 2.4, 3.3, 4.2].map((y) => paint(box(1.05, 0.08, 0.1), '#d3a77c', { p: [0.55, y, 0.02] }))];
      for (const q of g) parts.push(q.rotateZ((i * Math.PI) / 2));
    }
    this.blades = new THREE.Mesh(merge(parts), paintMat);
    this.blades.castShadow = true;
    this.blades.position.set(0, 6.9, 2.95);
    body.add(this.blades);
    this.col.add(x, z, 3);
    this.#door('windmill', '느림보 풍차', x, z, yaw, 3.8);
    this.#bench(x + 7, z + 3, -2.1);
  }

  #dock() {
    const x = 64, z = -40, parts = [];
    for (let i = 0; i < 17; i++) parts.push(paint(box(1.05, 0.14, 3), i % 2 ? '#c99a6b' : '#d4a878', { p: [i * 1.15 - 9.2, 0, Math.sin(i * 7) * 0.05] }));
    for (const a of [-8, -3, 2, 7, 9.4]) for (const s of [-1.45, 1.45]) parts.push(paint(cyl(0.16, 0.16, 4, 7), '#8a6a52', { p: [a, -1.4, s] }));
    this.#place(parts, x, z, 0, 1.05);
    this.platforms.push({ x, z, w: 19.8, d: 3.1, yaw: 0, top: 1.12 });
    this.boat = this.#place([
      paint(new THREE.SphereGeometry(1, 16, 8, 0, 6.2832, Math.PI / 2, Math.PI / 2), '#c86452', { s: [2, 0.85, 0.95], top: '#ea9276' }),
      paint(new THREE.TorusGeometry(1, 0.06, 6, 28), '#fbf1dc', { r: [Math.PI / 2, 0, 0], s: [2, 0.95, 1] }),
      paint(cyl(1, 1, 0.05, 24), '#b98a62', { p: [0, -0.3, 0], s: [1.8, 1, 0.84] }),
      paint(box(0.4, 0.1, 1.7), '#d4a878', { p: [0.4, -0.05, 0] }), paint(box(0.4, 0.1, 1.5), '#d4a878', { p: [-0.8, -0.05, 0] }),
      paint(cyl(0.04, 0.04, 2.6, 5), '#8a6a52', { p: [0, 0.1, 0.5], r: [0, 0, 1.45] }),
    ], 72, -36.6, 0.25, 0.2);
    // 연잎
    const r = rng(12), pads = [];
    for (let i = 0; i < 34; i++) {
      const a = r() * 6.28, d = 20 + r() * 11, s = 0.4 + r() * 0.6;
      pads.push(paint(cyl(1, 1, 0.05, 12), i % 3 ? '#6fae6a' : '#86bf74', { p: [95 + Math.cos(a) * d, 0.05, -40 + Math.sin(a) * d], s: [s, 1, s] }));
      if (i % 5 === 0) pads.push(paint(cone(0.28, 0.35, 7), '#fbd3d8', { p: [95 + Math.cos(a) * d, 0.22, -40 + Math.sin(a) * d], r: [Math.PI, 0, 0], top: '#ee9fb2' }));
    }
    const m = this.#place(pads, 0, 0, 0, 0);
    m.castShadow = false;
  }

  #oldTree() {
    const { x, z } = PLACES.oldTree, parts = [], r = rng(5);
    parts.push(paint(cyl(1.5, 2.3, 8, 14), '#7f614e', { p: [0, 3.6, 0], top: '#a08068' }));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; parts.push(paint(cone(0.7, 3.4, 7), '#76594a', { p: [Math.cos(a) * 2.2, 0.5, Math.sin(a) * 2.2], r: [Math.sin(a) * 0.75, 0, -Math.cos(a) * -0.75], top: '#927260' })); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + 0.4; parts.push(paint(cyl(0.3, 0.7, 5, 8), '#86674f', { p: [Math.cos(a) * 2.2, 8.2, Math.sin(a) * 2.2], r: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9] })); }
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, d = Math.sqrt(i / 26) * 6.6, s = 2.1 + r() * 1.3;
      parts.push(paint(ball(2), ['#5c9a58', '#679f55', '#549055'][i % 3], { top: ['#a2d079', '#b5d97f', '#93c670'][i % 3], p: [Math.cos(a) * d, 11.6 - d * 0.42 + r() * 1.4, Math.sin(a) * d], s: [s, s * 0.78, s] }));
    }
    parts.push(paint(cyl(0.7, 0.7, 0.3, 16), '#5d4639', { p: [0, 2.1, 2.05], r: [Math.PI / 2 - 0.1, 0, 0] }), paint(cyl(0.55, 0.55, 0.34, 16), '#d98f58', { p: [0, 2.1, 2.07], r: [Math.PI / 2 - 0.1, 0, 0] }));
    this.#place(parts, x, z);
    this.col.add(x, z, 2.5);
    // 그네
    this.swing = new THREE.Mesh(merge([paint(cyl(0.03, 0.03, 6.6, 5), '#d9c49a', { p: [-0.55, -3.3, 0] }), paint(cyl(0.03, 0.03, 6.6, 5), '#d9c49a', { p: [0.55, -3.3, 0] }), paint(box(1.5, 0.12, 0.5), '#c99a6b', { p: [0, -6.6, 0] })]), paintMat);
    this.swing.position.set(x + 4.6, PLACES.oldTree.h + 7.4, z + 1.5);
    this.swing.castShadow = true;
    this.group.add(this.swing);
  }

  #mushroom(x, z, s, hue, y = null) {
    this.#place([
      paint(cyl(0.16, 0.24, 0.8, 10), '#f3e8d5', { p: [0, 0.35, 0], s }),
      paint(new THREE.SphereGeometry(0.62, 16, 8, 0, 6.2832, 0, 1.65), hue[0], { p: [0, 0.68 * s, 0], s: [s, s * 0.8, s], top: hue[1] }),
      ...[[0.3, 0.38, 0.2], [-0.25, 0.42, 0.18], [0.05, 0.45, -0.25], [-0.1, 0.36, 0.42]].map((p) => paint(ball(1), '#fff6e6', { p: [p[0] * s, (0.66 + p[1] * 0.9) * s, p[2] * s], s: 0.09 * s })),
    ], x, z, x * 3, y);
  }
  #mushrooms() {
    const { x, z } = PLACES.mushrooms, cols = [['#d8604f', '#f08a6c'], ['#d99a45', '#f2c876'], ['#8c7cc4', '#b9aae6']];
    for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28; this.#mushroom(x + Math.cos(a) * 4.2, z + Math.sin(a) * 4.2, 0.8 + ((i * 7) % 5) * 0.14, cols[i % 3]); }
    for (const [dx, dz, s] of [[-9, -6, 4.2], [8, -9, 5.4], [11, 5, 3.4]]) { this.#mushroom(x + dx, z + dz, s, cols[Math.abs(dx) % 3]); this.col.add(x + dx, z + dz, 0.25 * s); }
  }

  #stones() {
    const { x, z } = PLACES.stones, r = rng(9);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28, g = box(1.5, 3.4 + r() * 1.3, 0.95).toNonIndexed(), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const q = 1 + fbm(p.getX(k) * 3 + i, p.getY(k) + p.getZ(k) * 2, 2, i) * 0.4; p.setXYZ(k, p.getX(k) * q, p.getY(k), p.getZ(k) * q); }
      g.computeVertexNormals();
      const sx = x + Math.cos(a) * 7, sz = z + Math.sin(a) * 7;
      this.#place([paint(g, '#8f8b8d', { p: [0, 1.4, 0], r: [0, 0, (r() - 0.5) * 0.16], top: '#c4bfb6' }), paint(ball(1), '#7fae62', { p: [0.3, 0, 0.35], s: [0.7, 0.25, 0.4] })], sx, sz, -a + Math.PI / 2);
      this.col.add(sx, sz, 0.85);
    }
    this.#place([paint(cyl(1.7, 1.9, 0.5, 9), '#a29d98', { p: [0, 0.1, 0], top: '#cbc6bc' })], x, z);
    this.platforms.push({ x, z, w: 2.8, d: 2.8, yaw: 0, top: PLACES.stones.h + 0.35 });
  }

  #peak() {
    const { x, z } = PLACES.peak;
    this.#place([
      paint(ball(2), '#e8eef4', { p: [0, 0.6, 0], s: 0.85, top: '#fff' }), paint(ball(2), '#eef3f7', { p: [0, 1.65, 0], s: 0.58, top: '#fff' }),
      paint(new THREE.TorusGeometry(0.46, 0.13, 8, 18), '#5a8fc0', { p: [0, 1.27, 0], r: [Math.PI / 2, 0, 0] }), paint(box(0.22, 0.6, 0.1), '#5a8fc0', { p: [0.28, 0.95, 0.72], r: [-0.2, 0, 0.1] }),
      paint(cone(0.08, 0.5, 8), '#ef8d4a', { p: [0, 1.65, 0.75], r: [Math.PI / 2, 0, 0] }),
      ...[[-0.2, 1.8], [0.2, 1.8]].map(([a, b]) => paint(ball(1), '#3c3a42', { p: [a, b, 0.51], s: 0.06 })),
      ...[-1, 1].map((s) => paint(cyl(0.03, 0.05, 1.1, 5), '#7a5b48', { p: [s * 1.05, 1.05, 0], r: [0, 0, -s * 1.1] })),
      paint(cyl(0.55, 0.36, 0.5, 12), '#a7b0bb', { p: [0, 2.3, 0], top: '#c9d0d8' }),
    ], x, z, 0.4);
    this.col.add(x, z, 0.9);
    const flag = this.#place([paint(cyl(0.05, 0.06, 3.4, 6), '#d9c49a', { p: [0, 1.6, 0] })], x - 4, z + 2);
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.85, 8, 1).translate(0.75, 0, 0), toon({ color: '#ef8f6b', side: THREE.DoubleSide }));
    this.flag.position.y = 2.8;
    flag.add(this.flag);
  }

  #telescope() {
    const { x, z } = PLACES.telescope;
    this.#place([
      ...[0, 2.1, 4.2].map((a) => paint(cyl(0.05, 0.06, 1.6, 6), '#8a6a52', { p: [Math.cos(a) * 0.35, 0.65, Math.sin(a) * 0.35], r: [Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4] })),
      paint(cyl(0.24, 0.18, 1.5, 12), '#4d6fa3', { p: [0, 1.65, 0.1], r: [0.85, 0, 0], top: '#7f9fd0' }), paint(cyl(0.28, 0.28, 0.18, 12), '#f0c66a', { p: [0, 2.12, 0.64], r: [0.85, 0, 0] }), paint(cyl(0.11, 0.11, 0.35, 10), '#f0c66a', { p: [0, 1.08, -0.55], r: [0.85, 0, 0] }),
    ], x, z, 2.6);
    this.col.add(x, z, 0.55);
    this.#place([paint(box(3.2, 0.06, 2.4), '#e59a78', { p: [0, 0.04, 0] }), ...[-1, 0, 1].map((i) => paint(box(3.2, 0.065, 0.22), '#fbf1dc', { p: [0, 0.045, i * 0.8] })), paint(cyl(0.2, 0.17, 0.4, 10), '#7cc2ac', { p: [1, 0.25, 0.5] })], x + 3.5, z + 2, 0.5);
  }

  #meadow() {
    const { x, z, r: R } = PLACES.meadow;
    for (let i = 0; i < 38; i++) {
      const a = (i / 38) * 6.28, fx = x + Math.cos(a) * (R - 1), fz = z + Math.sin(a) * (R - 1);
      if ([0, 2.5, -2.5].some((o) => this.T.pathAt(fx - Math.sin(a) * o, fz + Math.cos(a) * o) > 0.02)) continue;
      this.#place([paint(box(0.24, 1.25, 0.24), '#a98362', { p: [-1.75, 0.45, 0] }), paint(box(3.9, 0.15, 0.1), '#c7a27c', { p: [0, 0.8, 0], r: [0, 0, 0.03] }), paint(box(3.9, 0.15, 0.1), '#c7a27c', { p: [0, 0.38, 0], r: [0, 0, -0.02] })], fx, fz, -a + Math.PI / 2);
      this.col.add(fx, fz, 0.9, PLACES.meadow.h + 0.8);
    }
    const bale = (dx, dz, yaw) => { this.#place([paint(cyl(0.95, 0.95, 1.3, 16), '#e3bf62', { p: [0, 0.85, 0], r: [Math.PI / 2, 0, 0], top: '#f5dc8c' })], x + dx, z + dz, yaw); this.col.add(x + dx, z + dz, 0.95, PLACES.meadow.h + 1.5); this.platforms.push({ x: x + dx, z: z + dz, w: 1.5, d: 1.3, yaw, top: PLACES.meadow.h + 1.75 }); };
    bale(-9, -10, 0.4); bale(-11.4, -8.6, 1.2); bale(12, 8, 2);
  }

  #camp() {
    const { x, z, h } = PLACES.camp;
    const f = [];
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; f.push(paint(ball(1), '#97928f', { p: [Math.cos(a) * 0.85, 0.1, Math.sin(a) * 0.85], s: [0.27, 0.2, 0.27], top: '#c4bfb6' })); }
    for (let i = 0; i < 4; i++) f.push(paint(cyl(0.1, 0.12, 1.2, 7), '#76594a', { p: [0, 0.28, 0], r: [1.1, i * 0.8, 0] }));
    this.#place(f, x, z);
    this.col.add(x, z, 0.9);
    this.flames = ['#ff8a3d', '#ffb648', '#ffe28a'].map((c, i) => {
      const m = new THREE.Mesh(cone(0.42 - i * 0.12, 1.25 - i * 0.3, 8), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9 }));
      m.position.set(x, h + 0.75 - i * 0.1, z);
      this.group.add(m);
      return m;
    });
    this.fire = new THREE.PointLight('#ff9a4a', 20, 22, 1.5);
    this.fire.position.set(x, h + 1.4, z);
    this.group.add(this.fire);
    // 텐트
    const tent = new THREE.BufferGeometry();
    const A = [-1.7, 0, 2], B = [1.7, 0, 2], D = [0, 2.5, 1.7], E = [-1.7, 0, -2], F = [1.7, 0, -2], G = [0, 2.5, -1.7];
    tent.setAttribute('position', new THREE.Float32BufferAttribute([A, D, G, A, G, E, B, G, D, B, F, G, E, G, F, D, A, [-0.35, 0, 2.02], D, [0.35, 0, 2.02], B].flat(), 3));
    tent.computeVertexNormals();
    const tm = this.#place([paint(tent, '#e2975c', { top: '#f6c48a' })], x - 5.5, z - 4, 0.95);
    tm.material = toon({ vertexColors: true, side: THREE.DoubleSide });
    this.col.add(x - 5.5, z - 4, 1.9);
    for (const [dx, dz, yaw] of [[2.9, 0.8, 1.3], [-0.6, 3, 0.2]]) {
      this.#place([paint(cyl(0.34, 0.34, 2.2, 10), '#8a6a52', { p: [0, 0.3, 0], r: [0, 0, Math.PI / 2], top: '#a78467' })], x + dx, z + dz, yaw);
      this.platforms.push({ x: x + dx, z: z + dz, w: 2.2, d: 0.6, yaw, top: h + 0.62 });
    }
  }

  #lighthouse() {
    const { x, z } = PLACES.lighthouse, parts = [];
    for (let i = 0; i < 5; i++) { const a = 2.3 - i * 0.2; parts.push(paint(cyl(a - 0.2, a, 2.4, 18), i % 2 ? '#e0705d' : '#fbf3e4', { p: [0, 1.2 + i * 2.4, 0] })); }
    parts.push(paint(cyl(2.7, 2.9, 0.6, 18), '#a59b92', { p: [0, 0.2, 0] }), paint(cyl(1.9, 1.7, 0.3, 18), '#5a6472', { p: [0, 12.1, 0] }), paint(new THREE.TorusGeometry(1.8, 0.05, 6, 26), '#5a6472', { p: [0, 12.9, 0], r: [Math.PI / 2, 0, 0] }),
      paint(cone(1.45, 1.4, 16), '#e0705d', { p: [0, 14.6, 0], top: '#f39a80' }), paint(ball(1), '#f0c66a', { p: [0, 15.4, 0], s: 0.18 }), paint(box(1.1, 1.9, 0.4), '#8a6a52', { p: [0, 1.4, 2.12] }));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; parts.push(paint(cyl(0.05, 0.05, 1.7, 5), '#5a6472', { p: [Math.cos(a) * 1.1, 13.1, Math.sin(a) * 1.1] }), paint(cyl(0.04, 0.04, 0.7, 5), '#5a6472', { p: [Math.cos(a) * 1.8, 12.55, Math.sin(a) * 1.8] })); }
    const body = this.#place(parts, x, z, -1.2);
    this.#lit(new THREE.SphereGeometry(0.62, 14, 10), body, [0, 13, 0]);
    this.col.add(x, z, 2.8);
    this.#door('lighthouse', '끝자락 등대', x, z, -1.2, 3.6);
    const g = cyl(4.5, 0.4, 60, 16).translate(0, 30, 0).rotateX(Math.PI / 2);
    this.beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffe9ae', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    this.beam.position.set(x, PLACES.lighthouse.h + 13, z);
    this.group.add(this.beam);
    this.#bench(x - 6, z + 6, 2.4);
  }

  #beach() {
    const { x, z } = PLACES.beach, u = [paint(cyl(0.06, 0.07, 3.2, 7), '#f3ead9', { p: [0, 1.4, 0] })];
    for (let i = 0; i < 8; i++) u.push(paint(new THREE.ConeGeometry(2, 0.8, 4, 1, true, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? '#fbf3e4' : '#f08a6c', { p: [0, 3, 0] }));
    const m = this.#place(u, x + 6, z - 3, 0);
    m.rotation.z = 0.14;
    m.material = toon({ vertexColors: true, side: THREE.DoubleSide });
    this.#place([paint(box(1.5, 0.07, 3), '#7cc2ac', { p: [0, 0.05, 0] }), paint(box(1.5, 0.075, 0.4), '#fbf3e4', { p: [0, 0.052, 0.7] })], x + 7.5, z - 2, 0.4);
    const castle = [];
    for (const [a, b, s] of [[0, 0, 1.2], [0.9, 0.3, 0.8], [-0.8, 0.4, 0.85], [0.1, 0.95, 0.7]]) castle.push(paint(cyl(0.34 * s, 0.44 * s, 0.9 * s, 10), '#dcc08a', { p: [a, 0.4 * s, b], top: '#f0dcae' }), paint(cone(0.4 * s, 0.45 * s, 10), '#e6cb95', { p: [a, 1.05 * s, b] }));
    this.#place(castle, x - 7, z - 4);
    this.col.add(x - 7, z - 3.6, 1.1);
  }

  /** 특정 지점에서 밟을 수 있는 가장 높은 바닥 */
  floorAt(x, z, y) {
    let top = -1e9;
    for (const p of this.platforms) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) > 12 || Math.abs(dz) > 12) continue;
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < p.w / 2 && Math.abs(lz) < p.d / 2 && y > p.top - 0.45) top = Math.max(top, p.top);
    }
    return top;
  }

  update(dt, t, night) {
    this.blades.rotation.z -= dt * 0.45;
    this.swing.rotation.x = Math.sin(t * 1.1) * 0.13;
    this.boat.position.y = 0.2 + Math.sin(t * 1.2) * 0.07;
    this.boat.rotation.z = Math.sin(t * 0.9) * 0.04;
    this.glow.color.lerpColors(DAY, LIT, night);
    this.beam.material.opacity = night * 0.16;
    this.beam.rotation.y = t * 0.5;
    this.fire.intensity = (6 + night * 34) * (0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.07);
    this.flames.forEach((f, i) => { f.scale.set(1 + Math.sin(t * 9 + i) * 0.1, 1 + Math.sin(t * 11 + i * 2) * 0.17, 1 + Math.cos(t * 8 + i) * 0.1); f.rotation.y = t * (1 + i); });
    for (const m of this.smoke) {
      const k = (t * 0.09 + m.userData.o) % 1;
      m.position.set(1.8 + k * k * 2.4 + Math.sin(t + k * 6) * 0.15, 6.2 + k * 4.6, -0.8);
      m.scale.setScalar(0.22 + k * 0.62);
      m.material.opacity = Math.sin(k * Math.PI) * 0.62;
    }
    const p = this.flag.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(t * 5 - p.getX(i) * 3.4) * 0.14 * p.getX(i));
    p.needsUpdate = true;
  }
}
const DAY = new THREE.Color('#b9d6dc'), LIT = new THREE.Color('#ffd477');
