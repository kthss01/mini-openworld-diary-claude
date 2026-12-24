const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

/** 키보드·마우스·터치를 한 가지 상태로 모은다. */
export class Input {
  constructor(canvas, ui) {
    this.keys = new Set();
    this.pressed = new Set();
    this.look = { x: 0, y: 0, zoom: 0 };
    this.stick = { x: 0, y: 0 };
    this.touchRun = false;
    this.touchJump = false;
    this.enabled = false;
    this.dragging = false;
    this.taps = []; // 이번 프레임에 끌지 않고 짧게 누른 것들
    this.mouse = null; // 마우스가 가리키는 곳 (터치나 키보드만 쓰면 null)
    const typing = (e) => e.target instanceof HTMLInputElement && e.target.type === 'text';

    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('dialog[open]') || typing(e)) return; // 창이나 글 쓰는 칸이 열려 있으면 키는 그쪽이 쓴다
      if (this.enabled && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.reset());

    // 마우스는 어디서든 드래그로 시점 회전, 터치는 왼쪽 절반이 조이스틱
    const pointers = new Map();
    let stickId = null, pinch = 0;
    const downs = new Map();
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      canvas.setPointerCapture(e.pointerId);
      downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
      const left = e.pointerType === 'touch' && e.clientX < innerWidth * 0.45;
      if (left && stickId === null) {
        stickId = e.pointerId;
        this.origin = { x: e.clientX, y: e.clientY };
        ui.stick.style.left = `${e.clientX}px`;
        ui.stick.style.top = `${e.clientY}px`;
        ui.stick.classList.add('on');
      } else { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.dragging = true; }
      canvas.classList.add('drag');
    });
    canvas.addEventListener('pointermove', (e) => {
      this.mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
      if (e.pointerId === stickId) {
        let dx = (e.clientX - this.origin.x) / 52, dy = (e.clientY - this.origin.y) / 52;
        const l = Math.hypot(dx, dy);
        if (l > 1) { dx /= l; dy /= l; }
        this.stick = { x: dx, y: -dy };
        ui.knob.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
        return;
      }
      const p = pointers.get(e.pointerId);
      if (!p) return;
      if (pointers.size === 2) {
        const o = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
        const d = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (pinch) this.look.zoom += (pinch - d) * 0.02;
        pinch = d;
      } else {
        const k = e.pointerType === 'touch' ? 1.5 : 1;
        this.look.x += (e.clientX - p.x) * k;
        this.look.y += (e.clientY - p.y) * k;
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    const up = (e) => {
      if (e.pointerId === stickId) {
        stickId = null;
        this.stick = { x: 0, y: 0 };
        ui.stick.classList.remove('on');
        ui.knob.style.transform = '';
      }
      pointers.delete(e.pointerId);
      pinch = 0;
      this.dragging = pointers.size > 0;
      if (!pointers.size) canvas.classList.remove('drag');
    };
    canvas.addEventListener('pointerup', (e) => {
      const d = downs.get(e.pointerId);
      if (d && performance.now() - d.t < 400 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) this.taps.push({ x: e.clientX, y: e.clientY, button: e.button, touch: e.pointerType !== 'mouse' });
      downs.delete(e.pointerId);
      up(e);
    });
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (this.enabled) this.look.zoom += Math.max(-0.9, Math.min(0.9, e.deltaY * (e.deltaMode ? 0.3 : 0.009))); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    ui.jump.addEventListener('pointerdown', (e) => { e.preventDefault(); this.touchJump = true; this.pressed.add('Space'); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) ui.jump.addEventListener(ev, () => { this.touchJump = false; });
    ui.run.addEventListener('click', () => { this.touchRun = !this.touchRun; ui.run.setAttribute('aria-pressed', this.touchRun); });
  }

  reset() { this.keys.clear(); this.pressed.clear(); this.stick = { x: 0, y: 0 }; this.touchJump = false; }
  axis() {
    let x = this.stick.x, y = this.stick.y;
    for (const k of this.keys) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; }
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }
  get run() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchRun; }
  get jumpHeld() { return this.keys.has('Space') || this.touchJump; }
  hit(code) { return this.pressed.delete(code); }
  endFrame() { this.pressed.clear(); this.taps.length = 0; this.look.x = this.look.y = this.look.zoom = 0; }
}
