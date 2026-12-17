import type { Server, Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../src/shared/events.ts';
import type { RoomState } from '../src/shared/types.ts';
import type { RoomManager } from './roomManager.ts';

type ArcadeServer = Server<ClientToServerEvents, ServerToClientEvents>;
type ArcadeSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export function registerSocketHandlers(io: ArcadeServer, roomManager: RoomManager): void {
  io.on('connection', (socket: ArcadeSocket) => {
    socket.on('room:create', (callback) => {
      try {
        const previousCode = roomManager.getRoomCodeForSocket(socket.id);
        const { room, tvToken, previousRoomUpdate, closedPreviousRoom } =
          roomManager.createRoom(socket.id);

        if (previousCode && previousCode !== room.code) {
          void socket.leave(previousCode);
        }

        notifyPreviousRoomTransition(
          io,
          roomManager,
          room.code,
          previousRoomUpdate,
          closedPreviousRoom,
        );

        void socket.join(room.code);
        callback({ ok: true, room, tvToken });
      } catch {
        callback({ ok: false, error: 'No se pudo crear la sala. Intentá nuevamente.' });
      }
    });

    socket.on('room:reconnectHost', (payload, callback) => {
      try {
        const result = roomManager.reconnectHost(
          socket.id,
          payload?.code ?? '',
          payload?.tvToken ?? '',
        );

        if (!result.ok) {
          callback(result);
          return;
        }

        if (result.replacedSocketId) {
          const oldSocket = io.sockets.sockets.get(result.replacedSocketId);
          if (oldSocket) {
            oldSocket.emit('session:replaced', {
              reason: 'La pantalla principal se reconectó desde otra ventana.',
            });
            void oldSocket.leave(result.room.code);
          }
        }

        void socket.join(result.room.code);
        callback({ ok: true, room: result.room });
        io.to(result.room.code).emit('room:state', result.room);
        if (result.room.activeControlTestLayout) {
          socket.emit('control:snapshot', roomManager.getControlSnapshotsForRoom(result.room.code));
        }
        const kartsFrame = roomManager.getKartsFrameForRoom(result.room.code);
        if (kartsFrame) {
          socket.emit('karts:frame', kartsFrame);
        }
        const racing3dFrame = roomManager.getRacing3dFrameForRoom(result.room.code);
        if (racing3dFrame) {
          socket.emit('racing3d:frame', racing3dFrame);
        }
        const golf3dFrame = roomManager.getGolf3dFrameForRoom(result.room.code);
        if (golf3dFrame) {
          socket.emit('golf3d:frame', golf3dFrame);
        }
        const coopFrame = roomManager.getCoopFrameForRoom(result.room.code);
        if (coopFrame) {
          socket.emit('coop:frame', coopFrame);
        }
        const drawCanvas = roomManager.getDrawCanvasSyncForRoom(result.room.code);
        if (drawCanvas) {
          socket.emit('draw:canvasSync', drawCanvas);
        }
      } catch {
        callback({ ok: false, error: 'No se pudo restaurar la pantalla principal.' });
      }
    });

    socket.on('room:join', (payload, callback) => {
      try {
        const previousCode = roomManager.getRoomCodeForSocket(socket.id);

        const result = roomManager.joinRoom(
          socket.id,
          payload?.code ?? '',
          payload?.nickname ?? '',
          payload?.colorId,
          payload?.previousSessionToken,
        );

        if (!result.ok) {
          callback(result);
          return;
        }

        if (previousCode && previousCode !== result.room.code) {
          void socket.leave(previousCode);
        }

        notifyPreviousRoomTransition(
          io,
          roomManager,
          result.room.code,
          result.previousRoomUpdate,
          result.closedPreviousRoom,
        );

        void socket.join(result.room.code);
        callback({
          ok: true,
          room: result.room,
          player: result.player,
          sessionToken: result.sessionToken,
        });
        io.to(result.room.code).emit('room:state', result.room);
        if (result.room.activeControlTestLayout) {
          socket.emit('control:snapshot', roomManager.getControlSnapshotsForRoom(result.room.code));
        }
        const kartsFrame = roomManager.getKartsFrameForRoom(result.room.code);
        if (kartsFrame) {
          socket.emit('karts:frame', kartsFrame);
        }
        const racing3dFrame = roomManager.getRacing3dFrameForRoom(result.room.code);
        if (racing3dFrame) {
          socket.emit('racing3d:frame', racing3dFrame);
        }
        const golf3dFrame = roomManager.getGolf3dFrameForRoom(result.room.code);
        if (golf3dFrame) {
          socket.emit('golf3d:frame', golf3dFrame);
        }
        const geoPin = roomManager.getGeoPlayerPinForSocket(socket.id);
        if (geoPin) {
          socket.emit('geo:myPin', geoPin);
        }
        const drawPrivate = roomManager.getDrawPrivateStateForSocket(socket.id);
        if (drawPrivate) {
          socket.emit('draw:privateState', drawPrivate);
        }
        const drawCanvas = roomManager.getDrawCanvasSyncForRoom(result.room.code);
        if (drawCanvas) {
          socket.emit('draw:canvasSync', drawCanvas);
        }
      } catch {
        callback({ ok: false, error: 'Ocurrió un error al intentar unirse a la sala.' });
      }
    });

    socket.on('room:reconnectPlayer', (payload, callback) => {
      try {
        const result = roomManager.reconnectPlayer(socket.id, {
          code: payload?.code ?? '',
          playerId: payload?.playerId ?? '',
          sessionToken: payload?.sessionToken ?? '',
          requireDisconnected: payload?.requireDisconnected,
        });

        if (!result.ok) {
          callback(result);
          return;
        }

        if (result.replacedSocketId) {
          const oldSocket = io.sockets.sockets.get(result.replacedSocketId);
          if (oldSocket) {
            oldSocket.emit('session:replaced', {
              reason: 'Tu sesión se retomó desde otra pestaña o dispositivo.',
            });
            void oldSocket.leave(result.room.code);
          }
        }

        void socket.join(result.room.code);
        callback({
          ok: true,
          room: result.room,
          player: result.player,
          sessionToken: result.sessionToken,
        });
        io.to(result.room.code).emit('room:state', result.room);
        if (result.room.activeControlTestLayout) {
          socket.emit('control:snapshot', roomManager.getControlSnapshotsForRoom(result.room.code));
        }
        const kartsFrame = roomManager.getKartsFrameForRoom(result.room.code);
        if (kartsFrame) {
          socket.emit('karts:frame', kartsFrame);
        }
        const racing3dFrame = roomManager.getRacing3dFrameForRoom(result.room.code);
        if (racing3dFrame) {
          socket.emit('racing3d:frame', racing3dFrame);
        }
        const golf3dFrame = roomManager.getGolf3dFrameForRoom(result.room.code);
        if (golf3dFrame) {
          socket.emit('golf3d:frame', golf3dFrame);
        }
        const geoPin = roomManager.getGeoPlayerPinForSocket(socket.id);
        if (geoPin) {
          socket.emit('geo:myPin', geoPin);
        }
        const drawPrivate = roomManager.getDrawPrivateStateForSocket(socket.id);
        if (drawPrivate) {
          socket.emit('draw:privateState', drawPrivate);
        }
        const drawCanvas = roomManager.getDrawCanvasSyncForRoom(result.room.code);
        if (drawCanvas) {
          socket.emit('draw:canvasSync', drawCanvas);
        }
      } catch {
        callback({
          ok: false,
          errorCode: 'INVALID',
          error: 'No se pudo recuperar tu sesión en la sala.',
        });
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

    socket.on('host:startGame', (payload, callback) => {
      const result = roomManager.startGame(socket.id, payload?.gameId ?? '');
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
      io.to(result.room.code).emit('trivia:state', result.room.trivia);
      io.to(result.room.code).emit('karts:state', result.room.karts);
      io.to(result.room.code).emit('geo:state', result.room.geo);
      io.to(result.room.code).emit('draw:state', result.room.draw);
      io.to(result.room.code).emit('racing3d:state', result.room.racing3d);
      io.to(result.room.code).emit('golf3d:state', result.room.golf3d);
      io.to(result.room.code).emit('coop:state', result.room.coop);
      io.to(result.room.code).emit('tournament:state', result.room.tournament);
    });

    socket.on('host:returnToLobby', (callback) => {
      const result = roomManager.returnToLobby(socket.id);
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      io.to(result.room.code).emit('trivia:state', null);
      io.to(result.room.code).emit('karts:state', null);
      io.to(result.room.code).emit('geo:state', null);
      io.to(result.room.code).emit('draw:state', null);
      io.to(result.room.code).emit('draw:privateState', null);
      io.to(result.room.code).emit('racing3d:state', null);
      io.to(result.room.code).emit('golf3d:state', null);
      io.to(result.room.code).emit('coop:state', null);
      io.to(result.room.code).emit('tournament:state', null);
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('trivia:updateConfig', (payload, callback) => {
      const result = roomManager.updateTriviaConfig(socket.id, payload ?? {});
      callback(result);
    });

    socket.on('trivia:startMatch', (callback) => {
      const result = roomManager.startTriviaMatch(socket.id);
      callback(result);
    });

    socket.on('trivia:nextPhase', (callback) => {
      const result = roomManager.nextTriviaPhase(socket.id);
      callback(result);
    });

    socket.on('trivia:playAgain', (payload, callback) => {
      const result = roomManager.playTriviaAgain(socket.id, payload?.keepSettings ?? true);
      callback(result);
    });

    socket.on('trivia:submitAnswer', (payload, callback) => {
      const result = roomManager.submitTriviaAnswer(
        socket.id,
        Number(payload?.questionIndex),
        payload?.optionIndex,
      );
      callback(result);
    });

    socket.on('karts:updateSetup', (payload, callback) => {
      const result = roomManager.updateKartSetup(socket.id, payload ?? {});
      callback(result);
    });

    socket.on('karts:updateConfig', (payload, callback) => {
      const result = roomManager.updateKartConfig(socket.id, payload ?? {});
      callback(result);
    });

    socket.on('karts:startRace', (callback) => {
      const result = roomManager.startKartRace(socket.id);
      callback(result);
    });

    socket.on('karts:playAgain', (payload, callback) => {
      const result = roomManager.playKartAgain(socket.id, payload?.keepTrack ?? true);
      callback(result);
    });

    socket.on('geo:updateConfig', (payload, callback) => {
      const result = roomManager.updateGeoConfig(socket.id, payload ?? {});
      callback(result);
    });

    socket.on('geo:startMatch', (callback) => {
      const result = roomManager.startGeoMatch(socket.id);
      callback(result);
    });

    socket.on('geo:placePin', (payload, callback) => {
      const result = roomManager.placeGeoPin(
        socket.id,
        Number(payload?.roundIndex),
        Number(payload?.lat),
        Number(payload?.lon),
      );
      callback(result);
    });

    socket.on('geo:confirmAnswer', (payload, callback) => {
      const result = roomManager.confirmGeoAnswer(
        socket.id,
        Number(payload?.roundIndex),
        typeof payload?.lat === 'number' ? payload.lat : undefined,
        typeof payload?.lon === 'number' ? payload.lon : undefined,
      );
      callback(result);
    });

    socket.on('geo:nextPhase', (callback) => {
      const result = roomManager.nextGeoPhase(socket.id);
      callback(result);
    });

    socket.on('geo:playAgain', (payload, callback) => {
      const result = roomManager.playGeoAgain(socket.id, payload?.keepSettings ?? true);
      callback(result);
    });

    socket.on('draw:updateConfig', (payload, callback) => {
      const result = roomManager.updateDrawConfig(socket.id, payload ?? {});
      callback(result);
    });

    socket.on('draw:startMatch', (callback) => {
      const result = roomManager.startDrawMatch(socket.id);
      callback(result);
    });

    socket.on('draw:chooseWord', (payload, callback) => {
      const result = roomManager.chooseDrawWord(
        socket.id,
        Number(payload?.roundIndex),
        String(payload?.wordId ?? ''),
      );
      callback(result);
    });

    socket.on('draw:submitGuess', (payload, callback) => {
      const result = roomManager.submitDrawGuess(
        socket.id,
        Number(payload?.roundIndex),
        String(payload?.guess ?? ''),
      );
      callback(result);
    });

    socket.on('draw:strokeStart', (payload) => {
      if (!payload || typeof payload !== 'object') {
        return;
      }
      roomManager.handleDrawStrokeStart(socket.id, payload);
    });

    socket.on('draw:strokeAppend', (payload) => {
      if (!payload || typeof payload !== 'object') {
        return;
      }
      roomManager.handleDrawStrokeAppend(socket.id, payload);
    });

    socket.on('draw:strokeEnd', (payload) => {
      if (!payload || typeof payload !== 'object') {
        return;
      }
      roomManager.handleDrawStrokeEnd(socket.id, payload);
    });

    socket.on('draw:undo', (payload, callback) => {
      const result = roomManager.handleDrawUndo(socket.id, Number(payload?.roundIndex));
      callback(result);
    });

    socket.on('draw:redo', (payload, callback) => {
      const result = roomManager.handleDrawRedo(socket.id, Number(payload?.roundIndex));
      callback(result);
    });

    socket.on('draw:clear', (payload, callback) => {
      const result = roomManager.handleDrawClear(socket.id, Number(payload?.roundIndex));
      callback(result);
    });

    socket.on('draw:nextPhase', (callback) => {
      const result = roomManager.nextDrawPhase(socket.id);
      callback(result);
    });

    socket.on('draw:playAgain', (payload, callback) => {
      const result = roomManager.playDrawAgain(socket.id, payload?.keepSettings ?? true);
      callback(result);
    });

    socket.on('racing3d:updateSetup', (payload, callback) => {
      const result = roomManager.updateRacing3dSetup(socket.id, payload ?? {});
      callback(result);
    });

    socket.on('racing3d:updateConfig', (payload, callback) => {
      const result = roomManager.updateRacing3dConfig(socket.id, payload ?? {});
      callback(result);
    });

    socket.on('racing3d:startRace', (callback) => {
      const result = roomManager.startRacing3dRace(socket.id);
      callback(result);
    });

    socket.on('racing3d:playAgain', (payload, callback) => {
      const result = roomManager.playRacing3dAgain(socket.id, payload?.keepSettings ?? true);
      callback(result);
    });

    socket.on('racing3d:input', (payload) => {
      if (!payload || typeof payload !== 'object') {
        return;
      }
      roomManager.receiveRacing3dInput(socket.id, payload);
    });

    socket.on('golf3d:updateConfig', (payload, callback) => {
      const result = roomManager.updateGolf3dConfig(socket.id, payload ?? {});
      callback(result);
    });

    socket.on('golf3d:startMatch', (callback) => {
      const result = roomManager.startGolf3dMatch(socket.id);
      callback(result);
    });

    socket.on('golf3d:updateAim', (payload) => {
      if (!payload || typeof payload !== 'object') return;
      roomManager.updateGolf3dAim(socket.id, payload);
    });

    socket.on('golf3d:shoot', (payload, callback) => {
      const result = roomManager.shootGolf3d(socket.id, payload ?? { aimYaw: 0, power: 0.4 });
      callback(result);
    });

    socket.on('golf3d:nextPhase', (callback) => {
      const result = roomManager.nextGolf3dPhase(socket.id);
      callback(result);
    });

    socket.on('golf3d:playAgain', (payload, callback) => {
      const result = roomManager.playGolf3dAgain(socket.id, payload?.keepSettings ?? true);
      callback(result);
    });

    socket.on('coop:updateConfig', (payload, callback) => {
      const result = roomManager.updateCoopConfig(socket.id, payload ?? {});
      callback(result);
    });

    socket.on('coop:startMatch', (callback) => {
      const result = roomManager.startCoopMatch(socket.id);
      callback(result);
    });

    socket.on('coop:input', (payload) => {
      if (!payload || typeof payload !== 'object') return;
      roomManager.receiveCoopInput(socket.id, payload);
    });

    socket.on('coop:restartLevel', (callback) => {
      const result = roomManager.restartCoopLevel(socket.id);
      callback(result);
    });

    socket.on('coop:skipLevel', (callback) => {
      const result = roomManager.skipCoopLevel(socket.id);
      callback(result);
    });

    socket.on('coop:playAgain', (payload, callback) => {
      const result = roomManager.playCoopAgain(socket.id, payload?.keepSettings ?? true);
      callback(result);
    });

    socket.on('tournament:openBuilder', (payload, callback) => {
      const result = roomManager.openTournamentBuilder(socket.id, payload ?? {});
      if (!result.ok) {
        callback(result);
        return;
      }
      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('tournament:updateConfig', (payload, callback) => {
      const result = roomManager.updateTournamentConfig(socket.id, payload ?? {});
      if (!result.ok) {
        callback(result);
        return;
      }
      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('tournament:start', (callback) => {
      const result = roomManager.startTournament(socket.id);
      if (!result.ok) {
        callback(result);
        return;
      }
      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
      io.to(result.room.code).emit('trivia:state', result.room.trivia);
      io.to(result.room.code).emit('karts:state', result.room.karts);
      io.to(result.room.code).emit('geo:state', result.room.geo);
      io.to(result.room.code).emit('draw:state', result.room.draw);
      io.to(result.room.code).emit('racing3d:state', result.room.racing3d);
      io.to(result.room.code).emit('golf3d:state', result.room.golf3d);
      io.to(result.room.code).emit('coop:state', result.room.coop);
    });

    socket.on('tournament:nextGame', (callback) => {
      const result = roomManager.nextTournamentGame(socket.id);
      if (!result.ok) {
        callback(result);
        return;
      }
      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
      io.to(result.room.code).emit('trivia:state', result.room.trivia);
      io.to(result.room.code).emit('karts:state', result.room.karts);
      io.to(result.room.code).emit('geo:state', result.room.geo);
      io.to(result.room.code).emit('draw:state', result.room.draw);
      io.to(result.room.code).emit('racing3d:state', result.room.racing3d);
      io.to(result.room.code).emit('golf3d:state', result.room.golf3d);
      io.to(result.room.code).emit('coop:state', result.room.coop);
    });

    socket.on('tournament:finishEarly', (callback) => {
      const result = roomManager.finishTournamentEarly(socket.id);
      if (!result.ok) {
        callback(result);
        return;
      }
      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('tournament:close', (callback) => {
      const result = roomManager.closeTournament(socket.id);
      if (!result.ok) {
        callback(result);
        return;
      }
      callback({ ok: true });
      io.to(result.room.code).emit('trivia:state', null);
      io.to(result.room.code).emit('karts:state', null);
      io.to(result.room.code).emit('geo:state', null);
      io.to(result.room.code).emit('draw:state', null);
      io.to(result.room.code).emit('draw:privateState', null);
      io.to(result.room.code).emit('racing3d:state', null);
      io.to(result.room.code).emit('golf3d:state', null);
      io.to(result.room.code).emit('coop:state', null);
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('host:transferHost', (payload, callback) => {
      const result = roomManager.transferHost(socket.id, payload?.targetPlayerId ?? '');
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('host:kickPlayer', (payload, callback) => {
      const result = roomManager.kickPlayer(socket.id, payload?.targetPlayerId ?? '');
      if (!result.ok) {
        callback(result);
        return;
      }

      if (result.kickedSocketId) {
        const kickedSocket = io.sockets.sockets.get(result.kickedSocketId);
        if (kickedSocket) {
          kickedSocket.emit('room:kicked', {
            reason: 'El anfitrión te retiró de la sala.',
          });
          void kickedSocket.leave(result.room.code);
        }
      }

      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
      if (result.room.activeControlTestLayout) {
        io.to(result.room.code).emit(
          'control:snapshot',
          roomManager.getControlSnapshotsForRoom(result.room.code),
        );
      }
    });

    socket.on('host:setRoomLock', (payload, callback) => {
      const result = roomManager.setRoomLock(socket.id, Boolean(payload?.locked));
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
    });

    socket.on('host:closeRoom', (callback) => {
      const result = roomManager.closeRoomByHost(socket.id);
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      for (const participantSocketId of result.participantSocketIds) {
        const targetSocket = io.sockets.sockets.get(participantSocketId);
        if (targetSocket) {
          targetSocket.emit('room:closed', {
            reason: 'El anfitrión cerró la sala.',
          });
          void targetSocket.leave(result.closedRoomCode);
        }
      }
    });

    socket.on('host:setControlTestLayout', (payload, callback) => {
      const result = roomManager.setControlTestLayout(socket.id, payload?.layout ?? null);
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      io.to(result.room.code).emit('room:state', result.room);
      io.to(result.room.code).emit('control:snapshot', result.snapshots);
    });

    socket.on('host:resetControlTestInputs', (callback) => {
      const result = roomManager.resetControlTestInputs(socket.id);
      if (!result.ok) {
        callback(result);
        return;
      }

      callback({ ok: true });
      io.to(result.roomCode).emit('control:snapshot', result.snapshots);
    });

    socket.on('control:input', (payload) => {
      if (!payload || typeof payload !== 'object') {
        return;
      }
      const result = roomManager.recordControlInput(socket.id, payload);
      if (!result.ok) {
        return;
      }
      if (result.mode === 'TEST_BENCH') {
        io.to(result.roomCode).emit('control:snapshot', result.snapshots);
      }
    });

    socket.on('room:leave', () => {
      handleExplicitLeave(io, roomManager, socket);
    });

    socket.on('room:close', () => {
      handleExplicitLeave(io, roomManager, socket);
    });

    socket.on('disconnect', () => {
      const outcome = roomManager.handleUnexpectedDisconnect(socket.id);
      if (outcome.updatedRoom) {
        io.to(outcome.updatedRoom.code).emit('room:state', outcome.updatedRoom);
      }
    });
  });
}

function handleExplicitLeave(
  io: ArcadeServer,
  roomManager: RoomManager,
  socket: ArcadeSocket,
): void {
  const outcome = roomManager.leaveExplicitly(socket.id);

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
    if (outcome.updatedRoom.activeControlTestLayout) {
      io.to(outcome.updatedRoom.code).emit(
        'control:snapshot',
        roomManager.getControlSnapshotsForRoom(outcome.updatedRoom.code),
      );
    }
  }
}

function notifyPreviousRoomTransition(
  io: ArcadeServer,
  roomManager: RoomManager,
  newRoomCode: string,
  previousRoomUpdate?: RoomState,
  closedPreviousRoom?: { code: string; playerSocketIds: string[] },
): void {
  if (closedPreviousRoom && closedPreviousRoom.code !== newRoomCode) {
    for (const playerSocketId of closedPreviousRoom.playerSocketIds) {
      const targetSocket = io.sockets.sockets.get(playerSocketId);
      if (targetSocket) {
        targetSocket.emit('room:closed', {
          reason: 'La pantalla principal cerró la sala.',
        });
        void targetSocket.leave(closedPreviousRoom.code);
      }
    }
    return;
  }

  if (previousRoomUpdate && previousRoomUpdate.code !== newRoomCode) {
    io.to(previousRoomUpdate.code).emit('room:state', previousRoomUpdate);
    if (previousRoomUpdate.activeControlTestLayout) {
      io.to(previousRoomUpdate.code).emit(
        'control:snapshot',
        roomManager.getControlSnapshotsForRoom(previousRoomUpdate.code),
      );
    }
  }
}
