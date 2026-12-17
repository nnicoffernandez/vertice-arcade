import type {
  GolfBallSnapshot,
  GolfBumperCylinder,
  GolfDeckSegment,
  GolfDynamicObstacle,
  GolfHazardZone,
  GolfHoleDefinition,
  GolfSpecialElement,
  GolfSurfaceType,
  GolfVec3,
  GolfWallSegment,
} from './types.ts';

export const GOLF_BALL_RADIUS = 0.165;
export const GOLF_GRAVITY = 15.2;
export const GOLF_MIN_PUTT_SPEED = 1.65;
export const GOLF_MAX_SHOT_SPEED = 17.8;
export const GOLF_REST_SPEED_SQ = 0.085 * 0.085;
export const GOLF_MAX_CUP_CAPTURE_SPEED = 6.9;

export interface GolfEffectiveWall {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  y1Bottom: number;
  y1Top: number;
  y2Bottom: number;
  y2Top: number;
  thickness: number;
  restitution: number;
}

export interface GolfBallPhysicsState {
  playerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  lastSafeX: number;
  lastSafeY: number;
  lastSafeZ: number;
  holed: boolean;
  inCannon: boolean;
  cannonId: string | null;
  cannonTimerSec: number;
  cannonCooldownSec: number;
  bounceCooldownSec: number;
  lipOutCooldownSec?: number;
  hazardResetTimerSec: number;
  restTimerSec: number;
  outOfBoundsFlash: boolean;
  lastImpactType: GolfBallSnapshot['lastImpactType'];
  impactSeq: number;
}

export interface SurfaceSample {
  found: boolean;
  surfaceY: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  surfaceType: GolfSurfaceType;
  conveyorVx: number;
  conveyorVz: number;
  boostSpeed: number;
  platformVx: number;
  platformVy: number;
  platformVz: number;
  isMovingPlatform: boolean;
}

export function getGolfForwardVec(yaw: number): { x: number; z: number } {
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

export function localToWorldXZ(
  originX: number,
  originZ: number,
  yaw: number,
  lx: number,
  lz: number,
): { x: number; z: number } {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    x: originX + lx * c + lz * s,
    z: originZ - lx * s + lz * c,
  };
}

export function worldToLocalXZ(
  originX: number,
  originZ: number,
  yaw: number,
  wx: number,
  wz: number,
): { lx: number; lz: number } {
  const dx = wx - originX;
  const dz = wz - originZ;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    lx: dx * c - dz * s,
    lz: dx * s + dz * c,
  };
}

export function shotPowerToSpeed(power01: number): number {
  const clamped = Math.max(0.03, Math.min(1, power01));
  return GOLF_MIN_PUTT_SPEED + (GOLF_MAX_SHOT_SPEED - GOLF_MIN_PUTT_SPEED) * Math.pow(clamped, 1.15);
}

export function evaluateMovingPlatformPose(
  obs: Extract<GolfDynamicObstacle, { kind: 'moving_platform' }>,
  simTimeSec: number,
): {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
} {
  const omega = (Math.PI * 2) / Math.max(0.5, obs.periodSec);
  const phase = simTimeSec * omega + obs.phaseOffset;
  const alpha = 0.5 - 0.5 * Math.cos(phase);
  const dAlphaDt = 0.5 * omega * Math.sin(phase);
  return {
    x: obs.x1 + (obs.x2 - obs.x1) * alpha,
    y: obs.y1 + (obs.y2 - obs.y1) * alpha,
    z: obs.z1 + (obs.z2 - obs.z1) * alpha,
    vx: (obs.x2 - obs.x1) * dAlphaDt,
    vy: (obs.y2 - obs.y1) * dAlphaDt,
    vz: (obs.z2 - obs.z1) * dAlphaDt,
  };
}

export function evaluateBarrierPose(
  obs: Extract<GolfDynamicObstacle, { kind: 'barrier' }>,
  simTimeSec: number,
): { x: number; y: number; z: number; vx: number; vz: number } {
  const omega = (Math.PI * 2) / Math.max(0.5, obs.periodSec);
  const phase = simTimeSec * omega + obs.phaseOffset;
  const offset = Math.sin(phase) * obs.slideDist;
  const speedLocal = Math.cos(phase) * obs.slideDist * omega;
  const world = localToWorldXZ(obs.x, obs.z, obs.yaw, offset, 0);
  const c = Math.cos(obs.yaw);
  const s = Math.sin(obs.yaw);
  return {
    x: world.x,
    y: obs.y,
    z: world.z,
    vx: speedLocal * c,
    vz: -speedLocal * s,
  };
}

export function evaluatePusherPose(
  obs: Extract<GolfDynamicObstacle, { kind: 'pusher' }>,
  simTimeSec: number,
): { x: number; y: number; z: number; vx: number; vz: number; ext: number } {
  const omega = (Math.PI * 2) / Math.max(0.5, obs.periodSec);
  const phase = simTimeSec * omega + obs.phaseOffset;
  const alpha = 0.5 - 0.5 * Math.cos(phase);
  const dAlphaDt = 0.5 * omega * Math.sin(phase);
  const ext = alpha * obs.strokeDist;
  const fwd = getGolfForwardVec(obs.dirYaw);
  return {
    x: obs.x + fwd.x * ext,
    y: obs.y,
    z: obs.z + fwd.z * ext,
    vx: fwd.x * dAlphaDt * obs.strokeDist,
    vz: fwd.z * dAlphaDt * obs.strokeDist,
    ext,
  };
}

