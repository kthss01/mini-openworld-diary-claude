// 음식과 음식이 놓인 자리. 새 음식은 FOODS에(모형은 food-models.js), 새 자리는 SPOTS에 한 줄 더하면 된다.

/**
 * fill: 배가 차는 정도(가득이 100), how: 먹는 몸짓 'bite'(베어 물기) | 'sip'(마시기) | 'spoon'(떠먹기)
 * sit: 그 자리에서만 먹는다(가방에 넣을 수 없다), hint: 아직 못 먹어 봤을 때, note: 먹어 본 뒤에 보이는 글
 */
export const FOODS = {
  // ── 숲 섬 ───────────────────────────
  berry: { name: '산딸기', fill: 14, how: 'bite', hint: '섬 곳곳의 덤불에 빨갛게 매달려 있어요.', note: '새콤해서 눈이 저절로 감겼다. 눈을 뜨니 손끝이 온통 분홍색이다.' },
  apple: { name: '사과', fill: 22, how: 'bite', crisp: true, hint: '집 앞마당 나무와 시장 과일 가게에 있어요.', note: '와삭. 소리가 커서 옆에 있던 새가 이쪽을 봤다. 한 입 나눠 줄 걸 그랬다.' },
  carrot: { name: '당근', fill: 18, how: 'bite', crisp: true, hint: '언덕 위의 집 텃밭에서 쑥 뽑아 보세요.', note: '흙을 툭툭 털고 옷에 쓱 닦았다. 이렇게 먹어야 제일 달다.' },
  tea: { name: '쑥차', fill: 9, how: 'sip', sit: true, hint: '언덕 위의 집 식탁에서 주전자가 김을 내고 있어요.', note: '쓴맛이 먼저 오고, 한참 뒤에 봄 냄새가 온다. 기다리는 법을 아는 차다.' },
  stew: { name: '버섯 수프', fill: 46, how: 'spoon', sit: true, hint: '언덕 위의 집 난로 옆 냄비에서 끓고 있어요.', note: '버섯이 세 가지 들어갔다. 네 번째는 숟가락으로 건지다 놓쳤다.' },
  bread: { name: '통밀빵', fill: 34, how: 'bite', hint: '풍차 안, 밀가루 냄새가 나는 곳에 있어요.', note: '겉은 바삭하고 속은 아직 따뜻하다. 오늘 아침 바람으로 빻은 밀이라고 한다.' },
  potato: { name: '군고구마', fill: 36, how: 'bite', hint: '모닥불 쉼터의 숯불 속에 묻혀 있어요.', note: '앗 뜨거, 앗 뜨거 하면서 다 먹었다. 뜨겁다고 멈춘 적은 한 번도 없다.' },
  milk: { name: '목장 우유', fill: 20, how: 'sip', hint: '느릿느릿 목장의 우유 통에서 받을 수 있어요.', note: '다 마시고 나니 하얀 수염이 생겼다. 양이 조금 부러워하는 눈치였다.' },
  honey: { name: '벌집 꿀', fill: 16, how: 'bite', hint: '꽃밭 가장자리의 벌통에 있어요.', note: '꽃밭 하나를 통째로 삼킨 맛. 벌들에게 꾸벅 인사하고 나왔다.' },
  biscuit: { name: '등대 비스킷', fill: 20, how: 'bite', crisp: true, hint: '끝자락 등대 아래층 나무통 위에 있어요.', note: '배에 싣는 비스킷이라 아주 단단하다. 폭풍이 와도 이 과자는 무사할 것이다.' },
  coconut: { name: '코코넛', fill: 18, how: 'sip', hint: '남쪽 모래톱에 데굴데굴 굴러다녀요.', note: '귀에 대고 흔들면 작은 바다 소리가 난다. 마셔 보니 바다보다 훨씬 달다.' },

  // ── 바닷가 도시 ───────────────────────────
  cocoa: { name: '코코아', fill: 22, how: 'sip', sit: true, hint: '카페 계산대에서 주문할 수 있어요.', note: '마시멜로를 먼저 먹을지 나중에 먹을지 고민하는 사이에 다 녹았다. 그것도 좋았다.' },
  cake: { name: '딸기 케이크', fill: 28, how: 'bite', hint: '카페 진열장에서 반짝이고 있어요.', note: '딸기는 마지막에 먹는 편이다. 오늘은 참지 못했다.' },
  castella: { name: '카스텔라', fill: 28, how: 'bite', hint: '빵집과 찻집에서 폭신한 네모를 찾아보세요.', note: '손가락으로 누르면 천천히 돌아온다. 베개로 써도 될지 잠깐 생각했다.' },
  saltbread: { name: '소금빵', fill: 32, how: 'bite', hint: '말랑 빵집 진열대에 있어요.', note: '버터가 녹아 바닥이 바삭바삭하다. 소금 알갱이를 찾는 재미로 끝까지 먹었다.' },
  creambread: { name: '크림빵', fill: 30, how: 'bite', hint: '말랑 빵집 진열대에 있어요.', note: '크림이 반대쪽으로 삐져나왔다. 빵이 먼저 나를 놀린 것이다.' },
  candy: { name: '막대 사탕', fill: 8, how: 'bite', crisp: true, hint: '도토리 잡화점에서 파는 알록달록한 것.', note: '빙글빙글 무늬를 따라가다 보니 처음으로 돌아왔다. 볼 한쪽이 볼록하다.' },
  juice: { name: '오렌지 주스', fill: 13, how: 'sip', hint: '도토리 잡화점 음료 칸에 있어요.', note: '빨대로 마지막 한 방울까지. 후루룩 소리는 예의 바르게 한 번만.' },
  soup: { name: '별당근 수프', fill: 44, how: 'spoon', sit: true, hint: '포근 아파트 부엌에서 보글보글 끓어요.', note: '별 모양 당근이 네 개 나왔다. 소원을 네 개나 빌어야 해서 바빴다.' },
  icecream: { name: '아이스크림', fill: 16, how: 'bite', hint: '광장과 바닷가의 줄무늬 수레를 찾아보세요.', note: '녹기 전에 먹느라 말을 한마디도 못 했다. 원래 이렇게 조용한 음식이다.' },
  mandarin: { name: '귤', fill: 14, how: 'bite', hint: '바구니 시장 과일 가게에 쌓여 있어요.', note: '껍질을 한 번에 벗겼더니 별 모양이 되었다. 버리기 아까워 주머니에 넣었다.' },
  corn: { name: '구운 옥수수', fill: 30, how: 'bite', hint: '바구니 시장에서 고소한 냄새가 나는 쪽.', note: '왼쪽부터 한 줄씩 먹었다. 타자기처럼 끝까지 가면 땡 소리가 날 것 같다.' },
  tomato: { name: '토마토', fill: 14, how: 'bite', hint: '이름표 텃밭의 나눔 바구니에 있어요.', note: '‘마음껏 가져가세요’라고 적혀 있었다. 마음은 많았지만 하나만 골랐다.' },
  fishcake: { name: '어묵 꼬치', fill: 24, how: 'bite', hint: '부두 앞 수레에서 김이 모락모락 나요.', note: '바닷바람을 맞으며 먹으니 더 뜨끈하다. 갈매기가 세 걸음까지 다가왔다.' },

  // ── 한식과 길거리 간식 ───────────────────────────
  bungeo: { name: '붕어빵', fill: 22, how: 'bite', hint: '길가 수레에서 달콤한 냄새가 나는 물고기.', note: '머리부터 먹을지 꼬리부터 먹을지로 한참 서 있었다. 결국 배부터 먹었다.' },
  hotteok: { name: '호떡', fill: 24, how: 'bite', hint: '납작하고 동그란, 속이 뜨거운 간식이에요.', note: '꿀이 주르륵 흘러서 손목까지 달아졌다. 아무도 안 볼 때 핥았다.' },
  gimbap: { name: '김밥', fill: 34, how: 'bite', hint: '까만 옷을 입고 단무지를 품고 있어요.', note: '끝 조각이 제일 맛있다. 속이 삐죽삐죽 나와 있어서 더 그렇다.' },
  tteokbokki: { name: '떡볶이', fill: 36, how: 'spoon', sit: true, hint: '분식집의 빨갛고 쫄깃한 것.', note: '맵다. 물을 마셨다. 또 먹었다. 맵다. 이 순서를 여섯 번 했다.' },
  mandu: { name: '만두', fill: 28, how: 'bite', hint: '찜통 뚜껑을 열면 줄지어 앉아 있어요.', note: '주름을 세어 보니 열두 개. 만든 사람의 손이 열두 번 다녀간 셈이다.' },
  gukbap: { name: '국밥', fill: 56, how: 'spoon', sit: true, hint: '뚝배기에서 보글보글 소리가 나요.', note: '밥을 말고 나니 말이 없어졌다. 그릇 바닥이 보일 때쯤 이마에 땀이 맺혔다.' },
  bibimbap: { name: '비빔밥', fill: 50, how: 'spoon', sit: true, hint: '여러 색을 한 그릇에 담아 쓱쓱 비벼요.', note: '비비기 전이 제일 예쁘고, 비빈 다음이 제일 맛있다. 사진은 못 찍었다.' },
  kalguksu: { name: '칼국수', fill: 48, how: 'spoon', sit: true, hint: '국숫집 큰 솥에서 면이 춤추고 있어요.', note: '면이 한 가닥도 똑같지 않다. 손으로 썰었다는 뜻이라 더 든든하다.' },
  sikhye: { name: '식혜', fill: 14, how: 'sip', hint: '밥알이 동동 떠 있는 달고 시원한 음료.', note: '떠 있는 밥알을 다 건져 먹고 나서야 마시기 시작했다. 순서가 중요하다.' },

  // ── 신설동 골목 ───────────────────────────
  chicken: { name: '반반 치킨', fill: 52, how: 'bite', crisp: true, sit: true, hint: '바사삭 소리가 나는 치킨집 계산대에서.', note: '양념과 후라이드가 사이좋게 반씩. 어느 쪽이 먼저 없어졌는지는 비밀이다.' },
  bokkeumbap: { name: '볶음밥', fill: 40, how: 'spoon', sit: true, hint: '곱창집 불판 위에서 마지막에 볶아 줘요.', note: '바닥에 살짝 눌은 부분이 제일 인기다. 숟가락 두 개가 거기서 만났다.' },
  ssanghwa: { name: '쌍화차', fill: 16, how: 'sip', sit: true, hint: '골목 위 다방에서 노른자 달이 뜬 찻잔을 찾아보세요.', note: '노른자를 톡 건드렸더니 달이 졌다. 쓴맛 뒤에 대추가 웃고 있었다.' },
  hadeu: { name: '수박 모양 하드', fill: 12, how: 'bite', crisp: true, hint: '동네 슈퍼 앞 냉동고를 드르륵 열어 보세요.', note: '초콜릿 씨를 세며 먹었다. 열한 개. 다음 것도 열한 개일지 궁금하다.' },
  dalgona: { name: '달고나', fill: 8, how: 'bite', crisp: true, hint: '동네 슈퍼 한쪽에서 설탕 녹는 냄새가 나요.', note: '별 모양을 살리려고 숨을 참았다. 마지막 모서리에서 숨을 쉬고 말았다.' },
  hobbang: { name: '호빵', fill: 26, how: 'bite', hint: '편의점 계산대 옆 빙글빙글 도는 찜통에 있어요.', note: '반으로 가르면 김이 먼저 인사한다. 팥이 너무 뜨거워서 한참 호호 불었다.' },
  samgak: { name: '삼각김밥', fill: 24, how: 'bite', hint: '편의점 냉장고에 세모난 것들이 줄 서 있어요.', note: '1번, 2번, 3번 순서대로 뜯었다. 그래도 김 한 조각은 봉지에 남았다.' },
  ramyeon: { name: '컵라면', fill: 38, how: 'spoon', sit: true, hint: '편의점 창가에서 물을 붓고 조금만 기다리면 돼요.', note: '삼 분은 길고, 먹는 시간은 짧다. 국물까지 마시고 나서야 시계를 봤다.' },
  gam: { name: '단감', fill: 15, how: 'bite', crisp: true, hint: '감나무집 대청마루에 깎아 둔 접시가 있어요.', note: '사각사각. 마당의 까치 몫으로 하나는 남겨 두었다.' },
};

