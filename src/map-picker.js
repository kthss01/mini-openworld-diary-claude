import { MAP, MAPS, openMap } from './maps.js';

const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };

/** 시작 화면의 배경 고르기 칸. before(): 새로 불러오기 전에 할 일 */
export function mountMapPicker(before) {
  const box = document.getElementById('maps');
  for (const [id, m] of Object.entries(MAPS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.map = id;
    b.setAttribute('aria-pressed', id === MAP);
    b.append(el('strong', m.name), el('small', m.line));
    b.addEventListener('click', () => {
      if (id === MAP) return;
      for (const o of box.querySelectorAll('button')) { o.disabled = true; o.setAttribute('aria-pressed', o === b); }
      before();
      openMap(id);
    });
    box.append(b);
  }
  document.getElementById('btn-map').addEventListener('click', () => { before(); openMap(); });
  // 숲의 글은 index.html에 있고, 다른 배경은 maps.js에 적은 글로 바꾼다
  const { intro, view, help = [] } = MAPS[MAP];
  document.body.classList.add(MAP);
  if (intro) document.querySelector('#title p').textContent = intro;
  if (view) document.getElementById('view').setAttribute('aria-label', view);
  document.querySelector('#help dl').append(...help.flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
  /** 초대받은 사람은 링크의 배경을 따른다 */
  return (invited) => {
    box.hidden = invited;
    document.getElementById('invite-map').textContent = `${MAPS[MAP].name}에서 `;
  };
}
