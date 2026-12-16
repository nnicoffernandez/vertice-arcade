export interface Racing3DPerfSnapshot {
  enabled: boolean;
  framesRecorded: number;
  avgFps: number;
  minFps: number;
  low1PercentFps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  maxFrameMs: number;
  spikesOver20ms: number;
  spikesOver33ms: number;
  spikesOver50ms: number;
  avgUpdateMs: number;
  avgRenderMs: number;
  avgPushFrameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  avgPacketGapMs: number;
  maxPacketGapMs: number;
  extrapolationHits: number;
  firstFrameClampHits: number;
  interpolatedHits: number;
  heapUsedMb: number | null;
  gcSpikeCount: number;
  softwareGl: boolean;
  pixelRatio: number;
  playerCount: number;
}

const WINDOW_SIZE = 240;

export class Racing3DPerfMonitor {
  private readonly frameTimesMs = new Float64Array(WINDOW_SIZE);
  private frameCursor = 0;
  private framesRecorded = 0;

  private spikesOver20ms = 0;
  private spikesOver33ms = 0;
  private spikesOver50ms = 0;

  private updateMsAccum = 0;
  private renderMsAccum = 0;
  private pushFrameMsAccum = 0;
  private pushFrameCount = 0;

  private lastPacketNowMs = 0;
  private packetGapAccumMs = 0;
  private packetGapCount = 0;
  private maxPacketGapMs = 0;

  private extrapolationHits = 0;
  private firstFrameClampHits = 0;
  private interpolatedHits = 0;

  private drawCalls = 0;
  private triangles = 0;
  private geometries = 0;
  private textures = 0;
  private programs = 0;

  private lastHeapMb: number | null = null;
  private gcSpikeCount = 0;
  private softwareGl = false;
  private pixelRatio = 1;
  private playerCount = 1;

  readonly enabled: boolean;

  constructor(enabled: boolean) {
    this.enabled = enabled;
  }

  reset(): void {
    this.frameCursor = 0;
    this.framesRecorded = 0;
    this.spikesOver20ms = 0;
    this.spikesOver33ms = 0;
    this.spikesOver50ms = 0;
    this.updateMsAccum = 0;
    this.renderMsAccum = 0;
    this.pushFrameMsAccum = 0;
    this.pushFrameCount = 0;
    this.lastPacketNowMs = 0;
    this.packetGapAccumMs = 0;
    this.packetGapCount = 0;
    this.maxPacketGapMs = 0;
    this.extrapolationHits = 0;
    this.firstFrameClampHits = 0;
    this.interpolatedHits = 0;
    this.lastHeapMb = null;
    this.gcSpikeCount = 0;
  }

  setRendererContextInfo(info: { softwareGl: boolean; pixelRatio: number; playerCount: number }): void {
    this.softwareGl = info.softwareGl;
    this.pixelRatio = info.pixelRatio;
    this.playerCount = info.playerCount;
  }

  recordPushFrame(durationMs: number, nowMs: number): void {
    if (!this.enabled) return;
    this.pushFrameMsAccum += durationMs;
    this.pushFrameCount += 1;
    if (this.lastPacketNowMs > 0) {
      const gap = nowMs - this.lastPacketNowMs;
      this.packetGapAccumMs += gap;
      this.packetGapCount += 1;
      if (gap > this.maxPacketGapMs) {
        this.maxPacketGapMs = gap;
      }
    }
    this.lastPacketNowMs = nowMs;
  }

  recordInterpolationMode(mode: 'first_clamp' | 'interpolated' | 'extrapolated'): void {
    if (!this.enabled) return;
    if (mode === 'first_clamp') this.firstFrameClampHits += 1;
    else if (mode === 'extrapolated') this.extrapolationHits += 1;
    else this.interpolatedHits += 1;
  }

  recordFrame(params: {
    frameIntervalMs: number;
    updateMs: number;
    renderMs: number;
    drawCalls: number;
    triangles: number;
    geometries: number;
    textures: number;
    programs: number;
  }): void {
    if (!this.enabled) return;
    const ms = params.frameIntervalMs;
    if (ms > 0 && ms < 1000) {
      this.frameTimesMs[this.frameCursor] = ms;
      this.frameCursor = (this.frameCursor + 1) % WINDOW_SIZE;
      this.framesRecorded += 1;

      if (ms > 20) this.spikesOver20ms += 1;
      if (ms > 33) this.spikesOver33ms += 1;
      if (ms > 50) this.spikesOver50ms += 1;
    }

    this.updateMsAccum += params.updateMs;
    this.renderMsAccum += params.renderMs;
    this.drawCalls = params.drawCalls;
    this.triangles = params.triangles;
    this.geometries = params.geometries;
    this.textures = params.textures;
    this.programs = params.programs;

    const perfWithMem = performance as Performance & {
      memory?: { usedJSHeapSize: number };
    };
    if (perfWithMem.memory) {
      const mb = perfWithMem.memory.usedJSHeapSize / (1024 * 1024);
      if (this.lastHeapMb !== null && this.lastHeapMb - mb > 4) {
        this.gcSpikeCount += 1;
      }
      this.lastHeapMb = mb;
    }
  }

