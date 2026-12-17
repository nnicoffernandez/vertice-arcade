import { useEffect, useRef, useState } from 'react';
import { ControlRenderer } from './components/controllers/ControlRenderer.tsx';
import { CoopGameController } from './components/controllers/CoopGameController.tsx';
import { DrawGameController } from './components/controllers/DrawGameController.tsx';
import { GeoGameController } from './components/controllers/GeoGameController.tsx';
import { Golf3DGameController } from './components/controllers/Golf3DGameController.tsx';
import { KartsGameController } from './components/controllers/KartsGameController.tsx';
import { MobileTournamentView } from './components/controllers/MobileTournamentView.tsx';
import { Racing3DGameController } from './components/controllers/Racing3DGameController.tsx';
import { TriviaGameController } from './components/controllers/TriviaGameController.tsx';
import type { DrawCanvasClientEvent } from './components/draw/DrawCanvas.tsx';
import {
  clearPlayerSession,
  clearTvSession,
  getSavedPlayerSession,
  getSavedTvSession,
  hasActivePlayerTabMarker,
  savePlayerSession,
  saveTvSession,
} from './services/sessionStorage.ts';
import { getSocket, useSocketStatus } from './services/socket.ts';
import {
  getControlSchemaForLayout,
  type ControlInputPayload,
  type PlayerControlSnapshot,
} from './shared/controlSchemas.ts';
import type { CoopConfig, CoopFrameState, CoopPublicState } from './shared/coop/types.ts';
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
} from './shared/draw/types.ts';
import type { GeoConfig, GeoPlayerPinState, GeoPublicState } from './shared/geo/types.ts';
import type {
  Golf3DFrameState,
  Golf3DPublicState,
  GolfAimUpdatePayload,
  GolfConfig,
  GolfShootPayload,
} from './shared/golf3d/types.ts';
import type {
  KartCharacterId,
  KartColorId,
  KartFrameState,
  KartPublicState,
  KartRaceConfig,
  KartVehicleId,
} from './shared/karts/types.ts';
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
} from './shared/racing3d/types.ts';
import type {
  TournamentPublicState,
  TournamentScoringMode,
} from './shared/tournament/types.ts';
import type { TriviaConfig, TriviaPublicState } from './shared/triviaTypes.ts';
import type { ControlLayoutType, Player, RoomState } from './shared/types.ts';
import { CoopTvView } from './views/CoopTvView.tsx';
import { DrawTvView } from './views/DrawTvView.tsx';
import { GeoTvView } from './views/GeoTvView.tsx';
import { Golf3DTvView } from './views/Golf3DTvView.tsx';
import { HomeView } from './views/HomeView.tsx';
import { HostLobbyView } from './views/HostLobbyView.tsx';
import { KartsTvView } from './views/KartsTvView.tsx';
import { LocalMultiTestView } from './views/LocalMultiTestView.tsx';
import { MobileJoinView } from './views/MobileJoinView.tsx';
import { MobileLobbyView } from './views/MobileLobbyView.tsx';
import { Racing3DTvView } from './views/Racing3DTvView.tsx';
import { TournamentTvView } from './views/TournamentTvView.tsx';
import { TriviaTvView } from './views/TriviaTvView.tsx';

type AppView = 'HOME' | 'HOST_LOBBY' | 'MOBILE_JOIN' | 'MOBILE_LOBBY';

function readJoinCodeFromUrl(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  const params = new URLSearchParams(window.location.search);
  return (params.get('join') ?? '').trim().toUpperCase();
}

function readMultiTestFromUrl(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return new URLSearchParams(window.location.search).get('multi') === '1';
}

function clearJoinParamPreservingFlags(): void {
  if (typeof window === 'undefined' || !window.location.search) {
    return;
  }
  const params = new URLSearchParams(window.location.search);
  params.delete('join');
  const nextQuery = params.toString();
  const nextUrl = nextQuery ? `${window.location.pathname}?${nextQuery}` : window.location.pathname;
  window.history.replaceState({}, '', nextUrl);
}

