import crypto from 'node:crypto';
import {
  clampCarToTrackCorridor,
  createGridCarEntity,
  resolveCarToCarCollisions3D,
  stepSingleCarPhysics,
  syncCarSpeedStats,
  toCarSnapshot,
  updateCheckpointsAndLaps3D,
  type CarPhysicsEntity,
} from '../src/shared/racing3d/physics.ts';
import { getRacing3DTrackById, type Racing3DTrackDefinition } from '../src/shared/racing3d/tracks.ts';
import {
  DEFAULT_RACING3D_CONFIG,
  type Racing3DColorId,
  type Racing3DDecalId,
  type Racing3DCaliperColorId,
  type Racing3DEventNotice,
  type Racing3DFrameState,
  type Racing3DGraphicsQuality,
  type Racing3DInputPayload,
  type Racing3DLapCount,
  type Racing3DMatchPhase,
  type Racing3DPaintFinishId,
  type Racing3DPlayerSetup,
  type Racing3DPublicState,
  type Racing3DRaceConfig,
  type Racing3DRimColorId,
  type Racing3DRimStyleId,
  type Racing3DSpoilerId,
  type Racing3DStandingRow,
  type Racing3DTrackId,
  type Racing3DVehicleId,
  type Racing3DWindowTintId,
} from '../src/shared/racing3d/types.ts';
import {
  getRacing3DColorById,
  getRacing3DVehicleById,
  RACING3D_CALIPERS,
  RACING3D_COLORS,
  RACING3D_DECALS,
  RACING3D_FINISHES,
  RACING3D_RIM_COLORS,
  RACING3D_RIM_STYLES,
  RACING3D_SPOILERS,
  RACING3D_VEHICLES,
  RACING3D_WINDOW_TINTS,
} from '../src/shared/racing3d/vehicles.ts';
import type { Player } from '../src/shared/types.ts';

const SIM_HZ = 30;
const SIM_SUBSTEPS = 3;
const SIM_DT = 1 / SIM_HZ;
const SUBSTEP_DT = SIM_DT / SIM_SUBSTEPS;
const SIM_TICK_MS = 1000 / SIM_HZ;

export interface Racing3dTimingOptions {
  trackIntroMs?: number;
  countdownMs?: number;
  finishGraceMs?: number;
  soloFinishDelayMs?: number;
}

const LOBBY_TO_RACING_COLOR: Record<string, Racing3DColorId> = {
  amber: 'amarillo-solar',
  sky: 'azul-cobalto',
  emerald: 'verde-esmeralda',
  rose: 'rojo-corsa',
  violet: 'violeta-neon',
  orange: 'naranja-magma',
  teal: 'cian-electrico',
  lime: 'verde-racing',
};

interface InternalSetup {
  playerId: string;
  nickname: string;
  emblem: string;
  isHost: boolean;
  connected: boolean;
  vehicleId: Racing3DVehicleId;
  colorId: Racing3DColorId;
  finishId: Racing3DPaintFinishId;
  rimStyleId: Racing3DRimStyleId;
  rimColorId: Racing3DRimColorId;
  caliperColorId: Racing3DCaliperColorId;
  spoilerId: Racing3DSpoilerId;
  decalId: Racing3DDecalId;
  windowTintId: Racing3DWindowTintId;
  ready: boolean;
}

export class Racing3dMatchEngine {
  private matchId: string;
  private phase: Racing3DMatchPhase = 'GARAGE';
  private config: Racing3DRaceConfig;
  private phaseStartedAt = Date.now();
  private phaseEndsAt: number | null = null;
  private tickCount = 0;
  private raceElapsedMs = 0;
  private finishGraceEndsAt: number | null = null;
  private finishOrderRef = { value: 0 };

  private setups = new Map<string, InternalSetup>();
  private cars: CarPhysicsEntity[] = [];
  private standings: Racing3DStandingRow[] = [];
  private recentEvents: Racing3DEventNotice[] = [];
  private lastInputSeq = new Map<string, number>();

