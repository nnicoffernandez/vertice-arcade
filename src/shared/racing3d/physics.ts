import {
  findClosestTrackSample3D,
  sample3DInterpolatedAtProgress,
  type Racing3DTrackDefinition,
  type TrackSample3D,
} from './tracks.ts';
import type {
  Racing3DCaliperColorId,
  Racing3DCarSnapshot,
  Racing3DColorId,
  Racing3DDecalId,
  Racing3DEventNotice,
  Racing3DInputPayload,
  Racing3DPaintFinishId,
  Racing3DRimColorId,
  Racing3DRimStyleId,
  Racing3DSpoilerId,
  Racing3DVehicleId,
  Racing3DWindowTintId,
} from './types.ts';
import { getRacing3DVehicleById } from './vehicles.ts';

export const GRAVITY_MPS2 = 28.0;
export const MAX_ABSOLUTE_SPEED_KMH = 250;
export const MAX_ABSOLUTE_SPEED_MPS = MAX_ABSOLUTE_SPEED_KMH / 3.6;

export function clampHorizontalVelocity(car: CarPhysicsEntity): void {
  const horizSpeed = Math.hypot(car.vx, car.vz);
  if (horizSpeed > MAX_ABSOLUTE_SPEED_MPS && horizSpeed > 1e-6) {
    const scale = MAX_ABSOLUTE_SPEED_MPS / horizSpeed;
    car.vx *= scale;
    car.vz *= scale;
  }
}

export function syncCarSpeedStats(car: CarPhysicsEntity): void {
  clampHorizontalVelocity(car);
  car.speed = Math.hypot(car.vx, car.vz);
  car.forwardSpeed = car.vx * Math.sin(car.yaw) + car.vz * Math.cos(car.yaw);
  const kmh = Math.min(MAX_ABSOLUTE_SPEED_KMH, Math.round(car.speed * 3.6));
  if (kmh > car.topSpeedKmh) {
    car.topSpeedKmh = kmh;
  }
}

