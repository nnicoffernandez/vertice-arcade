import crypto from 'node:crypto';
import {
  DEFAULT_GEO_CONFIG,
  GEO_CATEGORIES,
  GEO_ROUND_OPTIONS,
  GEO_TIMER_OPTIONS,
  clampLat,
  getGeoCategoryLabel,
  haversineKm,
  normalizeLon,
  scoreCityGuess,
  scoreCountryGuess,
} from '../src/shared/geo/catalog.ts';
import type {
  GeoCategoryId,
  GeoConfig,
  GeoLocationEntry,
  GeoMatchPhase,
  GeoPlayerAnswerReveal,
  GeoPlayerPinState,
  GeoPublicPrompt,
  GeoPublicState,
  GeoRoundCount,
  GeoStandingRow,
  GeoTimerSec,
} from '../src/shared/geo/types.ts';
import type { Player } from '../src/shared/types.ts';
import {
  filterMatchingGeoLocations,
  selectGeoRoundLocations,
} from './data/geoLocations.ts';
import {
  evaluatePointAgainstCountry,
  findCountryAtPoint,
} from './geoGeometry.ts';

interface PlayerGeoStats {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  score: number;
  lastRoundPoints: number;
  lastDistanceKm: number | null;
  lastInsideCountry: boolean;
  answeredCount: number;
  exactCountryHits: number;
  bestDistanceKm: number | null;
  totalDistanceKm: number;
  rank: number;
  rankDelta: number;
}

interface ActivePinEntry {
  lat: number;
  lon: number;
  placedAt: number;
  confirmed: boolean;
  confirmedAt: number | null;
  responseMs: number | null;
}

export interface GeoTimingOptions {
  introMs?: number;
  revealMs?: number;
  leaderboardMs?: number;
  earlyFinishDelayMs?: number;
}

export class GeoMatchEngine {
  private matchId: string;
  private config: GeoConfig;
  private phase: GeoMatchPhase = 'SETUP';
  private locations: GeoLocationEntry[] = [];
  private currentRoundIndex = 0;
  private phaseStartedAt = Date.now();
  private phaseEndsAt: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private earlyTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly usedLocationIds: Set<string>;
  private readonly statsByPlayer = new Map<string, PlayerGeoStats>();
  private readonly currentGuesses = new Map<string, ActivePinEntry>();
  private lastRoundResults: GeoPlayerAnswerReveal[] = [];

  private readonly onStateChanged: (state: GeoPublicState) => void;
  private readonly timings: Required<GeoTimingOptions>;

  constructor(options: {
    players: readonly Player[];
    usedLocationIds: Set<string>;
    onStateChanged: (state: GeoPublicState) => void;
    timings?: GeoTimingOptions;
  }) {
    this.matchId = crypto.randomUUID();
    this.config = {
      ...DEFAULT_GEO_CONFIG,
      categories: [...DEFAULT_GEO_CONFIG.categories],
    };
    this.usedLocationIds = options.usedLocationIds;
    this.onStateChanged = options.onStateChanged;
    this.timings = {
      introMs: options.timings?.introMs ?? 2200,
      revealMs: options.timings?.revealMs ?? 10000,
      leaderboardMs: options.timings?.leaderboardMs ?? 5200,
      earlyFinishDelayMs: options.timings?.earlyFinishDelayMs ?? 450,
    };

    this.syncPlayers(options.players);
  }

  syncPlayers(players: readonly Player[]): void {
    const activeIds = new Set(players.map((p) => p.id));

    for (const player of players) {
      const existing = this.statsByPlayer.get(player.id);
      if (existing) {
        existing.nickname = player.nickname;
        existing.colorHex = player.colorHex;
        existing.emblem = player.emblem;
        existing.connected = player.connected;
      } else {
        this.statsByPlayer.set(player.id, {
          playerId: player.id,
          nickname: player.nickname,
          colorHex: player.colorHex,
          emblem: player.emblem,
          connected: player.connected,
          score: 0,
          lastRoundPoints: 0,
          lastDistanceKm: null,
          lastInsideCountry: false,
          answeredCount: 0,
          exactCountryHits: 0,
          bestDistanceKm: null,
          totalDistanceKm: 0,
          rank: this.statsByPlayer.size + 1,
          rankDelta: 0,
        });
      }
    }

    for (const existingId of this.statsByPlayer.keys()) {
      if (!activeIds.has(existingId)) {
        this.statsByPlayer.delete(existingId);
        this.currentGuesses.delete(existingId);
      }
    }

    this.recomputeRanks(false);

    if (this.phase === 'GUESSING') {
      this.checkEarlyRoundCompletion();
    }
  }

