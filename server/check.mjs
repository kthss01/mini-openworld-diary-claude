// 방 서버 시험: 다른 창에서 npm run dev를 켜 두고  node check.mjs
// 배포한 서버 시험: node check.mjs https://….workers.dev https://게임주소
import WebSocket from 'ws';
import assert from 'node:assert/strict';

const [, , BASE = 'http://127.0.0.1:8787', FROM = 'http://localhost:5190'] = process.argv, FAR = BASE.startsWith('https');
const V = 3, head = { origin: FROM, 'content-type': 'application/json' };
const wait = (ms) => new Promise((r) => setTimeout(r, FAR ? ms + 600 : ms));
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (path, body, headers = head) => { const r = await fetch(BASE + path, { headers, ...(body !== undefined && { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }) }); return { status: r.status, d: await r.json().catch(() => null) }; };
const enter = (code, v = V, origin = head.origin) => new Promise((ok) => {
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/rooms/${code}/ws?v=${v}`, { origin }), p = { ws, got: [], id: null, why: null };
  ws.on('message', (m) => { const t = String(m); if (t === 'pong') return void (p.pong = true); const d = JSON.parse(t); if (d[1] === 'you') { p.id = d[2].id; p.you = d[2]; ok(p); } else p.got.push(d); });
  ws.on('close', (c, r) => { p.why = String(r); ok(p); });
  ws.on('error', () => ok(p));
  p.send = (...d) => ws.send(JSON.stringify(d));
  p.of = (kind) => p.got.filter((d) => d[1] === kind);
});
const pass = (t) => console.log('통과', t);

// 방 만들기와 목록
const a = await call('/rooms', { name: '  보리네\n산책\u202e ', map: 'city', v: V }), h = await call('/rooms', { name: '비밀', map: 'forest', hidden: true, v: V });
assert.equal(a.status, 200); assert.match(a.d.code, /^[a-hjkmnp-z2-9]{6}$/);
const code = a.d.code, about = await call(`/rooms/${code}`);
assert.deepEqual(about.d, { code, name: '보리네 산책', map: 'city', n: 0, max: 8 }); pass('방 만들기, 이름 다듬기');
for (const bad of ['{', [], { map: '../x', v: V }, { map: 'city' }, { map: 'city', v: 'x' }, 'x'.repeat(900)]) assert.equal((await call('/rooms', bad)).status, 400);
assert.equal((await call('/rooms?v=3', undefined, { origin: 'https://example.com' })).status, 403);
assert.equal((await call('/rooms?v=3', undefined, {})).status, 403);
assert.equal((await call('/rooms/zzzzzz')).status, 404); pass('잘못된 요청 거절');

// 8명까지
const P = [];
for (let i = 0; i < 8; i++) P.push(await enter(code));
assert.equal(new Set(P.map((p) => p.id)).size, 8); assert.equal(P[7].you.ids.length, 7);
assert.equal((await enter(code)).why, 'room-full'); assert.equal((await enter('zzzzzz')).why, 'no-room');
assert.equal((await enter(code, 2)).why, 'version'); assert.equal((await enter(code, V, 'https://example.com')).id, null);
await wait(200); assert.equal(P[0].of('in').length, 7); pass('8명 들어오기, 9번째는 거절');
const s = await enter(h.d.code), l = (await call('/rooms?v=3')).d.rooms;
assert.deepEqual(l.filter((r) => r.code === code), [{ code, name: '보리네 산책', map: 'city', n: 8 }]); assert.ok(!l.some((r) => r.code === h.d.code));
assert.equal((await call('/rooms?v=4')).d.rooms.length, 0); pass('목록: 인원, 숨긴 방, 다른 버전');

// 전하기
P[0].send('chat', '안녕'); P[1].send('game', { a: 1 }, P[2].id);
P[3].send('nope', 1); P[3].send('emote', 'x'.repeat(50)); P[3].send('state'); P[3].ws.send('{'); P[3].ws.send('["you",{}]'); P[3].send('in', 0); P[3].send('__proto__', 1);
P[4].send('world', { t: '가'.repeat(12_000) }); P[4].send('world', { t: 'x'.repeat(40_500) });
await wait(300);
assert.equal(P.filter((p) => p.of('chat').length === 1).length, 7); assert.equal(P[0].of('chat').length, 0);
assert.deepEqual(P.map((p) => p.of('game').length), [0, 0, 1, 0, 0, 0, 0, 0]); assert.deepEqual(P[2].of('game')[0], [P[1].id, 'game', { a: 1 }]);
assert.equal(P[0].got.filter((d) => d[0] === P[3].id && d[1] !== 'in').length, 0); assert.equal(P[0].of('world').length, 1); assert.equal(s.got.length, 0); pass('전하기, 한 사람에게만, 잘못된 메시지 버리기');
const b0 = performance.now(); let b1 = 0;
P[0].ws.on('message', () => { b1 = performance.now(); });
for (let i = 0; i < 200; i++) P[5].send('emote', 1);
await wait(2500); assert.ok(P[0].of('emote').length <= 180 && P[0].of('emote').length >= 90, String(P[0].of('emote').length)); pass(`도배 막기 (200개 중 ${P[0].of('emote').length}개, 마지막까지 ${Math.round(b1 - b0)}ms)`);
P[0].ws.send('ping'); await wait(100); assert.ok(P[0].pong); pass('핑');

// 8명이 초당 20번씩 5초
const late = [], state = (t) => ['state', [t, -12.34, 3.15, -14.22, 1.23, 4.6, 0, 1, 0, 0]];
P.forEach((p) => { p.got.length = 0; p.ws.on('message', (m) => { const d = JSON.parse(m); if (d[1] === 'state') late.push(performance.now() - d[2][0]); }); });
const each = 100;
for (let i = 0; i < each; i++) { for (const p of P) p.send(...state(performance.now())); await nap(50); }
await wait(300); late.sort((x, y) => x - y);
assert.equal(late.length, each * 8 * 7); pass(`8명이 계속 움직이기: ${late.length}개 모두 도착, 가운데 ${late[late.length >> 1].toFixed(1)}ms, 상위 1% ${late[Math.floor(late.length * 0.99)].toFixed(1)}ms (보내고 돌아오기까지)`);

// 나가기
P[7].ws.close(); await wait(200); assert.equal(P[0].of('out').length, 1); assert.equal(P[0].of('out')[0][0], P[7].id);
const back = await enter(code); assert.ok(back.id); back.ws.terminate(); await wait(300);
for (const p of [...P, s]) p.ws.close();
await wait(300); assert.equal((await call('/rooms?v=3')).d.rooms.some((r) => r.code === code), false);
assert.equal((await call(`/rooms/${code}`)).d.n, 0); pass('나가면 목록에서 빠지고, 잠시 뒤 돌아올 수 있음');
const many = []; for (let i = 0; i < 6; i++) many.push((await call('/rooms', { map: 'city', v: V })).status);
assert.ok(many.includes(429)); pass('방을 너무 많이 만들면 거절');
process.exit(0);
