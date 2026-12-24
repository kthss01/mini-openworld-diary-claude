import * as THREE from 'three';
import { clamp, damp, dampAngle } from './util.js';
import { SUBJECTS, PLACES, isNight, timeLabel } from './data.js';
import { Terrain, SIZE, HALF } from './terrain.js';
import { Nature, Colliders } from './nature.js';
import { Props } from './props.js';
import { Critters } from './critters.js';
import { Sky } from './sky.js';
import { Nubi } from './nubi.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Journal, loadSave, writeSave, clearSave } from './journal.js';

const $ = (id) => document.getElementById(id);
const WALK = 4.6, RUN = 8.8, SWIM = 3.4, GRAVITY = 23, JUMP = 9.2;
const HOURS_PER_SEC = 24 / (14 * 60); // 하루 = 현실 14분

async function boot() {
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const coarse = matchMedia('(pointer: coarse)').matches;
  let ratio = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // 그림자는 두 프레임에 한 번만 다시 그린다

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1400);
  const say = async (t) => { $('loading').textContent = t; await new Promise((r) => setTimeout(r, 20)); };

  await say('섬을 빚는 중…');
  const terrain = new Terrain();
  const colliders = new Colliders();
  scene.add(terrain.group);
  await say('나무를 심는 중…');
  const nature = new Nature(terrain, colliders);
  scene.add(nature.group);
  await say('집을 짓는 중…');
  const props = new Props(terrain, colliders);
  scene.add(props.group);
  const critters = new Critters(terrain, colliders);
  scene.add(critters.group);
  const sky = new Sky(scene, terrain);
  const nubi = new Nubi();
  scene.add(nubi.root);

  const save = loadSave();
  const state = {
    playing: false, paused: false, hour: save.hour ?? 9, day: save.day ?? 1,
    pos: new THREE.Vector3(...(save.pos ?? [1.5, 4.5, 6])), vel: new THREE.Vector3(), yaw: 0.2, speed: 0,
    grounded: true, swim: false, glide: false, sit: false, observing: 0, subject: null, coyote: 0,
  };
  const cam = { yaw: 0.35, pitch: 0.24, dist: 7.5, want: 7.5, idle: 9, at: new THREE.Vector3() };
  const sound = new Sound(save.muted ?? false);
  const input = new Input(canvas, { stick: $('stick'), knob: $('knob'), jump: $('btn-jump'), run: $('btn-run') });
  const journal = new Journal(save.entries ?? {}, {
    onToggle: (open) => { state.paused = open; input.reset(); if (open) sound.page(); },
  });
  const persist = () => writeSave({ hour: state.hour, day: state.day, pos: state.pos.toArray(), muted: sound.muted, entries: journal.entries });
  const complete = () => journal.count === SUBJECTS.length;
  nubi.crown.visible = complete();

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
  const puff = (n, spread, water = false) => {
    for (let i = 0; i < n; i++) {
      const m = dust[di++ % dust.length], a = Math.random() * 6.28;
      m.material.color.set(water ? '#e8fbff' : '#fff3d8');
      m.position.copy(state.pos); m.position.y += water ? 0.62 : 0.08;
      m.userData.life = 1;
      m.userData.v.set(Math.cos(a) * spread, 0.6 + Math.random() * 0.5, Math.sin(a) * spread);
      m.visible = true;
    }
  };

  // ── 미니맵 ───────────────────────────
  const map = $('map'), mctx = map.getContext('2d'), mapImg = terrain.mapCanvas();
  let bigMap = false;
  const toggleMap = () => { bigMap = !bigMap; map.parentElement.classList.toggle('big', bigMap); map.parentElement.setAttribute('aria-expanded', bigMap); drawMap(); };
  map.parentElement.addEventListener('click', toggleMap);
  function drawMap() {
    const px = bigMap ? 640 : 300;
    if (map.width !== px) map.width = map.height = px;
    const span = bigMap ? SIZE : 190, k = px / span;
    const cx = bigMap ? 0 : state.pos.x, cz = bigMap ? 0 : state.pos.z;
    const X = (x) => (x - cx) * k + px / 2, Y = (z) => (z - cz) * k + px / 2;
    mctx.fillStyle = '#7fb9c9';
    mctx.fillRect(0, 0, px, px);
    mctx.imageSmoothingEnabled = true;
    mctx.drawImage(mapImg, X(-HALF), Y(-HALF), SIZE * k, SIZE * k);
    for (const t of targets) {
      if (!t.p) continue;
      const done = journal.has(t.id);
      if (!done && !bigMap && Math.hypot(t.p.x - state.pos.x, t.p.z - state.pos.z) > 90) continue;
      const x = X(t.p.x), y = Y(t.p.z);
      mctx.beginPath(); mctx.arc(x, y, bigMap ? 11 : 13, 0, 7);
      mctx.fillStyle = done ? '#e0705d' : '#fffaf0'; mctx.fill();
      mctx.lineWidth = 3; mctx.strokeStyle = '#4a4152'; mctx.stroke();
      mctx.fillStyle = done ? '#fffaf0' : '#4a4152';
      mctx.font = '700 17px Gaegu, sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
      mctx.fillText(done ? '✓' : t.when === 'night' ? '☾' : '?', x, y + 1);
    }
    if (bigMap) {
      mctx.font = '700 19px Gaegu, sans-serif'; mctx.textAlign = 'center';
      for (const p of Object.values(PLACES)) {
        mctx.lineWidth = 5; mctx.strokeStyle = 'rgba(255,250,240,.9)'; mctx.fillStyle = '#4a4152';
        mctx.strokeText(p.name, X(p.x), Y(p.z) + 25); mctx.fillText(p.name, X(p.x), Y(p.z) + 25);
      }
    }
    mctx.save();
    mctx.translate(X(state.pos.x), Y(state.pos.z));
    mctx.rotate(Math.PI - state.yaw);
    mctx.beginPath(); mctx.moveTo(0, -17); mctx.lineTo(11, 12); mctx.lineTo(0, 6); mctx.lineTo(-11, 12); mctx.closePath();
    mctx.fillStyle = '#5d83bd'; mctx.fill(); mctx.lineWidth = 4; mctx.strokeStyle = '#fffaf0'; mctx.stroke();
    mctx.restore();
  }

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
    const a = Math.atan2(state.pos.x - c.x, state.pos.z - c.z) + 0.35, d = t.shot ?? 4.5;
    photoCam.position.set(c.x + Math.sin(a) * d, 0, c.z + Math.cos(a) * d);
    photoCam.position.y = Math.max(c.y + d * (t.tilt ?? 0.16), terrain.heightAt(photoCam.position.x, photoCam.position.z) + 0.6);
    photoCam.lookAt(c);
    const size = renderer.getSize(new THREE.Vector2()), aspect = size.x / size.y;
    photoCam.aspect = aspect;
    // 화면이 세로로 길어도 가운데 4:3 영역이 같은 넓이로 나오게 맞춘다
    photoCam.fov = aspect >= 4 / 3 ? 42 : 2 * THREE.MathUtils.radToDeg(Math.atan((Math.tan(THREE.MathUtils.degToRad(21)) * (4 / 3)) / aspect));
    photoCam.updateProjectionMatrix();
    for (const q of targets) q.mark.visible = false;
    const cp = sky.dome.position.clone();
    sky.dome.position.copy(photoCam.position); sky.stars.position.copy(photoCam.position);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, photoCam);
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
    if (first && complete()) {
      nubi.crown.visible = true;
      toast('수첩을 다 채웠다!', '섬의 모든 것이 누비에게 화관을 씌워 주었어요. 이제 천천히 산책만 해도 좋아요.', photo);
    } else toast(first ? `「${t.name}」 기록 완료` : `「${t.name}」 다시 기록`, t.note, photo);
    persist();
  }

  // ── 버튼과 단축키 ───────────────────────────
  $('btn-journal').addEventListener('click', () => journal.open());
  $('btn-sit').addEventListener('click', () => { state.sit = !state.sit; });
  $('prompt').addEventListener('click', observe);
  const setMute = () => { $('btn-sound').setAttribute('aria-pressed', !sound.muted); $('btn-sound').textContent = sound.muted ? '소리 꺼짐' : '소리 켜짐'; };
  $('btn-sound').addEventListener('click', () => { sound.toggle(); setMute(); persist(); });
  setMute();
  setCount();
  $('btn-help').addEventListener('click', () => { const h = $('help'); h.hidden = !h.hidden; $('btn-help').setAttribute('aria-expanded', !h.hidden); });
  $('btn-reset').addEventListener('click', () => { if (confirm('수첩 기록과 위치를 모두 지우고 처음부터 시작할까요?')) { state.playing = false; clearSave(); location.reload(); } });
  $('start').textContent = journal.count ? '이어서 산책하기' : '산책 나가기';
  $('start').addEventListener('click', () => {
    document.body.classList.add('playing');
    $('title').inert = true;
    state.playing = input.enabled = true;
    sound.start();
    $('start').blur();
    setTimeout(() => toast('누비의 하루가 시작됐어요', coarse ? '왼쪽을 밀어 걷고, 오른쪽을 밀어 둘러보세요.' : 'WASD로 걷고, 드래그로 둘러보세요. 반짝이는 것에 다가가 보세요.'), 700);
  });

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 62 : 50;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();
  addEventListener('pagehide', () => state.playing && persist());
  setInterval(() => state.playing && !state.paused && persist(), 15000);

  // ── 플레이어 이동 ───────────────────────────
  const floorAt = () => Math.max(terrain.heightAt(state.pos.x, state.pos.z), props.floorAt(state.pos.x, state.pos.z, state.pos.y));
  function move(dt) {
    const p = state.pos, v = state.vel;
    const locked = state.observing > 0;
    const ax = locked ? { x: 0, y: 0 } : input.axis(), mag = Math.hypot(ax.x, ax.y);
    if (mag > 0.1) state.sit = false;
    const jump = !locked && input.hit('Space');
    if (jump) state.sit = false;

    const top = state.swim ? SWIM * (input.run ? 1.5 : 1) : state.glide ? 9.5 : input.run ? RUN : WALK;
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const tx = (fx * ax.y - fz * ax.x) * top, tz = (fz * ax.y + fx * ax.x) * top;
    const acc = state.grounded || state.swim ? 11 : 3.6;
    v.x = damp(v.x, tx, acc, dt);
    v.z = damp(v.z, tz, acc, dt);
    if (mag > 0.1) state.yaw = dampAngle(state.yaw, Math.atan2(tx, tz), state.grounded ? 12 : 6, dt);
    if (locked) { const t = state.target.p; state.yaw = dampAngle(state.yaw, Math.atan2(t.x - p.x, t.z - p.z), 9, dt); }

    p.x += v.x * dt;
    p.z += v.z * dt;
    colliders.resolve(p, 0.36);
    const edge = Math.hypot(p.x, p.z);
    if (edge > 318) { p.x *= 318 / edge; p.z *= 318 / edge; }

    const floor = floorAt(), wasAir = !state.grounded;
    state.coyote = state.grounded ? 0.12 : state.coyote - dt;
    if (jump && (state.coyote > 0 || state.swim)) {
      v.y = state.swim ? JUMP * 0.72 : JUMP;
      state.grounded = state.swim = false;
      state.coyote = 0;
      p.y += 0.05;
      sound.jump();
      puff(4, 0.9);
    }
    const inWater = floor < -0.62;
    if (inWater && p.y <= -0.55 && v.y <= 0.5) {
      if (!state.swim && v.y < -3) { puff(9, 2.2, true); sound.footstep(true); }
      state.swim = true; state.grounded = false; state.glide = false;
      v.y = 0;
      p.y = damp(p.y, -0.62, 9, dt);
    } else {
      state.swim = false;
      if (state.grounded && floor < p.y - 0.5) state.grounded = false;
      if (state.grounded) { p.y = floor; v.y = 0; }
      else {
        state.glide = input.jumpHeld && v.y < 0.5 && p.y - floor > 0.7;
        v.y -= GRAVITY * dt * (v.y > 0 && !input.jumpHeld ? 1.5 : 1);
        v.y = Math.max(v.y, state.glide ? -1.9 : -26);
        p.y += v.y * dt;
        if (p.y <= floor) {
          if (wasAir && v.y < -4) { nubi.land(-v.y); sound.land(); puff(7, 1.5); }
          p.y = floor; v.y = 0; state.grounded = true; state.glide = false;
        }
      }
    }
    state.speed = Math.hypot(v.x, v.z);
  }

  // ── 카메라 ───────────────────────────
  const eye = new THREE.Vector3();
  function follow(dt, time) {
    const l = input.look;
    if (!state.playing) {
      cam.yaw = 0.5 + Math.sin(time * 0.06) * 0.45; cam.pitch = 0.17; cam.want = innerWidth < innerHeight ? 9 : 7.2;
    } else {
      cam.yaw -= l.x * 0.0052;
      cam.pitch = clamp(cam.pitch + l.y * 0.0042, -0.22, 1.25);
      cam.want = clamp(cam.want + l.zoom, 3.2, 19);
      cam.idle = l.x || l.y ? 0 : cam.idle + dt;
      // 한동안 직접 돌리지 않으면 걷는 방향 뒤로 천천히 따라간다
      const ax = input.axis();
      if (cam.idle > 1.4 && state.speed > 1.5) cam.yaw -= ax.x * dt * 0.75;
    }
    const f = state.pos;
    cam.at.x = damp(cam.at.x, f.x, 14, dt); cam.at.z = damp(cam.at.z, f.z, 14, dt);
    cam.at.y = damp(cam.at.y, f.y + 1.25 - (state.sit ? 0.25 : 0), 9, dt);
    const close = state.observing > 0 ? 0.72 : 1;
    cam.dist = damp(cam.dist, cam.want * close, 6, dt);
    const cp = Math.cos(cam.pitch), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), sp = Math.sin(cam.pitch);
    // 지형에 가리면 카메라를 당긴다
    let d = cam.dist;
    for (let k = 0.2; k <= 1.001; k += 0.1) {
      const q = cam.dist * k;
      const gy = Math.max(terrain.heightAt(cam.at.x + sy * cp * q, cam.at.z + cy * cp * q), 0) + 0.35;
      if (cam.at.y + sp * q < gy) { d = Math.max(1.6, q - cam.dist * 0.1); break; }
    }
    eye.set(cam.at.x + sy * cp * d, cam.at.y + sp * d, cam.at.z + cy * cp * d);
    eye.y = Math.max(eye.y, terrain.heightAt(eye.x, eye.z) + 0.35, 0.35);
    camera.position.copy(eye);
    camera.lookAt(cam.at);
    if (!state.playing && innerWidth > 760) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.17, 0, innerWidth, innerHeight);
    else if (camera.view?.enabled) camera.clearViewOffset();
  }

  // ── 한 프레임 ───────────────────────────
  let time = 0, hudT = 0, frame = 0;
  function step(dt) {
    time += dt;
    const go = !state.paused;
    if (state.playing && go) {
      if (input.hit('KeyE')) observe();
      if (input.hit('KeyJ') || input.hit('Tab')) journal.open();
      if (input.hit('KeyM')) toggleMap();
      if (input.hit('KeyF') && state.grounded) state.sit = !state.sit;
      // 물리를 잘게 나눠 느린 기기에서도 똑같이 움직이게 한다
      const n = Math.ceil(dt / (1 / 60));
      for (let i = 0; i < n; i++) move(dt / n);
      state.hour += dt * HOURS_PER_SEC * (state.sit ? 14 : 1);
      if (state.hour >= 24) { state.hour -= 24; state.day++; }
      if (state.observing > 0) { state.observing -= dt; if (state.observing <= 0) { state.observing = 0; finishObserve(); } }
      state.subject = nearestTarget();
    }
    if (go) {
      nubi.root.position.copy(state.pos);
      nubi.root.rotation.y = state.yaw;
      const stepped = nubi.update(dt, { ...state, vy: state.vel.y, write: state.observing > 0 });
      if (stepped) { sound.footstep(false); if (state.speed > 6.5) puff(1, 0.4); }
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
    follow(dt, time);
    nature.update(time, state.pos);
    sky.update(state.hour, dt, time, state.pos, camera.position);

    const night = isNight(state.hour);
    for (const t of targets) {
      const p = t.p, m = t.mark;
      m.visible = state.playing && !!p && !journal.has(t.id) && (t.when !== 'night' || night) && p.distanceToSquared(state.pos) < 75 * 75;
      if (m.visible) { m.position.set(p.x, p.y + Math.min(t.lift * 1.25 + 0.75, 4.5) + Math.sin(time * 2.6) * 0.12, p.z); m.rotation.y = time * 1.8; m.scale.setScalar(1 + clamp(p.distanceTo(state.pos) / 30, 0, 2)); }
    }
    renderer.shadowMap.needsUpdate = frame++ % 2 === 0;
    renderer.render(scene, camera);
    hud(dt);
    input.endFrame();
  }

  function hud(dt) {
    if (!state.playing) return;
    const t = state.subject, show = !!t && state.observing <= 0 && !state.paused && state.grounded;
    $('prompt').classList.toggle('on', show);
    if (show) $('prompt-name').textContent = journal.has(t.id) ? `${t.name} 다시 보기` : `${t.name} 관찰하기`;
    hudT -= dt;
    if (hudT > 0) return;
    hudT = 0.12;
    $('clock').textContent = `${state.day}일째 ${timeLabel(state.hour)}`;
    $('btn-sit').textContent = state.sit ? '일어나기' : '쉬기';
    $('hand').style.transform = `rotate(${(state.hour / 24) * 360}deg)`;
    const place = terrain.placeAt(state.pos.x, state.pos.z);
    $('place').textContent = place?.name ?? '들판 어딘가';
    sound.update(sky.night, state.speed);
    drawMap();
  }

  // 시작 위치 정리
  state.pos.y = Math.max(floorAt(), -0.62);
  cam.at.set(state.pos.x, state.pos.y + 1.25, state.pos.z);
  critters.update(0.016, 0, state.pos, 0);
  nature.update(0, state.pos, true);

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
      if (slow >= 2 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.8); renderer.setPixelRatio(ratio); resize(); slow = 0; }
      frames = span = 0;
    }
  });
  document.body.classList.add('ready');

  // 주소 뒤에 ?debug를 붙이면 콘솔에서 nubi.state 등을 만질 수 있다.
  if (new URLSearchParams(location.search).has('debug')) window.nubi = { state, cam, step, renderer, terrain, journal, targets, critters, input, observe, scene, props, sky };
}

boot().catch((e) => {
  console.error(e);
  $('loading').textContent = '화면을 띄우지 못했어요. WebGL2를 지원하는 최신 브라우저에서 다시 열어 주세요.';
});
