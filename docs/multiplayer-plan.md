# 함께 산책하기: 멀티플레이 검토와 계획

2026년 12월 24일 기준입니다. 요금과 한도는 이날 공식 문서에서 확인했습니다. 코드는 강아지 캐릭터가 합쳐진 `main`(`317ad78`)을 기준으로 봤습니다. 아직 게임 코드는 바꾸지 않았고, 가입하거나 배포한 것도 없습니다.

> **결정(2026년 12월 24일):** 가입이 필요 없는 WebRTC(Trystero)로 진행합니다. 1단계는 `main`의 `5515b15`에 들어 있습니다. 아래의 Cloudflare 추천과 1단계 설계는, 연결이 자주 안 되거나 모르는 사람에게도 열고 싶어질 때를 위한 기록입니다.

## 추천

**Cloudflare Workers와 Durable Objects로 작은 방 서버를 둡니다.** 게임은 지금처럼 GitHub Pages에 두고, 방 서버만 따로 올립니다. 방 링크를 가진 사람끼리 만나고, 서버는 받은 위치를 같은 방 사람들에게 전달합니다.

이유는 네 가지입니다.

1. **무료 한도가 이 게임에 맞습니다.** 위치 공유는 짧은 메시지를 아주 자주 보냅니다. Cloudflare는 서버가 내보내는 메시지에 요금을 매기지 않고, 받는 메시지는 20개를 요청 1건으로 셉니다. 4명이 쉬지 않고 움직여도 하루 약 14시간까지 무료입니다.
2. **한도를 넘어도 요금이 나오지 않습니다.** 무료 플랜은 한도를 넘으면 다음 초기화(한국 시간 오전 9시)까지 오류를 냅니다. 그동안 혼자 하는 산책은 그대로 됩니다.
3. **공개 링크에 필요한 검사를 서버에서 할 수 있습니다.** 인원 제한, 값 검사, 도배 차단을 서버가 맡고, 게임 코드에 넣어야 할 비밀 키도 없습니다.
4. **구조가 단순합니다.** 브라우저 기본 WebSocket만 쓰므로 게임에는 라이브러리도 빌드 과정도 추가되지 않습니다.

가입하거나 서버를 두는 것이 싫다면 차선책은 WebRTC(Trystero)입니다. 대신 일부 네트워크에서는 연결되지 않고, 참가자끼리 IP 주소가 드러날 수 있습니다.

### 미리 확인한 것

저장소 밖 임시 폴더에 52줄짜리 방 서버를 만들어 내 PC에서 돌려 봤습니다.

- Cloudflare에 로그인하지 않은 상태로 실행됐습니다. 1단계 개발은 가입 전에 끝낼 수 있습니다.
- 4명이 초당 10번 목표로 8초 동안 보낸 메시지가 빠짐없이 전달됐습니다(1인당 222개).
- 다섯 번째 참가자, 다른 사이트에서 온 접속, 잘못된 값은 거절됐습니다. 한꺼번에 200개를 보내면 24개만 전달됐습니다.
- 13초 동안 조용히 있다가 보낸 메시지도 전달됐고, 나갔다가 다시 들어올 수 있었습니다.

실제 인터넷에서의 지연, 휴대폰 접속, 게임 화면과의 연결은 아직 확인하지 않았습니다.

## 무엇을 공유해야 하나

