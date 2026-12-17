import crypto from 'node:crypto';
import { selectCoopPlaylist } from '../src/shared/coop/levels.ts';
import { CoopLevelSimulation } from '../src/shared/coop/physics.ts';
import type {
  CoopConfig,
  CoopFrameState,
  CoopInputState,
  CoopLevelDefinition,
  CoopMatchPhase,
  CoopPublicState,
  CoopStandingRow,
} from '../src/shared/coop/types.ts';
import type { Player } from '../src/shared/types.ts';

export interface CoopTimingOptions {
  levelIntroMs?: number;
  levelClearMs?: number;
  minPlayersRequired?: number;
}

interface InternalCoopPlayer {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  levelsCleared: number;
  keysCollected: number;
  doorEntries: number;
  deaths: number;
}

export interface CoopEngineOptions {
  players: readonly Player[];
  timings?: CoopTimingOptions;
  onStateChanged: (state: CoopPublicState) => void;
  onFrameTick: (frame: CoopFrameState) => void;
}

export class CoopMatchEngine {
  private matchId = crypto.randomUUID();
  private phase: CoopMatchPhase = 'SETUP';
  private config: CoopConfig = {
    startWorld: 1,
    mode: 'single_world',
  };
  private playlist: CoopLevelDefinition[] = [];
  private currentIndex = 0;
  private completedLevelsCount = 0;
  private totalRunElapsedMs = 0;

  private players = new Map<string, InternalCoopPlayer>();
  private inputs = new Map<string, CoopInputState>();
  private sim: CoopLevelSimulation | null = null;

  private phaseStartedAt = Date.now();
  private phaseEndsAt: number | null = null;
  private lastTickMs = Date.now();
  private physicsAccumulatorSec = 0;

  private tickInterval: ReturnType<typeof setInterval> | null = null;
  private phaseTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly levelIntroMs: number;
  private readonly levelClearMs: number;
  private readonly minPlayersRequired: number;
  private readonly onStateChanged: (state: CoopPublicState) => void;
  private readonly onFrameTick: (frame: CoopFrameState) => void;

  constructor(options: CoopEngineOptions) {
    this.levelIntroMs = options.timings?.levelIntroMs ?? 1700;
    this.levelClearMs = options.timings?.levelClearMs ?? 2200;
    this.minPlayersRequired = options.timings?.minPlayersRequired ?? 2;
    this.onStateChanged = options.onStateChanged;
    this.onFrameTick = options.onFrameTick;

    this.playlist = selectCoopPlaylist(this.config);
    this.syncPlayers(options.players);
  }

