import { CELL } from './maze-rules.js';
import { ZONES, EXIT_NAME } from './maze-view.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const record = (s) => (s >= 60 ? `${Math.floor(s / 60)}분 ${(s % 60).toFixed(1)}초` : `${s.toFixed(1)}초`);

let linked = false;
export function useStyle() {
  if (linked) return;
  linked = true;
  const l = el('link');
  l.rel = 'stylesheet'; l.href = new URL('../../css/games-maze.css', import.meta.url).href;
  document.head.append(l);
}

/** 미로 화면의 글과 작은 지도 */
export class MazeHud {
  constructor(maze, { onWatch }) {
    useStyle();
    this.maze = maze;
    this.known = new Uint8Array(maze.n * maze.n); // 지나가며 본 칸
    this.root = el('section'); this.root.id = 'maze-hud'; this.root.setAttribute('aria-label', '함정 미로 탈출');
    this.time = el('strong', 'mz-time', clock(maze.cfg.limit));
    this.zone = el('span', 'mz-zone');
    const top = el('div', 'mz-top'); top.append(this.time, this.zone);
    this.list = el('ol', 'mz-list');
    this.map = el('canvas', 'mz-map'); this.map.width = this.map.height = 360; this.map.setAttribute('aria-label', '지나온 길 지도');
    this.big = el('strong', 'mz-big');
    this.tip = el('p', 'mz-tip'); this.tip.setAttribute('role', 'status');
    this.keys = el('p', 'mz-keys');
    for (const [k, v] of [['WASD', '걷기'], ['Shift', '달리기'], ['Space', '폴짝'], ['드래그', '둘러보기'], ['Q E', '시점 돌리기']]) { const s = el('span'); s.append(el('kbd', '', k), v); this.keys.append(s); }
    this.watch = el('div', 'mz-watch'); this.watch.hidden = true;
    this.watchName = el('span');
    const prev = el('button', '', '이전'), next = el('button', '', '다음');
    prev.type = next.type = 'button';
    prev.addEventListener('click', () => { onWatch(-1); prev.blur(); }); next.addEventListener('click', () => { onWatch(1); next.blur(); });
    this.watch.append(prev, this.watchName, next);
    this.root.append(top, this.list, this.map, this.big, this.tip, this.keys, this.watch);
    document.body.append(this.root);
    this.tipT = 0; this.bigT = 0; this.mapT = 0;
  }
  say(text, time = 3.4) { this.tip.textContent = text; this.tip.classList.add('on'); this.tipT = time; }
  shout(text, time = 0.95) { if (this.big.textContent !== text || this.bigT <= 0) { this.big.textContent = text; this.big.classList.remove('on'); void this.big.offsetWidth; this.big.classList.add('on'); } this.bigT = time; }
  look(i) { // 서 있는 칸과 거기서 바로 보이는 옆 칸
    this.known[i] = 2;
    for (const d of this.maze.ways(i)) { const j = this.maze.step(i, d); this.known[j] ||= 1; }
  }
  /** rows: [{ name, color, me, place, text, done }] */
  people(rows) {
    const key = JSON.stringify(rows);
    if (key === this.key) return;
    this.key = key;
    this.list.replaceChildren(...rows.map((r) => {
      const li = el('li', [r.done && 'done', r.me && 'me'].filter(Boolean).join(' ')), dot = el('i');
      dot.style.background = r.color;
      dot.textContent = r.done ? r.place : '';
      li.append(dot, el('strong', '', r.name), el('span', '', r.text));
      return li;
    }));
  }
  update(dt, { left, cell, watching, me, others, yaw }) {
    const s = Math.max(0, Math.ceil(left)), text = clock(s);
    if (this.time.textContent !== text) { this.time.textContent = text; this.time.classList.toggle('late', s <= 15); }
    const z = ZONES[this.maze.zone(cell)], name = z?.name ?? EXIT_NAME;
    if (this.zone.textContent !== name) { this.zone.textContent = name; this.zone.style.color = z?.ink ?? '#97690f'; }
    this.watch.hidden = !watching;
    if (watching && this.watchName.textContent !== watching) this.watchName.textContent = watching;
    this.keys.hidden = !!watching;
    if (this.tipT > 0 && (this.tipT -= dt) <= 0) this.tip.classList.remove('on');
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) { this.big.classList.remove('on'); this.big.textContent = ''; }
    if ((this.mapT -= dt) <= 0) { this.mapT = 0.1; this.#draw(me, others, yaw); }
  }
  /** 화면에서 위쪽이 지도에서도 위쪽이다. 가 본 곳만 그리고, 출구의 별은 처음부터 보인다. */
  #draw(me, others, yaw) {
    const { maze, known } = this, c = this.map.getContext('2d'), S = 360, k = (S * 0.7) / maze.n, at = (v) => (v / CELL) * k;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, S, S);
    c.translate(S / 2, S / 2); c.rotate(yaw);
    c.lineWidth = 10; c.strokeStyle = '#fffaf0'; c.fillStyle = '#d9d2c4';
    c.beginPath(); c.roundRect(-(maze.n * k) / 2, -(maze.n * k) / 2, maze.n * k, maze.n * k, 6); c.stroke(); c.fill();
    c.lineCap = 'round';
    for (let i = 0; i < known.length; i++) if (known[i]) { c.fillStyle = ZONES[maze.zone(i)]?.[known[i] > 1 ? 'top' : 'wall'] ?? '#ffe7a3'; c.globalAlpha = known[i] > 1 ? 1 : 0.55; c.fillRect(at(maze.x(i)) - k / 2, at(maze.z(i)) - k / 2, k + 0.5, k + 0.5); }
    c.globalAlpha = 1; c.strokeStyle = '#6f6478'; c.lineWidth = Math.max(2.5, k * 0.16);
    c.beginPath();
    for (let i = 0; i < known.length; i++) if (known[i] > 1) for (let d = 0; d < 4; d++) if (!maze.isOpen(i, d)) {
      const x = at(maze.x(i)), z = at(maze.z(i)), h = k / 2, [a, b, e, f] = [[h, -h, h, h], [-h, h, h, h], [-h, -h, -h, h], [-h, -h, h, -h]][d];
      c.moveTo(x + a, z + b); c.lineTo(x + e, z + f);
    }
    c.stroke();
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - yaw - Math.PI / 2, q = i % 2 ? 7 : 16; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
    c.closePath(); c.fillStyle = '#f4b13c'; c.lineWidth = 4; c.strokeStyle = '#fffaf0'; c.stroke(); c.fill();
    for (const o of others) { c.beginPath(); c.arc(at(o.x), at(o.z), 8, 0, 7); c.fillStyle = o.color; c.fill(); c.lineWidth = 3; c.stroke(); }
    if (me) {
      c.translate(at(me.x), at(me.z)); c.rotate(Math.PI - me.yaw);
      c.beginPath(); c.moveTo(0, -16); c.lineTo(11, 11); c.lineTo(0, 5); c.lineTo(-11, 11); c.closePath();
      c.fillStyle = me.color; c.lineWidth = 5; c.stroke(); c.fill();
    }
  }
  dispose() { this.root.remove(); }
}
