import * as THREE from 'three';
import { damp } from './util.js';
import { feelOf } from './drive.js';
import { loadSave, writeSave } from './journal.js';

// 탈 수 있는 차를 알아보게 하는 것들: 처음 한 번의 안내, 차 위의 말풍선, 지도 표시, 타는 동안의 속도와 조작 안내.
const REACH = 70, SHOWN = 4; // 이만큼 가까운 차 위에, 몇 대까지 말풍선을 띄우는지
const touch = matchMedia('(pointer: coarse)').matches;
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

function bubble() {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), map = new THREE.CanvasTexture(cv);
  cv.width = 256; cv.height = 128;
  const draw = () => {
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = '#fffaf0';
    g.beginPath(); g.roundRect(28, 6, 200, 88, 30); g.fill();
    g.beginPath(); g.moveTo(108, 90); g.lineTo(148, 90); g.lineTo(128, 122); g.fill();
    g.font = '700 54px Gaegu, "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!touch) { g.fillStyle = '#d65f4c'; g.beginPath(); g.roundRect(44, 20, 60, 60, 16); g.fill(); g.fillStyle = '#fffaf0'; g.fillText('E', 74, 52); }
    g.fillStyle = '#40394a'; g.fillText('타기', touch ? 128 : 160, 53);
    map.needsUpdate = true;
  };
  draw();
  document.fonts?.load('700 54px Gaegu', '타기').then(draw).catch(() => {}); // 손글씨 글꼴이 늦게 오면 다시 쓴다
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map, fog: false, transparent: true, depthWrite: false });
}

export class DriveGuide {
  constructor(cars, toast) {
    this.cars = cars; this.toast = toast;
    this.known = loadSave().cars ?? 0; // 0: 처음, 1: 안내를 봤다, 2: 타 봤다
    this.wait = 0; this.t = 0; this.shown = null; this.kmh = -1;
    this.tips = [];
    this.name = el('strong'); this.line = el('small'); this.num = el('b', '', '0'); this.bar = el('i');
    const key = (k, what) => el('li', '', el('kbd', '', k), what);
    this.panel = el('section', '', el('div', 'who', this.name, this.line), el('div', 'speed', this.num, el('span', '', 'km/h'), el('div', 'bar', this.bar)),
      el('ul', '', key('W', '가기'), key('S', '멈추기, 뒤로'), key('A D', '돌기'), key('Shift', '빠르게'), key('Space', '빵빵')));
    this.panel.id = 'drive'; this.panel.hidden = true; this.panel.setAttribute('aria-label', '운전');
    document.getElementById('hud').append(this.panel);
  }

  #learn(n) { if (n > this.known) { this.known = n; writeSave({ cars: n }); } }

  update(dt) {
    const { state: s, now, list } = this.cars;
    this.t += dt;
    if (now !== this.shown) {
      this.shown = now;
      this.panel.hidden = !now;
      document.body.classList.toggle('driving', !!now);
      if (now) { this.#learn(2); this.name.textContent = now.name; this.line.textContent = feelOf(now.kind).line; this.kmh = -1; }
    }
    if (now) {
      const v = Math.round(Math.abs(this.cars.v) * 3.6);
      if (v !== this.kmh) { this.kmh = v; this.num.textContent = v; this.bar.style.transform = `scaleX(${Math.min(1, v / 60)})`; }
    }
    const out = s.playing && !s.paused && s.pos.y < 100;
    // 시작 안내가 지나간 뒤에 한 번만 알려 준다
    if (out && !now && this.known < 1 && (this.wait += dt) > 4.5 && !document.getElementById('toast').classList.contains('on')) {
      this.#learn(1);
      this.toast?.(list.some((c) => c.kind === 4) ? '스쿠터와 자전거, 자동차를 탈 수 있어요' : '자동차를 탈 수 있어요', touch ? '말풍선이 뜬 차에 다가가 「타기」를 누르세요.' : '말풍선이 뜬 차에 다가가 E를 누르세요. 지도에도 차가 보여요.');
    }
    // 타 보기 전까지는 가까운 차 위에 말풍선을 띄운다
    const near = out && !now && this.known < 2 ? list.filter((c) => !c.lent).map((c) => [Math.hypot(c.x - s.pos.x, c.z - s.pos.z), c]).filter(([d]) => d < REACH).sort((a, b) => a[0] - b[0]).slice(0, SHOWN) : [];
    if (near.length && !this.tips.length) {
      const mat = bubble();
      this.tips = Array.from({ length: SHOWN }, () => { const m = new THREE.Sprite(mat); m.raycast = () => {}; m.userData.on = 0; this.cars.group.add(m); return m; });
    }
    this.tips.forEach((m, i) => {
      const hit = near[i];
      m.visible = !!hit;
      if (!hit) { m.userData.on = 0; return; }
      const [d, c] = hit, size = (1.5 + d * 0.035) * (m.userData.on = damp(m.userData.on, 1, 7, dt));
      m.scale.set(size, size / 2, 1);
      m.position.set(c.x, c.y + 2.35 + size * 0.25 + Math.abs(Math.sin(this.t * 2.6 + i * 0.6)) * 0.22, c.z);
    });
  }

  /** 지도 위의 자동차. X, Y는 세상 좌표를 지도 좌표로 바꾸는 함수 */
  map(g, X, Y, big, px) {
    const { state: s, now, list } = this.cars, mine = s.pos, here = list.filter((c) => c !== now && !c.lent);
    const first = here.reduce((a, c) => { const d = Math.hypot(c.x - mine.x, c.z - mine.z); return !a || d < a[0] ? [d, c] : a; }, null)?.[1];
    for (const c of here) {
      let x = X(c.x) - px / 2, y = Y(c.z) - px / 2;
      const far = Math.hypot(x, y), edge = px / 2 - 24;
      if (!big && far > edge) { if (c !== first) continue; x *= edge / far; y *= edge / far; } // 멀면 가장 가까운 한 대만 가장자리에
      const w = big ? 11 : 14;
      g.save();
      g.translate(x + px / 2, y + px / 2);
      g.lineWidth = 3; g.strokeStyle = '#4a4152'; g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(-w, w * 0.45); g.lineTo(-w, -w * 0.1); g.lineTo(-w * 0.55, -w * 0.2); g.lineTo(-w * 0.3, -w * 0.75); g.lineTo(w * 0.4, -w * 0.75); g.lineTo(w * 0.62, -w * 0.2); g.lineTo(w, -w * 0.05); g.lineTo(w, w * 0.45); g.closePath();
      g.fillStyle = feelOf(c.kind).color; g.stroke(); g.fill();
      g.fillStyle = '#4a4152';
      for (const q of [-0.5, 0.5]) { g.beginPath(); g.arc(w * q, w * 0.48, w * 0.27, 0, 7); g.fill(); }
      g.restore();
    }
  }
}
