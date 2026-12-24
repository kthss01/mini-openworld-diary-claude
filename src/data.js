// 섬의 장소와 관찰 거리. 새 장소나 기록을 추가할 때는 이 파일부터 고치면 된다. (도시는 city-data.js, 동네는 town-data.js)
import { MAP, MAPS } from './maps.js';
import * as city from './city-data.js';
import * as town from './town-data.js';

const own = { city, town }[MAP]; // 숲이면 undefined

/** 평평하게 다듬을 장소들: x, z, 높이 h, 반지름 r */
export const PLACES = own ? own.PLACES : {
  home:      { name: '언덕 위의 집', x: 0,    z: 0,    h: 4.5, r: 19 },
  windmill:  { name: '바람개비 언덕', x: -125, z: 30,   h: 17,  r: 12 },
  lake:      { name: '거울 연못',     x: 95,   z: -40,  h: 2,   r: 44, zone: 52 },
  flowers:   { name: '한숨 꽃밭',     x: -70,  z: 112,  h: 5.5, r: 27 },
  mushrooms: { name: '속닥속닥 숲',   x: -135, z: -95,  h: 8,   r: 9, zone: 55 },
  oldTree:   { name: '할머니 나무',   x: 10,   z: -108, h: 12,  r: 13 },
  peak:      { name: '하얀 꼭대기',   x: 58,   z: -203, h: 57,  r: 8, zone: 34 },
  telescope: { name: '별 줍는 언덕',  x: 165,  z: -122, h: 24,  r: 10 },
  meadow:    { name: '느릿느릿 목장', x: 72,   z: 98,   h: 6,   r: 23 },
  camp:      { name: '모닥불 쉼터',   x: 152,  z: 58,   h: 7,   r: 11 },
  lighthouse:{ name: '끝자락 등대',   x: 232,  z: 125,  h: 8,   r: 13 },
  beach:     { name: '남쪽 모래톱',   x: -18,  z: 232,  h: 1.0, r: 20, zone: 34 },
  stones:    { name: '일곱 돌의 뜰',  x: -205, z: -28,  h: 9,   r: 13 },
};

/** 오솔길: 장소 이름 또는 [x, z] */
export const PATHS = own ? [] : [
  ['home', [-60, 22], 'windmill'],
  ['home', [30, -22], [54, -40]],
  ['home', [-28, 60], 'flowers'],
  ['home', [-8, -55], 'oldTree'],
  ['home', [38, 52], 'meadow'],
  ['oldTree', [22, -150], 'peak'],
  ['oldTree', [-60, -112], 'mushrooms'],
  ['oldTree', [90, -112], 'telescope'],
  ['meadow', [115, 88], 'camp'],
  ['camp', [196, 84], 'lighthouse'],
  ['flowers', [-58, 170], 'beach'],
  ['windmill', [-168, 10], 'stones'],
];

