/* Neon 2048 Cozy Lo-Fi Chill BGM + Harmonic Pitch-Rising Merge SFX */

const G2048_MUSIC_KEY = 'g2048_music_on_v1';
const G2048_SFX_KEY = 'g2048_sfx_on_v1';

function nHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class Audio2048 {
  constructor() {
    this.ctx = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.sfxGain = null;

    this.musicEnabled = localStorage.getItem(G2048_MUSIC_KEY) !== '0';
    this.sfxEnabled = localStorage.getItem(G2048_SFX_KEY) !== '0';
    this.unlocked = false;
    this.playing = false;
    this.timerId = null;
    this.nextTime = 0;
    this.step = 0;
    this.isHidden = false;

    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    document.addEventListener('visibilitychange', () => {
      this.isHidden = document.hidden;
      if (this.isHidden) {
        this.stopScheduler();
        if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
      } else {
        if (this.ctx && (this.musicEnabled || this.sfxEnabled)) this.ctx.resume().catch(() => {});
        if (this.musicEnabled && this.playing) this.startScheduler();
      }
    });
  }

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 2400;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.3 : 0;
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 1 : 0;
      this.sfxGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended' && !this.isHidden) ctx.resume().catch(() => {});
    if (!this.unlocked) {
      try {
        const b = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
        this.unlocked = true;
      } catch (_) {}
    }
    if (this.musicEnabled && !this.playing && !this.isHidden) {
      this.playing = true;
      this.startScheduler();
    }
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    try { localStorage.setItem(G2048_MUSIC_KEY, this.musicEnabled ? '1' : '0'); } catch (_) {}
    const ctx = this.ensureCtx();
    if (ctx && this.musicGain) {
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.3 : 0, now, 0.05);
    }
    if (this.musicEnabled) {
      this.playing = true;
      this.unlock();
      this.startScheduler();
    } else {
      this.stopScheduler();
    }
    return this.musicEnabled;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    try { localStorage.setItem(G2048_SFX_KEY, this.sfxEnabled ? '1' : '0'); } catch (_) {}
    const ctx = this.ensureCtx();
    if (ctx && this.sfxGain) {
      this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? 1 : 0, ctx.currentTime);
    }
    if (this.sfxEnabled) {
      this.unlock();
      this.slide();
    }
    return this.sfxEnabled;
  }

  startScheduler() {
    if (this.timerId || !this.ctx || !this.musicEnabled || this.isHidden) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.nextTime = this.ctx.currentTime + 0.05;
    this.timerId = setInterval(() => this.tick(), 40);
  }

  stopScheduler() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  tick() {
    if (!this.ctx || !this.musicEnabled || this.isHidden) return;
    while (this.nextTime < this.ctx.currentTime + 0.16) {
      this.scheduleLoFi(this.step, this.nextTime);
      this.nextTime += 60 / 84 / 2; // ultra-relaxing 84 BPM chill lo-fi Rhodes
      this.step = (this.step + 1) % 32;
    }
  }

  mNote(freq, t, dur, vol = 0.09, type = 'sine', attack = 0.025) {
    if (!this.ctx || !this.musicFilter) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.musicFilter);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  // Dreamy Rhodes Lo-Fi Loop (Ebmaj7 -> Cm9 -> Fm9 -> Bb13)
  scheduleLoFi(step, t) {
    const bar = Math.floor(step / 8);
    const b = step % 8;
    const bars = [
      { bass: 51, chord: [63, 67, 70, 74], mel: [79, 0, 77, 74, 0, 70, 74, 0] },
      { bass: 48, chord: [60, 63, 67, 70], mel: [75, 0, 74, 70, 0, 67, 70, 0] },
      { bass: 41, chord: [56, 60, 63, 67], mel: [72, 0, 75, 77, 0, 75, 72, 0] },
      { bass: 46, chord: [58, 62, 65, 68], mel: [74, 0, 72, 70, 0, 67, 65, 0] }
    ];
    const br = bars[bar];

    if (b === 0) {
      for (const n of br.chord) this.mNote(nHz(n), t, 2.6, 0.052, 'sine', 0.16);
    }
    if (b === 0 || b === 5) {
      this.mNote(nHz(br.bass), t, 0.85, 0.11, 'triangle', 0.03);
    }
    const mel = br.mel[b];
    if (mel > 0) {
      this.mNote(nHz(mel), t, 0.55, 0.08, 'sine', 0.015);
    }
  }

  /* SFX */
  sfx({ freq = 440, freqEnd = null, type = 'sine', dur = 0.1, vol = 0.09, delay = 0 }) {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) o.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  slide() {
    this.sfx({ freq: 240, freqEnd: 310, type: 'sine', dur: 0.055, vol: 0.055 });
  }

  merge(value) {
    // Musical scale climbing smoothly from 4 -> 8 -> 16 -> ... -> 2048+
    const pow = Math.max(1, Math.round(Math.log2(value)));
    const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51];
    const root = scale[Math.min(scale.length - 1, pow - 2)];
    this.sfx({ freq: root, type: 'triangle', dur: 0.16, vol: 0.1 });
    this.sfx({ freq: root * 1.5, type: 'sine', dur: 0.18, vol: 0.07, delay: 0.04 });
  }

  undo() {
    this.sfx({ freq: 520, freqEnd: 340, type: 'sine', dur: 0.09, vol: 0.08 });
  }

  win() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
      this.sfx({ freq: f, type: 'triangle', dur: 0.28, vol: 0.11, delay: i * 0.07 });
    });
  }

  gameOver() {
    [392, 349.23, 311.13, 261.63].forEach((f, i) => {
      this.sfx({ freq: f, type: 'triangle', dur: 0.22, vol: 0.09, delay: i * 0.12 });
    });
  }
}

window.Audio2048 = Audio2048;
