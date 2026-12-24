// 미로 규칙 자동 확인: node tools/check-maze.mjs [난이도마다 확인할 seed 수] [easy | normal | hard]
import assert from 'node:assert/strict';
import * as R from '../src/games/maze-rules.js';
import { Bot } from '../src/games/maze-bot.js';

const COUNT = Number(process.argv[2]) || 400, RACES = Math.min(COUNT, 40), ONLY = process.argv[3];
const makeBot = (maze, i) => new Bot(maze, i);
const pct = (a, q) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];

for (const level of Object.keys(R.LEVELS)) {
  if (ONLY && ONLY !== level) continue;
  const cfg = R.LEVELS[level], lengths = [], kinds = {}, onPath = [];
  let outside = 0;
  for (let seed = 1; seed <= COUNT; seed++) {
    const s = Math.imul(seed, 2654435761) >>> 0, m = new R.Maze(s, level), at = `${level} seed ${s}`;
    // 모든 칸이 출구와 이어지고, 네 출발점의 거리가 같다
    assert(m.dist.every((d) => d >= 0), `${at}: 갈 수 없는 칸`);
    assert.equal(new Set(m.starts).size, 4);
    for (const st of m.starts) { assert.equal(m.dist[st], m.length, `${at}: 출발점 거리`); assert.equal(m.route(st).at(-1), m.exit); }
    // 열린 길은 양쪽에서 똑같이 열려 있고, 90도 돌려도 모양과 함정이 같다
    for (let i = 0; i < m.n * m.n; i++) for (let d = 0; d < 4; d++) {
      if (m.isOpen(i, d)) assert(m.isOpen(m.step(i, d), (d + 2) & 3));
      assert.equal(m.isOpen(i, d), m.isOpen(m.rot(i), (d + 1) & 3), `${at}: 모양이 다름`);
    }
    for (let i = 0; i < m.n * m.n; i++) if (i !== m.exit) assert.equal((m.zone(i) + 1) % 4, m.zone(m.rot(i)), `${at}: 구역`);
    // 같은 seed면 똑같은 미로
    const again = new R.Maze(s, level);
    assert.deepEqual([again.open, again.traps], [m.open, m.traps]);
    for (const t of m.traps) {
      assert.equal(m.ways(t.cell).length, 2, `${at}: 갈림길의 함정`);
      assert(!m.starts.includes(t.cell) && m.dist[t.cell] > 1);
      if (['gate', 'wind', 'hammer'].includes(t.kind)) assert(m.isOpen(t.cell, t.dir) && m.isOpen(t.cell, (t.dir + 2) & 3), `${at}: 곧은 길이 아님`);
      for (const d of m.ways(t.cell)) { const o = m.trapAt.get(m.step(t.cell, d)); assert(!o || (o.kind === 'ice' && t.kind === 'ice'), `${at}: 붙은 함정`); }
      kinds[t.kind] = (kinds[t.kind] ?? 0) + 1;
    }
    onPath.push(m.route(0).filter((i) => m.trapAt.has(i)).length);
    if (m.length < cfg.path[0] || m.length > cfg.path[1]) outside++;
    lengths.push(m.length);
  }
  console.log(`${cfg.name}: 미로 ${COUNT}개 모두 출구까지 이어짐. 길이 ${pct(lengths, 0)}~${pct(lengths, 1)}칸(가운데 ${pct(lengths, 0.5)}), 범위 밖 ${outside}개, 최단 길의 함정 ${pct(onPath, 0)}~${pct(onPath, 1)}개`);
  console.log(`  함정 수(미로 하나 평균):`, Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, +(v / COUNT).toFixed(1)])));

  // 정답을 아는 조심스러운 달리기로, 함정이 있어도 출구까지 정말 갈 수 있는지 끝까지 달려 본다
  const sure = [], times = [], unfinished = [];
  let hits = 0;
  for (let seed = 1; seed <= RACES; seed++) {
    const m = new R.Maze(Math.imul(seed, 40503) >>> 0, level);
    for (const [wit, care, out] of [[1, 1, sure], [null, null, times]]) {
      const match = new R.Match(m, Array.from({ length: 4 }, () => ({ bot: true })), { judge: true, makeBot });
      if (wit) { match.limit = 1e4; for (const p of match.list) Object.assign(p.bot, { wit, care, speed: 5 }); }
      for (const p of match.list) { const felt = p.bot.felt.bind(p.bot); p.bot.felt = (e) => { if (!wit && ['spike', 'hammer', 'back'].includes(e)) hits++; felt(e); }; }
      let guard = 0;
      while (!match.over) {
        match.tick(1 / 60);
        assert(++guard < 60 * 600, `${level} ${m.seed}: 끝나지 않음`);
        for (const p of match.list) assert(R.clearOf(m, p.r.x, p.r.z, 0.02), `${level} ${m.seed}: 벽 속으로 들어감`);
      }
      const rank = match.rank();
      assert.equal(rank[0].place, 1);
      assert(match.readRank(JSON.parse(JSON.stringify(match.packRank()))), '등수 검사');
      for (const p of match.list) p.done === null ? unfinished.push(1) && assert(!wit) : out.push(p.done);
    }
  }
  console.log(`  정답 길 달리기 ${RACES * 4}번 모두 탈출: ${pct(sure, 0)}~${pct(sure, 1)}초(가운데 ${pct(sure, 0.5)})`);
  console.log(`  컴퓨터: 탈출 ${times.length}/${RACES * 4}, ${pct(times, 0)}~${pct(times, 1)}초(가운데 ${pct(times, 0.5)}), 한 명이 함정에 걸린 수 평균 ${(hits / RACES / 4).toFixed(1)}`);
}

