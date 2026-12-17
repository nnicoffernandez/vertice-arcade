import type { Racing3DCarSnapshot, Racing3DFrameState } from '../../shared/racing3d/types.ts';

export interface InterpolatedCarPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  steerAngle: number;
  suspOffset: number;
  driftSlipAngle: number;
  speed: number;
  forwardSpeed: number;
  boostRamp: number;
  snap: Racing3DCarSnapshot;
}

interface BufferedFrame {
  timelineMs: number;
  arrivalMs: number;
  frame: Racing3DFrameState;
  byPlayer: Map<string, Racing3DCarSnapshot>;
}

const SERVER_TICK_MS = 1000 / 30;
const MAX_BUFFER_FRAMES = 10;
const BASE_RENDER_DELAY_MS = 38;
const MAX_RENDER_DELAY_MS = 56;
const MAX_EXTRAPOLATION_SEC = 0.065;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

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
  return normalizeAngle(a + normalizeAngle(b - a) * t);
}

function hermite(p0: number, v0: number, p1: number, v1: number, dtSec: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * p0 + h10 * (v0 * dtSec) + h01 * p1 + h11 * (v1 * dtSec);
}

/**
 * Buffer temporal con reloj enganchado por fase (PLL) e interpolación C1 Hermite
 * para eliminar microtirones por jitter de red y saltos discretos de 30 Hz.
 */
export class Racing3DFrameInterpolator {
  private buffer: BufferedFrame[] = [];
  private activeMatchId: string | null = null;
  private activePhase: string | null = null;

  private clockInitialized = false;
  private simClockOffsetMs = 0;
  private targetClockOffsetMs = 0;
  private lastArrivalMs = 0;
  private lastTimelineMs = 0;
  private jitterEmaMs = 2;
  private renderDelayMs = BASE_RENDER_DELAY_MS;
  private lastStepNowMs = 0;
  private lastSampledTimelineMs: number | null = null;

  reset(): void {
    this.buffer = [];
    this.activeMatchId = null;
    this.activePhase = null;
    this.clockInitialized = false;
    this.simClockOffsetMs = 0;
    this.targetClockOffsetMs = 0;
    this.lastArrivalMs = 0;
    this.lastTimelineMs = 0;
    this.jitterEmaMs = 2;
    this.renderDelayMs = BASE_RENDER_DELAY_MS;
    this.lastStepNowMs = 0;
    this.lastSampledTimelineMs = null;
  }

  pushFrame(frame: Racing3DFrameState, arrivalMs: number): void {
    const matchChanged = this.activeMatchId !== null && this.activeMatchId !== frame.matchId;
    const phaseEnteredRacing = this.activePhase !== 'RACING' && frame.phase === 'RACING';
    if (matchChanged || phaseEnteredRacing) {
      this.buffer = [];
      this.clockInitialized = false;
      this.renderDelayMs = BASE_RENDER_DELAY_MS;
      this.jitterEmaMs = 2;
      this.lastSampledTimelineMs = null;
    }

    this.activeMatchId = frame.matchId;
    this.activePhase = frame.phase;

    const timelineMs =
      frame.phase === 'RACING'
        ? (frame.simTimeMs ?? frame.tick * SERVER_TICK_MS)
        : frame.serverNow;

    const byPlayer = new Map<string, Racing3DCarSnapshot>();
    for (const car of frame.cars) {
      byPlayer.set(car.playerId, car);
    }

    // Descartar paquetes fuera de orden más antiguos que el último ya recibido
    const latest = this.buffer[this.buffer.length - 1];
    if (latest && timelineMs <= latest.timelineMs) {
      return;
    }

    this.buffer.push({
      timelineMs,
      arrivalMs,
      frame,
      byPlayer,
    });
    if (this.buffer.length > MAX_BUFFER_FRAMES) {
      this.buffer.shift();
    }

    const observedOffset = timelineMs - arrivalMs;
    if (!this.clockInitialized) {
      this.simClockOffsetMs = observedOffset;
      this.targetClockOffsetMs = observedOffset;
      this.lastArrivalMs = arrivalMs;
      this.lastTimelineMs = timelineMs;
      this.clockInitialized = true;
      return;
    }

    const arrivalDelta = arrivalMs - this.lastArrivalMs;
    const simDelta = timelineMs - this.lastTimelineMs;
    if (simDelta > 0 && arrivalDelta >= 0) {
      const packetJitter = Math.abs(arrivalDelta - simDelta);
      this.jitterEmaMs = lerp(this.jitterEmaMs, clamp(packetJitter, 0, 28), 0.14);
    }
    this.lastArrivalMs = arrivalMs;
    this.lastTimelineMs = timelineMs;

    const err = observedOffset - this.targetClockOffsetMs;
    if (Math.abs(err) > 220) {
      this.targetClockOffsetMs = observedOffset;
      this.simClockOffsetMs = observedOffset;
      this.lastSampledTimelineMs = null;
    } else if (err > 0) {
      // Llegó antes: ajustar objetivo suave para mantener latencia mínima
      this.targetClockOffsetMs += err * 0.12;
    } else {
      // Llegó un poco más tarde por jitter: absorber lentamente sin frenar el auto
      this.targetClockOffsetMs += err * 0.03;
    }
  }

