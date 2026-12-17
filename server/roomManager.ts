import crypto from 'node:crypto';
import type {
  ControlInputPayload,
  PlayerControlSnapshot,
} from '../src/shared/controlSchemas.ts';
import type { CoopConfig, CoopFrameState, CoopPublicState } from '../src/shared/coop/types.ts';
import type { ReconnectErrorCode } from '../src/shared/events.ts';
import { getGameById } from '../src/shared/gameRegistry.ts';
import type {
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
} from '../src/shared/draw/types.ts';
import type { GeoConfig, GeoPlayerPinState, GeoPublicState } from '../src/shared/geo/types.ts';
import type {
  Golf3DFrameState,
  Golf3DPublicState,
  GolfAimUpdatePayload,
  GolfConfig,
  GolfShootPayload,
} from '../src/shared/golf3d/types.ts';
import type {
  KartCharacterId,
  KartColorId,
  KartFrameState,
  KartPublicState,
  KartRaceConfig,
  KartVehicleId,
} from '../src/shared/karts/types.ts';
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
} from '../src/shared/racing3d/types.ts';
import type { TriviaConfig, TriviaPublicState } from '../src/shared/triviaTypes.ts';
import {
  DEFAULT_PLAYER_GRACE_MS,
  DEFAULT_TV_GRACE_MS,
  MAX_NICKNAME_LENGTH,
  MAX_PLAYERS_PER_ROOM,
  MIN_NICKNAME_LENGTH,
  PLAYER_COLORS,
  ROOM_CODE_LENGTH,
  type ControlLayoutType,
  type Player,
  type PlayerColorSlot,
  type RoomState,
} from '../src/shared/types.ts';
import { CoopMatchEngine, type CoopTimingOptions } from './coopEngine.ts';
import { DrawMatchEngine, type DrawTimingOptions } from './drawEngine.ts';
import { GeoMatchEngine, type GeoTimingOptions } from './geoEngine.ts';
import { Golf3dMatchEngine, type Golf3dTimingOptions } from './golf3dEngine.ts';
import { KartMatchEngine, type KartsTimingOptions } from './kartsEngine.ts';
import { Racing3dMatchEngine, type Racing3dTimingOptions } from './racing3dEngine.ts';
import { getTournamentGameAdapter } from '../src/shared/tournament/scoring.ts';
import type { TournamentPublicState, TournamentScoringMode } from '../src/shared/tournament/types.ts';
import { TournamentEngine } from './tournamentEngine.ts';
import { TriviaMatchEngine, type TriviaTimingOptions } from './triviaEngine.ts';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface InternalPlayer extends Player {
  sessionToken: string;
}

interface InternalRoom {
  code: string;
  hostTvSocketId: string | null;
  tvToken: string;
  tvConnected: boolean;
  tvDisconnectTimer: ReturnType<typeof setTimeout> | null;
  locked: boolean;
  status: 'LOBBY' | 'IN_GAME' | 'RESULTS';
  createdAt: number;
  selectedGameId: string | null;
  activeGameId: string | null;
  activeControlTestLayout: Exclude<ControlLayoutType, 'LOBBY_WAITING'> | null;
  usedTriviaQuestionIds: Set<string>;
  usedGeoLocationIds: Set<string>;
  usedDrawWordIds: Set<string>;
  triviaEngine: TriviaMatchEngine | null;
  kartsEngine: KartMatchEngine | null;
  geoEngine: GeoMatchEngine | null;
  drawEngine: DrawMatchEngine | null;
  racing3dEngine: Racing3dMatchEngine | null;
  golf3dEngine: Golf3dMatchEngine | null;
  coopEngine: CoopMatchEngine | null;
  tournamentEngine: TournamentEngine | null;
  players: InternalPlayer[];
  playerDisconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
  controlSnapshots: Map<string, PlayerControlSnapshot>;
}

export interface RoomManagerOptions {
  playerGraceMs?: number;
  tvGraceMs?: number;
  triviaTimings?: TriviaTimingOptions;
  kartsTimings?: KartsTimingOptions;
  geoTimings?: GeoTimingOptions;
  drawTimings?: DrawTimingOptions;
  racing3dTimings?: Racing3dTimingOptions;
  golf3dTimings?: Golf3dTimingOptions;
  coopTimings?: CoopTimingOptions;
  onRoomUpdated?: (room: RoomState) => void;
  onControlSnapshotsUpdated?: (roomCode: string, snapshots: PlayerControlSnapshot[]) => void;
  onTriviaStateUpdated?: (roomCode: string, trivia: TriviaPublicState | null) => void;
  onKartsStateUpdated?: (roomCode: string, karts: KartPublicState | null) => void;
  onKartsFrameUpdated?: (roomCode: string, frame: KartFrameState) => void;
  onGeoStateUpdated?: (roomCode: string, geo: GeoPublicState | null) => void;
  onDrawStateUpdated?: (roomCode: string, draw: DrawPublicState | null) => void;
  onDrawPrivateStateUpdated?: (socketId: string, privateState: DrawPrivateState | null) => void;
  onDrawCanvasSync?: (roomCode: string, sync: DrawCanvasSyncPayload) => void;
  onDrawStrokeStart?: (roomCode: string, payload: DrawStrokeStartBroadcast) => void;
  onDrawStrokeAppend?: (roomCode: string, payload: DrawStrokeAppendBroadcast) => void;
  onDrawStrokeEnd?: (roomCode: string, payload: DrawStrokeEndBroadcast) => void;
  onRacing3dStateUpdated?: (roomCode: string, racing3d: Racing3DPublicState | null) => void;
  onRacing3dFrameUpdated?: (roomCode: string, frame: Racing3DFrameState) => void;
  onGolf3dStateUpdated?: (roomCode: string, golf3d: Golf3DPublicState | null) => void;
  onGolf3dFrameUpdated?: (roomCode: string, frame: Golf3DFrameState) => void;
  onCoopStateUpdated?: (roomCode: string, coop: CoopPublicState | null) => void;
  onCoopFrameUpdated?: (roomCode: string, frame: CoopFrameState) => void;
  onTournamentStateUpdated?: (roomCode: string, tournament: TournamentPublicState | null) => void;
  onRoomExpired?: (code: string, playerSocketIds: string[]) => void;
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketToRoom = new Map<
    string,
    { code: string; role: 'TV' | 'PLAYER'; playerId?: string }
  >();
  private readonly playerGraceMs: number;
  private readonly tvGraceMs: number;
  private readonly triviaTimings?: TriviaTimingOptions;
  private readonly kartsTimings?: KartsTimingOptions;
  private readonly geoTimings?: GeoTimingOptions;
  private readonly drawTimings?: DrawTimingOptions;
  private readonly racing3dTimings?: Racing3dTimingOptions;
  private readonly golf3dTimings?: Golf3dTimingOptions;
  private readonly coopTimings?: CoopTimingOptions;
  private readonly onRoomUpdated?: (room: RoomState) => void;
  private readonly onControlSnapshotsUpdated?: (
    roomCode: string,
    snapshots: PlayerControlSnapshot[],
  ) => void;
  private readonly onTriviaStateUpdated?: (roomCode: string, trivia: TriviaPublicState | null) => void;
  private readonly onKartsStateUpdated?: (roomCode: string, karts: KartPublicState | null) => void;
  private readonly onKartsFrameUpdated?: (roomCode: string, frame: KartFrameState) => void;
  private readonly onGeoStateUpdated?: (roomCode: string, geo: GeoPublicState | null) => void;
  private readonly onDrawStateUpdated?: (roomCode: string, draw: DrawPublicState | null) => void;
  private readonly onDrawPrivateStateUpdated?: (
    socketId: string,
    privateState: DrawPrivateState | null,
  ) => void;
  private readonly onDrawCanvasSync?: (roomCode: string, sync: DrawCanvasSyncPayload) => void;
  private readonly onDrawStrokeStart?: (roomCode: string, payload: DrawStrokeStartBroadcast) => void;
  private readonly onDrawStrokeAppend?: (
    roomCode: string,
    payload: DrawStrokeAppendBroadcast,
  ) => void;
  private readonly onDrawStrokeEnd?: (roomCode: string, payload: DrawStrokeEndBroadcast) => void;
  private readonly onRacing3dStateUpdated?: (
    roomCode: string,
    racing3d: Racing3DPublicState | null,
  ) => void;
  private readonly onRacing3dFrameUpdated?: (roomCode: string, frame: Racing3DFrameState) => void;
  private readonly onGolf3dStateUpdated?: (
    roomCode: string,
    golf3d: Golf3DPublicState | null,
  ) => void;
  private readonly onGolf3dFrameUpdated?: (roomCode: string, frame: Golf3DFrameState) => void;
  private readonly onCoopStateUpdated?: (
    roomCode: string,
    coop: CoopPublicState | null,
  ) => void;
  private readonly onCoopFrameUpdated?: (roomCode: string, frame: CoopFrameState) => void;
  private readonly onTournamentStateUpdated?: (
    roomCode: string,
    tournament: TournamentPublicState | null,
  ) => void;
  private readonly onRoomExpired?: (code: string, playerSocketIds: string[]) => void;

