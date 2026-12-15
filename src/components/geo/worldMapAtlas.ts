import * as topojson from 'topojson-client';
import countries50m from 'world-atlas/countries-50m.json';
import { clampLat, normalizeLon } from '../../shared/geo/catalog.ts';

export interface ProjectedPolygon {
  rings: Float32Array[]; // [outer, ...holes] en coordenadas Mercator normalizadas [x0, y0, x1, y1, ...]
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

export interface ProjectedBorderLine {
  points: Float32Array; // [x0, y0, x1, y1, ...] en Mercator normalizado
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const MAX_MERCATOR_LAT = 85.05112878;
export const MERCATOR_MIN_Y = 0;
export const MERCATOR_MAX_Y = 1;

export function lonToNormX(lon: number): number {
  return (normalizeLon(lon) + 180) / 360;
}

export function rawLonToNormX(lon: number): number {
  return (lon + 180) / 360;
}

export function latToNormY(lat: number): number {
  const clamped = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  const rad = (clamped * Math.PI) / 180;
  const merc = Math.log(Math.tan(Math.PI / 4 + rad / 2));
  return 0.5 - merc / (2 * Math.PI);
}

export function normXToLon(nx: number): number {
  const wrapped = ((nx % 1) + 1) % 1;
  return normalizeLon(wrapped * 360 - 180);
}

export function normYToLat(ny: number): number {
  const clampedY = Math.max(0.0001, Math.min(0.9999, ny));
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

/**
 * Desenvuelve longitudes secuenciales de un anillo para evitar saltos de ±360° al cruzar
 * el antimeridiano (ej. Chukotka en Rusia, isla de Wrangel, Fiyi).
 */
function unwrapGeoRing(rawRing: number[][]): Array<[number, number]> {
  if (rawRing.length === 0) return [];
  const out: Array<[number, number]> = [];
  let prevLon = rawRing[0][0];
  out.push([prevLon, rawRing[0][1]]);

  for (let i = 1; i < rawRing.length; i += 1) {
    let lon = rawRing[i][0];
    const lat = rawRing[i][1];
    while (lon - prevLon > 180) lon -= 360;
    while (lon - prevLon < -180) lon += 360;
    out.push([lon, lat]);
    prevLon = lon;
  }
  return out;
}

/**
 * En Antártida, el polígono principal tiene un anillo exterior degenerado en el polo sur (-89.999°)
 * y un anillo interior con toda la costa de -180° a +180°.
 * Descartamos el anillo polar degenerado y cerramos la costa hacia el borde inferior Mercator.
 */
function prepareRingForAtlas(
  rawRing: number[][],
  isAntarctica: boolean,
): Array<[number, number]> | null {
  if (rawRing.length < 3) return null;

  if (isAntarctica) {
    let maxLat = -90;
    for (const pt of rawRing) {
      if (pt[1] > maxLat) maxLat = pt[1];
    }
    // Anillo polar degenerado a -89.999°
    if (maxLat <= -89.2) {
      return null;
    }

    // Desenvolver sin el último punto repetido para detectar si recorre toda la circunferencia polar
    const open = unwrapGeoRing(rawRing.slice(0, -1));
    if (open.length < 3) return null;

    const firstLon = open[0][0];
    const firstLat = open[0][1];
    const lastLon = open[open.length - 1][0];
    const span = Math.abs(lastLon - firstLon);

    if (span >= 300) {
      const dir = lastLon >= firstLon ? 1 : -1;
      const endLon = firstLon + dir * 360;
      const coastClosed: Array<[number, number]> = [
        ...open,
        [endLon, firstLat],
        [endLon, -MAX_MERCATOR_LAT],
        [firstLon, -MAX_MERCATOR_LAT],
        [firstLon, firstLat],
      ];
      return coastClosed;
    }
  }

  return unwrapGeoRing(rawRing);
}

let cachedFeatures: MapCountryFeature[] | null = null;
let cachedBorderLines: ProjectedBorderLine[] | null = null;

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

      for (const rawRing of polyRings) {
        const prepared = prepareRingForAtlas(rawRing, isAntarctica);
        if (!prepared || prepared.length < 3) continue;

        const arr = new Float32Array(prepared.length * 2);
        for (let i = 0; i < prepared.length; i += 1) {
          const nx = rawLonToNormX(prepared[i][0]);
          const ny = latToNormY(prepared[i][1]);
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

/**
 * Extrae las aristas políticas compartidas una única vez con topojson.mesh para
 * dibujar fronteras nítidas sin líneas duplicadas ni divergencias entre vecinos.
 */
export function getWorldBorderLines(): readonly ProjectedBorderLine[] {
  if (cachedBorderLines) {
    return cachedBorderLines;
  }

  const topoObj = countries50m as unknown as Parameters<typeof topojson.mesh>[0] & {
    objects: { countries: Parameters<typeof topojson.mesh>[1] };
  };

  const mesh = topojson.mesh(topoObj, topoObj.objects.countries);
  const lines: ProjectedBorderLine[] = [];

  for (const rawLine of mesh.coordinates) {
    if (rawLine.length < 2) continue;

    // Descartar líneas degeneradas en el Polo Sur (-89.999°)
    let maxLat = -90;
    for (const pt of rawLine) {
      if (pt[1] > maxLat) maxLat = pt[1];
    }
    if (maxLat <= -89.2) continue;

    // Desenvolver longitudes secuenciales y filtrar si cierra el anillo global de Antártida
    const unwrapped = unwrapGeoRing(rawLine);
    const arr = new Float32Array(unwrapped.length * 2);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < unwrapped.length; i += 1) {
      const nx = rawLonToNormX(unwrapped[i][0]);
      const ny = latToNormY(unwrapped[i][1]);
      arr[i * 2] = nx;
      arr[i * 2 + 1] = ny;
      if (nx < minX) minX = nx;
      if (nx > maxX) maxX = nx;
      if (ny < minY) minY = ny;
      if (ny > maxY) maxY = ny;
    }

    lines.push({
      points: arr,
      minX,
      minY,
      maxX,
      maxY,
    });
  }

  cachedBorderLines = lines;
  return cachedBorderLines;
}
