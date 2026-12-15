import crypto from 'node:crypto';
import {
  DEFAULT_DRAW_CONFIG,
  DRAW_ALLOWED_COLOR_HEX,
  DRAW_ALLOWED_WIDTHS,
  DRAW_BOARD_BG,
  DRAW_CANVAS_HEIGHT,
  DRAW_CANVAS_WIDTH,
  DRAW_CATEGORIES,
  DRAW_MIN_PLAYERS,
  DRAW_ROUND_OPTIONS,
  DRAW_TIMER_OPTIONS,
  computeDrawerReward,
  computeGuesserPoints,
  getDrawCategoryLabel,
} from '../src/shared/draw/catalog.ts';
import type {
  DrawCanvasSyncPayload,
  DrawCategoryId,
  DrawConfig,
  DrawGuessFeedback,
  DrawMatchPhase,
  DrawPoint,
  DrawPrivateState,
  DrawPublicState,
  DrawRoundCount,
  DrawRoundGuesserResult,
  DrawRoundSummary,
  DrawStandingRow,
  DrawStroke,
  DrawStrokeAppendBroadcast,
  DrawStrokeAppendPayload,
  DrawStrokeEndBroadcast,
  DrawStrokeEndPayload,
  DrawStrokeStartBroadcast,
  DrawStrokeStartPayload,
  DrawTimerSec,
  DrawWordChoiceOption,
  DrawWordEntry,
} from '../src/shared/draw/types.ts';
import type { Player } from '../src/shared/types.ts';
import {
  filterMatchingDrawWords,
  isDrawGuessMatch,
  selectTwoWordChoices,
} from './data/drawWords.ts';

const MAX_STROKES_PER_ROUND = 600;
const MAX_POINTS_PER_STROKE = 2000;
const MAX_UNDO_HISTORY = 100;

interface PlayerDrawStats {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  score: number;
  lastRoundPoints: number;
  wordsGuessed: number;
  drawerSuccesses: number;
  fastestGuessMs: number | null;
  hasDrawnCount: number;
  rank: number;
  rankDelta: number;
}

type UndoAction =
  | { kind: 'STROKE'; strokeId: string }
  | { kind: 'CLEAR'; previousStrokes: DrawStroke[] };

type RedoAction =
  | { kind: 'STROKE'; stroke: DrawStroke }
  | { kind: 'CLEAR' };

export interface DrawTimingOptions {
  wordChoiceMs?: number;
  revealMs?: number;
  leaderboardMs?: number;
  earlyFinishDelayMs?: number;
}

