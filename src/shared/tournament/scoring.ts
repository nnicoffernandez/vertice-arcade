import type { CoopPublicState } from '../coop/types.ts';
import type { DrawPublicState } from '../draw/types.ts';
import type { GeoPublicState } from '../geo/types.ts';
import type { Golf3DPublicState } from '../golf3d/types.ts';
import type { KartPublicState } from '../karts/types.ts';
import type { Racing3DPublicState } from '../racing3d/types.ts';
import type { TriviaPublicState } from '../triviaTypes.ts';
import type {
  TournamentRawGameEntry,
  TournamentScoringMode,
  TournamentScoringOptionInfo,
} from './types.ts';

export interface TournamentRoomGamesSnapshot {
  trivia: TriviaPublicState | null;
  karts: KartPublicState | null;
  geo: GeoPublicState | null;
  draw: DrawPublicState | null;
  racing3d: Racing3DPublicState | null;
  golf3d: Golf3DPublicState | null;
  coop: CoopPublicState | null;
}

export interface TournamentGameAdapter {
  gameId: string;
  scoreType: 'points' | 'race-rank';
  summaryRule: string;
  extractFromRoomState: (
    room: TournamentRoomGamesSnapshot,
  ) => { matchId: string; entries: TournamentRawGameEntry[] } | null;
}

export const TOURNAMENT_SCORING_OPTIONS: readonly TournamentScoringOptionInfo[] = [
  {
    id: 'normalized-1000',
    title: 'Normalizado 0–1000 pts',
    subtitle: 'Recomendado para mezclar juegos distintos',
    ruleSummary:
      'Cada juego reparte hasta 1000 pts al 1.º puesto. En carreras puntúa la posición; en trivia, geografía y dibujo combina posición (50%) y proporción respecto al líder (50%).',
  },
  {
    id: 'podium-points',
    title: 'Podio F1 clásico (25–18–15)',
    subtitle: 'Puntaje fijo por ubicación final',
    ruleSummary:
      'Escala fija por posición final en cada juego: 1.º = 25, 2.º = 18, 3.º = 15, 4.º = 12, 5.º = 10, 6.º = 8, 7.º = 6, 8.º = 4 pts.',
  },
] as const;

const PODIUM_F1_TABLE = [25, 18, 15, 12, 10, 8, 6, 4] as const;

function formatDurationCompact(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) {
    return 'En pista';
  }
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(2).padStart(5, '0');
  return mins > 0 ? `${mins}:${secs}` : `${secs}s`;
}

const adapterRegistry = new Map<string, TournamentGameAdapter>();

export function registerTournamentGameAdapter(adapter: TournamentGameAdapter): void {
  adapterRegistry.set(adapter.gameId, adapter);
}

export function getTournamentGameAdapter(gameId: string): TournamentGameAdapter {
  const found = adapterRegistry.get(gameId);
  if (found) {
    return found;
  }
  return {
    gameId,
    scoreType: 'points',
    summaryRule: 'Puntaje normalizado por posición y rendimiento.',
    extractFromRoomState: () => null,
  };
}

export function getRegisteredTournamentAdapters(): readonly TournamentGameAdapter[] {
  return Array.from(adapterRegistry.values());
}

registerTournamentGameAdapter({
  gameId: 'vertice-racing',
  scoreType: 'race-rank',
  summaryRule: 'Por posición final en carrera y llegada a meta.',
  extractFromRoomState: (room) => {
    const state = room.racing3d;
    if (!state || state.phase !== 'PODIUM') {
      return null;
    }
    return {
      matchId: state.matchId,
      entries: state.standings.map((row) => ({
        playerId: row.playerId,
        rank: row.rank,
        rawScore: row.finishTimeMs ?? null,
        finished: row.finished,
        statLabel: row.finished
          ? formatDurationCompact(row.finishTimeMs)
          : `Vuelta ${row.lapReached}`,
      })),
    };
  },
});

registerTournamentGameAdapter({
  gameId: 'apex-karts',
  scoreType: 'race-rank',
  summaryRule: 'Por posición final en carrera de karts.',
  extractFromRoomState: (room) => {
    const state = room.karts;
    if (!state || state.phase !== 'PODIUM') {
      return null;
    }
    return {
      matchId: state.matchId,
      entries: state.standings.map((row) => ({
        playerId: row.playerId,
        rank: row.rank,
        rawScore: row.finishTimeMs ?? null,
        finished: row.finished,
        statLabel: row.finished
          ? formatDurationCompact(row.finishTimeMs)
          : `Vuelta ${row.lapReached}`,
      })),
    };
  },
});

registerTournamentGameAdapter({
  gameId: 'mente-maestra',
  scoreType: 'points',
  summaryRule: 'Combina posición final (50%) y puntaje proporcional al líder (50%).',
  extractFromRoomState: (room) => {
    const state = room.trivia;
    if (!state || state.phase !== 'PODIUM') {
      return null;
    }
    return {
      matchId: state.matchId,
      entries: state.standings.map((row) => ({
        playerId: row.playerId,
        rank: row.rank,
        rawScore: row.score,
        finished: true,
        statLabel: `${row.score.toLocaleString('es-AR')} pts · ${row.correctCount} aciertos`,
      })),
    };
  },
});

