import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  Check,
  Clock,
  Compass,
  Crown,
  LogOut,
  MapPin,
  Play,
  RotateCcw,
  Sliders,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { PlayerAvatarBadge } from '../components/PlayerAvatarBadge.tsx';
import { InteractiveWorldMap } from '../components/geo/InteractiveWorldMap.tsx';
import { soundFx } from '../services/soundFx.ts';
import {
  GEO_CATEGORIES,
  GEO_DIFFICULTY_LABELS,
  GEO_MODE_LABELS,
  GEO_ROUND_OPTIONS,
  GEO_TIMER_OPTIONS,
  formatCoordsShort,
  formatDistanceKm,
} from '../shared/geo/catalog.ts';
import type {
  GeoCategoryId,
  GeoConfig,
  GeoDifficultySetting,
  GeoMode,
  GeoPublicState,
} from '../shared/geo/types.ts';
import type { RoomState } from '../shared/types.ts';

interface GeoTvViewProps {
  room: RoomState;
  geo: GeoPublicState;
  actionError: string | null;
  onUpdateConfig: (partial: Partial<GeoConfig>) => void;
  onStartMatch: () => void;
  onNextPhase: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
}

export function GeoTvView({
  room,
  geo,
  actionError,
  onUpdateConfig,
  onStartMatch,
  onNextPhase,
  onPlayAgain,
  onReturnToLobby,
}: GeoTvViewProps) {
  const [muted, setMuted] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [tvFraming, setTvFraming] = useState<'auto' | 'world'>('auto');
  const [revealStartedAt, setRevealStartedAt] = useState(Date.now());
  const clockOffsetRef = useRef(0);
  const lastPhaseSoundRef = useRef<string>('');
  const lastTickSecondRef = useRef<number | null>(null);

  useEffect(() => {
    clockOffsetRef.current = geo.serverNow - Date.now();
    setNowMs(Date.now() + clockOffsetRef.current);
  }, [geo.serverNow, geo.phase, geo.currentRoundIndex]);

  useEffect(() => {
    if (!geo.phaseEndsAt) {
      return;
    }
    const interval = setInterval(() => {
      setNowMs(Date.now() + clockOffsetRef.current);
    }, 80);
    return () => clearInterval(interval);
  }, [geo.phaseEndsAt, geo.phase]);

  useEffect(() => {
    soundFx.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    setTvFraming('auto');
  }, [geo.currentRoundIndex, geo.matchId]);

  useEffect(() => {
    const key = `${geo.matchId}:${geo.currentRoundIndex}:${geo.phase}`;
    if (lastPhaseSoundRef.current === key) {
      return;
    }
    lastPhaseSoundRef.current = key;
    lastTickSecondRef.current = null;

    if (geo.phase === 'ROUND_INTRO') {
      soundFx.playIntro();
    } else if (geo.phase === 'GUESSING') {
      soundFx.playOptionsOpen();
    } else if (geo.phase === 'REVEAL') {
      setRevealStartedAt(Date.now());
      const anyGood = geo.roundResults.some((r) => r.pointsEarned >= 2500);
      soundFx.playReveal(anyGood);
    } else if (geo.phase === 'PODIUM') {
      soundFx.playPodium();
    }
  }, [geo.matchId, geo.currentRoundIndex, geo.phase, geo.roundResults]);

  const totalPhaseMs =
    geo.phaseEndsAt && geo.phaseEndsAt > geo.phaseStartedAt
      ? geo.phaseEndsAt - geo.phaseStartedAt
      : 1;
  const remainingMs = geo.phaseEndsAt ? Math.max(0, geo.phaseEndsAt - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalPhaseMs) * 100));

  useEffect(() => {
    if (geo.phase !== 'GUESSING') {
      return;
    }
    if (remainingSec > 0 && remainingSec <= 5 && lastTickSecondRef.current !== remainingSec) {
      lastTickSecondRef.current = remainingSec;
      soundFx.playCountdownTick(remainingSec <= 3);
    }
  }, [geo.phase, remainingSec]);

  const toggleCategory = (catId: GeoCategoryId) => {
    const current = geo.config.categories;
    const exists = current.includes(catId);
    if (exists && current.length <= 1) {
      return;
    }
    const next = exists ? current.filter((c) => c !== catId) : [...current, catId];
    onUpdateConfig({ categories: next });
  };

  const selectAllCategories = () => {
    onUpdateConfig({ categories: GEO_CATEGORIES.map((c) => c.id) });
  };

  const activeConnectedCount = room.players.filter((p) => p.connected).length;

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
            <span className="truncate text-sm font-medium text-emerald-300">
              Vértice Geo · Sala <span className="font-mono font-bold text-amber-400">{room.code}</span>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline font-mono text-xs text-slate-400 tabular-nums">
              {activeConnectedCount} jugadores activos
            </span>

            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/30 cursor-pointer whitespace-nowrap"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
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

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-6 py-5 lg:py-6">
        {actionError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {actionError}
          </div>
        )}

        {/* ================= FASE SETUP ================= */}
        {geo.phase === 'SETUP' && (
          <div className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <section className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#121620] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-400">Configuración de partida</p>
                  <h1 className="mt-1 font-display text-3xl font-bold text-slate-50">
                    Vértice Geo · Mapa Político Interactivo
                  </h1>
                </div>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {geo.unseenBankRemaining} inéditas / {geo.totalBankMatching} disponibles
                </span>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-slate-300">Cantidad de rondas</p>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {GEO_ROUND_OPTIONS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onUpdateConfig({ roundCount: count })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                          geo.config.roundCount === count
                            ? 'border-emerald-400 bg-emerald-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300">Tiempo límite por ronda</p>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {GEO_TIMER_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateConfig({ timePerRoundSec: sec })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                          geo.config.timePerRoundSec === sec
                            ? 'border-emerald-400 bg-emerald-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300">Tipo de consignas</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(['mixed', 'cities', 'countries'] as GeoMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateConfig({ mode })}
                        className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                          geo.config.mode === mode
                            ? 'border-emerald-400 bg-emerald-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {mode === 'mixed' ? 'Mixto' : mode === 'cities' ? 'Ciudades' : 'Países'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300">Dificultad geográfica</p>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {(['mixta', 'easy', 'medium', 'hard'] as GeoDifficultySetting[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => onUpdateConfig({ difficulty: diff })}
                        className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                          geo.config.difficulty === diff
                            ? 'border-emerald-400 bg-emerald-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {diff === 'mixta' ? 'Mixta' : GEO_DIFFICULTY_LABELS[diff]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 border-t border-white/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-slate-300">
                    Categorías incluidas ({geo.config.categories.length} de {GEO_CATEGORIES.length})
                  </p>
                  <button
                    type="button"
                    onClick={selectAllCategories}
                    className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
                  >
                    Seleccionar todas
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {GEO_CATEGORIES.map((cat) => {
                    const active = geo.config.categories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className={`flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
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

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
                <label className="inline-flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={geo.config.avoidRepeats}
                    onChange={(e) => onUpdateConfig({ avoidRepeats: e.target.checked })}
                    className="h-4 w-4 accent-emerald-400 rounded cursor-pointer"
                  />
                  <span>No repetir ciudades ni países entre partidas de esta sala</span>
                </label>

                <button
                  type="button"
                  disabled={room.players.length === 0}
                  onClick={onStartMatch}
                  className="inline-flex min-h-[52px] items-center gap-2.5 rounded-xl bg-emerald-400 px-7 py-3 font-display text-base font-bold text-[#090B10] hover:bg-emerald-300 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>Comenzar Vértice Geo</span>
                </button>
              </div>
            </section>

            <aside className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-emerald-400" />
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
                    Esperando al menos 1 jugador conectado. Cada celular recibirá su propio mapa político interactivo.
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
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5 text-xs leading-relaxed text-slate-400 space-y-2">
                <p className="font-semibold text-slate-100">Reglas de puntuación (hasta 5.000 pts)</p>
                <p>
                  <span className="font-semibold text-emerald-300">Ciudades:</span> distancia geodésica real hasta el centro urbano.
                </p>
                <p>
                  <span className="font-semibold text-emerald-300">Países:</span> 5.000 pts si pinchás dentro de sus fronteras reales; fuera del país se mide hasta el borde más cercano.
                </p>
              </div>
            </aside>
          </div>
        )}

        {/* ================= FASE ROUND_INTRO ================= */}
        {geo.phase === 'ROUND_INTRO' && geo.currentPrompt && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
              Ronda {geo.currentPrompt.index + 1} de {geo.currentPrompt.total}
            </p>
            <p className="mt-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
              {geo.currentPrompt.kind === 'city' ? 'Localizar ciudad' : 'Localizar país'} ·{' '}
              {geo.currentPrompt.categoryLabel}
            </p>
            <h1 className="mt-3 font-display text-5xl font-bold tracking-tight text-slate-50 sm:text-6xl">
              ¿Dónde está {geo.currentPrompt.name}?
            </h1>
            <p className="mt-4 text-base text-slate-300">
              Dificultad {GEO_DIFFICULTY_LABELS[geo.currentPrompt.difficulty]} · Preparando los mapas táctiles...
            </p>
          </div>
        )}

        {/* ================= FASE GUESSING ================= */}
        {geo.phase === 'GUESSING' && geo.currentPrompt && (
          <div className="flex flex-1 flex-col gap-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 text-sm text-slate-300">
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    Ronda {geo.currentPrompt.index + 1} / {geo.currentPrompt.total}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="font-semibold text-slate-100">
                    {geo.currentPrompt.kind === 'city' ? 'Ciudad' : 'País'}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-300">{geo.currentPrompt.categoryLabel}</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-400">
                    {GEO_DIFFICULTY_LABELS[geo.currentPrompt.difficulty]}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm text-slate-300 tabular-nums">
                    {geo.confirmedPlayerIds.length} / {activeConnectedCount} confirmaron
                  </span>
                  <div className="inline-flex min-w-[78px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-400/15 px-3 py-1.5 font-mono text-xl font-bold text-emerald-300 tabular-nums">
                    <Clock className="h-4 w-4" />
                    <span>{remainingSec}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onNextPhase}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-400/50 cursor-pointer whitespace-nowrap"
                  >
                    <span>Cerrar ronda</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {geo.phaseEndsAt && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#181E2B]">
                  <div
                    className={`h-full transition-none ${
                      remainingSec <= 5 ? 'bg-rose-500' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/12 bg-[#121620] px-6 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
                  <Target className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    {geo.currentPrompt.kind === 'city'
                      ? 'Ubicá la ciudad en el mapa de tu celular'
                      : 'Ubicá el país en el mapa de tu celular'}
                  </p>
                  <h1 className="truncate font-display text-2xl font-bold text-slate-50 sm:text-3xl">
                    ¿Dónde está {geo.currentPrompt.name}?
                  </h1>
                </div>
              </div>
              <p className="text-xs text-slate-400">
                Podés mover tu marcador libremente hasta tocar Confirmar ubicación.
              </p>
            </div>

            <div className="relative min-h-[340px] flex-1 overflow-hidden rounded-2xl border border-white/12">
              <InteractiveWorldMap mode="tv" className="h-full w-full min-h-[340px]" />
            </div>

            {room.players.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {room.players.map((p) => {
                  const confirmed = geo.confirmedPlayerIds.includes(p.id);
                  const pinned = geo.pinnedPlayerIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                        confirmed
                          ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200'
                          : pinned
                            ? 'border-amber-400/45 bg-amber-400/10 text-amber-200'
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
                      {confirmed ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : pinned ? (
                        <MapPin className="h-3.5 w-3.5 text-amber-300" />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= FASE REVEAL (2/3 Mapa + 1/3 Clasificación Acumulada) ================= */}
        {geo.phase === 'REVEAL' && geo.currentPrompt && (
          <div className="flex flex-1 flex-col gap-4">
            <div className="rounded-2xl border border-emerald-400/30 bg-[#121620] px-6 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-300 font-semibold">
                    <span>
                      Ronda {geo.currentPrompt.index + 1} / {geo.currentPrompt.total}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span>
                      {geo.currentPrompt.kind === 'city'
                        ? `${geo.currentPrompt.name}, ${geo.currentPrompt.countryName ?? ''}`
                        : geo.currentPrompt.name}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-200">{geo.currentPrompt.fact}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-400/15 px-3 py-1.5 font-mono text-sm font-bold text-emerald-300 tabular-nums">
                    <Clock className="h-4 w-4" />
                    <span>
                      {geo.currentRoundIndex >= geo.totalRounds - 1
                        ? `Podio en ${remainingSec}s`
                        : `Siguiente en ${remainingSec}s`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={onNextPhase}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-[#090B10] hover:bg-emerald-300 cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {geo.currentRoundIndex >= geo.totalRounds - 1
                        ? 'Ver podio final'
                        : 'Siguiente ronda'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {geo.phaseEndsAt && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#181E2B]">
                  <div
                    className="h-full bg-emerald-400 transition-none"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}
            </div>

            <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-8 overflow-hidden rounded-2xl border border-white/12 min-h-[420px]">
                <InteractiveWorldMap
                  mode="tv"
                  revealActive
                  revealStartedAt={revealStartedAt}
                  targetKind={geo.currentPrompt.kind}
                  targetName={
                    geo.currentPrompt.kind === 'city'
                      ? `${geo.currentPrompt.name}, ${geo.currentPrompt.countryName ?? ''}`
                      : geo.currentPrompt.name
                  }
                  targetLat={geo.currentPrompt.targetLat}
                  targetLon={geo.currentPrompt.targetLon}
                  targetIsoId={geo.currentPrompt.targetIsoId}
                  roundResults={geo.roundResults}
                  tvFraming={tvFraming}
                  onToggleTvFraming={() =>
                    setTvFraming((prev) => (prev === 'auto' ? 'world' : 'auto'))
                  }
                  className="h-full w-full min-h-[420px]"
                />
              </div>

              <div className="lg:col-span-4 flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#121620]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Compass className="h-4 w-4 text-emerald-400 shrink-0" />
                    <h2 className="truncate font-display text-sm font-bold text-slate-50">
                      Clasificación acumulada
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    {formatCoordsShort(geo.currentPrompt.targetLat, geo.currentPrompt.targetLon)}
                  </span>
                </div>

                <div className="flex-1 divide-y divide-white/10 overflow-y-auto">
                  {geo.standings.map((row) => {
                    const roundInfo = geo.roundResults.find((r) => r.playerId === row.playerId);
                    const isTopThree = row.rank <= 3;
                    const rankClass =
                      row.rank === 1
                        ? 'text-amber-400'
                        : row.rank === 2
                          ? 'text-slate-200'
                          : row.rank === 3
                            ? 'text-orange-300'
                            : 'text-slate-400';
                    const rowBg =
                      row.rank === 1
                        ? 'bg-amber-400/[0.08]'
                        : isTopThree
                          ? 'bg-white/[0.025]'
                          : '';

                    return (
                      <motion.div
                        key={row.playerId}
                        layout
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                        className={`flex items-center justify-between gap-2.5 px-4 py-2.5 ${rowBg} ${
                          row.connected ? '' : 'opacity-65'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`inline-flex w-7 items-center gap-0.5 font-mono text-xs font-bold tabular-nums shrink-0 ${rankClass}`}>
                            {row.rank === 1 && <Crown className="h-3.5 w-3.5 shrink-0" />}
                            <span>{row.rank}.º</span>
                          </span>
                          <PlayerAvatarBadge
                            nickname={row.nickname}
                            colorHex={row.colorHex}
                            emblem={row.emblem}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-100">
                                {row.nickname}
                              </p>
                              {row.rankDelta > 0 && (
                                <span className="inline-flex items-center font-mono text-[10px] font-bold text-emerald-300 shrink-0">
                                  <ArrowUp className="h-3 w-3" />+{row.rankDelta}
                                </span>
                              )}
                              {row.rankDelta < 0 && (
                                <span className="inline-flex items-center font-mono text-[10px] font-bold text-rose-300 shrink-0">
                                  <ArrowDown className="h-3 w-3" />{row.rankDelta}
                                </span>
                              )}
                            </div>
                            <p className="truncate font-mono text-[11px] text-slate-400 tabular-nums">
                              {!row.connected
                                ? 'Desconectado'
                                : !roundInfo?.answered
                                  ? 'Sin ubicación'
                                  : roundInfo.insideTargetCountry && geo.currentPrompt?.kind === 'country'
                                    ? 'Dentro del país'
                                    : formatDistanceKm(roundInfo.distanceKm)}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className={`font-mono text-sm font-bold tabular-nums ${isTopThree ? rankClass : 'text-slate-100'}`}>
                            {row.score.toLocaleString('es-AR')} pts
                          </p>
                          <p
                            className={`font-mono text-[11px] font-semibold tabular-nums ${
                              row.lastRoundPoints > 0 ? 'text-emerald-300' : 'text-slate-500'
                            }`}
                          >
                            +{row.lastRoundPoints.toLocaleString('es-AR')} ronda
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= FASE LEADERBOARD ================= */}
        {geo.phase === 'LEADERBOARD' && (
          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                  Tras ronda {geo.currentRoundIndex + 1} de {geo.totalRounds}
                </p>
                <h1 className="mt-1 font-display text-3xl font-bold text-slate-50">
                  Tabla de posiciones
                </h1>
              </div>

              <button
                type="button"
                onClick={onNextPhase}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-bold text-[#090B10] hover:bg-emerald-300 cursor-pointer whitespace-nowrap"
              >
                <span>Siguiente ronda</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 space-y-3">
              {geo.standings.map((row) => (
                <div
                  key={row.playerId}
                  className={`flex items-center justify-between gap-4 rounded-2xl border px-5 py-4 ${
                    row.rank === 1
                      ? 'border-emerald-400/50 bg-[#181E2B]'
                      : 'border-white/10 bg-[#121620]'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="w-8 font-mono text-xl font-bold text-emerald-400 tabular-nums">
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
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        {row.lastDistanceKm !== null && (
                          <span className="font-mono tabular-nums">
                            Última: {row.lastInsideCountry && geo.currentPrompt?.kind === 'country' ? 'Exacto' : formatDistanceKm(row.lastDistanceKm)}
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
                        +{row.lastRoundPoints.toLocaleString('es-AR')} esta ronda
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= FASE PODIUM ================= */}
        {geo.phase === 'PODIUM' && (
          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center space-y-6">
            <div className="text-center">
              <p className="text-xs font-semibold text-emerald-400">Partida finalizada</p>
              <h1 className="mt-1 font-display text-4xl font-bold text-slate-50 sm:text-5xl">
                Podio y clasificación final
              </h1>
            </div>

            {geo.standings.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-end">
                {[1, 0, 2].map((standingIdx) => {
                  const player = geo.standings[standingIdx];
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
                        {player.answeredCount}/{geo.totalRounds} rondas · Prom.{' '}
                        {formatDistanceKm(player.avgDistanceKm)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {geo.standings.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121620]">
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
                  <h2 className="font-display text-base font-bold text-slate-100">
                    Clasificación general
                  </h2>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {geo.standings.length}{' '}
                    {geo.standings.length === 1 ? 'jugador' : 'jugadores'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#0E121B] text-xs font-semibold text-slate-400">
                        <th className="px-5 py-3 w-20">Puesto</th>
                        <th className="px-4 py-3">Jugador</th>
                        <th className="px-4 py-3 text-right">Rondas</th>
                        <th className="hidden sm:table-cell px-4 py-3 text-right">Mejor dist.</th>
                        <th className="hidden md:table-cell px-4 py-3 text-right">Prom. dist.</th>
                        <th className="px-5 py-3 text-right">Puntaje</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {geo.standings.map((row) => {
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
                                <span className="truncate font-semibold text-slate-100">
                                  {row.nickname}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-slate-200 tabular-nums">
                              {row.answeredCount}/{geo.totalRounds}
                            </td>
                            <td className="hidden sm:table-cell px-4 py-3.5 text-right font-mono text-slate-300 tabular-nums">
                              {formatDistanceKm(row.bestDistanceKm)}
                            </td>
                            <td className="hidden md:table-cell px-4 py-3.5 text-right font-mono text-slate-300 tabular-nums">
                              {formatDistanceKm(row.avgDistanceKm)}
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
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emerald-400 px-6 py-3 text-sm font-bold text-[#090B10] hover:bg-emerald-300 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Jugar otra partida (sin repetir)</span>
              </button>

              <button
                type="button"
                onClick={() => onPlayAgain(false)}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-5 py-3 text-sm font-semibold text-slate-200 hover:border-white/30 cursor-pointer"
              >
                <Sliders className="h-4 w-4" />
                <span>Cambiar modo o categorías</span>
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
