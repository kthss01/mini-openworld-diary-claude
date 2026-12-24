import * as THREE from 'three';
import { toon, damp, clamp, smoothstep } from './util.js';
import { EMOTES } from './emotes.js';
import { LOOKS, DEFAULT_LOOK, part, pivot, sph } from './looks.js';
import { putOn, readWear } from './wear.js';

/** 주인공. 생김새는 looks.js에서 가져오고, 움직임은 모두가 함께 쓴다. */
export class Hero {
  constructor(look = DEFAULT_LOOK) {
    this.root = new THREE.Group();
    this.phase = 0; this.squash = 0; this.squashV = 0; this.blink = 2; this.sit = 0; this.swim = 0; this.glide = 0; this.write = 0; this.t = 0;
    this.lastYaw = 0; this.gait = 0; this.foot = 1; this.lean = 0; this.push = 0; this.lastSpeed = 0;
    this.crowned = false;
    this.em = null; // 지금 하는 감정 표현 { id, t, time }
    this.held = null; // 손에 든 블록
    this.outfit = ''; this.worn = []; this.carry = null; this.eating = false; // 입은 것 (wear.js)
    this.wear(look);
  }

  /** 다른 캐릭터로 갈아입는다. 위치와 동작 상태는 그대로 이어진다. */
  wear(id) {
    this.id = LOOKS[id] ? id : DEFAULT_LOOK;
    this.look = LOOKS[this.id];
    this.held?.removeFromParent();
    this.dispose();
    const rig = this.rig = pivot(this.root, [0, 0, 0]);
    this.body = pivot(rig, [0, 0.6, 0]);
    const head = this.head = pivot(rig, [0, 1.2, 0]);
    Object.assign(this, this.look.build(rig, this.body, head));

    // 손에 드는 것: 수첩, 활공용 큰 잎
    this.book = pivot(rig, [0, 0.8, 0.53]);
    part(this.book, new THREE.BoxGeometry(0.36, 0.26, 0.035), '#c86452', [0, 0, 0]);
    part(this.book, new THREE.BoxGeometry(0.32, 0.23, 0.02), '#fffaf0', [0, 0.005, -0.022]);
    this.book.rotation.x = 0.75;
    this.pen = pivot(rig, [0.1, 0.9, 0.47]);
    part(this.pen, new THREE.CylinderGeometry(0.014, 0.014, 0.26, 6), '#e2b04e', [0, 0.09, 0], 1, [0.3, 0, -0.5]);
    this.leaf = pivot(rig, [0, 1.95, 0]);
    part(this.leaf, new THREE.SphereGeometry(1, 20, 8, 0, 6.2832, 0, 1.25), toon({ color: '#74b26c', side: THREE.DoubleSide }), [0, -0.12, 0], [1.05, 0.42, 1.2]);
    part(this.leaf, new THREE.CylinderGeometry(0.03, 0.035, 0.85, 6), '#a9d07c', [0, -0.2, 0]);

    // 수첩을 다 채우면 쓰는 화관
    this.crown = pivot(head, [0, this.look.crownY, 0]);
    part(this.crown, new THREE.TorusGeometry(0.29, 0.035, 8, 24), '#6fa556', [0, 0, 0], 1, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; part(this.crown, sph, ['#fbd0d6', '#fbdc74', '#ffffff'][i % 3], [Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3], [0.065, 0.05, 0.065]); }
    this.crown.visible = this.crowned;
    if (this.held) rig.add(this.held);
    this.worn = [];
    putOn(this, this.outfit);
  }
  /** 옷과 물건을 걸친다. code는 wear.js의 여섯 글자. 캐릭터를 바꿔도 그대로 입고 있다. */
  dress(code) {
    code = readWear(code);
    if (code === this.outfit) return;
    this.outfit = code;
    for (const o of this.worn) { o.removeFromParent(); if (o.isMesh && o.geometry !== sph) o.geometry.dispose(); }
    this.worn = [];
    putOn(this, code);
  }
  /** 블록을 가슴 앞에 든다. null이면 내려놓는다. */
  hold(mesh) {
    this.held?.removeFromParent();
    this.held = mesh;
    if (mesh) { mesh.position.set(0, 0.62, 0.72); mesh.scale.setScalar(0.52); this.rig.add(mesh); }
  }
  play(i) { this.em = { id: EMOTES[i].id, t: 0, time: EMOTES[i].time }; }
  dispose() {
    this.root.traverse((o) => { if (o.isMesh && o.geometry !== sph) o.geometry.dispose(); });
    this.root.clear();
  }
  setCrown(on) { this.crowned = on; this.crown.visible = on && !Number.parseInt(this.outfit[0] ?? '0', 36); }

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

    // 감정 표현: w는 몸짓의 세기, 시작과 끝을 부드럽게
    const em = this.em;
    if (em && ((em.t += dt) > em.time || (em.id === 'dance' && moving))) this.em = null;
    const act = this.em?.id, et = act ? em.t : 0, w = act ? clamp(Math.min(et / 0.15, (em.time - et) / 0.2), 0, 1) * (s.calm ? 0.35 : 1) : 0;

    const bob = Math.abs(Math.cos(this.phase)) * 0.085 * amp * ground;
    this.rig.position.y = bob - this.sit * 0.2 - this.swim * 0.08 + Math.sin(t * 2.4) * 0.05 * this.swim;
    this.rig.rotation.z = sw * 0.085 * amp * ground - this.lean;
    this.rig.rotation.x = run * 0.11 * ground + this.push + this.swim * (0.15 + this.gait * 0.35) + this.glide * 0.22;

