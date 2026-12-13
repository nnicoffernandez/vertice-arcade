import type { Server, Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../src/shared/events.ts';
import type { RoomManager } from './roomManager.ts';

type ArcadeServer = Server<ClientToServerEvents, ServerToClientEvents>;
type ArcadeSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export function registerSocketHandlers(io: ArcadeServer, roomManager: RoomManager): void {
  io.on('connection', (socket: ArcadeSocket) => {
    socket.on('room:create', (callback) => {
      try {
        const previousCode = roomManager.getRoomCodeForSocket(socket.id);
        if (previousCode) {
          void socket.leave(previousCode);
        }

        const room = roomManager.createRoom(socket.id);
        void socket.join(room.code);
        callback({ ok: true, room });
      } catch {
        callback({ ok: false, error: 'No se pudo crear la sala. Intentá nuevamente.' });
      }
    });

    socket.on('room:join', (payload, callback) => {
      try {
        const previousCode = roomManager.getRoomCodeForSocket(socket.id);
        if (previousCode) {
          void socket.leave(previousCode);
        }

        const result = roomManager.joinRoom(
          socket.id,
          payload?.code ?? '',
          payload?.nickname ?? '',
          payload?.colorId,
        );

        if (!result.ok) {
          callback(result);
          return;
        }

        void socket.join(result.room.code);
        callback({ ok: true, room: result.room, player: result.player });
        io.to(result.room.code).emit('room:state', result.room);
      } catch {
        callback({ ok: false, error: 'Ocurrió un error al intentar unirse a la sala.' });
      }
    });

    socket.on('player:updateNickname', (payload, callback) => {
      const result = roomManager.updatePlayerNickname(socket.id, payload?.nickname ?? '');
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      socket.emit('player:updated', result.player);
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('player:updateColor', (payload, callback) => {
      const result = roomManager.updatePlayerColor(socket.id, payload?.colorId ?? '');
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      socket.emit('player:updated', result.player);
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('host:selectGame', (payload, callback) => {
      const result = roomManager.selectGame(socket.id, payload?.gameId ?? null);
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('room:leave', () => {
      handleLeaveOrDisconnect(io, roomManager, socket);
    });

    socket.on('room:close', () => {
      handleLeaveOrDisconnect(io, roomManager, socket);
    });

    socket.on('disconnect', () => {
      handleLeaveOrDisconnect(io, roomManager, socket);
    });
  });
}

function handleLeaveOrDisconnect(
  io: ArcadeServer,
  roomManager: RoomManager,
  socket: ArcadeSocket,
): void {
  const outcome = roomManager.handleDisconnect(socket.id);

  if (outcome.closedRoomCode) {
    void socket.leave(outcome.closedRoomCode);
    for (const playerSocketId of outcome.closedPlayerSocketIds ?? []) {
      const targetSocket = io.sockets.sockets.get(playerSocketId);
      if (targetSocket) {
        targetSocket.emit('room:closed', {
          reason: 'La pantalla principal cerró la sala.',
        });
        void targetSocket.leave(outcome.closedRoomCode);
      }
    }
    return;
  }

  if (outcome.updatedRoom) {
    void socket.leave(outcome.updatedRoom.code);
    io.to(outcome.updatedRoom.code).emit('room:state', outcome.updatedRoom);
  }
}
