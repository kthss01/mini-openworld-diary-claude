// 도시의 장소와 관찰 거리. 길과 건물 배치는 city-plan.js에 있다.

export const START = [31, 3.15, -13];

export const PLACES = {
  plaza:   { name: '반 박자 광장',     x: 31,   z: -30,  h: 3.15, r: 26, zone: 38 },
  park:    { name: '낮잠 공원',        x: 31,   z: 30,   h: 3.2,  r: 26, zone: 36 },
  glass:   { name: '유리창 거리',      x: -75,  z: -64,  h: 3.15, r: 30, zone: 62 },
  shops:   { name: '줄무늬 차양 골목', x: -70,  z: 14,   h: 3.15, r: 30, zone: 52 },
  library: { name: '도서관 앞뜰',      x: 31,   z: -90,  h: 3.15, r: 26, zone: 36 },
  laundry: { name: '이불 빨래 아파트', x: -20,  z: -150, h: 3.15, r: 30, zone: 60 },
  wall:    { name: '담벼락 마을',      x: -160, z: -90,  h: 3.15, r: 30, zone: 54 },
  tram:    { name: '졸린 종점',        x: -160, z: 30,   h: 3.15, r: 26, zone: 36 },
  dino:    { name: '공룡 놀이터',      x: -100, z: 92,   h: 3.15, r: 24, zone: 34 },
  market:  { name: '바구니 시장',      x: 31,   z: 92,   h: 3.15, r: 28, zone: 38 },
  sea:     { name: '소금 산책로',      x: -40,  z: 165,  h: 2,    r: 26, zone: 50 },
  bridge:  { name: '볼록 다리',        x: 104,  z: 0,    h: 3,    r: 14, zone: 26 },
  east:    { name: '강 건너 동네',     x: 184,  z: -60,  h: 3.15, r: 34, zone: 66 },
  garden:  { name: '이름표 텃밭',      x: 166,  z: 30,   h: 3.2,  r: 24, zone: 32 },
  hill:    { name: '창문 보는 언덕',   x: -30,  z: -236, h: 17,   r: 9,  zone: 32 },
};

