import * as THREE from 'three';
import { clamp } from '../util.js';
import { LOOKS } from '../looks.js';
import game from './stones.js';

// 로비가 없는 동안 쓰는 시험용 실행기: 주소 뒤에 ?game=stones. 친구와는 ?game=stones#room=방코드
const LEVEL = { easy: '쉬움', normal: '보통', hard: '어려움' };

/** main.js가 만든 것들을 받아 화면 그리기를 넘겨받는다 */
export function run({ renderer, scene, camera, input, sound, state, hero, sky, walkers, bus, party }) {
  document.getElementById('start').click();
  state.playing = false; // 섬의 저장과 단축키는 멈춘다
  // 섬은 보이지 않으니 그리지 않는다. 하늘과 빛만 남긴다.
  const keep = new Set([sky.dome, sky.stars, sky.light, sky.light.target, sky.hemi, ...sky.clouds]);
  for (const o of scene.children) if (!keep.has(o)) o.visible = false;
  let mine = 'me', now = null, time = 0; // 친구와 이어지기 전에는 내 id를 'me'로 둔다
  const origin = new THREE.Vector3(0, 150, 0);

  const box = document.createElement('section');
  box.className = 'st-dev';
  box.innerHTML = '<h2>굴러오는 돌 피하기 (시험)</h2><ol></ol><p></p><label>컴퓨터 상대<select id="st-bots"><option>0</option><option>1</option><option>2</option><option selected>3</option></select></label><label>난이도<select id="st-level"></select></label><button type="button">시작</button>';
  const [result, note, go] = [box.querySelector('ol'), box.querySelector('p'), box.querySelector('button')], level = box.querySelector('#st-level'), bots = box.querySelector('#st-bots');
  for (const [v, t] of Object.entries(LEVEL)) level.add(new Option(t, v, v === 'normal', v === 'normal'));
  document.body.append(box);

  const post = (d, to) => party()?.game(d, to);
  function begin(set) {
    now?.stop();
    box.hidden = true;
    result.replaceChildren();
    now = game.create({ scene, camera, input, sound, state, hero, origin, me: mine, send: (d, to = null) => post(['g', d], to), finish(ranking) {
      result.replaceChildren(...ranking.map((r) => { const li = document.createElement('li'); li.textContent = `${r.place}등 ${r.name}${r.bot ? ' (컴퓨터)' : r.id === mine ? ' (나)' : ''}, ${r.detail}`; return li; }));
      now.stop(); now = null; box.hidden = false;
    } });
    now.start(set);
  }
  go.addEventListener('click', () => {
    go.blur();
    const looks = Object.keys(LOOKS), players = [{ id: mine, name: hero.look.name, look: hero.id, bot: false }, ...[...walkers.list.values()].map((f) => ({ id: f.id, name: `${f.name} 친구`, look: f.hero.id, bot: false }))].slice(0, 4);
    for (let i = 0; i < Number(bots.value) && players.length < 4; i++) {
      const look = looks.find((l) => !players.some((p) => p.look === l)) ?? looks[i % looks.length];
      players.push({ id: `bot${i}`, name: LOOKS[look].name, look, bot: true });
    }
    const set = { players, level: level.value, seed: crypto.getRandomValues(new Uint32Array(1))[0], referee: mine };
    post(['start', set]);
    begin(set);
  });
  bus.game = (id, d) => {
    if (!Array.isArray(d)) return;
    if (d[0] === 'you' && typeof d[1] === 'string') mine = d[1]; // 내 id는 친구가 알려 준다
    if (d[0] === 'start' && Array.isArray(d[1]?.players) && d[1].players.length <= 4 && d[1].players.some((p) => p?.id === mine) && d[1].players.some((p) => p?.id === d[1].referee)) begin(d[1]);
    if (d[0] === 'g') now?.receive(id, d[1]);
  };
  bus.left = (id) => now?.left(id);
  setInterval(() => {
    for (const id of walkers.list.keys()) if (!now) post(['you', id], id);
    note.textContent = party() ? `이어진 친구 ${walkers.count}명${walkers.count ? '. 한 사람만 시작을 누르면 돼요.' : ''}` : '혼자 하는 중이에요.';
  }, 1000);

  function step(dt) {
    time += dt;
    if (now) now.update(dt);
    else { camera.position.set(0, 160, 24); camera.lookAt(0, 156, -10); }
    sky.update(state.hour, dt, time, state.view, camera.position);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    input.endFrame();
  }
  let last = performance.now();
  renderer.setAnimationLoop((t) => { const dt = (t - last) / 1000; last = t; step(clamp(dt, 0.001, 0.1)); });
  if (window.nubi) Object.assign(window.nubi, { step, stones: () => now?.debug, begin });
}
