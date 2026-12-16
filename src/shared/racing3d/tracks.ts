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

export type TrackPropKind =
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
  | 'neon_sign'
  | 'cypress'
  | 'grandstand'
  | 'waterfall_cliff'
  | 'dead_tree';

export interface TrackPropSeed {
  kind: TrackPropKind;
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  colorHex?: string;
}

export interface TrackTerrainGrid3D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cols: number;
  rows: number;
  heights: Float32Array;
  baseGroundY: number;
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
  terrainGrid: TrackTerrainGrid3D | null;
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

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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

// Ruido procedural determinístico 2D para relieve natural
function hash2D(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

function fbm2D(x: number, z: number, seed: number): number {
  return (
    valueNoise2D(x * 0.014, z * 0.014, seed) * 0.56 +
    valueNoise2D(x * 0.032, z * 0.032, seed + 97) * 0.3 +
    valueNoise2D(x * 0.075, z * 0.075, seed + 211) * 0.14
  );
}

function distToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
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

function createEmptyTrackSample3D(): TrackSample3D {
  return {
    index: 0,
    x: 0,
    y: 0,
    z: 0,
    tx: 0,
    ty: 0,
    tz: 1,
    rx: -1,
    ry: 0,
    rz: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    halfWidth: 12,
    shoulderWidth: 2.8,
    bankRad: 0,
    slopeRad: 0,
    surface: 'asphalt',
    isBridge: false,
    isTunnel: false,
    distFromStart: 0,
    progress: 0,
  };
}

export interface ClosestTrackSampleResult {
  sample: TrackSample3D;
  lateralOffset: number;
  distFromCenter: number;
  heightDelta: number;
}

export function createClosestTrackSampleResult(): ClosestTrackSampleResult {
  return {
    sample: createEmptyTrackSample3D(),
    lateralOffset: 0,
    distFromCenter: 0,
    heightDelta: 0,
  };
}

export function sample3DInterpolatedInto(
  samples: readonly TrackSample3D[],
  progress: number,
  out: TrackSample3D,
): TrackSample3D {
  const n = samples.length;
  const norm = ((progress % 1) + 1) % 1;
  const f = norm * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const a = samples[i0];
  const b = samples[i1];

  const rawTx = a.tx + (b.tx - a.tx) * t;
  const rawTy = a.ty + (b.ty - a.ty) * t;
  const rawTz = a.tz + (b.tz - a.tz) * t;
  const tLen = Math.hypot(rawTx, rawTy, rawTz);
  if (tLen >= 1e-6) {
    out.tx = rawTx / tLen;
    out.ty = rawTy / tLen;
    out.tz = rawTz / tLen;
  } else {
    out.tx = 0;
    out.ty = 1;
    out.tz = 0;
  }

  const rawRx = a.rx + (b.rx - a.rx) * t;
  const rawRy = a.ry + (b.ry - a.ry) * t;
  const rawRz = a.rz + (b.rz - a.rz) * t;
  const rLen = Math.hypot(rawRx, rawRy, rawRz);
  if (rLen >= 1e-6) {
    out.rx = rawRx / rLen;
    out.ry = rawRy / rLen;
    out.rz = rawRz / rLen;
  } else {
    out.rx = 0;
    out.ry = 1;
    out.rz = 0;
  }

  const rawNx = a.nx + (b.nx - a.nx) * t;
  const rawNy = a.ny + (b.ny - a.ny) * t;
  const rawNz = a.nz + (b.nz - a.nz) * t;
  const nLen = Math.hypot(rawNx, rawNy, rawNz);
  if (nLen >= 1e-6) {
    out.nx = rawNx / nLen;
    out.ny = rawNy / nLen;
    out.nz = rawNz / nLen;
  } else {
    out.nx = 0;
    out.ny = 1;
    out.nz = 0;
  }

  out.index = i0;
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.halfWidth = a.halfWidth + (b.halfWidth - a.halfWidth) * t;
  out.shoulderWidth = a.shoulderWidth + (b.shoulderWidth - a.shoulderWidth) * t;
  out.bankRad = a.bankRad + (b.bankRad - a.bankRad) * t;
  out.slopeRad = a.slopeRad + (b.slopeRad - a.slopeRad) * t;
  out.surface = t < 0.5 ? a.surface : b.surface;
  out.isBridge = t < 0.5 ? a.isBridge : b.isBridge;
  out.isTunnel = t < 0.5 ? a.isTunnel : b.isTunnel;
  out.distFromStart = a.distFromStart + (b.distFromStart - a.distFromStart) * t;
  out.progress = norm;
  return out;
}

export function sample3DInterpolatedAtProgress(
  samples: readonly TrackSample3D[],
  progress: number,
): TrackSample3D {
  return sample3DInterpolatedInto(samples, progress, createEmptyTrackSample3D());
}

/**
 * Busca la muestra más cercana en 3D sin asignaciones de heap en el bucle de física.
 */
export function findClosestTrackSample3DInto(
  track: Racing3DTrackDefinition,
  x: number,
  y: number,
  z: number,
  hintProgress: number | undefined,
  out: ClosestTrackSampleResult,
): ClosestTrackSampleResult {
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
  const refined = sample3DInterpolatedInto(samples, refinedProgress, out.sample);

  const rx = x - refined.x;
  const ry = y - refined.y;
  const rz = z - refined.z;
  const lateralOffset = rx * refined.rx + ry * refined.ry + rz * refined.rz;
  const heightDelta = rx * refined.nx + ry * refined.ny + rz * refined.nz;

  out.lateralOffset = lateralOffset;
  out.distFromCenter = Math.abs(lateralOffset);
  out.heightDelta = heightDelta;
  return out;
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
): ClosestTrackSampleResult {
  return findClosestTrackSample3DInto(
    track,
    x,
    y,
    z,
    hintProgress,
    createClosestTrackSampleResult(),
  );
}

/**
 * Consulta la altura exacta del terreno bajo (x, z) usando interpolación bilineal sobre el heightfield.
 */
export function sampleTerrainGridHeight(
  grid: TrackTerrainGrid3D | null,
  x: number,
  z: number,
): number {
  if (!grid) return -0.6;
  const u = clamp((x - grid.minX) / Math.max(1, grid.maxX - grid.minX), 0, 1) * (grid.cols - 1);
  const v = clamp((z - grid.minZ) / Math.max(1, grid.maxZ - grid.minZ), 0, 1) * (grid.rows - 1);
  const c0 = Math.min(grid.cols - 2, Math.floor(u));
  const r0 = Math.min(grid.rows - 2, Math.floor(v));
  const fx = u - c0;
  const fz = v - r0;

  const h00 = grid.heights[r0 * grid.cols + c0];
  const h10 = grid.heights[r0 * grid.cols + (c0 + 1)];
  const h01 = grid.heights[(r0 + 1) * grid.cols + c0];
  const h11 = grid.heights[(r0 + 1) * grid.cols + (c0 + 1)];
  return lerp(lerp(h00, h10, fx), lerp(h01, h11, fx), fz);
}

function buildTerrainGridForTrack(
  id: Racing3DTrackId,
  samples: readonly TrackSample3D[],
  palette: TrackPalette3D,
): TrackTerrainGrid3D {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    minZ = Math.min(minZ, s.z);
    maxZ = Math.max(maxZ, s.z);
  }
  const margin = 190;
  minX -= margin;
  maxX += margin;
  minZ -= margin;
  maxZ += margin;

  const cols = 136;
  const rows = 136;
  const heights = new Float32Array(cols * rows);
  const baseGroundY = palette.waterOrLavaHex ? palette.waterLevelY - 1.4 : -0.6;
  const seed =
    id === 'costa-del-sol'
      ? 1047
      : id === 'montana-extrema'
        ? 3398
        : id === 'desierto-rojo'
          ? 5119
          : 8823;

  // Muestreo espaciado para búsqueda veloz con refinamiento local +/- 3 muestras
  const stride = 4;
  const n = samples.length;

  for (let r = 0; r < rows; r += 1) {
    const wz = lerp(minZ, maxZ, r / (rows - 1));
    for (let c = 0; c < cols; c += 1) {
      const wx = lerp(minX, maxX, c / (cols - 1));

      let bestAnyIdx = 0;
      let bestAnyD2 = Infinity;
      let bestNonBridgeIdx = -1;
      let bestNonBridgeD2 = Infinity;
      let bestBridgeIdx = -1;
      let bestBridgeD2 = Infinity;

      for (let i = 0; i < n; i += stride) {
        const s = samples[i];
        const dx = wx - s.x;
        const dz = wz - s.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestAnyD2) {
          bestAnyD2 = d2;
          bestAnyIdx = i;
        }
        if (s.isBridge) {
          if (d2 < bestBridgeD2) {
            bestBridgeD2 = d2;
            bestBridgeIdx = i;
          }
        } else if (d2 < bestNonBridgeD2) {
          bestNonBridgeD2 = d2;
          bestNonBridgeIdx = i;
        }
      }

      // Refinar alrededor de mejores candidatos
      const refine = (centerIdx: number, filterBridge: 'any' | 'bridge' | 'nonbridge') => {
        let bIdx = centerIdx;
        let bD2 = Infinity;
        for (let off = -stride; off <= stride; off += 1) {
          const idx = (centerIdx + off + n) % n;
          const s = samples[idx];
          if (filterBridge === 'bridge' && !s.isBridge) continue;
          if (filterBridge === 'nonbridge' && s.isBridge) continue;
          const dx = wx - s.x;
          const dz = wz - s.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bD2) {
            bD2 = d2;
            bIdx = idx;
          }
        }
        return { idx: bIdx, d: Math.sqrt(bD2) };
      };

      const anyHit = refine(bestAnyIdx, 'any');
      const nbHit = bestNonBridgeIdx >= 0 ? refine(bestNonBridgeIdx, 'nonbridge') : null;
      const brHit = bestBridgeIdx >= 0 ? refine(bestBridgeIdx, 'bridge') : null;

      // Elevación natural del bioma
      const fbm = fbm2D(wx, wz, seed);
      const ridgeNoise = Math.abs(valueNoise2D(wx * 0.015, wz * 0.015, seed + 503) - 0.5) * 2;
      let natY = baseGroundY;

      if (id === 'costa-del-sol') {
        // Bahía turquesa al norte bajo viaducto y mar exterior al este/norte lejano
        const bayDist = distToSegment2D(wx, wz, -65, -285, 50, -175);
        const eastSea = smoothstep(305, 385, wx);
        const northSea = 1 - smoothstep(-325, -245, wz);
        const bayMask = Math.max(1 - smoothstep(38, 92, bayDist), eastSea, northSea);
        const hills = (fbm * 18 + ridgeNoise * 16) * smoothstep(25, 95, anyHit.d);
        const eastCliffs = smoothstep(140, 260, wx) * smoothstep(-240, -10, wz) * 16;
        // Promontorio elevado para el faro en (288, -215)
        const headlandDist = Math.hypot(wx - 282, wz + 205);
        const headlandBump = (1 - smoothstep(18, 52, headlandDist)) * 12;
        natY = lerp(0.5 + fbm * 4.5 + hills + eastCliffs + headlandBump, palette.waterLevelY - 3.4, bayMask * (1 - smoothstep(18, 55, headlandDist) * 0 + 0));
        if (headlandDist < 48) {
          const hBlend = 1 - smoothstep(16, 48, headlandDist);
          natY = lerp(natY, 9.5 + fbm * 2.5, hBlend);
        }
      } else if (id === 'montana-extrema') {
        // Garganta glacial profunda bajo el puente alpino
        const gorgeDist = distToSegment2D(wx, wz, -125, -265, -35, -55);
        const gorgeMask = 1 - smoothstep(24, 68, gorgeDist);
        const mountainWall = smoothstep(32, 130, anyHit.d) * (24 + ridgeNoise * 46);
        const alpineBase = 1.5 + fbm * 14 + mountainWall;
        natY = lerp(alpineBase, palette.waterLevelY - 2.6, gorgeMask);
      } else if (id === 'desierto-rojo') {
        // Cauce seco bajo el puente y mesetas escalonadas en el horizonte
        const gorgeDist = distToSegment2D(wx, wz, -65, -270, -25, -80);
        const gorgeMask = 1 - smoothstep(22, 62, gorgeDist);
        const mesaStep = Math.floor((fbm * 3.2 + ridgeNoise * 1.4) * 3) / 3;
        const offTrackCliffs = smoothstep(34, 125, anyHit.d) * (14 + mesaStep * 32);
        const sandBase = 1.2 + fbm * 7.5 + offTrackCliffs;
        natY = lerp(sandBase, -4.8, gorgeMask);
      } else {
        // Isla volcánica: laguna de lava bajo puente + mar de magma perimetral + crestas volcánicas
        const calderaDist = distToSegment2D(wx, wz, -15, -245, -95, -90);
        const calderaMask = 1 - smoothstep(32, 85, calderaDist);
        const outerRim = smoothstep(330, 415, Math.hypot(wx, wz));
        const volcanoPeaks = smoothstep(30, 115, anyHit.d) * (16 + ridgeNoise * 48);
        const volcanicLand = 1.6 + fbm * 12 + volcanoPeaks;
        natY = lerp(volcanicLand, palette.waterLevelY - 3.2, Math.max(calderaMask, outerRim));
      }

      let finalY = natY;
      if (nbHit) {
        const s = samples[nbHit.idx];
        const edge = s.halfWidth + s.shoulderWidth;
        const lat = (wx - s.x) * s.rx + (wz - s.z) * s.rz;
        const clampedLat = clamp(lat, -edge, edge);
        const roadUnderY = s.y + s.ry * clampedLat - 0.95;
        const blendRoad = smoothstep(edge + 5.5, edge + 44.0, nbHit.d);
        finalY = lerp(roadUnderY, natY, blendRoad);
        if (nbHit.d <= edge + 3.5) {
          finalY = Math.min(finalY, roadUnderY);
        }
      }

      // Bajo puentes (cuando no hay camino inferior inmediato), mantener terreno bien despejado
      if (brHit && (!nbHit || nbHit.d > samples[nbHit.idx].halfWidth + samples[nbHit.idx].shoulderWidth + 5)) {
        const bs = samples[brHit.idx];
        const bridgeEdge = bs.halfWidth + bs.shoulderWidth + 10;
        if (brHit.d < bridgeEdge) {
          const cap = bs.y - 6.0;
          const bBlend = smoothstep(bs.halfWidth + bs.shoulderWidth, bridgeEdge, brHit.d);
          finalY = Math.min(finalY, lerp(cap, finalY, bBlend));
        }
      }

      heights[r * cols + c] = finalY;
    }
  }

  return {
    minX,
    maxX,
    minZ,
    maxZ,
    cols,
    rows,
    heights,
    baseGroundY,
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

const PROP_FOOTPRINT_RADIUS: Record<TrackPropKind, number> = {
  palm: 2.2,
  cypress: 2.0,
  pine: 2.6,
  cactus: 1.4,
  dead_tree: 2.2,
  lamp: 0.9,
  billboard: 2.5,
  umbrella: 1.7,
  rock: 3.6,
  basalt: 3.0,
  lava_vent: 3.6,
  villa: 6.2,
  chalet: 6.2,
  tower: 8.0,
  mesa: 8.6,
  lighthouse: 5.0,
  yacht: 6.2,
  rock_arch: 4.5,
  neon_sign: 5.5,
  grandstand: 9.5,
  waterfall_cliff: 7.5,
};

function isPropClearOfTrack(
  px: number,
  pz: number,
  radius: number,
  samples: readonly TrackSample3D[],
  extraMargin = 3.5,
): boolean {
  for (let j = 0; j < samples.length; j += 1) {
    const s = samples[j];
    const tunnelPad = s.isTunnel ? 4.5 : 0;
    const minDist = s.halfWidth + s.shoulderWidth + radius + extraMargin + tunnelPad;
    const dx = px - s.x;
    const dz = pz - s.z;
    if (dx * dx + dz * dz < minDist * minDist) {
      return false;
    }
  }
  return true;
}

function generateTrackSideProps(
  samples: readonly TrackSample3D[],
  config: {
    step: number;
    minOffset: number;
    maxOffset: number;
    kinds: TrackPropKind[];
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

/**
 * Generador avanzado de decoración en múltiples anillos (borde de pista + laderas/fondos),
 * con verificación de huella real contra TODA la pista y apoyo exacto en terreno 3D.
 */
function generateGroundedBiomeProps(params: {
  samples: readonly TrackSample3D[];
  terrainGrid: TrackTerrainGrid3D;
  palette: TrackPalette3D;
  seed: number;
  nearStep: number;
  nearKinds: TrackPropKind[];
  farKinds: TrackPropKind[];
  colors?: string[];
  extraSeeds?: Array<{
    kind: TrackPropKind;
    x: number;
    z: number;
    scale: number;
    yaw: number;
    colorHex?: string;
    isWaterSurface?: boolean;
    allowOverheadRoad?: boolean;
  }>;
}): TrackPropSeed[] {
  const { samples, terrainGrid, palette } = params;
  const placed: TrackPropSeed[] = [];
  let rng = params.seed;
  const nextRand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  const tryPlace = (
    kind: TrackPropKind,
    px: number,
    pz: number,
    scale: number,
    yaw: number,
    colorHex?: string,
    opts?: {
      isWaterSurface?: boolean;
      allowOverheadRoad?: boolean;
      minRoadMargin?: number;
      minSlopeOk?: boolean;
    },
  ): boolean => {
    const footprint = PROP_FOOTPRINT_RADIUS[kind] * scale;

    if (!opts?.allowOverheadRoad) {
      if (!isPropClearOfTrack(px, pz, footprint, samples, opts?.minRoadMargin ?? 3.8)) {
        return false;
      }
    }

    const groundY = sampleTerrainGridHeight(terrainGrid, px, pz);
    if (opts?.isWaterSurface) {
      if (!palette.waterOrLavaHex || groundY > palette.waterLevelY - 0.8) {
        return false;
      }
    } else if (palette.waterOrLavaHex) {
      const minClearAboveWater =
        kind === 'waterfall_cliff' ? -4.5 : kind === 'umbrella' ? 0.1 : 0.45;
      if (groundY < palette.waterLevelY + minClearAboveWater) {
        return false;
      }
    }

    // Evitar encimamiento entre props cercanos
    for (let k = 0; k < placed.length; k += 1) {
      const ex = placed[k];
      const exFootprint = PROP_FOOTPRINT_RADIUS[ex.kind] * ex.scale;
      const minSep = (footprint + exFootprint) * 0.86;
      const dx = px - ex.x;
      const dz = pz - ex.z;
      if (dx * dx + dz * dz < minSep * minSep) {
        return false;
      }
    }

    placed.push({
      kind,
      x: px,
      y: opts?.isWaterSurface ? palette.waterLevelY : groundY,
      z: pz,
      scale,
      yaw,
      colorHex,
    });
    return true;
  };

  // 1. Landmarks explícitos primero para asegurar su prioridad
  if (params.extraSeeds) {
    for (const ex of params.extraSeeds) {
      tryPlace(ex.kind, ex.x, ex.z, ex.scale, ex.yaw, ex.colorHex, {
        isWaterSurface: ex.isWaterSurface,
        allowOverheadRoad: ex.allowOverheadRoad,
        minRoadMargin: 3.0,
      });
    }
  }

  // 2. Anillo cercano a lo largo de toda la pista (borde limpio + variedad rica)
  for (let i = 0; i < samples.length; i += params.nearStep) {
    const s = samples[i];
    if (s.isBridge || s.isTunnel) continue;

    for (const side of [-1, 1] as const) {
      if (nextRand() < 0.12) continue;
      const kind = params.nearKinds[Math.floor(nextRand() * params.nearKinds.length)];
      const scale =
        kind === 'lamp'
          ? 1.0
          : kind === 'villa' || kind === 'chalet' || kind === 'mesa'
            ? 0.9 + nextRand() * 0.45
            : 0.9 + nextRand() * 0.75;
      const extraDist =
        kind === 'lamp'
          ? 2.6 + nextRand() * 1.4
          : 5.5 + nextRand() * 24.0;
      const dist = s.halfWidth + s.shoulderWidth + extraDist;
      const px = s.x + s.rx * side * dist;
      const pz = s.z + s.rz * side * dist;
      const yaw =
        kind === 'lamp'
          ? Math.atan2(s.tx, s.tz) + (side === 1 ? Math.PI * 0.5 : -Math.PI * 0.5)
          : nextRand() * Math.PI * 2;
      const colorHex =
        params.colors && params.colors.length > 0
          ? params.colors[Math.floor(nextRand() * params.colors.length)]
          : undefined;
      tryPlace(kind, px, pz, scale, yaw, colorHex, {
        minRoadMargin: kind === 'lamp' ? 1.2 : 3.8,
      });
    }
  }

  // 3. Anillo medio y fondo panorámico (bosques, formaciones rocosas, construcciones lejanas)
  for (let i = 0; i < samples.length; i += Math.max(4, params.nearStep)) {
    const s = samples[i];
    for (const side of [-1, 1] as const) {
      if (nextRand() < 0.28) continue;
      const kind = params.farKinds[Math.floor(nextRand() * params.farKinds.length)];
      const scale =
        kind === 'mesa' || kind === 'rock' || kind === 'basalt'
          ? 1.15 + nextRand() * 1.25
          : 0.95 + nextRand() * 0.85;
      const dist = s.halfWidth + s.shoulderWidth + 30 + nextRand() * 95;
      const px = s.x + s.rx * side * dist;
      const pz = s.z + s.rz * side * dist;
      const colorHex =
        params.colors && params.colors.length > 0
          ? params.colors[Math.floor(nextRand() * params.colors.length)]
          : undefined;
      tryPlace(kind, px, pz, scale, nextRand() * Math.PI * 2, colorHex, { minRoadMargin: 6.0 });
    }
  }

  return placed;
}

function buildTrackDefinition(params: {
  id: Racing3DTrackId;
  name: string;
  subtitle: string;
  difficultyLabel: Racing3DTrackDefinition['difficultyLabel'];
  biomeLabel: string;
  palette: TrackPalette3D;
  waypoints: readonly TrackWaypoint3D[];
  sampleCount?: number;
  boostSpec: Array<{ progress: number; lateral?: number; width?: number; length?: number }>;
  rampSpec: Array<{ progress: number; lateral?: number; launchVy?: number; width?: number; length?: number }>;
  propConfig: Parameters<typeof generateTrackSideProps>[1];
  extraProps?: TrackPropSeed[];
  groundedBiome?: {
    nearStep: number;
    nearKinds: TrackPropKind[];
    farKinds: TrackPropKind[];
    colors?: string[];
    extraBuilder?: (
      samples: readonly TrackSample3D[],
    ) => NonNullable<Parameters<typeof generateGroundedBiomeProps>[0]['extraSeeds']>;
  };
}): Racing3DTrackDefinition {
  const { samples, totalLength, elevationGain } = buildTrackSamples3D(
    params.waypoints,
    params.sampleCount ?? 420,
  );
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

  let terrainGrid: TrackTerrainGrid3D | null = null;
  let props: TrackPropSeed[];

  if (params.groundedBiome) {
    terrainGrid = buildTerrainGridForTrack(params.id, samples, params.palette);
    props = generateGroundedBiomeProps({
      samples,
      terrainGrid,
      palette: params.palette,
      seed: params.propConfig.seed,
      nearStep: params.groundedBiome.nearStep,
      nearKinds: params.groundedBiome.nearKinds,
      farKinds: params.groundedBiome.farKinds,
      colors: params.groundedBiome.colors,
      extraSeeds: params.groundedBiome.extraBuilder?.(samples),
    });
  } else {
    const generatedProps = generateTrackSideProps(samples, params.propConfig);
    props = [...generatedProps, ...(params.extraProps ?? [])];
  }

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
    terrainGrid,
    boundsMinX: minX,
    boundsMaxX: maxX,
    boundsMinZ: minZ,
    boundsMaxZ: maxZ,
  };
}

// ============================================================================
// CIRCUITO 1: COSTA DEL SOL (Riviera mediterránea con S costeras, túnel y viaducto)
// ============================================================================
const COSTA_DEL_SOL = buildTrackDefinition({
  id: 'costa-del-sol',
  name: 'Costa del Sol',
  subtitle:
    'Autopista costera entre palmeras y villas, S panorámicas en acantilados, túnel de piedra, gran viaducto sobre bahía turquesa y horquilla playera.',
  difficultyLabel: 'Fácil',
  biomeLabel: 'Costa Mediterránea',
  sampleCount: 560,
  palette: {
    skyTopHex: '#1D6FD8',
    skyHorizonHex: '#93D5FA',
    fogHex: '#A6DDFB',
    fogDensity: 0.00095,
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
    { x: -80, y: 2.2, z: 188, halfWidth: 16.5, bankDeg: 0, surface: 'asphalt' },
    { x: 45, y: 2.2, z: 188, halfWidth: 16.5, bankDeg: 0, surface: 'asphalt' },
    { x: 168, y: 2.2, z: 188, halfWidth: 16.5, bankDeg: -2, surface: 'asphalt' },
    { x: 265, y: 4.5, z: 142, halfWidth: 16.2, bankDeg: -7, surface: 'asphalt' },
    { x: 288, y: 9.5, z: 42, halfWidth: 15.8, bankDeg: -6, surface: 'asphalt' },
    { x: 205, y: 14.5, z: -28, halfWidth: 15.6, bankDeg: 7, surface: 'asphalt' },
    { x: 272, y: 18.0, z: -120, halfWidth: 15.6, bankDeg: -7, surface: 'asphalt' },
    { x: 205, y: 20.0, z: -215, halfWidth: 15.2, bankDeg: -5, surface: 'asphalt', isTunnel: true },
    { x: 105, y: 20.0, z: -245, halfWidth: 15.0, bankDeg: -4, surface: 'asphalt', isTunnel: true },
    { x: 10, y: 18.0, z: -200, halfWidth: 15.2, bankDeg: 0, surface: 'coast_stone', isBridge: true },
    { x: -75, y: 15.5, z: -130, halfWidth: 15.2, bankDeg: 0, surface: 'coast_stone', isBridge: true },
    { x: -155, y: 9.0, z: -195, halfWidth: 16.4, bankDeg: -8, surface: 'asphalt' },
    { x: -260, y: 4.5, z: -158, halfWidth: 16.4, bankDeg: -7, surface: 'asphalt' },
    { x: -242, y: 3.0, z: -55, halfWidth: 16.0, bankDeg: 6, surface: 'asphalt' },
    { x: -150, y: 3.2, z: 8, halfWidth: 16.2, bankDeg: -7, surface: 'asphalt' },
    { x: -258, y: 4.8, z: 78, halfWidth: 16.4, bankDeg: -8, surface: 'asphalt' },
    { x: -218, y: 2.6, z: 165, halfWidth: 16.5, bankDeg: -5, surface: 'asphalt' },
    { x: -152, y: 2.2, z: 188, halfWidth: 16.5, bankDeg: 0, surface: 'asphalt' },
  ],
  boostSpec: [
    { progress: 0.055, lateral: -2.8 },
    { progress: 0.35, lateral: 0 },
    { progress: 0.56, lateral: 2.5 },
    { progress: 0.85, lateral: 0 },
  ],
  rampSpec: [
    { progress: 0.63, lateral: 0, launchVy: 13.5, width: 8.8, length: 10.5 },
    { progress: 0.92, lateral: 0, launchVy: 13.2, width: 8.8, length: 10.5 },
  ],
  propConfig: {
    step: 5,
    minOffset: 6,
    maxOffset: 34,
    kinds: ['palm', 'villa', 'cypress', 'rock', 'lamp'],
    seed: 104729,
  },
  groundedBiome: {
    nearStep: 3,
    nearKinds: ['palm', 'palm', 'palm', 'cypress', 'cypress', 'rock', 'villa', 'lamp', 'lamp'],
    farKinds: ['palm', 'palm', 'cypress', 'cypress', 'villa', 'rock', 'rock'],
    colors: ['#F8FAFC', '#FEF3C7', '#FDE68A', '#FED7AA'],
    extraBuilder: (samples) => {
      const sStart = getSample3DAtProgress(samples, 0.015);
      const standYaw = Math.atan2(sStart.tx, sStart.tz) + Math.PI * 0.5;
      return [
        // Tribunas frente a la recta de meta
        { kind: 'grandstand', x: sStart.x + sStart.rx * -33, z: sStart.z + sStart.rz * -33, scale: 1.0, yaw: standYaw },
        { kind: 'grandstand', x: sStart.x + sStart.rx * 33 + sStart.tx * 28, z: sStart.z + sStart.rz * 33 + sStart.tz * 28, scale: 1.0, yaw: standYaw + Math.PI },
        // Faro sobre promontorio costero este
        { kind: 'lighthouse', x: 282, z: -205, scale: 2.2, yaw: 0.6 },
        // Yates flotando en la bahía turquesa y mar abierto
        { kind: 'yacht', x: -12, z: -255, scale: 1.7, yaw: 0.4, isWaterSurface: true },
        { kind: 'yacht', x: 45, z: -275, scale: 1.9, yaw: -0.5, isWaterSurface: true },
        { kind: 'yacht', x: -55, z: -295, scale: 1.6, yaw: 1.2, isWaterSurface: true },
        { kind: 'yacht', x: 395, z: -60, scale: 1.8, yaw: 0.8, isWaterSurface: true },
        { kind: 'yacht', x: 395, z: 75, scale: 1.6, yaw: -0.9, isWaterSurface: true },
        // Sombrillas sobre playa y cala norte/oeste
        { kind: 'umbrella', x: -192, z: -130, scale: 1.25, yaw: 0.2, colorHex: '#F97316' },
        { kind: 'umbrella', x: -200, z: -120, scale: 1.2, yaw: 0.8, colorHex: '#0EA5E9' },
        { kind: 'umbrella', x: -182, z: -118, scale: 1.15, yaw: -0.4, colorHex: '#EAB308' },
        { kind: 'umbrella', x: -122, z: -235, scale: 1.2, yaw: 0.5, colorHex: '#EC4899' },
        { kind: 'umbrella', x: -134, z: -230, scale: 1.2, yaw: -0.3, colorHex: '#10B981' },
        // Villas panorámicas adicionales en laderas interiores
        { kind: 'villa', x: 110, z: 95, scale: 1.25, yaw: 0.7, colorHex: '#F8FAFC' },
        { kind: 'villa', x: 55, z: 92, scale: 1.15, yaw: -0.4, colorHex: '#FEF3C7' },
        { kind: 'villa', x: -45, z: 95, scale: 1.3, yaw: 1.1, colorHex: '#FED7AA' },
      ];
    },
  },
});

// ============================================================================
// CIRCUITO 2: METRÓPOLIS NEÓN (INTACTO POR REQUERIMIENTO ESTRICTO)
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
// CIRCUITO 3: MONTAÑA EXTREMA (Horquillas de ascenso, túnel alpino, puente y descenso rally)
// ============================================================================
const MONTANA_EXTREMA = buildTrackDefinition({
  id: 'montana-extrema',
  name: 'Montaña Extrema',
  subtitle:
    'Puerto alpino con horquillas en subida, túnel excavado en la cumbre, puente colgante sobre cascada glacial y descenso técnico sobre nieve y tierra.',
  difficultyLabel: 'Alta',
  biomeLabel: 'Cordillera Alpina',
  sampleCount: 600,
  palette: {
    skyTopHex: '#0F4C81',
    skyHorizonHex: '#DBEAFE',
    fogHex: '#CBD5E1',
    fogDensity: 0.00115,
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
    sunIntensity: 1.78,
    ambientSkyHex: '#BAE6FD',
    ambientGroundHex: '#64748B',
    isNight: false,
  },
  waypoints: [
    { x: -75, y: 2.5, z: 215, halfWidth: 16.0, bankDeg: 0, surface: 'snow_asphalt' },
    { x: 85, y: 2.5, z: 215, halfWidth: 16.0, bankDeg: 0, surface: 'snow_asphalt' },
    { x: 225, y: 6.5, z: 175, halfWidth: 15.8, bankDeg: -7, surface: 'snow_asphalt' },
    { x: 270, y: 14.0, z: 65, halfWidth: 15.6, bankDeg: -8, surface: 'asphalt' },
    { x: 175, y: 19.5, z: 10, halfWidth: 15.6, bankDeg: 7, surface: 'asphalt' },
    { x: 135, y: 24.5, z: -75, halfWidth: 15.4, bankDeg: 5, surface: 'asphalt' },
    { x: 245, y: 30.5, z: -145, halfWidth: 15.4, bankDeg: -8, surface: 'snow_asphalt' },
    { x: 180, y: 34.5, z: -245, halfWidth: 14.8, bankDeg: -5, surface: 'snow_asphalt', isTunnel: true },
    { x: 55, y: 35.0, z: -255, halfWidth: 14.8, bankDeg: 0, surface: 'snow_asphalt', isTunnel: true },
    { x: -50, y: 32.0, z: -195, halfWidth: 14.8, bankDeg: 0, surface: 'coast_stone', isBridge: true },
    { x: -140, y: 26.5, z: -110, halfWidth: 14.8, bankDeg: 0, surface: 'coast_stone', isBridge: true },
    { x: -255, y: 22.0, z: -175, halfWidth: 16.0, bankDeg: -8, surface: 'asphalt' },
    { x: -295, y: 15.0, z: -45, halfWidth: 16.4, bankDeg: -7, surface: 'dirt' },
    { x: -175, y: 10.5, z: 35, halfWidth: 16.2, bankDeg: 7, surface: 'dirt' },
    { x: -250, y: 6.5, z: 135, halfWidth: 16.0, bankDeg: -8, surface: 'snow_asphalt' },
    { x: -175, y: 2.5, z: 212, halfWidth: 16.0, bankDeg: -4, surface: 'snow_asphalt' },
  ],
  boostSpec: [
    { progress: 0.045, lateral: 0 },
    { progress: 0.34, lateral: -2.0 },
    { progress: 0.56, lateral: 0 },
    { progress: 0.87, lateral: 2.2 },
  ],
  rampSpec: [
    { progress: 0.58, lateral: 0, launchVy: 13.8, width: 8.6, length: 10.0 },
    { progress: 0.91, lateral: 0, launchVy: 13.5, width: 8.6, length: 10.0 },
  ],
  propConfig: {
    step: 4,
    minOffset: 6,
    maxOffset: 36,
    kinds: ['pine', 'rock', 'chalet'],
    seed: 339817,
  },
  groundedBiome: {
    nearStep: 3,
    nearKinds: ['pine', 'pine', 'pine', 'pine', 'rock', 'rock', 'chalet', 'lamp', 'lamp'],
    farKinds: ['pine', 'pine', 'pine', 'rock', 'rock', 'chalet'],
    colors: ['#E2E8F0', '#92400E', '#B45309', '#78350F'],
    extraBuilder: (samples) => {
      const sStart = getSample3DAtProgress(samples, 0.015);
      const standYaw = Math.atan2(sStart.tx, sStart.tz) + Math.PI * 0.5;
      return [
        { kind: 'grandstand', x: sStart.x + sStart.rx * -32, z: sStart.z + sStart.rz * -32, scale: 1.0, yaw: standYaw },
        // Cascada alpina cayendo hacia la garganta del puente
        { kind: 'waterfall_cliff', x: -145, z: -265, scale: 2.2, yaw: 0.55, colorHex: '#38BDF8' },
        // Aldea alpina panorámica en pradera central
        { kind: 'chalet', x: 25, z: 115, scale: 1.25, yaw: 0.4, colorHex: '#92400E' },
        { kind: 'chalet', x: -35, z: 120, scale: 1.15, yaw: -0.6, colorHex: '#78350F' },
        { kind: 'chalet', x: -5, z: 80, scale: 1.3, yaw: 1.1, colorHex: '#B45309' },
      ];
    },
  },
});

// ============================================================================
// CIRCUITO 4: DESIERTO ROJO (Cañones de arenisca, arco natural, túnel y rally)
// ============================================================================
const DESIERTO_ROJO = buildTrackDefinition({
  id: 'desierto-rojo',
  name: 'Desierto Rojo',
  subtitle:
    'Recta de máxima velocidad, curvas enlazadas entre mesas rojizas, arco natural de piedra, túnel de cañón, puente sobre cauce seco y dunas rápidas.',
  difficultyLabel: 'Media',
  biomeLabel: 'Cañón Árido',
  sampleCount: 560,
  palette: {
    skyTopHex: '#EA580C',
    skyHorizonHex: '#FDE68A',
    fogHex: '#FDBA74',
    fogDensity: 0.00098,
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
    { x: -75, y: 2.5, z: 205, halfWidth: 16.6, bankDeg: 0, surface: 'asphalt' },
    { x: 95, y: 2.5, z: 205, halfWidth: 16.6, bankDeg: 0, surface: 'asphalt' },
    { x: 235, y: 4.5, z: 155, halfWidth: 16.4, bankDeg: -8, surface: 'asphalt' },
    { x: 275, y: 9.0, z: 35, halfWidth: 16.2, bankDeg: -7, surface: 'dirt' },
    { x: 165, y: 12.5, z: -25, halfWidth: 16.0, bankDeg: 7, surface: 'dirt' },
    { x: 245, y: 16.0, z: -135, halfWidth: 16.0, bankDeg: -7, surface: 'dirt' },
    { x: 175, y: 17.5, z: -235, halfWidth: 15.2, bankDeg: -5, surface: 'dirt', isTunnel: true },
    { x: 65, y: 16.5, z: -245, halfWidth: 15.0, bankDeg: 0, surface: 'dirt', isTunnel: true },
    { x: -45, y: 13.0, z: -175, halfWidth: 15.2, bankDeg: 0, surface: 'coast_stone', isBridge: true },
    { x: -145, y: 9.5, z: -225, halfWidth: 16.6, bankDeg: -7, surface: 'sand' },
    { x: -265, y: 7.5, z: -145, halfWidth: 17.0, bankDeg: -9, surface: 'sand' },
    { x: -175, y: 6.0, z: -45, halfWidth: 16.4, bankDeg: 7, surface: 'dirt' },
    { x: -265, y: 4.5, z: 55, halfWidth: 16.6, bankDeg: -8, surface: 'dirt' },
    { x: -195, y: 2.5, z: 175, halfWidth: 16.6, bankDeg: -5, surface: 'asphalt' },
  ],
  boostSpec: [
    { progress: 0.055, lateral: 0 },
    { progress: 0.34, lateral: -2.0 },
    { progress: 0.62, lateral: 0 },
    { progress: 0.87, lateral: 0 },
  ],
  rampSpec: [
    { progress: 0.56, lateral: 0, launchVy: 15.2, width: 9.2, length: 10.8 },
    { progress: 0.91, lateral: 0, launchVy: 14.5, width: 9.2, length: 10.8 },
  ],
  propConfig: {
    step: 4,
    minOffset: 7,
    maxOffset: 38,
    kinds: ['mesa', 'cactus', 'rock'],
    seed: 511991,
  },
  groundedBiome: {
    nearStep: 3,
    nearKinds: ['cactus', 'cactus', 'rock', 'rock', 'mesa', 'lamp', 'lamp'],
    farKinds: ['mesa', 'mesa', 'rock', 'rock', 'cactus'],
    colors: ['#C2410C', '#9A3412', '#B45309', '#D97706'],
    extraBuilder: (samples) => {
      const sStart = getSample3DAtProgress(samples, 0.015);
      const standYaw = Math.atan2(sStart.tx, sStart.tz) + Math.PI * 0.5;
      // Arco natural cruzando limpiamente sobre un tramo recto del cañón (pilares a ±27.5m, fuera de barreras!)
      const sArch = getSample3DAtProgress(samples, 0.89);
      return [
        { kind: 'grandstand', x: sStart.x + sStart.rx * -33, z: sStart.z + sStart.rz * -33, scale: 1.0, yaw: standYaw },
        {
          kind: 'rock_arch',
          x: sArch.x,
          z: sArch.z,
          scale: 2.5,
          yaw: Math.atan2(sArch.tx, sArch.tz),
          allowOverheadRoad: true,
        },
        // Mesas monumentales en el interior y perímetro del cañón
        { kind: 'mesa', x: 35, z: 65, scale: 1.6, yaw: 0.4, colorHex: '#C2410C' },
        { kind: 'mesa', x: -55, z: 75, scale: 1.4, yaw: -0.7, colorHex: '#9A3412' },
        { kind: 'mesa', x: 75, z: -115, scale: 1.8, yaw: 1.1, colorHex: '#B45309' },
      ];
    },
  },
});

// ============================================================================
// CIRCUITO 5: ISLA VOLCÁNICA (Caldera activa con tubo de obsidiana, puentes y lava)
// ============================================================================
const ISLA_VOLCANICA = buildTrackDefinition({
  id: 'isla-volcanica',
  name: 'Isla Volcánica',
  subtitle:
    'Borde de cráter volcánico con ríos y cascadas de lava incandescente, túnel de obsidiana, puente metálico sobre la caldera y S técnicas de magma.',
  difficultyLabel: 'Extrema',
  biomeLabel: 'Caldera Activa',
  sampleCount: 580,
  palette: {
    skyTopHex: '#1F1215',
    skyHorizonHex: '#991B1B',
    fogHex: '#450A0A',
    fogDensity: 0.00145,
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
    sunIntensity: 1.5,
    ambientSkyHex: '#F87171',
    ambientGroundHex: '#7C2D12',
    isNight: true,
  },
  waypoints: [
    { x: -70, y: 3.5, z: 200, halfWidth: 16.0, bankDeg: 0, surface: 'volcanic' },
    { x: 90, y: 3.5, z: 200, halfWidth: 16.0, bankDeg: 0, surface: 'volcanic' },
    { x: 235, y: 7.5, z: 150, halfWidth: 15.8, bankDeg: -8, surface: 'volcanic' },
    { x: 265, y: 14.5, z: 25, halfWidth: 15.6, bankDeg: -7, surface: 'volcanic' },
    { x: 175, y: 19.5, z: -55, halfWidth: 15.0, bankDeg: 5, surface: 'volcanic', isTunnel: true },
    { x: 225, y: 21.0, z: -165, halfWidth: 15.0, bankDeg: -6, surface: 'volcanic', isTunnel: true },
    { x: 115, y: 20.5, z: -245, halfWidth: 15.6, bankDeg: -7, surface: 'volcanic' },
    { x: -10, y: 17.5, z: -185, halfWidth: 14.8, bankDeg: 0, surface: 'asphalt', isBridge: true },
    { x: -105, y: 16.0, z: -105, halfWidth: 14.8, bankDeg: 0, surface: 'asphalt', isBridge: true },
    { x: -195, y: 17.0, z: -210, halfWidth: 16.0, bankDeg: -9, surface: 'volcanic' },
    { x: -285, y: 11.5, z: -105, halfWidth: 16.0, bankDeg: -8, surface: 'volcanic' },
    { x: -195, y: 8.0, z: -5, halfWidth: 16.0, bankDeg: 7, surface: 'volcanic' },
    { x: -275, y: 5.5, z: 95, halfWidth: 16.0, bankDeg: -8, surface: 'volcanic' },
    { x: -175, y: 3.5, z: 190, halfWidth: 16.0, bankDeg: -5, surface: 'volcanic' },
  ],
  boostSpec: [
    { progress: 0.05, lateral: 0 },
    { progress: 0.25, lateral: 0 },
    { progress: 0.56, lateral: 0 },
    { progress: 0.88, lateral: 2.0 },
  ],
  rampSpec: [
    { progress: 0.45, lateral: 0, launchVy: 14.8, width: 8.6, length: 10.2 },
    { progress: 0.91, lateral: 0, launchVy: 15.0, width: 9.0, length: 10.5 },
  ],
  propConfig: {
    step: 4,
    minOffset: 6,
    maxOffset: 34,
    kinds: ['basalt', 'lava_vent', 'rock', 'dead_tree'],
    seed: 882377,
  },
  groundedBiome: {
    nearStep: 3,
    nearKinds: ['basalt', 'basalt', 'rock', 'rock', 'dead_tree', 'lava_vent', 'lamp', 'lamp'],
    farKinds: ['basalt', 'rock', 'rock', 'dead_tree', 'lava_vent'],
    colors: ['#18181B', '#27272A', '#EA580C', '#3F3F46'],
    extraBuilder: (samples) => {
      const sStart = getSample3DAtProgress(samples, 0.015);
      const standYaw = Math.atan2(sStart.tx, sStart.tz) + Math.PI * 0.5;
      return [
        { kind: 'grandstand', x: sStart.x + sStart.rx * -33, z: sStart.z + sStart.rz * -33, scale: 1.0, yaw: standYaw },
        // Cascada de lava incandescente cayendo hacia el lago central de caldera
        { kind: 'waterfall_cliff', x: 55, z: -275, scale: 2.2, yaw: 0.1, colorHex: '#F97316' },
        { kind: 'lava_vent', x: 42, z: 75, scale: 2.1, yaw: 0.3 },
        { kind: 'lava_vent', x: -75, z: 85, scale: 2.3, yaw: -0.5 },
        { kind: 'basalt', x: -20, z: 105, scale: 2.0, yaw: 0.8 },
      ];
    },
  },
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
