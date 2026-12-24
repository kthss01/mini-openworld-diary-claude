// 신설동 골목의 장소와 관찰 거리. 길과 건물 배치는 town-plan.js에 있다.

export const START = [2, 3.07, 78];

export const PLACES = {
  rotary:  { name: '신설동 오거리',     x: -67,  z: -76,  h: 3,   r: 24, zone: 34 },
  station: { name: '신설동역 앞',       x: 20,   z: -112, h: 3,   r: 20, zone: 34 },
  food:    { name: '천호대로 먹자골목', x: 4,    z: -8,   h: 3,   r: 26, zone: 38 },
  wedge:   { name: '왕산로 뒷골목',     x: 80,   z: -66,  h: 3,   r: 28, zone: 48 },
  north:   { name: '보문로 맛집 골목',  x: 42,   z: -216, h: 3,   r: 30, zone: 56 },
  school:  { name: '대광고등학교',      x: -40,  z: -222, h: 3,   r: 22, zone: 32 },
  park:    { name: '우산각어린이공원',  x: -9,   z: 74,   h: 3,   r: 30, zone: 40 },
  market:  { name: '서울풍물시장',      x: 46,   z: 119,  h: 3,   r: 26, zone: 36 },
  stream:  { name: '성북천',            x: 184,  z: -30,  h: 0.5, r: 14, zone: 60 },
  cheong:  { name: '청계천',            x: -10,  z: 207,  h: 0.5, r: 16, zone: 60 },
  mall:    { name: '청계천 메가몰',     x: -112, z: 231,  h: 3,   r: 24, zone: 44 },
  yard:    { name: '만물 마당',         x: -122, z: 136,  h: 3,   r: 18, zone: 26 },
  west:    { name: '숭인동 골목',       x: -138, z: 60,   h: 3,   r: 30, zone: 54 },
  corner:  { name: '종로 끝자락',       x: -230, z: 0,    h: 3,   r: 30, zone: 50 },
  hanok:   { name: '감나무 한옥',       x: -128, z: -86,  h: 4,   r: 18, zone: 26 },
  hill:    { name: '숭인동 언덕',       x: -212, z: -158, h: 21.6, r: 12, zone: 46 },
  east:    { name: '용두동 길목',       x: 235,  z: 20,   h: 3,   r: 28, zone: 50 },
};

