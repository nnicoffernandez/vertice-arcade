import type { Racing3DSurfaceType, Racing3DTrackId } from './types.ts';

export interface TrackWaypoint3D {
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  shoulderWidth?: number;
  bankDeg?: number;
  surface?: Racing3DSurfaceType;
  isBridge?: boolean;
  isTunnel?: boolean;
}

export interface TrackSample3D {
  index: number;
  x: number;
  y: number;
  z: number;
  // Tangente unitaria hacia adelante
  tx: number;
  ty: number;
  tz: number;
  // Vector unitario hacia la derecha (con peralte aplicado)
  rx: number;
  ry: number;
  rz: number;
  // Normal unitaria de la calzada (con peralte aplicado)
  nx: number;
  ny: number;
  nz: number;
  halfWidth: number;
  shoulderWidth: number;
  bankRad: number;
  slopeRad: number;
  surface: Racing3DSurfaceType;
  isBridge: boolean;
  isTunnel: boolean;
  distFromStart: number;
  progress: number;
}

export interface TrackCheckpoint3D {
  index: number;
  progress: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  ry: number;
  rz: number;
  halfWidth: number;
}

export interface TrackBoostPad3D {
  id: string;
  progress: number;
  lateralOffset: number; // metros desde el centro
  width: number;
  length: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

export interface TrackRamp3D {
  id: string;
  progress: number;
  lateralOffset: number;
  width: number;
  length: number;
  launchVy: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

export interface TrackPropSeed {
  kind:
    | 'palm'
    | 'villa'
    | 'rock'
    | 'tower'
    | 'billboard'
    | 'pine'
    | 'chalet'
    | 'cactus'
    | 'mesa'
    | 'basalt'
    | 'lava_vent'
    | 'lamp'
    | 'lighthouse'
    | 'yacht'
    | 'umbrella'
    | 'rock_arch'
    | 'neon_sign';
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  colorHex?: string;
}

export interface TrackPalette3D {
  skyTopHex: string;
  skyHorizonHex: string;
  fogHex: string;
  fogDensity: number;
  groundHex: string;
  groundAccentHex: string;
  waterOrLavaHex: string | null;
  waterEmissiveHex?: string;
  waterLevelY: number;
  asphaltHex: string;
  asphaltStripeHex: string;
  curbPrimaryHex: string;
  curbSecondaryHex: string;
  barrierHex: string;
  accentHex: string;
  sunColorHex: string;
  sunIntensity: number;
  ambientSkyHex: string;
  ambientGroundHex: string;
  isNight: boolean;
}

export interface Racing3DTrackDefinition {
  id: Racing3DTrackId;
  name: string;
  subtitle: string;
  difficultyLabel: 'Fácil' | 'Media' | 'Alta' | 'Extrema';
  biomeLabel: string;
  totalLengthMeters: number;
  elevationGainMeters: number;
  palette: TrackPalette3D;
  samples: TrackSample3D[];
  checkpoints: TrackCheckpoint3D[];
  boostPads: TrackBoostPad3D[];
  ramps: TrackRamp3D[];
  props: TrackPropSeed[];
  boundsMinX: number;
  boundsMaxX: number;
  boundsMinZ: number;
  boundsMaxZ: number;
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z);
  if (len < 1e-6) return [0, 1, 0];
  return [x / len, y / len, z / len];
}

function cross3(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): [number, number, number] {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

interface DenseNode {
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  shoulderWidth: number;
  bankRad: number;
  surface: Racing3DSurfaceType;
  isBridge: boolean;
  isTunnel: boolean;
  cumDist: number;
}

function buildTrackSamples3D(
  waypoints: readonly TrackWaypoint3D[],
  sampleCount = 420,
): { samples: TrackSample3D[]; totalLength: number; elevationGain: number } {
  const n = waypoints.length;
  const rawSteps = n * 48;
  const dense: DenseNode[] = [];
  let cumDist = 0;

  for (let i = 0; i < rawSteps; i += 1) {
    const u = (i / rawSteps) * n;
    const seg = Math.floor(u) % n;
    const t = u - Math.floor(u);

    const w0 = waypoints[(seg - 1 + n) % n];
    const w1 = waypoints[seg];
    const w2 = waypoints[(seg + 1) % n];
    const w3 = waypoints[(seg + 2) % n];

    const x = catmullRom(w0.x, w1.x, w2.x, w3.x, t);
    const y = catmullRom(w0.y, w1.y, w2.y, w3.y, t);
    const z = catmullRom(w0.z, w1.z, w2.z, w3.z, t);

    if (dense.length > 0) {
      const prev = dense[dense.length - 1];
      cumDist += Math.hypot(x - prev.x, y - prev.y, z - prev.z);
    }

    const hw = catmullRom(
      w0.halfWidth,
      w1.halfWidth,
      w2.halfWidth,
      w3.halfWidth,
      t,
    );
    const sw = lerp(w1.shoulderWidth ?? 2.8, w2.shoulderWidth ?? 2.8, t);
    const bankDeg = catmullRom(
      w0.bankDeg ?? 0,
      w1.bankDeg ?? 0,
      w2.bankDeg ?? 0,
      w3.bankDeg ?? 0,
      t,
    );

    dense.push({
      x,
      y,
      z,
      halfWidth: Math.max(9.5, hw),
      shoulderWidth: sw,
      bankRad: (bankDeg * Math.PI) / 180,
      surface: t < 0.5 ? w1.surface ?? 'asphalt' : w2.surface ?? w1.surface ?? 'asphalt',
      isBridge: Boolean(t < 0.5 ? w1.isBridge : w2.isBridge),
      isTunnel: Boolean(t < 0.5 ? w1.isTunnel : w2.isTunnel),
      cumDist,
    });
  }

  const closeDist = Math.hypot(
    dense[0].x - dense[dense.length - 1].x,
    dense[0].y - dense[dense.length - 1].y,
    dense[0].z - dense[dense.length - 1].z,
  );
  const totalLength = cumDist + closeDist;

  // Remuestreo uniforme por longitud de arco
  const uniform: Array<Omit<DenseNode, 'cumDist'> & { distFromStart: number }> = [];
  let cursor = 0;
  for (let i = 0; i < sampleCount; i += 1) {
    const targetDist = (i / sampleCount) * totalLength;
    while (cursor < dense.length - 2 && dense[cursor + 1].cumDist < targetDist) {
      cursor += 1;
    }
    const a = dense[cursor];
    const b = dense[(cursor + 1) % dense.length];
    const bDist = cursor === dense.length - 1 ? totalLength : b.cumDist;
    const span = Math.max(0.0001, bDist - a.cumDist);
    const alpha = Math.max(0, Math.min(1, (targetDist - a.cumDist) / span));

    uniform.push({
      x: lerp(a.x, b.x, alpha),
      y: lerp(a.y, b.y, alpha),
      z: lerp(a.z, b.z, alpha),
      halfWidth: lerp(a.halfWidth, b.halfWidth, alpha),
      shoulderWidth: lerp(a.shoulderWidth, b.shoulderWidth, alpha),
      bankRad: lerp(a.bankRad, b.bankRad, alpha),
      surface: alpha < 0.5 ? a.surface : b.surface,
      isBridge: alpha < 0.5 ? a.isBridge : b.isBridge,
      isTunnel: alpha < 0.5 ? a.isTunnel : b.isTunnel,
      distFromStart: targetDist,
    });
  }

  let minY = Infinity;
  let maxY = -Infinity;
  const samples: TrackSample3D[] = [];

  for (let i = 0; i < sampleCount; i += 1) {
    const prev = uniform[(i - 1 + sampleCount) % sampleCount];
    const curr = uniform[i];
    const next = uniform[(i + 1) % sampleCount];

    minY = Math.min(minY, curr.y);
    maxY = Math.max(maxY, curr.y);

    const [tx, ty, tz] = normalize3(next.x - prev.x, next.y - prev.y, next.z - prev.z);
    // Vector derecha base = T x Up(0,1,0)
    const [r0x, r0y, r0z] = normalize3(-tz, 0, tx);
    // Normal base = R0 x T
    const [n0x, n0y, n0z] = normalize3(...cross3(r0x, r0y, r0z, tx, ty, tz));

    const cosB = Math.cos(curr.bankRad);
    const sinB = Math.sin(curr.bankRad);
    const [rx, ry, rz] = normalize3(
      r0x * cosB + n0x * sinB,
      r0y * cosB + n0y * sinB,
      r0z * cosB + n0z * sinB,
    );
    const [nx, ny, nz] = normalize3(...cross3(rx, ry, rz, tx, ty, tz));

    const horiz = Math.max(0.0001, Math.hypot(tx, tz));
    const slopeRad = Math.atan2(ty, horiz);

    samples.push({
      index: i,
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx,
      ty,
      tz,
      rx,
      ry,
      rz,
      nx,
      ny,
      nz,
      halfWidth: curr.halfWidth,
      shoulderWidth: curr.shoulderWidth,
      bankRad: curr.bankRad,
      slopeRad,
      surface: curr.surface,
      isBridge: curr.isBridge,
      isTunnel: curr.isTunnel,
      distFromStart: curr.distFromStart,
      progress: i / sampleCount,
    });
  }

  return {
    samples,
    totalLength: Math.round(totalLength),
    elevationGain: Math.round(maxY - minY),
  };
}

export function getSample3DAtProgress(
  samples: readonly TrackSample3D[],
  progress: number,
): TrackSample3D {
  const n = samples.length;
  const norm = ((progress % 1) + 1) % 1;
  const idx = Math.floor(norm * n) % n;
  return samples[idx];
}

export function sample3DInterpolatedAtProgress(
  samples: readonly TrackSample3D[],
  progress: number,
): TrackSample3D {
  const n = samples.length;
  const norm = ((progress % 1) + 1) % 1;
  const f = norm * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const a = samples[i0];
  const b = samples[i1];

  const [tx, ty, tz] = normalize3(lerp(a.tx, b.tx, t), lerp(a.ty, b.ty, t), lerp(a.tz, b.tz, t));
  const [rx, ry, rz] = normalize3(lerp(a.rx, b.rx, t), lerp(a.ry, b.ry, t), lerp(a.rz, b.rz, t));
  const [nx, ny, nz] = normalize3(lerp(a.nx, b.nx, t), lerp(a.ny, b.ny, t), lerp(a.nz, b.nz, t));

  return {
    index: i0,
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    tx,
    ty,
    tz,
    rx,
    ry,
    rz,
    nx,
    ny,
    nz,
    halfWidth: lerp(a.halfWidth, b.halfWidth, t),
    shoulderWidth: lerp(a.shoulderWidth, b.shoulderWidth, t),
    bankRad: lerp(a.bankRad, b.bankRad, t),
    slopeRad: lerp(a.slopeRad, b.slopeRad, t),
    surface: t < 0.5 ? a.surface : b.surface,
    isBridge: t < 0.5 ? a.isBridge : b.isBridge,
    isTunnel: t < 0.5 ? a.isTunnel : b.isTunnel,
    distFromStart: lerp(a.distFromStart, b.distFromStart, t),
    progress: norm,
  };
}

/**
 * Busca la muestra más cercana en 3D priorizando continuidad en circuitos con puentes o túneles a distinto nivel.
 */
export function findClosestTrackSample3D(
  track: Racing3DTrackDefinition,
  x: number,
  y: number,
  z: number,
  hintProgress?: number,
): { sample: TrackSample3D; lateralOffset: number; distFromCenter: number; heightDelta: number } {
  const samples = track.samples;
  const n = samples.length;
  let bestIdx = 0;
  let bestScore = Infinity;

  if (typeof hintProgress === 'number' && Number.isFinite(hintProgress)) {
    const centerIdx = Math.floor((((hintProgress % 1) + 1) % 1) * n);
    const windowRadius = Math.floor(n * 0.14);
    for (let offset = -windowRadius; offset <= windowRadius; offset += 1) {
      const idx = (centerIdx + offset + n) % n;
      const s = samples[idx];
      const dx = x - s.x;
      const dy = y - s.y;
      const dz = z - s.z;
      const score = dx * dx + dz * dz + dy * dy * 4.5;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }
  }

  // Fallback global si el vehículo está lejos del rango estimado
  if (bestScore > 46 * 46 || typeof hintProgress !== 'number') {
    bestScore = Infinity;
    for (let i = 0; i < n; i += 1) {
      const s = samples[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const dz = z - s.z;
      const score = dx * dx + dz * dz + dy * dy * 5.0;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
  }

  // Refinamiento sub-muestra entre i-1, i, i+1
  const prevIdx = (bestIdx - 1 + n) % n;
  const nextIdx = (bestIdx + 1) % n;
  const sPrev = samples[prevIdx];
  const sCurr = samples[bestIdx];
  const sNext = samples[nextIdx];

  const vx = sNext.x - sPrev.x;
  const vy = sNext.y - sPrev.y;
  const vz = sNext.z - sPrev.z;
  const lenSq = Math.max(0.001, vx * vx + vy * vy + vz * vz);
  const dot = ((x - sCurr.x) * vx + (y - sCurr.y) * vy + (z - sCurr.z) * vz) / lenSq;
  const refinedProgress = (((bestIdx + Math.max(-0.5, Math.min(0.5, dot))) / n) + 1) % 1;
  const refined = sample3DInterpolatedAtProgress(samples, refinedProgress);

  const rx = x - refined.x;
  const ry = y - refined.y;
  const rz = z - refined.z;
  const lateralOffset = rx * refined.rx + ry * refined.ry + rz * refined.rz;
  const heightDelta = rx * refined.nx + ry * refined.ny + rz * refined.nz;

  return {
    sample: refined,
    lateralOffset,
    distFromCenter: Math.abs(lateralOffset),
    heightDelta,
  };
}

function buildCheckpoints(samples: readonly TrackSample3D[], count = 8): TrackCheckpoint3D[] {
  const cps: TrackCheckpoint3D[] = [];
  for (let i = 0; i < count; i += 1) {
    const progress = i / count;
    const s = getSample3DAtProgress(samples, progress);
    cps.push({
      index: i,
      progress,
      x: s.x,
      y: s.y,
      z: s.z,
      tx: s.tx,
      ty: s.ty,
      tz: s.tz,
      rx: s.rx,
      ry: s.ry,
      rz: s.rz,
      halfWidth: s.halfWidth,
    });
  }
  return cps;
}

function placeBoostPad(
  samples: readonly TrackSample3D[],
  id: string,
  progress: number,
  lateralOffset = 0,
  width = 4.6,
  length = 9.5,
): TrackBoostPad3D {
  const s = sample3DInterpolatedAtProgress(samples, progress);
  return {
    id,
    progress,
    lateralOffset,
    width,
    length,
    x: s.x + s.rx * lateralOffset + s.nx * 0.06,
    y: s.y + s.ry * lateralOffset + s.ny * 0.06,
    z: s.z + s.rz * lateralOffset + s.nz * 0.06,
    yaw: Math.atan2(s.tx, s.tz),
    pitch: -s.slopeRad,
    roll: s.bankRad,
  };
}

function placeRamp(
  samples: readonly TrackSample3D[],
  id: string,
  progress: number,
  lateralOffset = 0,
  launchVy = 14.5,
  width = 6.2,
  length = 9.0,
): TrackRamp3D {
  const s = sample3DInterpolatedAtProgress(samples, progress);
  return {
    id,
    progress,
    lateralOffset,
    width,
    length,
    launchVy,
    x: s.x + s.rx * lateralOffset,
    y: s.y + s.ry * lateralOffset,
    z: s.z + s.rz * lateralOffset,
    yaw: Math.atan2(s.tx, s.tz),
    pitch: -s.slopeRad,
    roll: s.bankRad,
  };
}

function generateTrackSideProps(
  samples: readonly TrackSample3D[],
  config: {
    step: number;
    minOffset: number;
    maxOffset: number;
    kinds: TrackPropSeed['kind'][];
    seed: number;
    colors?: string[];
    skipWaterBelowY?: number;
  },
): TrackPropSeed[] {
  const props: TrackPropSeed[] = [];
  let rng = config.seed;
  const nextRand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < samples.length; i += config.step) {
    const s = samples[i];
    if (s.isBridge || s.isTunnel) continue;

    for (const side of [-1, 1] as const) {
      if (nextRand() < 0.22) continue;
      const dist =
        s.halfWidth +
        s.shoulderWidth +
        config.minOffset +
        nextRand() * (config.maxOffset - config.minOffset);
      const px = s.x + s.rx * side * dist;
      const pz = s.z + s.rz * side * dist;

      // Evitar colocar decoración sobre otra sección cercana de pista
      let tooCloseToRoad = false;
      for (let j = 0; j < samples.length; j += 4) {
        const other = samples[j];
        const d2 = (px - other.x) ** 2 + (pz - other.z) ** 2;
        if (d2 < (other.halfWidth + other.shoulderWidth + 4.5) ** 2) {
          tooCloseToRoad = true;
          break;
        }
      }
      if (tooCloseToRoad) continue;

      const py = Math.max(0, s.y - 0.5);
      if (typeof config.skipWaterBelowY === 'number' && py < config.skipWaterBelowY && side === 1) {
        continue;
      }

      const kind = config.kinds[Math.floor(nextRand() * config.kinds.length)];
      const colorHex =
        config.colors && config.colors.length > 0
          ? config.colors[Math.floor(nextRand() * config.colors.length)]
          : undefined;

      props.push({
        kind,
        x: px,
        y: py,
        z: pz,
        scale: 0.85 + nextRand() * 0.85,
        yaw: nextRand() * Math.PI * 2,
        colorHex,
      });
    }
  }

  return props;
}

function buildTrackDefinition(params: {
  id: Racing3DTrackId;
  name: string;
  subtitle: string;
  difficultyLabel: Racing3DTrackDefinition['difficultyLabel'];
  biomeLabel: string;
  palette: TrackPalette3D;
  waypoints: readonly TrackWaypoint3D[];
  boostSpec: Array<{ progress: number; lateral?: number; width?: number; length?: number }>;
  rampSpec: Array<{ progress: number; lateral?: number; launchVy?: number; width?: number; length?: number }>;
  propConfig: Parameters<typeof generateTrackSideProps>[1];
  extraProps?: TrackPropSeed[];
}): Racing3DTrackDefinition {
  const { samples, totalLength, elevationGain } = buildTrackSamples3D(params.waypoints, 420);
  const checkpoints = buildCheckpoints(samples, 8);
  const boostPads = params.boostSpec.map((b, idx) =>
    placeBoostPad(samples, `${params.id}-boost-${idx}`, b.progress, b.lateral ?? 0, b.width, b.length),
  );
  const ramps = params.rampSpec.map((r, idx) =>
    placeRamp(
      samples,
      `${params.id}-ramp-${idx}`,
      r.progress,
      r.lateral ?? 0,
      r.launchVy ?? 15,
      r.width,
      r.length,
    ),
  );
  const generatedProps = generateTrackSideProps(samples, params.propConfig);
  const props = [...generatedProps, ...(params.extraProps ?? [])];

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x - s.halfWidth - 20);
    maxX = Math.max(maxX, s.x + s.halfWidth + 20);
    minZ = Math.min(minZ, s.z - s.halfWidth - 20);
    maxZ = Math.max(maxZ, s.z + s.halfWidth + 20);
  }

  return {
    id: params.id,
    name: params.name,
    subtitle: params.subtitle,
    difficultyLabel: params.difficultyLabel,
    biomeLabel: params.biomeLabel,
    totalLengthMeters: totalLength,
    elevationGainMeters: elevationGain,
    palette: params.palette,
    samples,
    checkpoints,
    boostPads,
    ramps,
    props,
    boundsMinX: minX,
    boundsMaxX: maxX,
    boundsMinZ: minZ,
    boundsMaxZ: maxZ,
  };
}

// ============================================================================
// CIRCUITO 1: COSTA DEL SOL (Escenario inaugural obligatorio Etapa 3)
// ============================================================================
const COSTA_DEL_SOL = buildTrackDefinition({
  id: 'costa-del-sol',
  name: 'Costa del Sol',
  subtitle:
    'Autopista mediterránea entre acantilados dorados, viaducto sobre bahía turquesa, túnel costero y curvas amplias con peralte.',
  difficultyLabel: 'Fácil',
  biomeLabel: 'Costa Mediterránea',
  palette: {
    skyTopHex: '#1D6FD8',
    skyHorizonHex: '#93D5FA',
    fogHex: '#A6DDFB',
    fogDensity: 0.0011,
    groundHex: '#E5C687',
    groundAccentHex: '#65A30D',
    waterOrLavaHex: '#0EA5E9',
    waterLevelY: -2.2,
    asphaltHex: '#334155',
    asphaltStripeHex: '#F8FAFC',
    curbPrimaryHex: '#EF4444',
    curbSecondaryHex: '#F8FAFC',
    barrierHex: '#E2E8F0',
    accentHex: '#F59E0B',
    sunColorHex: '#FFF3D1',
    sunIntensity: 1.9,
    ambientSkyHex: '#93C5FD',
    ambientGroundHex: '#C29B61',
    isNight: false,
  },
  waypoints: [
    { x: -15, y: 2.2, z: 168, halfWidth: 16.5, bankDeg: 0, surface: 'asphalt' },
    { x: 115, y: 2.2, z: 168, halfWidth: 16.2, bankDeg: -2, surface: 'asphalt' },
    { x: 225, y: 5.5, z: 118, halfWidth: 15.8, bankDeg: -8, surface: 'asphalt' },
    { x: 252, y: 12.0, z: 10, halfWidth: 15.0, bankDeg: -6, surface: 'asphalt', isTunnel: true },
    { x: 192, y: 15.5, z: -102, halfWidth: 15.4, bankDeg: -5, surface: 'asphalt' },
    { x: 75, y: 13.5, z: -162, halfWidth: 15.0, bankDeg: 0, surface: 'coast_stone', isBridge: true },
    { x: -45, y: 9.0, z: -112, halfWidth: 15.8, bankDeg: 6, surface: 'asphalt' },
    { x: -145, y: 6.5, z: -178, halfWidth: 17.0, bankDeg: -9, surface: 'asphalt' },
    { x: -245, y: 8.0, z: -98, halfWidth: 16.0, bankDeg: -7, surface: 'asphalt' },
    { x: -252, y: 4.5, z: 22, halfWidth: 15.8, bankDeg: -6, surface: 'asphalt' },
    { x: -185, y: 2.4, z: 130, halfWidth: 16.2, bankDeg: -4, surface: 'asphalt' },
    { x: -95, y: 2.2, z: 168, halfWidth: 16.5, bankDeg: 0, surface: 'asphalt' },
  ],
  boostSpec: [
    { progress: 0.055, lateral: -3.2 },
    { progress: 0.38, lateral: 2.5 },
    { progress: 0.77, lateral: 0 },
  ],
  rampSpec: [{ progress: 0.89, lateral: 0, launchVy: 13.5, width: 8.5, length: 10.5 }],
  propConfig: {
    step: 6,
    minOffset: 6,
    maxOffset: 32,
    kinds: ['palm', 'villa', 'rock', 'lamp'],
    seed: 104729,
    colors: ['#F8FAFC', '#FEF3C7', '#FDE68A'],
    skipWaterBelowY: 3.5,
  },
  extraProps: [
    { kind: 'lighthouse', x: 210, y: 16.5, z: -150, scale: 2.5, yaw: 0.8 },
    { kind: 'yacht', x: 60, y: -2.0, z: -210, scale: 1.8, yaw: 0.4 },
    { kind: 'yacht', x: -40, y: -2.0, z: -230, scale: 1.6, yaw: -0.6 },
    { kind: 'yacht', x: 130, y: -2.0, z: -240, scale: 2.0, yaw: 1.1 },
    { kind: 'umbrella', x: 80, y: 1.5, z: -125, scale: 1.2, yaw: 0 },
    { kind: 'umbrella', x: 72, y: 1.5, z: -130, scale: 1.2, yaw: 0.5 },
    { kind: 'umbrella', x: 65, y: 1.5, z: -122, scale: 1.1, yaw: -0.4 },
  ],
});

// ============================================================================
// CIRCUITO 2: METRÓPOLIS NEÓN (Autopista nocturna con paso a desnivel real)
// ============================================================================
const METROPOLIS_NEON = buildTrackDefinition({
  id: 'metropolis-neon',
  name: 'Metrópolis Neón',
  subtitle:
    'Circuito urbano nocturno con túnel luminoso, rascacielos iluminados, puente elevado sobre avenida y chicanas veloces.',
  difficultyLabel: 'Media',
  biomeLabel: 'Ciudad Nocturna',
  palette: {
    skyTopHex: '#060919',
    skyHorizonHex: '#1E1B4B',
    fogHex: '#0F172A',
    fogDensity: 0.0018,
    groundHex: '#0F172A',
    groundAccentHex: '#1E293B',
    waterOrLavaHex: null,
    waterLevelY: -4,
    asphaltHex: '#1E2436',
    asphaltStripeHex: '#38BDF8',
    curbPrimaryHex: '#06B6D4',
    curbSecondaryHex: '#EC4899',
    barrierHex: '#334155',
    accentHex: '#06B6D4',
    sunColorHex: '#93C5FD',
    sunIntensity: 0.85,
    ambientSkyHex: '#38BDF8',
    ambientGroundHex: '#312E81',
    isNight: true,
  },
  waypoints: [
    { x: -55, y: 1.5, z: 205, halfWidth: 16.2, bankDeg: 0, surface: 'neon_grid' },
    { x: 95, y: 1.5, z: 205, halfWidth: 16.2, bankDeg: 0, surface: 'neon_grid' },
    { x: 235, y: 1.5, z: 155, halfWidth: 15.8, bankDeg: -7, surface: 'asphalt' },
    { x: 248, y: 1.5, z: 18, halfWidth: 15.2, bankDeg: -5, surface: 'asphalt' },
    { x: 170, y: 1.5, z: -108, halfWidth: 15.6, bankDeg: -6, surface: 'asphalt' },
    { x: 88, y: 1.5, z: -18, halfWidth: 14.6, bankDeg: 0, surface: 'neon_grid', isTunnel: true },
    { x: -18, y: 1.5, z: 0, halfWidth: 14.4, bankDeg: 0, surface: 'neon_grid', isTunnel: true },
    { x: -125, y: 1.5, z: -4, halfWidth: 15.2, bankDeg: 0, surface: 'asphalt' },
    { x: -240, y: 3.5, z: -60, halfWidth: 16.0, bankDeg: -8, surface: 'asphalt' },
    { x: -232, y: 9.2, z: -178, halfWidth: 16.0, bankDeg: -8, surface: 'asphalt' },
    { x: -102, y: 13.5, z: -192, halfWidth: 15.4, bankDeg: -5, surface: 'asphalt' },
    { x: 0, y: 13.8, z: -98, halfWidth: 14.6, bankDeg: 0, surface: 'neon_grid', isBridge: true },
    { x: 0, y: 13.8, z: 12, halfWidth: 14.6, bankDeg: 0, surface: 'neon_grid', isBridge: true },
    { x: -15, y: 9.5, z: 108, halfWidth: 15.2, bankDeg: 4, surface: 'asphalt' },
    { x: -165, y: 3.2, z: 148, halfWidth: 16.0, bankDeg: -7, surface: 'asphalt' },
    { x: -152, y: 1.5, z: 205, halfWidth: 16.2, bankDeg: -4, surface: 'neon_grid' },
  ],
  boostSpec: [
    { progress: 0.04, lateral: 0 },
    { progress: 0.36, lateral: 0 },
    { progress: 0.69, lateral: 0 },
    { progress: 0.92, lateral: 3.0 },
  ],
  rampSpec: [{ progress: 0.78, lateral: 0, launchVy: 14.0, width: 8.5, length: 10.0 }],
  propConfig: {
    step: 5,
    minOffset: 6,
    maxOffset: 34,
    kinds: ['tower', 'billboard', 'lamp'],
    seed: 224737,
    colors: ['#06B6D4', '#EC4899', '#A855F7', '#38BDF8'],
  },
  extraProps: [
    { kind: 'neon_sign', x: -10, y: 15.5, z: 205, scale: 2.2, yaw: 0 },
    { kind: 'neon_sign', x: 180, y: 14.0, z: 120, scale: 2.0, yaw: -0.6 },
    { kind: 'neon_sign', x: -140, y: 16.0, z: -80, scale: 2.4, yaw: 0.7 },
  ],
});

// ============================================================================
// CIRCUITO 3: MONTAÑA EXTREMA (Puerto alpino con gran desnivel y puente)
// ============================================================================
const MONTANA_EXTREMA = buildTrackDefinition({
  id: 'montana-extrema',
  name: 'Montaña Extrema',
  subtitle:
    'Ascenso alpino entre pinos nevados, puente colgante sobre garganta rocosa, túnel excavado en roca y descenso vertiginoso.',
  difficultyLabel: 'Alta',
  biomeLabel: 'Cordillera Alpina',
  palette: {
    skyTopHex: '#0F4C81',
    skyHorizonHex: '#DBEAFE',
    fogHex: '#CBD5E1',
    fogDensity: 0.0014,
    groundHex: '#E2E8F0',
    groundAccentHex: '#475569',
    waterOrLavaHex: '#38BDF8',
    waterLevelY: -4.0,
    asphaltHex: '#334155',
    asphaltStripeHex: '#FACC15',
    curbPrimaryHex: '#F97316',
    curbSecondaryHex: '#F8FAFC',
    barrierHex: '#94A3B8',
    accentHex: '#38BDF8',
    sunColorHex: '#FFFFFF',
    sunIntensity: 1.75,
    ambientSkyHex: '#BAE6FD',
    ambientGroundHex: '#64748B',
    isNight: false,
  },
  waypoints: [
    { x: -45, y: 2.0, z: 180, halfWidth: 15.6, bankDeg: 0, surface: 'snow_asphalt' },
    { x: 95, y: 3.0, z: 180, halfWidth: 15.6, bankDeg: -3, surface: 'snow_asphalt' },
    { x: 220, y: 10.0, z: 120, halfWidth: 15.6, bankDeg: -8, surface: 'asphalt' },
    { x: 245, y: 19.5, z: -15, halfWidth: 15.0, bankDeg: -9, surface: 'asphalt' },
    { x: 155, y: 26.5, z: -135, halfWidth: 14.8, bankDeg: -7, surface: 'snow_asphalt', isTunnel: true },
    { x: 20, y: 29.0, z: -178, halfWidth: 14.4, bankDeg: 0, surface: 'coast_stone', isBridge: true },
    { x: -115, y: 24.0, z: -145, halfWidth: 15.6, bankDeg: -8, surface: 'asphalt' },
    { x: -92, y: 17.0, z: -48, halfWidth: 16.5, bankDeg: 8, surface: 'dirt' },
    { x: -215, y: 12.5, z: -12, halfWidth: 16.0, bankDeg: -9, surface: 'asphalt' },
    { x: -245, y: 7.0, z: 102, halfWidth: 15.8, bankDeg: -8, surface: 'snow_asphalt' },
    { x: -145, y: 2.5, z: 175, halfWidth: 15.8, bankDeg: -4, surface: 'snow_asphalt' },
  ],
  boostSpec: [
    { progress: 0.04, lateral: 0 },
    { progress: 0.45, lateral: 0 },
    { progress: 0.84, lateral: -2.5 },
  ],
  rampSpec: [
    { progress: 0.56, lateral: 0, launchVy: 14.5, width: 8.5, length: 10.0 },
    { progress: 0.91, lateral: 2.4, launchVy: 13.0, width: 7.8, length: 9.5 },
  ],
  propConfig: {
    step: 5,
    minOffset: 6,
    maxOffset: 34,
    kinds: ['pine', 'rock', 'chalet'],
    seed: 339817,
    colors: ['#E2E8F0', '#92400E', '#B45309'],
  },
  extraProps: [
    { kind: 'rock_arch', x: -100, y: 22.0, z: -110, scale: 3.2, yaw: 0.5 },
  ],
});

// ============================================================================
// CIRCUITO 4: DESIERTO ROJO (Cañones rojizos, rectas a fondo y sector de tierra)
// ============================================================================
const DESIERTO_ROJO = buildTrackDefinition({
  id: 'desierto-rojo',
  name: 'Desierto Rojo',
  subtitle:
    'Cañones de arenisca rojiza al atardecer, arco natural de roca, sector de tierra compactada y súper rampa sobre cauce seco.',
  difficultyLabel: 'Media',
  biomeLabel: 'Cañón Árido',
  palette: {
    skyTopHex: '#EA580C',
    skyHorizonHex: '#FDE68A',
    fogHex: '#FDBA74',
    fogDensity: 0.0012,
    groundHex: '#D97706',
    groundAccentHex: '#B45309',
    waterOrLavaHex: null,
    waterLevelY: -5,
    asphaltHex: '#44403C',
    asphaltStripeHex: '#FDE047',
    curbPrimaryHex: '#F59E0B',
    curbSecondaryHex: '#78350F',
    barrierHex: '#D6D3D1',
    accentHex: '#F97316',
    sunColorHex: '#FED7AA',
    sunIntensity: 2.0,
    ambientSkyHex: '#FDBA74',
    ambientGroundHex: '#9A3412',
    isNight: false,
  },
  waypoints: [
    { x: -30, y: 2.0, z: 185, halfWidth: 16.6, bankDeg: 0, surface: 'asphalt' },
    { x: 135, y: 2.0, z: 185, halfWidth: 16.6, bankDeg: 0, surface: 'asphalt' },
    { x: 265, y: 4.5, z: 120, halfWidth: 16.4, bankDeg: -8, surface: 'asphalt' },
    { x: 255, y: 10.5, z: -20, halfWidth: 15.2, bankDeg: -5, surface: 'dirt', isTunnel: true },
    { x: 165, y: 12.0, z: -155, halfWidth: 16.0, bankDeg: -8, surface: 'dirt' },
    { x: 15, y: 9.0, z: -185, halfWidth: 15.0, bankDeg: 0, surface: 'coast_stone', isBridge: true },
    { x: -135, y: 6.0, z: -145, halfWidth: 16.6, bankDeg: -7, surface: 'sand' },
    { x: -245, y: 4.0, z: -55, halfWidth: 17.0, bankDeg: -9, surface: 'dirt' },
    { x: -225, y: 2.5, z: 88, halfWidth: 16.4, bankDeg: -7, surface: 'asphalt' },
    { x: -145, y: 2.0, z: 180, halfWidth: 16.6, bankDeg: -4, surface: 'asphalt' },
  ],
  boostSpec: [
    { progress: 0.06, lateral: 0 },
    { progress: 0.48, lateral: -2.0 },
    { progress: 0.83, lateral: 0 },
  ],
  rampSpec: [{ progress: 0.51, lateral: 0, launchVy: 16.0, width: 9.5, length: 11.0 }],
  propConfig: {
    step: 5,
    minOffset: 7,
    maxOffset: 36,
    kinds: ['mesa', 'cactus', 'rock'],
    seed: 511991,
    colors: ['#C2410C', '#9A3412', '#B45309'],
  },
  extraProps: [
    { kind: 'rock_arch', x: 215, y: 12.0, z: -90, scale: 3.8, yaw: -0.3 },
  ],
});

// ============================================================================
// CIRCUITO 5: ISLA VOLCÁNICA (Caldera activa con túnel de obsidiana y magma)
// ============================================================================
const ISLA_VOLCANICA = buildTrackDefinition({
  id: 'isla-volcanica',
  name: 'Isla Volcánica',
  subtitle:
    'Caldera volcánica rodeada de ríos de lava incandescente, tubo de obsidiana, puentes metálicos y doble salto extremo.',
  difficultyLabel: 'Extrema',
  biomeLabel: 'Caldera Activa',
  palette: {
    skyTopHex: '#1F1215',
    skyHorizonHex: '#991B1B',
    fogHex: '#450A0A',
    fogDensity: 0.0017,
    groundHex: '#27272A',
    groundAccentHex: '#3F3F46',
    waterOrLavaHex: '#F97316',
    waterEmissiveHex: '#EA580C',
    waterLevelY: -2.5,
    asphaltHex: '#18181B',
    asphaltStripeHex: '#FB923C',
    curbPrimaryHex: '#F97316',
    curbSecondaryHex: '#27272A',
    barrierHex: '#52525B',
    accentHex: '#EF4444',
    sunColorHex: '#FDBA74',
    sunIntensity: 1.45,
    ambientSkyHex: '#F87171',
    ambientGroundHex: '#7C2D12',
    isNight: true,
  },
  waypoints: [
    { x: -35, y: 3.0, z: 185, halfWidth: 15.8, bankDeg: 0, surface: 'volcanic' },
    { x: 115, y: 3.5, z: 185, halfWidth: 15.6, bankDeg: -3, surface: 'volcanic' },
    { x: 235, y: 8.5, z: 112, halfWidth: 15.4, bankDeg: -9, surface: 'volcanic' },
    { x: 238, y: 15.0, z: -32, halfWidth: 14.8, bankDeg: -7, surface: 'volcanic', isTunnel: true },
    { x: 138, y: 18.0, z: -158, halfWidth: 15.2, bankDeg: -8, surface: 'asphalt' },
    { x: 10, y: 14.5, z: -120, halfWidth: 14.6, bankDeg: 0, surface: 'asphalt', isBridge: true },
    { x: -102, y: 17.5, z: -172, halfWidth: 15.6, bankDeg: -8, surface: 'volcanic' },
    { x: -235, y: 12.0, z: -98, halfWidth: 15.8, bankDeg: -9, surface: 'volcanic' },
    { x: -245, y: 6.5, z: 42, halfWidth: 15.6, bankDeg: -8, surface: 'volcanic' },
    { x: -158, y: 3.2, z: 162, halfWidth: 15.8, bankDeg: -5, surface: 'volcanic' },
  ],
  boostSpec: [
    { progress: 0.05, lateral: 0 },
    { progress: 0.34, lateral: 0 },
    { progress: 0.68, lateral: 2.0 },
    { progress: 0.88, lateral: 0 },
  ],
  rampSpec: [
    { progress: 0.49, lateral: 0, launchVy: 15.5, width: 8.5, length: 10.0 },
    { progress: 0.91, lateral: 0, launchVy: 15.0, width: 9.0, length: 10.5 },
  ],
  propConfig: {
    step: 5,
    minOffset: 6,
    maxOffset: 32,
    kinds: ['basalt', 'lava_vent', 'rock'],
    seed: 882377,
    colors: ['#18181B', '#27272A', '#EA580C'],
    skipWaterBelowY: 3.2,
  },
  extraProps: [
    { kind: 'basalt', x: -70, y: 12.0, z: -145, scale: 2.2, yaw: 0 },
    { kind: 'lava_vent', x: 50, y: 11.0, z: -140, scale: 2.0, yaw: 0.3 },
    { kind: 'lava_vent', x: -170, y: 9.0, z: -130, scale: 2.4, yaw: -0.5 },
  ],
});

export const RACING3D_TRACKS: readonly Racing3DTrackDefinition[] = [
  COSTA_DEL_SOL,
  METROPOLIS_NEON,
  MONTANA_EXTREMA,
  DESIERTO_ROJO,
  ISLA_VOLCANICA,
] as const;

export function getRacing3DTrackById(id: Racing3DTrackId): Racing3DTrackDefinition {
  return RACING3D_TRACKS.find((t) => t.id === id) ?? RACING3D_TRACKS[0];
}
