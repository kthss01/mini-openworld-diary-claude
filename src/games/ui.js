import { el } from './hud.js';

// 로비의 창과 단추: 게임 고르기, 친구 모으기, 멈춤, 등수. 받은 값은 textContent로만 넣는다.
export const LEVELS = ['쉬움', '보통', '어려움'], MODES = [['cpu', '컴퓨터와', '바로 시작해요'], ['friends', '친구끼리', '모인 사람끼리 겨뤄요'], ['mix', '섞어서', '빈자리는 컴퓨터가 채워요']];

export class GamesUI {
  constructor(coarse) {
    this.coarse = coarse;
    this.invite = el('button', { id: 'g-invite', type: 'button', hidden: true });
    this.pause = el('button', { id: 'g-pause', type: 'button', text: '멈춤', hidden: true });
    this.veil = el('div', { id: 'g-veil' });
    this.menu = el('dialog', { id: 'g-menu', 'aria-labelledby': 'g-title' });
    this.sheet = el('div', { class: 'sheet' });
    this.menu.append(this.sheet);
    this.menu.addEventListener('close', () => { const f = this.onClose; this.onClose = null; f?.(); });
    document.getElementById('hud').append(this.invite);
    document.body.append(this.veil, this.pause, this.menu);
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
  /** 조작 안내. 게임이 keys(와 touch)를 내보내면 보여 준다. */
  help(game) {
    const list = (this.coarse && game.touch) || game.keys;
    return list ? el('dl', { class: 'g-keys' }, ...list.flatMap(([k, t]) => [el('dt', { text: k }), el('dd', { text: t })])) : null;
  }
  go(...buttons) { return el('div', { class: 'g-go' }, ...buttons.filter(Boolean).map(([text, on, main]) => el('button', { type: 'button', class: main ? 'g-yes' : '', text, on }))); }

  /** 공통 등수표. ranking: [{ id, name, look, bot, place, detail }] */
  ranks(ranking, me, portraits) {
    const tied = (p) => ranking.filter((r) => r.place === p).length > 1;
    return el('ol', { class: 'g-ranks' }, ...[...ranking].sort((a, b) => a.place - b.place).map((r, i) => el('li', { class: `${r.place === 1 ? 'first' : ''} ${r.id === me ? 'me' : ''}`, style: `--i:${i}` },
      el('b', { text: `${tied(r.place) ? '공동 ' : ''}${r.place}등` }),
      el('img', { src: portraits[r.look] ?? '', alt: '' }),
      el('div', {}, el('strong', { text: r.name }), r.id === me ? el('em', { text: '나' }) : r.bot ? el('small', { text: '컴퓨터' }) : null),
      el('span', { text: r.detail ?? '' }))));
  }
}
