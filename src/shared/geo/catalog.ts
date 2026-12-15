import type {
  GeoCategoryId,
  GeoConfig,
  GeoDifficulty,
  GeoMode,
  GeoRoundCount,
  GeoTimerSec,
} from './types.ts';

export interface GeoCategoryMeta {
  id: GeoCategoryId;
  label: string;
  accentHex: string;
}

export const GEO_CATEGORIES: readonly GeoCategoryMeta[] = [
  { id: 'capitals', label: 'Capitales del mundo', accentHex: '#F59E0B' },
  { id: 'south-america', label: 'América del Sur', accentHex: '#34D399' },
  { id: 'north-central-america', label: 'América del Norte y Central', accentHex: '#38BDF8' },
  { id: 'europe', label: 'Europa', accentHex: '#A78BFA' },
  { id: 'africa', label: 'África', accentHex: '#FB923C' },
  { id: 'asia', label: 'Asia', accentHex: '#FB7185' },
  { id: 'oceania', label: 'Oceanía', accentHex: '#2DD4BF' },
  { id: 'islands', label: 'Islas y archipiélagos', accentHex: '#22D3EE' },
  { id: 'famous-cities', label: 'Ciudades famosas', accentHex: '#FBBF24' },
  { id: 'hard-cities', label: 'Ciudades difíciles', accentHex: '#F472B6' },
  { id: 'small-countries', label: 'Países pequeños', accentHex: '#A3E635' },
  { id: 'world-geography', label: 'Geografía mundial', accentHex: '#60A5FA' },
] as const;

export const GEO_DIFFICULTY_LABELS: Record<GeoDifficulty, string> = {
  easy: 'Fácil',
  medium: 'Intermedio',
  hard: 'Difícil',
};

export const GEO_MODE_LABELS: Record<GeoMode, string> = {
  mixed: 'Mixto (Ciudades y Países)',
  cities: 'Solo Ciudades',
  countries: 'Solo Países',
};

export const GEO_TIMER_OPTIONS: readonly GeoTimerSec[] = [15, 30, 45, 60, 90] as const;
export const GEO_ROUND_OPTIONS: readonly GeoRoundCount[] = [5, 8, 10, 12, 15] as const;

export const DEFAULT_GEO_CONFIG: GeoConfig = {
  roundCount: 8,
  timePerRoundSec: 30,
  mode: 'mixed',
  difficulty: 'mixta',
  categories: GEO_CATEGORIES.map((c) => c.id),
  avoidRepeats: true,
};

export function getGeoCategoryLabel(id: GeoCategoryId): string {
  return GEO_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

const EARTH_RADIUS_KM = 6371.0088;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function normalizeLon(lon: number): number {
  let x = ((lon + 180) % 360 + 360) % 360 - 180;
  if (x === -180 && lon > 0) {
    x = 180;
  }
  return x;
}

export function clampLat(lat: number): number {
  return Math.max(-85, Math.min(85, lat));
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const dPhi = toRadians(lat2 - lat1);
  const dLambda = toRadians(lon2 - lon1);

  const sinPhi = Math.sin(dPhi / 2);
  const sinLambda = Math.sin(dLambda / 2);
  const a = sinPhi * sinPhi + Math.cos(phi1) * Math.cos(phi2) * sinLambda * sinLambda;
  const clamped = Math.min(1, Math.max(0, a));
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(clamped), Math.sqrt(1 - clamped));
}

export function scoreCityGuess(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    return 0;
  }
  if (distanceKm <= 15) {
    return 5000;
  }
  if (distanceKm >= 5500) {
    return 0;
  }
  const effective = distanceKm - 15;
  const raw = 5000 * Math.exp(-effective / 1050) - 22;
  return Math.max(0, Math.min(5000, Math.round(raw)));
}

export function scoreCountryGuess(inside: boolean, borderDistanceKm: number): number {
  if (inside) {
    return 5000;
  }
  if (!Number.isFinite(borderDistanceKm) || borderDistanceKm < 0) {
    return 0;
  }
  if (borderDistanceKm >= 5000) {
    return 0;
  }
  const raw = 4750 * Math.exp(-borderDistanceKm / 920) - 20;
  return Math.max(0, Math.min(4950, Math.round(raw)));
}

export function formatDistanceKm(distanceKm: number | null): string {
  if (distanceKm === null || !Number.isFinite(distanceKm)) {
    return '—';
  }
  if (distanceKm < 0.05) {
    return '0 km';
  }
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  if (distanceKm < 100) {
    return `${distanceKm.toFixed(1).replace('.', ',')} km`;
  }
  return `${Math.round(distanceKm).toLocaleString('es-AR')} km`;
}

export function formatCoordsShort(lat: number | null, lon: number | null): string {
  if (lat === null || lon === null) {
    return 'Sin ubicación';
  }
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'O';
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lon).toFixed(2)}°${ew}`;
}