export interface CarPhysicsEntity {
  playerId: string;
  nickname: string;
  connected: boolean;
  vehicleId: Racing3DVehicleId;
  colorId: Racing3DColorId;
  colorHex: string;
  finishId: Racing3DPaintFinishId;
  rimStyleId: Racing3DRimStyleId;
  rimColorId: Racing3DRimColorId;
  caliperColorId: Racing3DCaliperColorId;
  spoilerId: Racing3DSpoilerId;
  decalId: Racing3DDecalId;
  windowTintId: Racing3DWindowTintId;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  bodyPitchOffset: number;
  bodyRollOffset: number;
  steerAngle: number;
  wheelSpin: number;
  suspOffset: number;
  suspVel: number;
  speed: number;
  forwardSpeed: number;
  grounded: boolean;
  braking: boolean;
  reversing: boolean;
  drifting: boolean;
  driftDir: -1 | 0 | 1;
  driftSlipAngle: number;
  driftChargeMs: number;
  driftTier: 0 | 1 | 2 | 3;
  lastSteerDir: -1 | 1;
  turboActive: boolean;
  turboEnergy: number;
  boostMs: number;
  boostRamp: number;
  boostPeakMult: number;
  bumpMs: number;
  recoverCooldownMs: number;
  offRoad: boolean;
  wrongWay: boolean;
  lap: number;
  lapStartedAtMs: number;
  bestLapMs: number | null;
  nextCheckpointIndex: number;
  checkpointsPassedInLap: number;
  nearestProgress: number;
  raceProgress: number;
  rank: number;
  finished: boolean;
  finishTimeMs: number | null;
  finishOrder: number;
  driftBoosts: number;
  topSpeedKmh: number;
  distanceMeters: number;
  input: Racing3DInputPayload;
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createGridCarEntity(params: {
  playerId: string;
  nickname: string;
  connected: boolean;
  vehicleId: Racing3DVehicleId;
  colorId: Racing3DColorId;
  colorHex: string;
  finishId?: Racing3DPaintFinishId;
  rimStyleId?: Racing3DRimStyleId;
  rimColorId: Racing3DRimColorId;
  caliperColorId?: Racing3DCaliperColorId;
  spoilerId?: Racing3DSpoilerId;
  decalId: Racing3DDecalId;
  windowTintId?: Racing3DWindowTintId;
  slotIndex: number;
  track: Racing3DTrackDefinition;
}): CarPhysicsEntity {
  const row = Math.floor(params.slotIndex / 2);
  const col = params.slotIndex % 2;
  const spawnProgress = (0.988 - row * 0.0085 + 1) % 1;
  const lateralOffset = col === 0 ? -4.8 : 4.8;
  const s = sample3DInterpolatedAtProgress(params.track.samples, spawnProgress);

  const x = s.x + s.rx * lateralOffset;
  const y = s.y + s.ry * lateralOffset;
  const z = s.z + s.rz * lateralOffset;
  const yaw = Math.atan2(s.tx, s.tz);

  return {
    playerId: params.playerId,
    nickname: params.nickname,
    connected: params.connected,
    vehicleId: params.vehicleId,
    colorId: params.colorId,
    colorHex: params.colorHex,
    finishId: params.finishId ?? 'metalizado',
    rimStyleId: params.rimStyleId ?? 'cinco-radios',
    rimColorId: params.rimColorId,
    caliperColorId: params.caliperColorId ?? 'rojo',
    spoilerId: params.spoilerId ?? 'serie',
    decalId: params.decalId,
    windowTintId: params.windowTintId ?? 'oscuro',
    x,
    y,
    z,
    prevX: x,
    prevY: y,
    prevZ: z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: -s.slopeRad,
    roll: -s.bankRad,
    bodyPitchOffset: 0,
    bodyRollOffset: 0,
    steerAngle: 0,
    wheelSpin: 0,
    suspOffset: 0,
    suspVel: 0,
    speed: 0,
    forwardSpeed: 0,
    grounded: true,
    braking: false,
    reversing: false,
    drifting: false,
    driftDir: 0,
    driftSlipAngle: 0,
    driftChargeMs: 0,
    driftTier: 0,
    lastSteerDir: 1,
    turboActive: false,
    turboEnergy: 100,
    boostMs: 0,
    boostRamp: 0,
    boostPeakMult: 1,
    bumpMs: 0,
    recoverCooldownMs: 0,
    offRoad: false,
    wrongWay: false,
    lap: 1,
    lapStartedAtMs: 0,
    bestLapMs: null,
    nextCheckpointIndex: 1,
    checkpointsPassedInLap: 0,
    nearestProgress: spawnProgress,
    raceProgress: 1000 - params.slotIndex,
    rank: params.slotIndex + 1,
    finished: false,
    finishTimeMs: null,
    finishOrder: 0,
    driftBoosts: 0,
    topSpeedKmh: 0,
    distanceMeters: 0,
    input: {
      steer: 0,
      throttle: false,
      brake: false,
      drift: false,
      turbo: false,
      recover: false,
      seq: 0,
    },
  };
}

export function recoverCarToTrack(car: CarPhysicsEntity, track: Racing3DTrackDefinition): void {
  const s = sample3DInterpolatedAtProgress(track.samples, car.nearestProgress);
  car.x = s.x;
  car.y = s.y + 0.35;
  car.z = s.z;
  car.prevX = car.x;
  car.prevY = car.y;
  car.prevZ = car.z;
  car.vx = s.tx * 8;
  car.vy = 0;
  car.vz = s.tz * 8;
  car.yaw = Math.atan2(s.tx, s.tz);
  car.pitch = -s.slopeRad;
  car.roll = -s.bankRad;
  car.drifting = false;
  car.driftDir = 0;
  car.driftSlipAngle = 0;
  car.driftChargeMs = 0;
  car.driftTier = 0;
  car.turboActive = false;
  car.boostMs = 0;
  car.boostRamp = 0;
  car.boostPeakMult = 1;
  car.grounded = true;
  car.suspOffset = -0.08;
  car.suspVel = 0;
  car.recoverCooldownMs = 1500;
}

export function stepSingleCarPhysics(
  car: CarPhysicsEntity,
  track: Racing3DTrackDefinition,
  dt: number,
  raceElapsedMs: number,
  onNotice?: (notice: Omit<Racing3DEventNotice, 'id' | 'createdAt'>) => void,
): void {
  const dtMs = dt * 1000;
  car.prevX = car.x;
  car.prevY = car.y;
  car.prevZ = car.z;

  const def = getRacing3DVehicleById(car.vehicleId);
  const phys = def.physics;

  if (car.boostMs > 0) car.boostMs = Math.max(0, car.boostMs - dtMs);
  if (car.bumpMs > 0) car.bumpMs = Math.max(0, car.bumpMs - dtMs);
  if (car.recoverCooldownMs > 0) car.recoverCooldownMs = Math.max(0, car.recoverCooldownMs - dtMs);

  const activeInput: Racing3DInputPayload =
    car.connected && !car.finished
      ? car.input
      : { steer: 0, throttle: false, brake: false, drift: false, turbo: false, recover: false, seq: 0 };

  const steerInput = clamp(activeInput.steer, -1, 1);
  if (Math.abs(steerInput) > 0.12) {
    car.lastSteerDir = steerInput < 0 ? -1 : 1;
  }

  // Recuperación manual solicitada desde celular
  if (activeInput.recover && car.recoverCooldownMs <= 0) {
    recoverCarToTrack(car, track);
    onNotice?.({
      type: 'recover',
      text: `${car.nickname} regresó a pista`,
      colorHex: car.colorHex,
    });
    return;
  }

  const closestBefore = findClosestTrackSample3D(
    track,
    car.x,
    car.y,
    car.z,
    car.nearestProgress,
  );
  const sampleBefore = closestBefore.sample;
  car.nearestProgress = sampleBefore.progress;
  car.offRoad = closestBefore.distFromCenter > sampleBefore.halfWidth;

  // Vectores horizontales de orientación del auto: frente +Z rotado por yaw
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  // Derecha (T x Up = (-cos, 0, sin))
  const rx = -Math.cos(car.yaw);
  const rz = Math.sin(car.yaw);

  let forwardSpeed = car.vx * fx + car.vz * fz;
  let lateralSpeed = car.vx * rx + car.vz * rz;

  // Sentido contrario respecto al circuito
  const trackDot = fx * sampleBefore.tx + fz * sampleBefore.tz;
  car.wrongWay = forwardSpeed > 8 && trackDot < -0.35;

  // Gestión de Turbo manual (Nitro recargable)
  const wantsTurbo = activeInput.turbo && car.turboEnergy > 4 && (activeInput.throttle || forwardSpeed > 10);
  if (wantsTurbo) {
    car.turboActive = true;
    car.turboEnergy = Math.max(0, car.turboEnergy - phys.turboDrainRate * dt);
  } else {
    car.turboActive = false;
    const driftBonusRecharge = car.drifting ? 6.0 : 0;
    car.turboEnergy = Math.min(
      100,
      car.turboEnergy + (phys.turboRechargeRate + driftBonusRecharge) * dt,
    );
  }

  // Derrape y Mini-Turbo
  const canDrift =
    car.grounded && activeInput.drift && forwardSpeed > 18 && !car.finished;

  if (canDrift) {
    if (!car.drifting) {
      const initDir: -1 | 1 =
        Math.abs(steerInput) > 0.15 ? (steerInput < 0 ? -1 : 1) : car.lastSteerDir;
      car.drifting = true;
      car.driftDir = initDir;
      car.driftChargeMs = 0;
      car.driftTier = 0;
    }
  } else if (car.drifting) {
    if (car.driftTier > 0) {
      const baseBoostMs = car.driftTier === 3 ? 1650 : car.driftTier === 2 ? 1150 : 650;
      car.boostMs = Math.max(car.boostMs, baseBoostMs);
      car.turboEnergy = Math.min(100, car.turboEnergy + car.driftTier * 14);
      car.driftBoosts += 1;
      if (car.driftTier >= 2) {
        onNotice?.({
          type: 'boost',
          text: `${car.nickname} liberó Mini-Turbo N${car.driftTier}`,
          colorHex: car.colorHex,
        });
      }
    }
    car.drifting = false;
    car.driftDir = 0;
    car.driftChargeMs = 0;
    car.driftTier = 0;
  }

  // Curva de dirección sensible a velocidad
  const absFwd = Math.abs(forwardSpeed);
  const lowSpeedFactor = clamp(absFwd / 10, 0, 1);
  const highSpeedStability = 1 - clamp((absFwd - 24) / 48, 0, 0.48);
  const reverseInvert = forwardSpeed < -1.5 ? -1 : 1;

  if (car.grounded) {
    if (car.drifting && car.driftDir !== 0) {
      // En derrape: permite abrir el arco con contragiro o cerrarlo con giro interior
      const blend = car.driftDir * 0.32 + steerInput * 0.38;
      car.yaw = normalizeAngle(
        car.yaw -
          blend * phys.turnRate * phys.driftTurnBonus * lowSpeedFactor * highSpeedStability * dt,
      );
      const targetSlip = car.driftDir * 0.3 + steerInput * 0.14;
      car.driftSlipAngle = lerp(car.driftSlipAngle, targetSlip, clamp(8 * dt, 0, 1));

      const chargeMult =
        (steerInput * car.driftDir > 0.2 ? 1.35 : 0.92) * phys.driftChargeRate;
      car.driftChargeMs += dtMs * chargeMult;
      car.driftTier =
        car.driftChargeMs >= 1900
          ? 3
          : car.driftChargeMs >= 1100
            ? 2
            : car.driftChargeMs >= 480
              ? 1
              : 0;
    } else {
      car.driftSlipAngle = lerp(car.driftSlipAngle, 0, clamp(10 * dt, 0, 1));
      if (Math.abs(steerInput) > 0.02 && lowSpeedFactor > 0.02) {
        car.yaw = normalizeAngle(
          car.yaw -
            steerInput * phys.turnRate * lowSpeedFactor * highSpeedStability * reverseInvert * dt,
        );
      }
    }
  } else {
    // En el aire: leve ajuste de rumbo sin brusquedad
    car.yaw = normalizeAngle(car.yaw - steerInput * 0.55 * dt);
    car.driftSlipAngle = lerp(car.driftSlipAngle, 0, clamp(4 * dt, 0, 1));
  }

  // Ángulo visual de ruedas delanteras
  const targetWheelSteer = -steerInput * 0.42;
  car.steerAngle = lerp(car.steerAngle, targetWheelSteer, clamp(14 * dt, 0, 1));

  // Modificador de superficie y velocidad máxima
  let surfaceGrip = 1.0;
  let surfaceCap = 1.0;
  if (sampleBefore.surface === 'sand') {
    surfaceGrip = 0.72;
    surfaceCap = 0.84;
  } else if (sampleBefore.surface === 'dirt') {
    surfaceGrip = 0.82;
    surfaceCap = 0.91;
  } else if (sampleBefore.surface === 'snow_asphalt') {
    surfaceGrip = 0.86;
    surfaceCap = 0.95;
  } else if (sampleBefore.surface === 'volcanic') {
    surfaceGrip = 0.94;
    surfaceCap = 0.98;
  }

  const boostActive = car.boostMs > 0 || car.turboActive;
  if (car.offRoad && car.grounded) {
    surfaceCap *= boostActive ? 0.92 : 0.76;
    surfaceGrip *= 0.78;
  }

  let targetTurboMult = 1.0;
  if (car.turboActive && car.boostMs > 0) {
    targetTurboMult = Math.max(phys.turboPower, 1.2) * 1.025;
  } else if (car.turboActive) {
    targetTurboMult = phys.turboPower;
  } else if (car.boostMs > 0) {
    targetTurboMult = 1.18;
  }

  // Aceleración progresiva de nitro y turbos de pista (curva S natural sin tirones bruscos)
  if (boostActive) {
    car.boostRamp = clamp(car.boostRamp + dt / 0.65, 0, 1);
    car.boostPeakMult = lerp(
      Math.max(1, car.boostPeakMult),
      targetTurboMult,
      clamp(dt * 8.5, 0, 1),
    );
  } else {
    car.boostRamp = clamp(car.boostRamp - dt / 0.45, 0, 1);
    if (car.boostRamp <= 0.001) {
      car.boostPeakMult = 1.0;
    }
  }

  const easedBoost = car.boostRamp * car.boostRamp * (3 - 2 * car.boostRamp);
  const turboMult = 1 + (car.boostPeakMult - 1) * easedBoost;
  const effectiveMaxSpeed = Math.min(
    MAX_ABSOLUTE_SPEED_MPS,
    phys.maxSpeed * surfaceCap * turboMult,
  );

  // Aceleración, frenado, reversa e inclinación longitudinal (transferencia de peso)
  let targetAccelPitch = 0;
  car.braking = false;
  car.reversing = false;

  if (car.grounded) {
    // Fuerza de pendiente (subidas frenan levemente, bajadas ayudan)
    const slopeGravity = -Math.sin(sampleBefore.slopeRad) * 9.5;
    forwardSpeed += slopeGravity * dt;

    if (boostActive) {
      const speedNorm = clamp(forwardSpeed / Math.max(1, effectiveMaxSpeed), 0, 1);
      const baseDriveAccel = activeInput.throttle
        ? phys.accel * (1.16 - speedNorm * 0.42)
        : phys.accel * 0.92;
      const peakBoostAccel = phys.accel * (car.turboActive ? 1.52 : 1.35);
      const boostAccel = lerp(baseDriveAccel, peakBoostAccel, easedBoost);
      forwardSpeed += boostAccel * dt;
      targetAccelPitch = lerp(-0.022, -0.04, easedBoost);
    } else if (activeInput.throttle) {
      // Curva de par: empuja fuerte desde abajo y progresa suavemente hacia la punta
      const speedNorm = clamp(forwardSpeed / Math.max(1, effectiveMaxSpeed), 0, 1);
      const torqueCurve = 1.16 - speedNorm * 0.42;
      forwardSpeed += phys.accel * torqueCurve * dt;
      targetAccelPitch = -0.028 * torqueCurve;
    } else if (activeInput.brake) {
      if (forwardSpeed > 2.2) {
        car.braking = true;
        forwardSpeed = Math.max(0, forwardSpeed - phys.brakeForce * dt);
        targetAccelPitch = 0.045;
      } else {
        car.reversing = true;
        forwardSpeed = Math.max(-phys.reverseMax, forwardSpeed - phys.accel * 0.75 * dt);
        targetAccelPitch = 0.015;
      }
    } else {
      // Desaceleración natural aerodinámica + rodadura
      const drag = (8.5 + forwardSpeed * 0.14) * dt;
      if (Math.abs(forwardSpeed) <= drag) {
        forwardSpeed = 0;
      } else {
        forwardSpeed -= Math.sign(forwardSpeed) * drag;
      }
    }

    if (forwardSpeed > effectiveMaxSpeed) {
      const overDrag = boostActive ? 34 : 18;
      forwardSpeed = Math.max(effectiveMaxSpeed, forwardSpeed - overDrag * dt);
    }

    // Agarre lateral (derrape vs conducción normal)
    const lateralGrip = car.drifting
      ? phys.grip * phys.driftSlip * 2.1 * surfaceGrip
      : phys.grip * 3.1 * surfaceGrip;
    lateralSpeed *= Math.max(0, 1 - Math.min(0.95, lateralGrip * dt));
  }

  // Reconstruir velocidad mundo XZ con la nueva orientación y límite físico absoluto (250 km/h)
  const nfx = Math.sin(car.yaw);
  const nfz = Math.cos(car.yaw);
  const nrx = -Math.cos(car.yaw);
  const nrz = Math.sin(car.yaw);

  car.vx = nfx * forwardSpeed + nrx * lateralSpeed;
  car.vz = nfz * forwardSpeed + nrz * lateralSpeed;
  clampHorizontalVelocity(car);

  // Movimiento horizontal
  car.x += car.vx * dt;
  car.z += car.vz * dt;

  // Proyección 3D sobre la pista tras el paso
  const after = findClosestTrackSample3D(track, car.x, car.y, car.z, car.nearestProgress);
  const sAfter = after.sample;
  car.nearestProgress = sAfter.progress;
  car.offRoad = after.distFromCenter > sAfter.halfWidth;

  // Altura del suelo bajo el auto según distancia lateral y peralte
  const groundY = sAfter.y + sAfter.ry * after.lateralOffset;

  // Verificar rampas y zonas de turbo sobre la pista
  if (car.grounded) {
    for (const pad of track.boostPads) {
      if (pointNearOrientedPad(car.x, car.z, pad.x, pad.z, pad.yaw, pad.width * 0.65, pad.length * 0.65)) {
        if (Math.abs(car.y - pad.y) < 3.0) {
          car.boostMs = Math.max(car.boostMs, 1150);
          car.turboEnergy = Math.min(100, car.turboEnergy + 18 * dt * 10);
        }
      }
    }

    for (const ramp of track.ramps) {
      if (
        forwardSpeed > 20 &&
        pointNearOrientedPad(car.x, car.z, ramp.x, ramp.z, ramp.yaw, ramp.width * 0.6, ramp.length * 0.55)
      ) {
        if (Math.abs(car.y - ramp.y) < 3.0) {
          car.vy = Math.max(car.vy, ramp.launchVy * clamp(forwardSpeed / 46, 0.72, 1.2));
          car.y += 0.25;
          car.grounded = false;
          car.boostMs = Math.max(car.boostMs, 750);
          car.turboEnergy = Math.min(100, car.turboEnergy + 15);
        }
      }
    }
  }

  // Física vertical 3D + suspensión
  if (car.grounded) {
    const stepDeltaY = groundY - car.y;
    if (stepDeltaY < -1.35 && forwardSpeed > 32) {
      // Despegue natural en cambio de rasante brusco
      car.grounded = false;
      car.vy = clamp(car.vy, -4, 6);
    } else {
      car.y = groundY;
      car.vy = (groundY - car.prevY) / Math.max(0.001, dt);
    }
  } else {
    car.vy -= GRAVITY_MPS2 * dt;
    car.y += car.vy * dt;
    if (car.y <= groundY) {
      const impactVy = -car.vy;
      car.y = groundY;
      car.vy = 0;
      car.grounded = true;
      // Compresión de suspensión proporcional al impacto del aterrizaje
      car.suspVel -= clamp(impactVy * 0.16, 0.4, 2.4);
      if (impactVy > 6 && !car.finished) {
        car.boostMs = Math.max(car.boostMs, 450);
      }
    }
  }

  // Resorte amortiguador de suspensión (mantiene la carrocería viva sobre baches y saltos)
  const springK = 85 * phys.suspensionStiffness;
  const damperC = 14 * phys.suspensionDamping;
  const springAcc = -springK * car.suspOffset - damperC * car.suspVel;
  car.suspVel += springAcc * dt;
  car.suspOffset = clamp(car.suspOffset + car.suspVel * dt, -0.22, 0.18);

  // Límites laterales (barreras y guardrails continuos con deslizamiento limpio sin tirones)
  const sFinal = clampCarToTrackCorridor(car, track, dt, after);

  // Inclinación final de carrocería (terreno + transferencia de peso + rolido en curva)
  const targetGroundPitch = car.grounded
    ? -sFinal.slopeRad
    : clamp(-car.vy * 0.025, -0.32, 0.32);
  const targetGroundRoll = car.grounded ? -sFinal.bankRad : 0;

  const lateralG = clamp((steerInput * forwardSpeed) / 65, -1, 1);
  const targetRollOffset = -lateralG * 0.068 - (car.drifting ? car.driftDir * 0.04 : 0);

  car.bodyPitchOffset = lerp(car.bodyPitchOffset, targetAccelPitch, clamp(9 * dt, 0, 1));
  car.bodyRollOffset = lerp(car.bodyRollOffset, targetRollOffset, clamp(9 * dt, 0, 1));

  car.pitch = lerp(car.pitch, targetGroundPitch + car.bodyPitchOffset, clamp(12 * dt, 0, 1));
  car.roll = lerp(car.roll, targetGroundRoll + car.bodyRollOffset, clamp(12 * dt, 0, 1));

  // Cinemática final y telemetría
  syncCarSpeedStats(car);
  const stepDist = Math.hypot(car.x - car.prevX, car.z - car.prevZ);
  car.distanceMeters += stepDist;
  car.wheelSpin = (car.wheelSpin + (car.forwardSpeed * dt) / Math.max(0.25, def.dimensions.wheelRadius)) % (Math.PI * 2);

  // Si cayera por debajo del mapa (seguridad) -> recuperar automáticamente
  if (car.y < -30) {
    recoverCarToTrack(car, track);
  }
  void raceElapsedMs;
}

export function clampCarToTrackCorridor(
  car: CarPhysicsEntity,
  track: Racing3DTrackDefinition,
  dt: number,
  precomputed?: ReturnType<typeof findClosestTrackSample3D>,
): TrackSample3D {
  const phys = getRacing3DVehicleById(car.vehicleId).physics;
  const closest =
    precomputed ?? findClosestTrackSample3D(track, car.x, car.y, car.z, car.nearestProgress);
  const s = closest.sample;
  const wallInset = Math.max(0.82, phys.hitboxRadius * 0.52);
  const maxCorridor = s.halfWidth + s.shoulderWidth - wallInset;

  if (closest.distFromCenter > maxCorridor) {
    const signSide = closest.lateralOffset >= 0 ? 1 : -1;
    // Normal exterior unitaria hacia la barrera en el plano XZ
    const rawNx = s.rx * signSide;
    const rawNz = s.rz * signSide;
    const normLen = Math.hypot(rawNx, rawNz) || 1;
    const wallNx = rawNx / normLen;
    const wallNz = rawNz / normLen;

    const penetration = closest.distFromCenter - maxCorridor;
    car.x -= wallNx * penetration;
    car.z -= wallNz * penetration;

    const clampedLat = signSide * maxCorridor;
    const clampedGroundY = s.y + s.ry * clampedLat;
    if (car.grounded) {
      car.y = clampedGroundY;
    } else if (car.y < clampedGroundY) {
      car.y = clampedGroundY;
      car.vy = Math.max(0, car.vy);
    }

    const vn = car.vx * wallNx + car.vz * wallNz;
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const noseIntoWall = fx * wallNx + fz * wallNz;

    if (vn > 0) {
      const vtX = car.vx - vn * wallNx;
      const vtZ = car.vz - vn * wallNz;
      const vtMag = Math.hypot(vtX, vtZ);
      const hadBump = car.bumpMs > 0;
      const reboundVn = vn > 18 && !hadBump ? -vn * 0.06 : 0;
      const impactLoss = !hadBump && vn > 15 ? clamp((vn - 15) * 0.006, 0, 0.14) : 0;
      const scrapeDrop = Math.min(12, vn * 0.45) * dt;
      const newVtMag = Math.max(0, vtMag * (1 - impactLoss) - scrapeDrop);
      const vtScale = vtMag > 1e-5 ? newVtMag / vtMag : 0;

      car.vx = vtX * vtScale + reboundVn * wallNx;
      car.vz = vtZ * vtScale + reboundVn * wallNz;

      if (vn > 14) {
        car.bumpMs = Math.max(car.bumpMs, 180);
      }
    }

    // Alinear suavemente la trompa hacia la tangente de la pista cuando apoya contra la barrera para deslizar sin atascos
    if (vn > 0 || noseIntoWall > 0.05) {
      const tangentYaw = Math.atan2(s.tx, s.tz);
      const yawDiff = normalizeAngle(tangentYaw - car.yaw);
      const fwd = car.vx * fx + car.vz * fz;
      if (Math.abs(yawDiff) < Math.PI * 0.72 && (fwd > 3 || car.input.throttle)) {
        const pressure = Math.max(vn, noseIntoWall * Math.max(6, car.speed * 0.3));
        const alignRate = clamp((3.6 + Math.min(7, pressure * 0.2)) * dt, 0, 0.14);
        car.yaw = normalizeAngle(car.yaw + yawDiff * alignRate);
        if (car.drifting) {
          car.driftSlipAngle = lerp(car.driftSlipAngle, 0, clamp(6 * dt, 0, 0.35));
        }
      }
    }

    car.nearestProgress = s.progress;
    car.offRoad = maxCorridor > s.halfWidth;
  }

  clampHorizontalVelocity(car);
  return s;
}

export function resolveCarToCarCollisions3D(
  cars: CarPhysicsEntity[],
  onNotice?: (notice: Omit<Racing3DEventNotice, 'id' | 'createdAt'>) => void,
): void {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      if (Math.abs(a.y - b.y) > 2.4) continue;

      const physA = getRacing3DVehicleById(a.vehicleId).physics;
      const physB = getRacing3DVehicleById(b.vehicleId).physics;
      const minDist = physA.hitboxRadius + physB.hitboxRadius;

      let dx = b.x - a.x;
      let dz = b.z - a.z;
      let dist = Math.hypot(dx, dz);

      if (dist >= minDist) continue;
      if (dist < 0.001) {
        dx = 1;
        dz = 0;
        dist = 1;
      }

      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = minDist - dist;

      const totalMass = physA.mass + physB.mass;
      const ratioA = physB.mass / totalMass;
      const ratioB = physA.mass / totalMass;

      a.x -= nx * overlap * ratioA;
      a.z -= nz * overlap * ratioA;
      b.x += nx * overlap * ratioB;
      b.z += nz * overlap * ratioB;

      const rvx = b.vx - a.vx;
      const rvz = b.vz - a.vz;
      const relNormal = rvx * nx + rvz * nz;

      if (relNormal < 0) {
        const restitution = 0.55;
        const impulse = (-(1 + restitution) * relNormal) / (1 / physA.mass + 1 / physB.mass);

        const pushFactorA = physB.pushPower / Math.max(0.7, physA.pushPower);
        const pushFactorB = physA.pushPower / Math.max(0.7, physB.pushPower);

        a.vx -= (nx * impulse * pushFactorA) / physA.mass;
        a.vz -= (nz * impulse * pushFactorA) / physA.mass;
        b.vx += (nx * impulse * pushFactorB) / physB.mass;
        b.vz += (nz * impulse * pushFactorB) / physB.mass;
        clampHorizontalVelocity(a);
        clampHorizontalVelocity(b);

        if (Math.abs(relNormal) > 16) {
          a.bumpMs = Math.max(a.bumpMs, 180);
          b.bumpMs = Math.max(b.bumpMs, 180);
          if (Math.abs(relNormal) > 24) {
            onNotice?.({
              type: 'collision',
              text: `¡Choque lateral entre ${a.nickname} y ${b.nickname}!`,
              colorHex: '#F97316',
            });
          }
        }
      }
    }
  }
}