/** 수첩에 기록할 것들. at: 고정 위치 [x, z], 없으면 live 대상(움직이는 동물)의 위치를 쓴다. */
const FOREST = [
  { id: 'mailbox', name: '빨간 우체통', at: [7.5, 9], lift: 1.2, radius: 4.5,
    hint: '집 앞마당에서 누군가의 소식을 기다리고 있어요.',
    note: '오늘도 편지는 없었다. 대신 안쪽에 무당벌레가 낮잠을 자고 있길래, 문을 아주 살살 닫아 주었다.' },
  { id: 'windmill', name: '느림보 풍차', at: [-125, 30], lift: 6, radius: 12, shot: 15,
    hint: '서쪽 언덕 위에서 크게 원을 그려요.',
    note: '날개가 한 바퀴 도는 동안 숨을 세 번 쉬었다. 바람도 서두르지 않는 날이 있나 보다.' },
  { id: 'ducks', name: '한 줄 오리 가족', live: true, lift: 0.5, radius: 13, shot: 6,
    hint: '동쪽 연못에서 줄 맞춰 산책해요.',
    note: '맨 뒤의 아기 오리는 자꾸 딴 데를 본다. 그래도 가족들은 꼭 기다려 준다. 두 번 세어 봤으니 확실하다.' },
  { id: 'butterflies', name: '꽃밭 나비 회의', at: [-70, 112], lift: 1.4, radius: 9, shot: 6,
    hint: '남서쪽 꽃밭 한가운데가 소란스러워요.',
    note: '안건은 아마 「어느 꽃이 제일 폭신한가」. 나는 노란 꽃에 한 표를 던졌는데 아무도 못 본 것 같다.' },
  { id: 'sheep', name: '구름을 닮은 양', live: true, lift: 0.8, radius: 6, shot: 5,
    hint: '남동쪽 목장에 구름이 내려와 있어요.',
    note: '하늘을 보다가 양을 보니 헷갈렸다. 구별하는 방법: 풀을 먹으면 양이다.' },
  { id: 'campfire', name: '타닥타닥 모닥불', at: [152, 58], lift: 0.8, radius: 6, shot: 5,
    hint: '목장에서 동쪽으로 더 가면 따뜻한 소리가 나요.',
    note: '불 앞에 앉으면 볼부터 따뜻해진다. 귀는 멀리 두어야 한다. 이건 경험에서 나온 지식이다.' },
  { id: 'lighthouse', name: '바다의 큰 촛불', at: [232, 125], lift: 7, radius: 12, shot: 19,
    hint: '동쪽 끝자락, 밤이면 빛이 빙글 돌아요.',
    note: '밤마다 바다를 쓰다듬듯 빛이 지나간다. 나도 손을 흔들었더니 한 바퀴 뒤에 다시 와 주었다.' },
  { id: 'crab', name: '옆으로 가는 게', live: true, lift: 0.3, radius: 5, shot: 3.4,
    hint: '남쪽 모래톱에서 바쁘게 움직여요.',
    note: '따라 해 봤다. 세 걸음 만에 넘어졌다. 옆으로 걷는 데에는 재능이 필요하다.' },
  { id: 'mushrooms', name: '동그란 버섯 모임', at: [-135, -95], lift: 0.4, radius: 7, shot: 9.5, tilt: 0.62,
    hint: '북서쪽 깊은 숲에 둥글게 모여 있어요.',
    note: '한가운데에 서면 조용해진다. 내가 오기 전까지 이야기를 하고 있던 게 분명하다.' },
  { id: 'oldTree', name: '할머니 나무', at: [10, -108], lift: 6, radius: 12, shot: 17,
    hint: '집에서 북쪽으로 난 길 끝에 아주 큰 나무가 있어요.',
    note: '두 팔로 안아 보았다. 내 팔이 열 개쯤 더 필요하다. 다음에는 친구들을 데려와야지.' },
  { id: 'stones', name: '일곱 돌', at: [-205, -28], lift: 1.8, radius: 10, shot: 11,
    hint: '풍차를 지나 서쪽 끝, 돌들이 빙 둘러 서 있어요.',
    note: '세어 보면 일곱 개, 눈을 감았다 뜨고 세어도 일곱 개. 아주 믿음직한 돌들이다.' },
  { id: 'snowman', name: '꼭대기 눈사람', at: [58, -203], lift: 1.1, radius: 6, shot: 4.6,
    hint: '제일 높은 곳에서 섬을 지키고 있어요.',
    note: '여기까지 올라온 건 우리 둘뿐이다. 추워 보여서 목도리를 빌려줄까 했는데, 이미 하고 있었다.' },
  { id: 'snail', name: '집을 멘 달팽이', live: true, lift: 0.25, radius: 3.6, shot: 2.4,
    hint: '언덕 위의 집 뒤편, 느린 발자국을 찾아보세요.',
    note: '아침에 봤는데 저녁에도 거의 같은 자리다. 그래도 달팽이는 이미 집에 와 있다. 부럽다.' },
  { id: 'fireflies', name: '반딧불 마을', at: [-62, -52], lift: 1.5, radius: 11, shot: 6, when: 'night',
    hint: '밤이 되면 집 북서쪽 풀숲에 불이 켜져요.',
    note: '별이 너무 낮게 떴다고 생각했는데 반딧불이었다. 하나가 내 코에 잠깐 앉았다. 소원을 빌었다.' },
  { id: 'stars', name: '별을 담는 망원경', at: [165, -122], lift: 1.7, radius: 5, shot: 5, when: 'night',
    hint: '북동쪽 언덕, 밤에만 제대로 보여요.',
    note: '별 하나를 골라 이름을 지었다. 내일이면 어느 별인지 잊겠지만, 별은 기억할 것이다.' },
];

export const SUBJECTS = own ? own.SUBJECTS : FOREST;
/** 배경별 관찰 거리 전체. 하나라도 다 채우면 화관을 쓴다. */
export const ALL_SUBJECTS = [FOREST, city.SUBJECTS, town.SUBJECTS];
export const START = own ? own.START : [1.5, 4.5, 6];
export const ELSEWHERE = MAPS[MAP].elsewhere;

export const isNight = (h) => h >= 19.2 || h < 5.2;

export function timeLabel(h) {
  if (h < 5.2) return '깊은 밤';
  if (h < 8) return '이른 아침';
  if (h < 11.5) return '오전';
  if (h < 13.5) return '한낮';
  if (h < 17) return '오후';
  if (h < 19.2) return '해 질 녘';
  return '밤';
}

/** 숲의 게임방 자리 (도시와 신설동의 자리는 city-data.js, town-data.js) */
export const FOREST_GAMES = [
  { x: 0, z: 25, yaw: -2.2, name: '언덕 위의 집' }, { x: -60.5, z: 117.6, yaw: 0, name: '한숨 꽃밭' }, { x: 155.1, z: 47.4, yaw: 0, name: '모닥불 쉼터' },
  { x: 4.7, z: -117.7, yaw: -Math.PI / 2, name: '할머니 나무' }, { x: -212.6, z: -36, yaw: Math.PI, name: '일곱 돌의 뜰' },
];