export const SUBJECTS = [
  { id: 'town-rotary', name: '다섯 갈래 오거리', at: [-67, -76], lift: 2.5, radius: 30, shot: 24, tilt: 0.5,
    hint: '길 다섯 개가 한곳에서 만나는 큰길 한가운데예요. 건널목에서 바라보세요.',
    note: '다섯 신호등이 차례를 지킨다. 제 차례가 오면 다들 조금 으쓱한다. 나는 세 번이나 구경했다.' },
  { id: 'town-exit', name: '땅속으로 가는 계단', live: true, lift: 1.2, radius: 7, shot: 6.5, tilt: 0.06, face: 1.7,
    hint: '오거리 둘레에 숫자가 적힌 지붕들이 있어요.',
    note: '계단 아래에서 따뜻한 바람이 올라왔다. 땅속에도 계절이 있다면 아마 늘 늦봄일 것이다.' },
  { id: 'town-pots', name: '김 나는 국밥 솥', live: true, lift: 0.9, radius: 6, shot: 5,
    hint: '천호대로 뒤 먹자골목에서 구름을 만들고 있는 가게를 찾아보세요.',
    note: '뚜껑이 달그락거리며 말을 했다. 통역하자면 「거의 다 됐어」. 어제도 그 말을 했을 것 같다.' },
  { id: 'town-fishcake', name: '물결 어묵 꼬치', live: true, lift: 1.1, radius: 5, shot: 4,
    hint: '공원 옆 길가, 참새들이 단골인 집 앞이에요.',
    note: '어묵은 접혀 있는데 물결 같다. 국물 속에서 파도였던 시절을 떠올리는 중인가 보다.' },
  { id: 'town-bungeo', name: '줄 서는 붕어빵 수레', live: true, lift: 1.3, radius: 6, shot: 5.5,
    hint: '왕산로 버스 정류장 근처에서 달콤한 냄새가 나요.',
    note: '머리부터 먹을지 꼬리부터 먹을지 고민하다가 배부터 먹었다. 붕어빵은 끝까지 웃고 있었다.' },
  { id: 'town-janggi', name: '정자의 장기 한 판', live: true, lift: 0.9, radius: 7, shot: 6.5,
    hint: '어린이공원의 정자에서 딱, 딱 소리가 나요.',
    note: '두 분 다 이기는 중이라고 했다. 구경하던 까치도 고개를 끄덕였으니 아마 사실일 것이다.' },
  { id: 'town-clocks', name: '저마다 다른 시계들', live: true, lift: 1.2, radius: 6, shot: 5,
    hint: '풍물시장 안, 똑딱 소리가 제일 많은 가게예요.',
    note: '시계가 열두 개인데 시각도 열두 개였다. 주인은 「하나는 맞겠지」라고 했다. 나도 그렇게 믿는다.' },
  { id: 'town-steps', name: '성북천 징검다리', live: true, lift: 0.5, radius: 8, shot: 8, tilt: 0.5,
    hint: '성북천 물가로 내려가면 돌들이 줄을 서 있어요.',
    note: '한 칸에 한 번씩 멈췄다. 물이 발밑으로 지나가며 매번 처음 보는 사람처럼 인사했다.' },
  { id: 'town-heron', name: '한쪽 다리 왜가리', live: true, lift: 0.9, radius: 9, shot: 5,
    hint: '성북천 얕은 물에 키 큰 손님이 서 있어요.',
    note: '움직이지 않아서 동상인 줄 알았다. 왜가리도 나를 보고 같은 생각을 한 것 같다.' },
  { id: 'town-cat', name: '골목 반장 고양이', live: true, lift: 0.35, radius: 5, shot: 3.2,
    hint: '숭인동 골목, 감나무 슈퍼 근처를 순찰해요.',
    note: '전봇대마다 멈춰서 냄새로 출석을 불렀다. 오늘 결석한 전봇대는 없었다.' },
  { id: 'town-magpie', name: '전깃줄 위의 까치', live: true, lift: 0.3, radius: 9, shot: 4.5,
    hint: '한옥길 전봇대 위를 올려다보세요.',
    note: '까치가 울면 반가운 손님이 온다고 한다. 둘러보니 온 사람이 나뿐이라 조금 쑥스러웠다.' },
  { id: 'town-persimmon', name: '까치밥 남긴 감나무', at: [-135, -93.5], lift: 3, radius: 9, shot: 9, face: 4.5,
    hint: '언덕 아래 기와집 마당에 주황색 등이 달려 있어요.',
    note: '높은 가지의 감은 일부러 남겨 둔 것이라고 한다. 나무에 열린 작은 친절이다.' },
  { id: 'town-jars', name: '햇볕 쬐는 장독대', at: [-120, -93.9], lift: 0.7, radius: 6, shot: 5,
    hint: '감나무가 있는 기와집 뒤뜰에 배불뚝이들이 모여 있어요.',
    note: '큰 독이 작은 독에게 그늘을 내주고 있었다. 뚜껑에 귀를 대니 아주 천천히 익는 소리가 났다.' },
  { id: 'town-pocha', name: '주황 천막의 저녁', live: true, lift: 1.4, radius: 8, shot: 8, when: 'night',
    hint: '밤이 되면 천호대로 쪽 길가에 주황색 불이 켜져요.',
    note: '천막 하나가 골목의 저녁을 다 데우고 있었다. 빈 의자는 다음 사람의 하루를 기다린다.' },
  { id: 'town-lights', name: '언덕에서 본 저녁 불빛', at: [-202, -150], lift: 1.6, radius: 13, shot: 8, face: -2.2, when: 'night',
    hint: '북서쪽 언덕 꼭대기 정자, 밤에 동네를 내려다보세요.',
    note: '창문마다 저녁이 하나씩 들어 있다. 어느 집 국이 끓는지 여기서는 냄새 대신 불빛으로 안다.' },
];

/** 게임 방 건물: 어린이공원 안, 작은 축구장 옆 */
export const GAMES_AT = [
  { x: 1, z: 56, yaw: Math.PI / 2, name: '우산각어린이공원' }, { x: 31.9, z: -153.3, yaw: Math.PI / 2, name: '신설동역 뒷길' }, { x: -121.5, z: -74.7, yaw: Math.PI / 2, name: '감나무 한옥 옆' },
  { x: -133, z: 135.6, yaw: Math.PI / 2, name: '만물 마당' }, { x: 228.8, z: 8.6, yaw: -Math.PI / 2, name: '용두동 길목' },
];

/** 길가에 세워 둔 마을버스: [종류, x, z, 방향]. 스쿠터와 자전거, 자동차의 자리는 town-plan.js의 PLAN.rides에 있다. */
export const CAR_SPOTS = [
  [5, -61.2, 60, 0], [5, 120, 26.2, 1.4],
];