export function updateCheckpointsAndLaps3D(
  cars: CarPhysicsEntity[],
  track: Racing3DTrackDefinition,
  totalLaps: number,
  raceElapsedMs: number,
  finishOrderRef: { value: number },
  onNotice?: (notice: Omit<Racing3DEventNotice, 'id' | 'createdAt'>) => void,
): void {
  const cpCount = track.checkpoints.length;

  for (const car of cars) {
    if (car.finished) continue;

    const cp = track.checkpoints[car.nextCheckpointIndex];
    const gateHalfWidth = cp.halfWidth + 7.5;
    const heightClearance = Math.abs(car.y - cp.y) < 7.0;

    const crossed =
      heightClearance &&
      segmentCrossesGate3D(
        car.prevX,
        car.prevZ,
        car.x,
        car.z,
        cp.x,
        cp.z,
        cp.rx,
        cp.rz,
        cp.tx,
        cp.tz,
        gateHalfWidth,
      );

    const nearForwardGate =
      heightClearance &&
      Math.hypot(car.x - cp.x, car.z - cp.z) <= gateHalfWidth &&
      (car.x - cp.x) * cp.tx + (car.z - cp.z) * cp.tz >= -1.8 &&
      car.vx * cp.tx + car.vz * cp.tz > 2.5;

    if (crossed || nearForwardGate) {
      if (car.nextCheckpointIndex === 0) {
        const lapDuration = Math.round(raceElapsedMs - car.lapStartedAtMs);
        if (car.bestLapMs === null || (lapDuration > 4000 && lapDuration < car.bestLapMs)) {
          car.bestLapMs = lapDuration;
        }
        car.lapStartedAtMs = raceElapsedMs;

        if (car.lap >= totalLaps) {
          car.finished = true;
          car.finishTimeMs = Math.round(raceElapsedMs);
          finishOrderRef.value += 1;
          car.finishOrder = finishOrderRef.value;
          car.drifting = false;
          car.turboActive = false;
          car.driftTier = 0;
          onNotice?.({
            type: 'finish',
            text: `${car.nickname} cruzó la meta en #${car.finishOrder}`,
            colorHex: car.colorHex,
          });
        } else {
          car.lap += 1;
          car.checkpointsPassedInLap = 0;
          car.nextCheckpointIndex = 1;
          onNotice?.({
            type: 'lap',
            text:
              car.lap === totalLaps
                ? `${car.nickname} entra en la ¡ÚLTIMA VUELTA!`
                : `${car.nickname} inicia vuelta ${car.lap}/${totalLaps}`,
            colorHex: car.colorHex,
          });
        }
      } else {
        car.checkpointsPassedInLap += 1;
        car.nextCheckpointIndex = (car.nextCheckpointIndex + 1) % cpCount;
      }
    }
  }

  recomputeRanks3D(cars, track);
}

