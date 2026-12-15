import { useEffect, useRef, useState } from 'react';
import { ControlRenderer } from './components/controllers/ControlRenderer.tsx';
import { GeoGameController } from './components/controllers/GeoGameController.tsx';
import { KartsGameController } from './components/controllers/KartsGameController.tsx';
import { TriviaGameController } from './components/controllers/TriviaGameController.tsx';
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
import type { GeoConfig, GeoPlayerPinState, GeoPublicState } from './shared/geo/types.ts';
import type {
  KartCharacterId,
  KartColorId,
  KartFrameState,
  KartPublicState,
  KartRaceConfig,
  KartVehicleId,
} from './shared/karts/types.ts';
import type { TriviaConfig, TriviaPublicState } from './shared/triviaTypes.ts';
import type { ControlLayoutType, Player, RoomState } from './shared/types.ts';
import { GeoTvView } from './views/GeoTvView.tsx';
import { HomeView } from './views/HomeView.tsx';
import { HostLobbyView } from './views/HostLobbyView.tsx';
import { KartsTvView } from './views/KartsTvView.tsx';
import { LocalMultiTestView } from './views/LocalMultiTestView.tsx';
import { MobileJoinView } from './views/MobileJoinView.tsx';
import { MobileLobbyView } from './views/MobileLobbyView.tsx';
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
  const socketStatus = useSocketStatus();

  const viewRef = useRef<AppView>(view);
  const roomRef = useRef<RoomState | null>(room);
  const playerIdRef = useRef<string | null>(currentPlayerId);
  const initialRecoveryDoneRef = useRef(false);
  const latestKartsFrameRef = useRef<KartFrameState | null>(null);
  const kartsFrameListenersRef = useRef<Set<(frame: KartFrameState) => void>>(new Set());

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
      if (viewRef.current === 'MOBILE_LOBBY' && playerIdRef.current) {
        const stillExists = updatedRoom.players.some((p) => p.id === playerIdRef.current);
        if (!stillExists) {
          clearPlayerSession(true);
          latestKartsFrameRef.current = null;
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

    const handleGeoState = (geo: GeoPublicState | null) => {
      if (!geo || geo.phase !== 'GUESSING') {
        setRecoveredGeoPin(null);
      }
      setRoom((prev) => (prev ? { ...prev, geo } : prev));
    };

    const handleGeoMyPin = (pin: GeoPlayerPinState | null) => {
      setRecoveredGeoPin(pin);
    };

    const handleRoomClosed = (payload: { reason: string }) => {
      clearPlayerSession(true);
      clearTvSession();
      latestKartsFrameRef.current = null;
      setRecoveredGeoPin(null);
      setRoom(null);
      setControlSnapshots([]);
      setCurrentPlayerId(null);
      setView(viewRef.current === 'HOST_LOBBY' ? 'HOME' : 'MOBILE_JOIN');
      setErrorMessage(payload.reason);
    };

    const handleRoomKicked = (payload: { reason: string }) => {
      clearPlayerSession(true);
      latestKartsFrameRef.current = null;
      setRecoveredGeoPin(null);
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
      setRecoveredGeoPin(null);
      setRoom(null);
      setControlSnapshots([]);
      setCurrentPlayerId(null);
      setView('HOME');
      setErrorMessage(payload.reason);
    };

    socket.on('connect', handleConnect);
    socket.on('room:state', handleRoomState);
    socket.on('control:snapshot', handleControlSnapshot);
    socket.on('trivia:state', handleTriviaState);
    socket.on('karts:state', handleKartsState);
    socket.on('karts:frame', handleKartsFrame);
    socket.on('geo:state', handleGeoState);
    socket.on('geo:myPin', handleGeoMyPin);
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
      socket.off('geo:state', handleGeoState);
      socket.off('geo:myPin', handleGeoMyPin);
      socket.off('room:closed', handleRoomClosed);
      socket.off('room:kicked', handleRoomKicked);
      socket.off('session:replaced', handleSessionReplaced);
    };
  }, [initialJoinCode]);

  const handleCreateRoom = () => {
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
      setRoom(result.room);
      setCurrentPlayerId(null);
      setView('HOST_LOBBY');
      clearJoinParamPreservingFlags();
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

    return (
      <HostLobbyView
        room={room}
        controlSnapshots={controlSnapshots}
        actionError={errorMessage}
        onSelectGame={handleSelectGame}
        onStartGame={handleStartGame}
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

      return (
        <MobileLobbyView
          room={room}
          currentPlayer={currentPlayer}
          actionError={errorMessage}
          onUpdateNickname={handleUpdateNickname}
          onUpdateColor={handleUpdateColor}
          onSelectGame={handleSelectGame}
          onStartGame={handleStartGame}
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
      onCreateRoom={handleCreateRoom}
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
