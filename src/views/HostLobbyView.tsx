import {
  Crown,
  Gamepad2,
  Lock,
  LogOut,
  RotateCcw,
  Sliders,
  Sparkles,
  Unlock,
  Users,
  WifiOff,
} from 'lucide-react';
import { PlayerAvatarBadge } from '../components/PlayerAvatarBadge.tsx';
import { QrCodeCard } from '../components/QrCodeCard.tsx';
import { TournamentBuilderPanel } from '../components/tournament/TournamentBuilderPanel.tsx';
import { useSocketStatus } from '../services/socket.ts';
import {
  CONTROL_SCHEMA_PRESETS,
  type PlayerControlSnapshot,
} from '../shared/controlSchemas.ts';
import { getGameById, getGameCatalog } from '../shared/gameRegistry.ts';
import type { TournamentScoringMode } from '../shared/tournament/types.ts';
import type { ControlLayoutType, RoomState } from '../shared/types.ts';

interface HostLobbyViewProps {
  room: RoomState;
  controlSnapshots: PlayerControlSnapshot[];
  actionError?: string | null;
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
  onResetControlTestInputs: () => void;
  onSetRoomLock: (locked: boolean) => void;
  onCloseRoom: () => void;
}

const CONTROL_LAYOUT_ORDER: readonly Exclude<ControlLayoutType, 'LOBBY_WAITING'>[] = [
  'KART_HORIZONTAL',
  'TRIVIA_OPTIONS',
  'ACTION_COMBAT',
];

