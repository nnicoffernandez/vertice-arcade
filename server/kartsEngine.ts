import crypto from 'node:crypto';
import type { ControlInputPayload } from '../src/shared/controlSchemas.ts';
import { KART_CHARACTERS } from '../src/shared/karts/characters.ts';
import { getKartColorById, KART_COLORS } from '../src/shared/karts/colors.ts';
import { getKartItemById, rollWeightedKartItem } from '../src/shared/karts/items.ts';
import {
  getKartTrackById,
  getSampleAtProgress,
  type KartTrackDefinition,
  type TrackSamplePoint,
} from '../src/shared/karts/tracks.ts';
import {
  DEFAULT_KART_RACE_CONFIG,
  type KartCharacterId,
  type KartColorId,
  type KartEntitySnapshot,
  type KartEventNotice,
  type KartFrameState,
  type KartHazardSnapshot,
  type KartItemBoxSnapshot,
  type KartItemId,
  type KartLapCount,
  type KartMatchPhase,
  type KartPlayerSetup,
  type KartPublicState,
  type KartRaceConfig,
  type KartStandingRow,
  type KartTrackId,
  type KartVehicleId,
} from '../src/shared/karts/types.ts';
import { getKartVehicleById, KART_VEHICLES } from '../src/shared/karts/vehicles.ts';
import type { Player } from '../src/shared/types.ts';

const SIM_HZ = 30;
const SIM_DT = 1 / SIM_HZ;
const SIM_INTERVAL_MS = Math.round(1000 / SIM_HZ);

interface KartInputBuffer {
  steer: -1 | 0 | 1;
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  lastSeq: number;
}

interface InternalPlayerSetup {
  playerId: string;
  nickname: string;
  emblem: string;
  isHost: boolean;
  connected: boolean;
  characterId: KartCharacterId;
  vehicleId: KartVehicleId;
  kartColorId: KartColorId;
  ready: boolean;
}

interface InternalKartEntity {
  playerId: string;
  nickname: string;
  emblem: string;
  connected: boolean;
  characterId: KartCharacterId;
  vehicleId: KartVehicleId;
  kartColorId: KartColorId;
  kartColorHex: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  z: number;
  vz: number;
  angle: number;
  vx: number;
  vy: number;
  speed: number;
  input: KartInputBuffer;
  drifting: boolean;
  driftDir: -1 | 0 | 1;
  driftChargeMs: number;
  driftChargeTier: 0 | 1 | 2 | 3;
  lastSteerDir: -1 | 1;
  boostMs: number;
  shieldMs: number;
  spinMs: number;
  bumpMs: number;
  offRoad: boolean;
  lap: number;
  lapStartedAtMs: number;
  bestLapMs: number | null;
  nextCheckpointIndex: number;
  checkpointsPassedInLap: number;
  nearestTrackProgress: number;
  raceProgress: number;
  rank: number;
  finished: boolean;
  finishTimeMs: number | null;
  finishOrder: number;
  heldItem: KartItemId | null;
  itemsUsed: number;
  hitsLanded: number;
  driftBoosts: number;
}

interface InternalHazard {
  id: string;
  type: 'oil' | 'pulse';
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  ttlMs: number;
  armDelayMs: number;
  bouncesLeft: number;
}

interface InternalItemBox {
  id: string;
  x: number;
  y: number;
  respawnAt: number;
}

export interface KartsTimingOptions {
  trackIntroMs?: number;
  countdownMs?: number;
  finishGraceMs?: number;
  soloFinishDelayMs?: number;
}