export function evaluatePendulumPose(
  obs: Extract<GolfDynamicObstacle, { kind: 'pendulum' }>,
  simTimeSec: number,
): {
  angle: number;
  angularVel: number;
  headX: number;
  headY: number;
  headZ: number;
  headVx: number;
  headVy: number;
  headVz: number;
} {
  const omega = (Math.PI * 2) / Math.max(0.5, obs.periodSec);
  const phase = simTimeSec * omega + obs.phaseOffset;
  const angle = Math.sin(phase) * obs.maxAngleRad;
  const angularVel = Math.cos(phase) * obs.maxAngleRad * omega;

  // El péndulo oscila en el plano perpendicular al eje de rotación swingAxisYaw
  const perpX = Math.cos(obs.swingAxisYaw);
  const perpZ = -Math.sin(obs.swingAxisYaw);
  const pivotY = obs.y + obs.pivotHeight;
  const sinA = Math.sin(angle);
  const cosA = Math.cos(angle);

  const headX = obs.x + perpX * sinA * obs.armLength;
  const headY = pivotY - cosA * obs.armLength;
  const headZ = obs.z + perpZ * sinA * obs.armLength;

  const tangSpeed = angularVel * obs.armLength;
  const headVx = perpX * cosA * tangSpeed;
  const headVy = sinA * tangSpeed;
  const headVz = perpZ * cosA * tangSpeed;

  return { angle, angularVel, headX, headY, headZ, headVx, headVy, headVz };
}

export function buildDeckBoundaryWalls(deck: GolfDeckSegment): GolfEffectiveWall[] {
  const walls: GolfEffectiveWall[] = [];
  if (!deck.walls) {
    return walls;
  }
  const h = deck.walls.height ?? 0.36;
  const rest = deck.walls.restitution ?? 0.78;
  const hw = deck.width * 0.5;
  const hl = deck.length * 0.5;
  const thickness = 0.14;

  const pSW = localToWorldXZ(deck.x, deck.z, deck.yaw, -hw, -hl);
  const pSE = localToWorldXZ(deck.x, deck.z, deck.yaw, hw, -hl);
  const pNW = localToWorldXZ(deck.x, deck.z, deck.yaw, -hw, hl);
  const pNE = localToWorldXZ(deck.x, deck.z, deck.yaw, hw, hl);

  if (deck.walls.left) {
    walls.push({
      x1: pSW.x,
      z1: pSW.z,
      x2: pNW.x,
      z2: pNW.z,
      y1Bottom: deck.yStart - 0.15,
      y1Top: deck.yStart + h,
      y2Bottom: deck.yEnd - 0.15,
      y2Top: deck.yEnd + h,
      thickness,
      restitution: rest,
    });
  }
  if (deck.walls.right) {
    walls.push({
      x1: pSE.x,
      z1: pSE.z,
      x2: pNE.x,
      z2: pNE.z,
      y1Bottom: deck.yStart - 0.15,
      y1Top: deck.yStart + h,
      y2Bottom: deck.yEnd - 0.15,
      y2Top: deck.yEnd + h,
      thickness,
      restitution: rest,
    });
  }
  if (deck.walls.start) {
    walls.push({
      x1: pSW.x,
      z1: pSW.z,
      x2: pSE.x,
      z2: pSE.z,
      y1Bottom: deck.yStart - 0.15,
      y1Top: deck.yStart + h,
      y2Bottom: deck.yStart - 0.15,
      y2Top: deck.yStart + h,
      thickness,
      restitution: rest,
    });
  }
  if (deck.walls.end) {
    walls.push({
      x1: pNW.x,
      z1: pNW.z,
      x2: pNE.x,
      z2: pNE.z,
      y1Bottom: deck.yEnd - 0.15,
      y1Top: deck.yEnd + h,
      y2Bottom: deck.yEnd - 0.15,
      y2Top: deck.yEnd + h,
      thickness,
      restitution: rest,
    });
  }
  return walls;
}

export function getEffectiveHoleWalls(hole: GolfHoleDefinition): GolfEffectiveWall[] {
  const result: GolfEffectiveWall[] = [];
  for (const deck of hole.decks) {
    result.push(...buildDeckBoundaryWalls(deck));
  }
  for (const w of hole.walls) {
    result.push({
      x1: w.x1,
      z1: w.z1,
      x2: w.x2,
      z2: w.z2,
      y1Bottom: w.yBottom,
      y1Top: w.yTop,
      y2Bottom: w.yBottom,
      y2Top: w.yTop,
      thickness: w.thickness ?? 0.16,
      restitution: w.restitution ?? 0.8,
    });
  }
  for (const tunnel of hole.tunnels) {
    const hw = tunnel.width * 0.5;
    const hl = tunnel.length * 0.5;
    const pSW = localToWorldXZ(tunnel.x, tunnel.z, tunnel.yaw, -hw, -hl);
    const pNW = localToWorldXZ(tunnel.x, tunnel.z, tunnel.yaw, -hw, hl);
    const pSE = localToWorldXZ(tunnel.x, tunnel.z, tunnel.yaw, hw, -hl);
    const pNE = localToWorldXZ(tunnel.x, tunnel.z, tunnel.yaw, hw, hl);
    result.push({
      x1: pSW.x,
      z1: pSW.z,
      x2: pNW.x,
      z2: pNW.z,
      y1Bottom: tunnel.y,
      y1Top: tunnel.y + tunnel.height,
      y2Bottom: tunnel.y,
      y2Top: tunnel.y + tunnel.height,
      thickness: 0.16,
      restitution: 0.75,
    });
    result.push({
      x1: pSE.x,
      z1: pSE.z,
      x2: pNE.x,
      z2: pNE.z,
      y1Bottom: tunnel.y,
      y1Top: tunnel.y + tunnel.height,
      y2Bottom: tunnel.y,
      y2Top: tunnel.y + tunnel.height,
      thickness: 0.16,
      restitution: 0.75,
    });
  }
  return result;
}

