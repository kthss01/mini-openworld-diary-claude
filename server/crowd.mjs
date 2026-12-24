// 시험용 친구들: node crowd.mjs 방코드 [몇 명] [몇 초]  (npm run dev를 켜 둔 상태에서)
import WebSocket from 'ws';
const [, , code, many = '6', secs = '60'] = process.argv, LOOKS = ['pati', 'jogak', 'nubi', 'chapssal', 'hodu', 'seori', 'huchu'];
const [cx, cy, cz] = (process.env.AT ?? '26,3.15,-14').split(',').map(Number);
for (let i = 0; i < Number(many); i++) {
  const ws = new WebSocket(`ws://127.0.0.1:8787/rooms/${code.toLowerCase()}/ws?v=3`, { origin: 'http://localhost:5190' });
  const hello = ['hello', { v: 3, look: LOOKS[i % LOOKS.length], crown: i === 2, ready: false, n: 2 ** 30 + i }], send = (d) => ws.readyState === 1 && ws.send(JSON.stringify(d));
  ws.on('message', (m) => { const d = JSON.parse(m); if (d[1] === 'you') { send(hello); if (!i) setTimeout(() => send(['chat', '안녕하세요!']), 3000); if (i === 1) setTimeout(() => send(['emote', 0]), 3500); } if (d[1] === 'in') send([...hello, d[0]]); });
  ws.on('close', (c, r) => console.log(i, '나감', c, String(r)));
  setInterval(() => { const t = performance.now(), a = t / 2600 + (i * 6.283) / Number(many), x = cx + Math.cos(a) * 4, z = cz + Math.sin(a) * 4; send(['state', [Math.round(t), +x.toFixed(2), cy, +z.toFixed(2), +Math.atan2(-Math.sin(a), Math.cos(a)).toFixed(2), 1.5, 0, 1, 0, 0]]); }, 100);
}
setTimeout(() => process.exit(0), Number(secs) * 1000);
