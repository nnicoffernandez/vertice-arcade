import type { KartTrackId } from './types.ts';

export type TrackSurfaceType = 'asphalt' | 'dirt' | 'sand' | 'wood';

export interface TrackWaypoint {
  x: number;
  y: number;
  halfWidth: number;
  shoulderWidth?: number;
  surface?: TrackSurfaceType;
}

export interface TrackSamplePoint {
  index: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  halfWidth: number;
  shoulderWidth: number;
  surface: TrackSurfaceType;
  distFromStart: number;
  progress: number;
}

export interface TrackCheckpoint {
  index: number;
  progress: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  halfWidth: number;
}

export interface TrackShortcut {
  id: string;
  name: string;
  entryProgress: number;
  exitProgress: number;
  sectorCheckpointIndex: number;
  samples: TrackSamplePoint[];
}

export interface TrackBoostPad {
  id: string;
  x: number;
  y: number;
  angle: number;
  width: number;
  length: number;
}

export interface TrackRamp {
  id: string;
  x: number;
  y: number;
  angle: number;
  width: number;
  length: number;
  launchVz: number;
}

export interface TrackObstacle {
  id: string;
  kind: 'rock' | 'pylon' | 'boulder' | 'log';
  x: number;
  y: number;
  radius: number;
}

export interface TrackItemBoxAnchor {
  id: string;
  x: number;
  y: number;
}

export interface TrackStructureSpan {
  id: string;
  kind: 'bridge' | 'tunnel';
  startProgress: number;
  endProgress: number;
  label?: string;
}

export interface TrackDecorProp {
  kind: 'palm' | 'bush' | 'building' | 'billboard' | 'pine' | 'peak' | 'lamp' | 'banner';
  x: number;
  y: number;
  scale: number;
  rotation: number;
  colorHex?: string;
}

export interface TrackWaterOrChasmZone {
  kind: 'water' | 'chasm';
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation: number;
}

export interface TrackThemePalette {
  bgHex: string;
  offRoadHex: string;
  offRoadPatternHex: string;
  asphaltHex: string;
  asphaltEdgeHex: string;
  curbPrimaryHex: string;
  curbSecondaryHex: string;
  accentHex: string;
  waterOrChasmHex: string;
}

