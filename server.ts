import dotenv from 'dotenv';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server as SocketIOServer } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from './src/shared/events.ts';
import { RoomManager } from './server/roomManager.ts';
import { registerSocketHandlers } from './server/socketHandlers.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  const httpServer = http.createServer(app);
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  const roomManager = new RoomManager({
    onRoomUpdated: (room) => {
      io.to(room.code).emit('room:state', room);
    },
    onControlSnapshotsUpdated: (roomCode, snapshots) => {
      io.to(roomCode).emit('control:snapshot', snapshots);
    },
    onTriviaStateUpdated: (roomCode, trivia) => {
      io.to(roomCode).emit('trivia:state', trivia);
    },
    onKartsStateUpdated: (roomCode, karts) => {
      io.to(roomCode).emit('karts:state', karts);
    },
    onKartsFrameUpdated: (roomCode, frame) => {
      io.to(roomCode).emit('karts:frame', frame);
    },
    onGeoStateUpdated: (roomCode, geo) => {
      io.to(roomCode).emit('geo:state', geo);
    },
    onDrawStateUpdated: (roomCode, draw) => {
      io.to(roomCode).emit('draw:state', draw);
    },
    onDrawPrivateStateUpdated: (targetSocketId, privateState) => {
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket) {
        targetSocket.emit('draw:privateState', privateState);
      }
    },
    onDrawCanvasSync: (roomCode, sync) => {
      io.to(roomCode).emit('draw:canvasSync', sync);
    },
    onDrawStrokeStart: (roomCode, payload) => {
      io.to(roomCode).emit('draw:strokeStart', payload);
    },
    onDrawStrokeAppend: (roomCode, payload) => {
      io.to(roomCode).emit('draw:strokeAppend', payload);
    },
    onDrawStrokeEnd: (roomCode, payload) => {
      io.to(roomCode).emit('draw:strokeEnd', payload);
    },
    onRacing3dStateUpdated: (roomCode, racing3d) => {
      io.to(roomCode).emit('racing3d:state', racing3d);
    },
    onRacing3dFrameUpdated: (roomCode, frame) => {
      io.to(roomCode).emit('racing3d:frame', frame);
    },
    onGolf3dStateUpdated: (roomCode, golf3d) => {
      io.to(roomCode).emit('golf3d:state', golf3d);
    },
    onGolf3dFrameUpdated: (roomCode, frame) => {
      io.to(roomCode).emit('golf3d:frame', frame);
    },
    onCoopStateUpdated: (roomCode, coop) => {
      io.to(roomCode).emit('coop:state', coop);
    },
    onCoopFrameUpdated: (roomCode, frame) => {
      io.to(roomCode).emit('coop:frame', frame);
    },
    onTournamentStateUpdated: (roomCode, tournament) => {
      io.to(roomCode).emit('tournament:state', tournament);
    },
    onRoomExpired: (closedCode, playerSocketIds) => {
      for (const targetId of playerSocketIds) {
        const targetSocket = io.sockets.sockets.get(targetId);
        if (targetSocket) {
          targetSocket.emit('room:closed', {
            reason: 'La pantalla principal perdió conexión definitivamente y la sala se cerró.',
          });
          void targetSocket.leave(closedCode);
        }
      }
    },
  });
  registerSocketHandlers(io, roomManager);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: roomManager.getActiveRoomCount(),
      mode: 'online',
    });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Vértice Arcade escuchando en el puerto ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});
