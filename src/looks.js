import * as THREE from 'three';
import { toon } from './util.js';

// 고를 수 있는 주인공들. 모두 이 게임을 위해 새로 디자인한 오리지널 캐릭터다.
// 새 캐릭터는 LOOKS에 하나 더 적으면 선택 화면에 자동으로 나타난다.
const INK = '#33303d';
const mats = {};
export const mat = (c) => (mats[c] ??= toon({ color: c }));
export const sph = new THREE.SphereGeometry(1, 24, 18);
const cap = (r, h) => new THREE.CapsuleGeometry(r, h, 5, 12);

export function part(parent, geo, m, p = [0, 0, 0], s = 1, r = [0, 0, 0]) {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  o.position.set(...p);
  o.scale.set(...(Array.isArray(s) ? s : [s, s, s]));
  o.rotation.set(...r);
  o.castShadow = true;
  parent.add(o);
  return o;
}
export function pivot(parent, p) {
  const g = new THREE.Group();
  g.position.set(...p);
  parent.add(g);
  return g;
}

/** 타원 머리 표면의 z */
const face = ([a, b, c], x, y) => c * Math.sqrt(Math.max(0, 1 - (x / a) ** 2 - (y / b) ** 2));
/** 몸이나 머리에 딱 붙는 얼룩: dir 방향으로 angle만큼 덮는다 */
function patch(parent, size, color, dir, angle, p = [0, 0, 0]) {
  const g = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, angle);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()));
  return part(parent, g, color, p, size.map((v) => v * 1.012));
}

function eyes(head, size, { x = 0.2, y = 0.035, w = 0.055, h = 0.075, color = INK, pupil = false } = {}) {
  return [-1, 1].map((s) => {
    const e = pivot(head, [s * x, y, face(size, x, y) - 0.008]);
    e.rotation.y = s * 0.36;
    part(e, sph, color, [0, 0, 0], [w, h, 0.03]);
    if (pupil) part(e, sph, INK, [0, -0.002, 0.012], [w * 0.62, h * 0.66, 0.024]);
    part(e, sph, new THREE.MeshBasicMaterial({ color: '#fff' }), [0.016, h * 0.38, 0.024], 0.018);
    return e;
  });
}
function cheeks(head, size, color, x = 0.33, y = -0.085) {
  for (const s of [-1, 1]) part(head, sph, color, [s * x, y, face(size, x, y) - 0.004], [0.07, 0.042, 0.03], [0, s * 0.75, 0]);
}
/** 강아지 주둥이: 도톰한 볼 두 개와 코, 입 */
function snout(head, size, { color, nose = INK, w = 0.115, y = -0.12, out = 0.07, tongue = false }) {
  const z = face(size, 0, y) + out;
  part(head, sph, color, [0, y - 0.015, z - 0.1], [w * 1.75, w * 1.12, 0.17]);
  for (const s of [-1, 1]) part(head, sph, color, [s * w * 0.6, y - 0.03, z - 0.015], [w * 0.82, w * 0.72, 0.09]);
  part(head, sph, nose, [0, y + 0.055, z + 0.055], [0.066, 0.046, 0.045]);
  part(head, sph, new THREE.MeshBasicMaterial({ color: '#fff' }), [0.02, y + 0.078, z + 0.09], [0.014, 0.009, 0.006]);
  if (tongue) part(head, sph, '#ee8a8f', [0, y - 0.125, z + 0.012], [0.045, 0.062, 0.022], [0.25, 0, 0]);
}
function ear(head, p, s, flex, build) {
  const e = pivot(head, p);
  build(e);
  e.userData = { s, a: 0, v: 0, flex };
  return e;
}
function limbs(rig, { arm, paw, leg, foot, fat = 1, x = 0.36 }) {
  return {
    arms: [-1, 1].map((s) => {
      const a = pivot(rig, [s * x, 0.83, 0.03]);
      part(a, cap(0.085 * fat, 0.2), arm, [s * 0.05, -0.16, 0], 1, [0, 0, s * 0.3]);
      part(a, sph, paw, [s * 0.1, -0.33, 0], 0.095 * fat);
      return a;
    }),
    legs: [-1, 1].map((s) => {
      const l = pivot(rig, [s * 0.19, 0.3, 0]);
      part(l, cap(0.11 * fat, 0.1), leg, [0, -0.09, 0]);
      part(l, sph, foot, [0, -0.235, 0.05], [0.125 * fat, 0.07, 0.17]);
      return l;
    }),
  };
}
function backpack(body, main, flap, roll, { y = 0.1, s = 1 } = {}) {
  const bag = pivot(body, [0, y, -0.4]);
  bag.scale.setScalar(s); bag.name = 'bag';
  part(bag, sph, main, [0, 0, 0], [0.27, 0.27, 0.16]);
  part(bag, sph, flap, [0, -0.07, -0.11], [0.17, 0.13, 0.08]);
  part(bag, cap(0.085, 0.36), roll, [0, 0.27, 0], 1, [0, 0, Math.PI / 2]);
}

