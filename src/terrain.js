import * as THREE from 'three';
import { clamp, lerp, smoothstep, noise2, fbm } from './util.js';
import { PLACES, PATHS } from './data.js';

export const SIZE = 680, STEP = 2, HALF = SIZE / 2;
export const N = SIZE / STEP + 1;
export const CHUNK = 34; // 칸 수 → 68m

const pads = Object.entries(PLACES).map(([id, p]) => ({ id, ...p }));
const segments = [];
for (const path of PATHS) {
  const pts = path.map((q) => (typeof q === 'string' ? [PLACES[q].x, PLACES[q].z] : q));
  for (let i = 0; i < pts.length - 1; i++) segments.push([...pts[i], ...pts[i + 1]]);
}

function rawHeight(x, z) {
  const base = Math.max(1.8, 7.2 + fbm(x * 0.0085, z * 0.0085, 3, 3) * 13 + fbm(x * 0.03, z * 0.03, 3, 9) * 2.6);
  const pk = PLACES.peak;
  const md = Math.hypot(x - pk.x, z - pk.z);
  const ridge = 1 + fbm(x * 0.03, z * 0.03, 3, 21) * 0.42;
  const mount = 50 * Math.exp(-(md * md) / (2 * 37 * 37)) * ridge;
  const r = Math.hypot(x, z) + fbm(x * 0.012, z * 0.012, 3, 5) * 46;
  const land = 1 - smoothstep(228, 300, r);
  let h = lerp(-9, base + mount, land);
  for (const p of pads) {
    const d = Math.hypot(x - p.x, z - p.z);
    const w = 1 - smoothstep(p.r, p.r * 2 + 8, d);
    if (w > 0) h = lerp(h, p.h, w);
  }
  const L = PLACES.lake;
  const ld = Math.hypot(x - L.x, z - L.z) + noise2(x * 0.07, z * 0.07, 31) * 2.5;
  return lerp(h, -3.6, 1 - smoothstep(26, 45, ld));
}

