import Phaser from 'phaser';
import {
  getKartTrackById,
  getSampleAtProgress,
  type KartTrackDefinition,
  type TrackSamplePoint,
} from '../../shared/karts/tracks.ts';
import type {
  KartEntitySnapshot,
  KartFrameState,
  KartTrackId,
} from '../../shared/karts/types.ts';
import { drawKartComposite, type DriverMood } from './kartArtRenderer.ts';

export type CameraFocusMode = 'AUTO_PACK' | 'OVERVIEW' | string;

interface KartVisualNode {
  playerId: string;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Image;
  shieldRing: Phaser.GameObjects.Arc;
  nameText: Phaser.GameObjects.Text;
  canvasTexKey: string;
  canvasEl: HTMLCanvasElement;
  canvasTex: Phaser.Textures.CanvasTexture;
  lastRenderKey: string;
  lastRefreshAt: number;
  interpX: number;
  interpY: number;
  interpZ: number;
  interpAngle: number;
  prevSpinMs: number;
  prevBumpMs: number;
  prevBoostMs: number;
}

interface SkidSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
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

function hexToNum(hex: string): number {
  return Number.parseInt(hex.replace('#', ''), 16);
}

interface OffscreenIndicatorNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Arc;
  arrow: Phaser.GameObjects.Triangle;
  rankText: Phaser.GameObjects.Text;
}

export class VerticeKartsScene extends Phaser.Scene {
  private trackDef: KartTrackDefinition;
  private cameraMode: CameraFocusMode = 'AUTO_PACK';

  private prevFrame: KartFrameState | null = null;
  private currFrame: KartFrameState | null = null;
  private lastFrameReceivedAt = 0;
  private frameIntervalMs = 34;

  private readonly kartNodes = new Map<string, KartVisualNode>();
  private readonly boxNodes = new Map<string, Phaser.GameObjects.Container>();
  private readonly offscreenNodes = new Map<string, OffscreenIndicatorNode>();
  private readonly hazardGraphics: Phaser.GameObjects.Graphics | null = null;
  private skidGraphics!: Phaser.GameObjects.Graphics;
  private fxGraphics!: Phaser.GameObjects.Graphics;
  private dynamicHazardGraphics!: Phaser.GameObjects.Graphics;
  private boostPadGraphics!: Phaser.GameObjects.Graphics;
  private speedLinesGraphics!: Phaser.GameObjects.Graphics;

  private readonly skids: SkidSegment[] = [];
  private readonly particles: FxParticle[] = [];
  private readonly prevKartPositions = new Map<string, { x: number; y: number }>();

  private camX = 2900;
  private camY = 1900;
  private camZoom = 0.78;
  private trackTextureKey = '';

  constructor(initialTrackId: KartTrackId = 'costa-verde') {
    super({ key: 'VerticeKartsScene' });
    this.trackDef = getKartTrackById(initialTrackId);
  }

  setTrackId(trackId: KartTrackId): void {
    if (this.trackDef.id === trackId) return;
    this.trackDef = getKartTrackById(trackId);
    if (this.scene && this.scene.isActive()) {
      this.scene.restart();
    }
  }

  setCameraMode(mode: CameraFocusMode): void {
    this.cameraMode = mode;
  }

  pushServerFrame(frame: KartFrameState): void {
    if (frame.config.trackId !== this.trackDef.id) {
      this.trackDef = getKartTrackById(frame.config.trackId);
      if (this.scene && this.scene.isActive()) {
        this.prevFrame = frame;
        this.currFrame = frame;
        this.lastFrameReceivedAt = performance.now();
        this.scene.restart();
        return;
      }
    }

    const now = performance.now();
    if (this.currFrame && this.lastFrameReceivedAt > 0) {
      const delta = now - this.lastFrameReceivedAt;
      if (delta >= 12 && delta <= 120) {
        this.frameIntervalMs = this.frameIntervalMs * 0.65 + delta * 0.35;
      }
    }
    this.prevFrame = this.currFrame ?? frame;
    this.currFrame = frame;
    this.lastFrameReceivedAt = now;
  }

