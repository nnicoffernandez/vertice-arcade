import { createRequire } from 'node:module';
import * as topojson from 'topojson-client';
import { haversineKm, normalizeLon, toRadians } from '../src/shared/geo/catalog.ts';
import { ISO_COUNTRY_NAMES_ES } from './data/isoCountriesEs.ts';

const require = createRequire(import.meta.url);

type LngLat = [number, number];
type Ring = LngLat[];
type PolygonRings = Ring[]; // [outer, ...holes]

interface CountryGeometryBucket {
  isoNumericId: string;
  englishName: string;
  spanishName: string;
  isAntarctica: boolean;
  polygons: PolygonRings[];
  bboxes: Array<{ minLon: number; minLat: number; maxLon: number; maxLat: number }>;
  globalBbox: { minLon: number; minLat: number; maxLon: number; maxLat: number };
}

export interface CountryEvaluationResult {
  inside: boolean;
  distanceKm: number;
  nearestTargetLat: number;
  nearestTargetLon: number;
}

interface RawTopologyGeometry {
  type: string;
  id?: string | number;
  properties?: { name?: string };
}

interface RawTopology {
  type: 'Topology';
  objects: {
    countries: {
      type: 'GeometryCollection';
      geometries: RawTopologyGeometry[];
    };
  };
}

const countriesByIsoId = new Map<string, CountryGeometryBucket>();
const allCountryBuckets: CountryGeometryBucket[] = [];

function normalizeIsoId(raw: string | number | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const str = String(raw).trim();
  if (!str || str === 'NONE') {
    return null;
  }
  return str.padStart(3, '0');
}

function unwrapRing(ring: Ring): Ring {
  if (ring.length === 0) return [];
  const out: Ring = [];
  let prevLon = ring[0][0];
  out.push([prevLon, ring[0][1]]);

  for (let i = 1; i < ring.length; i += 1) {
    let lon = ring[i][0];
    const lat = ring[i][1];
    while (lon - prevLon > 180) lon -= 360;
    while (lon - prevLon < -180) lon += 360;
    out.push([lon, lat]);
    prevLon = lon;
  }
  return out;
}

function preparePolygonRings(rawPoly: PolygonRings, isAntarctica: boolean): PolygonRings {
  const prepared: PolygonRings = [];
  for (const rawRing of rawPoly) {
    if (rawRing.length < 3) continue;

    if (isAntarctica) {
      let maxLat = -90;
      for (const pt of rawRing) {
        if (pt[1] > maxLat) maxLat = pt[1];
      }
      if (maxLat <= -89.2) {
        continue;
      }
      const open = unwrapRing(rawRing.slice(0, -1));
      if (open.length < 3) continue;

      const firstLon = open[0][0];
      const firstLat = open[0][1];
      const lastLon = open[open.length - 1][0];
      if (Math.abs(lastLon - firstLon) >= 300) {
        const dir = lastLon >= firstLon ? 1 : -1;
        const endLon = firstLon + dir * 360;
        prepared.push([
          ...open,
          [endLon, firstLat],
          [endLon, -90],
          [firstLon, -90],
          [firstLon, firstLat],
        ]);
        continue;
      }
    }

    prepared.push(unwrapRing(rawRing));
  }
  return prepared;
}

function computeRingBbox(ring: Ring): { minLon: number; minLat: number; maxLon: number; maxLat: number } {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return { minLon, minLat, maxLon, maxLat };
}

function pointInRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersects = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInPolygonWithHoles(lon: number, lat: number, polygon: PolygonRings): boolean {
  if (polygon.length === 0) {
    return false;
  }
  if (!pointInRing(lon, lat, polygon[0])) {
    return false;
  }
  for (let h = 1; h < polygon.length; h += 1) {
    if (pointInRing(lon, lat, polygon[h])) {
      return false;
    }
  }
  return true;
}

function pointMatchesUnwrappedPolygon(
  normLon: number,
  lat: number,
  polygon: PolygonRings,
  bbox: { minLon: number; minLat: number; maxLon: number; maxLat: number },
): boolean {
  if (lat < bbox.minLat - 0.01 || lat > bbox.maxLat + 0.01) {
    return false;
  }
  for (const shift of [0, -360, 360]) {
    const testLon = normLon + shift;
    if (testLon < bbox.minLon - 0.01 || testLon > bbox.maxLon + 0.01) {
      continue;
    }
    if (pointInPolygonWithHoles(testLon, lat, polygon)) {
      return true;
    }
  }
  return false;
}

function closestPointOnSegmentKm(
  lat: number,
  lon: number,
  a: LngLat,
  b: LngLat,
): { distKm: number; nearestLat: number; nearestLon: number } {
  const lon1 = a[0];
  const lat1 = a[1];
  const lon2 = b[0];
  const lat2 = b[1];

  const cosLat = Math.max(0.08, Math.cos(toRadians(lat)));
  let dLonP = lon - lon1;
  while (dLonP > 180) dLonP -= 360;
  while (dLonP < -180) dLonP += 360;

  const dx = (lon2 - lon1) * cosLat;
  const dy = lat2 - lat1;
  const lenSq = dx * dx + dy * dy;

  let t = 0;
  if (lenSq > 1e-12) {
    const px = dLonP * cosLat;
    const py = lat - lat1;
    t = Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
  }

  const nearestLon = normalizeLon(lon1 + t * (lon2 - lon1));
  const nearestLat = lat1 + t * (lat2 - lat1);
  const distKm = haversineKm(lat, lon, nearestLat, nearestLon);
  return { distKm, nearestLat, nearestLon };
}

