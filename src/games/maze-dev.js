// 게임 방 로비가 생기기 전까지 쓰는 시험용 실행기. 주소 ?game=maze 로 연다.
//   &level=easy|normal|hard  &bots=0~3  &seed=숫자  &auto(시작하자마자 한 판)
// 친구와 할 때는 두 화면 모두 ?game=maze#room=방코드 로 들어와 만난 뒤, 한 사람이 "시작"을 누른다.
import * as THREE from 'three';
import maze from './maze.js';
import { LOOKS } from '../looks.js';
import { useStyle } from './maze-hud.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export function run({ renderer, scene, camera, input, sound, state, hero, sky, walkers, bus, party }) {
  const q = new URLSearchParams(location.search), looks = Object.keys(LOOKS), SELF = 'self';
  const status = el('p', {}, '친구를 부르거나 바로 시작하세요.'), ranks = el('ol');
  const level = el('select', {}, ...[['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']].map(([value, t]) => el('option', { value }, t)));
  const bots = el('select', {}, ...[0, 1, 2, 3].map((n) => el('option', { value: n }, `컴퓨터 ${n}명`)));
  level.value = q.get('level') ?? 'normal'; bots.value = q.get('bots') ?? '3';
  const go = el('button', { type: 'button', onclick: () => begin() }, '시작'), panel = el('section', { id: 'maze-dev' }, el('h2', {}, maze.name), status, ranks, el('div', {}, level, bots, go));
  useStyle();
  document.body.append(panel);
  document.body.classList.add('maze-dev');

  const dev = (window.mazeDev = { game: null, ranking: null, finishes: 0, sent: 0, bytes: 0, last: null, begin, end });
  function open(me, info) {
    end();
    dev.ranking = null; dev.last = info;
    dev.game = maze.create({
      scene, camera, input, sound, state, hero, me, origin: new THREE.Vector3(0, 150, 0),
      send(d, to = null) { dev.sent++; dev.bytes = Math.max(dev.bytes, JSON.stringify(d).length); party()?.game(d, to); },
      finish(ranking) {
        dev.finishes++; dev.ranking = ranking;
        ranks.replaceChildren(...ranking.map((r) => el('li', { value: r.place }, `${r.name}${r.id === me ? ' (나)' : ''}: ${r.detail}`)));
        status.textContent = '이번 판의 등수';
        setTimeout(() => { if (dev.ranking === ranking) end(); }, 2500);
      },
    });
    dev.game.start(info);
    panel.hidden = true;
  }
  function end() { dev.game?.stop(); dev.game = null; panel.hidden = false; }
  function begin(seed = Number(q.get('seed')) || crypto.getRandomValues(new Uint32Array(1))[0]) {
    const friends = [...walkers.list.values()], players = [{ id: SELF, name: hero.look.name, look: hero.id, bot: false }, ...friends.map((f) => ({ id: f.id, name: f.name, look: f.hero.id, bot: false }))];
    for (let i = 0; players.length < maze.maxPlayers && i < Number(bots.value); i++) players.push({ id: `bot${i}`, name: `컴퓨터 ${i + 1}`, look: looks[(looks.indexOf(hero.id) + i + 1) % looks.length], bot: true });
    // 내 id는 친구들만 안다. 받은 쪽이 SELF를 보낸 사람의 id로 바꿔 읽는다.
    for (const f of friends) party()?.game({ dev: 'start', you: f.id, players, level: level.value, seed }, f.id);
    open(SELF, { players, level: level.value, seed, referee: SELF });
  }
  bus.game = (from, d) => {
    if (d?.dev !== 'start') return dev.game?.receive(from, d);
    const fix = (id) => (id === SELF ? from : id);
    open(d.you, { players: d.players.slice(0, 4).map((p) => ({ id: fix(String(p.id)), name: String(p.name).slice(0, 20), look: Object.hasOwn(LOOKS, p.look) ? p.look : looks[0], bot: p.bot === true })), level: d.level, seed: d.seed >>> 0, referee: from });
  };
  bus.left = (id) => dev.game?.left(id);
  const auto = q.has('auto');
  let started = false;

  return (dt, time) => {
    if (auto && !started) { started = true; begin(); }
    walkers.group.visible = !dev.game;
    if (dev.game) dev.game.update(dt);
    else { // 기다리는 동안은 내 캐릭터만 비춘다
      hero.root.position.copy(state.view);
      hero.update(dt, { speed: 0, vy: 0, yaw: state.viewYaw, grounded: true });
      camera.position.copy(state.view).add(new THREE.Vector3(3, 3, 6)); camera.lookAt(state.view.x, state.view.y + 1, state.view.z);
    }
    sky.update(10, dt, time, state.view, camera.position);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    input.endFrame();
  };
}