function rawPath(x, z) {
  const wx = x + noise2(x * 0.045, z * 0.045, 41) * 3.4;
  const wz = z + noise2(x * 0.045, z * 0.045, 43) * 3.4;
  let best = 1e9;
  for (const [ax, az, bx, bz] of segments) {
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((wx - ax) * dx + (wz - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(wx - ax - dx * t, wz - az - dz * t));
  }
  return 1 - smoothstep(1.3, 3.1, best);
}

const C = (h) => new THREE.Color(h);
const PAL = {
  grassA: C('#a5cf72'), grassB: C('#82b961'), grassC: C('#c9dc83'), forest: C('#6fa25a'),
  sand: C('#f0dcae'), seabed: C('#b9b389'), rock: C('#a69f98'), rockB: C('#8e8a8c'),
  snow: C('#f5f8fb'), path: C('#dfc592'), bloom: C('#b8d978'),
};

export class Terrain {
  /** land: 섬 대신 쓸 땅 { height, path, color, sink } (도시는 city-plan.js) */
  constructor(land = null) {
    this.land = land;
    this.height = new Float32Array(N * N);
    this.path = new Float32Array(N * N);
    this.color = new Float32Array(N * N * 3);
    this.normal = new Float32Array(N * N * 3);
    this.group = new THREE.Group();
    this.#sample();
    this.#shade();
    land?.sink(this.height);
    this.#build();
  }

  #sample() {
    const height = this.land?.height ?? rawHeight, path = this.land?.path ?? rawPath;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * STEP - HALF, z = j * STEP - HALF, k = j * N + i;
      this.height[k] = height(x, z);
      this.path[k] = this.height[k] > 0.6 ? path(x, z) : 0;
    }
  }

  #shade() {
    const H = this.height, c = new THREE.Color(), n = new THREE.Vector3();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i * STEP - HALF, z = j * STEP - HALF, h = H[k];
      const l = H[j * N + Math.max(0, i - 1)], r = H[j * N + Math.min(N - 1, i + 1)];
      const u = H[Math.max(0, j - 1) * N + i], d = H[Math.min(N - 1, j + 1) * N + i];
      n.set(l - r, STEP * 2, u - d).normalize().toArray(this.normal, k * 3);
      if (this.land) { this.land.color(x, z, h, 1 - n.y, this.path[k], c).toArray(this.color, k * 3); continue; }

      const v = fbm(x * 0.022, z * 0.022, 3, 61), fine = noise2(x * 0.21, z * 0.21, 67);
      c.lerpColors(PAL.grassA, PAL.grassB, smoothstep(-0.25, 0.3, v));
      c.lerp(PAL.grassC, smoothstep(0.15, 0.5, fbm(x * 0.03, z * 0.03, 2, 71)) * 0.7);
      c.lerp(PAL.forest, this.forest(x, z) * 0.65);
      const f = PLACES.flowers;
      c.lerp(PAL.bloom, 1 - smoothstep(18, 46, Math.hypot(x - f.x, z - f.z)));
      const steep = 1 - n.y;
      c.lerp(fine > 0 ? PAL.rock : PAL.rockB, smoothstep(0.2, 0.34, steep + fine * 0.03));
      c.lerp(PAL.snow, smoothstep(33, 40, h + fine * 3 - steep * 12));
      c.lerp(PAL.path, this.path[k] * 0.92 * (1 - smoothstep(30, 37, h) * 0.88));
      c.lerp(PAL.sand, 1 - smoothstep(1.35, 2.1, h + fine * 0.3));
      c.lerp(PAL.seabed, smoothstep(0, -4, h));
      c.multiplyScalar(1 + fine * 0.035);
      c.toArray(this.color, k * 3);
    }
  }

  #build() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const chunks = (N - 1) / CHUNK, W = CHUNK + 1;
    const index = [];
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
    for (let cj = 0; cj < chunks; cj++) for (let ci = 0; ci < chunks; ci++) {
      const pos = new Float32Array(W * W * 3), nor = new Float32Array(W * W * 3), col = new Float32Array(W * W * 3);
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const gi = ci * CHUNK + i, gj = cj * CHUNK + j, k = gj * N + gi, o = (j * W + i) * 3;
        pos[o] = gi * STEP - HALF; pos[o + 1] = this.height[k]; pos[o + 2] = gj * STEP - HALF;
        for (let q = 0; q < 3; q++) { nor[o + q] = this.normal[k * 3 + q]; col[o + q] = this.color[k * 3 + q]; }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(index);
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      this.group.add(m);
    }
  }

  /** 화면에 보이는 삼각형과 똑같이 보간한 높이 → 발이 뜨거나 묻히지 않는다. */
  heightAt(x, z) {
    const gx = clamp((x + HALF) / STEP, 0, N - 1.001), gz = clamp((z + HALF) / STEP, 0, N - 1.001);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * N + i, H = this.height;
    const b = H[k + 1], c = H[k + N];
    if (fx + fz < 1) { const a = H[k]; return a + (b - a) * fx + (c - a) * fz; }
    const d = H[k + N + 1];
    return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  #near(x, z) {
    const i = clamp(Math.round((x + HALF) / STEP), 0, N - 1), j = clamp(Math.round((z + HALF) / STEP), 0, N - 1);
    return j * N + i;
  }
  pathAt(x, z) { return this.path[this.#near(x, z)]; }
  slopeAt(x, z) { return 1 - this.normal[this.#near(x, z) * 3 + 1]; }
  colorAt(x, z, out) { return out.fromArray(this.color, this.#near(x, z) * 3); }

  /** 숲의 빽빽함 0..1 */
  forest(x, z) {
    const m = PLACES.mushrooms;
    const deep = 1 - smoothstep(35, 95, Math.hypot(x - m.x - 10, z - m.z - 5));
    return clamp(Math.max(deep, smoothstep(0.12, 0.34, fbm(x * 0.013, z * 0.013, 3, 83))), 0, 1);
  }

  /** 장소 중심의 빈터 안인가 */
  inClearing(x, z, scale = 1) {
    return pads.some((p) => p.id !== 'lake' && Math.hypot(x - p.x, z - p.z) < p.r * scale);
  }

  placeAt(x, z) {
    let best = null, bd = 1e9;
    for (const p of pads) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < (p.zone ?? p.r + 12) && d < bd) { best = p; bd = d; }
    }
    return best;
  }

  /** 물 셰이더가 얕은 곳을 알아보도록 높이를 텍스처로 굽는다 (-8..8m). */
  depthTexture() {
    const data = new Uint8Array(N * N);
    for (let k = 0; k < data.length; k++) data[k] = clamp((this.height[k] + 8) / 16, 0, 1) * 255;
    const t = new THREE.DataTexture(data, N, N, THREE.RedFormat);
    t.unpackAlignment = 1;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  /** 미니맵용 그림 */
  mapCanvas() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N);
    const c = new THREE.Color(), deep = C('#7fb9c9'), shallow = C('#a9d8d6');
    for (let k = 0; k < N * N; k++) {
      const h = this.height[k];
      if (h < 0) c.lerpColors(shallow, deep, clamp(-h / 5, 0, 1));
      else c.fromArray(this.color, k * 3).multiplyScalar(0.85 + 0.3 * this.normal[k * 3 + 1] - this.normal[k * 3] * 0.35);
      c.convertLinearToSRGB();
      img.data[k * 4] = clamp(c.r, 0, 1) * 255; img.data[k * 4 + 1] = clamp(c.g, 0, 1) * 255;
      img.data[k * 4 + 2] = clamp(c.b, 0, 1) * 255; img.data[k * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }
}