export function recomputeRanks3D(
  cars: CarPhysicsEntity[],
  track: Racing3DTrackDefinition,
): void {
  const cpCount = track.checkpoints.length;

  for (const car of cars) {
    if (car.finished) {
      car.raceProgress = 1_000_000 - car.finishOrder * 1000;
      continue;
    }

    const prevIdx = (car.nextCheckpointIndex - 1 + cpCount) % cpCount;
    const nextIdx = car.nextCheckpointIndex;
    const startProg = track.checkpoints[prevIdx].progress;
    const endProg = nextIdx === 0 ? 1 : track.checkpoints[nextIdx].progress;
    const span = Math.max(0.01, endProg - startProg);

    const p = car.nearestProgress;
    let frac = 0;
    if (car.checkpointsPassedInLap === 0 && p > 0.85) {
      frac = Math.max(0, (p - 0.94) * 0.25);
    } else {
      let rel = p - startProg;
      if (nextIdx === 0 && p < 0.15) rel += 1;
      frac = clamp(rel / span, 0, 0.99);
    }

    car.raceProgress = car.lap * 1000 + car.checkpointsPassedInLap * 100 + frac * 95;
  }

  const sorted = [...cars].sort((a, b) => b.raceProgress - a.raceProgress);
  sorted.forEach((car, idx) => {
    car.rank = idx + 1;
  });
}

