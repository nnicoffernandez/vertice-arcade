import crypto from 'node:crypto';
import { selectGolfPlaylist } from '../src/shared/golf3d/courses.ts';
import {
  GOLF_BALL_RADIUS,
  getEffectiveHoleWalls,
  sampleHoleSurfaceAt,
  shotPowerToSpeed,
  stepGolfBallPhysics,
  type GolfBallPhysicsState,
  type GolfEffectiveWall,
} from '../src/shared/golf3d/physics.ts';
import type {
  Golf3DFrameState,
  Golf3DPublicState,
  GolfAimUpdatePayload,
  GolfConfig,
  GolfHoleDefinition,
  GolfMatchPhase,
  GolfPlayerState,
  GolfShootPayload,
  GolfStandingRow,
} from '../src/shared/golf3d/types.ts';
import type { Player } from '../src/shared/types.ts';

export interface Golf3dTimingOptions {
  holeIntroMs?: number;
  holeResultsMs?: number;
  defaultTurnTimeoutSec?: 35 | 45 | 60;
  turnTimeoutSecOverride?: number;
}

interface InternalGolfPlayer {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  strokesCurrentHole: number;
  totalStrokes: number;
  holeStrokes: (number | null)[];
  holedCurrent: boolean;
  holeOrder: number | null;
  lastAimYaw: number;
  lastPower: number;
}

export interface Golf3dEngineOptions {
  players: readonly Player[];
  timings?: Golf3dTimingOptions;
  onStateChanged: (state: Golf3DPublicState) => void;
  onFrameTick: (frame: Golf3DFrameState) => void;
}

export class Golf3dMatchEngine {
  private matchId = crypto.randomUUID();
  private phase: GolfMatchPhase = 'SETUP';
  private config: GolfConfig = {
    holeCount: 6,
    themeFilter: 'all',
    maxStrokes: 10,
    turnTimeoutSec: 45,
    showTrajectoryHint: true,
  };
  private playlist: GolfHoleDefinition[] = [];
  private effectiveWalls: GolfEffectiveWall[] = [];
  private currentHoleIndex = 0;
  private turnNumber = 0;
  private activePlayerId: string | null = null;
  private holeFinishCounter = 0;
  private strokeQueueThisRound: string[] = [];

  private players = new Map<string, InternalGolfPlayer>();
  private balls = new Map<string, GolfBallPhysicsState>();
  private playerOrder: string[] = [];

  private phaseStartedAt = Date.now();
  private phaseEndsAt: number | null = null;
  private simTimeMs = 0;
  private lastTickMs = Date.now();
  private shotElapsedSec = 0;
  private previewAimYaw = 0;
  private previewPower = 0.48;
  private lastFrameEmitMs = 0;
  private physicsAccumulatorSec = 0;

  private lastShotSummary: Golf3DPublicState['lastShotSummary'] = null;

  private tickInterval: ReturnType<typeof setInterval> | null = null;
  private phaseTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly holeIntroMs: number;
  private readonly holeResultsMs: number;
  private readonly turnTimeoutSecOverride?: number;
  private readonly onStateChanged: (state: Golf3DPublicState) => void;
  private readonly onFrameTick: (frame: Golf3DFrameState) => void;

  constructor(options: Golf3dEngineOptions) {
    this.holeIntroMs = options.timings?.holeIntroMs ?? 2400;
    this.holeResultsMs = options.timings?.holeResultsMs ?? 4500;
    this.turnTimeoutSecOverride = options.timings?.turnTimeoutSecOverride;
    if (options.timings?.defaultTurnTimeoutSec) {
      this.config.turnTimeoutSec = options.timings.defaultTurnTimeoutSec;
    }
    this.onStateChanged = options.onStateChanged;
    this.onFrameTick = options.onFrameTick;

    this.playlist = selectGolfPlaylist(this.config.holeCount, this.config.themeFilter);
    this.syncPlayers(options.players);
  }

