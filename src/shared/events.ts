import type { Player, RoomState } from './types.ts';

export type ActionResult<T = void> =
  | (T extends void ? { ok: true } : { ok: true } & T)
  | { ok: false; error: string };

export interface ClientToServerEvents {
  'room:create': (
    callback: (result: ActionResult<{ room: RoomState }>) => void,
  ) => void;
  'room:join': (
    payload: { code: string; nickname: string; colorId?: string },
    callback: (result: ActionResult<{ room: RoomState; player: Player }>) => void,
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
}

export interface ServerToClientEvents {
  'room:state': (room: RoomState) => void;
  'room:closed': (payload: { reason: string }) => void;
  'player:updated': (player: Player) => void;
}
