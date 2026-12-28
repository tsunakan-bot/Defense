class SoundEngine {
  constructor() {
    this.ctx = null;
  }

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playTone(freq, type, duration, gainVal, slideFreq = null) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    if (slideFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideFreq, this.ctx.currentTime + duration);
    }
    gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  // ロック数に応じて音程が上がるドーパミンSE
  playLock(lockCount, isFull) {
    const baseFreq = 520 + lockCount * 110;
    this.playTone(baseFreq, 'sine', 0.09, 0.12);
    if (isFull) {
      this.playTone(1320, 'triangle', 0.22, 0.18, 1760);
    }
  }

  playMissileLaunch() {
    this.playTone(320, 'sawtooth', 0.25, 0.14, 90);
  }

  playExplosion(isBig = false) {
    this.playTone(isBig ? 110 : 160, 'square', isBig ? 0.35 : 0.18, isBig ? 0.18 : 0.1, 30);
  }

  playBoost() {
    this.playTone(260, 'sine', 0.35, 0.15, 780);
  }

  playDamage() {
    this.playTone(120, 'sawtooth', 0.3, 0.22, 45);
  }
}

export const sound = new SoundEngine();
