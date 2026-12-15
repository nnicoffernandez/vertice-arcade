import {
  ArrowRight,
  Check,
  Clock,
  Crown,
  LogOut,
  Paintbrush,
  Play,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  Trophy,
  WifiOff,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MutableRefObject,
} from 'react';
import { PlayerAvatarBadge } from '../PlayerAvatarBadge.tsx';
import { RoundLeaderboard } from '../RoundLeaderboard.tsx';
import { DrawCanvas, type DrawCanvasClientEvent } from '../draw/DrawCanvas.tsx';
import {
  DRAW_CATEGORIES,
  DRAW_DIFFICULTY_LABELS,
  DRAW_ROUND_OPTIONS,
  DRAW_TIMER_OPTIONS,
} from '../../shared/draw/catalog.ts';
import type {
  DrawCanvasSyncPayload,
  DrawCategoryId,
  DrawConfig,
  DrawDifficultySetting,
  DrawPrivateState,
  DrawPublicState,
  DrawStrokeAppendPayload,
  DrawStrokeEndPayload,
  DrawStrokeStartPayload,
} from '../../shared/draw/types.ts';
import type { Player } from '../../shared/types.ts';

interface DrawGameControllerProps {
  roomCode: string;
  currentPlayer: Player;
  draw: DrawPublicState;
  privateState: DrawPrivateState | null;
  latestSyncRef: MutableRefObject<DrawCanvasSyncPayload | null>;
  canvasListenersRef: MutableRefObject<Set<(evt: DrawCanvasClientEvent) => void>>;
  isConnected: boolean;
  actionError: string | null;
  onUpdateConfig: (partial: Partial<DrawConfig>) => void;
  onStartMatch: () => void;
  onChooseWord: (roundIndex: number, wordId: string) => void;
  onSubmitGuess: (roundIndex: number, guess: string) => void;
  onStrokeStart: (payload: DrawStrokeStartPayload) => void;
  onStrokeAppend: (payload: DrawStrokeAppendPayload) => void;
  onStrokeEnd: (payload: DrawStrokeEndPayload) => void;
  onUndo: (roundIndex: number) => void;
  onRedo: (roundIndex: number) => void;
  onClear: (roundIndex: number) => void;
  onNextPhase: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
}

