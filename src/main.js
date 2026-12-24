import * as THREE from 'three';
import { clamp, damp, smoothstep, spring, wrapAngle } from './util.js';
import { MAP, MAPS, MAP_TAG, mapFromUrl } from './maps.js';
import { mountMapPicker } from './map-picker.js';
import { SUBJECTS, PLACES, FOREST_GAMES, START, ELSEWHERE, isNight, timeLabel } from './data.js';
import { Terrain, SIZE, HALF } from './terrain.js';
import { Nature, Colliders, wind } from './nature.js';
import { Props } from './props.js';
import { Critters } from './critters.js';
import { Sky } from './sky.js';
import { Hero } from './hero.js';
import { LOOKS } from './looks.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Friends } from './friends.js';
import { Interiors } from './interiors.js';
import * as net from './net.js';
import { Lobby, findRoom } from './lobby.js';
import { Blocks, blockMesh } from './blocks.js';
import { Builder, takeBlockPictures, loadBlocks, saveBlocks } from './build.js';
import { EMOTES, Bubble } from './emotes.js';
import { Chat } from './chat.js';
import { Journal, loadSave, writeSave, clearSave, POS } from './journal.js';
import { Games } from './games/index.js';
import { loadWorld } from './worlds.js';
import { Food } from './food.js';
import { takeFoodPictures } from './food-models.js';
import { Shop } from './shop.js';
import { Atlas, gamepad, racks, rackName } from './atlas.js';

const $ = (id) => document.getElementById(id);
const WALK = 4.6, RUN = 8.8, SWIM = 3.4, GRAVITY = 23, JUMP = 9.2;
const HOURS_PER_SEC = 24 / (14 * 60); // 하루 = 현실 14분

/** 선택 화면에 쓸 얼굴 사진을 실제 모델로 찍는다. */
function takePortraits(renderer) {
  const out = {}, size = 220, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  const sun = new THREE.DirectionalLight('#fff3dc', 2.3);
  sun.position.set(2, 4, 5);
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#d8cdb8', 1.7));
  cam.position.set(1.15, 1.55, 3.7);
  cam.lookAt(0, 1.02, 0);
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  for (const [id, look] of Object.entries(LOOKS)) {
    const h = new Hero(id);
    scene.background = new THREE.Color(look.bg);
    h.blink = 9;
    h.update(0.016, { speed: 0, vy: 0, yaw: 0, grounded: true });
    scene.add(h.root);
    renderer.render(scene, cam);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    cv.getContext('2d').drawImage(renderer.domElement, 0, 0, size, size);
    out[id] = cv.toDataURL('image/png');
    scene.remove(h.root);
  }
  return out;
}