export function sampleHoleSurfaceAt(
  hole: GolfHoleDefinition,
  x: number,
  y: number,
  z: number,
  simTimeSec: number,
): SurfaceSample {
  let best: SurfaceSample = {
    found: false,
    surfaceY: -999,
    normalX: 0,
    normalY: 1,
    normalZ: 0,
    surfaceType: 'green',
    conveyorVx: 0,
    conveyorVz: 0,
    boostSpeed: 0,
    platformVx: 0,
    platformVy: 0,
    platformVz: 0,
    isMovingPlatform: false,
  };
  let bestDiff = Infinity;

  for (const deck of hole.decks) {
    const local = worldToLocalXZ(deck.x, deck.z, deck.yaw, x, z);
    const hw = deck.width * 0.5 + 0.04;
    const hl = deck.length * 0.5 + 0.04;
    if (Math.abs(local.lx) > hw || Math.abs(local.lz) > hl) {
      continue;
    }

    const t = Math.max(0, Math.min(1, (local.lz + deck.length * 0.5) / Math.max(0.01, deck.length)));
    const surfY = deck.yStart + (deck.yEnd - deck.yStart) * t;
    const thickness = deck.thickness ?? 0.38;

    // Soporta múltiples niveles (puentes sobre carriles inferiores): elegir el suelo cuya cara superior esté debajo o cerca de la pelota
    if (y < surfY - thickness * 0.85) {
      continue;
    }
    const diff = Math.abs(y - GOLF_BALL_RADIUS - surfY);
    const isCloser = !best.found || (y - GOLF_BALL_RADIUS >= surfY - 0.32 && diff < bestDiff);
    if (!isCloser) {
      continue;
    }

    bestDiff = diff;
    const slope = (deck.yEnd - deck.yStart) / Math.max(0.01, deck.length);
    // Normal local: (0, 1, -slope), normalizada y rotada por deck.yaw
    const invLen = 1 / Math.hypot(1, slope);
    const nLocalY = invLen;
    const nLocalZ = -slope * invLen;
    const nx = nLocalZ * Math.sin(deck.yaw);
    const nz = nLocalZ * Math.cos(deck.yaw);

    let conveyorVx = 0;
    let conveyorVz = 0;
    if (deck.surfaceType === 'conveyor') {
      const dir = getGolfForwardVec(deck.conveyorDirYaw ?? deck.yaw);
      const spd = deck.conveyorSpeed ?? 2.6;
      conveyorVx = dir.x * spd;
      conveyorVz = dir.z * spd;
    }

    best = {
      found: true,
      surfaceY: surfY,
      normalX: nx,
      normalY: nLocalY,
      normalZ: nz,
      surfaceType: deck.surfaceType,
      conveyorVx,
      conveyorVz,
      boostSpeed: deck.surfaceType === 'boost' ? (deck.boostSpeed ?? 12.5) : 0,
      platformVx: 0,
      platformVy: 0,
      platformVz: 0,
      isMovingPlatform: false,
    };
  }

  for (const obs of hole.dynamicObstacles) {
    if (obs.kind !== 'moving_platform') {
      continue;
    }
    const pose = evaluateMovingPlatformPose(obs, simTimeSec);
    const local = worldToLocalXZ(pose.x, pose.z, obs.yaw, x, z);
    if (Math.abs(local.lx) > obs.width * 0.5 + 0.04 || Math.abs(local.lz) > obs.length * 0.5 + 0.04) {
      continue;
    }
    const surfY = pose.y;
    if (y < surfY - 0.34) {
      continue;
    }
    const diff = Math.abs(y - GOLF_BALL_RADIUS - surfY);
    if (!best.found || (y - GOLF_BALL_RADIUS >= surfY - 0.3 && diff < bestDiff)) {
      bestDiff = diff;
      best = {
        found: true,
        surfaceY: surfY,
        normalX: 0,
        normalY: 1,
        normalZ: 0,
        surfaceType: 'bridge',
        conveyorVx: 0,
        conveyorVz: 0,
        boostSpeed: 0,
        platformVx: pose.vx,
        platformVy: pose.vy,
        platformVz: pose.vz,
        isMovingPlatform: true,
      };
    }
  }

  return best;
}

function resolveSegmentCollision2D(
  ball: GolfBallPhysicsState,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  radiusPlusHalfThick: number,
  restitution: number,
  obsVx = 0,
  obsVz = 0,
): boolean {
  const abx = x2 - x1;
  const abz = z2 - z1;
  const abLenSq = abx * abx + abz * abz;
  if (abLenSq < 1e-8) {
    return false;
  }
  const apx = ball.x - x1;
  const apz = ball.z - z1;
  const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq));
  const closestX = x1 + abx * t;
  const closestZ = z1 + abz * t;
  const dx = ball.x - closestX;
  const dz = ball.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radiusPlusHalfThick * radiusPlusHalfThick) {
    return false;
  }

  const dist = Math.sqrt(distSq);
  let nx = 0;
  let nz = 0;
  if (dist > 1e-5) {
    nx = dx / dist;
    nz = dz / dist;
  } else {
    const invLen = 1 / Math.sqrt(abLenSq);
    nx = -abz * invLen;
    nz = abx * invLen;
  }

  const penetration = radiusPlusHalfThick - dist;
  ball.x += nx * penetration;
  ball.z += nz * penetration;

  const relVx = ball.vx - obsVx;
  const relVz = ball.vz - obsVz;
  const vn = relVx * nx + relVz * nz;
  if (vn < 0) {
    ball.vx = obsVx + (relVx - (1 + restitution) * vn * nx);
    ball.vz = obsVz + (relVz - (1 + restitution) * vn * nz);
    return Math.abs(vn) > 0.35;
  }
  return false;
}

