export type Racing3DVehicleId =
  | 'valkyrie-gt'
  | 'monza-s'
  | 'vortex-r8'
  | 'mustang-v8'
  | 'sakura-rs'
  | 'apex-rally'
  | 'hyperion-x'
  | 'endurance-lm';

export type Racing3DTrackId =
  | 'costa-del-sol'
  | 'metropolis-neon'
  | 'montana-extrema'
  | 'desierto-rojo'
  | 'isla-volcanica';

export type Racing3DColorId =
  | 'rojo-corsa'
  | 'azul-cobalto'
  | 'amarillo-solar'
  | 'verde-esmeralda'
  | 'naranja-magma'
  | 'violeta-neon'
  | 'blanco-perla'
  | 'grafito-mate'
  | 'cian-electrico'
  | 'magenta-turbo';

export type Racing3DRimColorId = 'cromo' | 'negro-mate' | 'dorado' | 'titanio' | 'bronce';

export type Racing3DDecalId = 'ninguna' | 'franja-doble' | 'lateral-gt' | 'numero-pro' | 'techo-oscuro';

export type Racing3DGraphicsQuality = 'bajo' | 'medio' | 'alto';

export type Racing3DLapCount = 2 | 3 | 4 | 5;

export type Racing3DMatchPhase = 'GARAGE' | 'TRACK_INTRO' | 'COUNTDOWN' | 'RACING' | 'PODIUM';

export type Racing3DSurfaceType =
  | 'asphalt'
  | 'coast_stone'
  | 'dirt'
  | 'sand'
  | 'snow_asphalt'
  | 'neon_grid'
  | 'volcanic';

export interface Racing3DInputPayload {
  steer: number; // -1 (izquierda) a +1 (derecha), continuo o discreto
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  turbo: boolean;
  recover: boolean;
  seq: number;
}

export interface Racing3DPlayerSetup {
  playerId: string;
  nickname: string;
  emblem: string;
  isHost: boolean;
  connected: boolean;
  vehicleId: Racing3DVehicleId;
  colorId: Racing3DColorId;
  colorHex: string;
  rimColorId: Racing3DRimColorId;
  decalId: Racing3DDecalId;
  ready: boolean;
}

export interface Racing3DRaceConfig {
  trackId: Racing3DTrackId;
  laps: Racing3DLapCount;
  graphicsQuality: Racing3DGraphicsQuality;
}

export const DEFAULT_RACING3D_CONFIG: Racing3DRaceConfig = {
  trackId: 'costa-del-sol',
  laps: 3,
  graphicsQuality: 'medio',
};

export interface Racing3DEventNotice {
  id: string;
  type: 'lap' | 'boost' | 'collision' | 'finish' | 'record' | 'recover';
  text: string;
  colorHex: string;
  createdAt: number;
}

export interface Racing3DCarSnapshot {
  playerId: string;
  nickname: string;
  connected: boolean;
  vehicleId: Racing3DVehicleId;
  colorId: Racing3DColorId;
  colorHex: string;
  rimColorId: Racing3DRimColorId;
  decalId: Racing3DDecalId;
  // Transformación 3D en el mundo (Y hacia arriba)
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number; // Radianes en plano XZ (0 = +Z, atan2(dx, dz))
  pitch: number; // Inclinación longitudinal (subida/bajada + cabeceo)
  roll: number; // Inclinación lateral (peralte + rolido en curva)
  steerAngle: number; // Ángulo visual de ruedas delanteras
  wheelSpin: number; // Rotación acumulada de ruedas
  suspOffset: number; // Compresión vertical de carrocería
  speed: number; // Velocidad escalar m/s
  speedKmh: number;
  forwardSpeed: number;
  grounded: boolean;
  braking: boolean;
  reversing: boolean;
  drifting: boolean;
  driftDir: -1 | 0 | 1;
  driftSlipAngle: number;
  driftTier: 0 | 1 | 2 | 3;
  turboActive: boolean;
  turboEnergy: number; // 0..100
  boostMs: number;
  bumpMs: number;
  offRoad: boolean;
  wrongWay: boolean;
  lap: number;
  bestLapMs: number | null;
  currentLapMs: number;
  rank: number;
  finished: boolean;
  finishTimeMs: number | null;
  trackProgress: number;
  driftBoosts: number;
  topSpeedKmh: number;
  distanceMeters: number;
}

export interface Racing3DFrameState {
  matchId: string;
  phase: Racing3DMatchPhase;
  tick: number;
  serverNow: number;
  raceElapsedMs: number;
  finishGraceEndsAt: number | null;
  cars: Racing3DCarSnapshot[];
  recentEvents: Racing3DEventNotice[];
}

export interface Racing3DStandingRow {
  playerId: string;
  nickname: string;
  emblem: string;
  vehicleId: Racing3DVehicleId;
  colorId: Racing3DColorId;
  colorHex: string;
  rimColorId: Racing3DRimColorId;
  decalId: Racing3DDecalId;
  rank: number;
  finished: boolean;
  finishTimeMs: number | null;
  gapMs: number | null;
  bestLapMs: number | null;
  lapReached: number;
  driftBoosts: number;
  topSpeedKmh: number;
  distanceMeters: number;
  connected: boolean;
}

export interface Racing3DPublicState {
  matchId: string;
  phase: Racing3DMatchPhase;
  serverNow: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  config: Racing3DRaceConfig;
  setups: Racing3DPlayerSetup[];
  standings: Racing3DStandingRow[];
  allPlayersReady: boolean;
  readyCount: number;
  connectedCount: number;
  recentEvents: Racing3DEventNotice[];
}

export interface Racing3DPlayerPersistentStats {
  playerKey: string;
  nickname: string;
  racesPlayed: number;
  wins: number;
  podiums: number;
  totalDriftBoosts: number;
  totalDistanceKm: number;
  bestSpeedKmh: number;
  bestLapByTrack: Partial<Record<Racing3DTrackId, number>>;
  updatedAt: number;
}