// ── 받은 값 검사 ───────────────────────────
{
  const m = new R.Maze(7, 'normal'), mk = (judge) => new R.Match(m, [{}, {}, { bot: true }, { bot: true }], { judge, makeBot });
  const judge = mk(true), guest = mk(false), start = m.starts[0], s = { x: m.x(start), z: m.z(start) };
  assert(judge.place(0, s));
  const next = m.step(start, m.toward(start));
  assert(!judge.place(0, { x: m.x(next), z: m.z(next) }), '출발 신호 전에는 못 나간다');
  for (let i = 0; i < 60 * 5; i++) { judge.tick(1 / 60); judge.place(0, s); }
  assert(!judge.place(0, { x: 0, z: 0 }), '출구로 순간 이동');
  assert(!judge.place(0, { x: m.x(start) - CELLHALF(), z: s.z }), '벽 속');
  assert(!judge.place(0, { x: 999, z: 0 })); assert(!judge.place(9, s)); assert(!judge.place(2, s), '컴퓨터의 위치는 못 바꾼다');
  assert.equal(judge.list[0].done, null);
  // 벽 너머 옆 칸: 직선으로는 가까워도 길로는 멀다
  for (let i = 0; i < m.n * m.n; i++) for (const d of [0, 1]) { const j = m.step(i, d); if (j >= 0 && !m.isOpen(i, d) && m.walk(i, j, 5) < 0) { const p = judge.list[1]; Object.assign(p.r, { x: m.x(i), z: m.z(i) }); p.budget = 8; p.at = judge.t; assert(!judge.place(1, { x: m.x(j), z: m.z(j) }), '벽 통과'); } }
  // 정상적으로 걸으면 끝까지 받아들이고, 심판이 탈출로 인정한다
  const p = m.route(start); let k = 0, pos = { ...s };
  while (judge.list[0].done === null) {
    const g = { x: m.x(p[k]), z: m.z(p[k]) }, dd = Math.hypot(g.x - pos.x, g.z - pos.z), st = R.RUN / 12;
    if (dd <= st) { pos = g; k = Math.min(k + 1, p.length - 1); } else pos = { x: pos.x + ((g.x - pos.x) / dd) * st, z: pos.z + ((g.z - pos.z) / dd) * st };
    for (let i = 0; i < 5; i++) judge.tick(1 / 60);
    assert(judge.place(0, pos), '정상 걸음을 거절함');
  }
  const good = JSON.parse(JSON.stringify(judge.pack()));
  assert(guest.take(good)); assert.equal(guest.list[0].done, judge.list[0].done);
  assert(JSON.stringify(good).length < 1500);
  const bad = [null, 1, 'x', [], {}, { ...good, t: NaN }, { ...good, t: 1e9 }, { ...good, l: -1 }, { ...good, b: [[0, 0, 0, 0, 0, 0, 1]] }, { ...good, b: [[2, 0, 0, 0, 0, 0]] }, { ...good, b: [[2, 'a', 0, 0, 0, 0, 1]] }, { ...good, b: 'no' }, { ...good, d: [[7, 1]] }, { ...good, d: [['__proto__', 1]] }, { ...good, c: [[99999, 1]] }, { ...good, c: [['length', 1]] }];
  for (const b of bad) assert.equal(guest.take(b), null, JSON.stringify(b));
  const rk = judge.packRank();
  for (const b of [null, [], rk.slice(1), [rk[0], rk[0], rk[2], rk[3]], rk.map((o) => [o[0], 2, ...o.slice(2)]), rk.map((o) => [...o.slice(0, 2), Infinity, 0, 0])]) assert.equal(guest.readRank(b), null);
  // 심판이 나가면 이어받는다: 시각과 컴퓨터의 자리가 그대로이고, 끝까지 간다
  guest.t = good.t; guest.judge = true; guest.leave(0);
  while (!guest.over) guest.tick(1 / 60);
  assert.equal(guest.rank().length, 4);
  // 동점은 같은 등수
  const tie = mk(true); tie.list.forEach((q, i) => { q.done = [10, 12, 10, 15][i]; });
  assert.deepEqual(tie.rank().map((o) => o.place), [1, 1, 3, 4]);
  console.log('받은 값 검사, 이어받기, 동점 통과');
}
function CELLHALF() { return R.CELL / 2; }