| 항목 | 지금 | 함께할 때 |
| --- | --- | --- |
| 위치, 속도 | `state.pos`, `state.vel`. 1/120초 간격으로 계산하고 화면에서 보간 | **보냄.** 각자 자기 캐릭터만 계산하고, 상대는 받은 값으로 그림 |
| 방향 | `state.yaw`. 계속 더해져서 ±π를 넘어감 | **보냄.** `wrapAngle`로 접어서 보내고, 받는 쪽에서 다시 이어 붙임 |
| 동작 | `grounded`, `swim`, `glide`, `sit`, `observing` | **보냄.** 비트 하나씩, 숫자 하나로 묶음 |
| 걸음, 귀, 꼬리 | `Hero.update()`가 속도와 상태로 만들어 냄 | 보내지 않음. 상대 화면의 `Hero`가 같은 방식으로 만듦 |
| 캐릭터 | `hero.id` (`bori`, `pati`, `jogak`, `nubi`) | 들어올 때와 바꿀 때만 보냄 |
| 화관 | 수첩을 다 채우면 `hero.setCrown(true)` | 들어올 때와 바뀔 때만 보냄 |
| 시간대 | `state.hour`, `state.day`. 앉으면 14배로 흐르고 수첩을 열면 멈춤 | 3단계에서 방 시계로 통일 |
| 오리, 새, 반딧불 | 시간 `time`만으로 위치가 정해짐 | 방 시계를 넣으면 메시지 없이 같아짐 |
| 나비 | 거의 같지만, 9마리는 집 위치를 `Math.random`으로 고름 | 이미 있는 고정 난수 `rng(31)`로 바꾸면 같아짐 |
| 양, 게, 달팽이 | `Wanderer`가 `Math.random`과 프레임 간격으로 움직임. 게는 플레이어를 피함 | 4단계에서 시간으로 위치가 정해지게 고침 |
| 섬, 나무, 건물 | 정해진 값으로 생성 | 이미 모두 같음 |
| 수첩, 사진 | `localStorage`에 사진까지 저장 | **보내지 않음.** 각자 자기 것. 함께 관찰했다는 표시만 추가 |

미리 알고 있어야 할 점이 세 가지 있습니다.

- **수첩을 열면 세상이 멈춥니다.** `step()`에서 `state.paused`일 때 캐릭터와 동물 갱신을 건너뜁니다. 함께할 때는 내 조작만 멈추고 친구들은 계속 움직여야 합니다.
- **숨은 탭에서는 화면 갱신이 멈춥니다.** 이때는 위치를 보내지 못하므로 "잠깐 자리 비움" 상태를 따로 알립니다.
- **캐릭터가 가볍지는 않습니다.** 보이는 부품이 보리 65개, 나머지 40~45개이고 모두 그림자를 만듭니다. 보리 한 명이 그리기 호출을 최대 130번쯤 늘리는 셈이라, 멀리 있는 친구는 그림자를 끄거나 숨겨야 합니다.

## 방식 비교

4명이 초당 10번씩 위치를 보내는 상황으로 비교했습니다. 무료로 가능한 시간은 공식 한도로 계산한 값입니다.

| | WebRTC P2P (Trystero, PeerJS) | **Cloudflare Durable Objects** | Supabase Realtime | Firebase Realtime DB | Ably | 직접 운영 (Colyseus 등) |
| --- | --- | --- | --- | --- | --- | --- |
| 비용 | 0원. 중계(TURN)는 별도 | 0원. 유료는 월 $5부터 | 0원. 유료는 월 $25부터 | 0원. 유료는 1GB당 $1 | 0원. 유료는 월 $29부터 | 월 $0~15 정도 |
| 무료로 4명이 노는 시간 | 제한 없음 | **하루 약 14시간** | 한 달 약 3.5시간 | 하루 약 6시간(추정) | 한 달 약 10시간 | 해당 없음 |
| 구현 난이도 | 보통. 연결 실패 처리가 까다로움 | 보통. 서버 약 100~150줄 | 쉬움 | 보통. 보안 규칙 작성 필요 | 보통. 토큰 서버 필요 | 어려움. 서버 관리까지 |
| 지연 | 가장 짧음 | 짧음. 동북아 위치 지정 가능 | 지역 선택에 따름 | 싱가포르가 가장 가까움 | 확인하지 않음 | 도쿄, 싱가포르 선택 가능 |
| 알맞은 인원 | 2~5명 | 방당 2~8명. 그 이상도 가능 | 사실상 2~3명 | 2~4명 | 2~3명 | 수십 명 |
| GitHub Pages와 궁합 | 좋음 | 좋음. 서버만 따로 배포 | 좋음 | 좋음 | 토큰 서버가 따로 필요 | 서버를 따로 배포 |
| 운영 부담 | 거의 없음 | 작음 | 1주일 안 쓰면 멈춤 | 작음 | 작음 | 큼 |
| 노출되는 키 | 없음. TURN을 쓰면 관리 필요 | **없음** | 공개용 키 | 공개용 설정값 | API 키는 넣으면 안 됨 | 없음 |
| 악용 막기 | 어려움. 막아 줄 서버가 없음 | **서버에서 검사** | 규칙으로 일부만 | 규칙으로 일부만 | 권한 설정으로 일부만 | 서버에서 검사 |
| 개인정보 | **참가자끼리 IP가 드러날 수 있음** | 참가자끼리는 안 보임 | 안 보임 | 안 보임 | 안 보임 | 안 보임 |

