// 방 목록 창: 열린 방 고르기, 방 만들기, 코드로 들어가기. 받은 이름은 글자로만 다룬다.
import { MAPS } from './maps.js';
import { readCode } from './net.js';
import { SERVER, listRooms, makeRoom, findRoom } from './net-room.js';

const $ = (id) => document.getElementById(id);
const EVERY = 5000;
const SAY = {
  'no-room': '그 코드의 방을 찾지 못했어요. 코드를 다시 확인해 주세요.',
  'too-many': '방을 너무 자주 만들었어요. 1분쯤 뒤에 다시 해 보세요.',
  'server-full': '지금은 열린 방이 너무 많아요. 목록에서 골라 들어가 보세요.',
};

/**
 * map: 지금 배경 id. suggest(): 방 이름을 비웠을 때 쓸 이름. enter({ code, map }, mine): 방에 들어간다.
 * 서버 주소가 없으면 아무것도 하지 않고, 링크로 만나는 방식만 남는다.
 */
export class Lobby {
  constructor({ map, suggest, enter }) {
    this.map = map; this.suggest = suggest; this.enter = enter;
    this.timer = 0; this.open = false; this.busy = false;
    this.on = !!SERVER;
    $('rooms').hidden = !this.on;
    $('p2p').hidden = this.on;
    if (!this.on) return;
    $('room-make').addEventListener('submit', (e) => { e.preventDefault(); this.#try(async () => {
      const hidden = $('room-hidden').checked, code = await makeRoom({ name: $('room-name').value || this.suggest(), map: this.map, hidden });
      this.enter({ code, map: this.map }, true);
    }); });
    $('room-find').addEventListener('submit', (e) => { e.preventDefault(); this.#try(async () => {
      const code = readCode($('room-code').value);
      if (!code) throw new Error('no-room');
      const r = await findRoom(code);
      if (r.n >= r.max) return this.#say('그 방은 꽉 찼어요.');
      $('room-code').value = '';
      this.enter(r, false);
    }); });
  }
  /** 창이 열려 있는 동안만 목록을 새로 고친다 */
  watch(open) {
    clearTimeout(this.timer);
    this.open = open && this.on;
    if (!this.open) return;
    $('room-name').placeholder = this.suggest();
    this.#say('');
    this.#load();
  }
  #say(t) { $('room-note').textContent = t; }
  async #try(job) {
    if (this.busy) return;
    this.busy = true; this.#say('');
    try { await job(); } catch (e) { this.#say(SAY[e.message] ?? '방 서버에 닿지 못했어요. 잠시 뒤에 다시 해 보세요.'); } finally { this.busy = false; }
  }
  async #load() {
    try {
      const rooms = await listRooms();
      if (this.open) this.#draw(rooms);
      $('p2p').hidden = true;
    } catch { // 서버가 쉬거나 하루 무료 사용량을 다 쓴 경우: 링크로 만나는 길을 열어 둔다
      if (this.open) { $('room-list').replaceChildren(); $('room-none').textContent = '방 서버에 닿지 못했어요. 아래에서 링크로 만날 수 있어요.'; $('room-none').hidden = false; $('p2p').hidden = false; }
    }
    if (this.open) this.timer = setTimeout(() => this.#load(), EVERY);
  }
  #draw(rooms) {
    const list = $('room-list'), key = JSON.stringify(rooms);
    $('room-none').hidden = rooms.length > 0;
    $('room-none').textContent = '아직 열린 방이 없어요. 첫 방을 만들어 보세요.';
    if (list.dataset.key === key && list.children.length === rooms.length) return; // 누르려는 버튼이 바뀌지 않게
    list.dataset.key = key;
    const focus = list.contains(document.activeElement) ? document.activeElement.dataset.code : null;
    list.replaceChildren(...rooms.filter((r) => Object.hasOwn(MAPS, r.map)).map((r) => {
      const li = document.createElement('li'), name = document.createElement('strong'), at = document.createElement('span'), go = document.createElement('button'), full = r.n >= r.max;
      name.textContent = r.name; at.textContent = `${MAPS[r.map].name} · ${r.n}/${r.max}명`;
      go.type = 'button'; go.textContent = full ? '꽉 찼어요' : '들어가기'; go.disabled = full; go.dataset.code = r.code;
      go.setAttribute('aria-label', `${r.name} 방 들어가기`);
      go.addEventListener('click', () => this.enter(r, false));
      li.append(name, at, go);
      return li;
    }));
    if (focus) list.querySelector(`[data-code="${CSS.escape(focus)}"]`)?.focus();
  }
}
export { findRoom };
