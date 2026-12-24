// 함께 걷는 친구와의 채팅. 받은 글은 언제나 글자로만 다룬다 (HTML로 해석하지 않는다).
export const MAX_CHAT = 80;
const KEEP = 60;

/** 줄바꿈, 보이지 않는 제어 문자, 글 방향을 뒤집는 문자를 지우고 길이를 맞춘다 */
export function cleanChat(t) {
  if (typeof t !== 'string') return null;
  const s = t.slice(0, 400).replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  return s ? [...s].slice(0, MAX_CHAT).join('') : null;
}

/** 5초에 5번까지 */
export function limiter(max = 5, span = 5000) {
  const at = [];
  return () => {
    const now = performance.now();
    while (at.length && now - at[0] > span) at.shift();
    if (at.length >= max) return false;
    at.push(now);
    return true;
  };
}

export class Chat {
  constructor({ onSend, onOpen }) {
    this.log = document.getElementById('chat-log');
    this.form = document.getElementById('chat-form');
    this.field = document.getElementById('chat-text');
    this.button = document.getElementById('btn-chat');
    this.may = limiter();
    this.enabled = false;
    this.field.maxLength = MAX_CHAT;
    this.button.addEventListener('click', () => { if (this.form.hidden) this.open(); else this.close(); });
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = cleanChat(this.field.value);
      if (!t) return this.close();
      if (!this.may()) return this.line(null, '조금만 천천히 보내 주세요.');
      this.field.value = '';
      onSend(t);
      if (!matchMedia('(pointer: coarse)').matches) this.close();
    });
    this.field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.isComposing) e.preventDefault(); // 한글을 조합하는 중의 Enter는 보내기가 아니다
      if (e.key === 'Escape') this.close();
    });
    this.onOpen = onOpen;
  }
  enable(on) {
    this.enabled = on;
    this.button.hidden = this.log.hidden = !on;
    if (!on) { this.close(); this.log.replaceChildren(); }
  }
  open() {
    if (!this.enabled) return;
    this.form.hidden = false;
    this.log.classList.add('open');
    this.log.scrollTop = this.log.scrollHeight;
    this.field.focus();
    this.onOpen();
  }
  close() { this.form.hidden = true; this.log.classList.remove('open'); this.field.blur(); }

  /** who: { name, color } 또는 null(안내) */
  line(who, text) {
    const li = document.createElement('li');
    if (who) {
      const b = document.createElement('b');
      b.textContent = who.name; b.style.color = who.color;
      li.append(b, ' ');
    } else li.className = 'info';
    li.append(text);
    this.log.append(li);
    while (this.log.children.length > KEEP) this.log.firstChild.remove();
    this.log.scrollTop = this.log.scrollHeight;
    setTimeout(() => li.classList.add('old'), 9000);
  }
}