알맞은 인원, 난이도, 운영 부담은 한도와 구조를 보고 내린 판단입니다. 지연은 직접 재지 않았습니다.

### 방식별로 눈여겨볼 점

**WebRTC P2P**

- 연결을 맺어 줄 신호 서버는 공개된 것을 쓸 수 있습니다. Trystero는 공개 중계망을, PeerJS는 무료 서버를 씁니다.
- Trystero 문서는 실제 연결의 약 10~15%에서 직접 연결이 안 된다고 설명합니다. 회사 방화벽과 이동통신망이 대표적이라, 휴대폰으로 들어오는 친구가 걸릴 수 있습니다. [¹](https://github.com/dmotz/trystero/blob/main/docs/troubleshooting.md)
- 이를 풀려면 TURN 서버가 필요합니다. Cloudflare TURN은 1,000GB까지 무료이지만, 임시 비밀번호를 발급할 서버가 있어야 합니다. 결국 서버를 하나 두게 됩니다. [²](https://developers.cloudflare.com/realtime/turn/faq/) [³](https://developers.cloudflare.com/realtime/turn/generate-credentials/)
- WebRTC는 연결을 위해 공인 IP를 포함한 주소를 상대에게 전달합니다. 공개 링크로 모르는 사람과 만날 수 있는 게임에는 부담입니다. [⁴](https://www.rfc-editor.org/rfc/rfc8828.html)

**Cloudflare Durable Objects (추천)**

- 방 하나가 서버 객체 하나입니다. 기본으로 첫 접속자와 가까운 곳에 만들어지고, 동북아시아(`apac-ne`)를 희망 위치로 줄 수 있습니다. 다만 보장되는 것은 아닙니다. [⁵](https://developers.cloudflare.com/durable-objects/reference/data-location/)
- 아무도 움직이지 않으면 약 10초 뒤 접속을 유지한 채 휴면하고, 그동안 사용 시간이 쌓이지 않습니다. [⁶](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/)
- 서버를 새로 배포하면 접속이 끊깁니다. 게임에서 자동으로 다시 연결해야 합니다. [⁶](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/)
- 같은 용도로 많이 쓰던 PartyKit의 호스팅 서비스는 2026년 10월 23일에 종료한다고 공지됐습니다. 후속인 PartyServer는 Durable Objects 위에서 동작합니다. 필요한 기능이 적으니 라이브러리 없이 직접 쓰는 편이 가볍습니다. [⁷](https://docs.partykit.io/guides/migrate-to-partyserver/) [⁸](https://github.com/cloudflare/partykit)

**Supabase Realtime**

- 보낸 메시지와 받은 메시지를 모두 셉니다. 4명이 초당 10번 보내면 초당 160개로, 무료 한도인 초당 100개를 바로 넘습니다. [⁹](https://supabase.com/docs/guides/realtime/limits) [¹⁰](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages)
- 무료 프로젝트는 1주일 동안 쓰지 않으면 멈춥니다. 가끔 켜는 개인 게임에는 불편합니다. [¹¹](https://supabase.com/pricing)
- 수첩을 계정에 저장하는 기능이 필요해지면 다시 볼 만합니다.

**Firebase Realtime Database**

- 카드 없이 쓸 수 있고, 관리형 서비스 중에서는 가장 현실적인 대안입니다. 무료 한도는 동시 접속 100개, 하루 다운로드 360MB(월 약 10GB)입니다. 월 한도를 넘으면 그달 말까지 멈춥니다. [¹²](https://firebase.google.com/pricing) [¹³](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)
- 도배를 막거나 방 인원을 제한하는 일을 보안 규칙만으로 하기 어렵습니다. 규칙에 막힌 요청도 사용량에 들어갑니다. [¹⁴](https://firebase.google.com/docs/database/usage/billing)
- 데이터베이스 위치는 미국, 벨기에, 싱가포르 중에서 고릅니다. [¹⁵](https://firebase.google.com/docs/database/locations)

**Ably**

- 무료로 월 600만 개, 시간당 25만 개의 메시지를 씁니다. 4명이면 시간당 약 58만 개라 시간당 한도를 먼저 넘습니다. [¹⁶](https://ably.com/docs/platform/pricing/limits) [¹⁷](https://ably.com/docs/platform/pricing/message-counting)
- 공식 문서가 브라우저 코드에 API 키를 넣지 말라고 하므로, 토큰을 발급할 서버가 따로 필요합니다. [¹⁸](https://ably.com/docs/auth)

**직접 운영하는 WebSocket 서버**

- Colyseus는 MIT 라이선스의 Node.js 게임 서버입니다. 자체 클라우드는 월 $15부터이고 무료 플랜이 없습니다. [¹⁹](https://colyseus.io/pricing/)
- Fly.io의 가장 작은 서버는 가장 싼 지역에서 30일에 $2.19입니다. 카드를 등록하면 매달 $5어치 사용량을 주므로 이 정도는 무료로 될 수도 있습니다. 도쿄 지역도 고를 수 있습니다. [²⁰](https://docs.fly.io/about/pricing) [²¹](https://docs.fly.io/reference/regions)
- Render 무료 서버는 15분 동안 조용하면 꺼지고, 다시 켜지는 데 1분쯤 걸립니다. 항상 켜 두려면 월 $7입니다. [²²](https://render.com/docs/free) [²³](https://render.com/pricing)
- 서버가 승패를 판정하거나 한 방에 수십 명이 모일 때 어울립니다. 지금 게임에는 과합니다.

### 무료 한도 계산

가정: 4명이 계속 움직이며 각자 초당 10번 보냄. 서버로 들어오는 메시지는 초당 40개, 한 명당 다른 3명에게 전달되므로 배달까지 세면 초당 160개.

| 서비스 | 확인한 무료 한도 | 계산 |
| --- | --- | --- |
| Cloudflare 요청 | 하루 100,000건. 들어오는 WebSocket 메시지는 20:1, 나가는 메시지는 무료 [²⁴](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 40 × 3,600 ÷ 20 = 시간당 7,200건 → 하루 13.9시간 |
| Cloudflare 실행 시간 | 하루 13,000 GB-s. 방 하나는 128MB로 계산 [²⁴](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 0.125 × 3,600 = 시간당 450 GB-s → 하루 28.9시간 |
| Supabase | 월 200만 개 [²⁵](https://supabase.com/docs/guides/realtime/pricing) | 160 × 3,600 = 시간당 576,000개 → 월 3.5시간 |
| Ably | 월 600만 개 [¹⁶](https://ably.com/docs/platform/pricing/limits) | 시간당 576,000개 → 월 10.4시간 |
| Firebase | 하루 360MB 다운로드 [¹²](https://firebase.google.com/pricing) | 메시지당 약 136바이트로 추정 → 시간당 59MB → 하루 약 6시간 |

- Cloudflare는 두 한도 중 먼저 닿는 쪽이 기준입니다. 시간은 모든 방을 합친 값이라, 4명짜리 방 두 개가 동시에 움직이면 절반이 됩니다.
- 2명이면 하루 약 28시간, 8명이면 약 7시간입니다.
- 가만히 있을 때는 보내지 않게 만들 예정이라 실제로는 더 여유가 있습니다.
- 유료로 바꾸면 월 $5에 요청 100만 건과 400,000 GB-s가 들어 있고, 넘으면 100만 건당 $0.15, 100만 GB-s당 $12.50입니다. 사용량 상한도 걸 수 있습니다. [²⁴](https://developers.cloudflare.com/durable-objects/platform/pricing/)

## 단계별 계획

각 단계가 끝날 때마다 링크로 확인하고 다음으로 넘어갑니다. 방 링크 없이 들어오면 언제나 지금과 똑같은 혼자 산책입니다.

### 1단계: 서로 보이기

**완료 기준:** 방 링크를 공유한 2~4명이 서로의 캐릭터가 걷고, 뛰고, 헤엄치고, 활공하고, 앉는 모습을 부드럽게 본다. 나간 사람은 사라지고, 서버가 꺼져 있어도 혼자 산책할 수 있다.

- "함께 걷기" 버튼을 누르면 방이 만들어지고 링크가 복사됩니다.
- 머리 위에 이름을 띄우고, 지도에도 친구 위치를 표시합니다.
- 이름은 직접 쓰지 않고 정해진 꾸밈말을 붙입니다. 예: "졸린 보리", "바람 부는 팥이". 같은 캐릭터를 골라도 구별됩니다.
- 캐릭터끼리는 부딪히지 않고 지나갑니다. 길을 막는 장난을 피하기 위해서입니다.
- 시간대와 동물은 아직 각자 다릅니다.

가입 없이 내 PC에서 먼저 완성하고, 확인이 끝나면 Cloudflare에 가입해 서버를 올립니다.

### 2단계: 감정 표현

손 흔들기, 폴짝 뛰기, 하트, "이리 와!" 같은 정해진 표현 6~8개를 단축키와 버튼으로 보냅니다. 번호만 오가므로 부적절한 글이 들어올 틈이 없습니다. 친구의 발소리와 점프 소리도 거리에 따라 작게 들려줍니다.

### 3단계: 같은 하늘 보기

방마다 시계를 하나 두고 모두 같은 시간대를 봅니다. 새, 오리, 반딧불도 여기서 같아집니다.

- 서버는 "기준 시각, 그때의 게임 시간, 흐르는 속도"만 기억하고, 각자 현재 시간을 계산합니다.
- 앉으면 시간이 빨라지는 기능은 **모두 앉았을 때만** 적용하는 것을 제안합니다. 한 명 때문에 밤낮이 휙휙 바뀌지 않고, 함께 앉아 밤을 기다리는 재미도 생깁니다.
- 방의 시간은 각자의 저장 기록에 덮어쓰지 않습니다. 혼자 산책으로 돌아오면 자기 시간이 이어집니다.

### 4단계: 함께 관찰하기

- 양, 게, 달팽이의 움직임을 방 시계로 정해지게 바꿔 모두 같은 곳에서 보게 합니다. 정해진 시간 칸마다 번호로 난수를 만들고, 그 칸의 출발점과 도착점 사이를 걷게 하면 동물 위치를 주고받을 필요가 없습니다. 게가 도망가는 움직임만 각자 화면에서 덧붙입니다.
- 같은 대상을 몇 초 안에 함께 관찰하면 수첩에 "졸린 보리와 함께"라고 남깁니다. 친구 캐릭터는 장면에 실제로 있으니 사진에도 그대로 찍힙니다.
- 기록은 각자 브라우저에만 저장합니다. 항목에 `with`를 더하는 정도라 예전 기록도 그대로 열립니다. 사진은 주고받지 않습니다.

### 5단계: 원할 때만

방 인원 늘리기(8명), 모두 모여야 볼 수 있는 특별한 관찰 거리, 친구 따라가기, 방장 기능. 자유 채팅은 신고와 차단까지 함께 만들어야 하므로 권하지 않습니다.

## 1단계 설계

### 접속

```
게임 링크:  https://kthss01.github.io/mini-openworld-diary-claude/#room=<방 코드>
서버 주소:  wss://<서버 이름>.<계정 이름>.workers.dev/v1/room/<방 코드>
```

- 방 코드는 `crypto.getRandomValues`로 만든 영문, 숫자 12자입니다. 추측하기 어렵고, 링크를 아는 사람만 들어옵니다.
- `#` 뒤에 두면 방 코드가 GitHub 서버로 전송되지 않습니다.
- 주소의 `v1`은 메시지 형식 버전입니다. 게임과 서버를 따로 배포하므로, 형식을 바꿀 때 예전 화면을 열어 둔 사람이 깨지지 않게 합니다.

### 메시지

JSON으로 시작합니다. 위치 메시지가 약 90~100바이트라 4명일 때 한 사람이 받는 양은 초당 3KB 정도입니다. 이진 형식으로 줄일 필요는 없습니다.

| 방향 | 메시지 | 언제 |
| --- | --- | --- |
| 게임 → 서버 | `{t:"hi", look:"bori", nick:3, crown:false, key:"…"}` | 접속 직후 한 번 |
| 게임 → 서버 | `{t:"s", ts:123456, p:[x,y,z], v:[x,y,z], y:-2.913, f:1}` | 움직이는 동안 초당 10번 |
| 게임 → 서버 | `{t:"look", look:"pati"}` | 캐릭터를 바꿀 때 |
| 게임 → 서버 | `ping` | 25초마다 |
| 서버 → 게임 | `{t:"welcome", id:2, now:…, peers:[…]}` | 들어왔을 때. 먼저 온 사람 목록 포함 |
| 서버 → 게임 | `{t:"join", id:3, look, nick, crown}` | 누가 들어올 때 |
| 서버 → 게임 | `{t:"s", id:3, ts, p, v, y, f}` | 위치를 그대로 전달 |
| 서버 → 게임 | `{t:"leave", id:3}` | 누가 나갈 때 |
| 서버 → 게임 | `pong` | `ping`에 자동 응답 |

- `ts`는 보낸 쪽의 시계(ms), `p`는 위치, `v`는 속도, `y`는 방향입니다. 위치와 속도는 소수 둘째 자리, 방향은 셋째 자리까지 보냅니다.
- `f`는 동작 상태를 더한 숫자입니다. 땅 1, 수영 2, 활공 4, 앉기 8, 관찰 16, 자리 비움 32.
- `id`는 서버가 정합니다. 보내는 쪽이 적은 `id`는 무시해서 남을 흉내 낼 수 없게 합니다.
- `key`는 탭마다 만드는 임의의 값입니다. 다시 연결했을 때 끊긴 예전 접속을 바로 지우는 데 씁니다. 다른 참가자에게는 보내지 않습니다.
- 착지할 때의 말랑한 효과는 보내지 않습니다. 공중에서 땅으로 바뀐 순간 받는 쪽이 `hero.land()`를 부릅니다.

### 전송 주기

- 움직이는 동안 초당 10번. 상태가 바뀌면(점프, 착지, 앉기) 다음 차례를 기다리지 않고 보내되, 초당 15번을 넘지 않게 합니다.
- 멈추면 마지막 위치를 한 번 보내고 쉽니다. 늦게 들어온 사람을 위해, `join`을 받으면 현재 위치를 다시 보냅니다.
- 이후 인원을 8명으로 늘리면 멀리 있는 친구가 많을 때 주기를 낮추는 방법을 검토합니다.

### 보간

- 받은 위치를 바로 쓰지 않고 **150ms 과거**를 그립니다. 메시지 간격이 100ms라 대개 앞뒤 두 위치가 모두 있습니다.
- 달리기는 초속 8.8m라 메시지 사이에 약 90cm를 움직입니다. 직선으로 이으면 모퉁이에서 꺾여 보이므로 속도까지 쓰는 에르미트 곡선으로 잇습니다.
- 방향은 가장 짧은 쪽으로 돌리고, 한 바퀴를 넘어도 끊기지 않는 값으로 `Hero.update()`에 넣습니다. 갑자기 튀면 캐릭터가 심하게 기울어집니다.
- 메시지가 늦으면 200ms까지만 하던 움직임을 이어 가고 멈춥니다. 6m 넘게 차이 나면 미끄러뜨리지 않고 바로 옮깁니다.
- 사람마다 시계가 다르므로, `받은 시각 − ts`의 최근 최솟값으로 차이를 맞춥니다.

### 들어오고 나가기

| 상황 | 처리 |
| --- | --- |
| 들어옴 | `hi` → `welcome`과 `join`. 첫 위치를 받은 뒤 뿅 하고 나타남 |
| 정원 초과 | 접속 종료 코드 `4001`. "방이 가득 찼어요" 안내 후 혼자 산책 |
| 창을 닫음 | 서버가 접속 종료를 감지해 `leave` 전송 |
| 네트워크가 갑자기 끊김 | 150초 동안 `ping`이 없으면 서버가 정리. 60초마다 확인 |
| 다른 탭으로 감 | `visibilitychange`에서 자리 비움 표시. 접속은 유지하고 앉아서 조는 모습으로 보임 |
| 다시 연결 | 1초, 2초, 4초… 최대 30초 간격으로 재시도. 여러 명이 동시에 몰리지 않게 간격을 조금씩 흩뜨림 |
| 서버 오류, 무료 한도 초과 | 작은 안내만 띄우고 혼자 산책을 이어 감. 게임은 멈추지 않음 |

숨은 탭에서는 브라우저가 타이머를 늦추므로 `ping`이 25초보다 뜸해질 수 있습니다. 그래서 정리 기준을 150초로 넉넉히 잡았습니다.

### 바뀔 파일

| 파일 | 내용 | 크기 |
| --- | --- | --- |
| `src/net.js` (새 파일) | 접속, 메시지 주고받기, 재연결 | 약 120줄 |
| `src/peers.js` (새 파일) | 친구들의 `Hero`, 보간, 이름표, 멀리 있을 때 그림자 끄기 | 약 150줄 |
| `server/worker.js` (새 파일) | 방 서버 | 약 100~150줄 |
| `server/wrangler.jsonc`, `server/package.json` (새 파일) | 서버 설정. npm은 이 폴더에서만 사용 | 작음 |
| `src/main.js` | 내 상태 보내기, 친구 갱신을 `if (go)` 밖에서 호출, 지도에 친구 표시, 방 버튼 | 약 40~60줄 |
| `src/hero.js` | 나간 친구의 도형을 정리하는 `dispose()` | 약 5줄 |
| `src/data.js` | 이름 꾸밈말 목록 | 약 5줄 |
| `index.html`, `css/style.css` | "함께 걷기" 버튼, 이름표, 접속 상태 | 약 40줄 |
| `README.md`, `.gitignore` | 사용법, 서버 배포법, `node_modules` 제외 | 작음 |

이후 단계에서는 `src/critters.js`(3단계 나비와 시계, 4단계 양·게·달팽이), `src/sky.js`를 부르는 쪽의 시간, `src/journal.js`(4단계 `with` 표시)가 바뀝니다.

게임은 지금처럼 `main`에 푸시하면 배포되고, 서버는 `server/`에서 `npx wrangler deploy`로 따로 올립니다. 서버는 자주 바뀌지 않으므로 자동 배포는 나중에 정해도 됩니다.

### 확인 방법

1. 서버 시험: 가짜 참가자 4명으로 정원, 전달, 잘못된 값, 도배, 재접속을 검사합니다.
2. 한 PC에서 창 두 개를 나란히 띄워 움직임을 봅니다. 탭으로 겹치면 뒤쪽 탭의 화면 갱신이 멈춥니다.
3. 100~200ms 지연과 메시지 누락을 일부러 넣어 보간을 확인합니다.
4. 배포 후 PC와 휴대폰(와이파이, 이동통신)으로 실제 지연을 재고, 4명일 때 초당 화면 수가 크게 떨어지지 않는지 봅니다.

## 보안과 개인정보

- **비밀 키가 없습니다.** 게임 코드에는 서버 주소만 들어갑니다. Cloudflare 로그인 정보는 배포하는 PC에만 둡니다.
- **서버가 모든 값을 검사합니다.** 메시지 256바이트 이하, 초당 15개, 섬 범위 안의 숫자, 정해진 캐릭터와 이름 번호만 받습니다.
- **접속 출처를 확인합니다.** 게임 주소에서 온 접속만 받습니다. 브라우저가 아닌 프로그램은 출처를 속일 수 있으므로 완벽한 차단은 아닙니다.
- **작정하고 도배하면 하루 무료 한도를 바닥낼 수 있습니다.** 이때 무료 플랜에서는 요금 대신 함께 걷기가 다음 날까지 멈춥니다. IP별 접속 횟수 제한을 넣어 가능성을 줄입니다.
- **순간 이동 같은 속임수는 막지 않습니다.** 경쟁이 없어 피해가 작습니다. 섬 범위 검사 정도면 충분합니다.
- **글을 입력하는 곳이 없습니다.** 이름과 감정 표현 모두 번호로 오가므로 욕설이나 개인정보가 섞이지 않습니다.
- **저장하는 개인정보가 없습니다.** 우리 서버 코드는 위치, 이름, IP를 저장하지 않습니다. 접속 과정에서 Cloudflare가 IP를 처리하는 점은 README에 한 줄로 알립니다.
- **링크가 곧 열쇠입니다.** 공개된 곳에 올리면 누구나 들어올 수 있습니다. 정원 4명이 1차 방어이고, 새 방을 만들면 옛 링크와 분리됩니다.

## 정해 주실 것

| 질문 | 제안 | 다르게 고르면 |
| --- | --- | --- |
| 방식: Cloudflare에 가입해도 괜찮은가요? | 괜찮다면 추천안대로 | 가입이 싫다면 WebRTC. 일부 친구가 연결되지 않을 수 있음 |
| 한 방에 몇 명인가요? | 4명으로 시작 | 8명이면 무료 시간이 절반(하루 약 7시간)이 되고 그리기 부담 확인 필요 |
| 비용을 쓸 생각이 있나요? | 0원으로 시작. 한도를 넘으면 그날은 멈춤 | 월 $5부터는 멈추지 않지만, 쓰는 만큼 더 나올 수 있어 상한 설정 필요 |
| 채팅이 필요한가요? | 없이 감정 표현만 | 자유 채팅은 욕설 필터, 신고, 차단까지 필요 |
| 이름을 직접 쓰게 할까요? | 정해진 꾸밈말에서 고르기 | 직접 입력은 부적절한 이름 처리가 필요 |
| 모르는 사람과도 만날까요? | 링크를 받은 친구끼리만 | 공개 광장은 운영과 신고 처리가 따라옴 |
| 앉으면 빨라지는 시간은? | 모두 앉았을 때만 빨라짐 | 1단계에는 영향 없음. 3단계 전에 정하면 됨 |

1단계를 시작하는 데는 첫 번째 답만 있으면 됩니다. 나머지는 제안대로 진행하다가 바꿀 수 있습니다.

## 출처

모두 2026년 12월 24일에 확인했습니다.

1. Trystero, NAT Traversal & Troubleshooting: https://github.com/dmotz/trystero/blob/main/docs/troubleshooting.md
2. Cloudflare TURN FAQ(요금): https://developers.cloudflare.com/realtime/turn/faq/
3. Cloudflare TURN 자격 증명 발급: https://developers.cloudflare.com/realtime/turn/generate-credentials/
4. RFC 8828, WebRTC IP Address Handling: https://www.rfc-editor.org/rfc/rfc8828.html
5. Cloudflare Durable Objects 위치: https://developers.cloudflare.com/durable-objects/reference/data-location/
6. Cloudflare Durable Objects 수명 주기: https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/
7. PartyKit 종료 공지와 이전 안내: https://docs.partykit.io/guides/migrate-to-partyserver/
8. PartyServer, PartySocket 저장소: https://github.com/cloudflare/partykit
9. Supabase Realtime 한도: https://supabase.com/docs/guides/realtime/limits
10. Supabase 메시지 계산법: https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages
11. Supabase 요금: https://supabase.com/pricing
12. Firebase 요금: https://firebase.google.com/pricing
13. Firebase 요금제 설명: https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
14. Firebase Realtime Database 사용량 계산: https://firebase.google.com/docs/database/usage/billing
15. Firebase Realtime Database 위치: https://firebase.google.com/docs/database/locations
16. Ably 한도: https://ably.com/docs/platform/pricing/limits
17. Ably 메시지 계산법: https://ably.com/docs/platform/pricing/message-counting
18. Ably 인증: https://ably.com/docs/auth
19. Colyseus 요금: https://colyseus.io/pricing/
20. Fly.io 요금: https://docs.fly.io/about/pricing
21. Fly.io 지역: https://docs.fly.io/reference/regions
22. Render 무료 서버: https://render.com/docs/free
23. Render 요금: https://render.com/pricing
24. Cloudflare Durable Objects 요금: https://developers.cloudflare.com/durable-objects/platform/pricing/
25. Supabase Realtime 요금: https://supabase.com/docs/guides/realtime/pricing

그 밖에 참고한 문서:

- Cloudflare Workers 요금(월 $5 최소 요금): https://developers.cloudflare.com/workers/platform/pricing/
- Cloudflare WebSocket 휴면과 자동 응답: https://developers.cloudflare.com/durable-objects/best-practices/websockets/ , https://developers.cloudflare.com/durable-objects/api/state/
- Ably 요금: https://ably.com/docs/platform/pricing
- PeerJS FAQ: https://peerjs.com/client/faq
- GitHub Pages 한도: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