  constructor(options: RoomManagerOptions = {}) {
    this.playerGraceMs = options.playerGraceMs ?? DEFAULT_PLAYER_GRACE_MS;
    this.tvGraceMs = options.tvGraceMs ?? DEFAULT_TV_GRACE_MS;
    this.triviaTimings = options.triviaTimings;
    this.kartsTimings = options.kartsTimings;
    this.geoTimings = options.geoTimings;
    this.drawTimings = options.drawTimings;
    this.racing3dTimings = options.racing3dTimings;
    this.golf3dTimings = options.golf3dTimings;
    this.coopTimings = options.coopTimings;
    this.onRoomUpdated = options.onRoomUpdated;
    this.onControlSnapshotsUpdated = options.onControlSnapshotsUpdated;
    this.onTriviaStateUpdated = options.onTriviaStateUpdated;
    this.onKartsStateUpdated = options.onKartsStateUpdated;
    this.onKartsFrameUpdated = options.onKartsFrameUpdated;
    this.onGeoStateUpdated = options.onGeoStateUpdated;
    this.onDrawStateUpdated = options.onDrawStateUpdated;
    this.onDrawPrivateStateUpdated = options.onDrawPrivateStateUpdated;
    this.onDrawCanvasSync = options.onDrawCanvasSync;
    this.onDrawStrokeStart = options.onDrawStrokeStart;
    this.onDrawStrokeAppend = options.onDrawStrokeAppend;
    this.onDrawStrokeEnd = options.onDrawStrokeEnd;
    this.onRacing3dStateUpdated = options.onRacing3dStateUpdated;
    this.onRacing3dFrameUpdated = options.onRacing3dFrameUpdated;
    this.onGolf3dStateUpdated = options.onGolf3dStateUpdated;
    this.onGolf3dFrameUpdated = options.onGolf3dFrameUpdated;
    this.onCoopStateUpdated = options.onCoopStateUpdated;
    this.onCoopFrameUpdated = options.onCoopFrameUpdated;
    this.onTournamentStateUpdated = options.onTournamentStateUpdated;
    this.onRoomExpired = options.onRoomExpired;
  }

  createRoom(hostTvSocketId: string): {
    room: RoomState;
    tvToken: string;
    previousRoomUpdate?: RoomState;
    closedPreviousRoom?: { code: string; playerSocketIds: string[] };
  } {
    const previousLeave = this.leaveExplicitly(hostTvSocketId);

    const code = this.generateUniqueCode();
    const tvToken = crypto.randomUUID();
    const room: InternalRoom = {
      code,
      hostTvSocketId,
      tvToken,
      tvConnected: true,
      tvDisconnectTimer: null,
      locked: false,
      status: 'LOBBY',
      createdAt: Date.now(),
      selectedGameId: 'vertice-racing',
      activeGameId: null,
      activeControlTestLayout: null,
      usedTriviaQuestionIds: new Set(),
      usedGeoLocationIds: new Set(),
      usedDrawWordIds: new Set(),
      triviaEngine: null,
      kartsEngine: null,
      geoEngine: null,
      drawEngine: null,
      racing3dEngine: null,
      golf3dEngine: null,
      coopEngine: null,
      tournamentEngine: null,
      players: [],
      playerDisconnectTimers: new Map(),
      controlSnapshots: new Map(),
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(hostTvSocketId, { code, role: 'TV' });
    return {
      room: this.toPublicRoomState(room),
      tvToken,
      previousRoomUpdate: previousLeave.updatedRoom,
      closedPreviousRoom: previousLeave.closedRoomCode
        ? {
            code: previousLeave.closedRoomCode,
            playerSocketIds: previousLeave.closedPlayerSocketIds ?? [],
          }
        : undefined,
    };
  }

  reconnectHost(
    socketId: string,
    rawCode: string,
    tvToken: string,
  ):
    | { ok: true; room: RoomState; replacedSocketId?: string }
    | { ok: false; error: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'La sala ya fue cerrada o expiró.' };
    }

    if (!tvToken || room.tvToken !== tvToken) {
      return { ok: false, error: 'La sesión de pantalla principal ya no es válida.' };
    }

    if (room.tvDisconnectTimer) {
      clearTimeout(room.tvDisconnectTimer);
      room.tvDisconnectTimer = null;
    }

    let replacedSocketId: string | undefined;
    if (room.hostTvSocketId && room.hostTvSocketId !== socketId) {
      replacedSocketId = room.hostTvSocketId;
      this.socketToRoom.delete(replacedSocketId);
    }

    room.hostTvSocketId = socketId;
    room.tvConnected = true;
    this.socketToRoom.set(socketId, { code, role: 'TV' });

