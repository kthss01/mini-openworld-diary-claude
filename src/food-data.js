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

  // ── 신설동 먹자골목 ───────────────────────────
  naengmyeon: { name: '냉면', fill: 44, how: 'spoon', sit: true, hint: '살얼음 동동. 냉면집 앞의 그림판을 찾아보세요.', note: '첫 모금에 이마가 찡했다. 가위로 자를지 말지는 매번 고민이다.' },
  jjukkumi: { name: '주꾸미볶음', fill: 46, how: 'spoon', sit: true, hint: '신설동 골목의 빨갛고 매콤한 명물이에요.', note: '여덟 개의 다리가 모두 매웠다. 콩나물이 없었으면 큰일 날 뻔했다.' },
  gopchang: { name: '곱창구이', fill: 48, how: 'bite', sit: true, hint: '불판에서 지글지글 소리가 나는 집에 있어요.', note: '지글지글이 조용해지면 먹을 때다. 기다리는 동안 침을 세 번 삼켰다.' },
  dakhanmari: { name: '닭한마리', fill: 56, how: 'spoon', sit: true, hint: '양푼 냄비에 통째로 들어앉아 있어요.', note: '이름처럼 정말 한 마리였다. 국물에 칼국수까지 넣고 나니 저녁이 되었다.' },
  gamjatang: { name: '감자탕', fill: 58, how: 'spoon', sit: true, hint: '들깨 냄새가 나는 커다란 뚝배기를 찾아보세요.', note: '감자를 찾다가 뼈를 먼저 만났다. 감자는 맨 밑에서 얌전히 기다리고 있었다.' },
  samgyeop: { name: '삼겹살', fill: 52, how: 'bite', sit: true, hint: '고깃집 앞을 지나면 저절로 걸음이 느려져요.', note: '상추, 고기, 마늘, 쌈장. 한입에 넣으려다 볼이 풍선이 되었다.' },
  galbi: { name: '돼지갈비', fill: 52, how: 'bite', sit: true, hint: '숯불 연기가 피어오르는 집에 있어요.', note: '달콤한 양념이 숯불에 닿아 치익. 뼈에 붙은 마지막 한 점까지 다녀왔다.' },
  jokbal: { name: '족발과 보쌈', fill: 50, how: 'bite', sit: true, hint: '윤기가 반지르르한 접시를 찾아보세요.', note: '새우젓을 콕 찍었다. 반지르르한 것이 거울 같아서 내 얼굴이 비쳤다.' },
  hoe: { name: '모둠회', fill: 38, how: 'bite', sit: true, hint: '수조가 있는 횟집에 있어요.', note: '접시 위에 작은 바다가 놓였다. 초장은 노을 색이었다.' },
  chobap: { name: '초밥', fill: 32, how: 'bite', hint: '밥 위에 이불을 덮은 작은 것들이에요.', note: '다들 이불을 덮고 누워 있다. 깨우지 않으려고 살살 집었다.' },
  budae: { name: '부대찌개', fill: 54, how: 'spoon', sit: true, hint: '소시지와 라면이 함께 끓고 있어요.', note: '햄이 몇 개인지 세다가 라면이 다 익었다. 라면부터 건지는 것이 순서다.' },
  jjajang: { name: '짜장면', fill: 46, how: 'spoon', sit: true, hint: '빨간 간판의 중국집에서 만날 수 있어요.', note: '깨끗하게 먹겠다고 다짐했다. 다 먹고 거울을 보니 수염이 나 있었다.' },
  jjamppong: { name: '짬뽕', fill: 48, how: 'spoon', sit: true, hint: '빨간 국물 위에 홍합이 입을 벌리고 있어요.', note: '홍합이 모두 입을 벌리고 노래하는 것 같았다. 매워서 나도 입을 벌렸다.' },
  pajeon: { name: '파전', fill: 36, how: 'bite', crisp: true, sit: true, hint: '비 오는 날 더 바삭한 소리가 나요.', note: '가장자리가 제일 바삭하다. 빗소리랑 부치는 소리는 정말 닮았다.' },
  sundae: { name: '순대', fill: 34, how: 'bite', hint: '김이 오르는 찜솥에서 썰어 줘요.', note: '소금에 콕, 쌈장에도 콕. 동네마다 찍는 것이 다르다니 재미있다.' },
  pizza: { name: '피자', fill: 40, how: 'bite', hint: '화덕 냄새가 나는 집, 세모난 한 조각.', note: '치즈가 끝없이 늘어났다. 팔을 다 뻗었는데도 이어져 있어서 한 바퀴 돌았다.' },
  burger: { name: '햄버거', fill: 40, how: 'bite', hint: '빵 사이에 이층집이 들어 있어요.', note: '한입에 모든 층을 먹는 것이 목표였다. 토마토가 먼저 도망쳤다.' },
  toast: { name: '길거리 토스트', fill: 30, how: 'bite', crisp: true, hint: '철판 앞에서 설탕을 솔솔 뿌려 줘요.', note: '달걀에 설탕을 뿌린다고? 의심해서 미안했다. 두 번 사과하고 다 먹었다.' },
  coffee: { name: '커피', fill: 9, how: 'sip', hint: '골목마다 커피 향이 나는 작은 가게가 있어요.', note: '어른들은 이걸 마시고 잠에서 깬다고 한다. 나는 향기만으로 벌써 깼다.' },
  kkwabaegi: { name: '꽈배기', fill: 22, how: 'bite', hint: '설탕 옷을 입고 몸을 배배 꼬고 있어요.', note: '부끄러워서 몸을 꼬는 줄 알았다. 원래 그런 성격이라고 한다.' },
  tteok: { name: '시루떡', fill: 28, how: 'bite', hint: '떡방앗간에서 하얀 김이 올라와요.', note: '이사 온 이웃이 나눠 주는 떡이라고 한다. 팥고물만큼 정이 두툼하다.' },
};

