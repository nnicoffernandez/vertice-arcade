import {
  ArrowRight,
  Check,
  Clock,
  Compass,
  Crown,
  LogOut,
  MapPin,
  Play,
  RotateCcw,
  Sliders,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PlayerAvatarBadge } from '../PlayerAvatarBadge.tsx';
import { RoundLeaderboard } from '../RoundLeaderboard.tsx';
import { InteractiveWorldMap } from '../geo/InteractiveWorldMap.tsx';
import {
  GEO_CATEGORIES,
  GEO_DIFFICULTY_LABELS,
  GEO_MODE_LABELS,
  GEO_ROUND_OPTIONS,
  GEO_TIMER_OPTIONS,
  formatCoordsShort,
  formatDistanceKm,
} from '../../shared/geo/catalog.ts';
import type {
  GeoCategoryId,
  GeoConfig,
  GeoDifficultySetting,
  GeoMode,
  GeoPlayerPinState,
  GeoPublicState,
} from '../../shared/geo/types.ts';
import type { Player } from '../../shared/types.ts';

interface GeoGameControllerProps {
  roomCode: string;
  currentPlayer: Player;
  geo: GeoPublicState;
  recoveredPin: GeoPlayerPinState | null;
  isConnected: boolean;
  actionError: string | null;
  onUpdateConfig: (partial: Partial<GeoConfig>) => void;
  onStartMatch: () => void;
  onNextPhase: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
  onPlacePin: (roundIndex: number, lat: number, lon: number) => void;
  onConfirmAnswer: (roundIndex: number, lat?: number, lon?: number) => void;
}

