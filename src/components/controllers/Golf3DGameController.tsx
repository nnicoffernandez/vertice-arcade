import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Flag,
  LogOut,
  Play,
  RotateCcw,
  Target,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState, type MutableRefObject, type PointerEvent as ReactPointerEvent } from 'react';
import { PlayerAvatarBadge } from '../PlayerAvatarBadge.tsx';
import { GOLF_DIFFICULTY_LABELS, GOLF_THEME_CATALOG } from '../../shared/golf3d/courses.ts';
import type {
  Golf3DFrameState,
  Golf3DPublicState,
  GolfAimUpdatePayload,
  GolfConfig,
  GolfShootPayload,
} from '../../shared/golf3d/types.ts';
import type { Player } from '../../shared/types.ts';

interface Golf3DGameControllerProps {
  roomCode: string;
  currentPlayer: Player;
  golf3d: Golf3DPublicState;
  latestFrameRef: MutableRefObject<Golf3DFrameState | null>;
  isConnected: boolean;
  actionError: string | null;
  onUpdateConfig: (partial: Partial<GolfConfig>) => void;
  onStartMatch: () => void;
  onNextPhase: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
  onUpdateAim: (payload: GolfAimUpdatePayload) => void;
  onShoot: (payload: GolfShootPayload) => void;
}

