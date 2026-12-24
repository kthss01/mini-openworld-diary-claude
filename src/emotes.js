import * as THREE from 'three';
import { clamp } from './util.js';

/**
 * 감정 표현. pose는 hero.js의 몸짓, draw나 text는 머리 위 말풍선.
 * 순서가 곧 단축키(1~6)이자 친구에게 보내는 번호라서, 새 표현은 맨 뒤에 추가한다.
 */
export const EMOTES = [
  { id: 'wave', name: '안녕', text: '안녕!', color: '#4f74ad', time: 2.4 },
  { id: 'heart', name: '좋아', draw: heart, color: '#d65f4c', time: 2.6 },
  { id: 'laugh', name: '하하', text: '하하하', color: '#b9771c', time: 2.4 },
  { id: 'wow', name: '깜짝', text: '!', color: '#d65f4c', time: 1.8 },
  { id: 'dance', name: '춤', text: '♪ ♬', color: '#3f8a6a', time: 6 },
  { id: 'sleepy', name: '졸려', text: 'z z z', color: '#6d64a8', time: 4 },
  { id: 'five', name: '하이파이브', text: '하이파이브?', color: '#b9771c', time: 6, hidden: true }, // 친구 옆에서 손을 들고 기다린다
  { id: 'clap', name: '짝', text: '짝!', color: '#b9771c', time: 1.1, hidden: true },
];

function heart(c, x, y, r) {
  c.beginPath();
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - r * 2, y - r * 0.3, x - r * 0.9, y - r * 1.5, x, y - r * 0.45);
  c.bezierCurveTo(x + r * 0.9, y - r * 1.5, x + r * 2, y - r * 0.3, x, y + r);
  c.fill();
}

/** 채팅 글이 들어가는 말풍선. 길면 줄을 나눈다. */
function speech(text) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), font = '700 40px Gaegu, "Malgun Gothic", sans-serif';
  c.font = font;
  const lines = [''];
  for (const ch of text) {
    if (c.measureText(lines.at(-1) + ch).width > 420) lines.push(ch.trim());
    else lines[lines.length - 1] += ch;
  }
  const w = Math.max(70, ...lines.map((l) => c.measureText(l).width)) + 48, h = lines.length * 46 + 34;
  cv.width = 512; cv.height = h + 34;
  c.font = font; c.fillStyle = '#fffaf0';
  c.beginPath(); c.roundRect((512 - w) / 2, 2, w, h, 30); c.fill();
  c.beginPath(); c.moveTo(242, h - 4); c.lineTo(256, h + 30); c.lineTo(272, h - 4); c.fill();
  c.fillStyle = '#40394a'; c.textAlign = 'center'; c.textBaseline = 'middle';
  lines.forEach((l, i) => c.fillText(l, 256, 42 + i * 46));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const cache = new Map();
function texture(e) {
  if (cache.has(e.id)) return cache.get(e.id);
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = 256; cv.height = 160;
  c.font = '700 62px Gaegu, "Malgun Gothic", sans-serif';
  const w = Math.max(116, (e.text ? c.measureText(e.text).width : 60) + 56), x = (256 - w) / 2;
  c.fillStyle = '#fffaf0';
  c.beginPath(); c.roundRect(x, 12, w, 104, 38); c.fill();
  c.beginPath(); c.moveTo(112, 110); c.lineTo(128, 146); c.lineTo(146, 110); c.fill();
  c.fillStyle = e.color; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (e.draw) e.draw(c, 128, 66, 30); else c.fillText(e.text, 128, 68);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(e.id, t);
  return t;
}

/** 머리 위에 잠깐 떠오르는 말풍선 */
export class Bubble {
  constructor(parent) {
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, transparent: true, depthWrite: false }));
    this.sprite.visible = false;
    this.sprite.renderOrder = 2;
    this.t = 9; this.life = 0; this.ratio = [1.6, 1];
    parent.add(this.sprite);
  }
  show(i) {
    const e = EMOTES[i];
    this.#set(texture(e), [1.6, 1], e.id === 'five' ? e.time : Math.min(e.time, 3.2));
  }
  say(text) {
    const t = speech(text);
    this.#set(t, [3.6, (3.6 * t.image.height) / 512], 4 + text.length * 0.06);
    this.own = t;
  }
  #set(map, ratio, life) {
    this.own?.dispose();
    this.own = null;
    this.sprite.material.map = map;
    this.sprite.material.needsUpdate = true;
    this.ratio = ratio; this.t = 0; this.life = life;
  }
  hide() { this.life = 0; }
  update(dt, y, dist, calm) {
    this.t += dt;
    const on = this.t < this.life;
    this.sprite.visible = on;
    if (!on) return;
    const pop = calm ? 1 : clamp(this.t / 0.16, 0, 1) * (1 + Math.max(0, 0.2 - Math.abs(this.t - 0.2)) * 0.9);
    const size = clamp(dist * 0.13, 0.95, 6) * pop;
    this.sprite.scale.set(size * this.ratio[0], size * this.ratio[1], 1);
    this.sprite.position.y = y + size * this.ratio[1] * 0.5;
    this.sprite.material.opacity = clamp((this.life - this.t) / 0.25, 0, 1);
  }
  dispose() { this.own?.dispose(); this.sprite.removeFromParent(); this.sprite.material.dispose(); }
}
