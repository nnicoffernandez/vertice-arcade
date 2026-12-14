import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  Check,
  Clock,
  Flame,
  LogOut,
  Play,
  RotateCcw,
  Sliders,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PlayerAvatarBadge } from '../components/PlayerAvatarBadge.tsx';
import { soundFx } from '../services/soundFx.ts';
import {
  TRIVIA_CATEGORIES,
  TRIVIA_DIFFICULTY_LABELS,
  TRIVIA_OPTION_TILES,
  type TriviaCategoryId,
  type TriviaConfig,
  type TriviaDifficultySetting,
  type TriviaPublicState,
} from '../shared/triviaTypes.ts';
import type { RoomState } from '../shared/types.ts';

interface TriviaTvViewProps {
  room: RoomState;
  trivia: TriviaPublicState;
  actionError: string | null;
  onUpdateConfig: (partial: Partial<TriviaConfig>) => void;
  onStartMatch: () => void;
  onNextPhase: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
}

export function TriviaTvView({
  room,
  trivia,
  actionError,
  onUpdateConfig,
  onStartMatch,
  onNextPhase,
  onPlayAgain,
  onReturnToLobby,
}: TriviaTvViewProps) {
  const [muted, setMuted] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const clockOffsetRef = useRef(0);
  const lastPhaseSoundRef = useRef<string>('');
  const lastTickSecondRef = useRef<number | null>(null);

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
    }, 80);
    return () => clearInterval(interval);
  }, [trivia.phaseEndsAt, trivia.phase]);

  useEffect(() => {
    soundFx.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const key = `${trivia.matchId}:${trivia.currentQuestionIndex}:${trivia.phase}`;
    if (lastPhaseSoundRef.current === key) {
      return;
    }
    lastPhaseSoundRef.current = key;
    lastTickSecondRef.current = null;

    if (trivia.phase === 'INTRO') {
      soundFx.playIntro();
    } else if (trivia.phase === 'ANSWERING') {
      soundFx.playOptionsOpen();
    } else if (trivia.phase === 'REVEAL') {
      const anyCorrect = trivia.roundResults.some((r) => r.isCorrect);
      soundFx.playReveal(anyCorrect);
    } else if (trivia.phase === 'PODIUM') {
      soundFx.playPodium();
    }
  }, [trivia.matchId, trivia.currentQuestionIndex, trivia.phase, trivia.roundResults]);

  const totalPhaseMs =
    trivia.phaseEndsAt && trivia.phaseEndsAt > trivia.phaseStartedAt
      ? trivia.phaseEndsAt - trivia.phaseStartedAt
      : 1;
  const remainingMs = trivia.phaseEndsAt ? Math.max(0, trivia.phaseEndsAt - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalPhaseMs) * 100));

  useEffect(() => {
    if (trivia.phase !== 'ANSWERING') {
      return;
    }
    if (remainingSec > 0 && remainingSec <= 5 && lastTickSecondRef.current !== remainingSec) {
      lastTickSecondRef.current = remainingSec;
      soundFx.playCountdownTick(remainingSec <= 3);
    }
  }, [trivia.phase, remainingSec]);

  const toggleCategory = (catId: TriviaCategoryId) => {
    const current = trivia.config.categories;
    const exists = current.includes(catId);
    if (exists && current.length <= 1) {
      return;
    }
    const next = exists ? current.filter((c) => c !== catId) : [...current, catId];
    onUpdateConfig({ categories: next });
  };

  const selectAllCategories = () => {
    onUpdateConfig({ categories: TRIVIA_CATEGORIES.map((c) => c.id) });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#090B10] text-slate-50">
      <header className="border-b border-white/10 bg-[#0C0F16]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
              Vértice Arcade
            </span>
            <span aria-hidden="true" className="text-slate-600">
              /
            </span>
            <span className="truncate text-sm font-medium text-sky-300">
              Mente Maestra · Sala <span className="font-mono font-bold text-amber-400">{room.code}</span>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline font-mono text-xs text-slate-400 tabular-nums">
              {room.players.filter((p) => p.connected).length} jugadores activos
            </span>

            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/30 cursor-pointer whitespace-nowrap"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
              <span className="hidden md:inline">{muted ? 'Silenciado' : 'Sonido'}</span>
            </button>

            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-rose-400/40 hover:text-rose-200 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-4 w-4" />
              <span>Volver al lobby</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-6 py-6 lg:py-8">
        {actionError && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {actionError}
          </div>
        )}

        {/* ================= FASE SETUP ================= */}
        {trivia.phase === 'SETUP' && (
          <div className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <section className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#121620] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-sky-400">Configuración de partida</p>
                  <h1 className="mt-1 font-display text-3xl font-bold text-slate-50">
                    Mente Maestra · Trivia Competitiva
                  </h1>
                </div>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {trivia.unseenBankRemaining} inéditas / {trivia.totalBankMatching} disponibles
                </span>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-semibold text-slate-300">Cantidad de preguntas</p>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {([8, 10, 15, 20] as const).map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onUpdateConfig({ questionCount: count })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                          trivia.config.questionCount === count
                            ? 'border-amber-400 bg-amber-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300">Tiempo por pregunta</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {([15, 20, 30] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateConfig({ timePerQuestionSec: sec })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                          trivia.config.timePerQuestionSec === sec
                            ? 'border-amber-400 bg-amber-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300">Nivel de complejidad</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(['mixta', 'media', 'dificil', 'experta'] as TriviaDifficultySetting[]).map(
                      (diff) => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => onUpdateConfig({ difficulty: diff })}
                          className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                            trivia.config.difficulty === diff
                              ? 'border-amber-400 bg-amber-400 text-[#090B10]'
                              : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {diff === 'mixta' ? 'Mixta' : TRIVIA_DIFFICULTY_LABELS[diff]}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-slate-300">
                    Categorías incluidas ({trivia.config.categories.length} de {TRIVIA_CATEGORIES.length})
                  </p>
                  <button
                    type="button"
                    onClick={selectAllCategories}
                    className="text-xs font-semibold text-amber-400 hover:underline cursor-pointer"
                  >
                    Seleccionar todas
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {TRIVIA_CATEGORIES.map((cat) => {
                    const active = trivia.config.categories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'border-white/35 bg-[#181E2B] text-slate-50'
                            : 'border-white/10 bg-[#090B10] text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <span className="truncate">{cat.label}</span>
                        {active && (
                          <Check className="h-4 w-4 shrink-0" style={{ color: cat.accentHex }} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
                <p className="text-xs leading-relaxed text-slate-400">
                  Puntuación estilo Kahoot: hasta 1.000 pts según rapidez en milisegundos + bono por racha consecutiva.
                </p>
                <button
                  type="button"
                  disabled={room.players.length === 0}
                  onClick={onStartMatch}
                  className="inline-flex min-h-[52px] items-center gap-2.5 rounded-xl bg-amber-400 px-7 py-3 font-display text-base font-bold text-[#090B10] hover:bg-amber-300 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>Comenzar Trivia</span>
                </button>
              </div>
            </section>

            <aside className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#121620] p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-amber-400" />
                  <h2 className="font-display text-lg font-bold text-slate-50">
                    Participantes listos
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {room.players.length} / {room.maxPlayers}
                </span>
              </div>

              {room.players.length === 0 ? (
                <p className="mt-4 text-xs leading-relaxed text-slate-400">
                  Esperando que al menos 1 jugador siga conectado para empezar. También podés volver al lobby para mostrar el código QR.
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {room.players.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#181E2B] px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatarBadge
                          nickname={p.nickname}
                          colorHex={p.colorHex}
                          emblem={p.emblem}
                          size="sm"
                        />
                        <span className="truncate text-sm font-semibold text-slate-100">
                          {p.nickname}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {p.connected ? (p.isHost ? 'Anfitrión' : 'Listo') : 'Reconectando'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          </div>
        )}

        {/* ================= FASE INTRO ================= */}
        {trivia.phase === 'INTRO' && trivia.currentQuestion && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="font-mono text-sm font-semibold text-amber-400 tabular-nums">
              Pregunta {trivia.currentQuestion.index + 1} de {trivia.currentQuestion.total}
            </p>
            <h1 className="mt-3 font-display text-5xl font-bold tracking-tight text-slate-50 sm:text-6xl">
              {trivia.currentQuestion.categoryLabel}
            </h1>
            <p className="mt-4 text-base text-slate-300">
              Dificultad {TRIVIA_DIFFICULTY_LABELS[trivia.currentQuestion.difficulty]} · Preparate para leer la pregunta
            </p>
          </div>
        )}

        {/* ================= FASE READING / ANSWERING / REVEAL ================= */}
        {(trivia.phase === 'QUESTION_READING' ||
          trivia.phase === 'ANSWERING' ||
          trivia.phase === 'REVEAL') &&
          trivia.currentQuestion && (
            <div className="flex flex-1 flex-col justify-between gap-6">
              {/* Barra superior de ronda, progreso y tiempo */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <span className="font-mono font-bold text-amber-400 tabular-nums">
                      Pregunta {trivia.currentQuestion.index + 1} / {trivia.currentQuestion.total}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="font-semibold text-slate-100">
                      {trivia.currentQuestion.categoryLabel}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="text-slate-400">
                      {TRIVIA_DIFFICULTY_LABELS[trivia.currentQuestion.difficulty]}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    {trivia.phase === 'ANSWERING' && (
                      <>
                        <span className="font-mono text-sm text-slate-300 tabular-nums">
                          {trivia.answeredPlayerIds.length} /{' '}
                          {room.players.filter((p) => p.connected).length} respondieron
                        </span>
                        <div className="inline-flex min-w-[76px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 font-mono text-xl font-bold text-amber-300 tabular-nums">
                          <Clock className="h-4 w-4" />
                          <span>{remainingSec}</span>
                        </div>
                      </>
                    )}

                    {(trivia.phase === 'ANSWERING' || trivia.phase === 'REVEAL') && (
                      <button
                        type="button"
                        onClick={onNextPhase}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/50 cursor-pointer whitespace-nowrap"
                      >
                        <span>
                          {trivia.phase === 'ANSWERING' ? 'Cerrar pregunta' : 'Siguiente'}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {trivia.phaseEndsAt && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#181E2B]">
                    <div
                      className={`h-full transition-none ${
                        trivia.phase === 'ANSWERING' && remainingSec <= 5
                          ? 'bg-rose-500'
                          : 'bg-amber-400'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Pregunta central */}
              <div className="rounded-2xl border border-white/12 bg-[#121620] px-6 py-8 text-center sm:px-10 sm:py-10">
                <h1 className="mx-auto max-w-4xl font-display text-2xl font-bold leading-snug text-slate-50 sm:text-4xl [text-wrap:balance]">
                  {trivia.currentQuestion.prompt}
                </h1>

                {trivia.phase === 'QUESTION_READING' && (
                  <p className="mt-5 text-sm font-medium text-amber-300">
                    Leé la pregunta... Las opciones se habilitan en {remainingSec}s
                  </p>
                )}

                {trivia.phase === 'REVEAL' && trivia.currentQuestion.fact && (
                  <div className="mx-auto mt-6 max-w-3xl rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-5 py-3.5 text-sm text-emerald-200">
                    <span className="font-semibold text-emerald-300">Dato verificador: </span>
                    {trivia.currentQuestion.fact}
                  </div>
                )}
              </div>

              {/* Opciones estilo Kahoot */}
              {trivia.phase !== 'QUESTION_READING' && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {TRIVIA_OPTION_TILES.map((tile) => {
                    const optionText = trivia.currentQuestion!.options[tile.index];
                    const isReveal = trivia.phase === 'REVEAL';
                    const isCorrect =
                      isReveal && trivia.currentQuestion!.correctIndex === tile.index;
                    const count = trivia.optionCounts ? trivia.optionCounts[tile.index] : 0;
                    const totalVotes = trivia.optionCounts
                      ? trivia.optionCounts.reduce((acc, n) => acc + n, 0)
                      : 0;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;

                    return (
                      <div
                        key={tile.letter}
                        className={`relative overflow-hidden rounded-2xl border p-5 transition-opacity ${
                          isReveal
                            ? isCorrect
                              ? 'border-white ring-2 ring-emerald-400 opacity-100'
                              : 'border-white/10 opacity-40'
                            : 'border-white/15'
                        }`}
                        style={{
                          backgroundColor: isReveal && !isCorrect ? '#121620' : tile.bgHex,
                          color: isReveal && !isCorrect ? '#E2E8F0' : tile.textOnBg,
                        }}
                      >
                        <div className="relative z-10 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-4 min-w-0">
                            <span
                              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-xl font-bold"
                              style={{
                                backgroundColor:
                                  isReveal && !isCorrect
                                    ? 'rgba(255,255,255,0.08)'
                                    : 'rgba(9,11,16,0.18)',
                              }}
                            >
                              {tile.emblem}
                            </span>
                            <div className="min-w-0">
                              <span className="block font-mono text-xs font-bold opacity-80">
                                {tile.letter}
                              </span>
                              <span className="block font-display text-lg font-bold leading-snug sm:text-xl">
                                {optionText}
                              </span>
                            </div>
                          </div>

                          {isReveal && (
                            <div className="flex items-center gap-2 shrink-0 text-right">
                              <span className="font-mono text-lg font-bold tabular-nums">
                                {count} ({pct}%)
                              </span>
                              {isCorrect && <Check className="h-6 w-6 shrink-0" />}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Indicador en vivo de quiénes ya respondieron */}
              {trivia.phase === 'ANSWERING' && room.players.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {room.players.map((p) => {
                    const answered = trivia.answeredPlayerIds.includes(p.id);
                    return (
                      <div
                        key={p.id}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                          answered
                            ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                            : 'border-white/10 bg-[#121620] text-slate-400'
                        }`}
                      >
                        <span
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold"
                          style={{ backgroundColor: p.colorHex, color: '#090B10' }}
                        >
                          {p.emblem}
                        </span>
                        <span>{p.nickname}</span>
                        {answered && <Check className="h-3.5 w-3.5 text-emerald-300" />}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        {/* ================= FASE LEADERBOARD ================= */}
        {trivia.phase === 'LEADERBOARD' && (
          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
                  Tras pregunta {trivia.currentQuestionIndex + 1} de {trivia.totalQuestions}
                </p>
                <h1 className="mt-1 font-display text-3xl font-bold text-slate-50">
                  Tabla de posiciones
                </h1>
              </div>

              <button
                type="button"
                onClick={onNextPhase}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-[#090B10] hover:bg-amber-300 cursor-pointer whitespace-nowrap"
              >
                <span>Siguiente pregunta</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 space-y-3">
              {trivia.standings.map((row) => (
                <div
                  key={row.playerId}
                  className={`flex items-center justify-between gap-4 rounded-2xl border px-5 py-4 ${
                    row.rank === 1
                      ? 'border-amber-400/50 bg-[#181E2B]'
                      : 'border-white/10 bg-[#121620]'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="w-8 font-mono text-xl font-bold text-amber-400 tabular-nums">
                      #{row.rank}
                    </span>
                    <PlayerAvatarBadge
                      nickname={row.nickname}
                      colorHex={row.colorHex}
                      emblem={row.emblem}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-display text-lg font-bold text-slate-50">
                        {row.nickname}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        {row.streak >= 2 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                            <Flame className="h-3.5 w-3.5" />
                            <span>Racha x{row.streak}</span>
                          </span>
                        )}
                        {row.rankDelta > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-emerald-300">
                            <ArrowUp className="h-3.5 w-3.5" />
                            <span>+{row.rankDelta}</span>
                          </span>
                        )}
                        {row.rankDelta < 0 && (
                          <span className="inline-flex items-center gap-0.5 text-rose-300">
                            <ArrowDown className="h-3.5 w-3.5" />
                            <span>{row.rankDelta}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-2xl font-bold text-slate-50 tabular-nums">
                      {row.score.toLocaleString('es-AR')}
                    </p>
                    {row.lastRoundPoints > 0 && (
                      <p className="font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                        +{row.lastRoundPoints} esta ronda
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= FASE PODIUM ================= */}
        {trivia.phase === 'PODIUM' && (
          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center space-y-6">
            <div className="text-center">
              <p className="text-xs font-semibold text-amber-400">Partida finalizada</p>
              <h1 className="mt-1 font-display text-4xl font-bold text-slate-50 sm:text-5xl">
                Podio y tabla final
              </h1>
            </div>

            {trivia.standings.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-end">
                {[1, 0, 2].map((standingIdx) => {
                  const player = trivia.standings[standingIdx];
                  if (!player) {
                    return <div key={`empty-pod-${standingIdx}`} className="hidden md:block" />;
                  }
                  const isFirst = player.rank === 1;
                  const isSecond = player.rank === 2;
                  const rankAccentClass = isFirst
                    ? 'text-amber-400'
                    : isSecond
                      ? 'text-slate-200'
                      : 'text-orange-300';
                  const cardBorderClass = isFirst
                    ? 'border-amber-400 bg-[#181E2B] md:min-h-[250px]'
                    : isSecond
                      ? 'border-slate-300/35 bg-[#121620] md:min-h-[215px]'
                      : 'border-orange-400/35 bg-[#121620] md:min-h-[195px]';

                  return (
                    <div
                      key={player.playerId}
                      className={`flex flex-col items-center justify-center rounded-2xl border p-6 text-center ${cardBorderClass}`}
                    >
                      <div
                        className={`mb-3 inline-flex items-center gap-1.5 font-mono text-sm font-bold ${rankAccentClass}`}
                      >
                        {isFirst ? <Trophy className="h-5 w-5" /> : <Award className="h-5 w-5" />}
                        <span>{player.rank}.º Puesto</span>
                      </div>
                      <PlayerAvatarBadge
                        nickname={player.nickname}
                        colorHex={player.colorHex}
                        emblem={player.emblem}
                        size="lg"
                      />
                      <h2 className="mt-3 font-display text-xl font-bold text-slate-50">
                        {player.nickname}
                      </h2>
                      <p
                        className={`mt-1 font-mono text-2xl font-bold tabular-nums ${rankAccentClass}`}
                      >
                        {player.score.toLocaleString('es-AR')} pts
                      </p>
                      <p className="mt-2 text-xs text-slate-400 tabular-nums">
                        {player.correctCount}/{trivia.totalQuestions} aciertos · Racha máx.{' '}
                        {player.bestStreak}
                        {player.avgResponseMs !== null
                          ? ` · ${(player.avgResponseMs / 1000).toFixed(2)}s prom.`
                          : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {trivia.standings.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121620]">
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
                  <h2 className="font-display text-base font-bold text-slate-100">
                    Clasificación general
                  </h2>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {trivia.standings.length}{' '}
                    {trivia.standings.length === 1 ? 'jugador' : 'jugadores'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#0E121B] text-xs font-semibold text-slate-400">
                        <th className="px-5 py-3 w-20">Puesto</th>
                        <th className="px-4 py-3">Jugador</th>
                        <th className="px-4 py-3 text-right">Aciertos</th>
                        <th className="hidden sm:table-cell px-4 py-3 text-right">Mejor racha</th>
                        <th className="hidden md:table-cell px-4 py-3 text-right">Vel. prom.</th>
                        <th className="px-5 py-3 text-right">Puntaje</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {trivia.standings.map((row) => {
                        const isPodium = row.rank <= 3;
                        const rankColor =
                          row.rank === 1
                            ? 'text-amber-400'
                            : row.rank === 2
                              ? 'text-slate-200'
                              : row.rank === 3
                                ? 'text-orange-300'
                                : 'text-slate-400';

                        return (
                          <tr
                            key={row.playerId}
                            className={row.rank === 1 ? 'bg-amber-400/[0.06]' : undefined}
                          >
                            <td className={`px-5 py-3.5 font-mono font-bold tabular-nums ${rankColor}`}>
                              #{row.rank}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-3 min-w-0">
                                <PlayerAvatarBadge
                                  nickname={row.nickname}
                                  colorHex={row.colorHex}
                                  emblem={row.emblem}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-100">
                                    {row.nickname}
                                  </p>
                                  <p className="text-[11px] text-slate-400">
                                    {isPodium ? 'Podio' : 'Participante'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-slate-200 tabular-nums">
                              {row.correctCount}/{trivia.totalQuestions}
                            </td>
                            <td className="hidden sm:table-cell px-4 py-3.5 text-right font-mono text-slate-300 tabular-nums">
                              {row.bestStreak}
                            </td>
                            <td className="hidden md:table-cell px-4 py-3.5 text-right font-mono text-slate-300 tabular-nums">
                              {row.avgResponseMs !== null
                                ? `${(row.avgResponseMs / 1000).toFixed(2)}s`
                                : '—'}
                            </td>
                            <td
                              className={`px-5 py-3.5 text-right font-mono font-bold tabular-nums ${
                                row.rank === 1 ? 'text-amber-400' : 'text-slate-100'
                              }`}
                            >
                              {row.score.toLocaleString('es-AR')} pts
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onPlayAgain(true)}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-bold text-[#090B10] hover:bg-amber-300 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Jugar otra ronda (sin repetir)</span>
              </button>

              <button
                type="button"
                onClick={() => onPlayAgain(false)}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-5 py-3 text-sm font-semibold text-slate-200 hover:border-white/30 cursor-pointer"
              >
                <Sliders className="h-4 w-4" />
                <span>Cambiar categorías o tiempo</span>
              </button>

              <button
                type="button"
                onClick={onReturnToLobby}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-5 py-3 text-sm font-semibold text-slate-300 hover:border-rose-400/40 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Volver al lobby</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
