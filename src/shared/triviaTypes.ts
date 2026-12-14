export type TriviaCategoryId =
  | 'historia'
  | 'geografia'
  | 'ciencia'
  | 'astronomia'
  | 'arte_literatura'
  | 'cine_musica'
  | 'tecnologia'
  | 'deportes';

export type TriviaDifficulty = 'media' | 'dificil' | 'experta';

export type TriviaDifficultySetting = 'mixta' | TriviaDifficulty;

export interface TriviaCategoryMeta {
  id: TriviaCategoryId;
  label: string;
  accentHex: string;
}

export const TRIVIA_CATEGORIES: readonly TriviaCategoryMeta[] = [
  { id: 'historia', label: 'Historia', accentHex: '#F59E0B' },
  { id: 'geografia', label: 'Geografía', accentHex: '#38BDF8' },
  { id: 'ciencia', label: 'Ciencia', accentHex: '#34D399' },
  { id: 'astronomia', label: 'Astronomía', accentHex: '#A78BFA' },
  { id: 'arte_literatura', label: 'Arte y Literatura', accentHex: '#FB7185' },
  { id: 'cine_musica', label: 'Cine y Música', accentHex: '#FB923C' },
  { id: 'tecnologia', label: 'Tecnología', accentHex: '#2DD4BF' },
  { id: 'deportes', label: 'Deportes', accentHex: '#A3E635' },
] as const;

export const TRIVIA_DIFFICULTY_LABELS: Record<TriviaDifficulty, string> = {
  media: 'Media',
  dificil: 'Difícil',
  experta: 'Experta',
};

export interface TriviaQuestion {
  id: string;
  category: TriviaCategoryId;
  difficulty: TriviaDifficulty;
  prompt: string;
  options: readonly [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  fact: string;
}

export interface TriviaConfig {
  questionCount: 8 | 10 | 15 | 20;
  timePerQuestionSec: 15 | 20 | 30;
  difficulty: TriviaDifficultySetting;
  categories: TriviaCategoryId[];
}

export const DEFAULT_TRIVIA_CONFIG: TriviaConfig = {
  questionCount: 10,
  timePerQuestionSec: 20,
  difficulty: 'mixta',
  categories: TRIVIA_CATEGORIES.map((c) => c.id),
};

export type TriviaPhase =
  | 'SETUP'
  | 'INTRO'
  | 'QUESTION_READING'
  | 'ANSWERING'
  | 'REVEAL'
  | 'LEADERBOARD'
  | 'PODIUM';

export interface TriviaPlayerStanding {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  score: number;
  lastRoundPoints: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  answeredCount: number;
  avgResponseMs: number | null;
  rank: number;
  rankDelta: number;
}

export interface TriviaPlayerRoundResult {
  playerId: string;
  answered: boolean;
  selectedIndex: 0 | 1 | 2 | 3 | null;
  isCorrect: boolean;
  pointsEarned: number;
  speedBonus: number;
  streakBonus: number;
  responseMs: number | null;
  streakAfter: number;
}

export interface TriviaPublicQuestion {
  index: number;
  total: number;
  category: TriviaCategoryId;
  categoryLabel: string;
  difficulty: TriviaDifficulty;
  prompt: string;
  options: readonly [string, string, string, string];
  /** Solo se revela al entrar en fase REVEAL o posterior (anti-trampa) */
  correctIndex: 0 | 1 | 2 | 3 | null;
  /** Solo se revela en fase REVEAL */
  fact: string | null;
}

export interface TriviaPublicState {
  matchId: string;
  phase: TriviaPhase;
  config: TriviaConfig;
  currentQuestionIndex: number;
  totalQuestions: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  serverNow: number;
  answeredPlayerIds: string[];
  /** Cantidad de respuestas por opción [A, B, C, D], visible en REVEAL */
  optionCounts: [number, number, number, number] | null;
  currentQuestion: TriviaPublicQuestion | null;
  standings: TriviaPlayerStanding[];
  roundResults: TriviaPlayerRoundResult[];
  unseenBankRemaining: number;
  totalBankMatching: number;
}

export interface TriviaOptionTileStyle {
  index: 0 | 1 | 2 | 3;
  letter: 'A' | 'B' | 'C' | 'D';
  emblem: string;
  bgHex: string;
  bgSoftHex: string;
  textOnBg: string;
}

export const TRIVIA_OPTION_TILES: readonly TriviaOptionTileStyle[] = [
  {
    index: 0,
    letter: 'A',
    emblem: '▲',
    bgHex: '#EF4444',
    bgSoftHex: 'rgba(239, 68, 68, 0.16)',
    textOnBg: '#FFFFFF',
  },
  {
    index: 1,
    letter: 'B',
    emblem: '●',
    bgHex: '#3B82F6',
    bgSoftHex: 'rgba(59, 130, 246, 0.16)',
    textOnBg: '#FFFFFF',
  },
  {
    index: 2,
    letter: 'C',
    emblem: '◆',
    bgHex: '#F59E0B',
    bgSoftHex: 'rgba(245, 158, 11, 0.16)',
    textOnBg: '#090B10',
  },
  {
    index: 3,
    letter: 'D',
    emblem: '■',
    bgHex: '#10B981',
    bgSoftHex: 'rgba(16, 185, 129, 0.16)',
    textOnBg: '#090B10',
  },
] as const;
