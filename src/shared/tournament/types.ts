export type TournamentPhase = 'CONFIGURING' | 'IN_GAME' | 'BETWEEN_GAMES' | 'PODIUM';

export type TournamentScoringMode = 'normalized-1000' | 'podium-points';

export interface TournamentGameSlot {
  slotId: string;
  gameId: string;
  title: string;
  genreLabel: string;
  accentHex: string;
  minPlayers: number;
}

export interface TournamentRawGameEntry {
  playerId: string;
  rank: number;
  rawScore?: number | null;
  finished?: boolean;
  statLabel?: string;
}

export interface TournamentGamePlayerResult {
  playerId: string;
  nickname: string;
  colorHex: string;
  rank: number;
  rawScore: number | null;
  pointsEarned: number;
  statLabel: string;
}

export interface TournamentGameHistoryEntry {
  slotIndex: number;
  slotId: string;
  matchId: string;
  gameId: string;
  gameTitle: string;
  accentHex: string;
  completedAt: number;
  winnerPlayerIds: string[];
  playerResults: TournamentGamePlayerResult[];
}

export interface TournamentStandingRow {
  rank: number;
  playerId: string;
  nickname: string;
  colorId: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  totalPoints: number;
  lastGamePoints: number;
  gamesPlayed: number;
  winsCount: number;
  bestGamePoints: number;
  joinedAt: number;
}

export interface TournamentPublicState {
  tournamentId: string;
  name: string;
  phase: TournamentPhase;
  scoringMode: TournamentScoringMode;
  queue: TournamentGameSlot[];
  currentSlotIndex: number;
  completedGamesCount: number;
  totalGamesCount: number;
  activeMatchId: string | null;
  standings: TournamentStandingRow[];
  history: TournamentGameHistoryEntry[];
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
}

export interface TournamentScoringOptionInfo {
  id: TournamentScoringMode;
  title: string;
  subtitle: string;
  ruleSummary: string;
}