export interface KartTrackDefinition {
  id: KartTrackId;
  name: string;
  subtitle: string;
  difficultyLabel: 'Accesible' | 'Técnica' | 'Extrema';
  recommendedLaps: 2 | 3 | 4 | 5;
  worldWidth: number;
  worldHeight: number;
  totalLength: number;
  palette: TrackThemePalette;
  samples: TrackSamplePoint[];
  checkpoints: TrackCheckpoint[];
  shortcuts: TrackShortcut[];
  boostPads: TrackBoostPad[];
  ramps: TrackRamp[];
  obstacles: TrackObstacle[];
  itemBoxes: TrackItemBoxAnchor[];
  structures: TrackStructureSpan[];
  zones: TrackWaterOrChasmZone[];
  decor: TrackDecorProp[];
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function buildClosedSplineSamples(
  waypoints: readonly TrackWaypoint[],
  targetCount: number,
): { samples: TrackSamplePoint[]; totalLength: number } {
  const rawPoints: Array<{
    x: number;
    y: number;
    halfWidth: number;
    shoulderWidth: number;
    surface: TrackSurfaceType;
  }> = [];

  const n = waypoints.length;
  const subSteps = 28;

  for (let i = 0; i < n; i += 1) {
    const p0 = waypoints[(i - 1 + n) % n];
    const p1 = waypoints[i];
    const p2 = waypoints[(i + 1) % n];
    const p3 = waypoints[(i + 2) % n];

    for (let s = 0; s < subSteps; s += 1) {
      const t = s / subSteps;
      const x = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
      const y = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
      const halfWidth = p1.halfWidth + (p2.halfWidth - p1.halfWidth) * t;
      const sh1 = p1.shoulderWidth ?? 34;
      const sh2 = p2.shoulderWidth ?? 34;
      const shoulderWidth = sh1 + (sh2 - sh1) * t;
      const surface = t < 0.5 ? (p1.surface ?? 'asphalt') : (p2.surface ?? 'asphalt');
      rawPoints.push({ x, y, halfWidth, shoulderWidth, surface });
    }
  }

  // Calcular longitudes acumuladas para muestrear a distancia uniforme
  const cumDist: number[] = [0];
  let totalLength = 0;
  for (let i = 1; i <= rawPoints.length; i += 1) {
    const prev = rawPoints[i - 1];
    const curr = rawPoints[i % rawPoints.length];
    totalLength += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    cumDist.push(totalLength);
  }

  const samples: TrackSamplePoint[] = [];
  let rawIdx = 0;

  for (let i = 0; i < targetCount; i += 1) {
    const targetDist = (i / targetCount) * totalLength;
    while (rawIdx < rawPoints.length - 1 && cumDist[rawIdx + 1] < targetDist) {
      rawIdx += 1;
    }
    const d0 = cumDist[rawIdx];
    const d1 = cumDist[rawIdx + 1];
    const alpha = d1 > d0 ? (targetDist - d0) / (d1 - d0) : 0;
    const a = rawPoints[rawIdx];
    const b = rawPoints[(rawIdx + 1) % rawPoints.length];

    samples.push({
      index: i,
      x: a.x + (b.x - a.x) * alpha,
      y: a.y + (b.y - a.y) * alpha,
      tx: 1,
      ty: 0,
      nx: 0,
      ny: 1,
      halfWidth: a.halfWidth + (b.halfWidth - a.halfWidth) * alpha,
      shoulderWidth: a.shoulderWidth + (b.shoulderWidth - a.shoulderWidth) * alpha,
      surface: alpha < 0.5 ? a.surface : b.surface,
      distFromStart: targetDist,
      progress: i / targetCount,
    });
  }

  for (let i = 0; i < samples.length; i += 1) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.max(0.0001, Math.hypot(dx, dy));
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
    samples[i].nx = -samples[i].ty;
    samples[i].ny = samples[i].tx;
  }

  return { samples, totalLength };
}

function buildOpenShortcutSamples(
  points: readonly TrackWaypoint[],
  targetCount: number,
  entryProgress: number,
  exitProgress: number,
): TrackSamplePoint[] {
  const padded = [points[0], ...points, points[points.length - 1]];
  const raw: Array<{
    x: number;
    y: number;
    halfWidth: number;
    shoulderWidth: number;
    surface: TrackSurfaceType;
  }> = [];

  for (let i = 1; i < padded.length - 2; i += 1) {
    const p0 = padded[i - 1];
    const p1 = padded[i];
    const p2 = padded[i + 1];
    const p3 = padded[i + 2];
    const steps = 16;
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      raw.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        halfWidth: p1.halfWidth + (p2.halfWidth - p1.halfWidth) * t,
        shoulderWidth: (p1.shoulderWidth ?? 22) + ((p2.shoulderWidth ?? 22) - (p1.shoulderWidth ?? 22)) * t,
        surface: p1.surface ?? 'dirt',
      });
    }
  }
  const last = points[points.length - 1];
  raw.push({
    x: last.x,
    y: last.y,
    halfWidth: last.halfWidth,
    shoulderWidth: last.shoulderWidth ?? 22,
    surface: last.surface ?? 'dirt',
  });

  const cumDist: number[] = [0];
  let total = 0;
  for (let i = 1; i < raw.length; i += 1) {
    total += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    cumDist.push(total);
  }

  const samples: TrackSamplePoint[] = [];
  let r = 0;
  for (let i = 0; i < targetCount; i += 1) {
    const frac = targetCount <= 1 ? 0 : i / (targetCount - 1);
    const targetDist = frac * total;
    while (r < raw.length - 2 && cumDist[r + 1] < targetDist) {
      r += 1;
    }
    const d0 = cumDist[r];
    const d1 = cumDist[r + 1];
    const alpha = d1 > d0 ? (targetDist - d0) / (d1 - d0) : 0;
    const a = raw[r];
    const b = raw[r + 1];
    samples.push({
      index: i,
      x: a.x + (b.x - a.x) * alpha,
      y: a.y + (b.y - a.y) * alpha,
      tx: 1,
      ty: 0,
      nx: 0,
      ny: 1,
      halfWidth: a.halfWidth + (b.halfWidth - a.halfWidth) * alpha,
      shoulderWidth: a.shoulderWidth + (b.shoulderWidth - a.shoulderWidth) * alpha,
      surface: alpha < 0.5 ? a.surface : b.surface,
      distFromStart: targetDist,
      progress: entryProgress + (exitProgress - entryProgress) * frac,
    });
  }

  for (let i = 0; i < samples.length; i += 1) {
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.max(0.0001, Math.hypot(dx, dy));
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
    samples[i].nx = -samples[i].ty;
    samples[i].ny = samples[i].tx;
  }

  return samples;
}

