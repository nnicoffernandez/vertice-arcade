import type { Racing3DVehicleDefinition } from '../shared/racing3d/vehicles.ts';

class Racing3dAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;

  private driftNoiseSrc: AudioBufferSourceNode | null = null;
  private driftNoiseBuffer: AudioBuffer | null = null;
  private driftFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;

  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  private muted = false;
  private masterVolume = 0.78;
  private sfxVolume = 0.85;
  private musicVolume = 0.36;
  private unlocked = false;
  private raceRunning = false;

  private getOrCreateDriftBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.driftNoiseBuffer) return this.driftNoiseBuffer;
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.driftNoiseBuffer = buffer;
    return buffer;
  }

  unlock(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();

        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.syncGains();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.getOrCreateDriftBuffer();
      this.unlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    this.syncGains();
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.syncGains();
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    this.syncGains();
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    this.syncGains();
  }

  private syncGains(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.03);
  }

  startRaceAudio(): void {
    if (!this.unlock() || !this.ctx || !this.sfxGain || this.raceRunning) return;
    this.raceRunning = true;

    // Motor bicapa continuo
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.03;
    const engFilter = this.ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 460;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 62;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 124;

    this.engineOsc1.connect(engFilter);
    this.engineOsc2.connect(engFilter);
    engFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Ruido de derrape / asfalto (buffer pre-generado en cache)
    const buffer = this.getOrCreateDriftBuffer();
    if (buffer) {
      this.driftNoiseSrc = this.ctx.createBufferSource();
      this.driftNoiseSrc.buffer = buffer;
      this.driftNoiseSrc.loop = true;

    this.driftFilter = this.ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.value = 1150;
    this.driftFilter.Q.value = 3.2;

    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 0;

    this.driftNoiseSrc.connect(this.driftFilter);
    this.driftFilter.connect(this.driftGain);
      this.driftGain.connect(this.sfxGain);
      this.driftNoiseSrc.start();
    }

    // Base rítmica electrónica sutil para carreras
    const bassNotes = [55, 55, 65.4, 73.4, 55, 55, 82.4, 73.4];
    const leadNotes = [220, 0, 261.6, 329.6, 293.6, 0, 329.6, 392];
    this.musicStep = 0;
    this.musicTimer = setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.musicVolume <= 0.01) return;
      const now = this.ctx.currentTime;
      const idx = this.musicStep % bassNotes.length;
      this.musicStep += 1;

      const bass = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(bassNotes[idx], now);
      bGain.gain.setValueAtTime(0.11, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      bass.connect(bGain);
      bGain.connect(this.musicGain);
      bass.start(now);
      bass.stop(now + 0.2);

      const leadFreq = leadNotes[idx];
      if (leadFreq > 0) {
        const lead = this.ctx.createOscillator();
        const lGain = this.ctx.createGain();
        lead.type = 'triangle';
        lead.frequency.setValueAtTime(leadFreq, now);
        lGain.gain.setValueAtTime(0.055, now);
        lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        lead.connect(lGain);
        lGain.connect(this.musicGain);
        lead.start(now);
        lead.stop(now + 0.18);
      }
    }, 210);
  }

  updateRaceTelemetry(params: {
    avgSpeedRatio: number;
    anyDrifting: boolean;
    anyTurbo: boolean;
    timbre?: Racing3DVehicleDefinition['engineTimbre'];
  }): void {
    if (!this.ctx || !this.raceRunning) return;
    const now = this.ctx.currentTime;
    const timbreBase =
      params.timbre === 'v8_deep'
        ? 48
        : params.timbre === 'v12_hyper'
          ? 86
          : params.timbre === 'v10_high'
            ? 78
            : params.timbre === 'i4_turbo'
              ? 68
              : 62;

    const rpmHz = timbreBase + params.avgSpeedRatio * 125 + (params.anyTurbo ? 28 : 0);
    this.engineOsc1?.frequency.setTargetAtTime(rpmHz, now, 0.06);
    this.engineOsc2?.frequency.setTargetAtTime(rpmHz * 1.98, now, 0.06);
    this.engineGain?.gain.setTargetAtTime(
      0.032 + params.avgSpeedRatio * 0.045 + (params.anyTurbo ? 0.025 : 0),
      now,
      0.08,
    );

    if (this.driftGain && this.driftFilter) {
      this.driftFilter.frequency.setTargetAtTime(params.anyDrifting ? 1380 : 900, now, 0.05);
      this.driftGain.gain.setTargetAtTime(params.anyDrifting ? 0.065 : 0, now, 0.04);
    }
  }

  stopRaceAudio(): void {
    this.raceRunning = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.driftNoiseSrc?.stop();
    } catch {
      // Ignorar si ya estaban detenidos
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.driftNoiseSrc = null;
    this.driftFilter = null;
    this.driftGain = null;
  }

  playCountdownBeep(isGo: boolean): void {
    if (!this.unlock() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isGo ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    gain.gain.setValueAtTime(isGo ? 0.22 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.42 : 0.22));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.44 : 0.24));
  }

  playBoostChime(): void {
    if (!this.unlock() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.22);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  playCollisionImpact(): void {
    if (!this.unlock() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playLapChime(isFinalLap = false): void {
    if (!this.unlock() || !this.ctx || !this.sfxGain) return;
    const notes = isFinalLap ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = this.ctx.currentTime + i * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  playFinishFanfare(): void {
    if (!this.unlock() || !this.ctx || !this.sfxGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = this.ctx.currentTime + i * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.13, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }
}

export const racing3dAudio = new Racing3dAudioEngine();