    this.rig.rotation.y = damp(this.rig.rotation.y, act === 'dance' ? Math.sin(et * 4) * 0.55 * w : 0, 14, dt);
    if (act === 'dance') { this.rig.position.y += Math.abs(Math.sin(et * 8)) * 0.15 * w; this.rig.rotation.z += Math.sin(et * 4) * 0.13 * w; }
    if (act === 'laugh') this.rig.position.y += Math.abs(Math.sin(et * 11)) * 0.07 * w;
    if (act === 'wow' && et < 0.4) this.rig.position.y += Math.sin((et / 0.4) * Math.PI) * 0.4 * (s.calm ? 0.3 : 1);

    this.body.rotation.y = sw * 0.12 * amp;
    this.head.rotation.x = -this.rig.rotation.x * 0.7 + this.write * 0.32 + Math.sin(t * 0.9) * 0.02;
    this.head.rotation.y = -sw * 0.05 * amp + this.lean * 0.9 + (moving || s.write ? 0 : Math.sin(t * 0.47) * Math.max(0, Math.sin(t * 0.19)) * 0.5);
    this.head.rotation.z = this.sit * Math.sin(t * 0.8) * 0.06 + (act === 'heart' ? Math.sin(et * 5) * 0.16 * w : 0);
    if (act === 'laugh') this.head.rotation.x -= 0.28 * w;
    if (act === 'sleepy') this.head.rotation.x += (0.32 + Math.sin(et * 1.7) * 0.08) * w;

    this.legs.forEach((l, i) => {
      const k = i ? 1 : -1;
      const air = (1 - ground) * (1 - this.swim) * 0.5 * k;
      l.rotation.x = sw * k * 0.95 * amp * Math.max(ground, this.swim) + air * (1 - this.glide * 0.6) - this.sit * 1.45;
      l.position.y = 0.3 + Math.max(0, -Math.cos(this.phase) * k) * 0.07 * amp * ground;
      l.position.z = this.sit * 0.17;
    });
    const carry = this.carry && !this.held && !this.eating && !s.swim && this.glide < 0.1 && this.write < 0.1 && act !== 'five' && act !== 'clap' && act !== 'wave' && act !== 'heart' && act !== 'dance' && act !== 'wow';
    if (this.carry) this.carry.visible = !!carry;
    this.arms.forEach((a, i) => {
      const k = i ? 1 : -1;
      let x = -sw * k * 0.8 * amp, z = k * (0.12 + run * 0.25);
      if (!s.grounded && !s.swim) z = k * 1.35;
      if (s.swim) { x = -1.1 + Math.sin(this.phase * 0.7 + (i ? Math.PI : 0)) * 0.7; z = k * 0.5; }
      x = x * (1 - this.glide) - 2.95 * this.glide; z = z * (1 - this.glide) + k * -0.38 * this.glide;
      x = x * (1 - this.write) - 1.15 * this.write; z = z * (1 - this.write) - k * 0.42 * this.write;
      if (this.sit > 0.5 && !s.write) { x = -0.5; z = -k * 0.12; }
      if (this.held && !this.write) { x = -1.25; z = k * 0.12; }
      if (carry && i) { x = -1.25 + Math.sin(t * 1.6) * 0.03; z = 0.12; }
      if (act === 'wave' && i) { x = -0.3; z = 2.5 + Math.sin(et * 13) * 0.35; }
      if (act === 'heart') { x = -1.9; z = -k * 0.5; }
      if (act === 'laugh') { x = -0.7; z = -k * 0.25; }
      if (act === 'wow') { x = -0.4; z = k * 2.3; }
      if (act === 'dance') { x = -1.2 + Math.sin(et * 8 + i * Math.PI) * 0.9; z = k * 0.8; }
      if (act === 'five' && i) { x = -2.7; z = 0.2; }
      if (act === 'clap' && i) { x = -1.9; z = -0.1; }
      a.rotation.x = damp(a.rotation.x, x, 18, dt);
      a.rotation.z = damp(a.rotation.z, z, 18, dt);
    });

    // 귀는 몸보다 한 박자 늦게 따라온다
    for (const e of this.ears) {
      const u = e.userData, lift = clamp(-s.vy * 0.075, -0.35, 1.5) * (s.grounded ? 0 : 1) + run * 0.34 + bob * 2.2 + clamp(turn * u.s * -0.03, -0.3, 0.3);
      u.v += ((lift - u.a) * 95 - u.v * 9) * dt;
      u.a = clamp(u.a + u.v * dt, -0.5, 1.8);
      e.rotation.z = u.s * (u.a * u.flex + Math.sin(t * 1.4 + u.s) * 0.025);
      e.rotation.x = -run * 0.35 - this.write * 0.1;
    }
    this.tail.rotation.x = -0.75 + run * 0.2 + this.sit * 0.35;
    // 꼬리는 신날수록 빨리 흔든다
    const wag = this.look.wag;
    this.wagT = (this.wagT ?? 0) + dt * (2.6 + this.gait * 6.4 + this.write * 6) * Math.sqrt(wag);
    this.tail.rotation.z = Math.sin(this.wagT) * (0.16 + run * 0.14 + this.write * 0.12) * Math.min(wag, 1.6);
    this.scarf.rotation.x = -run * 0.9 + Math.sin(t * 7) * 0.12 * run;

    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 3.4;
    const lid = this.blink < 0 || (act === 'sleepy' && et > 0.4) || (act === 'laugh' && et > 0.2) ? 0.1 : this.sit > 0.9 && Math.sin(t * 0.35) > 0.2 ? 0.16 : 1;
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