export const SUBJECTS = [
  { id: 'city-clock', name: '반 박자 느린 시계탑', at: [20, -36], lift: 9, radius: 13, shot: 20,
    hint: '광장 한가운데에서 제일 먼저 보여요.',
    note: '시곗바늘이 자기 마음대로 돈다. 그래도 하루에 두 번은 꼭 맞는다고 한다. 나보다 성실하다.' },
  { id: 'city-whale', name: '물 뿜는 고래 분수', at: [45, -31], lift: 1.6, radius: 10, shot: 9,
    hint: '광장에 바다에서 놀러 온 친구가 있어요.',
    note: '고래가 하늘에 물을 뿜고, 그 물에 도로 젖는다. 표정을 보니 일부러 그러는 게 맞다.' },
  { id: 'city-pigeons', name: '광장 비둘기 회의', live: true, lift: 0.4, radius: 7, shot: 5,
    hint: '광장 바닥을 콕콕 두드리는 소리를 따라가 보세요.',
    note: '모두 고개를 끄덕이고 있었다. 무슨 안건이었는지는 모르지만 만장일치였다.' },
  { id: 'city-booth', name: '받아 주는 전화 부스', at: [60, -11], lift: 1.3, radius: 5, shot: 5,
    hint: '광장 모퉁이에 노란 문이 하나 서 있어요.',
    note: '수화기를 들었더니 바닷소리가 났다. 「잘 지내요」 하고 말해 두었다. 누군가는 들었을 것이다.' },
  { id: 'city-bakery', name: '말랑 빵집 진열창', at: [-37.6, 50.3], lift: 1.3, radius: 5, shot: 5,
    hint: '차양 골목 남쪽, 코가 먼저 찾아낼 거예요.',
    note: '갓 나온 빵이 유리에 김을 서리게 했다. 나도 유리에 김을 서리게 했다. 우리는 조금 닮았다.' },
  { id: 'city-cat', name: '골목 회장 고양이', live: true, lift: 0.35, radius: 5, shot: 3.2,
    hint: '차양 골목 안뜰을 하루에 몇 번씩 순찰해요.',
    note: '내 신발 냄새를 맡더니 지나가도 좋다는 얼굴을 했다. 통행료는 귀 뒤 긁어 주기 세 번.' },
  { id: 'city-tram', name: '졸린 꼬마 전차', at: [-160, 27], lift: 1.6, radius: 9, shot: 11,
    hint: '서쪽 종점에 노란 전차가 쉬고 있어요.',
    note: '오늘 운행은 끝났다고 적혀 있다. 어제도 그렇게 적혀 있었다고 한다. 부러운 직장이다.' },
  { id: 'city-mural', name: '담벼락 그림', at: [-196.6, -90], lift: 1.7, radius: 8, shot: 9,
    hint: '담벼락 마을 서쪽 끝, 벽이 바다가 되었어요.',
    note: '작은 물고기 하나가 반대쪽으로 헤엄친다. 그린 사람에게 묻고 싶다. 저 애는 나인가요.' },
  { id: 'city-dino', name: '미끄럼틀 공룡', at: [-100, 88], lift: 2, radius: 9, shot: 10,
    hint: '남서쪽 놀이터에 목이 긴 초록 친구가 엎드려 있어요.',
    note: '등을 타고 내려가도 화내지 않는다. 아주 오래전부터 그런 성격이었을 것 같다.' },
  { id: 'city-garden', name: '이름표 붙은 텃밭', at: [166, 30], lift: 0.7, radius: 8, shot: 7,
    hint: '강을 건너면 흙냄새가 나는 네모난 땅이 있어요.',
    note: '당근 자리 이름표에 「김당근」이라고 적혀 있었다. 옆자리는 「아직 비밀」. 싹이 두 개 났다.' },
  { id: 'city-bridge', name: '볼록 다리', live: true, lift: 1.6, radius: 9, shot: 12,
    hint: '차는 못 건너고 발만 건널 수 있는 다리예요.',
    note: '가운데에 서면 도시가 양쪽으로 똑같이 멀다. 어느 쪽으로 내려갈지 정하는 데 한참 걸렸다.' },
  { id: 'city-gulls', name: '말뚝 위 갈매기', live: true, lift: 0.5, radius: 8, shot: 5,
    hint: '남쪽 부두 끝에서 바다를 감독하고 있어요.',
    note: '말뚝마다 한 마리씩. 자리를 바꾸는 규칙이 있는 듯한데, 셋 다 모르는 척했다.' },
  { id: 'city-boat', name: '낮잠 자는 통통배', live: true, lift: 1.4, radius: 12, shot: 10, tilt: 0.7,
    hint: '부두 옆에서 파도에 맞춰 끄덕끄덕 졸고 있어요.',
    note: '이름이 「조금 있다가」였다. 언제 떠나느냐고 물을 필요가 없는 배다.' },
  { id: 'city-moths', name: '가로등 무도회', at: [-100, 30], lift: 3.2, radius: 8, shot: 7, when: 'night',
    hint: '밤이 되면 차양 골목 서쪽 안뜰의 가로등 아래가 붐벼요.',
    note: '초대장은 불빛 하나면 충분하다. 음악은 없는데 모두 박자를 안다. 나도 한 바퀴 돌았다.' },
  { id: 'city-windows', name: '창문으로 된 별자리', at: [-30, -236], lift: 1.6, radius: 7, shot: 7, face: Math.PI, when: 'night',
    hint: '도시 북쪽 언덕, 밤에 뒤를 돌아보세요.',
    note: '불 켜진 창을 이어 보니 주전자 모양이 되었다. 창문 하나가 꺼져서 지금은 뚜껑이 없다.' },
];

/** 게임 방 건물 */
export const GAMES_AT = { x: 39.5, z: -17, yaw: -0.6 };

/** 세워 둔 자동차: [종류, x, z, 방향]. 앞의 넷은 시작 자리에서 바로 보이는 광장 주차 칸, 나머지는 길가에 바싹 붙여 세운다. */
export const CAR_SPOTS = [
  [0, 26.2, -18, 0], [1, 23, -18, 0], [2, 19.7, -18, 0], [3, 16.5, -18, 0],
  [2, -5.95, 40, Math.PI], [3, -46, 134.05, Math.PI / 2], [1, -185.95, -100, Math.PI], [0, 140.05, -34, Math.PI], [3, -84, -115.95, Math.PI / 2], [2, -5.95, -160, Math.PI],
];