function resolveOrientedBoxCollision(
  ball: GolfBallPhysicsState,
  cx: number,
  cy: number,
  cz: number,
  yaw: number,
  width: number,
  height: number,
  depth: number,
  restitution: number,
  obsVx = 0,
  obsVz = 0,
): boolean {
  if (ball.y + GOLF_BALL_RADIUS < cy || ball.y - GOLF_BALL_RADIUS > cy + height) {
    return false;
  }
  const local = worldToLocalXZ(cx, cz, yaw, ball.x, ball.z);
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const clampedX = Math.max(-hw, Math.min(hw, local.lx));
  const clampedZ = Math.max(-hd, Math.min(hd, local.lz));
  const dlx = local.lx - clampedX;
  const dlz = local.lz - clampedZ;
  const distSq = dlx * dlx + dlz * dlz;

  if (distSq >= GOLF_BALL_RADIUS * GOLF_BALL_RADIUS) {
    return false;
  }

  let nlx = 0;
  let nlz = 0;
  let push = 0;
  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    nlx = dlx / dist;
    nlz = dlz / dist;
    push = GOLF_BALL_RADIUS - dist;
  } else {
    // Centro de la bola dentro de la caja: expulsar por eje más cercano
    const penX = hw - Math.abs(local.lx);
    const penZ = hd - Math.abs(local.lz);
    if (penX < penZ) {
      nlx = local.lx >= 0 ? 1 : -1;
      push = penX + GOLF_BALL_RADIUS;
    } else {
      nlz = local.lz >= 0 ? 1 : -1;
      push = penZ + GOLF_BALL_RADIUS;
    }
  }

  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const nwx = nlx * c + nlz * s;
  const nwz = -nlx * s + nlz * c;

  ball.x += nwx * push;
  ball.z += nwz * push;

  const relVx = ball.vx - obsVx;
  const relVz = ball.vz - obsVz;
  const vn = relVx * nwx + relVz * nwz;
  if (vn < 0) {
    ball.vx = obsVx + (relVx - (1 + restitution) * vn * nwx);
    ball.vz = obsVz + (relVz - (1 + restitution) * vn * nwz);
    return Math.abs(vn) > 0.35;
  }
  return false;
}

function isInsideHazard(ball: GolfBallPhysicsState, hazard: GolfHazardZone): boolean {
  const local = worldToLocalXZ(hazard.x, hazard.z, hazard.yaw ?? 0, ball.x, ball.z);
  return (
    Math.abs(local.lx) <= hazard.width * 0.5 &&
    Math.abs(local.lz) <= hazard.length * 0.5 &&
    ball.y - GOLF_BALL_RADIUS <= hazard.y + 0.05
  );
}

function recordImpact(ball: GolfBallPhysicsState, type: GolfBallSnapshot['lastImpactType']): void {
  ball.lastImpactType = type;
  ball.impactSeq += 1;
}

export interface StepBallResult {
  settled: boolean;
  holedNow: boolean;
  hazardReset: boolean;
}