  private phaseTimer: ReturnType<typeof setTimeout> | null = null;
  private simTimer: ReturnType<typeof setTimeout> | null = null;
  private simClockStartPerfMs = 0;
  private finishGraceTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  private readonly trackIntroMs: number;
  private readonly countdownMs: number;
  private readonly finishGraceMs: number;
  private readonly soloFinishDelayMs: number;
  private readonly onStateChanged: (state: Racing3DPublicState) => void;
  private readonly onFrameTick: (frame: Racing3DFrameState) => void;

  constructor(options: {
    players: readonly Player[];
    timings?: Racing3dTimingOptions;
    onStateChanged: (state: Racing3DPublicState) => void;
    onFrameTick: (frame: Racing3DFrameState) => void;
  }) {
    this.matchId = crypto.randomUUID();
    this.config = { ...DEFAULT_RACING3D_CONFIG };
    this.trackIntroMs = options.timings?.trackIntroMs ?? 2500;
    this.countdownMs = options.timings?.countdownMs ?? 3300;
    this.finishGraceMs = options.timings?.finishGraceMs ?? 15000;
    this.soloFinishDelayMs = options.timings?.soloFinishDelayMs ?? 1400;
    this.onStateChanged = options.onStateChanged;
    this.onFrameTick = options.onFrameTick;

    this.syncPlayers(options.players);
  }

  syncPlayers(players: readonly Player[]): void {
    const activeIds = new Set(players.map((p) => p.id));

    for (const id of [...this.setups.keys()]) {
      if (!activeIds.has(id)) {
        this.setups.delete(id);
      }
    }

    players.forEach((p, idx) => {
      const existing = this.setups.get(p.id);
      if (existing) {
        existing.nickname = p.nickname;
        existing.emblem = p.emblem;
        existing.isHost = p.isHost;
        existing.connected = p.connected;
      } else {
        const vehicle = RACING3D_VEHICLES[idx % RACING3D_VEHICLES.length];
        const preferredColor =
          LOBBY_TO_RACING_COLOR[p.colorId] ??
          RACING3D_COLORS[idx % RACING3D_COLORS.length].id;
        this.setups.set(p.id, {
          playerId: p.id,
          nickname: p.nickname,
          emblem: p.emblem,
          isHost: p.isHost,
          connected: p.connected,
          vehicleId: vehicle.id,
          colorId: preferredColor,
          finishId: 'metalizado',
          rimStyleId: 'cinco-radios',
          rimColorId: RACING3D_RIM_COLORS[idx % RACING3D_RIM_COLORS.length].id,
          caliperColorId: 'rojo',
          spoilerId: 'serie',
          decalId: idx % 2 === 0 ? 'franja-doble' : 'ninguna',
          windowTintId: 'oscuro',
          ready: false,
        });
      }
    });

    if (this.cars.length > 0) {
      for (const car of this.cars) {
        const p = players.find((item) => item.id === car.playerId);
        if (p) {
          car.nickname = p.nickname;
          car.connected = p.connected;
          if (!p.connected) {
            car.input = {
              steer: 0,
              throttle: false,
              brake: false,
              drift: false,
              turbo: false,
              recover: false,
              seq: car.input.seq,
            };
          }
        } else {
          car.connected = false;
        }
      }
    }

    this.emitPublicState();
  }

  updatePlayerSetup(
    playerId: string,
    payload: {
      vehicleId?: Racing3DVehicleId;
      colorId?: Racing3DColorId;
      finishId?: Racing3DPaintFinishId;
      rimStyleId?: Racing3DRimStyleId;
      rimColorId?: Racing3DRimColorId;
      caliperColorId?: Racing3DCaliperColorId;
      spoilerId?: Racing3DSpoilerId;
      decalId?: Racing3DDecalId;
      windowTintId?: Racing3DWindowTintId;
      ready?: boolean;
    },
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'GARAGE') {
      return { ok: false, error: 'La carrera ya comenzó. Esperá al próximo evento.' };
    }
    const setup = this.setups.get(playerId);
    if (!setup) {
      return { ok: false, error: 'Tu perfil no está registrado en el garaje.' };
    }