export function Golf3DGameController({
  roomCode,
  currentPlayer,
  golf3d,
  latestFrameRef,
  isConnected,
  actionError,
  onUpdateConfig,
  onStartMatch,
  onNextPhase,
  onPlayAgain,
  onReturnToLobby,
  onUpdateAim,
  onShoot,
}: Golf3DGameControllerProps) {
  const [aimYaw, setAimYaw] = useState(0);
  const [power, setPower] = useState(0.48);
  const [nowMs, setNowMs] = useState(Date.now());
  const clockOffsetRef = useRef(0);
  const dragStartRef = useRef<{ x: number; startYaw: number } | null>(null);
  const powerTrackRef = useRef<HTMLDivElement | null>(null);
  const lastTurnSyncKeyRef = useRef('');

  const isMyTurn = golf3d.phase === 'AIMING' && golf3d.activePlayerId === currentPlayer.id;
  const myGolfState = golf3d.players.find((p) => p.playerId === currentPlayer.id);
  const activePlayer = golf3d.players.find((p) => p.playerId === golf3d.activePlayerId);
  const currentHoleMeta = golf3d.playlist[golf3d.currentHoleIndex] ?? golf3d.playlist[0];

  useEffect(() => {
    clockOffsetRef.current = golf3d.serverNow - Date.now();
    setNowMs(Date.now() + clockOffsetRef.current);
  }, [golf3d.serverNow, golf3d.phase, golf3d.turnNumber, golf3d.currentHoleIndex]);

  useEffect(() => {
    if (!golf3d.phaseEndsAt) return;
    const t = setInterval(() => setNowMs(Date.now() + clockOffsetRef.current), 120);
    return () => clearInterval(t);
  }, [golf3d.phaseEndsAt, golf3d.phase]);

  // Al iniciar mi turno, sincronizar ángulo inicial sugerido hacia el hoyo desde el frame
  useEffect(() => {
    if (!isMyTurn) return;
    const key = `${golf3d.matchId}:${golf3d.currentHoleIndex}:${golf3d.turnNumber}`;
    if (lastTurnSyncKeyRef.current === key) return;
    lastTurnSyncKeyRef.current = key;

    const frame = latestFrameRef.current;
    if (frame && frame.activePlayerId === currentPlayer.id) {
      setAimYaw(frame.previewAimYaw);
      setPower(frame.previewPower);
    }
  }, [
    isMyTurn,
    golf3d.matchId,
    golf3d.currentHoleIndex,
    golf3d.turnNumber,
    currentPlayer.id,
    latestFrameRef,
  ]);

  const remainingSec = golf3d.phaseEndsAt
    ? Math.max(0, Math.ceil((golf3d.phaseEndsAt - nowMs) / 1000))
    : null;

  const commitAim = (nextYaw: number, nextPower: number) => {
    setAimYaw(nextYaw);
    setPower(nextPower);
    onUpdateAim({ aimYaw: nextYaw, power: nextPower });
  };

  const handleAimPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, startYaw: aimYaw };
  };

  const handleAimPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    // Sensibilidad continua suave: ~190px = 1 radian (~57°)
    const nextYaw = dragStartRef.current.startYaw - dx * 0.0054;
    commitAim(nextYaw, power);
  };

  const handleAimPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStartRef.current = null;
  };

  const updatePowerFromClientX = (clientX: number) => {
    const el = powerTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = (clientX - rect.left) / Math.max(1, rect.width);
    const clamped = Math.max(0.05, Math.min(1, ratio));
    commitAim(aimYaw, clamped);
  };

  const handlePowerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updatePowerFromClientX(e.clientX);
  };

  const handlePowerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updatePowerFromClientX(e.clientX);
  };

  const aimDeg = Math.round((((aimYaw * 180) / Math.PI) % 360 + 360) % 360);
  const powerPct = Math.round(power * 100);

  return (
    <div className="min-h-screen bg-[#090D16] text-white flex flex-col select-none">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2 px-4 py-3 bg-[#0D1322] border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <PlayerAvatarBadge
            nickname={currentPlayer.nickname}
            colorHex={currentPlayer.colorHex}
            emblem={currentPlayer.emblem}
            size="sm"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">{currentPlayer.nickname}</div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              Sala {roomCode} · {currentHoleMeta ? `Hoyo ${golf3d.currentHoleIndex + 1}/${golf3d.totalHoles}` : 'Minigolf 3D'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isConnected && (
            <span className="flex items-center gap-1 px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-xs font-semibold">
              <WifiOff className="w-3.5 h-3.5" />
            </span>
          )}
          {currentPlayer.isHost && (
            <button
              type="button"
              onClick={onReturnToLobby}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Salir
            </button>
          )}
        </div>
      </header>

      {actionError && (
        <div className="mx-4 mt-2 px-3 py-2 rounded-lg bg-rose-500/20 border border-rose-500/40 text-xs text-rose-200">
          {actionError}
        </div>
      )}

      {/* SETUP */}
      {golf3d.phase === 'SETUP' && (
        <main className="flex-1 p-4 flex flex-col justify-between gap-4 max-w-md w-full mx-auto">
          <div className="rounded-2xl bg-[#111827] border border-white/10 p-4 space-y-4">
            <div className="flex items-center gap-2.5">
              <Flag className="w-5 h-5 text-emerald-400" />
              <h2 className="text-lg font-bold">Vértice Golf 3D</h2>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Tu pelota lleva el color <strong style={{ color: currentPlayer.colorHex }}>{currentPlayer.emblem}</strong>. Jugamos {golf3d.config.holeCount} hoyos en modo{' '}
              <strong>
                {golf3d.config.themeFilter === 'all'
                  ? 'Mixto (8 mundos)'
                  : GOLF_THEME_CATALOG[golf3d.config.themeFilter].label}
              </strong>
              .
            </p>

            {currentPlayer.isHost ? (
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div>
                  <span className="block text-[11px] font-semibold uppercase text-slate-400 mb-1.5">
                    Hoyos del circuito
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {([4, 6, 8, 10] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => onUpdateConfig({ holeCount: cnt })}
                        className={`py-2 rounded-lg text-sm font-bold tabular-nums border cursor-pointer ${
                          golf3d.config.holeCount === cnt
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-[#0B101D] text-slate-200 border-white/10'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onStartMatch}
                  className="w-full py-3.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Comenzar Partida
                </button>
              </div>
            ) : (
              <div className="px-3 py-2.5 rounded-xl bg-[#0B101D] border border-white/10 text-xs text-slate-300">
                Esperando que el anfitrión inicie el circuito desde la pantalla principal.
              </div>
            )}
          </div>
        </main>
      )}

      {/* MI TURNO DE TIRO */}
      {isMyTurn && currentHoleMeta && (
        <main className="flex-1 p-4 flex flex-col justify-between gap-4 max-w-lg w-full mx-auto">
          <div className="rounded-2xl bg-[#111827] border border-emerald-500/40 p-3.5 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                ¡Es tu turno! · Golpe #{(myGolfState?.strokesCurrentHole ?? 0) + 1}
              </div>
              <div className="text-sm font-semibold text-white mt-0.5">
                {currentHoleMeta.name} (Par {currentHoleMeta.par})
              </div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-sm font-bold text-white">
                {myGolfState ? `${myGolfState.distanceToCup.toFixed(1)}m` : '--'}
              </div>
              {remainingSec !== null && (
                <div className={`text-xs font-semibold ${remainingSec <= 8 ? 'text-rose-400' : 'text-slate-400'}`}>
                  {remainingSec}s
                </div>
              )}
            </div>
          </div>

          {/* Zona táctil continua de puntería */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-1.5 font-semibold">
                <Compass className="w-4 h-4 text-sky-400" />
                Dirección del tiro
              </span>
              <span className="tabular-nums font-bold text-sky-300">{aimDeg}°</span>
            </div>

            <div
              onPointerDown={handleAimPointerDown}
              onPointerMove={handleAimPointerMove}
              onPointerUp={handleAimPointerUp}
              onPointerCancel={handleAimPointerUp}
              className="touch-none h-28 rounded-2xl bg-[#141E33] border border-sky-400/35 flex flex-col items-center justify-center gap-1 cursor-ew-resize active:bg-[#192640]"
            >
              <div className="flex items-center gap-4 text-sky-300">
                <ChevronLeft className="w-6 h-6" />
                <Target className="w-7 h-7" />
                <ChevronRight className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-300">
                Deslizá horizontalmente para apuntar con precisión
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => commitAim(aimYaw + (2 * Math.PI) / 180, power)}
                className="py-2 rounded-xl bg-[#111827] border border-white/10 text-xs font-semibold cursor-pointer active:bg-slate-800"
              >
                ◀ -2°
              </button>
              <button
                type="button"
                onClick={() => {
                  const frame = latestFrameRef.current;
                  if (frame && frame.activePlayerId === currentPlayer.id) {
                    commitAim(frame.previewAimYaw, power);
                  }
                }}
                className="py-2 rounded-xl bg-[#111827] border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Recargar ángulo
              </button>
              <button
                type="button"
                onClick={() => commitAim(aimYaw - (2 * Math.PI) / 180, power)}
                className="py-2 rounded-xl bg-[#111827] border border-white/10 text-xs font-semibold cursor-pointer active:bg-slate-800"
              >
                +2° ▶
              </button>
            </div>
          </div>

          {/* Control continuo de potencia */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold">Potencia continua</span>
              <span className="tabular-nums font-bold text-amber-300">{powerPct}%</span>
            </div>

            <div
              ref={powerTrackRef}
              onPointerDown={handlePowerPointerDown}
              onPointerMove={handlePowerPointerMove}
              className="touch-none relative h-12 rounded-2xl bg-[#111827] border border-white/15 overflow-hidden cursor-pointer"
            >
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${powerPct}%`,
                  background:
                    power < 0.4
                      ? 'linear-gradient(90deg, #10B981, #34D399)'
                      : power < 0.75
                        ? 'linear-gradient(90deg, #22C55E, #FACC15)'
                        : 'linear-gradient(90deg, #F59E0B, #EF4444)',
                }}
              />
              <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-white drop-shadow">
                Deslizá o tocá para ajustar fuerza ({powerPct}%)
              </div>
            </div>
          </div>

          {/* Botón de golpe */}
          <button
            type="button"
            onClick={() => onShoot({ aimYaw, power })}
            className="w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-extrabold text-base tracking-wide shadow-lg cursor-pointer transition"
          >
            GOLPEAR ({powerPct}%)
          </button>
        </main>
      )}

      {/* ESPERANDO / VIENDO TIRO */}
      {!isMyTurn &&
        (golf3d.phase === 'HOLE_INTRO' ||
          golf3d.phase === 'AIMING' ||
          golf3d.phase === 'SHOT_IN_FLIGHT') &&
        currentHoleMeta && (
          <main className="flex-1 p-4 flex flex-col justify-center gap-4 max-w-md w-full mx-auto">
            <div className="rounded-2xl bg-[#111827] border border-white/10 p-5 text-center space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {currentHoleMeta.name} · Par {currentHoleMeta.par} ·{' '}
                {GOLF_DIFFICULTY_LABELS[currentHoleMeta.difficulty]}
              </div>

              {golf3d.phase === 'HOLE_INTRO' ? (
                <div className="text-base font-bold text-emerald-300">
                  Preparando el hoyo {golf3d.currentHoleIndex + 1}…
                </div>
              ) : activePlayer ? (
                <div className="flex flex-col items-center gap-2">
                  <PlayerAvatarBadge
                    nickname={activePlayer.nickname}
                    colorHex={activePlayer.colorHex}
                    emblem={activePlayer.emblem}
                    size="md"
                  />
                  <div className="text-base font-bold text-white">
                    {golf3d.phase === 'SHOT_IN_FLIGHT'
                      ? `Bola en movimiento: ${activePlayer.nickname}`
                      : `Turno de ${activePlayer.nickname}`}
                  </div>
                  {remainingSec !== null && golf3d.phase === 'AIMING' && (
                    <div className="text-xs text-slate-400 tabular-nums">
                      Tiempo restante: {remainingSec}s
                    </div>
                  )}
                </div>
              ) : null}

              {myGolfState && (
                <div className="pt-3 border-t border-white/10 flex items-center justify-around text-xs tabular-nums">
                  <div>
                    <div className="text-slate-400">En este hoyo</div>
                    <div className="font-bold text-white text-sm">
                      {myGolfState.holedCurrent
                        ? `Embocado (${myGolfState.strokesCurrentHole})`
                        : `${myGolfState.strokesCurrentHole} golpes`}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Distancia</div>
                    <div className="font-bold text-white text-sm">
                      {myGolfState.holedCurrent ? '0.0m' : `${myGolfState.distanceToCup.toFixed(1)}m`}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Total</div>
                    <div className="font-bold text-emerald-300 text-sm">{myGolfState.totalStrokes}</div>
                  </div>
                </div>
              )}
            </div>
          </main>
        )}

      {/* RESULTADOS / PODIO EN CELULAR */}
      {(golf3d.phase === 'HOLE_RESULTS' || golf3d.phase === 'PODIUM') && (
        <main className="flex-1 p-4 flex flex-col justify-center gap-4 max-w-md w-full mx-auto">
          <div className="rounded-2xl bg-[#111827] border border-white/10 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-6 h-6 text-amber-400" />
              <div>
                <h2 className="text-lg font-bold">
                  {golf3d.phase === 'PODIUM' ? 'Podio Final' : `Resumen Hoyo ${golf3d.currentHoleIndex + 1}`}
                </h2>
                <p className="text-xs text-slate-400">Gana quien sume menos golpes totales</p>
              </div>
            </div>

            <div className="space-y-2">
              {golf3d.standings.map((row) => (
                <div
                  key={row.playerId}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
                    row.playerId === currentPlayer.id
                      ? 'bg-emerald-500/15 border-emerald-400/50'
                      : 'bg-[#0B101D] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-amber-400 text-xs tabular-nums w-5">{row.rank}.º</span>
                    <PlayerAvatarBadge
                      nickname={row.nickname}
                      colorHex={row.colorHex}
                      emblem={row.emblem}
                      size="sm"
                    />
                    <span className="text-sm font-semibold">{row.nickname}</span>
                  </div>
                  <span className="text-sm font-bold text-emerald-300 tabular-nums">
                    {row.totalStrokes} golpes
                  </span>
                </div>
              ))}
            </div>

            {currentPlayer.isHost && (
              <div className="flex flex-col gap-2 pt-2">
                {golf3d.phase === 'HOLE_RESULTS' ? (
                  <button
                    type="button"
                    onClick={onNextPhase}
                    className="w-full py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm cursor-pointer"
                  >
                    Continuar ahora
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onPlayAgain(true)}
                      className="w-full py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Jugar otra vez
                    </button>
                    <button
                      type="button"
                      onClick={onReturnToLobby}
                      className="w-full py-2.5 rounded-xl bg-white/10 text-white font-semibold text-sm cursor-pointer"
                    >
                      Volver al Lobby
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </main>
      )}
    </div>
  );
}