export function getSampleAtProgress(
  samples: readonly TrackSamplePoint[],
  progress: number,
): TrackSamplePoint {
  const normalized = ((progress % 1) + 1) % 1;
  const idx = Math.min(samples.length - 1, Math.floor(normalized * samples.length));
  return samples[idx];
}

function buildCheckpoints(
  samples: readonly TrackSamplePoint[],
  progresses: readonly number[],
): TrackCheckpoint[] {
  return progresses.map((progress, index) => {
    const sample = getSampleAtProgress(samples, progress);
    return {
      index,
      progress,
      x: sample.x,
      y: sample.y,
      tx: sample.tx,
      ty: sample.ty,
      nx: sample.nx,
      ny: sample.ny,
      halfWidth: sample.halfWidth,
    };
  });
}

function buildItemBoxRow(
  idPrefix: string,
  samples: readonly TrackSamplePoint[],
  progress: number,
  offsets: readonly number[],
): TrackItemBoxAnchor[] {
  const s = getSampleAtProgress(samples, progress);
  return offsets.map((latOffset, idx) => ({
    id: `${idPrefix}-${idx}`,
    x: s.x + s.nx * latOffset,
    y: s.y + s.ny * latOffset,
  }));
}

function makePadAt(
  id: string,
  samples: readonly TrackSamplePoint[],
  progress: number,
  lateralOffset = 0,
  width = 48,
  length = 82,
): TrackBoostPad {
  const s = getSampleAtProgress(samples, progress);
  return {
    id,
    x: s.x + s.nx * lateralOffset,
    y: s.y + s.ny * lateralOffset,
    angle: Math.atan2(s.ty, s.tx),
    width,
    length,
  };
}

function makeRampAt(
  id: string,
  samples: readonly TrackSamplePoint[],
  progress: number,
  lateralOffset = 0,
  width = 76,
  length = 74,
  launchVz = 220,
): TrackRamp {
  const s = getSampleAtProgress(samples, progress);
  return {
    id,
    x: s.x + s.nx * lateralOffset,
    y: s.y + s.ny * lateralOffset,
    angle: Math.atan2(s.ty, s.tx),
    width,
    length,
    launchVz,
  };
}

function makeObstacleAt(
  id: string,
  kind: TrackObstacle['kind'],
  samples: readonly TrackSamplePoint[],
  progress: number,
  lateralOffset: number,
  radius = 20,
): TrackObstacle {
  const s = getSampleAtProgress(samples, progress);
  return {
    id,
    kind,
    x: s.x + s.nx * lateralOffset,
    y: s.y + s.ny * lateralOffset,
    radius,
  };
}