  syncPlayers(roomPlayers: readonly Player[]): void {
    const incomingIds = new Set(roomPlayers.map((p) => p.id));

    for (const [id] of this.players) {
      if (!incomingIds.has(id)) {
        if (this.phase === 'SETUP') {
          this.players.delete(id);
          this.balls.delete(id);
          this.playerOrder = this.playerOrder.filter((pid) => pid !== id);
        } else {
          const existing = this.players.get(id);
          if (existing) {
            existing.connected = false;
          }
        }
      }
    }

    for (const rp of roomPlayers) {
      const existing = this.players.get(rp.id);
      if (existing) {
        existing.nickname = rp.nickname;
        existing.colorHex = rp.colorHex;
        existing.emblem = rp.emblem;
        existing.connected = rp.connected;
      } else {
        const initialStrokes = new Array<number | null>(this.playlist.length).fill(null);
        this.players.set(rp.id, {
          playerId: rp.id,
          nickname: rp.nickname,
          colorHex: rp.colorHex,
          emblem: rp.emblem,
          connected: rp.connected,
          strokesCurrentHole: 0,
          totalStrokes: 0,
          holeStrokes: initialStrokes,
          holedCurrent: this.phase !== 'SETUP',
          holeOrder: null,
          lastAimYaw: 0,
          lastPower: 0.48,
        });
        this.playerOrder.push(rp.id);
      }
    }

    this.emitState();
  }

