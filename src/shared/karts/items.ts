import type { KartItemId } from './types.ts';

export interface KartItemDefinition {
  id: KartItemId;
  name: string;
  shortName: string;
  description: string;
  accentHex: string;
  durationMs: number;
}

export const KART_ITEMS: readonly KartItemDefinition[] = [
  {
    id: 'nitro',
    name: 'Turbo Nitro',
    shortName: 'NITRO',
    description: 'Impulso intenso de velocidad máxima y aceleración con llamas traseras.',
    accentHex: '#F97316',
    durationMs: 2200,
  },
  {
    id: 'shield',
    name: 'Escudo Protector',
    shortName: 'ESCUDO',
    description: 'Cúpula temporal que bloquea proyectiles, aceite y choques fuertes.',
    accentHex: '#06B6D4',
    durationMs: 5500,
  },
  {
    id: 'oil',
    name: 'Mancha de Aceite',
    shortName: 'ACEITE',
    description: 'Deja una trampa resbaladiza en el asfalto que hace trompear a rivales.',
    accentHex: '#A855F7',
    durationMs: 22000,
  },
  {
    id: 'pulse',
    name: 'Pulso de Impacto',
    shortName: 'PULSO',
    description: 'Lanza una onda energética hacia adelante que frena y desestabiliza rivales.',
    accentHex: '#EF4444',
    durationMs: 3200,
  },
] as const;

export function getKartItemById(itemId: KartItemId | null): KartItemDefinition | null {
  if (!itemId) {
    return null;
  }
  return KART_ITEMS.find((item) => item.id === itemId) ?? null;
}

/**
 * Distribución de objetos ponderada según posición actual en carrera
 * para mantener competencia justa sin ventajas imposibles.
 */
export function rollWeightedKartItem(rank: number, totalRacers: number, rng = Math.random): KartItemId {
  const ratio = totalRacers <= 1 ? 0.5 : (rank - 1) / (totalRacers - 1);

  let weights: Array<{ id: KartItemId; weight: number }>;
  if (ratio <= 0.2) {
    // Primeros puestos: más defensa/trampa, menos proyectiles agresivos
    weights = [
      { id: 'oil', weight: 42 },
      { id: 'shield', weight: 36 },
      { id: 'nitro', weight: 16 },
      { id: 'pulse', weight: 6 },
    ];
  } else if (ratio <= 0.6) {
    // Pelotón medio: mezcla equilibrada
    weights = [
      { id: 'nitro', weight: 32 },
      { id: 'pulse', weight: 28 },
      { id: 'shield', weight: 22 },
      { id: 'oil', weight: 18 },
    ];
  } else {
    // Rezagados: oportunidades reales de remontada
    weights = [
      { id: 'nitro', weight: 46 },
      { id: 'pulse', weight: 34 },
      { id: 'shield', weight: 15 },
      { id: 'oil', weight: 5 },
    ];
  }

  const total = weights.reduce((acc, w) => acc + w.weight, 0);
  let pick = rng() * total;
  for (const entry of weights) {
    pick -= entry.weight;
    if (pick <= 0) {
      return entry.id;
    }
  }
  return weights[0].id;
}