  getSnapshot(): Racing3DPerfSnapshot {
    const count = Math.min(this.framesRecorded, WINDOW_SIZE);
    if (count === 0) {
      return {
        enabled: this.enabled,
        framesRecorded: 0,
        avgFps: 0,
        minFps: 0,
        low1PercentFps: 0,
        avgFrameMs: 0,
        p95FrameMs: 0,
        maxFrameMs: 0,
        spikesOver20ms: 0,
        spikesOver33ms: 0,
        spikesOver50ms: 0,
        avgUpdateMs: 0,
        avgRenderMs: 0,
        avgPushFrameMs: 0,
        drawCalls: this.drawCalls,
        triangles: this.triangles,
        geometries: this.geometries,
        textures: this.textures,
        programs: this.programs,
        avgPacketGapMs: 0,
        maxPacketGapMs: 0,
        extrapolationHits: this.extrapolationHits,
        firstFrameClampHits: this.firstFrameClampHits,
        interpolatedHits: this.interpolatedHits,
        heapUsedMb: this.lastHeapMb !== null ? Number(this.lastHeapMb.toFixed(1)) : null,
        gcSpikeCount: this.gcSpikeCount,
        softwareGl: this.softwareGl,
        pixelRatio: this.pixelRatio,
        playerCount: this.playerCount,
      };
    }

    const sorted: number[] = [];
    let sum = 0;
    let maxMs = 0;
    for (let i = 0; i < count; i += 1) {
      const v = this.frameTimesMs[i];
      sorted.push(v);
      sum += v;
      if (v > maxMs) maxMs = v;
    }
    sorted.sort((a, b) => a - b);

    const avgMs = sum / count;
    const p95Ms = sorted[Math.min(count - 1, Math.floor(count * 0.95))];
    const low1Count = Math.max(1, Math.ceil(count * 0.01));
    let worstSum = 0;
    for (let i = count - low1Count; i < count; i += 1) {
      worstSum += sorted[i];
    }
    const low1AvgMs = worstSum / low1Count;

    return {
      enabled: this.enabled,
      framesRecorded: this.framesRecorded,
      avgFps: Math.round(1000 / Math.max(0.1, avgMs)),
      minFps: Math.round(1000 / Math.max(0.1, maxMs)),
      low1PercentFps: Math.round(1000 / Math.max(0.1, low1AvgMs)),
      avgFrameMs: Number(avgMs.toFixed(2)),
      p95FrameMs: Number(p95Ms.toFixed(2)),
      maxFrameMs: Number(maxMs.toFixed(2)),
      spikesOver20ms: this.spikesOver20ms,
      spikesOver33ms: this.spikesOver33ms,
      spikesOver50ms: this.spikesOver50ms,
      avgUpdateMs: Number((this.updateMsAccum / Math.max(1, this.framesRecorded)).toFixed(2)),
      avgRenderMs: Number((this.renderMsAccum / Math.max(1, this.framesRecorded)).toFixed(2)),
      avgPushFrameMs: Number((this.pushFrameMsAccum / Math.max(1, this.pushFrameCount)).toFixed(3)),
      drawCalls: this.drawCalls,
      triangles: this.triangles,
      geometries: this.geometries,
      textures: this.textures,
      programs: this.programs,
      avgPacketGapMs:
        this.packetGapCount > 0
          ? Number((this.packetGapAccumMs / this.packetGapCount).toFixed(2))
          : 0,
      maxPacketGapMs: Number(this.maxPacketGapMs.toFixed(2)),
      extrapolationHits: this.extrapolationHits,
      firstFrameClampHits: this.firstFrameClampHits,
      interpolatedHits: this.interpolatedHits,
      heapUsedMb: this.lastHeapMb !== null ? Number(this.lastHeapMb.toFixed(1)) : null,
      gcSpikeCount: this.gcSpikeCount,
      softwareGl: this.softwareGl,
      pixelRatio: this.pixelRatio,
      playerCount: this.playerCount,
    };
  }
}

export function isRacing3DPerfHudEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('perf') === '1';
  } catch {
    return false;
  }
}
