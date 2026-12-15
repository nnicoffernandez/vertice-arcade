import * as topojson from 'topojson-client';
import countries50m from 'world-atlas/countries-50m.json';
import { clampLat, normalizeLon } from '../../shared/geo/catalog.ts';

export interface ProjectedPolygon {
  rings: Float32Array[]; // [outer, ...holes] en coordenadas Mercator normalizadas [0..1]
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface MapCountryFeature {
  isoNumericId: string | null;
  name: string;
  isAntarctica: boolean;
  colorIndex: number;
  polygons: ProjectedPolygon[];
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
}

export const MERCATOR_MIN_Y = 0.04;
export const MERCATOR_MAX_Y = 0.94;

export function lonToNormX(lon: number): number {
  return (normalizeLon(lon) + 180) / 360;
}

export function latToNormY(lat: number): number {
  const clamped = Math.max(-83.5, Math.min(83.5, lat));
  const rad = (clamped * Math.PI) / 180;
  const merc = Math.log(Math.tan(Math.PI / 4 + rad / 2));
  return 0.5 - merc / (2 * Math.PI);
}

export function normXToLon(nx: number): number {
  const wrapped = ((nx % 1) + 1) % 1;
  return normalizeLon(wrapped * 360 - 180);
}

export function normYToLat(ny: number): number {
  const clampedY = Math.max(0.002, Math.min(0.998, ny));
  const merc = (0.5 - clampedY) * 2 * Math.PI;
  const latRad = 2 * Math.atan(Math.exp(merc)) - Math.PI / 2;
  return clampLat((latRad * 180) / Math.PI);
}

function hashColorIndex(seed: string, fallbackIdx: number): number {
  let h = fallbackIdx * 31;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 33 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 6;
}

let cachedFeatures: MapCountryFeature[] | null = null;

export function getWorldMapFeatures(): readonly MapCountryFeature[] {
  if (cachedFeatures) {
    return cachedFeatures;
  }

  const topoObj = countries50m as unknown as {
    objects: { countries: Parameters<typeof topojson.feature>[1] };
  };

  const fc = topojson.feature(
    countries50m as unknown as Parameters<typeof topojson.feature>[0],
    topoObj.objects.countries,
  ) as unknown as {
    features: Array<{
      id?: string | number;
      properties?: { name?: string };
      geometry: {
        type: 'Polygon' | 'MultiPolygon';
        coordinates: unknown;
      } | null;
    }>;
  };

  const result: MapCountryFeature[] = [];

  fc.features.forEach((feature, idx) => {
    if (!feature.geometry) {
      return;
    }

    const rawId =
      feature.id !== undefined && feature.id !== null && String(feature.id) !== 'NONE'
        ? String(feature.id).padStart(3, '0')
        : null;
    const name = feature.properties?.name ?? rawId ?? `region-${idx}`;
    const isAntarctica = rawId === '010';

    const rawPolys =
      feature.geometry.type === 'Polygon'
        ? [feature.geometry.coordinates as number[][][]]
        : (feature.geometry.coordinates as number[][][][]);

    const polygons: ProjectedPolygon[] = [];
    let cMinX = Infinity;
    let cMinY = Infinity;
    let cMaxX = -Infinity;
    let cMaxY = -Infinity;

    for (const polyRings of rawPolys) {
      const projectedRings: Float32Array[] = [];
      let pMinX = Infinity;
      let pMinY = Infinity;
      let pMaxX = -Infinity;
      let pMaxY = -Infinity;

      for (const ring of polyRings) {
        if (ring.length < 3) continue;
        const arr = new Float32Array(ring.length * 2);
        for (let i = 0; i < ring.length; i += 1) {
          const nx = (ring[i][0] + 180) / 360;
          const ny = latToNormY(ring[i][1]);
          arr[i * 2] = nx;
          arr[i * 2 + 1] = ny;
          if (nx < pMinX) pMinX = nx;
          if (nx > pMaxX) pMaxX = nx;
          if (ny < pMinY) pMinY = ny;
          if (ny > pMaxY) pMaxY = ny;
        }
        projectedRings.push(arr);
      }

      if (projectedRings.length > 0) {
        polygons.push({
          rings: projectedRings,
          minX: pMinX,
          minY: pMinY,
          maxX: pMaxX,
          maxY: pMaxY,
        });
        if (pMinX < cMinX) cMinX = pMinX;
        if (pMinY < cMinY) cMinY = pMinY;
        if (pMaxX > cMaxX) cMaxX = pMaxX;
        if (pMaxY > cMaxY) cMaxY = pMaxY;
      }
    }

    if (polygons.length > 0) {
      result.push({
        isoNumericId: rawId,
        name,
        isAntarctica,
        colorIndex: hashColorIndex(rawId ?? name, idx),
        polygons,
        bbox: { minX: cMinX, minY: cMinY, maxX: cMaxX, maxY: cMaxY },
      });
    }
  });

  cachedFeatures = result;
  return cachedFeatures;
}