/** 값(원). 적지 않은 음식은 배가 차는 만큼으로 정한다. 숲에서 난 것과 나눔 바구니는 값을 받지 않는다. */
const PRICE = { bungeo: 1000, hotteok: 1500, fishcake: 1000, hadeu: 1000, dalgona: 500, samgak: 1200, ramyeon: 1500, hobbang: 1300, candy: 500, coffee: 2500, kkwabaegi: 1000, tteok: 2000, gimbap: 3000, toast: 3000, chicken: 9000, hoe: 9000, sikhye: 1500, ssanghwa: 4000 };
export const priceOf = (id) => PRICE[id] ?? Math.max(1000, Math.round((FOODS[id].fill * 140) / 500) * 500);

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
  // 신설동의 수레와 가게 앞 자리는 새로 지을 때마다 달라질 수 있어서 town.js가 정한다 (props.menus)
  town: [
    { food: ['bibimbap', 'gukbap'], look: 'none', room: 'gukbap', at: [-1.2, 3.4], r: 1.3, label: '오늘의 차림표 보기' },
    { food: ['gimbap', 'mandu'], look: 'none', room: 'bunsik', at: [3, 2.1], r: 1, label: '분식 더 고르기' },
  ],
};
/** 방 안의 원래 물건으로 먹는 음식 (rooms.js의 I.eat). 지도와 맛 수첩이 알 수 있게 적어 둔다: [음식, 방 종류] */
export const SERVED = { forest: [['tea', 'home']], city: [['cocoa', 'cafe'], ['soup', 'apartment']],
  town: [['gukbap', 'gukbap'], ['bokkeumbap', 'gopchang'], ['tteokbokki', 'bunsik'], ['chicken', 'chicken'], ['ssanghwa', 'dabang'], ['hadeu', 'super'], ['dalgona', 'super'], ['hobbang', 'store'], ['samgak', 'store'], ['ramyeon', 'store'], ['gam', 'hanok'], ['sikhye', 'station'],
    ...['bungeo', 'fishcake', 'mandu', 'hotteok', 'kalguksu', 'mandarin', 'apple', 'corn', 'naengmyeon', 'jjukkumi', 'gopchang', 'dakhanmari', 'gamjatang', 'samgyeop', 'galbi', 'jokbal', 'hoe', 'chobap', 'budae', 'jjajang', 'jjamppong', 'pajeon', 'sundae', 'pizza', 'burger', 'toast', 'coffee', 'kkwabaegi', 'tteok'].map((id) => [id, 'street'])] };

