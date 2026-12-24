// 게임 방의 화면 글과 창. 받은 값은 textContent로만 넣는다.
const $ = (id) => document.getElementById(id);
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

export const INFO = {
  soccer: {
    name: '구름 축구', line: '두 명씩 편을 나눠 2분 동안 골을 넣어요. 벽에 맞은 공은 튕겨 나와요.',
    keys: [['WASD, 방향키', '움직이기'], ['Shift', '달리기'], ['Space 꾹', '슛 (오래 누를수록 세게)'], ['Space', '공이 없을 때는 발 뻗어 뺏기'], ['E', '패스']],
    touch: [['왼쪽 밀기', '움직이기'], ['슛 꾹', '슛 (오래 누를수록 세게)'], ['뺏기', '공이 없을 때 발 뻗기'], ['패스', '같은 편에게 주기']],
  },
  fps: {
    name: '물감 퐁퐁', line: '물감 총으로 상대편을 물들여요. 네 번 맞으면 3초 쉬고 다시 나와요. 2분 동안 많이 물들인 편이 이겨요.',
    keys: [['마우스', '조준'], ['왼쪽 버튼', '물감 쏘기'], ['WASD', '움직이기'], ['Space', '점프'], ['Esc', '잠깐 멈추기']],
    touch: [['왼쪽 밀기', '움직이기'], ['오른쪽 밀기', '조준'], ['발사 꾹', '쏘면서 밀면 조준도 돼요'], ['점프', '낮은 상자에 올라가기']],
  },
};
export const LEVELS = ['쉬움', '보통', '어려움'], MODES = [['cpu', '컴퓨터와', '바로 시작해요'], ['friends', '친구끼리', '모인 사람끼리 겨뤄요'], ['mix', '섞어서', '빈자리는 컴퓨터가 채워요']];

export class GamesUI {
  constructor(coarse) {
    this.coarse = coarse;
    this.hud = el('div', { id: 'g-hud', hidden: true });
    this.my = el('b'); this.your = el('b'); this.time = el('span', { class: 'g-time' }); this.sides = [el('span', { class: 'g-side', text: '우리' }), el('span', { class: 'g-side', text: '상대' })];
    this.score = el('div', { class: 'g-score', role: 'status' }, this.sides[0], this.my, this.time, this.your, this.sides[1]);
    this.big = el('p', { class: 'g-big', 'aria-live': 'polite' }); this.sub = el('p', { class: 'g-sub' });
    this.cross = el('i', { class: 'g-cross', 'aria-hidden': 'true' });
    this.hearts = el('div', { class: 'g-hearts', 'aria-label': '남은 기운' }); this.tank = el('div', { class: 'g-tank', 'aria-hidden': 'true' }, el('i'));
    this.gauge = el('div', { class: 'g-gauge', 'aria-hidden': 'true' }, el('i'));
    this.feed = el('ul', { class: 'g-feed' });
    this.hurt = el('div', { class: 'g-hurt', 'aria-hidden': 'true' });
    this.click = el('button', { class: 'g-click', type: 'button', hidden: true }, el('strong', { text: '화면을 눌러 조준하기' }), el('span', { text: 'Esc를 누르면 멈춰요' }));
    this.pause = el('button', { class: 'g-pause', type: 'button', text: '멈춤' });
    this.fire = el('button', { class: 'g-act g-main', type: 'button', text: '발사' }); this.second = el('button', { class: 'g-act', type: 'button', text: '패스' });
    this.pad = el('div', { class: 'g-pad' }, this.second, this.fire);
    this.hud.append(this.hurt, this.score, this.feed, this.big, this.sub, this.cross, this.hearts, this.tank, this.gauge, this.pad, this.pause, this.click);
    this.invite = el('button', { id: 'g-invite', type: 'button', hidden: true });
    this.veil = el('div', { id: 'g-veil' });
    this.menu = el('dialog', { id: 'g-menu', 'aria-labelledby': 'g-title' });
    this.sheet = el('div', { class: 'sheet' });
    this.menu.append(this.sheet);
    this.menu.addEventListener('close', () => { const f = this.onClose; this.onClose = null; f?.(); });
    $('hud').append(this.hud, this.invite);
    document.body.append(this.veil, this.menu);
  }

  /** 창을 연다. closed: Esc나 닫기 버튼으로 닫혔을 때 */
  open(title, body, { closed = null, closeText = '닫기' } = {}) {
    this.onClose = null;
    const close = closeText ? el('button', { type: 'button', class: 'g-close', text: closeText, on: () => this.menu.close() }) : null;
    this.sheet.replaceChildren(el('header', {}, el('h2', { id: 'g-title', text: title }), close), ...body.filter(Boolean));
    if (!this.menu.open) this.menu.showModal();
    this.onClose = closed;
  }
  /** 닫힘 처리를 부르지 않고 닫는다 */
  shut() { this.onClose = null; if (this.menu.open) this.menu.close(); }
  get busy() { return this.menu.open; }

  choice(legend, name, items, value, pick) {
    return el('fieldset', { class: 'g-choice' }, el('legend', { text: legend }), ...items.map(([v, label, small]) => {
      const r = el('input', { type: 'radio', name, value: String(v) });
      r.checked = v === value;
      r.addEventListener('change', () => pick(v));
      return el('label', {}, r, el('strong', { text: label }), small ? el('small', { text: small }) : null);
    }));
  }
  help(game) { return el('dl', { class: 'g-keys' }, ...INFO[game][this.coarse ? 'touch' : 'keys'].flatMap(([k, t]) => [el('dt', { text: k }), el('dd', { text: t })])); }

  // ── 경기 중 표시 ───────────────────────────
  start(game, team, colors) {
    this.hud.hidden = false;
    this.hud.dataset.game = game;
    this.hud.style.setProperty('--us', colors[team]); this.hud.style.setProperty('--them', colors[1 - team]);
    this.pad.hidden = !this.coarse;
    this.fire.textContent = game === 'fps' ? '발사' : '슛';
    this.second.hidden = game === 'fps';
    this.feed.replaceChildren(); this.say(''); this.setHurt(0); this.last = '';
  }
  stop() { this.hud.hidden = true; this.click.hidden = true; }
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
    const b = el('i'); const s = 90 + Math.random() * 150;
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
