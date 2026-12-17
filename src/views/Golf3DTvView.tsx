import {
  Camera,
  ChevronRight,
  Flag,
  LogOut,
  Play,
  RotateCcw,
  Target,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { PlayerAvatarBadge } from '../components/PlayerAvatarBadge.tsx';
import { Golf3DRenderer } from '../game/golf3d/Golf3DRenderer.ts';
import { golfAudio } from '../game/golf3d/golfAudio.ts';
import { GOLF_DIFFICULTY_LABELS, GOLF_THEME_CATALOG } from '../shared/golf3d/courses.ts';
import type {
  Golf3DFrameState,
  Golf3DPublicState,
  GolfConfig,
  GolfThemeId,
} from '../shared/golf3d/types.ts';
import type { RoomState } from '../shared/types.ts';

interface Golf3DTvViewProps {
  room: RoomState;
  golf3d: Golf3DPublicState;
  latestFrameRef: MutableRefObject<Golf3DFrameState | null>;
  frameListenerSet: MutableRefObject<Set<(frame: Golf3DFrameState) => void>>;
  actionError: string | null;
  onUpdateConfig: (partial: Partial<GolfConfig>) => void;
  onStartMatch: () => void;
  onNextPhase: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
}

function formatRelPar(rel: number): string {
  if (rel === 0) return 'E';
  return rel > 0 ? `+${rel}` : `${rel}`;
}

export function Golf3DTvView({
  room,
  golf3d,
  latestFrameRef,
  frameListenerSet,
  actionError,
  onUpdateConfig,
  onStartMatch,
  onNextPhase,
  onPlayAgain,
  onReturnToLobby,
}: Golf3DTvViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<Golf3DRenderer | null>(null);
  const lastHoleIdRef = useRef<string>('');
  const [muted, setMuted] = useState(false);
  const [overviewCam, setOverviewCam] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const clockOffsetRef = useRef(0);

  const currentHoleMeta = golf3d.playlist[golf3d.currentHoleIndex] ?? golf3d.playlist[0];
  const currentHoleId = currentHoleMeta?.id ?? 'park-01';

  useEffect(() => {
    clockOffsetRef.current = golf3d.serverNow - Date.now();
    setNowMs(Date.now() + clockOffsetRef.current);
  }, [golf3d.serverNow, golf3d.phase, golf3d.turnNumber, golf3d.currentHoleIndex]);

  useEffect(() => {
    if (!golf3d.phaseEndsAt) return;
    const t = setInterval(() => {
      setNowMs(Date.now() + clockOffsetRef.current);
    }, 100);
    return () => clearInterval(t);
  }, [golf3d.phaseEndsAt, golf3d.phase]);

  useEffect(() => {
    golfAudio.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const renderer = new Golf3DRenderer({
      container: el,
      holeId: currentHoleId,
      onContextLostChanged: setContextLost,
    });
    rendererRef.current = renderer;
    lastHoleIdRef.current = currentHoleId;

    if (latestFrameRef.current) {
      renderer.ingestFrame(latestFrameRef.current);
    }

    const onFrame = (frame: Golf3DFrameState) => {
      renderer.ingestFrame(frame);
    };
    const listeners = frameListenerSet.current;
    listeners.add(onFrame);

    return () => {
      listeners.delete(onFrame);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [frameListenerSet, latestFrameRef]);

  useEffect(() => {
    if (rendererRef.current && lastHoleIdRef.current !== currentHoleId) {
      lastHoleIdRef.current = currentHoleId;
      rendererRef.current.loadHole(currentHoleId);
    }
  }, [currentHoleId]);

  useEffect(() => {
    rendererRef.current?.syncMatchState(
      golf3d.phase,
      golf3d.players,
      golf3d.activePlayerId,
      golf3d.config.showTrajectoryHint,
    );
  }, [golf3d.phase, golf3d.players, golf3d.activePlayerId, golf3d.config.showTrajectoryHint]);

  useEffect(() => {
    rendererRef.current?.setCameraOverviewMode(overviewCam);
  }, [overviewCam]);

  const activePlayer = golf3d.players.find((p) => p.playerId === golf3d.activePlayerId) ?? null;
  const remainingSec = golf3d.phaseEndsAt
    ? Math.max(0, Math.ceil((golf3d.phaseEndsAt - nowMs) / 1000))
    : null;
  const themeMeta = currentHoleMeta ? GOLF_THEME_CATALOG[currentHoleMeta.theme] : GOLF_THEME_CATALOG.park;
  const closestPlayer = [...golf3d.players]
    .filter((p) => !p.holedCurrent)
    .sort((a, b) => a.distanceToCup - b.distanceToCup)[0];

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#090D16] text-white select-none">
      {/* Lienzo 3D full-viewport */}
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090D16]/90">
          <p className="text-base font-medium text-slate-200">Restaurando motor gráfico 3D…</p>
        </div>
      )}

      {/* Barra superior HUD (sin backdrop-blur sobre WebGL) */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 py-3 bg-[#090D16]/88 border-b border-white/10">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2.5">
            <Flag className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-bold tracking-tight text-lg whitespace-nowrap">Vértice Golf 3D</span>
          </div>
          {golf3d.phase !== 'SETUP' && currentHoleMeta && (
            <div className="flex items-center gap-3 pl-3 border-l border-white/15 text-sm">
              <span className="font-semibold text-white tabular-nums">
                Hoyo {golf3d.currentHoleIndex + 1}/{golf3d.totalHoles}
              </span>
              <span className="text-slate-300 font-medium truncate max-w-[200px]">
                {currentHoleMeta.name}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/10 text-xs font-semibold text-emerald-300 tabular-nums">
                Par {currentHoleMeta.par}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/10 text-xs font-medium text-slate-200">
                {themeMeta.label} · {GOLF_DIFFICULTY_LABELS[currentHoleMeta.difficulty]}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {golf3d.phase === 'AIMING' && activePlayer && (
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#111827] border border-white/15">
              <PlayerAvatarBadge
                nickname={activePlayer.nickname}
                colorHex={activePlayer.colorHex}
                emblem={activePlayer.emblem}
                size="sm"
              />
              <div className="text-xs leading-tight">
                <div className="font-semibold text-white">Turno: {activePlayer.nickname}</div>
                <div className="text-slate-400 tabular-nums">
                  Golpe #{activePlayer.strokesCurrentHole + 1} · {activePlayer.distanceToCup.toFixed(1)}m al hoyo
                </div>
              </div>
              {remainingSec !== null && (
                <span
                  className={`ml-1 px-2 py-0.5 rounded text-xs font-bold tabular-nums ${
                    remainingSec <= 8 ? 'bg-rose-500/25 text-rose-300' : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {remainingSec}s
                </span>
              )}
            </div>
          )}

          {golf3d.phase !== 'SETUP' && golf3d.phase !== 'PODIUM' && (
            <button
              type="button"
              onClick={() => setOverviewCam((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                overviewCam
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-[#111827] text-slate-200 border-white/15 hover:bg-slate-800'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              {overviewCam ? 'Cámara Tiro' : 'Vista General'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="p-2 rounded-lg bg-[#111827] border border-white/15 text-slate-200 hover:bg-slate-800 cursor-pointer"
            title={muted ? 'Activar sonido' : 'Silenciar'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onReturnToLobby}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] border border-white/15 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lobby
          </button>
        </div>
      </header>

      {actionError && (
        <div className="relative z-20 mx-auto mt-2 w-fit px-4 py-1.5 rounded-lg bg-rose-950 border border-rose-500/40 text-xs font-medium text-rose-200">
          {actionError}
        </div>
      )}

      {/* PANTALLA DE CONFIGURACIÓN */}
      {golf3d.phase === 'SETUP' && (
        <div className="relative z-10 flex items-center justify-center h-[calc(100vh-64px)] p-6">
          <div className="w-full max-w-3xl rounded-2xl bg-[#0D1322]/94 border border-white/15 p-6 shadow-2xl space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-white">Configurar Circuito de Minigolf 3D</h1>
                <p className="text-sm text-slate-300 mt-1">
                  8 mundos temáticos con molinos, cañones, cintas, viento, martillos, hielo y rampas. Gana quien complete el circuito con menos golpes.
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold text-slate-200 tabular-nums shrink-0">
                Sala {room.code} · {golf3d.players.length} jug.
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Cantidad de hoyos
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {([4, 6, 8, 10] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => onUpdateConfig({ holeCount: cnt })}
                      className={`py-2.5 rounded-xl font-bold text-sm tabular-nums border cursor-pointer transition ${
                        golf3d.config.holeCount === cnt
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-[#141C2F] text-slate-200 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Límite de golpes por hoyo
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([8, 10, 12] as const).map((lim) => (
                    <button
                      key={lim}
                      type="button"
                      onClick={() => onUpdateConfig({ maxStrokes: lim })}
                      className={`py-2.5 rounded-xl font-bold text-sm tabular-nums border cursor-pointer transition ${
                        golf3d.config.maxStrokes === lim
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-[#141C2F] text-slate-200 border-white/10 hover:border-white/25'
                      }`}
                    >
                      Máx {lim}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Selección de mundo
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ themeFilter: 'all' })}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                      golf3d.config.themeFilter === 'all'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : 'bg-[#141C2F] text-slate-200 border-white/10 hover:border-white/25'
                    }`}
                  >
                    Mixto (8 mundos)
                  </button>
                  {(Object.keys(GOLF_THEME_CATALOG) as GolfThemeId[]).map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => onUpdateConfig({ themeFilter: tid })}
                      className={`py-2 px-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition truncate ${
                        golf3d.config.themeFilter === tid
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-[#141C2F] text-slate-200 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {GOLF_THEME_CATALOG[tid].label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Tiempo por turno
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([35, 45, 60] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateConfig({ turnTimeoutSec: sec })}
                      className={`py-2 rounded-xl font-bold text-xs tabular-nums border cursor-pointer transition ${
                        golf3d.config.turnTimeoutSec === sec
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-[#141C2F] text-slate-200 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Ayuda de trayectoria
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ showTrajectoryHint: !golf3d.config.showTrajectoryHint })
                  }
                  className={`w-full py-2 px-3 rounded-xl font-semibold text-xs border cursor-pointer transition ${
                    golf3d.config.showTrajectoryHint
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                      : 'bg-[#141C2F] text-slate-300 border-white/10'
                  }`}
                >
                  {golf3d.config.showTrajectoryHint
                    ? 'Trayectoria estimada: ACTIVADA'
                    : 'Trayectoria estimada: DESACTIVADA'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                {golf3d.players.map((p) => (
                  <div
                    key={p.playerId}
                    className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#141C2F] border border-white/10 text-xs font-medium"
                  >
                    <PlayerAvatarBadge
                      nickname={p.nickname}
                      colorHex={p.colorHex}
                      emblem={p.emblem}
                      size="sm"
                    />
                    <span>{p.nickname}</span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={onStartMatch}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer transition shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                Iniciar Circuito
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BANNER BREVE DE INTRO DE HOYO */}
      {golf3d.phase === 'HOLE_INTRO' && currentHoleMeta && (
        <div className="relative z-10 pointer-events-none flex flex-col items-center justify-center h-[calc(100vh-140px)]">
          <div className="px-8 py-5 rounded-2xl bg-[#090D16]/90 border border-white/15 text-center max-w-lg shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Hoyo {golf3d.currentHoleIndex + 1} de {golf3d.totalHoles} · Par {currentHoleMeta.par}
            </div>
            <h2 className="text-3xl font-extrabold text-white mt-1">{currentHoleMeta.name}</h2>
            <p className="text-sm text-slate-300 mt-2">{currentHoleMeta.description}</p>
          </div>
        </div>
      )}

      {/* BANNER DE ÚLTIMO GOLPE */}
      {(golf3d.phase === 'AIMING' || golf3d.phase === 'SHOT_IN_FLIGHT') &&
        golf3d.lastShotSummary && (
          <div className="relative z-10 pointer-events-none flex justify-center mt-2">
            <div className="px-4 py-1.5 rounded-lg bg-[#090D16]/85 border border-white/12 text-xs font-semibold text-slate-200">
              {golf3d.lastShotSummary.outcome === 'holed' && (
                <span className="text-emerald-300">
                  ¡{golf3d.lastShotSummary.nickname} embocó en {golf3d.lastShotSummary.strokeNumber} golpes!
                </span>
              )}
              {golf3d.lastShotSummary.outcome === 'hazard' && (
                <span className="text-sky-300">
                  {golf3d.lastShotSummary.nickname} cayó fuera de pista (+1 penalización)
                </span>
              )}
              {golf3d.lastShotSummary.outcome === 'max_strokes' && (
                <span className="text-amber-300">
                  {golf3d.lastShotSummary.nickname} alcanzó el límite de golpes
                </span>
              )}
              {golf3d.lastShotSummary.outcome === 'settled' && (
                <span>
                  {golf3d.lastShotSummary.nickname} completó su golpe #{golf3d.lastShotSummary.strokeNumber}
                </span>
              )}
            </div>
          </div>
        )}

      {/* RESULTADOS DEL HOYO */}
      {golf3d.phase === 'HOLE_RESULTS' && (
        <div className="relative z-10 flex items-center justify-center h-[calc(100vh-76px)] p-6">
          <div className="w-full max-w-4xl rounded-2xl bg-[#0D1322]/95 border border-white/15 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white">
                  Fin del Hoyo {golf3d.currentHoleIndex + 1}: {currentHoleMeta?.name}
                </h2>
                <p className="text-sm text-slate-300">
                  Tabla acumulada tras {golf3d.currentHoleIndex + 1} de {golf3d.totalHoles} hoyos
                </p>
              </div>
              <button
                type="button"
                onClick={onNextPhase}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                {golf3d.currentHoleIndex + 1 < golf3d.totalHoles ? 'Siguiente Hoyo' : 'Ver Podio Final'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase text-slate-400">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-4">Jugador</th>
                    {golf3d.playlist.map((h, i) => (
                      <th key={h.id} className="py-2 px-2 text-center tabular-nums">
                        H{i + 1}
                        <span className="block text-[10px] text-slate-500">P{h.par}</span>
                      </th>
                    ))}
                    <th className="py-2 pl-3 text-right">Total</th>
                    <th className="py-2 pl-3 text-right">±Par</th>
                  </tr>
                </thead>
                <tbody>
                  {golf3d.standings.map((row) => (
                    <tr key={row.playerId} className="border-b border-white/5">
                      <td className="py-2.5 pr-3 font-bold text-emerald-400 tabular-nums">{row.rank}.º</td>
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-2">
                          <PlayerAvatarBadge
                            nickname={row.nickname}
                            colorHex={row.colorHex}
                            emblem={row.emblem}
                            size="sm"
                          />
                          <span className="font-semibold text-white">{row.nickname}</span>
                        </div>
                      </td>
                      {row.holeStrokes.map((st, idx) => (
                        <td key={idx} className="py-2.5 px-2 text-center tabular-nums text-slate-200">
                          {st ?? '–'}
                        </td>
                      ))}
                      <td className="py-2.5 pl-3 text-right font-bold text-white tabular-nums">
                        {row.totalStrokes}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-semibold tabular-nums text-emerald-300">
                        {formatRelPar(row.relativeToPar)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PODIO FINAL */}
      {golf3d.phase === 'PODIUM' && (
        <div className="relative z-10 flex items-center justify-center h-[calc(100vh-76px)] p-6">
          <div className="w-full max-w-4xl rounded-2xl bg-[#0D1322]/96 border border-white/15 p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Trophy className="w-8 h-8 text-amber-400" />
                <div>
                  <h2 className="text-2xl font-extrabold text-white">Podio Final · Vértice Golf 3D</h2>
                  <p className="text-sm text-slate-300">
                    Circuito de {golf3d.totalHoles} hoyos (Par total {golf3d.totalPar})
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onPlayAgain(true)}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Jugar de nuevo
                </button>
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm cursor-pointer"
                >
                  Volver al Lobby
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {golf3d.standings.slice(0, 3).map((row, idx) => (
                <div
                  key={row.playerId}
                  className={`rounded-xl p-4 border ${
                    idx === 0
                      ? 'bg-amber-500/12 border-amber-400/50'
                      : 'bg-[#141C2F] border-white/10'
                  }`}
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Puesto {row.rank}.º
                  </div>
                  <div className="flex items-center gap-2.5 mt-2">
                    <PlayerAvatarBadge
                      nickname={row.nickname}
                      colorHex={row.colorHex}
                      emblem={row.emblem}
                      size="md"
                    />
                    <div>
                      <div className="font-bold text-white">{row.nickname}</div>
                      <div className="text-xs text-emerald-300 font-semibold tabular-nums">
                        {row.totalStrokes} golpes ({formatRelPar(row.relativeToPar)})
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase text-slate-400">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-4">Jugador</th>
                    {golf3d.playlist.map((h, i) => (
                      <th key={h.id} className="py-2 px-2 text-center tabular-nums">
                        H{i + 1}
                      </th>
                    ))}
                    <th className="py-2 pl-3 text-right">Total</th>
                    <th className="py-2 pl-3 text-right">±Par</th>
                  </tr>
                </thead>
                <tbody>
                  {golf3d.standings.map((row) => (
                    <tr key={row.playerId} className="border-b border-white/5">
                      <td className="py-2 pr-3 font-bold text-amber-400 tabular-nums">{row.rank}.º</td>
                      <td className="py-2 pr-4 font-medium text-white">{row.nickname}</td>
                      {row.holeStrokes.map((st, idx) => (
                        <td key={idx} className="py-2 px-2 text-center tabular-nums text-slate-300">
                          {st ?? '–'}
                        </td>
                      ))}
                      <td className="py-2 pl-3 text-right font-bold text-white tabular-nums">
                        {row.totalStrokes}
                      </td>
                      <td className="py-2 pl-3 text-right font-semibold tabular-nums text-emerald-300">
                        {formatRelPar(row.relativeToPar)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* BARRA INFERIOR DE JUGADORES DURANTE EL JUEGO */}
      {(golf3d.phase === 'HOLE_INTRO' ||
        golf3d.phase === 'AIMING' ||
        golf3d.phase === 'SHOT_IN_FLIGHT') && (
        <footer className="absolute bottom-0 inset-x-0 z-10 px-4 py-2.5 bg-[#090D16]/88 border-t border-white/10">
          <div className="flex items-center justify-between gap-3 overflow-x-auto">
            <div className="flex items-center gap-2.5">
              {golf3d.players.map((p) => {
                const isTurn = p.playerId === golf3d.activePlayerId;
                const isClosest = closestPlayer?.playerId === p.playerId;
                return (
                  <div
                    key={p.playerId}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition shrink-0 ${
                      isTurn
                        ? 'bg-emerald-500/20 border-emerald-400'
                        : p.holedCurrent
                          ? 'bg-[#111827]/75 border-white/10 opacity-75'
                          : 'bg-[#111827] border-white/10'
                    }`}
                  >
                    <PlayerAvatarBadge
                      nickname={p.nickname}
                      colorHex={p.colorHex}
                      emblem={p.emblem}
                      size="sm"
                    />
                    <div className="text-xs leading-tight">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <span className="truncate max-w-[96px]">{p.nickname}</span>
                        {isClosest && !p.holedCurrent && (
                          <Target className="w-3 h-3 text-amber-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-300 tabular-nums">
                        {p.holedCurrent
                          ? `Embocado (${p.strokesCurrentHole})`
                          : `${p.strokesCurrentHole} golpes · ${p.distanceToCup.toFixed(1)}m`}
                        {' · '}
                        <span className="text-slate-400">Tot {p.totalStrokes}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