function segmentCrossesGate3D(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  tx: number,
  tz: number,
  halfWidth: number,
): boolean {
  const d1 = (x1 - cx) * tx + (z1 - cz) * tz;
  const d2 = (x2 - cx) * tx + (z2 - cz) * tz;
  if (!(d1 <= 0 && d2 >= 0)) {
    return false;
  }
  const denom = d2 - d1;
  const t = denom > 0.0001 ? -d1 / denom : 0;
  const ix = x1 + (x2 - x1) * t;
  const iz = z1 + (z2 - z1) * t;
  const lateral = Math.abs((ix - cx) * rx + (iz - cz) * rz);
  return lateral <= halfWidth;
}

function pointNearOrientedPad(
  px: number,
  pz: number,
  cx: number,
  cz: number,
  yaw: number,
  halfWidth: number,
  halfLen: number,
): boolean {
  const dx = px - cx;
  const dz = pz - cz;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = -Math.cos(yaw);
  const rz = Math.sin(yaw);
  const localLat = Math.abs(dx * rx + dz * rz);
  const localFwd = Math.abs(dx * fx + dz * fz);
  return localLat <= halfWidth && localFwd <= halfLen;
}

export function toCarSnapshot(car: CarPhysicsEntity, raceElapsedMs: number): Racing3DCarSnapshot {
  return {
    playerId: car.playerId,
    nickname: car.nickname,
    connected: car.connected,
    vehicleId: car.vehicleId,
    colorId: car.colorId,
    colorHex: car.colorHex,
    finishId: car.finishId,
    rimStyleId: car.rimStyleId,
    rimColorId: car.rimColorId,
    caliperColorId: car.caliperColorId,
    spoilerId: car.spoilerId,
    decalId: car.decalId,
    windowTintId: car.windowTintId,
    x: Number(car.x.toFixed(3)),
    y: Number(car.y.toFixed(3)),
    z: Number(car.z.toFixed(3)),
    vx: Number(car.vx.toFixed(2)),
    vy: Number(car.vy.toFixed(2)),
    vz: Number(car.vz.toFixed(2)),
    yaw: Number(car.yaw.toFixed(4)),
    pitch: Number(car.pitch.toFixed(4)),
    roll: Number(car.roll.toFixed(4)),
    steerAngle: Number(car.steerAngle.toFixed(3)),
    wheelSpin: Number(car.wheelSpin.toFixed(3)),
    suspOffset: Number(car.suspOffset.toFixed(3)),
    speed: Number(car.speed.toFixed(2)),
    speedKmh: Math.round(car.speed * 3.6),
    forwardSpeed: Number(car.forwardSpeed.toFixed(2)),
    grounded: car.grounded,
    braking: car.braking,
    reversing: car.reversing,
    drifting: car.drifting,
    driftDir: car.driftDir,
    driftSlipAngle: Number(car.driftSlipAngle.toFixed(3)),
    driftTier: car.driftTier,
    turboActive: car.turboActive,
    turboEnergy: Math.round(car.turboEnergy),
    boostMs: Math.round(car.boostMs),
    boostRamp: Number((car.boostRamp * car.boostRamp * (3 - 2 * car.boostRamp)).toFixed(3)),
    bumpMs: Math.round(car.bumpMs),
    offRoad: car.offRoad,
    wrongWay: car.wrongWay,
    lap: car.lap,
    bestLapMs: car.bestLapMs,
    currentLapMs: Math.max(0, Math.round(raceElapsedMs - car.lapStartedAtMs)),
    rank: car.rank,
    finished: car.finished,
    finishTimeMs: car.finishTimeMs,
    trackProgress: Number(car.nearestProgress.toFixed(4)),
    driftBoosts: car.driftBoosts,
    topSpeedKmh: car.topSpeedKmh,
    distanceMeters: Math.round(car.distanceMeters),
  };
}