  getLatestFrame(): Racing3DFrameState | null {
    return this.buffer.length > 0 ? this.buffer[this.buffer.length - 1].frame : null;
  }

  sampleAll(nowMs: number): {
    frame: Racing3DFrameState;
    poses: Map<string, InterpolatedCarPose>;
  } | null {
    if (this.buffer.length === 0) return null;

    const dtLoopSec =
      this.lastStepNowMs > 0 ? clamp((nowMs - this.lastStepNowMs) / 1000, 0.001, 0.05) : 0.016;
    const dtLoopMs = dtLoopSec * 1000;
    this.lastStepNowMs = nowMs;

    const targetDelayMs = clamp(
      BASE_RENDER_DELAY_MS + Math.max(0, this.jitterEmaMs - 3) * 0.65,
      BASE_RENDER_DELAY_MS,
      MAX_RENDER_DELAY_MS,
    );
    const maxDelayStep = 8 * dtLoopSec;
    if (targetDelayMs > this.renderDelayMs) {
      this.renderDelayMs = Math.min(targetDelayMs, this.renderDelayMs + maxDelayStep);
    } else {
      this.renderDelayMs = Math.max(targetDelayMs, this.renderDelayMs - maxDelayStep);
    }

    // Converger simClockOffsetMs gradualmente hacia targetClockOffsetMs
    const offsetDiff = this.targetClockOffsetMs - this.simClockOffsetMs;
    const maxOffsetStep = 14 * dtLoopSec;
    if (Math.abs(offsetDiff) <= maxOffsetStep) {
      this.simClockOffsetMs = this.targetClockOffsetMs;
    } else {
      this.simClockOffsetMs += Math.sign(offsetDiff) * maxOffsetStep;
    }

    const latestBuf = this.buffer[this.buffer.length - 1];
    const poses = new Map<string, InterpolatedCarPose>();

    // En grilla / intro / conteo / podio sin movimiento en carrera, mostrar último snapshot directo
    if (latestBuf.frame.phase !== 'RACING' || this.buffer.length === 1) {
      this.lastSampledTimelineMs = null;
      const extraSec =
        latestBuf.frame.phase === 'RACING'
          ? clamp((nowMs - latestBuf.arrivalMs) / 1000, 0, 0.04)
          : 0;
      for (const snap of latestBuf.frame.cars) {
        poses.set(snap.playerId, this.extrapolatePose(snap, null, 0, extraSec));
      }
      return { frame: latestBuf.frame, poses };
    }

    const rawTargetTimelineMs = this.simClockOffsetMs + nowMs - this.renderDelayMs;
    let targetTimelineMs = rawTargetTimelineMs;
    if (this.lastSampledTimelineMs !== null) {
      const drift = rawTargetTimelineMs - this.lastSampledTimelineMs;
      if (Math.abs(drift) > 120) {
        targetTimelineMs = rawTargetTimelineMs;
      } else {
        // Mantener avance temporal estrictamente monótono con tasa acotada [0.92x, 1.08x]
        const minStep = this.lastSampledTimelineMs + dtLoopMs * 0.92;
        const maxStep = this.lastSampledTimelineMs + dtLoopMs * 1.08;
        targetTimelineMs = clamp(rawTargetTimelineMs, minStep, maxStep);
      }
    }
    this.lastSampledTimelineMs = targetTimelineMs;

    // Buscar par [frameA, frameB] que encierra targetTimelineMs
    let idxA = 0;
    while (idxA + 1 < this.buffer.length && this.buffer[idxA + 1].timelineMs <= targetTimelineMs) {
      idxA += 1;
    }

    const bufA = this.buffer[idxA];
    const bufB = this.buffer[idxA + 1] ?? null;

    if (!bufB) {
      // Ligeramente adelantados al último paquete recibido: predicción continua a 1.0x velocidad + curvatura
      const extraSec = clamp((targetTimelineMs - bufA.timelineMs) / 1000, 0, MAX_EXTRAPOLATION_SEC);
      const prevBuf = idxA > 0 ? this.buffer[idxA - 1] : null;
      const prevDtSec = prevBuf ? Math.max(0.01, (bufA.timelineMs - prevBuf.timelineMs) / 1000) : 0;
      for (const snap of bufA.frame.cars) {
        const prevSnap = prevBuf?.byPlayer.get(snap.playerId) ?? null;
        poses.set(snap.playerId, this.extrapolatePose(snap, prevSnap, prevDtSec, extraSec));
      }
      return { frame: bufA.frame, poses };
    }

    const spanMs = Math.max(1, bufB.timelineMs - bufA.timelineMs);
    const u = clamp((targetTimelineMs - bufA.timelineMs) / spanMs, 0, 1);
    const dtSec = spanMs / 1000;

    for (const snapB of bufB.frame.cars) {
      const snapA = bufA.byPlayer.get(snapB.playerId);
      if (!snapA) {
        poses.set(snapB.playerId, this.extrapolatePose(snapB, null, 0, 0));
        continue;
      }

      const jumpDist = Math.hypot(snapB.x - snapA.x, snapB.z - snapA.z);
      if (jumpDist > 28) {
        // Recuperación a pista / teletransporte
        poses.set(snapB.playerId, this.extrapolatePose(snapB, null, 0, 0));
        continue;
      }

      const speedDelta = Math.abs(snapB.speed - snapA.speed);
      const useHermiteXZ =
        snapA.bumpMs <= 0 &&
        snapB.bumpMs <= 0 &&
        spanMs <= 95 &&
        speedDelta < 12;

      const x = useHermiteXZ
        ? hermite(snapA.x, snapA.vx, snapB.x, snapB.vx, dtSec, u)
        : lerp(snapA.x, snapB.x, u);
      const z = useHermiteXZ
        ? hermite(snapA.z, snapA.vz, snapB.z, snapB.vz, dtSec, u)
        : lerp(snapA.z, snapB.z, u);

      const useHermiteY = Math.abs(snapB.y - snapA.y) < 6 && spanMs <= 95 && speedDelta < 12;
      const y = useHermiteY
        ? hermite(snapA.y, snapA.vy, snapB.y, snapB.vy, dtSec, u)
        : lerp(snapA.y, snapB.y, u);

      const boostRampA = snapA.boostRamp ?? (snapA.turboActive || snapA.boostMs > 0 ? 1 : 0);
      const boostRampB = snapB.boostRamp ?? (snapB.turboActive || snapB.boostMs > 0 ? 1 : 0);

      poses.set(snapB.playerId, {
        x,
        y,
        z,
        yaw: lerpAngle(snapA.yaw, snapB.yaw, u),
        pitch: lerpAngle(snapA.pitch, snapB.pitch, u),
        roll: lerpAngle(snapA.roll, snapB.roll, u),
        steerAngle: lerp(snapA.steerAngle, snapB.steerAngle, u),
        suspOffset: lerp(snapA.suspOffset, snapB.suspOffset, u),
        driftSlipAngle: lerp(snapA.driftSlipAngle, snapB.driftSlipAngle, u),
        speed: lerp(snapA.speed, snapB.speed, u),
        forwardSpeed: lerp(snapA.forwardSpeed, snapB.forwardSpeed, u),
        boostRamp: lerp(boostRampA, boostRampB, u),
        snap: u >= 0.5 ? snapB : snapA,
      });
    }

    return { frame: u >= 0.5 ? bufB.frame : bufA.frame, poses };
  }

