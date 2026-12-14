import crypto from 'node:crypto';
import {
  DEFAULT_TRIVIA_CONFIG,
  TRIVIA_CATEGORIES,
  type TriviaCategoryId,
  type TriviaConfig,
  type TriviaPhase,
  type TriviaPlayerRoundResult,
  type TriviaPlayerStanding,
  type TriviaPublicQuestion,
  type TriviaPublicState,
  type TriviaQuestion,
} from '../src/shared/triviaTypes.ts';
import type { Player } from '../src/shared/types.ts';
import {
  filterMatchingQuestions,
  getCategoryLabel,
  selectTriviaRoundQuestions,
} from './data/triviaBank.ts';

interface PlayerTriviaStats {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  score: number;
  lastRoundPoints: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  answeredCount: number;
  totalResponseMs: number;
  rank: number;
  rankDelta: number;
}

interface ActiveAnswerEntry {
  optionIndex: 0 | 1 | 2 | 3;
  answeredAt: number;
  responseMs: number;
}

export interface TriviaTimingOptions {
  introMs?: number;
  readingMs?: number;
  revealMs?: number;
  leaderboardMs?: number;
  earlyFinishDelayMs?: number;
}

export class TriviaMatchEngine {
  private matchId: string;
  private config: TriviaConfig;
  private phase: TriviaPhase = 'SETUP';
  private questions: TriviaQuestion[] = [];
  private currentQuestionIndex = 0;
  private phaseStartedAt = Date.now();
  private phaseEndsAt: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private earlyTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly usedQuestionIds: Set<string>;
  private readonly statsByPlayer = new Map<string, PlayerTriviaStats>();
  private readonly currentAnswers = new Map<string, ActiveAnswerEntry>();
  private lastRoundResults: TriviaPlayerRoundResult[] = [];
  private lastOptionCounts: [number, number, number, number] | null = null;

  private readonly onStateChanged: (state: TriviaPublicState) => void;
  private readonly timings: Required<TriviaTimingOptions>;

