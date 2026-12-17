import {
  Check,
  Crown,
  Gamepad2,
  Lock,
  LogOut,
  MonitorOff,
  Pencil,
  Power,
  Unlock,
  UserX,
  Users,
  WifiOff,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { PlayerAvatarBadge } from '../components/PlayerAvatarBadge.tsx';
import { TournamentBuilderPanel } from '../components/tournament/TournamentBuilderPanel.tsx';
import { useSocketStatus } from '../services/socket.ts';
import { getGameById, getGameCatalog } from '../shared/gameRegistry.ts';
import type { TournamentScoringMode } from '../shared/tournament/types.ts';
import {
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  PLAYER_COLORS,
  type ControlLayoutType,
  type Player,
  type RoomState,
} from '../shared/types.ts';

interface MobileLobbyViewProps {
  room: RoomState;
  currentPlayer: Player;
  actionError: string | null;
  onUpdateNickname: (nickname: string) => void;
  onUpdateColor: (colorId: string) => void;
  onSelectGame: (gameId: string) => void;
  onStartGame: (gameId: string) => void;
  onOpenTournamentBuilder: (payload?: {
    name?: string;
    gameIds?: string[];
    scoringMode?: TournamentScoringMode;
  }) => void;
  onUpdateTournamentConfig: (payload: {
    name?: string;
    gameIds?: string[];
    scoringMode?: TournamentScoringMode;
  }) => void;
  onStartTournament: () => void;
  onCloseTournament: () => void;
  onSetControlTestLayout: (layout: Exclude<ControlLayoutType, 'LOBBY_WAITING'> | null) => void;
  onTransferHost: (targetPlayerId: string) => void;
  onKickPlayer: (targetPlayerId: string) => void;
  onSetRoomLock: (locked: boolean) => void;
  onCloseRoom: () => void;
  onLeaveRoom: () => void;
}

export function MobileLobbyView({
  room,
  currentPlayer,
  actionError,
  onUpdateNickname,
  onUpdateColor,
  onSelectGame,
  onStartGame,
  onOpenTournamentBuilder,
  onUpdateTournamentConfig,
  onStartTournament,
  onCloseTournament,
  onSetControlTestLayout,
  onTransferHost,
  onKickPlayer,
  onSetRoomLock,
  onCloseRoom,
  onLeaveRoom,
}: MobileLobbyViewProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(currentPlayer.nickname);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const socketStatus = useSocketStatus();
  const catalog = getGameCatalog();
  const selectedGame = getGameById(room.selectedGameId);

  const takenColorOwners = new Map<string, Player>();
  for (const p of room.players) {
    if (p.id !== currentPlayer.id) {
      takenColorOwners.set(p.colorId, p);
    }
  }

  const handleNicknameSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = draftName.replace(/\s+/g, ' ').trim();
    if (cleaned.length < MIN_NICKNAME_LENGTH) {
      return;
    }
    onUpdateNickname(cleaned);
    setEditingName(false);
  };

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-50 touch-safe">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0C0F16]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-sm font-bold tracking-wider text-amber-400 tabular-nums">
              {room.code}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="text-xs text-slate-400 truncate">
              {socketStatus === 'connected' ? 'Conectado' : 'Reconectando...'}
            </span>
          </div>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
        {socketStatus !== 'connected' && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-200"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>Conexión perdida. Intentando reconectar automáticamente sin perder tu lugar...</span>
          </div>
        )}

        {!room.tvConnected && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-200"
          >
            <MonitorOff className="h-4 w-4 shrink-0" />
            <span>La pantalla principal perdió conexión momentáneamente. Esperando reconexión...</span>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {actionError}
          </div>
        )}

        <section className="rounded-2xl border border-white/10 bg-[#121620] p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <PlayerAvatarBadge
                nickname={currentPlayer.nickname}
                colorHex={currentPlayer.colorHex}
                emblem={currentPlayer.emblem}
                size="lg"
              />
              <div className="min-w-0">
                <p className="text-xs text-slate-400">Tu perfil en sala</p>
                <h1 className="truncate font-display text-xl font-bold text-slate-50">
                  {currentPlayer.nickname}
                </h1>
                {currentPlayer.isHost ? (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-amber-400">
                    <Crown className="h-3.5 w-3.5" />
                    <span>Sos el anfitrión de la sala</span>
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-slate-400">
                    Esperando decisiones del anfitrión
                  </p>
                )}
              </div>
            </div>

            {!editingName && (
              <button
                type="button"
                onClick={() => {
                  setDraftName(currentPlayer.nickname);
                  setEditingName(true);
                }}
                aria-label="Cambiar apodo"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#181E2B] text-slate-300 hover:text-slate-50 cursor-pointer shrink-0"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
          </div>

          {editingName && (
            <form onSubmit={handleNicknameSubmit} className="mt-4 flex gap-2">
              <input
                type="text"
                maxLength={MAX_NICKNAME_LENGTH}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#090B10] px-3.5 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                autoFocus
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-[#090B10] cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>Guardar</span>
              </button>
            </form>
          )}

          <div className="mt-5 border-t border-white/10 pt-4">
            <p className="text-xs font-medium text-slate-400">Cambiar color</p>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {PLAYER_COLORS.map((color) => {
                const isMine = currentPlayer.colorId === color.id;
                const owner = takenColorOwners.get(color.id);
                const disabled = Boolean(owner);
                return (
                  <button
                    key={color.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onUpdateColor(color.id)}
                    className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold transition-transform active:scale-95 ${
                      isMine
                        ? 'border-white ring-2 ring-amber-400'
                        : disabled
                          ? 'border-white/5 bg-[#090B10] opacity-40 cursor-not-allowed'
                          : 'border-white/10 bg-[#090B10] hover:border-white/30 cursor-pointer'
                    }`}
                    style={
                      isMine ? { backgroundColor: color.hex, color: color.textOnColor } : undefined
                    }
                  >
                    <span
                      className="inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold"
                      style={
                        isMine
                          ? { backgroundColor: 'rgba(9, 11, 16, 0.18)', color: '#090B10' }
                          : { backgroundColor: color.hex, color: color.textOnColor }
                      }
                    >
                      {owner ? owner.nickname.charAt(0).toUpperCase() : color.emblem}
                    </span>
                    <span className={isMine ? 'text-[#090B10]' : 'text-slate-300'}>
                      {color.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <TournamentBuilderPanel
          tournament={room.tournament}
          playerCount={room.players.length}
          canControl={currentPlayer.isHost}
          compact
          onOpenBuilder={onOpenTournamentBuilder}
          onUpdateConfig={onUpdateTournamentConfig}
          onStartTournament={onStartTournament}
          onCloseTournament={onCloseTournament}
        />

        <section className="rounded-2xl border border-white/10 bg-[#121620] p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Gamepad2 className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-base font-bold text-slate-100">
                {currentPlayer.isHost ? 'Control de sala (Anfitrión)' : 'Juego seleccionado'}
              </h2>
            </div>
            {room.locked && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-300">
                <Lock className="h-3.5 w-3.5" />
                <span>Bloqueada</span>
              </span>
            )}
          </div>

          {currentPlayer.isHost ? (
            <>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {catalog.map((game) => {
                  const isSelected = room.selectedGameId === game.id;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => onSelectGame(game.id)}
                      className={`flex min-h-[56px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-amber-400 bg-[#181E2B]'
                          : 'border-white/10 bg-[#090B10] hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-100">{game.title}</p>
                        <p className="text-xs text-slate-400">
                          {game.genreLabel} ·{' '}
                          {game.availability === 'PLAYABLE' ? 'Disponible' : 'Próximamente'}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-amber-400 shrink-0">
                        {isSelected ? 'Activo' : 'Elegir'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedGame && selectedGame.availability === 'PLAYABLE' && (
                <button
                  type="button"
                  disabled={room.players.length < selectedGame.minPlayers}
                  onClick={() => onStartGame(selectedGame.id)}
                  className="mt-3 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-[#090B10] disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                >
                  {room.players.length < selectedGame.minPlayers
                    ? `Mínimo ${selectedGame.minPlayers} jugadores para ${selectedGame.title} (${room.players.length}/${selectedGame.minPlayers})`
                    : `Abrir ${selectedGame.title} en la sala`}
                </button>
              )}

              <div className="mt-4 border-t border-white/10 pt-4">
                <p className="text-xs font-medium text-slate-400">
                  Probar mandos táctiles en celulares (Etapa 3)
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onSetControlTestLayout('KART_HORIZONTAL')}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-[#090B10] px-2 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/50 cursor-pointer"
                  >
                    Carreras
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetControlTestLayout('TRIVIA_OPTIONS')}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-[#090B10] px-2 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/50 cursor-pointer"
                  >
                    Trivia
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetControlTestLayout('ACTION_COMBAT')}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-[#090B10] px-2 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/50 cursor-pointer"
                  >
                    Acción
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-white/10 pt-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onSetRoomLock(!room.locked)}
                  className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    room.locked
                      ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                      : 'border-white/15 bg-[#090B10] text-slate-200 hover:border-white/30'
                  }`}
                >
                  {room.locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                  <span>{room.locked ? 'Desbloquear ingresos' : 'Bloquear ingresos'}</span>
                </button>

                {!confirmingClose ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingClose(true)}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 transition-colors cursor-pointer"
                  >
                    <Power className="h-4 w-4" />
                    <span>Cerrar sala para todos</span>
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingClose(false);
                        onCloseRoom();
                      }}
                      className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-rose-500 px-3 text-xs font-semibold text-white cursor-pointer"
                    >
                      Confirmar cierre
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingClose(false)}
                      className="flex min-h-[48px] items-center justify-center rounded-xl border border-white/15 bg-[#090B10] px-3 text-xs font-medium text-slate-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="mt-3 rounded-xl border border-white/10 bg-[#090B10] p-4">
              {selectedGame ? (
                <>
                  <p className="text-sm font-semibold text-slate-100">{selectedGame.title}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {selectedGame.genreLabel} · {selectedGame.controlSummary}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-400">Ningún juego destacado todavía.</p>
              )}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#121620] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-base font-bold text-slate-100">
                Jugadores en sala
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {room.players.length} / {room.maxPlayers}
            </span>
          </div>

          <ul className="mt-3 divide-y divide-white/10">
            {room.players.map((p) => {
              const isSelf = p.id === currentPlayer.id;
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatarBadge
                      nickname={p.nickname}
                      colorHex={p.colorHex}
                      emblem={p.emblem}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {p.nickname}
                        {isSelf ? ' (Vos)' : ''}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {!p.connected
                          ? 'Reconectando...'
                          : p.isHost
                            ? 'Anfitrión'
                            : 'Conectado'}
                      </p>
                    </div>
                  </div>

                  {currentPlayer.isHost && !isSelf && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!p.connected}
                        onClick={() => onTransferHost(p.id)}
                        title={
                          p.connected
                            ? `Ceder anfitrión a ${p.nickname}`
                            : 'Solo podés transferir a jugadores conectados'
                        }
                        aria-label={`Ceder anfitrión a ${p.nickname}`}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#181E2B] text-amber-400 hover:border-amber-400/50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Crown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onKickPlayer(p.id)}
                        title={`Retirar a ${p.nickname}`}
                        aria-label={`Retirar a ${p.nickname}`}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#181E2B] text-rose-300 hover:border-rose-400/50 cursor-pointer"
                      >
                        <UserX className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    </div>
  );
}