export function stepGolfBallPhysics(params: {
  hole: GolfHoleDefinition;
  effectiveWalls: readonly GolfEffectiveWall[];
  ball: GolfBallPhysicsState;
  dt: number;
  simTimeSec: number;
  isActiveShotBall: boolean;
  includeDynamicObstacles?: boolean;
}): StepBallResult {
  const { hole, effectiveWalls, ball, dt, simTimeSec, isActiveShotBall } = params;
  const includeDynamic = params.includeDynamicObstacles ?? true;

  if (ball.holed) {
    return { settled: true, holedNow: false, hazardReset: false };
  }

  if (ball.hazardResetTimerSec > 0) {
    ball.hazardResetTimerSec = Math.max(0, ball.hazardResetTimerSec - dt);
    if (ball.hazardResetTimerSec === 0) {
      ball.outOfBoundsFlash = false;
    }
  }

  if (ball.cannonCooldownSec > 0) {
    ball.cannonCooldownSec = Math.max(0, ball.cannonCooldownSec - dt);
  }
  if (ball.bounceCooldownSec > 0) {
    ball.bounceCooldownSec = Math.max(0, ball.bounceCooldownSec - dt);
  }
  if ((ball.lipOutCooldownSec ?? 0) > 0) {
    ball.lipOutCooldownSec = Math.max(0, (ball.lipOutCooldownSec ?? 0) - dt);
  }

  // Si está dentro de un cañón esperando disparo automático
  if (ball.inCannon && ball.cannonId) {
    const cannon = hole.specials.find(
      (s): s is Extract<GolfSpecialElement, { kind: 'cannon' }> =>
        s.kind === 'cannon' && s.id === ball.cannonId,
    );
    if (cannon) {
      ball.x = cannon.x;
      ball.y = cannon.y + 0.34;
      ball.z = cannon.z;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.cannonTimerSec -= dt;
      if (ball.cannonTimerSec <= 0) {
        ball.inCannon = false;
        ball.cannonId = null;
        ball.cannonCooldownSec = 0.65;
        const fwd = getGolfForwardVec(cannon.aimYaw);
        const horiz = Math.cos(cannon.launchPitch) * cannon.launchSpeed;
        const vy = Math.sin(cannon.launchPitch) * cannon.launchSpeed;
        ball.x = cannon.x + fwd.x * (cannon.captureRadius + 0.25);
        ball.z = cannon.z + fwd.z * (cannon.captureRadius + 0.25);
        ball.y = cannon.y + 0.45;
        ball.vx = fwd.x * horiz;
        ball.vy = vy;
        ball.vz = fwd.z * horiz;
        ball.restTimerSec = 0;
        recordImpact(ball, 'cannon');
      }
    } else {
      ball.inCannon = false;
      ball.cannonId = null;
    }
    return { settled: false, holedNow: false, hazardReset: false };
  }

  if (!isActiveShotBall) {
    return { settled: true, holedNow: false, hazardReset: false };
  }

  const substeps = 6;
  const subDt = dt / substeps;
  let tSec = simTimeSec;

  for (let step = 0; step < substeps; step += 1) {
    tSec += subDt;

    // 1. Muestrear superficie bajo la pelota
    const surf = sampleHoleSurfaceAt(hole, ball.x, ball.y, ball.z, tSec);
    const groundDist = surf.found ? ball.y - GOLF_BALL_RADIUS - surf.surfaceY : 99;
    const grounded = surf.found && groundDist <= 0.032 && ball.vy <= 0.6;

    // 2. Fuerza de viento (ventiladores)
    for (const sp of hole.specials) {
      if (sp.kind !== 'fan') {
        continue;
      }
      const local = worldToLocalXZ(sp.x, sp.z, sp.yaw, ball.x, ball.z);
      if (
        Math.abs(local.lx) <= sp.width * 0.5 &&
        Math.abs(local.lz) <= sp.length * 0.5 &&
        ball.y >= sp.y &&
        ball.y <= sp.y + sp.height
      ) {
        const fwd = getGolfForwardVec(sp.yaw);
        ball.vx += fwd.x * sp.windAccel * subDt;
        ball.vz += fwd.z * sp.windAccel * subDt;
      }
    }

    // 3. Integrar gravedad / pendiente / fricción según tipo de superficie
    if (grounded) {
      // Llevar con plataforma móvil
      ball.x += surf.platformVx * subDt;
      ball.y += surf.platformVy * subDt;
      ball.z += surf.platformVz * subDt;

      // Mantener sobre la superficie
      ball.y = surf.surfaceY + GOLF_BALL_RADIUS;
      if (ball.vy < surf.platformVy) {
        ball.vy = surf.platformVy;
      }

      // Gravedad proyectada sobre pendiente
      const gx = GOLF_GRAVITY * surf.normalX * surf.normalY;
      const gz = GOLF_GRAVITY * surf.normalZ * surf.normalY;
      ball.vx += gx * subDt;
      ball.vz += gz * subDt;

      // Cinta transportadora
      if (surf.surfaceType === 'conveyor') {
        ball.vx += (surf.conveyorVx - ball.vx) * Math.min(1, subDt * 3.8);
        ball.vz += (surf.conveyorVz - ball.vz) * Math.min(1, subDt * 3.8);
      }

      // Turbo boost en carril
      if (surf.surfaceType === 'boost') {
        const spd = Math.hypot(ball.vx, ball.vz);
        if (spd > 0.2 && spd < surf.boostSpeed) {
          const scale = Math.min(surf.boostSpeed, spd + 14 * subDt) / spd;
          ball.vx *= scale;
          ball.vz *= scale;
        }
      }

      // Fricción de rodadura según superficie
      let dampingRate = 1.08;
      if (surf.surfaceType === 'ice') {
        dampingRate = 0.22;
      } else if (surf.surfaceType === 'rough') {
        dampingRate = 3.2;
      } else if (surf.surfaceType === 'sand') {
        dampingRate = 5.4;
      } else if (surf.surfaceType === 'wood' || surf.surfaceType === 'bridge') {
        dampingRate = 1.25;
      }

      const relVx = ball.vx - surf.platformVx;
      const relVz = ball.vz - surf.platformVz;
      const factor = Math.exp(-dampingRate * subDt);
      ball.vx = surf.platformVx + relVx * factor;
      ball.vz = surf.platformVz + relVz * factor;

      // Ligera resistencia constante en pasto para frenar limpiamente sin eternizarse
      const linearDrag =
        surf.surfaceType === 'ice'
          ? 0.08
          : surf.surfaceType === 'sand'
            ? 1.45
            : surf.surfaceType === 'rough'
              ? 0.85
              : 0.34;
      const relSpeed = Math.hypot(ball.vx - surf.platformVx, ball.vz - surf.platformVz);
      if (relSpeed > 0.001) {
        const drop = Math.min(relSpeed, linearDrag * subDt);
        const s = (relSpeed - drop) / relSpeed;
        ball.vx = surf.platformVx + (ball.vx - surf.platformVx) * s;
        ball.vz = surf.platformVz + (ball.vz - surf.platformVz) * s;
      }
    } else {
      ball.vy -= GOLF_GRAVITY * subDt;
      // Arrastre aerodinámico suave
      const airFactor = Math.exp(-0.14 * subDt);
      ball.vx *= airFactor;
      ball.vz *= airFactor;
    }

    // 4. Avanzar posición
    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;
    ball.z += ball.vz * subDt;

    // 5. Verificar aterrizaje y subida suave por rampas contra superficies
    const postSurf = sampleHoleSurfaceAt(hole, ball.x, ball.y, ball.z, tSec);
    if (postSurf.found) {
      const targetY = postSurf.surfaceY + GOLF_BALL_RADIUS;
      if (ball.y < targetY && ball.y >= postSurf.surfaceY - 0.34) {
        const impactVy = -(ball.vy - postSurf.platformVy);
        ball.y = targetY;
        if (impactVy > 1.35) {
          const bounceRest = postSurf.surfaceType === 'wood' ? 0.5 : 0.4;
          ball.vy = postSurf.platformVy + impactVy * bounceRest;
          recordImpact(ball, 'bounce');
        } else {
          // Seguir la inclinación de la rampa hacia arriba o permanecer apoyado
          const vDotN = ball.vx * postSurf.normalX + ball.vz * postSurf.normalZ;
          const rampUpVy = postSurf.normalY > 0.2 ? -vDotN / postSurf.normalY : 0;
          ball.vy = Math.max(postSurf.platformVy, rampUpVy);
        }
      }
    }

    // Techos de túneles (si la bola vuela muy alto contra un túnel)
    for (const tunnel of hole.tunnels) {
      const local = worldToLocalXZ(tunnel.x, tunnel.z, tunnel.yaw, ball.x, ball.z);
      if (Math.abs(local.lx) <= tunnel.width * 0.5 && Math.abs(local.lz) <= tunnel.length * 0.5) {
        const roofBottom = tunnel.y + tunnel.height;
        if (ball.y + GOLF_BALL_RADIUS > roofBottom && ball.y < roofBottom + 0.3 && ball.vy > 0) {
          ball.y = roofBottom - GOLF_BALL_RADIUS;
          ball.vy = -ball.vy * 0.5;
          recordImpact(ball, 'wall');
        }
      }
    }

    // 6. Colisión contra paredes estáticas y bordes de pista
    for (const w of effectiveWalls) {
      const abx = w.x2 - w.x1;
      const abz = w.z2 - w.z1;
      const abLenSq = abx * abx + abz * abz;
      const tProj =
        abLenSq > 1e-6
          ? Math.max(0, Math.min(1, ((ball.x - w.x1) * abx + (ball.z - w.z1) * abz) / abLenSq))
          : 0;
      const wBottom = w.y1Bottom + (w.y2Bottom - w.y1Bottom) * tProj;
      const wTop = w.y1Top + (w.y2Top - w.y1Top) * tProj;
      if (ball.y + GOLF_BALL_RADIUS < wBottom || ball.y - GOLF_BALL_RADIUS > wTop) {
        continue;
      }
      if (
        resolveSegmentCollision2D(
          ball,
          w.x1,
          w.z1,
          w.x2,
          w.z2,
          GOLF_BALL_RADIUS + w.thickness * 0.5,
          w.restitution,
        )
      ) {
        recordImpact(ball, 'wall');
      }
    }

    // 7. Colisión contra bumpers y pilares cilíndricos
    for (const bumper of hole.bumpers) {
      if (ball.y + GOLF_BALL_RADIUS < bumper.y || ball.y - GOLF_BALL_RADIUS > bumper.y + bumper.height) {
        continue;
      }
      const dx = ball.x - bumper.x;
      const dz = ball.z - bumper.z;
      const minR = GOLF_BALL_RADIUS + bumper.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minR * minR) {
        const dist = Math.max(1e-5, Math.sqrt(distSq));
        const nx = dx / dist;
        const nz = dz / dist;
        ball.x = bumper.x + nx * minR;
        ball.z = bumper.z + nz * minR;
        const vn = ball.vx * nx + ball.vz * nz;
        if (vn < 0) {
          const rest = bumper.restitution ?? 1.05;
          ball.vx -= (1 + rest) * vn * nx;
          ball.vz -= (1 + rest) * vn * nz;
        }
        if (bumper.boostSpeed && bumper.boostSpeed > 0) {
          const spd = Math.hypot(ball.vx, ball.vz);
          if (spd < bumper.boostSpeed) {
            ball.vx = nx * bumper.boostSpeed;
            ball.vz = nz * bumper.boostSpeed;
          }
          recordImpact(ball, 'bumper');
        } else {
          recordImpact(ball, 'wall');
        }
      }
    }

    // 8. Obstáculos dinámicos (molino, spinner, barrera, péndulo, pistón)
    if (includeDynamic) {
      for (const obs of hole.dynamicObstacles) {
        if (obs.kind === 'windmill') {
          // Torre base
          if (
            resolveOrientedBoxCollision(
              ball,
              obs.x,
              obs.y,
              obs.z,
              obs.yaw,
              obs.towerWidth,
              obs.towerHeight,
              obs.towerWidth,
              0.76,
            )
          ) {
            recordImpact(ball, 'wall');
          }
          // 4 aspas giratorias
          const fwd = getGolfForwardVec(obs.yaw);
          const pivotX = obs.x + fwd.x * (obs.towerWidth * 0.52);
          const pivotY = obs.y + obs.pivotHeight;
          const pivotZ = obs.z + fwd.z * (obs.towerWidth * 0.52);
          // Eje perpendicular a fwd en XZ (plano de rotación de aspas)
          const rightX = Math.cos(obs.yaw);
          const rightZ = -Math.sin(obs.yaw);
          const baseAngle = obs.phaseOffset + tSec * obs.speedRad;

          for (let b = 0; b < 4; b += 1) {
            const ang = baseAngle + (b * Math.PI) / 2;
            const cosA = Math.cos(ang);
            const sinA = Math.sin(ang);
            // Comprobar a lo largo del aspa desde 0.25 hasta bladeLength
            const samples = 5;
            for (let si = 1; si <= samples; si += 1) {
              const r = (obs.bladeLength * si) / samples;
              const bx = pivotX + rightX * cosA * r;
              const by = pivotY + sinA * r;
              const bz = pivotZ + rightZ * cosA * r;
              const dx = ball.x - bx;
              const dy = ball.y - by;
              const dz = ball.z - bz;
              const hitR = GOLF_BALL_RADIUS + obs.bladeWidth * 0.45;
              const dSq = dx * dx + dy * dy + dz * dz;
              if (dSq < hitR * hitR) {
                const d = Math.max(1e-4, Math.sqrt(dSq));
                const nx = dx / d;
                const ny = dy / d;
                const nz = dz / d;
                ball.x = bx + nx * hitR;
                ball.y = by + ny * hitR;
                ball.z = bz + nz * hitR;

                const tangSpd = obs.speedRad * r;
                const bvx = rightX * (-sinA) * tangSpd;
                const bvy = cosA * tangSpd;
                const bvz = rightZ * (-sinA) * tangSpd;

                const rvx = ball.vx - bvx;
                const rvy = ball.vy - bvy;
                const rvz = ball.vz - bvz;
                const vn = rvx * nx + rvy * ny + rvz * nz;
                if (vn < 0) {
                  ball.vx = bvx + (rvx - 1.82 * vn * nx);
                  ball.vy = bvy + (rvy - 1.82 * vn * ny);
                  ball.vz = bvz + (rvz - 1.82 * vn * nz);
                  recordImpact(ball, 'bumper');
                }
                break;
              }
            }
          }
        } else if (obs.kind === 'spinner') {
          if (ball.y + GOLF_BALL_RADIUS >= obs.y && ball.y - GOLF_BALL_RADIUS <= obs.y + obs.height) {
            const baseAngle = obs.phaseOffset + tSec * obs.speedRad;
            for (let a = 0; a < obs.arms; a += 1) {
              const ang = baseAngle + (a * Math.PI * 2) / obs.arms;
              const dirX = Math.cos(ang);
              const dirZ = Math.sin(ang);
              const x2 = obs.x + dirX * obs.armLength;
              const z2 = obs.z + dirZ * obs.armLength;
              const abx = x2 - obs.x;
              const abz = z2 - obs.z;
              const lenSq = abx * abx + abz * abz;
              const tProj = Math.max(
                0,
                Math.min(1, ((ball.x - obs.x) * abx + (ball.z - obs.z) * abz) / Math.max(1e-6, lenSq)),
              );
              const cx = obs.x + abx * tProj;
              const cz = obs.z + abz * tProj;
              const rFromCenter = Math.hypot(cx - obs.x, cz - obs.z);
              const bvx = -dirZ * obs.speedRad * rFromCenter;
              const bvz = dirX * obs.speedRad * rFromCenter;
              if (
                resolveSegmentCollision2D(
                  ball,
                  obs.x,
                  obs.z,
                  x2,
                  z2,
                  GOLF_BALL_RADIUS + obs.armWidth * 0.5,
                  0.88,
                  bvx,
                  bvz,
                )
              ) {
                recordImpact(ball, 'bumper');
              }
            }
          }
        } else if (obs.kind === 'barrier') {
          const pose = evaluateBarrierPose(obs, tSec);
          if (
            resolveOrientedBoxCollision(
              ball,
              pose.x,
              pose.y,
              pose.z,
              obs.yaw,
              obs.width,
              obs.height,
              obs.depth,
              0.84,
              pose.vx,
              pose.vz,
            )
          ) {
            recordImpact(ball, 'wall');
          }
        } else if (obs.kind === 'pusher') {
          const pose = evaluatePusherPose(obs, tSec);
          if (
            resolveOrientedBoxCollision(
              ball,
              pose.x,
              pose.y,
              pose.z,
              obs.dirYaw,
              obs.width,
              obs.height,
              obs.depth,
              0.86,
              pose.vx,
              pose.vz,
            )
          ) {
            recordImpact(ball, 'bumper');
          }
        } else if (obs.kind === 'pendulum') {
          const pose = evaluatePendulumPose(obs, tSec);
          const dx = ball.x - pose.headX;
          const dy = ball.y - pose.headY;
          const dz = ball.z - pose.headZ;
          const hitR = GOLF_BALL_RADIUS + obs.headRadius;
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq < hitR * hitR) {
            const d = Math.max(1e-4, Math.sqrt(dSq));
            const nx = dx / d;
            const ny = dy / d;
            const nz = dz / d;
            ball.x = pose.headX + nx * hitR;
            ball.y = pose.headY + ny * hitR;
            ball.z = pose.headZ + nz * hitR;
            const rvx = ball.vx - pose.headVx;
            const rvy = ball.vy - pose.headVy;
            const rvz = ball.vz - pose.headVz;
            const vn = rvx * nx + rvy * ny + rvz * nz;
            if (vn < 0) {
              ball.vx = pose.headVx + (rvx - 1.9 * vn * nx);
              ball.vy = pose.headVy + (rvy - 1.9 * vn * ny);
              ball.vz = pose.headVz + (rvz - 1.9 * vn * nz);
              recordImpact(ball, 'bumper');
            }
          }
        }
      }
    }

    // 9. Elementos especiales: bounce_pad y cannon
    for (const sp of hole.specials) {
      if (sp.kind === 'bounce_pad' && ball.bounceCooldownSec <= 0) {
        const dx = ball.x - sp.x;
        const dz = ball.z - sp.z;
        if (
          dx * dx + dz * dz <= (sp.radius + GOLF_BALL_RADIUS * 0.5) ** 2 &&
          Math.abs(ball.y - GOLF_BALL_RADIUS - sp.y) <= 0.28
        ) {
          ball.vy = Math.max(ball.vy, sp.launchVy);
          if (sp.boostHoriz > 0) {
            const horizSpd = Math.hypot(ball.vx, ball.vz);
            if (horizSpd > 0.1) {
              ball.vx += (ball.vx / horizSpd) * sp.boostHoriz;
              ball.vz += (ball.vz / horizSpd) * sp.boostHoriz;
            }
          }
          ball.bounceCooldownSec = 0.3;
          recordImpact(ball, 'bounce');
        }
      } else if (sp.kind === 'cannon' && ball.cannonCooldownSec <= 0) {
        const dx = ball.x - sp.x;
        const dy = ball.y - (sp.y + 0.22);
        const dz = ball.z - sp.z;
        if (dx * dx + dy * dy + dz * dz <= sp.captureRadius * sp.captureRadius) {
          ball.inCannon = true;
          ball.cannonId = sp.id;
          ball.cannonTimerSec = 0.38;
          ball.x = sp.x;
          ball.y = sp.y + 0.34;
          ball.z = sp.z;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          return { settled: false, holedNow: false, hazardReset: false };
        }
      }
    }

    // 10. Hoyo (Cup capture realista con control de velocidad vs lip-out)
    const cupDx = ball.x - hole.cup.x;
    const cupDz = ball.z - hole.cup.z;
    const cupDist = Math.hypot(cupDx, cupDz);
    if (
      cupDist <= hole.cup.radius &&
      ball.y <= hole.cup.y + GOLF_BALL_RADIUS + 0.18 &&
      ball.y >= hole.cup.y - 0.35 &&
      (ball.lipOutCooldownSec ?? 0) <= 0
    ) {
      const horizSpeed = Math.hypot(ball.vx, ball.vz);
      if (cupDist <= hole.cup.radius * 0.86 && horizSpeed <= GOLF_MAX_CUP_CAPTURE_SPEED) {
        ball.holed = true;
        ball.x = hole.cup.x;
        ball.y = hole.cup.y - 0.08;
        ball.z = hole.cup.z;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        recordImpact(ball, 'cup');
        return { settled: true, holedNow: true, hazardReset: false };
      } else if (horizSpeed > GOLF_MAX_CUP_CAPTURE_SPEED && cupDist < hole.cup.radius * 0.72) {
        // Demasiado rápido: lip-out realista que desvía suavemente y hace un saltito sin re-capturar en la misma pasada
        const nx = cupDist > 1e-4 ? -cupDz / cupDist : 0.7;
        const nz = cupDist > 1e-4 ? cupDx / cupDist : 0.7;
        ball.vx = ball.vx * 0.84 + nx * 1.9;
        ball.vz = ball.vz * 0.84 + nz * 1.9;
        ball.vy = Math.max(ball.vy, 1.75);
        ball.lipOutCooldownSec = 0.28;
        recordImpact(ball, 'wall');
      }
    }

    // 11. Zonas de peligro (agua / lava / caída fuera de límites)
    const outBounds =
      ball.y < hole.bounds.killY ||
      ball.x < hole.bounds.minX ||
      ball.x > hole.bounds.maxX ||
      ball.z < hole.bounds.minZ ||
      ball.z > hole.bounds.maxZ;
    const touchedHazard = hole.hazards.some((h) => isInsideHazard(ball, h));

    if (outBounds || touchedHazard) {
      const safeSurf = sampleHoleSurfaceAt(
        hole,
        ball.lastSafeX,
        ball.lastSafeY + 0.15,
        ball.lastSafeZ,
        tSec,
      );
      if (safeSurf.found) {
        ball.x = ball.lastSafeX;
        ball.y = safeSurf.surfaceY + GOLF_BALL_RADIUS;
        ball.z = ball.lastSafeZ;
      } else {
        ball.x = hole.tee.x;
        ball.y = hole.tee.y + GOLF_BALL_RADIUS;
        ball.z = hole.tee.z;
        ball.lastSafeX = ball.x;
        ball.lastSafeY = ball.y;
        ball.lastSafeZ = ball.z;
      }
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.restTimerSec = 0;
      ball.outOfBoundsFlash = true;
      ball.hazardResetTimerSec = 1.25;
      recordImpact(ball, 'water');
      return { settled: true, holedNow: false, hazardReset: true };
    }
  }

  // Verificar si la bola descansó limpiamente
  const finalSurf = sampleHoleSurfaceAt(hole, ball.x, ball.y, ball.z, tSec);
  const groundedNow =
    finalSurf.found && Math.abs(ball.y - GOLF_BALL_RADIUS - finalSurf.surfaceY) <= 0.05;
  const relSpeedSq =
    (ball.vx - finalSurf.platformVx) ** 2 + (ball.vz - finalSurf.platformVz) ** 2;
  const onConveyor = groundedNow && finalSurf.surfaceType === 'conveyor';
  const slopeTooSteep =
    groundedNow && Math.hypot(finalSurf.normalX, finalSurf.normalZ) > 0.14;

  if (groundedNow && !onConveyor && !slopeTooSteep && relSpeedSq <= GOLF_REST_SPEED_SQ) {
    ball.restTimerSec += dt;
    if (ball.restTimerSec >= 0.22) {
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return { settled: true, holedNow: false, hazardReset: false };
    }
  } else {
    ball.restTimerSec = 0;
  }

  return { settled: false, holedNow: false, hazardReset: false };
}

