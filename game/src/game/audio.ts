export type SfxName =
  | 'click'
  | 'cast'
  | 'charge'
  | 'bite'
  | 'catch'
  | 'perfect'
  | 'miss'
  | 'build'
  | 'hit'
  | 'hurt'
  | 'parry'
  | 'dodge'
  | 'skill'
  | 'ult'
  | 'join'
  | 'coin'
  | 'night'
  | 'fail'
  | 'eat'
  | 'sleep';

interface Note {
  freq: number;
  slideTo?: number;
  delay?: number;
  duration: number;
  type?: OscillatorType;
  volume?: number;
}

const MUTE_KEY = 'yunshang_m1_muted_v1';

const SOUNDS: Record<SfxName, Note[]> = {
  click: [{ freq: 560, duration: 0.045, type: 'square', volume: 0.16 }],
  cast: [{ freq: 300, slideTo: 620, duration: 0.14, type: 'triangle', volume: 0.22 }],
  charge: [{ freq: 420, slideTo: 640, duration: 0.08, type: 'sine', volume: 0.12 }],
  bite: [
    { freq: 1320, duration: 0.07, type: 'square', volume: 0.2 },
    { freq: 1560, duration: 0.09, delay: 0.09, type: 'square', volume: 0.2 },
  ],
  catch: [
    { freq: 523, duration: 0.08, type: 'triangle', volume: 0.24 },
    { freq: 659, duration: 0.08, delay: 0.08, type: 'triangle', volume: 0.24 },
    { freq: 784, duration: 0.1, delay: 0.16, type: 'triangle', volume: 0.24 },
    { freq: 1046, duration: 0.16, delay: 0.25, type: 'triangle', volume: 0.24 },
  ],
  perfect: [
    { freq: 523, duration: 0.07, type: 'triangle', volume: 0.26 },
    { freq: 659, duration: 0.07, delay: 0.07, type: 'triangle', volume: 0.26 },
    { freq: 784, duration: 0.07, delay: 0.14, type: 'triangle', volume: 0.26 },
    { freq: 1046, duration: 0.07, delay: 0.21, type: 'triangle', volume: 0.26 },
    { freq: 1318, duration: 0.2, delay: 0.28, type: 'triangle', volume: 0.26 },
  ],
  miss: [
    { freq: 240, slideTo: 150, duration: 0.18, type: 'sawtooth', volume: 0.14 },
  ],
  build: [
    { freq: 160, slideTo: 110, duration: 0.07, type: 'square', volume: 0.22 },
    { freq: 220, slideTo: 160, duration: 0.08, delay: 0.09, type: 'square', volume: 0.2 },
    { freq: 660, duration: 0.08, delay: 0.18, type: 'triangle', volume: 0.16 },
  ],
  hit: [{ freq: 190, slideTo: 85, duration: 0.07, type: 'square', volume: 0.2 }],
  hurt: [{ freq: 150, slideTo: 70, duration: 0.14, type: 'sawtooth', volume: 0.2 }],
  parry: [
    { freq: 1480, slideTo: 920, duration: 0.1, type: 'triangle', volume: 0.28 },
    { freq: 740, duration: 0.16, delay: 0.03, type: 'triangle', volume: 0.2 },
  ],
  dodge: [{ freq: 620, slideTo: 940, duration: 0.08, type: 'sine', volume: 0.16 }],
  skill: [{ freq: 380, slideTo: 820, duration: 0.14, type: 'sawtooth', volume: 0.18 }],
  ult: [
    { freq: 180, slideTo: 520, duration: 0.26, type: 'sawtooth', volume: 0.22 },
    { freq: 520, slideTo: 1040, duration: 0.22, delay: 0.18, type: 'triangle', volume: 0.2 },
  ],
  join: [
    { freq: 392, duration: 0.1, type: 'triangle', volume: 0.26 },
    { freq: 523, duration: 0.1, delay: 0.1, type: 'triangle', volume: 0.26 },
    { freq: 659, duration: 0.1, delay: 0.2, type: 'triangle', volume: 0.26 },
    { freq: 784, duration: 0.12, delay: 0.3, type: 'triangle', volume: 0.26 },
    { freq: 1046, duration: 0.32, delay: 0.42, type: 'triangle', volume: 0.28 },
  ],
  coin: [
    { freq: 980, duration: 0.05, type: 'square', volume: 0.16 },
    { freq: 1320, duration: 0.09, delay: 0.05, type: 'square', volume: 0.16 },
  ],
  night: [
    { freq: 196, duration: 0.45, type: 'sawtooth', volume: 0.16 },
    { freq: 147, duration: 0.7, delay: 0.38, type: 'sawtooth', volume: 0.16 },
  ],
  fail: [{ freq: 330, slideTo: 150, duration: 0.5, type: 'sawtooth', volume: 0.18 }],
  eat: [{ freq: 300, slideTo: 440, duration: 0.09, type: 'sine', volume: 0.2 }],
  sleep: [
    { freq: 440, duration: 0.16, type: 'sine', volume: 0.16 },
    { freq: 330, duration: 0.22, delay: 0.18, type: 'sine', volume: 0.16 },
  ],
};

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private volume = 0.22;

  constructor() {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(MUTE_KEY) : null;
      this.muted = saved === '1';
    } catch {
      this.muted = false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // storage unavailable
    }
    if (this.master) this.master.gain.value = muted ? 0 : this.volume;
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.unlock();
    return this.muted;
  }

  unlock(): void {
    if (this.unlocked || this.muted) return;
    try {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      this.unlocked = true;
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.unlocked = false;
    }
  }

  private unlocked = false;

  play(name: SfxName): void {
    if (this.muted) return;
    if (!this.unlocked) this.unlock();
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const notes = SOUNDS[name];
    if (!notes) return;
    const now = ctx.currentTime + 0.01;
    for (const note of notes) {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = note.type ?? 'sine';
        const start = now + (note.delay ?? 0);
        const end = start + note.duration;
        osc.frequency.setValueAtTime(Math.max(20, note.freq), start);
        if (note.slideTo) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, note.slideTo), end);
        }
        const peak = note.volume ?? 0.2;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(end + 0.02);
      } catch {
        // ignore individual note failure
      }
    }
  }
}

export const sfx = new Sfx();
