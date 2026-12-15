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
  const subSteps = 30;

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
      const sh1 = p1.shoulderWidth ?? 52;
      const sh2 = p2.shoulderWidth ?? 52;
      const shoulderWidth = sh1 + (sh2 - sh1) * t;
      const surface = t < 0.5 ? (p1.surface ?? 'asphalt') : (p2.surface ?? 'asphalt');
      rawPoints.push({ x, y, halfWidth, shoulderWidth, surface });
    }
  }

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
    const steps = 18;
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      raw.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        halfWidth: p1.halfWidth + (p2.halfWidth - p1.halfWidth) * t,
        shoulderWidth:
          (p1.shoulderWidth ?? 34) + ((p2.shoulderWidth ?? 34) - (p1.shoulderWidth ?? 34)) * t,
        surface: p1.surface ?? 'dirt',
      });
    }
  }
  const last = points[points.length - 1];
  raw.push({
    x: last.x,
    y: last.y,
    halfWidth: last.halfWidth,
    shoulderWidth: last.shoulderWidth ?? 34,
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
  width = 76,
  length = 122,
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
  width = 128,
  length = 104,
  launchVz = 230,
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
  radius = 25,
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
  minClearance = 210,
  colors?: readonly string[],
): TrackDecorProp[] {
  const props: TrackDecorProp[] = [];
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  let attempts = 0;
  while (props.length < count && attempts < count * 16) {
    attempts += 1;
    const x = 130 + rand() * (worldWidth - 260);
    const y = 130 + rand() * (worldHeight - 260);

    let tooClose = false;
    for (let i = 0; i < samples.length; i += 2) {
      const sp = samples[i];
      if (
        Math.hypot(x - sp.x, y - sp.y) <
        sp.halfWidth + sp.shoulderWidth + minClearance * 0.48
      ) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    for (const sc of shortcuts) {
      for (let i = 0; i < sc.samples.length; i += 2) {
        const sp = sc.samples[i];
        if (Math.hypot(x - sp.x, y - sp.y) < sp.halfWidth + sp.shoulderWidth + 86) {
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
      scale: 0.95 + rand() * 0.72,
      rotation: rand() * Math.PI * 2,
      colorHex: colors ? colors[Math.floor(rand() * colors.length)] : undefined,
    });
  }

  return props;
}

// ==================== CIRCUITO 1: COSTA VERDE (5800 x 3800) ====================
// Pista amplia costera (370-430 px de asfalto), puente largo, bahía interior y sendero atajo.
const costaWaypoints: TrackWaypoint[] = [
  { x: 1850, y: 3280, halfWidth: 215, shoulderWidth: 60 }, // Recta principal / Largada amplia
  { x: 3550, y: 3280, halfWidth: 215, shoulderWidth: 60 },
  { x: 4720, y: 3120, halfWidth: 205, shoulderWidth: 58 }, // Curvón veloz sureste
  { x: 5280, y: 2420, halfWidth: 196, shoulderWidth: 56 },
  { x: 5160, y: 1640, halfWidth: 192, shoulderWidth: 52, surface: 'wood' }, // Puente sobre bahía
  { x: 5260, y: 840, halfWidth: 196, shoulderWidth: 56 },
  { x: 4520, y: 440, halfWidth: 196, shoulderWidth: 56 }, // Recta faro norte
  { x: 3680, y: 540, halfWidth: 192, shoulderWidth: 56 },
  { x: 3380, y: 1290, halfWidth: 195, shoulderWidth: 58 }, // Península sur interior
  { x: 2640, y: 1350, halfWidth: 195, shoulderWidth: 58 },
  { x: 2220, y: 560, halfWidth: 192, shoulderWidth: 56 }, // Curva mirador norte
  { x: 1320, y: 440, halfWidth: 196, shoulderWidth: 56 },
  { x: 580, y: 860, halfWidth: 192, shoulderWidth: 54 }, // Descenso oeste
  { x: 640, y: 1640, halfWidth: 195, shoulderWidth: 56 },
  { x: 1320, y: 2050, halfWidth: 195, shoulderWidth: 56 }, // Sector S tropical
  { x: 600, y: 2540, halfWidth: 196, shoulderWidth: 56 },
  { x: 820, y: 3180, halfWidth: 205, shoulderWidth: 58 }, // Curva ingreso a recta meta
];

const costaSpline = buildClosedSplineSamples(costaWaypoints, 620);
const costaCheckpoints = buildCheckpoints(costaSpline.samples, [
  0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875,
]);

// Atajo Costa Verde: corta el sector S tropical oeste entre 0.762 y 0.862 (dentro del sector 6 -> 7: 0.750..0.875)
const costaEntry = getSampleAtProgress(costaSpline.samples, 0.762);
const costaExit = getSampleAtProgress(costaSpline.samples, 0.862);
const costaShortcut: TrackShortcut = {
  id: 'costa-selva',
  name: 'Sendero de palmeras',
  entryProgress: 0.762,
  exitProgress: 0.862,
  sectorCheckpointIndex: 6,
  samples: buildOpenShortcutSamples(
    [
      { x: costaEntry.x, y: costaEntry.y, halfWidth: 108, shoulderWidth: 38, surface: 'dirt' },
      {
        x: costaEntry.x * 0.65 + costaExit.x * 0.35 - 70,
        y: costaEntry.y * 0.65 + costaExit.y * 0.35 + 15,
        halfWidth: 96,
        shoulderWidth: 34,
        surface: 'dirt',
      },
      {
        x: costaEntry.x * 0.35 + costaExit.x * 0.65 - 70,
        y: costaEntry.y * 0.35 + costaExit.y * 0.65 - 15,
        halfWidth: 96,
        shoulderWidth: 34,
        surface: 'dirt',
      },
      { x: costaExit.x, y: costaExit.y, halfWidth: 108, shoulderWidth: 38, surface: 'dirt' },
    ],
    60,
    0.762,
    0.862,
  ),
};

export const TRACK_COSTA_VERDE: KartTrackDefinition = {
  id: 'costa-verde',
  name: 'Costa Verde',
  subtitle: 'Autopista costera amplia, puente de madera sobre bahía turquesa y sendero entre palmeras.',
  difficultyLabel: 'Accesible',
  recommendedLaps: 3,
  worldWidth: 5800,
  worldHeight: 3800,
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
    makePadAt('cv-pad-1', costaSpline.samples, 0.08, 0, 82, 130),
    makePadAt('cv-pad-2', costaSpline.samples, 0.32, -62, 78, 125),
    makePadAt('cv-pad-3', costaSpline.samples, 0.64, 58, 78, 125),
    makePadAt('cv-pad-4', costaSpline.samples, 0.91, -40, 82, 130),
    {
      id: 'cv-pad-short',
      x: costaShortcut.samples[30].x,
      y: costaShortcut.samples[30].y,
      angle: Math.atan2(costaShortcut.samples[30].ty, costaShortcut.samples[30].tx),
      width: 74,
      length: 120,
    },
  ],
  ramps: [
    makeRampAt('cv-ramp-bridge', costaSpline.samples, 0.23, 0, 136, 108, 225),
    makeRampAt('cv-ramp-west', costaSpline.samples, 0.72, 42, 128, 104, 215),
  ],
  obstacles: [
    makeObstacleAt('cv-obs-1', 'log', costaSpline.samples, 0.17, 94, 26),
    makeObstacleAt('cv-obs-2', 'rock', costaSpline.samples, 0.35, -92, 26),
    makeObstacleAt('cv-obs-3', 'log', costaSpline.samples, 0.56, 86, 26),
    makeObstacleAt('cv-obs-4', 'rock', costaSpline.samples, 0.79, -90, 26),
  ],
  itemBoxes: [
    ...buildItemBoxRow('cv-box-a', costaSpline.samples, 0.14, [-108, -36, 36, 108]),
    ...buildItemBoxRow('cv-box-b', costaSpline.samples, 0.495, [-100, -34, 34, 100]),
    ...buildItemBoxRow('cv-box-c', costaSpline.samples, 0.69, [-100, -34, 34, 100]),
    ...buildItemBoxRow('cv-box-d', costaSpline.samples, 0.87, [-104, -35, 35, 104]),
  ],
  structures: [
    { id: 'cv-bridge', kind: 'bridge', startProgress: 0.21, endProgress: 0.29, label: 'Puente Bahía' },
  ],
  zones: [
    { kind: 'water', x: 5460, y: 1640, rx: 320, ry: 520, rotation: 0.04 },
    { kind: 'water', x: 3000, y: 2150, rx: 640, ry: 380, rotation: 0.08 },
  ],
  decor: generateTrackDecor(
    costaSpline.samples,
    [costaShortcut],
    5800,
    3800,
    ['palm', 'bush', 'palm'],
    130,
    1024,
  ),
};

// ==================== CIRCUITO 2: CIUDAD NEÓN (5800 x 3800) ====================
// Circuito urbano ancho (330-410 px), rectas veloces, chicanes técnicas, 2 túneles luminosos y pasaje subterráneo.
const neonWaypoints: TrackWaypoint[] = [
  { x: 1750, y: 3300, halfWidth: 205, shoulderWidth: 52 }, // Avenida Principal / Largada
  { x: 3750, y: 3300, halfWidth: 205, shoulderWidth: 52 }, // Recta DRS / Nitro
  { x: 4950, y: 3200, halfWidth: 185, shoulderWidth: 48 }, // Curva Estadio Este
  { x: 5260, y: 2520, halfWidth: 176, shoulderWidth: 46 },
  { x: 4480, y: 2180, halfWidth: 170, shoulderWidth: 46 }, // Chicane Plaza Láser
  { x: 4380, y: 1500, halfWidth: 170, shoulderWidth: 46 },
  { x: 5240, y: 1180, halfWidth: 176, shoulderWidth: 48 }, // Curva Torre Norte
  { x: 5120, y: 460, halfWidth: 182, shoulderWidth: 48 },
  { x: 4050, y: 420, halfWidth: 184, shoulderWidth: 48 }, // Autopista elevada norte
  { x: 3280, y: 1060, halfWidth: 180, shoulderWidth: 46 }, // Túnel Central Luminoso
  { x: 2480, y: 460, halfWidth: 180, shoulderWidth: 48 },
  { x: 1320, y: 440, halfWidth: 182, shoulderWidth: 48 }, // Recta Distrito Tecnológico
  { x: 560, y: 740, halfWidth: 176, shoulderWidth: 46 },
  { x: 600, y: 1480, halfWidth: 170, shoulderWidth: 46 }, // Enlazadas S oeste
  { x: 1440, y: 1820, halfWidth: 175, shoulderWidth: 48 },
  { x: 580, y: 2320, halfWidth: 176, shoulderWidth: 48 }, // Horquilla Puerto Digital
  { x: 680, y: 3140, halfWidth: 192, shoulderWidth: 50 },
];

const neonSpline = buildClosedSplineSamples(neonWaypoints, 650);
const neonCheckpoints = buildCheckpoints(neonSpline.samples, [
  0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875,
]);

// Atajo Ciudad Neón: pasaje rápido entre 0.768 y 0.864 (dentro sector 6 -> 7: 0.750..0.875)
const neonEntry = getSampleAtProgress(neonSpline.samples, 0.768);
const neonExit = getSampleAtProgress(neonSpline.samples, 0.864);
const neonShortcut: TrackShortcut = {
  id: 'neon-callejon',
  name: 'Pasaje Subterráneo',
  entryProgress: 0.768,
  exitProgress: 0.864,
  sectorCheckpointIndex: 6,
  samples: buildOpenShortcutSamples(
    [
      { x: neonEntry.x, y: neonEntry.y, halfWidth: 98, shoulderWidth: 32, surface: 'asphalt' },
      {
        x: neonEntry.x * 0.64 + neonExit.x * 0.36 - 85,
        y: neonEntry.y * 0.64 + neonExit.y * 0.36 + 10,
        halfWidth: 90,
        shoulderWidth: 30,
        surface: 'asphalt',
      },
      {
        x: neonEntry.x * 0.34 + neonExit.x * 0.66 - 75,
        y: neonEntry.y * 0.34 + neonExit.y * 0.66 - 10,
        halfWidth: 90,
        shoulderWidth: 30,
        surface: 'asphalt',
      },
      { x: neonExit.x, y: neonExit.y, halfWidth: 98, shoulderWidth: 32, surface: 'asphalt' },
    ],
    60,
    0.768,
    0.864,
  ),
};

export const TRACK_CIUDAD_NEON: KartTrackDefinition = {
  id: 'ciudad-neon',
  name: 'Ciudad Neón',
  subtitle: 'Avenidas anchas nocturnas, túneles de neón, chicanes técnicas y adelantamientos al límite.',
  difficultyLabel: 'Técnica',
  recommendedLaps: 3,
  worldWidth: 5800,
  worldHeight: 3800,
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
    makePadAt('cn-pad-1', neonSpline.samples, 0.06, 0, 80, 128),
    makePadAt('cn-pad-2', neonSpline.samples, 0.29, 54, 76, 122),
    makePadAt('cn-pad-3', neonSpline.samples, 0.56, -50, 76, 122),
    makePadAt('cn-pad-4', neonSpline.samples, 0.89, 0, 80, 128),
    {
      id: 'cn-pad-short',
      x: neonShortcut.samples[28].x,
      y: neonShortcut.samples[28].y,
      angle: Math.atan2(neonShortcut.samples[28].ty, neonShortcut.samples[28].tx),
      width: 72,
      length: 118,
    },
  ],
  ramps: [
    makeRampAt('cn-ramp-1', neonSpline.samples, 0.59, 0, 126, 100, 215),
    makeRampAt('cn-ramp-2', neonSpline.samples, 0.92, 0, 132, 102, 220),
  ],
  obstacles: [
    makeObstacleAt('cn-pylon-1', 'pylon', neonSpline.samples, 0.21, -78, 22),
    makeObstacleAt('cn-pylon-2', 'pylon', neonSpline.samples, 0.27, 82, 22),
    makeObstacleAt('cn-pylon-3', 'pylon', neonSpline.samples, 0.77, -70, 22),
    makeObstacleAt('cn-pylon-4', 'pylon', neonSpline.samples, 0.83, 76, 22),
  ],
  itemBoxes: [
    ...buildItemBoxRow('cn-box-a', neonSpline.samples, 0.14, [-102, -34, 34, 102]),
    ...buildItemBoxRow('cn-box-b', neonSpline.samples, 0.43, [-94, -32, 32, 94]),
    ...buildItemBoxRow('cn-box-c', neonSpline.samples, 0.61, [-94, -32, 32, 94]),
    ...buildItemBoxRow('cn-box-d', neonSpline.samples, 0.85, [-98, -33, 33, 98]),
  ],
  structures: [
    { id: 'cn-tunnel-1', kind: 'tunnel', startProgress: 0.47, endProgress: 0.54, label: 'Túnel Central' },
    { id: 'cn-tunnel-2', kind: 'tunnel', startProgress: 0.94, endProgress: 0.98, label: 'Arco Meta' },
  ],
  zones: [],
  decor: generateTrackDecor(
    neonSpline.samples,
    [neonShortcut],
    5800,
    3800,
    ['building', 'billboard', 'lamp'],
    150,
    2048,
    200,
    ['#38BDF8', '#EC4899', '#A855F7', '#F59E0B'],
  ),
};

// ==================== CIRCUITO 3: MONTAÑA EXTREMA (5800 x 3800) ====================
// Trazado largo de alta montaña con tierra, puente del abismo, cuenca de arena, saltos y atajo de cornisa.
const montanaWaypoints: TrackWaypoint[] = [
  { x: 1850, y: 3300, halfWidth: 202, shoulderWidth: 54 }, // Base de Montaña / Largada
  { x: 3760, y: 3300, halfWidth: 202, shoulderWidth: 54 }, // Recta del Valle
  { x: 4960, y: 3040, halfWidth: 186, shoulderWidth: 50, surface: 'dirt' },
  { x: 5280, y: 2280, halfWidth: 176, shoulderWidth: 48 }, // Subida acantilado este
  { x: 4400, y: 1960, halfWidth: 170, shoulderWidth: 48, surface: 'dirt' }, // Zigzag alpino
  { x: 5180, y: 1340, halfWidth: 172, shoulderWidth: 48 },
  { x: 4920, y: 540, halfWidth: 176, shoulderWidth: 48 }, // Cumbre norte
  { x: 3940, y: 420, halfWidth: 180, shoulderWidth: 48 },
  { x: 2940, y: 620, halfWidth: 176, shoulderWidth: 46, surface: 'wood' }, // Puente sobre abismo
  { x: 2180, y: 1180, halfWidth: 176, shoulderWidth: 50 }, // Descenso al cráter
  { x: 1420, y: 520, halfWidth: 176, shoulderWidth: 48 },
  { x: 600, y: 680, halfWidth: 176, shoulderWidth: 50, surface: 'sand' }, // Cuenca arenosa
  { x: 560, y: 1480, halfWidth: 180, shoulderWidth: 50, surface: 'sand' },
  { x: 1380, y: 1940, halfWidth: 176, shoulderWidth: 50 }, // Curva Roca Roja
  { x: 580, y: 2480, halfWidth: 178, shoulderWidth: 50 }, // Horquilla del barranco
  { x: 820, y: 3180, halfWidth: 192, shoulderWidth: 52 },
];

const montanaSpline = buildClosedSplineSamples(montanaWaypoints, 650);
const montanaCheckpoints = buildCheckpoints(montanaSpline.samples, [
  0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875,
]);

// Atajo Montaña Extrema: cornisa aérea entre 0.258 y 0.362 (dentro sector 2 -> 3: 0.250..0.375)
const montanaEntry = getSampleAtProgress(montanaSpline.samples, 0.258);
const montanaExit = getSampleAtProgress(montanaSpline.samples, 0.362);
const montanaShortcut: TrackShortcut = {
  id: 'montana-cornisa',
  name: 'Salto del Barranco',
  entryProgress: 0.258,
  exitProgress: 0.362,
  sectorCheckpointIndex: 2,
  samples: buildOpenShortcutSamples(
    [
      { x: montanaEntry.x, y: montanaEntry.y, halfWidth: 96, shoulderWidth: 34, surface: 'dirt' },
      {
        x: montanaEntry.x * 0.65 + montanaExit.x * 0.35 + 90,
        y: montanaEntry.y * 0.65 + montanaExit.y * 0.35 + 15,
        halfWidth: 88,
        shoulderWidth: 30,
        surface: 'dirt',
      },
      {
        x: montanaEntry.x * 0.34 + montanaExit.x * 0.66 + 90,
        y: montanaEntry.y * 0.34 + montanaExit.y * 0.66 - 15,
        halfWidth: 88,
        shoulderWidth: 30,
        surface: 'dirt',
      },
      { x: montanaExit.x, y: montanaExit.y, halfWidth: 96, shoulderWidth: 34, surface: 'dirt' },
    ],
    58,
    0.258,
    0.362,
  ),
};

export const TRACK_MONTANA_EXTREMA: KartTrackDefinition = {
  id: 'montana-extrema',
  name: 'Montaña Extrema',
  subtitle: 'Cañones profundos, puente de madera, arena del cráter, rampas altas y saltos al límite.',
  difficultyLabel: 'Extrema',
  recommendedLaps: 3,
  worldWidth: 5800,
  worldHeight: 3800,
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
    makePadAt('me-pad-1', montanaSpline.samples, 0.1, 0, 80, 128),
    makePadAt('me-pad-2', montanaSpline.samples, 0.41, 0, 78, 124),
    makePadAt('me-pad-3', montanaSpline.samples, 0.67, -48, 76, 122),
    makePadAt('me-pad-4', montanaSpline.samples, 0.9, 44, 80, 128),
    {
      id: 'me-pad-short',
      x: montanaShortcut.samples[34].x,
      y: montanaShortcut.samples[34].y,
      angle: Math.atan2(montanaShortcut.samples[34].ty, montanaShortcut.samples[34].tx),
      width: 72,
      length: 118,
    },
  ],
  ramps: [
    makeRampAt('me-ramp-1', montanaSpline.samples, 0.28, 0, 128, 102, 240),
    makeRampAt('me-ramp-2', montanaSpline.samples, 0.72, 0, 128, 102, 240),
    {
      id: 'me-ramp-short',
      x: montanaShortcut.samples[20].x,
      y: montanaShortcut.samples[20].y,
      angle: Math.atan2(montanaShortcut.samples[20].ty, montanaShortcut.samples[20].tx),
      width: 96,
      length: 90,
      launchVz: 255,
    },
  ],
  obstacles: [
    makeObstacleAt('me-rock-1', 'boulder', montanaSpline.samples, 0.22, 82, 27),
    makeObstacleAt('me-rock-2', 'boulder', montanaSpline.samples, 0.37, -78, 27),
    makeObstacleAt('me-rock-3', 'rock', montanaSpline.samples, 0.64, 74, 25),
    makeObstacleAt('me-rock-4', 'boulder', montanaSpline.samples, 0.81, -76, 27),
  ],
  itemBoxes: [
    ...buildItemBoxRow('me-box-a', montanaSpline.samples, 0.14, [-100, -34, 34, 100]),
    ...buildItemBoxRow('me-box-b', montanaSpline.samples, 0.45, [-94, -32, 32, 94]),
    ...buildItemBoxRow('me-box-c', montanaSpline.samples, 0.69, [-94, -32, 32, 94]),
    ...buildItemBoxRow('me-box-d', montanaSpline.samples, 0.87, [-98, -33, 33, 98]),
  ],
  structures: [
    { id: 'me-bridge-1', kind: 'bridge', startProgress: 0.43, endProgress: 0.49, label: 'Puente Abismo' },
    { id: 'me-tunnel-1', kind: 'tunnel', startProgress: 0.89, endProgress: 0.94, label: 'Túnel Roca' },
  ],
  zones: [
    { kind: 'chasm', x: 2940, y: 1020, rx: 340, ry: 220, rotation: -0.15 },
    { kind: 'chasm', x: 2780, y: 2150, rx: 620, ry: 360, rotation: 0.08 },
  ],
  decor: generateTrackDecor(
    montanaSpline.samples,
    [montanaShortcut],
    5800,
    3800,
    ['peak', 'pine', 'peak'],
    145,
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