export function GeoGameController({
  roomCode,
  currentPlayer,
  geo,
  recoveredPin,
  isConnected,
  actionError,
  onUpdateConfig,
  onStartMatch,
  onNextPhase,
  onPlayAgain,
  onReturnToLobby,
  onPlacePin,
  onConfirmAnswer,
}: GeoGameControllerProps) {
  const [nowMs, setNowMs] = useState(Date.now());
  const [localPin, setLocalPin] = useState<{
    roundIndex: number;
    lat: number;
    lon: number;
  } | null>(null);
  const clockOffsetRef = useRef(0);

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
    }, 100);
    return () => clearInterval(interval);
  }, [geo.phaseEndsAt, geo.phase]);

  // Limpiar pin local al cambiar de partida o de ronda
  useEffect(() => {
    setLocalPin((prev) =>
      prev && prev.roundIndex === geo.currentRoundIndex ? prev : null,
    );
  }, [geo.matchId, geo.currentRoundIndex]);

  // Restaurar pin tras reconexión si el servidor nos devolvió el marcador de la ronda actual
  useEffect(() => {
    if (recoveredPin && recoveredPin.roundIndex === geo.currentRoundIndex) {
      setLocalPin({
        roundIndex: recoveredPin.roundIndex,
        lat: recoveredPin.lat,
        lon: recoveredPin.lon,
      });
    }
  }, [recoveredPin, geo.currentRoundIndex]);

  const totalPhaseMs =
    geo.phaseEndsAt && geo.phaseEndsAt > geo.phaseStartedAt
      ? geo.phaseEndsAt - geo.phaseStartedAt
      : 1;
  const remainingMs = geo.phaseEndsAt ? Math.max(0, geo.phaseEndsAt - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalPhaseMs) * 100));

  const myStanding = geo.standings.find((s) => s.playerId === currentPlayer.id);
  const myRoundResult = geo.roundResults.find((r) => r.playerId === currentPlayer.id);
  const serverConfirmed = geo.confirmedPlayerIds.includes(currentPlayer.id);
  const activeRoundPin =
    localPin && localPin.roundIndex === geo.currentRoundIndex ? localPin : null;

  const handleSelectMapPoint = (lat: number, lon: number) => {
    if (geo.phase !== 'GUESSING' || serverConfirmed) {
      return;
    }
    setLocalPin({ roundIndex: geo.currentRoundIndex, lat, lon });
    onPlacePin(geo.currentRoundIndex, lat, lon);
  };

  const handleConfirm = () => {
    if (geo.phase !== 'GUESSING' || serverConfirmed || !activeRoundPin) {
      return;
    }
    onConfirmAnswer(geo.currentRoundIndex, activeRoundPin.lat, activeRoundPin.lon);
  };

  const toggleCategory = (catId: GeoCategoryId) => {
    const current = geo.config.categories;
    const exists = current.includes(catId);
    if (exists && current.length <= 1) {
      return;
    }
    const next = exists ? current.filter((c) => c !== catId) : [...current, catId];
    onUpdateConfig({ categories: next });
  };

  // Layout especial de pantalla completa para la fase interactiva GUESSING
  if (geo.phase === 'GUESSING' && geo.currentPrompt) {
    return (
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#090B10] text-slate-50 touch-safe">
        <header className="shrink-0 border-b border-white/10 bg-[#0C0F16] px-3.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <PlayerAvatarBadge
                nickname={currentPlayer.nickname}
                colorHex={currentPlayer.colorHex}
                emblem={currentPlayer.emblem}
                size="sm"
              />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-emerald-300">
                  Ronda {geo.currentPrompt.index + 1}/{geo.currentPrompt.total} ·{' '}
                  {geo.currentPrompt.kind === 'city' ? 'Ciudad' : 'País'}
                </p>
                <h1 className="truncate font-display text-base font-bold text-slate-50 leading-tight">
                  ¿Dónde está {geo.currentPrompt.name}?
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!isConnected && <WifiOff className="h-4 w-4 text-amber-300" />}
              <div
                className={`inline-flex min-w-[62px] items-center justify-center gap-1 rounded-xl border px-2.5 py-1 font-mono text-base font-bold tabular-nums ${
                  remainingSec <= 5
                    ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                    : 'border-emerald-400/40 bg-emerald-400/15 text-emerald-300'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>{remainingSec}</span>
              </div>
            </div>
          </div>

          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#181E2B]">
            <div
              className={`h-full transition-none ${
                remainingSec <= 5 ? 'bg-rose-500' : 'bg-emerald-400'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </header>

        <div className="relative flex-1 min-h-0">
          <InteractiveWorldMap
            mode="controller"
            disabled={serverConfirmed}
            myPin={
              activeRoundPin
                ? {
                    lat: activeRoundPin.lat,
                    lon: activeRoundPin.lon,
                    confirmed: serverConfirmed,
                  }
                : null
            }
            playerColorHex={currentPlayer.colorHex}
            playerEmblem={currentPlayer.emblem}
            onSelectLocation={handleSelectMapPoint}
            className="h-full w-full"
          />

          {!activeRoundPin && !serverConfirmed && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-xl border border-white/15 bg-[#090B10]/90 px-3.5 py-1.5 text-center text-xs font-medium text-slate-200 shadow-lg whitespace-nowrap">
              Pellizcá para hacer zoom · Tocá para ubicar tu pin
            </div>
          )}

          {serverConfirmed && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-emerald-950/95 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 shadow-lg whitespace-nowrap">
              <Check className="h-3.5 w-3.5 text-emerald-300" />
              <span>Respuesta enviada · Esperando al resto</span>
            </div>
          )}

          {actionError && (
            <div className="pointer-events-none absolute bottom-16 left-3 right-16 rounded-xl border border-rose-500/40 bg-rose-950/90 px-3 py-2 text-xs text-rose-200">
              {actionError}
            </div>
          )}
        </div>

        <footer className="shrink-0 border-t border-white/10 bg-[#0C0F16] px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              {serverConfirmed ? (
                <p className="truncate text-xs font-semibold text-emerald-300">
                  Marcador bloqueado · {formatCoordsShort(activeRoundPin?.lat ?? null, activeRoundPin?.lon ?? null)}
                </p>
              ) : activeRoundPin ? (
                <>
                  <p className="truncate text-xs font-semibold text-slate-100">
                    Pin ubicado · Tocá otro punto para moverlo
                  </p>
                  <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatCoordsShort(activeRoundPin.lat, activeRoundPin.lon)}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-400">
                  Tocá el mapa para colocar tu marcador antes de que termine el tiempo.
                </p>
              )}
            </div>

            {!serverConfirmed ? (
              <button
                type="button"
                disabled={!activeRoundPin}
                onClick={handleConfirm}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-bold text-[#090B10] hover:bg-emerald-300 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <MapPin className="h-4 w-4" />
                <span>Confirmar ubicación</span>
              </button>
            ) : currentPlayer.isHost ? (
              <button
                type="button"
                onClick={onNextPhase}
                className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-4 py-2 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <span>Cerrar ronda</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <span className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-400/15 px-4 py-2 text-xs font-bold text-emerald-200 whitespace-nowrap">
                <Check className="h-4 w-4" />
                <span>Confirmado</span>
              </span>
            )}
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#090B10] text-slate-50 touch-safe">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0C0F16]">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <PlayerAvatarBadge
              nickname={currentPlayer.nickname}
              colorHex={currentPlayer.colorHex}
              emblem={currentPlayer.emblem}
              size="sm"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-100">{currentPlayer.nickname}</p>
              <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                Sala {roomCode} · {myStanding ? `${myStanding.score.toLocaleString('es-AR')} pts` : '0 pts'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isConnected && <WifiOff className="h-4 w-4 text-amber-300" />}
            {currentPlayer.isHost && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                <Crown className="h-3.5 w-3.5" />
                <span>Anfitrión</span>
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-between gap-4 px-4 py-5">
        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            {actionError}
          </div>
        )}

        {/* ================= FASE SETUP EN CELULAR ================= */}
        {geo.phase === 'SETUP' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#121620] p-5">
              <p className="text-xs font-semibold text-emerald-400">Vértice Geo · Mapa Interactivo</p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-50">
                {currentPlayer.isHost ? 'Configurá la partida' : 'Preparando la partida'}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                {geo.config.roundCount} rondas · {geo.config.timePerRoundSec}s ·{' '}
                {GEO_MODE_LABELS[geo.config.mode]} ·{' '}
                {geo.config.difficulty === 'mixta'
                  ? 'Dificultad Mixta'
                  : `Dificultad ${GEO_DIFFICULTY_LABELS[geo.config.difficulty]}`}
              </p>
            </div>

            {currentPlayer.isHost ? (
              <div className="space-y-4 rounded-2xl border border-white/10 bg-[#121620] p-5">
                <div>
                  <p className="text-xs font-semibold text-slate-300">Rondas</p>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {GEO_ROUND_OPTIONS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onUpdateConfig({ roundCount: count })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold cursor-pointer ${
                          geo.config.roundCount === count
                            ? 'border-emerald-400 bg-emerald-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300'
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300">Tiempo por ronda</p>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {GEO_TIMER_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateConfig({ timePerRoundSec: sec })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold cursor-pointer ${
                          geo.config.timePerRoundSec === sec
                            ? 'border-emerald-400 bg-emerald-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300">Modo</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(['mixed', 'cities', 'countries'] as GeoMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateConfig({ mode })}
                        className={`min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer ${
                          geo.config.mode === mode
                            ? 'border-emerald-400 bg-emerald-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300'
                        }`}
                      >
                        {mode === 'mixed' ? 'Mixto' : mode === 'cities' ? 'Ciudades' : 'Países'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300">Dificultad</p>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {(['mixta', 'easy', 'medium', 'hard'] as GeoDifficultySetting[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => onUpdateConfig({ difficulty: diff })}
                        className={`min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer ${
                          geo.config.difficulty === diff
                            ? 'border-emerald-400 bg-emerald-400 text-[#090B10]'
                            : 'border-white/10 bg-[#090B10] text-slate-300'
                        }`}
                      >
                        {diff === 'mixta' ? 'Mixta' : GEO_DIFFICULTY_LABELS[diff]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300">
                    Categorías ({geo.config.categories.length}/{GEO_CATEGORIES.length})
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {GEO_CATEGORIES.map((cat) => {
                      const active = geo.config.categories.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold cursor-pointer ${
                            active
                              ? 'border-white/35 bg-[#181E2B] text-slate-50'
                              : 'border-white/10 bg-[#090B10] text-slate-500'
                          }`}
                        >
                          <span className="truncate">{cat.label}</span>
                          {active && (
                            <Check className="h-3.5 w-3.5 shrink-0" style={{ color: cat.accentHex }} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={geo.config.avoidRepeats}
                    onChange={(e) => onUpdateConfig({ avoidRepeats: e.target.checked })}
                    className="h-4 w-4 accent-emerald-400 rounded cursor-pointer"
                  />
                  <span>No repetir lugares entre partidas</span>
                </label>

                <button
                  type="button"
                  onClick={onStartMatch}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-base font-bold text-[#090B10] cursor-pointer"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>Comenzar Vértice Geo</span>
                </button>

                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#090B10] px-4 py-2.5 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Volver al lobby</span>
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-[#121620] p-6 text-center">
                <p className="text-sm font-medium text-slate-200">
                  Esperando que el anfitrión inicie la partida...
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  Cuando empiece, verás tu propio mapa político para hacer zoom y colocar tu marcador.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ================= FASE ROUND_INTRO ================= */}
        {geo.phase === 'ROUND_INTRO' && geo.currentPrompt && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
              Ronda {geo.currentPrompt.index + 1} de {geo.currentPrompt.total}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold text-slate-50">
              ¿Dónde está {geo.currentPrompt.name}?
            </h1>
            <p className="mt-2 text-xs text-slate-400">
              {geo.currentPrompt.kind === 'city' ? 'Ciudad' : 'País'} ·{' '}
              {geo.currentPrompt.categoryLabel}
            </p>
          </div>
        )}

        {/* ================= FASE REVEAL ================= */}
        {geo.phase === 'REVEAL' && geo.currentPrompt && (
          <div className="flex flex-1 flex-col justify-center space-y-4">
            <div
              className={`rounded-2xl border p-5 text-center ${
                myRoundResult && myRoundResult.pointsEarned >= 3000
                  ? 'border-emerald-400/50 bg-emerald-500/10'
                  : 'border-white/15 bg-[#121620]'
              }`}
            >
              <p className="text-xs font-semibold text-emerald-300">
                {geo.currentPrompt.kind === 'city'
                  ? `${geo.currentPrompt.name}, ${geo.currentPrompt.countryName ?? ''}`
                  : geo.currentPrompt.name}
              </p>

              <p className="mt-2 font-mono text-3xl font-bold text-slate-50 tabular-nums">
                +{(myRoundResult?.pointsEarned ?? 0).toLocaleString('es-AR')} pts
              </p>

              <p className="mt-1.5 text-sm text-slate-300">
                {!myRoundResult?.answered
                  ? 'No ubicaste marcador a tiempo en esta ronda'
                  : myRoundResult.insideTargetCountry && geo.currentPrompt.kind === 'country'
                    ? '¡Pinchaste exactamente dentro de sus fronteras!'
                    : `Distancia: ${formatDistanceKm(myRoundResult.distanceKm)}`}
              </p>

              {myRoundResult?.answered && myRoundResult.guessCountryName && (
                <p className="mt-1 text-xs text-slate-400">
                  Tu marcador cayó en: {myRoundResult.guessCountryName}
                </p>
              )}
            </div>

            <RoundLeaderboard
              compact
              title="Clasificación acumulada"
              subtitle={`Ronda ${geo.currentRoundIndex + 1} de ${geo.totalRounds}`}
              accent="emerald"
              remainingSec={remainingSec}
              progressPct={progressPct}
              nextLabel={
                geo.currentRoundIndex >= geo.totalRounds - 1
                  ? 'Ver podio final'
                  : 'Siguiente ronda'
              }
              highlightPlayerId={currentPlayer.id}
              onNextPhase={currentPlayer.isHost ? onNextPhase : undefined}
              entries={geo.standings.map((row) => ({
                playerId: row.playerId,
                nickname: row.nickname,
                colorHex: row.colorHex,
                emblem: row.emblem,
                connected: row.connected,
                rank: row.rank,
                rankDelta: row.rankDelta,
                roundPoints: row.lastRoundPoints,
                totalScore: row.score,
                metaText:
                  row.lastInsideCountry && geo.currentPrompt?.kind === 'country'
                    ? 'Dentro del país'
                    : row.lastDistanceKm !== null
                      ? formatDistanceKm(row.lastDistanceKm)
                      : 'Sin pin',
              }))}
            />
          </div>
        )}

        {/* ================= FASE LEADERBOARD ================= */}
        {geo.phase === 'LEADERBOARD' && (
          <div className="flex flex-1 flex-col justify-center space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#121620] p-6 text-center">
              <p className="text-xs font-semibold text-emerald-400">Tu posición actual</p>
              <p className="mt-2 font-mono text-5xl font-bold text-slate-50 tabular-nums">
                #{myStanding?.rank ?? '—'}
              </p>
              <p className="mt-2 font-mono text-lg font-bold text-emerald-300 tabular-nums">
                {(myStanding?.score ?? 0).toLocaleString('es-AR')} pts
              </p>
              {myStanding?.lastDistanceKm !== null && myStanding?.lastDistanceKm !== undefined && (
                <p className="mt-1 text-xs text-slate-400 tabular-nums">
                  Última distancia: {formatDistanceKm(myStanding.lastDistanceKm)}
                </p>
              )}
            </div>

            {currentPlayer.isHost && (
              <button
                type="button"
                onClick={onNextPhase}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-sm font-bold text-[#090B10] cursor-pointer"
              >
                <span>Siguiente ronda</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* ================= FASE PODIUM ================= */}
        {geo.phase === 'PODIUM' && (
          <div className="flex flex-1 flex-col justify-center space-y-4">
            <div className="rounded-2xl border border-emerald-400/35 bg-[#121620] p-6 text-center">
              <Trophy className="mx-auto h-8 w-8 text-amber-400" />
              <p className="mt-2 text-xs font-semibold text-emerald-400">Resultado final</p>
              <h1 className="mt-1 font-display text-3xl font-bold text-slate-50">
                Puesto #{myStanding?.rank ?? '—'}
              </h1>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-100 tabular-nums">
                {(myStanding?.score ?? 0).toLocaleString('es-AR')} pts
              </p>
              <p className="mt-2 text-xs text-slate-400 tabular-nums">
                {myStanding?.answeredCount ?? 0}/{geo.totalRounds} rondas · Prom.{' '}
                {formatDistanceKm(myStanding?.avgDistanceKm ?? null)}
              </p>
            </div>

            {geo.standings.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#121620] p-4">
                <div className="mb-2.5 flex items-center gap-2">
                  <Compass className="h-4 w-4 text-emerald-400" />
                  <p className="text-xs font-semibold text-slate-300">Tabla final</p>
                </div>
                <ul className="space-y-2">
                  {geo.standings.map((row) => (
                    <li
                      key={row.playerId}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${
                        row.playerId === currentPlayer.id
                          ? 'border border-emerald-400/40 bg-emerald-400/10'
                          : 'bg-[#090B10]'
                      }`}
                    >
                      <span className="truncate font-semibold text-slate-100">
                        #{row.rank} {row.nickname}
                      </span>
                      <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                        {row.score.toLocaleString('es-AR')} pts
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {currentPlayer.isHost && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onPlayAgain(true)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-sm font-bold text-[#090B10] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Jugar otra partida (sin repetir)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPlayAgain(false)}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-4 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <Sliders className="h-4 w-4" />
                  <span>Cambiar configuración</span>
                </button>
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-4 py-2.5 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Volver al lobby</span>
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
