export const MAX_PLAYERS_PER_ROOM = 8;
export const ROOM_CODE_LENGTH = 5;
export const MIN_NICKNAME_LENGTH = 2;
export const MAX_NICKNAME_LENGTH = 16;

export const DEFAULT_PLAYER_GRACE_MS = 45_000;
export const DEFAULT_TV_GRACE_MS = 30_000;

export interface PlayerColorSlot {
  id: string;
  name: string;
  hex: string;
  softBg: string;
  textOnColor: string;
  emblem: string;
}

export const PLAYER_COLORS: readonly PlayerColorSlot[] = [
  {
    id: 'amber',
    name: 'Ámbar',
    hex: '#F59E0B',
    softBg: 'rgba(245, 158, 11, 0.14)',
    textOnColor: '#090B10',
    emblem: '▲',
  },
  {
    id: 'sky',
    name: 'Azul',
    hex: '#38BDF8',
    softBg: 'rgba(56, 189, 248, 0.14)',
    textOnColor: '#090B10',
    emblem: '●',
  },
  {
    id: 'emerald',
    name: 'Esmeralda',
    hex: '#34D399',
    softBg: 'rgba(52, 211, 153, 0.14)',
    textOnColor: '#090B10',
    emblem: '◆',
  },
  {
    id: 'rose',
    name: 'Carmesí',
    hex: '#FB7185',
    softBg: 'rgba(251, 113, 133, 0.14)',
    textOnColor: '#090B10',
    emblem: '■',
  },
  {
    id: 'violet',
    name: 'Violeta',
    hex: '#A78BFA',
    softBg: 'rgba(167, 139, 250, 0.14)',
    textOnColor: '#090B10',
    emblem: '★',
  },
  {
    id: 'orange',
    name: 'Naranja',
    hex: '#FB923C',
    softBg: 'rgba(251, 146, 60, 0.14)',
    textOnColor: '#090B10',
    emblem: '✚',
  },
  {
    id: 'teal',
    name: 'Turquesa',
    hex: '#2DD4BF',
    softBg: 'rgba(45, 212, 191, 0.14)',
    textOnColor: '#090B10',
    emblem: '⬟',
  },
  {
    id: 'lime',
    name: 'Lima',
    hex: '#A3E635',
    softBg: 'rgba(163, 230, 53, 0.14)',
    textOnColor: '#090B10',
    emblem: '✦',
  },
] as const;

import type { CoopPublicState } from './coop/types.ts';
import type { DrawPublicState } from './draw/types.ts';
import type { GeoPublicState } from './geo/types.ts';
import type { Golf3DPublicState } from './golf3d/types.ts';
import type { KartPublicState } from './karts/types.ts';
import type { Racing3DPublicState } from './racing3d/types.ts';
import type { TournamentPublicState } from './tournament/types.ts';
import type { TriviaPublicState } from './triviaTypes.ts';

export type RoomStatus = 'LOBBY' | 'IN_GAME' | 'RESULTS';

export interface Player {
  id: string;
  socketId: string;
  nickname: string;
  colorId: string;
  colorHex: string;
  emblem: string;
  isHost: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  joinedAt: number;
  score: number;
}

export interface RoomState {
  code: string;
  status: RoomStatus;
  createdAt: number;
  selectedGameId: string | null;
  activeGameId: string | null;
  activeControlTestLayout: Exclude<ControlLayoutType, 'LOBBY_WAITING'> | null;
  trivia: TriviaPublicState | null;
  karts: KartPublicState | null;
  geo: GeoPublicState | null;
  draw: DrawPublicState | null;
  racing3d: Racing3DPublicState | null;
  golf3d: Golf3DPublicState | null;
  coop: CoopPublicState | null;
  tournament: TournamentPublicState | null;
  tvConnected: boolean;
  locked: boolean;
  players: Player[];
  maxPlayers: number;
}

export type GameGenre =
  | 'carreras'
  | 'trivia'
  | 'geografia'
  | 'dibujo'
  | 'combates'
  | 'reflejos'
  | 'fiesta'
  | 'plataformas'
  | 'deportes'
  | 'estrategia';

export type ControlLayoutType =
  | 'LOBBY_WAITING'
  | 'KART_HORIZONTAL'
  | 'TRIVIA_OPTIONS'
  | 'ACTION_COMBAT';

export interface GameCatalogItem {
  id: string;
  title: string;
  genre: GameGenre;
  genreLabel: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  durationLabel: string;
  coverImage: string;
  accentHex: string;
  controlLayout: ControlLayoutType;
  controlSummary: string;
  availability: 'PLAYABLE' | 'COMING_STAGE_4';
}
