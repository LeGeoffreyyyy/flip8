const SOUND_PREF_KEY = 'flip7_sound_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(SOUND_PREF_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    try {
      localStorage.setItem(SOUND_PREF_KEY, next ? '1' : '0');
    } catch {
      // ignore storage failure
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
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

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delaySec = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public cardFlip(): void {
    this.playTone(340, 0.06, 'triangle', 0.06, 0);
    this.playTone(520, 0.07, 'sine', 0.05, 0.03);
  }

  public stay(): void {
    this.playTone(440, 0.12, 'sine', 0.07, 0);
    this.playTone(554.37, 0.18, 'sine', 0.07, 0.08);
  }

  public bust(): void {
    this.playTone(220, 0.16, 'sawtooth', 0.055, 0);
    this.playTone(165, 0.26, 'sawtooth', 0.05, 0.11);
  }

  public freeze(): void {
    this.playTone(880, 0.12, 'sine', 0.05, 0);
    this.playTone(1174.66, 0.2, 'sine', 0.05, 0.07);
  }

  public secondChance(): void {
    this.playTone(523.25, 0.12, 'triangle', 0.07, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.07, 0.08);
    this.playTone(783.99, 0.2, 'triangle', 0.07, 0.16);
  }

  public flip7Fanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.24, 'triangle', 0.08, i * 0.085);
    });
  }

  public reactionPop(): void {
    this.playTone(620, 0.06, 'sine', 0.04, 0);
  }
}

export const soundEngine = new SoundEngine();
