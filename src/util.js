import * as THREE from 'three';

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
/** 넘치지 않는 스프링: o[key]를 target으로, 속도 o[key + 'V']까지 이어지게 옮긴다. */
export function spring(o, key, target, omega, dt) {
  const vk = `${key}V`, x = o[key] - target, v = o[vk] ?? 0;
  const k = (v + omega * x) * dt, e = Math.exp(-omega * dt);
  o[vk] = (v - omega * k) * e;
  return (o[key] = target + (x + k) * e);
}
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const dampAngle = (a, b, rate, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-rate * dt));

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 부드러운 값 노이즈, -1..1 */
export function noise2(x, z, seed = 1) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}

export function fbm(x, z, octaves = 4, seed = 1) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * f, z * f, seed + i * 17) * amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** 도형에 위치·회전·크기를 적용하고 정점 색을 입힌다. top을 주면 아래→위 그라데이션. */
export function paint(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, top = null } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  _s.set(...(Array.isArray(s) ? s : [s, s, s]));
  _m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s);
  g.applyMatrix4(_m);
  const pos = g.attributes.position;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const c0 = new THREE.Color(color), c1 = new THREE.Color(top ?? color), c = new THREE.Color();
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    c.lerpColors(c0, c1, (pos.getY(i) - min.y) / (max.y - min.y || 1));
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** paint()로 만든 도형들을 하나로 합친다 (드로우콜 절약). */
export function merge(list) {
  const out = new THREE.BufferGeometry();
  const total = list.reduce((n, g) => n + g.attributes.position.count, 0);
  for (const name of ['position', 'normal', 'color']) {
    const arr = new Float32Array(total * 3);
    let o = 0;
    for (const g of list) {
      arr.set(g.attributes[name].array, o);
      o += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  for (const g of list) g.dispose();
  return out;
}

const ramp = new THREE.DataTexture(new Uint8Array([135, 195, 240, 255]), 4, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

export const toon = (opts = {}) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...opts });
/** 정점 색을 쓰는 공용 재질 */
export const paintMat = toon({ vertexColors: true });