  updateConfig(partial: Partial<GolfConfig>): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Solo podés cambiar la configuración antes de iniciar el torneo de minigolf.' };
    }
    if (partial.holeCount && [4, 6, 8, 10].includes(partial.holeCount)) {
      this.config.holeCount = partial.holeCount;
    }
    if (partial.themeFilter) {
      this.config.themeFilter = partial.themeFilter;
    }
    if (partial.maxStrokes && [8, 10, 12].includes(partial.maxStrokes)) {
      this.config.maxStrokes = partial.maxStrokes;
    }
    if (partial.turnTimeoutSec && [35, 45, 60].includes(partial.turnTimeoutSec)) {
      this.config.turnTimeoutSec = partial.turnTimeoutSec;
    }
    if (typeof partial.showTrajectoryHint === 'boolean') {
      this.config.showTrajectoryHint = partial.showTrajectoryHint;
    }

    this.playlist = selectGolfPlaylist(this.config.holeCount, this.config.themeFilter);
    for (const p of this.players.values()) {
      p.holeStrokes = new Array<number | null>(this.playlist.length).fill(null);
    }
    this.emitState();
    return { ok: true };
  }

  startMatch(): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'La partida de minigolf ya comenzó.' };
    }
    if (this.players.size === 0) {
      return { ok: false, error: 'Hace falta al menos 1 jugador para empezar.' };
    }
    this.beginMatchFlow();
    return { ok: true };
  }

  playAgain(keepSettings = true): { ok: true } | { ok: false; error: string } {
    this.stopLoops();
    this.matchId = crypto.randomUUID();
    if (!keepSettings) {
      this.config = {
        holeCount: 6,
        themeFilter: 'all',
        maxStrokes: 10,
        turnTimeoutSec: 45,
        showTrajectoryHint: true,
      };
    }
    this.playlist = selectGolfPlaylist(this.config.holeCount, this.config.themeFilter);
    this.currentHoleIndex = 0;
    this.turnNumber = 0;
    this.activePlayerId = null;
    this.lastShotSummary = null;
    for (const p of this.players.values()) {
      p.strokesCurrentHole = 0;
      p.totalStrokes = 0;
      p.holeStrokes = new Array<number | null>(this.playlist.length).fill(null);
      p.holedCurrent = false;
      p.holeOrder = null;
    }
    this.balls.clear();
    if (keepSettings) {
      this.beginMatchFlow();
    } else {
      this.phase = 'SETUP';
      this.phaseStartedAt = Date.now();
      this.phaseEndsAt = null;
      this.emitState();
    }
    return { ok: true };
  }

  updateAim(
    playerId: string,
    payload: GolfAimUpdatePayload,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'AIMING' || this.activePlayerId !== playerId) {
      return { ok: false, error: 'No es tu turno de apuntar.' };
    }
    if (!Number.isFinite(payload.aimYaw) || !Number.isFinite(payload.power)) {
      return { ok: false, error: 'Parámetros de tiro inválidos.' };
    }
    this.previewAimYaw = payload.aimYaw;
    this.previewPower = Math.max(0.05, Math.min(1, payload.power));
    const player = this.players.get(playerId);
    if (player) {
      player.lastAimYaw = this.previewAimYaw;
      player.lastPower = this.previewPower;
    }
    const now = Date.now();
    if (now - this.lastFrameEmitMs >= 30) {
      this.lastFrameEmitMs = now;
      this.emitFrame();
    }
    return { ok: true };
  }

  shoot(
    playerId: string,
    payload: GolfShootPayload,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'AIMING') {
      return { ok: false, error: 'Esperá a que termine la jugada en curso.' };
    }
    if (this.activePlayerId !== playerId) {
      return { ok: false, error: 'Todavía no es tu turno.' };
    }
    if (!Number.isFinite(payload.aimYaw) || !Number.isFinite(payload.power)) {
      return { ok: false, error: 'Datos de tiro inválidos.' };
    }
    const ball = this.balls.get(playerId);
    const player = this.players.get(playerId);
    if (!ball || !player || player.holedCurrent) {
      return { ok: false, error: 'Tu pelota ya completó este hoyo.' };
    }

    this.clearPhaseTimer();
    const clampedPower = Math.max(0.05, Math.min(1, payload.power));
    this.previewAimYaw = payload.aimYaw;
    this.previewPower = clampedPower;
    player.lastAimYaw = payload.aimYaw;
    player.lastPower = clampedPower;

    player.strokesCurrentHole += 1;
    player.totalStrokes += 1;
    player.holeStrokes[this.currentHoleIndex] = player.strokesCurrentHole;

    const speed = shotPowerToSpeed(clampedPower);
    const launchSurf = sampleHoleSurfaceAt(
      this.getCurrentHole(),
      ball.x,
      ball.y + 0.15,
      ball.z,
      this.simTimeMs / 1000,
    );
    if (launchSurf.found && !launchSurf.isMovingPlatform) {
      ball.lastSafeX = ball.x;
      ball.lastSafeY = ball.y;
      ball.lastSafeZ = ball.z;
    }
    ball.vx = Math.sin(payload.aimYaw) * speed;
    ball.vz = Math.cos(payload.aimYaw) * speed;
    ball.vy = 0;
    ball.restTimerSec = 0;
    ball.outOfBoundsFlash = false;
    ball.lastImpactType = 'putt';
    ball.impactSeq += 1;

    this.phase = 'SHOT_IN_FLIGHT';
    this.shotElapsedSec = 0;
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.emitState();
    this.emitFrame();
    return { ok: true };
  }

  nextPhaseByHost(): { ok: true } | { ok: false; error: string } {
    if (this.phase === 'HOLE_INTRO') {
      this.enterAimingTurn();
      return { ok: true };
    }
    if (this.phase === 'HOLE_RESULTS') {
      this.advanceFromHoleResults();
      return { ok: true };
    }
    return { ok: false, error: 'No hay transición manual disponible en esta fase.' };
  }

  getPublicState(): Golf3DPublicState {
    const hole = this.getCurrentHole();
    const totalPar = this.playlist.reduce((acc, h) => acc + h.par, 0);
    const parCompletedSoFar = this.computeCompletedParSum();

    const standingsRows: GolfStandingRow[] = Array.from(this.players.values())
      .map((p) => {
        const holesDone = p.holeStrokes.filter((s) => s !== null).length;
        return {
          playerId: p.playerId,
          nickname: p.nickname,
          colorHex: p.colorHex,
          emblem: p.emblem,
          rank: 1,
          totalStrokes: p.totalStrokes,
          relativeToPar: p.totalStrokes - parCompletedSoFar,
          holesCompleted: holesDone,
          holeStrokes: [...p.holeStrokes],
        };
      })
      .sort((a, b) => {
        if (a.totalStrokes !== b.totalStrokes) {
          return a.totalStrokes - b.totalStrokes;
        }
        return b.holesCompleted - a.holesCompleted;
      });

    standingsRows.forEach((row, idx) => {
      if (idx > 0 && row.totalStrokes === standingsRows[idx - 1].totalStrokes) {
        row.rank = standingsRows[idx - 1].rank;
      } else {
        row.rank = idx + 1;
      }
    });

    const playersList: GolfPlayerState[] = Array.from(this.players.values()).map((p) => {
      const ball = this.balls.get(p.playerId);
      const dist = ball
        ? Math.hypot(ball.x - hole.cup.x, ball.z - hole.cup.z)
        : Math.hypot(hole.tee.x - hole.cup.x, hole.tee.z - hole.cup.z);
      const st = standingsRows.find((r) => r.playerId === p.playerId);
      return {
        playerId: p.playerId,
        nickname: p.nickname,
        colorHex: p.colorHex,
        emblem: p.emblem,
        connected: p.connected,
        strokesCurrentHole: p.strokesCurrentHole,
        totalStrokes: p.totalStrokes,
        relativeToPar: p.totalStrokes - parCompletedSoFar,
        holeStrokes: [...p.holeStrokes],
        holedCurrent: p.holedCurrent,
        holeOrder: p.holeOrder,
        distanceToCup: Number(dist.toFixed(2)),
        rank: st?.rank ?? 1,
      };
    });

    return {
      matchId: this.matchId,
      phase: this.phase,
      config: { ...this.config },
      playlist: this.playlist.map((h) => ({
        id: h.id,
        name: h.name,
        theme: h.theme,
        difficulty: h.difficulty,
        par: h.par,
        description: h.description,
      })),
      currentHoleIndex: this.currentHoleIndex,
      totalHoles: this.playlist.length,
      totalPar,
      activePlayerId: this.activePlayerId,
      turnNumber: this.turnNumber,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      serverNow: Date.now(),
      players: playersList,
      standings: standingsRows,
      lastShotSummary: this.lastShotSummary,
    };
  }

  getFrameState(): Golf3DFrameState {
    return {
      matchId: this.matchId,
      holeIndex: this.currentHoleIndex,
      simTimeMs: Math.round(this.simTimeMs),
      serverTimestamp: Date.now(),
      activePlayerId: this.activePlayerId,
      previewAimYaw: this.previewAimYaw,
      previewPower: this.previewPower,
      balls: Array.from(this.balls.values()).map((b) => ({
        playerId: b.playerId,
        x: Number(b.x.toFixed(4)),
        y: Number(b.y.toFixed(4)),
        z: Number(b.z.toFixed(4)),
        vx: Number(b.vx.toFixed(3)),
        vy: Number(b.vy.toFixed(3)),
        vz: Number(b.vz.toFixed(3)),
        holed: b.holed,
        inCannon: b.inCannon,
        outOfBoundsFlash: b.outOfBoundsFlash,
        lastImpactType: b.lastImpactType,
        impactSeq: b.impactSeq,
      })),
    };
  }

  dispose(): void {
    this.stopLoops();
  }

  private beginMatchFlow(): void {
    this.playlist = selectGolfPlaylist(this.config.holeCount, this.config.themeFilter);
    this.currentHoleIndex = 0;
    this.simTimeMs = 0;
    for (const p of this.players.values()) {
      p.strokesCurrentHole = 0;
      p.totalStrokes = 0;
      p.holeStrokes = new Array<number | null>(this.playlist.length).fill(null);
      p.holedCurrent = false;
      p.holeOrder = null;
    }
    this.startSimulationLoop();
    this.startHoleIntro();
  }

  private startHoleIntro(): void {
    this.clearPhaseTimer();
    const hole = this.getCurrentHole();
    this.effectiveWalls = getEffectiveHoleWalls(hole);
    this.holeFinishCounter = 0;
    this.turnNumber = 0;
    this.activePlayerId = null;
    this.lastShotSummary = null;

    this.balls.clear();
    const defaultAim = Math.atan2(hole.cup.x - hole.tee.x, hole.cup.z - hole.tee.z);
    const activeIds = Array.from(this.players.keys());

    activeIds.forEach((pid, idx) => {
      const player = this.players.get(pid);
      if (!player) {
        return;
      }
      player.strokesCurrentHole = 0;
      player.holedCurrent = false;
      player.holeOrder = null;
      player.lastAimYaw = defaultAim;
      player.lastPower = 0.45;

      // Ligero desplazamiento lateral en tee si hay varios jugadores para que todas las pelotas sean visibles sin solaparse
      const offsetAngle = (idx - (activeIds.length - 1) * 0.5) * 0.18;
      const sx = hole.tee.x + offsetAngle * 0.45;
      const sz = hole.tee.z - Math.abs(idx - (activeIds.length - 1) * 0.5) * 0.05;
      const surf = sampleHoleSurfaceAt(hole, sx, hole.tee.y + 0.5, sz, this.simTimeMs / 1000);
      const sy = surf.found ? surf.surfaceY + GOLF_BALL_RADIUS : hole.tee.y;

      this.balls.set(pid, {
        playerId: pid,
        x: sx,
        y: sy,
        z: sz,
        vx: 0,
        vy: 0,
        vz: 0,
        lastSafeX: sx,
        lastSafeY: sy,
        lastSafeZ: sz,
        holed: false,
        inCannon: false,
        cannonId: null,
        cannonTimerSec: 0,
        cannonCooldownSec: 0,
        bounceCooldownSec: 0,
        lipOutCooldownSec: 0,
        hazardResetTimerSec: 0,
        restTimerSec: 0,
        outOfBoundsFlash: false,
        lastImpactType: 'none',
        impactSeq: 0,
      });
    });

    this.strokeQueueThisRound = this.playerOrder.filter((pid) => this.players.has(pid));
    this.phase = 'HOLE_INTRO';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.holeIntroMs;
    this.emitState();
    this.emitFrame();

    this.phaseTimer = setTimeout(() => {
      if (this.phase === 'HOLE_INTRO') {
        this.enterAimingTurn();
      }
    }, this.holeIntroMs);
  }

  private enterAimingTurn(): void {
    this.clearPhaseTimer();

    // Elegir siguiente jugador activo no embocado
    const nextPlayerId = this.pickNextPlayerForTurn();
    if (!nextPlayerId) {
      this.finishCurrentHole();
      return;
    }

    const player = this.players.get(nextPlayerId);
    const ball = this.balls.get(nextPlayerId);
    const hole = this.getCurrentHole();
    if (!player || !ball) {
      this.finishCurrentHole();
      return;
    }

    this.activePlayerId = nextPlayerId;
    this.turnNumber += 1;
    // Apuntar por defecto hacia el hoyo desde la posición actual de la bola
    const autoAim = Math.atan2(hole.cup.x - ball.x, hole.cup.z - ball.z);
    this.previewAimYaw = autoAim;
    this.previewPower = player.lastPower || 0.45;
    player.lastAimYaw = this.previewAimYaw;

    // Si el jugador está desconectado, darle un breve margen de 4s y ejecutar tiro automático suave para no trabar la partida
    const timeoutMs = this.turnTimeoutSecOverride
      ? this.turnTimeoutSecOverride * 1000
      : player.connected
        ? this.config.turnTimeoutSec * 1000
        : 4000;
    this.phase = 'AIMING';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + timeoutMs;
    this.emitState();
    this.emitFrame();

    this.phaseTimer = setTimeout(() => {
      if (this.phase === 'AIMING' && this.activePlayerId === nextPlayerId) {
        this.shoot(nextPlayerId, {
          aimYaw: this.previewAimYaw,
          power: player.connected ? this.previewPower : 0.35,
        });
      }
    }, timeoutMs);
  }

  private pickNextPlayerForTurn(): string | null {
    // Limpiar de la cola actual a los que ya completaron o superaron maxStrokes
    this.strokeQueueThisRound = this.strokeQueueThisRound.filter((pid) => {
      const p = this.players.get(pid);
      return p && !p.holedCurrent;
    });

    if (this.strokeQueueThisRound.length > 0) {
      return this.strokeQueueThisRound.shift() ?? null;
    }

    // Nueva ronda de golpes: ordenar de más lejos del hoyo a más cerca (regla Golf It!)
    const hole = this.getCurrentHole();
    const remaining = Array.from(this.players.values())
      .filter((p) => !p.holedCurrent)
      .sort((a, b) => {
        const ba = this.balls.get(a.playerId);
        const bb = this.balls.get(b.playerId);
        const da = ba ? Math.hypot(ba.x - hole.cup.x, ba.z - hole.cup.z) : 0;
        const db = bb ? Math.hypot(bb.x - hole.cup.x, bb.z - hole.cup.z) : 0;
        return db - da;
      })
      .map((p) => p.playerId);

    if (remaining.length === 0) {
      return null;
    }

    const first = remaining.shift() ?? null;
    this.strokeQueueThisRound = remaining;
    return first;
  }

  private startSimulationLoop(): void {
    if (this.tickInterval) {
      return;
    }
    this.lastTickMs = Date.now();
    this.tickInterval = setInterval(() => {
      this.tickSimulation();
    }, 1000 / 30);
  }

  private tickSimulation(): void {
    const now = Date.now();
    const elapsedSec = Math.min(0.5, Math.max(0.001, (now - this.lastTickMs) / 1000));
    this.lastTickMs = now;
    this.physicsAccumulatorSec += elapsedSec;

    const fixedDt = 1 / 60;
    let framesRun = 0;

    while (this.physicsAccumulatorSec >= fixedDt && framesRun < 15) {
      this.physicsAccumulatorSec -= fixedDt;
      framesRun += 1;

      if (
        this.phase === 'HOLE_INTRO' ||
        this.phase === 'AIMING' ||
        this.phase === 'SHOT_IN_FLIGHT'
      ) {
        this.simTimeMs += fixedDt * 1000;
      }

      if (this.phase === 'SHOT_IN_FLIGHT' && this.activePlayerId) {
        const hole = this.getCurrentHole();
        const activeBall = this.balls.get(this.activePlayerId);
        const activePlayer = this.players.get(this.activePlayerId);
        if (!activeBall || !activePlayer) {
          this.enterAimingTurn();
          break;
        }

        this.shotElapsedSec += fixedDt;
        const stepRes = stepGolfBallPhysics({
          hole,
          effectiveWalls: this.effectiveWalls,
          ball: activeBall,
          dt: fixedDt,
          simTimeSec: this.simTimeMs / 1000,
          isActiveShotBall: true,
          includeDynamicObstacles: true,
        });

        const timedOutShot = this.shotElapsedSec >= 13.5;
        if (stepRes.holedNow || stepRes.hazardReset || stepRes.settled || timedOutShot) {
          if (timedOutShot) {
            activeBall.vx = 0;
            activeBall.vy = 0;
            activeBall.vz = 0;
          }

          if (stepRes.hazardReset && activePlayer.strokesCurrentHole < this.config.maxStrokes) {
            activePlayer.strokesCurrentHole += 1;
            activePlayer.totalStrokes += 1;
            activePlayer.holeStrokes[this.currentHoleIndex] = activePlayer.strokesCurrentHole;
          }

          if (stepRes.holedNow) {
            activePlayer.holedCurrent = true;
            this.holeFinishCounter += 1;
            activePlayer.holeOrder = this.holeFinishCounter;
            this.lastShotSummary = {
              playerId: activePlayer.playerId,
              nickname: activePlayer.nickname,
              strokeNumber: activePlayer.strokesCurrentHole,
              outcome: 'holed',
            };
          } else if (activePlayer.strokesCurrentHole >= this.config.maxStrokes) {
            activePlayer.holedCurrent = true;
            activeBall.holed = true;
            this.holeFinishCounter += 1;
            activePlayer.holeOrder = this.holeFinishCounter;
            this.lastShotSummary = {
              playerId: activePlayer.playerId,
              nickname: activePlayer.nickname,
              strokeNumber: activePlayer.strokesCurrentHole,
              outcome: 'max_strokes',
            };
          } else if (stepRes.hazardReset) {
            this.lastShotSummary = {
              playerId: activePlayer.playerId,
              nickname: activePlayer.nickname,
              strokeNumber: activePlayer.strokesCurrentHole,
              outcome: 'hazard',
            };
          } else {
            this.lastShotSummary = {
              playerId: activePlayer.playerId,
              nickname: activePlayer.nickname,
              strokeNumber: activePlayer.strokesCurrentHole,
              outcome: 'settled',
            };
          }

          // Pasar al siguiente turno o cerrar hoyo
          const anyRemaining = Array.from(this.players.values()).some((p) => !p.holedCurrent);
          if (!anyRemaining) {
            this.finishCurrentHole();
          } else {
            this.enterAimingTurn();
          }
          break;
        }
      }
    }

    if (framesRun > 0 && this.phase === 'SHOT_IN_FLIGHT') {
      this.emitFrame();
    } else if (this.phase === 'AIMING' || this.phase === 'HOLE_INTRO') {
      if (now - this.lastFrameEmitMs >= 80) {
        this.lastFrameEmitMs = now;
        this.emitFrame();
      }
    }
  }

  private finishCurrentHole(): void {
    this.clearPhaseTimer();
    this.activePlayerId = null;
    this.phase = 'HOLE_RESULTS';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.holeResultsMs;
    this.emitState();

    this.phaseTimer = setTimeout(() => {
      if (this.phase === 'HOLE_RESULTS') {
        this.advanceFromHoleResults();
      }
    }, this.holeResultsMs);
  }

  private advanceFromHoleResults(): void {
    this.clearPhaseTimer();
    if (this.currentHoleIndex + 1 < this.playlist.length) {
      this.currentHoleIndex += 1;
      this.startHoleIntro();
    } else {
      this.phase = 'PODIUM';
      this.phaseStartedAt = Date.now();
      this.phaseEndsAt = null;
      this.stopLoops();
      this.emitState();
    }
  }

  private getCurrentHole(): GolfHoleDefinition {
    return this.playlist[this.currentHoleIndex] ?? this.playlist[0];
  }

  private computeCompletedParSum(): number {
    let sum = 0;
    const upto =
      this.phase === 'HOLE_RESULTS' || this.phase === 'PODIUM'
        ? this.currentHoleIndex
        : this.currentHoleIndex - 1;
    for (let i = 0; i <= upto && i < this.playlist.length; i += 1) {
      sum += this.playlist[i].par;
    }
    return sum;
  }

  private clearPhaseTimer(): void {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
  }

  private stopLoops(): void {
    this.clearPhaseTimer();
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  private emitState(): void {
    this.onStateChanged(this.getPublicState());
  }

  private emitFrame(): void {
    this.onFrameTick(this.getFrameState());
  }
}