  create(): void {
    const track = this.trackDef;
    this.cameras.main.setBounds(0, 0, track.worldWidth, track.worldHeight);
    this.cameras.main.setBackgroundColor(track.palette.bgHex);

    this.bakeTrackLayer(track);

    this.boostPadGraphics = this.add.graphics().setDepth(6);
    this.skidGraphics = this.add.graphics().setDepth(8);
    this.dynamicHazardGraphics = this.add.graphics().setDepth(14);
    this.fxGraphics = this.add.graphics().setDepth(38);
    this.speedLinesGraphics = this.add.graphics().setDepth(60).setScrollFactor(0);

    this.drawStaticWorldProps(track);
    this.createItemBoxNodes(track);
    this.drawTunnelRoofs(track);

    this.camX = track.worldWidth / 2;
    this.camY = track.worldHeight / 2;
    this.cameras.main.centerOn(this.camX, this.camY);
    this.cameras.main.setZoom(this.camZoom);

    if (this.currFrame) {
      this.syncKartNodes(this.currFrame.karts);
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cleanupTexturesAndNodes();
    });
  }

  update(time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const frame = this.currFrame;

    this.drawAnimatedBoostPads(time);

    if (!frame) {
      return;
    }

    const elapsed = performance.now() - this.lastFrameReceivedAt;
    const alpha = Math.min(1.12, Math.max(0, elapsed / Math.max(16, this.frameIntervalMs)));

    this.syncKartNodes(frame.karts);
    this.syncItemBoxNodes(frame, time);
    this.drawHazards(frame, time);

    let anyLeaderBoosting = false;
    const prevMap = new Map<string, KartEntitySnapshot>();
    if (this.prevFrame) {
      for (const k of this.prevFrame.karts) {
        prevMap.set(k.playerId, k);
      }
    }

    for (const kart of frame.karts) {
      const node = this.kartNodes.get(kart.playerId);
      if (!node) continue;

      const prev = prevMap.get(kart.playerId);
      if (prev) {
        const clampedT = Math.min(1, alpha);
        const extrapT = Math.max(0, alpha - 1) * 0.032;
        node.interpX = Phaser.Math.Linear(prev.x, kart.x, clampedT) + kart.vx * extrapT;
        node.interpY = Phaser.Math.Linear(prev.y, kart.y, clampedT) + kart.vy * extrapT;
        node.interpZ = Phaser.Math.Linear(prev.z, kart.z, clampedT);
        node.interpAngle = lerpAngle(prev.angle, kart.angle, clampedT);
      } else {
        node.interpX = kart.x;
        node.interpY = kart.y;
        node.interpZ = kart.z;
        node.interpAngle = kart.angle;
      }

      // Efectos de impacto / sacudida sutil de cámara
      if ((kart.spinMs > 0 && node.prevSpinMs <= 0) || (kart.bumpMs > 300 && node.prevBumpMs <= 0)) {
        this.cameras.main.shake(120, 0.0042);
        this.spawnBurst(node.interpX, node.interpY, 0xfef08a, 12, 190);
      }
      if (kart.boostMs > 400 && node.prevBoostMs <= 0) {
        this.spawnBurst(node.interpX, node.interpY, 0xf97316, 10, 160);
      }
      node.prevSpinMs = kart.spinMs;
      node.prevBumpMs = kart.bumpMs;
      node.prevBoostMs = kart.boostMs;

      if (kart.rank === 1 && kart.boostMs > 0) {
        anyLeaderBoosting = true;
      }

      const zScale = 1 + node.interpZ * 0.0055;
      node.container.setPosition(node.interpX, node.interpY - node.interpZ * 0.85);
      node.shadow.setPosition(5, 7 + node.interpZ * 0.85);
      node.shadow.setScale(Math.max(0.62, 1 - node.interpZ * 0.004));

      const spinOffset = kart.spinMs > 0 ? (kart.spinMs / 1000) * Math.PI * 4.5 : 0;
      const driftTilt = kart.drifting ? kart.driftDir * 0.14 : 0;
      node.sprite.setRotation(node.interpAngle + spinOffset + driftTilt);
      node.sprite.setScale(zScale * 0.94);
      node.container.setAlpha(kart.connected ? 1 : 0.45);

      node.shieldRing.setVisible(kart.shieldMs > 0);
      if (kart.shieldMs > 0) {
        const pulse = 1 + Math.sin(time * 0.015) * 0.08;
        node.shieldRing.setScale(pulse);
      }

      this.refreshKartSpriteTexture(node, kart, time / 1000);

      // Marcas de neumáticos y partículas
      const prevPos = this.prevKartPositions.get(kart.playerId);
      if (prevPos && (kart.drifting || kart.spinMs > 0) && kart.z < 4) {
        const rx = -Math.sin(node.interpAngle) * 12;
        const ry = Math.cos(node.interpAngle) * 12;
        const backX = -Math.cos(node.interpAngle) * 15;
        const backY = -Math.sin(node.interpAngle) * 15;
        this.pushSkid(prevPos.x + backX + rx, prevPos.y + backY + ry, node.interpX + backX + rx, node.interpY + backY + ry);
        this.pushSkid(prevPos.x + backX - rx, prevPos.y + backY - ry, node.interpX + backX - rx, node.interpY + backY - ry);
      }
      this.prevKartPositions.set(kart.playerId, { x: node.interpX, y: node.interpY });

      // Chispas de derrape según carga
      if (kart.drifting && kart.z < 4 && Math.random() < 0.72) {
        const sparkColor =
          kart.driftChargeTier === 3
            ? 0xc084fc
            : kart.driftChargeTier === 2
              ? 0xf59e0b
              : kart.driftChargeTier === 1
                ? 0x38bdf8
                : 0xe2e8f0;
        const bx = node.interpX - Math.cos(node.interpAngle) * 20;
        const by = node.interpY - Math.sin(node.interpAngle) * 20;
        this.particles.push({
          x: bx + (Math.random() - 0.5) * 14,
          y: by + (Math.random() - 0.5) * 14,
          vx: -kart.vx * 0.2 + (Math.random() - 0.5) * 90,
          vy: -kart.vy * 0.2 + (Math.random() - 0.5) * 90,
          size: kart.driftChargeTier >= 2 ? 4.2 : 3.1,
          color: sparkColor,
          life: 0,
          maxLife: 0.28,
        });
      }

      // Fuego de turbo
      if (kart.boostMs > 0 && Math.random() < 0.85) {
        const bx = node.interpX - Math.cos(node.interpAngle) * 26;
        const by = node.interpY - Math.sin(node.interpAngle) * 26;
        this.particles.push({
          x: bx + (Math.random() - 0.5) * 8,
          y: by + (Math.random() - 0.5) * 8,
          vx: -Math.cos(node.interpAngle) * 140 + (Math.random() - 0.5) * 40,
          vy: -Math.sin(node.interpAngle) * 140 + (Math.random() - 0.5) * 40,
          size: 5.5,
          color: Math.random() < 0.5 ? 0xf97316 : 0xfacc15,
          life: 0,
          maxLife: 0.24,
        });
      }

      // Polvo / césped fuera de pista
      if (kart.offRoad && kart.speed > 130 && kart.z < 4 && Math.random() < 0.45) {
        this.particles.push({
          x: node.interpX - Math.cos(node.interpAngle) * 18,
          y: node.interpY - Math.sin(node.interpAngle) * 18,
          vx: (Math.random() - 0.5) * 45,
          vy: (Math.random() - 0.5) * 45,
          size: 4.5,
          color: this.trackDef.id === 'costa-verde' ? 0x4ade80 : 0xa8a29e,
          life: 0,
          maxLife: 0.35,
        });
      }
    }

    this.stepAndDrawSkids(dt);
    this.stepAndDrawParticles(dt);
    this.drawSpeedLines(anyLeaderBoosting, time);
    this.updateDynamicCamera(frame, dt);
    this.updateOffscreenIndicators(frame);
  }

  private bakeTrackLayer(track: KartTrackDefinition): void {
    // Limitar textura baked bajo 3500px para máxima compatibilidad WebGL (Smart TVs y móviles)
    const scale = Math.min(0.6, 3500 / Math.max(track.worldWidth, track.worldHeight));
    const cw = Math.round(track.worldWidth * scale);
    const ch = Math.round(track.worldHeight * scale);

    this.trackTextureKey = `track-baked-${track.id}-${Date.now()}`;
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(scale, scale);

    // 1. Terreno base
    ctx.fillStyle = track.palette.offRoadHex;
    ctx.fillRect(0, 0, track.worldWidth, track.worldHeight);

    // Textura ambiental sutil según circuito
    ctx.fillStyle = track.palette.offRoadPatternHex;
    if (track.id === 'ciudad-neon') {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 2.5;
      for (let gx = 0; gx < track.worldWidth; gx += 160) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, track.worldHeight);
        ctx.stroke();
      }
      for (let gy = 0; gy < track.worldHeight; gy += 160) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(track.worldWidth, gy);
        ctx.stroke();
      }
    } else {
      for (let i = 0; i < 75; i += 1) {
        const px = ((i * 733) % (track.worldWidth - 240)) + 120;
        const py = ((i * 499) % (track.worldHeight - 240)) + 120;
        ctx.beginPath();
        ctx.ellipse(px, py, 130 + (i % 4) * 48, 80 + (i % 3) * 38, (i % 5) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Zonas de agua / abismos
    for (const zone of track.zones) {
      ctx.save();
      ctx.translate(zone.x, zone.y);
      ctx.rotate(zone.rotation);
      if (zone.kind === 'water') {
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.ellipse(0, 0, zone.rx + 26, zone.ry + 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = track.palette.waterOrChasmHex;
        ctx.beginPath();
        ctx.ellipse(0, 0, zone.rx, zone.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(-18, -14, zone.rx * 0.72, zone.ry * 0.65, 0, 0, Math.PI * 1.4);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#271A14';
        ctx.beginPath();
        ctx.ellipse(0, 0, zone.rx + 22, zone.ry + 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = track.palette.waterOrChasmHex;
        ctx.beginPath();
        ctx.ellipse(0, 0, zone.rx, zone.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Corredores de atajo (visibles y diferenciados antes de la pista principal)
    for (const sc of track.shortcuts) {
      this.drawSplineCorridor(ctx, sc.samples, track, true);
    }

    // 4. Pista principal (muro límite, pianos/curbs, asfalto/madera/arena, línea central)
    this.drawSplineCorridor(ctx, track.samples, track, false);

    // 5. Línea de largada / meta
    const startSample = getSampleAtProgress(track.samples, 0);
    ctx.save();
    ctx.translate(startSample.x, startSample.y);
    ctx.rotate(Math.atan2(startSample.ty, startSample.tx));
    const hw = startSample.halfWidth;
    const sqSize = 20;
    const cols = 2;
    const rows = Math.floor((hw * 2) / sqSize);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#F8FAFC' : '#090B10';
        ctx.fillRect(-sqSize + c * sqSize, -hw + r * sqSize, sqSize, sqSize);
      }
    }
    // Pilares laterales del arco de largada
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(-14, -hw - 22, 28, 20);
    ctx.fillRect(-14, hw + 2, 28, 20);
    ctx.restore();

    // 6. Decoración ambiental estática
    for (const prop of track.decor) {
      this.drawDecorProp(ctx, prop, track);
    }

    ctx.restore();

    this.textures.addCanvas(this.trackTextureKey, canvas);
    this.add
      .image(track.worldWidth / 2, track.worldHeight / 2, this.trackTextureKey)
      .setDisplaySize(track.worldWidth, track.worldHeight)
      .setDepth(1);
  }

  private drawSplineCorridor(
    ctx: CanvasRenderingContext2D,
    samples: readonly TrackSamplePoint[],
    track: KartTrackDefinition,
    isShortcut: boolean,
  ): void {
    const isClosed = !isShortcut;

    // Borde exterior de barrera / hombro
    for (let i = 0; i < samples.length; i += 1) {
      const a = samples[i];
      const b = isClosed ? samples[(i + 1) % samples.length] : samples[i + 1];
      if (!b) continue;

      const outerA = a.halfWidth + a.shoulderWidth;
      const outerB = b.halfWidth + b.shoulderWidth;
      ctx.fillStyle = isShortcut ? 'rgba(15, 23, 42, 0.35)' : track.palette.asphaltEdgeHex;
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * outerA, a.y + a.ny * outerA);
      ctx.lineTo(b.x + b.nx * outerB, b.y + b.ny * outerB);
      ctx.lineTo(b.x - b.nx * outerB, b.y - b.ny * outerB);
      ctx.lineTo(a.x - a.nx * outerA, a.y - a.ny * outerA);
      ctx.closePath();
      ctx.fill();
    }

    // Superficie de rodadura o hombro interior
    for (let i = 0; i < samples.length; i += 1) {
      const a = samples[i];
      const b = isClosed ? samples[(i + 1) % samples.length] : samples[i + 1];
      if (!b) continue;

      // Hombro interior ligeramente más oscuro
      const shA = a.halfWidth + a.shoulderWidth - 5;
      const shB = b.halfWidth + b.shoulderWidth - 5;
      ctx.fillStyle =
        track.id === 'ciudad-neon'
          ? '#10182B'
          : track.id === 'montana-extrema'
            ? '#6B442A'
            : '#236D40';
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * shA, a.y + a.ny * shA);
      ctx.lineTo(b.x + b.nx * shB, b.y + b.ny * shB);
      ctx.lineTo(b.x - b.nx * shB, b.y - b.ny * shB);
      ctx.lineTo(a.x - a.nx * shA, a.y - a.ny * shA);
      ctx.closePath();
      ctx.fill();
    }

    // Pianos alternados (curbs) en pista principal
    if (!isShortcut) {
      for (let i = 0; i < samples.length; i += 1) {
        const a = samples[i];
        const b = samples[(i + 1) % samples.length];
        const curbA = a.halfWidth + 11;
        const curbB = b.halfWidth + 11;
        ctx.fillStyle =
          Math.floor(i / 3) % 2 === 0
            ? track.palette.curbPrimaryHex
            : track.palette.curbSecondaryHex;
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * curbA, a.y + a.ny * curbA);
        ctx.lineTo(b.x + b.nx * curbB, b.y + b.ny * curbB);
        ctx.lineTo(b.x - b.nx * curbB, b.y - b.ny * curbB);
        ctx.lineTo(a.x - a.nx * curbA, a.y - a.ny * curbA);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Asfalto / tierra / arena / madera
    for (let i = 0; i < samples.length; i += 1) {
      const a = samples[i];
      const b = isClosed ? samples[(i + 1) % samples.length] : samples[i + 1];
      if (!b) continue;

      let fill = track.palette.asphaltHex;
      if (a.surface === 'dirt') fill = '#785032';
      else if (a.surface === 'sand') fill = '#C29B61';
      else if (a.surface === 'wood') fill = '#6E472B';

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * a.halfWidth, a.y + a.ny * a.halfWidth);
      ctx.lineTo(b.x + b.nx * b.halfWidth, b.y + b.ny * b.halfWidth);
      ctx.lineTo(b.x - b.nx * b.halfWidth, b.y - b.ny * b.halfWidth);
      ctx.lineTo(a.x - a.nx * a.halfWidth, a.y - a.ny * a.halfWidth);
      ctx.closePath();
      ctx.fill();

      // Tablones de puente en sectores de madera
      if (a.surface === 'wood') {
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * a.halfWidth, a.y + a.ny * a.halfWidth);
        ctx.lineTo(a.x - a.nx * a.halfWidth, a.y - a.ny * a.halfWidth);
        ctx.stroke();
      }
    }

    // Línea discontinua central o flechas de atajo
    ctx.strokeStyle = isShortcut ? 'rgba(250, 204, 21, 0.6)' : 'rgba(248, 250, 252, 0.24)';
    ctx.lineWidth = isShortcut ? 5 : 4;
    ctx.setLineDash([32, 28]);
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i];
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    if (isClosed) ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawDecorProp(
    ctx: CanvasRenderingContext2D,
    prop: KartTrackDefinition['decor'][number],
    track: KartTrackDefinition,
  ): void {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.scale(prop.scale * 1.28, prop.scale * 1.28);

    if (prop.kind === 'palm') {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(8, 10, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(prop.rotation);
      for (let f = 0; f < 6; f += 1) {
        ctx.rotate((Math.PI * 2) / 6);
        ctx.fillStyle = f % 2 === 0 ? '#16A34A' : '#22C55E';
        ctx.beginPath();
        ctx.ellipse(16, 0, 18, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'bush') {
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.arc(-6, 2, 14, 0, Math.PI * 2);
      ctx.arc(7, -2, 13, 0, Math.PI * 2);
      ctx.arc(2, 8, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'building') {
      const w = 64;
      const h = 54;
      ctx.fillStyle = '#0B1120';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = prop.colorHex ?? track.palette.accentHex;
      ctx.lineWidth = 3;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      for (let rx = -20; rx <= 14; rx += 16) {
        for (let ry = -16; ry <= 10; ry += 14) {
          ctx.fillRect(rx, ry, 9, 8);
        }
      }
    } else if (prop.kind === 'billboard') {
      ctx.rotate(prop.rotation);
      ctx.fillStyle = prop.colorHex ?? '#EC4899';
      ctx.fillRect(-26, -8, 52, 16);
      ctx.fillStyle = '#090B10';
      ctx.fillRect(-21, -4, 42, 8);
    } else if (prop.kind === 'lamp') {
      ctx.fillStyle = prop.colorHex ?? '#38BDF8';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'peak') {
      ctx.fillStyle = '#574337';
      ctx.beginPath();
      ctx.moveTo(0, -32);
      ctx.lineTo(28, 22);
      ctx.lineTo(-28, 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(0, -32);
      ctx.lineTo(10, -12);
      ctx.lineTo(-10, -12);
      ctx.closePath();
      ctx.fill();
    } else if (prop.kind === 'pine') {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(6, 7, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#14532D';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#166534';
      ctx.beginPath();
      ctx.arc(-2, -2, 11, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawStaticWorldProps(track: KartTrackDefinition): void {
    const g = this.add.graphics().setDepth(16);

    // Rampas
    for (const ramp of track.ramps) {
      const cos = Math.cos(ramp.angle);
      const sin = Math.sin(ramp.angle);
      const hw = ramp.width / 2;
      const hl = ramp.length / 2;
      g.save();
      g.translateCanvas(ramp.x, ramp.y);
      g.rotateCanvas(ramp.angle);
      g.fillStyle(0x000000, 0.35);
      g.fillRect(-hl + 5, -hw + 5, ramp.length, ramp.width);
      g.fillStyle(0xf59e0b, 1);
      g.fillRoundedRect(-hl, -hw, ramp.length, ramp.width, 6);
      g.fillStyle(0x0f172a, 0.85);
      for (let x = -hl + 12; x < hl - 6; x += 18) {
        g.fillTriangle(x, -hw + 10, x + 12, 0, x, hw - 10);
      }
      g.restore();
      void cos;
      void sin;
    }

    // Obstáculos físicos
    for (const obs of track.obstacles) {
      g.fillStyle(0x000000, 0.36);
      g.fillCircle(obs.x + 4, obs.y + 5, obs.radius);
      if (obs.kind === 'pylon') {
        g.fillStyle(0x0f172a, 1);
        g.fillCircle(obs.x, obs.y, obs.radius);
        g.lineStyle(3, 0xec4899, 1);
        g.strokeCircle(obs.x, obs.y, obs.radius - 2);
        g.fillStyle(0x38bdf8, 1);
        g.fillCircle(obs.x, obs.y, obs.radius * 0.42);
      } else if (obs.kind === 'log') {
        g.fillStyle(0x78350f, 1);
        g.fillCircle(obs.x, obs.y, obs.radius);
        g.fillStyle(0xb45309, 1);
        g.fillCircle(obs.x - 2, obs.y - 2, obs.radius * 0.68);
      } else {
        g.fillStyle(obs.kind === 'boulder' ? 0x57534e : 0x64748b, 1);
        g.fillCircle(obs.x, obs.y, obs.radius);
        g.fillStyle(0x94a3b8, 0.45);
        g.fillCircle(obs.x - 4, obs.y - 4, obs.radius * 0.52);
      }
    }
  }

  private drawTunnelRoofs(track: KartTrackDefinition): void {
    const tunnelGraphics = this.add.graphics().setDepth(45);
    for (const st of track.structures) {
      if (st.kind !== 'tunnel') continue;
      for (const s of track.samples) {
        if (s.progress < st.startProgress || s.progress > st.endProgress) continue;
        const hw = s.halfWidth + 14;
        tunnelGraphics.save();
        tunnelGraphics.translateCanvas(s.x, s.y);
        tunnelGraphics.rotateCanvas(Math.atan2(s.ty, s.tx));
        tunnelGraphics.fillStyle(
          track.id === 'ciudad-neon' ? 0x0f172a : 0x3f2e25,
          0.9,
        );
        tunnelGraphics.fillRect(-26, -hw, 52, hw * 2);
        tunnelGraphics.fillStyle(
          track.id === 'ciudad-neon' ? 0x38bdf8 : 0xd97706,
          0.68,
        );
        tunnelGraphics.fillRect(-26, -hw, 52, 7);
        tunnelGraphics.fillRect(-26, hw - 7, 52, 7);
        tunnelGraphics.restore();
      }
    }
  }

  private createItemBoxNodes(track: KartTrackDefinition): void {
    this.boxNodes.clear();
    for (const anchor of track.itemBoxes) {
      const c = this.add.container(anchor.x, anchor.y).setDepth(20);
      const glow = this.add.circle(0, 0, 26, 0xfacc15, 0.22);
      const cube = this.add.rectangle(0, 0, 32, 32, 0xf59e0b, 0.94).setStrokeStyle(3, 0xffffff);
      const q = this.add
        .text(0, 0, '?', {
          fontFamily: 'Outfit, sans-serif',
          fontSize: '21px',
          fontStyle: 'bold',
          color: '#090B10',
        })
        .setOrigin(0.5);
      c.add([glow, cube, q]);
      this.boxNodes.set(anchor.id, c);
    }
  }

  private drawAnimatedBoostPads(time: number): void {
    this.boostPadGraphics.clear();
    const pulse = 0.55 + Math.sin(time * 0.012) * 0.45;
    for (const pad of this.trackDef.boostPads) {
      this.boostPadGraphics.save();
      this.boostPadGraphics.translateCanvas(pad.x, pad.y);
      this.boostPadGraphics.rotateCanvas(pad.angle);
      this.boostPadGraphics.fillStyle(0x0f172a, 0.86);
      this.boostPadGraphics.fillRoundedRect(-pad.length / 2, -pad.width / 2, pad.length, pad.width, 8);
      this.boostPadGraphics.lineStyle(2.5, 0x38bdf8, 0.88);
      this.boostPadGraphics.strokeRoundedRect(-pad.length / 2, -pad.width / 2, pad.length, pad.width, 8);

      const step = pad.length / 3.8;
      for (let i = -1; i <= 1; i += 1) {
        const x = i * step;
        const alpha = ((Math.floor(time / 120) + i + 3) % 3) === 0 ? 1 : 0.45 * pulse + 0.25;
        this.boostPadGraphics.fillStyle(i === 1 ? 0xfacc15 : 0x38bdf8, alpha);
        this.boostPadGraphics.fillTriangle(
          x - 10,
          -pad.width * 0.34,
          x + 14,
          0,
          x - 10,
          pad.width * 0.34,
        );
      }
      this.boostPadGraphics.restore();
    }
  }

  private syncItemBoxNodes(frame: KartFrameState, time: number): void {
    for (const box of frame.itemBoxes) {
      const node = this.boxNodes.get(box.id);
      if (!node) continue;
      node.setVisible(box.active);
      if (box.active) {
        node.setRotation(Math.sin(time * 0.003) * 0.28);
        const bob = 1 + Math.sin(time * 0.006 + box.x * 0.01) * 0.08;
        node.setScale(bob);
      }
    }
  }

  private drawHazards(frame: KartFrameState, time: number): void {
    this.dynamicHazardGraphics.clear();
    for (const h of frame.hazards) {
      if (h.type === 'oil') {
        this.dynamicHazardGraphics.fillStyle(0x090b10, 0.92);
        this.dynamicHazardGraphics.fillEllipse(h.x, h.y, h.radius * 2.1, h.radius * 1.55);
        this.dynamicHazardGraphics.lineStyle(2.5, 0xa855f7, 0.8);
        this.dynamicHazardGraphics.strokeEllipse(h.x, h.y, h.radius * 2.0, h.radius * 1.45);
        this.dynamicHazardGraphics.fillStyle(0x9333ea, 0.35);
        this.dynamicHazardGraphics.fillCircle(h.x - 5, h.y - 3, h.radius * 0.42);
      } else {
        const pulseScale = 1 + Math.sin(time * 0.024) * 0.18;
        this.dynamicHazardGraphics.fillStyle(0xef4444, 0.32);
        this.dynamicHazardGraphics.fillCircle(h.x, h.y, h.radius * 1.7 * pulseScale);
        this.dynamicHazardGraphics.fillStyle(0xfef08a, 1);
        this.dynamicHazardGraphics.fillCircle(h.x, h.y, h.radius * 0.72);
        this.dynamicHazardGraphics.lineStyle(3, 0xef4444, 1);
        this.dynamicHazardGraphics.strokeCircle(h.x, h.y, h.radius * 1.15);
      }
    }
  }

  private syncKartNodes(karts: readonly KartEntitySnapshot[]): void {
    const activeIds = new Set(karts.map((k) => k.playerId));
    for (const [id, node] of this.kartNodes.entries()) {
      if (!activeIds.has(id)) {
        node.container.destroy();
        if (this.textures.exists(node.canvasTexKey)) {
          this.textures.remove(node.canvasTexKey);
        }
        this.kartNodes.delete(id);
      }
    }

    for (const kart of karts) {
      if (this.kartNodes.has(kart.playerId)) continue;

      const canvasTexKey = `kart-tex-${kart.playerId}-${Date.now()}`;
      const canvasEl = document.createElement('canvas');
      canvasEl.width = 160;
      canvasEl.height = 116;
      const canvasTex = this.textures.addCanvas(canvasTexKey, canvasEl);
      if (!canvasTex) continue;

      const shadow = this.add.ellipse(5, 7, 78, 44, 0x000000, 0.36);
      const sprite = this.add.image(0, 0, canvasTexKey);
      const shieldRing = this.add
        .circle(0, 0, 46, 0x06b6d4, 0.16)
        .setStrokeStyle(3.5, 0x67e8f9, 0.9)
        .setVisible(false);

      const nameText = this.add
        .text(0, -44, `#${kart.rank} ${kart.nickname}`, {
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#F8FAFC',
          backgroundColor: 'rgba(9, 11, 16, 0.82)',
          padding: { x: 7, y: 2.5 },
        })
        .setOrigin(0.5);

      const container = this.add
        .container(kart.x, kart.y, [shadow, sprite, shieldRing, nameText])
        .setDepth(25);

      const node: KartVisualNode = {
        playerId: kart.playerId,
        container,
        shadow,
        sprite,
        shieldRing,
        nameText,
        canvasTexKey,
        canvasEl,
        canvasTex,
        lastRenderKey: '',
        lastRefreshAt: 0,
        interpX: kart.x,
        interpY: kart.y,
        interpZ: kart.z,
        interpAngle: kart.angle,
        prevSpinMs: 0,
        prevBumpMs: 0,
        prevBoostMs: 0,
      };
      this.refreshKartSpriteTexture(node, kart, 0, true);
      this.kartNodes.set(kart.playerId, node);
    }
  }

  private refreshKartSpriteTexture(
    node: KartVisualNode,
    kart: KartEntitySnapshot,
    timeSec: number,
    force = false,
  ): void {
    const mood: DriverMood =
      kart.finished && kart.rank === 1
        ? 'win'
        : kart.spinMs > 0 || kart.bumpMs > 0
          ? 'hit'
          : kart.boostMs > 0
            ? 'boost'
            : 'normal';

    node.nameText.setText(`#${kart.rank} ${kart.nickname}`);
    node.nameText.setColor(kart.rank === 1 ? '#FACC15' : '#F8FAFC');

    const speedStep = Math.round(kart.speed / 55);
    const key = `${kart.vehicleId}:${kart.characterId}:${kart.kartColorId}:${kart.steerInput}:${kart.brakeInput ? 1 : 0}:${kart.drifting ? 1 : 0}:${speedStep}:${mood}`;
    const shouldAnimate =
      kart.throttleInput || kart.speed > 20 || kart.boostMs > 0 || mood === 'win' || mood === 'hit';
    const now = performance.now();

    if (!force && key === node.lastRenderKey && (!shouldAnimate || now - node.lastRefreshAt < 65)) {
      return;
    }

    node.lastRenderKey = key;
    node.lastRefreshAt = now;

    const ctx = node.canvasEl.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, node.canvasEl.width, node.canvasEl.height);
    ctx.save();
    ctx.translate(node.canvasEl.width / 2, node.canvasEl.height / 2);
    ctx.scale(1.42, 1.42);
    drawKartComposite(ctx, {
      vehicleId: kart.vehicleId,
      characterId: kart.characterId,
      colorId: kart.kartColorId,
      steer: kart.steerInput,
      throttle: kart.throttleInput,
      brake: kart.brakeInput,
      drifting: kart.drifting,
      speedRatio: Math.min(1.3, kart.speed / 540),
      mood,
      timeSec,
      withShadow: false,
    });
    ctx.restore();
    node.canvasTex.refresh();
  }

  private pushSkid(x1: number, y1: number, x2: number, y2: number): void {
    if (Math.hypot(x2 - x1, y2 - y1) > 45) return;
    this.skids.push({ x1, y1, x2, y2, alpha: 0.48 });
    if (this.skids.length > 260) {
      this.skids.shift();
    }
  }

  private stepAndDrawSkids(dt: number): void {
    this.skidGraphics.clear();
    for (let i = this.skids.length - 1; i >= 0; i -= 1) {
      const s = this.skids[i];
      s.alpha -= dt * 0.14;
      if (s.alpha <= 0.02) {
        this.skids.splice(i, 1);
        continue;
      }
      this.skidGraphics.lineStyle(3.5, 0x090b10, s.alpha);
      this.skidGraphics.lineBetween(s.x1, s.y1, s.x2, s.y2);
    }
  }

  private spawnBurst(x: number, y: number, color: number, count: number, speed: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 4 + Math.random() * 3,
        color,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.18,
      });
    }
  }

  private stepAndDrawParticles(dt: number): void {
    this.fxGraphics.clear();
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      this.fxGraphics.fillStyle(p.color, alpha);
      this.fxGraphics.fillCircle(p.x, p.y, p.size * (0.5 + alpha * 0.5));
    }
  }

  private drawSpeedLines(active: boolean, time: number): void {
    this.speedLinesGraphics.clear();
    if (!active) return;

    const w = this.scale.width;
    const h = this.scale.height;
    const cx = w / 2;
    const cy = h / 2;
    const count = 18;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + Math.sin(time * 0.005 + i) * 0.08;
      const r1 = Math.min(w, h) * 0.42;
      const r2 = Math.max(w, h) * 0.68;
      this.speedLinesGraphics.lineStyle(2, 0xfacc15, 0.24);
      this.speedLinesGraphics.lineBetween(
        cx + Math.cos(angle) * r1,
        cy + Math.sin(angle) * r1,
        cx + Math.cos(angle) * r2,
        cy + Math.sin(angle) * r2,
      );
    }
  }

  private updateDynamicCamera(frame: KartFrameState, dt: number): void {
    const cam = this.cameras.main;
    const viewW = Math.max(320, cam.width);
    const viewH = Math.max(240, cam.height);
    const track = this.trackDef;

    if (this.cameraMode === 'OVERVIEW' || frame.phase === 'TRACK_INTRO') {
      const fitZoom = Math.min(viewW / track.worldWidth, viewH / track.worldHeight) * 0.95;
      this.camX = Phaser.Math.Linear(this.camX, track.worldWidth / 2, Math.min(1, dt * 4));
      this.camY = Phaser.Math.Linear(this.camY, track.worldHeight / 2, Math.min(1, dt * 4));
      this.camZoom = Phaser.Math.Linear(this.camZoom, fitZoom, Math.min(1, dt * 4));
      cam.setZoom(this.camZoom);
      cam.centerOn(this.camX, this.camY);
      return;
    }

    const activeNodes = Array.from(this.kartNodes.values());
    if (activeNodes.length === 0) return;

    // Foco en un jugador específico con anticipación de curvas
    if (this.cameraMode !== 'AUTO_PACK') {
      const target = this.kartNodes.get(this.cameraMode);
      if (target) {
        const snap = frame.karts.find((k) => k.playerId === target.playerId);
        const leadX = target.interpX + (snap?.vx ?? 0) * 0.22;
        const leadY = target.interpY + (snap?.vy ?? 0) * 0.22;
        this.camX = Phaser.Math.Linear(this.camX, leadX, Math.min(1, dt * 6));
        this.camY = Phaser.Math.Linear(this.camY, leadY, Math.min(1, dt * 6));
        this.camZoom = Phaser.Math.Linear(this.camZoom, 0.98, Math.min(1, dt * 4));
        cam.setZoom(this.camZoom);
        cam.centerOn(this.camX, this.camY);
        return;
      }
    }

    // AUTO_PACK: mantener vehículos grandes y nítidos [0.66 .. 1.04] con anticipación de pelotón
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let sumVx = 0;
    let sumVy = 0;

    for (const n of activeNodes) {
      if (n.interpX < minX) minX = n.interpX;
      if (n.interpX > maxX) maxX = n.interpX;
      if (n.interpY < minY) minY = n.interpY;
      if (n.interpY > maxY) maxY = n.interpY;
      const snap = frame.karts.find((k) => k.playerId === n.playerId);
      if (snap) {
        sumVx += snap.vx;
        sumVy += snap.vy;
      }
    }

    const spanW = Math.max(460, maxX - minX + 520);
    const spanH = Math.max(340, maxY - minY + 420);
    const idealZoomAll = Math.min(viewW / spanW, viewH / spanH);

    if (idealZoomAll >= 0.66 || activeNodes.length === 1) {
      const avgVx = sumVx / activeNodes.length;
      const avgVy = sumVy / activeNodes.length;
      const targetZoom = Math.max(0.66, Math.min(1.04, idealZoomAll));
      this.camX = Phaser.Math.Linear(this.camX, (minX + maxX) / 2 + avgVx * 0.14, Math.min(1, dt * 5));
      this.camY = Phaser.Math.Linear(this.camY, (minY + maxY) / 2 + avgVy * 0.14, Math.min(1, dt * 5));
      this.camZoom = Phaser.Math.Linear(this.camZoom, targetZoom, Math.min(1, dt * 3.5));
    } else {
      // Seguir al líder + pelotón de punta (<=1050px) manteniendo zoom legible
      const leaderSnap = frame.karts.find((k) => k.rank === 1) ?? frame.karts[0];
      const leaderNode = leaderSnap ? this.kartNodes.get(leaderSnap.playerId) : activeNodes[0];
      if (leaderNode) {
        const packNodes = activeNodes.filter(
          (n) => Math.hypot(n.interpX - leaderNode.interpX, n.interpY - leaderNode.interpY) < 1050,
        );
        let pMinX = leaderNode.interpX;
        let pMaxX = leaderNode.interpX;
        let pMinY = leaderNode.interpY;
        let pMaxY = leaderNode.interpY;
        for (const p of packNodes) {
          pMinX = Math.min(pMinX, p.interpX);
          pMaxX = Math.max(pMaxX, p.interpX);
          pMinY = Math.min(pMinY, p.interpY);
          pMaxY = Math.max(pMaxY, p.interpY);
        }
        const packZoom = Math.max(
          0.68,
          Math.min(0.98, Math.min(viewW / (pMaxX - pMinX + 520), viewH / (pMaxY - pMinY + 420))),
        );
        const leadVx = leaderSnap?.vx ?? 0;
        const leadVy = leaderSnap?.vy ?? 0;
        this.camX = Phaser.Math.Linear(this.camX, (pMinX + pMaxX) / 2 + leadVx * 0.16, Math.min(1, dt * 5));
        this.camY = Phaser.Math.Linear(this.camY, (pMinY + pMaxY) / 2 + leadVy * 0.16, Math.min(1, dt * 5));
        this.camZoom = Phaser.Math.Linear(this.camZoom, packZoom, Math.min(1, dt * 3.5));
      }
    }

    cam.setZoom(this.camZoom);
    cam.centerOn(this.camX, this.camY);
  }

  private updateOffscreenIndicators(frame: KartFrameState): void {
    const cam = this.cameras.main;
    const viewW = Math.max(320, cam.width);
    const viewH = Math.max(240, cam.height);
    const showIndicators = frame.phase === 'RACING' && this.cameraMode !== 'OVERVIEW';

    const activeIds = new Set(frame.karts.map((k) => k.playerId));
    for (const [id, marker] of this.offscreenNodes.entries()) {
      if (!activeIds.has(id)) {
        marker.container.destroy();
        this.offscreenNodes.delete(id);
      }
    }

    for (const kart of frame.karts) {
      const node = this.kartNodes.get(kart.playerId);
      let marker = this.offscreenNodes.get(kart.playerId);
      if (!marker) {
        const bg = this.add.circle(0, 0, 14, hexToNum(kart.kartColorHex), 0.95).setStrokeStyle(2.5, 0xf8fafc, 0.95);
        const arrow = this.add.triangle(0, -18, 0, -8, -7, 4, 7, 4, 0xfacc15, 1);
        const rankText = this.add
          .text(0, 0, `${kart.rank}`, {
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#090B10',
          })
          .setOrigin(0.5);
        const container = this.add
          .container(0, 0, [arrow, bg, rankText])
          .setScrollFactor(0)
          .setDepth(65)
          .setVisible(false);
        marker = { container, bg, arrow, rankText };
        this.offscreenNodes.set(kart.playerId, marker);
      }

      if (!showIndicators || !node || !kart.connected) {
        marker.container.setVisible(false);
        continue;
      }

      const sx = (node.interpX - cam.worldView.x) * cam.zoom;
      const sy = (node.interpY - cam.worldView.y) * cam.zoom;

      if (sx >= -12 && sx <= viewW + 12 && sy >= -12 && sy <= viewH + 12) {
        marker.container.setVisible(false);
        continue;
      }

      const cx = viewW / 2;
      const cy = viewH / 2;
      const dx = sx - cx;
      const dy = sy - cy;
      const marginX = viewW / 2 - 34;
      const marginY = viewH / 2 - 34;
      const scaleX = Math.abs(dx) > 0.001 ? marginX / Math.abs(dx) : Infinity;
      const scaleY = Math.abs(dy) > 0.001 ? marginY / Math.abs(dy) : Infinity;
      const t = Math.min(scaleX, scaleY);

      const px = cx + dx * t;
      const py = cy + dy * t;
      const angle = Math.atan2(dy, dx);

      marker.bg.setFillStyle(hexToNum(kart.kartColorHex), 0.95);
      marker.rankText.setText(`${kart.rank}`);
      marker.arrow.setPosition(Math.cos(angle) * 18, Math.sin(angle) * 18);
      marker.arrow.setRotation(angle + Math.PI / 2);
      marker.container.setPosition(px, py).setVisible(true);
    }
  }

  private cleanupTexturesAndNodes(): void {
    for (const node of this.kartNodes.values()) {
      node.container.destroy();
      if (this.textures.exists(node.canvasTexKey)) {
        this.textures.remove(node.canvasTexKey);
      }
    }
    this.kartNodes.clear();
    for (const marker of this.offscreenNodes.values()) {
      marker.container.destroy();
    }
    this.offscreenNodes.clear();
    this.boxNodes.clear();
    if (this.trackTextureKey && this.textures.exists(this.trackTextureKey)) {
      this.textures.remove(this.trackTextureKey);
      this.trackTextureKey = '';
    }
    void this.hazardGraphics;
  }
}
