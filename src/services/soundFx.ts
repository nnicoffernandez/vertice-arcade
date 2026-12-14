class SoundFxEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  playIntro(): void {
    this.playSequence([
      { freq: 440, duration: 0.08, delay: 0, type: 'triangle', gain: 0.08 },
      { freq: 554.37, duration: 0.08, delay: 0.09, type: 'triangle', gain: 0.08 },
      { freq: 659.25, duration: 0.14, delay: 0.18, type: 'triangle', gain: 0.1 },
    ]);
  }

  playOptionsOpen(): void {
    this.playSequence([
      { freq: 587.33, duration: 0.07, delay: 0, type: 'sine', gain: 0.09 },
      { freq: 880, duration: 0.14, delay: 0.07, type: 'sine', gain: 0.1 },
    ]);
  }

  playCountdownTick(urgent = false): void {
    this.playSequence([
      { freq: urgent ? 920 : 660, duration: 0.055, delay: 0, type: 'sine', gain: urgent ? 0.09 : 0.05 },
    ]);
  }

  playReveal(anyCorrect: boolean): void {
    if (anyCorrect) {
      this.playSequence([
        { freq: 523.25, duration: 0.09, delay: 0, type: 'triangle', gain: 0.09 },
        { freq: 659.25, duration: 0.09, delay: 0.09, type: 'triangle', gain: 0.09 },
        { freq: 783.99, duration: 0.18, delay: 0.18, type: 'triangle', gain: 0.11 },
      ]);
    } else {
      this.playSequence([
        { freq: 349.23, duration: 0.12, delay: 0, type: 'sawtooth', gain: 0.05 },
        { freq: 277.18, duration: 0.2, delay: 0.13, type: 'sawtooth', gain: 0.05 },
      ]);
    }
  }

  playPodium(): void {
    this.playSequence([
      { freq: 523.25, duration: 0.1, delay: 0, type: 'triangle', gain: 0.1 },
      { freq: 659.25, duration: 0.1, delay: 0.11, type: 'triangle', gain: 0.1 },
      { freq: 783.99, duration: 0.1, delay: 0.22, type: 'triangle', gain: 0.1 },
      { freq: 1046.5, duration: 0.32, delay: 0.33, type: 'triangle', gain: 0.12 },
    ]);
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.muted) {
      return null;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playSequence(
    notes: Array<{
      freq: number;
      duration: number;
      delay: number;
      type: OscillatorType;
      gain: number;
    }>,
  ): void {
    const ctx = this.getContext();
    if (!ctx) {
      return;
    }
    const baseTime = ctx.currentTime;
    for (const note of notes) {
      try {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = note.type;
        osc.frequency.setValueAtTime(note.freq, baseTime + note.delay);
        amp.gain.setValueAtTime(0.0001, baseTime + note.delay);
        amp.gain.exponentialRampToValueAtTime(note.gain, baseTime + note.delay + 0.015);
        amp.gain.exponentialRampToValueAtTime(0.0001, baseTime + note.delay + note.duration);
        osc.connect(amp);
        amp.connect(ctx.destination);
        osc.start(baseTime + note.delay);
        osc.stop(baseTime + note.delay + note.duration + 0.02);
      } catch {
        // Ignorar errores de contexto de audio antes de gesto del usuario
      }
    }
  }
}

export const soundFx = new SoundFxEngine();
