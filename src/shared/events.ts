import type {
  ControlInputPayload,
  PlayerControlSnapshot,
} from './controlSchemas.ts';
import type { CoopConfig, CoopFrameState, CoopPublicState } from './coop/types.ts';
import type {
  DrawCanvasActionPayload,
  DrawCanvasSyncPayload,
  DrawConfig,
  DrawPrivateState,
  DrawPublicState,
  DrawStrokeAppendBroadcast,
  DrawStrokeAppendPayload,
  DrawStrokeEndBroadcast,
  DrawStrokeEndPayload,
  DrawStrokeStartBroadcast,
  DrawStrokeStartPayload,
} from './draw/types.ts';
import type { GeoConfig, GeoPlayerPinState, GeoPublicState } from './geo/types.ts';
import type {
  Golf3DFrameState,
  Golf3DPublicState,
  GolfAimUpdatePayload,
  GolfConfig,
  GolfShootPayload,
} from './golf3d/types.ts';
import type {
  KartCharacterId,
  KartColorId,
  KartFrameState,
  KartPublicState,
  KartRaceConfig,
  KartVehicleId,
} from './karts/types.ts';
import type {
  Racing3DCaliperColorId,
  Racing3DColorId,
  Racing3DDecalId,
  Racing3DFrameState,
  Racing3DInputPayload,
  Racing3DPaintFinishId,
  Racing3DPublicState,
  Racing3DRaceConfig,
  Racing3DRimColorId,
  Racing3DRimStyleId,
  Racing3DSpoilerId,
  Racing3DVehicleId,
  Racing3DWindowTintId,
} from './racing3d/types.ts';
import type { TriviaConfig, TriviaPublicState } from './triviaTypes.ts';
import type { TournamentPublicState, TournamentScoringMode } from './tournament/types.ts';
import type { ControlLayoutType, Player, RoomState } from './types.ts';

export type ActionResult<T = void> =
  | (T extends void ? { ok: true } : { ok: true } & T)
  | { ok: false; error: string };

export type ReconnectErrorCode = 'EXPIRED' | 'ROOM_CLOSED' | 'ACTIVE_ELSEWHERE' | 'INVALID';

export type ReconnectResult =
  | { ok: true; room: RoomState; player: Player; sessionToken: string }
  | { ok: false; error: string; errorCode: ReconnectErrorCode };

