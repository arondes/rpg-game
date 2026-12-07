import type { ElementType } from '../game/types';

const MUTE_STORAGE_KEY = 'ashen_frontier_muted_v1';
const BGM_STORAGE_KEY = 'ashen_frontier_bgm_v1';

class SfxEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmEnabled = true;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  constructor() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        this.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
        const savedBgm = window.localStorage.getItem(BGM_STORAGE_KEY);
        if (savedBgm !== null) this.bgmEnabled = savedBgm === '1';
      } catch {
        // ignore storage errors
      }
    }
  }

  private persistFlags(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? '1' : '0');
      window.localStorage.setItem(BGM_STORAGE_KEY, this.bgmEnabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    this.persistFlags();
    if (val) this.stopBgm();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    this.persistFlags();
    if (!this.bgmEnabled) this.stopBgm();
    return this.bgmEnabled;
  }

  public startBgm(mode: 'map' | 'battle' = 'map'): void {
    if (typeof window === 'undefined' || this.muted || !this.bgmEnabled) return;
    if (this.bgmTimer !== null) return;
    const mapNotes = [220, 261.63, 293.66, 329.63, 293.66, 261.63, 246.94, 196];
    const battleNotes = [220, 220, 261.63, 329.63, 246.94, 293.66, 349.23, 329.63];

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.bgmEnabled) return;
      const ctx = this.ensureCtx();
      if (!ctx || ctx.state !== 'running') return;
      const seq = mode === 'battle' ? battleNotes : mapNotes;
      const freq = seq[this.bgmStep % seq.length];
      this.bgmStep += 1;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.016, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      } catch {
        // ignore audio errors
      }
    }, 460);
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'square',
    gainVal = 0.08,
    delay = 0
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freq), now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore autoplay block
    }
  }

  public playStep(): void {
    this.tone(140, 95, 0.055, 'triangle', 0.05);
  }

  public playSlash(): void {
    this.tone(420, 110, 0.11, 'sawtooth', 0.08);
    this.tone(240, 80, 0.09, 'square', 0.05, 0.02);
  }

  public playCrit(): void {
    this.tone(620, 140, 0.14, 'sawtooth', 0.11);
    this.tone(880, 440, 0.15, 'square', 0.08, 0.04);
  }

  public playHit(): void {
    this.tone(170, 55, 0.13, 'sawtooth', 0.09);
  }

  public playBlock(): void {
    this.tone(360, 520, 0.09, 'triangle', 0.08);
    this.tone(540, 680, 0.08, 'sine', 0.06, 0.04);
  }

  public playHeal(): void {
    this.tone(440, 660, 0.12, 'sine', 0.07);
    this.tone(660, 880, 0.16, 'sine', 0.07, 0.08);
  }

  public playSpell(element?: ElementType | null): void {
    if (element === 'fire') {
      this.tone(260, 90, 0.22, 'sawtooth', 0.09);
      this.tone(480, 160, 0.18, 'triangle', 0.06, 0.03);
    } else if (element === 'ice') {
      this.tone(920, 540, 0.16, 'triangle', 0.07);
      this.tone(1240, 760, 0.12, 'sine', 0.05, 0.05);
    } else if (element === 'lightning') {
      this.tone(820, 180, 0.09, 'square', 0.08);
      this.tone(980, 220, 0.08, 'sawtooth', 0.07, 0.05);
    } else if (element === 'holy') {
      this.tone(523, 784, 0.14, 'sine', 0.07);
      this.tone(784, 1046, 0.2, 'triangle', 0.07, 0.07);
    } else {
      this.tone(340, 190, 0.16, 'triangle', 0.08);
    }
  }

  public playStagger(): void {
    this.tone(520, 220, 0.14, 'square', 0.09);
    this.tone(740, 980, 0.16, 'triangle', 0.08, 0.06);
  }

  public playPickup(): void {
    this.tone(587, 880, 0.09, 'square', 0.06);
    this.tone(880, 1174, 0.12, 'square', 0.06, 0.07);
  }

  public playVictory(): void {
    this.tone(523, 523, 0.11, 'square', 0.07, 0);
    this.tone(659, 659, 0.11, 'square', 0.07, 0.11);
    this.tone(784, 784, 0.11, 'square', 0.07, 0.22);
    this.tone(1046, 1046, 0.28, 'triangle', 0.09, 0.34);
  }

  public playDefeat(): void {
    this.tone(330, 277, 0.18, 'sawtooth', 0.07, 0);
    this.tone(262, 196, 0.24, 'sawtooth', 0.07, 0.18);
    this.tone(175, 110, 0.36, 'triangle', 0.08, 0.42);
  }
}

export const sfx = new SfxEngine();
