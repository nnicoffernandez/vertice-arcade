import type { CoopSoundEvent } from '../../shared/coop/types.ts';

class CoopAudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  play(type: CoopSoundEvent): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    if (type === 'jump') {
      this.tone(ctx, 'triangle', 260, 480, 0.09, 0.11, t);
    } else if (type === 'land') {
      this.tone(ctx, 'sine', 120, 75, 0.05, 0.07, t);
    } else if (type === 'button') {
      this.tone(ctx, 'square', 520, 680, 0.06, 0.07, t);
    } else if (type === 'gate') {
      this.tone(ctx, 'sawtooth', 180, 260, 0.12, 0.06, t);
    } else if (type === 'key') {
      this.tone(ctx, 'sine', 660, 880, 0.09, 0.14, t);
      this.tone(ctx, 'sine', 990, 1320, 0.12, 0.12, t + 0.06);
    } else if (type === 'bounce') {
      this.tone(ctx, 'sine', 220, 690, 0.16, 0.12, t);
    } else if (type === 'death') {
      this.tone(ctx, 'sawtooth', 260, 95, 0.22, 0.11, t);
    } else if (type === 'clear') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        this.tone(ctx, 'triangle', freq, freq, 0.16, 0.13, t + idx * 0.08);
      });
    }
  }

  private tone(
    ctx: AudioContext,
    wave: OscillatorType,
    startFreq: number,
    endFreq: number,
    durSec: number,
    peakGain: number,
    startTime: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), startTime + durSec);
    }
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durSec + 0.02);
  }
}

export const coopAudio = new CoopAudioManager();
