import {
  ArrowRight,
  Award,
  Check,
  Clock,
  LogOut,
  Paintbrush,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { PlayerAvatarBadge } from '../components/PlayerAvatarBadge.tsx';
import { RoundLeaderboard } from '../components/RoundLeaderboard.tsx';
import { DrawCanvas, type DrawCanvasClientEvent } from '../components/draw/DrawCanvas.tsx';
import { soundFx } from '../services/soundFx.ts';
import {
  DRAW_CATEGORIES,
  DRAW_DIFFICULTY_LABELS,
  DRAW_ROUND_OPTIONS,
  DRAW_TIMER_OPTIONS,
} from '../shared/draw/catalog.ts';
import type {
  DrawCanvasSyncPayload,
  DrawCategoryId,
  DrawConfig,
  DrawDifficultySetting,
  DrawPublicState,
} from '../shared/draw/types.ts';
import type { RoomState } from '../shared/types.ts';

interface DrawTvViewProps {
  room: RoomState;
  draw: DrawPublicState;
  latestSyncRef: MutableRefObject<DrawCanvasSyncPayload | null>;
  canvasListenersRef: MutableRefObject<Set<(evt: DrawCanvasClientEvent) => void>>;
  actionError: string | null;
  onUpdateConfig: (partial: Partial<DrawConfig>) => void;
  onStartMatch: () => void;
  onNextPhase: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
}

export function DrawTvView({
  room,
  draw,
  latestSyncRef,
  canvasListenersRef,
  actionError,
  onUpdateConfig,
  onStartMatch,
  onNextPhase,
  onPlayAgain,
  onReturnToLobby,
}: DrawTvViewProps) {
  const [muted, setMuted] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const clockOffsetRef = useRef(0);
  const lastPhaseSoundRef = useRef<string>('');
  const lastTickSecondRef = useRef<number | null>(null);
  const prevGuessedCountRef = useRef(0);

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
    soundFx.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const key = `${draw.matchId}:${draw.currentRoundIndex}:${draw.phase}`;
    if (lastPhaseSoundRef.current === key) {
      return;
    }
    lastPhaseSoundRef.current = key;
    lastTickSecondRef.current = null;
    prevGuessedCountRef.current = 0;

    if (draw.phase === 'WORD_CHOICE') {
      soundFx.playIntro();
    } else if (draw.phase === 'DRAWING') {
      soundFx.playOptionsOpen();
    } else if (draw.phase === 'REVEAL') {
      const anyGuessed = (draw.lastRoundSummary?.guessers.length ?? 0) > 0;
      soundFx.playReveal(anyGuessed);
    } else if (draw.phase === 'PODIUM') {
      soundFx.playPodium();
    }
  }, [draw.currentRoundIndex, draw.lastRoundSummary, draw.matchId, draw.phase]);

  // Sonido cuando un jugador adivina en vivo
  useEffect(() => {
    if (draw.phase !== 'DRAWING') {
      prevGuessedCountRef.current = 0;
      return;
    }
    if (draw.guessedOrder.length > prevGuessedCountRef.current) {
      soundFx.playOptionsOpen();
    }
    prevGuessedCountRef.current = draw.guessedOrder.length;
  }, [draw.guessedOrder.length, draw.phase]);

  const totalPhaseMs =
    draw.phaseEndsAt && draw.phaseEndsAt > draw.phaseStartedAt
      ? draw.phaseEndsAt - draw.phaseStartedAt
      : 1;
  const remainingMs = draw.phaseEndsAt ? Math.max(0, draw.phaseEndsAt - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalPhaseMs) * 100));

  useEffect(() => {
    if (draw.phase !== 'DRAWING' || !draw.phaseEndsAt) {
      return;
    }
    if (remainingSec <= 5 && remainingSec >= 1 && lastTickSecondRef.current !== remainingSec) {
      lastTickSecondRef.current = remainingSec;
      soundFx.playCountdownTick(remainingSec <= 3);
    }
  }, [draw.phase, draw.phaseEndsAt, remainingSec]);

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

  const selectAllCategories = () => {
    onUpdateConfig({ categories: DRAW_CATEGORIES.map((c) => c.id) });
  };

  const connectedPlayersCount = room.players.filter((p) => p.connected).length;
  const nonDrawerPlayers = draw.standings.filter((s) => s.playerId !== draw.drawerPlayerId);
  const remainingGuessers = nonDrawerPlayers.filter(
    (s) => !draw.guessedPlayerIds.includes(s.playerId),
  );

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-50 flex flex-col">
      <header className="border-b border-white/10 bg-[#0C0F16]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <Paintbrush className="h-5 w-5 text-violet-400 shrink-0" />
            <span className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap">
              Vértice Draw
            </span>
            <span aria-hidden="true" className="text-slate-600">
              /
            </span>
            <span className="font-mono text-sm font-bold tracking-wider text-amber-400 tabular-nums">
              {room.code}
            </span>
            {draw.phase !== 'SETUP' && (
              <>
                <span aria-hidden="true" className="hidden sm:inline text-slate-600">
                  ·
                </span>
                <span className="hidden sm:inline font-mono text-xs text-slate-300 tabular-nums">
                  Turno {draw.currentRoundIndex + 1} / {draw.totalRounds}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/10 bg-[#121620] text-slate-300 hover:border-white/25 cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-[#121620] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/40 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-4 w-4" />
              <span>Volver al lobby</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex-1 w-full max-w-7xl px-6 py-6">
        {actionError && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {actionError}
          </div>
        )}

        {draw.phase === 'SETUP' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-6 rounded-2xl border border-white/10 bg-[#121620] p-6 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sliders className="h-5 w-5 text-violet-400" />
                  <h1 className="font-display text-2xl font-bold text-slate-50">
                    Configuración de partida
                  </h1>
                </div>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {draw.poolAvailableCount} palabras disponibles
                </span>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Turnos totales
                  </p>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {DRAW_ROUND_OPTIONS.map((count) => {
                      const active = draw.config.roundCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => onUpdateConfig({ roundCount: count })}
                          className={`min-h-[42px] rounded-xl border font-mono text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                              : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {count}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Tiempo por dibujo
                  </p>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {DRAW_TIMER_OPTIONS.map((sec) => {
                      const active = draw.config.timePerRoundSec === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => onUpdateConfig({ timePerRoundSec: sec })}
                          className={`min-h-[42px] rounded-xl border font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                              : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {sec}s
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Dificultad
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {(['mixta', 'easy', 'medium', 'hard'] as const).map((diff: DrawDifficultySetting) => {
                      const active = draw.config.difficulty === diff;
                      return (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => onUpdateConfig({ difficulty: diff })}
                          className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                              : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {DRAW_DIFFICULTY_LABELS[diff]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Categorías ({draw.config.categories.length} / {DRAW_CATEGORIES.length})
                  </p>
                  <button
                    type="button"
                    onClick={selectAllCategories}
                    className="text-xs font-semibold text-violet-300 hover:text-violet-200 cursor-pointer"
                  >
                    Seleccionar todas
                  </button>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {DRAW_CATEGORIES.map((cat) => {
                    const active = draw.config.categories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'border-violet-400/60 bg-violet-500/15 text-slate-50'
                            : 'border-white/10 bg-[#090B10] text-slate-400 hover:border-white/25'
                        }`}
                      >
                        <span className="truncate">{cat.label}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-violet-300" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
                <label className="flex items-center gap-3 text-sm text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draw.config.avoidRepeats}
                    onChange={(e) => onUpdateConfig({ avoidRepeats: e.target.checked })}
                    className="h-4 w-4 rounded accent-violet-400"
                  />
                  <span>Evitar palabras repetidas entre partidas de esta sala</span>
                </label>

                <button
                  type="button"
                  disabled={connectedPlayersCount < draw.minPlayersRequired}
                  onClick={onStartMatch}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-violet-500 px-6 py-3 text-sm font-bold text-white hover:bg-violet-400 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4" />
                  <span>
                    {connectedPlayersCount < draw.minPlayersRequired
                      ? `Mínimo ${draw.minPlayersRequired} jugadores (${connectedPlayersCount}/${draw.minPlayersRequired})`
                      : 'Iniciar Vértice Draw'}
                  </span>
                </button>
              </div>
            </section>

            <aside className="space-y-4 rounded-2xl border border-white/10 bg-[#121620] p-6 lg:col-span-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-violet-400" />
                  <h2 className="font-display text-lg font-bold text-slate-50">
                    Jugadores ({room.players.length}/8)
                  </h2>
                </div>
              </div>

              <div className="space-y-2.5">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                      p.connected
                        ? 'border-white/10 bg-[#181E2B]'
                        : 'border-amber-400/30 bg-[#141821] opacity-65'
                    }`}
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
                    <span className="text-[11px] font-medium text-slate-400 shrink-0">
                      {p.connected ? (p.isHost ? 'Anfitrión' : 'Listo') : 'Reconectando'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-white/10 bg-[#090B10] p-4 text-xs leading-relaxed text-slate-300 space-y-1.5">
                <p className="font-semibold text-slate-100">Reglas y puntuación</p>
                <p>1.º en adivinar: 1.000 pts · 2.º: 800 · 3.º: 650 · 4.º: 500 · 5.º+: 350/200/100.</p>
                <p>El dibujante suma +200 pts por cada acierto (+150 bonus si adivinan todos).</p>
              </div>
            </aside>
          </div>
        )}

        {draw.phase === 'WORD_CHOICE' && (
          <div className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-[#121620] p-8 text-center">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-violet-300 tabular-nums">
              Turno {draw.currentRoundIndex + 1} de {draw.totalRounds}
            </p>
            <div className="mt-6 flex flex-col items-center gap-4">
              <PlayerAvatarBadge
                nickname={draw.drawerNickname ?? 'Dibujante'}
                colorHex={draw.drawerColorHex ?? '#A78BFA'}
                emblem={draw.drawerEmblem ?? '★'}
                size="lg"
              />
              <h1 className="font-display text-3xl font-bold text-slate-50 sm:text-4xl">
                {draw.drawerNickname} está eligiendo palabra...
              </h1>
              <p className="text-sm text-slate-400">
                Prepará la vista: la palabra secreta aparece solo en su celular.
              </p>
            </div>

            <div className="mt-8 space-y-2">
              <div className="flex items-center justify-center gap-2 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                <Clock className="h-5 w-5" />
                <span>{remainingSec}s</span>
              </div>
              <div className="mx-auto h-2.5 max-w-md overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-violet-400 transition-all duration-100"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={onNextPhase}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#090B10] px-4 py-2 text-xs font-semibold text-slate-300 hover:border-white/30 cursor-pointer"
              >
                <span>Elegir automáticamente ahora</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {draw.phase === 'DRAWING' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-3 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#121620] px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatarBadge
                    nickname={draw.drawerNickname ?? 'D'}
                    colorHex={draw.drawerColorHex ?? '#A78BFA'}
                    emblem={draw.drawerEmblem ?? '★'}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">
                      Dibujando ahora
                    </p>
                    <p className="truncate font-display text-base font-bold text-slate-50">
                      {draw.drawerNickname}
                      {!draw.drawerConnected ? ' (Reconectando...)' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">
                      Adivinaron
                    </p>
                    <p className="font-mono text-base font-bold text-emerald-300 tabular-nums">
                      {draw.guessedOrder.length} / {draw.totalEligibleGuessers}
                    </p>
                  </div>
                  <div
                    className={`flex min-w-[78px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xl font-bold tabular-nums ${
                      remainingSec <= 10
                        ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                        : 'border-violet-400/40 bg-violet-500/15 text-violet-100'
                    }`}
                  >
                    <Clock className="h-4 w-4 shrink-0" />
                    <span>{remainingSec}s</span>
                  </div>
                </div>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full transition-all duration-100 ${
                    remainingSec <= 10 ? 'bg-rose-400' : 'bg-violet-400'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <DrawCanvas
                mode="viewer"
                matchId={draw.matchId}
                roundIndex={draw.currentRoundIndex}
                latestSyncRef={latestSyncRef}
                canvasListenersRef={canvasListenersRef}
              />
            </section>

            <aside className="flex flex-col gap-4 lg:col-span-4">
              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-emerald-300">
                    Ya adivinaron
                  </h2>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {draw.guessedOrder.length}
                  </span>
                </div>

                {draw.guessedOrder.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-400">
                    Todavía nadie acertó. Escriban sus respuestas desde el celular.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {draw.guessedOrder.map((g) => (
                      <li
                        key={g.playerId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                            #{g.order}
                          </span>
                          <PlayerAvatarBadge
                            nickname={g.nickname}
                            colorHex={g.colorHex}
                            emblem={g.emblem}
                            size="sm"
                          />
                          <span className="truncate text-sm font-semibold text-slate-100">
                            {g.nickname}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums shrink-0">
                          +{g.pointsEarned}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-200">
                    Intentando adivinar
                  </h2>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {remainingGuessers.length}
                  </span>
                </div>

                {remainingGuessers.length === 0 ? (
                  <p className="mt-3 text-xs text-emerald-300">
                    Todos los jugadores adivinaron la palabra.
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                    {remainingGuessers.map((p) => (
                      <div
                        key={p.playerId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#090B10] px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerAvatarBadge
                            nickname={p.nickname}
                            colorHex={p.colorHex}
                            emblem={p.emblem}
                            size="sm"
                          />
                          <span className="truncate text-xs font-semibold text-slate-200">
                            {p.nickname}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {p.score} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onNextPhase}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50 cursor-pointer"
              >
                <span>Cerrar turno y revelar palabra</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </aside>
          </div>
        )}

        {draw.phase === 'REVEAL' && draw.lastRoundSummary && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-4 lg:col-span-7">
              <div className="rounded-2xl border border-violet-400/40 bg-[#121620] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                      {draw.lastRoundSummary.categoryLabel} ·{' '}
                      {DRAW_DIFFICULTY_LABELS[draw.lastRoundSummary.difficulty]}
                    </p>
                    <h1 className="mt-1 font-display text-3xl font-bold text-slate-50 sm:text-4xl">
                      La palabra era: <span className="text-amber-300">{draw.lastRoundSummary.word}</span>
                    </h1>
                    {draw.lastRoundSummary.synonyms.length > 0 && (
                      <p className="mt-1 text-xs text-slate-400">
                        Sinónimos aceptados: {draw.lastRoundSummary.synonyms.join(', ')}
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090B10] px-3.5 py-2 text-right">
                    <p className="text-[11px] text-slate-400">Dibujo de</p>
                    <p className="text-sm font-bold text-slate-100">
                      {draw.lastRoundSummary.drawerNickname}
                    </p>
                    <p className="font-mono text-xs font-bold text-violet-300 tabular-nums">
                      +{draw.lastRoundSummary.drawerPointsEarned} pts
                    </p>
                  </div>
                </div>
              </div>

              <DrawCanvas
                mode="viewer"
                matchId={draw.matchId}
                roundIndex={draw.currentRoundIndex}
                latestSyncRef={latestSyncRef}
                canvasListenersRef={canvasListenersRef}
              />
            </section>

            <aside className="space-y-4 lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-50">
                    Resultados del turno
                  </h2>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-xs font-bold text-amber-300 tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Tabla en {remainingSec}s</span>
                  </span>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-violet-400 transition-none"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                {draw.lastRoundSummary.guessers.length === 0 ? (
                  <p className="rounded-xl border border-white/10 bg-[#090B10] px-3.5 py-3 text-xs text-slate-400">
                    Nadie adivinó en esta ronda. El dibujante suma 0 puntos.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {draw.lastRoundSummary.guessers.map((g) => (
                      <li
                        key={g.playerId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                            #{g.order}
                          </span>
                          <PlayerAvatarBadge
                            nickname={g.nickname}
                            colorHex={g.colorHex}
                            emblem={g.emblem}
                            size="sm"
                          />
                          <span className="truncate text-sm font-semibold text-slate-100">
                            {g.nickname}
                          </span>
                        </div>
                        <span className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                          +{g.pointsEarned} pts
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <button
                  type="button"
                  onClick={onNextPhase}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-400 cursor-pointer"
                >
                  <span>Ver clasificación ahora</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </aside>
          </div>
        )}

        {draw.phase === 'LEADERBOARD' && (
          <div className="flex flex-1 flex-col justify-center">
            <RoundLeaderboard
              title="Clasificación acumulada"
              subtitle={`Después del turno ${draw.currentRoundIndex + 1} de ${draw.totalRounds}${
                draw.revealedWord ? ` · Palabra: ${draw.revealedWord}` : ''
              }`}
              accent="violet"
              remainingSec={remainingSec}
              progressPct={progressPct}
              nextLabel={
                draw.currentRoundIndex + 1 < draw.totalRounds
                  ? 'Siguiente turno'
                  : 'Ver podio final'
              }
              onNextPhase={onNextPhase}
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
                metaText: `${row.wordsGuessed} adivinadas · ${row.drawerSuccesses} como dibujante`,
              }))}
            />
          </div>
        )}

        {draw.phase === 'PODIUM' && (
          <div className="mx-auto max-w-5xl space-y-6">
            <div className="rounded-2xl border border-amber-400/30 bg-[#121620] p-6 text-center">
              <div className="inline-flex items-center gap-2 text-amber-300">
                <Trophy className="h-6 w-6" />
                <span className="font-mono text-xs font-bold uppercase tracking-widest">
                  Resultado Final · Vértice Draw
                </span>
              </div>
              <h1 className="mt-2 font-display text-3xl font-bold text-slate-50 sm:text-4xl">
                {draw.standings[0]
                  ? `¡${draw.standings[0].nickname} ganó la partida!`
                  : 'Partida finalizada'}
              </h1>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {draw.standings.slice(0, 3).map((winner, index) => (
                  <div
                    key={winner.playerId}
                    className={`rounded-2xl border p-5 ${
                      index === 0
                        ? 'border-amber-400 bg-amber-400/10'
                        : index === 1
                          ? 'border-slate-300/40 bg-white/5'
                          : 'border-orange-400/35 bg-orange-500/10'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
                      <span className={index === 0 ? 'text-amber-300' : 'text-slate-300'}>
                        {index === 0 ? '1.º Puesto' : index === 1 ? '2.º Puesto' : '3.º Puesto'}
                      </span>
                      <Award className="h-4 w-4 text-amber-300" />
                    </div>
                    <div className="mt-3 flex flex-col items-center gap-2">
                      <PlayerAvatarBadge
                        nickname={winner.nickname}
                        colorHex={winner.colorHex}
                        emblem={winner.emblem}
                        size="lg"
                      />
                      <p className="font-display text-xl font-bold text-slate-50">
                        {winner.nickname}
                      </p>
                      <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                        {winner.score} pts
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {winner.wordsGuessed} adivinadas · {winner.drawerSuccesses} aciertos dibujando
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
              <h2 className="font-display text-lg font-bold text-slate-50">
                Clasificación completa
              </h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="py-2.5 pr-4">Pos.</th>
                      <th className="py-2.5 pr-4">Jugador</th>
                      <th className="py-2.5 pr-4 text-right">Adivinadas</th>
                      <th className="py-2.5 pr-4 text-right">Aciertos al dibujar</th>
                      <th className="py-2.5 text-right">Puntaje</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {draw.standings.map((row) => (
                      <tr key={row.playerId}>
                        <td className="py-3 pr-4 font-mono font-bold text-slate-300 tabular-nums">
                          #{row.rank}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatarBadge
                              nickname={row.nickname}
                              colorHex={row.colorHex}
                              emblem={row.emblem}
                              size="sm"
                            />
                            <span className="font-semibold text-slate-100">{row.nickname}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-300 tabular-nums">
                          {row.wordsGuessed}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-300 tabular-nums">
                          {row.drawerSuccesses}
                        </td>
                        <td className="py-3 text-right font-mono font-bold text-amber-300 tabular-nums">
                          {row.score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-5">
                <button
                  type="button"
                  onClick={() => onPlayAgain(false)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/15 bg-[#090B10] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-white/30 cursor-pointer whitespace-nowrap"
                >
                  <Sliders className="h-4 w-4" />
                  <span>Cambiar configuración</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPlayAgain(true)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-violet-500 px-5 py-2.5 text-xs font-bold text-white hover:bg-violet-400 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Jugar de nuevo</span>
                </button>
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/15 bg-[#090B10] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Otro juego del lobby</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
