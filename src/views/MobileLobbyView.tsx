import { Check, Crown, Gamepad2, LogOut, Pencil, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { PlayerAvatarBadge } from '../components/PlayerAvatarBadge.tsx';
import { useSocketStatus } from '../services/socket.ts';
import { getGameById, getGameCatalog } from '../shared/gameRegistry.ts';
import {
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  PLAYER_COLORS,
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
  onLeaveRoom: () => void;
}

export function MobileLobbyView({
  room,
  currentPlayer,
  actionError,
  onUpdateNickname,
  onUpdateColor,
  onSelectGame,
  onLeaveRoom,
}: MobileLobbyViewProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(currentPlayer.nickname);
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
                    Esperando a que el anfitrión elija juego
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

        <section className="rounded-2xl border border-white/10 bg-[#121620] p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Gamepad2 className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-base font-bold text-slate-100">
                {currentPlayer.isHost ? 'Elegir juego en la TV' : 'Juego seleccionado'}
              </h2>
            </div>
            {currentPlayer.isHost && (
              <span className="text-xs text-amber-400">Control de anfitrión</span>
            )}
          </div>

          {currentPlayer.isHost ? (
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
                        {game.genreLabel} · Etapa 4
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-amber-400 shrink-0">
                      {isSelected ? 'Activo' : 'Elegir'}
                    </span>
                  </button>
                );
              })}
            </div>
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

          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Etapa 1 activa: cuando avancemos a las Etapas 3 y 4, esta pantalla se transformará en
            el mando táctil específico del juego seleccionado.
          </p>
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
            {room.players.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatarBadge
                    nickname={p.nickname}
                    colorHex={p.colorHex}
                    emblem={p.emblem}
                    size="sm"
                  />
                  <span className="truncate text-sm font-medium text-slate-100">
                    {p.nickname}
                    {p.id === currentPlayer.id ? ' (Vos)' : ''}
                  </span>
                </div>
                {p.isHost && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 shrink-0">
                    <Crown className="h-3.5 w-3.5" />
                    <span>Anfitrión</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