  updateConfig(partial: Partial<GeoConfig>): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Solo podés cambiar la configuración antes de iniciar la partida.' };
    }

    const nextRoundCount: GeoRoundCount = GEO_ROUND_OPTIONS.includes(
      partial.roundCount as GeoRoundCount,
    )
      ? (partial.roundCount as GeoRoundCount)
      : this.config.roundCount;

    const nextTime: GeoTimerSec = GEO_TIMER_OPTIONS.includes(
      partial.timePerRoundSec as GeoTimerSec,
    )
      ? (partial.timePerRoundSec as GeoTimerSec)
      : this.config.timePerRoundSec;

    const nextMode =
      partial.mode === 'mixed' || partial.mode === 'cities' || partial.mode === 'countries'
        ? partial.mode
        : this.config.mode;

    const nextDiff =
      partial.difficulty === 'mixta' ||
      partial.difficulty === 'easy' ||
      partial.difficulty === 'medium' ||
      partial.difficulty === 'hard'
        ? partial.difficulty
        : this.config.difficulty;

    let nextCategories = this.config.categories;
    if (Array.isArray(partial.categories)) {
      const validSet = new Set<GeoCategoryId>(GEO_CATEGORIES.map((c) => c.id));
      const filtered = partial.categories.filter((c): c is GeoCategoryId => validSet.has(c));
      if (filtered.length === 0) {
        return { ok: false, error: 'Seleccioná al menos una categoría geográfica.' };
      }
      nextCategories = Array.from(new Set(filtered));
    }

    const nextAvoidRepeats =
      typeof partial.avoidRepeats === 'boolean' ? partial.avoidRepeats : this.config.avoidRepeats;

    this.config = {
      roundCount: nextRoundCount,
      timePerRoundSec: nextTime,
      mode: nextMode,
      difficulty: nextDiff,
      categories: nextCategories,
      avoidRepeats: nextAvoidRepeats,
    };

    this.emitState();
    return { ok: true };
  }

  startMatch(): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP' && this.phase !== 'PODIUM') {
      return { ok: false, error: 'La partida ya está en curso.' };
    }

    if (this.statsByPlayer.size === 0) {
      return { ok: false, error: 'Conectá al menos 1 jugador antes de iniciar Vértice Geo.' };
    }

    this.resetPlayerStatsForNewMatch();

    const selection = selectGeoRoundLocations(this.config, this.usedLocationIds);
    if (selection.locations.length === 0) {
      return { ok: false, error: 'No se encontraron ubicaciones para esa configuración.' };
    }

    this.matchId = crypto.randomUUID();
    this.locations = selection.locations;
    this.currentRoundIndex = 0;
    this.enterRoundIntroPhase();
    return { ok: true };
  }

  playAgain(keepSettings = true): { ok: true } | { ok: false; error: string } {
    this.clearTimers();
    if (keepSettings) {
      return this.startMatch();
    }

    this.resetPlayerStatsForNewMatch();
    this.locations = [];
    this.currentRoundIndex = 0;
    this.phase = 'SETUP';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.emitState();
    return { ok: true };
  }

  placePin(
    playerId: string,
    roundIndex: number,
    rawLat: number,
    rawLon: number,
  ): { ok: true; pin: GeoPlayerPinState } | { ok: false; error: string } {
    if (this.phase !== 'GUESSING') {
      return { ok: false, error: 'Todavía no está habilitado el mapa para responder.' };
    }

    if (roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'Esa ronda ya finalizó.' };
    }

    if (!this.statsByPlayer.has(playerId)) {
      return { ok: false, error: 'No figurás como participante activo en esta partida.' };
    }

    const existing = this.currentGuesses.get(playerId);
    if (existing?.confirmed) {
      return { ok: false, error: 'Ya confirmaste tu ubicación para esta ronda.' };
    }

    if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) {
      return { ok: false, error: 'Coordenadas no válidas.' };
    }

    const lat = clampLat(rawLat);
    const lon = normalizeLon(rawLon);
    const now = Date.now();

    this.currentGuesses.set(playerId, {
      lat,
      lon,
      placedAt: now,
      confirmed: false,
      confirmedAt: null,
      responseMs: null,
    });

    this.emitState();
    return {
      ok: true,
      pin: {
        roundIndex: this.currentRoundIndex,
        lat,
        lon,
        confirmed: false,
      },
    };
  }

  confirmAnswer(
    playerId: string,
    roundIndex: number,
    rawLat?: number,
    rawLon?: number,
  ): { ok: true; pin: GeoPlayerPinState } | { ok: false; error: string } {
    if (this.phase !== 'GUESSING') {
      return { ok: false, error: 'El tiempo de respuesta ya finalizó.' };
    }

    if (roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'Esa ronda ya finalizó.' };
    }

    if (!this.statsByPlayer.has(playerId)) {
      return { ok: false, error: 'No figurás como participante activo en esta partida.' };
    }

    const existing = this.currentGuesses.get(playerId);
    if (existing?.confirmed) {
      return { ok: false, error: 'Tu respuesta para esta ronda ya fue confirmada.' };
    }

    let lat: number;
    let lon: number;
    if (typeof rawLat === 'number' && typeof rawLon === 'number' && Number.isFinite(rawLat) && Number.isFinite(rawLon)) {
      lat = clampLat(rawLat);
      lon = normalizeLon(rawLon);
    } else if (existing) {
      lat = existing.lat;
      lon = existing.lon;
    } else {
      return { ok: false, error: 'Primero tocá el mapa para ubicar tu marcador.' };
    }

    const now = Date.now();
    const totalWindowMs = this.config.timePerRoundSec * 1000;
    const responseMs = Math.max(0, Math.min(totalWindowMs, now - this.phaseStartedAt));

    this.currentGuesses.set(playerId, {
      lat,
      lon,
      placedAt: existing?.placedAt ?? now,
      confirmed: true,
      confirmedAt: now,
      responseMs,
    });

    this.emitState();
    this.checkEarlyRoundCompletion();

    return {
      ok: true,
      pin: {
        roundIndex: this.currentRoundIndex,
        lat,
        lon,
        confirmed: true,
      },
    };
  }

  getPlayerPin(playerId: string): GeoPlayerPinState | null {
    if (this.phase !== 'GUESSING') {
      return null;
    }
    const entry = this.currentGuesses.get(playerId);
    if (!entry) {
      return null;
    }
    return {
      roundIndex: this.currentRoundIndex,
      lat: entry.lat,
      lon: entry.lon,
      confirmed: entry.confirmed,
    };
  }

  nextPhaseByHost(): { ok: true } | { ok: false; error: string } {
    if (this.phase === 'ROUND_INTRO') {
      this.enterGuessingPhase();
      return { ok: true };
    }
    if (this.phase === 'GUESSING') {
      this.enterRevealPhase();
      return { ok: true };
    }
    if (this.phase === 'REVEAL') {
      this.advanceFromReveal();
      return { ok: true };
    }
    if (this.phase === 'LEADERBOARD') {
      this.advanceFromLeaderboard();
      return { ok: true };
    }
    return { ok: false, error: 'No hay una fase siguiente para avanzar manualmente.' };
  }

  getPublicState(): GeoPublicState {
    const prompt = this.locations[this.currentRoundIndex] ?? null;
    const canRevealTarget =
      this.phase === 'REVEAL' || this.phase === 'LEADERBOARD' || this.phase === 'PODIUM';

    const primaryCategory = prompt
      ? (prompt.categories.find((c) => this.config.categories.includes(c)) ?? prompt.categories[0])
      : 'world-geography';

    const publicPrompt: GeoPublicPrompt | null = prompt
      ? {
          index: this.currentRoundIndex,
          total: this.locations.length,
          kind: prompt.kind,
          name: prompt.name,
          difficulty: prompt.difficulty,
          primaryCategory,
          categoryLabel: getGeoCategoryLabel(primaryCategory),
          categories: [...prompt.categories],
          countryName: canRevealTarget ? prompt.countryName : null,
          targetLat: canRevealTarget ? prompt.lat : null,
          targetLon: canRevealTarget ? prompt.lon : null,
          targetIsoId: canRevealTarget ? prompt.isoNumericId : null,
          fact: canRevealTarget ? prompt.fact : null,
        }
      : null;

    const matching = filterMatchingGeoLocations(this.config);
    const unseenRemaining = matching.filter((item) => !this.usedLocationIds.has(item.id)).length;

    const pinnedPlayerIds: string[] = [];
    const confirmedPlayerIds: string[] = [];
    for (const [playerId, entry] of this.currentGuesses.entries()) {
      pinnedPlayerIds.push(playerId);
      if (entry.confirmed) {
        confirmedPlayerIds.push(playerId);
      }
    }

    return {
      matchId: this.matchId,
      phase: this.phase,
      config: {
        ...this.config,
        categories: [...this.config.categories],
      },
      currentRoundIndex: this.currentRoundIndex,
      totalRounds: this.locations.length,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      serverNow: Date.now(),
      pinnedPlayerIds,
      confirmedPlayerIds,
      currentPrompt: publicPrompt,
      roundResults: this.phase === 'REVEAL' ? [...this.lastRoundResults] : [],
      standings: this.getOrderedStandings(),
      unseenBankRemaining: unseenRemaining,
      totalBankMatching: matching.length,
    };
  }

  dispose(): void {
    this.clearTimers();
  }

  private enterRoundIntroPhase(): void {
    this.clearTimers();
    this.currentGuesses.clear();
    this.lastRoundResults = [];
    this.phase = 'ROUND_INTRO';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.introMs;
    this.emitState();

    this.timer = setTimeout(() => {
      this.enterGuessingPhase();
    }, this.timings.introMs);
  }

  private enterGuessingPhase(): void {
    this.clearTimers();
    this.currentGuesses.clear();
    this.phase = 'GUESSING';
    this.phaseStartedAt = Date.now();
    const durationMs = this.config.timePerRoundSec * 1000;
    this.phaseEndsAt = this.phaseStartedAt + durationMs;
    this.emitState();

    this.timer = setTimeout(() => {
      this.enterRevealPhase();
    }, durationMs);
  }

  private enterRevealPhase(): void {
    this.clearTimers();
    const target = this.locations[this.currentRoundIndex];
    if (!target) {
      this.enterPodiumPhase();
      return;
    }

    const totalWindowMs = this.config.timePerRoundSec * 1000;
    const results: GeoPlayerAnswerReveal[] = [];

    for (const stats of this.statsByPlayer.values()) {
      const guess = this.currentGuesses.get(stats.playerId);
      if (!guess) {
        stats.lastRoundPoints = 0;
        stats.lastDistanceKm = null;
        stats.lastInsideCountry = false;
        results.push({
          playerId: stats.playerId,
          nickname: stats.nickname,
          colorHex: stats.colorHex,
          emblem: stats.emblem,
          answered: false,
          confirmed: false,
          guessLat: null,
          guessLon: null,
          guessCountryName: null,
          nearestTargetLat: target.lat,
          nearestTargetLon: target.lon,
          insideTargetCountry: false,
          distanceKm: null,
          pointsEarned: 0,
          responseMs: null,
        });
        continue;
      }

      const guessCountry = findCountryAtPoint(guess.lat, guess.lon);
      let distanceKm: number;
      let pointsEarned: number;
      let insideTargetCountry = false;
      let nearestTargetLat = target.lat;
      let nearestTargetLon = target.lon;

      if (target.kind === 'city') {
        distanceKm = haversineKm(guess.lat, guess.lon, target.lat, target.lon);
        pointsEarned = scoreCityGuess(distanceKm);
        insideTargetCountry = guessCountry?.isoNumericId === target.isoNumericId;
      } else {
        const evalRes = evaluatePointAgainstCountry(
          guess.lat,
          guess.lon,
          target.isoNumericId,
          target.lat,
          target.lon,
        );
        insideTargetCountry = evalRes.inside;
        distanceKm = evalRes.distanceKm;
        nearestTargetLat = evalRes.nearestTargetLat;
        nearestTargetLon = evalRes.nearestTargetLon;
        pointsEarned = scoreCountryGuess(evalRes.inside, evalRes.distanceKm);
        if (evalRes.inside) {
          stats.exactCountryHits += 1;
        }
      }

      const roundedDist = Math.round(distanceKm * 10) / 10;
      stats.answeredCount += 1;
      stats.totalDistanceKm += distanceKm;
      if (stats.bestDistanceKm === null || distanceKm < stats.bestDistanceKm) {
        stats.bestDistanceKm = roundedDist;
      }
      stats.score += pointsEarned;
      stats.lastRoundPoints = pointsEarned;
      stats.lastDistanceKm = roundedDist;
      stats.lastInsideCountry = insideTargetCountry;

      results.push({
        playerId: stats.playerId,
        nickname: stats.nickname,
        colorHex: stats.colorHex,
        emblem: stats.emblem,
        answered: true,
        confirmed: guess.confirmed,
        guessLat: guess.lat,
        guessLon: guess.lon,
        guessCountryName: guessCountry?.name ?? 'Océano / Aguas internacionales',
        nearestTargetLat,
        nearestTargetLon,
        insideTargetCountry,
        distanceKm: roundedDist,
        pointsEarned,
        responseMs: guess.confirmed ? guess.responseMs : totalWindowMs,
      });
    }

    results.sort((a, b) => {
      if (b.pointsEarned !== a.pointsEarned) return b.pointsEarned - a.pointsEarned;
      if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
      if (a.answered !== b.answered) return a.answered ? -1 : 1;
      return a.nickname.localeCompare(b.nickname);
    });

    this.recomputeRanks(true);
    this.lastRoundResults = results;
    this.phase = 'REVEAL';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.revealMs;
    this.emitState();

    this.timer = setTimeout(() => {
      this.advanceFromReveal();
    }, this.timings.revealMs);
  }

  private advanceFromReveal(): void {
    const isLastRound = this.currentRoundIndex >= this.locations.length - 1;
    if (isLastRound) {
      this.enterPodiumPhase();
      return;
    }
    this.currentRoundIndex += 1;
    this.enterRoundIntroPhase();
  }

  private enterLeaderboardPhase(): void {
    this.clearTimers();
    this.phase = 'LEADERBOARD';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.leaderboardMs;
    this.emitState();

    this.timer = setTimeout(() => {
      this.advanceFromLeaderboard();
    }, this.timings.leaderboardMs);
  }

  private advanceFromLeaderboard(): void {
    if (this.currentRoundIndex >= this.locations.length - 1) {
      this.enterPodiumPhase();
      return;
    }
    this.currentRoundIndex += 1;
    this.enterRoundIntroPhase();
  }

  private enterPodiumPhase(): void {
    this.clearTimers();
    this.phase = 'PODIUM';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.emitState();
  }

  private checkEarlyRoundCompletion(): void {
    if (this.phase !== 'GUESSING' || this.earlyTimer) {
      return;
    }

    const connectedPlayers = Array.from(this.statsByPlayer.values()).filter((p) => p.connected);
    if (connectedPlayers.length === 0) {
      return;
    }

    const allConfirmed = connectedPlayers.every((p) => this.currentGuesses.get(p.playerId)?.confirmed);
    if (!allConfirmed) {
      return;
    }

    this.earlyTimer = setTimeout(() => {
      this.earlyTimer = null;
      if (this.phase === 'GUESSING') {
        this.enterRevealPhase();
      }
    }, this.timings.earlyFinishDelayMs);
  }

  private resetPlayerStatsForNewMatch(): void {
    for (const stats of this.statsByPlayer.values()) {
      stats.score = 0;
      stats.lastRoundPoints = 0;
      stats.lastDistanceKm = null;
      stats.lastInsideCountry = false;
      stats.answeredCount = 0;
      stats.exactCountryHits = 0;
      stats.bestDistanceKm = null;
      stats.totalDistanceKm = 0;
      stats.rank = 1;
      stats.rankDelta = 0;
    }
    this.currentGuesses.clear();
    this.lastRoundResults = [];
    this.recomputeRanks(false);
  }

  private recomputeRanks(trackDelta: boolean): void {
    const sorted = Array.from(this.statsByPlayer.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const avgA = a.answeredCount > 0 ? a.totalDistanceKm / a.answeredCount : Number.MAX_SAFE_INTEGER;
      const avgB = b.answeredCount > 0 ? b.totalDistanceKm / b.answeredCount : Number.MAX_SAFE_INTEGER;
      if (avgA !== avgB) return avgA - avgB;
      if (b.exactCountryHits !== a.exactCountryHits) return b.exactCountryHits - a.exactCountryHits;
      return a.nickname.localeCompare(b.nickname);
    });

    sorted.forEach((stats, idx) => {
      const nextRank = idx + 1;
      stats.rankDelta = trackDelta ? stats.rank - nextRank : 0;
      stats.rank = nextRank;
    });
  }

  private getOrderedStandings(): GeoStandingRow[] {
    return Array.from(this.statsByPlayer.values())
      .sort((a, b) => a.rank - b.rank)
      .map((s) => ({
        playerId: s.playerId,
        nickname: s.nickname,
        colorHex: s.colorHex,
        emblem: s.emblem,
        connected: s.connected,
        score: s.score,
        lastRoundPoints: s.lastRoundPoints,
        lastDistanceKm: s.lastDistanceKm,
        lastInsideCountry: s.lastInsideCountry,
        answeredCount: s.answeredCount,
        exactCountryHits: s.exactCountryHits,
        bestDistanceKm: s.bestDistanceKm,
        avgDistanceKm:
          s.answeredCount > 0 ? Math.round((s.totalDistanceKm / s.answeredCount) * 10) / 10 : null,
        rank: s.rank,
        rankDelta: s.rankDelta,
      }));
  }

  private clearTimers(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.earlyTimer) {
      clearTimeout(this.earlyTimer);
      this.earlyTimer = null;
    }
  }

  private emitState(): void {
    this.onStateChanged(this.getPublicState());
  }
}
