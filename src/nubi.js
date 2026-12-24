import * as THREE from 'three';
import { toon, damp, clamp, smoothstep } from './util.js';

// 누비: 누빔 이불처럼 생긴 푸른 몸, 축 늘어진 산호색 귀 끝, 나뭇잎 꼬리를 가진 이 프로젝트의 오리지널 캐릭터.
const BLUE = '#86a5cf', DEEP = '#6586b8', CREAM = '#f7ecd6', CORAL = '#f0907a', INK = '#33303d';

function quiltTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = BLUE;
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
  return t;
}

const mats = {};
const mat = (c) => (mats[c] ??= toon({ color: c }));
const sph = new THREE.SphereGeometry(1, 24, 18);

function part(parent, geo, m, p = [0, 0, 0], s = 1, r = [0, 0, 0]) {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  o.position.set(...p);
  o.scale.set(...(Array.isArray(s) ? s : [s, s, s]));
  o.rotation.set(...r);
  o.castShadow = true;
  parent.add(o);
  return o;
}
function pivot(parent, p) {
  const g = new THREE.Group();
  g.position.set(...p);
  parent.add(g);
  return g;
}

export class Nubi {
  constructor() {
    this.root = new THREE.Group();
    const rig = this.rig = pivot(this.root, [0, 0, 0]);

    // 몸
    this.body = pivot(rig, [0, 0.6, 0]);
    part(this.body, sph, toon({ map: quiltTexture() }), [0, 0, 0], [0.43, 0.46, 0.39]);
    part(this.body, sph, CREAM, [0, -0.03, 0.13], [0.29, 0.34, 0.29]);
    // 목도리
    part(this.body, new THREE.TorusGeometry(0.29, 0.085, 10, 24), CORAL, [0, 0.35, 0.01], 1, [Math.PI / 2, 0, 0]);
    this.scarf = pivot(this.body, [0.2, 0.33, 0.24]);
    part(this.scarf, new THREE.CapsuleGeometry(0.065, 0.24, 4, 8), CORAL, [0.02, -0.15, 0.04], [1.1, 1, 0.55], [0, 0, 0.15]);
    // 나뭇잎 꼬리
    this.tail = pivot(this.body, [0, -0.18, -0.34]);
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0);
    leaf.bezierCurveTo(0.34, 0.12, 0.34, 0.5, 0, 0.82);
    leaf.bezierCurveTo(-0.34, 0.5, -0.34, 0.12, 0, 0);
    const lg = new THREE.ExtrudeGeometry(leaf, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 12 });
    part(this.tail, lg, '#7fb98a', [0, 0, -0.03]);
    part(this.tail, new THREE.CapsuleGeometry(0.018, 0.55, 3, 6), CREAM, [0, 0.38, -0.05]);
    part(this.tail, new THREE.CapsuleGeometry(0.018, 0.55, 3, 6), CREAM, [0, 0.38, 0.055]);
    // 배낭과 돌돌 만 담요
    const bag = this.bag = pivot(this.body, [0, 0.1, -0.4]);
    part(bag, sph, '#e2b04e', [0, 0, 0], [0.27, 0.27, 0.16]);
    part(bag, sph, '#c9923a', [0, -0.07, -0.11], [0.17, 0.13, 0.08]);
    part(bag, new THREE.CapsuleGeometry(0.085, 0.36, 5, 12), '#7cc2ac', [0, 0.27, 0], 1, [0, 0, Math.PI / 2]);

    // 머리
    const head = this.head = pivot(rig, [0, 1.2, 0]);
    part(head, sph, BLUE, [0, 0, 0], [0.52, 0.44, 0.46]);
    part(head, sph, CREAM, [0, -0.13, 0.31], [0.21, 0.145, 0.17]);
    part(head, sph, '#e0705d', [0, -0.06, 0.475], [0.05, 0.036, 0.03]);
    part(head, new THREE.TorusGeometry(0.05, 0.011, 6, 12, Math.PI), INK, [0, -0.135, 0.472], 1, [0.15, 0, Math.PI]);
    this.eyes = [-1, 1].map((s) => {
      const e = pivot(head, [s * 0.2, 0.035, 0.405]);
      e.rotation.y = s * 0.36;
      part(e, sph, INK, [0, 0, 0], [0.055, 0.075, 0.03]);
      part(e, sph, new THREE.MeshBasicMaterial({ color: '#fff' }), [0.016, 0.028, 0.024], 0.018);
      return e;
    });
    for (const s of [-1, 1]) part(head, sph, CORAL, [s * 0.335, -0.085, 0.315], [0.075, 0.045, 0.03], [0, s * 0.75, 0]);
    for (const [x, r, h] of [[-0.07, 0.45, 0.15], [0.01, 0, 0.21], [0.09, -0.45, 0.14]]) part(head, new THREE.ConeGeometry(0.05, h, 7), CREAM, [x, 0.45, 0.06], 1, [0.2, 0, r]);
    this.ears = [-1, 1].map((s) => {
      const e = pivot(head, [s * 0.36, 0.27, -0.04]);
      part(e, sph, DEEP, [s * 0.09, -0.24, 0], [0.13, 0.34, 0.08], [0, 0, s * 0.28]);
      part(e, sph, CORAL, [s * 0.165, -0.47, 0.005], [0.118, 0.135, 0.083], [0, 0, s * 0.28]);
      e.userData = { s, a: 0, v: 0 };
      return e;
    });

    // 팔다리
    this.arms = [-1, 1].map((s) => {
      const a = pivot(rig, [s * 0.36, 0.83, 0.03]);
      part(a, new THREE.CapsuleGeometry(0.085, 0.22, 5, 10), BLUE, [s * 0.05, -0.16, 0], 1, [0, 0, s * 0.3]);
      part(a, sph, CREAM, [s * 0.1, -0.33, 0], 0.095);
      return a;
    });
    this.legs = [-1, 1].map((s) => {
      const l = pivot(rig, [s * 0.19, 0.3, 0]);
      part(l, new THREE.CapsuleGeometry(0.11, 0.1, 5, 10), DEEP, [0, -0.09, 0]);
      part(l, sph, CREAM, [0, -0.235, 0.05], [0.125, 0.07, 0.17]);
      return l;
    });

    // 손에 드는 것: 수첩, 활공용 큰 잎
    this.book = pivot(rig, [0, 0.8, 0.5]);
    part(this.book, new THREE.BoxGeometry(0.36, 0.26, 0.035), '#c86452', [0, 0, 0]);
    part(this.book, new THREE.BoxGeometry(0.32, 0.23, 0.02), '#fffaf0', [0, 0.005, -0.022]);
    this.book.rotation.x = 0.75;
    this.pen = pivot(rig, [0.1, 0.9, 0.44]);
    part(this.pen, new THREE.CylinderGeometry(0.014, 0.014, 0.26, 6), '#e2b04e', [0, 0.09, 0], 1, [0.3, 0, -0.5]);
    this.leaf = pivot(rig, [0, 1.95, 0]);
    part(this.leaf, new THREE.SphereGeometry(1, 20, 8, 0, 6.2832, 0, 1.25), toon({ color: '#74b26c', side: THREE.DoubleSide }), [0, -0.12, 0], [1.05, 0.42, 1.2]);
    part(this.leaf, new THREE.CylinderGeometry(0.03, 0.035, 0.85, 6), '#a9d07c', [0, -0.2, 0]);

    // 수첩을 다 채우면 쓰는 화관
    this.crown = pivot(head, [0, 0.36, 0]);
    part(this.crown, new THREE.TorusGeometry(0.29, 0.035, 8, 24), '#6fa556', [0, 0, 0], 1, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; part(this.crown, sph, ['#fbd0d6', '#fbdc74', '#ffffff'][i % 3], [Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3], [0.065, 0.05, 0.065]); }
    this.crown.visible = false;

    this.phase = 0; this.squash = 0; this.squashV = 0; this.blink = 2; this.sit = 0; this.swim = 0; this.glide = 0; this.write = 0; this.t = 0;
    this.lastYaw = 0; this.gait = 0; this.foot = 1; this.lean = 0; this.push = 0; this.lastSpeed = 0;
  }

  land(speed) { this.squashV -= clamp(speed * 0.35, 0, 4.5); }

  update(dt, s) {
    const t = (this.t += dt), run = clamp(s.speed / 8.5, 0, 1), moving = s.speed > 0.3;
    for (const k of ['sit', 'swim', 'glide', 'write']) this[k] = damp(this[k], s[k] ? 1 : 0, 10, dt);
    const ground = this.foot = damp(this.foot, s.grounded ? 1 : 0, 16, dt);
    this.gait = damp(this.gait, smoothstep(0.15, 2.6, s.speed), 9, dt);
    const before = Math.floor(this.phase / Math.PI);
    this.phase += dt * (Math.min(s.speed / 1.6, 1) * 4.8 + s.speed * 1.05) * (s.grounded || s.swim ? 1 : 0.25);
    const stepped = s.grounded && !s.swim && moving && Math.floor(this.phase / Math.PI) !== before;
    const sw = Math.sin(this.phase), amp = this.gait * (0.45 + run * 0.5);
    if (stepped) this.squashV -= 0.25 + run * 0.55; // 발을 디딜 때마다 살짝 출렁

    // 방향을 틀면 안쪽으로 기울고, 출발하고 멈출 때 앞뒤로 쏠린다
    const turn = clamp((s.yaw - this.lastYaw) / Math.max(dt, 1e-3), -8, 8);
    this.lastYaw = s.yaw;
    const still = s.calm ? 0 : 1;
    this.lean = damp(this.lean, clamp(turn * (0.012 + run * 0.045), -0.24, 0.24) * still, 7, dt);
    this.push = damp(this.push, clamp((s.speed - this.lastSpeed) / Math.max(dt, 1e-3) * 0.009, -0.16, 0.16) * ground * still, 8, dt);
    this.lastSpeed = s.speed;

    // 착지할 때 말랑하게 눌리는 스프링
    this.squashV += (-this.squash * 165 - this.squashV * 11.5) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, -0.3, 0.25);
    const breathe = Math.sin(t * 2.1) * 0.012 * (1 - run);
    this.rig.scale.set(1 - this.squash * 0.5, 1 + this.squash + breathe, 1 - this.squash * 0.5);

    const bob = Math.abs(Math.cos(this.phase)) * 0.085 * amp * ground;
    this.rig.position.y = bob - this.sit * 0.2 - this.swim * 0.08 + Math.sin(t * 2.4) * 0.05 * this.swim;
    this.rig.rotation.z = sw * 0.085 * amp * ground - this.lean;
    this.rig.rotation.x = run * 0.11 * ground + this.push + this.swim * (0.15 + this.gait * 0.35) + this.glide * 0.22;

    this.body.rotation.y = sw * 0.12 * amp;
    this.head.rotation.x = -this.rig.rotation.x * 0.7 + this.write * 0.32 + Math.sin(t * 0.9) * 0.02;
    this.head.rotation.y = -sw * 0.05 * amp + this.lean * 0.9 + (moving || s.write ? 0 : Math.sin(t * 0.47) * Math.max(0, Math.sin(t * 0.19)) * 0.5);
    this.head.rotation.z = this.sit * Math.sin(t * 0.8) * 0.06;

    this.legs.forEach((l, i) => {
      const k = i ? 1 : -1;
      const air = (1 - ground) * (1 - this.swim) * 0.5 * k;
      l.rotation.x = sw * k * 0.95 * amp * Math.max(ground, this.swim) + air * (1 - this.glide * 0.6) - this.sit * 1.45;
      l.position.y = 0.3 + Math.max(0, -Math.cos(this.phase) * k) * 0.07 * amp * ground;
      l.position.z = this.sit * 0.17;
    });
    this.arms.forEach((a, i) => {
      const k = i ? 1 : -1;
      let x = -sw * k * 0.8 * amp, z = k * (0.12 + run * 0.25);
      if (!s.grounded && !s.swim) z = k * 1.35;
      if (s.swim) { x = -1.1 + Math.sin(this.phase * 0.7 + (i ? Math.PI : 0)) * 0.7; z = k * 0.5; }
      x = x * (1 - this.glide) - 2.95 * this.glide; z = z * (1 - this.glide) + k * -0.38 * this.glide;
      x = x * (1 - this.write) - 1.15 * this.write; z = z * (1 - this.write) - k * 0.42 * this.write;
      if (this.sit > 0.5 && !s.write) { x = -0.5; z = -k * 0.12; }
      a.rotation.x = damp(a.rotation.x, x, 18, dt);
      a.rotation.z = damp(a.rotation.z, z, 18, dt);
    });

    // 귀는 몸보다 한 박자 늦게 따라온다
    for (const e of this.ears) {
      const u = e.userData, lift = clamp(-s.vy * 0.075, -0.35, 1.5) * (s.grounded ? 0 : 1) + run * 0.34 + bob * 2.2 + clamp(turn * u.s * -0.03, -0.3, 0.3);
      u.v += ((lift - u.a) * 95 - u.v * 9) * dt;
      u.a = clamp(u.a + u.v * dt, -0.5, 1.8);
      e.rotation.z = u.s * (u.a + Math.sin(t * 1.4 + u.s) * 0.025);
      e.rotation.x = -run * 0.35;
    }
    this.tail.rotation.x = -0.75 + run * 0.2 + this.sit * 0.35;
    this.tail.rotation.z = Math.sin(t * (moving ? 9 : 2.6)) * (0.14 + run * 0.16);
    this.scarf.rotation.x = -run * 0.9 + Math.sin(t * 7) * 0.12 * run;

    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 3.4;
    const lid = this.blink < 0 ? 0.1 : this.sit > 0.9 && Math.sin(t * 0.35) > 0.2 ? 0.16 : 1;
    for (const e of this.eyes) e.scale.y = damp(e.scale.y, lid, 40, dt);

    this.book.visible = this.pen.visible = this.write > 0.4;
    this.pen.position.x = 0.06 + Math.sin(t * 17) * 0.06;
    this.pen.position.y = 0.9 + Math.sin(t * 29) * 0.015;
    this.leaf.visible = this.glide > 0.06;
    this.leaf.scale.setScalar(Math.max(0.01, this.glide));
    this.leaf.rotation.z = Math.sin(t * 2.3) * 0.09;
    return stepped;
  }
}