export function HostLobbyView({
  room,
  controlSnapshots,
  actionError,
  onSelectGame,
  onStartGame,
  onOpenTournamentBuilder,
  onUpdateTournamentConfig,
  onStartTournament,
  onCloseTournament,
  onSetControlTestLayout,
  onResetControlTestInputs,
  onSetRoomLock,
  onCloseRoom,
}: HostLobbyViewProps) {
  const socketStatus = useSocketStatus();
  const catalog = getGameCatalog();
  const selectedGame = getGameById(room.selectedGameId);
  const emptySlotsCount = Math.max(0, room.maxPlayers - room.players.length);
  const disconnectedCount = room.players.filter((p) => !p.connected).length;

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-50">
      <header className="border-b border-white/10 bg-[#0C0F16]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
              Vértice Arcade
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-600">
              /
            </span>
            <span className="hidden sm:inline text-sm text-slate-400 truncate">
              Sala en vivo · Pantalla principal
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline font-mono text-xs text-slate-400 tabular-nums">
              {socketStatus === 'connected'
                ? 'Conectado'
                : socketStatus === 'connecting'
                  ? 'Reconectando...'
                  : 'Desconectado'}
            </span>
            <button
              type="button"
              onClick={() => onSetRoomLock(!room.locked)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                room.locked
                  ? 'border-amber-400/50 bg-amber-400/15 text-amber-300 hover:bg-amber-400/25'
                  : 'border-white/15 bg-[#121620] text-slate-300 hover:border-white/30'
              }`}
            >
              {room.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              <span>{room.locked ? 'Sala bloqueada' : 'Sala abierta'}</span>
            </button>
            <div className="rounded-lg border border-white/10 bg-[#121620] px-3 py-1.5 font-mono text-sm font-semibold text-slate-100 tabular-nums whitespace-nowrap">
              {room.players.length} / {room.maxPlayers} jugadores
            </div>
            <button
              type="button"
              onClick={onCloseRoom}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-[#121620] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-rose-500/15 hover:border-rose-400/40 hover:text-rose-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Cerrar sala</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8 lg:py-10">
        {socketStatus !== 'connected' && (
          <div
            role="status"
            className="mb-6 flex items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              Se perdió temporalmente la conexión con el servidor. Intentando reconectar
              automáticamente...
            </span>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {actionError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside className="lg:col-span-4">
            <QrCodeCard roomCode={room.code} />

            {room.locked && (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-200">
                <Lock className="h-4 w-4 shrink-0" />
                <span>
                  Sala bloqueada por el anfitrión: los jugadores actuales pueden reconectarse, pero
                  no ingresan nuevos.
                </span>
              </div>
            )}

            <div className="mt-4 rounded-2xl border border-white/10 bg-[#121620] p-5 text-sm text-slate-300">
              <p className="font-semibold text-slate-100">Cómo se conectan tus amigos</p>
              <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-400">
                <li>1. Escanean el código QR con la cámara del celular.</li>
                <li>2. O abren la misma web y tocan Unirse con el código {room.code}.</li>
                <li>3. Si alguien recarga o pierde señal, recupera su lugar automáticamente.</li>
              </ol>
            </div>
          </aside>

          <section className="space-y-8 lg:col-span-8">
            <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Users className="h-5 w-5 text-amber-400" />
                  <h1 className="font-display text-xl font-bold text-slate-50">
                    Jugadores conectados
                  </h1>
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  {room.players.length === 0
                    ? 'Esperando al primer jugador...'
                    : disconnectedCount > 0
                      ? `${disconnectedCount} en reconexión`
                      : room.players.length === room.maxPlayers
                        ? 'Sala completa (8 de 8)'
                        : `${emptySlotsCount} espacios disponibles`}
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                {room.players.map((player) => (
                  <div
                    key={player.id}
                    className={`flex items-center gap-3.5 rounded-xl border p-3.5 transition-opacity ${
                      player.connected
                        ? 'border-white/12 bg-[#181E2B]'
                        : 'border-amber-400/30 bg-[#141821] opacity-70'
                    }`}
                  >
                    <PlayerAvatarBadge
                      nickname={player.nickname}
                      colorHex={player.colorHex}
                      emblem={player.emblem}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-100">
                        {player.nickname}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                        {!player.connected ? (
                          <span className="font-medium text-amber-300">Reconectando...</span>
                        ) : player.isHost ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-400">
                            <Crown className="h-3.5 w-3.5 shrink-0" />
                            <span>Anfitrión</span>
                          </span>
                        ) : (
                          <span>Conectado</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {Array.from({ length: emptySlotsCount }).map((_, idx) => {
                  const slotNumber = room.players.length + idx + 1;
                  return (
                    <div
                      key={`empty-${slotNumber}`}
                      className="flex min-h-[74px] items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#0E121B] px-3 py-3 text-center"
                    >
                      <span className="text-xs text-slate-500 tabular-nums">
                        Espacio {slotNumber} · Libre
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sliders className="h-5 w-5 text-amber-400" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-50">
                      Probador de mandos en vivo
                    </h2>
                    <p className="text-xs text-slate-400">
                      Activá un esquema táctil para probar la respuesta real desde los celulares
                      antes de los juegos de la Etapa 4.
                    </p>
                  </div>
                </div>

                {room.activeControlTestLayout && (
                  <div className="flex items-center gap-2">
                    {room.activeControlTestLayout === 'TRIVIA_OPTIONS' && (
                      <button
                        type="button"
                        onClick={onResetControlTestInputs}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#181E2B] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reiniciar respuestas</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSetControlTestLayout(null)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/25 cursor-pointer whitespace-nowrap"
                    >
                      <span>Volver celulares al lobby</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {CONTROL_LAYOUT_ORDER.map((layoutKey) => {
                  const schema = CONTROL_SCHEMA_PRESETS[layoutKey];
                  const isActive = room.activeControlTestLayout === layoutKey;
                  return (
                    <button
                      key={layoutKey}
                      type="button"
                      onClick={() => onSetControlTestLayout(isActive ? null : layoutKey)}
                      className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'border-amber-400 bg-[#181E2B]'
                          : 'border-white/10 bg-[#0E121B] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-slate-100">
                          {schema.title}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            isActive ? 'text-amber-400' : 'text-slate-400'
                          }`}
                        >
                          {isActive ? 'Activo' : 'Probar'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        {schema.orientation === 'landscape'
                          ? 'Horizontal recomendado'
                          : 'Vertical u horizontal'}
                      </p>
                    </button>
                  );
                })}
              </div>

              {room.activeControlTestLayout && (
                <div className="mt-4 rounded-xl border border-white/10 bg-[#090B10] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Señal recibida desde los celulares
                    </span>
                    <span className="font-mono text-[11px] text-amber-400 tabular-nums">
                      {CONTROL_SCHEMA_PRESETS[room.activeControlTestLayout].title}
                    </span>
                  </div>

                  {room.players.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      Conectá al menos un celular para ver sus pulsaciones en vivo aquí.
                    </p>
                  ) : (
                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {room.players.map((player) => {
                        const snap = controlSnapshots.find((s) => s.playerId === player.id);
                        return (
                          <div
                            key={player.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121620] px-3 py-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <PlayerAvatarBadge
                                nickname={player.nickname}
                                colorHex={player.colorHex}
                                emblem={player.emblem}
                                size="sm"
                              />
                              <span className="truncate text-xs font-semibold text-slate-100">
                                {player.nickname}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-slate-300 tabular-nums text-right">
                              {formatSnapshotSummary(room.activeControlTestLayout!, snap)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <TournamentBuilderPanel
              tournament={room.tournament}
              playerCount={room.players.length}
              canControl
              onOpenBuilder={onOpenTournamentBuilder}
              onUpdateConfig={onUpdateTournamentConfig}
              onStartTournament={onStartTournament}
              onCloseTournament={onCloseTournament}
            />

            <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Gamepad2 className="h-5 w-5 text-amber-400" />
                  <h2 className="font-display text-xl font-bold text-slate-50">
                    Catálogo de sala (Partida individual)
                  </h2>
                </div>
                <span className="text-xs text-slate-400">
                  Podés elegir juego desde aquí o desde el celular del anfitrión
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                {catalog.map((game) => {
                  const isSelected = room.selectedGameId === game.id;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => onSelectGame(game.id)}
                      className={`group overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-amber-400 bg-[#181E2B]'
                          : 'border-white/10 bg-[#0E121B] hover:border-white/25'
                      }`}
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-[#181E2B]">
                        <img
                          src={game.coverImage}
                          alt={game.title}
                          className="h-full w-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0E121B] via-[#0E121B]/25 to-transparent" />
                      </div>

                      <div className="p-4">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-amber-400">{game.genreLabel}</span>
                          <span className="text-slate-400 tabular-nums">
                            {game.minPlayers}–{game.maxPlayers} jug.
                          </span>
                        </div>
                        <h3 className="mt-1 font-display text-lg font-bold text-slate-50">
                          {game.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {game.description}
                        </p>
                        <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                          <span className="text-slate-400">
                            {isSelected ? 'Seleccionado en sala' : 'Tocar para destacar'}
                          </span>
                          <span
                            className={`font-semibold ${
                              game.availability === 'PLAYABLE' ? 'text-emerald-300' : 'text-slate-400'
                            }`}
                          >
                            {game.availability === 'PLAYABLE' ? 'Disponible' : 'Próximamente'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedGame && (
                <div className="mt-5 flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#090B10] p-4 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div className="text-xs leading-relaxed text-slate-300">
                      <p className="font-semibold text-slate-100">
                        Juego destacado: {selectedGame.title}
                      </p>
                      <p className="mt-0.5 text-slate-400">
                        Mando previsto: {selectedGame.controlSummary}
                      </p>
                    </div>
                  </div>
                  {selectedGame.availability === 'PLAYABLE' ? (
                    <button
                      type="button"
                      disabled={room.players.length < selectedGame.minPlayers}
                      onClick={() => onStartGame(selectedGame.id)}
                      className="min-h-[44px] rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-bold text-[#090B10] hover:bg-amber-300 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                    >
                      {room.players.length < selectedGame.minPlayers
                        ? `Esperando jugador (${room.players.length}/${selectedGame.minPlayers})`
                        : `Abrir ${selectedGame.title}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      title="Este juego se habilitará en la siguiente parte de la Etapa 4"
                      className="min-h-[44px] rounded-xl bg-white/10 px-5 py-2.5 text-xs font-semibold text-slate-400 cursor-not-allowed whitespace-nowrap shrink-0"
                    >
                      Próximamente (Karts)
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function formatSnapshotSummary(
  layout: Exclude<ControlLayoutType, 'LOBBY_WAITING'>,
  snapshot?: PlayerControlSnapshot,
): string {
  if (!snapshot || snapshot.layout !== layout) {
    return 'Esperando toque...';
  }

  if (layout === 'KART_HORIZONTAL' && snapshot.kart) {
    const parts: string[] = [];
    if (snapshot.kart.steer === -1) parts.push('IZQ');
    else if (snapshot.kart.steer === 1) parts.push('DER');
    else parts.push('RECTO');

    if (snapshot.kart.throttle) parts.push('ACELERA');
    if (snapshot.kart.brake) parts.push('FRENA');
    if (snapshot.kart.drift) parts.push('DERRAPA');
    if (snapshot.kart.itemPressedAt && Date.now() - snapshot.kart.itemPressedAt < 900) {
      parts.push('OBJETO');
    }
    return parts.join(' · ');
  }

  if (layout === 'TRIVIA_OPTIONS' && snapshot.trivia) {
    return snapshot.trivia.selectedOptionId
      ? `Eligió Opción ${snapshot.trivia.selectedOptionId}`
      : 'Sin respuesta';
  }

  if (layout === 'ACTION_COMBAT' && snapshot.actionPad) {
    const { x, y, primary, secondary } = snapshot.actionPad;
    const dirs: string[] = [];
    if (y === -1) dirs.push('ARRIBA');
    if (y === 1) dirs.push('ABAJO');
    if (x === -1) dirs.push('IZQ');
    if (x === 1) dirs.push('DER');
    if (dirs.length === 0) dirs.push('CENTRO');
    if (primary) dirs.push('ACCIÓN');
    if (secondary) dirs.push('HAB.');
    return dirs.join(' · ');
  }

  return 'Esperando toque...';
}
