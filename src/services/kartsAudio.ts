import type { KartItemId, KartVehicleId } from '../shared/karts/types.ts';

class KartsAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private driftNoise: AudioBufferSourceNode | null = null;
  private driftFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;

  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  private muted = false;
  private musicEnabled = true;
  private volume = 0.72;
  private audioUnlocked = false;
  private raceLoopsActive = false;

  unlock(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        this.audioUnlocked = true;
      }).catch(() => {});
    } else {
      this.audioUnlocked = true;
    }
    return true;
  }

  isUnlocked(): boolean {
    return this.audioUnlocked && this.ctx?.state === 'running';
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopMusic();
    } else if (this.raceLoopsActive) {
      this.startMusic();
    }
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncMasterGain();
  }

  getVolume(): number {
    return this.volume;
  }

  startRaceAudio(): void {
    this.raceLoopsActive = true;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (!this.engineOscA) {
      try {
        this.engineGain = ctx.createGain();
        this.engineGain.gain.value = 0.0001;

        this.engineOscA = ctx.createOscillator();
        this.engineOscA.type = 'sawtooth';
        this.engineOscA.frequency.value = 64;

        this.engineOscB = ctx.createOscillator();
        this.engineOscB.type = 'triangle';
        this.engineOscB.frequency.value = 128;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;

        this.engineOscA.connect(filter);
        this.engineOscB.connect(filter);
        filter.connect(this.engineGain);
        this.engineGain.connect(this.masterGain);

        this.engineOscA.start();
        this.engineOscB.start();
      } catch {
        // Ignorar si navegador bloqueó audio antes de gesto
      }
    }

    if (!this.driftNoise) {
      try {
        const bufferSize = ctx.sampleRate * 1;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
        this.driftNoise = ctx.createBufferSource();
        this.driftNoise.buffer = buffer;
        this.driftNoise.loop = true;

        this.driftFilter = ctx.createBiquadFilter();
        this.driftFilter.type = 'bandpass';
        this.driftFilter.frequency.value = 1350;
        this.driftFilter.Q.value = 3.5;

        this.driftGain = ctx.createGain();
        this.driftGain.gain.value = 0.0001;

        this.driftNoise.connect(this.driftFilter);
        this.driftFilter.connect(this.driftGain);
        this.driftGain.connect(this.masterGain);
        this.driftNoise.start();
      } catch {
        // Ignorar errores previos a interacción
      }
    }

    if (this.musicEnabled) {
      this.startMusic();
    }
  }

  updateRaceTelemetry(params: {
    avgSpeedRatio: number;
    anyDrifting: boolean;
    anyBoosting: boolean;
    leadVehicleId?: KartVehicleId;
  }): void {
    if (!this.ctx || !this.engineOscA || !this.engineOscB || !this.engineGain || this.muted) {
      return;
    }

    const now = this.ctx.currentTime;
    const baseHz =
      params.leadVehicleId === 'tanque'
        ? 52
        : params.leadVehicleId === 'agil'
          ? 76
          : params.leadVehicleId === 'velocista'
            ? 68
            : 62;

    const targetFreq =
      baseHz + params.avgSpeedRatio * 96 + (params.anyBoosting ? 38 : 0);

    this.engineOscA.frequency.setTargetAtTime(targetFreq, now, 0.06);
    this.engineOscB.frequency.setTargetAtTime(targetFreq * 1.98, now, 0.06);
    this.engineGain.gain.setTargetAtTime(
      0.032 + params.avgSpeedRatio * 0.045,
      now,
      0.08,
    );

    if (this.driftGain) {
      this.driftGain.gain.setTargetAtTime(
        params.anyDrifting ? 0.045 : 0.0001,
        now,
        0.04,
      );
    }
  }

  stopRaceAudio(): void {
    this.raceLoopsActive = false;
    this.stopMusic();

    if (this.engineOscA) {
      try {
        this.engineOscA.stop();
        this.engineOscA.disconnect();
      } catch {}
      this.engineOscA = null;
    }
    if (this.engineOscB) {
      try {
        this.engineOscB.stop();
        this.engineOscB.disconnect();
      } catch {}
      this.engineOscB = null;
    }
    if (this.engineGain) {
      this.engineGain.disconnect();
      this.engineGain = null;
    }
    if (this.driftNoise) {
      try {
        this.driftNoise.stop();
        this.driftNoise.disconnect();
      } catch {}
      this.driftNoise = null;
    }
    if (this.driftGain) {
      this.driftGain.disconnect();
      this.driftGain = null;
    }
    this.driftFilter = null;
  }

  playCountdownBeep(isGo: boolean): void {
    if (isGo) {
      this.playNotes([
        { freq: 587.33, duration: 0.1, delay: 0, type: 'triangle', gain: 0.14 },
        { freq: 880, duration: 0.34, delay: 0.08, type: 'sawtooth', gain: 0.13 },
      ]);
    } else {
      this.playNotes([
        { freq: 440, duration: 0.14, delay: 0, type: 'triangle', gain: 0.11 },
      ]);
    }
  }

  playBoost(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.28);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch {}
  }

  playItemPickup(): void {
    this.playNotes([
      { freq: 659.25, duration: 0.06, delay: 0, type: 'sine', gain: 0.1 },
      { freq: 783.99, duration: 0.06, delay: 0.06, type: 'sine', gain: 0.1 },
      { freq: 1046.5, duration: 0.14, delay: 0.12, type: 'triangle', gain: 0.12 },
    ]);
  }

  playItemUse(item: KartItemId): void {
    if (item === 'nitro') {
      this.playBoost();
    } else if (item === 'shield') {
      this.playNotes([
        { freq: 493.88, duration: 0.12, delay: 0, type: 'sine', gain: 0.1 },
        { freq: 739.99, duration: 0.22, delay: 0.08, type: 'sine', gain: 0.11 },
      ]);
    } else if (item === 'oil') {
      this.playNotes([
        { freq: 320, duration: 0.09, delay: 0, type: 'triangle', gain: 0.09 },
        { freq: 210, duration: 0.15, delay: 0.08, type: 'sine', gain: 0.09 },
      ]);
    } else if (item === 'pulse') {
      this.playNotes([
        { freq: 740, duration: 0.07, delay: 0, type: 'square', gain: 0.08 },
        { freq: 520, duration: 0.13, delay: 0.06, type: 'sawtooth', gain: 0.08 },
      ]);
    }
  }

  playShieldBlock(): void {
    this.playNotes([
      { freq: 987.77, duration: 0.08, delay: 0, type: 'triangle', gain: 0.11 },
      { freq: 1318.5, duration: 0.16, delay: 0.06, type: 'sine', gain: 0.11 },
    ]);
  }

  playImpact(): void {
    this.playNotes([
      { freq: 140, duration: 0.12, delay: 0, type: 'square', gain: 0.1 },
      { freq: 92, duration: 0.14, delay: 0.04, type: 'triangle', gain: 0.11 },
    ]);
  }

  playOilSpin(): void {
    this.playNotes([
      { freq: 620, duration: 0.09, delay: 0, type: 'sine', gain: 0.09 },
      { freq: 420, duration: 0.11, delay: 0.08, type: 'sine', gain: 0.09 },
      { freq: 290, duration: 0.16, delay: 0.18, type: 'sine', gain: 0.09 },
    ]);
  }

  playLap(isFinalLap: boolean): void {
    if (isFinalLap) {
      this.playNotes([
        { freq: 587.33, duration: 0.09, delay: 0, type: 'triangle', gain: 0.11 },
        { freq: 739.99, duration: 0.09, delay: 0.09, type: 'triangle', gain: 0.11 },
        { freq: 880, duration: 0.1, delay: 0.18, type: 'triangle', gain: 0.12 },
        { freq: 1174.66, duration: 0.25, delay: 0.28, type: 'triangle', gain: 0.13 },
      ]);
    } else {
      this.playNotes([
        { freq: 523.25, duration: 0.08, delay: 0, type: 'triangle', gain: 0.1 },
        { freq: 783.99, duration: 0.18, delay: 0.09, type: 'triangle', gain: 0.11 },
      ]);
    }
  }

  playFinish(): void {
    this.playNotes([
      { freq: 523.25, duration: 0.1, delay: 0, type: 'triangle', gain: 0.12 },
      { freq: 659.25, duration: 0.1, delay: 0.1, type: 'triangle', gain: 0.12 },
      { freq: 783.99, duration: 0.1, delay: 0.2, type: 'triangle', gain: 0.12 },
      { freq: 1046.5, duration: 0.34, delay: 0.3, type: 'triangle', gain: 0.14 },
    ]);
  }

  playPodiumFanfare(): void {
    this.playNotes([
      { freq: 523.25, duration: 0.12, delay: 0, type: 'triangle', gain: 0.12 },
      { freq: 659.25, duration: 0.12, delay: 0.13, type: 'triangle', gain: 0.12 },
      { freq: 783.99, duration: 0.12, delay: 0.26, type: 'triangle', gain: 0.12 },
      { freq: 1046.5, duration: 0.22, delay: 0.39, type: 'triangle', gain: 0.13 },
      { freq: 880, duration: 0.12, delay: 0.63, type: 'triangle', gain: 0.12 },
      { freq: 1046.5, duration: 0.45, delay: 0.77, type: 'triangle', gain: 0.14 },
    ]);
  }

  private startMusic(): void {
    if (this.musicTimer) return;
    // Progresión arcade energética en La menor / Do mayor (sin derechos de autor)
    const bassPattern = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
    const leadPattern = [440, 523.25, 659.25, 587.33, 523.25, 659.25, 783.99, 659.25];

    this.musicTimer = setInterval(() => {
      if (!this.raceLoopsActive || this.muted || !this.musicEnabled) {
        return;
      }
      const step = this.musicStep % bassPattern.length;
      this.musicStep += 1;
      const bass = bassPattern[step];
      const lead = leadPattern[(step * 2 + (step % 3)) % leadPattern.length];
      this.playNotes([
        { freq: bass, duration: 0.14, delay: 0, type: 'triangle', gain: 0.045 },
        ...(step % 2 === 0
          ? [{ freq: lead, duration: 0.11, delay: 0.02, type: 'sine' as OscillatorType, gain: 0.032 }]
          : []),
      ]);
    }, 210);
  }

  private stopMusic(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this.syncMasterGain();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        this.audioUnlocked = true;
      }).catch(() => {});
    } else {
      this.audioUnlocked = true;
    }
    return this.ctx;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(
      this.muted ? 0.0001 : this.volume,
      this.ctx.currentTime,
      0.03,
    );
  }

  private playNotes(
    notes: Array<{
      freq: number;
      duration: number;
      delay: number;
      type: OscillatorType;
      gain: number;
    }>,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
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
        amp.connect(this.masterGain);
        osc.start(baseTime + note.delay);
        osc.stop(baseTime + note.delay + note.duration + 0.02);
      } catch {}
    }
  }
}

export const kartsAudio = new KartsAudioEngine();