  private extrapolatePose(
    snap: Racing3DCarSnapshot,
    prevSnap: Racing3DCarSnapshot | null,
    prevDtSec: number,
    extraSec: number,
  ): InterpolatedCarPose {
    const canPredict = extraSec > 0 && snap.bumpMs <= 0 && snap.speed >= 0.8;
    const effSec = canPredict ? extraSec : 0;

    let yaw = snap.yaw;
    if (effSec > 0 && prevSnap && prevDtSec > 0.005) {
      const yawRate = clamp(normalizeAngle(snap.yaw - prevSnap.yaw) / prevDtSec, -3.2, 3.2);
      yaw = normalizeAngle(snap.yaw + yawRate * effSec * 0.85);
    }

    const boostRamp = snap.boostRamp ?? (snap.turboActive || snap.boostMs > 0 ? 1 : 0);
    return {
      x: snap.x + snap.vx * effSec,
      y: snap.y + snap.vy * effSec * 0.7,
      z: snap.z + snap.vz * effSec,
      yaw,
      pitch: snap.pitch,
      roll: snap.roll,
      steerAngle: snap.steerAngle,
      suspOffset: snap.suspOffset,
      driftSlipAngle: snap.driftSlipAngle,
      speed: snap.speed,
      forwardSpeed: snap.forwardSpeed,
      boostRamp,
      snap,
    };
  }
}