    return {
      ok: true,
      room: this.toPublicRoomState(room),
      replacedSocketId,
    };
  }

  joinRoom(
    socketId: string,
    rawCode: string,
    rawNickname: string,
    preferredColorId?: string,
    previousSessionToken?: string,
  ):
    | {
        ok: true;
        room: RoomState;
        player: Player;
        sessionToken: string;
        replacedSocketId?: string;
        previousRoomUpdate?: RoomState;
        closedPreviousRoom?: { code: string; playerSocketIds: string[] };
      }
    | { ok: false; error: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);

    if (!room) {
      return { ok: false, error: 'No encontramos ninguna sala activa con ese código.' };
    }

    // Evitar que un mismo jugador ocupe dos lugares si su sesión anterior sigue en la sala
    if (previousSessionToken) {
      const existingPlayer = room.players.find(
        (p) => p.sessionToken === previousSessionToken && !p.connected,
      );
      if (existingPlayer) {
        const nicknameCheck = this.validateNickname(
          rawNickname,
          room.players,
          existingPlayer.id,
        );
        if (!nicknameCheck.ok) {
          return { ok: false, error: nicknameCheck.error };
        }

        const existingTimer = room.playerDisconnectTimers.get(existingPlayer.id);
        if (existingTimer) {
          clearTimeout(existingTimer);
          room.playerDisconnectTimers.delete(existingPlayer.id);
        }

        const previousLeave = this.leaveExplicitly(socketId);

        existingPlayer.socketId = socketId;
        existingPlayer.nickname = nicknameCheck.nickname;
        existingPlayer.connected = true;
        existingPlayer.disconnectedAt = null;

        if (preferredColorId) {
          const chosen = PLAYER_COLORS.find((c) => c.id === preferredColorId);
          const colorTaken = room.players.some(
            (other) => other.id !== existingPlayer.id && other.colorId === preferredColorId,
          );
          if (chosen && !colorTaken) {
            existingPlayer.colorId = chosen.id;
            existingPlayer.colorHex = chosen.hex;
            existingPlayer.emblem = chosen.emblem;
          }
        }

        this.socketToRoom.set(socketId, {
          code,
          role: 'PLAYER',
          playerId: existingPlayer.id,
        });
        this.syncAllActiveEngines(room);

        return {
          ok: true,
          room: this.toPublicRoomState(room),
          player: this.toPublicPlayer(existingPlayer),
          sessionToken: existingPlayer.sessionToken,
          previousRoomUpdate: previousLeave.updatedRoom,
          closedPreviousRoom: previousLeave.closedRoomCode
            ? {
                code: previousLeave.closedRoomCode,
                playerSocketIds: previousLeave.closedPlayerSocketIds ?? [],
              }
            : undefined,
        };
      }
    }

    if (room.locked) {
      return {
        ok: false,
        error: 'La sala está bloqueada por el anfitrión y no admite nuevos ingresos.',
      };
    }

    if (room.players.length >= MAX_PLAYERS_PER_ROOM) {
      return {
        ok: false,
        error: `La sala está llena (máximo ${MAX_PLAYERS_PER_ROOM} jugadores simultáneos).`,
      };
    }

    const nicknameValidation = this.validateNickname(rawNickname, room.players);
    if (!nicknameValidation.ok) {
      return { ok: false, error: nicknameValidation.error };
    }

    const previousLeave = this.leaveExplicitly(socketId);

    const color = this.pickAvailableColor(room.players, preferredColorId);
    const hasActiveHost = room.players.some((p) => p.isHost);
    const sessionToken = crypto.randomUUID();

    const player: InternalPlayer = {
      id: crypto.randomUUID(),
      socketId,
      nickname: nicknameValidation.nickname,
      colorId: color.id,
      colorHex: color.hex,
      emblem: color.emblem,
      isHost: !hasActiveHost,
      connected: true,
      disconnectedAt: null,
      joinedAt: Date.now(),
      score: 0,
      sessionToken,
    };

    room.players.push(player);
    this.socketToRoom.set(socketId, { code, role: 'PLAYER', playerId: player.id });
    this.syncAllActiveEngines(room);

    return {
      ok: true,
      room: this.toPublicRoomState(room),
      player: this.toPublicPlayer(player),
      sessionToken,
      previousRoomUpdate: previousLeave.updatedRoom,
      closedPreviousRoom: previousLeave.closedRoomCode
        ? {
            code: previousLeave.closedRoomCode,
            playerSocketIds: previousLeave.closedPlayerSocketIds ?? [],
          }
        : undefined,
    };
  }

  reconnectPlayer(
    socketId: string,
    payload: {
      code: string;
      playerId: string;
      sessionToken: string;
      requireDisconnected?: boolean;
    },
  ):
    | {
        ok: true;
        room: RoomState;
        player: Player;
        sessionToken: string;
        replacedSocketId?: string;
      }
    | { ok: false; error: string; errorCode: ReconnectErrorCode } {
    const code = payload.code.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return {
        ok: false,
        errorCode: 'ROOM_CLOSED',
        error: 'La sala ya fue cerrada o expiró.',
      };
    }

    const player = room.players.find((p) => p.id === payload.playerId);
    if (!player) {
      return {
        ok: false,
        errorCode: 'EXPIRED',
        error: 'Tu sesión expiró porque superaste el tiempo de desconexión.',
      };
    }

    if (!payload.sessionToken || player.sessionToken !== payload.sessionToken) {
      return {
        ok: false,
        errorCode: 'INVALID',
        error: 'El identificador de sesión no coincide.',
      };
    }

    if (payload.requireDisconnected && player.connected) {
      return {
        ok: false,
        errorCode: 'ACTIVE_ELSEWHERE',
        error: 'Tu sesión ya se encuentra conectada en otra pestaña.',
      };
    }

    const timer = room.playerDisconnectTimers.get(player.id);
    if (timer) {
      clearTimeout(timer);
      room.playerDisconnectTimers.delete(player.id);
    }

    const currentMembership = this.socketToRoom.get(socketId);
    if (
      currentMembership &&
      (currentMembership.code !== code || currentMembership.playerId !== player.id)
    ) {
      this.leaveExplicitly(socketId);
    }

    let replacedSocketId: string | undefined;
    if (player.socketId && player.socketId !== socketId) {
      replacedSocketId = player.socketId;
      this.socketToRoom.delete(replacedSocketId);
    }

    player.socketId = socketId;
    player.connected = true;
    player.disconnectedAt = null;
    this.socketToRoom.set(socketId, { code, role: 'PLAYER', playerId: player.id });

    if (!room.players.some((p) => p.isHost)) {
      this.promoteNextHost(room);
    }
    this.syncAllActiveEngines(room);

    return {
      ok: true,
      room: this.toPublicRoomState(room),
      player: this.toPublicPlayer(player),
      sessionToken: player.sessionToken,
      replacedSocketId,
    };
  }

  updatePlayerNickname(
    socketId: string,
    rawNickname: string,
  ): { ok: true; room: RoomState; player: Player } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }

    const { room, player } = context;
    const validation = this.validateNickname(rawNickname, room.players, player.id);
    if (!validation.ok) {
      return { ok: false, error: validation.error };
    }

    player.nickname = validation.nickname;
    this.syncAllActiveEngines(room);
    return {
      ok: true,
      room: this.toPublicRoomState(room),
      player: this.toPublicPlayer(player),
    };
  }

  updatePlayerColor(
    socketId: string,
    colorId: string,
  ): { ok: true; room: RoomState; player: Player } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }

    const { room, player } = context;
    const chosenColor = PLAYER_COLORS.find((c) => c.id === colorId);
    if (!chosenColor) {
      return { ok: false, error: 'El color elegido no es válido.' };
    }

    const colorInUse = room.players.some(
      (other) => other.id !== player.id && other.colorId === chosenColor.id,
    );
    if (colorInUse) {
      return { ok: false, error: 'Ese color ya está siendo utilizado por otro jugador.' };
    }

    player.colorId = chosenColor.id;
    player.colorHex = chosenColor.hex;
    player.emblem = chosenColor.emblem;
    this.syncAllActiveEngines(room);

    return {
      ok: true,
      room: this.toPublicRoomState(room),
      player: this.toPublicPlayer(player),
    };
  }

  selectGame(
    socketId: string,
    gameId: string | null,
  ): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    if (gameId !== null && !getGameById(gameId)) {
      return { ok: false, error: 'El juego seleccionado no existe en el catálogo.' };
    }

    auth.room.selectedGameId = gameId;
    return {
      ok: true,
      room: this.toPublicRoomState(auth.room),
    };
  }

  startGame(
    socketId: string,
    gameId: string,
  ): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const game = getGameById(gameId);
    if (!game) {
      return { ok: false, error: 'El juego seleccionado no existe en el catálogo.' };
    }

    if (game.availability !== 'PLAYABLE') {
      return { ok: false, error: `${game.title} estará disponible próximamente.` };
    }

    const { room } = auth;
    if (room.players.length < game.minPlayers) {
      return {
        ok: false,
        error: `Se necesita al menos ${game.minPlayers} jugador en la sala para iniciar ${game.title}.`,
      };
    }

    // Si había un torneo previo configurado o terminado, salir a modo partida individual limpia
    room.tournamentEngine = null;
    this.launchGameInRoom(room, game.id);
    this.onTournamentStateUpdated?.(room.code, null);

    return {
      ok: true,
      room: this.toPublicRoomState(room),
    };
  }

  openTournamentBuilder(
    socketId: string,
    payload?: { name?: string; gameIds?: string[]; scoringMode?: TournamentScoringMode },
  ): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const { room } = auth;
    if (room.activeGameId) {
      return {
        ok: false,
        error: 'Volvé al lobby o finalizá la partida actual antes de configurar un torneo.',
      };
    }

    room.tournamentEngine = new TournamentEngine({
      players: room.players,
      name: payload?.name,
      gameIds: payload?.gameIds,
      scoringMode: payload?.scoringMode,
    });
    room.status = 'LOBBY';

    const publicState = room.tournamentEngine.getPublicState();
    this.onTournamentStateUpdated?.(room.code, publicState);

    return {
      ok: true,
      room: this.toPublicRoomState(room),
    };
  }

  updateTournamentConfig(
    socketId: string,
    payload: { name?: string; gameIds?: string[]; scoringMode?: TournamentScoringMode },
  ): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const { room } = auth;
    if (!room.tournamentEngine) {
      room.tournamentEngine = new TournamentEngine({
        players: room.players,
        name: payload.name,
        gameIds: payload.gameIds,
        scoringMode: payload.scoringMode,
      });
    } else {
      const updateResult = room.tournamentEngine.updateConfig(payload);
      if (!updateResult.ok) {
        return updateResult;
      }
    }

    this.onTournamentStateUpdated?.(room.code, room.tournamentEngine.getPublicState());
    return {
      ok: true,
      room: this.toPublicRoomState(room),
    };
  }

  startTournament(socketId: string): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const { room } = auth;
    if (room.activeGameId) {
      return { ok: false, error: 'Ya hay una partida en curso en la sala.' };
    }
    if (!room.tournamentEngine) {
      return { ok: false, error: 'Primero configurá la lista de juegos del torneo.' };
    }

    const startRes = room.tournamentEngine.startTournament(room.players);
    if (!startRes.ok) {
      return startRes;
    }

    this.launchGameInRoom(room, startRes.firstGameId);
    this.onTournamentStateUpdated?.(room.code, room.tournamentEngine.getPublicState());

    return {
      ok: true,
      room: this.toPublicRoomState(room),
    };
  }

  nextTournamentGame(socketId: string): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const { room } = auth;
    if (!room.tournamentEngine) {
      return { ok: false, error: 'No hay ningún torneo activo en esta sala.' };
    }
    if (room.activeGameId) {
      return { ok: false, error: 'Todavía hay un juego en curso.' };
    }

    const nextRes = room.tournamentEngine.advanceToNextGame(room.players);
    if (!nextRes.ok) {
      return nextRes;
    }

    this.launchGameInRoom(room, nextRes.nextGameId);
    this.onTournamentStateUpdated?.(room.code, room.tournamentEngine.getPublicState());

    return {
      ok: true,
      room: this.toPublicRoomState(room),
    };
  }

  finishTournamentEarly(socketId: string): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const { room } = auth;
    if (!room.tournamentEngine) {
      return { ok: false, error: 'No hay ningún torneo activo.' };
    }
    if (room.activeGameId) {
      return { ok: false, error: 'Finalizá o salí de la partida actual primero.' };
    }

    const finishRes = room.tournamentEngine.finishEarly();
    if (!finishRes.ok) {
      return finishRes;
    }

    room.status = 'RESULTS';
    this.onTournamentStateUpdated?.(room.code, room.tournamentEngine.getPublicState());
    return {
      ok: true,
      room: this.toPublicRoomState(room),
    };
  }

  closeTournament(socketId: string): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const { room } = auth;
    this.disposeSingleGameEngines(room);
    room.tournamentEngine = null;
    room.activeGameId = null;
    room.status = 'LOBBY';
    this.onTournamentStateUpdated?.(room.code, null);

    return {
      ok: true,
      room: this.toPublicRoomState(room),
    };
  }

  returnToLobby(socketId: string): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const { room } = auth;
    this.disposeSingleGameEngines(room);
    room.tournamentEngine = null;
    room.activeGameId = null;
    room.status = 'LOBBY';
    this.onTournamentStateUpdated?.(room.code, null);

    return {
      ok: true,
      room: this.toPublicRoomState(room),
    };
  }

  private launchGameInRoom(room: InternalRoom, gameId: string): void {
    const game = getGameById(gameId);
    if (!game) {
      return;
    }

    this.disposeSingleGameEngines(room);
    room.activeControlTestLayout = null;
    room.controlSnapshots.clear();
    room.selectedGameId = game.id;
    room.activeGameId = game.id;
    room.status = 'IN_GAME';

    if (game.id === 'mente-maestra') {
      room.triviaEngine = new TriviaMatchEngine({
        players: room.players,
        usedQuestionIds: room.usedTriviaQuestionIds,
        timings: this.triviaTimings,
        onStateChanged: (triviaState) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'mente-maestra') {
            return;
          }
          if (room.tournamentEngine?.getPhase() === 'IN_GAME') {
            room.tournamentEngine.setActiveMatchId(triviaState.matchId);
          }
          room.status = triviaState.phase === 'PODIUM' ? 'RESULTS' : 'IN_GAME';
          this.onTriviaStateUpdated?.(room.code, triviaState);
          if (triviaState.phase === 'PODIUM') {
            for (const p of room.players) {
              const standing = triviaState.standings.find((s) => s.playerId === p.id);
              if (standing) {
                p.score = standing.score;
              }
            }
            if (room.tournamentEngine && room.tournamentEngine.getPhase() === 'IN_GAME') {
              this.handleTournamentMatchPodium(room, 'mente-maestra');
              return;
            }
            this.onRoomUpdated?.(this.toPublicRoomState(room));
          }
        },
      });
    } else if (game.id === 'apex-karts') {
      room.kartsEngine = new KartMatchEngine({
        players: room.players,
        timings: this.kartsTimings,
        onStateChanged: (kartsState) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'apex-karts') {
            return;
          }
          if (room.tournamentEngine?.getPhase() === 'IN_GAME') {
            room.tournamentEngine.setActiveMatchId(kartsState.matchId);
          }
          room.status = kartsState.phase === 'PODIUM' ? 'RESULTS' : 'IN_GAME';
          this.onKartsStateUpdated?.(room.code, kartsState);
          if (kartsState.phase === 'PODIUM') {
            for (const p of room.players) {
              const standing = kartsState.standings.find((s) => s.playerId === p.id);
              if (standing) {
                p.score = Math.max(20, (9 - standing.rank) * 100);
              }
            }
            if (room.tournamentEngine && room.tournamentEngine.getPhase() === 'IN_GAME') {
              this.handleTournamentMatchPodium(room, 'apex-karts');
              return;
            }
            this.onRoomUpdated?.(this.toPublicRoomState(room));
          }
        },
        onFrameTick: (frame) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'apex-karts') {
            return;
          }
          this.onKartsFrameUpdated?.(room.code, frame);
        },
      });
    } else if (game.id === 'vertice-geo') {
      room.geoEngine = new GeoMatchEngine({
        players: room.players,
        usedLocationIds: room.usedGeoLocationIds,
        timings: this.geoTimings,
        onStateChanged: (geoState) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-geo') {
            return;
          }
          if (room.tournamentEngine?.getPhase() === 'IN_GAME') {
            room.tournamentEngine.setActiveMatchId(geoState.matchId);
          }
          room.status = geoState.phase === 'PODIUM' ? 'RESULTS' : 'IN_GAME';
          this.onGeoStateUpdated?.(room.code, geoState);
          if (geoState.phase === 'PODIUM') {
            for (const p of room.players) {
              const standing = geoState.standings.find((s) => s.playerId === p.id);
              if (standing) {
                p.score = standing.score;
              }
            }
            if (room.tournamentEngine && room.tournamentEngine.getPhase() === 'IN_GAME') {
              this.handleTournamentMatchPodium(room, 'vertice-geo');
              return;
            }
            this.onRoomUpdated?.(this.toPublicRoomState(room));
          }
        },
      });
    } else if (game.id === 'vertice-draw') {
      room.drawEngine = new DrawMatchEngine({
        players: room.players,
        usedWordIds: room.usedDrawWordIds,
        timings: this.drawTimings,
        onStateChanged: (drawState) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-draw') {
            return;
          }
          if (room.tournamentEngine?.getPhase() === 'IN_GAME') {
            room.tournamentEngine.setActiveMatchId(drawState.matchId);
          }
          room.status = drawState.phase === 'PODIUM' ? 'RESULTS' : 'IN_GAME';
          this.onDrawStateUpdated?.(room.code, drawState);
          if (drawState.phase === 'PODIUM') {
            for (const p of room.players) {
              const standing = drawState.standings.find((s) => s.playerId === p.id);
              if (standing) {
                p.score = standing.score;
              }
            }
            if (room.tournamentEngine && room.tournamentEngine.getPhase() === 'IN_GAME') {
              this.handleTournamentMatchPodium(room, 'vertice-draw');
              return;
            }
            this.onRoomUpdated?.(this.toPublicRoomState(room));
          }
        },
        onPrivateStateChanged: (playerId, privateState) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-draw') {
            return;
          }
          const target = room.players.find((p) => p.id === playerId && p.connected);
          if (target?.socketId) {
            this.onDrawPrivateStateUpdated?.(target.socketId, privateState);
          }
        },
        onCanvasSync: (sync) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-draw') {
            return;
          }
          this.onDrawCanvasSync?.(room.code, sync);
        },
        onStrokeStartBroadcast: (payload) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-draw') {
            return;
          }
          this.onDrawStrokeStart?.(room.code, payload);
        },
        onStrokeAppendBroadcast: (payload) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-draw') {
            return;
          }
          this.onDrawStrokeAppend?.(room.code, payload);
        },
        onStrokeEndBroadcast: (payload) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-draw') {
            return;
          }
          this.onDrawStrokeEnd?.(room.code, payload);
        },
      });
    } else if (game.id === 'vertice-racing') {
      room.racing3dEngine = new Racing3dMatchEngine({
        players: room.players,
        timings: this.racing3dTimings,
        onStateChanged: (racing3dState) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-racing') {
            return;
          }
          if (room.tournamentEngine?.getPhase() === 'IN_GAME') {
            room.tournamentEngine.setActiveMatchId(racing3dState.matchId);
          }
          room.status = racing3dState.phase === 'PODIUM' ? 'RESULTS' : 'IN_GAME';
          this.onRacing3dStateUpdated?.(room.code, racing3dState);
          if (racing3dState.phase === 'PODIUM') {
            for (const p of room.players) {
              const standing = racing3dState.standings.find((s) => s.playerId === p.id);
              if (standing) {
                p.score = Math.max(20, (9 - standing.rank) * 120);
              }
            }
            if (room.tournamentEngine && room.tournamentEngine.getPhase() === 'IN_GAME') {
              this.handleTournamentMatchPodium(room, 'vertice-racing');
              return;
            }
            this.onRoomUpdated?.(this.toPublicRoomState(room));
          }
        },
        onFrameTick: (frame) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-racing') {
            return;
          }
          this.onRacing3dFrameUpdated?.(room.code, frame);
        },
      });
    } else if (game.id === 'vertice-golf') {
      room.golf3dEngine = new Golf3dMatchEngine({
        players: room.players,
        timings: this.golf3dTimings,
        onStateChanged: (golfState) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-golf') {
            return;
          }
          if (room.tournamentEngine?.getPhase() === 'IN_GAME') {
            room.tournamentEngine.setActiveMatchId(golfState.matchId);
          }
          room.status = golfState.phase === 'PODIUM' ? 'RESULTS' : 'IN_GAME';
          this.onGolf3dStateUpdated?.(room.code, golfState);
          if (golfState.phase === 'PODIUM') {
            for (const p of room.players) {
              const standing = golfState.standings.find((s) => s.playerId === p.id);
              if (standing) {
                p.score = Math.max(50, (9 - standing.rank) * 120);
              }
            }
            if (room.tournamentEngine && room.tournamentEngine.getPhase() === 'IN_GAME') {
              this.handleTournamentMatchPodium(room, 'vertice-golf');
              return;
            }
            this.onRoomUpdated?.(this.toPublicRoomState(room));
          }
        },
        onFrameTick: (frame) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-golf') {
            return;
          }
          this.onGolf3dFrameUpdated?.(room.code, frame);
        },
      });
    } else if (game.id === 'vertice-coop') {
      room.coopEngine = new CoopMatchEngine({
        players: room.players,
        timings: this.coopTimings,
        onStateChanged: (coopState) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-coop') {
            return;
          }
          if (room.tournamentEngine?.getPhase() === 'IN_GAME') {
            room.tournamentEngine.setActiveMatchId(coopState.matchId);
          }
          room.status = coopState.phase === 'PODIUM' ? 'RESULTS' : 'IN_GAME';
          this.onCoopStateUpdated?.(room.code, coopState);
          if (coopState.phase === 'PODIUM') {
            for (const p of room.players) {
              const standing = coopState.standings.find((s) => s.playerId === p.id);
              if (standing) {
                p.score = standing.score;
              }
            }
            if (room.tournamentEngine && room.tournamentEngine.getPhase() === 'IN_GAME') {
              this.handleTournamentMatchPodium(room, 'vertice-coop');
              return;
            }
            this.onRoomUpdated?.(this.toPublicRoomState(room));
          }
        },
        onFrameTick: (frame) => {
          if (!this.rooms.has(room.code) || room.activeGameId !== 'vertice-coop') {
            return;
          }
          this.onCoopFrameUpdated?.(room.code, frame);
        },
      });
    }
  }

  private handleTournamentMatchPodium(room: InternalRoom, gameId: string): void {
    const tournament = room.tournamentEngine;
    if (!tournament || tournament.getPhase() !== 'IN_GAME') {
      return;
    }

    const adapter = getTournamentGameAdapter(gameId);
    const extracted = adapter.extractFromRoomState({
      trivia: room.triviaEngine ? room.triviaEngine.getPublicState() : null,
      karts: room.kartsEngine ? room.kartsEngine.getPublicState() : null,
      geo: room.geoEngine ? room.geoEngine.getPublicState() : null,
      draw: room.drawEngine ? room.drawEngine.getPublicState() : null,
      racing3d: room.racing3dEngine ? room.racing3dEngine.getPublicState() : null,
      golf3d: room.golf3dEngine ? room.golf3dEngine.getPublicState() : null,
      coop: room.coopEngine ? room.coopEngine.getPublicState() : null,
    });
    if (!extracted) {
      return;
    }

    const ingestRes = tournament.ingestCompletedGame({
      matchId: extracted.matchId,
      gameId,
      entries: extracted.entries,
      players: room.players,
    });
    if (!ingestRes.ok || ingestRes.duplicate) {
      return;
    }

    const tState = tournament.getPublicState();
    for (const p of room.players) {
      const row = tState.standings.find((s) => s.playerId === p.id);
      if (row) {
        p.score = row.totalPoints;
      }
    }

    this.disposeSingleGameEngines(room);
    room.activeGameId = null;
    room.status = 'RESULTS';

    this.onTriviaStateUpdated?.(room.code, null);
    this.onKartsStateUpdated?.(room.code, null);
    this.onGeoStateUpdated?.(room.code, null);
    this.onDrawStateUpdated?.(room.code, null);
    this.onRacing3dStateUpdated?.(room.code, null);
    this.onGolf3dStateUpdated?.(room.code, null);
    this.onCoopStateUpdated?.(room.code, null);
    this.onTournamentStateUpdated?.(room.code, tState);
    this.onRoomUpdated?.(this.toPublicRoomState(room));
  }

  private disposeSingleGameEngines(room: InternalRoom): void {
    room.triviaEngine?.dispose();
    room.triviaEngine = null;
    room.kartsEngine?.dispose();
    room.kartsEngine = null;
    room.geoEngine?.dispose();
    room.geoEngine = null;
    room.drawEngine?.dispose();
    room.drawEngine = null;
    room.racing3dEngine?.dispose();
    room.racing3dEngine = null;
    room.golf3dEngine?.dispose();
    room.golf3dEngine = null;
    room.coopEngine?.dispose();
    room.coopEngine = null;
  }

  private syncAllActiveEngines(room: InternalRoom): void {
    room.triviaEngine?.syncPlayers(room.players);
    room.kartsEngine?.syncPlayers(room.players);
    room.geoEngine?.syncPlayers(room.players);
    room.drawEngine?.syncPlayers(room.players);
    room.racing3dEngine?.syncPlayers(room.players);
    room.golf3dEngine?.syncPlayers(room.players);
    room.coopEngine?.syncPlayers(room.players);
    room.tournamentEngine?.syncPlayers(room.players);
  }

  updateTriviaConfig(
    socketId: string,
    partial: Partial<TriviaConfig>,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'mente-maestra' || !auth.room.triviaEngine) {
      return { ok: false, error: 'La partida de Trivia no está abierta.' };
    }
    return auth.room.triviaEngine.updateConfig(partial);
  }

  startTriviaMatch(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'mente-maestra' || !auth.room.triviaEngine) {
      return { ok: false, error: 'La partida de Trivia no está abierta.' };
    }
    return auth.room.triviaEngine.startMatch();
  }

  nextTriviaPhase(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'mente-maestra' || !auth.room.triviaEngine) {
      return { ok: false, error: 'La partida de Trivia no está abierta.' };
    }
    return auth.room.triviaEngine.nextPhaseByHost();
  }

  playTriviaAgain(
    socketId: string,
    keepSettings = true,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'mente-maestra' || !auth.room.triviaEngine) {
      return { ok: false, error: 'La partida de Trivia no está abierta.' };
    }
    return auth.room.triviaEngine.playAgain(keepSettings);
  }

  submitTriviaAnswer(
    socketId: string,
    questionIndex: number,
    optionIndex: 0 | 1 | 2 | 3,
  ): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'mente-maestra' || !room.triviaEngine) {
      return { ok: false, error: 'No hay ninguna ronda de Trivia activa.' };
    }
    return room.triviaEngine.submitAnswer(player.id, questionIndex, optionIndex);
  }

  updateKartSetup(
    socketId: string,
    payload: {
      characterId?: KartCharacterId;
      vehicleId?: KartVehicleId;
      kartColorId?: KartColorId;
      ready?: boolean;
    },
  ): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'apex-karts' || !room.kartsEngine) {
      return { ok: false, error: 'La partida de Vértice Karts no está abierta.' };
    }
    return room.kartsEngine.updatePlayerSetup(player.id, payload);
  }

  updateKartConfig(
    socketId: string,
    partial: Partial<KartRaceConfig>,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'apex-karts' || !auth.room.kartsEngine) {
      return { ok: false, error: 'La partida de Vértice Karts no está abierta.' };
    }
    return auth.room.kartsEngine.updateConfig(partial);
  }

  startKartRace(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'apex-karts' || !auth.room.kartsEngine) {
      return { ok: false, error: 'La partida de Vértice Karts no está abierta.' };
    }
    return auth.room.kartsEngine.startRace();
  }

  playKartAgain(
    socketId: string,
    keepTrack = true,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'apex-karts' || !auth.room.kartsEngine) {
      return { ok: false, error: 'La partida de Vértice Karts no está abierta.' };
    }
    return auth.room.kartsEngine.playAgain(keepTrack);
  }

  getKartsFrameForRoom(code: string): KartFrameState | null {
    const room = this.rooms.get(code.trim().toUpperCase());
    return room?.kartsEngine ? room.kartsEngine.getFrameState() : null;
  }

  updateRacing3dSetup(
    socketId: string,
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
  ): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-racing' || !room.racing3dEngine) {
      return { ok: false, error: 'La partida de Vértice Racing 3D no está abierta.' };
    }
    return room.racing3dEngine.updatePlayerSetup(player.id, payload);
  }

  updateRacing3dConfig(
    socketId: string,
    partial: Partial<Racing3DRaceConfig>,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-racing' || !auth.room.racing3dEngine) {
      return { ok: false, error: 'La partida de Vértice Racing 3D no está abierta.' };
    }
    return auth.room.racing3dEngine.updateConfig(partial);
  }

  startRacing3dRace(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-racing' || !auth.room.racing3dEngine) {
      return { ok: false, error: 'La partida de Vértice Racing 3D no está abierta.' };
    }
    return auth.room.racing3dEngine.startRace();
  }

  playRacing3dAgain(
    socketId: string,
    keepSettings = true,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-racing' || !auth.room.racing3dEngine) {
      return { ok: false, error: 'La partida de Vértice Racing 3D no está abierta.' };
    }
    return auth.room.racing3dEngine.playAgain(keepSettings);
  }

  receiveRacing3dInput(socketId: string, payload: Racing3DInputPayload): boolean {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return false;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-racing' || !room.racing3dEngine) {
      return false;
    }
    return room.racing3dEngine.receiveInput(player.id, payload);
  }

  getRacing3dFrameForRoom(code: string): Racing3DFrameState | null {
    const room = this.rooms.get(code.trim().toUpperCase());
    return room?.racing3dEngine ? room.racing3dEngine.getFrameState() : null;
  }

  updateGolf3dConfig(
    socketId: string,
    partial: Partial<GolfConfig>,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-golf' || !auth.room.golf3dEngine) {
      return { ok: false, error: 'La partida de Vértice Golf 3D no está abierta.' };
    }
    return auth.room.golf3dEngine.updateConfig(partial);
  }

  startGolf3dMatch(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-golf' || !auth.room.golf3dEngine) {
      return { ok: false, error: 'La partida de Vértice Golf 3D no está abierta.' };
    }
    return auth.room.golf3dEngine.startMatch();
  }

  updateGolf3dAim(socketId: string, payload: GolfAimUpdatePayload): void {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) return;
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-golf' || !room.golf3dEngine) return;
    room.golf3dEngine.updateAim(player.id, payload);
  }

  shootGolf3d(
    socketId: string,
    payload: GolfShootPayload,
  ): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) return context;
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-golf' || !room.golf3dEngine) {
      return { ok: false, error: 'La partida de Vértice Golf 3D no está abierta.' };
    }
    return room.golf3dEngine.shoot(player.id, payload);
  }

  nextGolf3dPhase(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) return auth;
    if (auth.room.activeGameId !== 'vertice-golf' || !auth.room.golf3dEngine) {
      return { ok: false, error: 'La partida de Vértice Golf 3D no está abierta.' };
    }
    return auth.room.golf3dEngine.nextPhaseByHost();
  }

  playGolf3dAgain(
    socketId: string,
    keepSettings = true,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) return auth;
    if (auth.room.activeGameId !== 'vertice-golf' || !auth.room.golf3dEngine) {
      return { ok: false, error: 'La partida de Vértice Golf 3D no está abierta.' };
    }
    return auth.room.golf3dEngine.playAgain(keepSettings);
  }

  getGolf3dFrameForRoom(code: string): Golf3DFrameState | null {
    const room = this.rooms.get(code.trim().toUpperCase());
    return room?.golf3dEngine ? room.golf3dEngine.getFrameState() : null;
  }

  updateCoopConfig(
    socketId: string,
    partial: Partial<CoopConfig>,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) return auth;
    if (auth.room.activeGameId !== 'vertice-coop' || !auth.room.coopEngine) {
      return { ok: false, error: 'La partida de Vértice Co-Op no está abierta.' };
    }
    return auth.room.coopEngine.updateConfig(partial);
  }

  startCoopMatch(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) return auth;
    if (auth.room.activeGameId !== 'vertice-coop' || !auth.room.coopEngine) {
      return { ok: false, error: 'La partida de Vértice Co-Op no está abierta.' };
    }
    return auth.room.coopEngine.startMatch();
  }

  receiveCoopInput(
    socketId: string,
    payload: { left: boolean; right: boolean; up: boolean; down: boolean; jump: boolean },
  ): void {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) return;
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-coop' || !room.coopEngine) return;
    room.coopEngine.setInput(player.id, payload);
  }

  restartCoopLevel(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) return auth;
    if (auth.room.activeGameId !== 'vertice-coop' || !auth.room.coopEngine) {
      return { ok: false, error: 'La partida de Vértice Co-Op no está abierta.' };
    }
    return auth.room.coopEngine.restartLevel();
  }

  skipCoopLevel(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) return auth;
    if (auth.room.activeGameId !== 'vertice-coop' || !auth.room.coopEngine) {
      return { ok: false, error: 'La partida de Vértice Co-Op no está abierta.' };
    }
    return auth.room.coopEngine.skipLevelByHost();
  }

  playCoopAgain(
    socketId: string,
    keepSettings = true,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) return auth;
    if (auth.room.activeGameId !== 'vertice-coop' || !auth.room.coopEngine) {
      return { ok: false, error: 'La partida de Vértice Co-Op no está abierta.' };
    }
    return auth.room.coopEngine.playAgain(keepSettings);
  }

  getCoopFrameForRoom(code: string): CoopFrameState | null {
    const room = this.rooms.get(code.trim().toUpperCase());
    return room?.coopEngine ? room.coopEngine.getFrameState() : null;
  }

  updateGeoConfig(
    socketId: string,
    partial: Partial<GeoConfig>,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-geo' || !auth.room.geoEngine) {
      return { ok: false, error: 'La partida de Vértice Geo no está abierta.' };
    }
    return auth.room.geoEngine.updateConfig(partial);
  }

  startGeoMatch(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-geo' || !auth.room.geoEngine) {
      return { ok: false, error: 'La partida de Vértice Geo no está abierta.' };
    }
    return auth.room.geoEngine.startMatch();
  }

  placeGeoPin(
    socketId: string,
    roundIndex: number,
    lat: number,
    lon: number,
  ): { ok: true; pin: GeoPlayerPinState } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-geo' || !room.geoEngine) {
      return { ok: false, error: 'No hay ninguna ronda de Vértice Geo activa.' };
    }
    return room.geoEngine.placePin(player.id, roundIndex, lat, lon);
  }

  confirmGeoAnswer(
    socketId: string,
    roundIndex: number,
    lat?: number,
    lon?: number,
  ): { ok: true; pin: GeoPlayerPinState } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-geo' || !room.geoEngine) {
      return { ok: false, error: 'No hay ninguna ronda de Vértice Geo activa.' };
    }
    return room.geoEngine.confirmAnswer(player.id, roundIndex, lat, lon);
  }

  nextGeoPhase(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-geo' || !auth.room.geoEngine) {
      return { ok: false, error: 'La partida de Vértice Geo no está abierta.' };
    }
    return auth.room.geoEngine.nextPhaseByHost();
  }

  playGeoAgain(
    socketId: string,
    keepSettings = true,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-geo' || !auth.room.geoEngine) {
      return { ok: false, error: 'La partida de Vértice Geo no está abierta.' };
    }
    return auth.room.geoEngine.playAgain(keepSettings);
  }

  getGeoPlayerPinForSocket(socketId: string): GeoPlayerPinState | null {
    const context = this.getPlayerContext(socketId);
    if (!context.ok || context.room.activeGameId !== 'vertice-geo' || !context.room.geoEngine) {
      return null;
    }
    return context.room.geoEngine.getPlayerPin(context.player.id);
  }

  updateDrawConfig(
    socketId: string,
    partial: Partial<DrawConfig>,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-draw' || !auth.room.drawEngine) {
      return { ok: false, error: 'La partida de Vértice Draw no está abierta.' };
    }
    return auth.room.drawEngine.updateConfig(partial);
  }

  startDrawMatch(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-draw' || !auth.room.drawEngine) {
      return { ok: false, error: 'La partida de Vértice Draw no está abierta.' };
    }
    return auth.room.drawEngine.startMatch();
  }

  chooseDrawWord(
    socketId: string,
    roundIndex: number,
    wordId: string,
  ): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-draw' || !room.drawEngine) {
      return { ok: false, error: 'No hay ninguna partida de Vértice Draw activa.' };
    }
    return room.drawEngine.chooseWord(player.id, roundIndex, wordId);
  }

  submitDrawGuess(
    socketId: string,
    roundIndex: number,
    guess: string,
  ): { ok: true; accepted: boolean } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-draw' || !room.drawEngine) {
      return { ok: false, error: 'No hay ninguna ronda de Vértice Draw activa.' };
    }
    return room.drawEngine.submitGuess(player.id, roundIndex, guess);
  }

  handleDrawStrokeStart(
    socketId: string,
    payload: DrawStrokeStartPayload,
  ): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-draw' || !room.drawEngine) {
      return { ok: false, error: 'No hay ningún lienzo activo.' };
    }
    return room.drawEngine.handleStrokeStart(player.id, payload);
  }

  handleDrawStrokeAppend(
    socketId: string,
    payload: DrawStrokeAppendPayload,
  ): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-draw' || !room.drawEngine) {
      return { ok: false, error: 'No hay ningún lienzo activo.' };
    }
    return room.drawEngine.handleStrokeAppend(player.id, payload);
  }

  handleDrawStrokeEnd(
    socketId: string,
    payload: DrawStrokeEndPayload,
  ): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-draw' || !room.drawEngine) {
      return { ok: false, error: 'No hay ningún lienzo activo.' };
    }
    return room.drawEngine.handleStrokeEnd(player.id, payload);
  }

  handleDrawUndo(socketId: string, roundIndex: number): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-draw' || !room.drawEngine) {
      return { ok: false, error: 'No hay ningún lienzo activo.' };
    }
    return room.drawEngine.handleUndo(player.id, roundIndex);
  }

  handleDrawRedo(socketId: string, roundIndex: number): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-draw' || !room.drawEngine) {
      return { ok: false, error: 'No hay ningún lienzo activo.' };
    }
    return room.drawEngine.handleRedo(player.id, roundIndex);
  }

  handleDrawClear(
    socketId: string,
    roundIndex: number,
  ): { ok: true } | { ok: false; error: string } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return context;
    }
    const { room, player } = context;
    if (room.activeGameId !== 'vertice-draw' || !room.drawEngine) {
      return { ok: false, error: 'No hay ningún lienzo activo.' };
    }
    return room.drawEngine.handleClear(player.id, roundIndex);
  }

  nextDrawPhase(socketId: string): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-draw' || !auth.room.drawEngine) {
      return { ok: false, error: 'La partida de Vértice Draw no está abierta.' };
    }
    return auth.room.drawEngine.nextPhaseByHost();
  }

  playDrawAgain(
    socketId: string,
    keepSettings = true,
  ): { ok: true } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }
    if (auth.room.activeGameId !== 'vertice-draw' || !auth.room.drawEngine) {
      return { ok: false, error: 'La partida de Vértice Draw no está abierta.' };
    }
    return auth.room.drawEngine.playAgain(keepSettings);
  }

  getDrawPrivateStateForSocket(socketId: string): DrawPrivateState | null {
    const context = this.getPlayerContext(socketId);
    if (!context.ok || context.room.activeGameId !== 'vertice-draw' || !context.room.drawEngine) {
      return null;
    }
    return context.room.drawEngine.getPrivateStateForPlayer(context.player.id);
  }

  getDrawCanvasSyncForRoom(code: string): DrawCanvasSyncPayload | null {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room || room.activeGameId !== 'vertice-draw' || !room.drawEngine) {
      return null;
    }
    return room.drawEngine.getCanvasSyncPayload();
  }

  transferHost(
    socketId: string,
    targetPlayerId: string,
  ): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const target = auth.room.players.find((p) => p.id === targetPlayerId);
    if (!target) {
      return { ok: false, error: 'El jugador elegido ya no está en la sala.' };
    }

    if (!target.connected) {
      return {
        ok: false,
        error: 'No podés transferir el anfitrión a un jugador que está desconectado.',
      };
    }

    for (const p of auth.room.players) {
      p.isHost = p.id === target.id;
    }

    return {
      ok: true,
      room: this.toPublicRoomState(auth.room),
    };
  }

  kickPlayer(
    socketId: string,
    targetPlayerId: string,
  ):
    | { ok: true; room: RoomState; kickedSocketId: string | null }
    | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const { room, callerPlayerId } = auth;
    const target = room.players.find((p) => p.id === targetPlayerId);
    if (!target) {
      return { ok: false, error: 'Ese jugador ya no se encuentra en la sala.' };
    }

    if (callerPlayerId && target.id === callerPlayerId) {
      return { ok: false, error: 'Usá el botón Salir si querés abandonar la sala.' };
    }

    const timer = room.playerDisconnectTimers.get(target.id);
    if (timer) {
      clearTimeout(timer);
      room.playerDisconnectTimers.delete(target.id);
    }

    const kickedSocketId = target.connected ? target.socketId : null;
    if (target.socketId) {
      this.socketToRoom.delete(target.socketId);
    }

    const wasHost = target.isHost;
    room.players = room.players.filter((p) => p.id !== target.id);
    room.controlSnapshots.delete(target.id);
    if (wasHost) {
      this.promoteNextHost(room);
    }
    this.syncAllActiveEngines(room);

    return {
      ok: true,
      room: this.toPublicRoomState(room),
      kickedSocketId,
    };
  }

  setRoomLock(
    socketId: string,
    locked: boolean,
  ): { ok: true; room: RoomState } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    auth.room.locked = Boolean(locked);
    return {
      ok: true,
      room: this.toPublicRoomState(auth.room),
    };
  }

  closeRoomByHost(socketId: string):
    | {
        ok: true;
        closedRoomCode: string;
        participantSocketIds: string[];
      }
    | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    const { room } = auth;
    const participantSocketIds = this.destroyRoom(room);
    return {
      ok: true,
      closedRoomCode: room.code,
      participantSocketIds,
    };
  }

  setControlTestLayout(
    socketId: string,
    layout: Exclude<ControlLayoutType, 'LOBBY_WAITING'> | null,
  ): { ok: true; room: RoomState; snapshots: PlayerControlSnapshot[] } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    if (
      layout !== null &&
      layout !== 'KART_HORIZONTAL' &&
      layout !== 'TRIVIA_OPTIONS' &&
      layout !== 'ACTION_COMBAT'
    ) {
      return { ok: false, error: 'Esquema de control no válido.' };
    }

    auth.room.activeControlTestLayout = layout;
    auth.room.controlSnapshots.clear();

    return {
      ok: true,
      room: this.toPublicRoomState(auth.room),
      snapshots: [],
    };
  }

  resetControlTestInputs(
    socketId: string,
  ): { ok: true; roomCode: string; snapshots: PlayerControlSnapshot[] } | { ok: false; error: string } {
    const auth = this.authorizeHostControl(socketId);
    if (!auth.ok) {
      return auth;
    }

    auth.room.controlSnapshots.clear();
    return {
      ok: true,
      roomCode: auth.room.code,
      snapshots: [],
    };
  }

  recordControlInput(
    socketId: string,
    payload: ControlInputPayload,
  ):
    | { ok: true; mode: 'TEST_BENCH'; roomCode: string; snapshots: PlayerControlSnapshot[] }
    | { ok: true; mode: 'GAME' }
    | { ok: false } {
    const context = this.getPlayerContext(socketId);
    if (!context.ok) {
      return { ok: false };
    }

    const { room, player } = context;

    if (room.activeGameId === 'apex-karts' && room.kartsEngine && payload.layout === 'KART_HORIZONTAL') {
      const accepted = room.kartsEngine.receiveControlInput(player.id, payload);
      return accepted ? { ok: true, mode: 'GAME' } : { ok: false };
    }

    if (!room.activeControlTestLayout || room.activeControlTestLayout !== payload.layout) {
      return { ok: false };
    }

    const existing = room.controlSnapshots.get(player.id);
    if (existing && typeof payload.seq === 'number' && payload.seq < existing.lastSeq) {
      return { ok: false };
    }

    const now = Date.now();

    if (payload.layout === 'KART_HORIZONTAL') {
      const steer = payload.steer === -1 || payload.steer === 1 ? payload.steer : 0;
      const snapshot: PlayerControlSnapshot = {
        playerId: player.id,
        layout: 'KART_HORIZONTAL',
        updatedAt: now,
        lastSeq: payload.seq ?? 0,
        kart: {
          steer,
          throttle: Boolean(payload.throttle),
          brake: Boolean(payload.brake),
          drift: Boolean(payload.drift),
          itemPressedAt: payload.useItem ? now : existing?.kart?.itemPressedAt ?? null,
        },
      };
      room.controlSnapshots.set(player.id, snapshot);
    } else if (payload.layout === 'TRIVIA_OPTIONS') {
      if (existing?.trivia?.locked) {
        return { ok: false };
      }
      if (
        payload.optionId !== 'A' &&
        payload.optionId !== 'B' &&
        payload.optionId !== 'C' &&
        payload.optionId !== 'D'
      ) {
        return { ok: false };
      }
      const snapshot: PlayerControlSnapshot = {
        playerId: player.id,
        layout: 'TRIVIA_OPTIONS',
        updatedAt: now,
        lastSeq: payload.seq ?? 0,
        trivia: {
          selectedOptionId: payload.optionId,
          locked: true,
          answeredAt: now,
        },
      };
      room.controlSnapshots.set(player.id, snapshot);
    } else if (payload.layout === 'ACTION_COMBAT') {
      const x = payload.x === -1 || payload.x === 1 ? payload.x : 0;
      const y = payload.y === -1 || payload.y === 1 ? payload.y : 0;
      const snapshot: PlayerControlSnapshot = {
        playerId: player.id,
        layout: 'ACTION_COMBAT',
        updatedAt: now,
        lastSeq: payload.seq ?? 0,
        actionPad: {
          x,
          y,
          primary: Boolean(payload.primary),
          secondary: Boolean(payload.secondary),
        },
      };
      room.controlSnapshots.set(player.id, snapshot);
    }

    return {
      ok: true,
      mode: 'TEST_BENCH',
      roomCode: room.code,
      snapshots: Array.from(room.controlSnapshots.values()),
    };
  }

  getControlSnapshotsForRoom(code: string): PlayerControlSnapshot[] {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) {
      return [];
    }
    return Array.from(room.controlSnapshots.values());
  }

  handleUnexpectedDisconnect(socketId: string): {
    updatedRoom?: RoomState;
  } {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) {
      return {};
    }

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(membership.code);
    if (!room) {
      return {};
    }

    if (membership.role === 'TV') {
      if (room.hostTvSocketId !== socketId) {
        return {};
      }
      room.hostTvSocketId = null;
      room.tvConnected = false;

      if (room.tvDisconnectTimer) {
        clearTimeout(room.tvDisconnectTimer);
      }

      room.tvDisconnectTimer = setTimeout(() => {
        if (!this.rooms.has(room.code) || room.tvConnected) {
          return;
        }
        const playerSockets = this.destroyRoom(room);
        this.onRoomExpired?.(room.code, playerSockets);
      }, this.tvGraceMs);

      return { updatedRoom: this.toPublicRoomState(room) };
    }

    const player = room.players.find((p) => p.id === membership.playerId);
    if (!player || player.socketId !== socketId) {
      return {};
    }

    player.connected = false;
    player.disconnectedAt = Date.now();

    const prevTimer = room.playerDisconnectTimers.get(player.id);
    if (prevTimer) {
      clearTimeout(prevTimer);
    }

    const timer = setTimeout(() => {
      room.playerDisconnectTimers.delete(player.id);
      const currentRoom = this.rooms.get(room.code);
      if (!currentRoom) {
        return;
      }

      const target = currentRoom.players.find((p) => p.id === player.id);
      if (!target || target.connected) {
        return;
      }

      const wasHost = target.isHost;
      currentRoom.players = currentRoom.players.filter((p) => p.id !== player.id);
      const removedSnapshot = currentRoom.controlSnapshots.delete(player.id);
      if (wasHost) {
        this.promoteNextHost(currentRoom);
      }
      this.syncAllActiveEngines(currentRoom);

      this.onRoomUpdated?.(this.toPublicRoomState(currentRoom));
      if (removedSnapshot) {
        this.onControlSnapshotsUpdated?.(
          currentRoom.code,
          Array.from(currentRoom.controlSnapshots.values()),
        );
      }
    }, this.playerGraceMs);

    room.playerDisconnectTimers.set(player.id, timer);
    this.syncAllActiveEngines(room);

    return { updatedRoom: this.toPublicRoomState(room) };
  }

  leaveExplicitly(socketId: string): {
    closedRoomCode?: string;
    closedPlayerSocketIds?: string[];
    updatedRoom?: RoomState;
  } {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) {
      return {};
    }

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(membership.code);
    if (!room) {
      return {};
    }

    if (membership.role === 'TV') {
      if (room.hostTvSocketId !== socketId) {
        return {};
      }
      const playerSockets = this.destroyRoom(room);
      return {
        closedRoomCode: room.code,
        closedPlayerSocketIds: playerSockets,
      };
    }

    const leavingPlayer = room.players.find((p) => p.id === membership.playerId);
    if (!leavingPlayer) {
      return {};
    }

    const timer = room.playerDisconnectTimers.get(leavingPlayer.id);
    if (timer) {
      clearTimeout(timer);
      room.playerDisconnectTimers.delete(leavingPlayer.id);
    }

    const wasHost = leavingPlayer.isHost;
    room.players = room.players.filter((p) => p.id !== leavingPlayer.id);
    room.controlSnapshots.delete(leavingPlayer.id);

    if (wasHost) {
      this.promoteNextHost(room);
    }
    this.syncAllActiveEngines(room);

    return {
      updatedRoom: this.toPublicRoomState(room),
    };
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  getRoomCodeForSocket(socketId: string): string | undefined {
    return this.socketToRoom.get(socketId)?.code;
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.disposeSingleGameEngines(room);
      room.tournamentEngine = null;
      if (room.tvDisconnectTimer) {
        clearTimeout(room.tvDisconnectTimer);
      }
      for (const timer of room.playerDisconnectTimers.values()) {
        clearTimeout(timer);
      }
      room.playerDisconnectTimers.clear();
    }
    this.rooms.clear();
    this.socketToRoom.clear();
  }

  private destroyRoom(room: InternalRoom): string[] {
    this.disposeSingleGameEngines(room);
    room.tournamentEngine = null;
    if (room.tvDisconnectTimer) {
      clearTimeout(room.tvDisconnectTimer);
      room.tvDisconnectTimer = null;
    }
    for (const timer of room.playerDisconnectTimers.values()) {
      clearTimeout(timer);
    }
    room.playerDisconnectTimers.clear();

    const socketsToNotify: string[] = [];
    if (room.hostTvSocketId) {
      this.socketToRoom.delete(room.hostTvSocketId);
      socketsToNotify.push(room.hostTvSocketId);
    }
    for (const p of room.players) {
      if (p.socketId) {
        this.socketToRoom.delete(p.socketId);
        if (p.connected) {
          socketsToNotify.push(p.socketId);
        }
      }
    }

    this.rooms.delete(room.code);
    return socketsToNotify;
  }

  /**
   * Regla determinista de transferencia de anfitrión:
   * Se asigna al jugador actualmente conectado que ingresó primero a la sala.
   * Si ninguno estuviera conectado en ese instante, se asigna al más antiguo en gracia.
   */
  private promoteNextHost(room: InternalRoom): void {
    if (room.players.length === 0) {
      return;
    }

    const connectedSorted = room.players
      .filter((p) => p.connected)
      .sort((a, b) => a.joinedAt - b.joinedAt);

    const candidate =
      connectedSorted[0] ?? [...room.players].sort((a, b) => a.joinedAt - b.joinedAt)[0];

    for (const p of room.players) {
      p.isHost = p.id === candidate.id;
    }
  }

  private authorizeHostControl(
    socketId: string,
  ): { ok: true; room: InternalRoom; callerPlayerId?: string } | { ok: false; error: string } {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) {
      return { ok: false, error: 'No estás dentro de una sala activa.' };
    }

    const room = this.rooms.get(membership.code);
    if (!room) {
      return { ok: false, error: 'La sala ya no existe.' };
    }

    const isTv = membership.role === 'TV' && room.hostTvSocketId === socketId;
    const hostPlayer =
      membership.role === 'PLAYER'
        ? room.players.find((p) => p.id === membership.playerId && p.isHost)
        : undefined;

    if (!isTv && !hostPlayer) {
      return {
        ok: false,
        error: 'Solo la pantalla principal o el anfitrión pueden realizar esta acción.',
      };
    }

    return { ok: true, room, callerPlayerId: hostPlayer?.id };
  }

  private getPlayerContext(
    socketId: string,
  ): { ok: true; room: InternalRoom; player: InternalPlayer } | { ok: false; error: string } {
    const membership = this.socketToRoom.get(socketId);
    if (!membership || membership.role !== 'PLAYER' || !membership.playerId) {
      return { ok: false, error: 'No estás conectado a ninguna sala.' };
    }

    const room = this.rooms.get(membership.code);
    if (!room) {
      return { ok: false, error: 'La sala ya no existe.' };
    }

    const player = room.players.find((item) => item.id === membership.playerId);
    if (!player) {
      return { ok: false, error: 'No se encontró tu jugador en la sala.' };
    }

    return { ok: true, room, player };
  }

  private validateNickname(
    rawNickname: string,
    existingPlayers: Player[],
    ignorePlayerId?: string,
  ): { ok: true; nickname: string } | { ok: false; error: string } {
    const cleaned = rawNickname.replace(/\s+/g, ' ').trim();
    if (cleaned.length < MIN_NICKNAME_LENGTH) {
      return {
        ok: false,
        error: `El apodo debe tener al menos ${MIN_NICKNAME_LENGTH} caracteres.`,
      };
    }
    if (cleaned.length > MAX_NICKNAME_LENGTH) {
      return {
        ok: false,
        error: `El apodo no puede superar los ${MAX_NICKNAME_LENGTH} caracteres.`,
      };
    }

    const duplicate = existingPlayers.some(
      (p) => p.id !== ignorePlayerId && p.nickname.toLowerCase() === cleaned.toLowerCase(),
    );
    if (duplicate) {
      return {
        ok: false,
        error: 'Ese apodo ya está en uso en esta sala. Elegí otro nombre.',
      };
    }

    return { ok: true, nickname: cleaned };
  }

  private pickAvailableColor(
    existingPlayers: Player[],
    preferredColorId?: string,
  ): PlayerColorSlot {
    const usedIds = new Set(existingPlayers.map((p) => p.colorId));
    if (preferredColorId) {
      const preferred = PLAYER_COLORS.find((c) => c.id === preferredColorId && !usedIds.has(c.id));
      if (preferred) {
        return preferred;
      }
    }
    const available = PLAYER_COLORS.find((c) => !usedIds.has(c.id));
    return available ?? PLAYER_COLORS[existingPlayers.length % PLAYER_COLORS.length];
  }

  private generateUniqueCode(): string {
    let code = '';
    do {
      code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
        const index = crypto.randomInt(0, CODE_ALPHABET.length);
        code += CODE_ALPHABET[index];
      }
    } while (this.rooms.has(code));
    return code;
  }

  private toPublicPlayer(player: InternalPlayer): Player {
    return {
      id: player.id,
      socketId: player.socketId,
      nickname: player.nickname,
      colorId: player.colorId,
      colorHex: player.colorHex,
      emblem: player.emblem,
      isHost: player.isHost,
      connected: player.connected,
      disconnectedAt: player.disconnectedAt,
      joinedAt: player.joinedAt,
      score: player.score,
    };
  }

  getPublicRoomByCode(code: string): RoomState | null {
    const room = this.rooms.get(code.trim().toUpperCase());
    return room ? this.toPublicRoomState(room) : null;
  }

  private toPublicRoomState(room: InternalRoom): RoomState {
    return {
      code: room.code,
      status: room.status,
      createdAt: room.createdAt,
      selectedGameId: room.selectedGameId,
      activeGameId: room.activeGameId,
      activeControlTestLayout: room.activeControlTestLayout,
      trivia: room.triviaEngine ? room.triviaEngine.getPublicState() : null,
      karts: room.kartsEngine ? room.kartsEngine.getPublicState() : null,
      geo: room.geoEngine ? room.geoEngine.getPublicState() : null,
      draw: room.drawEngine ? room.drawEngine.getPublicState() : null,
      racing3d: room.racing3dEngine ? room.racing3dEngine.getPublicState() : null,
      golf3d: room.golf3dEngine ? room.golf3dEngine.getPublicState() : null,
      coop: room.coopEngine ? room.coopEngine.getPublicState() : null,
      tournament: room.tournamentEngine ? room.tournamentEngine.getPublicState() : null,
      tvConnected: room.tvConnected,
      locked: room.locked,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      players: room.players.map((p) => this.toPublicPlayer(p)),
    };
  }
}
