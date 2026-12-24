/** 파일 없이 WebAudio로 즉석에서 만드는 소리. 배경은 무작위 5음계 오르골과 바람. */
export class Sound {
  constructor(muted) { this.muted = muted; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.out = c.createGain();
    this.out.gain.value = this.muted ? 0 : 0.5;
    this.out.connect(c.destination);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    const wind = c.createBufferSource(), f = c.createBiquadFilter();
    this.wind = c.createGain();
    wind.buffer = this.noise; wind.loop = true;
    f.type = 'lowpass'; f.frequency.value = 420;
    this.wind.gain.value = 0.03;
    wind.connect(f).connect(this.wind).connect(this.out);
    wind.start();
    this.next = c.currentTime + 2;
    this.bird = c.currentTime + 4;
    this.step = 4;
  }

  toggle() {
    this.muted = !this.muted;
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  tone(freq, { at = 0, dur = 0.5, vol = 0.1, type = 'sine', to = null } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  puff(freq, dur, vol) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random());
    s.stop(t + dur);
  }

  footstep(water) { this.puff(water ? 900 : 380 + Math.random() * 160, water ? 0.2 : 0.09, water ? 0.09 : 0.13); }
  jump() { this.tone(330, { dur: 0.17, vol: 0.09, type: 'triangle', to: 620 }); }
  land() { this.puff(220, 0.16, 0.22); }
  place() { this.puff(500, 0.09, 0.2); this.tone(196, { dur: 0.12, vol: 0.1, type: 'triangle', to: 150 }); }
  take() { this.tone(300, { dur: 0.13, vol: 0.08, type: 'triangle', to: 520 }); }
  emote(i) { [523, 659, 587, 880, 698, 392, 740][i] && this.tone([523, 659, 587, 880, 698, 392, 740][i], { dur: 0.3, vol: 0.07, type: 'triangle' }); }
  clap() { this.puff(1700, 0.1, 0.4); [784, 1047].forEach((f, i) => this.tone(f, { at: 0.04 + i * 0.07, dur: 0.4, vol: 0.08, type: 'triangle' })); }
  chat() { this.tone(880, { dur: 0.12, vol: 0.05, type: 'triangle', to: 1100 }); }
  scribble() { for (let i = 0; i < 6; i++) setTimeout(() => this.puff(2600 + Math.random() * 900, 0.09, 0.05), i * 190); }
  found() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, { at: i * 0.11, dur: 0.9, vol: 0.1, type: 'triangle' })); }
  page() { this.puff(1800, 0.16, 0.1); }

  update(night, speed) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(0.028 + speed * 0.006, now, 0.4);
    if (now > this.next) {
      const scale = night > 0.5 ? [220, 261.6, 293.7, 329.6, 392, 440, 523.3] : [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
      this.step = Math.max(0, Math.min(scale.length - 1, this.step + Math.floor(Math.random() * 5) - 2));
      const f = scale[this.step];
      this.tone(f * 2, { dur: 1.7, vol: 0.03 });
      this.tone(f * 4.01, { dur: 0.6, vol: 0.008 });
      if (Math.random() < 0.3) this.tone(f, { dur: 2.6, vol: 0.035, type: 'triangle' });
      this.next = now + (Math.random() < 0.18 ? 3.2 : [0.4, 0.4, 0.8, 1.2][Math.floor(Math.random() * 4)] * (night > 0.5 ? 1.5 : 1));
    }
    if (now > this.bird) {
      if (night < 0.4) for (let i = 0, f = 2100 + Math.random() * 900; i < 2 + Math.random() * 3; i++) this.tone(f, { at: i * 0.13, dur: 0.09, vol: 0.018, to: f * 1.3 });
      else for (let i = 0; i < 5; i++) this.tone(4300, { at: i * 0.07, dur: 0.04, vol: 0.007 });
      this.bird = now + 2.5 + Math.random() * 6;
    }
  }
}