    if (payload.vehicleId) {
      const found = RACING3D_VEHICLES.find((v) => v.id === payload.vehicleId);
      if (!found) {
        return { ok: false, error: 'El automóvil elegido no es válido.' };
      }
      setup.vehicleId = found.id;
    }

    if (payload.colorId) {
      const foundColor = RACING3D_COLORS.find((c) => c.id === payload.colorId);
      if (!foundColor) {
        return { ok: false, error: 'La pintura elegida no es válida.' };
      }
      setup.colorId = foundColor.id;
    }

    if (payload.finishId) {
      const foundFinish = RACING3D_FINISHES.find((f) => f.id === payload.finishId);
      if (foundFinish) {
        setup.finishId = foundFinish.id;
      }
    }

    if (payload.rimStyleId) {
      const foundStyle = RACING3D_RIM_STYLES.find((s) => s.id === payload.rimStyleId);
      if (foundStyle) {
        setup.rimStyleId = foundStyle.id;
      }
    }

    if (payload.rimColorId) {
      const foundRim = RACING3D_RIM_COLORS.find((r) => r.id === payload.rimColorId);
      if (!foundRim) {
        return { ok: false, error: 'El acabado de llantas no es válido.' };
      }
      setup.rimColorId = foundRim.id;
    }

    if (payload.caliperColorId) {
      const foundCaliper = RACING3D_CALIPERS.find((c) => c.id === payload.caliperColorId);
      if (foundCaliper) {
        setup.caliperColorId = foundCaliper.id;
      }
    }

    if (payload.spoilerId) {
      const foundSpoiler = RACING3D_SPOILERS.find((s) => s.id === payload.spoilerId);
      if (foundSpoiler) {
        setup.spoilerId = foundSpoiler.id;
      }
    }

    if (payload.decalId) {
      const foundDecal = RACING3D_DECALS.find((d) => d.id === payload.decalId);
      if (!foundDecal) {
        return { ok: false, error: 'La calcomanía elegida no es válida.' };
      }
      setup.decalId = foundDecal.id;
    }

    if (payload.windowTintId) {
      const foundTint = RACING3D_WINDOW_TINTS.find((t) => t.id === payload.windowTintId);
      if (foundTint) {
        setup.windowTintId = foundTint.id;
      }
    }

    if (typeof payload.ready === 'boolean') {
      setup.ready = payload.ready;
    }

