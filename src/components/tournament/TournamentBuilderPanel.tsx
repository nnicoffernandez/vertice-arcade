import {
  ArrowDown,
  ArrowUp,
  Info,
  Play,
  Plus,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getGameCatalog } from '../../shared/gameRegistry.ts';
import {
  getTournamentGameAdapter,
  TOURNAMENT_SCORING_OPTIONS,
} from '../../shared/tournament/scoring.ts';
import type {
  TournamentPublicState,
  TournamentScoringMode,
} from '../../shared/tournament/types.ts';

interface TournamentBuilderPanelProps {
  tournament: TournamentPublicState | null;
  playerCount: number;
  canControl: boolean;
  compact?: boolean;
  onOpenBuilder: (payload?: {
    name?: string;
    gameIds?: string[];
    scoringMode?: TournamentScoringMode;
  }) => void;
  onUpdateConfig: (payload: {
    name?: string;
    gameIds?: string[];
    scoringMode?: TournamentScoringMode;
  }) => void;
  onStartTournament: () => void;
  onCloseTournament: () => void;
}

export function TournamentBuilderPanel({
  tournament,
  playerCount,
  canControl,
  compact = false,
  onOpenBuilder,
  onUpdateConfig,
  onStartTournament,
  onCloseTournament,
}: TournamentBuilderPanelProps) {
  const playableGames = getGameCatalog().filter((g) => g.availability === 'PLAYABLE');
  const [nameDraft, setNameDraft] = useState(tournament?.name ?? 'Copa Vértice Arcade');

  useEffect(() => {
    if (tournament?.name) {
      setNameDraft(tournament.name);
    }
  }, [tournament?.name]);

  if (!tournament || tournament.phase !== 'CONFIGURING') {
    return (
      <div className="rounded-2xl border border-amber-400/25 bg-[#121620] p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/15 text-amber-300">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                TORNEOS · COPA MULTIJUEGO
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-slate-50 sm:text-xl">
                Encadená varios juegos en esta misma sala
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-400 sm:text-sm">
                Elegí el orden de las pruebas, acumulá puntaje normalizado entre géneros y definí al
                campeón en un podio final con todos los jugadores conectados ({playerCount}).
              </p>
            </div>
          </div>

          {canControl ? (
            <button
              type="button"
              onClick={() => onOpenBuilder()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-bold text-[#090B10] hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trophy className="h-4 w-4" />
              <span>Crear torneo</span>
            </button>
          ) : (
            <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
              Solo el anfitrión crea el torneo
            </span>
          )}
        </div>
      </div>
    );
  }

  const queueIds = tournament.queue.map((slot) => slot.gameId);
  const selectedRule =
    TOURNAMENT_SCORING_OPTIONS.find((opt) => opt.id === tournament.scoringMode) ??
    TOURNAMENT_SCORING_OPTIONS[0];

  const blockingSlot = tournament.queue.find((slot) => slot.minPlayers > playerCount);
  const canStart = tournament.queue.length > 0 && !blockingSlot;

  const handleAddGame = (gameId: string) => {
    onUpdateConfig({ gameIds: [...queueIds, gameId] });
  };

  const handleRemoveSlot = (index: number) => {
    if (queueIds.length <= 1) {
      return;
    }
    const next = queueIds.filter((_, i) => i !== index);
    onUpdateConfig({ gameIds: next });
  };

  const handleMoveSlot = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= queueIds.length) {
      return;
    }
    const next = [...queueIds];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onUpdateConfig({ gameIds: next });
  };

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed.length >= 2 && trimmed !== tournament.name) {
      onUpdateConfig({ name: trimmed });
    }
  };

  return (
    <div className="rounded-2xl border border-amber-400/40 bg-[#121620] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <Trophy className="h-5 w-5 text-amber-400" />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              TORNEOS · CONFIGURACIÓN EN VIVO
            </p>
            <h2 className="font-display text-lg font-bold text-slate-50 sm:text-xl">
              Armá la copa de la sala
            </h2>
          </div>
        </div>

        {canControl && (
          <button
            type="button"
            onClick={onCloseTournament}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#090B10] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-rose-400/40 hover:text-rose-200 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Cancelar torneo</span>
          </button>
        )}
      </div>

      {!canControl ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm font-semibold text-slate-100">{tournament.name}</p>
          <p className="text-xs text-slate-400">
            El anfitrión está eligiendo el orden de juegos ({tournament.queue.length} pruebas).
          </p>
          <div className="space-y-2">
            {tournament.queue.map((slot, idx) => (
              <div
                key={slot.slotId}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#090B10] px-3.5 py-2.5 text-xs"
              >
                <span className="font-medium text-slate-200">
                  <span className="mr-2 font-mono text-amber-400 tabular-nums">#{idx + 1}</span>
                  {slot.title}
                </span>
                <span className="text-slate-400">{slot.genreLabel}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className={`mt-5 grid grid-cols-1 gap-6 ${compact ? '' : 'lg:grid-cols-12'}`}>
          <div className={compact ? 'space-y-4' : 'space-y-5 lg:col-span-6'}>
            <div>
              <label
                htmlFor="tournament-name-input"
                className="block text-xs font-semibold text-slate-300"
              >
                Nombre del torneo
              </label>
              <input
                id="tournament-name-input"
                type="text"
                maxLength={42}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#090B10] px-3.5 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-300">
                Agregar juegos al programa ({playableGames.length} disponibles)
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {playableGames.map((game) => {
                  const needsMore = game.minPlayers > playerCount;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => handleAddGame(game.id)}
                      className="flex min-h-[52px] items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#090B10] px-3.5 py-2 text-left hover:border-amber-400/50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-100">
                          {game.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          {game.genreLabel}
                          {needsMore ? ` · Mín ${game.minPlayers} jug.` : ''}
                        </p>
                      </div>
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
                        <Plus className="h-4 w-4" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-300">Sistema de puntuación</p>
              <div className="mt-2 grid grid-cols-1 gap-2">
                {TOURNAMENT_SCORING_OPTIONS.map((opt) => {
                  const selected = tournament.scoringMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateConfig({ scoringMode: opt.id })}
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-amber-400 bg-[#181E2B]'
                          : 'border-white/10 bg-[#090B10] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-100">{opt.title}</span>
                        <span
                          className={`text-[11px] font-semibold ${
                            selected ? 'text-amber-400' : 'text-slate-500'
                          }`}
                        >
                          {selected ? 'Activo' : 'Elegir'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{opt.subtitle}</p>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-white/10 bg-[#090B10] p-3 text-[11px] leading-relaxed text-slate-400">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{selectedRule.ruleSummary}</span>
              </div>
            </div>
          </div>

          <div className={compact ? 'space-y-4' : 'flex flex-col justify-between space-y-4 lg:col-span-6'}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-300">
                  Orden de pruebas del torneo
                </p>
                <span className="font-mono text-xs text-amber-400 tabular-nums">
                  {tournament.queue.length}{' '}
                  {tournament.queue.length === 1 ? 'prueba' : 'pruebas'}
                </span>
              </div>

              <div className="mt-2 space-y-2 max-h-[320px] overflow-y-auto pr-1">
                {tournament.queue.map((slot, idx) => {
                  const adapter = getTournamentGameAdapter(slot.gameId);
                  const insufficient = slot.minPlayers > playerCount;
                  return (
                    <div
                      key={slot.slotId}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                        insufficient
                          ? 'border-rose-400/40 bg-rose-500/10'
                          : 'border-white/10 bg-[#090B10]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 font-mono text-xs font-bold text-amber-300 tabular-nums">
                            {idx + 1}
                          </span>
                          <p className="truncate text-sm font-semibold text-slate-100">
                            {slot.title}
                          </p>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-slate-400">
                          {adapter.summaryRule}
                        </p>
                        {insufficient && (
                          <p className="mt-1 text-[11px] font-semibold text-rose-300">
                            Requiere al menos {slot.minPlayers} jugadores en la sala.
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveSlot(idx, -1)}
                          aria-label={`Subir ${slot.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#121620] text-slate-300 hover:border-white/30 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === tournament.queue.length - 1}
                          onClick={() => handleMoveSlot(idx, 1)}
                          aria-label={`Bajar ${slot.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#121620] text-slate-300 hover:border-white/30 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={tournament.queue.length <= 1}
                          onClick={() => handleRemoveSlot(idx)}
                          aria-label={`Quitar ${slot.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#121620] text-rose-300 hover:border-rose-400/50 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-white/10 pt-4">
              {blockingSlot && (
                <p className="mb-3 text-xs font-medium text-rose-300">
                  {blockingSlot.title} necesita al menos {blockingSlot.minPlayers} jugadores en sala
                  (ahora hay {playerCount}).
                </p>
              )}
              <button
                type="button"
                disabled={!canStart}
                onClick={onStartTournament}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-[#090B10] hover:bg-amber-300 disabled:bg-white/10 disabled:text-slate-500 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Play className="h-4 w-4" />
                <span>
                  Iniciar Torneo ({tournament.queue.length}{' '}
                  {tournament.queue.length === 1 ? 'juego' : 'juegos'})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
