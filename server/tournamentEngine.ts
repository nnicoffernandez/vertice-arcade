import crypto from 'node:crypto';
import { getGameById, getGameCatalog } from '../src/shared/gameRegistry.ts';
import { computeTournamentGamePoints } from '../src/shared/tournament/scoring.ts';
import type {
  TournamentGameHistoryEntry,
  TournamentGamePlayerResult,
  TournamentGameSlot,
  TournamentPhase,
  TournamentPublicState,
  TournamentRawGameEntry,
  TournamentScoringMode,
  TournamentStandingRow,
} from '../src/shared/tournament/types.ts';
import type { Player } from '../src/shared/types.ts';

const MAX_TOURNAMENT_NAME_LEN = 42;
const MAX_TOURNAMENT_GAMES = 24;

interface ParticipantRecord {
  playerId: string;
  nickname: string;
  colorId: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  joinedAt: number;
  totalPoints: number;
  lastGamePoints: number;
  gamesPlayed: number;
  winsCount: number;
  bestGamePoints: number;
}

export class TournamentEngine {
  private readonly tournamentId: string;
  private name: string;
  private phase: TournamentPhase = 'CONFIGURING';
  private scoringMode: TournamentScoringMode = 'normalized-1000';
  private queue: TournamentGameSlot[] = [];
  private currentSlotIndex = 0;
  private activeMatchId: string | null = null;
  private participants = new Map<string, ParticipantRecord>();
  private history: TournamentGameHistoryEntry[] = [];
  private processedMatchIds = new Set<string>();
  private readonly createdAt: number;
  private updatedAt: number;
  private finishedAt: number | null = null;

  constructor(params: {
    players: readonly Player[];
    name?: string;
    gameIds?: readonly string[];
    scoringMode?: TournamentScoringMode;
  }) {
    const now = Date.now();
    this.tournamentId = crypto.randomUUID();
    this.createdAt = now;
    this.updatedAt = now;
    this.name = this.sanitizeName(params.name ?? 'Copa Vértice Arcade');
    if (params.scoringMode === 'podium-points' || params.scoringMode === 'normalized-1000') {
      this.scoringMode = params.scoringMode;
    }

    const defaultIds =
      params.gameIds && params.gameIds.length > 0
        ? params.gameIds
        : getGameCatalog()
            .filter((g) => g.availability === 'PLAYABLE' && g.minPlayers <= Math.max(1, params.players.length))
            .slice(0, 3)
            .map((g) => g.id);

    this.setQueueFromGameIds(defaultIds);
    this.syncPlayers(params.players);
  }

  getPhase(): TournamentPhase {
    return this.phase;
  }

  getCurrentSlot(): TournamentGameSlot | null {
    return this.queue[this.currentSlotIndex] ?? null;
  }

  getNextSlot(): TournamentGameSlot | null {
    return this.queue[this.currentSlotIndex + 1] ?? null;
  }

  getRequiredMinPlayers(): number {
    if (this.queue.length === 0) {
      return 1;
    }
    return Math.max(...this.queue.map((slot) => slot.minPlayers));
  }

  syncPlayers(players: readonly Player[]): void {
    const activeIds = new Set<string>();
    for (const p of players) {
      activeIds.add(p.id);
      const existing = this.participants.get(p.id);
      if (existing) {
        existing.nickname = p.nickname;
        existing.colorId = p.colorId;
        existing.colorHex = p.colorHex;
        existing.emblem = p.emblem;
        existing.connected = p.connected;
      } else {
        this.participants.set(p.id, {
          playerId: p.id,
          nickname: p.nickname,
          colorId: p.colorId,
          colorHex: p.colorHex,
          emblem: p.emblem,
          connected: p.connected,
          joinedAt: p.joinedAt,
          totalPoints: 0,
          lastGamePoints: 0,
          gamesPlayed: 0,
          winsCount: 0,
          bestGamePoints: 0,
        });
      }
    }

    // Preservar participantes que ya sumaron puntos o jugaron; en CONFIGURING sí limpiar expulsados
    for (const [playerId, record] of this.participants.entries()) {
      if (!activeIds.has(playerId)) {
        if (this.phase === 'CONFIGURING' && record.gamesPlayed === 0) {
          this.participants.delete(playerId);
        } else {
          record.connected = false;
        }
      }
    }

    this.updatedAt = Date.now();
  }

