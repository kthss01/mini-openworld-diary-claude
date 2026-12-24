import { clamp } from '../util.js';

// 축구와 물감 퐁퐁이 함께 쓰는 경기 화면: 점수판, 알림, 조준점, 마우스 조준. 글은 textContent로만 넣는다.
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'on') e.addEventListener('click', v);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.filter((x) => x !== null && x !== undefined));
  return e;
}

export class MatchHud {
  constructor(game, colors, coarse) {
    this.coarse = coarse;
    this.my = el('b'); this.your = el('b'); this.time = el('span', { class: 'g-time' });
    this.score = el('div', { class: 'g-score', role: 'status' }, el('span', { class: 'g-side', text: '우리' }), this.my, this.time, this.your, el('span', { class: 'g-side', text: '상대' }));
    this.big = el('p', { class: 'g-big', 'aria-live': 'polite' }); this.sub = el('p', { class: 'g-sub' });
    this.cross = el('i', { class: 'g-cross', 'aria-hidden': 'true' });
    this.hearts = el('div', { class: 'g-hearts', 'aria-label': '남은 기운' }); this.tank = el('div', { class: 'g-tank', 'aria-hidden': 'true' }, el('i'));
    this.gauge = el('div', { class: 'g-gauge', 'aria-hidden': 'true' }, el('i'));
    this.feed = el('ul', { class: 'g-feed' });
    this.hurt = el('div', { class: 'g-hurt', 'aria-hidden': 'true' });
    this.click = el('button', { class: 'g-click', type: 'button', hidden: true }, el('strong', { text: '화면을 눌러 조준하기' }), el('span', { text: 'Esc를 누르면 멈춰요' }));
    this.fire = el('button', { class: 'g-act g-main', type: 'button', text: game === 'fps' ? '발사' : '슛' }); this.second = el('button', { class: 'g-act', type: 'button', text: '패스', hidden: game === 'fps' });
    this.root = el('div', { id: 'g-hud', 'data-game': game, style: `--us:${colors[0]};--them:${colors[1]}` }, this.hurt, this.score, this.feed, this.big, this.sub, this.cross, this.hearts, this.tank, this.gauge, coarse ? el('div', { class: 'g-pad' }, this.second, this.fire) : null, this.click);
    document.getElementById('hud').append(this.root);
  }
  dispose() { this.root.remove(); }

  board(us, them, left) {
    const s = Math.max(0, Math.ceil(left)), key = `${us}|${them}|${s}`;
    if (key === this.last) return;
    this.last = key;
    this.my.textContent = us; this.your.textContent = them;
    this.time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    this.time.classList.toggle('hurry', s <= 10);
  }
  say(big, sub = '') { if (this.big.textContent !== big) this.big.textContent = big; if (this.sub.textContent !== sub) this.sub.textContent = sub; }
  health(hp, max, tank) {
    if (this.hearts.children.length !== max) this.hearts.replaceChildren(...Array.from({ length: max }, () => el('i')));
    [...this.hearts.children].forEach((h, i) => h.classList.toggle('off', i >= hp));
    this.tank.firstChild.style.transform = `scaleX(${tank})`;
  }
  setGauge(v) { this.gauge.classList.toggle('on', v > 0); this.gauge.firstChild.style.transform = `scaleX(${v})`; }
  setHurt(v, color) { this.hurt.style.opacity = v; if (color) this.hurt.style.setProperty('--paint', color); }
  splash(color) { // 화면에 튄 물감
    const b = el('i'), s = 90 + Math.random() * 150;
    b.style.cssText = `left:${10 + Math.random() * 80}%;top:${10 + Math.random() * 70}%;width:${s}px;height:${s}px;background:${color}`;
    this.hurt.append(b);
    setTimeout(() => b.remove(), 1500);
  }
  hitMark() { this.cross.classList.remove('hit'); void this.cross.offsetWidth; this.cross.classList.add('hit'); }
  news(text) {
    const li = el('li', { text });
    this.feed.append(li);
    while (this.feed.children.length > 4) this.feed.firstChild.remove();
    setTimeout(() => li.remove(), 4500);
  }
}

let drag = matchMedia('(pointer: coarse)').matches; // 마우스를 잠글 수 없는 곳에서는 끌어서 조준한다

/** 마우스 조준(잠금)과 화면 단추. mouse: 마우스로 조준하는 게임인지, onFree: Esc로 잠금이 풀렸을 때 */
export class Controls {
  constructor(hud, { mouse, onFree }) {
    const edges = new Set(), aim = this.aim = { x: 0, y: 0 }, press = this.press = { fire: false, second: false, take: (k) => edges.delete(k), clear() { this.fire = this.second = false; edges.clear(); } };
    const canvas = this.canvas = document.getElementById('view'), off = this.off = new AbortController(), on = (t, k, f, capture = false) => t.addEventListener(k, f, { signal: off.signal, capture }), coarse = hud.coarse;
    Object.assign(this, { hud, mouse, over: false });
    const locked = () => document.pointerLockElement === canvas;
    on(window, 'mousemove', (e) => { if (mouse && locked()) { aim.x += clamp(e.movementX, -300, 300); aim.y += clamp(e.movementY, -300, 300); } });
    on(window, 'pointerdown', (e) => {
      if (!mouse) return;
      if (locked()) { e.stopPropagation(); if (e.button === 0) { press.fire = true; edges.add('fire'); } return; }
      if (e.target === canvas && e.pointerType === 'mouse' && e.button === 0) { press.fire = drag; if (drag && !coarse) canvas.requestPointerLock?.()?.catch?.(() => {}); } // 막혔던 잠금은 누를 때마다 다시 해 본다
    }, true);
    on(window, 'pointerup', (e) => { if (e.pointerType === 'mouse') press.fire = false; }, true);
    on(window, 'blur', () => press.clear());
    on(hud.click, 'click', async () => { hud.click.blur(); if (!(await this.lock())) { drag = true; hud.click.hidden = true; } });
    on(document, 'pointerlockchange', () => {
      if (locked()) { drag = false; hud.click.hidden = true; return; }
      press.clear();
      if (mouse && !this.over && !document.querySelector('dialog[open]')) onFree();
    });
    for (const [b, k] of [[hud.fire, 'fire'], [hud.second, 'second']]) {
      let last = null;
      on(b, 'pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); press[k] = true; edges.add(k); last = e; });
      on(b, 'pointermove', (e) => { if (press[k] && last) { aim.x += (e.clientX - last.clientX) * 1.5; aim.y += (e.clientY - last.clientY) * 1.5; last = e; } }); // 쏘면서 밀면 조준도 된다
      for (const ev of ['pointerup', 'pointercancel']) on(b, ev, () => { press[k] = false; last = null; });
      on(b, 'contextmenu', (e) => e.preventDefault());
    }
    this.resume();
  }
  get drag() { return drag; }
  /** 마우스를 잠근다. 사람이 누른 직후에만 되므로, 안 되면 눌러 달라고 알린다. */
  async lock() {
    if (!this.mouse || drag || document.pointerLockElement === this.canvas) return true;
    try { await this.canvas.requestPointerLock(); return true; } catch { return false; }
  }
  resume() { if (this.mouse && !drag) this.lock().then((ok) => { if (!ok && !this.over) this.hud.click.hidden = false; }); }
  /** 경기가 끝났다: 마우스를 돌려준다 */
  end() { this.over = true; this.press.clear(); this.hud.click.hidden = true; if (document.pointerLockElement) document.exitPointerLock(); }
  dispose() { this.end(); this.off.abort(); }
}
