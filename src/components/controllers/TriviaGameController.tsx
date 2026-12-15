import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  LogOut,
  Play,
  RotateCcw,
  Sliders,
  Trophy,
  Vibrate,
  VolumeX,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PlayerAvatarBadge } from '../PlayerAvatarBadge.tsx';
import { RoundLeaderboard } from '../RoundLeaderboard.tsx';
import { supportsHaptics, triggerHaptic } from '../../services/haptics.ts';
import {
  TRIVIA_CATEGORIES,
  TRIVIA_DIFFICULTY_LABELS,
  TRIVIA_OPTION_TILES,
  type TriviaCategoryId,
  type TriviaConfig,
  type TriviaDifficultySetting,
  type TriviaPublicState,
} from '../../shared/triviaTypes.ts';
import type { Player } from '../../shared/types.ts';

interface TriviaGameControllerProps {
  roomCode: string;
  currentPlayer: Player;
  trivia: TriviaPublicState;
  isConnected: boolean;
  actionError: string | null;
  onUpdateConfig: (partial: Partial<TriviaConfig>) => void;
  onStartMatch: () => void;
  onNextPhase: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
  onSubmitAnswer: (questionIndex: number, optionIndex: 0 | 1 | 2 | 3) => void;
}

export function TriviaGameController({
  roomCode,
  currentPlayer,
  trivia,
  isConnected,
  actionError,
  onUpdateConfig,
  onStartMatch,
  onNextPhase,
  onPlayAgain,
  onReturnToLobby,
  onSubmitAnswer,
}: TriviaGameControllerProps) {
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [optimisticSelection, setOptimisticSelection] = useState<{
    questionIndex: number;
    optionIndex: 0 | 1 | 2 | 3;
  } | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const clockOffsetRef = useRef(0);
  const hasVibrationApi = supportsHaptics();

  useEffect(() => {
    clockOffsetRef.current = trivia.serverNow - Date.now();
    setNowMs(Date.now() + clockOffsetRef.current);
  }, [trivia.serverNow, trivia.phase, trivia.currentQuestionIndex]);

  useEffect(() => {
    if (!trivia.phaseEndsAt) {
      return;
    }
    const interval = setInterval(() => {
      setNowMs(Date.now() + clockOffsetRef.current);
    }, 100);
    return () => clearInterval(interval);
  }, [trivia.phaseEndsAt, trivia.phase]);

  useEffect(() => {
    if (trivia.phase !== 'ANSWERING') {
      setOptimisticSelection(null);
    }
  }, [trivia.phase, trivia.currentQuestionIndex]);

  const myStanding = trivia.standings.find((s) => s.playerId === currentPlayer.id);
  const myRoundResult = trivia.roundResults.find((r) => r.playerId === currentPlayer.id);
  const serverAnswered = trivia.answeredPlayerIds.includes(currentPlayer.id);
  const localAnsweredForRound =
    optimisticSelection?.questionIndex === trivia.currentQuestionIndex
      ? optimisticSelection.optionIndex
      : null;
  const isLockedInRound = serverAnswered || localAnsweredForRound !== null;

  const totalPhaseMs =
    trivia.phaseEndsAt && trivia.phaseEndsAt > trivia.phaseStartedAt
      ? trivia.phaseEndsAt - trivia.phaseStartedAt
      : 1;
  const remainingMs = trivia.phaseEndsAt ? Math.max(0, trivia.phaseEndsAt - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalPhaseMs) * 100));

  useEffect(() => {
    if (trivia.phase === 'REVEAL' && myRoundResult) {
      triggerHaptic(myRoundResult.isCorrect ? 'confirm' : 'bump', hapticsEnabled);
    }
  }, [trivia.phase, myRoundResult, hapticsEnabled]);

  const handleSelectOption = (optionIndex: 0 | 1 | 2 | 3) => {
    if (trivia.phase !== 'ANSWERING' || isLockedInRound) {
      return;
    }
    triggerHaptic('confirm', hapticsEnabled);
    setOptimisticSelection({
      questionIndex: trivia.currentQuestionIndex,
      optionIndex,
    });
    onSubmitAnswer(trivia.currentQuestionIndex, optionIndex);
  };

  const toggleCategory = (catId: TriviaCategoryId) => {
    const current = trivia.config.categories;
    const exists = current.includes(catId);
    if (exists && current.length <= 1) {
      return;
    }
    const next = exists ? current.filter((c) => c !== catId) : [...current, catId];
    onUpdateConfig({ categories: next });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#090B10] text-slate-50 touch-safe select-none">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0C0F16]/95 backdrop-blur-md">
        <div className="mx-auto flex h-13 max-w-4xl items-center justify-between gap-3 px-3 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <PlayerAvatarBadge
              nickname={currentPlayer.nickname}
              colorHex={currentPlayer.colorHex}
              emblem={currentPlayer.emblem}
              size="sm"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-100">
                {currentPlayer.nickname}
              </p>
              <p className="font-mono text-[11px] text-amber-400 tabular-nums">
                Sala {roomCode} · {(myStanding?.score ?? 0).toLocaleString('es-AR')} pts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isConnected && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2 py-1 text-[11px] text-amber-200">
                <WifiOff className="h-3.5 w-3.5" />
              </span>
            )}

            {hasVibrationApi && (
              <button
                type="button"
                onClick={() => setHapticsEnabled((prev) => !prev)}
                aria-label={hapticsEnabled ? 'Silenciar vibración' : 'Activar vibración'}
                className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border cursor-pointer ${
                  hapticsEnabled
                    ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                    : 'border-white/15 bg-[#121620] text-slate-400'
                }`}
              >
                {hapticsEnabled ? <Vibrate className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            )}

            {currentPlayer.isHost && (
              <button
                type="button"
                onClick={onReturnToLobby}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-rose-400/40 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Lobby</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
        {actionError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
          >
            {actionError}
          </div>
        )}

        {/* ================= SETUP ================= */}
        {trivia.phase === 'SETUP' && (
          <div className="flex flex-1 flex-col justify-between gap-5">
            {currentPlayer.isHost ? (
              <div className="space-y-5 rounded-2xl border border-white/10 bg-[#121620] p-5">
                <div>
                  <p className="text-xs font-semibold text-amber-400">Anfitrión · Mente Maestra</p>
                  <h1 className="mt-1 font-display text-xl font-bold text-slate-50">
                    Configurá la Trivia desde tu celular
                  </h1>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-400">Preguntas</p>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {([8, 10, 15, 20] as const).map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onUpdateConfig({ questionCount: count })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold cursor-pointer ${
                          trivia.config.questionCount === count
                            ? 'border-amber-400 bg-amber-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300'
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-400">Tiempo por pregunta</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {([15, 20, 30] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateConfig({ timePerQuestionSec: sec })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold cursor-pointer ${
                          trivia.config.timePerQuestionSec === sec
                            ? 'border-amber-400 bg-amber-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-400">Complejidad</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(['mixta', 'media', 'dificil', 'experta'] as TriviaDifficultySetting[]).map(
                      (diff) => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => onUpdateConfig({ difficulty: diff })}
                          className={`min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer ${
                            trivia.config.difficulty === diff
                              ? 'border-amber-400 bg-amber-400 text-[#090B10]'
                              : 'border-white/10 bg-[#090B10] text-slate-300'
                          }`}
                        >
                          {diff === 'mixta' ? 'Mixta' : TRIVIA_DIFFICULTY_LABELS[diff]}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-400">
                    Categorías ({trivia.config.categories.length}/{TRIVIA_CATEGORIES.length})
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {TRIVIA_CATEGORIES.map((cat) => {
                      const active = trivia.config.categories.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-semibold cursor-pointer ${
                            active
                              ? 'border-white/30 bg-[#181E2B] text-slate-100'
                              : 'border-white/10 bg-[#090B10] text-slate-500'
                          }`}
                        >
                          <span className="truncate">{cat.label}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: cat.accentHex }} />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onStartMatch}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-display text-base font-bold text-[#090B10] cursor-pointer"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>Comenzar Trivia</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#121620] p-6 text-center">
                <h1 className="font-display text-2xl font-bold text-slate-50">Mente Maestra</h1>
                <p className="mt-2 text-sm text-slate-300">
                  El anfitrión está ajustando las categorías y el tiempo de la partida.
                </p>
                <p className="mt-4 font-mono text-xs text-amber-400 tabular-nums">
                  {trivia.config.questionCount} preguntas · {trivia.config.timePerQuestionSec}s por turno
                </p>
              </div>
            )}
          </div>
        )}

        {/* ================= INTRO & READING ================= */}
        {(trivia.phase === 'INTRO' || trivia.phase === 'QUESTION_READING') &&
          trivia.currentQuestion && (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#121620] p-6 text-center">
              <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                Pregunta {trivia.currentQuestion.index + 1} de {trivia.currentQuestion.total}
              </span>
              <p className="mt-2 text-sm font-semibold text-sky-300">
                {trivia.currentQuestion.categoryLabel} ·{' '}
                {TRIVIA_DIFFICULTY_LABELS[trivia.currentQuestion.difficulty]}
              </p>

              {trivia.phase === 'INTRO' ? (
                <h1 className="mt-5 font-display text-3xl font-bold text-slate-50">
                  Preparate...
                </h1>
              ) : (
                <>
                  <h1 className="mt-5 font-display text-xl font-bold leading-snug text-slate-50 sm:text-2xl [text-wrap:balance]">
                    {trivia.currentQuestion.prompt}
                  </h1>
                  <p className="mt-4 text-xs font-medium text-amber-300">
                    Las opciones aparecen en {remainingSec}s...
                  </p>
                </>
              )}
            </div>
          )}

        {/* ================= ANSWERING ================= */}
        {trivia.phase === 'ANSWERING' && trivia.currentQuestion && (
          <div className="flex flex-1 flex-col justify-between gap-3">
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#121620] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-bold text-amber-400 tabular-nums">
                  {trivia.currentQuestion.index + 1}/{trivia.currentQuestion.total} ·{' '}
                  {trivia.currentQuestion.categoryLabel}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-100 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  <span>{remainingSec}s</span>
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#090B10]">
                <div
                  className={`h-full transition-none ${
                    remainingSec <= 5 ? 'bg-rose-500' : 'bg-amber-400'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <p className="text-xs font-medium leading-snug text-slate-200 line-clamp-2">
                {trivia.currentQuestion.prompt}
              </p>
            </div>

            {isLockedInRound && (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-200">
                <Lock className="h-4 w-4" />
                <span>Respuesta registrada. Esperando el cierre de la ronda...</span>
              </div>
            )}

            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
              {TRIVIA_OPTION_TILES.map((tile) => {
                const optionText = trivia.currentQuestion!.options[tile.index];
                const isSelected = localAnsweredForRound === tile.index;
                const isDimmed = isLockedInRound && !isSelected;

                return (
                  <button
                    key={tile.letter}
                    type="button"
                    disabled={isLockedInRound}
                    onClick={() => handleSelectOption(tile.index)}
                    className={`flex min-h-[84px] items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-transform ${
                      isSelected
                        ? 'border-white ring-2 ring-amber-400'
                        : isDimmed
                          ? 'border-white/5 opacity-35 cursor-not-allowed'
                          : 'border-white/15 active:scale-[0.98] cursor-pointer'
                    }`}
                    style={{
                      backgroundColor: isDimmed ? '#121620' : tile.bgHex,
                      color: isDimmed ? '#94A3B8' : tile.textOnBg,
                    }}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-lg font-bold"
                        style={{ backgroundColor: 'rgba(9, 11, 16, 0.2)' }}
                      >
                        {tile.emblem}
                      </span>
                      <div className="min-w-0">
                        <span className="block font-mono text-[11px] font-bold opacity-80">
                          {tile.letter}
                        </span>
                        <span className="block font-display text-base font-bold leading-snug">
                          {optionText}
                        </span>
                      </div>
                    </div>

                    {isSelected && <CheckCircle2 className="h-6 w-6 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= REVEAL ================= */}
        {trivia.phase === 'REVEAL' && trivia.currentQuestion && (
          <div className="flex flex-1 flex-col justify-center gap-4">
            <div
              className={`rounded-2xl border p-6 text-center ${
                myRoundResult?.isCorrect
                  ? 'border-emerald-400/50 bg-emerald-500/15'
                  : 'border-rose-400/45 bg-rose-500/12'
              }`}
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#090B10]/40">
                {myRoundResult?.isCorrect ? (
                  <CheckCircle2 className="h-8 w-8 text-emerald-300" />
                ) : (
                  <XCircle className="h-8 w-8 text-rose-300" />
                )}
              </div>

              <h1 className="mt-3 font-display text-2xl font-bold text-slate-50">
                {myRoundResult?.isCorrect
                  ? '¡Respuesta correcta!'
                  : myRoundResult?.answered
                    ? 'Respuesta incorrecta'
                    : 'Tiempo agotado'}
              </h1>

              {myRoundResult?.isCorrect ? (
                <div className="mt-2 space-y-1">
                  <p className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                    +{myRoundResult.pointsEarned} pts
                  </p>
                  <p className="text-xs text-slate-200 tabular-nums">
                    Velocidad: +{myRoundResult.speedBonus}
                    {myRoundResult.streakBonus > 0
                      ? ` · Racha x${myRoundResult.streakAfter} (+${myRoundResult.streakBonus})`
                      : ''}
                    {myRoundResult.responseMs !== null
                      ? ` · ${(myRoundResult.responseMs / 1000).toFixed(2)}s`
                      : ''}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-200">
                  Correcta:{' '}
                  <span className="font-semibold text-white">
                    {trivia.currentQuestion.correctIndex !== null
                      ? trivia.currentQuestion.options[trivia.currentQuestion.correctIndex]
                      : ''}
                  </span>
                </p>
              )}

              {myStanding && (
                <p className="mt-4 font-mono text-xs text-amber-300 tabular-nums">
                  Puesto actual: {myStanding.rank}.º · {myStanding.score.toLocaleString('es-AR')} pts
                </p>
              )}
            </div>

            {trivia.currentQuestion.fact && (
              <div className="rounded-xl border border-white/10 bg-[#121620] p-4 text-xs leading-relaxed text-slate-300">
                <span className="font-semibold text-slate-100">Dato verificador: </span>
                {trivia.currentQuestion.fact}
              </div>
            )}

            {currentPlayer.isHost && (
              <button
                type="button"
                onClick={onNextPhase}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-[#090B10] cursor-pointer"
              >
                <span>Siguiente</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* ================= LEADERBOARD ================= */}
        {trivia.phase === 'LEADERBOARD' && (
          <div className="flex flex-1 flex-col justify-center gap-4">
            <div className="rounded-2xl border border-white/10 bg-[#121620] p-5 text-center">
              <p className="text-xs font-semibold text-amber-400">
                Tras pregunta {trivia.currentQuestionIndex + 1} de {trivia.totalQuestions}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-50">
                Vas en el {myStanding?.rank ?? 1}.º puesto
              </h1>
              <div className="mt-2 flex items-center justify-center gap-3 font-mono tabular-nums">
                <span className="text-2xl font-bold text-amber-400">
                  {(myStanding?.score ?? 0).toLocaleString('es-AR')} pts
                </span>
                <span
                  className={`text-xs font-bold ${
                    (myStanding?.lastRoundPoints ?? 0) > 0 ? 'text-emerald-300' : 'text-slate-400'
                  }`}
                >
                  +{(myStanding?.lastRoundPoints ?? 0).toLocaleString('es-AR')} ronda
                </span>
              </div>
              {myStanding && myStanding.streak >= 2 && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <Flame className="h-3.5 w-3.5" />
                  <span>Racha activa x{myStanding.streak}</span>
                </p>
              )}
            </div>

            <RoundLeaderboard
              compact
              title="Posiciones acumuladas"
              subtitle="Tabla completa"
              accent="amber"
              remainingSec={remainingSec}
              progressPct={progressPct}
              nextLabel="Siguiente pregunta"
              highlightPlayerId={currentPlayer.id}
              onNextPhase={currentPlayer.isHost ? onNextPhase : undefined}
              entries={trivia.standings.map((row) => ({
                playerId: row.playerId,
                nickname: row.nickname,
                colorHex: row.colorHex,
                emblem: row.emblem,
                connected: row.connected,
                rank: row.rank,
                rankDelta: row.rankDelta,
                roundPoints: row.lastRoundPoints,
                totalScore: row.score,
                metaText: row.streak >= 2 ? `Racha x${row.streak}` : null,
              }))}
            />
          </div>
        )}

        {/* ================= PODIUM ================= */}
        {trivia.phase === 'PODIUM' && (
          <div className="flex flex-1 flex-col justify-center gap-4">
            <div className="rounded-2xl border border-amber-400/40 bg-[#121620] p-6 text-center">
              <Trophy className="mx-auto h-10 w-10 text-amber-400" />
              <p className="mt-2 text-xs font-semibold text-amber-400">Resultado final</p>
              <h1 className="mt-1 font-display text-3xl font-bold text-slate-50">
                {myStanding?.rank ?? 1}.º puesto
              </h1>
              <p className="mt-2 font-mono text-3xl font-bold text-amber-400 tabular-nums">
                {(myStanding?.score ?? 0).toLocaleString('es-AR')} pts
              </p>

              <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-center">
                <div>
                  <p className="text-[11px] text-slate-400">Aciertos</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-slate-100 tabular-nums">
                    {myStanding?.correctCount ?? 0}/{trivia.totalQuestions}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Mejor racha</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-slate-100 tabular-nums">
                    {myStanding?.bestStreak ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Velocidad prom.</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-slate-100 tabular-nums">
                    {myStanding?.avgResponseMs !== null && myStanding?.avgResponseMs !== undefined
                      ? `${(myStanding.avgResponseMs / 1000).toFixed(2)}s`
                      : '—'}
                  </p>
                </div>
              </div>
            </div>

            {trivia.standings.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121620]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                  <p className="font-display text-sm font-bold text-slate-100">
                    Podio y tabla final
                  </p>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {trivia.standings.length} jug.
                  </span>
                </div>
                <div className="divide-y divide-white/10">
                  {trivia.standings.map((row) => {
                    const isSelf = row.playerId === currentPlayer.id;
                    const rankClass =
                      row.rank === 1
                        ? 'text-amber-400'
                        : row.rank === 2
                          ? 'text-slate-200'
                          : row.rank === 3
                            ? 'text-orange-300'
                            : 'text-slate-400';

                    return (
                      <div
                        key={row.playerId}
                        className={`flex items-center justify-between gap-3 px-4 py-2.5 text-xs ${
                          isSelf ? 'bg-amber-400/10' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-6 font-mono font-bold tabular-nums ${rankClass}`}>
                            #{row.rank}
                          </span>
                          <PlayerAvatarBadge
                            nickname={row.nickname}
                            colorHex={row.colorHex}
                            emblem={row.emblem}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-100">
                              {row.nickname}
                              {isSelf ? ' (Vos)' : ''}
                            </p>
                            <p className="text-[11px] text-slate-400 tabular-nums">
                              {row.correctCount}/{trivia.totalQuestions} aciertos
                              {row.rank <= 3 ? ' · Podio' : ''}
                            </p>
                          </div>
                        </div>
                        <span className={`font-mono font-bold tabular-nums shrink-0 ${rankClass}`}>
                          {row.score.toLocaleString('es-AR')} pts
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {currentPlayer.isHost && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onPlayAgain(true)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-[#090B10] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Jugar otra ronda (sin repetir)</span>
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onPlayAgain(false)}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-3 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    <Sliders className="h-4 w-4" />
                    <span>Configurar</span>
                  </button>
                  <button
                    type="button"
                    onClick={onReturnToLobby}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-3 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Lobby</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
