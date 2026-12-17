import type {
  CoopButtonDef,
  CoopGateDef,
  CoopHazardDef,
  CoopKeyDef,
  CoopPlatformDef,
  CoopPushBlockDef,
  CoopWorldThemeId,
} from './types.ts';

export interface CoopWorldMeta {
  worldIndex: 1 | 2 | 3 | 4 | 5 | 6;
  theme: CoopWorldThemeId;
  name: string;
  subtitle: string;
  bgTop: string;
  bgBottom: string;
  accentHex: string;
  solidHex: string;
  solidTopHex: string;
}

export const COOP_WORLD_CATALOG: readonly CoopWorldMeta[] = [
  {
    worldIndex: 1,
    theme: 'meadow',
    name: 'Pradera Cooperativa',
    subtitle: 'Primeros saltos, escaleras humanas y puentes compartidos',
    bgTop: '#0F2942',
    bgBottom: '#164E63',
    accentHex: '#34D399',
    solidHex: '#1E293B',
    solidTopHex: '#10B981',
  },
  {
    worldIndex: 2,
    theme: 'sky',
    name: 'Cumbres Celestes',
    subtitle: 'Ascensores, trampolines, nubes y llaves en las alturas',
    bgTop: '#1E1B4B',
    bgBottom: '#1D4ED8',
    accentHex: '#38BDF8',
    solidHex: '#334155',
    solidTopHex: '#38BDF8',
  },
  {
    worldIndex: 3,
    theme: 'tower',
    name: 'Torres y Acertijos',
    subtitle: 'Muros altos, bloques pesados e interruptores cruzados',
    bgTop: '#1F1638',
    bgBottom: '#4C1D95',
    accentHex: '#A78BFA',
    solidHex: '#27272A',
    solidTopHex: '#A78BFA',
  },
  {
    worldIndex: 4,
    theme: 'factory',
    name: 'Fábrica Mecánica',
    subtitle: 'Cintas transportadoras, pistones temporales y cargas pesadas',
    bgTop: '#18181B',
    bgBottom: '#3F2E1E',
    accentHex: '#F59E0B',
    solidHex: '#27272A',
    solidTopHex: '#F59E0B',
  },
  {
    worldIndex: 5,
    theme: 'hazard',
    name: 'Zona de Peligro',
    subtitle: 'Plataformas frágiles, ritmo intermitente y sierras en patrulla',
    bgTop: '#2A0A12',
    bgBottom: '#7F1D1D',
    accentHex: '#FB7185',
    solidHex: '#1C1917',
    solidTopHex: '#F43F5E',
  },
  {
    worldIndex: 6,
    theme: 'mastery',
    name: 'Maestría Cooperativa',
    subtitle: 'Desafíos finales combinando todas las mecánicas en equipo',
    bgTop: '#090D1F',
    bgBottom: '#064E3B',
    accentHex: '#FACC15',
    solidHex: '#0F172A',
    solidTopHex: '#FACC15',
  },
] as const;

export const solid = (
  id: string,
  x: number,
  y: number,
  w: number,
  h = 24,
): CoopPlatformDef => ({ id, kind: 'solid', x, y, w, h });

export const wall = (
  id: string,
  x: number,
  yTop: number,
  yBottom: number,
  w = 24,
): CoopPlatformDef => ({
  id,
  kind: 'solid',
  x,
  y: yTop,
  w,
  h: Math.max(12, yBottom - yTop),
});

export const oneway = (
  id: string,
  x: number,
  y: number,
  w: number,
  h = 16,
): CoopPlatformDef => ({ id, kind: 'oneway', x, y, w, h });

export const moving = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  x2: number,
  y2: number,
  opts?: { periodSec?: number; phaseOffset?: number; triggerButtonId?: string },
): CoopPlatformDef => ({
  id,
  kind: 'moving',
  x,
  y,
  w,
  h,
  x2,
  y2,
  periodSec: opts?.periodSec ?? 4.0,
  phaseOffset: opts?.phaseOffset ?? 0,
  triggerButtonId: opts?.triggerButtonId,
});

export const crumbling = (
  id: string,
  x: number,
  y: number,
  w: number,
  delaySec = 0.68,
  respawnSec = 2.4,
): CoopPlatformDef => ({
  id,
  kind: 'crumbling',
  x,
  y,
  w,
  h: 20,
  crumbleDelaySec: delaySec,
  crumbleRespawnSec: respawnSec,
});

