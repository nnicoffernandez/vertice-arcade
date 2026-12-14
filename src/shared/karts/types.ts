export type KartVehicleId = 'velocista' | 'agil' | 'tanque' | 'equilibrado';

export type KartCharacterId =
  | 'fox'
  | 'cat'
  | 'rabbit'
  | 'bear'
  | 'raccoon'
  | 'panda'
  | 'dog'
  | 'penguin';

export type KartColorId =
  | 'red'
  | 'blue'
  | 'lime'
  | 'yellow'
  | 'orange'
  | 'violet'
  | 'pink'
  | 'cyan';

export type KartTrackId = 'costa-verde' | 'ciudad-neon' | 'montana-extrema';

export type KartItemId = 'nitro' | 'shield' | 'oil' | 'pulse';

export type KartMatchPhase = 'SETUP' | 'TRACK_INTRO' | 'COUNTDOWN' | 'RACING' | 'PODIUM';

export type KartLapCount = 2 | 3 | 4 | 5;

export interface KartRaceConfig {
  trackId: KartTrackId;
  laps: KartLapCount;
}

export const DEFAULT_KART_RACE_CONFIG: KartRaceConfig = {
  trackId: 'costa-verde',
  laps: 3,
};

export interface KartPlayerSetup {
  playerId: string;
  nickname: string;
  emblem: string;
  isHost: boolean;
  connected: boolean;
  characterId: KartCharacterId;
  vehicleId: KartVehicleId;
  kartColorId: KartColorId;
  kartColorHex: string;
  ready: boolean;
}

export interface KartEntitySnapshot {
  playerId: string;
  nickname: string;
  emblem: string;
  connected: boolean;
  characterId: KartCharacterId;
  vehicleId: KartVehicleId;
  kartColorId: KartColorId;
  kartColorHex: string;
  x: number;
  y: number;
  z: number;
  angle: number;
  vx: number;
  vy: number;
  speed: number;
  steerInput: -1 | 0 | 1;
  throttleInput: boolean;
  brakeInput: boolean;
  drifting: boolean;
  driftDir: -1 | 0 | 1;
  driftChargeTier: 0 | 1 | 2 | 3;
  boostMs: number;
  shieldMs: number;
  spinMs: number;
  bumpMs: number;
  offRoad: boolean;
  lap: number;
  checkpointIndex: number;
  rank: number;
  raceProgress: number;
  finished: boolean;
  finishTimeMs: number | null;
  bestLapMs: number | null;
  heldItem: KartItemId | null;
  itemsUsed: number;
  hitsLanded: number;
  driftBoosts: number;
}

export interface KartHazardSnapshot {
  id: string;
  type: 'oil' | 'pulse';
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  armed: boolean;
  ttlMs: number;
}

export interface KartItemBoxSnapshot {
  id: string;
  x: number;
  y: number;
  active: boolean;
}

export interface KartEventNotice {
  id: string;
  type: 'item' | 'hit' | 'shield' | 'lap' | 'finish' | 'boost';
  text: string;
  colorHex: string;
  createdAt: number;
}

export interface KartStandingRow {
  playerId: string;
  nickname: string;
  emblem: string;
  characterId: KartCharacterId;
  vehicleId: KartVehicleId;
  kartColorId: KartColorId;
  kartColorHex: string;
  rank: number;
  finished: boolean;
  finishTimeMs: number | null;
  gapMs: number | null;
  bestLapMs: number | null;
  lapReached: number;
  itemsUsed: number;
  hitsLanded: number;
  driftBoosts: number;
  connected: boolean;
}

export interface KartFrameState {
  matchId: string;
  tick: number;
  serverTime: number;
  phase: KartMatchPhase;
  phaseEndsAt: number | null;
  raceElapsedMs: number;
  finishGraceEndsAt: number | null;
  config: KartRaceConfig;
  karts: KartEntitySnapshot[];
  hazards: KartHazardSnapshot[];
  itemBoxes: KartItemBoxSnapshot[];
  recentEvents: KartEventNotice[];
}

export interface KartPublicState {
  matchId: string;
  phase: KartMatchPhase;
  serverNow: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  config: KartRaceConfig;
  setups: KartPlayerSetup[];
  standings: KartStandingRow[];
  allPlayersReady: boolean;
  readyCount: number;
  connectedCount: number;
  recentEvents: KartEventNotice[];
}
