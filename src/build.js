import * as THREE from 'three';
import { KINDS, blockMesh } from './blocks.js';

const REACH = 8;
const $ = (id) => document.getElementById(id);

// ── 저장: 배경마다 따로 ───────────────────────────
const KEY = 'nubi-blocks-v1';
const readAll = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export function loadBlocks(map) {
  const s = readAll()[map];
  return { list: Array.isArray(s?.list) ? s.list : [], rev: Number.isInteger(s?.rev) ? s.rev : 0 };
}
export function saveBlocks(map, blocks) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [map]: { rev: blocks.rev, list: blocks.pack() } })); } catch { /* 저장 공간이 없으면 저장 없이 계속 */ }
}

/** 짓기 모드. 마우스로 가리키거나, 바라보는 앞쪽 칸에 블록을 놓고 든다. */
export class Builder {
  constructor({ scene, camera, canvas, blocks, state, input, sound, pictures, bodies, blocked, rank, onEdit, onMode }) {
    Object.assign(this, { camera, canvas, blocks, state, input, sound, bodies, blocked, rank, onEdit, onMode });
    this.on = false; this.kind = 0; this.rot = 0; this.spot = null; this.target = null;
    this.ray = new THREE.Raycaster();
    this.ghosts = KINDS.map((k) => {
      const m = new THREE.Mesh(k.geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }));
      m.visible = false;
      scene.add(m);
      return m;
    });
    this.frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 1.03).translate(0, 0.5, 0)), new THREE.LineBasicMaterial({ color: '#fffaf0' }));
    this.frame.visible = false;
    scene.add(this.frame);

    this.buttons = KINDS.map((k, i) => {
      const b = document.createElement('button'), img = document.createElement('img'), name = document.createElement('span');
      b.type = 'button'; img.src = pictures[i]; img.alt = ''; name.textContent = k.name;
      b.append(img, name);
      b.addEventListener('click', () => { this.select(i); b.blur(); });
      $('kinds').append(b);
      return b;
    });
    for (const [id, fn] of [['b-place', () => this.place()], ['b-pick', () => this.take()], ['b-turn', () => this.turn()], ['b-done', () => this.toggle(false)]]) $(id).addEventListener('click', () => { fn(); $(id).blur(); });
    $('btn-build').addEventListener('click', () => { this.toggle(); $('btn-build').blur(); });
    this.select(0);
  }

  toggle(on = !this.on) {
    if (on === this.on || (on && (this.state.ride || this.state.room))) return;
    this.on = on;
    this.spot = null;
    this.note('');
    $('builder').hidden = !on;
    $('btn-build').setAttribute('aria-pressed', on);
    document.body.classList.toggle('building', on);
    if (!on) this.#hide();
    this.onMode(on);
  }
  select(i, rot = this.rot) {
    this.kind = i; this.rot = rot;
    this.buttons.forEach((b, j) => b.setAttribute('aria-pressed', j === i));
    if (this.on) this.onMode(true);
  }
  turn() { this.rot = (this.rot + 1) % 4; this.sound.puff(1200, 0.06, 0.06); }
  note(t) {
    $('build-note').textContent = t;
    clearTimeout(this.noteT);
    if (t) this.noteT = setTimeout(() => { $('build-note').textContent = ''; }, 2600);
  }
  #hide() { for (const g of this.ghosts) g.visible = false; this.frame.visible = false; this.target = null; }

  #near(x, z) { return Math.hypot(x + 0.5 - this.state.pos.x, z + 0.5 - this.state.pos.z) <= REACH; }
  /** 바라보는 앞쪽에서, 내 몸과 겹치지 않는 첫 칸 */
  #front() {
    const p = this.state.pos, sx = Math.sin(this.state.yaw), sz = Math.cos(this.state.yaw);
    for (let d = 0.9; ; d += 0.2) {
      const x = Math.floor(p.x + sx * d), z = Math.floor(p.z + sz * d);
      const dx = p.x - Math.min(Math.max(p.x, x), x + 1), dz = p.z - Math.min(Math.max(p.z, z), z + 1);
      if (Math.hypot(dx, dz) > 0.42 || d > 3) return { hit: null, x, z };
    }
  }
  #point(x, y) {
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera);
    const t = this.blocks.pick(this.ray.ray, this.state.pos, REACH, this.kind);
    return t && this.#near(t.x, t.z) && (t.y ?? 0) / 2 < this.state.pos.y + 9 ? t : null;
  }
  #aim() {
    const B = this.blocks, s = this.spot;
    if (s && (!this.#near(s.x, s.z) || (s.hit && !B.at(s.hit.x, s.hit.z).includes(s.hit)))) this.spot = null;
    const mouse = this.input.mouse, t = this.spot ?? (mouse && this.#point(mouse.x, mouse.y)) ?? this.#front();
    const put = t.hit ? { x: t.x, y: t.y, z: t.z, k: this.kind, r: this.rot } : B.stack(t.x, t.z, this.kind, this.rot);
    const column = mouse && !this.spot ? [] : B.at(t.x, t.z);
    return { put, hit: t.hit ?? column.reduce((a, b) => (!a || b.y > a.y ? b : a), null) };
  }

  place() {
    const wait = this.blocked();
    if (wait) return this.note(wait);
    const b = { ...this.#aim().put, n: this.rank() }, no = this.blocks.refuse(b, this.bodies());
    if (no) { this.sound.puff(300, 0.08, 0.1); return this.note(no); }
    this.blocks.add(b);
    if (this.spot) this.spot = { hit: null, x: b.x, z: b.z };
    this.sound.place();
    this.onEdit(1, b);
  }
  take() {
    const wait = this.blocked();
    if (wait) return this.note(wait);
    const b = this.#aim().hit;
    if (!b) return this.note('들 수 있는 블록이 없어요');
    this.blocks.remove(b);
    if (this.spot) this.spot = { hit: null, x: b.x, z: b.z };
    this.select(b.k, b.r);
    this.sound.take();
    this.onEdit(0, b);
  }

  update(time) {
    if (!this.on) return;
    const I = this.input;
    for (let i = 0; i < KINDS.length; i++) if (I.hit(`Digit${i + 1}`)) this.select(i);
    if (I.hit('KeyR')) this.turn();
    for (const t of I.taps) {
      if (t.touch) { const s = this.#point(t.x, t.y); if (s) this.spot = s; else this.note('조금 더 가까이 가 주세요'); }
      else if (t.button === 2) this.take();
      else this.place();
    }
    if (I.hit('KeyE')) this.place();
    if (I.hit('KeyQ')) this.take();
    if (I.hit('Escape')) { this.toggle(false); return; }

    const { put, hit } = this.#aim(), ok = !this.blocks.refuse(put, this.bodies());
    this.ghosts.forEach((g, i) => { g.visible = i === this.kind; });
    const g = this.ghosts[this.kind];
    g.position.set(put.x + 0.5, put.y / 2, put.z + 0.5);
    g.rotation.y = (put.r * Math.PI) / 2;
    g.material.color.set(ok ? '#9fe0b4' : '#ef8a78');
    g.material.opacity = 0.5 + Math.sin(time * 5) * 0.1;
    this.frame.visible = !!hit;
    if (hit) { this.frame.position.set(hit.x + 0.5, hit.y / 2, hit.z + 0.5); this.frame.scale.y = KINDS[hit.k].h / 2; }
  }
  showGuides(on) { this.ghosts[this.kind].visible = on && this.on; if (!on) this.frame.visible = false; }
}

/** 목록에 보여 줄 블록 그림 */
export function takeBlockPictures(renderer) {
  const size = 120, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 20), sun = new THREE.DirectionalLight('#fff3dc', 2.4);
  sun.position.set(3, 5, 4);
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#d8cdb8', 1.7));
  scene.background = new THREE.Color('#f0e6d2');
  cam.position.set(2, 2.1, 2.5);
  cam.lookAt(0, 0.45, 0);
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  return KINDS.map((_, i) => {
    const m = blockMesh(i);
    m.rotation.y = KINDS[i].slope ? Math.PI : 0;
    scene.add(m);
    renderer.render(scene, cam);
    scene.remove(m);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    cv.getContext('2d').drawImage(renderer.domElement, 0, 0, size, size);
    return cv.toDataURL('image/png');
  });
}
