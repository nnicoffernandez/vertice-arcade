import type { KartColorId } from './types.ts';

export interface KartColorDefinition {
  id: KartColorId;
  name: string;
  hex: string;
  shadeHex: string;
  highlightHex: string;
  textOnColor: string;
}

export const KART_COLORS: readonly KartColorDefinition[] = [
  {
    id: 'red',
    name: 'Rojo intenso',
    hex: '#EF4444',
    shadeHex: '#991B1B',
    highlightHex: '#FCA5A5',
    textOnColor: '#FFFFFF',
  },
  {
    id: 'blue',
    name: 'Azul eléctrico',
    hex: '#2563EB',
    shadeHex: '#1E3A8A',
    highlightHex: '#93C5FD',
    textOnColor: '#FFFFFF',
  },
  {
    id: 'lime',
    name: 'Verde lima',
    hex: '#84CC16',
    shadeHex: '#3F6212',
    highlightHex: '#D9F99D',
    textOnColor: '#090B10',
  },
  {
    id: 'yellow',
    name: 'Amarillo brillante',
    hex: '#FACC15',
    shadeHex: '#A16207',
    highlightHex: '#FEF08A',
    textOnColor: '#090B10',
  },
  {
    id: 'orange',
    name: 'Naranja',
    hex: '#F97316',
    shadeHex: '#9A3412',
    highlightHex: '#FDBA74',
    textOnColor: '#090B10',
  },
  {
    id: 'violet',
    name: 'Violeta',
    hex: '#9333EA',
    shadeHex: '#581C87',
    highlightHex: '#D8B4FE',
    textOnColor: '#FFFFFF',
  },
  {
    id: 'pink',
    name: 'Rosa fucsia',
    hex: '#EC4899',
    shadeHex: '#831843',
    highlightHex: '#F9A8D4',
    textOnColor: '#FFFFFF',
  },
  {
    id: 'cyan',
    name: 'Turquesa',
    hex: '#06B6D4',
    shadeHex: '#155E75',
    highlightHex: '#67E8F9',
    textOnColor: '#090B10',
  },
] as const;

export function getKartColorById(colorId: KartColorId): KartColorDefinition {
  return KART_COLORS.find((c) => c.id === colorId) ?? KART_COLORS[0];
}
