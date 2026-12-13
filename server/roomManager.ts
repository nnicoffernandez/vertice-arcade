import crypto from 'node:crypto';
import { getGameById } from '../src/shared/gameRegistry.ts';
import {
  MAX_NICKNAME_LENGTH,
  MAX_PLAYERS_PER_ROOM,
  MIN_NICKNAME_LENGTH,
  PLAYER_COLORS,
  ROOM_CODE_LENGTH,
  type Player,
  type PlayerColorSlot,
  type RoomState,
} from '../src/shared/types.ts';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface InternalRoom {
  code: string;
  hostTvSocketId: string;
  status: 'LOBBY' | 'IN_GAME' | 'RESULTS';
  createdAt: number;
  selectedGameId: string | null;
  players: Player[];
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketToRoom = new Map<string, { code: string; role: 'TV' | 'PLAYER'; playerId?: string }>();

  createRoom(hostTvSocketId: string): RoomState {
    this.removeSocketFromCurrentRoom(hostTvSocketId);

    const code = this.generateUniqueCode();
    const room: InternalRoom = {
      code,
      hostTvSocketId,
      status: 'LOBBY',
      createdAt: Date.now(),
      selectedGameId: 'apex-karts',
      players: [],
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(hostTvSocketId, { code, role: 'TV' });
    return this.toPublicRoomState(room);
  }

  joinRoom(
    socketId: string,
    rawCode: string,
    rawNickname: string,
    preferredColorId?: string,
  ): { ok: true; room: RoomState; player: Player } | { ok: false; error: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);

    if (!room) {
      return { ok: false, error: 'No encontramos ninguna sala activa con ese código.' };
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

    this.removeSocketFromCurrentRoom(socketId);

    const color = this.pickAvailableColor(room.players, preferredColorId);
    const isHost = room.players.length === 0;

    const player: Player = {
      id: crypto.randomUUID(),
      socketId,
      nickname: nicknameValidation.nickname,
      colorId: color.id,
      colorHex: color.hex,
      emblem: color.emblem,
      isHost,
      connected: true,
      joinedAt: Date.now(),
      score: 0,
    };

    room.players.push(player);
    this.socketToRoom.set(socketId, { code, role: 'PLAYER', playerId: player.id });

    return {
      ok: true,
      room: this.toPublicRoomState(room),
      player: { ...player },
    };
  }

  updatePlayerNickname(
    socketId: string,
    rawNickname: string,
  ): { ok: true; room: RoomState; player: Player } | { ok: false; error: string } {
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

    const validation = this.validateNickname(rawNickname, room.players, player.id);
    if (!validation.ok) {
      return { ok: false, error: validation.error };
    }

    player.nickname = validation.nickname;
    return {
      ok: true,
      room: this.toPublicRoomState(room),
      player: { ...player },
    };
  }

  updatePlayerColor(
    socketId: string,
    colorId: string,
  ): { ok: true; room: RoomState; player: Player } | { ok: false; error: string } {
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

    return {
      ok: true,
      room: this.toPublicRoomState(room),
      player: { ...player },
    };
  }

  selectGame(
    socketId: string,
    gameId: string | null,
  ): { ok: true; room: RoomState } | { ok: false; error: string } {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) {
      return { ok: false, error: 'No estás dentro de una sala activa.' };
    }

    const room = this.rooms.get(membership.code);
    if (!room) {
      return { ok: false, error: 'La sala ya no existe.' };
    }

    const isTv = membership.role === 'TV' && room.hostTvSocketId === socketId;
    const isHostPlayer =
      membership.role === 'PLAYER' &&
      room.players.some((p) => p.id === membership.playerId && p.isHost);

    if (!isTv && !isHostPlayer) {
      return { ok: false, error: 'Solo la pantalla principal o el anfitrión pueden cambiar el juego.' };
    }

    if (gameId !== null && !getGameById(gameId)) {
      return { ok: false, error: 'El juego seleccionado no existe en el catálogo.' };
    }

    room.selectedGameId = gameId;
    return {
      ok: true,
      room: this.toPublicRoomState(room),
    };
  }

  handleDisconnect(socketId: string): {
    closedRoomCode?: string;
    closedPlayerSocketIds?: string[];
    updatedRoom?: RoomState;
  } {
    return this.removeSocketFromCurrentRoom(socketId);
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  getRoomCodeForSocket(socketId: string): string | undefined {
    return this.socketToRoom.get(socketId)?.code;
  }

  private removeSocketFromCurrentRoom(socketId: string): {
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
      const playerSocketIds = room.players.map((p) => p.socketId);
      for (const p of room.players) {
        this.socketToRoom.delete(p.socketId);
      }
      this.rooms.delete(room.code);
      return {
        closedRoomCode: room.code,
        closedPlayerSocketIds: playerSocketIds,
      };
    }

    const prevCount = room.players.length;
    const leavingPlayer = room.players.find((p) => p.id === membership.playerId);
    room.players = room.players.filter((p) => p.id !== membership.playerId);

    if (room.players.length !== prevCount && leavingPlayer?.isHost && room.players.length > 0) {
      room.players[0].isHost = true;
    }

    return {
      updatedRoom: this.toPublicRoomState(room),
    };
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

  private pickAvailableColor(existingPlayers: Player[], preferredColorId?: string): PlayerColorSlot {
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

  private toPublicRoomState(room: InternalRoom): RoomState {
    return {
      code: room.code,
      status: room.status,
      createdAt: room.createdAt,
      selectedGameId: room.selectedGameId,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      players: room.players.map((p) => ({ ...p })),
    };
  }
}
