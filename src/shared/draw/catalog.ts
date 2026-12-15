import type {
  DrawBrushWidth,
  DrawCategoryId,
  DrawConfig,
  DrawDifficultySetting,
  DrawRoundCount,
  DrawTimerSec,
} from './types.ts';

export const DRAW_CANVAS_WIDTH = 1000;
export const DRAW_CANVAS_HEIGHT = 750;
export const DRAW_BOARD_BG = '#FFFFFF';
export const DRAW_MIN_PLAYERS = 2;

export const DRAW_ROUND_OPTIONS: readonly DrawRoundCount[] = [4, 6, 8, 10, 12];
export const DRAW_TIMER_OPTIONS: readonly DrawTimerSec[] = [45, 60, 75, 90, 120];

export const DRAW_CATEGORIES: ReadonlyArray<{
  id: DrawCategoryId;
  label: string;
  accent: string;
}> = [
  { id: 'animals', label: 'Animales', accent: '#22C55E' },
  { id: 'everyday-objects', label: 'Objetos cotidianos', accent: '#38BDF8' },
  { id: 'food-drinks', label: 'Comida y bebidas', accent: '#F59E0B' },
  { id: 'sports', label: 'Deportes', accent: '#EF4444' },
  { id: 'professions', label: 'Profesiones', accent: '#A78BFA' },
  { id: 'places', label: 'Lugares', accent: '#14B8A6' },
  { id: 'transport', label: 'Transportes', accent: '#FB923C' },
  { id: 'nature', label: 'Naturaleza', accent: '#10B981' },
  { id: 'movies-characters', label: 'Películas y personajes', accent: '#EC4899' },
  { id: 'actions', label: 'Acciones', accent: '#60A5FA' },
  { id: 'hard-objects', label: 'Objetos difíciles', accent: '#F43F5E' },
  { id: 'concepts-situations', label: 'Conceptos y situaciones', accent: '#C084FC' },
];

export const DRAW_DIFFICULTY_LABELS: Record<DrawDifficultySetting, string> = {
  mixta: 'Mixta',
  easy: 'Fácil',
  medium: 'Media',
  hard: 'Difícil',
};

export const DEFAULT_DRAW_CONFIG: DrawConfig = {
  roundCount: 6,
  timePerRoundSec: 60,
  difficulty: 'mixta',
  categories: DRAW_CATEGORIES.map((c) => c.id),
  avoidRepeats: true,
};

export interface DrawPaletteColor {
  id: string;
  label: string;
  hex: string;
}

export const DRAW_PALETTE: readonly DrawPaletteColor[] = [
  { id: 'ink', label: 'Negro', hex: '#0F172A' },
  { id: 'slate', label: 'Gris', hex: '#64748B' },
  { id: 'brown', label: 'Marrón', hex: '#92400E' },
  { id: 'peach', label: 'Piel', hex: '#FDBA74' },
  { id: 'red', label: 'Rojo', hex: '#EF4444' },
  { id: 'orange', label: 'Naranja', hex: '#F97316' },
  { id: 'yellow', label: 'Amarillo', hex: '#FACC15' },
  { id: 'green', label: 'Verde', hex: '#16A34A' },
  { id: 'cyan', label: 'Turquesa', hex: '#06B6D4' },
  { id: 'blue', label: 'Azul', hex: '#2563EB' },
  { id: 'violet', label: 'Violeta', hex: '#8B5CF6' },
  { id: 'pink', label: 'Rosa', hex: '#EC4899' },
];

export const DRAW_ALLOWED_COLOR_HEX = new Set<string>(
  DRAW_PALETTE.map((c) => c.hex.toUpperCase()),
);

export const DRAW_WIDTH_PRESETS: ReadonlyArray<{
  id: 'fine' | 'medium' | 'thick';
  label: string;
  width: DrawBrushWidth;
  previewPx: number;
}> = [
  { id: 'fine', label: 'Fino', width: 5, previewPx: 6 },
  { id: 'medium', label: 'Medio', width: 12, previewPx: 12 },
  { id: 'thick', label: 'Grueso', width: 24, previewPx: 20 },
];

export const DRAW_ALLOWED_WIDTHS = new Set<number>(
  DRAW_WIDTH_PRESETS.map((preset) => preset.width),
);

export const DRAW_GUESS_POINTS_BY_ORDER = [1000, 800, 650, 500, 350, 200, 100] as const;

export function computeGuesserPoints(orderZeroBased: number): number {
  if (orderZeroBased < 0) {
    return 0;
  }
  return DRAW_GUESS_POINTS_BY_ORDER[orderZeroBased] ?? 100;
}

export function computeDrawerReward(correctCount: number, totalEligibleGuessers: number): number {
  if (correctCount <= 0) {
    return 0;
  }
  const perGuess = correctCount * 200;
  const allBonus = totalEligibleGuessers > 0 && correctCount >= totalEligibleGuessers ? 150 : 0;
  return perGuess + allBonus;
}

export function getDrawCategoryLabel(categoryId: DrawCategoryId): string {
  return DRAW_CATEGORIES.find((c) => c.id === categoryId)?.label ?? categoryId;
}

export function normalizeDrawGuess(rawText: string): string {
  return rawText
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.,;:!?¡¿"'()\-_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