const BACK = Math.PI; // 뒤로 돌아선 방향
/**
 * 배경마다 음식이 있는 자리.
 *  바깥: { food, look, at: [x, z], yaw }
 *  건물 안: { food, look, room, at: [x, z], yaw }  room은 문의 id(그 건물만) 또는 방 종류(같은 방 모두), at은 방 좌표(문이 -z, 가운데가 0, 0)
 *  food: 음식 id 하나, 또는 여럿이면 고르는 창이 열린다
 *  look: 놓인 모습. bush tree pile coals can hive basket table cart pot plate stall none (food-models.js의 LOOKS_AT)
 * 없어도 되는 것
 *  verb: 안내 글의 동사('따기'), label: 안내 글 전체, name: 고르는 창의 제목, r: 다가가야 하는 거리, h: 놓이는 높이, y: 방의 위층 바닥 높이
 *  color: 수레나 식탁보의 색, grow: 따면 없어졌다가 게임 속 몇 시간 뒤에 다시 열리는지, loose: 나무나 바위와 겹치면 근처 빈자리로 옮기기
 */
export const SPOTS = {
  forest: [
    ...[[11, -10], [-14, -9], [55, 80], [26, -96], [-84, 28]].map((at) => ({ food: 'apple', look: 'tree', at, verb: '따기', grow: 8, loose: true })),
    ...[[-24, 44], [28, 34], [-48, 14], [44, -48], [-38, -74], [-112, -78], [-158, 4], [128, 80], [112, -108], [-54, 150]].map((at) => ({ food: 'berry', look: 'bush', at, verb: '따기', grow: 6, loose: true })),
    { food: 'carrot', look: 'none', at: [-10.6, 5.2], r: 2.5, verb: '뽑기' },
    { food: 'potato', look: 'coals', at: [154.6, 54.6], verb: '꺼내기' },
    { food: 'milk', look: 'can', at: [60, 104], verb: '받기', loose: true },
    { food: 'honey', look: 'hive', at: [-92, 104], verb: '얻기', loose: true },
    { food: 'coconut', look: 'pile', at: [-14, 226], verb: '줍기', loose: true },
    { food: 'stew', look: 'pot', room: 'home', at: [-1.95, 4.1], label: '버섯 수프 한 그릇 먹기' },
    { food: 'bread', look: 'table', room: 'windmill', at: [-2.2, -4.7], yaw: 0.42, verb: '집기' },
    { food: 'biscuit', look: 'plate', room: 'lighthouse', at: [1.9, 4.6], h: 1.1, verb: '집기' },
  ],
  city: [
    { food: 'icecream', look: 'cart', at: [24, -21.5], yaw: 0.5, color: '#e08aa0', verb: '받기' },
    { food: 'icecream', look: 'cart', at: [-49, 139.6], yaw: BACK, color: '#5b9aa0', verb: '받기' },
    { food: 'fishcake', look: 'cart', at: [-31, 139.6], yaw: BACK, color: '#e0705d', verb: '받기' },
    { food: 'bungeo', look: 'cart', at: [-146, 20.6], yaw: 0, color: '#d99a45', verb: '받기' },
    { food: 'apple', look: 'stall', at: [6, 79], verb: '고르기' },
    { food: 'mandarin', look: 'stall', at: [22.5, 79], verb: '고르기' },
    { food: 'corn', look: 'stall', at: [22.5, 93], yaw: BACK, verb: '고르기' },
    { food: 'tomato', look: 'stall', at: [39, 93], yaw: BACK, verb: '고르기' },
    { food: 'tomato', look: 'basket', at: [166, 20.4], verb: '고르기' },
    { food: 'apple', look: 'tree', at: [24, -101], verb: '따기', grow: 8, loose: true },
    { food: ['cake', 'castella'], look: 'none', room: 'city-cafe', at: [0.7, 2.6], r: 1.3, label: '진열장 구경하기' },
    { food: ['tea', 'cake', 'castella'], look: 'none', room: 'city-teahouse', at: [0.7, 2.6], r: 1.3, label: '차림표 보기' },
    { food: ['saltbread', 'creambread', 'castella'], look: 'table', room: 'city-bakery-shop', at: [-3.1, 1.3], yaw: BACK / 2, label: '빵 고르기' },
    { food: ['candy', 'juice'], look: 'table', room: 'city-shop', at: [-3.1, 1.3], yaw: BACK / 2, color: '#7cc2ac', label: '간식 고르기' },
  ],
  town: [
    { food: 'bungeo', look: 'none', at: [57.9, -85.7], r: 2.4, verb: '받기' },
    { food: ['fishcake', 'gimbap', 'mandu'], look: 'none', at: [67.7, -5.2], r: 2.8, label: '포장마차 차림표 보기', name: '한 그릇만 더' },
    { food: ['tteokbokki', 'hotteok', 'kalguksu'], look: 'none', at: [-27.9, 68.4], r: 2.8, label: '포장마차 차림표 보기', name: '달 뜨면 여는 집' },
    { food: 'fishcake', look: 'none', at: [53.9, 42.7], r: 2.2, verb: '받기' },
    { food: ['mandarin', 'apple', 'corn'], look: 'stall', at: [73.8, 99.8], yaw: Math.PI, label: '과일 고르기', name: '시장 과일 가게' },
    { food: ['bibimbap', 'gukbap'], look: 'none', room: 'gukbap', at: [-1.2, 3.4], r: 1.3, label: '오늘의 차림표 보기' },
    { food: ['gimbap', 'mandu'], look: 'none', room: 'bunsik', at: [3, 2.1], r: 1, label: '분식 더 고르기' },
  ],
};
/** 방 안의 원래 물건으로 먹는 음식 (rooms.js의 I.eat). 지도와 맛 수첩이 알 수 있게 적어 둔다: [음식, 방 종류] */
export const SERVED = { forest: [['tea', 'home']], city: [['cocoa', 'cafe'], ['soup', 'apartment']],
  town: [['gukbap', 'gukbap'], ['bokkeumbap', 'gopchang'], ['tteokbokki', 'bunsik'], ['chicken', 'chicken'], ['ssanghwa', 'dabang'], ['hadeu', 'super'], ['dalgona', 'super'], ['hobbang', 'store'], ['samgak', 'store'], ['ramyeon', 'store'], ['gam', 'hanok'], ['sikhye', 'station']] };

export const known = (id) => typeof id === 'string' && Object.hasOwn(FOODS, id);
export const menuOf = (spot) => [spot.food].flat();
/** 그 배경에서 먹을 수 있는 음식들 */
export const foodsIn = (map) => [...new Set([...(SPOTS[map] ?? []).flatMap(menuOf), ...(SERVED[map] ?? []).map((s) => s[0])])].filter(known);
