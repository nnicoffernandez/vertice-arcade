import { useEffect, useState } from 'react';
import { getSocket } from './services/socket.ts';
import type { Player, RoomState } from './shared/types.ts';
import { HomeView } from './views/HomeView.tsx';
import { HostLobbyView } from './views/HostLobbyView.tsx';
import { MobileJoinView } from './views/MobileJoinView.tsx';
import { MobileLobbyView } from './views/MobileLobbyView.tsx';

type AppView = 'HOME' | 'HOST_LOBBY' | 'MOBILE_JOIN' | 'MOBILE_LOBBY';

function readJoinCodeFromUrl(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  const params = new URLSearchParams(window.location.search);
  return (params.get('join') ?? '').trim().toUpperCase();
}

export default function App() {
  const initialJoinCode = readJoinCodeFromUrl();

  const [view, setView] = useState<AppView>(initialJoinCode ? 'MOBILE_JOIN' : 'HOME');
  const [prefillCode, setPrefillCode] = useState<string>(initialJoinCode);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const socket = getSocket();

    const handleRoomState = (updatedRoom: RoomState) => {
      setRoom(updatedRoom);
    };

    const handleRoomClosed = (payload: { reason: string }) => {
      setRoom(null);
      setCurrentPlayerId(null);
      setView('MOBILE_JOIN');
      setErrorMessage(payload.reason);
    };

    socket.on('room:state', handleRoomState);
    socket.on('room:closed', handleRoomClosed);

    return () => {
      socket.off('room:state', handleRoomState);
      socket.off('room:closed', handleRoomClosed);
    };
  }, []);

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
      setRoom(result.room);
      setCurrentPlayerId(null);
      setView('HOST_LOBBY');
      if (window.location.search) {
        window.history.replaceState({}, '', window.location.pathname);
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

    socket.emit('room:join', payload, (result) => {
      setIsJoiningRoom(false);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      setRoom(result.room);
      setCurrentPlayerId(result.player.id);
      setView('MOBILE_LOBBY');
    });
  };

  const handleCloseRoom = () => {
    const socket = getSocket();
    socket.emit('room:close');
    setRoom(null);
    setCurrentPlayerId(null);
    setErrorMessage(null);
    setView('HOME');
  };

  const handleLeaveRoom = () => {
    const socket = getSocket();
    socket.emit('room:leave');
    setRoom(null);
    setCurrentPlayerId(null);
    setErrorMessage(null);
    setView('HOME');
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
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

  const handleUpdateNickname = (nickname: string) => {
    const socket = getSocket();
    socket.emit('player:updateNickname', { nickname }, (result) => {
      if (!result.ok) {
        setErrorMessage(result.error);
      } else {
        setErrorMessage(null);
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

  if (view === 'HOST_LOBBY' && room) {
    return (
      <HostLobbyView
        room={room}
        onSelectGame={handleSelectGame}
        onCloseRoom={handleCloseRoom}
      />
    );
  }

  if (view === 'MOBILE_LOBBY' && room && currentPlayerId) {
    const currentPlayer: Player | undefined = room.players.find((p) => p.id === currentPlayerId);
    if (currentPlayer) {
      return (
        <MobileLobbyView
          room={room}
          currentPlayer={currentPlayer}
          actionError={errorMessage}
          onUpdateNickname={handleUpdateNickname}
          onUpdateColor={handleUpdateColor}
          onSelectGame={handleSelectGame}
          onLeaveRoom={handleLeaveRoom}
        />
      );
    }
  }

  if (view === 'MOBILE_JOIN') {
    return (
      <MobileJoinView
        initialCode={prefillCode}
        isJoining={isJoiningRoom}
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
      isCreatingRoom={isCreatingRoom}
      errorMessage={errorMessage}
    />
  );
}
