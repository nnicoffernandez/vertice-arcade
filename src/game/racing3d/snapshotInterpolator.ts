import type { Racing3DCarSnapshot, Racing3DFrameState } from '../../shared/racing3d/types.ts';

export interface InterpolatedCarPose {
  snap: Racing3DCarSnapshot;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  steerAngle: number;
  wheelSpin: number;
  suspOffset: number;
  driftSlipAngle: number;
  speed: number;
}

interface BufferedFrame {
  simTimeMs: number;
  frame: Racing3DFrameState;
  carMap: Map<string, Racing3DCarSnapshot>;
}

const MAX_BUFFER_FRAMES = 14;
const DEFAULT_INTERP_DELAY_MS = 40;
const MIN_INTERP_DELAY_MS = 36;
const MAX_INTERP_DELAY_MS = 64;
const MAX_EXTRAPOLATION_SEC = 0.075;
const TELEPORT_THRESHOLD_M = 28;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + normalizeAngle(b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export type InterpolationEvalMode = 'first_clamp' | 'interpolated' | 'extrapolated';

/**
 * Interpolador con jitter buffer adaptativo, PLL simétrico sin deriva, cero congelamiento al arrancar
 * y splines cúbicos de Hermite por velocidad con extrapolación angular y cinemática continua.
 */
export class SnapshotInterpolator3D {
  private readonly buffer: BufferedFrame[] = [];
  private readonly baseInterpDelayMs: number;
  private dynamicInterpDelayMs: number;
  private matchId: string | null = null;
  private simClockOffsetMs = 0;
  private clockInitialized = false;
  private lastPushedSimMs = -1;
  private lastPushWallMs = 0;
  private jitterMsEma = 4;
  private onEvalMode?: (mode: InterpolationEvalMode) => void;

  constructor(
    interpDelayMs = DEFAULT_INTERP_DELAY_MS,
    onEvalMode?: (mode: InterpolationEvalMode) => void,
  ) {
    this.baseInterpDelayMs = interpDelayMs;
    this.dynamicInterpDelayMs = interpDelayMs;
    this.onEvalMode = onEvalMode;
  }

  reset(): void {
    this.buffer.length = 0;
    this.matchId = null;
    this.simClockOffsetMs = 0;
    this.clockInitialized = false;
    this.lastPushedSimMs = -1;
    this.lastPushWallMs = 0;
    this.jitterMsEma = 4;
    this.dynamicInterpDelayMs = this.baseInterpDelayMs;
  }

  pushFrame(frame: Racing3DFrameState, nowMs: number): void {
    if (this.matchId !== frame.matchId) {
      this.reset();
      this.matchId = frame.matchId;
    }

    if (frame.phase !== 'RACING') {
      // Reutilizar primer slot en fases no-carrera para evitar allocations de Map
      let slot = this.buffer[0];
      if (!slot) {
        slot = {
          simTimeMs: frame.raceElapsedMs,
          frame,
          carMap: new Map<string, Racing3DCarSnapshot>(),
        };
      } else {
        slot.simTimeMs = frame.raceElapsedMs;
        slot.frame = frame;
        slot.carMap.clear();
      }
      for (const c of frame.cars) slot.carMap.set(c.playerId, c);
      this.buffer.length = 0;
      this.buffer.push(slot);
      this.clockInitialized = false;
      this.lastPushedSimMs = -1;
      this.lastPushWallMs = 0;
      return;
    }

    const simTimeMs = frame.raceElapsedMs;
    if (simTimeMs <= this.lastPushedSimMs) {
      return;
    }

    // Medir jitter real entre paquetes (esperado ~33.33ms) para ajustar colchón suavemente
    if (this.lastPushWallMs > 0 && this.lastPushedSimMs >= 0) {
      const wallGap = nowMs - this.lastPushWallMs;
      const simGap = Math.max(1, simTimeMs - this.lastPushedSimMs);
      const arrivalJitter = Math.abs(wallGap - simGap);
      if (arrivalJitter < 120) {
        this.jitterMsEma = this.jitterMsEma * 0.88 + arrivalJitter * 0.12;
        this.dynamicInterpDelayMs = clamp(
          this.baseInterpDelayMs + Math.max(0, this.jitterMsEma - 4) * 0.65,
          MIN_INTERP_DELAY_MS,
          MAX_INTERP_DELAY_MS,
        );
      }
    }
    this.lastPushedSimMs = simTimeMs;
    this.lastPushWallMs = nowMs;

    if (!this.clockInitialized) {
      // Si el paquete #0 (simTime === 0) recién inicia la carrera, alinear para que al llegar el paquete #1
      // la interpolación arranque de inmediato desde 0 sin pausa inicial de 50ms.
      if (simTimeMs <= 1) {
        this.simClockOffsetMs = this.dynamicInterpDelayMs - nowMs;
      } else {
        this.simClockOffsetMs = simTimeMs - nowMs;
      }
      this.clockInitialized = true;
    } else if (this.buffer.length === 1 && this.buffer[0].simTimeMs <= 1 && simTimeMs > 1) {
      // Al recibir el primer paquete con movimiento tras t=0, asegurar que renderSimMs comience en 0 exacto
      // con 1 intervalo completo de colchón ya disponible en el buffer [0, simTimeMs].
      this.simClockOffsetMs = this.dynamicInterpDelayMs - nowMs;
    } else {
      const predictedSim = nowMs + this.simClockOffsetMs;
      const error = simTimeMs - predictedSim;
      if (Math.abs(error) > 220) {
        this.simClockOffsetMs = simTimeMs - nowMs;
      } else if (Math.abs(error) > 2) {
        // PLL simétrico: evita adelantar el reloj artificialmente hacia paquetes tempranos
        const gain = Math.abs(error) > 45 ? 0.16 : 0.06;
        this.simClockOffsetMs += error * gain;
      }
    }

    let entry: BufferedFrame;
    if (this.buffer.length >= MAX_BUFFER_FRAMES) {
      entry = this.buffer.shift()!;
      entry.simTimeMs = simTimeMs;
      entry.frame = frame;
      entry.carMap.clear();
    } else {
      entry = {
        simTimeMs,
        frame,
        carMap: new Map<string, Racing3DCarSnapshot>(),
      };
    }

    for (const car of frame.cars) {
      entry.carMap.set(car.playerId, car);
    }
    this.buffer.push(entry);
  }

  getLatestFrame(): Racing3DFrameState | null {
    return this.buffer.length > 0 ? this.buffer[this.buffer.length - 1].frame : null;
  }

  getBufferLength(): number {
    return this.buffer.length;
  }

  /**
   * Evalúa la pose suavizada de un vehículo en `nowMs` escribiendo sobre `out` (sin asignaciones de heap).
   */
  evaluateCarInto(playerId: string, nowMs: number, out: InterpolatedCarPose): boolean {
    const len = this.buffer.length;
    if (len === 0) return false;

    const latest = this.buffer[len - 1];
    const latestCar = latest.carMap.get(playerId);
    if (!latestCar) return false;

    if (latest.frame.phase !== 'RACING' || len === 1 || !this.clockInitialized) {
      this.assignExact(latestCar, out);
      return true;
    }

    const renderSimMs = nowMs + this.simClockOffsetMs - this.dynamicInterpDelayMs;

    const first = this.buffer[0];
    if (renderSimMs <= first.simTimeMs) {
      const firstCar = first.carMap.get(playerId) ?? latestCar;
      this.assignExact(firstCar, out);
      this.onEvalMode?.('first_clamp');
      return true;
    }

    if (renderSimMs <= latest.simTimeMs) {
      for (let i = len - 2; i >= 0; i -= 1) {
        const a = this.buffer[i];
        const b = this.buffer[i + 1];
        if (renderSimMs >= a.simTimeMs && renderSimMs <= b.simTimeMs) {
          const carA = a.carMap.get(playerId);
          const carB = b.carMap.get(playerId);
          if (!carA || !carB) {
            this.assignExact(carB ?? latestCar, out);
            return true;
          }
          const spanMs = Math.max(0.5, b.simTimeMs - a.simTimeMs);
          const u = (renderSimMs - a.simTimeMs) / spanMs;
          this.interpolatePair(carA, carB, u, spanMs / 1000, out);
          this.onEvalMode?.('interpolated');
          return true;
        }
      }
    }

    // Retardo transitorio de red: extrapolación cinemática continua sin pérdida artificial de velocidad
    const extraSec = Math.min(
      MAX_EXTRAPOLATION_SEC,
      Math.max(0, (renderSimMs - latest.simTimeMs) / 1000),
    );
    const prev = this.buffer[len - 2];
    const prevCar = prev.carMap.get(playerId);
    const dtPrev = Math.max(0.016, (latest.simTimeMs - prev.simTimeMs) / 1000);

    let ax = 0;
    let ay = 0;
    let az = 0;
    let yawRate = 0;
    let wheelRate = 0;
    if (prevCar && Math.hypot(latestCar.x - prevCar.x, latestCar.z - prevCar.z) <= TELEPORT_THRESHOLD_M) {
      // Acotar aceleración extrapolada para que un frenazo/re-aceleración brusca no genere sobre-impulso
      ax = clamp((latestCar.vx - prevCar.vx) / dtPrev, -26, 26);
      ay = clamp((latestCar.vy - prevCar.vy) / dtPrev, -24, 24);
      az = clamp((latestCar.vz - prevCar.vz) / dtPrev, -26, 26);
      yawRate = clamp(normalizeAngle(latestCar.yaw - prevCar.yaw) / dtPrev, -3.5, 3.5);
      wheelRate = normalizeAngle(latestCar.wheelSpin - prevCar.wheelSpin) / dtPrev;
    }

    out.snap = latestCar;
    out.x = latestCar.x + (latestCar.vx + 0.5 * ax * extraSec) * extraSec;
    out.y = latestCar.y + (latestCar.vy + 0.5 * ay * extraSec) * extraSec * 0.7;
    out.z = latestCar.z + (latestCar.vz + 0.5 * az * extraSec) * extraSec;
    out.vx = latestCar.vx + ax * extraSec;
    out.vy = latestCar.vy + ay * extraSec * 0.7;
    out.vz = latestCar.vz + az * extraSec;
    out.yaw = normalizeAngle(latestCar.yaw + yawRate * extraSec * 0.85);
    out.pitch = latestCar.pitch;
    out.roll = latestCar.roll;
    out.steerAngle = latestCar.steerAngle;
    out.wheelSpin = latestCar.wheelSpin + wheelRate * extraSec;
    out.suspOffset = latestCar.suspOffset;
    out.driftSlipAngle = latestCar.driftSlipAngle;
    out.speed = Math.hypot(out.vx, out.vz);
    this.onEvalMode?.('extrapolated');
    return true;
  }

  private assignExact(car: Racing3DCarSnapshot, out: InterpolatedCarPose): void {
    out.snap = car;
    out.x = car.x;
    out.y = car.y;
    out.z = car.z;
    out.vx = car.vx;
    out.vy = car.vy;
    out.vz = car.vz;
    out.yaw = car.yaw;
    out.pitch = car.pitch;
    out.roll = car.roll;
    out.steerAngle = car.steerAngle;
    out.wheelSpin = car.wheelSpin;
    out.suspOffset = car.suspOffset;
    out.driftSlipAngle = car.driftSlipAngle;
    out.speed = car.speed;
  }

  private interpolatePair(
    a: Racing3DCarSnapshot,
    b: Racing3DCarSnapshot,
    u: number,
    dtSec: number,
    out: InterpolatedCarPose,
  ): void {
    out.snap = u >= 0.5 ? b : a;

    if (Math.hypot(b.x - a.x, b.z - a.z) > TELEPORT_THRESHOLD_M) {
      this.assignExact(b, out);
      return;
    }

    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;

    const hx = h00 * a.x + h10 * (a.vx * dtSec) + h01 * b.x + h11 * (b.vx * dtSec);
    const hy = h00 * a.y + h10 * (a.vy * dtSec) + h01 * b.y + h11 * (b.vy * dtSec);
    const hz = h00 * a.z + h10 * (a.vz * dtSec) + h01 * b.z + h11 * (b.vz * dtSec);

    const dv = Math.hypot(b.vx - a.vx, b.vz - a.vz);
    if (dv > 22) {
      const linBlend = Math.min(0.65, (dv - 22) / 28);
      out.x = lerp(hx, lerp(a.x, b.x, u), linBlend);
      out.y = lerp(hy, lerp(a.y, b.y, u), linBlend);
      out.z = lerp(hz, lerp(a.z, b.z, u), linBlend);
    } else {
      out.x = hx;
      out.y = hy;
      out.z = hz;
    }

    out.vx = lerp(a.vx, b.vx, u);
    out.vy = lerp(a.vy, b.vy, u);
    out.vz = lerp(a.vz, b.vz, u);
    out.yaw = lerpAngle(a.yaw, b.yaw, u);
    out.pitch = lerpAngle(a.pitch, b.pitch, u);
    out.roll = lerpAngle(a.roll, b.roll, u);
    out.steerAngle = lerp(a.steerAngle, b.steerAngle, u);
    out.wheelSpin = lerpAngle(a.wheelSpin, b.wheelSpin, u);
    out.suspOffset = lerp(a.suspOffset, b.suspOffset, u);
    out.driftSlipAngle = lerp(a.driftSlipAngle, b.driftSlipAngle, u);
    out.speed = lerp(a.speed, b.speed, u);
  }
}
