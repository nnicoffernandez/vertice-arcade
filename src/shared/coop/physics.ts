import {
  COOP_BOUNCE_VEL,
  COOP_COYOTE_SEC,
  COOP_GRAVITY,
  COOP_JUMP_BUFFER_SEC,
  COOP_JUMP_VEL,
  COOP_LADDER_SPEED,
  COOP_MOVE_SPEED,
  COOP_PLAYER_H,
  COOP_PLAYER_W,
  COOP_WORLD_H,
  COOP_WORLD_W,
  type CoopBlockSnapshot,
  type CoopButtonDef,
  type CoopButtonSnapshot,
  type CoopFrameState,
  type CoopGateDef,
  type CoopGateSnapshot,
  type CoopHazardSnapshot,
  type CoopInputState,
  type CoopKeySnapshot,
  type CoopLevelDefinition,
  type CoopPlatformDef,
  type CoopPlatformSnapshot,
  type CoopPlayerSnapshot,
  type CoopPushBlockDef,
  type CoopSoundEvent,
} from './types.ts';

interface RuntimePlayer {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  x: number;
  y: number;
  stepStartX: number;
  stepStartY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  onLadder: boolean;
  supportKind: 'none' | 'platform' | 'gate' | 'block' | 'player';
  supportId: string | null;
  coyoteTimer: number;
  jumpBufferTimer: number;
  ignoreJumpCut: boolean;
  alive: boolean;
  respawnTimer: number;
  inExit: boolean;
  animPhase: number;
  deaths: number;
  keysCollectedCount: number;
  doorEntriesCount: number;
}

interface RuntimePlatform {
  def: CoopPlatformDef;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  dx: number;
  dy: number;
  moveProgress: number;
  active: boolean;
  shaking: boolean;
  crumbleState: 'idle' | 'shaking' | 'gone';
  crumbleTimer: number;
}

interface RuntimeButton {
  def: CoopButtonDef;
  pressed: boolean;
  wasAnyPresserPresent: boolean;
  toggleActive: boolean;
  timedRemaining: number;
  currentWeight: number;
  effectiveRequired: number;
}

interface RuntimeGate {
  def: CoopGateDef;
  open: boolean;
}

interface RuntimeBlock {
  def: CoopPushBlockDef;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  grounded: boolean;
  supportKind: 'none' | 'platform' | 'gate' | 'block';
  supportId: string | null;
  effectiveRequiredPushers: number;
  activePushers: number;
}

interface RuntimeKey {
  id: string;
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  collected: boolean;
  carrierId: string | null;
}

interface RuntimeHazard {
  id: string;
  kind: 'spike' | 'patrol_saw';
  x: number;
  y: number;
  w: number;
  h: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  periodSec: number;
  phaseOffset: number;
}