export const known = (id) => typeof id === 'string' && Object.hasOwn(FOODS, id);
export const menuOf = (spot) => [spot.food].flat();
/** 가게 이름으로 정하는 차림표. 차림과 값은 놀이를 위해 지어낸 것이고, 실제 가게의 것이 아니다. 위에서부터 처음 맞는 줄을 쓴다. */
const MENUS = [
  [/밀면|냉면/, ['naengmyeon', 'mandu', 'kalguksu']], [/쭈꾸미|주꾸미|낙지|아구|코다리/, ['jjukkumi', 'bokkeumbap', 'pajeon']], [/곱창|막창|익골/, ['gopchang', 'bokkeumbap', 'jjukkumi']],
  [/닭한마리|닭국수|삼계|닭갈비|닭발|닭/, ['dakhanmari', 'bokkeumbap', 'kalguksu']], [/감자탕|해장국|어머니|대성집/, ['gamjatang', 'gukbap', 'bokkeumbap']], [/부대찌개|찌개/, ['budae', 'ramyeon', 'bokkeumbap']],
  [/순대/, ['sundae', 'gukbap', 'tteokbokki']], [/족발|보쌈/, ['jokbal', 'kalguksu', 'pajeon']], [/장어|메기|갈치|생선|매운탕|어죽/, ['gukbap', 'hoe', 'bokkeumbap']], [/갈비|숯불|한우|고기|육전|육회|화로|돼지|돈|삼|양꼬치|염소|뚜껑/, ['galbi', 'samgyeop', 'naengmyeon']], [/홍어|횟집|복집|수산|활어/, ['hoe', 'jjamppong', 'chobap']],
  [/스시|초밥|일식|참치/, ['chobap', 'hoe', 'ramyeon']], [/반점|짬뽕|북경|대성각|중화|짜장|각$/, ['jjajang', 'jjamppong', 'mandu']], [/파전|포차|막걸리|황산벌|통골뱅이|전$/, ['pajeon', 'fishcake', 'tteokbokki']], [/피자/, ['pizza', 'chicken', 'juice']],
  [/햄버거/, ['burger', 'juice', 'icecream']], [/토스트/, ['toast', 'juice', 'coffee']], [/커피|카페|다방|찻집/, ['coffee', 'cake', 'cocoa']], [/아이스크림/, ['icecream', 'juice', 'cake']], [/빵|제과|베이커리|베이글|샌디/, ['creambread', 'saltbread', 'castella']],
  [/꽈배기|도넛/, ['kkwabaegi', 'hotteok', 'coffee']], [/떡방|떡집|방앗간/, ['tteok', 'sikhye', 'hotteok']], [/만두/, ['mandu', 'kalguksu', 'hobbang']], [/김밥|분식|떡볶이|도시락/, ['gimbap', 'tteokbokki', 'fishcake']], [/치킨|통닭|호프/, ['chicken', 'tteokbokki', 'juice']],
  [/국수|칼국/, ['kalguksu', 'mandu', 'pajeon']], [/추어탕|국밥|설렁|곰탕|탕$/, ['gukbap', 'gamjatang', 'mandu']], [/덮밥|비빔/, ['bibimbap', 'bokkeumbap', 'mandu']],
];
const HOME = [['bibimbap', 'gukbap', 'mandu'], ['gukbap', 'jjukkumi', 'pajeon'], ['kalguksu', 'bibimbap', 'gamjatang'], ['galbi', 'budae', 'bibimbap']];
export const menuFor = (name) => MENUS.find(([re]) => re.test(name))?.[1] ?? HOME[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % HOME.length];
/** 그 배경에서 먹을 수 있는 음식들 */
export const foodsIn = (map) => [...new Set([...(SPOTS[map] ?? []).flatMap(menuOf), ...(SERVED[map] ?? []).map((s) => s[0])])].filter(known);
