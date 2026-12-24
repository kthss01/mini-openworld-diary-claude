// 실제 신설동의 길과 건물 자료(OpenStreetMap)를 게임 좌표로 바꿔 src/town-real.js를 만든다.
// node tools/osm-town.mjs <overpass 결과.json>
// 자료: © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright). 만들어진 town-real.js에도 같은 이용 조건이 따른다.
import fs from 'node:fs';

const K = 0.62, RIM = 286, EDGE = 272; // 실제 1m가 게임의 0.62
const at = (la, lo) => [(lo - 127.0246) * 88250 * K, (-(la - 37.57607) * 111000 - 180) * K];
const els = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).elements, R = ([x, z]) => Math.hypot(x, z), r1 = (v) => Math.round(v * 10) / 10;
const pts = (e) => e.geometry.map((g) => at(g.lat, g.lon));
const dist = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0; return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
const toLine = (p, l) => { let m = 1e9; for (let i = 1; i < l.length; i++) m = Math.min(m, dist(p, l[i - 1], l[i])); return m; };
const len = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
function thin(l, e) { // 더글러스-포이커
  if (l.length < 3) return l;
  let k = 0, m = 0;
  for (let i = 1; i < l.length - 1; i++) { const d = dist(l[i], l[0], l.at(-1)); if (d > m) { m = d; k = i; } }
  return m > e ? [...thin(l.slice(0, k + 1), e).slice(0, -1), ...thin(l.slice(k), e)] : [l[0], l.at(-1)];
}
const dense = (l, step = 3) => l.flatMap((p, i) => { if (!i) return [p]; const a = l[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / step)); return Array.from({ length: n }, (_, j) => [a[0] + ((p[0] - a[0]) * (j + 1)) / n, a[1] + ((p[1] - a[1]) * (j + 1)) / n]); });

// ── 큰길: 양방향으로 나뉜 선의 가운데를 따라 손으로 적었다 (town-plan.js의 LINES와 같은 점) ──
const BIG = JSON.parse(fs.readFileSync(new URL('./town-big.json', import.meta.url), 'utf8'));
const wide = Object.values(BIG).map(([half, ...l]) => ({ half, l }));

// ── 골목 ──
const names = new Set(['종로', '왕산로', '천호대로', '보문로', '난계로', '청계천로', '무학로', '안암로', '지봉로']);
let ways = els.filter((e) => e.geometry && /^(residential|living_street|unclassified|tertiary|pedestrian|steps)$/.test(e.tags?.highway ?? '') && !names.has(e.tags.name)).map((e) => ({ n: e.tags.name ?? '', steps: e.tags.highway === 'steps', l: pts(e) }));
for (let again = true; again;) { // 이름이 같고 끝이 맞닿은 길을 잇는다
  again = false;
  out: for (const a of ways) for (const b of ways) {
    if (a === b || a.n !== b.n || a.steps !== b.steps) continue;
    for (const [p, q] of [[a.l, b.l], [a.l, [...b.l].reverse()], [[...a.l].reverse(), b.l]]) if (Math.hypot(p.at(-1)[0] - q[0][0], p.at(-1)[1] - q[0][1]) < 0.6) { a.l = [...p, ...q.slice(1)]; ways = ways.filter((w) => w !== b); again = true; break out; }
  }
}
ways = ways.flatMap((w) => { const runs = [[]]; for (const p of dense(w.l)) if (R(p) < EDGE) runs.at(-1).push(p); else if (runs.at(-1).length) runs.push([]); return runs.filter((l) => l.length > 3).map((l) => ({ ...w, l })); });
ways.sort((a, b) => len(b.l) - len(a.l));
const alleys = [];
for (const w of ways) {
  // 큰길이나 이미 고른 골목과 거의 겹치는 부분은 잘라 낸다
  const free = w.l.map((p) => wide.every((o) => toLine(p, o.l) > o.half + 1.5) && alleys.every((o) => toLine(p, o.l) > 9));
  let best = [0, 0], from = null;
  free.forEach((v, i) => { if (v && from === null) from = i; if ((!v || i === free.length - 1) && from !== null) { if (i - from > best[1] - best[0]) best = [from, i]; from = null; } });
  const a = Math.max(0, best[0] - 5), b = Math.min(w.l.length, best[1] + 6), l = w.l.slice(a, b);
  if (best[1] - best[0] < 4 || len(l) < 20) continue;
  alleys.push({ ...w, l: thin(l, 0.9) });
}

