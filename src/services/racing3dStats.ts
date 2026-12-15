import type {
  Racing3DPlayerPersistentStats,
  Racing3DStandingRow,
  Racing3DTrackId,
} from '../shared/racing3d/types.ts';

const STATS_STORAGE_KEY = 'vertice_arcade_racing3d_stats_v1';
const RECORDED_MATCHES_KEY = 'vertice_arcade_racing3d_recorded_matches_v1';

type StatsDictionary = Record<string, Racing3DPlayerPersistentStats>;

function normalizePlayerKey(nickname: string): string {
  return nickname.trim().toLowerCase().replace(/\s+/g, ' ');
}

function readStatsDict(): StatsDictionary {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as StatsDictionary) : {};
  } catch {
    return {};
  }
}

function writeStatsDict(dict: StatsDictionary): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(dict));
  } catch {
    // Ignorar errores de cuota de almacenamiento
  }
}

function readRecordedMatches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECORDED_MATCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

function markMatchRecorded(matchId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const list = readRecordedMatches();
    if (!list.includes(matchId)) {
      const next = [matchId, ...list].slice(0, 40);
      window.localStorage.setItem(RECORDED_MATCHES_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignorar errores de cuota
  }
}

export function getPlayerRacing3dStats(
  nickname: string,
): Racing3DPlayerPersistentStats | null {
  const key = normalizePlayerKey(nickname);
  if (!key) return null;
  const dict = readStatsDict();
  return dict[key] ?? null;
}

export function getAllRacing3dStats(): Racing3DPlayerPersistentStats[] {
  const dict = readStatsDict();
  return Object.values(dict).sort((a, b) => b.wins - a.wins || b.racesPlayed - a.racesPlayed);
}

export function recordRacing3dMatchResults(
  matchId: string,
  trackId: Racing3DTrackId,
  standings: readonly Racing3DStandingRow[],
): StatsDictionary {
  const dict = readStatsDict();
  if (!matchId || standings.length === 0) return dict;

  const already = readRecordedMatches();
  if (already.includes(matchId)) {
    return dict;
  }

  for (const row of standings) {
    const key = normalizePlayerKey(row.nickname);
    if (!key) continue;

    const existing = dict[key] ?? {
      playerKey: key,
      nickname: row.nickname,
      racesPlayed: 0,
      wins: 0,
      podiums: 0,
      totalDriftBoosts: 0,
      totalDistanceKm: 0,
      bestSpeedKmh: 0,
      bestLapByTrack: {},
      updatedAt: Date.now(),
    };

    const prevBestTrackLap = existing.bestLapByTrack[trackId];
    const nextBestTrackLap =
      row.bestLapMs !== null &&
      (prevBestTrackLap === undefined || row.bestLapMs < prevBestTrackLap)
        ? row.bestLapMs
        : prevBestTrackLap;

    dict[key] = {
      playerKey: key,
      nickname: row.nickname,
      racesPlayed: existing.racesPlayed + 1,
      wins: existing.wins + (row.rank === 1 ? 1 : 0),
      podiums: existing.podiums + (row.rank <= 3 ? 1 : 0),
      totalDriftBoosts: existing.totalDriftBoosts + row.driftBoosts,
      totalDistanceKm: Number((existing.totalDistanceKm + row.distanceMeters / 1000).toFixed(2)),
      bestSpeedKmh: Math.max(existing.bestSpeedKmh, row.topSpeedKmh),
      bestLapByTrack: {
        ...existing.bestLapByTrack,
        ...(nextBestTrackLap !== undefined ? { [trackId]: nextBestTrackLap } : {}),
      },
      updatedAt: Date.now(),
    };
  }

  writeStatsDict(dict);
  markMatchRecorded(matchId);
  return dict;
}