export function estimateShotTrajectory(params: {
  hole: GolfHoleDefinition;
  effectiveWalls: readonly GolfEffectiveWall[];
  startX: number;
  startY: number;
  startZ: number;
  aimYaw: number;
  power: number;
  maxDurationSec?: number;
}): GolfVec3[] {
  const {
    hole,
    effectiveWalls,
    startX,
    startY,
    startZ,
    aimYaw,
    power,
    maxDurationSec = 1.15,
  } = params;

  const fwd = getGolfForwardVec(aimYaw);
  const speed = shotPowerToSpeed(power);
  const simBall: GolfBallPhysicsState = {
    playerId: 'preview',
    x: startX,
    y: startY,
    z: startZ,
    vx: fwd.x * speed,
    vy: 0,
    vz: fwd.z * speed,
    lastSafeX: startX,
    lastSafeY: startY,
    lastSafeZ: startZ,
    holed: false,
    inCannon: false,
    cannonId: null,
    cannonTimerSec: 0,
    cannonCooldownSec: 0,
    bounceCooldownSec: 0,
    lipOutCooldownSec: 0,
    hazardResetTimerSec: 0,
    restTimerSec: 0,
    outOfBoundsFlash: false,
    lastImpactType: 'none',
    impactSeq: 0,
  };

  const points: GolfVec3[] = [{ x: simBall.x, y: simBall.y, z: simBall.z }];
  const dt = 1 / 30;
  const maxSteps = Math.round(maxDurationSec / dt);

  for (let i = 0; i < maxSteps; i += 1) {
    const res = stepGolfBallPhysics({
      hole,
      effectiveWalls,
      ball: simBall,
      dt,
      simTimeSec: 0,
      isActiveShotBall: true,
      includeDynamicObstacles: false,
    });
    if (i % 2 === 0 || res.settled || res.holedNow) {
      points.push({ x: simBall.x, y: simBall.y, z: simBall.z });
    }
    if (res.settled || res.holedNow || res.hazardReset || simBall.inCannon) {
      break;
    }
  }
  return points;
}
