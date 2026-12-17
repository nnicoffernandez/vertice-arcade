import { Crown, Flag, LogOut, Play, Trophy } from 'lucide-react';
import { PlayerAvatarBadge } from '../PlayerAvatarBadge.tsx';
import type { TournamentPublicState } from '../../shared/tournament/types.ts';
import type { Player } from '../../shared/types.ts';

interface MobileTournamentViewProps {
  roomCode: string;
  currentPlayer: Player;
  tournament: TournamentPublicState;
  actionError?: string | null;
  onNextGame: () => void;
  onFinishEarly: () => void;
  onNewTournament: () => void;
  onReturnToLobby: () => void;
}

export function MobileTournamentView({
  roomCode,
  currentPlayer,
  tournament,
  actionError,
  onNextGame,
  onFinishEarly,
  onNewTournament,
  onReturnToLobby,
}: MobileTournamentViewProps) {
  const myRow = tournament.standings.find((s) => s.playerId === currentPlayer.id) ?? null;
  const isPodium = tournament.phase === 'PODIUM';
  const nextSlot =
    tournament.phase === 'BETWEEN_GAMES'
      ? tournament.queue[tournament.currentSlotIndex + 1] ?? null
      : null;
  const champion = tournament.standings[0] ?? null;

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-50 touch-safe">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0C0F16]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="truncate font-display text-sm font-bold text-slate-100">
              {tournament.name}
            </span>
          </div>
          <span className="font-mono text-xs text-amber-300 tabular-nums shrink-0">
            {roomCode} · {tournament.completedGamesCount}/{tournament.totalGamesCount}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            {actionError}
          </div>
        )}

        {isPodium && champion && (
          <section className="rounded-2xl border border-amber-400/50 bg-[#181E2B] p-5 text-center">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <Crown className="h-4 w-4" />
              <span>Podio Final</span>
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-extrabold text-slate-50">
              {champion.playerId === currentPlayer.id
                ? '¡Sos el campeón del torneo!'
                : `Campeón: ${champion.nickname}`}
            </h1>
            <p className="mt-1 font-mono text-lg font-bold text-amber-300 tabular-nums">
              {champion.totalPoints.toLocaleString('es-AR')} pts
            </p>
          </section>
        )}

        {myRow && (
          <section className="rounded-2xl border border-white/10 bg-[#121620] p-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatarBadge
                  nickname={myRow.nickname}
                  colorHex={myRow.colorHex}
                  emblem={myRow.emblem}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="text-xs text-slate-400">Tu posición general</p>
                  <p className="font-display text-xl font-bold text-slate-50 tabular-nums">
                    #{myRow.rank} de {tournament.standings.length}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-xl font-extrabold text-amber-300 tabular-nums">
                  {myRow.totalPoints.toLocaleString('es-AR')} pts
                </p>
                {!isPodium && (
                  <p className="font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                    +{myRow.lastGamePoints} último
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {currentPlayer.isHost ? (
          <section className="rounded-2xl border border-amber-400/35 bg-[#121620] p-5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Control de anfitrión
            </p>
            {!isPodium && nextSlot ? (
              <>
                <button
                  type="button"
                  onClick={onNextGame}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-[#090B10] cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  <span>Iniciar siguiente: {nextSlot.title}</span>
                </button>
                {tournament.history.length > 0 && (
                  <button
                    type="button"
                    onClick={onFinishEarly}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#090B10] px-4 py-2.5 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>Terminar y mostrar podio</span>
                  </button>
                )}
              </>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={onNewTournament}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-[#090B10] cursor-pointer"
                >
                  <Trophy className="h-4 w-4" />
                  <span>Nuevo torneo</span>
                </button>
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#090B10] px-4 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Volver al lobby</span>
                </button>
              </div>
            )}
          </section>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#121620] px-4 py-3 text-center text-xs text-slate-300">
            {!isPodium && nextSlot
              ? `Siguiente prueba: ${nextSlot.title}. Esperando al anfitrión...`
              : 'Torneo completado. Esperando al anfitrión...'}
          </div>
        )}

        <section className="rounded-2xl border border-white/10 bg-[#121620] p-5">
          <h2 className="font-display text-base font-bold text-slate-100">
            Clasificación general
          </h2>
          <div className="mt-3 space-y-2">
            {tournament.standings.map((row) => (
              <div
                key={row.playerId}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                  row.playerId === currentPlayer.id
                    ? 'border-amber-400/50 bg-[#181E2B]'
                    : 'border-white/10 bg-[#090B10]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 font-mono text-xs font-bold text-amber-300 tabular-nums">
                    #{row.rank}
                  </span>
                  <PlayerAvatarBadge
                    nickname={row.nickname}
                    colorHex={row.colorHex}
                    emblem={row.emblem}
                    size="sm"
                  />
                  <span className="truncate text-xs font-semibold text-slate-100">
                    {row.nickname}
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-slate-100 tabular-nums shrink-0">
                  {row.totalPoints.toLocaleString('es-AR')} pts
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