interface RectBox {
  id: string;
  kind: 'platform' | 'gate' | 'block';
  x: number;
  y: number;
  w: number;
  h: number;
  oneway: boolean;
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export class CoopLevelSimulation {
  readonly level: CoopLevelDefinition;
  private players: RuntimePlayer[] = [];
  private platforms: RuntimePlatform[] = [];
  private buttons: RuntimeButton[] = [];
  private gates: RuntimeGate[] = [];
  private blocks: RuntimeBlock[] = [];
  private keys: RuntimeKey[] = [];
  private hazards: RuntimeHazard[] = [];

  private simTimeSec = 0;
  private levelElapsedSec = 0;
  private soundSeq = 0;
  private soundEvents: { seq: number; type: CoopSoundEvent }[] = [];
  private doorOpen = false;
  private cleared = false;

  constructor(
    level: CoopLevelDefinition,
    roster: readonly {
      playerId: string;
      nickname: string;
      colorHex: string;
      emblem: string;
      connected: boolean;
      deaths?: number;
      keysCollectedCount?: number;
      doorEntriesCount?: number;
    }[],
  ) {
    this.level = level;
    this.resetLevel(roster);
  }

  resetLevel(
    roster: readonly {
      playerId: string;
      nickname: string;
      colorHex: string;
      emblem: string;
      connected: boolean;
      deaths?: number;
      keysCollectedCount?: number;
      doorEntriesCount?: number;
    }[],
  ): void {
    this.simTimeSec = 0;
    this.levelElapsedSec = 0;
    this.cleared = false;
    this.doorOpen = this.level.keys.length === 0;
    this.soundEvents = [];

    this.platforms = this.level.platforms.map((def) => ({
      def,
      x: def.x,
      y: def.y,
      prevX: def.x,
      prevY: def.y,
      dx: 0,
      dy: 0,
      moveProgress: 0,
      active: true,
      shaking: false,
      crumbleState: 'idle',
      crumbleTimer: 0,
    }));

    this.buttons = this.level.buttons.map((def) => ({
      def,
      pressed: false,
      wasAnyPresserPresent: false,
      toggleActive: false,
      timedRemaining: 0,
      currentWeight: 0,
      effectiveRequired: 1,
    }));

    this.gates = this.level.gates.map((def) => ({
      def,
      open: Boolean(def.invert),
    }));

    this.blocks = this.level.blocks.map((def) => ({
      def,
      x: def.x,
      y: def.y,
      prevX: def.x,
      prevY: def.y,
      dx: 0,
      dy: 0,
      vx: 0,
      vy: 0,
      grounded: false,
      supportKind: 'none',
      supportId: null,
      effectiveRequiredPushers: Math.max(1, def.requiredPushers ?? 1),
      activePushers: 0,
    }));

    this.keys = this.level.keys.map((k) => ({
      id: k.id,
      homeX: k.x,
      homeY: k.y,
      x: k.x,
      y: k.y,
      collected: false,
      carrierId: null,
    }));

    this.hazards = this.level.hazards.map((h) => ({
      id: h.id,
      kind: h.kind,
      x: h.x,
      y: h.y,
      w: h.w,
      h: h.h,
      x1: h.x,
      y1: h.y,
      x2: h.x2 ?? h.x,
      y2: h.y2 ?? h.y,
      periodSec: h.periodSec ?? 3.2,
      phaseOffset: h.phaseOffset ?? 0,
    }));

    const spacing = this.level.spawn.spacing ?? 34;
    this.players = roster.map((r, idx) => {
      const pos = this.computeSpawnPos(idx, spacing);
      return {
        playerId: r.playerId,
        nickname: r.nickname,
        colorHex: r.colorHex,
        emblem: r.emblem,
        connected: r.connected,
        x: pos.x,
        y: pos.y,
        stepStartX: pos.x,
        stepStartY: pos.y,
        vx: 0,
        vy: 0,
        facing: 1,
        grounded: false,
        onLadder: false,
        supportKind: 'none',
        supportId: null,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        ignoreJumpCut: false,
        alive: true,
        respawnTimer: 0,
        inExit: false,
        animPhase: 0,
        deaths: r.deaths ?? 0,
        keysCollectedCount: r.keysCollectedCount ?? 0,
        doorEntriesCount: r.doorEntriesCount ?? 0,
      };
    });
  }

  syncConnectionState(
    roster: readonly {
      playerId: string;
      nickname: string;
      colorHex: string;
      emblem: string;
      connected: boolean;
    }[],
  ): void {
    const map = new Map(roster.map((r) => [r.playerId, r]));
    for (const p of this.players) {
      const info = map.get(p.playerId);
      if (info) {
        p.nickname = info.nickname;
        p.colorHex = info.colorHex;
        p.emblem = info.emblem;
        p.connected = info.connected;
        if (!p.connected) {
          this.dropCarriedKeys(p.playerId);
        }
      }
    }
  }

  isCleared(): boolean {
    return this.cleared;
  }

  getPlayerStats(): Map<
    string,
    { deaths: number; keysCollectedCount: number; doorEntriesCount: number }
  > {
    const res = new Map<
      string,
      { deaths: number; keysCollectedCount: number; doorEntriesCount: number }
    >();
    for (const p of this.players) {
      res.set(p.playerId, {
        deaths: p.deaths,
        keysCollectedCount: p.keysCollectedCount,
        doorEntriesCount: p.doorEntriesCount,
      });
    }
    return res;
  }

  step(dt: number, inputs: ReadonlyMap<string, CoopInputState>): { clearedNow: boolean } {
    if (this.cleared) {
      return { clearedNow: false };
    }

    this.simTimeSec += dt;
    this.levelElapsedSec += dt;

    const connectedCount = Math.max(1, this.players.filter((p) => p.connected).length);

    // 1. Actualizar plataformas móviles, frágiles, intermitentes y sierras patrulla
    this.updatePlatformsAndHazards(dt);

    // 2. Actualizar estado de botones y puertas/puentes
    this.updateButtonsAndGates(dt, connectedCount);

    // Capturar posición inicial del frame antes de desplazamientos por plataformas/cajas
    for (const p of this.players) {
      p.stepStartX = p.x;
      p.stepStartY = p.y;
    }

    // 3. Mover bloques y jugadores apoyados sobre plataformas móviles / cintas
    this.applyPlatformAndConveyorCarry(dt);

    // 4. Física de cajas empujables (con empuje cooperativo)
    this.updatePushBlocks(dt, inputs, connectedCount);

    // 5. Física de jugadores en orden bottom-up (el de abajo se mueve primero y arrastra la torre)
    this.updatePlayers(dt, inputs);

    // 6. Llaves, peligros y puerta de salida
    const clearedNow = this.updateKeysHazardsAndDoor();

    return { clearedNow };
  }

  getFrameState(matchId: string, levelIndex: number): CoopFrameState {
    const connectedPlayers = this.players.filter((p) => p.connected);
    const requiredDoor = Math.max(1, connectedPlayers.length);
    const insideDoor = connectedPlayers.filter((p) => p.alive && p.inExit).length;

    const recentSounds = this.soundEvents.slice(-12);

    return {
      matchId,
      levelIndex,
      simTimeMs: Math.round(this.simTimeSec * 1000),
      levelElapsedMs: Math.round(this.levelElapsedSec * 1000),
      doorOpen: this.doorOpen,
      playersInsideDoor: insideDoor,
      playersRequiredForDoor: requiredDoor,
      players: this.players.map<CoopPlayerSnapshot>((p) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        colorHex: p.colorHex,
        emblem: p.emblem,
        connected: p.connected,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        facing: p.facing,
        grounded: p.grounded,
        onLadder: p.onLadder,
        alive: p.alive,
        inExit: p.inExit,
        animPhase: Number(p.animPhase.toFixed(2)),
        carryingKeys: this.keys.filter((k) => k.collected && k.carrierId === p.playerId).length,
        deaths: p.deaths,
      })),
      platforms: this.platforms.map<CoopPlatformSnapshot>((pl) => ({
        id: pl.def.id,
        kind: pl.def.kind,
        x: Math.round(pl.x * 10) / 10,
        y: Math.round(pl.y * 10) / 10,
        w: pl.def.w,
        h: pl.def.h,
        active: pl.active,
        shaking: pl.shaking,
      })),
      buttons: this.buttons.map<CoopButtonSnapshot>((b) => ({
        id: b.def.id,
        pressed: b.pressed,
        currentWeight: b.currentWeight,
        effectiveRequired: b.effectiveRequired,
        timerRatio:
          b.def.mode === 'timed' && (b.def.timedDurationSec ?? 4) > 0
            ? Math.max(0, Math.min(1, b.timedRemaining / (b.def.timedDurationSec ?? 4)))
            : 0,
      })),
      gates: this.gates.map<CoopGateSnapshot>((g) => ({
        id: g.def.id,
        kind: g.def.kind,
        open: g.open,
      })),
      blocks: this.blocks.map<CoopBlockSnapshot>((bk) => ({
        id: bk.def.id,
        x: Math.round(bk.x * 10) / 10,
        y: Math.round(bk.y * 10) / 10,
        w: bk.def.w,
        h: bk.def.h,
        effectiveRequiredPushers: bk.effectiveRequiredPushers,
        activePushers: bk.activePushers,
      })),
      keys: this.keys.map<CoopKeySnapshot>((k) => ({
        id: k.id,
        x: Math.round(k.x * 10) / 10,
        y: Math.round(k.y * 10) / 10,
        collected: k.collected,
        carrierId: k.carrierId,
      })),
      hazards: this.hazards.map<CoopHazardSnapshot>((hz) => ({
        id: hz.id,
        kind: hz.kind,
        x: Math.round(hz.x * 10) / 10,
        y: Math.round(hz.y * 10) / 10,
        w: hz.w,
        h: hz.h,
      })),
      soundEvents: recentSounds,
    };
  }

  private computeSpawnPos(idx: number, spacing: number): { x: number; y: number } {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = Math.max(
      16,
      Math.min(COOP_WORLD_W - COOP_PLAYER_W - 16, this.level.spawn.x + col * spacing),
    );
    const y = this.level.spawn.y - row * (COOP_PLAYER_H + 8);
    return { x, y };
  }

  private emitSound(type: CoopSoundEvent): void {
    this.soundSeq += 1;
    this.soundEvents.push({ seq: this.soundSeq, type });
    if (this.soundEvents.length > 32) {
      this.soundEvents.shift();
    }
  }

  private updatePlatformsAndHazards(dt: number): void {
    for (const pl of this.platforms) {
      pl.prevX = pl.x;
      pl.prevY = pl.y;

      if (pl.def.kind === 'moving') {
        const x1 = pl.def.x;
        const y1 = pl.def.y;
        const x2 = pl.def.x2 ?? pl.def.x;
        const y2 = pl.def.y2 ?? pl.def.y;
        if (pl.def.triggerButtonId) {
          const btn = this.buttons.find((b) => b.def.id === pl.def.triggerButtonId);
          const target = btn?.pressed ? 1 : 0;
          const speed = 1 / Math.max(0.5, (pl.def.periodSec ?? 2.4) * 0.5);
          if (pl.moveProgress < target) {
            pl.moveProgress = Math.min(target, pl.moveProgress + speed * dt);
          } else if (pl.moveProgress > target) {
            pl.moveProgress = Math.max(target, pl.moveProgress - speed * dt);
          }
        } else {
          const omega = (Math.PI * 2) / Math.max(0.8, pl.def.periodSec ?? 4.0);
          const phase = this.simTimeSec * omega + (pl.def.phaseOffset ?? 0);
          pl.moveProgress = 0.5 - 0.5 * Math.cos(phase);
        }
        pl.x = x1 + (x2 - x1) * pl.moveProgress;
        pl.y = y1 + (y2 - y1) * pl.moveProgress;
      } else if (pl.def.kind === 'disappearing') {
        const onSec = pl.def.onSec ?? 2.0;
        const offSec = pl.def.offSec ?? 1.8;
        const cycle = Math.max(0.5, onSec + offSec);
        const phase = ((this.simTimeSec + (pl.def.phaseOffset ?? 0)) % cycle + cycle) % cycle;
        pl.active = phase < onSec;
        pl.shaking = pl.active && phase > onSec - 0.45;
      } else if (pl.def.kind === 'crumbling') {
        if (pl.crumbleState === 'idle') {
          const steppedOn = this.players.some(
            (p) => p.alive && p.grounded && p.supportKind === 'platform' && p.supportId === pl.def.id,
          );
          if (steppedOn) {
            pl.crumbleState = 'shaking';
            pl.crumbleTimer = pl.def.crumbleDelaySec ?? 0.65;
            pl.shaking = true;
          }
        } else if (pl.crumbleState === 'shaking') {
          pl.crumbleTimer -= dt;
          if (pl.crumbleTimer <= 0) {
            pl.crumbleState = 'gone';
            pl.crumbleTimer = pl.def.crumbleRespawnSec ?? 2.6;
            pl.active = false;
            pl.shaking = false;
          }
        } else if (pl.crumbleState === 'gone') {
          pl.crumbleTimer -= dt;
          if (pl.crumbleTimer <= 0) {
            pl.crumbleState = 'idle';
            pl.active = true;
            pl.shaking = false;
          }
        }
      }

      pl.dx = pl.x - pl.prevX;
      pl.dy = pl.y - pl.prevY;
    }

    for (const hz of this.hazards) {
      if (hz.kind === 'patrol_saw') {
        const omega = (Math.PI * 2) / Math.max(0.8, hz.periodSec);
        const alpha = 0.5 - 0.5 * Math.cos(this.simTimeSec * omega + hz.phaseOffset);
        hz.x = hz.x1 + (hz.x2 - hz.x1) * alpha;
        hz.y = hz.y1 + (hz.y2 - hz.y1) * alpha;
      }
    }
  }

  private updateButtonsAndGates(dt: number, connectedCount: number): void {
    for (const btn of this.buttons) {
      const reqBase = Math.max(1, btn.def.requiredWeight ?? 1);
      btn.effectiveRequired = Math.min(reqBase, connectedCount);

      let weight = 0;
      const hitPadY = 8;
      for (const p of this.players) {
        if (!p.alive || !p.connected) continue;
        if (
          rectsOverlap(
            p.x,
            p.y,
            COOP_PLAYER_W,
            COOP_PLAYER_H + 2,
            btn.def.x,
            btn.def.y - hitPadY,
            btn.def.w,
            btn.def.h + hitPadY,
          )
        ) {
          weight += 1;
        }
      }
      if (btn.def.acceptsCrates !== false) {
        for (const bk of this.blocks) {
          if (
            rectsOverlap(
              bk.x,
              bk.y,
              bk.def.w,
              bk.def.h + 2,
              btn.def.x,
              btn.def.y - hitPadY,
              btn.def.w,
              btn.def.h + hitPadY,
            )
          ) {
            weight += 1;
          }
        }
      }

      btn.currentWeight = weight;
      const thresholdMet = weight >= btn.effectiveRequired;
      const prevPressed = btn.pressed;

      if (btn.def.mode === 'hold') {
        btn.pressed = thresholdMet;
      } else if (btn.def.mode === 'toggle') {
        if (thresholdMet && !btn.wasAnyPresserPresent) {
          btn.toggleActive = !btn.toggleActive;
        }
        btn.wasAnyPresserPresent = thresholdMet;
        btn.pressed = btn.toggleActive;
      } else if (btn.def.mode === 'timed') {
        if (thresholdMet) {
          btn.timedRemaining = btn.def.timedDurationSec ?? 4.2;
        } else if (btn.timedRemaining > 0) {
          btn.timedRemaining = Math.max(0, btn.timedRemaining - dt);
        }
        btn.pressed = thresholdMet || btn.timedRemaining > 0;
      }

      if (btn.pressed && !prevPressed) {
        this.emitSound('button');
      }
    }

    for (const gate of this.gates) {
      const prevOpen = gate.open;
      const reqAll = gate.def.requireAllButtons ?? true;
      const linked = gate.def.linkedButtonIds
        .map((id) => this.buttons.find((b) => b.def.id === id))
        .filter((b): b is RuntimeButton => Boolean(b));

      let active = false;
      if (linked.length > 0) {
        active = reqAll ? linked.every((b) => b.pressed) : linked.some((b) => b.pressed);
      }
      gate.open = gate.def.invert ? !active : active;
      if (gate.open !== prevOpen) {
        this.emitSound('gate');
      }
    }
  }

  private getSolidBoxes(options?: {
    ignoreBlockId?: string;
    includeOneway?: boolean;
  }): RectBox[] {
    const boxes: RectBox[] = [];
    for (const pl of this.platforms) {
      if (!pl.active || pl.def.kind === 'ladder') continue;
      if (pl.def.kind === 'oneway' && !options?.includeOneway) continue;
      boxes.push({
        id: pl.def.id,
        kind: 'platform',
        x: pl.x,
        y: pl.y,
        w: pl.def.w,
        h: pl.def.h,
        oneway: pl.def.kind === 'oneway',
      });
    }
    for (const g of this.gates) {
      const isSolid = g.def.kind === 'gate' ? !g.open : g.open;
      if (!isSolid) continue;
      boxes.push({
        id: g.def.id,
        kind: 'gate',
        x: g.def.x,
        y: g.def.y,
        w: g.def.w,
        h: g.def.h,
        oneway: false,
      });
    }
    for (const bk of this.blocks) {
      if (bk.def.id === options?.ignoreBlockId) continue;
      boxes.push({
        id: bk.def.id,
        kind: 'block',
        x: bk.x,
        y: bk.y,
        w: bk.def.w,
        h: bk.def.h,
        oneway: false,
      });
    }
    return boxes;
  }

  private applyPlatformAndConveyorCarry(dt: number): void {
    // 1. Llevar bloques sobre plataformas móviles / cintas
    for (const bk of this.blocks) {
      if (!bk.grounded || bk.supportKind !== 'platform' || !bk.supportId) continue;
      const pl = this.platforms.find((p) => p.def.id === bk.supportId && p.active);
      if (!pl) continue;
      bk.x += pl.dx;
      bk.y += pl.dy;
      if (pl.def.kind === 'conveyor' && pl.def.conveyorSpeed) {
        bk.x += pl.def.conveyorSpeed * dt;
      }
      bk.x = Math.max(0, Math.min(COOP_WORLD_W - bk.def.w, bk.x));
    }

    // 2. Llevar jugadores que apoyan en plataformas móviles / cintas
    for (const p of this.players) {
      if (!p.alive || !p.grounded || p.supportKind !== 'platform' || !p.supportId) continue;
      const pl = this.platforms.find((item) => item.def.id === p.supportId && item.active);
      if (!pl) continue;
      p.x += pl.dx;
      p.y += pl.dy;
      if (pl.def.kind === 'conveyor' && pl.def.conveyorSpeed) {
        p.x += pl.def.conveyorSpeed * dt;
      }
      p.x = Math.max(0, Math.min(COOP_WORLD_W - COOP_PLAYER_W, p.x));
    }
  }

  private updatePushBlocks(
    dt: number,
    inputs: ReadonlyMap<string, CoopInputState>,
    connectedCount: number,
  ): void {
    for (const bk of this.blocks) {
      bk.prevX = bk.x;
      bk.prevY = bk.y;
      bk.effectiveRequiredPushers = Math.min(
        Math.max(1, bk.def.requiredPushers ?? 1),
        connectedCount,
      );

      const rightPushers = new Set<string>();
      const leftPushers = new Set<string>();

      for (const p of this.players) {
        if (!p.alive || !p.connected) continue;
        const inp = inputs.get(p.playerId);
        if (!inp) continue;
        const vOverlap = p.y + COOP_PLAYER_H > bk.y + 3 && p.y < bk.y + bk.def.h - 3;
        if (!vOverlap) continue;
        const nearLeft = Math.abs(p.x + COOP_PLAYER_W - bk.x) <= 5;
        const nearRight = Math.abs(p.x - (bk.x + bk.def.w)) <= 5;
        if (nearLeft && inp.right && !inp.left) {
          rightPushers.add(p.playerId);
        } else if (nearRight && inp.left && !inp.right) {
          leftPushers.add(p.playerId);
        }
      }

      // Cadena cooperativa: compañeros empujando en fila detrás del primero suman fuerza
      let expanded = true;
      while (expanded) {
        expanded = false;
        for (const p of this.players) {
          if (!p.alive || !p.connected) continue;
          const inp = inputs.get(p.playerId);
          if (!inp) continue;

          if (!rightPushers.has(p.playerId) && inp.right && !inp.left) {
            for (const otherId of rightPushers) {
              const other = this.players.find((pl) => pl.playerId === otherId);
              if (!other) continue;
              const vOv =
                Math.min(p.y + COOP_PLAYER_H, other.y + COOP_PLAYER_H) - Math.max(p.y, other.y) > 8;
              if (vOv && Math.abs(p.x + COOP_PLAYER_W - other.x) <= 6) {
                rightPushers.add(p.playerId);
                expanded = true;
                break;
              }
            }
          }

          if (!leftPushers.has(p.playerId) && inp.left && !inp.right) {
            for (const otherId of leftPushers) {
              const other = this.players.find((pl) => pl.playerId === otherId);
              if (!other) continue;
              const vOv =
                Math.min(p.y + COOP_PLAYER_H, other.y + COOP_PLAYER_H) - Math.max(p.y, other.y) > 8;
              if (vOv && Math.abs(p.x - (other.x + COOP_PLAYER_W)) <= 6) {
                leftPushers.add(p.playerId);
                expanded = true;
                break;
              }
            }
          }
        }
      }

      const pushRight = rightPushers.size;
      const pushLeft = leftPushers.size;

      let pushDir = 0;
      let activeCount = Math.max(pushRight, pushLeft);
      if (pushRight >= bk.effectiveRequiredPushers && pushRight > pushLeft) {
        pushDir = 1;
        activeCount = pushRight;
      } else if (pushLeft >= bk.effectiveRequiredPushers && pushLeft > pushRight) {
        pushDir = -1;
        activeCount = pushLeft;
      }
      bk.activePushers = activeCount;
      const pushSpeed = bk.effectiveRequiredPushers >= 2 ? 125 : 155;
      bk.vx = pushDir * pushSpeed;

      // X move
      bk.x += bk.vx * dt;
      if (bk.x < 0) {
        bk.x = 0;
        bk.vx = 0;
      } else if (bk.x + bk.def.w > COOP_WORLD_W) {
        bk.x = COOP_WORLD_W - bk.def.w;
        bk.vx = 0;
      }

      const solidX = this.getSolidBoxes({ ignoreBlockId: bk.def.id, includeOneway: false });
      for (const box of solidX) {
        if (rectsOverlap(bk.x, bk.y, bk.def.w, bk.def.h, box.x, box.y, box.w, box.h)) {
          if (bk.vx > 0) {
            bk.x = box.x - bk.def.w;
          } else if (bk.vx < 0) {
            bk.x = box.x + box.w;
          } else {
            const centerDiff = bk.x + bk.def.w * 0.5 - (box.x + box.w * 0.5);
            bk.x = centerDiff >= 0 ? box.x + box.w : box.x - bk.def.w;
          }
          bk.vx = 0;
        }
      }

      // Y move + gravedad
      const prevBottom = bk.y + bk.def.h;
      bk.vy = Math.min(820, bk.vy + COOP_GRAVITY * dt);
      bk.y += bk.vy * dt;
      bk.grounded = false;
      bk.supportKind = 'none';
      bk.supportId = null;

      const solidY = this.getSolidBoxes({ ignoreBlockId: bk.def.id, includeOneway: true });
      for (const box of solidY) {
        if (!rectsOverlap(bk.x, bk.y, bk.def.w, bk.def.h, box.x, box.y, box.w, box.h)) {
          continue;
        }
        if (box.oneway) {
          if (bk.vy >= 0 && prevBottom <= box.y + 8) {
            bk.y = box.y - bk.def.h;
            bk.vy = 0;
            bk.grounded = true;
            bk.supportKind = box.kind;
            bk.supportId = box.id;
          }
        } else if (bk.vy >= 0) {
          bk.y = box.y - bk.def.h;
          bk.vy = 0;
          bk.grounded = true;
          bk.supportKind = box.kind;
          bk.supportId = box.id;
        } else {
          bk.y = box.y + box.h;
          bk.vy = 0;
        }
      }

      // Si cae al vacío inferior, reubicar en posición inicial segura
      if (bk.y > COOP_WORLD_H + 80) {
        bk.x = bk.def.x;
        bk.y = bk.def.y;
        bk.vx = 0;
        bk.vy = 0;
      }

      bk.dx = bk.x - bk.prevX;
      bk.dy = bk.y - bk.prevY;

      // Arrastrar jugadores encima del bloque
      if (bk.dx !== 0 || bk.dy !== 0) {
        for (const p of this.players) {
          if (p.alive && p.grounded && p.supportKind === 'block' && p.supportId === bk.def.id) {
            p.x = Math.max(0, Math.min(COOP_WORLD_W - COOP_PLAYER_W, p.x + bk.dx));
            p.y += bk.dy;
          }
        }
      }
    }
  }

  private updatePlayers(dt: number, inputs: ReadonlyMap<string, CoopInputState>): void {
    // Respawn timers primero
    for (const p of this.players) {
      if (!p.alive) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          const idx = this.players.findIndex((item) => item.playerId === p.playerId);
          const pos = this.computeSpawnPos(Math.max(0, idx), this.level.spawn.spacing ?? 34);
          p.x = pos.x;
          p.y = pos.y;
          p.vx = 0;
          p.vy = 0;
          p.alive = true;
          p.grounded = false;
          p.onLadder = false;
          p.inExit = false;
          p.supportKind = 'none';
          p.supportId = null;
        }
      }
    }

    // Ordenar bottom-up (y mayor primero = quien está más abajo en la pantalla se resuelve primero y arrastra a su torre)
    const ordered = [...this.players]
      .filter((p) => p.alive)
      .sort((a, b) => b.y - a.y);

    const frameDeltaById = new Map<string, { dx: number; dy: number }>();

    for (const p of ordered) {
      // Si está parado sobre otro jugador que ya se movió en este paso, heredamos su desplazamiento total (incluye plataforma/cinta/bloque)
      if (p.grounded && p.supportKind === 'player' && p.supportId) {
        const carry = frameDeltaById.get(p.supportId);
        if (carry) {
          p.x = Math.max(0, Math.min(COOP_WORLD_W - COOP_PLAYER_W, p.x + carry.dx));
          p.y += carry.dy;
        }
      }

      const inp: CoopInputState = p.connected
        ? (inputs.get(p.playerId) ?? {
            left: false,
            right: false,
            up: false,
            down: false,
            jumpHeld: false,
            jumpQueued: false,
          })
        : {
            left: false,
            right: false,
            up: false,
            down: false,
            jumpHeld: false,
            jumpQueued: false,
          };

      const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (moveDir !== 0) {
        p.facing = moveDir > 0 ? 1 : -1;
        p.animPhase += dt * 11;
      }

      if (inp.jumpQueued) {
        p.jumpBufferTimer = COOP_JUMP_BUFFER_SEC;
        inp.jumpQueued = false;
      } else if (p.jumpBufferTimer > 0) {
        p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
      }

      if (p.grounded) {
        p.coyoteTimer = COOP_COYOTE_SEC;
      } else if (p.coyoteTimer > 0) {
        p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      }

      // Escaleras
      const touchingLadder = this.platforms.some(
        (pl) =>
          pl.active &&
          pl.def.kind === 'ladder' &&
          rectsOverlap(p.x + 4, p.y + 4, COOP_PLAYER_W - 8, COOP_PLAYER_H - 4, pl.x, pl.y, pl.def.w, pl.def.h),
      );
      if (touchingLadder && (inp.up || inp.down)) {
        p.onLadder = true;
        p.grounded = false;
        p.supportKind = 'none';
        p.supportId = null;
      } else if (!touchingLadder) {
        p.onLadder = false;
      }

      p.vx = moveDir * COOP_MOVE_SPEED;
      if (p.onLadder) {
        p.ignoreJumpCut = false;
        const climbDir = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
        p.vy = climbDir * COOP_LADDER_SPEED;
        if (p.jumpBufferTimer > 0) {
          p.onLadder = false;
          p.vy = COOP_JUMP_VEL;
          p.jumpBufferTimer = 0;
          this.emitSound('jump');
        }
      } else {
        if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
          p.vy = COOP_JUMP_VEL;
          p.grounded = false;
          p.supportKind = 'none';
          p.supportId = null;
          p.coyoteTimer = 0;
          p.jumpBufferTimer = 0;
          p.ignoreJumpCut = false;
          this.emitSound('jump');
        } else {
          if (p.vy >= 0 || p.grounded) {
            p.ignoreJumpCut = false;
          }
          // Salto variable ligero al soltar el botón subiendo (desactivado tras bounce_pad)
          if (!inp.jumpHeld && !p.ignoreJumpCut && p.vy < -180) {
            p.vy += COOP_GRAVITY * 1.45 * dt;
          }
          p.vy = Math.min(820, p.vy + COOP_GRAVITY * dt);
        }
      }

      // --- Paso horizontal (X) ---
      p.x += p.vx * dt;
      if (p.x < 0) {
        p.x = 0;
      } else if (p.x + COOP_PLAYER_W > COOP_WORLD_W) {
        p.x = COOP_WORLD_W - COOP_PLAYER_W;
      }

      const solidX = this.getSolidBoxes({ includeOneway: false });
      for (const box of solidX) {
        if (rectsOverlap(p.x, p.y, COOP_PLAYER_W, COOP_PLAYER_H, box.x, box.y, box.w, box.h)) {
          if (p.vx > 0) {
            p.x = box.x - COOP_PLAYER_W;
          } else if (p.vx < 0) {
            p.x = box.x + box.w;
          } else {
            const centerDiff = p.x + COOP_PLAYER_W * 0.5 - (box.x + box.w * 0.5);
            p.x = centerDiff >= 0 ? box.x + box.w : box.x - COOP_PLAYER_W;
          }
          p.vx = 0;
        }
      }

      // Colisión horizontal suave entre jugadores (desactivada si están en escalera, en puerta o desconectados)
      if (!p.onLadder && !p.inExit && p.connected) {
        for (const other of this.players) {
          if (
            other.playerId === p.playerId ||
            !other.alive ||
            !other.connected ||
            other.onLadder ||
            other.inExit ||
            (p.supportKind === 'player' && p.supportId === other.playerId) ||
            (other.supportKind === 'player' && other.supportId === p.playerId)
          ) {
            continue;
          }
          // Si alguno está parado encima de la cabeza del otro, no bloquear horizontalmente
          const verticalOverlap =
            Math.min(p.y + COOP_PLAYER_H, other.y + COOP_PLAYER_H) - Math.max(p.y, other.y);
          if (verticalOverlap <= 8) continue;

          if (
            rectsOverlap(
              p.x,
              p.y,
              COOP_PLAYER_W,
              COOP_PLAYER_H,
              other.x,
              other.y,
              COOP_PLAYER_W,
              COOP_PLAYER_H,
            )
          ) {
            const pCenter = p.x + COOP_PLAYER_W * 0.5;
            const oCenter = other.x + COOP_PLAYER_W * 0.5;
            if (pCenter < oCenter) {
              p.x = other.x - COOP_PLAYER_W;
            } else {
              p.x = other.x + COOP_PLAYER_W;
            }
            p.x = Math.max(0, Math.min(COOP_WORLD_W - COOP_PLAYER_W, p.x));
          }
        }
      }

      // --- Paso vertical (Y) ---
      const prevBottom = p.y + COOP_PLAYER_H;
      const wasGrounded = p.grounded;
      p.y += p.vy * dt;
      p.grounded = false;
      p.supportKind = 'none';
      p.supportId = null;

      const solidY = this.getSolidBoxes({ includeOneway: true });
      for (const box of solidY) {
        if (!rectsOverlap(p.x, p.y, COOP_PLAYER_W, COOP_PLAYER_H, box.x, box.y, box.w, box.h)) {
          continue;
        }
        if (box.oneway) {
          if (p.vy >= 0 && prevBottom <= box.y + 9 && !inp.down) {
            p.y = box.y - COOP_PLAYER_H;
            if (!wasGrounded && p.vy > 180) this.emitSound('land');
            p.vy = 0;
            p.grounded = true;
            p.supportKind = box.kind;
            p.supportId = box.id;
          }
        } else if (p.vy >= 0 && prevBottom <= box.y + 18) {
          p.y = box.y - COOP_PLAYER_H;
          if (!wasGrounded && p.vy > 180) this.emitSound('land');
          p.vy = 0;
          p.grounded = true;
          p.supportKind = box.kind;
          p.supportId = box.id;
        } else if (p.vy < 0 && p.y >= box.y + box.h - 18) {
          p.y = box.y + box.h;
          p.vy = 0;
        }
      }

      // Bounce pads
      for (const pl of this.platforms) {
        if (!pl.active || pl.def.kind !== 'bounce_pad') continue;
        if (
          rectsOverlap(
            p.x,
            p.y,
            COOP_PLAYER_W,
            COOP_PLAYER_H + 2,
            pl.x,
            pl.y - 4,
            pl.def.w,
            pl.def.h + 4,
          ) &&
          p.vy >= 0
        ) {
          p.y = pl.y - COOP_PLAYER_H;
          p.vy = pl.def.bounceVel ?? COOP_BOUNCE_VEL;
          p.ignoreJumpCut = true;
          p.grounded = false;
          p.supportKind = 'none';
          p.supportId = null;
          this.emitSound('bounce');
        }
      }

      // Apilamiento jugador-sobre-jugador (Stacking)
      if (p.vy >= 0 && !p.onLadder && p.connected) {
        for (const other of this.players) {
          if (other.playerId === p.playerId || !other.alive || !other.connected || other.inExit) continue;
          const horizOverlap =
            Math.min(p.x + COOP_PLAYER_W, other.x + COOP_PLAYER_W) - Math.max(p.x, other.x);
          if (horizOverlap < 5) continue;

          const newBottom = p.y + COOP_PLAYER_H;
          if (prevBottom <= other.y + 11 && newBottom >= other.y) {
            p.y = other.y - COOP_PLAYER_H;
            if (!wasGrounded && p.vy > 180) this.emitSound('land');
            p.vy = 0;
            p.grounded = true;
            p.supportKind = 'player';
            p.supportId = other.playerId;
          }
        }
      }

      frameDeltaById.set(p.playerId, {
        dx: p.x - p.stepStartX,
        dy: p.y - p.stepStartY,
      });
    }
  }

  private dropCarriedKeys(playerId: string): void {
    for (const k of this.keys) {
      if (k.collected && k.carrierId === playerId) {
        k.collected = false;
        k.carrierId = null;
        k.x = k.homeX;
        k.y = k.homeY;
      }
    }
  }

  private killPlayer(p: RuntimePlayer): void {
    if (!p.alive) return;
    p.alive = false;
    p.respawnTimer = 0.65;
    p.deaths += 1;
    p.inExit = false;
    this.dropCarriedKeys(p.playerId);
    this.emitSound('death');
  }

  private updateKeysHazardsAndDoor(): boolean {
    for (const p of this.players) {
      if (!p.alive) continue;

      // Caída fuera de mapa
      if (p.y > COOP_WORLD_H + 36) {
        this.killPlayer(p);
        continue;
      }

      // Pinchos y sierras (hitbox levemente generosa para que sea justa)
      const hitHazard = this.hazards.some((hz) =>
        rectsOverlap(
          p.x + 4,
          p.y + 4,
          COOP_PLAYER_W - 8,
          COOP_PLAYER_H - 6,
          hz.x + 3,
          hz.y + 3,
          Math.max(4, hz.w - 6),
          Math.max(4, hz.h - 6),
        ),
      );
      if (hitHazard) {
        this.killPlayer(p);
        continue;
      }

      // Recolección de llaves
      for (const k of this.keys) {
        if (k.collected) continue;
        if (rectsOverlap(p.x, p.y, COOP_PLAYER_W, COOP_PLAYER_H, k.x - 14, k.y - 14, 28, 28)) {
          k.collected = true;
          k.carrierId = p.playerId;
          p.keysCollectedCount += 1;
          this.emitSound('key');
        }
      }
    }

    // Posicionar llaves flotando sobre su portador
    for (const k of this.keys) {
      if (k.collected && k.carrierId) {
        const carrier = this.players.find((p) => p.playerId === k.carrierId && p.alive);
        if (carrier) {
          k.x = carrier.x + COOP_PLAYER_W * 0.5;
          k.y = carrier.y - 18;
        } else {
          k.collected = false;
          k.carrierId = null;
          k.x = k.homeX;
          k.y = k.homeY;
        }
      }
    }

    // Puerta de salida
    const allKeysCollected = this.keys.every((k) => k.collected);
    this.doorOpen = allKeysCollected;

    const door = this.level.exitDoor;
    const connectedPlayers = this.players.filter((p) => p.connected);
    for (const p of this.players) {
      if (!p.alive || !this.doorOpen) {
        p.inExit = false;
        continue;
      }
      const wasIn = p.inExit;
      p.inExit = rectsOverlap(
        p.x + 4,
        p.y + 4,
        COOP_PLAYER_W - 8,
        COOP_PLAYER_H - 4,
        door.x,
        door.y,
        door.w,
        door.h,
      );
      if (p.inExit && !wasIn) {
        p.doorEntriesCount += 1;
      }
    }

    if (
      this.doorOpen &&
      connectedPlayers.length > 0 &&
      connectedPlayers.every((p) => p.alive && p.inExit)
    ) {
      this.cleared = true;
      this.emitSound('clear');
      return true;
    }

    return false;
  }
}
