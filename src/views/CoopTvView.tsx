import React, { useEffect, useRef, useState } from 'react';
import { COOP_LEVELS, COOP_WORLD_CATALOG } from '../shared/coop/levels.ts';
import type { CoopFrameState, CoopPublicState } from '../shared/coop/types.ts';
import { coopAudio } from '../game/coop/coopAudio.ts';
import { CoopRenderer } from '../game/coop/CoopRenderer.ts';
import type { TournamentPublicState } from '../shared/tournament/types.ts';

interface CoopTvViewProps {
  roomCode: string;
  coopState: CoopPublicState;
  latestFrame: CoopFrameState | null;
  tournament: TournamentPublicState | null;
  onExitGame: () => void;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export const CoopTvView: React.FC<CoopTvViewProps> = ({
  roomCode,
  coopState,
  latestFrame,
  tournament,
  onExitGame,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<CoopRenderer | null>(null);
  const lastSoundSeqRef = useRef<number>(0);
  const prevPhaseRef = useRef<CoopPublicState['phase']>(coopState.phase);
  const [muted, setMuted] = useState(false);

  const currentLevelDef =
    COOP_LEVELS.find((l) => l.id === coopState.levelMeta.id) ?? COOP_LEVELS[0];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new CoopRenderer(canvas, currentLevelDef);
    rendererRef.current = renderer;

    const onResize = () => renderer.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.setLevel(currentLevelDef);
  }, [currentLevelDef]);

  useEffect(() => {
    if (!latestFrame) return;
    rendererRef.current?.updateFrame(latestFrame);

    for (const ev of latestFrame.soundEvents) {
      if (ev.seq > lastSoundSeqRef.current) {
        lastSoundSeqRef.current = ev.seq;
        coopAudio.play(ev.type);
      }
    }
  }, [latestFrame]);

  useEffect(() => {
    if (coopState.phase === 'LEVEL_CLEAR' && prevPhaseRef.current !== 'LEVEL_CLEAR') {
      rendererRef.current?.triggerClearConfetti();
    }
    prevPhaseRef.current = coopState.phase;
  }, [coopState.phase]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    coopAudio.setMuted(next);
  };