function initAtlas(): void {
  if (allCountryBuckets.length > 0) {
    return;
  }

  const topo = require('world-atlas/countries-50m.json') as RawTopology;
  const collection = topojson.feature(
    topo as unknown as Parameters<typeof topojson.feature>[0],
    topo.objects.countries as unknown as Parameters<typeof topojson.feature>[1],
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

  for (const feature of collection.features) {
    if (!feature.geometry) {
      continue;
    }
    const isoId = normalizeIsoId(feature.id);
    if (!isoId) {
      continue;
    }
    const isAntarctica = isoId === '010';

    const rawPolygons: PolygonRings[] =
      feature.geometry.type === 'Polygon'
        ? [feature.geometry.coordinates as PolygonRings]
        : (feature.geometry.coordinates as PolygonRings[]);

    let bucket = countriesByIsoId.get(isoId);
    if (!bucket) {
      const englishName = feature.properties?.name ?? isoId;
      const spanishName = ISO_COUNTRY_NAMES_ES[isoId] ?? englishName;
      bucket = {
        isoNumericId: isoId,
        englishName,
        spanishName,
        isAntarctica,
        polygons: [],
        bboxes: [],
        globalBbox: {
          minLon: Infinity,
          minLat: Infinity,
          maxLon: -Infinity,
          maxLat: -Infinity,
        },
      };
      countriesByIsoId.set(isoId, bucket);
      allCountryBuckets.push(bucket);
    }

    for (const rawPoly of rawPolygons) {
      const poly = preparePolygonRings(rawPoly, isAntarctica);
      if (poly.length === 0 || poly[0].length < 3) {
        continue;
      }
      const bbox = computeRingBbox(poly[0]);
      bucket.polygons.push(poly);
      bucket.bboxes.push(bbox);
      if (bbox.minLon < bucket.globalBbox.minLon) bucket.globalBbox.minLon = bbox.minLon;
      if (bbox.minLat < bucket.globalBbox.minLat) bucket.globalBbox.minLat = bbox.minLat;
      if (bbox.maxLon > bucket.globalBbox.maxLon) bucket.globalBbox.maxLon = bbox.maxLon;
      if (bbox.maxLat > bucket.globalBbox.maxLat) bucket.globalBbox.maxLat = bbox.maxLat;
    }
  }
}

initAtlas();

export function hasCountryGeometry(isoNumericId: string): boolean {
  return countriesByIsoId.has(isoNumericId.padStart(3, '0'));
}

export function getCountrySpanishName(isoNumericId: string): string | null {
  return countriesByIsoId.get(isoNumericId.padStart(3, '0'))?.spanishName ?? null;
}

export function findCountryAtPoint(lat: number, lon: number): { isoNumericId: string; name: string } | null {
  const normLon = normalizeLon(lon);
  for (const bucket of allCountryBuckets) {
    if (lat < bucket.globalBbox.minLat - 0.05 || lat > bucket.globalBbox.maxLat + 0.05) {
      continue;
    }

    for (let i = 0; i < bucket.polygons.length; i += 1) {
      if (pointMatchesUnwrappedPolygon(normLon, lat, bucket.polygons[i], bucket.bboxes[i])) {
        return { isoNumericId: bucket.isoNumericId, name: bucket.spanishName };
      }
    }
  }
  return null;
}

export function evaluatePointAgainstCountry(
  lat: number,
  lon: number,
  isoNumericId: string,
  fallbackLat: number,
  fallbackLon: number,
): CountryEvaluationResult {
  const normLon = normalizeLon(lon);
  const bucket = countriesByIsoId.get(isoNumericId.padStart(3, '0'));
  if (!bucket || bucket.polygons.length === 0) {
    const dist = haversineKm(lat, normLon, fallbackLat, fallbackLon);
    return {
      inside: false,
      distanceKm: dist,
      nearestTargetLat: fallbackLat,
      nearestTargetLon: fallbackLon,
    };
  }

  for (let i = 0; i < bucket.polygons.length; i += 1) {
    if (pointMatchesUnwrappedPolygon(normLon, lat, bucket.polygons[i], bucket.bboxes[i])) {
      return {
        inside: true,
        distanceKm: 0,
        nearestTargetLat: lat,
        nearestTargetLon: normLon,
      };
    }
  }

  let bestDistKm = Infinity;
  let bestLat = fallbackLat;
  let bestLon = fallbackLon;

  for (const polygon of bucket.polygons) {
    for (const ring of polygon) {
      for (let i = 0; i < ring.length; i += 1) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        // Saltar segmentos artificiales de cierre en el Polo Sur
        if (bucket.isAntarctica && a[1] <= -89.9 && b[1] <= -89.9) {
          continue;
        }
        const res = closestPointOnSegmentKm(lat, normLon, a, b);
        if (res.distKm < bestDistKm) {
          bestDistKm = res.distKm;
          bestLat = res.nearestLat;
          bestLon = res.nearestLon;
        }
      }
    }
  }

  if (!Number.isFinite(bestDistKm)) {
    bestDistKm = haversineKm(lat, normLon, fallbackLat, fallbackLon);
  }

  return {
    inside: false,
    distanceKm: bestDistKm,
    nearestTargetLat: bestLat,
    nearestTargetLon: bestLon,
  };
}