async function boot() {
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const coarse = matchMedia('(pointer: coarse)').matches;
  let ratio = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // 느린 기기에서만 두 프레임에 한 번 그린다 (step 참고)

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1400);
  const say = async (t) => { $('loading').textContent = t; await new Promise((r) => setTimeout(r, 20)); };

  await say('섬을 빚는 중…');
  // 숲이 아닌 배경은 고른 것만 불러온다. 숲이면 null
  const world = await loadWorld();
  const terrain = world ? new world.Land() : new Terrain();
  const colliders = new Colliders();
  scene.add(terrain.group);
  await say('나무를 심는 중…');
  const nature = new Nature(terrain, colliders, world?.plant);
  scene.add(nature.group);
  await say('집을 짓는 중…');
  const props = world ? new world.Props(terrain, colliders) : new Props(terrain, colliders);
  scene.add(props.group);
  const critters = world ? new world.Critters(terrain, colliders) : new Critters(terrain, colliders);
  scene.add(critters.group);
  const sky = new Sky(scene, terrain);
  await say('친구들을 부르는 중…');
  const portraits = takePortraits(renderer), blockPictures = takeBlockPictures(renderer);
  const foodPictures = takeFoodPictures(renderer);
  const hero = new Hero(loadSave().look);
  scene.add(hero.root);

  const blocks = new Blocks(terrain, colliders, props), mine = loadBlocks(MAP);
  blocks.load(mine.list, mine.rev);
  scene.add(blocks.group);

  const save = loadSave();
  const state = {
    playing: false, paused: false, hour: save.hour ?? 9, day: save.day ?? 1,
    pos: new THREE.Vector3(...(save[POS] ?? START)), vel: new THREE.Vector3(), yaw: 0.2, speed: 0,
    grounded: true, swim: false, glide: false, sit: false, observing: 0, subject: null, coyote: 0,
    yawV: 0, viewYaw: 0.2, view: new THREE.Vector3(), lift: 0, top: 4.6, buffer: 0, held: 0, friend: null, ride: 0, on: 0,
  };
  const cam = { yaw: 0.35, pitch: 0.24, dist: 7.5, want: 7.5, idle: 9, at: new THREE.Vector3(), atV: new THREE.Vector3(), toYaw: 0.35, toPitch: 0.24, room: 1, fov: 50, wide: 0 };
  state.view.copy(state.pos);
  const sound = new Sound(save.muted ?? false);
  const input = new Input(canvas, { stick: $('stick'), knob: $('knob'), jump: $('btn-jump'), run: $('btn-run') });
  const journal = new Journal(save.entries ?? {}, {
    onToggle: (open) => { state.paused = open; input.reset(); if (open) sound.page(); },
  });
  const persist = () => writeSave({ hour: state.hour, day: state.day, [POS]: games.inside ? games.savePos() : rooms.savePos(), muted: sound.muted, look: hero.id, entries: journal.entries, food: food.data, shop: shop.data });
  const complete = () => journal.count === SUBJECTS.length;
  hero.setCrown(journal.crowned);
  // 자동차는 쌓아 둔 블록에도 막힌다
  const solid = { live: colliders.live, resolve(p, r) { colliders.resolve(p, r); blocks.resolve(p, r, 0.1); } };
  const cars = world && new world.Cars({ spots: world.CAR_SPOTS, terrain, props, colliders: solid, state, input, cam, sound, hero, toast: (...a) => toast(...a) });
  if (cars) scene.add(cars.group);
  const walkers = new Friends(cars); // 함께 걷는 사람들
  scene.add(walkers.group);
  critters.traffic?.meet?.({ cars, walkers, blocks }); // 스스로 달리는 차가 피할 것들
  const above = new THREE.Group(), bubble = new Bubble(above); // 내 머리 위 말풍선
  scene.add(above);

  // ── 관찰 대상 위 반짝이 ───────────────────────────
  const markGeo = new THREE.OctahedronGeometry(0.16).scale(0.7, 1.25, 0.7);
  const markMat = new THREE.MeshBasicMaterial({ color: '#ffe08a', fog: false });
  const targets = SUBJECTS.map((s) => {
    const m = new THREE.Mesh(markGeo, markMat);
    m.visible = false;
    scene.add(m);
    const base = s.at ? new THREE.Vector3(s.at[0], terrain.heightAt(...s.at), s.at[1]) : null;
    return { ...s, mark: m, get p() { return base ?? critters.live[s.id]; } };
  });

  // ── 발밑 먼지 ───────────────────────────
  const dust = Array.from({ length: 18 }, () => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#fff7e6', transparent: true, depthWrite: false }));
    m.visible = false; m.userData = { life: 0, v: new THREE.Vector3() };
    scene.add(m);
    return m;
  });
  let di = 0;
  const puff = (n, spread, water = false, at = state.pos) => {
    for (let i = 0; i < n; i++) {
      const m = dust[di++ % dust.length], a = Math.random() * 6.28;
      m.material.color.set(water ? '#e8fbff' : '#fff3d8');
      m.position.copy(at); m.position.y += water ? 0.62 : 0.08;
      m.userData.life = 1;
      m.userData.v.set(Math.cos(a) * spread, 0.6 + Math.random() * 0.5, Math.sin(a) * spread);
      m.visible = true;
    }
  };

  // ── 미니맵 ───────────────────────────
  const map = $('map'), mctx = map.getContext('2d'), mapImg = terrain.mapCanvas();
  map.parentElement.addEventListener('click', () => { map.parentElement.blur(); openMap(); });
  /** 관찰 거리와 내가 놓은 블록 */
  function drawFinds(g, X, Y, r, near) {
    for (const t of targets) {
      if (!t.p) continue;
      const done = journal.has(t.id);
      if (!done && Math.hypot(t.p.x - state.pos.x, t.p.z - state.pos.z) > near) continue;
      const x = X(t.p.x), y = Y(t.p.z);
      g.beginPath(); g.arc(x, y, r, 0, 7);
      g.fillStyle = done ? '#e0705d' : '#fffaf0'; g.fill();
      g.lineWidth = 3; g.strokeStyle = '#4a4152'; g.stroke();
      g.fillStyle = done ? '#fffaf0' : '#4a4152';
      g.font = `700 ${r * 1.35}px Gaegu, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(done ? '✓' : t.when === 'night' ? '☾' : '?', x, y + 1);
    }
    g.fillStyle = '#a5683f';
    const w = Math.max(X(1) - X(0), 2), size = g.canvas.width;
    for (const b of blocks.all()) {
      const x = X(b.x), y = Y(b.z);
      if (x > -w && y > -w && x < size && y < size) g.fillRect(x, y, w, w);
    }
  }
  function drawMap() {
    const px = 300, span = 190, k = px / span, cx = state.pos.x, cz = state.pos.z;
    const X = (x) => (x - cx) * k + px / 2, Y = (z) => (z - cz) * k + px / 2;
    mctx.fillStyle = '#7fb9c9';
    mctx.fillRect(0, 0, px, px);
    mctx.imageSmoothingEnabled = true;
    mctx.drawImage(mapImg, X(-HALF), Y(-HALF), SIZE * k, SIZE * k);
    drawFinds(mctx, X, Y, 13, 90);
    for (const h of games.gates) gamepad(mctx, X(h.door.x), Y(h.door.z), 12);
    for (const h of games.houses) gamepad(mctx, X(h.x), Y(h.z), 17);
    food.drawMap(mctx, X, Y);
    cars?.guide.map(mctx, X, Y, px);
    for (const f of walkers.here) {
      let x = X(f.group.position.x) - px / 2, y = Y(f.group.position.z) - px / 2;
      const far = Math.hypot(x, y), edge = px / 2 - 20;
      if (far > edge) { x *= edge / far; y *= edge / far; } // 멀리 있으면 지도 가장자리에 방향만
      mctx.beginPath(); mctx.arc(x + px / 2, y + px / 2, 12, 0, 7);
      mctx.fillStyle = f.color; mctx.fill(); mctx.lineWidth = 4; mctx.strokeStyle = '#fffaf0'; mctx.stroke();
    }
    mctx.save();
    mctx.translate(X(state.pos.x), Y(state.pos.z));
    mctx.rotate(Math.PI - state.yaw);
    mctx.beginPath(); mctx.moveTo(0, -17); mctx.lineTo(11, 12); mctx.lineTo(0, 6); mctx.lineTo(-11, 12); mctx.closePath();
    mctx.fillStyle = '#5d83bd'; mctx.fill(); mctx.lineWidth = 4; mctx.strokeStyle = '#fffaf0'; mctx.stroke();
    mctx.restore();
  }

  // ── 큰 지도와 순간 이동 ───────────────────────────
  /** (x, z) 둘레에서 설 수 있는 가장 가까운 자리 [x, y, z]. from: 이만큼은 떨어진 곳부터 */
  function landing(x, z, from = 0) {
    const q = new THREE.Vector3(), lift = (a, b, y) => Math.max(y, props.floorAt(a, b, y + 1), blocks.floorAt(a, b, y + 1, 0.3));
    for (let r = from; r < 60; r += r < 12 ? 0.8 : 2) for (let i = 0, n = r ? 8 + Math.floor(r) : 1; i < n; i++) {
      const a = (i / n) * 6.2832, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, y = terrain.heightAt(px, pz);
      if (y < 0.45 || Math.hypot(px, pz) > HALF - 12 || terrain.slopeAt(px, pz) > 0.45) continue;
      const f = lift(px, pz, y);
      if (f > y + 1.05) continue;
      colliders.resolve(q.set(px, f, pz), 0.45);
      if (Math.hypot(q.x - px, q.z - pz) > 0.01 || [0.4, 1, 1.6].some((h) => blocks.solid(px, f + h, pz))) continue;
      return [px, f, pz];
    }
    return [0, terrain.heightAt(0, 0), 0];
  }
  const getOff = () => { cars?.leave(true); builder.toggle(false); };
  const clear = () => { getOff(); rooms.warp(null); };
  /** 지도에서 고른 곳으로. from: 물건에서 떨어질 거리, yaw가 없으면 고른 곳을 바라본다 */
  function travel(x, z, from = 0, yaw = null) {
    rooms.hop(getOff, () => { const [a, y, b] = landing(x, z, from); return [a, y, b, yaw ?? (Math.hypot(x - a, z - b) > 0.3 ? Math.atan2(x - a, z - b) : state.yaw)]; });
  }
  function mapPins() {
    const out = [], add = (tab, name, sub, x, z, go, more) => out.push({ tab, name, sub, x, z, go, ...more }), into = (d) => Math.PI + d.yaw;
    if (cars) for (const r of racks(cars.list.filter((c) => c !== cars.now && !c.lent))) add('ride', rackName(r.list), '', r.x, r.z, () => { const c = r.list[Math.floor(r.list.length / 2)]; travel(c.x, c.z, 1.6); }, { kind: r.kind, n: r.list.length });
    for (const h of games.houses) add('game', '게임방', h.name, h.x, h.z, () => travel(h.door.x, h.door.z, 0, into(h.door)), { enter: () => games.enter(h.door, null, clear) });
    for (const g of games.gates) add('game', g.name, '게임으로 바로 이어지는 문', g.door.x, g.door.z, () => travel(g.door.x, g.door.z, 0, into(g.door)), { small: true, enter: () => games.enter(g.door, g.game, clear) });
    for (const d of rooms.doors) add('door', d.name, '', d.x, d.z, () => travel(d.x, d.z, 0, d.yaw), { enter: () => rooms.enter(d, clear) });
    for (const s of food.outside) { const p = food.pin(s); add('food', p.name, p.sub, s.x, s.z, () => travel(s.x, s.z, 0.8)); }
    for (const p of Object.values(PLACES)) add('place', p.name, '', p.x, p.z, () => travel(p.x, p.z));
    for (const f of walkers.list.values()) { const l = f.buf.at(-1); if (l) add('friend', f.name, '', l.x, l.z, () => visit(f), { color: f.color }); }
    return out;
  }
  const atlas = new Atlas({ image: mapImg, size: SIZE, state, input, sound, pins: mapPins, go: (x, z) => travel(x, z), extra: (g, X, Y) => drawFinds(g, X, Y, 17, Infinity) });
  function openMap(tab) { if (state.playing && !state.paused && !(state.observing > 0) && !rooms.trip) atlas.open(tab); }

  // ── 화면 글 ───────────────────────────
  let toastTimer = 0;
  const toast = (title, body, photo) => {
    $('toast-title').textContent = title;
    $('toast-body').textContent = body;
    $('toast-photo').hidden = !photo;
    if (photo) $('toast-photo').src = photo;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), photo ? 7000 : 3200);
  };
  $('toast').addEventListener('click', () => { $('toast').classList.remove('on'); if (state.playing) journal.open(); });
  const setCount = () => { $('count').textContent = `${journal.count}/${SUBJECTS.length}`; };

  // ── 건물 안 ───────────────────────────
  const rooms = new Interiors({ scene, props, state, cam, sky, sound, toast, hero: hero.root, keep: [walkers.group, above], ground: (x, z) => { const h = terrain.heightAt(x, z); return Math.max(h, props.floorAt(x, z, h + 1)); } });

  // ── 배고픔과 음식 ───────────────────────────
  const food = new Food({
    map: MAP, scene, above, bubble, state, input, sound, hero, rooms, props, terrain, colliders, blocks, pictures: foodPictures, toast, save: save.food, persist: () => state.playing && persist(),
    busy: () => !!state.ride || builder.on || state.observing > 0 || state.swim || state.glide,
  });

  // ── 용돈, 가게, 옷장 ───────────────────────────
  const shop = new Shop({
    scene, renderer, terrain, colliders, hero, state, input, sound, toast, save: save.shop, persist: () => state.playing && persist(),
    restore: () => { renderer.setPixelRatio(ratio); resize(); }, onWear: () => party?.sayHello(), busy: () => !!state.ride || builder.on || state.observing > 0 || state.swim || state.glide,
  });
  food.shop = shop; rooms.shop = (kind) => shop.open(kind);

  props.showFoods?.(foodPictures);
  if (props.menus) food.addSpots(props.menus);

  // ── 관찰하기 ───────────────────────────
  const nearestTarget = () => {
    let best = null, bd = 1e9;
    for (const t of targets) {
      if (!t.p || (t.when === 'night' && !isNight(state.hour))) continue;
      const d = Math.hypot(t.p.x - state.pos.x, t.p.z - state.pos.z);
      const score = d + (journal.has(t.id) ? 50 : 0); // 아직 기록하지 않은 것을 먼저
      if (d < t.radius && Math.abs(t.p.y - state.pos.y) < 9 && score < bd) { best = t; bd = score; }
    }
    return best;
  };
  const observe = () => {
    if (state.observing > 0 || !state.subject || state.swim || !state.grounded) return;
    state.observing = 1.5;
    state.target = state.subject;
    state.sit = false;
    sound.scribble();
  };

  const photoCam = new THREE.PerspectiveCamera(42, 4 / 3, 0.1, 1400);
  function takePhoto(t) {
    const c = new THREE.Vector3(t.p.x, t.p.y + t.lift, t.p.z);
    const a = t.face ?? Math.atan2(state.pos.x - c.x, state.pos.z - c.z) + 0.35, d = t.shot ?? 4.5;
    photoCam.position.set(c.x + Math.sin(a) * d, 0, c.z + Math.cos(a) * d);
    photoCam.position.y = Math.max(c.y + d * (t.tilt ?? 0.16), terrain.heightAt(photoCam.position.x, photoCam.position.z) + 0.6);
    photoCam.lookAt(c);
    const size = renderer.getSize(new THREE.Vector2()), aspect = size.x / size.y;
    photoCam.aspect = aspect;
    // 화면이 세로로 길어도 가운데 4:3 영역이 같은 넓이로 나오게 맞춘다
    photoCam.fov = aspect >= 4 / 3 ? 42 : 2 * THREE.MathUtils.radToDeg(Math.atan((Math.tan(THREE.MathUtils.degToRad(21)) * (4 / 3)) / aspect));
    photoCam.updateProjectionMatrix();
    for (const q of targets) q.mark.visible = false;
    walkers.showTags(false);
    above.visible = false;
    builder.showGuides(false);
    const cp = sky.dome.position.clone();
    sky.dome.position.copy(photoCam.position); sky.stars.position.copy(photoCam.position);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, photoCam);
    walkers.showTags(true);
    above.visible = true;
    sky.dome.position.copy(cp); sky.stars.position.copy(cp);
    const cv = document.createElement('canvas');
    cv.width = 360; cv.height = 270;
    const W = canvas.width, H = canvas.height, w = Math.min(W, (H * 4) / 3), h = (w * 3) / 4;
    cv.getContext('2d').drawImage(canvas, (W - w) / 2, (H - h) / 2, w, h, 0, 0, 360, 270);
    return cv.toDataURL('image/jpeg', 0.8);
  }
  function finishObserve() {
    const t = state.target, first = !journal.has(t.id);
    const photo = takePhoto(t);
    journal.add(t.id, { photo, when: `${state.day}일째, ${timeLabel(state.hour)}` });
    setCount();
    sound.found();
    if (first) shop.earn(3000);
    if (first && complete()) {
      hero.setCrown(true);
      party?.sayHello();
      toast('수첩을 다 채웠다!', `${MAPS[MAP].where}의 모든 것이 화관을 씌워 주었어요. 이제 천천히 산책만 해도 좋아요.`, photo);
    } else toast(first ? `「${t.name}」 기록 완료` : `「${t.name}」 다시 기록`, t.note, photo);
    persist();
  }

  // ── 감정 표현 ───────────────────────────
  function emote(i) {
    if (state.observing > 0) return;
    hero.play(i);
    bubble.show(i);
    sound.emote(i);
    party?.emote(i);
  }
  const FIVE = EMOTES.findIndex((e) => e.id === 'five'), CLAP = EMOTES.findIndex((e) => e.id === 'clap');
  const tray = $('emotes');
  const openTray = (on = tray.hidden) => { tray.hidden = !on; $('btn-emote').setAttribute('aria-expanded', on); };
  EMOTES.forEach((e, i) => {
    if (e.hidden) return;
    const b = document.createElement('button'), n = document.createElement('kbd');
    b.type = 'button'; n.textContent = i + 1;
    b.append(n, e.name);
    b.addEventListener('click', () => { emote(i); openTray(false); b.blur(); });
    tray.append(b);
  });
  $('btn-emote').addEventListener('click', () => { openTray(); $('btn-emote').blur(); });
  /** 손을 내민 두 사람이 가까이 있으면 짝! 두 화면에서 각자 알아챈다. */
  function highFive() {
    if (hero.em?.id !== 'five' || hero.em.t < 0.3) return;
    const f = walkers.here.find((w) => w.hero.em?.id === 'five' && w.hero.em.t > 0.3 && w.group.position.distanceTo(state.pos) < 3);
    if (!f) return;
    for (const h of [hero, f.hero]) h.play(CLAP);
    bubble.show(CLAP);
    f.bubble.hide();
    const p = f.group.position.clone().add(state.view).multiplyScalar(0.5);
    p.y += 1.3;
    puff(10, 1.8, false, p);
    sound.clap();
  }
  const nearFriend = () => walkers.here.find((f) => Math.hypot(f.group.position.x - state.pos.x, f.group.position.z - state.pos.z) < 2.4 && Math.abs(f.group.position.y - state.pos.y) < 1.2);
  /** 자동차에 타고 있으면 자동차, 아니면 문이나 방 안의 물건, 서 있는 자동차 순서. 할 일이 없으면 null */
  const ask = () => (state.ride ? cars.ask() : games.action?.label ?? rooms.action?.label ?? cars?.ask() ?? (talks() ? `${critters.neighbor.name}와 이야기하기` : null));
  /** 이야기할 수 있는 이웃이 앞에 있는가. 새 관찰거리와 친구가 먼저 */
  const talks = () => critters.neighbor && state.grounded && !state.swim && !rooms.room && !greets() && !(state.subject && !journal.has(state.subject.id));
  /** E 키: ask()의 일, 새 관찰거리, 옆에 있는 친구 순서 */
  const greets = () => state.friend && !(state.subject && !journal.has(state.subject.id));
  function act() {
    if (!state.ride && games.action) return games.action.run();
    if (state.ride ? cars.use() : rooms.use() || cars?.use()) return;
    if (talks()) return critters.talk(sound);
    if (!greets()) return observe();
    const p = state.friend.group.position;
    state.yaw += wrapAngle(Math.atan2(p.x - state.pos.x, p.z - state.pos.z) - state.yaw);
    emote(FIVE);
  }

  // ── 블록 짓기 ───────────────────────────
  // ready: 지금 보이는 섬이 맞는지(친구 섬은 받아 온 뒤), own: 내 섬이라서 저장하는지, rank: 같은 자리에 동시에 놓았을 때의 순서
  const sync = { ready: true, own: true, rank: 1 + crypto.getRandomValues(new Uint32Array(1))[0] % (2 ** 31 - 2), pending: [], timer: 0 };
  walkers.me = () => sync.rank; walkers.myRide = () => state.on;
  if (cars) cars.onGuest = () => party?.sayHello();
  let saveTimer = 0;
  const saveNow = () => { clearTimeout(saveTimer); saveTimer = 0; if (sync.own && sync.ready) saveBlocks(MAP, blocks); };
  const saveSoon = () => { if (!saveTimer) saveTimer = setTimeout(saveNow, 600); };
  const builder = new Builder({
    scene, camera, canvas, blocks, state, input, sound, pictures: blockPictures, rank: () => sync.rank,
    bodies: () => [state.pos, ...walkers.here.map((f) => f.group.position)],
    blocked: () => (!sync.ready ? '친구의 섬을 불러오는 중이에요' : state.pos.y > 100 ? '건물 안에는 놓을 수 없어요' : null),
    onEdit(put, b) { party?.edit(put, b); saveSoon(); if (put) puff(3, 0.8, false, new THREE.Vector3(b.x + 0.5, b.y / 2, b.z + 0.5)); },
    onMode(on) {
      state.held = on ? builder.kind + 1 : 0;
      hero.hold(on ? blockMesh(builder.kind) : null);
      if (on) { state.sit = false; openTray(false); }
    },
  });
  function applyEdit(put, b, n) {
    if (put ? blocks.add({ ...b, n }) : blocks.remove(b)) saveSoon();
  }
  function takeWorld(w) {
    if (sync.ready && w.rev <= blocks.rev) return;
    blocks.load(w.list, w.rev);
    sync.ready = true;
    for (const [put, b, n] of sync.pending.splice(0)) applyEdit(put, b, n);
    saveSoon();
  }

  // ── 함께 걷기 ───────────────────────────
  const chat = new Chat({
    onSend(t) { party?.chat(t); bubble.say(t); chat.line({ name: '나', color: '#4f74ad' }, t); },
    onOpen() { input.reset(); openTray(false); },
  });
  const bus = { game: (id, d) => games.receive(id, d), left: () => games.sweep() }; // 게임 방이 받을 함수: game(보낸 사람 id, 값), left(나간 사람 id)
  const HOST = 'nubi-room-v1'; // 내가 만든 방. 새로고침해도 내 섬으로 다시 열린다.
  const hostOf = () => { try { return localStorage.getItem(HOST); } catch { return null; } };
  let party = null, joining = null, waitTimer = 0, calm0 = 0, apart = 0; // apart: 이때까지는 먼저 온 사람과 겹치면 비켜 선다, calm0: 이때까지는 들어온 사람을 하나하나 알리지 않는다
  const partySay = (t) => { $('party-status').textContent = t; };
  function drawParty() {
    const on = !!(party || joining);
    $('party-off').hidden = on;
    $('party-on').hidden = !on;
    $('btn-friends').textContent = walkers.count ? `친구 ${walkers.count}` : '친구';
    const list = $('party-list');
    list.replaceChildren(...[...walkers.list.values()].map((f) => {
      const li = document.createElement('li'), dot = document.createElement('i'), name = document.createElement('strong'), go = document.createElement('button');
      dot.style.background = f.color; name.textContent = f.name;
      go.type = 'button'; go.textContent = '곁으로 가기';
      go.addEventListener('click', () => visit(f));
      li.append(dot, name, go);
      return li;
    }));
    if (chat.enabled !== walkers.count > 0) chat.enable(walkers.count > 0);
    if (walkers.count) partySay(`${walkers.count + 1}명이 함께 걷고 있어요.`);
  }
  /** 모두 같은 자리에서 시작하므로, 막 들어온 사람은 먼저 온 사람과 겹치지 않게 옆에 선다 */
  function standApart() {
    const now = performance.now();
    if (now > apart) return;
    if (apart === Infinity) apart = now + 2500;
    if (state.room || state.ride || !state.playing) return;
    const near = (p) => Math.min(9, ...[...walkers.list.values()].map((f) => { const l = f.buf.at(-1); return l && Math.abs(l.y - p.y) < 2 ? Math.hypot(l.x - p.x, l.z - p.z) : 9; }));
    if (near(state.pos) > 1) return;
    const from = state.pos.clone(), y = floorAt(), turn = Math.random() * 6.283;
    for (let i = 0; i < 24; i++) {
      const a = turn + i * 2.4, d = 1.6 + i * 0.12;
      state.pos.set(from.x + Math.sin(a) * d, from.y, from.z + Math.cos(a) * d);
      colliders.resolve(state.pos, 0.36);
      if (near(state.pos) > 1.2 && Math.abs(floorAt() - y) < 0.4) { state.view.copy(state.pos); prev.p.copy(state.pos); return; }
    }
    state.pos.copy(from);
  }
  /** 친구 옆으로 순간 이동. 살짝 위에서 내려앉는다. */
  function visit(f) {
    const s = f.buf.at(-1);
    if (!s) return;
    cars?.leave(true);
    builder.toggle(false);
    rooms.warp(null);
    if (games.visit(s)) { friends.close(); resume(); return; }
    rooms.warp(rooms.roomOf(s));
    state.pos.set(s.x + Math.sin(s.yaw) * 1.5, s.y + 0.5, s.z + Math.cos(s.yaw) * 1.5);
    rooms.resolve(state.pos, 0.36) || colliders.resolve(state.pos, 0.36);
    if (Math.abs(floorAt() - s.y) > 1) state.pos.set(s.x, s.y + 0.5, s.z); // 다리나 절벽 끝이면 바로 그 자리에
    state.pos.y = Math.max(state.pos.y, floorAt() + 0.3);
    state.pos.yV = 0;
    state.vel.set(0, 0, 0);
    Object.assign(state, { yaw: s.yaw + Math.PI, yawV: 0, lift: 0, grounded: false, swim: false, glide: false, sit: false, observing: 0 });
    prev.p.copy(state.pos); prev.yaw = state.yaw; prev.lift = 0;
    state.view.copy(state.pos); state.viewYaw = state.yaw;
    friends.close(); resume();
  }
  function leaveParty(message) {
    clearTimeout(waitTimer);
    clearTimeout(sync.timer);
    $('party-room').hidden = true;
    saveNow();
    party?.leave();
    party = joining = null;
    walkers.clear();
    if (!sync.own) { const b = loadBlocks(MAP); blocks.load(b.list, b.rev); }
    Object.assign(sync, { ready: true, own: true, pending: [] });
    if (net.roomFromHash()) history.replaceState(null, '', location.pathname + location.search);
    drawParty();
    lobby.watch(friends.open);
    if (message) toast('혼자 걷는 중이에요', message);
  }
  const TROUBLE = {
    'room-full': '이 방은 꽉 찼어요. 다른 방을 고르거나 새로 만들어 보세요.',
    'no-room': '그 방은 이미 닫혔어요. 친구 창에서 다른 방을 골라 보세요.',
    'room-version': '방과 게임의 버전이 달라요. 화면을 새로고침한 뒤 다시 들어가 주세요.',
    'server-lost': '방 서버와 연결이 끊겼어요. 친구 창에서 다시 들어갈 수 있어요.',
    'relay-failed': '친구를 찾아 주는 서버에 닿지 못했어요. 인터넷 연결을 확인하고 다시 해 보세요.',
  };
  async function joinParty(code, invited) {
    if (party || joining) leaveParty();
    const mine = (joining = {}), served = net.isServerRoom(code);
    lobby.watch(false);
    if (served && !lobby.on) return leaveParty(TROUBLE['no-room']);
    // 방을 만든 사람의 섬에서 함께 짓는다. 초대받은 사람의 섬은 그대로 두었다가 돌아오면 다시 보인다.
    if (!invited) try { localStorage.setItem(HOST, code); } catch { /* 무시 */ }
    if (hostOf() !== code) { saveNow(); Object.assign(sync, { ready: false, own: false, pending: [] }); blocks.load([]); }
    history.replaceState(null, '', `${location.pathname}${location.search}#room=${code}${MAP_TAG}`);
    $('party-link').value = net.roomLink(code) + MAP_TAG;
    partySay(served ? '방에 들어가는 중이에요…' : invited ? '친구를 찾는 중이에요…' : '링크를 보내고 친구를 기다려요.');
    calm0 = Infinity; apart = invited ? Infinity : 0;
    drawParty();
    const live = () => joining === mine || party?.owner === mine;
    try {
      const joined = await net.join(code, {
        getHello: () => ({ v: net.VERSION, look: hero.id, crown: journal.crowned, ready: sync.ready, n: sync.rank, ...(state.on && { on: state.on }), ...(hero.outfit && { wear: hero.outfit }) }),
        getWorld: () => (sync.ready ? { rev: blocks.rev, list: blocks.pack() } : null),
        getState: () => ({ x: state.view.x, y: state.view.y, z: state.view.z, yaw: state.viewYaw, speed: state.paused || state.on ? 0 : state.speed, vy: state.vel.y, grounded: state.grounded, swim: state.swim, glide: state.glide, sit: state.sit || !!state.on, write: state.observing > 0, held: state.held, ride: state.on ? 0 : state.ride }),
        on: {
          about({ name, hidden, n }) {
            if (!live()) return;
            calm0 = served ? performance.now() + 2500 : 0;
            if (served && !n) apart = 0;
            if (!served) return;
            $('party-room').hidden = false; $('party-name').textContent = name; $('party-code').textContent = code.toUpperCase();
            if (!n) partySay(hidden ? '아직 혼자예요. 친구에게 방 코드를 알려 주세요.' : '아직 혼자예요. 친구는 방 목록에서 이 방을 고르면 돼요.');
            if (!n && !sync.ready) { sync.ready = true; blocks.rev = 1; } // 아무도 없는 방에 다시 들어온 경우
            toast(name, n ? `${n + 1}명이 함께 있어요.` : '방이 열렸어요. 친구를 기다려요.');
          },
          hello(id, h) {
            if (!live()) return;
            const was = walkers.list.get(id)?.on ?? 0, isNew = walkers.hello(id, h);
            if (h.on === sync.rank && was !== h.on && cars?.now) { sound.jump(); toast(`${walkers.list.get(id).name} 탑승!`, '이제 함께 달려요.'); }
            clearTimeout(waitTimer);
            drawParty();
            // 방을 만든 사람이 없으면, 순서가 앞선 사람의 화면을 기준으로 새로 시작한다
            if (!sync.ready && !h.ready && sync.rank < h.n) {
              clearTimeout(sync.timer);
              sync.timer = setTimeout(() => { if (live() && !sync.ready) { sync.ready = true; blocks.rev = 1; party?.shareWorld(); } }, 6000);
            }
            if (isNew && performance.now() > calm0) { sound.jump(); toast(`${walkers.list.get(id).name}, 들판에 도착!`, '친구 창에서 바로 곁으로 갈 수 있어요.'); }
          },
          state: (id, s) => { if (live()) { walkers.state(id, s); standApart(); } },
          emote(id, i) { if (live() && walkers.emote(id, i)) sound.emote(i); },
          chat(id, t) { const f = live() && walkers.say(id, t); if (f) { chat.line(f, t); sound.chat(); } },
          edit(id, { put, b }) {
            const f = live() && walkers.list.get(id);
            if (!f) return;
            if (sync.ready) applyEdit(put, b, f.n); else if (sync.pending.length < 500) sync.pending.push([put, b, f.n]);
          },
          world(id, w) { if (live()) takeWorld(w); },
          game(id, d) { if (live() && walkers.list.has(id)) bus.game?.(id, d); },
          leave(id, dropped) {
            const name = live() && walkers.remove(id);
            if (!name) return;
            bus.left?.(id);
            if (!walkers.count) partySay(served ? '친구가 모두 돌아갔어요. 방은 계속 열려 있어요.' : '친구가 모두 돌아갔어요. 링크는 계속 쓸 수 있어요.');
            drawParty();
            if (dropped) return;
            toast(`${name}, 집으로 돌아갔어요`, '다음에 또 만나요.');
          },
          error(code) {
            if (!live()) return;
            if (code === 'version') return toast('서로 버전이 달라요', '두 사람 모두 화면을 새로고침한 뒤 다시 만나 주세요.');
            if (code === 'retry') { partySay('연결이 잠깐 끊겼어요. 다시 잇는 중이에요…'); return; }
            if (walkers.count) return;
            if (TROUBLE[code]) leaveParty(TROUBLE[code]);
            else if (code === 'peer-connect-failed') partySay('친구를 찾았지만 서로 이어지지 않았어요. 한쪽이 다른 네트워크(와이파이나 모바일 데이터)로 바꿔 보세요.');
          },
        },
      });
      if (joining !== mine) { joined.leave(); return; } // 잇는 사이에 나간 경우
      party = joined; party.owner = mine; joining = null;
      if (invited && !served && !walkers.count) waitTimer = setTimeout(() => {
        partySay('아직 아무도 만나지 못했어요. 링크를 보낸 친구가 산책 중인지 확인해 보세요.');
        toast('친구를 찾는 중이에요', '혼자 걸으면서 기다려도 돼요. 찾으면 알려 줄게요.');
      }, 30000);
    } catch (e) {
      console.error(e);
      if (joining === mine) leaveParty('함께 걷기를 준비하지 못했어요. 잠시 뒤에 다시 해 보세요.');
    }
  }
  /** 방 목록에서 고르거나 새로 만든 방으로 간다 */
  function enterRoom({ code, map }, mine) {
    if (friends.open) { friends.close(); resume(); }
    if (map === MAP && state.playing) return joinParty(code, !mine);
    if (mine) try { localStorage.setItem(HOST, code); } catch { /* 무시 */ }
    if (state.playing) persist(); else writeSave({ look: hero.id });
    history.replaceState(null, '', `${location.pathname}${location.search}#room=${code}&map=${map}`);
    if (map !== MAP) return location.reload(); // 배경이 다르면 다시 열고 시작 화면에서 이어 간다
    drawInvite();
    $('start').click();
  }
  const lobby = new Lobby({ map: MAP, suggest: () => `${hero.look.name}네 산책`, enter: enterRoom });
  $('browse').addEventListener('click', () => $('btn-friends').click());
  $('party-start').addEventListener('click', () => joinParty(net.newRoomCode(), false));
  $('party-leave').addEventListener('click', () => leaveParty());
  $('party-link').addEventListener('focus', (e) => e.target.select());
  $('party-copy').addEventListener('click', async () => {
    const url = $('party-link').value, b = $('party-copy');
    try {
      if (coarse && navigator.share) { await navigator.share({ title: '들판 수첩', text: '같이 산책할래?', url }); return; }
      await navigator.clipboard.writeText(url);
      b.textContent = '복사했어요';
    } catch (e) {
      if (e.name === 'AbortError') return; // 공유 창을 그냥 닫은 경우
      $('party-link').focus();
      b.textContent = '직접 복사해 주세요';
    }
    setTimeout(() => { b.textContent = shareLabel; }, 2000);
  });
  const shareLabel = coarse && navigator.share ? '링크 보내기' : '링크 복사';
  $('party-copy').textContent = shareLabel;
  // 이미 열어 둔 화면의 주소창에 초대 링크를 붙여 넣은 경우
  addEventListener('hashchange', () => { if (mapFromUrl() !== MAP) { location.reload(); return; } const code = net.roomFromHash(); drawInvite(); if (code && state.playing) joinParty(code, true); });
  const lockMap = mountMapPicker(() => { if (state.playing) persist(); else writeSave({ look: hero.id }); });
  const drawInvite = () => {
    const code = net.roomFromHash();
    lockMap(!!code);
    $('invite').hidden = $('alone').hidden = !code;
    $('browse').hidden = !!code || !lobby.on;
    const served = net.isServerRoom(code);
    $('invite-ip').hidden = served;
    $('invite-who').textContent = '친구가'; $('invite-do').textContent = '함께 걷자고 초대했어요.';
    if (served && lobby.on) findRoom(code).then((r) => { if (net.roomFromHash() === code) { $('invite-who').textContent = r.n ? `‘${r.name}’ 방의 ${r.n}명과` : `‘${r.name}’ 방으로,`; $('invite-do').textContent = r.n ? '만나요.' : '걸으러 가요.'; } }, () => {});
    $('start').textContent = code ? '함께 산책하기' : journal.count ? '이어서 산책하기' : '산책 나가기';
  };
  $('alone').addEventListener('click', () => { history.replaceState(null, '', location.pathname + location.search); drawInvite(); $('start').click(); });

  // ── 게임 방 ───────────────────────────
  const games = new Games({
    scene, camera, hero, state, cam, input, sound, sky, walkers, above, coarse, toast, portraits, calm: matchMedia('(prefers-reduced-motion: reduce)'),
    party: () => party, rank: () => sync.rank, openFriends: () => $('btn-friends').click(), onEnter: () => { builder.toggle(false); openTray(false); }, onPrize: (n) => shop.earn(n),
  });
  for (const g of props.gates ?? []) { games.addGate(g); props.doors.push({ id: `games-${g.game}`, name: '게임', x: g.x, z: g.z, yaw: g.yaw + Math.PI, room: 'games' }); }
  {
    for (const [i, at] of (world?.GAMES_AT ?? FOREST_GAMES).entries()) {
      const { door } = games.addHouse({ ...at, ground: (x, z) => terrain.heightAt(x, z), colliders });
      props.doors.push({ id: i ? `games${i}` : 'games', name: '게임 방', x: door.x, z: door.z, yaw: door.yaw + Math.PI, room: 'games' }); // 문 앞에 블록을 놓지 못하게
    }
  }

  // ── 캐릭터 고르기 ───────────────────────────
  const pickers = [$('cast'), $('cast-play')];
  function pickLook(id) {
    if (id !== hero.id) { hero.wear(id); hero.land(6); sound.jump(); if (state.playing) puff(8, 1.4); party?.sayHello(); }
    $('hero-name').textContent = hero.look.name;
    for (const box of pickers) for (const r of box.querySelectorAll('input')) r.checked = r.value === hero.id;
    if (state.playing) persist();
  }
  for (const box of pickers) {
    for (const [id, look] of Object.entries(LOOKS)) {
      const label = document.createElement('label'), radio = document.createElement('input'), img = document.createElement('img'), name = document.createElement('strong'), line = document.createElement('small');
      radio.type = 'radio'; radio.name = box.id; radio.value = id;
      radio.addEventListener('change', () => pickLook(id));
      img.src = portraits[id]; img.alt = ''; name.textContent = look.name; line.textContent = look.line;
      label.append(radio, img, name, line);
      box.append(label);
    }
  }
  pickLook(hero.id);
  const friends = $('friends');
  $('btn-friends').addEventListener('click', () => { friends.showModal(); state.paused = true; input.reset(); lobby.watch(!party && !joining); });
  friends.addEventListener('close', () => lobby.watch(false));
  const resume = () => { state.paused = false; input.reset(); $('btn-friends').blur(); };
  $('friends-close').addEventListener('click', () => { friends.close(); resume(); });
  friends.addEventListener('click', (e) => { if (e.target === friends) { friends.close(); resume(); } });
  friends.addEventListener('close', resume);

  // ── 버튼과 단축키 ───────────────────────────
  $('btn-journal').addEventListener('click', () => journal.open());
  $('btn-sit').addEventListener('click', () => { state.sit = !state.sit; });
  $('prompt').addEventListener('click', act);
  const setMute = () => { $('btn-sound').setAttribute('aria-pressed', !sound.muted); $('btn-sound').textContent = sound.muted ? '소리 꺼짐' : '소리 켜짐'; };
  $('btn-sound').addEventListener('click', () => { sound.toggle(); setMute(); persist(); });
  setMute();
  setCount();
  $('btn-help').addEventListener('click', () => { const h = $('help'); h.hidden = !h.hidden; $('btn-help').setAttribute('aria-expanded', !h.hidden); });
  $('btn-reset').addEventListener('click', () => { if (confirm('수첩 기록과 음식, 용돈과 옷, 위치를 모두 지우고 처음부터 시작할까요? 지은 건물은 그대로 남아요.')) { state.playing = false; clearSave(); location.reload(); } });
  drawInvite();
  $('start').addEventListener('click', () => {
    document.body.classList.add('playing');
    $('title').inert = true;
    state.playing = input.enabled = true;
    sound.start();
    $('start').blur();
    const code = net.roomFromHash();
    if (code) joinParty(code, true);
    setTimeout(() => toast(`${hero.look.name}의 하루가 시작됐어요`, coarse ? '왼쪽을 밀어 걷고, 오른쪽을 밀어 둘러보세요.' : 'WASD로 걷고, 드래그로 둘러보세요. 반짝이는 것에 다가가 보세요.'), 700);
  });

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = cam.fov = w < h ? 62 : 50;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  renderer.setPixelRatio(ratio);
  resize();
  addEventListener('pagehide', () => { if (saveTimer) saveNow(); if (state.playing) persist(); });
  setInterval(() => state.playing && !state.paused && persist(), 15000);

  // ── 플레이어 이동 ───────────────────────────
  cars?.stepAside(state.pos);
  colliders.resolve(state.pos, 0.36); // 저장한 자리에 자동차 같은 것이 서 있을 때
  const floorAt = () => rooms.floorAt(state.pos) ?? Math.max(terrain.heightAt(state.pos.x, state.pos.z), props.floorAt(state.pos.x, state.pos.z, state.pos.y), blocks.floorAt(state.pos.x, state.pos.z, state.pos.y, state.grounded ? 0.55 : 0.12));
  function move(dt) {
    const p = state.pos, v = state.vel;
    const locked = state.observing > 0;
    const ax = locked ? { x: 0, y: 0 } : input.axis(), mag = Math.hypot(ax.x, ax.y);
    if (mag > 0.1) state.sit = false;
    // 착지 직전에 누른 점프도 잠깐 기억해 둔다
    state.buffer = !locked && input.hit('Space') ? 0.14 : state.buffer - dt;
    const jump = state.buffer > 0;
    if (jump) state.sit = false;

    // 걷기↔달리기 속도는 서서히 바뀌고, 오르막에서는 조금 느려진다
    const goal = state.swim ? SWIM * (input.run ? 1.5 : 1) : state.glide ? 9.5 : input.run ? RUN * food.pace : WALK;
    state.top = damp(state.top, goal, 5, dt);
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const dx = fx * ax.y - fz * ax.x, dz = fz * ax.y + fx * ax.x;
    let top = state.top;
    if (state.grounded && mag > 0.1 && !rooms.room) {
      const rise = terrain.heightAt(p.x + (dx / mag) * 0.8, p.z + (dz / mag) * 0.8) - terrain.heightAt(p.x, p.z);
      top *= 1 - clamp(rise * 0.45, -0.08, 0.35);
    }
    const acc = state.grounded ? (mag > 0.1 ? 7.5 : 9.5) : state.swim ? 4 : 2.8;
    v.x = damp(v.x, dx * top, acc, dt);
    v.z = damp(v.z, dz * top, acc, dt);

    let face = null, quick = state.grounded ? 15 : 8;
    if (locked) { const t = state.target.p; face = Math.atan2(t.x - p.x, t.z - p.z); quick = 10; }
    else if (mag > 0.1) face = Math.atan2(dx, dz);
    if (face !== null) spring(state, 'yaw', state.yaw + wrapAngle(face - state.yaw), quick, dt);
    else { state.yaw += state.yawV * dt; state.yawV = damp(state.yawV, 0, 12, dt); }

    p.x += v.x * dt;
    p.z += v.z * dt;
    const bx = p.x, bz = p.z;
    if (!rooms.resolve(p, 0.36)) {
      colliders.resolve(p, 0.36);
      blocks.resolve(p, 0.36, state.grounded ? 0.55 : 0.12);
    }
    // 부딪힌 방향의 속도만 없애서 나무나 벽을 따라 미끄러지게 한다
    const nx = p.x - bx, nz = p.z - bz, push = Math.hypot(nx, nz);
    if (push > 1e-5) {
      const into = (v.x * nx + v.z * nz) / push;
      if (into < 0) { v.x -= (into * nx) / push; v.z -= (into * nz) / push; }
    }
    const edge = Math.hypot(p.x, p.z);
    if (edge > 318) { p.x *= 318 / edge; p.z *= 318 / edge; }

    const floor = floorAt(), wasAir = !state.grounded;
    state.coyote = state.grounded ? 0.12 : state.coyote - dt;
    if (jump && (state.coyote > 0 || state.swim)) {
      v.y = state.swim ? JUMP * 0.72 : JUMP;
      state.grounded = state.swim = false;
      state.coyote = state.buffer = 0;
      p.y += 0.02;
      sound.jump();
      puff(4, 0.9);
    }
    const inWater = floor < -0.62;
    if (inWater && p.y <= -0.55 && v.y <= 0.5) {
      if (!state.swim && v.y < -3) { puff(9, 2.2, true); sound.footstep(true); }
      if (!state.swim) p.yV = Math.max(v.y * 0.35, -3); // 뛰어든 기세만큼 잠겼다가 떠오른다
      state.swim = true; state.grounded = false; state.glide = false;
      v.y = 0;
      spring(p, 'y', -0.62, 5, dt);
    } else {
      state.swim = false;
      if (state.grounded && floor < p.y - 0.5) state.grounded = false;
      if (state.grounded) {
        // 계단처럼 끊긴 바닥은 바로 올라가되, 보이는 높이는 부드럽게 따라온다
        const jumpUp = floor - p.y;
        if (Math.abs(jumpUp) > 0.07) state.lift -= jumpUp;
        p.y = floor; v.y = 0;
      } else {
        state.glide = !rooms.room && input.jumpHeld && v.y < 0.5 && p.y - floor > 0.7;
        // 활공: 빠르게 떨어지던 중이면 잎이 펴지며 서서히 느려진다
        if (state.glide && v.y < -1.9) v.y = damp(v.y, -1.9, 7, dt);
        else v.y -= GRAVITY * dt * (v.y > 0 && !input.jumpHeld ? 1.5 : 1);
        v.y = Math.max(v.y, -26);
        const lid = v.y > 0 ? Math.max(blocks.ceiling(p.x, p.z, p.y) - 1.55, p.y) : 1e9;
        p.y += v.y * dt;
        if (p.y > lid) { p.y = lid; v.y = 0; } // 천장에 머리가 닿았다
        if (p.y <= floor) {
          if (wasAir && v.y < -4) { hero.land(-v.y); sound.land(); puff(7, 1.5); }
          p.y = floor; v.y = 0; state.grounded = true; state.glide = false;
        }
      }
    }
    state.lift = damp(state.lift, 0, 13, dt);
    state.speed = Math.hypot(v.x, v.z);
  }

  // 물리는 1/120초 고정 간격으로 돌리고, 화면에는 앞뒤 결과 사이를 보간해 그린다.
  const TICK = 1 / 120;
  const prev = { p: state.pos.clone(), yaw: state.yaw, lift: 0 };
  let rest = 0;
  function simulate(dt) {
    rest += dt;
    while (rest >= TICK) {
      prev.p.copy(state.pos); prev.yaw = state.yaw; prev.lift = state.lift;
      if (state.ride) cars.drive(TICK); else move(TICK);
      rest -= TICK;
    }
    if (prev.p.distanceToSquared(state.pos) > 4) prev.p.copy(state.pos);
    const k = rest / TICK;
    state.view.lerpVectors(prev.p, state.pos, k);
    state.view.y += prev.lift + (state.lift - prev.lift) * k;
    state.viewYaw = prev.yaw + (state.yaw - prev.yaw) * k;
  }

  // ── 카메라 ───────────────────────────
  const eye = new THREE.Vector3(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** 사각형 건물에 처음 닿는 거리. 닿지 않으면 Infinity */
  function boxHit(c, o, dx, dz) {
    const ox = o.x - c.x, oz = o.z - c.z, lx = ox * c.cs - oz * c.sn, lz = ox * c.sn + oz * c.cs, vx = dx * c.cs - dz * c.sn, vz = dx * c.sn + dz * c.cs;
    const m = Math.abs(lx) < c.hw + 0.3 && Math.abs(lz) < c.hd + 0.3 ? 0 : 0.3; // 벽에 붙어 섰을 때는 여유를 두지 않는다
    let a = -Infinity, b = Infinity;
    for (const [p, v, h] of [[lx, vx, c.hw + m], [lz, vz, c.hd + m]]) {
      if (Math.abs(v) < 1e-6) { if (Math.abs(p) > h) return Infinity; continue; }
      const t0 = (-h - p) / v, t1 = (h - p) / v;
      a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
    }
    return a > b || a < 0 ? Infinity : a;
  }
  /** 카메라가 땅이나 큰 건물에 막히지 않고 뒤로 갈 수 있는 거리 */
  /** 문 앞 (d.x, d.z)에서 yaw 쪽으로 카메라가 물러날 수 있는 거리. 조금 비켜난 곳까지 본다. */
  rooms.open = (d, yaw) => {
    const was = cam.at.clone();
    cam.at.set(d.x, rooms.ground(d.x, d.z) + 1.25, d.z);
    const n = Math.min(...[-0.2, 0, 0.2].map((k) => clearance(8, Math.sin(yaw + k), Math.cos(yaw + k), Math.cos(0.22), Math.sin(0.22))));
    cam.at.copy(was);
    return n;
  };
  function clearance(max, sy, cy, cp, sp) {
    if (rooms.room) return max; // 방 안에서는 rooms.frame이 맡는다
    const at = cam.at, steps = 26;
    let was = 1;
    for (let i = 1; i <= steps; i++) {
      const q = (max * i) / steps;
      const gap = at.y + sp * q - Math.max(terrain.heightAt(at.x + sy * cp * q, at.z + cy * cp * q), 0) - 0.35;
      if (gap < 0) return Math.max(1.5, max * ((i - 1 + was / (was - gap)) / steps));
      was = Math.max(gap, 1e-3);
      if (blocks.solid(at.x + sy * cp * q, at.y + sp * q, at.z + cy * cp * q)) return Math.max(1.2, (max * (i - 1)) / steps);
    }
    let d = max;
    for (const c of colliders.big) {
      if (c.hw) { const q = boxHit(c, at, sy * cp, cy * cp); if (q < d && at.y + sp * q < c.tall) d = Math.max(1.5, q); continue; }
      const ox = c.x - at.x, oz = c.z - at.z, along = ox * sy + oz * cy, side2 = ox * ox + oz * oz - along * along, r = c.r + 0.35;
      if (along <= 0 || side2 >= r * r) continue;
      const q = (along - Math.sqrt(r * r - side2)) / Math.max(cp, 0.05);
      if (q > 0 && q < d && at.y + sp * q < terrain.heightAt(c.x, c.z) + 7) d = Math.max(1.5, q);
    }
    return d;
  }
  // ── 시작 화면 ───────────────────────────
  const front = { yaw: 0.5, sway: 0.45, shift: 0.17 };
  const farOnTitle = () => (innerWidth < innerHeight ? 9 : 7.2);
  /** 시작 화면에서 주인공이 건물이나 나무에 가리지 않는 쪽을 고른다 */
  function pickFront() {
    const ray = new THREE.Raycaster(), dir = new THREE.Vector3(), from = new THREE.Vector3(), max = farOnTitle(), cp = Math.cos(0.17), sp = Math.sin(0.17), n = 32;
    const things = scene.children.filter((o) => o.visible && ![hero.root, sky.group, critters.group, walkers.group, above].includes(o) && !o.isLight);
    ray.camera = camera;
    scene.updateMatrixWorld();
    const seen = [], wide = Array.from({ length: n }, (_, i) => { const yaw = 0.5 + (i / n) * Math.PI * 2; return clearance(max, Math.sin(yaw), Math.cos(yaw), cp, sp); });
    /** i번째 방향으로 가리는 것 없이 물러날 수 있는 거리 */
    const free = (i) => seen[i = (i + n) % n] ??= (() => {
      const yaw = 0.5 + (i / n) * Math.PI * 2, sy = Math.sin(yaw), cy = Math.cos(yaw);
      let d = wide[i];
      for (const [side, up] of [[0, 0], [-0.45, -0.5], [0.45, -0.5], [0, 0.75]]) {
        if (d < 3) break;
        ray.set(from.set(cam.at.x + cy * side, cam.at.y + up, cam.at.z - sy * side), dir.set(sy * cp, sp, cy * cp));
        ray.near = 0; ray.far = d;
        d = Math.min(d, ray.intersectObjects(things, true)[0]?.distance ?? d);
      }
      return d;
    })();
    let best = -Infinity;
    // 원래 방향에서 가까운 쪽부터 보고, 좌우로 흔들리는 폭까지 트여 있으면 바로 정한다
    const order = Array.from({ length: n }, (_, q) => (q % 2 ? (q + 1) / 2 : -q / 2)), walled = (i) => [-2, -1, 0, 1, 2].some((j) => wide[(i + j + n) % n] < max - 0.01);
    for (const i of [...order.filter((i) => !walled(i)), ...order.filter(walled)]) {
      let d = free(i);
      for (const k of [0, 1, 2]) {
        if (k) d = Math.min(d, free(i - k), free(i + k));
        const score = d + k * 0.35 - Math.abs(i) * 0.03;
        if (score > best) { best = score; front.yaw = 0.5 + (i / n) * Math.PI * 2; front.sway = [0.04, 0.2, 0.4][k]; }
        if (d < max - 0.01) break;
      }
      if (front.sway === 0.4 && d >= max - 0.01) break;
    }
    state.yaw = state.viewYaw = prev.yaw = front.yaw - 0.3; // 이쪽을 바라보고 선다
  }
  /** 주인공이 글과 버튼 오른쪽의 빈자리 가운데에 서도록 */
  function placeFront() { front.shift = innerWidth > 760 ? clamp((1 + $('cast').getBoundingClientRect().right / innerWidth) / 2 - 0.5, 0, 0.36) : 0; }
  function follow(dt, time) {
    const l = input.look;
    if (!state.playing) {
      cam.yaw = cam.toYaw = front.yaw + Math.sin(time * 0.06) * front.sway; cam.pitch = cam.toPitch = 0.17; cam.want = farOnTitle();
    } else {
      cam.toYaw -= l.x * 0.0048;
      cam.toPitch = clamp(cam.toPitch + l.y * 0.0038, -0.22, 1.25);
      cam.want = clamp(cam.want + l.zoom, 3.2, 19);
      cam.idle = l.x || l.y || input.dragging ? 0 : cam.idle + dt;
      // 직접 돌리지 않는 동안에는 걷는 방향의 뒤쪽으로 서서히 돌아간다 (카메라 쪽으로 걸어올 때는 그대로)
      const ease = smoothstep(1.1, state.ride ? 1.6 : 2.8, cam.idle) * smoothstep(1.2, 5, state.speed) * (state.ride ? 2.8 : 1);
      cam.toYaw += Math.sin(state.viewYaw + Math.PI - cam.toYaw) * 0.75 * ease * dt;
      spring(cam, 'yaw', cam.toYaw, 30, dt);
      spring(cam, 'pitch', cam.toPitch, 30, dt);
    }
    // 걷는 쪽을 살짝 앞서 바라본다. 위아래는 더 느긋하게 따라가 점프할 때 화면이 덜 흔들린다.
    const f = state.view, at = cam.at;
    if (at.distanceToSquared(f) > 400) { at.set(f.x, f.y + 1.25, f.z); cam.atV.set(0, 0, 0); }
    for (const [k, to, w] of [['x', f.x + state.vel.x * 0.16, 11], ['z', f.z + state.vel.z * 0.16, 11], ['y', f.y + (state.sit ? 1 : 1.25), state.grounded ? 9 : 7]]) {
      const x = at[k] - to, q = (cam.atV[k] + w * x) * dt, e = Math.exp(-w * dt);
      cam.atV[k] = (cam.atV[k] - w * q) * e;
      at[k] = to + (x + q) * e;
    }
    spring(cam, 'dist', cam.want * (state.observing > 0 ? 0.72 : 1), 7, dt);
    const cp = Math.cos(cam.pitch), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), sp = Math.sin(cam.pitch);
    // 가려질 때는 빨리 다가가고, 트이면 천천히 물러난다
    const room = clearance(cam.dist, sy, cy, cp, sp) / cam.dist;
    cam.room = damp(cam.room, room, room < cam.room ? 16 : 2.6, dt);
    const d = cam.dist * cam.room;
    eye.set(at.x + sy * cp * d, at.y + sp * d, at.z + cy * cp * d);
    eye.y = Math.max(eye.y, terrain.heightAt(eye.x, eye.z) + 0.3, 0.3);
    camera.position.copy(eye);
    camera.lookAt(at);
    wind.uMe.value.copy(at); wind.uGap.value = damp(wind.uGap.value, state.ride ? 2.5 : 1.1, 4, dt); // 나뭇잎이 주인공이나 자동차를 가리지 않게
    rooms.frame(camera, at, dt);
    const wide = state.playing && !calm.matches ? smoothstep(WALK + 0.6, RUN, state.speed) * 5 : 0;
    cam.wide = damp(cam.wide, wide, 3, dt);
    camera.fov = cam.fov + cam.wide;
    if (!state.playing && innerWidth > 760) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * front.shift, 0, innerWidth, innerHeight);
    else if (camera.view?.enabled) camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  // ── 한 프레임 ───────────────────────────
  let time = 0, hudT = 0, frame = 0, lite = false;
  function step(dt) {
    time += dt;
    const go = !state.paused;
    const social = () => {
      for (let i = 0; i < 6; i++) if (input.hit(`Digit${i + 1}`)) emote(i);
      if (input.hit('Enter')) chat.open();
      if (input.hit('KeyT')) openTray();
    };
    if (games.update(dt, time, !go)) { // 게임 방 안에서는 이동, 카메라, 화면 글을 게임 방이 맡는다
      food.rest();
      if (go) social();
      bubble.update(dt, 2.3, camera.position.distanceTo(state.view), calm.matches);
      renderer.shadowMap.needsUpdate = !lite || frame++ % 2 === 0;
      renderer.render(scene, camera);
      input.endFrame();
      return;
    }
    if (state.playing && go) {
      if (state.ride && builder.on) builder.toggle(false);
      if (input.hit('KeyB')) builder.toggle();
      builder.update(time);
      social();
      if (input.hit('KeyE')) act();
      highFive();
      if (input.hit('KeyJ') || input.hit('Tab')) journal.open();
      if (input.hit('KeyM')) openMap();
      if (input.hit('KeyC')) $('btn-friends').click();
      if (input.hit('KeyF') && state.grounded) state.sit = !state.sit;
      simulate(dt);
      state.hour += dt * HOURS_PER_SEC * (state.sit ? 14 : 1);
      if (state.hour >= 24) { state.hour -= 24; state.day++; }
      if (state.observing > 0) { state.observing -= dt; if (state.observing <= 0) { state.observing = 0; finishObserve(); } }
      state.subject = nearestTarget();
      state.friend = nearFriend();
      rooms.update(dt, time);
    }
    if (go) {
      hero.root.position.copy(state.view);
      hero.root.rotation.y = state.viewYaw;
      const stepped = hero.update(dt, { ...state, yaw: state.viewYaw, vy: state.vel.y, calm: calm.matches, write: state.observing > 0, ...(state.ride && { speed: 0, sit: true }) });
      if (stepped) { sound.footstep(false); if (state.speed > 6.5) puff(1, 0.4); }
      above.position.copy(state.view);
      food.update(dt, time);
      shop.update(dt, time);
      critters.update(dt, time, state.pos, sky.night);
      props.update(dt, time, sky.night);
      for (const m of dust) {
        const u = m.userData;
        if (u.life <= 0) { m.visible = false; continue; }
        u.life -= dt * 1.9;
        m.position.addScaledVector(u.v, dt); u.v.multiplyScalar(1 - dt * 2.5);
        m.scale.setScalar(0.08 + (1 - u.life) * 0.19);
        m.material.opacity = Math.max(0, u.life) * 0.65;
      }
    }
    walkers.update(dt, camera, calm.matches, state.pos.y);
    cars?.update(dt, sky.night);
    walkers.seatGuests();
    follow(dt, time);
    blocks.update();
    if (state.on) above.position.copy(state.view);
    bubble.update(dt, 2.3, camera.position.distanceTo(state.view), calm.matches);
    nature.update(time, state.pos);
    sky.update(state.hour, dt, time, state.view, camera.position);
    rooms.light(time);

    const night = isNight(state.hour);
    for (const t of targets) {
      const p = t.p, m = t.mark;
      m.visible = state.playing && !!p && !journal.has(t.id) && (t.when !== 'night' || night) && p.distanceToSquared(state.pos) < 75 * 75;
      if (m.visible) { m.position.set(p.x, p.y + Math.min(t.lift * 1.25 + 0.75, 4.5) + Math.sin(time * 2.6) * 0.12, p.z); m.rotation.y = time * 1.8; m.scale.setScalar(1 + clamp(p.distanceTo(state.pos) / 30, 0, 2)); }
    }
    renderer.shadowMap.needsUpdate = !lite || frame++ % 2 === 0;
    renderer.render(scene, camera);
    hud(dt);
    input.endFrame();
  }

  function hud(dt) {
    if (!state.playing) return;
    const job = ask(), hi = !job && greets(), t = state.subject, show = !!(job || hi || t) && state.observing <= 0 && !state.paused && state.grounded && !builder.on && hero.em?.id !== 'five';
    $('prompt').classList.toggle('on', show);
    if (show) $('prompt-name').textContent = job ? job : hi ? (state.friend.hero.em?.id === 'five' ? `${state.friend.name}와 손바닥 짝!` : `${state.friend.name}에게 하이파이브`) : journal.has(t.id) ? `${t.name} 다시 보기` : `${t.name} 관찰하기`;
    hudT -= dt;
    if (hudT > 0) return;
    hudT = 0.12;
    $('clock').textContent = `${state.day}일째 ${timeLabel(state.hour)}`;
    $('btn-sit').textContent = state.sit ? '일어나기' : '쉬기';
    $('hand').style.transform = `rotate(${(state.hour / 24) * 360}deg)`;
    const place = terrain.placeAt(state.pos.x, state.pos.z);
    $('place').textContent = rooms.name ?? place?.name ?? ELSEWHERE;
    sound.update(sky.night, rooms.room ? -3.5 : state.speed); // 방 안에서는 바람 소리가 작아진다
    drawMap();
  }

  // 시작 위치 정리
  state.pos.y = Math.max(floorAt(), -0.62);
  state.view.copy(state.pos);
  prev.p.copy(state.pos);
  cam.at.set(state.pos.x, state.pos.y + 1.25, state.pos.z);
  critters.update(0.016, 0, state.pos, 0);
  nature.update(0, state.pos, true);
  pickFront();
  placeFront();
  addEventListener('resize', placeFront);

  let last = performance.now(), slow = 0, frames = 0, span = 0;
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000;
    last = now;
    step(clamp(raw, 0.001, 0.1));
    // 느린 기기에서는 해상도를 단계적으로 낮춘다
    if (document.hidden || !document.hasFocus() || raw > 0.5) { frames = span = 0; return; }
    frames++; span += raw;
    if (span > 2) {
      slow = frames / span < 38 ? slow + 1 : 0;
      if (slow >= 2 && ratio > 0.8) { lite = true; ratio = Math.max(0.8, ratio * 0.8); renderer.setPixelRatio(ratio); resize(); slow = 0; }
      frames = span = 0;
    }
  });
  document.body.classList.add('ready');

  // 주소 뒤에 ?debug를 붙이면 콘솔에서 nubi.state 등을 만질 수 있다.
  if (new URLSearchParams(location.search).has('debug')) window.nubi = { hero, pickLook, front, pickFront, state, cam, step, renderer, terrain, journal, targets, critters, input, observe, scene, props, sky, cars, colliders, camera, walkers, rooms, joinParty, leaveParty, blocks, builder, emote, chat, sync, bubble, act, bus, shop, atlas, travel, games, food, get party() { return party; } };
}

boot().catch((e) => {
  console.error(e);
  $('loading').textContent = '화면을 띄우지 못했어요. WebGL2를 지원하는 최신 브라우저에서 다시 열어 주세요.';
});