    this.emitPublicState();
    return { ok: true };
  }

  updateConfig(partial: Partial<Racing3DRaceConfig>): { ok: true } | { ok: false; error: string } {
    if (partial.trackId) {
      if (this.phase !== 'GARAGE') {
        return { ok: false, error: 'Solo podés cambiar el circuito desde el Garaje.' };
      }
      const track = getRacing3DTrackById(partial.trackId);
      this.config.trackId = track.id;
    }

    if (typeof partial.laps === 'number') {
      if (this.phase !== 'GARAGE') {
        return { ok: false, error: 'Solo podés cambiar las vueltas desde el Garaje.' };
      }
      const validLaps: Racing3DLapCount[] = [2, 3, 4, 5];
      if (!validLaps.includes(partial.laps as Racing3DLapCount)) {
        return { ok: false, error: 'Cantidad de vueltas no válida (2 a 5).' };
      }
      this.config.laps = partial.laps as Racing3DLapCount;
    }

    if (partial.graphicsQuality) {
      const validQualities: Racing3DGraphicsQuality[] = ['bajo', 'medio', 'alto'];
      if (!validQualities.includes(partial.graphicsQuality)) {
        return { ok: false, error: 'Calidad gráfica no válida.' };
      }
      this.config.graphicsQuality = partial.graphicsQuality;
    }

    this.emitPublicState();
    return { ok: true };
  }

  startRace(): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'GARAGE') {
      return { ok: false, error: 'La carrera ya está en curso.' };
    }
    const connectedSetups = [...this.setups.values()].filter((s) => s.connected);
    if (connectedSetups.length < 1) {
      return { ok: false, error: 'Se necesita al menos 1 piloto conectado para largar.' };
    }

    this.clearTimers();
    const track = getRacing3DTrackById(this.config.trackId);
    this.tickCount = 0;
    this.raceElapsedMs = 0;
    this.finishGraceEndsAt = null;
    this.finishOrderRef = { value: 0 };
    this.standings = [];
    this.recentEvents = [];
    this.lastInputSeq.clear();

    this.cars = connectedSetups.map((s, slotIndex) =>
      createGridCarEntity({
        playerId: s.playerId,
        nickname: s.nickname,
        connected: s.connected,
        vehicleId: s.vehicleId,
        colorId: s.colorId,
        colorHex: getRacing3DColorById(s.colorId).hex,
        finishId: s.finishId,
        rimStyleId: s.rimStyleId,
        rimColorId: s.rimColorId,
        caliperColorId: s.caliperColorId,
        spoilerId: s.spoilerId,
        decalId: s.decalId,
        windowTintId: s.windowTintId,
        slotIndex,
        track,
      }),
    );

    this.phase = 'TRACK_INTRO';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.trackIntroMs;
    this.emitPublicState();
    this.emitFrame();

    this.phaseTimer = setTimeout(() => {
      if (this.disposed) return;
      this.enterCountdown();
    }, this.trackIntroMs);

    return { ok: true };
  }

  playAgain(keepSettings = true): { ok: true } | { ok: false; error: string } {
    this.clearTimers();
    this.matchId = crypto.randomUUID();
    this.phase = 'GARAGE';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.tickCount = 0;
    this.raceElapsedMs = 0;
    this.finishGraceEndsAt = null;
    this.cars = [];
    this.standings = [];
    this.recentEvents = [];
    this.lastInputSeq.clear();

    if (!keepSettings) {
      this.config = { ...DEFAULT_RACING3D_CONFIG };
    }
    for (const s of this.setups.values()) {
      s.ready = false;
    }

    this.emitPublicState();
    return { ok: true };
  }

  receiveInput(playerId: string, raw: Racing3DInputPayload): boolean {
    if (!raw || typeof raw !== 'object') return false;
    const car = this.cars.find((c) => c.playerId === playerId);
    if (!car) return false;

    const seq = typeof raw.seq === 'number' && Number.isFinite(raw.seq) ? raw.seq : 0;
    const prevSeq = this.lastInputSeq.get(playerId) ?? -1;
    if (seq > 0 && seq < prevSeq) {
      return false;
    }
    if (seq > 0) {
      this.lastInputSeq.set(playerId, seq);
    }

    const steer =
      typeof raw.steer === 'number' && Number.isFinite(raw.steer)
        ? Math.max(-1, Math.min(1, raw.steer))
        : 0;

    car.input = {
      steer,
      throttle: Boolean(raw.throttle),
      brake: Boolean(raw.brake),
      drift: Boolean(raw.drift),
      turbo: Boolean(raw.turbo),
      recover: Boolean(raw.recover),
      seq,
    };
    return true;
  }

  getPublicState(): Racing3DPublicState {
    const setups: Racing3DPlayerSetup[] = [...this.setups.values()].map((s) => ({
      playerId: s.playerId,
      nickname: s.nickname,
      emblem: s.emblem,
      isHost: s.isHost,
      connected: s.connected,
      vehicleId: s.vehicleId,
      colorId: s.colorId,
      colorHex: getRacing3DColorById(s.colorId).hex,
      finishId: s.finishId,
      rimStyleId: s.rimStyleId,
      rimColorId: s.rimColorId,
      caliperColorId: s.caliperColorId,
      spoilerId: s.spoilerId,
      decalId: s.decalId,
      windowTintId: s.windowTintId,
      ready: s.ready,
    }));

    const connectedCount = setups.filter((s) => s.connected).length;
    const readyCount = setups.filter((s) => s.connected && s.ready).length;

    return {
      matchId: this.matchId,
      phase: this.phase,
      serverNow: Date.now(),
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      config: { ...this.config },
      setups,
      standings: this.standings,
      allPlayersReady: connectedCount > 0 && readyCount === connectedCount,
      readyCount,
      connectedCount,
      recentEvents: this.recentEvents,
    };
  }

  getFrameState(): Racing3DFrameState {
    return {
      matchId: this.matchId,
      phase: this.phase,
      tick: this.tickCount,
      simTimeMs: Number(this.raceElapsedMs.toFixed(3)),
      serverNow: Date.now(),
      raceElapsedMs: Math.round(this.raceElapsedMs),
      finishGraceEndsAt: this.finishGraceEndsAt,
      cars: this.cars.map((c) => toCarSnapshot(c, this.raceElapsedMs)),
      recentEvents: this.recentEvents,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimers();
  }

  private enterCountdown(): void {
    this.phase = 'COUNTDOWN';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.countdownMs;
    this.emitPublicState();
    this.emitFrame();

    this.phaseTimer = setTimeout(() => {
      if (this.disposed) return;
      this.enterRacing();
    }, this.countdownMs);
  }

  private enterRacing(): void {
    this.phase = 'RACING';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.tickCount = 0;
    this.raceElapsedMs = 0;
    this.simClockStartPerfMs = performance.now();

    for (const car of this.cars) {
      car.lapStartedAtMs = 0;
    }

    this.emitPublicState();
    this.emitFrame();

    const track = getRacing3DTrackById(this.config.trackId);
    const scheduleNext = () => {
      if (this.disposed || this.phase !== 'RACING') return;
      const nowPerf = performance.now();
      const targetNextTickAt = this.simClockStartPerfMs + (this.tickCount + 1) * SIM_TICK_MS;
      const delay = Math.max(1, Math.round(targetNextTickAt - nowPerf));
      this.simTimer = setTimeout(() => {
        if (this.disposed || this.phase !== 'RACING') return;
        const wakePerf = performance.now();
        const elapsed = wakePerf - this.simClockStartPerfMs;
        let steps = 0;
        while (
          elapsed + 1.5 >= (this.tickCount + 1) * SIM_TICK_MS &&
          steps < 3 &&
          this.phase === 'RACING' &&
          !this.disposed
        ) {
          this.stepSimulation(track);
          steps += 1;
        }
        // Si hubo una pausa prolongada del sistema, reajustar origen del reloj sin teletransportar la física
        if (steps === 3 && wakePerf - this.simClockStartPerfMs > (this.tickCount + 2) * SIM_TICK_MS) {
          this.simClockStartPerfMs = wakePerf - this.tickCount * SIM_TICK_MS;
        }
        if (steps > 0 && this.phase === 'RACING' && !this.disposed) {
          this.emitFrame();
        }
        scheduleNext();
      }, delay);
    };
    scheduleNext();
  }

  private tickStartX: number[] = [];
  private tickStartZ: number[] = [];

  private stepSimulation(track: Racing3DTrackDefinition): void {
    const prevElapsedMs = this.tickCount * SIM_TICK_MS;
    this.tickCount += 1;
    this.raceElapsedMs = this.tickCount * SIM_TICK_MS;

    const pushNotice = (notice: Omit<Racing3DEventNotice, 'id' | 'createdAt'>) => {
      this.addNotice(notice);
    };

    const carCount = this.cars.length;
    for (let i = 0; i < carCount; i += 1) {
      this.tickStartX[i] = this.cars[i].x;
      this.tickStartZ[i] = this.cars[i].z;
    }

    for (let sub = 0; sub < SIM_SUBSTEPS; sub += 1) {
      const subElapsedMs = prevElapsedMs + (sub + 1) * (SIM_TICK_MS / SIM_SUBSTEPS);
      for (let i = 0; i < carCount; i += 1) {
        stepSingleCarPhysics(this.cars[i], track, SUBSTEP_DT, subElapsedMs, pushNotice);
      }

      if (carCount > 1) {
        resolveCarToCarCollisions3D(this.cars, pushNotice);
        for (let i = 0; i < carCount; i += 1) {
          clampCarToTrackCorridor(this.cars[i], track, SUBSTEP_DT);
          syncCarSpeedStats(this.cars[i]);
        }
      }
    }

    for (let i = 0; i < carCount; i += 1) {
      this.cars[i].prevX = this.tickStartX[i];
      this.cars[i].prevZ = this.tickStartZ[i];
    }

    const prevFinishedCount = this.cars.filter((c) => c.finished).length;
    updateCheckpointsAndLaps3D(
      this.cars,
      track,
      this.config.laps,
      this.raceElapsedMs,
      this.finishOrderRef,
      pushNotice,
    );
    const nowFinishedCount = this.cars.filter((c) => c.finished).length;

    if (nowFinishedCount > 0 && prevFinishedCount === 0) {
      const connectedActive = this.cars.filter((c) => c.connected).length;
      if (nowFinishedCount >= Math.max(1, connectedActive)) {
        this.schedulePodium(this.soloFinishDelayMs);
      } else if (!this.finishGraceTimer) {
        this.finishGraceEndsAt = Date.now() + this.finishGraceMs;
        this.schedulePodium(this.finishGraceMs);
      }
    } else if (nowFinishedCount > prevFinishedCount) {
      const allConnectedFinished = this.cars
        .filter((c) => c.connected)
        .every((c) => c.finished);
      if (allConnectedFinished) {
        this.schedulePodium(850);
      }
    }
  }

  private schedulePodium(delayMs: number): void {
    if (this.finishGraceTimer) {
      clearTimeout(this.finishGraceTimer);
    }
    this.finishGraceTimer = setTimeout(() => {
      if (this.disposed || this.phase !== 'RACING') return;
      this.enterPodium();
    }, delayMs);
  }

  private enterPodium(): void {
    this.clearTimers();
    this.phase = 'PODIUM';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;

    const ordered = [...this.cars].sort((a, b) => a.rank - b.rank);
    const leaderTime = ordered[0]?.finishTimeMs ?? null;

    this.standings = ordered.map((car, index) => {
      const setup = this.setups.get(car.playerId);
      const vehicleDef = getRacing3DVehicleById(car.vehicleId);
      void vehicleDef;
      return {
        playerId: car.playerId,
        nickname: car.nickname,
        emblem: setup?.emblem ?? '★',
        vehicleId: car.vehicleId,
        colorId: car.colorId,
        colorHex: car.colorHex,
        finishId: car.finishId,
        rimStyleId: car.rimStyleId,
        rimColorId: car.rimColorId,
        caliperColorId: car.caliperColorId,
        spoilerId: car.spoilerId,
        decalId: car.decalId,
        windowTintId: car.windowTintId,
        rank: index + 1,
        finished: car.finished,
        finishTimeMs: car.finishTimeMs,
        gapMs:
          car.finishTimeMs !== null && leaderTime !== null && index > 0
            ? Math.max(0, car.finishTimeMs - leaderTime)
            : null,
        bestLapMs: car.bestLapMs,
        lapReached: car.lap,
        driftBoosts: car.driftBoosts,
        topSpeedKmh: car.topSpeedKmh,
        distanceMeters: Math.round(car.distanceMeters),
        connected: car.connected,
      };
    });

    this.emitFrame();
    this.emitPublicState();
  }

  private addNotice(notice: Omit<Racing3DEventNotice, 'id' | 'createdAt'>): void {
    const entry: Racing3DEventNotice = {
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      ...notice,
    };
    this.recentEvents = [entry, ...this.recentEvents].slice(0, 6);
  }

  private emitPublicState(): void {
    if (!this.disposed) {
      this.onStateChanged(this.getPublicState());
    }
  }

  private emitFrame(): void {
    if (!this.disposed) {
      this.onFrameTick(this.getFrameState());
    }
  }

  private clearTimers(): void {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
    if (this.simTimer) {
      clearTimeout(this.simTimer);
      this.simTimer = null;
    }
    if (this.finishGraceTimer) {
      clearTimeout(this.finishGraceTimer);
      this.finishGraceTimer = null;
    }
  }
}