export const disappearing = (
  id: string,
  x: number,
  y: number,
  w: number,
  onSec = 2.1,
  offSec = 1.7,
  phaseOffset = 0,
): CoopPlatformDef => ({
  id,
  kind: 'disappearing',
  x,
  y,
  w,
  h: 20,
  onSec,
  offSec,
  phaseOffset,
});

export const conveyor = (
  id: string,
  x: number,
  y: number,
  w: number,
  speed: number,
  h = 22,
): CoopPlatformDef => ({
  id,
  kind: 'conveyor',
  x,
  y,
  w,
  h,
  conveyorSpeed: speed,
});

export const bouncePad = (
  id: string,
  x: number,
  surfaceY: number,
  w = 64,
  bounceVel = -760,
): CoopPlatformDef => ({
  id,
  kind: 'bounce_pad',
  x,
  y: surfaceY - 14,
  w,
  h: 14,
  bounceVel,
});

export const ladder = (
  id: string,
  x: number,
  yTop: number,
  yBottom: number,
  w = 38,
): CoopPlatformDef => ({
  id,
  kind: 'ladder',
  x,
  y: yTop,
  w,
  h: Math.max(40, yBottom - yTop),
});

export const btn = (
  id: string,
  x: number,
  surfaceY: number,
  mode: 'hold' | 'toggle' | 'timed',
  opts?: {
    w?: number;
    requiredWeight?: number;
    timedDurationSec?: number;
    acceptsCrates?: boolean;
    colorHex?: string;
  },
): CoopButtonDef => ({
  id,
  x,
  y: surfaceY - 12,
  w: opts?.w ?? 52,
  h: 12,
  mode,
  requiredWeight: opts?.requiredWeight ?? 1,
  timedDurationSec: opts?.timedDurationSec ?? 4.5,
  acceptsCrates: opts?.acceptsCrates ?? true,
  colorHex: opts?.colorHex,
});

export const gate = (
  id: string,
  x: number,
  yTop: number,
  yBottom: number,
  linkedButtonIds: string[],
  opts?: { w?: number; requireAllButtons?: boolean; invert?: boolean; colorHex?: string },
): CoopGateDef => ({
  id,
  kind: 'gate',
  x,
  y: yTop,
  w: opts?.w ?? 24,
  h: Math.max(20, yBottom - yTop),
  linkedButtonIds,
  requireAllButtons: opts?.requireAllButtons ?? true,
  invert: opts?.invert,
  colorHex: opts?.colorHex,
});

export const bridge = (
  id: string,
  x: number,
  y: number,
  w: number,
  linkedButtonIds: string[],
  opts?: { h?: number; requireAllButtons?: boolean; invert?: boolean; colorHex?: string },
): CoopGateDef => ({
  id,
  kind: 'bridge',
  x,
  y,
  w,
  h: opts?.h ?? 18,
  linkedButtonIds,
  requireAllButtons: opts?.requireAllButtons ?? true,
  invert: opts?.invert,
  colorHex: opts?.colorHex,
});

export const crate = (
  id: string,
  x: number,
  surfaceY: number,
  requiredPushers = 1,
  size = 44,
  colorHex?: string,
): CoopPushBlockDef => ({
  id,
  x,
  y: surfaceY - size,
  w: size,
  h: size,
  requiredPushers,
  colorHex,
});

export const keyAt = (id: string, x: number, surfaceY: number, heightAbove = 30): CoopKeyDef => ({
  id,
  x,
  y: surfaceY - heightAbove,
});

export const spikes = (
  id: string,
  x: number,
  surfaceY: number,
  w: number,
): CoopHazardDef => ({
  id,
  kind: 'spike',
  x,
  y: surfaceY - 18,
  w,
  h: 18,
});

export const saw = (
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  periodSec = 3.2,
  phaseOffset = 0,
  size = 34,
): CoopHazardDef => ({
  id,
  kind: 'patrol_saw',
  x: x1,
  y: y1,
  w: size,
  h: size,
  x2,
  y2,
  periodSec,
  phaseOffset,
});

export const spawnOn = (x: number, surfaceY: number, spacing = 32) => ({
  x,
  y: surfaceY - 40,
  spacing,
});

export const doorOn = (x: number, surfaceY: number, w = 64, h = 76) => ({
  x,
  y: surfaceY - h,
  w,
  h,
});
