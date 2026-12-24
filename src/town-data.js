// 신설동 골목의 장소와 관찰 거리. 길과 건물 배치는 town-plan.js에 있다.

export const START = [57.6, 3.07, 21];

export const PLACES = {
  rotary:  { name: '신설동 오거리',   x: -20,  z: -50,  h: 3,   r: 24, zone: 34 },
  station: { name: '신설동역 앞',     x: 24,   z: -30,  h: 3,   r: 20, zone: 26 },
  food:    { name: '모락모락 식당가', x: 58,   z: 42,   h: 3,   r: 24, zone: 34 },
  wedge:   { name: '왕산로 뒷골목',   x: 92,   z: -42,  h: 3,   r: 28, zone: 44 },
  park:    { name: '우산각 쉼터',     x: 27,   z: 66,   h: 3,   r: 24, zone: 30 },
  market:  { name: '풍물시장',        x: 80,   z: 80,   h: 3,   r: 20, zone: 24 },
  stream:  { name: '성북천',          x: 153,  z: 30,   h: 0.5, r: 12, zone: 34 },
  cheong:  { name: '청계천',          x: 20,   z: 144,  h: 0.5, r: 16, zone: 44 },
  south:   { name: '만물 골목',       x: -40,  z: 196,  h: 3,   r: 24, zone: 60 },
  west:    { name: '난계로 안골목',   x: -80,  z: 60,   h: 3,   r: 30, zone: 54 },
  corner:  { name: '종로 끝자락',     x: -190, z: 50,   h: 3,   r: 30, zone: 60 },
  hanok:   { name: '감나무 한옥길',   x: -84,  z: -80,  h: 4,   r: 18, zone: 32 },
  hill:    { name: '동쪽 보는 언덕',  x: -160, z: -128, h: 23.6, r: 12, zone: 50 },
  school:  { name: '은행잎 초등학교', x: 189,  z: -40,  h: 3,   r: 24, zone: 36 },
  north:   { name: '벽돌 빌라 골목',  x: 34,   z: -140, h: 3,   r: 30, zone: 56 },
  apt:     { name: '볕마루 아파트',   x: 176,  z: -168, h: 3,   r: 24, zone: 40 },
  aptS:    { name: '물소리 아파트',   x: 189,  z: 105,  h: 3,   r: 24, zone: 34 },
};

export const SUBJECTS = [
  { id: 'town-rotary', name: '다섯 갈래 오거리', at: [-20, -50], lift: 2.5, radius: 30, shot: 24, tilt: 0.5,
    hint: '길 다섯 개가 한곳에서 만나는 큰길 한가운데예요. 건널목에서 바라보세요.',
    note: '다섯 신호등이 차례를 지킨다. 제 차례가 오면 다들 조금 으쓱한다. 나는 세 번이나 구경했다.' },
  { id: 'town-exit', name: '땅속으로 가는 계단', live: true, lift: 1.2, radius: 7, shot: 6.5, tilt: 0.06, face: 1.7,
    hint: '오거리 둘레에 숫자가 적힌 지붕들이 있어요.',
    note: '계단 아래에서 따뜻한 바람이 올라왔다. 땅속에도 계절이 있다면 아마 늘 늦봄일 것이다.' },
  { id: 'town-pots', name: '김 나는 국밥 솥', live: true, lift: 0.9, radius: 6, shot: 5,
    hint: '식당가에서 구름을 만들고 있는 가게를 찾아보세요.',
    note: '뚜껑이 달그락거리며 말을 했다. 통역하자면 「거의 다 됐어」. 어제도 그 말을 했을 것 같다.' },
  { id: 'town-fishcake', name: '물결 어묵 꼬치', live: true, lift: 1.1, radius: 5, shot: 4,
    hint: '식당가 어귀, 참새들이 단골인 집 앞이에요.',
    note: '어묵은 접혀 있는데 물결 같다. 국물 속에서 파도였던 시절을 떠올리는 중인가 보다.' },
  { id: 'town-bungeo', name: '줄 서는 붕어빵 수레', live: true, lift: 1.3, radius: 6, shot: 5.5,
    hint: '왕산로 버스 정류장 근처에서 달콤한 냄새가 나요.',
    note: '머리부터 먹을지 꼬리부터 먹을지 고민하다가 배부터 먹었다. 붕어빵은 끝까지 웃고 있었다.' },
  { id: 'town-janggi', name: '정자의 장기 한 판', live: true, lift: 0.9, radius: 7, shot: 6.5,
    hint: '우산각 쉼터의 정자에서 딱, 딱 소리가 나요.',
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
    hint: '난계로 안골목, 감나무 슈퍼 근처를 순찰해요.',
    note: '전봇대마다 멈춰서 냄새로 출석을 불렀다. 오늘 결석한 전봇대는 없었다.' },
  { id: 'town-magpie', name: '전깃줄 위의 까치', live: true, lift: 0.3, radius: 9, shot: 4.5,
    hint: '한옥길 전봇대 위를 올려다보세요.',
    note: '까치가 울면 반가운 손님이 온다고 한다. 둘러보니 온 사람이 나뿐이라 조금 쑥스러웠다.' },
  { id: 'town-persimmon', name: '까치밥 남긴 감나무', at: [-91, -93.5], lift: 3, radius: 9, shot: 9, face: 4.5,
    hint: '언덕 아래 기와집 마당에 주황색 등이 달려 있어요.',
    note: '높은 가지의 감은 일부러 남겨 둔 것이라고 한다. 나무에 열린 작은 친절이다.' },
  { id: 'town-jars', name: '햇볕 쬐는 장독대', at: [-76, -94.5], lift: 0.7, radius: 6, shot: 5,
    hint: '감나무가 있는 기와집 뒤뜰에 배불뚝이들이 모여 있어요.',
    note: '큰 독이 작은 독에게 그늘을 내주고 있었다. 뚜껑에 귀를 대니 아주 천천히 익는 소리가 났다.' },
  { id: 'town-pocha', name: '주황 천막의 저녁', live: true, lift: 1.4, radius: 8, shot: 8, when: 'night',
    hint: '밤이 되면 천호대로 쪽 길가에 주황색 불이 켜져요.',
    note: '천막 하나가 골목의 저녁을 다 데우고 있었다. 빈 의자는 다음 사람의 하루를 기다린다.' },
  { id: 'town-lights', name: '언덕에서 본 저녁 불빛', at: [-150, -120], lift: 1.6, radius: 13, shot: 8, face: -2.2, when: 'night',
    hint: '북서쪽 언덕 꼭대기 정자, 밤에 동네를 내려다보세요.',
    note: '창문마다 저녁이 하나씩 들어 있다. 어느 집 국이 끓는지 여기서는 냄새 대신 불빛으로 안다.' },
];

/** 게임 방 건물 */
export const GAMES_AT = { x: 15.5, z: 39.5, yaw: Math.PI };

/** 세워 둔 탈것: [종류, x, z, 방향]. 종류는 car.js의 CAR_KINDS 번호 (4 스쿠터, 5 마을버스) */
export const CAR_SPOTS = [
  [4, 60.5, 13, 2.9], [4, -60.5, 60, 0], [4, 105.5, 66, 0], [4, -88, -73.5, 1.9],
  [5, 0, 128, 1.4], [5, -170, 12, -1.2], [5, 211, -30, 0],
];