export interface ClientToServerEvents {
  'room:create': (
    callback: (result: ActionResult<{ room: RoomState; tvToken: string }>) => void,
  ) => void;
  'room:reconnectHost': (
    payload: { code: string; tvToken: string },
    callback: (result: ActionResult<{ room: RoomState }>) => void,
  ) => void;
  'room:join': (
    payload: { code: string; nickname: string; colorId?: string; previousSessionToken?: string },
    callback: (result: ActionResult<{ room: RoomState; player: Player; sessionToken: string }>) => void,
  ) => void;
  'room:reconnectPlayer': (
    payload: {
      code: string;
      playerId: string;
      sessionToken: string;
      requireDisconnected?: boolean;
    },
    callback: (result: ReconnectResult) => void,
  ) => void;
  'room:leave': () => void;
  'room:close': () => void;
  'player:updateNickname': (
    payload: { nickname: string },
    callback: (result: ActionResult) => void,
  ) => void;
  'player:updateColor': (
    payload: { colorId: string },
    callback: (result: ActionResult) => void,
  ) => void;
  'host:selectGame': (
    payload: { gameId: string | null },
    callback: (result: ActionResult) => void,
  ) => void;
  'host:startGame': (
    payload: { gameId: string },
    callback: (result: ActionResult) => void,
  ) => void;
  'host:returnToLobby': (
    callback: (result: ActionResult) => void,
  ) => void;
  'host:transferHost': (
    payload: { targetPlayerId: string },
    callback: (result: ActionResult) => void,
  ) => void;
  'host:kickPlayer': (
    payload: { targetPlayerId: string },
    callback: (result: ActionResult) => void,
  ) => void;
  'host:setRoomLock': (
    payload: { locked: boolean },
    callback: (result: ActionResult) => void,
  ) => void;
  'host:closeRoom': (
    callback: (result: ActionResult) => void,
  ) => void;
  'host:setControlTestLayout': (
    payload: { layout: Exclude<ControlLayoutType, 'LOBBY_WAITING'> | null },
    callback: (result: ActionResult) => void,
  ) => void;
  'host:resetControlTestInputs': (
    callback: (result: ActionResult) => void,
  ) => void;
  'control:input': (payload: ControlInputPayload) => void;
  'trivia:updateConfig': (
    payload: Partial<TriviaConfig>,
    callback: (result: ActionResult) => void,
  ) => void;
  'trivia:startMatch': (
    callback: (result: ActionResult) => void,
  ) => void;
  'trivia:nextPhase': (
    callback: (result: ActionResult) => void,
  ) => void;
  'trivia:playAgain': (
    payload: { keepSettings?: boolean },
    callback: (result: ActionResult) => void,
  ) => void;
  'trivia:submitAnswer': (
    payload: { questionIndex: number; optionIndex: 0 | 1 | 2 | 3 },
    callback: (result: ActionResult) => void,
  ) => void;
  'karts:updateSetup': (
    payload: {
      characterId?: KartCharacterId;
      vehicleId?: KartVehicleId;
      kartColorId?: KartColorId;
      ready?: boolean;
    },
    callback: (result: ActionResult) => void,
  ) => void;
  'karts:updateConfig': (
    payload: Partial<KartRaceConfig>,
    callback: (result: ActionResult) => void,
  ) => void;
  'karts:startRace': (
    callback: (result: ActionResult) => void,
  ) => void;
  'karts:playAgain': (
    payload: { keepTrack?: boolean },
    callback: (result: ActionResult) => void,
  ) => void;
  'geo:updateConfig': (
    payload: Partial<GeoConfig>,
    callback: (result: ActionResult) => void,
  ) => void;
  'geo:startMatch': (
    callback: (result: ActionResult) => void,
  ) => void;
  'geo:placePin': (
    payload: { roundIndex: number; lat: number; lon: number },
    callback: (result: ActionResult<{ pin: GeoPlayerPinState }>) => void,
  ) => void;
  'geo:confirmAnswer': (
    payload: { roundIndex: number; lat?: number; lon?: number },
    callback: (result: ActionResult<{ pin: GeoPlayerPinState }>) => void,
  ) => void;
  'geo:nextPhase': (
    callback: (result: ActionResult) => void,
  ) => void;
  'geo:playAgain': (
    payload: { keepSettings?: boolean },
    callback: (result: ActionResult) => void,
  ) => void;
  'draw:updateConfig': (
    payload: Partial<DrawConfig>,
    callback: (result: ActionResult) => void,
  ) => void;
  'draw:startMatch': (
    callback: (result: ActionResult) => void,
  ) => void;
  'draw:chooseWord': (
    payload: { roundIndex: number; wordId: string },
    callback: (result: ActionResult) => void,
  ) => void;
  'draw:submitGuess': (
    payload: { roundIndex: number; guess: string },
    callback: (result: ActionResult<{ accepted?: boolean }>) => void,
  ) => void;
  'draw:strokeStart': (payload: DrawStrokeStartPayload) => void;
  'draw:strokeAppend': (payload: DrawStrokeAppendPayload) => void;
  'draw:strokeEnd': (payload: DrawStrokeEndPayload) => void;
  'draw:undo': (
    payload: DrawCanvasActionPayload,
    callback: (result: ActionResult) => void,
  ) => void;
  'draw:redo': (
    payload: DrawCanvasActionPayload,
    callback: (result: ActionResult) => void,
  ) => void;
  'draw:clear': (
    payload: DrawCanvasActionPayload,
    callback: (result: ActionResult) => void,
  ) => void;
  'draw:nextPhase': (
    callback: (result: ActionResult) => void,
  ) => void;
  'draw:playAgain': (
    payload: { keepSettings?: boolean },
    callback: (result: ActionResult) => void,
  ) => void;
  'racing3d:updateSetup': (
    payload: {
      vehicleId?: Racing3DVehicleId;
      colorId?: Racing3DColorId;
      finishId?: Racing3DPaintFinishId;
      rimStyleId?: Racing3DRimStyleId;
      rimColorId?: Racing3DRimColorId;
      caliperColorId?: Racing3DCaliperColorId;
      spoilerId?: Racing3DSpoilerId;
      decalId?: Racing3DDecalId;
      windowTintId?: Racing3DWindowTintId;
      ready?: boolean;
    },
    callback: (result: ActionResult) => void,
  ) => void;
  'racing3d:updateConfig': (
    payload: Partial<Racing3DRaceConfig>,
    callback: (result: ActionResult) => void,
  ) => void;
  'racing3d:startRace': (
    callback: (result: ActionResult) => void,
  ) => void;
  'racing3d:playAgain': (
    payload: { keepSettings?: boolean },
    callback: (result: ActionResult) => void,
  ) => void;
  'racing3d:input': (payload: Racing3DInputPayload) => void;
  'golf3d:updateConfig': (
    payload: Partial<GolfConfig>,
    callback: (result: ActionResult) => void,
  ) => void;
  'golf3d:startMatch': (callback: (result: ActionResult) => void) => void;
  'golf3d:updateAim': (payload: GolfAimUpdatePayload) => void;
  'golf3d:shoot': (
    payload: GolfShootPayload,
    callback: (result: ActionResult) => void,
  ) => void;
  'golf3d:nextPhase': (callback: (result: ActionResult) => void) => void;
  'golf3d:playAgain': (
    payload: { keepSettings?: boolean },
    callback: (result: ActionResult) => void,
  ) => void;
  'coop:updateConfig': (
    payload: Partial<CoopConfig>,
    callback: (result: ActionResult) => void,
  ) => void;
  'coop:startMatch': (callback: (result: ActionResult) => void) => void;
  'coop:input': (payload: {
    left: boolean;
    right: boolean;
    up: boolean;
    down: boolean;
    jump: boolean;
  }) => void;
  'coop:restartLevel': (callback: (result: ActionResult) => void) => void;
  'coop:skipLevel': (callback: (result: ActionResult) => void) => void;
  'coop:playAgain': (
    payload: { keepSettings?: boolean },
    callback: (result: ActionResult) => void,
  ) => void;
  'tournament:openBuilder': (
    payload: { name?: string; gameIds?: string[]; scoringMode?: TournamentScoringMode },
    callback: (result: ActionResult) => void,
  ) => void;
  'tournament:updateConfig': (
    payload: { name?: string; gameIds?: string[]; scoringMode?: TournamentScoringMode },
    callback: (result: ActionResult) => void,
  ) => void;
  'tournament:start': (callback: (result: ActionResult) => void) => void;
  'tournament:nextGame': (callback: (result: ActionResult) => void) => void;
  'tournament:finishEarly': (callback: (result: ActionResult) => void) => void;
  'tournament:close': (callback: (result: ActionResult) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (room: RoomState) => void;
  'room:closed': (payload: { reason: string }) => void;
  'room:kicked': (payload: { reason: string }) => void;
  'player:updated': (player: Player) => void;
  'session:replaced': (payload: { reason: string }) => void;
  'control:snapshot': (snapshots: PlayerControlSnapshot[]) => void;
  'trivia:state': (trivia: TriviaPublicState | null) => void;
  'karts:state': (karts: KartPublicState | null) => void;
  'karts:frame': (frame: KartFrameState) => void;
  'geo:state': (geo: GeoPublicState | null) => void;
  'geo:myPin': (pin: GeoPlayerPinState | null) => void;
  'draw:state': (draw: DrawPublicState | null) => void;
  'draw:privateState': (privateState: DrawPrivateState | null) => void;
  'draw:canvasSync': (sync: DrawCanvasSyncPayload) => void;
  'draw:strokeStart': (payload: DrawStrokeStartBroadcast) => void;
  'draw:strokeAppend': (payload: DrawStrokeAppendBroadcast) => void;
  'draw:strokeEnd': (payload: DrawStrokeEndBroadcast) => void;
  'racing3d:state': (racing3d: Racing3DPublicState | null) => void;
  'racing3d:frame': (frame: Racing3DFrameState) => void;
  'golf3d:state': (golf3d: Golf3DPublicState | null) => void;
  'golf3d:frame': (frame: Golf3DFrameState) => void;
  'coop:state': (coop: CoopPublicState | null) => void;
  'coop:frame': (frame: CoopFrameState) => void;
  'tournament:state': (tournament: TournamentPublicState | null) => void;
}
