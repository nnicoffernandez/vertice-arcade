export type DrawCategoryId =
  | 'animals'
  | 'everyday-objects'
  | 'food-drinks'
  | 'sports'
  | 'professions'
  | 'places'
  | 'transport'
  | 'nature'
  | 'movies-characters'
  | 'actions'
  | 'hard-objects'
  | 'concepts-situations';

export type DrawDifficulty = 'easy' | 'medium' | 'hard';
export type DrawDifficultySetting = 'mixta' | DrawDifficulty;

export type DrawTimerSec = 45 | 60 | 75 | 90 | 120;
export type DrawRoundCount = 4 | 6 | 8 | 10 | 12;

export type DrawMatchPhase =
  | 'SETUP'
  | 'WORD_CHOICE'
  | 'DRAWING'
  | 'REVEAL'
  | 'LEADERBOARD'
  | 'PODIUM';

export type DrawTool = 'brush' | 'eraser';
export type DrawBrushWidth = 5 | 12 | 24;

export type DrawPoint = [number, number];

export interface DrawStroke {
  id: string;
  tool: DrawTool;
  color: string;
  width: number;
  points: DrawPoint[];
  completed: boolean;
}

export interface DrawConfig {
  roundCount: DrawRoundCount;
  timePerRoundSec: DrawTimerSec;
  difficulty: DrawDifficultySetting;
  categories: DrawCategoryId[];
  avoidRepeats: boolean;
}

export interface DrawWordEntry {
  id: string;
  word: string;
  category: DrawCategoryId;
  difficulty: DrawDifficulty;
  synonyms: string[];
}

export interface DrawWordChoiceOption {
  id: string;
  word: string;
  category: DrawCategoryId;
  categoryLabel: string;
  difficulty: DrawDifficulty;
}

export interface DrawRoundGuesserResult {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  order: number;
  pointsEarned: number;
  responseMs: number;
}

export interface DrawRoundSummary {
  roundIndex: number;
  drawerPlayerId: string;
  drawerNickname: string;
  drawerColorHex: string;
  word: string;
  synonyms: string[];
  category: DrawCategoryId;
  categoryLabel: string;
  difficulty: DrawDifficulty;
  drawerPointsEarned: number;
  endReason: 'ALL_GUESSED' | 'TIME_UP' | 'DRAWER_LEFT' | 'HOST_SKIPPED';
  guessers: DrawRoundGuesserResult[];
  nonGuesserIds: string[];
}

export interface DrawStandingRow {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  score: number;
  lastRoundPoints: number;
  wordsGuessed: number;
  drawerSuccesses: number;
  fastestGuessMs: number | null;
  hasDrawnCount: number;
  rank: number;
  rankDelta: number;
}

export interface DrawPublicState {
  matchId: string;
  phase: DrawMatchPhase;
  config: DrawConfig;
  currentRoundIndex: number;
  totalRounds: number;
  drawerPlayerId: string | null;
  drawerNickname: string | null;
  drawerColorHex: string | null;
  drawerEmblem: string | null;
  drawerConnected: boolean;
  activeCategoryLabel: string | null;
  activeDifficulty: DrawDifficulty | null;
  guessedPlayerIds: string[];
  guessedOrder: DrawRoundGuesserResult[];
  totalEligibleGuessers: number;
  revealedWord: string | null;
  revealedSynonyms: string[];
  lastRoundSummary: DrawRoundSummary | null;
  canvasRevision: number;
  canUndo: boolean;
  canRedo: boolean;
  strokeCount: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  serverNow: number;
  standings: DrawStandingRow[];
  poolAvailableCount: number;
  minPlayersRequired: number;
}

export interface DrawGuessFeedback {
  id: number;
  accepted: boolean;
  text: string;
  pointsEarned?: number;
  order?: number;
}

export interface DrawPrivateState {
  matchId: string;
  roundIndex: number;
  role: 'DRAWER' | 'GUESSER' | 'SPECTATOR';
  wordChoices: DrawWordChoiceOption[] | null;
  chosenWord: string | null;
  chosenSynonyms: string[];
  hasGuessed: boolean;
  guessOrder: number | null;
  pointsEarned: number;
  feedback: DrawGuessFeedback | null;
}

export interface DrawCanvasSyncPayload {
  matchId: string;
  roundIndex: number;
  revision: number;
  strokes: DrawStroke[];
  canUndo: boolean;
  canRedo: boolean;
}

export interface DrawStrokeStartPayload {
  matchId: string;
  roundIndex: number;
  strokeId: string;
  tool: DrawTool;
  color: string;
  width: number;
  point: DrawPoint;
}

export interface DrawStrokeAppendPayload {
  matchId: string;
  roundIndex: number;
  strokeId: string;
  startIndex?: number;
  points: DrawPoint[];
}

export interface DrawStrokeEndPayload {
  matchId: string;
  roundIndex: number;
  strokeId: string;
}

export interface DrawCanvasActionPayload {
  matchId: string;
  roundIndex: number;
}

export interface DrawStrokeStartBroadcast {
  matchId: string;
  roundIndex: number;
  revision: number;
  stroke: DrawStroke;
}

export interface DrawStrokeAppendBroadcast {
  matchId: string;
  roundIndex: number;
  revision: number;
  strokeId: string;
  startIndex: number;
  points: DrawPoint[];
}

export interface DrawStrokeEndBroadcast {
  matchId: string;
  roundIndex: number;
  revision: number;
  strokeId: string;
}
