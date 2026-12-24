import { SUBJECTS } from './data.js';

const KEY = 'nubi-field-notes-v1';
export const loadSave = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export const writeSave = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장 공간이 없거나 막혀 있으면 저장 없이 계속 */ } };
export const clearSave = () => { try { localStorage.removeItem(KEY); } catch { /* 무시 */ } };

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class Journal {
  constructor(entries, { onToggle }) {
    this.entries = entries; // id → { photo, when }
    this.dialog = document.getElementById('journal');
    this.grid = document.getElementById('stamps');
    this.page = document.getElementById('entry');
    this.onToggle = onToggle;
    this.selected = null;
    document.getElementById('journal-close').addEventListener('click', () => this.close());
    this.dialog.addEventListener('close', () => onToggle(false));
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.close(); });
  }
  get count() { return Object.keys(this.entries).length; }
  has(id) { return id in this.entries; }
  add(id, entry) { this.entries[id] = entry; this.selected = id; }

  open(id = this.selected) {
    this.selected = id ?? SUBJECTS.find((s) => this.has(s.id))?.id ?? SUBJECTS[0].id;
    this.render();
    if (!this.dialog.open) { this.dialog.showModal(); this.onToggle(true); }
  }
  close() { if (this.dialog.open) this.dialog.close(); }

  render() {
    document.getElementById('progress').textContent = `${this.count} / ${SUBJECTS.length}`;
    this.grid.replaceChildren(...SUBJECTS.map((s, i) => {
      const e = this.entries[s.id], b = el('button', `stamp${e ? '' : ' empty'}`);
      b.type = 'button';
      b.setAttribute('aria-pressed', s.id === this.selected);
      b.setAttribute('aria-label', e ? s.name : `${i + 1}번, 아직 기록하지 않음`);
      if (e?.photo) { const im = el('img'); im.src = e.photo; im.alt = ''; b.append(im); } else b.append(el('span', '', String(i + 1)));
      b.addEventListener('click', () => { this.selected = s.id; this.render(); this.grid.children[i].focus(); });
      return b;
    }));
    const s = SUBJECTS.find((q) => q.id === this.selected), e = this.entries[s.id];
    if (e) {
      const fig = el('figure', 'photo');
      if (e.photo) { const im = el('img'); im.src = e.photo; im.alt = `${s.name}을(를) 관찰한 장면`; fig.append(im); }
      this.page.replaceChildren(fig, el('h3', '', s.name), el('p', 'when', e.when), el('p', 'note', s.note));
    } else {
      const f = el('div', 'photo blank', '?');
      this.page.replaceChildren(f, el('h3', '', '아직 빈 페이지'), el('p', 'when', s.when === 'night' ? '밤에만 관찰할 수 있어요' : '언제든 관찰할 수 있어요'), el('p', 'note', s.hint));
    }
  }
}