  constructor(options: {
    players: readonly Player[];
    usedQuestionIds: Set<string>;
    onStateChanged: (state: TriviaPublicState) => void;
    timings?: TriviaTimingOptions;
  }) {
    this.matchId = crypto.randomUUID();
    this.config = {
      ...DEFAULT_TRIVIA_CONFIG,
      categories: [...DEFAULT_TRIVIA_CONFIG.categories],
    };
    this.usedQuestionIds = options.usedQuestionIds;
    this.onStateChanged = options.onStateChanged;
    this.timings = {
      introMs: options.timings?.introMs ?? 2400,
      readingMs: options.timings?.readingMs ?? 3000,
      revealMs: options.timings?.revealMs ?? 5500,
      leaderboardMs: options.timings?.leaderboardMs ?? 4800,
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
          streak: 0,
          bestStreak: 0,
          correctCount: 0,
          answeredCount: 0,
          totalResponseMs: 0,
          rank: this.statsByPlayer.size + 1,
          rankDelta: 0,
        });
      }
    }

    for (const existingId of this.statsByPlayer.keys()) {
      if (!activeIds.has(existingId)) {
        this.statsByPlayer.delete(existingId);
        this.currentAnswers.delete(existingId);
      }
    }

    this.recomputeRanks(false);

    if (this.phase === 'ANSWERING') {
      this.checkEarlyRoundCompletion();
    }
  }

  updateConfig(partial: Partial<TriviaConfig>): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Solo podés cambiar la configuración antes de iniciar la partida.' };
    }

    const nextCount =
      partial.questionCount === 8 ||
      partial.questionCount === 10 ||
      partial.questionCount === 15 ||
      partial.questionCount === 20
        ? partial.questionCount
        : this.config.questionCount;

    const nextTime =
      partial.timePerQuestionSec === 15 ||
      partial.timePerQuestionSec === 20 ||
      partial.timePerQuestionSec === 30
        ? partial.timePerQuestionSec
        : this.config.timePerQuestionSec;

    const nextDiff =
      partial.difficulty === 'mixta' ||
      partial.difficulty === 'media' ||
      partial.difficulty === 'dificil' ||
      partial.difficulty === 'experta'
        ? partial.difficulty
        : this.config.difficulty;

    let nextCategories = this.config.categories;
    if (Array.isArray(partial.categories)) {
      const validSet = new Set<TriviaCategoryId>(TRIVIA_CATEGORIES.map((c) => c.id));
      const filtered = partial.categories.filter((c): c is TriviaCategoryId => validSet.has(c));
      if (filtered.length === 0) {
        return { ok: false, error: 'Seleccioná al menos una categoría para jugar.' };
      }
      nextCategories = Array.from(new Set(filtered));
    }

    this.config = {
      questionCount: nextCount,
      timePerQuestionSec: nextTime,
      difficulty: nextDiff,
      categories: nextCategories,
    };
    this.emitState();
    return { ok: true };
  }

  startMatch(): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP' && this.phase !== 'PODIUM') {
      return { ok: false, error: 'La partida ya está en curso.' };
    }

    if (this.statsByPlayer.size === 0) {
      return { ok: false, error: 'Conectá al menos 1 jugador antes de iniciar la Trivia.' };
    }

    this.resetPlayerStatsForNewMatch();

    const selection = selectTriviaRoundQuestions(this.config, this.usedQuestionIds);
    if (selection.questions.length === 0) {
      return { ok: false, error: 'No se encontraron preguntas disponibles para esa configuración.' };
    }

    this.matchId = crypto.randomUUID();
    this.questions = selection.questions;
    this.currentQuestionIndex = 0;
    this.enterIntroPhase();
    return { ok: true };
  }

  playAgain(keepSettings = true): { ok: true } | { ok: false; error: string } {
    this.clearTimers();
    if (keepSettings) {
      return this.startMatch();
    }

    this.resetPlayerStatsForNewMatch();
    this.questions = [];
    this.currentQuestionIndex = 0;
    this.phase = 'SETUP';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.emitState();
    return { ok: true };
  }

  submitAnswer(
    playerId: string,
    questionIndex: number,
    optionIndex: 0 | 1 | 2 | 3,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'ANSWERING') {
      return { ok: false, error: 'Todavía no está habilitada la ventana de respuesta.' };
    }

    if (questionIndex !== this.currentQuestionIndex) {
      return { ok: false, error: 'Esa pregunta ya finalizó.' };
    }

    if (!this.statsByPlayer.has(playerId)) {
      return { ok: false, error: 'No figurás como participante activo en esta partida.' };
    }

    if (this.currentAnswers.has(playerId)) {
      return { ok: false, error: 'Tu respuesta para esta pregunta ya fue registrada.' };
    }

    if (optionIndex !== 0 && optionIndex !== 1 && optionIndex !== 2 && optionIndex !== 3) {
      return { ok: false, error: 'Opción no válida.' };
    }

    const now = Date.now();
    const totalWindowMs = this.config.timePerQuestionSec * 1000;
    const responseMs = Math.max(0, Math.min(totalWindowMs, now - this.phaseStartedAt));

    this.currentAnswers.set(playerId, {
      optionIndex,
      answeredAt: now,
      responseMs,
    });

    this.emitState();
    this.checkEarlyRoundCompletion();
    return { ok: true };
  }

  nextPhaseByHost(): { ok: true } | { ok: false; error: string } {
    if (this.phase === 'INTRO') {
      this.enterReadingPhase();
      return { ok: true };
    }
    if (this.phase === 'QUESTION_READING') {
      this.enterAnsweringPhase();
      return { ok: true };
    }
    if (this.phase === 'ANSWERING') {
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

  getPublicState(): TriviaPublicState {
    const question = this.questions[this.currentQuestionIndex] ?? null;
    const canRevealAnswer =
      this.phase === 'REVEAL' || this.phase === 'LEADERBOARD' || this.phase === 'PODIUM';

    const publicQuestion: TriviaPublicQuestion | null = question
      ? {
          index: this.currentQuestionIndex,
          total: this.questions.length,
          category: question.category,
          categoryLabel: getCategoryLabel(question.category),
          difficulty: question.difficulty,
          prompt: question.prompt,
          options: question.options,
          correctIndex: canRevealAnswer ? question.correctIndex : null,
          fact: canRevealAnswer ? question.fact : null,
        }
      : null;

    const matching = filterMatchingQuestions(this.config.categories, this.config.difficulty);
    const unseenRemaining = matching.filter((q) => !this.usedQuestionIds.has(q.id)).length;

    return {
      matchId: this.matchId,
      phase: this.phase,
      config: {
        ...this.config,
        categories: [...this.config.categories],
      },
      currentQuestionIndex: this.currentQuestionIndex,
      totalQuestions: this.questions.length,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      serverNow: Date.now(),
      answeredPlayerIds: Array.from(this.currentAnswers.keys()),
      optionCounts: this.phase === 'REVEAL' ? this.lastOptionCounts : null,
      currentQuestion: publicQuestion,
      standings: this.getOrderedStandings(),
      roundResults: this.phase === 'REVEAL' ? [...this.lastRoundResults] : [],
      unseenBankRemaining: unseenRemaining,
      totalBankMatching: matching.length,
    };
  }

  dispose(): void {
    this.clearTimers();
  }

  private enterIntroPhase(): void {
    this.clearTimers();
    this.currentAnswers.clear();
    this.lastRoundResults = [];
    this.lastOptionCounts = null;
    this.phase = 'INTRO';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.introMs;
    this.emitState();

    this.timer = setTimeout(() => {
      this.enterReadingPhase();
    }, this.timings.introMs);
  }

  private enterReadingPhase(): void {
    this.clearTimers();
    this.phase = 'QUESTION_READING';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.readingMs;
    this.emitState();

    this.timer = setTimeout(() => {
      this.enterAnsweringPhase();
    }, this.timings.readingMs);
  }

  private enterAnsweringPhase(): void {
    this.clearTimers();
    this.currentAnswers.clear();
    this.phase = 'ANSWERING';
    this.phaseStartedAt = Date.now();
    const durationMs = this.config.timePerQuestionSec * 1000;
    this.phaseEndsAt = this.phaseStartedAt + durationMs;
    this.emitState();

    this.timer = setTimeout(() => {
      this.enterRevealPhase();
    }, durationMs);
  }

  private enterRevealPhase(): void {
    this.clearTimers();
    const question = this.questions[this.currentQuestionIndex];
    if (!question) {
      this.enterPodiumPhase();
      return;
    }

    const totalWindowMs = this.config.timePerQuestionSec * 1000;
    const counts: [number, number, number, number] = [0, 0, 0, 0];
    const results: TriviaPlayerRoundResult[] = [];

    for (const stats of this.statsByPlayer.values()) {
      const answer = this.currentAnswers.get(stats.playerId);
      if (!answer) {
        stats.streak = 0;
        stats.lastRoundPoints = 0;
        results.push({
          playerId: stats.playerId,
          answered: false,
          selectedIndex: null,
          isCorrect: false,
          pointsEarned: 0,
          speedBonus: 0,
          streakBonus: 0,
          responseMs: null,
          streakAfter: 0,
        });
        continue;
      }

      counts[answer.optionIndex] += 1;
      stats.answeredCount += 1;
      stats.totalResponseMs += answer.responseMs;

      const isCorrect = answer.optionIndex === question.correctIndex;
      if (!isCorrect) {
        stats.streak = 0;
        stats.lastRoundPoints = 0;
        results.push({
          playerId: stats.playerId,
          answered: true,
          selectedIndex: answer.optionIndex,
          isCorrect: false,
          pointsEarned: 0,
          speedBonus: 0,
          streakBonus: 0,
          responseMs: answer.responseMs,
          streakAfter: 0,
        });
        continue;
      }

      // Fórmula estilo Kahoot: 1000 pts al instante hasta 500 pts al límite + bono por racha
      const ratio = Math.max(0, Math.min(1, answer.responseMs / totalWindowMs));
      const speedScore = Math.round(1000 * (1 - ratio / 2));
      stats.streak += 1;
      if (stats.streak > stats.bestStreak) {
        stats.bestStreak = stats.streak;
      }
      stats.correctCount += 1;

      const streakBonus = stats.streak >= 2 ? Math.min(500, (stats.streak - 1) * 100) : 0;
      const pointsEarned = speedScore + streakBonus;

      stats.score += pointsEarned;
      stats.lastRoundPoints = pointsEarned;

      results.push({
        playerId: stats.playerId,
        answered: true,
        selectedIndex: answer.optionIndex,
        isCorrect: true,
        pointsEarned,
        speedBonus: speedScore,
        streakBonus,
        responseMs: answer.responseMs,
        streakAfter: stats.streak,
      });
    }

    this.recomputeRanks(true);
    this.lastOptionCounts = counts;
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
    const isLastQuestion = this.currentQuestionIndex >= this.questions.length - 1;
    if (isLastQuestion) {
      this.enterPodiumPhase();
      return;
    }
    this.enterLeaderboardPhase();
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
    if (this.currentQuestionIndex >= this.questions.length - 1) {
      this.enterPodiumPhase();
      return;
    }
    this.currentQuestionIndex += 1;
    this.enterIntroPhase();
  }

  private enterPodiumPhase(): void {
    this.clearTimers();
    this.phase = 'PODIUM';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.emitState();
  }

  private checkEarlyRoundCompletion(): void {
    if (this.phase !== 'ANSWERING' || this.earlyTimer) {
      return;
    }

    const connectedPlayers = Array.from(this.statsByPlayer.values()).filter((p) => p.connected);
    if (connectedPlayers.length === 0) {
      return;
    }

    const allAnswered = connectedPlayers.every((p) => this.currentAnswers.has(p.playerId));
    if (!allAnswered) {
      return;
    }

    this.earlyTimer = setTimeout(() => {
      this.earlyTimer = null;
      if (this.phase === 'ANSWERING') {
        this.enterRevealPhase();
      }
    }, this.timings.earlyFinishDelayMs);
  }

  private resetPlayerStatsForNewMatch(): void {
    for (const stats of this.statsByPlayer.values()) {
      stats.score = 0;
      stats.lastRoundPoints = 0;
      stats.streak = 0;
      stats.bestStreak = 0;
      stats.correctCount = 0;
      stats.answeredCount = 0;
      stats.totalResponseMs = 0;
      stats.rank = 1;
      stats.rankDelta = 0;
    }
    this.currentAnswers.clear();
    this.lastRoundResults = [];
    this.lastOptionCounts = null;
    this.recomputeRanks(false);
  }

  private recomputeRanks(trackDelta: boolean): void {
    const sorted = Array.from(this.statsByPlayer.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      const avgA = a.answeredCount > 0 ? a.totalResponseMs / a.answeredCount : Number.MAX_SAFE_INTEGER;
      const avgB = b.answeredCount > 0 ? b.totalResponseMs / b.answeredCount : Number.MAX_SAFE_INTEGER;
      if (avgA !== avgB) return avgA - avgB;
      return a.nickname.localeCompare(b.nickname);
    });

    sorted.forEach((stats, idx) => {
      const nextRank = idx + 1;
      stats.rankDelta = trackDelta ? stats.rank - nextRank : 0;
      stats.rank = nextRank;
    });
  }

  private getOrderedStandings(): TriviaPlayerStanding[] {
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
        streak: s.streak,
        bestStreak: s.bestStreak,
        correctCount: s.correctCount,
        answeredCount: s.answeredCount,
        avgResponseMs: s.answeredCount > 0 ? Math.round(s.totalResponseMs / s.answeredCount) : null,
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
