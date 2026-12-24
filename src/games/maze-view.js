import * as THREE from 'three';
import { toon, paint, merge, rng, clamp, smoothstep, damp } from '../util.js';
import { Hero } from '../hero.js';
import { CELL, HALF_WALL, HAMMER_LEN, trapState, crumbleState } from './maze-rules.js';

// 미로를 그리는 곳. 규칙은 maze-rules.js가 정하고, 여기서는 시각 t의 모습만 보여 준다.

const WALL = 2.05;
/** 네 구역의 색과 이름. 색만으로 구별하지 않도록 벽 위 장식도 서로 다르다. */
export const ZONES = [
  { name: '분홍 꽃길', wall: '#f0a3b2', top: '#ffd9dd', floor: ['#fbece6', '#f5dcd8'], ink: '#c4566c' },
  { name: '노란 해바라기길', wall: '#ecc068', top: '#ffe9ad', floor: ['#fdf4dc', '#f5e6bd'], ink: '#97690f' },
  { name: '초록 버섯길', wall: '#7fc3a5', top: '#bfead3', floor: ['#e8f6ec', '#d2ecdb'], ink: '#2f7c5c' },
  { name: '보라 별길', wall: '#a49dd8', top: '#d5d0f5', floor: ['#efeefa', '#dfdcf3'], ink: '#6459ab' },
];
export const EXIT_NAME = '출구';
const SPIN = (d) => (-d * Math.PI) / 2; // 물체의 +x가 방향 d를 보게 한다

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, n = 14) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7));
/** 모서리가 둥근 막대. x 방향으로 눕는다. */
function bar(len, w, h, r) {
  const s = new THREE.Shape(), a = w / 2;
  s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(a, h - r); s.quadraticCurveTo(a, h, a - r, h); s.lineTo(-a + r, h); s.quadraticCurveTo(-a, h, -a, h - r);
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -len / 2).rotateY(Math.PI / 2);
}

function decorations() {
  const petals = (n, r, size, color, y) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283; return paint(new THREE.SphereGeometry(1, 7, 4), color, { p: [Math.cos(a) * r, y, Math.sin(a) * r], s: [size, size * 0.55, size] }); });
  const stem = (h) => paint(cyl(0.04, 0.05, h, 6), '#7fb06a', { p: [0, h / 2, 0] });
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + Math.PI / 2, q = i % 2 ? 0.15 : 0.32; starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  const star = new THREE.ExtrudeGeometry(starShape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  return [
    merge([stem(0.4), ...petals(5, 0.17, 0.15, '#fff3f4', 0.42), paint(ball(0.12, 9), '#f7cf6a', { p: [0, 0.47, 0] })]),
    merge([stem(0.45), ...petals(9, 0.23, 0.11, '#ffd34f', 0.48), paint(ball(0.18, 10), '#9a6a45', { p: [0, 0.5, 0], s: [1, 0.55, 1] })]),
    merge([paint(cyl(0.1, 0.14, 0.34, 10), '#fff6e2', { p: [0, 0.17, 0] }), paint(new THREE.SphereGeometry(0.33, 14, 5, 0, 6.283, 0, 1.6), '#e8776a', { p: [0, 0.28, 0], s: [1, 0.85, 1] }), ...[[0.12, 0.53, 0.1], [-0.16, 0.48, 0.08], [0.02, 0.5, -0.17]].map((p) => paint(ball(0.06, 6), '#fffaf0', { p }))]),
    merge([paint(cyl(0.03, 0.04, 0.3, 6), '#8d83b8', { p: [0, 0.15, 0] }), paint(star, '#ffe28a', { p: [0, 0.5, -0.05] }), paint(star, '#ffe28a', { p: [-0.05, 0.5, 0], r: [0, Math.PI / 2, 0] })]),
  ];
}