  updateConfig(payload: {
    name?: string;
    gameIds?: string[];
    scoringMode?: TournamentScoringMode;
  }): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'CONFIGURING') {
      return { ok: false, error: 'El torneo ya comenzó y su formato está fijado.' };
    }

    if (typeof payload.name === 'string') {
      this.name = this.sanitizeName(payload.name);
    }

    if (payload.scoringMode === 'normalized-1000' || payload.scoringMode === 'podium-points') {
      this.scoringMode = payload.scoringMode;
    }

    if (Array.isArray(payload.gameIds)) {
      if (payload.gameIds.length === 0) {
        return { ok: false, error: 'El torneo debe tener al menos 1 juego en la lista.' };
      }
      if (payload.gameIds.length > MAX_TOURNAMENT_GAMES) {
        return {
          ok: false,
          error: `El torneo admite hasta ${MAX_TOURNAMENT_GAMES} juegos seguidos.`,
        };
      }
      const validation = this.setQueueFromGameIds(payload.gameIds);
      if (!validation.ok) {
        return validation;
      }
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  startTournament(players: readonly Player[]): { ok: true; firstGameId: string } | { ok: false; error: string } {
    if (this.phase !== 'CONFIGURING') {
      return { ok: false, error: 'El torneo ya fue iniciado.' };
    }
    this.syncPlayers(players);

    if (this.queue.length === 0) {
      return { ok: false, error: 'Elegí al menos un juego antes de iniciar el torneo.' };
    }

    const minNeeded = this.getRequiredMinPlayers();
    if (players.length < minNeeded) {
      const blockingGame = this.queue.find((slot) => slot.minPlayers > players.length);
      return {
        ok: false,
        error: blockingGame
          ? `${blockingGame.title} requiere al menos ${blockingGame.minPlayers} jugadores en la sala.`
          : `Se necesitan al menos ${minNeeded} jugadores en la sala.`,
      };
    }

    this.currentSlotIndex = 0;
    this.phase = 'IN_GAME';
    this.activeMatchId = null;
    this.updatedAt = Date.now();
    return { ok: true, firstGameId: this.queue[0].gameId };
  }

  setActiveMatchId(matchId: string | null): void {
    this.activeMatchId = matchId;
    this.updatedAt = Date.now();
  }

  /**
   * Registra los resultados de un juego terminado de manera estrictamente idempotente.
   * Nunca contabiliza dos veces el mismo matchId aunque se invoque repetidamente.
   */
  ingestCompletedGame(params: {
    matchId: string;
    gameId: string;
    entries: readonly TournamentRawGameEntry[];
    players: readonly Player[];
  }): { ok: true; duplicate: boolean } | { ok: false; error: string } {
    this.syncPlayers(params.players);

    if (this.processedMatchIds.has(params.matchId)) {
      return { ok: true, duplicate: true };
    }

    if (this.phase !== 'IN_GAME') {
      return { ok: false, error: 'El torneo no está esperando el cierre de una partida.' };
    }

    const currentSlot = this.queue[this.currentSlotIndex];
    if (!currentSlot || currentSlot.gameId !== params.gameId) {
      return {
        ok: false,
        error: 'El juego finalizado no coincide con la prueba activa del torneo.',
      };
    }

    this.processedMatchIds.add(params.matchId);
    const pointsMap = computeTournamentGamePoints({
      gameId: params.gameId,
      scoringMode: this.scoringMode,
      entries: params.entries,
    });

    // Resetear delta de último juego antes de aplicar esta prueba
    for (const record of this.participants.values()) {
      record.lastGamePoints = 0;
    }

    const playerResults: TournamentGamePlayerResult[] = [];
    const sortedEntries = [...params.entries].sort((a, b) => a.rank - b.rank);
    const winnerPlayerIds: string[] = [];

    for (const entry of sortedEntries) {
      const earned = pointsMap.get(entry.playerId) ?? 0;
      const existing = this.participants.get(entry.playerId);
      const roomPlayer = params.players.find((p) => p.id === entry.playerId);

      const nickname = existing?.nickname ?? roomPlayer?.nickname ?? 'Jugador';
      const colorHex = existing?.colorHex ?? roomPlayer?.colorHex ?? '#F59E0B';

      if (existing) {
        existing.totalPoints += earned;
        existing.lastGamePoints = earned;
        existing.gamesPlayed += 1;
        if (earned > existing.bestGamePoints) {
          existing.bestGamePoints = earned;
        }
        if (entry.rank === 1 && earned > 0) {
          existing.winsCount += 1;
        }
      }

      if (entry.rank === 1 && earned > 0) {
        winnerPlayerIds.push(entry.playerId);
      }

      playerResults.push({
        playerId: entry.playerId,
        nickname,
        colorHex,
        rank: entry.rank,
        rawScore: entry.rawScore ?? null,
        pointsEarned: earned,
        statLabel: entry.statLabel ?? `#${entry.rank}`,
      });
    }

    this.history.push({
      slotIndex: this.currentSlotIndex,
      slotId: currentSlot.slotId,
      matchId: params.matchId,
      gameId: currentSlot.gameId,
      gameTitle: currentSlot.title,
      accentHex: currentSlot.accentHex,
      completedAt: Date.now(),
      winnerPlayerIds,
      playerResults,
    });

    this.activeMatchId = null;
    this.updatedAt = Date.now();

    if (this.currentSlotIndex + 1 < this.queue.length) {
      this.phase = 'BETWEEN_GAMES';
    } else {
      this.phase = 'PODIUM';
      this.finishedAt = Date.now();
    }

    return { ok: true, duplicate: false };
  }

  advanceToNextGame(players: readonly Player[]): { ok: true; nextGameId: string } | { ok: false; error: string } {
    if (this.phase !== 'BETWEEN_GAMES') {
      return { ok: false, error: 'El torneo no está listo para avanzar al siguiente juego.' };
    }

    this.syncPlayers(players);
    const nextIdx = this.currentSlotIndex + 1;
    const nextSlot = this.queue[nextIdx];
    if (!nextSlot) {
      return { ok: false, error: 'No quedan más juegos pendientes en este torneo.' };
    }

    if (players.length < nextSlot.minPlayers) {
      return {
        ok: false,
        error: `${nextSlot.title} requiere al menos ${nextSlot.minPlayers} jugadores conectados o en sala.`,
      };
    }

    this.currentSlotIndex = nextIdx;
    this.phase = 'IN_GAME';
    this.activeMatchId = null;
    this.updatedAt = Date.now();
    return { ok: true, nextGameId: nextSlot.gameId };
  }

  finishEarly(): { ok: true } | { ok: false; error: string } {
    if (this.history.length === 0) {
      return { ok: false, error: 'Todavía no se completó ninguna prueba en el torneo.' };
    }
    this.phase = 'PODIUM';
    this.activeMatchId = null;
    this.finishedAt = Date.now();
    this.updatedAt = Date.now();
    return { ok: true };
  }

  getStandings(): TournamentStandingRow[] {
    const rows = Array.from(this.participants.values()).sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) {
        return b.totalPoints - a.totalPoints;
      }
      if (b.winsCount !== a.winsCount) {
        return b.winsCount - a.winsCount;
      }
      if (b.bestGamePoints !== a.bestGamePoints) {
        return b.bestGamePoints - a.bestGamePoints;
      }
      if (b.lastGamePoints !== a.lastGamePoints) {
        return b.lastGamePoints - a.lastGamePoints;
      }
      if (a.joinedAt !== b.joinedAt) {
        return a.joinedAt - b.joinedAt;
      }
      return a.playerId.localeCompare(b.playerId);
    });

    return rows.map((row, index) => ({
      rank: index + 1,
      playerId: row.playerId,
      nickname: row.nickname,
      colorId: row.colorId,
      colorHex: row.colorHex,
      emblem: row.emblem,
      connected: row.connected,
      totalPoints: row.totalPoints,
      lastGamePoints: row.lastGamePoints,
      gamesPlayed: row.gamesPlayed,
      winsCount: row.winsCount,
      bestGamePoints: row.bestGamePoints,
      joinedAt: row.joinedAt,
    }));
  }

  getPublicState(): TournamentPublicState {
    return {
      tournamentId: this.tournamentId,
      name: this.name,
      phase: this.phase,
      scoringMode: this.scoringMode,
      queue: this.queue.map((slot) => ({ ...slot })),
      currentSlotIndex: this.currentSlotIndex,
      completedGamesCount: this.history.length,
      totalGamesCount: this.queue.length,
      activeMatchId: this.activeMatchId,
      standings: this.getStandings(),
      history: this.history.map((entry) => ({
        ...entry,
        winnerPlayerIds: [...entry.winnerPlayerIds],
        playerResults: entry.playerResults.map((r) => ({ ...r })),
      })),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      finishedAt: this.finishedAt,
    };
  }

  private setQueueFromGameIds(gameIds: readonly string[]): { ok: true } | { ok: false; error: string } {
    const nextQueue: TournamentGameSlot[] = [];
    for (let idx = 0; idx < gameIds.length; idx += 1) {
      const id = gameIds[idx];
      const item = getGameById(id);
      if (!item || item.availability !== 'PLAYABLE') {
        return {
          ok: false,
          error: `El juego "${id}" no está disponible para torneos.`,
        };
      }
      nextQueue.push({
        slotId: `${item.id}-${idx}-${crypto.randomUUID().slice(0, 6)}`,
        gameId: item.id,
        title: item.title,
        genreLabel: item.genreLabel,
        accentHex: item.accentHex,
        minPlayers: item.minPlayers,
      });
    }

    if (nextQueue.length === 0) {
      return { ok: false, error: 'El torneo debe incluir al menos 1 juego.' };
    }

    this.queue = nextQueue;
    return { ok: true };
  }

  private sanitizeName(raw: string): string {
    const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TOURNAMENT_NAME_LEN);
    return cleaned.length >= 2 ? cleaned : 'Copa Vértice Arcade';
  }
}
