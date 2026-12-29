export const CONFIG = {
  PLAYER_SPEED: 38,
  BASE_SPEED: 145,
  BOOST_SPEED: 235,
  BOOST_TIME: 1.6,
  MAX_HP: 100,
  HP_REGEN: 0.35,
  KILL_HEAL: 0.4,
  INV_TIME: 0.85,
  BOUNDS_X: 24,
  BOUNDS_Y: 14,

  DMG_OBSTACLE: 28,
  DMG_ENEMY: 24,
  DMG_BOSS: 32,

  BULLET_RATE: 0.065,
  BULLET_SPEED: 350,
  BULLET_RANGE: 100,
  BULLET_ANGLE: 0.11,

  MISSILE_MAX: 6,
  MISSILE_MIN: 3,
  MISSILE_RANGE: 300,
  MISSILE_ANGLE: 0.25,
  MISSILE_CD: 1.05,
  MISSILE_SPEED: 245,

  SPAWN_ENEMY: 1.1,
  SPAWN_OBS: 0.36,
  SPAWN_RING: 4.5,
  BOSS_Z: -360,
  BOSS_HP: 3000
};

export function loadThreeJS() {
  return new Promise((resolve, reject) => {
    if (window.THREE) return resolve();
    const s = document.createElement('script');
    const a = 'https:' + '//';
    const b = 'cdnjs' + '.cloudflare' + '.com';
    const c = '/ajax/libs/three.js/r128/three.min.js';
    s.src = a + b + c;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

class Sound {
  constructor() { this.ctx = null; }
  init() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(f, type, dur, vol, slide = null) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, this.ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, this.ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(); o.stop(this.ctx.currentTime + dur);
  }
  lock(n, full) {
    this.tone(520 + n * 110, 'sine', 0.09, 0.12);
    if (full) this.tone(1320, 'triangle', 0.22, 0.18, 1760);
  }
  missile() { this.tone(320, 'sawtooth', 0.24, 0.13, 90); }
  boom(big) { this.tone(big ? 105 : 160, 'square', big ? 0.34 : 0.16, big ? 0.17 : 0.1, 30); }
  boost() { this.tone(260, 'sine', 0.32, 0.15, 780); }
  hurt() { this.tone(115, 'sawtooth', 0.28, 0.22, 40); }
}
export const sound = new Sound();