let quilt;
function quiltMat() {
  if (quilt) return quilt;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#86a5cf';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(247,236,214,.75)';
  g.lineWidth = 3;
  g.setLineDash([9, 7]);
  for (let i = -256; i <= 512; i += 42.67) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke();
    g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 256, 0); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  return (quilt = toon({ map: t }));
}

/** build(rig, body, head)는 움직일 부위를 돌려준다: eyes, ears, arms, legs, tail, scarf */
export const LOOKS = {
  bori: {
    name: '보리', line: '느긋한 곱슬 강아지', bg: '#cfe0b4', wag: 1.5, crownY: 0.46,
    build(rig, body, head) {
      const FUR = '#dcae72', DARK = '#c08c50', PALE = '#fbeed6', VEST = '#6f9468';
      const H = [0.5, 0.43, 0.45];
      part(body, sph, FUR, [0, 0, 0], [0.42, 0.46, 0.39]);
      part(body, sph, PALE, [0, 0.03, 0.14], [0.24, 0.34, 0.285]);
      // 앞이 트인 초록 조끼
      const vest = new THREE.SphereGeometry(1, 28, 14, Math.PI * 0.68, Math.PI * 1.64, 0.62, 1.42);
      part(body, vest, toon({ color: VEST, side: THREE.DoubleSide }), [0, 0, 0], [0.455, 0.49, 0.425]);
      for (const s of [-1, 1]) part(body, new THREE.BoxGeometry(0.13, 0.1, 0.03), '#587a53', [s * 0.265, -0.13, 0.335], 1, [0, s * 0.72, 0]);
      const scarf = pivot(body, [0, 0.3, 0.33]);
      part(scarf, new THREE.TorusGeometry(0.042, 0.014, 8, 16), '#e9bd55', [0, -0.03, 0.03]);
      part(scarf, sph, '#e9bd55', [0, -0.09, 0.03], 0.035);
      backpack(body, '#b9774e', '#9d6240', '#f2dfb5', { y: 0.17, s: 0.8 });

      part(head, sph, FUR, [0, 0, 0], H);
      for (const [x, y, z, r] of [[0, 0.4, 0.12, 0.155], [-0.16, 0.36, 0.1, 0.125], [0.16, 0.36, 0.1, 0.125], [-0.08, 0.45, -0.02, 0.14], [0.1, 0.44, -0.03, 0.135], [0, 0.35, 0.25, 0.1]]) part(head, sph, '#e7bf88', [x, y, z], r);
      snout(head, H, { color: PALE, nose: '#5a3f36', tongue: true });
      cheeks(head, H, '#ef9f86', 0.345, -0.07);
      // 귀에 꽂은 보리 이삭
      const sprig = pivot(head, [0.36, 0.33, 0.12]);
      sprig.rotation.set(0.1, 0, -0.75);
      part(sprig, new THREE.CylinderGeometry(0.01, 0.01, 0.34, 5), '#9aa85a', [0, 0.1, 0]);
      for (let i = 0; i < 7; i++) part(sprig, sph, '#efd07a', [(i % 2 ? 1 : -1) * 0.026, 0.17 + i * 0.035, 0], [0.022, 0.036, 0.022], [0, 0, (i % 2 ? -1 : 1) * 0.5]);

      const ears = [-1, 1].map((s) => ear(head, [s * 0.4, 0.17, -0.02], s, 0.85, (e) => {
        for (const [x, y, r] of [[0.05, -0.05, 0.13], [0.1, -0.2, 0.15], [0.05, -0.34, 0.14], [0.15, -0.36, 0.125], [0.1, -0.46, 0.11]]) part(e, sph, y < -0.3 ? '#cd9a5d' : DARK, [s * x, y, 0], [r, r, r * 0.85]);
      }));
      const tail = pivot(body, [0, -0.24, -0.33]);
      part(tail, cap(0.05, 0.2), FUR, [0, 0.13, 0]);
      for (const [x, y, z, r] of [[0, 0.34, 0, 0.125], [0.07, 0.4, 0, 0.09], [-0.07, 0.39, 0.02, 0.09], [0, 0.44, -0.02, 0.09]]) part(tail, sph, '#e7bf88', [x, y, z], r);
      return { ears, tail, scarf, eyes: eyes(head, H, { x: 0.19, y: 0.05, w: 0.052, h: 0.062 }), ...limbs(rig, { arm: FUR, paw: PALE, leg: DARK, foot: PALE, fat: 1.08 }) };
    },
  },

  pati: {
    name: '팥이', line: '호기심 많은 쫑긋 귀', bg: '#bfe3d6', wag: 2, crownY: 0.38,
    build(rig, body, head) {
      const FUR = '#6b4348', DARK = '#563439', TAN = '#e2a26d', PALE = '#fae6cf', MINT = '#7fcdb4';
      const H = [0.52, 0.42, 0.44];
      part(body, sph, FUR, [0, -0.02, 0], [0.45, 0.45, 0.4]);
      part(body, sph, PALE, [0, 0.0, 0.15], [0.27, 0.35, 0.285]);
      // 세모 스카프
      part(body, new THREE.TorusGeometry(0.3, 0.062, 10, 24), MINT, [0, 0.33, 0.01], 1, [Math.PI / 2, 0, 0]);
      const scarf = pivot(body, [0, 0.33, 0.29]);
      part(scarf, new THREE.ConeGeometry(0.21, 0.27, 3), MINT, [0, -0.12, 0.075], [1, 1, 0.22], [Math.PI - 0.32, 0, 0]);
      for (const [x, y] of [[-0.06, -0.06], [0.06, -0.06], [0, -0.14]]) part(scarf, sph, '#fdf6e6', [x, y, 0.135 + y * 0.12], 0.02);
      backpack(body, '#ee9a6b', '#d97f52', '#f5d98e', { y: 0.18, s: 0.8 });

      part(head, sph, FUR, [0, 0, 0], H);
      for (const s of [-1, 1]) {
        patch(head, H, TAN, [s * 0.72, -0.42, 0.72], 0.44);
        part(head, sph, TAN, [s * 0.175, 0.185, face(H, 0.175, 0.185) - 0.006], [0.056, 0.04, 0.025], [-0.4, s * 0.3, s * 0.35]);
      }
      snout(head, H, { color: PALE, nose: '#2f2730', w: 0.108, out: 0.085 });
      cheeks(head, H, '#ee8f76', 0.35, -0.06);
      const tri = new THREE.ConeGeometry(0.17, 0.42, 20);
      const ears = [-1, 1].map((s) => ear(head, [s * 0.27, 0.3, -0.02], s, 0.3, (e) => {
        part(e, tri, DARK, [s * 0.06, 0.17, 0], [1, 1, 0.55], [0, 0, -s * 0.26]);
        part(e, tri, '#f0a893', [s * 0.058, 0.145, 0.05], [0.62, 0.72, 0.3], [0, 0, -s * 0.26]);
      }));
      // 돌돌 말린 꼬리
      const tail = pivot(body, [0, -0.2, -0.36]);
      part(tail, new THREE.TorusGeometry(0.135, 0.07, 12, 26, 4.9), FUR, [0, 0.19, 0], 1, [0, Math.PI / 2, -0.9]);
      part(tail, sph, PALE, [0, 0.215, 0.115], 0.074);
      return { ears, tail, scarf, eyes: eyes(head, H, { x: 0.205, y: 0.045, w: 0.056, h: 0.07 }), ...limbs(rig, { arm: FUR, paw: TAN, leg: DARK, foot: TAN, fat: 1.12, x: 0.38 }) };
    },
  },

  jogak: {
    name: '조각이', line: '얼룩덜룩 장난꾸러기', bg: '#f3d9a4', wag: 2.6, crownY: 0.38,
    build(rig, body, head) {
      const FUR = '#f8f0e2', GREY = '#8794ab', RUST = '#d18a5a', CAPE = '#f2bd4b';
      const H = [0.5, 0.44, 0.46], B = [0.41, 0.46, 0.38];
      part(body, sph, FUR, [0, 0, 0], B);
      patch(body, B, GREY, [0.8, -0.35, 0.55], 0.55);
      patch(body, B, RUST, [-0.75, -0.6, 0.3], 0.42);
      // 짧은 노란 망토
      const capeGeo = new THREE.CylinderGeometry(0.36, 0.56, 0.46, 32, 1, true, 0.42, Math.PI * 2 - 0.84);
      part(body, capeGeo, toon({ color: CAPE, side: THREE.DoubleSide }), [0, 0.13, -0.01], [1, 1, 0.95]);
      part(body, new THREE.TorusGeometry(0.33, 0.06, 10, 28), '#e3a436', [0, 0.36, 0.01], 1, [Math.PI / 2, 0, 0]);
      const scarf = pivot(body, [0, 0.31, 0.37]);
      part(scarf, sph, '#5e88b5', [0, 0, 0.02], [0.058, 0.058, 0.03]);

      part(head, sph, FUR, [0, 0, 0], H);
      patch(head, H, GREY, [0.62, 0.3, 0.85], 0.52);
      patch(head, H, RUST, [-0.55, 0.85, -0.25], 0.55);
      snout(head, H, { color: '#fffaf0', nose: '#4b4453', w: 0.112, tongue: true });
      cheeks(head, H, '#f3a48f', 0.35, -0.08);
      const ears = [
        ear(head, [-0.27, 0.32, -0.02], -1, 0.35, (e) => { // 쫑긋 서다가 끝만 접힌 귀
          part(e, sph, RUST, [-0.07, 0.13, 0], [0.12, 0.22, 0.07], [0, 0, 0.3]);
          part(e, sph, '#e6a97e', [-0.15, 0.265, 0.075], [0.105, 0.075, 0.1], [0.5, 0, 0.45]);
        }),
        ear(head, [0.36, 0.25, -0.03], 1, 1, (e) => { // 축 처진 귀
          part(e, sph, GREY, [0.09, -0.17, 0], [0.135, 0.27, 0.08], [0, 0, 0.3]);
          part(e, sph, '#a3aec1', [0.15, -0.345, 0.005], [0.105, 0.1, 0.078], [0, 0, 0.3]);
        }),
      ];
      const tail = pivot(body, [0, -0.16, -0.33]);
      part(tail, cap(0.055, 0.36), FUR, [0, 0.22, 0]);
      part(tail, sph, GREY, [0, 0.44, 0], [0.072, 0.115, 0.072]);
      return { ears, tail, scarf, eyes: eyes(head, H, { x: 0.195, y: 0.04 }), ...limbs(rig, { arm: FUR, paw: FUR, leg: FUR, foot: GREY }) };
    },
  },

  nubi: {
    name: '누비', line: '누빔 이불 여행자', bg: '#c3d6ee', wag: 0.75, crownY: 0.36,
    build(rig, body, head) {
      const BLUE = '#86a5cf', DEEP = '#6586b8', CREAM = '#f7ecd6', CORAL = '#f0907a';
      const H = [0.52, 0.44, 0.46];
      part(body, sph, quiltMat(), [0, 0, 0], [0.43, 0.46, 0.39]);
      part(body, sph, CREAM, [0, -0.03, 0.13], [0.29, 0.34, 0.29]);
      part(body, new THREE.TorusGeometry(0.29, 0.085, 10, 24), CORAL, [0, 0.35, 0.01], 1, [Math.PI / 2, 0, 0]);
      const scarf = pivot(body, [0.2, 0.33, 0.24]);
      part(scarf, cap(0.065, 0.24), CORAL, [0.02, -0.15, 0.04], [1.1, 1, 0.55], [0, 0, 0.15]);
      // 나뭇잎 꼬리
      const tail = pivot(body, [0, -0.18, -0.34]), leaf = new THREE.Shape();
      leaf.moveTo(0, 0);
      leaf.bezierCurveTo(0.34, 0.12, 0.34, 0.5, 0, 0.82);
      leaf.bezierCurveTo(-0.34, 0.5, -0.34, 0.12, 0, 0);
      part(tail, new THREE.ExtrudeGeometry(leaf, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 12 }), '#7fb98a', [0, 0, -0.03]);
      for (const z of [-0.05, 0.055]) part(tail, cap(0.018, 0.55), CREAM, [0, 0.38, z]);
      backpack(body, '#e2b04e', '#c9923a', '#7cc2ac');

      part(head, sph, BLUE, [0, 0, 0], H);
      part(head, sph, CREAM, [0, -0.13, 0.31], [0.21, 0.145, 0.17]);
      part(head, sph, '#e0705d', [0, -0.06, 0.475], [0.05, 0.036, 0.03]);
      part(head, new THREE.TorusGeometry(0.05, 0.011, 6, 12, Math.PI), INK, [0, -0.135, 0.472], 1, [0.15, 0, Math.PI]);
      cheeks(head, H, CORAL, 0.335);
      for (const [x, r, h] of [[-0.07, 0.45, 0.15], [0.01, 0, 0.21], [0.09, -0.45, 0.14]]) part(head, new THREE.ConeGeometry(0.05, h, 7), CREAM, [x, 0.45, 0.06], 1, [0.2, 0, r]);
      const ears = [-1, 1].map((s) => ear(head, [s * 0.36, 0.27, -0.04], s, 1, (e) => {
        part(e, sph, DEEP, [s * 0.09, -0.24, 0], [0.13, 0.34, 0.08], [0, 0, s * 0.28]);
        part(e, sph, CORAL, [s * 0.165, -0.47, 0.005], [0.118, 0.135, 0.083], [0, 0, s * 0.28]);
      }));
      return { ears, tail, scarf, eyes: eyes(head, H), ...limbs(rig, { arm: BLUE, paw: CREAM, leg: DEEP, foot: CREAM }) };
    },
  },
  chapssal: {
    name: '찹쌀이', line: '폭신폭신 구름 털', bg: '#f4c6cf', wag: 1.8, crownY: 0.5,
    build(rig, body, head) {
      const FUR = '#fffaf0', SHADE = '#efe3d3', RED = '#b9475a';
      const H = [0.47, 0.42, 0.42];
      part(body, sph, FUR, [0, 0, 0], [0.41, 0.44, 0.38]);
      for (const [x, y, z, r] of [[-0.3, 0, -0.12, 0.2], [0.3, 0, -0.12, 0.2], [0, -0.05, -0.26, 0.22], [-0.17, 0.12, 0.2, 0.19], [0.17, 0.12, 0.2, 0.19], [0, 0.03, 0.25, 0.19]]) part(body, sph, FUR, [x, y, z], r);
      // 팥색 리본
      part(body, new THREE.TorusGeometry(0.31, 0.05, 10, 24), RED, [0, 0.33, 0.01], 1, [Math.PI / 2, 0, 0]);
      const scarf = pivot(body, [0, 0.27, 0.4]);
      for (const s of [-1, 1]) {
        part(scarf, sph, RED, [s * 0.125, 0.01, 0.03], [0.12, 0.085, 0.05], [0, 0, s * 0.25]);
        part(scarf, cap(0.035, 0.12), RED, [s * 0.06, -0.12, 0.03], [1, 1, 0.6], [0, 0, s * 0.35]);
      }
      part(scarf, sph, '#d9697a', [0, 0, 0.06], [0.055, 0.06, 0.045]);
      backpack(body, '#8fb98a', '#6f9d6c', '#fbe3b0', { y: 0.12, s: 0.8 });

      part(head, sph, FUR, [0, 0, 0], H);
      // 얼굴을 둥글게 감싸는 털 뭉치
      for (let i = 0; i < 11; i++) { const a = -0.5 + (i / 10) * (Math.PI + 1); part(head, sph, i % 2 ? FUR : SHADE, [Math.cos(a) * 0.41, Math.sin(a) * 0.35 + 0.03, 0.03], i % 2 ? 0.17 : 0.155); }
      for (const [x, y, z, r] of [[0, 0.36, 0.16, 0.15], [-0.17, 0.32, 0.17, 0.12], [0.17, 0.32, 0.17, 0.12], [0, 0.32, -0.16, 0.22], [-0.2, 0.1, -0.26, 0.24], [0.2, 0.1, -0.26, 0.24]]) part(head, sph, FUR, [x, y, z], r);
      snout(head, H, { color: FUR, nose: '#4a3a40', w: 0.105, tongue: true });
      cheeks(head, H, '#f5a7ad', 0.32, -0.075);
      const ears = [-1, 1].map((s) => ear(head, [s * 0.42, 0.14, 0.04], s, 0.7, (e) => {
        for (const [x, y, r] of [[0.05, -0.05, 0.12], [0.09, -0.17, 0.125], [0.07, -0.28, 0.1]]) part(e, sph, SHADE, [s * x, y, 0.03], [r, r, r * 0.85]);
      }));
      const tail = pivot(body, [0, -0.2, -0.34]);
      for (const [x, y, z, r] of [[0, 0.12, 0, 0.12], [0.08, 0.23, 0, 0.11], [-0.08, 0.23, 0, 0.11], [0, 0.31, 0, 0.12]]) part(tail, sph, FUR, [x, y, z], r);
      return { ears, tail, scarf, eyes: eyes(head, H, { x: 0.18, y: 0.05, w: 0.056, h: 0.068 }), ...limbs(rig, { arm: FUR, paw: SHADE, leg: FUR, foot: SHADE, fat: 1.2 }) };
    },
  },

  hodu: {
    name: '호두', line: '씩씩한 큰 귀 짧은 다리', bg: '#b9e0e8', wag: 2.8, crownY: 0.39,
    build(rig, body, head) {
      const FUR = '#e8994a', DARK = '#cf7f35', WHITE = '#fffaf0', NAVY = '#40618f';
      const H = [0.51, 0.41, 0.44];
      part(body, sph, FUR, [0, -0.03, 0], [0.46, 0.46, 0.42]);
      part(body, sph, WHITE, [0, -0.01, 0.15], [0.33, 0.39, 0.3]);
      // 세일러 옷깃
      part(body, new THREE.CylinderGeometry(0.3, 0.47, 0.2, 32, 1, true), toon({ color: NAVY, side: THREE.DoubleSide }), [0, 0.27, 0.01]);
      part(body, new THREE.CylinderGeometry(0.442, 0.462, 0.028, 32, 1, true), toon({ color: WHITE, side: THREE.DoubleSide }), [0, 0.212, 0.01]);
      const scarf = pivot(body, [0, 0.22, 0.44]);
      part(scarf, sph, '#e2574c', [0, 0, 0.03], [0.06, 0.055, 0.045]);
      for (const s of [-1, 1]) part(scarf, new THREE.ConeGeometry(0.07, 0.19, 12), '#e2574c', [s * 0.065, -0.1, 0.03], [1, 1, 0.45], [0, 0, s * 0.4]);

      part(head, sph, FUR, [0, 0, 0], H);
      for (let i = 0; i < 9; i++) { const a = 0.1 + i * 0.1; patch(head, H, WHITE, [0, Math.sin(a), Math.cos(a)], 0.25 - i * 0.019); } // 이마의 흰 줄
      for (const s of [-1, 1]) patch(head, H, WHITE, [s * 0.5, -0.5, 0.75], 0.46);
      snout(head, H, { color: WHITE, nose: '#3a2c2a', w: 0.118, out: 0.085, tongue: true });
      cheeks(head, H, '#f19a80', 0.36, -0.07);
      const ears = [-1, 1].map((s) => ear(head, [s * 0.29, 0.26, -0.03], s, 0.25, (e) => {
        part(e, sph, DARK, [s * 0.1, 0.13, 0], [0.17, 0.245, 0.075], [0, 0, -s * 0.5]);
        part(e, sph, '#f7c1a6', [s * 0.098, 0.12, 0.045], [0.112, 0.175, 0.05], [0, 0, -s * 0.5]);
      }));
      // 짧고 동그란 꼬리
      const tail = pivot(body, [0, -0.18, -0.4]);
      part(tail, sph, FUR, [0, 0.07, 0], [0.13, 0.14, 0.12]);
      part(tail, sph, WHITE, [0, 0.15, -0.01], [0.085, 0.08, 0.08]);
      return { ears, tail, scarf, eyes: eyes(head, H, { x: 0.215, y: 0.05, w: 0.054, h: 0.07 }), ...limbs(rig, { arm: FUR, paw: WHITE, leg: FUR, foot: WHITE, fat: 1.18, x: 0.39 }) };
    },
  },

  seori: {
    name: '서리', line: '눈을 좋아하는 푸른 눈', bg: '#d8cdf0', wag: 1.2, crownY: 0.4,
    build(rig, body, head) {
      const FUR = '#5f6d84', DARK = '#4b576c', WHITE = '#fbfaf6', KNIT = '#e8b84a', KNIT2 = '#d29d2f';
      const H = [0.51, 0.43, 0.45];
      part(body, sph, FUR, [0, 0, 0], [0.42, 0.47, 0.39]);
      part(body, sph, WHITE, [0, -0.02, 0.14], [0.28, 0.38, 0.29]);
      // 굵게 짠 노란 목도리
      for (const [y, r, c] of [[0.36, 0.3, KNIT], [0.28, 0.34, KNIT2]]) part(body, new THREE.TorusGeometry(r, 0.07, 10, 26), c, [0, y, 0.01], 1, [Math.PI / 2, 0, 0]);
      const scarf = pivot(body, [-0.2, 0.27, 0.31]);
      part(scarf, new THREE.BoxGeometry(0.16, 0.34, 0.06), KNIT, [0, -0.17, 0.05], 1, [-0.1, -0.35, 0]);
      for (const y of [-0.12, -0.22]) part(scarf, new THREE.BoxGeometry(0.165, 0.035, 0.065), KNIT2, [0, y, 0.05], 1, [-0.1, -0.35, 0]);

      part(head, sph, FUR, [0, 0, 0], H);
      // 하얀 얼굴 무늬
      for (const s of [-1, 1]) {
        patch(head, H, WHITE, [s * 0.46, -0.12, 0.95], 0.4);
        patch(head, H, WHITE, [s * 0.62, -0.55, 0.62], 0.42);
        part(head, sph, WHITE, [s * 0.16, 0.2, face(H, 0.16, 0.2) - 0.004], [0.06, 0.034, 0.02], [-0.45, s * 0.3, s * 0.45]);
      }
      patch(head, H, WHITE, [0, -0.35, 1], 0.42);
      snout(head, H, { color: WHITE, nose: '#2e2a35', w: 0.108, out: 0.09 });
      cheeks(head, H, '#f2a7a0', 0.35, -0.09);
      const tri = new THREE.ConeGeometry(0.155, 0.36, 20);
      const ears = [-1, 1].map((s) => ear(head, [s * 0.25, 0.32, -0.02], s, 0.25, (e) => {
        part(e, tri, DARK, [s * 0.03, 0.14, 0], [1, 1, 0.6], [0, 0, -s * 0.14]);
        part(e, tri, WHITE, [s * 0.03, 0.12, 0.05], [0.6, 0.7, 0.35], [0, 0, -s * 0.14]);
      }));
      // 풍성하게 말린 꼬리
      const tail = pivot(body, [0, -0.2, -0.36]);
      [[0, 0.06, -0.02, 0.09], [0, 0.18, -0.07, 0.12], [0, 0.32, -0.06, 0.14], [0, 0.43, 0.03, 0.13]].forEach(([x, y, z, r]) => part(tail, sph, FUR, [x, y, z], r));
      part(tail, sph, WHITE, [0, 0.44, 0.14], [0.1, 0.1, 0.11]);
      return { ears, tail, scarf, eyes: eyes(head, H, { x: 0.2, y: 0.045, w: 0.055, h: 0.07, color: '#3f7fc4', pupil: true }), ...limbs(rig, { arm: FUR, paw: WHITE, leg: FUR, foot: WHITE, fat: 1.05 }) };
    },
  },

  huchu: {
    name: '후추', line: '수염이 멋진 꼬마 신사', bg: '#f6cda9', wag: 1.1, crownY: 0.38,
    build(rig, body, head) {
      const FUR = '#8c8a92', DARK = '#67656f', BEARD = '#f4f0e8', WINE = '#8c3f55', BOW = '#e9bd55';
      const H = [0.46, 0.42, 0.42];
      part(body, sph, FUR, [0, 0, 0], [0.4, 0.46, 0.37]);
      part(body, sph, BEARD, [0, 0.04, 0.14], [0.22, 0.33, 0.265]);
      // 와인색 조끼와 나비넥타이
      const vest = new THREE.SphereGeometry(1, 28, 14, Math.PI * 0.6, Math.PI * 1.8, 0.62, 1.42);
      part(body, vest, toon({ color: WINE, side: THREE.DoubleSide }), [0, 0, 0], [0.435, 0.49, 0.405]);
      const scarf = pivot(body, [0, 0.27, 0.37]);
      for (const s of [-1, 1]) part(scarf, new THREE.ConeGeometry(0.085, 0.15, 14), BOW, [s * 0.075, 0, 0.03], [1, 1, 0.5], [0, 0, s * Math.PI / 2]);
      part(scarf, sph, '#c9923a', [0, 0, 0.05], 0.042);

      part(head, sph, FUR, [0, 0, 0], H);
      patch(head, H, DARK, [0, 1, -0.15], 0.75);
      snout(head, H, { color: BEARD, nose: '#2e2a35', w: 0.118, y: -0.1, out: 0.09 });
      // 양옆으로 갈라진 수염
      for (const s of [-1, 1]) for (const [x, y, z, a, b, r] of [[0.1, -0.21, 0.4, 0.1, 0.14, 0.3], [0.2, -0.19, 0.34, 0.095, 0.15, 0.55], [0.04, -0.27, 0.36, 0.075, 0.13, 0.1]]) part(head, sph, BEARD, [s * x, y, z], [a, b, 0.085], [0.15, 0, s * r]);
      // 덥수룩한 눈썹
      for (const s of [-1, 1]) for (const [x, y, r] of [[0.1, 0.15, 0.052], [0.17, 0.165, 0.058], [0.24, 0.145, 0.05]]) part(head, sph, BEARD, [s * x, y, face(H, x, y) + 0.012], [r * 1.25, r * 0.85, 0.05], [0, 0, -s * 0.3]);
      cheeks(head, H, '#ee9d8b', 0.335, -0.045);
      const ears = [-1, 1].map((s) => ear(head, [s * 0.27, 0.3, -0.02], s, 0.45, (e) => { // 끝이 앞으로 접힌 귀
        part(e, sph, DARK, [s * 0.05, 0.08, 0], [0.12, 0.16, 0.065], [0, 0, -s * 0.3]);
        part(e, new THREE.ConeGeometry(0.12, 0.22, 16), DARK, [s * 0.1, 0.1, 0.09], [1, 1, 0.5], [2.75, 0, s * 0.35]);
      }));
      const tail = pivot(body, [0, -0.12, -0.33]);
      part(tail, cap(0.055, 0.17), DARK, [0, 0.12, 0]);
      part(tail, sph, FUR, [0, 0.25, 0], 0.075);
      return { ears, tail, scarf, eyes: eyes(head, H, { x: 0.18, y: 0.045, w: 0.05, h: 0.062 }), ...limbs(rig, { arm: FUR, paw: BEARD, leg: DARK, foot: BEARD, fat: 1.05, x: 0.35 }) };
    },
  },
};
export const DEFAULT_LOOK = 'bori';