function generateTrackDecor(
  samples: readonly TrackSamplePoint[],
  shortcuts: readonly TrackShortcut[],
  worldWidth: number,
  worldHeight: number,
  kinds: TrackDecorProp['kind'][],
  count: number,
  seed: number,
  minClearance = 155,
  colors?: readonly string[],
): TrackDecorProp[] {
  const props: TrackDecorProp[] = [];
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  let attempts = 0;
  while (props.length < count && attempts < count * 14) {
    attempts += 1;
    const x = 90 + rand() * (worldWidth - 180);
    const y = 90 + rand() * (worldHeight - 180);

    let tooClose = false;
    for (let i = 0; i < samples.length; i += 2) {
      const sp = samples[i];
      if (Math.hypot(x - sp.x, y - sp.y) < sp.halfWidth + sp.shoulderWidth + minClearance * 0.45) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    for (const sc of shortcuts) {
      for (let i = 0; i < sc.samples.length; i += 2) {
        const sp = sc.samples[i];
        if (Math.hypot(x - sp.x, y - sp.y) < sp.halfWidth + sp.shoulderWidth + 68) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) break;
    }
    if (tooClose) continue;

    const kind = kinds[Math.floor(rand() * kinds.length)];
    props.push({
      kind,
      x,
      y,
      scale: 0.78 + rand() * 0.65,
      rotation: rand() * Math.PI * 2,
      colorHex: colors ? colors[Math.floor(rand() * colors.length)] : undefined,
    });
  }

  return props;
}

// ==================== CIRCUITO 1: COSTA VERDE ====================
const costaWaypoints: TrackWaypoint[] = [
  { x: 1180, y: 1810, halfWidth: 96, shoulderWidth: 36 }, // Recta principal / Largada
  { x: 1840, y: 1810, halfWidth: 96, shoulderWidth: 36 },
  { x: 2490, y: 1710, halfWidth: 92, shoulderWidth: 38 },
  { x: 2810, y: 1320, halfWidth: 88, shoulderWidth: 34 }, // Curva playa este
  { x: 2630, y: 880, halfWidth: 86, shoulderWidth: 32, surface: 'wood' }, // Puente sobre bahía
  { x: 2770, y: 460, halfWidth: 86, shoulderWidth: 36 },
  { x: 2330, y: 290, halfWidth: 86, shoulderWidth: 38 }, // Horquilla norte
  { x: 1820, y: 450, halfWidth: 88, shoulderWidth: 38 },
  { x: 1470, y: 790, halfWidth: 90, shoulderWidth: 40 }, // Bahía interior (sector de atajo)
  { x: 1090, y: 430, halfWidth: 88, shoulderWidth: 38 },
  { x: 610, y: 330, halfWidth: 86, shoulderWidth: 36 },
  { x: 350, y: 690, halfWidth: 88, shoulderWidth: 36 },
  { x: 400, y: 1210, halfWidth: 90, shoulderWidth: 36 },
  { x: 620, y: 1680, halfWidth: 94, shoulderWidth: 36 },
];

const costaSpline = buildClosedSplineSamples(costaWaypoints, 300);
const costaCheckpoints = buildCheckpoints(costaSpline.samples, [
  0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875,
]);

// Atajo Costa Verde: corta el rodeo norte entre 0.39 y 0.50 -> pasa dentro del sector 3 -> 4 (0.375..0.50)
const costaEntry = getSampleAtProgress(costaSpline.samples, 0.39);
const costaExit = getSampleAtProgress(costaSpline.samples, 0.49);
const costaShortcut: TrackShortcut = {
  id: 'costa-selva',
  name: 'Sendero de palmeras',
  entryProgress: 0.39,
  exitProgress: 0.49,
  sectorCheckpointIndex: 3,
  samples: buildOpenShortcutSamples(
    [
      { x: costaEntry.x, y: costaEntry.y, halfWidth: 56, shoulderWidth: 26, surface: 'dirt' },
      { x: 1890, y: 470, halfWidth: 50, shoulderWidth: 24, surface: 'dirt' },
      { x: 1680, y: 570, halfWidth: 50, shoulderWidth: 24, surface: 'dirt' },
      { x: costaExit.x, y: costaExit.y, halfWidth: 56, shoulderWidth: 26, surface: 'dirt' },
    ],
    44,
    0.39,
    0.49,
  ),
};

export const TRACK_COSTA_VERDE: KartTrackDefinition = {
  id: 'costa-verde',
  name: 'Costa Verde',
  subtitle: 'Bahías turquesa, puente de madera, césped tropical y sendero entre palmeras.',
  difficultyLabel: 'Accesible',
  recommendedLaps: 3,
  worldWidth: 3200,
  worldHeight: 2200,
  totalLength: costaSpline.totalLength,
  palette: {
    bgHex: '#0D2D24',
    offRoadHex: '#185C37',
    offRoadPatternHex: '#207246',
    asphaltHex: '#2A313D',
    asphaltEdgeHex: '#CBD5E1',
    curbPrimaryHex: '#F97316',
    curbSecondaryHex: '#F8FAFC',
    accentHex: '#34D399',
    waterOrChasmHex: '#0891B2',
  },
  samples: costaSpline.samples,
  checkpoints: costaCheckpoints,
  shortcuts: [costaShortcut],
  boostPads: [
    makePadAt('cv-pad-1', costaSpline.samples, 0.14, 0),
    makePadAt('cv-pad-2', costaSpline.samples, 0.68, -28),
    {
      id: 'cv-pad-short',
      x: costaShortcut.samples[22].x,
      y: costaShortcut.samples[22].y,
      angle: Math.atan2(costaShortcut.samples[22].ty, costaShortcut.samples[22].tx),
      width: 44,
      length: 76,
    },
  ],
  ramps: [makeRampAt('cv-ramp-bridge', costaSpline.samples, 0.255, 0, 82, 70, 210)],
  obstacles: [
    makeObstacleAt('cv-obs-1', 'log', costaSpline.samples, 0.21, 36, 20),
    makeObstacleAt('cv-obs-2', 'rock', costaSpline.samples, 0.56, -34, 21),
    makeObstacleAt('cv-obs-3', 'log', costaSpline.samples, 0.81, 32, 20),
  ],
  itemBoxes: [
    ...buildItemBoxRow('cv-box-a', costaSpline.samples, 0.18, [-44, 0, 44]),
    ...buildItemBoxRow('cv-box-b', costaSpline.samples, 0.54, [-44, 0, 44]),
    ...buildItemBoxRow('cv-box-c', costaSpline.samples, 0.85, [-44, 0, 44]),
  ],
  structures: [
    { id: 'cv-bridge', kind: 'bridge', startProgress: 0.22, endProgress: 0.3, label: 'Puente Bahía' },
  ],
  zones: [
    { kind: 'water', x: 2950, y: 920, rx: 360, ry: 270, rotation: -0.2 },
    { kind: 'water', x: 1470, y: 1120, rx: 280, ry: 170, rotation: 0.12 },
  ],
  decor: generateTrackDecor(
    costaSpline.samples,
    [costaShortcut],
    3200,
    2200,
    ['palm', 'bush', 'palm'],
    74,
    1024,
  ),
};

// ==================== CIRCUITO 2: CIUDAD NEÓN ====================
const neonWaypoints: TrackWaypoint[] = [
  { x: 1020, y: 1840, halfWidth: 92, shoulderWidth: 30 }, // Avenida Principal
  { x: 2040, y: 1840, halfWidth: 92, shoulderWidth: 30 },
  { x: 2680, y: 1740, halfWidth: 84, shoulderWidth: 28 }, // Curva 90° este
  { x: 2820, y: 1320, halfWidth: 80, shoulderWidth: 26 },
  { x: 2370, y: 1120, halfWidth: 78, shoulderWidth: 26 }, // Chicane técnica
  { x: 2770, y: 780, halfWidth: 78, shoulderWidth: 26 },
  { x: 2630, y: 340, halfWidth: 82, shoulderWidth: 28 },
  { x: 2060, y: 320, halfWidth: 82, shoulderWidth: 28 },
  { x: 1650, y: 630, halfWidth: 84, shoulderWidth: 28 }, // Túnel luminoso
  { x: 1260, y: 340, halfWidth: 80, shoulderWidth: 28 },
  { x: 650, y: 320, halfWidth: 80, shoulderWidth: 28 },
  { x: 350, y: 600, halfWidth: 78, shoulderWidth: 28 },
  { x: 640, y: 980, halfWidth: 76, shoulderWidth: 26 }, // Tramo estrecho S
  { x: 350, y: 1390, halfWidth: 80, shoulderWidth: 28 },
  { x: 520, y: 1780, halfWidth: 88, shoulderWidth: 30 },
];

const neonSpline = buildClosedSplineSamples(neonWaypoints, 310);
const neonCheckpoints = buildCheckpoints(neonSpline.samples, [
  0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875,
]);

// Atajo Ciudad Neón: callejón tecnológico entre 0.64 y 0.74 (dentro sector 5 -> 6)
const neonEntry = getSampleAtProgress(neonSpline.samples, 0.64);
const neonExit = getSampleAtProgress(neonSpline.samples, 0.74);
const neonShortcut: TrackShortcut = {
  id: 'neon-callejon',
  name: 'Pasaje Subterráneo',
  entryProgress: 0.64,
  exitProgress: 0.74,
  sectorCheckpointIndex: 5,
  samples: buildOpenShortcutSamples(
    [
      { x: neonEntry.x, y: neonEntry.y, halfWidth: 52, shoulderWidth: 18, surface: 'asphalt' },
      { x: 740, y: 490, halfWidth: 48, shoulderWidth: 18, surface: 'asphalt' },
      { x: 590, y: 740, halfWidth: 48, shoulderWidth: 18, surface: 'asphalt' },
      { x: neonExit.x, y: neonExit.y, halfWidth: 52, shoulderWidth: 18, surface: 'asphalt' },
    ],
    44,
    0.64,
    0.74,
  ),
};

export const TRACK_CIUDAD_NEON: KartTrackDefinition = {
  id: 'ciudad-neon',
  name: 'Ciudad Neón',
  subtitle: 'Asfalto nocturno, túneles luminosos, chicanes urbanas y curvas de derrape técnico.',
  difficultyLabel: 'Técnica',
  recommendedLaps: 3,
  worldWidth: 3200,
  worldHeight: 2200,
  totalLength: neonSpline.totalLength,
  palette: {
    bgHex: '#070A14',
    offRoadHex: '#0E1526',
    offRoadPatternHex: '#15203A',
    asphaltHex: '#1A202E',
    asphaltEdgeHex: '#38BDF8',
    curbPrimaryHex: '#EC4899',
    curbSecondaryHex: '#06B6D4',
    accentHex: '#38BDF8',
    waterOrChasmHex: '#020617',
  },
  samples: neonSpline.samples,
  checkpoints: neonCheckpoints,
  shortcuts: [neonShortcut],
  boostPads: [
    makePadAt('cn-pad-1', neonSpline.samples, 0.08, 0),
    makePadAt('cn-pad-2', neonSpline.samples, 0.34, 24),
    makePadAt('cn-pad-3', neonSpline.samples, 0.56, -20),
    {
      id: 'cn-pad-short',
      x: neonShortcut.samples[20].x,
      y: neonShortcut.samples[20].y,
      angle: Math.atan2(neonShortcut.samples[20].ty, neonShortcut.samples[20].tx),
      width: 40,
      length: 74,
    },
  ],
  ramps: [makeRampAt('cn-ramp-1', neonSpline.samples, 0.89, 0, 72, 68, 200)],
  obstacles: [
    makeObstacleAt('cn-pylon-1', 'pylon', neonSpline.samples, 0.22, -26, 17),
    makeObstacleAt('cn-pylon-2', 'pylon', neonSpline.samples, 0.28, 28, 17),
    makeObstacleAt('cn-pylon-3', 'pylon', neonSpline.samples, 0.77, 0, 18),
    makeObstacleAt('cn-pylon-4', 'pylon', neonSpline.samples, 0.83, -24, 17),
  ],
  itemBoxes: [
    ...buildItemBoxRow('cn-box-a', neonSpline.samples, 0.16, [-42, 0, 42]),
    ...buildItemBoxRow('cn-box-b', neonSpline.samples, 0.45, [-42, 0, 42]),
    ...buildItemBoxRow('cn-box-c', neonSpline.samples, 0.8, [-42, 0, 42]),
  ],
  structures: [
    { id: 'cn-tunnel-1', kind: 'tunnel', startProgress: 0.48, endProgress: 0.55, label: 'Túnel Central' },
    { id: 'cn-tunnel-2', kind: 'tunnel', startProgress: 0.91, endProgress: 0.96, label: 'Arco Meta' },
  ],
  zones: [],
  decor: generateTrackDecor(
    neonSpline.samples,
    [neonShortcut],
    3200,
    2200,
    ['building', 'billboard', 'lamp'],
    86,
    2048,
    145,
    ['#38BDF8', '#EC4899', '#A855F7', '#F59E0B'],
  ),
};

// ==================== CIRCUITO 3: MONTAÑA EXTREMA ====================
const montanaWaypoints: TrackWaypoint[] = [
  { x: 1050, y: 1830, halfWidth: 92, shoulderWidth: 34 }, // Base de montaña
  { x: 2050, y: 1830, halfWidth: 92, shoulderWidth: 34 },
  { x: 2730, y: 1680, halfWidth: 84, shoulderWidth: 30, surface: 'dirt' },
  { x: 2840, y: 1200, halfWidth: 80, shoulderWidth: 28 },
  { x: 2260, y: 1030, halfWidth: 78, shoulderWidth: 28, surface: 'dirt' }, // Zigzag alpino
  { x: 2680, y: 580, halfWidth: 78, shoulderWidth: 28 },
  { x: 2240, y: 310, halfWidth: 82, shoulderWidth: 28 }, // Cumbre rocosa
  { x: 1700, y: 380, halfWidth: 82, shoulderWidth: 26, surface: 'wood' }, // Puente sobre abismo
  { x: 1240, y: 650, halfWidth: 82, shoulderWidth: 32 },
  { x: 820, y: 330, halfWidth: 80, shoulderWidth: 30 },
  { x: 370, y: 490, halfWidth: 80, shoulderWidth: 32, surface: 'sand' }, // Cuenca arenosa
  { x: 390, y: 980, halfWidth: 82, shoulderWidth: 32, surface: 'sand' },
  { x: 810, y: 1280, halfWidth: 82, shoulderWidth: 32 },
  { x: 430, y: 1660, halfWidth: 86, shoulderWidth: 34 },
];

const montanaSpline = buildClosedSplineSamples(montanaWaypoints, 310);
const montanaCheckpoints = buildCheckpoints(montanaSpline.samples, [
  0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875,
]);

// Atajo Montaña Extrema: salto arriesgado por cornisa entre 0.51 y 0.61 (sector 4 -> 5)
const montanaEntry = getSampleAtProgress(montanaSpline.samples, 0.51);
const montanaExit = getSampleAtProgress(montanaSpline.samples, 0.61);
const montanaShortcut: TrackShortcut = {
  id: 'montana-cornisa',
  name: 'Salto del Barranco',
  entryProgress: 0.51,
  exitProgress: 0.61,
  sectorCheckpointIndex: 4,
  samples: buildOpenShortcutSamples(
    [
      { x: montanaEntry.x, y: montanaEntry.y, halfWidth: 52, shoulderWidth: 20, surface: 'dirt' },
      { x: 1320, y: 470, halfWidth: 46, shoulderWidth: 18, surface: 'dirt' },
      { x: 1090, y: 430, halfWidth: 46, shoulderWidth: 18, surface: 'dirt' },
      { x: montanaExit.x, y: montanaExit.y, halfWidth: 52, shoulderWidth: 20, surface: 'dirt' },
    ],
    42,
    0.51,
    0.61,
  ),
};

export const TRACK_MONTANA_EXTREMA: KartTrackDefinition = {
  id: 'montana-extrema',
  name: 'Montaña Extrema',
  subtitle: 'Acantilados con barreras, túneles de roca, arena, rampas de salto y atajos arriesgados.',
  difficultyLabel: 'Extrema',
  recommendedLaps: 3,
  worldWidth: 3200,
  worldHeight: 2200,
  totalLength: montanaSpline.totalLength,
  palette: {
    bgHex: '#1C1411',
    offRoadHex: '#4A3122',
    offRoadPatternHex: '#5E3F2C',
    asphaltHex: '#33363F',
    asphaltEdgeHex: '#D97706',
    curbPrimaryHex: '#FACC15',
    curbSecondaryHex: '#1E293B',
    accentHex: '#F97316',
    waterOrChasmHex: '#0A0706',
  },
  samples: montanaSpline.samples,
  checkpoints: montanaCheckpoints,
  shortcuts: [montanaShortcut],
  boostPads: [
    makePadAt('me-pad-1', montanaSpline.samples, 0.16, 0),
    makePadAt('me-pad-2', montanaSpline.samples, 0.45, 0),
    makePadAt('me-pad-3', montanaSpline.samples, 0.87, 18),
    {
      id: 'me-pad-short',
      x: montanaShortcut.samples[22].x,
      y: montanaShortcut.samples[22].y,
      angle: Math.atan2(montanaShortcut.samples[22].ty, montanaShortcut.samples[22].tx),
      width: 42,
      length: 74,
    },
  ],
  ramps: [
    makeRampAt('me-ramp-1', montanaSpline.samples, 0.29, 0, 74, 70, 235),
    makeRampAt('me-ramp-2', montanaSpline.samples, 0.72, 0, 74, 70, 235),
    {
      id: 'me-ramp-short',
      x: montanaShortcut.samples[14].x,
      y: montanaShortcut.samples[14].y,
      angle: Math.atan2(montanaShortcut.samples[14].ty, montanaShortcut.samples[14].tx),
      width: 58,
      length: 62,
      launchVz: 250,
    },
  ],
  obstacles: [
    makeObstacleAt('me-rock-1', 'boulder', montanaSpline.samples, 0.24, 34, 22),
    makeObstacleAt('me-rock-2', 'boulder', montanaSpline.samples, 0.39, -30, 22),
    makeObstacleAt('me-rock-3', 'rock', montanaSpline.samples, 0.68, 30, 20),
    makeObstacleAt('me-rock-4', 'boulder', montanaSpline.samples, 0.81, -28, 22),
  ],
  itemBoxes: [
    ...buildItemBoxRow('me-box-a', montanaSpline.samples, 0.13, [-42, 0, 42]),
    ...buildItemBoxRow('me-box-b', montanaSpline.samples, 0.48, [-42, 0, 42]),
    ...buildItemBoxRow('me-box-c', montanaSpline.samples, 0.78, [-42, 0, 42]),
  ],
  structures: [
    { id: 'me-bridge-1', kind: 'bridge', startProgress: 0.43, endProgress: 0.5, label: 'Puente Abismo' },
    { id: 'me-tunnel-1', kind: 'tunnel', startProgress: 0.84, endProgress: 0.91, label: 'Túnel Roca' },
  ],
  zones: [
    { kind: 'chasm', x: 1520, y: 520, rx: 240, ry: 170, rotation: -0.3 },
    { kind: 'chasm', x: 1460, y: 1200, rx: 340, ry: 220, rotation: 0.1 },
  ],
  decor: generateTrackDecor(
    montanaSpline.samples,
    [montanaShortcut],
    3200,
    2200,
    ['peak', 'pine', 'peak'],
    82,
    4096,
  ),
};

export const KART_TRACKS: readonly KartTrackDefinition[] = [
  TRACK_COSTA_VERDE,
  TRACK_CIUDAD_NEON,
  TRACK_MONTANA_EXTREMA,
] as const;

export function getKartTrackById(trackId: KartTrackId): KartTrackDefinition {
  return KART_TRACKS.find((t) => t.id === trackId) ?? KART_TRACKS[0];
}