export function DrawGameController({
  roomCode,
  currentPlayer,
  draw,
  privateState,
  latestSyncRef,
  canvasListenersRef,
  isConnected,
  actionError,
  onUpdateConfig,
  onStartMatch,
  onChooseWord,
  onSubmitGuess,
  onStrokeStart,
  onStrokeAppend,
  onStrokeEnd,
  onUndo,
  onRedo,
  onClear,
  onNextPhase,
  onPlayAgain,
  onReturnToLobby,
}: DrawGameControllerProps) {
  const [nowMs, setNowMs] = useState(Date.now());
  const [guessDraft, setGuessDraft] = useState('');
  const clockOffsetRef = useRef(0);
  const guessInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    clockOffsetRef.current = draw.serverNow - Date.now();
    setNowMs(Date.now() + clockOffsetRef.current);
  }, [draw.serverNow, draw.phase, draw.currentRoundIndex]);

  useEffect(() => {
    if (!draw.phaseEndsAt) {
      return;
    }
    const interval = setInterval(() => {
      setNowMs(Date.now() + clockOffsetRef.current);
    }, 100);
    return () => clearInterval(interval);
  }, [draw.phaseEndsAt, draw.phase]);

  useEffect(() => {
    setGuessDraft('');
  }, [draw.matchId, draw.currentRoundIndex, draw.phase]);

  const totalPhaseMs =
    draw.phaseEndsAt && draw.phaseEndsAt > draw.phaseStartedAt
      ? draw.phaseEndsAt - draw.phaseStartedAt
      : 1;
  const remainingMs = draw.phaseEndsAt ? Math.max(0, draw.phaseEndsAt - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalPhaseMs) * 100));

  const isDrawer = draw.drawerPlayerId === currentPlayer.id;
  const myStanding = draw.standings.find((s) => s.playerId === currentPlayer.id);
  const hasGuessed =
    Boolean(privateState?.hasGuessed) || draw.guessedPlayerIds.includes(currentPlayer.id);
  const myRoundGuess = draw.guessedOrder.find((g) => g.playerId === currentPlayer.id);
  const connectedCount = draw.standings.filter((s) => s.connected).length;

  const toggleCategory = (catId: DrawCategoryId) => {
    const exists = draw.config.categories.includes(catId);
    if (exists && draw.config.categories.length === 1) {
      return;
    }
    const next = exists
      ? draw.config.categories.filter((c) => c !== catId)
      : [...draw.config.categories, catId];
    onUpdateConfig({ categories: next });
  };

  const handleGuessSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = guessDraft.trim();
    if (!trimmed || hasGuessed || isDrawer || draw.phase !== 'DRAWING') {
      return;
    }
    onSubmitGuess(draw.currentRoundIndex, trimmed);
    setGuessDraft('');
    guessInputRef.current?.focus();
  };

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-50 touch-safe flex flex-col">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0C0F16]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2 min-w-0">
            <Paintbrush className="h-4 w-4 text-violet-400 shrink-0" />
            <span className="font-mono text-xs font-bold tracking-wider text-amber-400 tabular-nums">
              {roomCode}
            </span>
            {draw.phase !== 'SETUP' && (
              <>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="font-mono text-xs text-slate-300 tabular-nums">
                  Turno {draw.currentRoundIndex + 1}/{draw.totalRounds}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {myStanding && (
              <span className="rounded-lg border border-white/10 bg-[#121620] px-2.5 py-1 font-mono text-xs font-bold text-amber-300 tabular-nums">
                {myStanding.score} pts
              </span>
            )}
            {currentPlayer.isHost && (
              <button
                type="button"
                onClick={onReturnToLobby}
                aria-label="Volver al lobby"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 bg-[#121620] px-2.5 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Lobby</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex-1 w-full max-w-3xl space-y-4 px-4 py-4">
        {!isConnected && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>Reconectando tu sesión y el lienzo en tiempo real...</span>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {actionError}
          </div>
        )}

        {draw.phase === 'SETUP' && (
          <section className="space-y-4 rounded-2xl border border-white/10 bg-[#121620] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-violet-400" />
                <h1 className="font-display text-lg font-bold text-slate-50">
                  {currentPlayer.isHost ? 'Configurar Vértice Draw' : 'Esperando al anfitrión'}
                </h1>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {draw.poolAvailableCount} palabras
              </span>
            </div>

            {currentPlayer.isHost ? (
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">Cantidad de turnos</p>
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    {DRAW_ROUND_OPTIONS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onUpdateConfig({ roundCount: count })}
                        className={`min-h-[42px] rounded-xl border font-mono text-xs font-bold tabular-nums cursor-pointer ${
                          draw.config.roundCount === count
                            ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                            : 'border-white/10 bg-[#090B10] text-slate-300'
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-400">Tiempo para dibujar</p>
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    {DRAW_TIMER_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateConfig({ timePerRoundSec: sec })}
                        className={`min-h-[42px] rounded-xl border font-mono text-xs font-bold tabular-nums cursor-pointer ${
                          draw.config.timePerRoundSec === sec
                            ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                            : 'border-white/10 bg-[#090B10] text-slate-300'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-400">Dificultad</p>
                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {(['mixta', 'easy', 'medium', 'hard'] as const).map(
                      (diff: DrawDifficultySetting) => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => onUpdateConfig({ difficulty: diff })}
                          className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold cursor-pointer ${
                            draw.config.difficulty === diff
                              ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                              : 'border-white/10 bg-[#090B10] text-slate-300'
                          }`}
                        >
                          {DRAW_DIFFICULTY_LABELS[diff]}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-slate-400">
                      Categorías ({draw.config.categories.length}/{DRAW_CATEGORIES.length})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateConfig({ categories: DRAW_CATEGORIES.map((c) => c.id) })
                      }
                      className="text-xs font-semibold text-violet-300 cursor-pointer"
                    >
                      Todas
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {DRAW_CATEGORIES.map((cat) => {
                      const active = draw.config.categories.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          className={`flex min-h-[40px] items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs font-semibold cursor-pointer ${
                            active
                              ? 'border-violet-400/60 bg-violet-500/15 text-slate-50'
                              : 'border-white/10 bg-[#090B10] text-slate-400'
                          }`}
                        >
                          <span className="truncate">{cat.label}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-violet-300" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draw.config.avoidRepeats}
                    onChange={(e) => onUpdateConfig({ avoidRepeats: e.target.checked })}
                    className="h-4 w-4 accent-violet-400"
                  />
                  <span>Evitar palabras repetidas en la sala</span>
                </label>

                <button
                  type="button"
                  disabled={connectedCount < draw.minPlayersRequired}
                  onClick={onStartMatch}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-3 text-sm font-bold text-white hover:bg-violet-400 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Play className="h-4 w-4" />
                  <span>
                    {connectedCount < draw.minPlayersRequired
                      ? `Mínimo ${draw.minPlayersRequired} jugadores (${connectedCount}/${draw.minPlayersRequired})`
                      : 'Iniciar partida'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-300">
                <div className="rounded-xl border border-white/10 bg-[#090B10] p-3.5 space-y-1">
                  <p>
                    <strong className="text-slate-100">{draw.config.roundCount} turnos</strong> ·{' '}
                    {draw.config.timePerRoundSec}s por dibujo · Dificultad{' '}
                    {DRAW_DIFFICULTY_LABELS[draw.config.difficulty]}
                  </p>
                  <p className="text-slate-400">
                    Jugadores conectados: {connectedCount} (mínimo {draw.minPlayersRequired})
                  </p>
                </div>
                <p className="inline-flex items-center gap-1.5 text-slate-400">
                  <Crown className="h-3.5 w-3.5 text-amber-400" />
                  <span>El anfitrión iniciará la partida cuando estén listos.</span>
                </p>
              </div>
            )}
          </section>
        )}

        {draw.phase === 'WORD_CHOICE' && (
          <section className="rounded-2xl border border-white/10 bg-[#121620] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-violet-300 tabular-nums">
                Turno {draw.currentRoundIndex + 1} / {draw.totalRounds}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-amber-300 tabular-nums">
                <Clock className="h-4 w-4" />
                <span>{remainingSec}s</span>
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-violet-400 transition-all duration-100"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {isDrawer ? (
              <div className="space-y-3 pt-1">
                <h1 className="font-display text-xl font-bold text-slate-50">
                  ¡Te toca dibujar! Elegí una palabra:
                </h1>
                <p className="text-xs text-slate-400">
                  Solo vos ves estas dos opciones. Los demás no la conocen.
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(privateState?.wordChoices ?? []).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChooseWord(draw.currentRoundIndex, opt.id)}
                      className="flex min-h-[88px] flex-col items-start justify-between rounded-2xl border-2 border-violet-400/50 bg-[#181E2B] p-4 text-left hover:border-violet-300 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                        {opt.categoryLabel} · {DRAW_DIFFICULTY_LABELS[opt.difficulty]}
                      </span>
                      <span className="mt-1 font-display text-2xl font-bold text-slate-50">
                        {opt.word}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-6 text-center space-y-3">
                <div className="flex justify-center">
                  <PlayerAvatarBadge
                    nickname={draw.drawerNickname ?? 'D'}
                    colorHex={draw.drawerColorHex ?? '#A78BFA'}
                    emblem={draw.drawerEmblem ?? '★'}
                    size="lg"
                  />
                </div>
                <h1 className="font-display text-xl font-bold text-slate-50">
                  {draw.drawerNickname} está eligiendo palabra...
                </h1>
                <p className="text-xs text-slate-400">
                  Preparate para adivinar en cuanto empiece a dibujar.
                </p>
              </div>
            )}
          </section>
        )}

        {draw.phase === 'DRAWING' && (
          <section className="space-y-3">
            {/* Barra superior de turno activo */}
            <div className="rounded-2xl border border-white/10 bg-[#121620] px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                {isDrawer ? (
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-violet-300">
                      Tu palabra secreta
                    </p>
                    <p className="truncate font-display text-xl font-bold text-amber-300">
                      {privateState?.chosenWord ?? '...'}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatarBadge
                      nickname={draw.drawerNickname ?? 'D'}
                      colorHex={draw.drawerColorHex ?? '#A78BFA'}
                      emblem={draw.drawerEmblem ?? '★'}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">Dibuja ahora</p>
                      <p className="truncate text-sm font-bold text-slate-100">
                        {draw.drawerNickname}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded-lg border border-white/10 bg-[#090B10] px-2.5 py-1 font-mono text-xs text-emerald-300 tabular-nums">
                    {draw.guessedOrder.length}/{draw.totalEligibleGuessers}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-sm font-bold tabular-nums ${
                      remainingSec <= 10
                        ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                        : 'border-violet-400/40 bg-violet-500/15 text-violet-100'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>{remainingSec}s</span>
                  </span>
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full transition-all duration-100 ${
                    remainingSec <= 10 ? 'bg-rose-400' : 'bg-violet-400'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {isDrawer ? (
              <div className="space-y-2.5">
                <DrawCanvas
                  mode="drawer"
                  compactToolbar
                  matchId={draw.matchId}
                  roundIndex={draw.currentRoundIndex}
                  latestSyncRef={latestSyncRef}
                  canvasListenersRef={canvasListenersRef}
                  serverCanUndo={draw.canUndo}
                  serverCanRedo={draw.canRedo}
                  onStrokeStart={onStrokeStart}
                  onStrokeAppend={onStrokeAppend}
                  onStrokeEnd={onStrokeEnd}
                  onUndo={onUndo}
                  onRedo={onRedo}
                  onClear={onClear}
                />

                {currentPlayer.isHost && (
                  <button
                    type="button"
                    onClick={onNextPhase}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    <span>Cerrar turno ahora</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <DrawCanvas
                  mode="viewer"
                  matchId={draw.matchId}
                  roundIndex={draw.currentRoundIndex}
                  latestSyncRef={latestSyncRef}
                  canvasListenersRef={canvasListenersRef}
                />

                {hasGuessed ? (
                  <div className="rounded-2xl border border-emerald-400/50 bg-emerald-500/15 p-4 text-center space-y-1">
                    <p className="font-display text-lg font-bold text-emerald-200">
                      ¡Palabra adivinada!
                    </p>
                    <p className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                      #{myRoundGuess?.order ?? privateState?.guessOrder ?? 1} en acertar · +
                      {myRoundGuess?.pointsEarned ?? privateState?.pointsEarned ?? 0} pts
                    </p>
                    <p className="text-xs text-slate-300">
                      Podés seguir viendo el dibujo hasta que termine el turno.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleGuessSubmit} className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        ref={guessInputRef}
                        type="text"
                        maxLength={60}
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={guessDraft}
                        onChange={(e) => setGuessDraft(e.target.value)}
                        placeholder="Escribí tu respuesta..."
                        className="min-h-[48px] flex-1 rounded-xl border border-white/15 bg-[#121620] px-4 py-2.5 text-base text-slate-50 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!guessDraft.trim()}
                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-violet-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-400 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                      >
                        <Send className="h-4 w-4" />
                        <span>Enviar</span>
                      </button>
                    </div>

                    {privateState?.feedback && !privateState.feedback.accepted && (
                      <p
                        role="status"
                        className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-200"
                      >
                        {privateState.feedback.text}
                      </p>
                    )}
                  </form>
                )}

                {currentPlayer.isHost && (
                  <button
                    type="button"
                    onClick={onNextPhase}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    <span>Cerrar turno y revelar palabra</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {draw.phase === 'REVEAL' && draw.lastRoundSummary && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-violet-400/40 bg-[#121620] p-5 text-center space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                {draw.lastRoundSummary.categoryLabel}
              </p>
              <h1 className="font-display text-2xl font-bold text-slate-50">
                La palabra era:{' '}
                <span className="text-amber-300">{draw.lastRoundSummary.word}</span>
              </h1>
              {draw.lastRoundSummary.synonyms.length > 0 && (
                <p className="text-xs text-slate-400">
                  Sinónimos: {draw.lastRoundSummary.synonyms.join(', ')}
                </p>
              )}
              {isDrawer ? (
                <p className="font-mono text-sm font-bold text-violet-300 tabular-nums">
                  Sumaste +{draw.lastRoundSummary.drawerPointsEarned} pts por tu dibujo
                </p>
              ) : myRoundGuess ? (
                <p className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                  ¡Acertaste #{myRoundGuess.order}! +{myRoundGuess.pointsEarned} pts
                </p>
              ) : (
                <p className="text-xs text-slate-400">No acertaste esta ronda (0 pts).</p>
              )}
            </div>

            <DrawCanvas
              mode="viewer"
              matchId={draw.matchId}
              roundIndex={draw.currentRoundIndex}
              latestSyncRef={latestSyncRef}
              canvasListenersRef={canvasListenersRef}
            />

            <div className="rounded-2xl border border-white/10 bg-[#121620] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Posición actual</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  Tabla en {remainingSec}s
                </span>
              </div>
              {myStanding && (
                <p className="font-display text-lg font-bold text-slate-100 tabular-nums">
                  #{myStanding.rank} · {myStanding.score} pts
                </p>
              )}

              {currentPlayer.isHost && (
                <button
                  type="button"
                  onClick={onNextPhase}
                  className="mt-2 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
                >
                  <span>Ver clasificación</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </section>
        )}

        {draw.phase === 'LEADERBOARD' && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-violet-400/35 bg-[#121620] p-4 text-center">
              <p className="font-mono text-xs font-semibold text-violet-300 tabular-nums">
                Turno {draw.currentRoundIndex + 1} / {draw.totalRounds}
                {draw.revealedWord ? ` · ${draw.revealedWord}` : ''}
              </p>
              <div className="mt-2 flex items-center justify-center gap-6">
                <div>
                  <p className="text-[11px] text-slate-400">Tu posición</p>
                  <p className="font-display text-2xl font-bold text-slate-50 tabular-nums">
                    {myStanding?.rank ?? 1}.º
                  </p>
                </div>
                <div className="h-8 w-px bg-white/10" />
                <div>
                  <p className="text-[11px] text-slate-400">Ronda</p>
                  <p
                    className={`font-mono text-xl font-bold tabular-nums ${
                      (myStanding?.lastRoundPoints ?? 0) > 0
                        ? 'text-emerald-300'
                        : 'text-slate-400'
                    }`}
                  >
                    +{(myStanding?.lastRoundPoints ?? 0).toLocaleString('es-AR')}
                  </p>
                </div>
                <div className="h-8 w-px bg-white/10" />
                <div>
                  <p className="text-[11px] text-slate-400">Total</p>
                  <p className="font-mono text-xl font-bold text-amber-300 tabular-nums">
                    {(myStanding?.score ?? 0).toLocaleString('es-AR')}
                  </p>
                </div>
              </div>
            </div>

            <RoundLeaderboard
              compact
              title="Clasificación acumulada"
              subtitle={`Después del turno ${draw.currentRoundIndex + 1}`}
              accent="violet"
              remainingSec={remainingSec}
              progressPct={progressPct}
              nextLabel={
                draw.currentRoundIndex + 1 < draw.totalRounds
                  ? 'Siguiente turno'
                  : 'Ver podio final'
              }
              highlightPlayerId={currentPlayer.id}
              onNextPhase={currentPlayer.isHost ? onNextPhase : undefined}
              entries={draw.standings.map((row) => ({
                playerId: row.playerId,
                nickname: row.nickname,
                colorHex: row.colorHex,
                emblem: row.emblem,
                connected: row.connected,
                rank: row.rank,
                rankDelta: row.rankDelta,
                roundPoints: row.lastRoundPoints,
                totalScore: row.score,
                metaText: `${row.wordsGuessed} adivinadas`,
              }))}
            />
          </section>
        )}

        {draw.phase === 'PODIUM' && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-amber-400/35 bg-[#121620] p-5 text-center space-y-2">
              <Trophy className="mx-auto h-8 w-8 text-amber-300" />
              <h1 className="font-display text-2xl font-bold text-slate-50">
                {myStanding ? `Terminaste #${myStanding.rank}` : 'Partida terminada'}
              </h1>
              {myStanding && (
                <p className="font-mono text-xl font-bold text-amber-300 tabular-nums">
                  {myStanding.score} pts · {myStanding.wordsGuessed} adivinadas
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121620] p-4">
              <h2 className="font-display text-base font-bold text-slate-100">
                Podio y posiciones
              </h2>
              <ul className="mt-3 space-y-2">
                {draw.standings.map((row) => (
                  <li
                    key={row.playerId}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                      row.playerId === currentPlayer.id
                        ? 'border-violet-400 bg-violet-500/15'
                        : 'border-white/10 bg-[#090B10]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 font-mono text-xs font-bold text-slate-400 tabular-nums">
                        #{row.rank}
                      </span>
                      <PlayerAvatarBadge
                        nickname={row.nickname}
                        colorHex={row.colorHex}
                        emblem={row.emblem}
                        size="sm"
                      />
                      <span className="truncate text-sm font-semibold text-slate-100">
                        {row.nickname}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                      {row.score} pts
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {currentPlayer.isHost && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => onPlayAgain(true)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-3 text-sm font-bold text-white cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Jugar de nuevo</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayAgain(false)}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Configurar</span>
                  </button>
                  <button
                    type="button"
                    onClick={onReturnToLobby}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Lobby</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
