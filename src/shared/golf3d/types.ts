export type GolfThemeId =
  | 'park'
  | 'tropical'
  | 'factory'
  | 'ice'
  | 'volcanic'
  | 'futuristic'
  | 'castle'
  | 'toy';

export type GolfDifficultyId = 'facil' | 'intermedio' | 'dificil' | 'experto';

export type GolfMatchPhase =
  | 'SETUP'
  | 'HOLE_INTRO'
  | 'AIMING'
  | 'SHOT_IN_FLIGHT'
  | 'HOLE_RESULTS'
  | 'PODIUM';

export type GolfSurfaceType =
  | 'green'
  | 'ice'
  | 'rough'
  | 'sand'
  | 'conveyor'
  | 'boost'
  | 'bridge'
  | 'wood';

export interface GolfVec3 {
  x: number;
  y: number;
  z: number;
}

export interface GolfDeckSegment {
  id: string;
  x: number;
  z: number;
  width: number;
  length: number;
  yaw: number;
  yStart: number;
  yEnd: number;
  thickness?: number;
  surfaceType: GolfSurfaceType;
  conveyorDirYaw?: number;
  conveyorSpeed?: number;
  boostSpeed?: number;
  walls?: {
    left?: boolean;
    right?: boolean;
    start?: boolean;
    end?: boolean;
    height?: number;
    restitution?: number;
  };
}

export interface GolfWallSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  yBottom: number;
  yTop: number;
  thickness?: number;
  restitution?: number;
  colorHex?: string;
}

export interface GolfBumperCylinder {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  restitution?: number;
  boostSpeed?: number;
  colorHex?: string;
}

export interface GolfHazardZone {
  id: string;
  kind: 'water' | 'lava' | 'void';
  x: number;
  y: number;
  z: number;
  width: number;
  length: number;
  yaw?: number;
}

export interface GolfTunnelSegment {
  id: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  length: number;
  yaw: number;
  colorHex?: string;
}

export type GolfDynamicObstacle =
  | {
      id: string;
      kind: 'windmill';
      x: number;
      y: number;
      z: number;
      yaw: number;
      towerWidth: number;
      towerHeight: number;
      pivotHeight: number;
      bladeLength: number;
      bladeWidth: number;
      speedRad: number;
      phaseOffset: number;
    }
  | {
      id: string;
      kind: 'spinner';
      x: number;
      y: number;
      z: number;
      armLength: number;
      armWidth: number;
      height: number;
      arms: 2 | 4;
      speedRad: number;
      phaseOffset: number;
    }
  | {
      id: string;
      kind: 'barrier';
      x: number;
      y: number;
      z: number;
      yaw: number;
      slideDist: number;
      width: number;
      height: number;
      depth: number;
      periodSec: number;
      phaseOffset: number;
    }
  | {
      id: string;
      kind: 'pendulum';
      x: number;
      y: number;
      z: number;
      pivotHeight: number;
      armLength: number;
      headRadius: number;
      swingAxisYaw: number;
      maxAngleRad: number;
      periodSec: number;
      phaseOffset: number;
    }
  | {
      id: string;
      kind: 'pusher';
      x: number;
      y: number;
      z: number;
      dirYaw: number;
      strokeDist: number;
      width: number;
      height: number;
      depth: number;
      periodSec: number;
      phaseOffset: number;
    }
  | {
      id: string;
      kind: 'moving_platform';
      x1: number;
      y1: number;
      z1: number;
      x2: number;
      y2: number;
      z2: number;
      width: number;
      length: number;
      yaw: number;
      periodSec: number;
      phaseOffset: number;
    };

export type GolfSpecialElement =
  | {
      id: string;
      kind: 'cannon';
      x: number;
      y: number;
      z: number;
      captureRadius: number;
      aimYaw: number;
      launchPitch: number;
      launchSpeed: number;
    }
  | {
      id: string;
      kind: 'fan';
      x: number;
      y: number;
      z: number;
      width: number;
      length: number;
      height: number;
      yaw: number;
      windAccel: number;
    }
  | {
      id: string;
      kind: 'bounce_pad';
      x: number;
      y: number;
      z: number;
      radius: number;
      launchVy: number;
      boostHoriz: number;
    };

export interface GolfSceneryProp {
  kind:
    | 'tree'
    | 'palm'
    | 'pine'
    | 'rock'
    | 'crystal'
    | 'gear'
    | 'tower'
    | 'neon_arch'
    | 'toy_block'
    | 'volcano_spire'
    | 'lantern'
    | 'bush';
  x: number;
  y: number;
  z: number;
  scale?: number;
  yaw?: number;
  colorHex?: string;
}

export interface GolfHoleDefinition {
  id: string;
  orderHint: number;
  name: string;
  theme: GolfThemeId;
  difficulty: GolfDifficultyId;
  par: number;
  description: string;
  tee: GolfVec3;
  cup: {
    x: number;
    y: number;
    z: number;
    radius: number;
  };
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    killY: number;
  };
  decks: GolfDeckSegment[];
  walls: GolfWallSegment[];
  bumpers: GolfBumperCylinder[];
  hazards: GolfHazardZone[];
  tunnels: GolfTunnelSegment[];
  dynamicObstacles: GolfDynamicObstacle[];
  specials: GolfSpecialElement[];
  props: GolfSceneryProp[];
}

export interface GolfConfig {
  holeCount: 4 | 6 | 8 | 10;
  themeFilter: 'all' | GolfThemeId;
  maxStrokes: 8 | 10 | 12;
  turnTimeoutSec: 35 | 45 | 60;
  showTrajectoryHint: boolean;
}

export interface GolfPlayerState {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  strokesCurrentHole: number;
  totalStrokes: number;
  relativeToPar: number;
  holeStrokes: (number | null)[];
  holedCurrent: boolean;
  holeOrder: number | null;
  distanceToCup: number;
  rank: number;
}

export interface GolfStandingRow {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  rank: number;
  totalStrokes: number;
  relativeToPar: number;
  holesCompleted: number;
  holeStrokes: (number | null)[];
}

export interface GolfBallSnapshot {
  playerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  holed: boolean;
  inCannon: boolean;
  outOfBoundsFlash: boolean;
  lastImpactType: 'none' | 'putt' | 'wall' | 'bumper' | 'cannon' | 'water' | 'cup' | 'bounce';
  impactSeq: number;
}

export interface Golf3DFrameState {
  matchId: string;
  holeIndex: number;
  simTimeMs: number;
  serverTimestamp: number;
  activePlayerId: string | null;
  previewAimYaw: number;
  previewPower: number;
  balls: GolfBallSnapshot[];
}

export interface Golf3DPublicState {
  matchId: string;
  phase: GolfMatchPhase;
  config: GolfConfig;
  playlist: {
    id: string;
    name: string;
    theme: GolfThemeId;
    difficulty: GolfDifficultyId;
    par: number;
    description: string;
  }[];
  currentHoleIndex: number;
  totalHoles: number;
  totalPar: number;
  activePlayerId: string | null;
  turnNumber: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: GolfPlayerState[];
  standings: GolfStandingRow[];
  lastShotSummary: {
    playerId: string;
    nickname: string;
    strokeNumber: number;
    outcome: 'settled' | 'holed' | 'hazard' | 'max_strokes';
  } | null;
}

export interface GolfAimUpdatePayload {
  aimYaw: number;
  power: number;
}

export interface GolfShootPayload {
  aimYaw: number;
  power: number;
}