// ── 건물: 둘레를 감싸는 가장 작은 네모 ──
const inside = ([x, z], q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < ((q[j][0] - q[i][0]) * (z - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
const homes = [];
for (const e of els) {
  if (!e.tags?.building || !e.geometry) continue;
  const q = pts(e);
  let area = 0, best = null;
  q.forEach((p, i) => { const n = q[(i + 1) % q.length]; area += p[0] * n[1] - n[0] * p[1]; });
  area = Math.abs(area / 2);
  for (let i = 1; i < q.length; i++) {
    const a = Math.atan2(q[i][1] - q[i - 1][1], q[i][0] - q[i - 1][0]), c = Math.cos(a), s = Math.sin(a), u = q.map((p) => p[0] * c + p[1] * s), v = q.map((p) => -p[0] * s + p[1] * c), w = Math.max(...u) - Math.min(...u), d = Math.max(...v) - Math.min(...v);
    if (!best || w * d < best.w * best.d) { const cu = (Math.max(...u) + Math.min(...u)) / 2, cv = (Math.max(...v) + Math.min(...v)) / 2; best = { w, d, a, x: cu * c - cv * s, z: cu * s + cv * c }; }
  }
  if (area < 10 || R([best.x, best.z]) > RIM - 6) continue;
  const lv = Number(e.tags['building:levels']) || Math.round(Number.parseFloat(e.tags.height ?? 0) / 3.4) || 0, shape = Math.sqrt(Math.min(1, area / (best.w * best.d)));
  homes.push({ q, b: [r1(best.x), r1(best.z), r1(best.w * shape), r1(best.d * shape), Math.round(-best.a * 1000) / 1000, lv, /apart|resid|house/.test(e.tags.building) ? 1 : 0, e.tags.name ?? ''], area });
}
homes.sort((a, b) => b.area - a.area);

// ── 가게: 이름난 상표는 업종으로만 적고, 놀이에 맞지 않는 곳은 뺀다 ──
const PLAIN = [[/GS25|LG25|^CU$|세븐일레븐|이마트24/, '편의점'], [/스타벅스|이디야|Ediya|투썸/, '커피'], [/파리바게뜨/, '빵집'], [/은행|금고/, '은행'], [/Olive|Innisfree/, '화장품'], [/맥도날드|버거킹|롯데리아|맘스터치/, '햄버거'], [/메가커피|컴포즈|빽다방|프롬하츠/, '커피'], [/푸라닭|교촌|BBQ|BHC/, '치킨'], [/명륜진사/, '숯불갈비'], [/한신/, '포차'], [/한솥/, '도시락'], [/미친피자/, '피자'], [/다이소/, '생활용품'], [/Tworld/, '휴대폰'], [/Baskin/, '아이스크림'], [/홈플러스|E-Mart/, '마트'], [/Isaac/, '토스트'], [/피자마루/, '피자'], [/Hyundai/, '자동차'], [/블루클럽/, '이발소'], [/Alpha/, '문구'], [/우체국|우편/, '우체국'], [/치안|경찰|파출소/, '치안센터'], [/주유소/, '주유소'], [/치킨/, '치킨']];
const SKIP = /motel|hotel|hostel|guest|bar|pub|bookmaker|worship|parking|toilet|bench|recycl|atm|bicycle_par|vending|shelter|studio|drinking|hospital|townhall|bus_station|taxi|charging|post_box|telephone|waste|smoking|social|platform|car_rental|cinema|motorcycle_par|loading/;
const shops = [];
for (const e of els) {
  const kind = e.tags?.shop ?? e.tags?.amenity, g = e.lat ? [e.lat, e.lon] : e.bounds && [(e.bounds.minlat + e.bounds.maxlat) / 2, (e.bounds.minlon + e.bounds.maxlon) / 2];
  if (!kind || SKIP.test(kind) || !e.tags.name || !g || /school|university|college/.test(kind)) continue;
  const p = at(...g), raw = e.tags.name.replace(/\s+/g, ' ').replace(/24시간|5000원|7000원|삼겹살$/g, '').trim();
  if (R(p) > EDGE || !/[가-힣]/.test(raw) && !PLAIN.some(([re]) => re.test(raw))) continue;
  const name = PLAIN.find(([re]) => re.test(raw))?.[1] ?? raw.replace(/^.*(북경)\(.*$/, '$1');
  if (name.length > 13 || shops.some((o) => o[2] === name && Math.hypot(o[0] - p[0], o[1] - p[1]) < 12)) continue;
  shops.push([r1(p[0]), r1(p[1]), name, /restaurant|fast_food|cafe|ice_cream|bakery|confection|butcher/.test(kind) || /식당|국수|냉면/.test(name) ? 1 : 0]);
}
const exits = els.filter((e) => e.tags?.railway === 'subway_entrance' && e.lat && R(at(e.lat, e.lon)) < 200 && Number(e.tags.ref)).map((e) => [Number(e.tags.ref), ...at(e.lat, e.lon).map(r1)]).sort((a, b) => a[0] - b[0]);
const row = (l) => l.map((o) => `  ${JSON.stringify(o)},`).join('\n');
fs.writeFileSync(new URL('../src/town-real.js', import.meta.url), `// 자동으로 만든 파일. 고치지 말고 tools/osm-town.mjs를 다시 돌린다.
// 자료: © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)

/** 골목: [이름, 계단이면 1, 지나는 점들] */
export const ALLEYS = [
${row(alleys.map((w) => [w.n, w.steps ? 1 : 0, w.l.map((p) => p.map(r1))]))}
];
/** 건물: [x, z, 너비, 깊이, 방향, 층수(모르면 0), 사는 집이면 1, 이름] */
export const HOMES = [
${row(homes.map((o) => o.b))}
];
/** 가게: [x, z, 간판 글, 먹는 집이면 1] */
export const SHOPS = [
${row(shops)}
];
/** 신설동역 출구: [번호, x, z] */
export const EXITS = ${JSON.stringify(exits)};
`);
console.log('골목', alleys.length, '건물', homes.length, '가게', shops.length, '출구', exits.map((e) => e[0]).join());