registerTournamentGameAdapter({
  gameId: 'vertice-geo',
  scoreType: 'points',
  summaryRule: 'Combina posición final (50%) y precisión acumulada respecto al líder (50%).',
  extractFromRoomState: (room) => {
    const state = room.geo;
    if (!state || state.phase !== 'PODIUM') {
      return null;
    }
    return {
      matchId: state.matchId,
      entries: state.standings.map((row) => ({
        playerId: row.playerId,
        rank: row.rank,
        rawScore: row.score,
        finished: true,
        statLabel:
          row.avgDistanceKm !== null
            ? `${row.score.toLocaleString('es-AR')} pts · ~${Math.round(row.avgDistanceKm)} km`
            : `${row.score.toLocaleString('es-AR')} pts`,
      })),
    };
  },
});

registerTournamentGameAdapter({
  gameId: 'vertice-draw',
  scoreType: 'points',
  summaryRule: 'Combina posición final (50%) y puntos por dibujos y aciertos (50%).',
  extractFromRoomState: (room) => {
    const state = room.draw;
    if (!state || state.phase !== 'PODIUM') {
      return null;
    }
    return {
      matchId: state.matchId,
      entries: state.standings.map((row) => ({
        playerId: row.playerId,
        rank: row.rank,
        rawScore: row.score,
        finished: true,
        statLabel: `${row.score.toLocaleString('es-AR')} pts · ${row.wordsGuessed} aciertos`,
      })),
    };
  },
});

registerTournamentGameAdapter({
  gameId: 'vertice-golf',
  scoreType: 'race-rank',
  summaryRule: 'Por posición final según menor cantidad de golpes totales.',
  extractFromRoomState: (room) => {
    const state = room.golf3d;
    if (!state || state.phase !== 'PODIUM') {
      return null;
    }
    return {
      matchId: state.matchId,
      entries: state.standings.map((row) => ({
        playerId: row.playerId,
        rank: row.rank,
        rawScore: row.totalStrokes,
        finished: true,
        statLabel: `${row.totalStrokes} golpes (${row.relativeToPar === 0 ? 'E' : row.relativeToPar > 0 ? `+${row.relativeToPar}` : row.relativeToPar})`,
      })),
    };
  },
});

registerTournamentGameAdapter({
  gameId: 'vertice-coop',
  scoreType: 'points',
  summaryRule: 'Por niveles superados en equipo y contribución cooperativa (llaves y puertas).',
  extractFromRoomState: (room) => {
    const state = room.coop;
    if (!state || state.phase !== 'PODIUM') {
      return null;
    }
    return {
      matchId: state.matchId,
      entries: state.standings.map((row) => ({
        playerId: row.playerId,
        rank: row.rank,
        rawScore: row.score,
        finished: true,
        statLabel: `${row.levelsCleared} niveles · ${row.keysCollected} llaves`,
      })),
    };
  },
});

/**
 * Calcula los puntos de torneo de manera justa y comparable entre juegos con escalas heterogéneas.
 */
export function computeTournamentGamePoints(params: {
  gameId: string;
  scoringMode: TournamentScoringMode;
  entries: readonly TournamentRawGameEntry[];
}): Map<string, number> {
  const { gameId, scoringMode, entries } = params;
  const result = new Map<string, number>();
  if (entries.length === 0) {
    return result;
  }

  const adapter = getTournamentGameAdapter(gameId);
  const sorted = [...entries].sort((a, b) => a.rank - b.rank);
  const total = sorted.length;

  const hasPositiveScore =
    adapter.scoreType === 'points' && sorted.some((entry) => (entry.rawScore ?? 0) > 0);
  const topScore =
    adapter.scoreType === 'points'
      ? Math.max(0, ...sorted.map((entry) => entry.rawScore ?? 0))
      : 0;

  if (scoringMode === 'podium-points') {
    for (const entry of sorted) {
      if (adapter.scoreType === 'points' && hasPositiveScore && (entry.rawScore ?? 0) <= 0) {
        result.set(entry.playerId, 0);
        continue;
      }
      const idx = Math.max(0, Math.min(PODIUM_F1_TABLE.length - 1, entry.rank - 1));
      let pts: number = PODIUM_F1_TABLE[idx];
      if (adapter.scoreType === 'race-rank' && entry.finished === false && total > 1) {
        pts = Math.max(1, Math.round(pts * 0.75));
      }
      result.set(entry.playerId, pts);
    }
    return result;
  }

  // Modo 'normalized-1000': todos los juegos operan en escala [0..1000]
  if (adapter.scoreType === 'race-rank') {
    for (const entry of sorted) {
      if (total === 1) {
        result.set(entry.playerId, entry.finished === false ? 400 : 1000);
        continue;
      }
      const rankRatio = (entry.rank - 1) / (total - 1);
      let pts = Math.round(1000 - rankRatio * 850);
      if (entry.finished === false) {
        pts = Math.round(pts * 0.75);
      }
      result.set(entry.playerId, Math.max(0, Math.min(1000, pts)));
    }
    return result;
  }

  // Juegos basados en puntos (Trivia, Geo, Draw, etc.)
  for (const entry of sorted) {
    const raw = Math.max(0, entry.rawScore ?? 0);
    if (!hasPositiveScore || raw <= 0 || topScore <= 0) {
      result.set(entry.playerId, 0);
      continue;
    }
    const rankComponent =
      total === 1 ? 1000 : 1000 - ((entry.rank - 1) / (total - 1)) * 800;
    const scoreRatioComponent = (raw / topScore) * 1000;
    const blended = Math.round(rankComponent * 0.5 + scoreRatioComponent * 0.5);
    result.set(entry.playerId, Math.max(1, Math.min(1000, blended)));
  }

  return result;
}