  if (coopState.phase === 'SETUP') {
    const selectedWorld =
      COOP_WORLD_CATALOG.find((w) => w.worldIndex === coopState.config.startWorld) ??
      COOP_WORLD_CATALOG[0];
    const connectedCount = coopState.players.filter((p) => p.connected).length;

    return (
      <div className="min-h-screen w-full bg-[#070B12] text-white flex flex-col justify-between p-8 select-none">
        <div className="flex items-center justify-between gap-6 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-400">
              Vértice Co-Op · Plataformas Cooperativas · Sala {roomCode}
            </p>
            <h1 className="text-4xl font-black tracking-tight mt-1">
              Trabajo en Equipo 2D (2–8 Jugadores)
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm font-semibold tabular-nums">
              {connectedCount} / 8 conectados
            </span>
            <button
              onClick={onExitGame}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-bold transition cursor-pointer"
            >
              Volver al Lobby
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 my-auto py-6">
          <div className="lg:col-span-7 bg-[#0E1626] border border-white/10 rounded-3xl p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-slate-400 font-bold">
                  Mundos Disponibles · 42 Niveles Únicos
                </p>
                <h2 className="text-2xl font-extrabold mt-1">
                  Mundo {selectedWorld.worldIndex}: {selectedWorld.name}
                </h2>
                <p className="text-slate-300 text-sm mt-1">{selectedWorld.subtitle}</p>
              </div>
              <div className="text-right">
                <span className="inline-block px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold uppercase tracking-wider">
                  {coopState.config.mode === 'full_campaign'
                    ? `${coopState.totalLevelsInRun} niveles`
                    : '7 niveles del mundo'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {COOP_WORLD_CATALOG.map((w) => {
                const active = w.worldIndex === coopState.config.startWorld;
                return (
                  <div
                    key={w.worldIndex}
                    className={`rounded-2xl p-3.5 border transition ${
                      active
                        ? 'bg-white/10 border-emerald-400'
                        : 'bg-black/25 border-white/10 opacity-70'
                    }`}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: w.accentHex }}>
                      Mundo {w.worldIndex} · 7 niv.
                    </p>
                    <p className="font-bold text-sm mt-1">{w.name}</p>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs text-slate-300">
              <div className="bg-black/25 rounded-xl p-3 border border-white/5">
                <p className="font-bold text-white mb-0.5">Torres Humanas</p>
                <p>Saltá sobre la cabeza de tus compañeros para alcanzar muros altos.</p>
              </div>
              <div className="bg-black/25 rounded-xl p-3 border border-white/5">
                <p className="font-bold text-white mb-0.5">Botones y Cajas</p>
                <p>Activá puentes, ascensores y compuertas empujando bloques en equipo.</p>
              </div>
              <div className="bg-black/25 rounded-xl p-3 border border-white/5">
                <p className="font-bold text-white mb-0.5">Llaves y Salida</p>
                <p>Junten todas las llaves y entren juntos a la puerta para superar el nivel.</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#0E1626] border border-white/10 rounded-3xl p-6 flex flex-col justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold">Equipo Conectado</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                El anfitrión elige el mundo inicial y presiona Comenzar desde su teléfono (mín. 2 jugadores).
              </p>
              <div className="grid grid-cols-2 gap-2.5 mt-4">
                {coopState.players.map((p) => (
                  <div
                    key={p.playerId}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-black/30 border border-white/10"
                  >
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black text-[#090B10] shrink-0"
                      style={{ backgroundColor: p.colorHex }}
                    >
                      {p.emblem}
                    </div>
                    <span className="font-bold text-sm truncate">{p.nickname}</span>
                  </div>
                ))}
              </div>
            </div>

            {connectedCount < 2 ? (
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 px-4 py-3 text-sm text-amber-200 font-semibold">
                Esperando al menos 2 jugadores conectados para iniciar Vértice Co-Op.
              </div>
            ) : (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-4 py-3 text-sm text-emerald-200 font-semibold">
                Equipo listo ({connectedCount} jugadores). El anfitrión puede iniciar la aventura.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (coopState.phase === 'PODIUM') {
    return (
      <div className="min-h-screen w-full bg-[#070B12] text-white flex flex-col justify-between p-8 select-none">
        <div className="flex items-center justify-between border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-amber-400">
              Vértice Co-Op · Resultados de Equipo
            </p>
            <h1 className="text-4xl font-black mt-1">
              {coopState.completedLevelsCount} / {coopState.totalLevelsInRun} Niveles Superados
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm font-bold tabular-nums">
              Tiempo total: {formatClock(coopState.totalRunElapsedMs)}
            </span>
            <button
              onClick={onExitGame}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-bold cursor-pointer"
            >
              Volver al Lobby
            </button>
          </div>
        </div>

        <div className="my-auto max-w-4xl w-full mx-auto bg-[#0E1626] border border-white/10 rounded-3xl p-6">
          <h2 className="text-xl font-extrabold mb-4">Tabla de Contribución Cooperativa</h2>
          <div className="space-y-2.5">
            {coopState.standings.map((row) => (
              <div
                key={row.playerId}
                className="flex items-center justify-between px-4 py-3 rounded-2xl bg-black/30 border border-white/10"
              >
                <div className="flex items-center gap-3.5">
                  <span className="w-8 text-center text-lg font-black text-amber-300 tabular-nums">
                    #{row.rank}
                  </span>
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-black text-[#090B10]"
                    style={{ backgroundColor: row.colorHex }}
                  >
                    {row.emblem}
                  </div>
                  <div>
                    <p className="font-bold text-base">{row.nickname}</p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      Llaves: {row.keysCollected} · Caídas: {row.deaths}
                    </p>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <p className="text-xl font-black text-emerald-300">{row.score} pts</p>
                </div>
              </div>
            ))}
          </div>
          {tournament && (
            <p className="text-xs text-sky-300 font-semibold mt-4 text-center">
              Torneo activo: los puntajes ya se integraron a la tabla general. El anfitrión puede avanzar desde su teléfono.
            </p>
          )}
        </div>
      </div>
    );
  }

  const collectedKeysCount = latestFrame
    ? latestFrame.keys.filter((k) => k.collected).length
    : 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#070B12] text-white select-none">
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Barra HUD superior limpia */}
      <div className="pointer-events-none absolute top-0 inset-x-0 flex items-center justify-between px-5 py-3 bg-[#070B12]/90 border-b border-white/10">
        <div className="flex items-center gap-4 min-w-0">
          <div className="px-3 py-1 rounded-lg bg-white/10 text-xs font-black uppercase tracking-wider text-emerald-300 shrink-0 tabular-nums">
            Mundo {coopState.levelMeta.worldIndex} · Nivel {coopState.levelMeta.levelNumber}/42
          </div>
          <div className="truncate">
            <p className="font-extrabold text-sm sm:text-base truncate">
              {coopState.levelMeta.name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 tabular-nums text-xs sm:text-sm font-bold">
          <span className="px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300">
            Llaves {collectedKeysCount}/{coopState.levelMeta.keysTotal}
          </span>
          <span className="px-3 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-200">
            Meta {latestFrame?.playersInsideDoor ?? 0}/{latestFrame?.playersRequiredForDoor ?? coopState.players.length}
          </span>
          <span className="px-3 py-1 rounded-lg bg-white/10 text-slate-200">
            {formatClock(latestFrame?.levelElapsedMs ?? 0)}
          </span>
          <button
            onClick={toggleMute}
            className="pointer-events-auto px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
          >
            {muted ? 'Sonido OFF' : 'Sonido ON'}
          </button>
          <button
            onClick={onExitGame}
            className="pointer-events-auto px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-xs font-bold cursor-pointer"
          >
            Salir
          </button>
        </div>
      </div>

      {/* Pista inferior discreta */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-xl bg-[#070B12]/90 border border-white/10 text-xs sm:text-sm text-slate-200 font-medium max-w-[90vw] truncate">
        {coopState.levelMeta.hint}
      </div>

      {/* Overlay Intro de Nivel */}
      {coopState.phase === 'LEVEL_INTRO' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#070B12]/80">
          <div className="bg-[#0F172A] border border-white/15 rounded-3xl px-10 py-8 text-center max-w-lg shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-400">
              {coopState.levelMeta.worldName}
            </p>
            <h2 className="text-3xl sm:text-4xl font-black mt-2">{coopState.levelMeta.name}</h2>
            <p className="text-slate-300 text-sm mt-3">{coopState.levelMeta.hint}</p>
          </div>
        </div>
      )}

      {/* Overlay Nivel Completado */}
      {coopState.phase === 'LEVEL_CLEAR' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#070B12]/70">
          <div className="bg-[#064E3B] border border-emerald-400/50 rounded-3xl px-10 py-7 text-center shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-emerald-200">
              ¡Excelente Trabajo en Equipo!
            </p>
            <h2 className="text-4xl font-black mt-1 text-white">Nivel Superado</h2>
          </div>
        </div>
      )}
    </div>
  );
};