const LOBBY_TO_KART_COLOR: Record<string, KartColorId> = {
  amber: 'yellow',
  sky: 'blue',
  emerald: 'lime',
  rose: 'red',
  violet: 'violet',
  orange: 'orange',
  teal: 'cyan',
  lime: 'lime',
};

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class KartMatchEngine {
  private matchId: string;
  private phase: KartMatchPhase = 'SETUP';
  private config: KartRaceConfig;
  private phaseStartedAt = Date.now();
  private phaseEndsAt: number | null = null;
  private tickCount = 0;
  private raceElapsedMs = 0;
  private finishGraceEndsAt: number | null = null;
  private soloCompleteAt: number | null = null;
  private finishOrderCounter = 0;

  private phaseTimer: ReturnType<typeof setTimeout> | null = null;
  private simInterval: ReturnType<typeof setInterval> | null = null;

  private readonly setupsByPlayer = new Map<string, InternalPlayerSetup>();
  private kartsByPlayer = new Map<string, InternalKartEntity>();
  private hazards: InternalHazard[] = [];
  private itemBoxes: InternalItemBox[] = [];
  private recentEvents: KartEventNotice[] = [];
  private standings: KartStandingRow[] = [];

  private readonly onStateChanged: (state: KartPublicState) => void;
  private readonly onFrameTick: (frame: KartFrameState) => void;
  private readonly timings: Required<KartsTimingOptions>;

  constructor(options: {
    players: readonly Player[];
    onStateChanged: (state: KartPublicState) => void;
    onFrameTick: (frame: KartFrameState) => void;
    timings?: KartsTimingOptions;
  }) {
    this.matchId = crypto.randomUUID();
    this.config = { ...DEFAULT_KART_RACE_CONFIG };
    this.onStateChanged = options.onStateChanged;
    this.onFrameTick = options.onFrameTick;
    this.timings = {
      trackIntroMs: options.timings?.trackIntroMs ?? 2500,
      countdownMs: options.timings?.countdownMs ?? 3400,
      finishGraceMs: options.timings?.finishGraceMs ?? 45_000,
      soloFinishDelayMs: options.timings?.soloFinishDelayMs ?? 1100,
    };

    this.syncPlayers(options.players);
  }

  syncPlayers(players: readonly Player[]): void {
    const activeIds = new Set(players.map((p) => p.id));

    for (const existingId of Array.from(this.setupsByPlayer.keys())) {
      if (!activeIds.has(existingId)) {
        this.setupsByPlayer.delete(existingId);
      }
    }

    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      const existing = this.setupsByPlayer.get(player.id);
      if (existing) {
        existing.nickname = player.nickname;
        existing.emblem = player.emblem;
        existing.isHost = player.isHost;
        existing.connected = player.connected;
      } else {
        const defaultColor = this.pickAvailableKartColor(
          LOBBY_TO_KART_COLOR[player.colorId],
        );
        const charIdx = this.setupsByPlayer.size % KART_CHARACTERS.length;
        const vehIdx = this.setupsByPlayer.size % KART_VEHICLES.length;
        this.setupsByPlayer.set(player.id, {
          playerId: player.id,
          nickname: player.nickname,
          emblem: player.emblem,
          isHost: player.isHost,
          connected: player.connected,
          characterId: KART_CHARACTERS[charIdx].id,
          vehicleId: KART_VEHICLES[vehIdx].id,
          kartColorId: defaultColor,
          ready: false,
        });
      }

      const kart = this.kartsByPlayer.get(player.id);
      if (kart) {
        kart.nickname = player.nickname;
        kart.emblem = player.emblem;
        kart.connected = player.connected;
        if (!player.connected) {
          // Seguridad obligatoria: al perder conexión, neutralizar controles inmediatamente
          kart.input.steer = 0;
          kart.input.throttle = false;
          kart.input.brake = false;
          kart.input.drift = false;
        }
      }
    }

    // Limpiar corredores expirados si están fuera de sala
    for (const kartId of Array.from(this.kartsByPlayer.keys())) {
      if (!activeIds.has(kartId)) {
        this.kartsByPlayer.delete(kartId);
      }
    }

    if (this.phase !== 'SETUP') {
      this.recomputeLiveRanks(getKartTrackById(this.config.trackId));
      if (this.phase === 'RACING') {
        this.checkRaceCompletion(Date.now());
      }
    }

    this.emitPublicState();
  }

  updatePlayerSetup(
    playerId: string,
    payload: {
      characterId?: KartCharacterId;
      vehicleId?: KartVehicleId;
      kartColorId?: KartColorId;
      ready?: boolean;
    },
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Solo podés personalizar tu kart antes de iniciar la carrera.' };
    }

    const setup = this.setupsByPlayer.get(playerId);
    if (!setup) {
      return { ok: false, error: 'No estás registrado en esta partida.' };
    }

    if (payload.characterId !== undefined) {
      const validChar = KART_CHARACTERS.some((c) => c.id === payload.characterId);
      if (!validChar) {
        return { ok: false, error: 'El personaje elegido no es válido.' };
      }
      setup.characterId = payload.characterId;
    }

    if (payload.vehicleId !== undefined) {
      const validVeh = KART_VEHICLES.some((v) => v.id === payload.vehicleId);
      if (!validVeh) {
        return { ok: false, error: 'El modelo de vehículo elegido no es válido.' };
      }
      setup.vehicleId = payload.vehicleId;
    }

    if (payload.kartColorId !== undefined) {
      const validColor = KART_COLORS.some((c) => c.id === payload.kartColorId);
      if (!validColor) {
        return { ok: false, error: 'El color de vehículo elegido no es válido.' };
      }
      const takenByOther = Array.from(this.setupsByPlayer.values()).some(
        (other) => other.playerId !== playerId && other.kartColorId === payload.kartColorId,
      );
      if (takenByOther) {
        return { ok: false, error: 'Ese color ya está ocupado por otro jugador de la sala.' };
      }
      setup.kartColorId = payload.kartColorId;
    }

    if (payload.ready !== undefined) {
      setup.ready = Boolean(payload.ready);
    }

    this.emitPublicState();
    return { ok: true };
  }

  updateConfig(partial: Partial<KartRaceConfig>): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Solo podés cambiar el circuito antes de largar.' };
    }

    if (partial.trackId !== undefined) {
      const validTracks: KartTrackId[] = ['costa-verde', 'ciudad-neon', 'montana-extrema'];
      if (!validTracks.includes(partial.trackId)) {
        return { ok: false, error: 'El circuito seleccionado no existe.' };
      }
      this.config.trackId = partial.trackId;
    }

    if (partial.laps !== undefined) {
      const num = Number(partial.laps);
      if (num !== 2 && num !== 3 && num !== 4 && num !== 5) {
        return { ok: false, error: 'La cantidad de vueltas debe ser entre 2 y 5.' };
      }
      this.config.laps = num as KartLapCount;
    }

    this.emitPublicState();
    return { ok: true };
  }

  startRace(): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'La carrera ya está en marcha.' };
    }

    const connectedSetups = Array.from(this.setupsByPlayer.values()).filter((s) => s.connected);
    if (connectedSetups.length === 0) {
      return { ok: false, error: 'Se necesita al menos un jugador conectado para iniciar.' };
    }

    this.initializeRaceEntities();
    this.phase = 'TRACK_INTRO';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.trackIntroMs;

    this.emitPublicState();
    this.emitFrameState();

    this.clearTimers();
    this.phaseTimer = setTimeout(() => {
      this.enterCountdownPhase();
    }, this.timings.trackIntroMs);

    return { ok: true };
  }

  playAgain(keepTrack = true): { ok: true } | { ok: false; error: string } {
    this.clearTimers();
    this.matchId = crypto.randomUUID();
    this.phase = 'SETUP';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.raceElapsedMs = 0;
    this.finishGraceEndsAt = null;
    this.soloCompleteAt = null;
    this.finishOrderCounter = 0;
    this.tickCount = 0;
    this.kartsByPlayer.clear();
    this.hazards = [];
    this.itemBoxes = [];
    this.recentEvents = [];
    this.standings = [];

    if (!keepTrack) {
      this.config = { ...DEFAULT_KART_RACE_CONFIG };
    }

    for (const setup of this.setupsByPlayer.values()) {
      setup.ready = false;
    }

    this.emitPublicState();
    return { ok: true };
  }

  receiveControlInput(playerId: string, payload: ControlInputPayload): boolean {
    if (payload.layout !== 'KART_HORIZONTAL') {
      return false;
    }

    const kart = this.kartsByPlayer.get(playerId);
    if (!kart || !kart.connected) {
      return false;
    }

    if (typeof payload.seq === 'number' && payload.seq < kart.input.lastSeq) {
      return false;
    }

    kart.input.lastSeq = payload.seq ?? kart.input.lastSeq + 1;
    kart.input.steer = payload.steer === -1 || payload.steer === 1 ? payload.steer : 0;
    kart.input.throttle = Boolean(payload.throttle);
    kart.input.brake = Boolean(payload.brake);
    kart.input.drift = Boolean(payload.drift);

    if (kart.input.steer !== 0) {
      kart.lastSteerDir = kart.input.steer;
    }

    if (payload.useItem && this.phase === 'RACING' && kart.heldItem && kart.spinMs <= 0) {
      this.activateHeldItem(kart);
    }

    return true;
  }

  getPublicState(): KartPublicState {
    const setups = Array.from(this.setupsByPlayer.values()).map<KartPlayerSetup>((s) => ({
      playerId: s.playerId,
      nickname: s.nickname,
      emblem: s.emblem,
      isHost: s.isHost,
      connected: s.connected,
      characterId: s.characterId,
      vehicleId: s.vehicleId,
      kartColorId: s.kartColorId,
      kartColorHex: getKartColorById(s.kartColorId).hex,
      ready: s.ready,
    }));

    const connected = setups.filter((s) => s.connected);
    const readyCount = connected.filter((s) => s.ready).length;

    return {
      matchId: this.matchId,
      phase: this.phase,
      serverNow: Date.now(),
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      config: { ...this.config },
      setups,
      standings: this.standings.length > 0 ? this.standings : this.buildStandingsSnapshot(),
      allPlayersReady: connected.length > 0 && readyCount === connected.length,
      readyCount,
      connectedCount: connected.length,
      recentEvents: [...this.recentEvents],
    };
  }

  getFrameState(): KartFrameState {
    return this.buildFrameState(Date.now());
  }

  dispose(): void {
    this.clearTimers();
  }

  private clearTimers(): void {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
    if (this.simInterval) {
      clearInterval(this.simInterval);
      this.simInterval = null;
    }
  }

  private pickAvailableKartColor(preferred?: KartColorId): KartColorId {
    const used = new Set(Array.from(this.setupsByPlayer.values()).map((s) => s.kartColorId));
    if (preferred && !used.has(preferred)) {
      return preferred;
    }
    const free = KART_COLORS.find((c) => !used.has(c.id));
    return free ? free.id : KART_COLORS[this.setupsByPlayer.size % KART_COLORS.length].id;
  }

  private initializeRaceEntities(): void {
    const track = getKartTrackById(this.config.trackId);
    this.kartsByPlayer.clear();
    this.hazards = [];
    this.recentEvents = [];
    this.standings = [];
    this.raceElapsedMs = 0;
    this.finishGraceEndsAt = null;
    this.soloCompleteAt = null;
    this.finishOrderCounter = 0;
    this.tickCount = 0;

    this.itemBoxes = track.itemBoxes.map((anchor) => ({
      id: anchor.id,
      x: anchor.x,
      y: anchor.y,
      respawnAt: 0,
    }));

    const participants = Array.from(this.setupsByPlayer.values()).filter((s) => s.connected);
    participants.forEach((setup, slotIndex) => {
      const row = Math.floor(slotIndex / 2);
      const col = slotIndex % 2;
      // Colocar detrás de la meta (progress 0.990 hacia atrás) en grilla escalonada 2x4 sobre la pista ancha
      const spawnProgress = (0.99 - row * 0.0068 + 1) % 1;
      const lateralOffset = col === 0 ? -68 : 68;
      const sp = getSampleAtProgress(track.samples, spawnProgress);
      const x = sp.x + sp.nx * lateralOffset;
      const y = sp.y + sp.ny * lateralOffset;
      const angle = Math.atan2(sp.ty, sp.tx);

      this.kartsByPlayer.set(setup.playerId, {
        playerId: setup.playerId,
        nickname: setup.nickname,
        emblem: setup.emblem,
        connected: setup.connected,
        characterId: setup.characterId,
        vehicleId: setup.vehicleId,
        kartColorId: setup.kartColorId,
        kartColorHex: getKartColorById(setup.kartColorId).hex,
        x,
        y,
        prevX: x,
        prevY: y,
        z: 0,
        vz: 0,
        angle,
        vx: 0,
        vy: 0,
        speed: 0,
        input: {
          steer: 0,
          throttle: false,
          brake: false,
          drift: false,
          lastSeq: 0,
        },
        drifting: false,
        driftDir: 0,
        driftChargeMs: 0,
        driftChargeTier: 0,
        lastSteerDir: 1,
        boostMs: 0,
        shieldMs: 0,
        spinMs: 0,
        bumpMs: 0,
        offRoad: false,
        lap: 1,
        lapStartedAtMs: 0,
        bestLapMs: null,
        nextCheckpointIndex: 1,
        checkpointsPassedInLap: 0,
        nearestTrackProgress: spawnProgress,
        raceProgress: 1000 - slotIndex,
        rank: slotIndex + 1,
        finished: false,
        finishTimeMs: null,
        finishOrder: 0,
        heldItem: null,
        itemsUsed: 0,
        hitsLanded: 0,
        driftBoosts: 0,
      });
    });
  }

  private enterCountdownPhase(): void {
    if (this.phase !== 'TRACK_INTRO') {
      return;
    }
    this.phase = 'COUNTDOWN';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.countdownMs;
    this.emitPublicState();
    this.emitFrameState();

    this.phaseTimer = setTimeout(() => {
      this.enterRacingPhase();
    }, this.timings.countdownMs);
  }

  private enterRacingPhase(): void {
    if (this.phase !== 'COUNTDOWN') {
      return;
    }
    this.phase = 'RACING';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.raceElapsedMs = 0;

    for (const kart of this.kartsByPlayer.values()) {
      kart.lapStartedAtMs = 0;
    }

    this.emitPublicState();
    this.emitFrameState();

    this.simInterval = setInterval(() => {
      this.stepSimulation(SIM_DT);
    }, SIM_INTERVAL_MS);
  }

  private stepSimulation(dt: number): void {
    if (this.phase !== 'RACING') {
      return;
    }

    const now = Date.now();
    const dtMs = dt * 1000;
    this.tickCount += 1;
    this.raceElapsedMs += dtMs;

    const track = getKartTrackById(this.config.trackId);

    // 1. Reactivar cajas de objetos cuyo cooldown venció
    for (const box of this.itemBoxes) {
      if (box.respawnAt > 0 && now >= box.respawnAt) {
        box.respawnAt = 0;
      }
    }

    // 2. Actualizar física de cada vehículo
    const karts = Array.from(this.kartsByPlayer.values());
    for (const kart of karts) {
      this.stepSingleKart(kart, track, dt, dtMs, now);
    }

    // 3. Colisiones entre vehículos (el peso e impulso determinan el empuje)
    this.resolveKartCollisions(karts);

    // 4. Actualizar proyectiles y manchas de aceite + detecciones
    this.stepHazards(karts, track, dt, dtMs);

    // 5. Recolección de cajas de objetos y obstáculos/rampas/turbos
    this.resolveWorldInteractions(karts, track, now);

    // 6. Checkpoints, vueltas y clasificación en vivo
    this.updateCheckpointsAndRanks(karts, track);

    // 7. Verificar fin de carrera
    const finished = this.checkRaceCompletion(now);
    this.emitFrameState(now);

    if (finished) {
      this.enterPodiumPhase();
    }
  }

  private stepSingleKart(
    kart: InternalKartEntity,
    track: KartTrackDefinition,
    dt: number,
    dtMs: number,
    _now: number,
  ): void {
    kart.prevX = kart.x;
    kart.prevY = kart.y;

    const vehicle = getKartVehicleById(kart.vehicleId);
    const phys = vehicle.physics;

    // Reducir contadores de estado
    if (kart.boostMs > 0) kart.boostMs = Math.max(0, kart.boostMs - dtMs);
    if (kart.shieldMs > 0) kart.shieldMs = Math.max(0, kart.shieldMs - dtMs);
    if (kart.spinMs > 0) kart.spinMs = Math.max(0, kart.spinMs - dtMs);
    if (kart.bumpMs > 0) kart.bumpMs = Math.max(0, kart.bumpMs - dtMs);

    // Física vertical (saltos en rampas)
    if (kart.z > 0 || kart.vz > 0) {
      kart.vz -= 720 * dt;
      kart.z += kart.vz * dt;
      if (kart.z <= 0) {
        kart.z = 0;
        kart.vz = 0;
        if (!kart.finished) {
          kart.boostMs = Math.max(kart.boostMs, 340);
        }
      }
    }

    // Si desconectado o ya terminó la carrera, frenar suavemente en zona segura
    const effectiveInput =
      kart.connected && !kart.finished
        ? kart.input
        : { steer: 0 as const, throttle: false, brake: false, drift: false };

    const surfaceInfo = this.resolveTrackSurface(track, kart.x, kart.y);
    kart.offRoad = surfaceInfo.offRoad;
    kart.nearestTrackProgress = surfaceInfo.sample.progress;

    const fx = Math.cos(kart.angle);
    const fy = Math.sin(kart.angle);
    const rx = -fy;
    const ry = fx;

    let forwardSpeed = kart.vx * fx + kart.vy * fy;
    let lateralSpeed = kart.vx * rx + kart.vy * ry;

    if (kart.spinMs > 0) {
      // Trompo involuntario: pierde velocidad y cancela derrape
      kart.drifting = false;
      kart.driftDir = 0;
      kart.driftChargeMs = 0;
      kart.driftChargeTier = 0;
      const decel = 380 * phys.recoveryRate * dt;
      if (Math.abs(forwardSpeed) <= decel) forwardSpeed = 0;
      else forwardSpeed -= Math.sign(forwardSpeed) * decel;
      lateralSpeed *= Math.max(0, 1 - 4.5 * dt);
    } else {
      // Evaluación de entrada y mantenimiento de derrape
      const canDrift =
        effectiveInput.drift && forwardSpeed > 145 && kart.z <= 2 && !kart.finished;

      if (canDrift) {
        if (!kart.drifting) {
          const initDir =
            effectiveInput.steer !== 0 ? effectiveInput.steer : kart.lastSteerDir;
          kart.drifting = true;
          kart.driftDir = initDir;
          kart.driftChargeMs = 0;
          kart.driftChargeTier = 0;
        }
      } else if (kart.drifting) {
        // Liberar derrape -> activar Mini-Turbo si cargó suficiente energía
        if (kart.driftChargeTier > 0) {
          const baseBoost =
            kart.driftChargeTier === 3 ? 1550 : kart.driftChargeTier === 2 ? 1100 : 650;
          kart.boostMs = Math.max(kart.boostMs, Math.round(baseBoost * phys.driftBoostScale));
          kart.driftBoosts += 1;
          this.pushNotice({
            type: 'boost',
            text: `${kart.nickname} encadenó Mini-Turbo nivel ${kart.driftChargeTier}`,
            colorHex: kart.kartColorHex,
          });
        }
        kart.drifting = false;
        kart.driftDir = 0;
        kart.driftChargeMs = 0;
        kart.driftChargeTier = 0;
      }

      // Dirección según velocidad y estado de derrape
      const speedRatio = Math.min(1, Math.abs(forwardSpeed) / 145);
      const reverseInvert = forwardSpeed < -10 ? -1 : 1;

      if (kart.drifting && kart.driftDir !== 0) {
        const steerBlend = kart.driftDir * 0.72 + effectiveInput.steer * 0.48;
        kart.angle = normalizeAngle(
          kart.angle + steerBlend * phys.turnRate * phys.driftTurnBonus * speedRatio * dt,
        );

        const chargeGain =
          dtMs * phys.driftChargeRate * (effectiveInput.steer === kart.driftDir ? 1.32 : 0.92);
        kart.driftChargeMs += chargeGain;
        kart.driftChargeTier =
          kart.driftChargeMs >= 1850
            ? 3
            : kart.driftChargeMs >= 1100
              ? 2
              : kart.driftChargeMs >= 480
                ? 1
                : 0;
      } else if (effectiveInput.steer !== 0 && speedRatio > 0.02) {
        kart.angle = normalizeAngle(
          kart.angle + effectiveInput.steer * phys.turnRate * speedRatio * reverseInvert * dt,
        );
      }

      // Factor de superficie y velocidad máxima efectiva
      let surfaceCap = 1.0;
      if (surfaceInfo.sample.surface === 'sand') surfaceCap = 0.86;
      else if (surfaceInfo.sample.surface === 'dirt') surfaceCap = 0.92;

      if (kart.offRoad && kart.z <= 4) {
        surfaceCap *= kart.boostMs > 0 ? 0.94 : phys.offRoadRetention;
      }

      const boostMult = kart.boostMs > 0 ? 1.36 : 1.0;
      const bumpMult = kart.bumpMs > 0 ? 0.78 : 1.0;
      const effectiveMax = phys.maxSpeed * surfaceCap * boostMult * bumpMult;

      if (kart.boostMs > 0 && effectiveInput.throttle) {
        forwardSpeed += phys.accel * 1.65 * dt;
      } else if (kart.boostMs > 0) {
        forwardSpeed += phys.accel * 1.15 * dt;
      } else if (effectiveInput.throttle) {
        forwardSpeed += phys.accel * dt;
      } else if (effectiveInput.brake) {
        if (forwardSpeed > 24) {
          forwardSpeed -= phys.brake * dt;
        } else {
          forwardSpeed = Math.max(-phys.reverseMaxSpeed, forwardSpeed - phys.accel * 0.85 * dt);
        }
      } else {
        const coast = phys.coastDecel * dt;
        if (Math.abs(forwardSpeed) <= coast) {
          forwardSpeed = 0;
        } else {
          forwardSpeed -= Math.sign(forwardSpeed) * coast;
        }
      }

      if (forwardSpeed > effectiveMax) {
        const overCapDrag = kart.boostMs > 0 ? 520 : 280;
        forwardSpeed = Math.max(effectiveMax, forwardSpeed - overCapDrag * dt);
      }

      // Agarre lateral: en derrape conserva más deslizamiento lateral controlado
      const gripStrength = kart.drifting
        ? phys.grip * (1 - phys.driftLateralSlip) * 4.4
        : phys.grip * 8.8;
      lateralSpeed *= Math.max(0, 1 - Math.min(0.95, gripStrength * dt));
    }

    const nfx = Math.cos(kart.angle);
    const nfy = Math.sin(kart.angle);
    const nrx = -nfy;
    const nry = nfx;

    kart.vx = nfx * forwardSpeed + nrx * lateralSpeed;
    kart.vy = nfy * forwardSpeed + nry * lateralSpeed;
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;

    // Límites y muros laterales del circuito (deslizamiento limpio sin quedar trabado)
    const afterSurface = this.resolveTrackSurface(track, kart.x, kart.y);
    const maxCorridor =
      afterSurface.sample.halfWidth + afterSurface.sample.shoulderWidth - vehicle.physics.hitboxRadius * 0.45;
    if (afterSurface.dist > maxCorridor) {
      const dx = kart.x - afterSurface.sample.x;
      const dy = kart.y - afterSurface.sample.y;
      const len = Math.max(0.0001, Math.hypot(dx, dy));
      const nx = dx / len;
      const ny = dy / len;

      kart.x = afterSurface.sample.x + nx * maxCorridor;
      kart.y = afterSurface.sample.y + ny * maxCorridor;

      const vn = kart.vx * nx + kart.vy * ny;
      if (vn > 0) {
        const restitution = vn > 180 ? 0.25 : 0.05;
        kart.vx -= (1 + restitution) * vn * nx;
        kart.vy -= (1 + restitution) * vn * ny;
        const wallDrag = vn > 140 ? 0.965 : 0.994;
        kart.vx *= wallDrag;
        kart.vy *= wallDrag;

        // Alinear suavemente el frente del kart hacia la tangente del muro para deslizar sin atascarse
        const kfx = Math.cos(kart.angle);
        const kfy = Math.sin(kart.angle);
        if (forwardSpeed > 40 && kfx * nx + kfy * ny > 0.05) {
          let txWall = -ny;
          let tyWall = nx;
          if (kfx * txWall + kfy * tyWall < 0) {
            txWall = -txWall;
            tyWall = -tyWall;
          }
          const tangentAngle = Math.atan2(tyWall, txWall);
          const diff = normalizeAngle(tangentAngle - kart.angle);
          kart.angle = normalizeAngle(kart.angle + diff * Math.min(0.24, 3.5 * dt));
        }

        if (vn > 240) {
          kart.bumpMs = Math.max(kart.bumpMs, Math.round(240 / phys.recoveryRate));
        }
      }
    }

    kart.x = Math.max(40, Math.min(track.worldWidth - 40, kart.x));
    kart.y = Math.max(40, Math.min(track.worldHeight - 40, kart.y));
    kart.speed = Math.hypot(kart.vx, kart.vy);
  }

  private resolveKartCollisions(karts: InternalKartEntity[]): void {
    for (let i = 0; i < karts.length; i += 1) {
      for (let j = i + 1; j < karts.length; j += 1) {
        const a = karts[i];
        const b = karts[j];
        if (Math.abs(a.z - b.z) > 24) continue;

        const physA = getKartVehicleById(a.vehicleId).physics;
        const physB = getKartVehicleById(b.vehicleId).physics;
        const minDist = physA.hitboxRadius + physB.hitboxRadius;

        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);

        if (dist >= minDist) continue;
        if (dist < 0.001) {
          dx = 1;
          dy = 0;
          dist = 1;
        }

        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;

        const totalMass = physA.mass + physB.mass;
        const ratioA = physB.mass / totalMass;
        const ratioB = physA.mass / totalMass;

        a.x -= nx * overlap * ratioA;
        a.y -= ny * overlap * ratioA;
        b.x += nx * overlap * ratioB;
        b.y += ny * overlap * ratioB;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const relNormal = rvx * nx + rvy * ny;

        if (relNormal < 0) {
          const restitution = 0.65;
          const jImpulse = (-(1 + restitution) * relNormal) / (1 / physA.mass + 1 / physB.mass);

          const pushA = jImpulse / physA.mass;
          const pushB = jImpulse / physB.mass;

          a.vx -= nx * pushA * (physB.pushPower / Math.max(0.6, physA.pushPower));
          a.vy -= ny * pushA * (physB.pushPower / Math.max(0.6, physA.pushPower));
          b.vx += nx * pushB * (physA.pushPower / Math.max(0.6, physB.pushPower));
          b.vy += ny * pushB * (physA.pushPower / Math.max(0.6, physB.pushPower));

          if (Math.abs(relNormal) > 130) {
            if (a.shieldMs <= 0 && physA.mass < physB.mass * 1.15) {
              a.bumpMs = Math.max(a.bumpMs, Math.round(300 / physA.recoveryRate));
            }
            if (b.shieldMs <= 0 && physB.mass < physA.mass * 1.15) {
              b.bumpMs = Math.max(b.bumpMs, Math.round(300 / physB.recoveryRate));
            }
          }
        }
      }
    }
  }

  private resolveWorldInteractions(
    karts: InternalKartEntity[],
    track: KartTrackDefinition,
    now: number,
  ): void {
    for (const kart of karts) {
      const phys = getKartVehicleById(kart.vehicleId).physics;

      // Obstáculos fijos
      if (kart.z < 18) {
        for (const obs of track.obstacles) {
          const dx = kart.x - obs.x;
          const dy = kart.y - obs.y;
          const dist = Math.hypot(dx, dy);
          const minDist = phys.hitboxRadius + obs.radius;
          if (dist < minDist) {
            const nx = dist > 0.001 ? dx / dist : 1;
            const ny = dist > 0.001 ? dy / dist : 0;
            kart.x = obs.x + nx * (minDist + 1);
            kart.y = obs.y + ny * (minDist + 1);
            const vn = kart.vx * nx + kart.vy * ny;
            if (vn < 0) {
              kart.vx -= 1.65 * vn * nx;
              kart.vy -= 1.65 * vn * ny;
            }
            kart.vx *= 0.68;
            kart.vy *= 0.68;
            if (kart.shieldMs <= 0) {
              kart.bumpMs = Math.max(kart.bumpMs, Math.round(420 / phys.recoveryRate));
            }
          }
        }
      }

      // Zonas de turbo
      if (kart.z < 14) {
        for (const pad of track.boostPads) {
          if (this.pointInOrientedRect(kart.x, kart.y, pad.x, pad.y, pad.angle, pad.length * 0.6, pad.width * 0.6)) {
            kart.boostMs = Math.max(kart.boostMs, 1150);
          }
        }
      }

      // Rampas de impulso
      if (kart.z <= 2 && kart.speed > 140) {
        for (const ramp of track.ramps) {
          if (
            this.pointInOrientedRect(
              kart.x,
              kart.y,
              ramp.x,
              ramp.y,
              ramp.angle,
              ramp.length * 0.55,
              ramp.width * 0.55,
            )
          ) {
            kart.vz = ramp.launchVz;
            kart.z = 3;
            kart.boostMs = Math.max(kart.boostMs, 680);
          }
        }
      }

      // Cajas de objetos
      for (const box of this.itemBoxes) {
        if (box.respawnAt !== 0) continue;
        if (Math.hypot(kart.x - box.x, kart.y - box.y) < phys.hitboxRadius + 28) {
          box.respawnAt = now + 4500;
          if (!kart.heldItem && !kart.finished) {
            const rolled = rollWeightedKartItem(kart.rank, karts.length);
            kart.heldItem = rolled;
            const itemDef = getKartItemById(rolled);
            this.pushNotice({
              type: 'item',
              text: `${kart.nickname} recogió ${itemDef?.name ?? rolled}`,
              colorHex: itemDef?.accentHex ?? kart.kartColorHex,
            });
          }
        }
      }
    }
  }

  private activateHeldItem(kart: InternalKartEntity): void {
    const item = kart.heldItem;
    if (!item) return;

    kart.heldItem = null;
    kart.itemsUsed += 1;

    if (item === 'nitro') {
      kart.boostMs = Math.max(kart.boostMs, 2200);
      this.pushNotice({
        type: 'boost',
        text: `${kart.nickname} activó Turbo Nitro`,
        colorHex: '#F97316',
      });
      return;
    }

    if (item === 'shield') {
      kart.shieldMs = 5500;
      this.pushNotice({
        type: 'shield',
        text: `${kart.nickname} desplegó Escudo Protector`,
        colorHex: '#06B6D4',
      });
      return;
    }

    if (item === 'oil') {
      const fx = Math.cos(kart.angle);
      const fy = Math.sin(kart.angle);
      this.hazards.push({
        id: crypto.randomUUID(),
        type: 'oil',
        ownerId: kart.playerId,
        x: kart.x - fx * 34,
        y: kart.y - fy * 34,
        vx: 0,
        vy: 0,
        angle: kart.angle,
        radius: 26,
        ttlMs: 22_000,
        armDelayMs: 550,
        bouncesLeft: 0,
      });
      this.pushNotice({
        type: 'item',
        text: `${kart.nickname} soltó una Mancha de Aceite`,
        colorHex: '#A855F7',
      });
      return;
    }

    if (item === 'pulse') {
      const fx = Math.cos(kart.angle);
      const fy = Math.sin(kart.angle);
      const speed = 930;
      this.hazards.push({
        id: crypto.randomUUID(),
        type: 'pulse',
        ownerId: kart.playerId,
        x: kart.x + fx * 30,
        y: kart.y + fy * 30,
        vx: fx * speed,
        vy: fy * speed,
        angle: kart.angle,
        radius: 15,
        ttlMs: 3200,
        armDelayMs: 90,
        bouncesLeft: 2,
      });
      this.pushNotice({
        type: 'item',
        text: `${kart.nickname} disparó un Pulso de Impacto`,
        colorHex: '#EF4444',
      });
    }
  }

  private stepHazards(
    karts: InternalKartEntity[],
    track: KartTrackDefinition,
    dt: number,
    dtMs: number,
  ): void {
    const surviving: InternalHazard[] = [];

    for (const h of this.hazards) {
      h.ttlMs -= dtMs;
      if (h.armDelayMs > 0) {
        h.armDelayMs = Math.max(0, h.armDelayMs - dtMs);
      }
      if (h.ttlMs <= 0) continue;

      if (h.type === 'pulse') {
        // Guiado suave hacia rival cercano adelante dentro de un cono frontal
        let bestTarget: InternalKartEntity | null = null;
        let bestDist = 360;
        const dirX = Math.cos(h.angle);
        const dirY = Math.sin(h.angle);

        for (const k of karts) {
          if (k.playerId === h.ownerId || k.finished) continue;
          const dx = k.x - h.x;
          const dy = k.y - h.y;
          const d = Math.hypot(dx, dy);
          if (d < bestDist && d > 1) {
            const dot = (dx / d) * dirX + (dy / d) * dirY;
            if (dot > 0.55) {
              bestDist = d;
              bestTarget = k;
            }
          }
        }

        if (bestTarget) {
          const desired = Math.atan2(bestTarget.y - h.y, bestTarget.x - h.x);
          const diff = normalizeAngle(desired - h.angle);
          h.angle = normalizeAngle(h.angle + Math.max(-1.6 * dt, Math.min(1.6 * dt, diff)));
          const speed = Math.hypot(h.vx, h.vy);
          h.vx = Math.cos(h.angle) * speed;
          h.vy = Math.sin(h.angle) * speed;
        }

        h.x += h.vx * dt;
        h.y += h.vy * dt;

        // Rebotar contra muros laterales del circuito
        const surf = this.resolveTrackSurface(track, h.x, h.y);
        const wallLimit = surf.sample.halfWidth + surf.sample.shoulderWidth - 6;
        if (surf.dist > wallLimit) {
          if (h.bouncesLeft <= 0) {
            continue;
          }
          h.bouncesLeft -= 1;
          const dx = h.x - surf.sample.x;
          const dy = h.y - surf.sample.y;
          const len = Math.max(0.0001, Math.hypot(dx, dy));
          const nx = dx / len;
          const ny = dy / len;
          h.x = surf.sample.x + nx * wallLimit;
          h.y = surf.sample.y + ny * wallLimit;
          const vn = h.vx * nx + h.vy * ny;
          if (vn > 0) {
            h.vx -= 2 * vn * nx;
            h.vy -= 2 * vn * ny;
            h.angle = Math.atan2(h.vy, h.vx);
          }
        }
      }

      // Colisión de trampa o proyectil con vehículos
      let consumed = false;
      if (h.armDelayMs <= 0) {
        for (const kart of karts) {
          if (h.type === 'pulse' && kart.playerId === h.ownerId) continue;
          if (kart.z > 16 || kart.finished) continue;

          const hitRadius = getKartVehicleById(kart.vehicleId).physics.hitboxRadius + h.radius;
          if (Math.hypot(kart.x - h.x, kart.y - h.y) <= hitRadius) {
            consumed = true;
            const owner = this.kartsByPlayer.get(h.ownerId);

            if (kart.shieldMs > 0) {
              kart.shieldMs = 0;
              this.pushNotice({
                type: 'shield',
                text: `${kart.nickname} bloqueó el ${h.type === 'oil' ? 'aceite' : 'pulso'} con Escudo`,
                colorHex: '#06B6D4',
              });
            } else {
              kart.spinMs = h.type === 'oil' ? 1150 : 950;
              kart.vx *= 0.42;
              kart.vy *= 0.42;
              if (h.type === 'pulse') {
                kart.vx += h.vx * 0.22;
                kart.vy += h.vy * 0.22;
              }
              if (owner && owner.playerId !== kart.playerId) {
                owner.hitsLanded += 1;
              }
              this.pushNotice({
                type: 'hit',
                text: `${kart.nickname} sufrió un ${h.type === 'oil' ? 'resbalón por aceite' : 'Pulso de Impacto'}`,
                colorHex: h.type === 'oil' ? '#A855F7' : '#EF4444',
              });
            }
            break;
          }
        }
      }

      if (!consumed) {
        surviving.push(h);
      }
    }

    this.hazards = surviving;
  }

  private updateCheckpointsAndRanks(
    karts: InternalKartEntity[],
    track: KartTrackDefinition,
  ): void {
    const cpCount = track.checkpoints.length;

    for (const kart of karts) {
      if (kart.finished) continue;

      const cp = track.checkpoints[kart.nextCheckpointIndex];
      const gateHalfWidth = cp.halfWidth + 92;

      const crossedSegment = this.segmentCrossesCheckpoint(
        kart.prevX,
        kart.prevY,
        kart.x,
        kart.y,
        cp.x,
        cp.y,
        cp.nx,
        cp.ny,
        cp.tx,
        cp.ty,
        gateHalfWidth,
      );

      const nearGate =
        Math.hypot(kart.x - cp.x, kart.y - cp.y) <= gateHalfWidth &&
        (kart.x - cp.x) * cp.tx + (kart.y - cp.y) * cp.ty >= -18 &&
        (kart.vx * cp.tx + kart.vy * cp.ty > 10 || crossedSegment);

      if (crossedSegment || nearGate) {
        if (kart.nextCheckpointIndex === 0) {
          // Completó una vuelta válida pasando todos los checkpoints en orden
          const lapDuration = this.raceElapsedMs - kart.lapStartedAtMs;
          if (kart.bestLapMs === null || lapDuration < kart.bestLapMs) {
            kart.bestLapMs = Math.round(lapDuration);
          }
          kart.lapStartedAtMs = this.raceElapsedMs;

          if (kart.lap >= this.config.laps) {
            kart.finished = true;
            kart.finishTimeMs = Math.round(this.raceElapsedMs);
            this.finishOrderCounter += 1;
            kart.finishOrder = this.finishOrderCounter;
            kart.drifting = false;
            kart.driftChargeMs = 0;
            kart.driftChargeTier = 0;
            this.pushNotice({
              type: 'finish',
              text: `${kart.nickname} cruzó la meta en puesto #${kart.finishOrder}`,
              colorHex: kart.kartColorHex,
            });
          } else {
            kart.lap += 1;
            kart.checkpointsPassedInLap = 0;
            kart.nextCheckpointIndex = 1;
            this.pushNotice({
              type: 'lap',
              text: `${kart.nickname} inicia vuelta ${kart.lap}/${this.config.laps}`,
              colorHex: kart.kartColorHex,
            });
          }
        } else {
          kart.checkpointsPassedInLap += 1;
          kart.nextCheckpointIndex = (kart.nextCheckpointIndex + 1) % cpCount;
        }
      }
    }

    this.recomputeLiveRanks(track);
  }

  private recomputeLiveRanks(track: KartTrackDefinition): void {
    const cpCount = track.checkpoints.length;
    const karts = Array.from(this.kartsByPlayer.values());

    for (const kart of karts) {
      if (kart.finished) {
        kart.raceProgress = 1_000_000 - kart.finishOrder * 1000;
        continue;
      }

      const prevCpIdx = (kart.nextCheckpointIndex - 1 + cpCount) % cpCount;
      const nextCpIdx = kart.nextCheckpointIndex;
      const startProg = track.checkpoints[prevCpIdx].progress;
      const endProg = nextCpIdx === 0 ? 1 : track.checkpoints[nextCpIdx].progress;
      const sectorSpan = Math.max(0.01, endProg - startProg);

      let localFrac = 0;
      const p = kart.nearestTrackProgress;
      if (kart.checkpointsPassedInLap === 0 && p > 0.85) {
        // Recién salido detrás de la meta hacia CP1
        localFrac = Math.max(0, (p - 0.94) * 0.25);
      } else {
        let rel = p - startProg;
        if (nextCpIdx === 0 && p < 0.15) rel += 1;
        localFrac = Math.max(0, Math.min(0.99, rel / sectorSpan));
      }

      kart.raceProgress =
        kart.lap * 1000 + kart.checkpointsPassedInLap * 100 + localFrac * 95;
    }

    const sorted = [...karts].sort((a, b) => b.raceProgress - a.raceProgress);
    sorted.forEach((kart, idx) => {
      kart.rank = idx + 1;
    });
  }

  private checkRaceCompletion(now: number): boolean {
    const karts = Array.from(this.kartsByPlayer.values());
    if (karts.length === 0) {
      return false;
    }

    const connected = karts.filter((k) => k.connected);
    const anyFinished = karts.some((k) => k.finished);
    const allConnectedFinished = connected.length > 0 && connected.every((k) => k.finished);

    if (allConnectedFinished) {
      if (this.soloCompleteAt === null) {
        this.soloCompleteAt = now + this.timings.soloFinishDelayMs;
      }
      return now >= this.soloCompleteAt;
    }

    if (anyFinished && this.finishGraceEndsAt === null) {
      this.finishGraceEndsAt = now + this.timings.finishGraceMs;
    }

    if (this.finishGraceEndsAt !== null && now >= this.finishGraceEndsAt) {
      return true;
    }

    return false;
  }

  private enterPodiumPhase(): void {
    this.clearTimers();
    this.phase = 'PODIUM';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.standings = this.buildStandingsSnapshot();
    this.emitFrameState();
    this.emitPublicState();
  }

  private buildStandingsSnapshot(): KartStandingRow[] {
    const sorted = Array.from(this.kartsByPlayer.values()).sort(
      (a, b) => b.raceProgress - a.raceProgress,
    );
    const leaderTime = sorted[0]?.finishTimeMs ?? null;

    return sorted.map((k, idx) => ({
      playerId: k.playerId,
      nickname: k.nickname,
      emblem: k.emblem,
      characterId: k.characterId,
      vehicleId: k.vehicleId,
      kartColorId: k.kartColorId,
      kartColorHex: k.kartColorHex,
      rank: idx + 1,
      finished: k.finished,
      finishTimeMs: k.finishTimeMs,
      gapMs:
        k.finishTimeMs !== null && leaderTime !== null
          ? Math.max(0, k.finishTimeMs - leaderTime)
          : null,
      bestLapMs: k.bestLapMs,
      lapReached: k.lap,
      itemsUsed: k.itemsUsed,
      hitsLanded: k.hitsLanded,
      driftBoosts: k.driftBoosts,
      connected: k.connected,
    }));
  }

  private resolveTrackSurface(
    track: KartTrackDefinition,
    x: number,
    y: number,
  ): { sample: TrackSamplePoint; dist: number; offRoad: boolean } {
    let bestSample = track.samples[0];
    let bestDistSq = Infinity;

    for (let i = 0; i < track.samples.length; i += 1) {
      const s = track.samples[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestSample = s;
      }
    }

    let bestDist = Math.sqrt(bestDistSq);
    let bestNormRatio = bestDist / (bestSample.halfWidth + bestSample.shoulderWidth);

    for (const sc of track.shortcuts) {
      for (let i = 0; i < sc.samples.length; i += 1) {
        const s = sc.samples[i];
        const d = Math.hypot(x - s.x, y - s.y);
        const norm = d / (s.halfWidth + s.shoulderWidth);
        if (norm < bestNormRatio) {
          bestNormRatio = norm;
          bestDist = d;
          bestSample = s;
        }
      }
    }

    return {
      sample: bestSample,
      dist: bestDist,
      offRoad: bestDist > bestSample.halfWidth,
    };
  }

  private segmentCrossesCheckpoint(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    cx: number,
    cy: number,
    nx: number,
    ny: number,
    tx: number,
    ty: number,
    halfWidth: number,
  ): boolean {
    const d1 = (x1 - cx) * tx + (y1 - cy) * ty;
    const d2 = (x2 - cx) * tx + (y2 - cy) * ty;
    if (!(d1 <= 0 && d2 >= 0)) {
      return false;
    }
    const denom = d2 - d1;
    const t = denom > 0.0001 ? -d1 / denom : 0;
    const ix = x1 + (x2 - x1) * t;
    const iy = y1 + (y2 - y1) * t;
    const lateral = Math.abs((ix - cx) * nx + (iy - cy) * ny);
    return lateral <= halfWidth;
  }

  private pointInOrientedRect(
    px: number,
    py: number,
    rx: number,
    ry: number,
    angle: number,
    halfLen: number,
    halfWidth: number,
  ): boolean {
    const dx = px - rx;
    const dy = py - ry;
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    return Math.abs(lx) <= halfLen && Math.abs(ly) <= halfWidth;
  }

  private pushNotice(input: Omit<KartEventNotice, 'id' | 'createdAt'>): void {
    this.recentEvents.unshift({
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      ...input,
    });
    if (this.recentEvents.length > 6) {
      this.recentEvents.length = 6;
    }
  }

  private buildFrameState(now: number): KartFrameState {
    const karts: KartEntitySnapshot[] = Array.from(this.kartsByPlayer.values()).map((k) => ({
      playerId: k.playerId,
      nickname: k.nickname,
      emblem: k.emblem,
      connected: k.connected,
      characterId: k.characterId,
      vehicleId: k.vehicleId,
      kartColorId: k.kartColorId,
      kartColorHex: k.kartColorHex,
      x: Math.round(k.x * 10) / 10,
      y: Math.round(k.y * 10) / 10,
      z: Math.round(k.z * 10) / 10,
      angle: Math.round(k.angle * 1000) / 1000,
      vx: Math.round(k.vx * 10) / 10,
      vy: Math.round(k.vy * 10) / 10,
      speed: Math.round(k.speed),
      steerInput: k.input.steer,
      throttleInput: k.input.throttle,
      brakeInput: k.input.brake,
      drifting: k.drifting,
      driftDir: k.driftDir,
      driftChargeTier: k.driftChargeTier,
      boostMs: Math.round(k.boostMs),
      shieldMs: Math.round(k.shieldMs),
      spinMs: Math.round(k.spinMs),
      bumpMs: Math.round(k.bumpMs),
      offRoad: k.offRoad,
      lap: k.lap,
      checkpointIndex: k.nextCheckpointIndex,
      rank: k.rank,
      raceProgress: Math.round(k.raceProgress),
      finished: k.finished,
      finishTimeMs: k.finishTimeMs,
      bestLapMs: k.bestLapMs,
      heldItem: k.heldItem,
      itemsUsed: k.itemsUsed,
      hitsLanded: k.hitsLanded,
      driftBoosts: k.driftBoosts,
    }));

    const hazards: KartHazardSnapshot[] = this.hazards.map((h) => ({
      id: h.id,
      type: h.type,
      ownerId: h.ownerId,
      x: Math.round(h.x * 10) / 10,
      y: Math.round(h.y * 10) / 10,
      vx: Math.round(h.vx * 10) / 10,
      vy: Math.round(h.vy * 10) / 10,
      angle: Math.round(h.angle * 1000) / 1000,
      radius: h.radius,
      armed: h.armDelayMs <= 0,
      ttlMs: Math.round(h.ttlMs),
    }));

    const itemBoxes: KartItemBoxSnapshot[] = this.itemBoxes.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      active: b.respawnAt === 0,
    }));

    return {
      matchId: this.matchId,
      tick: this.tickCount,
      serverTime: now,
      phase: this.phase,
      phaseEndsAt: this.phaseEndsAt,
      raceElapsedMs: Math.round(this.raceElapsedMs),
      finishGraceEndsAt: this.finishGraceEndsAt,
      config: { ...this.config },
      karts,
      hazards,
      itemBoxes,
      recentEvents: [...this.recentEvents],
    };
  }

  private emitPublicState(): void {
    this.onStateChanged(this.getPublicState());
  }

  private emitFrameState(now = Date.now()): void {
    this.onFrameTick(this.buildFrameState(now));
  }
}
