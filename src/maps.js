// 배경 고르기. 다른 파일을 불러오지 않으므로 어디서든 먼저 읽을 수 있다.
// 배경은 페이지를 열 때 한 번 정해지고, 바꾸면 페이지를 새로 불러온다.

export const MAPS = {
  forest: { name: '숲 섬', line: '연못과 풍차, 느린 동물들', where: '섬', elsewhere: '들판 어딘가' },
  city: { name: '바닷가 도시', line: '골목과 광장, 타는 자동차', where: '도시', elsewhere: '골목 어딘가', intro: '바닷가 도시를 누비며, 눈에 띈 것을 하나씩 적어 두는 산책.', view: '고른 캐릭터가 걸어 다니는 3D 도시',
    help: [['자동차', '가까이에서 E로 타고 내리기. WASD로 운전, Shift로 빠르게, Space로 경적']] },
  town: { name: '신설동 골목', line: '오거리와 식당가, 하천 산책', where: '동네', elsewhere: '골목 어딘가', intro: '신설동 골목을 누비며, 눈에 띈 것을 하나씩 적어 두는 산책.', view: '고른 캐릭터가 걸어 다니는 3D 신설동 골목',
    help: [['스쿠터, 마을버스', '가까이에서 E로 타고 내리기. WASD로 운전, Shift로 빠르게, Space로 경적'], ['동네 이웃', '가까이에서 E로 이야기하기']] },
};
const KEY = 'nubi-map', FIRST = 'forest';
const known = (id) => (Object.hasOwn(MAPS, id) ? id : FIRST); // 목록에 없는 값은 숲으로

/** 주소의 #room=…&map=, ?map=, 마지막으로 고른 배경 순서로 정한다. */
export function mapFromUrl() {
  const hash = new URLSearchParams(location.hash.slice(1)), asked = hash.get('map') ?? new URLSearchParams(location.search).get('map');
  if (asked !== null) return known(asked);
  if (hash.has('room')) return FIRST; // 배경이 적히지 않은 초대 링크는 모두 같은 곳에서 만나야 한다
  try { return known(localStorage.getItem(KEY) ?? FIRST); } catch { return FIRST; }
}
export const MAP = mapFromUrl();

/** 방 링크 뒤에 붙여서, 받은 사람도 같은 배경으로 오게 한다. */
export const MAP_TAG = `&map=${MAP}`;

/** 초대와 ?map=을 지우고 새 배경으로 다시 연다. id를 비우면 지금 배경 그대로 시작 화면으로 간다. */
export function openMap(id = MAP) {
  const q = new URLSearchParams(location.search);
  q.delete('map');
  try { localStorage.setItem(KEY, id); } catch { q.set('map', id); }
  const s = q.toString();
  history.replaceState(null, '', location.pathname + (s ? `?${s}` : ''));
  location.reload();
}