  syncPlayers(roomPlayers: readonly Player[]): void {
    const incomingIds = new Set(roomPlayers.map((p) => p.id));

    for (const [id, existing] of this.players) {
      if (!incomingIds.has(id)) {
        if (this.phase === 'SETUP') {
          this.players.delete(id);
          this.inputs.delete(id);
        } else {
          existing.connected = false;
          this.inputs.delete(id);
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
        this.players.set(rp.id, {
          playerId: rp.id,
          nickname: rp.nickname,
          colorHex: rp.colorHex,
          emblem: rp.emblem,
          connected: rp.connected,
          levelsCleared: 0,
          keysCollected: 0,
          doorEntries: 0,
          deaths: 0,
        });
      }
    }

    if (this.sim) {
      this.sim.syncConnectionState(this.getRosterForSim());
    }
    this.emitState();
  }

  updateConfig(partial: Partial<CoopConfig>): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Solo podés cambiar el mundo o modo antes de iniciar.' };
    }
    if (partial.startWorld && [1, 2, 3, 4, 5, 6].includes(partial.startWorld)) {
      this.config.startWorld = partial.startWorld;
    }
    if (partial.mode && (partial.mode === 'single_world' || partial.mode === 'full_campaign')) {
      this.config.mode = partial.mode;
    }
    this.playlist = selectCoopPlaylist(this.config);
    this.emitState();
    return { ok: true };
  }

  startMatch(): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'La partida cooperativa ya está en curso.' };
    }
    const activePlayers = Array.from(this.players.values()).filter((p) => p.connected);
    if (activePlayers.length < this.minPlayersRequired) {
      return {
        ok: false,
        error: `Vértice Co-Op requiere al menos ${this.minPlayersRequired} jugadores conectados.`,
      };
    }
    this.beginMatchFlow();
    return { ok: true };
  }

  playAgain(keepSettings = true): { ok: true } | { ok: false; error: string } {
    this.stopLoops();
    this.matchId = crypto.randomUUID();
    if (!keepSettings) {
      this.config = { startWorld: 1, mode: 'single_world' };
    }
    this.playlist = selectCoopPlaylist(this.config);
    this.currentIndex = 0;
    this.completedLevelsCount = 0;
    this.totalRunElapsedMs = 0;
    for (const p of this.players.values()) {
      p.levelsCleared = 0;
      p.keysCollected = 0;
      p.doorEntries = 0;
      p.deaths = 0;
    }
    this.inputs.clear();
    if (keepSettings) {
      this.beginMatchFlow();
    } else {
      this.sim = null;
      this.phase = 'SETUP';
      this.phaseStartedAt = Date.now();
      this.phaseEndsAt = null;
      this.emitState();
    }
    return { ok: true };
  }

  setInput(
    playerId: string,
    payload: { left: boolean; right: boolean; up: boolean; down: boolean; jump: boolean },
  ): void {
    if (!this.players.has(playerId)) return;
    const prev = this.inputs.get(playerId);
    const jumpHeld = Boolean(payload.jump);
    const justPressed = jumpHeld && !(prev?.jumpHeld ?? false);

    this.inputs.set(playerId, {
      left: Boolean(payload.left),
      right: Boolean(payload.right),
      up: Boolean(payload.up),
      down: Boolean(payload.down),
      jumpHeld,
      jumpQueued: Boolean(prev?.jumpQueued) || justPressed,
    });
  }

  restartLevel(): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'PLAYING' || !this.sim) {
      return { ok: false, error: 'Solo podés reiniciar durante un nivel activo.' };
    }
    this.syncSimStatsBackToPlayers();
    this.sim.resetLevel(this.getRosterForSim());
    this.emitFrame();
    this.emitState();
    return { ok: true };
  }

  skipLevelByHost(): { ok: true } | { ok: false; error: string } {
    if (this.phase === 'LEVEL_INTRO') {
      this.enterPlaying();
      return { ok: true };
    }
    if (this.phase === 'LEVEL_CLEAR') {
      this.advanceToNextLevelOrPodium();
      return { ok: true };
    }
    if (this.phase === 'PLAYING') {
      this.syncSimStatsBackToPlayers();
      this.advanceToNextLevelOrPodium();
      return { ok: true };
    }
    return { ok: false, error: 'No se puede avanzar de nivel en esta fase.' };
  }

  finishToPodium(): { ok: true } | { ok: false; error: string } {
    if (this.phase === 'SETUP' || this.phase === 'PODIUM') {
      return { ok: false, error: 'No hay partida activa para cerrar.' };
    }
    this.syncSimStatsBackToPlayers();
    this.enterPodium();
    return { ok: true };
  }

  getPublicState(): CoopPublicState {
    const level = this.getCurrentLevel();
    const standingsRows: CoopStandingRow[] = Array.from(this.players.values())
      .map((p) => {
        const rawScore =
          p.levelsCleared * 250 +
          p.keysCollected * 40 +
          p.doorEntries * 25 -
          p.deaths * 10;
        const score = Math.max(0, rawScore);
        return {
          playerId: p.playerId,
          nickname: p.nickname,
          colorHex: p.colorHex,
          emblem: p.emblem,
          rank: 1,
          levelsCleared: p.levelsCleared,
          keysCollected: p.keysCollected,
          doorEntries: p.doorEntries,
          deaths: p.deaths,
          score,
        };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.keysCollected !== a.keysCollected) return b.keysCollected - a.keysCollected;
        return a.deaths - b.deaths;
      });

    standingsRows.forEach((row, idx) => {
      if (idx > 0 && row.score === standingsRows[idx - 1].score) {
        row.rank = standingsRows[idx - 1].rank;
      } else {
        row.rank = idx + 1;
      }
    });

    const frame = this.sim?.getFrameState(this.matchId, this.currentIndex);
    const framePlayerMap = new Map(frame?.players.map((fp) => [fp.playerId, fp]) ?? []);

    return {
      matchId: this.matchId,
      phase: this.phase,
      config: { ...this.config },
      currentLevelNumber: level.levelNumber,
      currentWorldIndex: level.worldIndex,
      totalLevelsInRun: this.playlist.length,
      completedLevelsCount: this.completedLevelsCount,
      totalRunElapsedMs: Math.round(this.totalRunElapsedMs),
      levelMeta: {
        id: level.id,
        levelNumber: level.levelNumber,
        worldIndex: level.worldIndex,
        worldTheme: level.worldTheme,
        worldName: level.worldName,
        name: level.name,
        hint: level.hint,
        keysTotal: level.keys.length,
      },
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      serverNow: Date.now(),
      players: Array.from(this.players.values()).map((p) => {
        const fp = framePlayerMap.get(p.playerId);
        return {
          playerId: p.playerId,
          nickname: p.nickname,
          colorHex: p.colorHex,
          emblem: p.emblem,
          connected: p.connected,
          keysCollected: p.keysCollected,
          deaths: p.deaths,
          inExit: fp?.inExit ?? false,
        };
      }),
      standings: standingsRows,
    };
  }

  getFrameState(): CoopFrameState | null {
    if (!this.sim) return null;
    return this.sim.getFrameState(this.matchId, this.currentIndex);
  }

  dispose(): void {
    this.stopLoops();
  }

  private beginMatchFlow(): void {
    this.playlist = selectCoopPlaylist(this.config);
    this.currentIndex = 0;
    this.completedLevelsCount = 0;
    this.totalRunElapsedMs = 0;
    for (const p of this.players.values()) {
      p.levelsCleared = 0;
      p.keysCollected = 0;
      p.doorEntries = 0;
      p.deaths = 0;
    }
    this.startLevelIntro();
  }

  private startLevelIntro(): void {
    this.clearPhaseTimer();
    this.stopTickLoop();
    const level = this.getCurrentLevel();
    this.sim = new CoopLevelSimulation(level, this.getRosterForSim());
    this.inputs.clear();

    this.phase = 'LEVEL_INTRO';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.levelIntroMs;
    this.emitState();
    this.emitFrame();

    this.phaseTimer = setTimeout(() => {
      if (this.phase === 'LEVEL_INTRO') {
        this.enterPlaying();
      }
    }, this.levelIntroMs);
  }

  private enterPlaying(): void {
    this.clearPhaseTimer();
    this.phase = 'PLAYING';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.physicsAccumulatorSec = 0;
    this.lastTickMs = Date.now();
    this.emitState();
    this.emitFrame();
    this.startTickLoop();
  }

  private startTickLoop(): void {
    if (this.tickInterval) return;
    this.lastTickMs = Date.now();
    this.tickInterval = setInterval(() => {
      this.tickPlaying();
    }, 1000 / 30);
  }

  private tickPlaying(): void {
    if (this.phase !== 'PLAYING' || !this.sim) return;
    const now = Date.now();
    const frameDt = Math.min(0.05, Math.max(0.005, (now - this.lastTickMs) / 1000));
    this.lastTickMs = now;
    this.totalRunElapsedMs += frameDt * 1000;

    const fixedDt = 1 / 60;
    this.physicsAccumulatorSec += frameDt;
    let clearedNow = false;
    while (this.physicsAccumulatorSec >= fixedDt) {
      this.physicsAccumulatorSec -= fixedDt;
      const res = this.sim.step(fixedDt, this.inputs);
      if (res.clearedNow) {
        clearedNow = true;
        break;
      }
    }

    this.emitFrame();

    if (clearedNow) {
      this.handleLevelCleared();
    }
  }

  private handleLevelCleared(): void {
    this.clearPhaseTimer();
    this.stopTickLoop();
    this.syncSimStatsBackToPlayers();
    this.completedLevelsCount += 1;
    for (const p of this.players.values()) {
      if (p.connected) {
        p.levelsCleared += 1;
      }
    }

    this.phase = 'LEVEL_CLEAR';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.levelClearMs;
    this.emitState();

    this.phaseTimer = setTimeout(() => {
      if (this.phase === 'LEVEL_CLEAR') {
        this.advanceToNextLevelOrPodium();
      }
    }, this.levelClearMs);
  }

  private advanceToNextLevelOrPodium(): void {
    this.clearPhaseTimer();
    this.stopTickLoop();
    if (this.currentIndex + 1 < this.playlist.length) {
      this.currentIndex += 1;
      this.startLevelIntro();
    } else {
      this.enterPodium();
    }
  }

  private enterPodium(): void {
    this.clearPhaseTimer();
    this.stopTickLoop();
    this.phase = 'PODIUM';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.emitState();
  }

  private syncSimStatsBackToPlayers(): void {
    if (!this.sim) return;
    const stats = this.sim.getPlayerStats();
    for (const [pid, st] of stats) {
      const p = this.players.get(pid);
      if (p) {
        p.deaths = st.deaths;
        p.keysCollected = st.keysCollectedCount;
        p.doorEntries = st.doorEntriesCount;
      }
    }
  }

  private getRosterForSim() {
    return Array.from(this.players.values()).map((p) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      colorHex: p.colorHex,
      emblem: p.emblem,
      connected: p.connected,
      deaths: p.deaths,
      keysCollectedCount: p.keysCollected,
      doorEntriesCount: p.doorEntries,
    }));
  }

  private getCurrentLevel(): CoopLevelDefinition {
    return this.playlist[this.currentIndex] ?? this.playlist[0];
  }

  private clearPhaseTimer(): void {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
  }

  private stopTickLoop(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  private stopLoops(): void {
    this.clearPhaseTimer();
    this.stopTickLoop();
  }

  private emitState(): void {
    this.onStateChanged(this.getPublicState());
  }

  private emitFrame(): void {
    const f = this.getFrameState();
    if (f) {
      this.onFrameTick(f);
    }
  }
}
