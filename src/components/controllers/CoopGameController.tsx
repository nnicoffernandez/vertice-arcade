import React, { useCallback, useEffect, useRef } from 'react';
import { COOP_WORLD_CATALOG } from '../../shared/coop/levelHelpers.ts';
import type { CoopConfig, CoopPublicState } from '../../shared/coop/types.ts';
import type { Player } from '../../shared/types.ts';

interface CoopGameControllerProps {
  player: Player;
  coopState: CoopPublicState;
  onUpdateConfig: (partial: Partial<CoopConfig>) => void;
  onStartMatch: () => void;
  onSendInput: (input: {
    left: boolean;
    right: boolean;
    up: boolean;
    down: boolean;
    jump: boolean;
  }) => void;
  onRestartLevel: () => void;
  onSkipLevel: () => void;
  onPlayAgain: (keepSettings?: boolean) => void;
  onEndTournamentGame?: () => void;
  isTournamentActive?: boolean;
}

export const CoopGameController: React.FC<CoopGameControllerProps> = ({
  player,
  coopState,
  onUpdateConfig,
  onStartMatch,
  onSendInput,
  onRestartLevel,
  onSkipLevel,
  onPlayAgain,
  onEndTournamentGame,
  isTournamentActive,
}) => {
  const inputRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
  });

  const emitCurrentInput = useCallback(() => {
    onSendInput({ ...inputRef.current });
  }, [onSendInput]);

  const setKeyState = useCallback(
    (field: 'left' | 'right' | 'up' | 'down' | 'jump', pressed: boolean) => {
      if (inputRef.current[field] === pressed) return;
      inputRef.current[field] = pressed;
      emitCurrentInput();
    },
    [emitCurrentInput],
  );

  // Soporte de teclado para pruebas o escritorio
  useEffect(() => {
    if (coopState.phase !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setKeyState('left', true);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setKeyState('right', true);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setKeyState('up', true);
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setKeyState('down', true);
      else if (e.key === ' ' || e.key === 'k' || e.key === 'K') setKeyState('jump', true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setKeyState('left', false);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setKeyState('right', false);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setKeyState('up', false);
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setKeyState('down', false);
      else if (e.key === ' ' || e.key === 'k' || e.key === 'K') setKeyState('jump', false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [coopState.phase, setKeyState]);

  // Limpiar teclas al cambiar de fase
  useEffect(() => {
    if (coopState.phase !== 'PLAYING') {
      inputRef.current = { left: false, right: false, up: false, down: false, jump: false };
      emitCurrentInput();
    }
  }, [coopState.phase, emitCurrentInput]);

  const myInfo = coopState.players.find((p) => p.playerId === player.id);

  if (coopState.phase === 'SETUP') {
    const connectedCount = coopState.players.filter((p) => p.connected).length;
    return (
      <div className="min-h-screen bg-[#090D16] text-white p-5 flex flex-col justify-between gap-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-[#090B10]"
              style={{ backgroundColor: player.colorHex }}
            >
              {player.emblem}
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-emerald-400 font-bold">
                Vértice Co-Op
              </p>
              <p className="font-bold text-sm">{player.nickname}</p>
            </div>
          </div>
          <span className="text-xs font-bold text-slate-400 tabular-nums">
            {connectedCount}/8 listos
          </span>
        </div>

        {player.isHost ? (
          <div className="flex-1 flex flex-col gap-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400 font-bold mb-2">
                Modo de Aventura
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => onUpdateConfig({ mode: 'single_world' })}
                  className={`py-3 px-3 rounded-2xl border text-left transition cursor-pointer ${
                    coopState.config.mode === 'single_world'
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  <p className="font-extrabold text-sm">Un Mundo</p>
                  <p className="text-[11px] opacity-80">7 niveles · Ideal fiesta</p>
                </button>
                <button
                  onClick={() => onUpdateConfig({ mode: 'full_campaign' })}
                  className={`py-3 px-3 rounded-2xl border text-left transition cursor-pointer ${
                    coopState.config.mode === 'full_campaign'
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  <p className="font-extrabold text-sm">Campaña Completa</p>
                  <p className="text-[11px] opacity-80">Hasta 42 niveles seguidos</p>
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400 font-bold mb-2">
                Mundo Inicial
              </p>
              <div className="grid grid-cols-2 gap-2">
                {COOP_WORLD_CATALOG.map((w) => {
                  const selected = coopState.config.startWorld === w.worldIndex;
                  return (
                    <button
                      key={w.worldIndex}
                      onClick={() => onUpdateConfig({ startWorld: w.worldIndex })}
                      className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                        selected
                          ? 'bg-white/15 border-emerald-400'
                          : 'bg-white/5 border-white/10 text-slate-300'
                      }`}
                    >
                      <p className="text-[10px] font-bold uppercase" style={{ color: w.accentHex }}>
                        Mundo {w.worldIndex}
                      </p>
                      <p className="font-bold text-xs mt-0.5 truncate">{w.name}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={onStartMatch}
              disabled={connectedCount < 2}
              className="mt-auto w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-[#090B10] font-black text-base tracking-wide transition cursor-pointer"
            >
              {connectedCount < 2
                ? 'ESPERANDO MÍNIMO 2 JUGADORES'
                : 'COMENZAR VÉRTICE CO-OP'}
            </button>
          </div>
        ) : (
          <div className="my-auto text-center space-y-3">
            <h2 className="text-2xl font-black">Preparando el Equipo</h2>
            <p className="text-sm text-slate-300">
              El anfitrión está eligiendo el mundo para comenzar Vértice Co-Op.
            </p>
          </div>
        )}
      </div>
    );
  }

  if (coopState.phase === 'PODIUM') {
    return (
      <div className="min-h-screen bg-[#090D16] text-white p-5 flex flex-col justify-between">
        <div className="text-center mt-4">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
            Aventura Finalizada
          </p>
          <h2 className="text-3xl font-black mt-1">
            {coopState.completedLevelsCount} / {coopState.totalLevelsInRun} Niveles
          </h2>
        </div>

        <div className="my-auto space-y-2.5">
          {coopState.standings.slice(0, 4).map((r) => (
            <div
              key={r.playerId}
              className="flex items-center justify-between px-4 py-3 rounded-2xl bg-white/5 border border-white/10"
            >
              <div className="flex items-center gap-3">
                <span className="font-black text-amber-300 tabular-nums">#{r.rank}</span>
                <span className="font-bold text-sm">{r.nickname}</span>
              </div>
              <span className="font-black text-emerald-300 text-sm tabular-nums">{r.score} pts</span>
            </div>
          ))}
        </div>

        {player.isHost ? (
          <div className="flex flex-col gap-2.5">
            {isTournamentActive && onEndTournamentGame ? (
              <button
                onClick={onEndTournamentGame}
                className="w-full py-4 rounded-2xl bg-amber-400 text-[#090B10] font-black text-base cursor-pointer"
              >
                SIGUIENTE JUEGO DEL TORNEO
              </button>
            ) : (
              <button
                onClick={() => onPlayAgain(true)}
                className="w-full py-4 rounded-2xl bg-emerald-500 text-[#090B10] font-black text-base cursor-pointer"
              >
                VOLVER A JUGAR
              </button>
            )}
          </div>
        ) : (
          <p className="text-center text-xs text-slate-400 mb-3">
            Esperando al anfitrión...
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#090D16] text-white flex flex-col justify-between p-4 select-none touch-none">
      {/* Barra superior compacta del teléfono */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs text-[#090B10] shrink-0"
            style={{ backgroundColor: player.colorHex }}
          >
            {player.emblem}
          </div>
          <div className="min-w-0">
            <p className="font-bold text-xs truncate">{coopState.levelMeta.name}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {myInfo?.inExit ? 'En la meta' : coopState.levelMeta.worldName}
            </p>
          </div>
        </div>

        {player.isHost && coopState.phase === 'PLAYING' && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onRestartLevel}
              className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/35 text-amber-200 text-xs font-bold cursor-pointer"
            >
              Reiniciar
            </button>
            <button
              onClick={onSkipLevel}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 text-slate-200 text-xs font-bold cursor-pointer"
            >
              Saltar
            </button>
          </div>
        )}
      </div>

      {/* Zona principal táctil pensada para ambos pulgares sin zonas muertas */}
      <div className="flex-1 grid grid-cols-12 gap-3 items-center py-3">
        {/* Pulgar Izquierdo: Mover Izquierda / Derecha */}
        <div className="col-span-6 h-full max-h-56 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setKeyState('left', true);
            }}
            onPointerUp={() => setKeyState('left', false)}
            onPointerCancel={() => setKeyState('left', false)}
            className="h-full rounded-3xl bg-[#162033] active:bg-sky-500 active:text-[#090B10] border-2 border-white/15 flex flex-col items-center justify-center gap-1 transition-colors"
          >
            <span className="text-4xl font-black leading-none">◀</span>
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">Izq</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setKeyState('right', true);
            }}
            onPointerUp={() => setKeyState('right', false)}
            onPointerCancel={() => setKeyState('right', false)}
            className="h-full rounded-3xl bg-[#162033] active:bg-sky-500 active:text-[#090B10] border-2 border-white/15 flex flex-col items-center justify-center gap-1 transition-colors"
          >
            <span className="text-4xl font-black leading-none">▶</span>
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">Der</span>
          </button>
        </div>

        {/* Pulgar Derecho: Subir/Bajar escalera + Botón Grande SALTAR */}
        <div className="col-span-6 h-full max-h-56 flex items-stretch gap-2.5">
          <div className="flex flex-col gap-2.5 w-16 sm:w-20">
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setKeyState('up', true);
              }}
              onPointerUp={() => setKeyState('up', false)}
              onPointerCancel={() => setKeyState('up', false)}
              className="flex-1 rounded-2xl bg-[#162033] active:bg-amber-400 active:text-[#090B10] border border-white/15 flex items-center justify-center text-xl font-black"
              aria-label="Subir escalera"
            >
              ▲
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setKeyState('down', true);
              }}
              onPointerUp={() => setKeyState('down', false)}
              onPointerCancel={() => setKeyState('down', false)}
              className="flex-1 rounded-2xl bg-[#162033] active:bg-amber-400 active:text-[#090B10] border border-white/15 flex items-center justify-center text-xl font-black"
              aria-label="Bajar plataforma o escalera"
            >
              ▼
            </button>
          </div>

          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setKeyState('jump', true);
            }}
            onPointerUp={() => setKeyState('jump', false)}
            onPointerCancel={() => setKeyState('jump', false)}
            className="flex-1 rounded-3xl bg-emerald-500 active:bg-emerald-300 text-[#090B10] border-2 border-emerald-200/40 flex flex-col items-center justify-center gap-1 shadow-lg transition-colors"
          >
            <span className="text-3xl font-black leading-none">▲</span>
            <span className="text-base font-black tracking-wider">SALTAR</span>
          </button>
        </div>
      </div>

      {/* Pie discreto */}
      <div className="text-center text-[11px] text-slate-400 font-medium">
        Subite sobre tus compañeros, empujen bloques y entren juntos a la meta.
      </div>
    </div>
  );
};