function clampPoint(raw: DrawPoint): DrawPoint | null {
  if (!Array.isArray(raw) || raw.length < 2) {
    return null;
  }
  const x = Number(raw[0]);
  const y = Number(raw[1]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return [
    Math.max(0, Math.min(DRAW_CANVAS_WIDTH, Math.round(x))),
    Math.max(0, Math.min(DRAW_CANVAS_HEIGHT, Math.round(y))),
  ];
}

function cloneStrokes(strokes: readonly DrawStroke[]): DrawStroke[] {
  return strokes.map((s) => ({
    ...s,
    points: s.points.map((pt) => [pt[0], pt[1]] as DrawPoint),
  }));
}

export class DrawMatchEngine {
  private matchId: string;
  private config: DrawConfig;
  private phase: DrawMatchPhase = 'SETUP';
  private currentRoundIndex = 0;
  private phaseStartedAt = Date.now();
  private phaseEndsAt: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private earlyTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly usedWordIds: Set<string>;
  private readonly statsByPlayer = new Map<string, PlayerDrawStats>();
  private readonly roundStartRankByPlayer = new Map<string, number>();
  private readonly drewInCurrentCycle = new Set<string>();
  private lastDrawerPlayerId: string | null = null;

  private drawerPlayerId: string | null = null;
  private drawerNickname: string | null = null;
  private drawerColorHex: string | null = null;
  private drawerEmblem: string | null = null;

  private wordChoices: [DrawWordEntry, DrawWordEntry] | null = null;
  private chosenWord: DrawWordEntry | null = null;

  private guessedOrder: DrawRoundGuesserResult[] = [];
  private readonly guessedPlayerSet = new Set<string>();
  private readonly lastFeedbackByPlayer = new Map<string, DrawGuessFeedback>();
  private feedbackSeq = 0;
  private lastRoundSummary: DrawRoundSummary | null = null;

  private strokes: DrawStroke[] = [];
  private undoStack: UndoAction[] = [];
  private redoStack: RedoAction[] = [];
  private canvasRevision = 0;

  private readonly onStateChanged: (state: DrawPublicState) => void;
  private readonly onPrivateStateChanged?: (playerId: string, state: DrawPrivateState) => void;
  private readonly onCanvasSync?: (payload: DrawCanvasSyncPayload) => void;
  private readonly onStrokeStartBroadcast?: (payload: DrawStrokeStartBroadcast) => void;
  private readonly onStrokeAppendBroadcast?: (payload: DrawStrokeAppendBroadcast) => void;
  private readonly onStrokeEndBroadcast?: (payload: DrawStrokeEndBroadcast) => void;
  private readonly timings: Required<DrawTimingOptions>;

  constructor(options: {
    players: readonly Player[];
    usedWordIds: Set<string>;
    onStateChanged: (state: DrawPublicState) => void;
    onPrivateStateChanged?: (playerId: string, state: DrawPrivateState) => void;
    onCanvasSync?: (payload: DrawCanvasSyncPayload) => void;
    onStrokeStartBroadcast?: (payload: DrawStrokeStartBroadcast) => void;
    onStrokeAppendBroadcast?: (payload: DrawStrokeAppendBroadcast) => void;
    onStrokeEndBroadcast?: (payload: DrawStrokeEndBroadcast) => void;
    timings?: DrawTimingOptions;
  }) {
    this.matchId = crypto.randomUUID();
    this.config = {
      ...DEFAULT_DRAW_CONFIG,
      categories: [...DEFAULT_DRAW_CONFIG.categories],
    };
    this.usedWordIds = options.usedWordIds;
    this.onStateChanged = options.onStateChanged;
    this.onPrivateStateChanged = options.onPrivateStateChanged;
    this.onCanvasSync = options.onCanvasSync;
    this.onStrokeStartBroadcast = options.onStrokeStartBroadcast;
    this.onStrokeAppendBroadcast = options.onStrokeAppendBroadcast;
    this.onStrokeEndBroadcast = options.onStrokeEndBroadcast;
    this.timings = {
      wordChoiceMs: options.timings?.wordChoiceMs ?? 15_000,
      revealMs: options.timings?.revealMs ?? 4_500,
      leaderboardMs: options.timings?.leaderboardMs ?? 9_000,
      earlyFinishDelayMs: options.timings?.earlyFinishDelayMs ?? 600,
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
          wordsGuessed: 0,
          drawerSuccesses: 0,
          fastestGuessMs: null,
          hasDrawnCount: 0,
          rank: this.statsByPlayer.size + 1,
          rankDelta: 0,
        });
      }

      if (this.drawerPlayerId === player.id) {
        this.drawerNickname = player.nickname;
        this.drawerColorHex = player.colorHex;
        this.drawerEmblem = player.emblem;
      }
    }

    for (const existingId of this.statsByPlayer.keys()) {
      if (!activeIds.has(existingId)) {
        this.statsByPlayer.delete(existingId);
        this.drewInCurrentCycle.delete(existingId);
        this.lastFeedbackByPlayer.delete(existingId);
      }
    }

    this.recomputeRanks();

    if (
      (this.phase === 'WORD_CHOICE' || this.phase === 'DRAWING') &&
      this.drawerPlayerId &&
      !this.statsByPlayer.has(this.drawerPlayerId)
    ) {
      // El dibujante abandonó la sala o expiró su reconexión: cerrar ronda limpiamente
      this.enterRevealPhase('DRAWER_LEFT');
      return;
    }

    if (this.phase === 'DRAWING') {
      this.checkEarlyRoundCompletion();
    }

    this.emitState();
  }

  updateConfig(partial: Partial<DrawConfig>): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'SETUP') {
      return {
        ok: false,
        error: 'Solo podés cambiar la configuración antes de iniciar la partida.',
      };
    }

    const nextRoundCount: DrawRoundCount = DRAW_ROUND_OPTIONS.includes(
      partial.roundCount as DrawRoundCount,
    )
      ? (partial.roundCount as DrawRoundCount)
      : this.config.roundCount;

    const nextTime: DrawTimerSec = DRAW_TIMER_OPTIONS.includes(
      partial.timePerRoundSec as DrawTimerSec,
    )
      ? (partial.timePerRoundSec as DrawTimerSec)
      : this.config.timePerRoundSec;

    const nextDiff =
      partial.difficulty === 'mixta' ||
      partial.difficulty === 'easy' ||
      partial.difficulty === 'medium' ||
      partial.difficulty === 'hard'
        ? partial.difficulty
        : this.config.difficulty;

    let nextCategories = this.config.categories;
    if (Array.isArray(partial.categories)) {
      const validSet = new Set<DrawCategoryId>(DRAW_CATEGORIES.map((c) => c.id));
      const filtered = partial.categories.filter((c): c is DrawCategoryId => validSet.has(c));
      if (filtered.length === 0) {
        return { ok: false, error: 'Seleccioná al menos una categoría de palabras.' };
      }
      nextCategories = Array.from(new Set(filtered));
    }

    const nextAvoidRepeats =
      typeof partial.avoidRepeats === 'boolean' ? partial.avoidRepeats : this.config.avoidRepeats;

    this.config = {
      roundCount: nextRoundCount,
      timePerRoundSec: nextTime,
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

    const connectedCount = Array.from(this.statsByPlayer.values()).filter((p) => p.connected).length;
    if (this.statsByPlayer.size < DRAW_MIN_PLAYERS || connectedCount < DRAW_MIN_PLAYERS) {
      return {
        ok: false,
        error: `Se necesitan al menos ${DRAW_MIN_PLAYERS} jugadores conectados para iniciar Vértice Draw.`,
      };
    }

    this.resetPlayerStatsForNewMatch();
    this.matchId = crypto.randomUUID();
    this.currentRoundIndex = 0;
    this.lastRoundSummary = null;
    this.drewInCurrentCycle.clear();
    this.lastDrawerPlayerId = null;

    this.enterWordChoicePhase();
    return { ok: true };
  }

  playAgain(keepSettings = true): { ok: true } | { ok: false; error: string } {
    this.clearTimers();
    if (keepSettings) {
      return this.startMatch();
    }

    this.resetPlayerStatsForNewMatch();
    this.matchId = crypto.randomUUID();
    this.currentRoundIndex = 0;
    this.phase = 'SETUP';
    this.drawerPlayerId = null;
    this.drawerNickname = null;
    this.drawerColorHex = null;
    this.drawerEmblem = null;
    this.wordChoices = null;
    this.chosenWord = null;
    this.lastRoundSummary = null;
    this.clearCanvasState();
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.emitState();
    this.emitAllPrivateStates();
    this.emitCanvasSync();
    return { ok: true };
  }

  chooseWord(
    playerId: string,
    roundIndex: number,
    wordId: string,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'WORD_CHOICE') {
      return { ok: false, error: 'Ya pasó el momento de elegir palabra.' };
    }
    if (roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'Esa elección corresponde a otra ronda.' };
    }
    if (playerId !== this.drawerPlayerId) {
      return { ok: false, error: 'Solo el dibujante de este turno puede elegir la palabra.' };
    }
    if (!this.wordChoices) {
      return { ok: false, error: 'No hay opciones disponibles para esta ronda.' };
    }

    const picked = this.wordChoices.find((opt) => opt.id === wordId);
    if (!picked) {
      return { ok: false, error: 'La palabra elegida no corresponde a este turno.' };
    }

    this.startDrawingWithWord(picked);
    return { ok: true };
  }

  submitGuess(
    playerId: string,
    roundIndex: number,
    rawGuess: string,
  ): { ok: true; accepted: boolean } | { ok: false; error: string } {
    if (this.phase !== 'DRAWING') {
      return { ok: false, error: 'El turno de adivinanza no está activo.' };
    }
    if (roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'Esa respuesta corresponde a una ronda anterior.' };
    }
    if (!this.statsByPlayer.has(playerId)) {
      return { ok: false, error: 'No estás registrado en esta partida.' };
    }
    if (playerId === this.drawerPlayerId) {
      return { ok: false, error: 'El dibujante no puede adivinar en su propio turno.' };
    }
    if (this.guessedPlayerSet.has(playerId)) {
      return { ok: false, error: 'Ya adivinaste correctamente en esta ronda.' };
    }
    if (!this.chosenWord) {
      return { ok: false, error: 'Todavía no hay una palabra activa.' };
    }

    const trimmed = String(rawGuess ?? '').replace(/\s+/g, ' ').trim();
    if (!trimmed) {
      return { ok: false, error: 'Escribí una palabra antes de enviar.' };
    }
    if (trimmed.length > 60) {
      return { ok: false, error: 'La respuesta es demasiado larga.' };
    }

    const matched = isDrawGuessMatch(trimmed, this.chosenWord);
    if (!matched) {
      this.feedbackSeq += 1;
      this.lastFeedbackByPlayer.set(playerId, {
        id: this.feedbackSeq,
        accepted: false,
        text: 'No coincide, seguí intentando.',
      });
      this.emitPrivateStateForPlayer(playerId);
      return { ok: true, accepted: false };
    }

    const stats = this.statsByPlayer.get(playerId)!;
    const orderZeroBased = this.guessedOrder.length;
    const pointsEarned = computeGuesserPoints(orderZeroBased);
    const responseMs = Math.max(100, Date.now() - this.phaseStartedAt);

    this.guessedPlayerSet.add(playerId);
    const result: DrawRoundGuesserResult = {
      playerId: stats.playerId,
      nickname: stats.nickname,
      colorHex: stats.colorHex,
      emblem: stats.emblem,
      order: orderZeroBased + 1,
      pointsEarned,
      responseMs,
    };
    this.guessedOrder.push(result);

    stats.score += pointsEarned;
    stats.lastRoundPoints = pointsEarned;
    stats.wordsGuessed += 1;
    stats.fastestGuessMs =
      stats.fastestGuessMs === null ? responseMs : Math.min(stats.fastestGuessMs, responseMs);

    this.feedbackSeq += 1;
    this.lastFeedbackByPlayer.set(playerId, {
      id: this.feedbackSeq,
      accepted: true,
      pointsEarned,
      order: result.order,
      text: `¡Adivinaste! +${pointsEarned} pts (#${result.order})`,
    });

    this.recomputeRanks();
    this.emitPrivateStateForPlayer(playerId);
    this.emitState();
    this.checkEarlyRoundCompletion();
    return { ok: true, accepted: true };
  }

  handleStrokeStart(
    playerId: string,
    payload: DrawStrokeStartPayload,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'DRAWING') {
      return { ok: false, error: 'El lienzo no está habilitado en esta fase.' };
    }
    if (playerId !== this.drawerPlayerId) {
      return { ok: false, error: 'Solo el dibujante actual puede trazar en el lienzo.' };
    }
    if (payload.matchId !== this.matchId || payload.roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'El trazo no corresponde al turno activo.' };
    }
    if (!payload.strokeId || typeof payload.strokeId !== 'string' || payload.strokeId.length > 64) {
      return { ok: false, error: 'Identificador de trazo no válido.' };
    }
    if (this.strokes.some((s) => s.id === payload.strokeId)) {
      return { ok: true };
    }
    if (this.strokes.length >= MAX_STROKES_PER_ROUND) {
      return { ok: false, error: 'Alcanzaste el límite de trazos para esta ronda.' };
    }

    const pt = clampPoint(payload.point);
    if (!pt) {
      return { ok: false, error: 'Coordenada de trazo no válida.' };
    }

    const tool = payload.tool === 'eraser' ? 'eraser' : 'brush';
    const rawColor = String(payload.color ?? '').toUpperCase();
    const color =
      tool === 'eraser'
        ? DRAW_BOARD_BG
        : DRAW_ALLOWED_COLOR_HEX.has(rawColor)
          ? rawColor
          : '#0F172A';
    const width = DRAW_ALLOWED_WIDTHS.has(Number(payload.width)) ? Number(payload.width) : 12;

    const stroke: DrawStroke = {
      id: payload.strokeId,
      tool,
      color,
      width,
      points: [pt],
      completed: false,
    };

    this.strokes.push(stroke);
    this.pushUndoAction({ kind: 'STROKE', strokeId: stroke.id });
    this.redoStack = [];
    this.canvasRevision += 1;

    this.onStrokeStartBroadcast?.({
      matchId: this.matchId,
      roundIndex: this.currentRoundIndex,
      revision: this.canvasRevision,
      stroke,
    });
    return { ok: true };
  }

  handleStrokeAppend(
    playerId: string,
    payload: DrawStrokeAppendPayload,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'DRAWING' || playerId !== this.drawerPlayerId) {
      return { ok: false, error: 'No autorizado para dibujar en este turno.' };
    }
    if (payload.matchId !== this.matchId || payload.roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'Turno inválido.' };
    }

    const stroke = this.strokes.find((s) => s.id === payload.strokeId);
    if (!stroke || stroke.completed) {
      return { ok: false, error: 'Trazo inexistente o ya cerrado.' };
    }

    const rawPoints = Array.isArray(payload.points) ? payload.points : [];
    const added: DrawPoint[] = [];
    for (const rawPt of rawPoints) {
      if (stroke.points.length + added.length >= MAX_POINTS_PER_STROKE) {
        break;
      }
      const pt = clampPoint(rawPt);
      if (!pt) {
        continue;
      }
      const last = added[added.length - 1] ?? stroke.points[stroke.points.length - 1];
      if (last && last[0] === pt[0] && last[1] === pt[1]) {
        continue;
      }
      added.push(pt);
    }

    if (added.length === 0) {
      return { ok: true };
    }

    const startIndex = stroke.points.length;
    stroke.points.push(...added);
    this.canvasRevision += 1;

    this.onStrokeAppendBroadcast?.({
      matchId: this.matchId,
      roundIndex: this.currentRoundIndex,
      revision: this.canvasRevision,
      strokeId: stroke.id,
      startIndex,
      points: added,
    });
    return { ok: true };
  }

  handleStrokeEnd(
    playerId: string,
    payload: DrawStrokeEndPayload,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'DRAWING' || playerId !== this.drawerPlayerId) {
      return { ok: false, error: 'No autorizado para cerrar el trazo.' };
    }
    if (payload.matchId !== this.matchId || payload.roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'Turno inválido.' };
    }

    const stroke = this.strokes.find((s) => s.id === payload.strokeId);
    if (!stroke || stroke.completed) {
      return { ok: true };
    }

    stroke.completed = true;
    this.canvasRevision += 1;
    this.onStrokeEndBroadcast?.({
      matchId: this.matchId,
      roundIndex: this.currentRoundIndex,
      revision: this.canvasRevision,
      strokeId: stroke.id,
    });
    this.emitState();
    return { ok: true };
  }

  handleUndo(
    playerId: string,
    roundIndex: number,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'DRAWING' || playerId !== this.drawerPlayerId) {
      return { ok: false, error: 'Solo el dibujante puede deshacer trazos.' };
    }
    if (roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'Turno inválido.' };
    }
    if (this.undoStack.length === 0) {
      return { ok: true };
    }

    const action = this.undoStack.pop()!;
    if (action.kind === 'STROKE') {
      const idx = this.strokes.findIndex((s) => s.id === action.strokeId);
      if (idx !== -1) {
        const [removed] = this.strokes.splice(idx, 1);
        this.redoStack.push({ kind: 'STROKE', stroke: removed });
      }
    } else if (action.kind === 'CLEAR') {
      this.strokes = cloneStrokes(action.previousStrokes);
      this.redoStack.push({ kind: 'CLEAR' });
    }

    this.canvasRevision += 1;
    this.emitCanvasSync();
    this.emitState();
    return { ok: true };
  }

  handleRedo(
    playerId: string,
    roundIndex: number,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'DRAWING' || playerId !== this.drawerPlayerId) {
      return { ok: false, error: 'Solo el dibujante puede rehacer trazos.' };
    }
    if (roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'Turno inválido.' };
    }
    if (this.redoStack.length === 0) {
      return { ok: true };
    }

    const action = this.redoStack.pop()!;
    if (action.kind === 'STROKE') {
      if (this.strokes.length < MAX_STROKES_PER_ROUND) {
        this.strokes.push(action.stroke);
        this.pushUndoAction({ kind: 'STROKE', strokeId: action.stroke.id });
      }
    } else if (action.kind === 'CLEAR') {
      const snapshot = cloneStrokes(this.strokes);
      this.strokes = [];
      this.pushUndoAction({ kind: 'CLEAR', previousStrokes: snapshot });
    }

    this.canvasRevision += 1;
    this.emitCanvasSync();
    this.emitState();
    return { ok: true };
  }

  handleClear(
    playerId: string,
    roundIndex: number,
  ): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'DRAWING' || playerId !== this.drawerPlayerId) {
      return { ok: false, error: 'Solo el dibujante puede limpiar el lienzo.' };
    }
    if (roundIndex !== this.currentRoundIndex) {
      return { ok: false, error: 'Turno inválido.' };
    }
    if (this.strokes.length === 0) {
      return { ok: true };
    }

    this.pushUndoAction({ kind: 'CLEAR', previousStrokes: cloneStrokes(this.strokes) });
    this.strokes = [];
    this.redoStack = [];
    this.canvasRevision += 1;
    this.emitCanvasSync();
    this.emitState();
    return { ok: true };
  }

  nextPhaseByHost(): { ok: true } | { ok: false; error: string } {
    if (this.phase === 'WORD_CHOICE') {
      const fallback = this.wordChoices?.[0];
      if (!fallback) {
        return { ok: false, error: 'No hay palabra seleccionada.' };
      }
      this.startDrawingWithWord(fallback);
      return { ok: true };
    }
    if (this.phase === 'DRAWING') {
      this.enterRevealPhase('HOST_SKIPPED');
      return { ok: true };
    }
    if (this.phase === 'REVEAL') {
      this.advanceAfterReveal();
      return { ok: true };
    }
    if (this.phase === 'LEADERBOARD') {
      this.advanceAfterLeaderboard();
      return { ok: true };
    }
    return { ok: false, error: 'No hay fase siguiente para avanzar ahora.' };
  }

  getPublicState(): DrawPublicState {
    const standings = this.buildStandings();
    const drawerStats = this.drawerPlayerId
      ? this.statsByPlayer.get(this.drawerPlayerId)
      : undefined;

    const totalEligibleGuessers = Array.from(this.statsByPlayer.values()).filter(
      (p) => p.playerId !== this.drawerPlayerId && p.connected,
    ).length;

    const showRevealedWord = this.phase === 'REVEAL' || this.phase === 'LEADERBOARD';
    const revealWord = showRevealedWord && this.chosenWord ? this.chosenWord.word : null;
    const revealSynonyms =
      showRevealedWord && this.chosenWord ? [...this.chosenWord.synonyms] : [];

    return {
      matchId: this.matchId,
      phase: this.phase,
      config: {
        ...this.config,
        categories: [...this.config.categories],
      },
      currentRoundIndex: this.currentRoundIndex,
      totalRounds: this.config.roundCount,
      drawerPlayerId: this.drawerPlayerId,
      drawerNickname: drawerStats?.nickname ?? this.drawerNickname,
      drawerColorHex: drawerStats?.colorHex ?? this.drawerColorHex,
      drawerEmblem: drawerStats?.emblem ?? this.drawerEmblem,
      drawerConnected: drawerStats?.connected ?? false,
      activeCategoryLabel: this.chosenWord ? getDrawCategoryLabel(this.chosenWord.category) : null,
      activeDifficulty: this.chosenWord ? this.chosenWord.difficulty : null,
      guessedPlayerIds: Array.from(this.guessedPlayerSet),
      guessedOrder: [...this.guessedOrder],
      totalEligibleGuessers,
      revealedWord: revealWord,
      revealedSynonyms: revealSynonyms,
      lastRoundSummary: this.lastRoundSummary,
      canvasRevision: this.canvasRevision,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      strokeCount: this.strokes.length,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      serverNow: Date.now(),
      standings,
      poolAvailableCount: filterMatchingDrawWords(this.config).length,
      minPlayersRequired: DRAW_MIN_PLAYERS,
    };
  }

  getPrivateStateForPlayer(playerId: string): DrawPrivateState {
    const isDrawer = Boolean(this.drawerPlayerId && this.drawerPlayerId === playerId);
    const role: DrawPrivateState['role'] = !this.statsByPlayer.has(playerId)
      ? 'SPECTATOR'
      : isDrawer
        ? 'DRAWER'
        : 'GUESSER';

    let wordChoicesPublic: DrawWordChoiceOption[] | null = null;
    if (isDrawer && this.phase === 'WORD_CHOICE' && this.wordChoices) {
      wordChoicesPublic = this.wordChoices.map((entry) => ({
        id: entry.id,
        word: entry.word,
        category: entry.category,
        categoryLabel: getDrawCategoryLabel(entry.category),
        difficulty: entry.difficulty,
      }));
    }

    const myGuess = this.guessedOrder.find((g) => g.playerId === playerId);

    return {
      matchId: this.matchId,
      roundIndex: this.currentRoundIndex,
      role,
      wordChoices: wordChoicesPublic,
      chosenWord: isDrawer && this.chosenWord ? this.chosenWord.word : null,
      chosenSynonyms: isDrawer && this.chosenWord ? [...this.chosenWord.synonyms] : [],
      hasGuessed: this.guessedPlayerSet.has(playerId),
      guessOrder: myGuess ? myGuess.order : null,
      pointsEarned: myGuess ? myGuess.pointsEarned : 0,
      feedback: this.lastFeedbackByPlayer.get(playerId) ?? null,
    };
  }

  getCanvasSyncPayload(): DrawCanvasSyncPayload {
    return {
      matchId: this.matchId,
      roundIndex: this.currentRoundIndex,
      revision: this.canvasRevision,
      strokes: cloneStrokes(this.strokes),
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
    };
  }

  dispose(): void {
    this.clearTimers();
  }

  private enterWordChoicePhase(): void {
    this.clearTimers();

    const drawer = this.pickNextDrawer();
    if (!drawer) {
      this.enterPodiumPhase();
      return;
    }

    const choices = selectTwoWordChoices(this.config, this.usedWordIds);
    if (!choices) {
      this.enterPodiumPhase();
      return;
    }

    this.roundStartRankByPlayer.clear();
    for (const s of this.statsByPlayer.values()) {
      this.roundStartRankByPlayer.set(s.playerId, s.rank);
      s.rankDelta = 0;
    }

    this.phase = 'WORD_CHOICE';
    this.drawerPlayerId = drawer.playerId;
    this.drawerNickname = drawer.nickname;
    this.drawerColorHex = drawer.colorHex;
    this.drawerEmblem = drawer.emblem;
    this.wordChoices = choices;
    this.chosenWord = null;
    this.guessedOrder = [];
    this.guessedPlayerSet.clear();
    this.lastFeedbackByPlayer.clear();
    this.clearCanvasState();

    for (const stats of this.statsByPlayer.values()) {
      stats.lastRoundPoints = 0;
    }

    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.wordChoiceMs;

    this.emitCanvasSync();
    this.emitState();
    this.emitAllPrivateStates();

    this.timer = setTimeout(() => {
      if (this.phase === 'WORD_CHOICE' && this.wordChoices) {
        this.startDrawingWithWord(this.wordChoices[0]);
      }
    }, this.timings.wordChoiceMs);
  }

  private startDrawingWithWord(entry: DrawWordEntry): void {
    this.clearTimers();
    this.chosenWord = entry;
    this.wordChoices = null;
    if (this.config.avoidRepeats) {
      this.usedWordIds.add(entry.id);
    }

    this.phase = 'DRAWING';
    this.clearCanvasState();
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.config.timePerRoundSec * 1000;

    this.emitCanvasSync();
    this.emitState();
    this.emitAllPrivateStates();

    this.timer = setTimeout(() => {
      if (this.phase === 'DRAWING') {
        this.enterRevealPhase('TIME_UP');
      }
    }, this.config.timePerRoundSec * 1000);
  }

  private enterRevealPhase(reason: DrawRoundSummary['endReason']): void {
    if (this.phase === 'REVEAL' || this.phase === 'LEADERBOARD' || this.phase === 'PODIUM') {
      return;
    }
    this.clearTimers();

    // Si cerró antes de que eligiera palabra (ej. abandono durante WORD_CHOICE)
    if (!this.chosenWord && this.wordChoices) {
      this.chosenWord = this.wordChoices[0];
    }

    for (const stroke of this.strokes) {
      stroke.completed = true;
    }

    const eligibleGuessersCount = Array.from(this.statsByPlayer.values()).filter(
      (p) => p.playerId !== this.drawerPlayerId,
    ).length;

    const drawerPoints = computeDrawerReward(this.guessedOrder.length, eligibleGuessersCount);
    if (this.drawerPlayerId) {
      const drawerStats = this.statsByPlayer.get(this.drawerPlayerId);
      if (drawerStats) {
        drawerStats.score += drawerPoints;
        drawerStats.lastRoundPoints = drawerPoints;
        drawerStats.drawerSuccesses += this.guessedOrder.length;
      }
    }

    const nonGuesserIds = Array.from(this.statsByPlayer.values())
      .filter((p) => p.playerId !== this.drawerPlayerId && !this.guessedPlayerSet.has(p.playerId))
      .map((p) => p.playerId);

    const wordEntry = this.chosenWord;
    this.lastRoundSummary = {
      roundIndex: this.currentRoundIndex,
      drawerPlayerId: this.drawerPlayerId ?? '',
      drawerNickname: this.drawerNickname ?? 'Dibujante',
      drawerColorHex: this.drawerColorHex ?? '#A78BFA',
      word: wordEntry?.word ?? '',
      synonyms: wordEntry ? [...wordEntry.synonyms] : [],
      category: wordEntry?.category ?? this.config.categories[0] ?? 'animals',
      categoryLabel: wordEntry ? getDrawCategoryLabel(wordEntry.category) : 'General',
      difficulty: wordEntry?.difficulty ?? 'medium',
      drawerPointsEarned: drawerPoints,
      endReason: reason,
      guessers: [...this.guessedOrder],
      nonGuesserIds,
    };

    this.recomputeRanks();
    this.phase = 'REVEAL';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.revealMs;

    this.emitState();
    this.emitAllPrivateStates();

    this.timer = setTimeout(() => {
      this.advanceAfterReveal();
    }, this.timings.revealMs);
  }

  private advanceAfterReveal(): void {
    this.clearTimers();
    const connectedCount = Array.from(this.statsByPlayer.values()).filter((p) => p.connected).length;
    if (this.currentRoundIndex + 1 < this.config.roundCount && connectedCount >= DRAW_MIN_PLAYERS) {
      this.enterLeaderboardPhase();
      return;
    }
    this.enterPodiumPhase();
  }

  private enterLeaderboardPhase(): void {
    this.clearTimers();
    this.phase = 'LEADERBOARD';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timings.leaderboardMs;
    this.emitState();

    this.timer = setTimeout(() => {
      this.advanceAfterLeaderboard();
    }, this.timings.leaderboardMs);
  }

  private advanceAfterLeaderboard(): void {
    this.clearTimers();
    const connectedCount = Array.from(this.statsByPlayer.values()).filter((p) => p.connected).length;
    if (this.currentRoundIndex + 1 < this.config.roundCount && connectedCount >= DRAW_MIN_PLAYERS) {
      this.currentRoundIndex += 1;
      this.enterWordChoicePhase();
      return;
    }
    this.enterPodiumPhase();
  }

  private enterPodiumPhase(): void {
    this.clearTimers();
    this.phase = 'PODIUM';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.recomputeRanks();
    this.emitState();
    this.emitAllPrivateStates();
  }

  private checkEarlyRoundCompletion(): void {
    if (this.phase !== 'DRAWING') {
      return;
    }
    const remainingConnectedGuessers = Array.from(this.statsByPlayer.values()).filter(
      (p) =>
        p.connected &&
        p.playerId !== this.drawerPlayerId &&
        !this.guessedPlayerSet.has(p.playerId),
    );
    const totalEligibleConnected = Array.from(this.statsByPlayer.values()).filter(
      (p) => p.connected && p.playerId !== this.drawerPlayerId,
    );

    if (totalEligibleConnected.length > 0 && remainingConnectedGuessers.length === 0) {
      if (this.earlyTimer) {
        return;
      }
      this.earlyTimer = setTimeout(() => {
        this.earlyTimer = null;
        if (this.phase === 'DRAWING') {
          this.enterRevealPhase('ALL_GUESSED');
        }
      }, this.timings.earlyFinishDelayMs);
    }
  }

  private pickNextDrawer(): PlayerDrawStats | null {
    const allPlayers = Array.from(this.statsByPlayer.values());
    if (allPlayers.length === 0) {
      return null;
    }

    const connectedPool = allPlayers.filter((p) => p.connected);
    const pool = connectedPool.length > 0 ? connectedPool : allPlayers;

    let candidates = pool.filter((p) => !this.drewInCurrentCycle.has(p.playerId));
    if (candidates.length === 0) {
      this.drewInCurrentCycle.clear();
      candidates = [...pool];
    }

    if (candidates.length > 1 && this.lastDrawerPlayerId) {
      const withoutImmediateRepeat = candidates.filter(
        (p) => p.playerId !== this.lastDrawerPlayerId,
      );
      if (withoutImmediateRepeat.length > 0) {
        candidates = withoutImmediateRepeat;
      }
    }

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    if (!chosen) {
      return null;
    }

    this.drewInCurrentCycle.add(chosen.playerId);
    this.lastDrawerPlayerId = chosen.playerId;
    chosen.hasDrawnCount += 1;
    return chosen;
  }

  private resetPlayerStatsForNewMatch(): void {
    for (const stats of this.statsByPlayer.values()) {
      stats.score = 0;
      stats.lastRoundPoints = 0;
      stats.wordsGuessed = 0;
      stats.drawerSuccesses = 0;
      stats.fastestGuessMs = null;
      stats.hasDrawnCount = 0;
      stats.rankDelta = 0;
    }
    this.roundStartRankByPlayer.clear();
    this.recomputeRanks();
  }

  private recomputeRanks(): void {
    const sorted = this.buildStandingsRaw();
    sorted.forEach((stats, idx) => {
      const newRank = idx + 1;
      const baseline = this.roundStartRankByPlayer.get(stats.playerId) ?? newRank;
      stats.rank = newRank;
      stats.rankDelta = baseline - newRank;
    });
  }

  private buildStandingsRaw(): PlayerDrawStats[] {
    return Array.from(this.statsByPlayer.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.wordsGuessed !== a.wordsGuessed) return b.wordsGuessed - a.wordsGuessed;
      if (b.drawerSuccesses !== a.drawerSuccesses) return b.drawerSuccesses - a.drawerSuccesses;
      return a.nickname.localeCompare(b.nickname);
    });
  }

  private buildStandings(): DrawStandingRow[] {
    return this.buildStandingsRaw().map((s) => ({
      playerId: s.playerId,
      nickname: s.nickname,
      colorHex: s.colorHex,
      emblem: s.emblem,
      connected: s.connected,
      score: s.score,
      lastRoundPoints: s.lastRoundPoints,
      wordsGuessed: s.wordsGuessed,
      drawerSuccesses: s.drawerSuccesses,
      fastestGuessMs: s.fastestGuessMs,
      hasDrawnCount: s.hasDrawnCount,
      rank: s.rank,
      rankDelta: s.rankDelta,
    }));
  }

  private pushUndoAction(action: UndoAction): void {
    this.undoStack.push(action);
    if (this.undoStack.length > MAX_UNDO_HISTORY) {
      this.undoStack.shift();
    }
  }

  private clearCanvasState(): void {
    this.strokes = [];
    this.undoStack = [];
    this.redoStack = [];
    this.canvasRevision += 1;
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

  private emitPrivateStateForPlayer(playerId: string): void {
    if (!this.onPrivateStateChanged) {
      return;
    }
    this.onPrivateStateChanged(playerId, this.getPrivateStateForPlayer(playerId));
  }

  private emitAllPrivateStates(): void {
    if (!this.onPrivateStateChanged) {
      return;
    }
    for (const playerId of this.statsByPlayer.keys()) {
      this.onPrivateStateChanged(playerId, this.getPrivateStateForPlayer(playerId));
    }
  }

  private emitCanvasSync(): void {
    this.onCanvasSync?.(this.getCanvasSyncPayload());
  }
}
