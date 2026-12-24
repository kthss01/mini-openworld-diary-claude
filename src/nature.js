import * as THREE from 'three';
import { rng, paint, merge, toon, fbm } from './util.js';
import { PLACES } from './data.js';

export const wind = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uMe: { value: new THREE.Vector3() }, uGap: { value: 1.1 } };

/** 인스턴스 재질에 바람 흔들림(과 거리 축소)을 더한다. see면 카메라와 주인공 사이를 가리는 부분만 성글게 비친다. */
function windy(mat, { amount, base = 0, fade = null, flat = false, see = false }) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uTime;
    sh.uniforms.uCenter = wind.uCenter;
    sh.vertexShader = 'uniform float uTime; uniform vec3 uCenter;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
        float sway = max(0., position.y - ${base.toFixed(2)}) * ${amount.toFixed(3)};
        transformed.x += (sin(uTime * 1.7 + ip.x * .21 + ip.z * .17) + .5 * sin(uTime * 3.1 + ip.x * .9)) * sway;
        transformed.z += cos(uTime * 1.3 + ip.z * .23) * sway * .6;
        ${fade ? `transformed *= 1. - smoothstep(${fade[0].toFixed(1)}, ${fade[1].toFixed(1)}, distance(ip.xz, uCenter.xz));` : ''}
      #endif`);
    if (see) {
      sh.uniforms.uMe = wind.uMe; sh.uniforms.uGap = wind.uGap;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wAt = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwAt = instanceMatrix * wAt;\n#endif\nvAt = (modelMatrix * wAt).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec3 uMe; uniform float uGap;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec3 ray = uMe - cameraPosition; float q = clamp(dot(vAt - cameraPosition, ray) / dot(ray, ray), 0., 1.), off = distance(vAt, cameraPosition + ray * q);
        vec2 px = mod(floor(gl_FragCoord.xy), 4.);
        float grain = fract(dot(px, vec2(.5, .25)) + dot(floor(px / 2.), vec2(.125, .0625))) * .9 + .05;
        if (q < .94 && smoothstep(uGap * .6, uGap * 1.3, off) < grain) discard;`);
    }
    // 양면 재질의 뒷면도 위를 향한 빛을 받게 해서 풀잎이 검게 보이지 않도록 한다
    if (flat) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
  };
  mat.customProgramCacheKey = () => `windy-${amount}-${base}-${fade}-${flat}-${see}`;
  return mat;
}

const ico = (d = 1) => new THREE.IcosahedronGeometry(1, d);
let detail = 2; // 가까운 나무 2, 먼 나무 1
const blob = (c, top, p, s) => paint(ico(detail), c, { top, p, s });
const lod = (make) => { detail = 2; const near = make(); detail = 1; const far = make(); detail = 2; return [near, far]; };

function trunk(h, r0, r1, c = '#8a6a52') {
  return paint(new THREE.CylinderGeometry(r1, r0, h, 7), c, { p: [0, h / 2 - 0.3, 0], top: '#a78467' });
}

const GEO = {
  round: () => merge([trunk(2.4, 0.3, 0.2),
    blob('#5f9c55', '#93c86c', [0, 3.3, 0], [1.75, 1.5, 1.7]), blob('#629f56', '#a0d074', [0.95, 2.8, 0.35], [1.05, 0.9, 1]),
    blob('#5a9552', '#8fc46a', [-0.9, 2.75, -0.35], [1.1, 0.95, 1.05]), blob('#6ba95c', '#b0da7e', [0.1, 4.35, 0], [1.1, 0.95, 1.1])]),
  pine: () => merge([trunk(1.8, 0.26, 0.18, '#735849'),
    ...[[1.9, 1.75, 1.7], [3.05, 1.4, 1.55], [4.1, 1.0, 1.4], [5.0, 0.6, 1.1]].map(([y, r, h]) =>
      paint(new THREE.ConeGeometry(r, h, 9), '#3f7f63', { top: '#70ab7c', p: [0, y, 0], r: [0, y, 0] }))]),
  birch: () => merge([paint(new THREE.CylinderGeometry(0.13, 0.2, 3.6, 7), '#ded8cc', { p: [0, 1.5, 0], top: '#f6f1e6' }),
    ...[0.7, 1.5, 2.2].map((y, i) => paint(new THREE.BoxGeometry(0.2, 0.07, 0.1), '#6f675f', { p: [0.06 * (i - 1), y, 0.14] })),
    blob('#9cbf52', '#d9e283', [0, 3.7, 0], [1.05, 1.5, 1.05]), blob('#93b84f', '#cfdc7a', [0.45, 2.9, 0.2], [0.8, 0.8, 0.8])]),
  blossom: () => merge([trunk(2.2, 0.27, 0.17, '#7d6156'),
    blob('#e79fb0', '#fbd3d8', [0, 3.0, 0], [1.6, 1.25, 1.55]), blob('#e595aa', '#f9c8d0', [1.0, 2.65, 0.3], [0.95, 0.8, 0.9]),
    blob('#e9a6b5', '#fde0e2', [-0.85, 2.75, -0.3], [1.0, 0.85, 1]), blob('#efb3bf', '#fff0ee', [0.1, 3.95, 0.1], [0.95, 0.75, 0.95])]),
  palm: () => {
    const parts = [];
    for (let i = 0; i < 5; i++) parts.push(paint(new THREE.CylinderGeometry(0.17 - i * 0.012, 0.21 - i * 0.012, 0.95, 7), '#b0906a', { top: '#cbaa80', p: [i * i * 0.045, i * 0.85 + 0.2, 0], r: [0, 0, -i * 0.09] }));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      for (const [d, y, t] of [[0.65, 4.35, 0.25], [1.55, 4.0, 0.72]]) {
        parts.push(paint(new THREE.SphereGeometry(1, 6, 4), '#5aa565', { top: '#9ad07c', s: [0.62, 0.07, 0.27], r: [0, -a, -t], p: [0.72 + Math.cos(a) * d, y, Math.sin(a) * d] }));
      }
    }
    return merge(parts);
  },
  bush: () => merge([blob('#5f9a55', '#9acb6e', [0, 0.35, 0], [0.75, 0.6, 0.7]), blob('#588f50', '#8dc067', [0.55, 0.25, 0.1], [0.5, 0.42, 0.5]),
    ...[[0.1, 0.86, 0.35], [0.5, 0.55, 0.48], [-0.4, 0.62, 0.4], [0.2, 0.5, 0.66]].map((p) => paint(ico(1), '#e8705f', { p, s: 0.075 }))]),
  rock: () => {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + fbm(x * 1.7 + 5, y * 1.7 + z * 2.3, 2, 13) * 0.45;
      p.setXYZ(i, x * k, y * k * 0.72, z * k);
    }
    g.computeVertexNormals();
    return merge([paint(g, '#8f8b8d', { top: '#c9c4ba' })]);
  },
  grass: () => {
    const pos = [], col = [], nor = [], r = rng(3);
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28, d = r() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.28;
      const h = 0.17 + r() * 0.19, w = 0.05, lx = (r() - 0.5) * 0.2, lz = (r() - 0.5) * 0.2;
      pos.push(x - Math.cos(b) * w, -0.04, z - Math.sin(b) * w, x + Math.cos(b) * w, -0.04, z + Math.sin(b) * w, x + lx, h, z + lz);
      col.push(0.93, 0.95, 0.93, 0.93, 0.95, 0.93, 1.3, 1.3, 1.1);
      for (let q = 0; q < 3; q++) nor.push(0, 1, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  },
};
const flowerGeo = (petal, tip, n) => merge([
  paint(new THREE.CylinderGeometry(0.014, 0.02, 0.42, 4), '#6fa556', { p: [0, 0.2, 0] }),
  ...Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return paint(new THREE.SphereGeometry(1, 6, 4), petal, { top: tip, s: [0.085, 0.03, 0.055], r: [0, -a, 0.35], p: [Math.cos(a) * 0.085, 0.44, Math.sin(a) * 0.085] });
  }),
  paint(ico(1), '#f3c64f', { p: [0, 0.455, 0], s: [0.05, 0.035, 0.05] }),
]);

const CELL = 68;
export class Scatter {
  constructor(geo, mat, far, shadow) {
    const [near, low] = Array.isArray(geo) ? geo : [geo, geo];
    Object.assign(this, { near, low, mat, far, shadow, cells: new Map(), meshes: [] });
  }
  add(x, y, z, rot, scale, tilt = 0) {
    const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    if (!this.cells.has(k)) this.cells.set(k, []);
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    this.cells.get(k).push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rot, 0)), new THREE.Vector3(...s)));
  }
  build(group) {
    for (const [k, list] of this.cells) {
      const m = new THREE.InstancedMesh(this.near, this.mat, list.length);
      list.forEach((mx, i) => m.setMatrixAt(i, mx));
      m.castShadow = this.shadow;
      m.receiveShadow = true;
      m.computeBoundingSphere();
      const [cx, cz] = k.split(',').map((v) => (Number(v) + 0.5) * CELL);
      m.userData = { cx, cz };
      group.add(m);
      this.meshes.push(m);
    }
    this.cells.clear();
  }
  update(p) {
    for (const m of this.meshes) {
      const d = Math.hypot(m.userData.cx - p.x, m.userData.cz - p.z);
      m.visible = d < this.far + CELL * 0.6;
      m.castShadow = this.shadow && d < 100;
      m.geometry = d < 72 ? this.near : this.low;
    }
  }
}

/** 원형 충돌체 모음 (칸별로 나눠 빠르게 찾는다) */
export class Colliders {
  constructor() { this.map = new Map(); this.big = []; /* 카메라도 막는 큰 건물 */ this.live = []; /* 자동차처럼 움직이는 원 */ }
  add(x, z, r, top = 99) {
    if (r >= 2.4 && top === 99) this.big.push({ x, z, r });
    this.#put({ x, z, r, top }, r, r);
  }
  /**
   * 사각형 벽. w는 yaw로 돌리기 전의 x 폭, d는 z 폭. y가 low..top 사이일 때만 막는다.
   * tall(건물 꼭대기의 y)을 주면 그 높이까지 카메라도 막는다.
   */
  addBox(x, z, w, d, yaw = 0, { top = 99, low = -99, tall = null } = {}) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw), c = { x, z, hw: w / 2, hd: d / 2, cs, sn, top, low, tall };
    if (tall !== null) this.big.push(c);
    this.#put(c, Math.abs(cs) * c.hw + Math.abs(sn) * c.hd, Math.abs(sn) * c.hw + Math.abs(cs) * c.hd);
  }
  #put(c, rx, rz) {
    for (let i = Math.floor((c.x - rx) / 12); i <= Math.floor((c.x + rx) / 12); i++) for (let j = Math.floor((c.z - rz) / 12); j <= Math.floor((c.z + rz) / 12); j++) {
      const k = i * 1000 + j;
      if (!this.map.has(k)) this.map.set(k, []);
      this.map.get(k).push(c);
    }
  }
  /** 한 칸짜리 네모(x..x+1, z..z+1)와 겹치는 것이 있는지 */
  touches(x, z, y) {
    for (let i = Math.floor((x - 1) / 12); i <= Math.floor((x + 2) / 12); i++) for (let j = Math.floor((z - 1) / 12); j <= Math.floor((z + 2) / 12); j++) {
      for (const c of this.map.get(i * 1000 + j) ?? []) if (y < c.top && c.hw) {
        const dx = x + 0.5 - c.x, dz = z + 0.5 - c.z;
        if (y >= c.low && Math.abs(dx * c.cs - dz * c.sn) < c.hw + 0.4 && Math.abs(dx * c.sn + dz * c.cs) < c.hd + 0.4) return true;
      } else if (y < c.top && Math.hypot(c.x - Math.min(Math.max(c.x, x), x + 1), c.z - Math.min(Math.max(c.z, z), z + 1)) < c.r) return true;
    }
    return this.live.some((c) => Math.abs(y - c.y) < 2 && Math.hypot(c.x - x - 0.5, c.z - z - 0.5) < c.r + 0.6);
  }
  resolve(pos, radius) {
    const i0 = Math.floor(pos.x / 12), j0 = Math.floor(pos.z / 12);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      for (const c of this.map.get(i * 1000 + j) ?? []) {
        if (pos.y > c.top) continue;
        if (c.hw) { if (pos.y >= c.low) pushOut(c, pos, radius); continue; }
        const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + radius;
        if (d < m && d > 1e-4) { pos.x = c.x + (dx / d) * m; pos.z = c.z + (dz / d) * m; }
      }
    }
    for (const c of this.live) {
      if (c.off || Math.abs(pos.y - c.y) > 2) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + radius;
      if (d < m && d > 1e-4) { pos.x = c.x + (dx / d) * m; pos.z = c.z + (dz / d) * m; }
    }
  }
}
/** 사각형 밖으로 밀어낸다. 안쪽에 들어와 있으면 가장 가까운 면으로. */
function pushOut(c, pos, radius) {
  const dx = pos.x - c.x, dz = pos.z - c.z;
  let x = dx * c.cs - dz * c.sn, z = dx * c.sn + dz * c.cs;
  const ex = Math.abs(x) - c.hw, ez = Math.abs(z) - c.hd;
  if (ex >= radius || ez >= radius) return;
  if (ex > 0 && ez > 0) {
    const d = Math.hypot(ex, ez);
    if (d >= radius) return;
    x += Math.sign(x) * (ex / d) * (radius - d); z += Math.sign(z) * (ez / d) * (radius - d);
  } else if (ex > ez) x = (x < 0 ? -1 : 1) * (c.hw + radius);
  else z = (z < 0 ? -1 : 1) * (c.hd + radius);
  pos.x = c.x + x * c.cs + z * c.sn; pos.z = c.z - x * c.sn + z * c.cs;
}

export class Nature {
  /** plant(sets, terrain, colliders): 숲 대신 다른 배경에 심을 때 */
  constructor(terrain, colliders, plant = null) {
    this.terrain = terrain;
    this.group = new THREE.Group();
    const leaf = windy(toon({ vertexColors: true }), { amount: 0.02, base: 1.2, see: true });
    const soft = windy(toon({ vertexColors: true }), { amount: 0.16, fade: [70, 105] });
    const hard = toon({ vertexColors: true });
    const S = this.sets = {
      round: new Scatter(lod(GEO.round), leaf, 330, true), pine: new Scatter(GEO.pine(), leaf, 330, true),
      birch: new Scatter(lod(GEO.birch), leaf, 330, true), blossom: new Scatter(lod(GEO.blossom), leaf, 330, true),
      palm: new Scatter(GEO.palm(), leaf, 330, true), bush: new Scatter(lod(GEO.bush), hard, 150, true),
      rock: new Scatter(GEO.rock(), hard, 260, true),
      f0: new Scatter(flowerGeo('#f7f3ea', '#ffffff', 7), soft, 80, false), f1: new Scatter(flowerGeo('#f2a7b6', '#fbd0d6', 5), soft, 80, false),
      f2: new Scatter(flowerGeo('#f4b942', '#fbdc74', 6), soft, 80, false), f3: new Scatter(flowerGeo('#8f8fdc', '#bcbcf2', 5), soft, 80, false),
    };

    if (plant) { plant(S, terrain, colliders); for (const s of Object.values(S)) s.build(this.group); this.#initGrass(); return; }

    const r = rng(20261224), T = terrain, fl = PLACES.flowers, home = PLACES.home;
    for (let gx = -300; gx < 300; gx += 6.5) for (let gz = -300; gz < 300; gz += 6.5) {
      const x = gx + r() * 6, z = gz + r() * 6, pick = r(), roll = r(), rot = r() * 6.28, size = 0.85 + r() * 0.55;
      const h = T.heightAt(x, z), slope = T.slopeAt(x, z);
      if (h < 0.9 || T.pathAt(x, z) > 0.12 || slope > 0.26 || T.inClearing(x, z, 1.05)) continue;
      let kind = null;
      if (h < 2.0) { if (roll < (z > 120 ? 0.12 : 0.03)) kind = 'palm'; }
      else if (h > 24) { if (h < 43 && roll < 0.34) kind = 'pine'; }
      else {
        const f = T.forest(x, z);
        if (roll < 0.075 + f * 0.62) {
          if (Math.hypot(x - fl.x, z - fl.z) < 70 && pick < 0.6) kind = 'blossom';
          else if (Math.hypot(x - home.x, z - home.z) < 55 && pick < 0.3) kind = 'blossom';
          else if (f > 0.4) kind = pick < 0.55 ? 'pine' : pick < 0.88 ? 'round' : 'birch';
          else kind = pick < 0.68 ? 'round' : pick < 0.93 ? 'birch' : 'pine';
        }
      }
      if (!kind) continue;
      S[kind].add(x, h - 0.1, z, rot, [size, size * (0.92 + pick * 0.2), size]);
      colliders.add(x, z, 0.38 * size);
    }
    for (let i = 0; i < 1500; i++) {
      const x = (r() - 0.5) * 580, z = (r() - 0.5) * 580, h = T.heightAt(x, z), k = r(), s = r();
      if (h < 0.4 || T.pathAt(x, z) > 0.05 || T.inClearing(x, z)) continue;
      if (k < 0.3) {
        const q = 0.35 + s * s * 1.3;
        S.rock.add(x, h + q * 0.12, z, s * 9, q, k * 0.6);
        if (q > 0.6) colliders.add(x, z, q * 0.85, h + q * 0.7);
      } else if (h > 2.3 && h < 28 && T.slopeAt(x, z) < 0.25) S.bush.add(x, h - 0.05, z, s * 9, 0.7 + s * 0.6);
    }
    for (let i = 0; i < 5200; i++) {
      const inField = i < 2300;
      const a = r() * 6.28, d = Math.sqrt(r()) * 38;
      const x = inField ? fl.x + Math.cos(a) * d : (r() - 0.5) * 520, z = inField ? fl.z + Math.sin(a) * d : (r() - 0.5) * 520;
      const h = T.heightAt(x, z);
      if (h < 2.3 || h > 30 || T.pathAt(x, z) > 0.15 || T.slopeAt(x, z) > 0.2) continue;
      if (!inField && fbm(x * 0.05, z * 0.05, 2, 97) < 0.05) continue;
      const kind = inField ? Math.floor((fbm(x * 0.06, z * 0.06, 2, 101) + 0.5) * 4 + r() * 0.9) : Math.floor(r() * 4);
      S[`f${Math.min(3, Math.max(0, kind))}`].add(x, h, z, r() * 6.28, 0.85 + r() * 0.7);
    }
    for (const s of Object.values(S)) s.build(this.group);
    this.#initGrass();
  }

  // 풀은 플레이어 주변 칸에만 깔고, 이동하면 멀어진 칸을 앞쪽에 재활용한다.
  #initGrass() {
    this.gCell = 13; this.gRange = 3; this.perCell = 300;
    const mat = windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { amount: 0.22, fade: [27, 40], flat: true });
    const geo = GEO.grass(), n = this.gRange * 2 + 1;
    this.patches = [];
    for (let i = 0; i < n * n; i++) {
      const m = new THREE.InstancedMesh(geo, mat, this.perCell);
      m.setColorAt(0, new THREE.Color(1, 1, 1));
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.userData.key = '';
      this.patches.push(m);
      this.group.add(m);
    }
  }

  #fillGrass(m, ci, cj) {
    const T = this.terrain, S = this.gCell, r = rng((ci * 73856093) ^ (cj * 19349663)), c = _c;
    let n = 0;
    for (let i = 0; i < this.perCell; i++) {
      const x = (ci + r()) * S, z = (cj + r()) * S, rot = r() * 6.28, s = 0.75 + r() * 0.75;
      const h = T.heightAt(x, z);
      if (h < 2 || h > 34 || T.pathAt(x, z) > 0.22 || T.slopeAt(x, z) > 0.21 || Math.hypot(x + 3, z + 7) < 5.2) continue;
      _m.compose(_p.set(x, h, z), _q.setFromAxisAngle(_up, rot), _s.set(s, s, s));
      m.setMatrixAt(n, _m);
      m.setColorAt(n, T.colorAt(x, z, c).multiplyScalar(0.94 + (i % 5) * 0.03));
      n++;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor.needsUpdate = true;
    m.userData.key = `${ci},${cj}`;
  }

  update(time, p, eager = false) {
    wind.uTime.value = time;
    wind.uCenter.value.copy(p);
    for (const s of Object.values(this.sets)) s.update(p);
    const ci = Math.floor(p.x / this.gCell), cj = Math.floor(p.z / this.gCell), R = this.gRange;
    const have = new Set(this.patches.map((m) => m.userData.key)), want = [];
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      if (!have.has(`${ci + i},${cj + j}`)) want.push([ci + i, cj + j, i * i + j * j]);
    }
    if (!want.length) return;
    want.sort((a, b) => a[2] - b[2]);
    const free = this.patches.filter((m) => {
      if (!m.userData.key) return true;
      const [a, b] = m.userData.key.split(',').map(Number);
      return Math.abs(a - ci) > R || Math.abs(b - cj) > R;
    });
    for (const [a, b] of want.slice(0, eager ? 99 : 3)) this.#fillGrass(free.pop(), a, b);
  }
}
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