export default function App() {
  const initialJoinCode = readJoinCodeFromUrl();
  const [isMultiTestLab, setIsMultiTestLab] = useState<boolean>(readMultiTestFromUrl);

  const [view, setView] = useState<AppView>(initialJoinCode ? 'MOBILE_JOIN' : 'HOME');
  const [prefillCode, setPrefillCode] = useState<string>(initialJoinCode);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [isRecoveringSession, setIsRecoveringSession] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [controlSnapshots, setControlSnapshots] = useState<PlayerControlSnapshot[]>([]);
  const [recoveredGeoPin, setRecoveredGeoPin] = useState<GeoPlayerPinState | null>(null);
  const [drawPrivateState, setDrawPrivateState] = useState<DrawPrivateState | null>(null);
  const [latestCoopFrame, setLatestCoopFrame] = useState<CoopFrameState | null>(null);
  const socketStatus = useSocketStatus();

  const viewRef = useRef<AppView>(view);
  const roomRef = useRef<RoomState | null>(room);
  const playerIdRef = useRef<string | null>(currentPlayerId);
  const initialRecoveryDoneRef = useRef(false);
  const latestKartsFrameRef = useRef<KartFrameState | null>(null);
  const kartsFrameListenersRef = useRef<Set<(frame: KartFrameState) => void>>(new Set());
  const latestRacing3dFrameRef = useRef<Racing3DFrameState | null>(null);
  const racing3dFrameListenersRef = useRef<Set<(frame: Racing3DFrameState) => void>>(new Set());
  const latestGolf3dFrameRef = useRef<Golf3DFrameState | null>(null);
  const golf3dFrameListenersRef = useRef<Set<(frame: Golf3DFrameState) => void>>(new Set());
  const latestDrawSyncRef = useRef<DrawCanvasSyncPayload | null>(null);
  const drawCanvasListenersRef = useRef<Set<(evt: DrawCanvasClientEvent) => void>>(new Set());

  viewRef.current = view;
  roomRef.current = room;
  playerIdRef.current = currentPlayerId;

  useEffect(() => {
    const socket = getSocket();

    const attemptHostRecovery = (roomCode: string, tvToken: string) => {
      setIsRecoveringSession(true);
      socket.emit('room:reconnectHost', { code: roomCode, tvToken }, (result) => {
        setIsRecoveringSession(false);
        if (!result.ok) {
          clearTvSession();
          setRoom(null);
          setView('HOME');
          setErrorMessage(result.error);
          return;
        }
        setErrorMessage(null);
        setRoom(result.room);
        setCurrentPlayerId(null);
        setView('HOST_LOBBY');
      });
    };

    const attemptPlayerRecovery = (
      saved: NonNullable<ReturnType<typeof getSavedPlayerSession>>,
      requireDisconnected: boolean,
    ) => {
      setIsRecoveringSession(true);
      socket.emit(
        'room:reconnectPlayer',
        {
          code: saved.roomCode,
          playerId: saved.playerId,
          sessionToken: saved.sessionToken,
          requireDisconnected,
        },
        (result) => {
          setIsRecoveringSession(false);
          if (!result.ok) {
            if (result.errorCode === 'EXPIRED' || result.errorCode === 'ROOM_CLOSED' || result.errorCode === 'INVALID') {
              clearPlayerSession(true);
              if (viewRef.current === 'MOBILE_LOBBY') {
                setRoom(null);
                setCurrentPlayerId(null);
                setView('MOBILE_JOIN');
                setErrorMessage(result.error);
              }
            } else if (result.errorCode === 'ACTIVE_ELSEWHERE') {
              clearPlayerSession(false);
            }
            return;
          }

          savePlayerSession({
            roomCode: result.room.code,
            playerId: result.player.id,
            sessionToken: result.sessionToken,
            nickname: result.player.nickname,
          });
          setErrorMessage(null);
          setRoom(result.room);
          setCurrentPlayerId(result.player.id);
          setView('MOBILE_LOBBY');
        },
      );
    };

    const handleConnect = () => {
      // Caso 1: Ya estábamos activos en sala y hubo reconexión automática tras corte de internet
      if (viewRef.current === 'HOST_LOBBY' && roomRef.current) {
        const savedTv = getSavedTvSession();
        if (savedTv && savedTv.roomCode === roomRef.current.code) {
          attemptHostRecovery(savedTv.roomCode, savedTv.tvToken);
        }
        return;
      }

      if (viewRef.current === 'MOBILE_LOBBY' && roomRef.current && playerIdRef.current) {
        const savedPlayer = getSavedPlayerSession();
        if (savedPlayer && savedPlayer.playerId === playerIdRef.current) {
          attemptPlayerRecovery(savedPlayer, false);
        }
        return;
      }

      // Caso 2: Al abrir/refrescar/reabrir navegador, intentar recuperar sesión guardada
      if (initialRecoveryDoneRef.current) {
        return;
      }
      initialRecoveryDoneRef.current = true;

      const savedTv = getSavedTvSession();
      if (savedTv && !initialJoinCode) {
        attemptHostRecovery(savedTv.roomCode, savedTv.tvToken);
        return;
      }

      const savedPlayer = getSavedPlayerSession();
      if (savedPlayer) {
        if (initialJoinCode && savedPlayer.roomCode !== initialJoinCode) {
          return;
        }
        const tabActive = hasActivePlayerTabMarker();
        attemptPlayerRecovery(savedPlayer, !tabActive);
      }
    };

    const handleRoomState = (updatedRoom: RoomState) => {
      setRoom(updatedRoom);
      if (!updatedRoom.activeControlTestLayout) {
        setControlSnapshots([]);
      }
      if (!updatedRoom.karts || updatedRoom.karts.phase === 'SETUP') {
        latestKartsFrameRef.current = null;
      }
      if (!updatedRoom.racing3d || updatedRoom.racing3d.phase === 'GARAGE') {
        latestRacing3dFrameRef.current = null;
      }
      if (!updatedRoom.golf3d || updatedRoom.golf3d.phase === 'SETUP') {
        latestGolf3dFrameRef.current = null;
      }
      if (!updatedRoom.coop || updatedRoom.coop.phase === 'SETUP') {
        setLatestCoopFrame(null);
      }
      if (viewRef.current === 'MOBILE_LOBBY' && playerIdRef.current) {
        const stillExists = updatedRoom.players.some((p) => p.id === playerIdRef.current);
        if (!stillExists) {
          clearPlayerSession(true);
          latestKartsFrameRef.current = null;
          latestRacing3dFrameRef.current = null;
          latestGolf3dFrameRef.current = null;
          latestDrawSyncRef.current = null;
          setLatestCoopFrame(null);
          setDrawPrivateState(null);
          setRoom(null);
          setControlSnapshots([]);
          setCurrentPlayerId(null);
          setView('MOBILE_JOIN');
          setErrorMessage('Tu sesión en la sala expiró.');
        }
      }
    };

    const handleControlSnapshot = (snapshots: PlayerControlSnapshot[]) => {
      setControlSnapshots(snapshots);
    };

    const handleTriviaState = (trivia: TriviaPublicState | null) => {
      setRoom((prev) => (prev ? { ...prev, trivia } : prev));
    };

    const handleKartsState = (karts: KartPublicState | null) => {
      if (!karts || karts.phase === 'SETUP') {
        latestKartsFrameRef.current = null;
      }
      setRoom((prev) => (prev ? { ...prev, karts } : prev));
    };

    const handleKartsFrame = (frame: KartFrameState) => {
      latestKartsFrameRef.current = frame;
      for (const listener of kartsFrameListenersRef.current) {
        listener(frame);
      }
    };

    const handleRacing3dState = (racing3d: Racing3DPublicState | null) => {
      if (!racing3d || racing3d.phase === 'GARAGE') {
        latestRacing3dFrameRef.current = null;
      }
      setRoom((prev) => (prev ? { ...prev, racing3d } : prev));
    };

    const handleRacing3dFrame = (frame: Racing3DFrameState) => {
      latestRacing3dFrameRef.current = frame;
      for (const listener of racing3dFrameListenersRef.current) {
        listener(frame);
      }
    };

    const handleGolf3dState = (golf3d: Golf3DPublicState | null) => {
      if (!golf3d || golf3d.phase === 'SETUP') {
        latestGolf3dFrameRef.current = null;
      }
      setRoom((prev) => (prev ? { ...prev, golf3d } : prev));
    };

    const handleGolf3dFrame = (frame: Golf3DFrameState) => {
      latestGolf3dFrameRef.current = frame;
      for (const listener of golf3dFrameListenersRef.current) {
        listener(frame);
      }
    };

    const handleCoopState = (coop: CoopPublicState | null) => {
      if (!coop || coop.phase === 'SETUP') {
        setLatestCoopFrame(null);
      }
      setRoom((prev) => (prev ? { ...prev, coop } : prev));
    };

    const handleCoopFrame = (frame: CoopFrameState) => {
      setLatestCoopFrame(frame);
    };

    const handleGeoState = (geo: GeoPublicState | null) => {
      if (!geo || geo.phase !== 'GUESSING') {
        setRecoveredGeoPin(null);
      }
      setRoom((prev) => (prev ? { ...prev, geo } : prev));
    };

    const handleGeoMyPin = (pin: GeoPlayerPinState | null) => {
      setRecoveredGeoPin(pin);
    };

    const handleDrawState = (draw: DrawPublicState | null) => {
      if (!draw || draw.phase === 'SETUP') {
        latestDrawSyncRef.current = null;
        if (!draw) {
          setDrawPrivateState(null);
        }
      }
      setRoom((prev) => (prev ? { ...prev, draw } : prev));
    };

    const handleDrawPrivateState = (privateState: DrawPrivateState | null) => {
      setDrawPrivateState(privateState);
    };

    const handleDrawCanvasSync = (sync: DrawCanvasSyncPayload) => {
      latestDrawSyncRef.current = sync;
      for (const listener of drawCanvasListenersRef.current) {
        listener({ type: 'SYNC', payload: sync });
      }
    };

    const handleDrawStrokeStart = (payload: DrawStrokeStartBroadcast) => {
      const currentSync = latestDrawSyncRef.current;
      if (
        currentSync &&
        currentSync.matchId === payload.matchId &&
        currentSync.roundIndex === payload.roundIndex &&
        !currentSync.strokes.some((s) => s.id === payload.stroke.id)
      ) {
        currentSync.strokes.push({
          ...payload.stroke,
          points: payload.stroke.points.map((pt) => [pt[0], pt[1]]),
        });
        currentSync.revision = payload.revision;
      }
      for (const listener of drawCanvasListenersRef.current) {
        listener({ type: 'START', payload });
      }
    };

    const handleDrawStrokeAppend = (payload: DrawStrokeAppendBroadcast) => {
      const currentSync = latestDrawSyncRef.current;
      if (
        currentSync &&
        currentSync.matchId === payload.matchId &&
        currentSync.roundIndex === payload.roundIndex
      ) {
        const target = currentSync.strokes.find((s) => s.id === payload.strokeId);
        if (target) {
          const startIdx =
            typeof payload.startIndex === 'number'
              ? payload.startIndex
              : target.points.length;
          if (startIdx <= target.points.length) {
            const overlap = target.points.length - startIdx;
            for (let i = overlap; i < payload.points.length; i += 1) {
              const pt = payload.points[i];
              const last = target.points[target.points.length - 1];
              if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
                target.points.push([pt[0], pt[1]]);
              }
            }
          } else {
            for (const pt of payload.points) {
              const last = target.points[target.points.length - 1];
              if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
                target.points.push([pt[0], pt[1]]);
              }
            }
          }
          currentSync.revision = payload.revision;
        }
      }
      for (const listener of drawCanvasListenersRef.current) {
        listener({ type: 'APPEND', payload });
      }
    };

    const handleDrawStrokeEnd = (payload: DrawStrokeEndBroadcast) => {
      const currentSync = latestDrawSyncRef.current;
      if (
        currentSync &&
        currentSync.matchId === payload.matchId &&
        currentSync.roundIndex === payload.roundIndex
      ) {
        const target = currentSync.strokes.find((s) => s.id === payload.strokeId);
        if (target) {
          target.completed = true;
          currentSync.revision = payload.revision;
        }
      }
      for (const listener of drawCanvasListenersRef.current) {
        listener({ type: 'END', payload });
      }
    };

    const handleRoomClosed = (payload: { reason: string }) => {
      clearPlayerSession(true);
      clearTvSession();
      latestKartsFrameRef.current = null;
      latestDrawSyncRef.current = null;
      setLatestCoopFrame(null);
      setRecoveredGeoPin(null);
      setDrawPrivateState(null);
      setRoom(null);
      setControlSnapshots([]);
      setCurrentPlayerId(null);
      setView(viewRef.current === 'HOST_LOBBY' ? 'HOME' : 'MOBILE_JOIN');
      setErrorMessage(payload.reason);
    };

    const handleRoomKicked = (payload: { reason: string }) => {
      clearPlayerSession(true);
      latestKartsFrameRef.current = null;
      latestDrawSyncRef.current = null;
      setLatestCoopFrame(null);
      setRecoveredGeoPin(null);
      setDrawPrivateState(null);
      setRoom(null);
      setControlSnapshots([]);
      setCurrentPlayerId(null);
      setView('MOBILE_JOIN');
      setErrorMessage(payload.reason);
    };

    const handleSessionReplaced = (payload: { reason: string }) => {
      clearPlayerSession(false);
      clearTvSession();
      latestKartsFrameRef.current = null;
      latestDrawSyncRef.current = null;
      setLatestCoopFrame(null);
      setRecoveredGeoPin(null);
      setDrawPrivateState(null);
      setRoom(null);
      setControlSnapshots([]);
      setCurrentPlayerId(null);
      setView('HOME');
      setErrorMessage(payload.reason);
    };

    const handleTournamentState = (tournament: TournamentPublicState | null) => {
      setRoom((prev) => (prev ? { ...prev, tournament } : prev));
    };

    socket.on('connect', handleConnect);
    socket.on('room:state', handleRoomState);
    socket.on('control:snapshot', handleControlSnapshot);
    socket.on('trivia:state', handleTriviaState);
    socket.on('karts:state', handleKartsState);
    socket.on('karts:frame', handleKartsFrame);
    socket.on('racing3d:state', handleRacing3dState);
    socket.on('racing3d:frame', handleRacing3dFrame);
    socket.on('golf3d:state', handleGolf3dState);
    socket.on('golf3d:frame', handleGolf3dFrame);
    socket.on('coop:state', handleCoopState);
    socket.on('coop:frame', handleCoopFrame);
    socket.on('geo:state', handleGeoState);
    socket.on('geo:myPin', handleGeoMyPin);
    socket.on('draw:state', handleDrawState);
    socket.on('draw:privateState', handleDrawPrivateState);
    socket.on('draw:canvasSync', handleDrawCanvasSync);
    socket.on('draw:strokeStart', handleDrawStrokeStart);
    socket.on('draw:strokeAppend', handleDrawStrokeAppend);
    socket.on('draw:strokeEnd', handleDrawStrokeEnd);
    socket.on('tournament:state', handleTournamentState);
    socket.on('room:closed', handleRoomClosed);
    socket.on('room:kicked', handleRoomKicked);
    socket.on('session:replaced', handleSessionReplaced);

    if (socket.connected) {
      handleConnect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('room:state', handleRoomState);
      socket.off('control:snapshot', handleControlSnapshot);
      socket.off('trivia:state', handleTriviaState);
      socket.off('karts:state', handleKartsState);
      socket.off('karts:frame', handleKartsFrame);
      socket.off('racing3d:state', handleRacing3dState);
      socket.off('racing3d:frame', handleRacing3dFrame);
      socket.off('golf3d:state', handleGolf3dState);
      socket.off('golf3d:frame', handleGolf3dFrame);
      socket.off('coop:state', handleCoopState);
      socket.off('coop:frame', handleCoopFrame);
      socket.off('geo:state', handleGeoState);
      socket.off('geo:myPin', handleGeoMyPin);
      socket.off('draw:state', handleDrawState);
      socket.off('draw:privateState', handleDrawPrivateState);
      socket.off('draw:canvasSync', handleDrawCanvasSync);
      socket.off('draw:strokeStart', handleDrawStrokeStart);
      socket.off('draw:strokeAppend', handleDrawStrokeAppend);
      socket.off('draw:strokeEnd', handleDrawStrokeEnd);
      socket.off('tournament:state', handleTournamentState);
      socket.off('room:closed', handleRoomClosed);
      socket.off('room:kicked', handleRoomKicked);
      socket.off('session:replaced', handleSessionReplaced);
    };
  }, [initialJoinCode]);

  const handleCreateRoom = (openTournament = false) => {
    const socket = getSocket();
    setErrorMessage(null);
    setIsCreatingRoom(true);

    socket.emit('room:create', (result) => {
      setIsCreatingRoom(false);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      clearPlayerSession(false);
      saveTvSession({ roomCode: result.room.code, tvToken: result.tvToken });
      latestKartsFrameRef.current = null;
      latestDrawSyncRef.current = null;
      setLatestCoopFrame(null);
      setDrawPrivateState(null);
      setRoom(result.room);
      setCurrentPlayerId(null);
      setView('HOST_LOBBY');
      clearJoinParamPreservingFlags();
      if (openTournament) {
        socket.emit('tournament:openBuilder', {}, () => {});
      }
    });
  };

  const handleOpenJoin = (code?: string) => {
    setErrorMessage(null);
    setPrefillCode(code ?? '');
    setView('MOBILE_JOIN');
  };

  const handleJoinRoom = (payload: { code: string; nickname: string; colorId: string }) => {
    const socket = getSocket();
    setErrorMessage(null);
    setIsJoiningRoom(true);

    const saved = getSavedPlayerSession();
    const previousSessionToken =
      saved && saved.roomCode === payload.code.trim().toUpperCase()
        ? saved.sessionToken
        : undefined;

    socket.emit('room:join', { ...payload, previousSessionToken }, (result) => {
      setIsJoiningRoom(false);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      savePlayerSession({
        roomCode: result.room.code,
        playerId: result.player.id,
        sessionToken: result.sessionToken,
        nickname: result.player.nickname,
      });
      setRoom(result.room);
      setCurrentPlayerId(result.player.id);
      setView('MOBILE_LOBBY');
    });
  };

  const handleCloseRoom = () => {
    const socket = getSocket();
    socket.emit('room:close');
    clearTvSession();
    latestDrawSyncRef.current = null;
    setLatestCoopFrame(null);
    setDrawPrivateState(null);
    setRoom(null);
    setControlSnapshots([]);
    setCurrentPlayerId(null);
    setErrorMessage(null);
    setView('HOME');
  };

  const handleLeaveRoom = () => {
    const socket = getSocket();
    socket.emit('room:leave');
    clearPlayerSession(true);
    latestKartsFrameRef.current = null;
    latestDrawSyncRef.current = null;
    setLatestCoopFrame(null);
    setDrawPrivateState(null);
    setRoom(null);
    setControlSnapshots([]);
    setCurrentPlayerId(null);
    setErrorMessage(null);
    setView('HOME');
    clearJoinParamPreservingFlags();
  };

  const handleSelectGame = (gameId: string) => {
    const socket = getSocket();
    socket.emit('host:selectGame', { gameId }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleTransferHost = (targetPlayerId: string) => {
    const socket = getSocket();
    socket.emit('host:transferHost', { targetPlayerId }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleKickPlayer = (targetPlayerId: string) => {
    const socket = getSocket();
    socket.emit('host:kickPlayer', { targetPlayerId }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleSetRoomLock = (locked: boolean) => {
    const socket = getSocket();
    socket.emit('host:setRoomLock', { locked }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleCloseRoomAsHost = () => {
    const socket = getSocket();
    socket.emit('host:closeRoom', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      clearPlayerSession(true);
      setRoom(null);
      setCurrentPlayerId(null);
      setErrorMessage(null);
      setView('HOME');
    });
  };

  const handleUpdateNickname = (nickname: string) => {
    const socket = getSocket();
    socket.emit('player:updateNickname', { nickname }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
        const saved = getSavedPlayerSession();
        if (saved) {
          savePlayerSession({ ...saved, nickname });
        }
      }
    });
  };

  const handleUpdateColor = (colorId: string) => {
    const socket = getSocket();
    socket.emit('player:updateColor', { colorId }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleSetControlTestLayout = (
    layout: Exclude<ControlLayoutType, 'LOBBY_WAITING'> | null,
  ) => {
    const socket = getSocket();
    socket.emit('host:setControlTestLayout', { layout }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleResetControlTestInputs = () => {
    const socket = getSocket();
    socket.emit('host:resetControlTestInputs', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleSendControlInput = (payload: ControlInputPayload) => {
    const socket = getSocket();
    socket.emit('control:input', payload);
  };

  const handleStartGame = (gameId: string) => {
    const socket = getSocket();
    socket.emit('host:startGame', { gameId }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleReturnToLobby = () => {
    const socket = getSocket();
    socket.emit('host:returnToLobby', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleUpdateTriviaConfig = (partial: Partial<TriviaConfig>) => {
    const socket = getSocket();
    socket.emit('trivia:updateConfig', partial, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleStartTriviaMatch = () => {
    const socket = getSocket();
    socket.emit('trivia:startMatch', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleNextTriviaPhase = () => {
    const socket = getSocket();
    socket.emit('trivia:nextPhase', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handlePlayTriviaAgain = (keepSettings: boolean) => {
    const socket = getSocket();
    socket.emit('trivia:playAgain', { keepSettings }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleSubmitTriviaAnswer = (questionIndex: number, optionIndex: 0 | 1 | 2 | 3) => {
    const socket = getSocket();
    socket.emit('trivia:submitAnswer', { questionIndex, optionIndex }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleUpdateKartSetup = (payload: {
    characterId?: KartCharacterId;
    vehicleId?: KartVehicleId;
    kartColorId?: KartColorId;
    ready?: boolean;
  }) => {
    const socket = getSocket();
    socket.emit('karts:updateSetup', payload, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleUpdateKartConfig = (partial: Partial<KartRaceConfig>) => {
    const socket = getSocket();
    socket.emit('karts:updateConfig', partial, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleStartKartRace = () => {
    const socket = getSocket();
    socket.emit('karts:startRace', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handlePlayKartAgain = (keepTrack: boolean) => {
    const socket = getSocket();
    socket.emit('karts:playAgain', { keepTrack }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleUpdateRacing3dSetup = (payload: {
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
  }) => {
    const socket = getSocket();
    socket.emit('racing3d:updateSetup', payload, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleUpdateRacing3dConfig = (partial: Partial<Racing3DRaceConfig>) => {
    const socket = getSocket();
    socket.emit('racing3d:updateConfig', partial, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleStartRacing3dRace = () => {
    const socket = getSocket();
    socket.emit('racing3d:startRace', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handlePlayRacing3dAgain = (keepSettings: boolean) => {
    const socket = getSocket();
    socket.emit('racing3d:playAgain', { keepSettings }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleSendRacing3dInput = (payload: Racing3DInputPayload) => {
    const socket = getSocket();
    socket.emit('racing3d:input', payload);
  };

  const handleUpdateGolf3dConfig = (partial: Partial<GolfConfig>) => {
    const socket = getSocket();
    socket.emit('golf3d:updateConfig', partial, (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handleStartGolf3dMatch = () => {
    const socket = getSocket();
    socket.emit('golf3d:startMatch', (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handleUpdateGolf3dAim = (payload: GolfAimUpdatePayload) => {
    const socket = getSocket();
    socket.emit('golf3d:updateAim', payload);
  };

  const handleShootGolf3d = (payload: GolfShootPayload) => {
    const socket = getSocket();
    socket.emit('golf3d:shoot', payload, (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handleNextGolf3dPhase = () => {
    const socket = getSocket();
    socket.emit('golf3d:nextPhase', (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handlePlayGolf3dAgain = (keepSettings: boolean) => {
    const socket = getSocket();
    socket.emit('golf3d:playAgain', { keepSettings }, (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handleUpdateCoopConfig = (partial: Partial<CoopConfig>) => {
    const socket = getSocket();
    socket.emit('coop:updateConfig', partial, (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handleStartCoopMatch = () => {
    const socket = getSocket();
    socket.emit('coop:startMatch', (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handleSendCoopInput = (input: {
    left: boolean;
    right: boolean;
    up: boolean;
    down: boolean;
    jump: boolean;
  }) => {
    const socket = getSocket();
    socket.emit('coop:input', input);
  };

  const handleRestartCoopLevel = () => {
    const socket = getSocket();
    socket.emit('coop:restartLevel', (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handleSkipCoopLevel = () => {
    const socket = getSocket();
    socket.emit('coop:skipLevel', (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handlePlayCoopAgain = (keepSettings?: boolean) => {
    const socket = getSocket();
    socket.emit('coop:playAgain', { keepSettings }, (result) => {
      setErrorMessage(result.ok ? null : result.error);
    });
  };

  const handleUpdateGeoConfig = (partial: Partial<GeoConfig>) => {
    const socket = getSocket();
    socket.emit('geo:updateConfig', partial, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleStartGeoMatch = () => {
    const socket = getSocket();
    socket.emit('geo:startMatch', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleNextGeoPhase = () => {
    const socket = getSocket();
    socket.emit('geo:nextPhase', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handlePlayGeoAgain = (keepSettings: boolean) => {
    const socket = getSocket();
    socket.emit('geo:playAgain', { keepSettings }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handlePlaceGeoPin = (roundIndex: number, lat: number, lon: number) => {
    const socket = getSocket();
    socket.emit('geo:placePin', { roundIndex, lat, lon }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleConfirmGeoAnswer = (roundIndex: number, lat?: number, lon?: number) => {
    const socket = getSocket();
    socket.emit('geo:confirmAnswer', { roundIndex, lat, lon }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleUpdateDrawConfig = (partial: Partial<DrawConfig>) => {
    const socket = getSocket();
    socket.emit('draw:updateConfig', partial, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleStartDrawMatch = () => {
    const socket = getSocket();
    socket.emit('draw:startMatch', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleChooseDrawWord = (roundIndex: number, wordId: string) => {
    const socket = getSocket();
    socket.emit('draw:chooseWord', { roundIndex, wordId }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleSubmitDrawGuess = (roundIndex: number, guess: string) => {
    const socket = getSocket();
    socket.emit('draw:submitGuess', { roundIndex, guess }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleDrawStrokeStart = (payload: DrawStrokeStartPayload) => {
    const socket = getSocket();
    socket.emit('draw:strokeStart', payload);
  };

  const handleDrawStrokeAppend = (payload: DrawStrokeAppendPayload) => {
    const socket = getSocket();
    socket.emit('draw:strokeAppend', payload);
  };

  const handleDrawStrokeEnd = (payload: DrawStrokeEndPayload) => {
    const socket = getSocket();
    socket.emit('draw:strokeEnd', payload);
  };

  const handleDrawUndo = (roundIndex: number) => {
    if (!room?.draw) {
      return;
    }
    const socket = getSocket();
    socket.emit('draw:undo', { matchId: room.draw.matchId, roundIndex }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleDrawRedo = (roundIndex: number) => {
    if (!room?.draw) {
      return;
    }
    const socket = getSocket();
    socket.emit('draw:redo', { matchId: room.draw.matchId, roundIndex }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleDrawClear = (roundIndex: number) => {
    if (!room?.draw) {
      return;
    }
    const socket = getSocket();
    socket.emit('draw:clear', { matchId: room.draw.matchId, roundIndex }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleNextDrawPhase = () => {
    const socket = getSocket();
    socket.emit('draw:nextPhase', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handlePlayDrawAgain = (keepSettings: boolean) => {
    const socket = getSocket();
    socket.emit('draw:playAgain', { keepSettings }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleOpenTournamentBuilder = (payload?: {
    name?: string;
    gameIds?: string[];
    scoringMode?: TournamentScoringMode;
  }) => {
    const socket = getSocket();
    socket.emit('tournament:openBuilder', payload ?? {}, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleUpdateTournamentConfig = (payload: {
    name?: string;
    gameIds?: string[];
    scoringMode?: TournamentScoringMode;
  }) => {
    const socket = getSocket();
    socket.emit('tournament:updateConfig', payload, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleStartTournament = () => {
    const socket = getSocket();
    socket.emit('tournament:start', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleNextTournamentGame = () => {
    const socket = getSocket();
    socket.emit('tournament:nextGame', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleFinishTournamentEarly = () => {
    const socket = getSocket();
    socket.emit('tournament:finishEarly', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  const handleCloseTournament = () => {
    const socket = getSocket();
    socket.emit('tournament:close', (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
      }
    });
  };

  if (isMultiTestLab) {
    return (
      <LocalMultiTestView
        onExit={() => {
          setIsMultiTestLab(false);
          if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            params.delete('multi');
            const nextQuery = params.toString();
            window.history.replaceState(
              {},
              '',
              nextQuery ? `${window.location.pathname}?${nextQuery}` : window.location.pathname,
            );
          }
        }}
      />
    );
  }

  if (view === 'HOST_LOBBY' && room) {
    if (room.activeGameId === 'mente-maestra' && room.trivia) {
      return (
        <TriviaTvView
          room={room}
          trivia={room.trivia}
          actionError={errorMessage}
          onUpdateConfig={handleUpdateTriviaConfig}
          onStartMatch={handleStartTriviaMatch}
          onNextPhase={handleNextTriviaPhase}
          onPlayAgain={handlePlayTriviaAgain}
          onReturnToLobby={handleReturnToLobby}
        />
      );
    }

    if (room.activeGameId === 'apex-karts' && room.karts) {
      return (
        <KartsTvView
          room={room}
          karts={room.karts}
          latestFrameRef={latestKartsFrameRef}
          frameListenerSet={kartsFrameListenersRef}
          actionError={errorMessage}
          onUpdateConfig={handleUpdateKartConfig}
          onStartRace={handleStartKartRace}
          onPlayAgain={handlePlayKartAgain}
          onReturnToLobby={handleReturnToLobby}
        />
      );
    }

    if (room.activeGameId === 'vertice-racing' && room.racing3d) {
      return (
        <Racing3DTvView
          room={room}
          racing3d={room.racing3d}
          latestFrameRef={latestRacing3dFrameRef}
          frameListenerSet={racing3dFrameListenersRef}
          actionError={errorMessage}
          onUpdateConfig={handleUpdateRacing3dConfig}
          onStartRace={handleStartRacing3dRace}
          onPlayAgain={handlePlayRacing3dAgain}
          onReturnToLobby={handleReturnToLobby}
        />
      );
    }

    if (room.activeGameId === 'vertice-geo' && room.geo) {
      return (
        <GeoTvView
          room={room}
          geo={room.geo}
          actionError={errorMessage}
          onUpdateConfig={handleUpdateGeoConfig}
          onStartMatch={handleStartGeoMatch}
          onNextPhase={handleNextGeoPhase}
          onPlayAgain={handlePlayGeoAgain}
          onReturnToLobby={handleReturnToLobby}
        />
      );
    }

    if (room.activeGameId === 'vertice-draw' && room.draw) {
      return (
        <DrawTvView
          room={room}
          draw={room.draw}
          latestSyncRef={latestDrawSyncRef}
          canvasListenersRef={drawCanvasListenersRef}
          actionError={errorMessage}
          onUpdateConfig={handleUpdateDrawConfig}
          onStartMatch={handleStartDrawMatch}
          onNextPhase={handleNextDrawPhase}
          onPlayAgain={handlePlayDrawAgain}
          onReturnToLobby={handleReturnToLobby}
        />
      );
    }

    if (room.activeGameId === 'vertice-golf' && room.golf3d) {
      return (
        <Golf3DTvView
          room={room}
          golf3d={room.golf3d}
          latestFrameRef={latestGolf3dFrameRef}
          frameListenerSet={golf3dFrameListenersRef}
          actionError={errorMessage}
          onUpdateConfig={handleUpdateGolf3dConfig}
          onStartMatch={handleStartGolf3dMatch}
          onNextPhase={handleNextGolf3dPhase}
          onPlayAgain={handlePlayGolf3dAgain}
          onReturnToLobby={handleReturnToLobby}
        />
      );
    }

    if (room.activeGameId === 'vertice-coop' && room.coop) {
      return (
        <CoopTvView
          roomCode={room.code}
          coopState={room.coop}
          latestFrame={latestCoopFrame}
          tournament={room.tournament}
          onExitGame={handleReturnToLobby}
        />
      );
    }

    if (
      !room.activeGameId &&
      room.tournament &&
      (room.tournament.phase === 'BETWEEN_GAMES' || room.tournament.phase === 'PODIUM')
    ) {
      return (
        <TournamentTvView
          room={room}
          tournament={room.tournament}
          actionError={errorMessage}
          onNextGame={handleNextTournamentGame}
          onFinishEarly={handleFinishTournamentEarly}
          onNewTournament={() => handleOpenTournamentBuilder()}
          onReturnToLobby={handleCloseTournament}
        />
      );
    }

    return (
      <HostLobbyView
        room={room}
        controlSnapshots={controlSnapshots}
        actionError={errorMessage}
        onSelectGame={handleSelectGame}
        onStartGame={handleStartGame}
        onOpenTournamentBuilder={handleOpenTournamentBuilder}
        onUpdateTournamentConfig={handleUpdateTournamentConfig}
        onStartTournament={handleStartTournament}
        onCloseTournament={handleCloseTournament}
        onSetControlTestLayout={handleSetControlTestLayout}
        onResetControlTestInputs={handleResetControlTestInputs}
        onSetRoomLock={handleSetRoomLock}
        onCloseRoom={handleCloseRoom}
      />
    );
  }

  if (view === 'MOBILE_LOBBY' && room && currentPlayerId) {
    const currentPlayer: Player | undefined = room.players.find((p) => p.id === currentPlayerId);
    if (currentPlayer) {
      if (room.activeGameId === 'mente-maestra' && room.trivia) {
        return (
          <TriviaGameController
            roomCode={room.code}
            currentPlayer={currentPlayer}
            trivia={room.trivia}
            isConnected={socketStatus === 'connected'}
            actionError={errorMessage}
            onUpdateConfig={handleUpdateTriviaConfig}
            onStartMatch={handleStartTriviaMatch}
            onNextPhase={handleNextTriviaPhase}
            onPlayAgain={handlePlayTriviaAgain}
            onReturnToLobby={handleReturnToLobby}
            onSubmitAnswer={handleSubmitTriviaAnswer}
          />
        );
      }

      if (room.activeGameId === 'apex-karts' && room.karts) {
        return (
          <KartsGameController
            roomCode={room.code}
            currentPlayer={currentPlayer}
            karts={room.karts}
            latestFrameRef={latestKartsFrameRef}
            frameListenerSet={kartsFrameListenersRef}
            isConnected={socketStatus === 'connected'}
            actionError={errorMessage}
            onUpdateSetup={handleUpdateKartSetup}
            onUpdateConfig={handleUpdateKartConfig}
            onStartRace={handleStartKartRace}
            onPlayAgain={handlePlayKartAgain}
            onReturnToLobby={handleReturnToLobby}
            onSendInput={handleSendControlInput}
          />
        );
      }

      if (room.activeGameId === 'vertice-racing' && room.racing3d) {
        return (
          <Racing3DGameController
            roomCode={room.code}
            currentPlayer={currentPlayer}
            racing3d={room.racing3d}
            latestFrameRef={latestRacing3dFrameRef}
            frameListenerSet={racing3dFrameListenersRef}
            isConnected={socketStatus === 'connected'}
            actionError={errorMessage}
            onUpdateSetup={handleUpdateRacing3dSetup}
            onUpdateConfig={handleUpdateRacing3dConfig}
            onStartRace={handleStartRacing3dRace}
            onPlayAgain={handlePlayRacing3dAgain}
            onReturnToLobby={handleReturnToLobby}
            onSendInput={handleSendRacing3dInput}
          />
        );
      }

      if (room.activeGameId === 'vertice-geo' && room.geo) {
        return (
          <GeoGameController
            roomCode={room.code}
            currentPlayer={currentPlayer}
            geo={room.geo}
            recoveredPin={recoveredGeoPin}
            isConnected={socketStatus === 'connected'}
            actionError={errorMessage}
            onUpdateConfig={handleUpdateGeoConfig}
            onStartMatch={handleStartGeoMatch}
            onNextPhase={handleNextGeoPhase}
            onPlayAgain={handlePlayGeoAgain}
            onReturnToLobby={handleReturnToLobby}
            onPlacePin={handlePlaceGeoPin}
            onConfirmAnswer={handleConfirmGeoAnswer}
          />
        );
      }

      if (room.activeGameId === 'vertice-draw' && room.draw) {
        return (
          <DrawGameController
            roomCode={room.code}
            currentPlayer={currentPlayer}
            draw={room.draw}
            privateState={drawPrivateState}
            latestSyncRef={latestDrawSyncRef}
            canvasListenersRef={drawCanvasListenersRef}
            isConnected={socketStatus === 'connected'}
            actionError={errorMessage}
            onUpdateConfig={handleUpdateDrawConfig}
            onStartMatch={handleStartDrawMatch}
            onChooseWord={handleChooseDrawWord}
            onSubmitGuess={handleSubmitDrawGuess}
            onStrokeStart={handleDrawStrokeStart}
            onStrokeAppend={handleDrawStrokeAppend}
            onStrokeEnd={handleDrawStrokeEnd}
            onUndo={handleDrawUndo}
            onRedo={handleDrawRedo}
            onClear={handleDrawClear}
            onNextPhase={handleNextDrawPhase}
            onPlayAgain={handlePlayDrawAgain}
            onReturnToLobby={handleReturnToLobby}
          />
        );
      }

      if (room.activeGameId === 'vertice-golf' && room.golf3d) {
        return (
          <Golf3DGameController
            roomCode={room.code}
            currentPlayer={currentPlayer}
            golf3d={room.golf3d}
            latestFrameRef={latestGolf3dFrameRef}
            isConnected={socketStatus === 'connected'}
            actionError={errorMessage}
            onUpdateConfig={handleUpdateGolf3dConfig}
            onStartMatch={handleStartGolf3dMatch}
            onNextPhase={handleNextGolf3dPhase}
            onPlayAgain={handlePlayGolf3dAgain}
            onReturnToLobby={handleReturnToLobby}
            onUpdateAim={handleUpdateGolf3dAim}
            onShoot={handleShootGolf3d}
          />
        );
      }

      if (room.activeGameId === 'vertice-coop' && room.coop) {
        return (
          <CoopGameController
            player={currentPlayer}
            coopState={room.coop}
            onUpdateConfig={handleUpdateCoopConfig}
            onStartMatch={handleStartCoopMatch}
            onSendInput={handleSendCoopInput}
            onRestartLevel={handleRestartCoopLevel}
            onSkipLevel={handleSkipCoopLevel}
            onPlayAgain={handlePlayCoopAgain}
            onEndTournamentGame={room.tournament ? handleNextTournamentGame : undefined}
            isTournamentActive={Boolean(room.tournament && room.tournament.phase === 'IN_GAME')}
          />
        );
      }

      const activeSchema = room.activeControlTestLayout
        ? getControlSchemaForLayout(room.activeControlTestLayout)
        : null;

      if (activeSchema) {
        const mySnapshot = controlSnapshots.find((s) => s.playerId === currentPlayer.id);
        return (
          <ControlRenderer
            schema={activeSchema}
            roomCode={room.code}
            currentPlayer={currentPlayer}
            snapshot={mySnapshot}
            isConnected={socketStatus === 'connected'}
            onSendInput={handleSendControlInput}
            onExitToLobby={
              currentPlayer.isHost ? () => handleSetControlTestLayout(null) : undefined
            }
          />
        );
      }

      if (
        !room.activeGameId &&
        room.tournament &&
        (room.tournament.phase === 'BETWEEN_GAMES' || room.tournament.phase === 'PODIUM')
      ) {
        return (
          <MobileTournamentView
            roomCode={room.code}
            currentPlayer={currentPlayer}
            tournament={room.tournament}
            actionError={errorMessage}
            onNextGame={handleNextTournamentGame}
            onFinishEarly={handleFinishTournamentEarly}
            onNewTournament={() => handleOpenTournamentBuilder()}
            onReturnToLobby={handleCloseTournament}
          />
        );
      }

      return (
        <MobileLobbyView
          room={room}
          currentPlayer={currentPlayer}
          actionError={errorMessage}
          onUpdateNickname={handleUpdateNickname}
          onUpdateColor={handleUpdateColor}
          onSelectGame={handleSelectGame}
          onStartGame={handleStartGame}
          onOpenTournamentBuilder={handleOpenTournamentBuilder}
          onUpdateTournamentConfig={handleUpdateTournamentConfig}
          onStartTournament={handleStartTournament}
          onCloseTournament={handleCloseTournament}
          onSetControlTestLayout={handleSetControlTestLayout}
          onTransferHost={handleTransferHost}
          onKickPlayer={handleKickPlayer}
          onSetRoomLock={handleSetRoomLock}
          onCloseRoom={handleCloseRoomAsHost}
          onLeaveRoom={handleLeaveRoom}
        />
      );
    }
  }

  if (view === 'MOBILE_JOIN') {
    return (
      <MobileJoinView
        initialCode={prefillCode}
        isJoining={isJoiningRoom || isRecoveringSession}
        errorMessage={errorMessage}
        onJoinRoom={handleJoinRoom}
        onBack={() => {
          setErrorMessage(null);
          setView('HOME');
        }}
      />
    );
  }

  return (
    <HomeView
      onCreateRoom={() => handleCreateRoom(false)}
      onCreateTournamentRoom={() => handleCreateRoom(true)}
      onOpenJoin={handleOpenJoin}
      onOpenMultiTestLab={() => {
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', `${window.location.pathname}?multi=1`);
        }
        setIsMultiTestLab(true);
      }}
      isCreatingRoom={isCreatingRoom || isRecoveringSession}
      errorMessage={errorMessage}
    />
  );
}