/** 카메라와 주인공 사이를 가리는 벽은 그 부분만 성글게 비친다 */
function seeThrough(mat, u) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wAt = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwAt = instanceMatrix * wAt;\n#endif\nvAt = (modelMatrix * wAt).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec3 uEye, uMe;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec3 ray = uMe - uEye; float q = clamp(dot(vAt - uEye, ray) / dot(ray, ray), 0., 1.);
        float off = distance(vAt, uEye + ray * q);
        vec2 px = mod(floor(gl_FragCoord.xy), 4.);
        float grain = fract(dot(px, vec2(.5, .25)) + dot(floor(px / 2.), vec2(.125, .0625))) * .9 + .05;
        if (q < .985 && smoothstep(.55, 1.35, off) < grain) discard;`);
  };
  return mat;
}

export class MazeView {
  constructor(maze) {
    this.maze = maze;
    this.group = new THREE.Group();
    this.u = { uEye: { value: new THREE.Vector3() }, uMe: { value: new THREE.Vector3() } };
    this.mats = {};
    this.stage = new Map(); // 함정 번호 → 지금 단계 (소리 신호용)
    this.paint = toon({ vertexColors: true });
    this.#ground();
    this.#walls();
    this.#exit();
    this.live = maze.traps.map((t) => this.#trap(t)).filter(Boolean);
    this.#puffs();
  }
  mat(color) { return (this.mats[color] ??= toon({ color })); }
  mesh(geo, mat, parent = this.group, shadow = true) {
    const m = new THREE.Mesh(geo, typeof mat === 'string' ? this.mat(mat) : mat);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  /** list: [{ p, ry, s, color }] */
  #many(geo, mat, list, shadow = true) {
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((e, i) => {
      o.position.set(...e.p); o.rotation.set(0, e.ry ?? 0, 0); o.scale.setScalar(e.s ?? 1); o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (e.color) m.setColorAt(i, c.set(e.color));
    });
    m.castShadow = shadow; m.receiveShadow = true;
    m.frustumCulled = false;
    this.group.add(m);
    return m;
  }
  zoneOf(i) { return ZONES[this.maze.zone(i)] ?? null; }

  #ground() {
    const { maze } = this, W = maze.n * CELL, tiles = [], clouds = [], r = rng(maze.seed ^ 77);
    for (let i = 0; i < maze.n * maze.n; i++) {
      const p = [maze.x(i), -0.2, maze.z(i)], kind = maze.trapAt.get(i)?.kind;
      if (kind === 'crumble') { for (let k = 0; k < 5; k++) clouds.push({ p: [p[0] + (r() - 0.5) * 2.6, -2.5 + r() * 0.3, p[2] + (r() - 0.5) * 2.6], s: 0.8 + r() * 0.5 }); continue; }
      const z = this.zoneOf(i), odd = (maze.col(i) + maze.row(i)) % 2;
      tiles.push({ p, color: kind === 'ice' ? (odd ? '#c5e9f8' : '#d6f1fb') : z ? z.floor[odd] : '#fff6dc' });
    }
    this.#many(box(CELL, 0.4, CELL), toon({}), tiles, false);
    if (clouds.length) this.#many(ball(1, 10), toon({ emissive: '#8f9cb8', emissiveIntensity: 0.5 }), clouds, false);
    // 구멍 아래의 그늘, 미로를 두른 풀밭, 하늘에 뜬 섬의 바닥
    this.mesh(box(W + 1, 0.4, W + 1), '#8e84ab', this.group, false).position.y = -3.4;
    const rim = 7, side = bar(W + rim * 2, rim, 3.4, 0.8);
    for (let k = 0; k < 4; k++) {
      const m = this.mesh(side, '#a9cf8f', this.group, false), a = (k * Math.PI) / 2;
      m.rotation.y = a; m.position.set(Math.sin(a) * (W / 2 + rim / 2), -3.5, Math.cos(a) * (W / 2 + rim / 2));
    }
    const rock = this.mesh(new THREE.CylinderGeometry((W + rim * 2) * 0.7, W * 0.18, W * 0.4, 4, 3), '#b9a08d', this.group, false);
    rock.rotation.y = Math.PI / 4; rock.position.y = -3.5 - W * 0.2;
    // 얼음의 눈송이 무늬
    const flake = merge([0, 1, 2].map((k) => paint(box(1.1, 0.02, 0.07), '#ffffff', { r: [0, (k * Math.PI) / 3, 0] }))), ice = [];
    for (const t of maze.traps) if (t.kind === 'ice') for (let k = 0; k < 3; k++) ice.push({ p: [t.x + (r() - 0.5) * 2.4, 0.012, t.z + (r() - 0.5) * 2.4], ry: r() * 3, s: 0.5 + r() * 0.6 });
    if (ice.length) this.#many(flake, new THREE.MeshBasicMaterial({ color: '#ffffff' }), ice, false);
    // 출발점
    maze.starts.forEach((i) => { const m = this.mesh(cyl(1.15, 1.15, 0.05, 32), '#fffaf0', this.group, false); m.position.set(maze.x(i), 0.02, maze.z(i)); });
  }

  #walls() {
    const { maze } = this, long = [], tops = [], posts = [], caps = [], small = [[], [], [], []], large = [[], [], [], []], r = rng(maze.seed ^ 991);
    for (let i = 0; i < maze.n * maze.n; i++) for (let d = 0; d < 4; d++) {
      if (maze.isOpen(i, d) || (d > 1 && maze.step(i, d) >= 0)) continue; // 두 칸 사이의 벽은 한 번만
      const x = maze.x(i) + [2, 0, -2, 0][d], z = maze.z(i) + [0, 2, 0, -2][d], zone = this.zoneOf(i) ?? this.zoneOf(maze.step(i, d));
      long.push({ p: [x, 0, z], ry: d % 2 ? 0 : Math.PI / 2, color: zone.wall });
      tops.push({ p: [x, WALL - 0.3, z], ry: d % 2 ? 0 : Math.PI / 2, color: zone.top });
    }
    const m = maze.n + 1;
    for (let k = 0; k < m * m; k++) if (maze.posts[k]) {
      const x = ((k % m) - maze.n / 2) * CELL, z = (Math.floor(k / m) - maze.n / 2) * CELL, i = maze.cellAt(x * 0.999, z * 0.999), zi = maze.zone(i), zone = ZONES[Math.max(zi, 0)];
      posts.push({ p: [x, 0, z], color: zone.wall });
      caps.push({ p: [x, WALL + 0.05, z], color: zone.top });
      if (r() < 0.55) small[Math.max(zi, 0)].push({ p: [x, WALL + 0.2, z], ry: r() * 6.28, s: 1 + r() * 0.5 });
    }
    // 막다른 곳의 벽 위에는 커다란 표지물이 서 있다
    for (let i = 0; i < maze.n * maze.n; i++) {
      const w = maze.ways(i);
      if (w.length !== 1 || maze.starts.includes(i)) continue;
      const d = (w[0] + 2) & 3;
      large[maze.zone(i)].push({ p: [maze.x(i) + [2, 0, -2, 0][d], WALL + 0.02, maze.z(i) + [0, 2, 0, -2][d]], ry: r() * 6.28, s: 2.7 });
    }
    const plain = seeThrough(toon({}), this.u), painted = seeThrough(toon({ vertexColors: true }), this.u);
    this.#many(bar(CELL, HALF_WALL * 2, WALL - 0.1, 0.05), plain, long);
    this.#many(bar(CELL, HALF_WALL * 2 + 0.16, 0.42, 0.18), plain, tops);
    this.#many(cyl(HALF_WALL + 0.06, HALF_WALL + 0.1, WALL + 0.1, 14).translate(0, WALL / 2, 0), plain, posts);
    this.#many(new THREE.SphereGeometry(HALF_WALL + 0.16, 14, 6, 0, 6.2832, 0, 1.7), plain, caps, false);
    for (const m of this.group.children) if (m.material === plain) m.receiveShadow = false; // 그늘진 면이 탁해지지 않게
    decorations().forEach((geo, k) => { if (small[k].length) this.#many(geo, painted, small[k], false); if (large[k].length) this.#many(geo, painted, large[k]); });
  }

  #exit() {
    const g = (this.gate = new THREE.Group());
    this.group.add(g);
    this.mesh(cyl(1.75, 1.85, 0.14, 40), '#ffe7a3', g, false).position.y = 0.03;
    this.mesh(cyl(1.35, 1.35, 0.04, 40), '#fffaf0', g, false).position.y = 0.11;
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + Math.PI / 2, q = i % 2 ? 0.42 : 0.95; shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
    const flat = this.mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), '#f4b54a', g, false);
    flat.position.y = 0.14;
    this.star = this.mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3 }).translate(0, 0, -0.15).scale(0.6, 0.6, 0.6), toon({ color: '#ffd15c', emissive: '#c98a1a', emissiveIntensity: 0.35 }), g);
    this.beam = this.mesh(new THREE.CylinderGeometry(1.45, 1.45, 16, 32, 1, true).translate(0, 8, 0), new THREE.MeshBasicMaterial({ color: '#fff0b0', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }), g, false);
    this.beam.receiveShadow = false;
  }

  /** 함정 하나. 돌려주는 update(t, steps)가 그 시각의 모습으로 바꾼다. */
  #trap(t) {
    if (t.kind === 'ice') return null;
    const g = new THREE.Group(), geo = (this.geo ??= this.#trapShapes());
    g.position.set(t.x, 0, t.z);
    if (t.kind !== 'hammer') g.rotation.y = SPIN(t.dir);
    this.group.add(g);
    const add = (geometry, mat, shadow = true) => this.mesh(geometry, mat, g, shadow);
    let update;
    if (t.kind === 'spike') {
      const plate = add(geo.plate, '#cfc3da', false), cones = add(geo.cones, this.paint);
      plate.position.y = 0.03;
      update = (time) => {
        const s = trapState(t, time), warn = s.stage === 'warn';
        plate.material = this.mat(s.stage === 'on' ? '#ee8276' : warn ? '#f8cb62' : '#cfc3da');
        cones.position.y = s.stage === 'on' ? -0.85 + 0.9 * (0.25 + s.k * 0.75) : warn ? -0.68 + Math.sin(time * 38) * 0.05 : -0.85 + 0.9 * s.k;
        cones.visible = cones.position.y > -0.84;
        return s.stage;
      };
    } else if (t.kind === 'crumble') {
      const tile = add(geo.biscuit, this.paint, false);
      update = (time, steps) => {
        const s = crumbleState(steps.get(t.id), time), grow = s.stage === 'on' ? smoothstep(0.86, 1, s.u) : 1;
        tile.position.set(s.stage === 'warn' ? Math.sin(time * 47) * 0.05 : 0, 0, s.stage === 'warn' ? Math.cos(time * 41) * 0.05 : 0);
        tile.rotation.z = 0;
        if (s.stage === 'warn') tile.position.y = -0.04 - s.u * 0.06;
        else if (s.stage === 'on') { const f = s.u * 2.8; tile.position.y = grow > 0 ? -0.6 * (1 - grow) : -11 * f * f; tile.rotation.z = grow > 0 ? 0 : f * 0.5; }
        tile.scale.setScalar(s.stage === 'on' && grow > 0 ? Math.max(grow, 0.01) : 1);
        tile.visible = tile.position.y > -3;
        return s.stage;
      };
    } else if (t.kind === 'gate') {
      add(geo.frame, this.paint);
      const bars = add(geo.bars, this.paint), lamps = add(geo.lamps, '#86d3a4', false);
      update = (time) => {
        const s = trapState(t, time);
        lamps.material = this.mat(s.stage === 'on' ? '#ea7466' : s.stage === 'warn' && Math.sin(time * 22) > -0.2 ? '#ffd257' : '#86d3a4');
        bars.position.y = s.stage === 'on' ? -1.95 * (1 - s.k) : s.stage === 'warn' ? -1.75 + Math.sin(time * 30) * 0.03 : -1.95 * (1 - s.k);
        return s.stage;
      };
    } else if (t.kind === 'wind') {
      add(geo.arrows, this.paint, false).position.y = 0.02;
      add(geo.stands, this.paint);
      const fans = [-1, 1].map((s) => { const f = add(geo.fan, this.paint); f.position.set(1.55, 1.25, s * 1.33); return f; });
      const gust = add(geo.gust, this.air ??= new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false }), false);
      gust.receiveShadow = false;
      let turn = 0, last = 0, speed = 0;
      update = (time) => {
        const s = trapState(t, time), dt = clamp(time - last, 0, 0.1);
        last = time;
        speed = damp(speed, s.stage === 'on' ? 26 : s.stage === 'warn' ? 13 : 1.2, 6, dt);
        turn += speed * dt;
        for (const f of fans) f.rotation.x = turn;
        gust.visible = s.stage === 'on';
        gust.position.x = 1.2 - ((time * 9) % 2.4);
        return s.stage;
      };
    } else {
      add(geo.disc, this.paint, false).position.y = 0.02;
      add(geo.pole, this.paint);
      const arm = add(geo.mallet, this.paint);
      update = (time) => { arm.rotation.y = -trapState(t, time).angle; return 'on'; };
    }
    return { t, g, update };
  }

  #trapShapes() {
    const cones = [], cracks = [], arrows = [], gust = [], bars = [], r = rng(5);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) cones.push(paint(new THREE.ConeGeometry(0.2, 0.85, 10), '#f7b6a8', { top: '#fffaf0', p: [(a - 1.5) * 0.66, 0.42, (b - 1.5) * 0.66] }));
    for (const [x, z, len, ry] of [[-0.7, -0.5, 1.5, 0.5], [0.3, 0.1, 1.3, -0.4], [0.9, 0.8, 1.2, 0.9], [-0.6, 1, 1.1, -0.9], [0.8, -1, 1, 1.4]]) cracks.push(paint(box(len, 0.02, 0.07), '#a97a4d', { p: [x, 0.005, z], r: [0, ry, 0] }));
    for (let k = 0; k < 16; k++) cracks.push(paint(cyl(0.09, 0.09, 0.02, 8), '#c4935f', { p: [((k % 4) - 1.5) * 0.95, 0.006, (Math.floor(k / 4) - 1.5) * 0.95] }));
    for (const x of [-1, 0.1, 1.2]) for (const s of [-1, 1]) arrows.push(paint(box(0.62, 0.03, 0.15), '#9fd3ea', { p: [x - 0.35, 0, s * 0.2], r: [0, s * 0.75, 0] }));
    for (let k = 0; k < 14; k++) gust.push(paint(box(0.5 + r() * 0.7, 0.035, 0.045), '#ffffff', { p: [(r() - 0.5) * 3 - 0.2, 0.35 + r() * 1.3, (r() - 0.5) * 2.7] }));
    for (let k = 0; k < 6; k++) bars.push(paint(new THREE.CapsuleGeometry(0.13, 1.45, 4, 10), k % 2 ? '#fffaf0' : '#f29c8f', { p: [0, 0.86, (k - 2.5) * 0.5] }));
    bars.push(paint(box(0.14, 0.14, 3), '#f7c65f', { p: [0, 1.15, 0] }));
    const both = (f) => [-1, 1].flatMap(f), blades = [];
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; blades.push(paint(ball(1, 10), ['#f29c8f', '#ffe08a', '#8fcfb0', '#b3abe2'][k], { p: [0, Math.sin(a) * 0.36, Math.cos(a) * 0.36], r: [-a, 0, 0], s: [0.07, 0.17, 0.34] })); }
    return {
      plate: box(2.75, 0.06, 2.75), cones: merge(cones),
      biscuit: merge([paint(box(CELL - 0.06, 0.4, CELL - 0.06), '#e6bd87', { top: '#f3d3a3', p: [0, -0.2, 0] }), ...cracks]),
      frame: merge([...both((s) => [paint(cyl(0.2, 0.24, 2.3, 12), '#fff3dc', { p: [0, 1.15, s * 1.58] }), paint(cyl(0.225, 0.225, 0.2, 12), '#f29c8f', { p: [0, 0.8, s * 1.58] }), paint(cyl(0.225, 0.225, 0.2, 12), '#f29c8f', { p: [0, 1.5, s * 1.58] })]), paint(box(0.5, 0.04, 3.1), '#d9cbb7', { p: [0, 0.02, 0] })]),
      lamps: merge(both((s) => [paint(ball(0.27), '#ffffff', { p: [0, 2.5, s * 1.58] })])), bars: merge(bars),
      arrows: merge(arrows), gust: merge(gust), fan: merge([...blades, paint(ball(0.1, 8), '#fffaf0')]),
      stands: merge(both((s) => [paint(cyl(0.06, 0.09, 1.25, 8), '#fff3dc', { p: [1.68, 0.62, s * 1.33] })])),
      disc: merge([paint(new THREE.RingGeometry(1.34, 1.6, 40).rotateX(-Math.PI / 2), '#f3b0a4'), paint(new THREE.CircleGeometry(1.34, 32).rotateX(-Math.PI / 2), '#fbdcd3')]),
      pole: merge([paint(cyl(0.24, 0.32, 1, 14), '#fff3dc', { p: [0, 0.5, 0] }), paint(ball(0.3), '#f7c65f', { p: [0, 1.05, 0] })]),
      mallet: merge([paint(cyl(0.08, 0.08, HAMMER_LEN - 0.2, 8), '#d9a56c', { p: [HAMMER_LEN / 2, 0.68, 0], r: [0, 0, Math.PI / 2] }), paint(new THREE.CapsuleGeometry(0.33, 0.5, 6, 14), '#ee8276', { p: [HAMMER_LEN - 0.15, 0.68, 0], r: [Math.PI / 2, 0, 0] }), ...both((s) => [paint(cyl(0.36, 0.36, 0.1, 14), '#ffe08a', { p: [HAMMER_LEN - 0.15, 0.68, s * 0.27], r: [Math.PI / 2, 0, 0] })])]),
    };
  }

  #puffs() {
    this.dust = Array.from({ length: 24 }, () => { const m = this.mesh(this.puffGeo ??= new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }), this.group, false); m.visible = false; m.userData = { life: 0, v: new THREE.Vector3() }; return m; });
    this.di = 0;
  }
  puff(x, y, z, n = 6, color = '#fff3d8', spread = 1.6) {
    for (let i = 0; i < n; i++) {
      const m = this.dust[this.di++ % this.dust.length], a = Math.random() * 6.28;
      m.material.color.set(color);
      m.position.set(x, y + 0.15, z); m.visible = true;
      m.userData.life = 1; m.userData.v.set(Math.cos(a) * spread, 0.8 + Math.random(), Math.sin(a) * spread);
    }
  }

  /** focus는 카메라가 보는 사람의 자리(경기장 좌표). 가까운 함정이 새 단계에 들어가면 onStage(함정, 단계, 거리) */
  update(t, dt, steps, focus, onStage) {
    for (const { t: trap, g, update } of this.live) {
      const far = Math.max(Math.abs(trap.x - focus.x), Math.abs(trap.z - focus.z));
      g.visible = far < 40;
      if (!g.visible) continue;
      const stage = update(t, steps);
      if (stage !== this.stage.get(trap.id)) { this.stage.set(trap.id, stage); if (far < 7) onStage(trap, stage, far); }
    }
    this.star.position.y = 3.3 + Math.sin(t * 2) * 0.15; this.star.rotation.y = t * 1.2;
    this.beam.material.opacity = 0.17 + Math.sin(t * 2.6) * 0.05;
    for (const m of this.dust) {
      const u = m.userData;
      if (u.life <= 0) { m.visible = false; continue; }
      u.life -= dt * 1.9;
      m.position.addScaledVector(u.v, dt); u.v.multiplyScalar(Math.max(0, 1 - dt * 2.5));
      m.scale.setScalar(0.1 + (1 - u.life) * 0.22);
      m.material.opacity = Math.max(0, u.life) * 0.75;
    }
  }
  /** eye, me는 세상 좌표 */
  aim(eye, me) { this.u.uEye.value.copy(eye); this.u.uMe.value.copy(me); this.u.uMe.value.y += 0.7; }

  dispose() {
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) m.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    for (const m of Object.values(this.mats)) m.dispose();
    this.group.removeFromParent();
  }
}

// ── 사람들 ───────────────────────────
function nameTag(name, color) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = 256; cv.height = 80;
  c.font = '700 42px Gaegu, "Malgun Gothic", sans-serif';
  const w = Math.min(248, c.measureText(name).width + 70), x = (256 - w) / 2;
  c.fillStyle = '#fffaf0';
  c.beginPath(); c.roundRect(x, 10, w, 60, 22); c.fill();
  c.fillStyle = color;
  c.beginPath(); c.arc(x + 27, 40, 9, 0, 7); c.fill();
  c.fillStyle = '#40394a'; c.textBaseline = 'middle';
  c.fillText(name, x + 46, 42, 190);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, transparent: true, depthWrite: false }));
}

/** 달리는 캐릭터 하나와 이름표, 어질어질 별. hero를 주면(내 캐릭터) 그것을 빌려 쓴다. */
export class Avatar {
  constructor(parent, { look, name, color, hero = null }) {
    this.mine = !!hero;
    this.hero = hero ?? new Hero(look);
    this.group = new THREE.Group();
    parent.add(this.group);
    if (!hero) { this.group.add(this.hero.root); this.tag = nameTag(name, color); this.group.add(this.tag); }
    this.stars = new THREE.Group();
    this.starGeo = new THREE.OctahedronGeometry(0.1);
    this.starMat = new THREE.MeshBasicMaterial({ color: '#ffd257' });
    for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(this.starGeo, this.starMat), a = (k / 4) * 6.283; m.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55); this.stars.add(m); }
    this.group.add(this.stars);
    this.yaw = null; this.wasUp = false; this.vy = 0;
  }
  /** s: { x, z, y, yaw, speed, ground, dizzy, falling } 발을 디디면 true */
  draw(dt, s, calm, camera, origin) {
    const p = this.group.position;
    this.vy = damp(this.vy, dt > 0 ? clamp((s.y - p.y) / dt, -12, 12) : 0, 20, dt);
    p.set(s.x, s.y, s.z);
    this.yaw = this.yaw === null ? s.yaw : this.yaw + Math.atan2(Math.sin(s.yaw - this.yaw), Math.cos(s.yaw - this.yaw));
    if (this.mine) this.hero.root.position.copy(p).add(origin);
    this.hero.root.rotation.y = this.yaw;
    if (s.ground && this.wasUp) this.hero.land(7);
    this.wasUp = !s.ground;
    this.stars.visible = s.dizzy;
    this.stars.position.y = 1.95; this.stars.rotation.y += dt * 5;
    const stepped = this.hero.update(dt, { speed: s.dizzy ? 0 : s.speed, vy: s.ground ? 0 : this.vy, yaw: this.yaw, grounded: s.ground, swim: false, glide: false, sit: s.dizzy && s.ground, write: false, calm });
    if (this.tag) {
      const size = clamp(camera.position.distanceTo(_v.copy(p).add(origin)) * 0.085, 0.75, 3);
      this.tag.scale.set(size * 1.6, size * 0.5, 1);
      this.tag.position.y = 2.25 + size * 0.2;
    }
    return stepped;
  }
  set visible(on) { this.group.visible = on; if (this.mine) this.hero.root.visible = on; }
  dispose() {
    if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); }
    if (!this.mine) this.hero.dispose();
    this.starGeo.dispose(); this.starMat.dispose();
    this.group.removeFromParent();
  }
}
const _v = new THREE.Vector3();
