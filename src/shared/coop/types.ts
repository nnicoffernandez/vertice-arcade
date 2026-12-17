export const COOP_WORLD_W = 1280;
export const COOP_WORLD_H = 720;

export const COOP_PLAYER_W = 28;
export const COOP_PLAYER_H = 38;

export const COOP_MOVE_SPEED = 240;
export const COOP_JUMP_VEL = -520;
export const COOP_GRAVITY = 1350;
export const COOP_BOUNCE_VEL = -760;
export const COOP_LADDER_SPEED = 180;
export const COOP_COYOTE_SEC = 0.095;
export const COOP_JUMP_BUFFER_SEC = 0.095;

export type CoopWorldThemeId =
  | 'meadow'
  | 'sky'
  | 'tower'
  | 'factory'
  | 'hazard'
  | 'mastery';

export type CoopMatchPhase =
  | 'SETUP'
  | 'LEVEL_INTRO'
  | 'PLAYING'
  | 'LEVEL_CLEAR'
  | 'PODIUM';

export type CoopPlatformKind =
  | 'solid'
  | 'oneway'
  | 'moving'
  | 'crumbling'
  | 'disappearing'
  | 'conveyor'
  | 'bounce_pad'
  | 'ladder';

export interface CoopPlatformDef {
  id: string;
  kind: CoopPlatformKind;
  x: number;
  y: number;
  w: number;
  h: number;
  x2?: number;
  y2?: number;
  periodSec?: number;
  phaseOffset?: number;
  triggerButtonId?: string;
  conveyorSpeed?: number;
  onSec?: number;
  offSec?: number;
  crumbleDelaySec?: number;
  crumbleRespawnSec?: number;
  bounceVel?: number;
}

export interface CoopButtonDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  mode: 'hold' | 'toggle' | 'timed';
  timedDurationSec?: number;
  requiredWeight?: number;
  acceptsCrates?: boolean;
  colorHex?: string;
}

export interface CoopGateDef {
  id: string;
  kind: 'gate' | 'bridge';
  x: number;
  y: number;
  w: number;
  h: number;
  linkedButtonIds: string[];
  requireAllButtons?: boolean;
  invert?: boolean;
  colorHex?: string;
}

export interface CoopPushBlockDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  requiredPushers?: number;
  colorHex?: string;
}

export interface CoopKeyDef {
  id: string;
  x: number;
  y: number;
}

export interface CoopHazardDef {
  id: string;
  kind: 'spike' | 'patrol_saw';
  x: number;
  y: number;
  w: number;
  h: number;
  x2?: number;
  y2?: number;
  periodSec?: number;
  phaseOffset?: number;
}

export interface CoopLevelDefinition {
  id: string;
  levelNumber: number; // 1..42
  worldIndex: number; // 1..6
  worldTheme: CoopWorldThemeId;
  worldName: string;
  name: string;
  hint: string;
  spawn: {
    x: number;
    y: number;
    spacing?: number;
  };
  exitDoor: {
    x: number;
    y: number;
    w: number;
    h: number;
  };
  platforms: CoopPlatformDef[];
  buttons: CoopButtonDef[];
  gates: CoopGateDef[];
  blocks: CoopPushBlockDef[];
  keys: CoopKeyDef[];
  hazards: CoopHazardDef[];
}

export interface CoopConfig {
  startWorld: 1 | 2 | 3 | 4 | 5 | 6;
  mode: 'full_campaign' | 'single_world';
}

export interface CoopInputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpQueued: boolean;
}

export interface CoopPlayerSnapshot {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  onLadder: boolean;
  alive: boolean;
  inExit: boolean;
  animPhase: number;
  carryingKeys: number;
  deaths: number;
}

export interface CoopPlatformSnapshot {
  id: string;
  kind: CoopPlatformKind;
  x: number;
  y: number;
  w: number;
  h: number;
  active: boolean; // false if crumbled/off
  shaking: boolean;
}

export interface CoopButtonSnapshot {
  id: string;
  pressed: boolean;
  currentWeight: number;
  effectiveRequired: number;
  timerRatio: number; // 0..1 for timed buttons
}

export interface CoopGateSnapshot {
  id: string;
  kind: 'gate' | 'bridge';
  open: boolean;
}

export interface CoopBlockSnapshot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  effectiveRequiredPushers: number;
  activePushers: number;
}

export interface CoopKeySnapshot {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  carrierId: string | null;
}

export interface CoopHazardSnapshot {
  id: string;
  kind: 'spike' | 'patrol_saw';
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CoopSoundEvent =
  | 'jump'
  | 'land'
  | 'button'
  | 'gate'
  | 'key'
  | 'bounce'
  | 'death'
  | 'clear';

export interface CoopFrameState {
  matchId: string;
  levelIndex: number;
  simTimeMs: number;
  levelElapsedMs: number;
  doorOpen: boolean;
  playersInsideDoor: number;
  playersRequiredForDoor: number;
  players: CoopPlayerSnapshot[];
  platforms: CoopPlatformSnapshot[];
  buttons: CoopButtonSnapshot[];
  gates: CoopGateSnapshot[];
  blocks: CoopBlockSnapshot[];
  keys: CoopKeySnapshot[];
  hazards: CoopHazardSnapshot[];
  soundEvents: { seq: number; type: CoopSoundEvent }[];
}

export interface CoopStandingRow {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  rank: number;
  levelsCleared: number;
  keysCollected: number;
  doorEntries: number;
  deaths: number;
  score: number;
}

export interface CoopPublicState {
  matchId: string;
  phase: CoopMatchPhase;
  config: CoopConfig;
  currentLevelNumber: number;
  currentWorldIndex: number;
  totalLevelsInRun: number;
  completedLevelsCount: number;
  totalRunElapsedMs: number;
  levelMeta: {
    id: string;
    levelNumber: number;
    worldIndex: number;
    worldTheme: CoopWorldThemeId;
    worldName: string;
    name: string;
    hint: string;
    keysTotal: number;
  };
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: {
    playerId: string;
    nickname: string;
    colorHex: string;
    emblem: string;
    connected: boolean;
    keysCollected: number;
    deaths: number;
    inExit: boolean;
  }[];
  standings: CoopStandingRow[];
}
