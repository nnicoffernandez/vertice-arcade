import { COOP_WORLD_CATALOG } from '../../shared/coop/levelHelpers.ts';
import {
  COOP_PLAYER_H,
  COOP_PLAYER_W,
  COOP_WORLD_H,
  COOP_WORLD_W,
  type CoopFrameState,
  type CoopLevelDefinition,
} from '../../shared/coop/types.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface InterpPos {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
}

export class CoopRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private levelDef: CoopLevelDefinition;
  private frame: CoopFrameState | null = null;

  private playerInterp = new Map<string, InterpPos>();
  private blockInterp = new Map<string, InterpPos>();
  private platformInterp = new Map<string, InterpPos>();
  private hazardInterp = new Map<string, InterpPos>();
  private particles: Particle[] = [];

  private lastRafMs = performance.now();
  private rafId: number | null = null;
  private prevDoorOpen = false;
  private prevKeysCollected = new Set<string>();
  private prevDeaths = new Map<string, number>();

  constructor(canvas: HTMLCanvasElement, levelDef: CoopLevelDefinition) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el contexto 2D de Vértice Co-Op.');
    }
    this.ctx = ctx;
    this.levelDef = levelDef;
    this.resize();
    this.startLoop();
  }

  setLevel(levelDef: CoopLevelDefinition): void {
    if (this.levelDef.id !== levelDef.id) {
      this.levelDef = levelDef;
      this.playerInterp.clear();
      this.blockInterp.clear();
      this.platformInterp.clear();
      this.hazardInterp.clear();
      this.particles = [];
      this.prevDoorOpen = false;
      this.prevKeysCollected.clear();
      this.prevDeaths.clear();
    }
  }

  updateFrame(frame: CoopFrameState): void {
    this.frame = frame;

    for (const p of frame.players) {
      const existing = this.playerInterp.get(p.playerId);
      if (!existing || Math.hypot(p.x - existing.x, p.y - existing.y) > 150) {
        this.playerInterp.set(p.playerId, { x: p.x, y: p.y, targetX: p.x, targetY: p.y });
      } else {
        existing.targetX = p.x;
        existing.targetY = p.y;
      }

      const prevDeath = this.prevDeaths.get(p.playerId) ?? p.deaths;
      if (p.deaths > prevDeath) {
        this.spawnBurst(p.x + COOP_PLAYER_W * 0.5, p.y + COOP_PLAYER_H * 0.5, p.colorHex, 14);
      }
      this.prevDeaths.set(p.playerId, p.deaths);
    }

    for (const bk of frame.blocks) {
      const existing = this.blockInterp.get(bk.id);
      if (!existing) {
        this.blockInterp.set(bk.id, { x: bk.x, y: bk.y, targetX: bk.x, targetY: bk.y });
      } else {
        existing.targetX = bk.x;
        existing.targetY = bk.y;
      }
    }

    for (const pl of frame.platforms) {
      const existing = this.platformInterp.get(pl.id);
      if (!existing) {
        this.platformInterp.set(pl.id, { x: pl.x, y: pl.y, targetX: pl.x, targetY: pl.y });
      } else {
        existing.targetX = pl.x;
        existing.targetY = pl.y;
      }
    }

    for (const hz of frame.hazards) {
      const existing = this.hazardInterp.get(hz.id);
      if (!existing) {
        this.hazardInterp.set(hz.id, { x: hz.x, y: hz.y, targetX: hz.x, targetY: hz.y });
      } else {
        existing.targetX = hz.x;
        existing.targetY = hz.y;
      }
    }

    for (const k of frame.keys) {
      if (k.collected && !this.prevKeysCollected.has(k.id)) {
        this.prevKeysCollected.add(k.id);
        this.spawnBurst(k.x, k.y, '#FACC15', 18);
      } else if (!k.collected && this.prevKeysCollected.has(k.id)) {
        this.prevKeysCollected.delete(k.id);
      }
    }

    if (frame.doorOpen && !this.prevDoorOpen) {
      this.prevDoorOpen = true;
      const d = this.levelDef.exitDoor;
      this.spawnBurst(d.x + d.w * 0.5, d.y + d.h * 0.5, '#34D399', 22);
    } else if (!frame.doorOpen) {
      this.prevDoorOpen = false;
    }
  }

  triggerClearConfetti(): void {
    const d = this.levelDef.exitDoor;
    const colors = ['#FACC15', '#34D399', '#38BDF8', '#FB7185', '#A78BFA'];
    for (let i = 0; i < 42; i += 1) {
      this.particles.push({
        x: d.x + d.w * 0.5 + (Math.random() - 0.5) * 90,
        y: d.y + d.h * 0.3,
        vx: (Math.random() - 0.5) * 380,
        vy: -140 - Math.random() * 280,
        size: 5 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 1.4 + Math.random() * 0.6,
        gravity: 420,
      });
    }
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width * dpr));
    const h = Math.max(180, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const spd = 70 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 3.5 + Math.random() * 4,
        color,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        gravity: 340,
      });
    }
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastRafMs) / 1000));
      this.lastRafMs = nowMs;
      this.stepVisuals(dt);
      this.render(nowMs / 1000);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stepVisuals(dt: number): void {
    const blend = 1 - Math.exp(-26 * dt);
    const smoothMap = (map: Map<string, InterpPos>) => {
      for (const pos of map.values()) {
        pos.x += (pos.targetX - pos.x) * blend;
        pos.y += (pos.targetY - pos.y) * blend;
      }
    };
    smoothMap(this.playerInterp);
    smoothMap(this.blockInterp);
    smoothMap(this.platformInterp);
    smoothMap(this.hazardInterp);

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  private render(tSec: number): void {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    const worldMeta =
      COOP_WORLD_CATALOG.find((w) => w.worldIndex === this.levelDef.worldIndex) ??
      COOP_WORLD_CATALOG[0];

    // Letterbox escalado uniforme 16:9 (1280x720) centrado
    const scale = Math.min(cw / COOP_WORLD_W, ch / COOP_WORLD_H);
    const offsetX = (cw - COOP_WORLD_W * scale) * 0.5;
    const offsetY = (ch - COOP_WORLD_H * scale) * 0.5;

    ctx.fillStyle = '#070B12';
    ctx.fillRect(0, 0, cw, ch);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    ctx.beginPath();
    ctx.rect(0, 0, COOP_WORLD_W, COOP_WORLD_H);
    ctx.clip();

    // Fondo temático degradado + siluetas suaves sin ruido visual
    const grad = ctx.createLinearGradient(0, 0, 0, COOP_WORLD_H);
    grad.addColorStop(0, worldMeta.bgTop);
    grad.addColorStop(1, worldMeta.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, COOP_WORLD_W, COOP_WORLD_H);

    this.drawThemeBackdrop(ctx, worldMeta.theme, worldMeta.accentHex, tSec);
    this.drawMovingTracks(ctx);
    this.drawLadders(ctx);
    this.drawExitDoor(ctx, tSec);
    this.drawPlatforms(ctx, worldMeta.solidHex, worldMeta.solidTopHex, tSec);
    this.drawGatesAndBridges(ctx, worldMeta.accentHex);
    this.drawButtons(ctx);
    this.drawBlocks(ctx, worldMeta.accentHex);
    this.drawHazards(ctx, tSec);
    this.drawKeys(ctx, tSec);
    this.drawPlayers(ctx, tSec);
    this.drawParticles(ctx);

    ctx.restore();
  }

  private drawThemeBackdrop(
    ctx: CanvasRenderingContext2D,
    theme: string,
    accentHex: string,
    tSec: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    // Grilla sutil modular de 40px
    for (let x = 40; x < COOP_WORLD_W; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, COOP_WORLD_H);
      ctx.stroke();
    }
    for (let y = 40; y < COOP_WORLD_H; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(COOP_WORLD_W, y);
      ctx.stroke();
    }

    ctx.globalAlpha = 0.14;
    ctx.fillStyle = accentHex;
    if (theme === 'meadow' || theme === 'sky') {
      // Colinas / nubes suaves
      for (let i = 0; i < 4; i += 1) {
        const cx = ((i * 340 + tSec * 8) % (COOP_WORLD_W + 220)) - 110;
        const cy = theme === 'sky' ? 120 + (i % 2) * 75 : 510 + (i % 2) * 40;
        ctx.beginPath();
        ctx.roundRect(cx, cy, 170, 44, 22);
        ctx.fill();
      }
    } else if (theme === 'factory' || theme === 'tower') {
      // Engranajes de fondo
      for (let i = 0; i < 3; i += 1) {
        const cx = 220 + i * 420;
        const cy = 220 + (i % 2) * 110;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tSec * (i % 2 === 0 ? 0.25 : -0.22));
        ctx.beginPath();
        ctx.arc(0, 0, 74, 0, Math.PI * 2);
        ctx.lineWidth = 10;
        ctx.strokeStyle = accentHex;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawMovingTracks(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    for (const pl of this.levelDef.platforms) {
      if (pl.kind !== 'moving') continue;
      const x1 = pl.x + pl.w * 0.5;
      const y1 = pl.y + pl.h * 0.5;
      const x2 = (pl.x2 ?? pl.x) + pl.w * 0.5;
      const y2 = (pl.y2 ?? pl.y) + pl.h * 0.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    for (const hz of this.levelDef.hazards) {
      if (hz.kind !== 'patrol_saw') continue;
      const x1 = hz.x + hz.w * 0.5;
      const y1 = hz.y + hz.h * 0.5;
      const x2 = (hz.x2 ?? hz.x) + hz.w * 0.5;
      const y2 = (hz.y2 ?? hz.y) + hz.h * 0.5;
      ctx.strokeStyle = 'rgba(251,113,133,0.32)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLadders(ctx: CanvasRenderingContext2D): void {
    for (const pl of this.levelDef.platforms) {
      if (pl.kind !== 'ladder') continue;
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pl.x + 6, pl.y);
      ctx.lineTo(pl.x + 6, pl.y + pl.h);
      ctx.moveTo(pl.x + pl.w - 6, pl.y);
      ctx.lineTo(pl.x + pl.w - 6, pl.y + pl.h);
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.strokeStyle = '#FDE68A';
      for (let ry = pl.y + 16; ry < pl.y + pl.h - 6; ry += 22) {
        ctx.beginPath();
        ctx.moveTo(pl.x + 6, ry);
        ctx.lineTo(pl.x + pl.w - 6, ry);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawExitDoor(ctx: CanvasRenderingContext2D, tSec: number): void {
    const d = this.levelDef.exitDoor;
    const frame = this.frame;
    const open = frame ? frame.doorOpen : this.levelDef.keys.length === 0;
    const inside = frame?.playersInsideDoor ?? 0;
    const required = frame?.playersRequiredForDoor ?? 2;

    ctx.save();
    // Marco exterior de puerta
    ctx.fillStyle = open ? '#064E3B' : '#1E293B';
    ctx.strokeStyle = open ? '#34D399' : '#64748B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(d.x, d.y, d.w, d.h, [28, 28, 4, 4]);
    ctx.fill();
    ctx.stroke();

    if (open) {
      const pulse = 0.72 + Math.sin(tSec * 5) * 0.2;
      const portalGrad = ctx.createLinearGradient(d.x, d.y, d.x, d.y + d.h);
      portalGrad.addColorStop(0, `rgba(52, 211, 153, ${pulse})`);
      portalGrad.addColorStop(1, 'rgba(16, 185, 129, 0.35)');
      ctx.fillStyle = portalGrad;
      ctx.beginPath();
      ctx.roundRect(d.x + 7, d.y + 7, d.w - 14, d.h - 10, [22, 22, 2, 2]);
      ctx.fill();
    } else {
      // Cerradura con ícono de llave
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(d.x + 8, d.y + 8, d.w - 16, d.h - 12, [20, 20, 2, 2]);
      ctx.fill();

      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(d.x + d.w * 0.5, d.y + d.h * 0.45, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(d.x + d.w * 0.5 - 3, d.y + d.h * 0.45, 6, 14);
    }

    // Etiqueta clara arriba de la puerta
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = open ? '#A7F3D0' : '#CBD5E1';
    ctx.fillText(open ? `META ${inside}/${required}` : 'LLAVES', d.x + d.w * 0.5, d.y - 10);
    ctx.restore();
  }

  private drawPlatforms(
    ctx: CanvasRenderingContext2D,
    solidHex: string,
    solidTopHex: string,
    tSec: number,
  ): void {
    const snapMap = new Map(this.frame?.platforms.map((p) => [p.id, p]) ?? []);

    for (const def of this.levelDef.platforms) {
      if (def.kind === 'ladder') continue;
      const snap = snapMap.get(def.id);
      const active = snap ? snap.active : true;
      const shaking = snap ? snap.shaking : false;
      const interp = this.platformInterp.get(def.id);
      let x = interp ? interp.x : def.x;
      let y = interp ? interp.y : def.y;

      if (shaking) {
        x += Math.sin(tSec * 58) * 2.5;
        y += Math.cos(tSec * 46) * 1.5;
      }

      ctx.save();
      if (!active) {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, def.w, def.h);
        ctx.restore();
        continue;
      }

      if (def.kind === 'solid') {
        ctx.fillStyle = solidHex;
        ctx.beginPath();
        ctx.roundRect(x, y, def.w, def.h, 5);
        ctx.fill();
        ctx.fillStyle = solidTopHex;
        ctx.fillRect(x, y, def.w, Math.min(7, def.h));
      } else if (def.kind === 'oneway') {
        ctx.fillStyle = 'rgba(226,232,240,0.9)';
        ctx.beginPath();
        ctx.roundRect(x, y, def.w, def.h, 6);
        ctx.fill();
        ctx.fillStyle = solidTopHex;
        ctx.fillRect(x + 4, y + def.h - 4, def.w - 8, 4);
      } else if (def.kind === 'moving') {
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, def.w, def.h, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(x + 12, y + def.h * 0.5 - 2, def.w - 24, 4);
      } else if (def.kind === 'crumbling') {
        ctx.fillStyle = shaking ? '#991B1B' : '#475569';
        ctx.beginPath();
        ctx.roundRect(x, y, def.w, def.h, 4);
        ctx.fill();
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 2;
        // Grietas visibles
        ctx.beginPath();
        ctx.moveTo(x + def.w * 0.3, y);
        ctx.lineTo(x + def.w * 0.36, y + def.h * 0.6);
        ctx.moveTo(x + def.w * 0.7, y + def.h);
        ctx.lineTo(x + def.w * 0.64, y + def.h * 0.35);
        ctx.stroke();
      } else if (def.kind === 'disappearing') {
        ctx.globalAlpha = shaking ? (Math.sin(tSec * 40) > 0 ? 0.9 : 0.35) : 0.9;
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.roundRect(x, y, def.w, def.h, 6);
        ctx.fill();
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (def.kind === 'conveyor') {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.roundRect(x, y, def.w, def.h, 8);
        ctx.fill();
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Chevrons animados mostrando dirección de cinta
        const dir = (def.conveyorSpeed ?? 100) >= 0 ? 1 : -1;
        const shift = ((tSec * (def.conveyorSpeed ?? 100) * 0.6) % 28 + 28) % 28;
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 2.5;
        for (let cx = x + 10 + shift; cx < x + def.w - 10; cx += 28) {
          ctx.beginPath();
          ctx.moveTo(cx - dir * 5, y + 6);
          ctx.lineTo(cx + dir * 4, y + def.h * 0.5);
          ctx.lineTo(cx - dir * 5, y + def.h - 6);
          ctx.stroke();
        }
      } else if (def.kind === 'bounce_pad') {
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 4, y + 6, def.w - 8, def.h - 6);
        ctx.fillStyle = '#22D3EE';
        ctx.beginPath();
        ctx.roundRect(x, y, def.w, 8, 4);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawGatesAndBridges(ctx: CanvasRenderingContext2D, fallbackAccent: string): void {
    const snapMap = new Map(this.frame?.gates.map((g) => [g.id, g]) ?? []);
    for (const def of this.levelDef.gates) {
      const open = snapMap.get(def.id)?.open ?? Boolean(def.invert);
      const color = def.colorHex ?? fallbackAccent;
      ctx.save();
      if (def.kind === 'gate') {
        if (open) {
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.28;
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 2;
          ctx.strokeRect(def.x, def.y, def.w, def.h);
        } else {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(def.x, def.y, def.w, def.h, 4);
          ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          for (let ry = def.y + 12; ry < def.y + def.h - 8; ry += 18) {
            ctx.fillRect(def.x + 3, ry, def.w - 6, 4);
          }
        }
      } else {
        // bridge
        if (open) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(def.x, def.y, def.w, def.h, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(def.x + 4, def.y + 2, def.w - 8, 4);
        } else {
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.35;
          ctx.setLineDash([7, 6]);
          ctx.lineWidth = 2;
          ctx.strokeRect(def.x, def.y, def.w, def.h);
        }
      }
      ctx.restore();
    }
  }

  private drawButtons(ctx: CanvasRenderingContext2D): void {
    const snapMap = new Map(this.frame?.buttons.map((b) => [b.id, b]) ?? []);
    for (const def of this.levelDef.buttons) {
      const snap = snapMap.get(def.id);
      const pressed = snap?.pressed ?? false;
      const color = def.colorHex ?? '#F59E0B';
      const capH = pressed ? 4 : 9;

      ctx.save();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(def.x - 3, def.y + def.h - 4, def.w + 6, 5);

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(def.x, def.y + (def.h - capH), def.w, capH, [4, 4, 0, 0]);
      ctx.fill();

      if (def.mode === 'timed' && snap && snap.timerRatio > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(def.x, def.y - 6, def.w * snap.timerRatio, 3);
      }

      if (snap && snap.effectiveRequired > 1) {
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(
          `${snap.currentWeight}/${snap.effectiveRequired}`,
          def.x + def.w * 0.5,
          def.y - 8,
        );
      }
      ctx.restore();
    }
  }

  private drawBlocks(ctx: CanvasRenderingContext2D, accentHex: string): void {
    const snapMap = new Map(this.frame?.blocks.map((b) => [b.id, b]) ?? []);
    for (const def of this.levelDef.blocks) {
      const interp = this.blockInterp.get(def.id);
      const snap = snapMap.get(def.id);
      const x = interp ? interp.x : def.x;
      const y = interp ? interp.y : def.y;
      const req = snap?.effectiveRequiredPushers ?? (def.requiredPushers ?? 1);
      const color = def.colorHex ?? (req >= 2 ? accentHex : '#D97706');

      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, def.w, def.h, 6);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 4, y + 4, def.w - 8, def.h - 8);

      if (req >= 2) {
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#090B10';
        ctx.fillText(`${req}x`, x + def.w * 0.5, y + def.h * 0.5);
      }
      ctx.restore();
    }
  }

  private drawHazards(ctx: CanvasRenderingContext2D, tSec: number): void {
    for (const def of this.levelDef.hazards) {
      ctx.save();
      if (def.kind === 'spike') {
        const count = Math.max(1, Math.floor(def.w / 18));
        const step = def.w / count;
        ctx.fillStyle = '#F43F5E';
        ctx.strokeStyle = '#FFE4E6';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < count; i += 1) {
          const sx = def.x + i * step;
          ctx.beginPath();
          ctx.moveTo(sx + 1, def.y + def.h);
          ctx.lineTo(sx + step * 0.5, def.y);
          ctx.lineTo(sx + step - 1, def.y + def.h);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        const interp = this.hazardInterp.get(def.id);
        const x = interp ? interp.x : def.x;
        const y = interp ? interp.y : def.y;
        const cx = x + def.w * 0.5;
        const cy = y + def.h * 0.5;
        const r = Math.min(def.w, def.h) * 0.5;

        ctx.translate(cx, cy);
        ctx.rotate(tSec * 7.5);
        ctx.fillStyle = '#FB7185';
        const teeth = 8;
        ctx.beginPath();
        for (let i = 0; i < teeth * 2; i += 1) {
          const ang = (i * Math.PI) / teeth;
          const rad = i % 2 === 0 ? r : r * 0.68;
          if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawKeys(ctx: CanvasRenderingContext2D, tSec: number): void {
    const keys = this.frame?.keys ?? this.levelDef.keys.map((k) => ({ ...k, collected: false, carrierId: null }));
    for (const k of keys) {
      const bobY = k.collected ? 0 : Math.sin(tSec * 4.2) * 4;
      const kx = k.x;
      const ky = k.y + bobY;

      ctx.save();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.beginPath();
      ctx.arc(kx, ky, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FACC15';
      ctx.fillStyle = '#FEF08A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(kx - 5, ky, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(kx + 1, ky);
      ctx.lineTo(kx + 13, ky);
      ctx.lineTo(kx + 13, ky + 6);
      ctx.moveTo(kx + 8, ky);
      ctx.lineTo(kx + 8, ky + 5);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPlayers(ctx: CanvasRenderingContext2D, tSec: number): void {
    if (!this.frame) return;

    for (const p of this.frame.players) {
      if (!p.alive) continue;
      const interp = this.playerInterp.get(p.playerId);
      const x = interp ? interp.x : p.x;
      const y = interp ? interp.y : p.y;

      const moving = Math.abs(p.vx) > 20;
      const stretchY = !p.grounded ? (p.vy < 0 ? 1.07 : 0.94) : moving ? 1 + Math.sin(p.animPhase * 2) * 0.04 : 1;
      const stretchX = 2 - stretchY;

      ctx.save();
      ctx.globalAlpha = p.connected ? (p.inExit ? 0.7 : 1) : 0.45;
      const cx = x + COOP_PLAYER_W * 0.5;
      const bottomY = y + COOP_PLAYER_H;

      // Sombra ligera en pies
      if (p.grounded) {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(cx, bottomY, COOP_PLAYER_W * 0.46, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.translate(cx, bottomY);
      ctx.scale(stretchX, stretchY);

      // Patitas animadas
      const stride = p.grounded && moving ? Math.sin(p.animPhase * 1.4) * 5 : 0;
      ctx.fillStyle = p.colorHex;
      ctx.fillRect(-9 + stride, -6, 6, 6);
      ctx.fillRect(3 - stride, -6, 6, 6);

      // Cuerpo redondeado característico
      ctx.fillStyle = p.colorHex;
      ctx.strokeStyle = '#090B10';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-COOP_PLAYER_W * 0.5, -COOP_PLAYER_H, COOP_PLAYER_W, COOP_PLAYER_H - 4, 8);
      ctx.fill();
      ctx.stroke();

      // Ojos expresivos mirando hacia facing
      const blink = Math.sin(tSec * 2.1 + p.playerId.charCodeAt(0)) > 0.97;
      const eyeOffsetX = p.facing * 4;
      ctx.fillStyle = '#090B10';
      if (blink) {
        ctx.fillRect(eyeOffsetX - 6, -COOP_PLAYER_H + 13, 4, 2);
        ctx.fillRect(eyeOffsetX + 2, -COOP_PLAYER_H + 13, 4, 2);
      } else {
        ctx.beginPath();
        ctx.arc(eyeOffsetX - 4, -COOP_PLAYER_H + 13, 2.8, 0, Math.PI * 2);
        ctx.arc(eyeOffsetX + 4, -COOP_PLAYER_H + 13, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Nombre corto encima
      ctx.save();
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      const nameY = p.carryingKeys > 0 ? y - 34 : y - 8;
      ctx.fillText(p.nickname.slice(0, 10), x + COOP_PLAYER_W * 0.5, nameY);
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const pt of this.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
      ctx.restore();
    }
  }
}
