import {
  Award,
  CheckCircle2,
  Crown,
  Flag,
  LogOut,
  Play,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { PlayerAvatarBadge } from '../components/PlayerAvatarBadge.tsx';
import { TOURNAMENT_SCORING_OPTIONS } from '../shared/tournament/scoring.ts';
import type { TournamentPublicState } from '../shared/tournament/types.ts';
import type { RoomState } from '../shared/types.ts';

interface TournamentTvViewProps {
  room: RoomState;
  tournament: TournamentPublicState;
  actionError?: string | null;
  onNextGame: () => void;
  onFinishEarly: () => void;
  onNewTournament: () => void;
  onReturnToLobby: () => void;
}

export function TournamentTvView({
  room,
  tournament,
  actionError,
  onNextGame,
  onFinishEarly,
  onNewTournament,
  onReturnToLobby,
}: TournamentTvViewProps) {
  const scoringInfo =
    TOURNAMENT_SCORING_OPTIONS.find((o) => o.id === tournament.scoringMode) ??
    TOURNAMENT_SCORING_OPTIONS[0];
  const lastEntry = tournament.history[tournament.history.length - 1] ?? null;
  const nextSlot =
    tournament.phase === 'BETWEEN_GAMES'
      ? tournament.queue[tournament.currentSlotIndex + 1] ?? null
      : null;

  const isPodium = tournament.phase === 'PODIUM';
  const standings = tournament.standings;
  const champion = standings[0] ?? null;

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-50">
      <header className="border-b border-white/10 bg-[#0C0F16]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/30">
              <Trophy className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                Torneo en Sala {room.code} · {scoringInfo.title}
              </p>
              <h1 className="truncate font-display text-lg font-bold text-slate-50">
                {tournament.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="rounded-lg border border-white/10 bg-[#121620] px-3 py-1.5 font-mono text-xs font-semibold text-slate-200 tabular-nums">
              {tournament.completedGamesCount} / {tournament.totalGamesCount} pruebas
            </span>
            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-[#121620] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-white/30 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Volver al lobby</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {actionError && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {actionError}
          </div>
        )}

        {isPodium ? (
          <div className="space-y-8">
            <section className="rounded-3xl border border-amber-400/30 bg-[#121620] p-6 sm:p-8">
              <div className="text-center">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
                  <Crown className="h-4 w-4" />
                  <span>Podio Final del Torneo</span>
                </p>
                <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-slate-50 sm:text-4xl">
                  {champion
                    ? standings.length === 1
                      ? `${champion.nickname} completó la copa`
                      : `¡${champion.nickname} se corona campeón!`
                    : 'Torneo finalizado'}
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  {tournament.completedGamesCount}{' '}
                  {tournament.completedGamesCount === 1 ? 'juego disputado' : 'juegos disputados'} ·{' '}
                  {standings.length}{' '}
                  {standings.length === 1 ? 'participante' : 'participantes'}
                </p>
              </div>

              {/* Podio adaptativo a 1, 2 o 3+ jugadores */}
              {standings.length === 1 && champion && (
                <div className="mx-auto mt-8 max-w-md rounded-2xl border border-amber-400/50 bg-[#181E2B] p-6 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-400 text-[#090B10]">
                    <Trophy className="h-6 w-6" />
                  </div>
                  <div className="mt-4 flex justify-center">
                    <PlayerAvatarBadge
                      nickname={champion.nickname}
                      colorHex={champion.colorHex}
                      emblem={champion.emblem}
                      size="lg"
                    />
                  </div>
                  <p className="mt-3 font-display text-2xl font-bold text-slate-50">
                    {champion.nickname}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-amber-300 tabular-nums">
                    {champion.totalPoints.toLocaleString('es-AR')} pts
                  </p>
                  <p className="mt-1 text-xs text-slate-400 tabular-nums">
                    {champion.gamesPlayed} pruebas completadas · Mejor marca:{' '}
                    {champion.bestGamePoints} pts
                  </p>
                </div>
              )}

              {standings.length === 2 && (
                <div className="mx-auto mt-8 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
                  {standings.slice(0, 2).map((row, idx) => {
                    const isFirst = idx === 0;
                    return (
                      <div
                        key={row.playerId}
                        className={`flex flex-col items-center rounded-2xl border p-6 text-center ${
                          isFirst
                            ? 'border-amber-400/60 bg-[#181E2B]'
                            : 'border-slate-400/30 bg-[#0E121B]'
                        }`}
                      >
                        <span
                          className={`font-mono text-xs font-bold uppercase tracking-wider ${
                            isFirst ? 'text-amber-300' : 'text-slate-300'
                          }`}
                        >
                          {isFirst ? '1.º Puesto · Campeón' : '2.º Puesto · Subcampeón'}
                        </span>
                        <div className="mt-3">
                          <PlayerAvatarBadge
                            nickname={row.nickname}
                            colorHex={row.colorHex}
                            emblem={row.emblem}
                            size="lg"
                          />
                        </div>
                        <p className="mt-3 font-display text-xl font-bold text-slate-50">
                          {row.nickname}
                        </p>
                        <p
                          className={`mt-1 font-mono text-2xl font-extrabold tabular-nums ${
                            isFirst ? 'text-amber-300' : 'text-slate-200'
                          }`}
                        >
                          {row.totalPoints.toLocaleString('es-AR')} pts
                        </p>
                        <p className="mt-1 text-xs text-slate-400 tabular-nums">
                          {row.winsCount} {row.winsCount === 1 ? 'victoria' : 'victorias'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {standings.length >= 3 && (
                <div className="mx-auto mt-8 grid max-w-4xl grid-cols-1 items-end gap-4 md:grid-cols-3">
                  {/* Orden visual clásico: 2.º izquierda, 1.º centro elevado, 3.º derecha */}
                  {[standings[1], standings[0], standings[2]].map((row, visualIdx) => {
                    const place = visualIdx === 1 ? 1 : visualIdx === 0 ? 2 : 3;
                    const borderClass =
                      place === 1
                        ? 'border-amber-400/70 bg-[#181E2B] md:min-h-[250px]'
                        : place === 2
                          ? 'border-slate-300/35 bg-[#0F141F] md:min-h-[215px]'
                          : 'border-amber-700/45 bg-[#0E121B] md:min-h-[195px]';
                    const medalText =
                      place === 1
                        ? '1.º · CAMPEÓN'
                        : place === 2
                          ? '2.º · PLATA'
                          : '3.º · BRONCE';
                    const textAccent =
                      place === 1
                        ? 'text-amber-300'
                        : place === 2
                          ? 'text-slate-200'
                          : 'text-amber-500';

                    return (
                      <div
                        key={row.playerId}
                        className={`flex flex-col items-center justify-center rounded-2xl border p-5 text-center ${borderClass}`}
                      >
                        <span className={`font-mono text-xs font-bold tracking-wider ${textAccent}`}>
                          {medalText}
                        </span>
                        <div className="mt-3">
                          <PlayerAvatarBadge
                            nickname={row.nickname}
                            colorHex={row.colorHex}
                            emblem={row.emblem}
                            size={place === 1 ? 'lg' : 'md'}
                          />
                        </div>
                        <p className="mt-3 truncate max-w-full font-display text-xl font-bold text-slate-50">
                          {row.nickname}
                        </p>
                        <p className={`mt-1 font-mono text-2xl font-extrabold tabular-nums ${textAccent}`}>
                          {row.totalPoints.toLocaleString('es-AR')} pts
                        </p>
                        <p className="mt-1 text-xs text-slate-400 tabular-nums">
                          {row.winsCount} {row.winsCount === 1 ? 'victoria' : 'victorias'} · Mejor:{' '}
                          {row.bestGamePoints}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onNewTournament}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-bold text-[#090B10] hover:bg-amber-300 transition-colors cursor-pointer"
                >
                  <Trophy className="h-4 w-4" />
                  <span>Nuevo torneo en esta sala</span>
                </button>
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/15 bg-[#090B10] px-6 py-3 text-sm font-semibold text-slate-200 hover:border-white/30 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Volver al lobby</span>
                </button>
              </div>
            </section>

            {/* Tabla completa + Desglose por juego */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="rounded-2xl border border-white/10 bg-[#121620] p-6 lg:col-span-6">
                <h3 className="font-display text-lg font-bold text-slate-50">
                  Clasificación final completa
                </h3>
                <div className="mt-4 space-y-2.5">
                  {standings.map((row) => (
                    <div
                      key={row.playerId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#090B10] px-4 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 font-mono text-sm font-bold text-amber-300 tabular-nums">
                          #{row.rank}
                        </span>
                        <PlayerAvatarBadge
                          nickname={row.nickname}
                          colorHex={row.colorHex}
                          emblem={row.emblem}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-100">
                            {row.nickname}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {row.winsCount} {row.winsCount === 1 ? 'victoria' : 'victorias'} ·{' '}
                            {row.gamesPlayed} pruebas
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-base font-bold text-slate-50 tabular-nums">
                        {row.totalPoints.toLocaleString('es-AR')} pts
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-white/10 bg-[#121620] p-6 lg:col-span-6">
                <h3 className="font-display text-lg font-bold text-slate-50">
                  Desglose por juego
                </h3>
                <div className="mt-4 space-y-3">
                  {tournament.history.map((entry) => (
                    <div
                      key={entry.matchId}
                      className="rounded-xl border border-white/10 bg-[#090B10] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-amber-300">
                          Prueba {entry.slotIndex + 1} · {entry.gameTitle}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {entry.playerResults.length} jug.
                        </span>
                      </div>
                      <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {entry.playerResults.map((res) => (
                          <div
                            key={`${entry.matchId}-${res.playerId}`}
                            className="flex items-center justify-between gap-2 rounded-lg bg-[#121620] px-2.5 py-1.5 text-xs"
                          >
                            <span className="truncate text-slate-200">
                              <span className="mr-1.5 font-mono text-slate-400 tabular-nums">
                                {res.rank}.º
                              </span>
                              {res.nickname}
                            </span>
                            <span className="font-mono font-semibold text-emerald-300 tabular-nums shrink-0">
                              +{res.pointsEarned}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <section className="space-y-6 lg:col-span-8">
              {lastEntry && (
                <div className="rounded-2xl border border-emerald-400/30 bg-[#121620] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Award className="h-5 w-5 text-emerald-300" />
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                          Prueba {lastEntry.slotIndex + 1} completada
                        </p>
                        <h2 className="font-display text-lg font-bold text-slate-50">
                          {lastEntry.gameTitle}
                        </h2>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {lastEntry.playerResults.slice(0, 3).map((res) => (
                        <span
                          key={res.playerId}
                          className="rounded-lg border border-white/10 bg-[#090B10] px-2.5 py-1 text-xs text-slate-200 tabular-nums"
                        >
                          {res.rank}.º {res.nickname} (+{res.pointsEarned})
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-xl font-bold text-slate-50">
                    Clasificación general
                  </h2>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    Acumulado en vivo
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  {standings.map((row) => (
                    <div
                      key={row.playerId}
                      className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 ${
                        row.rank === 1
                          ? 'border-amber-400/50 bg-[#181E2B]'
                          : 'border-white/10 bg-[#090B10]'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span
                          className={`w-8 font-mono text-base font-extrabold tabular-nums ${
                            row.rank === 1 ? 'text-amber-300' : 'text-slate-400'
                          }`}
                        >
                          #{row.rank}
                        </span>
                        <PlayerAvatarBadge
                          nickname={row.nickname}
                          colorHex={row.colorHex}
                          emblem={row.emblem}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-bold text-slate-100">
                              {row.nickname}
                            </p>
                            {!row.connected && (
                              <span
                                title="Jugador en reconexión"
                                className="inline-flex items-center gap-1 text-[11px] text-amber-300"
                              >
                                <WifiOff className="h-3 w-3" />
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {row.winsCount} {row.winsCount === 1 ? 'victoria' : 'victorias'} ·{' '}
                            {row.gamesPlayed} {row.gamesPlayed === 1 ? 'prueba' : 'pruebas'}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-lg font-extrabold text-slate-50 tabular-nums">
                          {row.totalPoints.toLocaleString('es-AR')} pts
                        </p>
                        <p className="font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                          +{row.lastGamePoints} último juego
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <aside className="space-y-6 lg:col-span-4">
              <div className="rounded-2xl border border-amber-400/35 bg-[#121620] p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Siguiente desafío
                </p>
                {nextSlot ? (
                  <>
                    <h3 className="mt-1 font-display text-2xl font-bold text-slate-50">
                      {nextSlot.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">{nextSlot.genreLabel}</p>
                    <button
                      type="button"
                      onClick={onNextGame}
                      className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-[#090B10] hover:bg-amber-300 transition-colors cursor-pointer"
                    >
                      <Play className="h-4 w-4" />
                      <span>Iniciar siguiente juego</span>
                    </button>
                  </>
                ) : null}

                {tournament.history.length > 0 && (
                  <button
                    type="button"
                    onClick={onFinishEarly}
                    className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#090B10] px-4 py-2 text-xs font-semibold text-slate-300 hover:border-white/30 cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>Cerrar torneo y ver podio</span>
                  </button>
                )}
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Programa del torneo
                </p>
                <div className="mt-3 space-y-2">
                  {tournament.queue.map((slot, idx) => {
                    const done = idx <= tournament.currentSlotIndex;
                    const isNext = idx === tournament.currentSlotIndex + 1;
                    return (
                      <div
                        key={slot.slotId}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                          isNext
                            ? 'border-amber-400/60 bg-[#181E2B] text-slate-100'
                            : done
                              ? 'border-emerald-400/20 bg-[#090B10] text-slate-400'
                              : 'border-white/10 bg-[#090B10] text-slate-300'
                        }`}
                      >
                        <span className="truncate font-medium">
                          <span className="mr-1.5 font-mono tabular-nums">#{idx + 1}</span>
                          {slot.title}
                        </span>
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        ) : isNext ? (
                          <span className="font-semibold text-amber-300 shrink-0">Sigue</span>
                        ) : (
                          <span className="text-slate-500 shrink-0">Pendiente</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
