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
  if (MAP === 'city') {
    document.body.classList.add('city');
    document.querySelector('#title p').textContent = '바닷가 도시를 누비며, 눈에 띈 것을 하나씩 적어 두는 산책.';
    document.getElementById('view').setAttribute('aria-label', '고른 캐릭터가 걸어 다니는 3D 도시');
    document.querySelector('#help dl').append(el('dt', '자동차'), el('dd', '가까이에서 E로 타고 내리기. WASD로 운전, Shift로 빠르게, Space로 경적'));
  }
  /** 초대받은 사람은 링크의 배경을 따른다 */
  return (invited) => {
    box.hidden = invited;
    document.getElementById('invite-map').textContent = `${MAPS[MAP].name}에서 `;
  };
}
