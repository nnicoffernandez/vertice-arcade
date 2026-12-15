export type GeoPromptKind = 'city' | 'country';

export type GeoMode = 'mixed' | 'cities' | 'countries';

export type GeoDifficulty = 'easy' | 'medium' | 'hard';

export type GeoDifficultySetting = 'mixta' | GeoDifficulty;

export type GeoCategoryId =
  | 'capitals'
  | 'south-america'
  | 'north-central-america'
  | 'europe'
  | 'africa'
  | 'asia'
  | 'oceania'
  | 'islands'
  | 'famous-cities'
  | 'hard-cities'
  | 'small-countries'
  | 'world-geography';

export type GeoTimerSec = 15 | 30 | 45 | 60 | 90;

export type GeoRoundCount = 5 | 8 | 10 | 12 | 15;

export type GeoMatchPhase =
  | 'SETUP'
  | 'ROUND_INTRO'
  | 'GUESSING'
  | 'REVEAL'
  | 'LEADERBOARD'
  | 'PODIUM';

export interface GeoConfig {
  roundCount: GeoRoundCount;
  timePerRoundSec: GeoTimerSec;
  mode: GeoMode;
  difficulty: GeoDifficultySetting;
  categories: GeoCategoryId[];
  avoidRepeats: boolean;
}

export interface GeoLocationEntry {
  id: string;
  kind: GeoPromptKind;
  name: string;
  countryName: string;
  isoNumericId: string;
  lat: number;
  lon: number;
  continent: 'SA' | 'NA' | 'EU' | 'AF' | 'AS' | 'OC';
  difficulty: GeoDifficulty;
  categories: GeoCategoryId[];
  fact: string;
}

export interface GeoPublicPrompt {
  index: number;
  total: number;
  kind: GeoPromptKind;
  name: string;
  difficulty: GeoDifficulty;
  primaryCategory: GeoCategoryId;
  categoryLabel: string;
  categories: GeoCategoryId[];
  countryName: string | null;
  targetLat: number | null;
  targetLon: number | null;
  targetIsoId: string | null;
  fact: string | null;
}

export interface GeoPlayerAnswerReveal {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  answered: boolean;
  confirmed: boolean;
  guessLat: number | null;
  guessLon: number | null;
  guessCountryName: string | null;
  nearestTargetLat: number | null;
  nearestTargetLon: number | null;
  insideTargetCountry: boolean;
  distanceKm: number | null;
  pointsEarned: number;
  responseMs: number | null;
}

export interface GeoStandingRow {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  score: number;
  lastRoundPoints: number;
  lastDistanceKm: number | null;
  lastInsideCountry: boolean;
  answeredCount: number;
  exactCountryHits: number;
  bestDistanceKm: number | null;
  avgDistanceKm: number | null;
  rank: number;
  rankDelta: number;
}

export interface GeoPlayerPinState {
  roundIndex: number;
  lat: number;
  lon: number;
  confirmed: boolean;
}

export interface GeoPublicState {
  matchId: string;
  phase: GeoMatchPhase;
  config: GeoConfig;
  currentRoundIndex: number;
  totalRounds: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  serverNow: number;
  pinnedPlayerIds: string[];
  confirmedPlayerIds: string[];
  currentPrompt: GeoPublicPrompt | null;
  roundResults: GeoPlayerAnswerReveal[];
  standings: GeoStandingRow[];
  unseenBankRemaining: number;
  totalBankMatching: number;
}
