import {
  CheckCircle2,
  Clock,
  Flag,
  Gauge,
  LogOut,
  Play,
  RotateCcw,
  Sliders,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { TrackMinimap3D } from '../components/racing3d/TrackMinimap3D.tsx';
import { GaragePreview3D } from '../game/racing3d/GaragePreview3D.tsx';
import { MultiplayerShowroom3D } from '../game/racing3d/MultiplayerShowroom3D.tsx';
import {
  isRacing3DPerfHudEnabled,
  type Racing3DPerfSnapshot,
} from '../game/racing3d/perfMonitor.ts';
import { Racing3DRenderer } from '../game/racing3d/Racing3DRenderer.ts';
import { computeSplitScreenGrid } from '../game/racing3d/splitScreenLayout.ts';
import { prewarmSharedRacingTextures } from '../game/racing3d/textures.ts';
import { racing3dAudio } from '../services/racing3dAudio.ts';
import {
  getAllRacing3dStats,
  recordRacing3dMatchResults,
} from '../services/racing3dStats.ts';
import { getRacing3DTrackById, RACING3D_TRACKS } from '../shared/racing3d/tracks.ts';
import type {
  Racing3DFrameState,
  Racing3DGraphicsQuality,
  Racing3DLapCount,
  Racing3DPublicState,
  Racing3DRaceConfig,
} from '../shared/racing3d/types.ts';
import {
  getRacing3DColorById,
  getRacing3DVehicleById,
} from '../shared/racing3d/vehicles.ts';
import type { RoomState } from '../shared/types.ts';

interface Racing3DTvViewProps {
  room: RoomState;
  racing3d: Racing3DPublicState;
  latestFrameRef: { current: Racing3DFrameState | null };
  frameListenerSet: { current: Set<(frame: Racing3DFrameState) => void> };
  actionError: string | null;
  onUpdateConfig: (partial: Partial<Racing3DRaceConfig>) => void;
  onStartRace: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
}

import type { Racing3DCarSnapshot } from '../shared/racing3d/types.ts';

function formatRaceTime(ms: number | null): string {
  if (ms === null || ms < 0) return '—';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

interface SplitScreenCarHudProps {
  car: Racing3DCarSnapshot;
  totalLaps: number;
  compactHud: boolean;
  style: {
    left: string;
    top: string;
    width: string;
    height: string;
  };
}

const SplitScreenCarHud = memo(function SplitScreenCarHud({
  car,
  totalLaps,
  compactHud,
  style,
}: SplitScreenCarHudProps) {
  return (
    <div
      style={style}
      className="absolute border border-white/25 pointer-events-none overflow-hidden"
    >
      {/* Esquina superior izquierda: Posición, Piloto, Vuelta */}
      <div className="absolute top-2 left-2 flex items-center gap-2 bg-black/70 px-2.5 py-1 rounded-lg border border-white/15">
        <span
          className={`font-display font-black ${
            compactHud ? 'text-sm' : 'text-lg'
          } ${car.rank === 1 ? 'text-amber-300' : 'text-white'}`}
        >
          {car.rank}.º
        </span>
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: car.colorHex }}
        />
        <span
          className={`font-display font-bold truncate ${
            compactHud ? 'text-xs max-w-[90px]' : 'text-sm max-w-[140px]'
          }`}
        >
          {car.nickname}
        </span>
        <span className="font-mono text-[11px] text-cyan-300 font-bold">
          V{car.lap}/{totalLaps}
        </span>
      </div>

      {/* Aviso de meta o sentido contrario */}
      {car.finished ? (
        <div className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-emerald-500/85 text-slate-950 font-display font-black text-xs">
          META #{car.rank}
        </div>
      ) : car.wrongWay ? (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-rose-600/90 text-white font-display font-black text-xs tracking-wider uppercase">
          ¡SENTIDO CONTRARIO!
        </div>
      ) : null}

      {/* Esquina inferior derecha: Velocímetro + Nitro + Nivel de Derrape */}
      <div className="absolute bottom-2 right-2 flex flex-col items-end gap-1">
        {car.drifting && car.driftTier > 0 && (
          <span
            className={`px-2 py-0.5 rounded font-mono font-extrabold text-[10px] ${
              car.driftTier === 3
                ? 'bg-fuchsia-500 text-white'
                : car.driftTier === 2
                  ? 'bg-orange-500 text-slate-950'
                  : 'bg-cyan-400 text-slate-950'
            }`}
          >
            DRIFT N{car.driftTier}
          </span>
        )}
        <div className="bg-black/70 px-2.5 py-1 rounded-lg border border-white/15 flex items-center gap-2.5">
          <div className="flex items-center gap-1">
            <Zap
              className={`w-3.5 h-3.5 ${
                car.turboActive ? 'text-cyan-300' : 'text-slate-400'
              }`}
            />
            <div className="w-14 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-cyan-400"
                style={{ width: `${car.turboEnergy}%` }}
              />
            </div>
          </div>
          <span
            className={`font-mono font-black tabular-nums ${
              compactHud ? 'text-xs' : 'text-sm'
            }`}
          >
            {car.speedKmh} <span className="text-[10px] text-slate-400">km/h</span>
          </span>
        </div>
      </div>
    </div>
  );
}, (prev, next) => {
  return (
    prev.totalLaps === next.totalLaps &&
    prev.compactHud === next.compactHud &&
    prev.style === next.style &&
    prev.car.rank === next.car.rank &&
    prev.car.lap === next.car.lap &&
    prev.car.speedKmh === next.car.speedKmh &&
    prev.car.turboActive === next.car.turboActive &&
    Math.round(prev.car.turboEnergy) === Math.round(next.car.turboEnergy) &&
    prev.car.drifting === next.car.drifting &&
    prev.car.driftTier === next.car.driftTier &&
    prev.car.wrongWay === next.car.wrongWay &&
    prev.car.finished === next.car.finished &&
    prev.car.nickname === next.car.nickname &&
    prev.car.colorHex === next.car.colorHex
  );
});

export function Racing3DTvView({
  room,
  racing3d,
  latestFrameRef,
  frameListenerSet,
  actionError,
  onUpdateConfig,
  onStartRace,
  onPlayAgain,
  onReturnToLobby,
}: Racing3DTvViewProps) {
  const [muted, setMuted] = useState(racing3dAudio.isMuted());
  const [audioOpen, setAudioOpen] = useState(false);
  const [masterVol, setMasterVol] = useState(Math.round(racing3dAudio.getMasterVolume() * 100));
  const [sfxVol, setSfxVol] = useState(Math.round(racing3dAudio.getSfxVolume() * 100));
  const [musicVol, setMusicVol] = useState(Math.round(racing3dAudio.getMusicVolume() * 100));

  const [focusedSetupId, setFocusedSetupId] = useState<string | null>(null);
  const [hudFrame, setHudFrame] = useState<Racing3DFrameState | null>(latestFrameRef.current);
  const [nowMs, setNowMs] = useState(Date.now());
  const [careerBoard, setCareerBoard] = useState(() => getAllRacing3dStats());
  const perfHudEnabled = useMemo(() => isRacing3DPerfHudEnabled(), []);
  const [perfSnap, setPerfSnap] = useState<Racing3DPerfSnapshot | null>(null);

  const rendererHostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<Racing3DRenderer | null>(null);
  const clockOffsetRef = useRef(racing3d.serverNow - Date.now());
  const prevPhaseRef = useRef(racing3d.phase);
  const lastCountdownStepRef = useRef<number | null>(null);
  const lastEventIdRef = useRef<string | null>(null);

  const selectedTrack = getRacing3DTrackById(racing3d.config.trackId);

  useEffect(() => {
    clockOffsetRef.current = racing3d.serverNow - Date.now();
    setNowMs(Date.now() + clockOffsetRef.current);
  }, [racing3d.serverNow, racing3d.phase]);

  const hasFinishGrace = hudFrame?.finishGraceEndsAt != null;

  useEffect(() => {
    if (racing3d.phase !== 'GARAGE') return;
    const pal = selectedTrack.palette;
    prewarmSharedRacingTextures({
      surface: selectedTrack.samples[0]?.surface ?? 'asphalt',
      asphaltHex: pal.asphaltHex,
      asphaltStripeHex: pal.asphaltStripeHex,
      curbPrimaryHex: pal.curbPrimaryHex,
      curbSecondaryHex: pal.curbSecondaryHex,
      groundHex: pal.groundHex,
      groundAccentHex: pal.groundAccentHex,
      skyTopHex: pal.skyTopHex,
      skyHorizonHex: pal.skyHorizonHex,
      isNight: pal.isNight,
      accentHex: pal.accentHex,
    });
  }, [racing3d.phase, selectedTrack]);

  useEffect(() => {
    const needsLiveTimer =
      racing3d.phase === 'COUNTDOWN' ||
      racing3d.phase === 'TRACK_INTRO' ||
      (racing3d.phase === 'RACING' && hasFinishGrace);
    if (!needsLiveTimer) {
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now() + clockOffsetRef.current);
    }, 100);
    return () => clearInterval(timer);
  }, [racing3d.phase, hasFinishGrace]);

  // Guardar estadísticas locales al terminar carrera
  useEffect(() => {
    if (racing3d.phase === 'PODIUM' && racing3d.standings.length > 0) {
      recordRacing3dMatchResults(racing3d.matchId, racing3d.config.trackId, racing3d.standings);
      setCareerBoard(getAllRacing3dStats());
      racing3dAudio.playFinishFanfare();
    }
  }, [racing3d.phase, racing3d.matchId, racing3d.config.trackId, racing3d.standings]);

  // Sincronización de audio por fase
  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = racing3d.phase;

    if (racing3d.phase === 'RACING') {
      if (prev === 'COUNTDOWN') {
        racing3dAudio.playCountdownBeep(true);
      }
      racing3dAudio.startRaceAudio();
    } else {
      racing3dAudio.stopRaceAudio();
    }

    if (racing3d.phase !== 'COUNTDOWN') {
      lastCountdownStepRef.current = null;
    }
  }, [racing3d.phase]);

  useEffect(() => {
    return () => {
      racing3dAudio.stopRaceAudio();
    };
  }, []);

  // Beeps de cuenta regresiva 3-2-1
  useEffect(() => {
    if (racing3d.phase !== 'COUNTDOWN' || !racing3d.phaseEndsAt) return;
    const remMs = Math.max(0, racing3d.phaseEndsAt - nowMs);
    const step = Math.ceil(remMs / 1000);
    if (step >= 1 && step <= 3 && lastCountdownStepRef.current !== step) {
      lastCountdownStepRef.current = step;
      racing3dAudio.playCountdownBeep(false);
    }
  }, [racing3d.phase, racing3d.phaseEndsAt, nowMs]);

  // Montar / desmontar renderizador Three.js multi-cámara durante carrera y podio
  const is3dTrackActive =
    racing3d.phase === 'TRACK_INTRO' ||
    racing3d.phase === 'COUNTDOWN' ||
    racing3d.phase === 'RACING';

  useEffect(() => {
    if (!is3dTrackActive) {
      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current = null;
      }
      return;
    }

    const host = rendererHostRef.current;
    if (!host) return;

    const renderer = new Racing3DRenderer({
      container: host,
      trackId: racing3d.config.trackId,
      quality: racing3d.config.graphicsQuality,
    });
    rendererRef.current = renderer;

    if (latestFrameRef.current) {
      renderer.pushFrame(latestFrameRef.current);
      setHudFrame(latestFrameRef.current);
    }

    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [is3dTrackActive]);

  // Actualizar circuito / calidad gráfica sin destruir renderer si ya está montado
  useEffect(() => {
    rendererRef.current?.setTrackAndQuality(
      racing3d.config.trackId,
      racing3d.config.graphicsQuality,
    );
  }, [racing3d.config.trackId, racing3d.config.graphicsQuality]);

  useEffect(() => {
    rendererRef.current?.setPhase(racing3d.phase);
  }, [racing3d.phase]);

  // Actualizar diagnóstico de rendimiento solo si el usuario activó ?perf=1
  useEffect(() => {
    if (!perfHudEnabled || !is3dTrackActive) {
      setPerfSnap(null);
      return;
    }
    const timer = setInterval(() => {
      if (rendererRef.current) {
        setPerfSnap(rendererRef.current.getPerfSnapshot());
      }
    }, 500);
    return () => clearInterval(timer);
  }, [perfHudEnabled, is3dTrackActive]);

  // Suscripción a frames a 30 Hz del servidor (desacoplada del loop 60+ fps de Three.js)
  useEffect(() => {
    const listeners = frameListenerSet.current;
    let lastHudSync = 0;
    let lastAudioSync = 0;

    const handleFrame = (frame: Racing3DFrameState) => {
      rendererRef.current?.pushFrame(frame);

      const now = performance.now();
      if (now - lastHudSync >= 100) {
        lastHudSync = now;
        setHudFrame(frame);
      }

      if (frame.recentEvents.length > 0) {
        const newest = frame.recentEvents[0];
        if (newest.id !== lastEventIdRef.current) {
          lastEventIdRef.current = newest.id;
          if (newest.type === 'boost') racing3dAudio.playBoostChime();
          else if (newest.type === 'collision') racing3dAudio.playCollisionImpact();
          else if (newest.type === 'lap') racing3dAudio.playLapChime(newest.text.includes('ÚLTIMA'));
        }
      }

      if (frame.phase === 'RACING' && frame.cars.length > 0 && now - lastAudioSync >= 95) {
        lastAudioSync = now;
        const leader = frame.cars.find((c) => c.rank === 1) ?? frame.cars[0];
        const avgRatio =
          frame.cars.reduce((acc, c) => acc + Math.min(1, c.speed / 65), 0) / frame.cars.length;
        const anyDrifting = frame.cars.some((c) => c.drifting);
        const anyTurbo = frame.cars.some((c) => c.turboActive || c.boostMs > 0);
        const timbre = getRacing3DVehicleById(leader.vehicleId).engineTimbre;
        racing3dAudio.updateRaceTelemetry({
          avgSpeedRatio: avgRatio,
          anyDrifting,
          anyTurbo,
          timbre,
        });
      }
    };

    listeners.add(handleFrame);
    return () => {
      listeners.delete(handleFrame);
    };
  }, [frameListenerSet]);

  const highlightedSetup = useMemo(() => {
    if (racing3d.setups.length === 0) return null;
    return (
      racing3d.setups.find((s) => s.playerId === focusedSetupId) ?? racing3d.setups[0]
    );
  }, [racing3d.setups, focusedSetupId]);

  const splitGrid = useMemo(
    () => computeSplitScreenGrid(Math.max(1, hudFrame?.cars.length ?? 1)),
    [hudFrame?.cars.length],
  );

  const splitSlotStyles = useMemo(
    () =>
      splitGrid.slots.map((slot) => ({
        left: `${slot.leftNorm * 100}%`,
        top: `${slot.topNorm * 100}%`,
        width: `${slot.widthNorm * 100}%`,
        height: `${slot.heightNorm * 100}%`,
      })),
    [splitGrid],
  );

  const toggleMute = () => {
    racing3dAudio.unlock();
    const next = !muted;
    racing3dAudio.setMuted(next);
    setMuted(next);
  };

  // ============================================================================
  // VISTA 1: GARAJE 3D EN PANTALLA PRINCIPAL
  // ============================================================================
  if (racing3d.phase === 'GARAGE') {
    const previewVehicle = getRacing3DVehicleById(highlightedSetup?.vehicleId ?? 'valkyrie-gt');
    const previewColor = getRacing3DColorById(highlightedSetup?.colorId ?? 'rojo-corsa');

    return (
      <div className="min-h-screen bg-[#070A11] text-white flex flex-col p-5 lg:p-6">
        {/* Encabezado limpio */}
        <header className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] font-extrabold text-cyan-400">
                Vértice Arcade · Juego Estrella
              </p>
              <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight">
                VÉRTICE RACING 3D
              </h1>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 font-mono text-sm">
              SALA <span className="font-bold text-cyan-300">{room.code}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Preset gráfico */}
            <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-xl p-1">
              <span className="text-[11px] font-bold text-slate-400 px-2 flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5" /> Calidad:
              </span>
              {(['bajo', 'medio', 'alto'] as Racing3DGraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateConfig({ graphicsQuality: q })}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold capitalize transition-colors ${
                    racing3d.config.graphicsQuality === q
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Botón de audio + popover de volúmenes */}
            <div className="relative">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10"
                  title={muted ? 'Activar sonido' : 'Silenciar'}
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-cyan-300" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setAudioOpen((v) => !v)}
                  className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5" /> Audio
                </button>
              </div>

              {audioOpen && (
                <div className="absolute right-0 mt-2 w-64 p-4 rounded-2xl bg-[#0E1525] border border-white/15 shadow-2xl z-30 space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300">Volumen General</span>
                      <span className="font-mono">{masterVol}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={masterVol}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMasterVol(v);
                        racing3dAudio.setMasterVolume(v / 100);
                      }}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300">Efectos y Motor</span>
                      <span className="font-mono">{sfxVol}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sfxVol}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setSfxVol(v);
                        racing3dAudio.setSfxVolume(v / 100);
                      }}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300">Música</span>
                      <span className="font-mono">{musicVol}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={musicVol}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMusicVol(v);
                        racing3dAudio.setMusicVolume(v / 100);
                      }}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onReturnToLobby}
              className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" /> Volver al Lobby
            </button>
          </div>
        </header>

        {actionError && (
          <div className="mt-3 px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-sm text-rose-200">
            {actionError}
          </div>
        )}

        <div className="flex-1 grid grid-cols-12 gap-5 mt-5 min-h-0">
          {/* COLUMNA IZQUIERDA: Visor 3D interactivo + Grilla de 8 Pilotos */}
          <div className="col-span-12 lg:col-span-7 flex flex-col gap-4">
            {/* Showroom 3D interactivo con todos los jugadores (1-8 simultáneos) */}
            <div className="relative h-[330px] sm:h-[390px] rounded-3xl border border-white/12 bg-gradient-to-b from-[#0E172A] via-[#090F1D] to-[#060912] overflow-hidden shadow-2xl">
              <MultiplayerShowroom3D
                setups={racing3d.setups}
                focusedPlayerId={highlightedSetup?.playerId}
                onSelectPlayer={(id) => setFocusedSetupId(id)}
              />

              {highlightedSetup && (
                <div className="absolute bottom-4 left-5 pointer-events-none flex items-center gap-2.5 bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-2xl border border-white/10 text-xs shadow-lg">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: highlightedSetup.colorHex || '#38BDF8' }}
                  />
                  <div>
                    <span className="font-bold text-white">{highlightedSetup.nickname}</span>
                    <span className="text-slate-400 ml-1.5 font-mono">({previewVehicle.name} · {previewColor.name})</span>
                  </div>
                </div>
              )}

              <div className="absolute bottom-4 right-5 pointer-events-none flex gap-3 text-xs font-mono bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 shadow-lg">
                <span>VEL {previewVehicle.uiStats.speed}</span>
                <span>ACEL {previewVehicle.uiStats.acceleration}</span>
                <span>MAN {previewVehicle.uiStats.handling}</span>
                <span>DRF {previewVehicle.uiStats.drift}</span>
              </div>
            </div>

            {/* Tarjetas de hasta 8 jugadores */}
            <div className="flex items-center justify-between">
              <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400 flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" /> Grilla de Pilotos ({racing3d.connectedCount}/8 · {racing3d.readyCount} listos)
              </h3>
              <span className="text-xs text-slate-400">
                Elegí tu auto desde cada celular
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {racing3d.setups.map((s, idx) => {
                const v = getRacing3DVehicleById(s.vehicleId);
                const selected = highlightedSetup?.playerId === s.playerId;
                return (
                  <button
                    key={s.playerId}
                    type="button"
                    onClick={() => setFocusedSetupId(s.playerId)}
                    className={`text-left p-3 rounded-2xl border transition-all ${
                      selected
                        ? 'border-cyan-400 bg-cyan-500/15'
                        : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-mono text-slate-400">#{idx + 1}</span>
                      {s.ready ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <span className="text-[10px] text-amber-300 font-semibold">Editando</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                        style={{ backgroundColor: s.colorHex }}
                      />
                      <p className="font-display font-bold text-sm truncate">{s.nickname}</p>
                    </div>
                    <p className="text-xs text-slate-300 truncate mt-1">{v.name}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* COLUMNA DERECHA: 5 Circuitos 3D, Vueltas y Largada */}
          <div className="col-span-12 lg:col-span-5 flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-[#0B111E] p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400">
                  Seleccionar Circuito 3D (5 Escenarios)
                </h3>
                <div className="flex items-center gap-1.5">
                  <Flag className="w-3.5 h-3.5 text-cyan-400" />
                  {([2, 3, 4, 5] as Racing3DLapCount[]).map((laps) => (
                    <button
                      key={laps}
                      type="button"
                      onClick={() => onUpdateConfig({ laps })}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                        racing3d.config.laps === laps
                          ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                          : 'border-white/15 bg-white/5 text-slate-300'
                      }`}
                    >
                      {laps}V
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {RACING3D_TRACKS.map((t) => {
                  const active = t.id === racing3d.config.trackId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateConfig({ trackId: t.id })}
                      className={`w-full text-left p-3 rounded-2xl border transition-all ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: t.palette.accentHex }}
                          />
                          <span className="font-display font-extrabold text-base">{t.name}</span>
                        </div>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white/10 text-slate-200">
                          {t.difficultyLabel} · {t.totalLengthMeters} m
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 line-clamp-2">{t.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                racing3dAudio.unlock();
                onStartRace();
              }}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:brightness-110 text-slate-950 font-display font-black text-lg tracking-wide flex items-center justify-center gap-2.5 shadow-xl active:scale-99"
            >
              <Play className="w-5 h-5 fill-current" />
              LARGAR CARRERA EN PANTALLA DIVIDIDA
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VISTA 2: PODIO Y CLASIFICACIÓN FINAL (1.º AL 8.º)
  // ============================================================================
  if (racing3d.phase === 'PODIUM') {
    const podiumTop = racing3d.standings.slice(0, 3);
    const trackRecords = careerBoard
      .filter((c) => c.bestLapByTrack[racing3d.config.trackId] !== undefined)
      .sort(
        (a, b) =>
          (a.bestLapByTrack[racing3d.config.trackId] ?? Infinity) -
          (b.bestLapByTrack[racing3d.config.trackId] ?? Infinity),
      )
      .slice(0, 3);

    return (
      <div className="min-h-screen bg-[#070A11] text-white flex flex-col p-6 max-w-6xl mx-auto">
        <header className="flex items-center justify-between pb-4 border-b border-white/10">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] font-bold text-amber-400">
              Bandera a Cuadros · {selectedTrack.name}
            </p>
            <h1 className="font-display font-black text-3xl">PODIO Y CLASIFICACIÓN OFICIAL</h1>
          </div>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => onPlayAgain(true)}
              className="px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-display font-extrabold text-sm flex items-center gap-2 hover:brightness-110"
            >
              <RotateCcw className="w-4 h-4" /> Volver al Garaje
            </button>
            <button
              type="button"
              onClick={onReturnToLobby}
              className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 font-display font-bold text-sm flex items-center gap-2 hover:bg-white/15"
            >
              <LogOut className="w-4 h-4" /> Lobby Principal
            </button>
          </div>
        </header>

        {/* Tarjetas del Podio 1-2-3 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          {podiumTop.map((row) => {
            const v = getRacing3DVehicleById(row.vehicleId);
            return (
              <div
                key={row.playerId}
                className={`rounded-3xl p-5 border ${
                  row.rank === 1
                    ? 'border-amber-400/60 bg-gradient-to-b from-amber-500/20 to-slate-900'
                    : row.rank === 2
                      ? 'border-slate-300/40 bg-gradient-to-b from-slate-400/15 to-slate-900'
                      : 'border-orange-500/40 bg-gradient-to-b from-orange-600/15 to-slate-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-black text-3xl">
                    {row.rank === 1 ? '🥇 1.º' : row.rank === 2 ? '🥈 2.º' : '🥉 3.º'}
                  </span>
                  <Trophy
                    className={`w-7 h-7 ${
                      row.rank === 1
                        ? 'text-amber-400'
                        : row.rank === 2
                          ? 'text-slate-300'
                          : 'text-orange-400'
                    }`}
                  />
                </div>
                <div className="flex items-center gap-2.5 mt-3">
                  <span
                    className="w-3.5 h-3.5 rounded-full"
                    style={{ backgroundColor: row.colorHex }}
                  />
                  <h2 className="font-display font-extrabold text-xl truncate">{row.nickname}</h2>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">{v.name}</p>
                <div className="grid grid-cols-2 gap-2 mt-4 text-xs font-mono">
                  <div className="bg-black/35 rounded-xl p-2">
                    <span className="text-slate-400 block text-[10px]">TIEMPO TOTAL</span>
                    <span className="font-bold">{formatRaceTime(row.finishTimeMs)}</span>
                  </div>
                  <div className="bg-black/35 rounded-xl p-2">
                    <span className="text-slate-400 block text-[10px]">VUELTA RÁPIDA</span>
                    <span className="font-bold text-cyan-300">{formatRaceTime(row.bestLapMs)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tabla completa 1.º al 8.º */}
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0B111E] overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/5 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-3 px-4">Pos</th>
                <th className="py-3 px-4">Piloto</th>
                <th className="py-3 px-4">Automóvil</th>
                <th className="py-3 px-4">Vuelta Rápida</th>
                <th className="py-3 px-4">Tiempo / Dif.</th>
                <th className="py-3 px-4">Vel. Máx</th>
                <th className="py-3 px-4 text-right">Mini-Turbos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {racing3d.standings.map((row) => (
                <tr key={row.playerId} className="hover:bg-white/[0.03]">
                  <td className="py-3 px-4 font-display font-black">{row.rank}.º</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2 font-semibold">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: row.colorHex }}
                      />
                      <span>{row.nickname}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-300">
                    {getRacing3DVehicleById(row.vehicleId).name}
                  </td>
                  <td className="py-3 px-4 font-mono text-cyan-300">
                    {formatRaceTime(row.bestLapMs)}
                  </td>
                  <td className="py-3 px-4 font-mono">
                    {row.finished
                      ? row.rank === 1
                        ? formatRaceTime(row.finishTimeMs)
                        : `+${((row.gapMs ?? 0) / 1000).toFixed(2)}s`
                      : `Vuelta ${row.lapReached}`}
                  </td>
                  <td className="py-3 px-4 font-mono text-amber-300">{row.topSpeedKmh} km/h</td>
                  <td className="py-3 px-4 font-mono text-right">{row.driftBoosts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {trackRecords.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-xs">
            <span className="font-bold text-cyan-300 uppercase tracking-wider">
              Récords Históricos en {selectedTrack.name}:
            </span>
            <div className="flex flex-wrap gap-4 font-mono">
              {trackRecords.map((rec, i) => (
                <span key={rec.playerKey}>
                  #{i + 1} {rec.nickname}:{' '}
                  <strong className="text-white">
                    {formatRaceTime(rec.bestLapByTrack[racing3d.config.trackId] ?? null)}
                  </strong>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // VISTA 3: CARRERA 3D EN PANTALLA DIVIDIDA REAL (1 A 8 CÁMARAS INDEPENDIENTES)
  // ============================================================================
  const cars = hudFrame?.cars ?? [];
  const grid = splitGrid;

  let countdownDisplay: string | null = null;
  if (racing3d.phase === 'COUNTDOWN' && racing3d.phaseEndsAt) {
    const remMs = Math.max(0, racing3d.phaseEndsAt - nowMs);
    const sec = Math.ceil(remMs / 1000);
    countdownDisplay = sec >= 1 ? String(sec) : '¡YA!';
  }

  const graceSec =
    hudFrame?.finishGraceEndsAt !== null && hudFrame?.finishGraceEndsAt !== undefined
      ? Math.max(0, Math.ceil((hudFrame.finishGraceEndsAt - nowMs) / 1000))
      : null;

  return (
    <div className="fixed inset-0 bg-[#05070B] text-white flex flex-col overflow-hidden">
      {/* Barra superior delgada de control sin obstruir el viewport 3D */}
      <header className="h-12 px-4 bg-[#090D16] border-b border-white/10 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display font-black text-sm tracking-wide text-cyan-400">
            VÉRTICE RACING 3D
          </span>
          <span className="text-xs text-slate-400 truncate">
            {selectedTrack.name} · {racing3d.config.laps} Vueltas
          </span>
          {hudFrame && (
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/10 text-slate-200 flex items-center gap-1">
              <Clock className="w-3 h-3 text-cyan-300" />
              {formatRaceTime(hudFrame.raceElapsedMs)}
            </span>
          )}
          {graceSec !== null && (
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200">
              Cierre en {graceSec}s
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg p-0.5">
            {(['bajo', 'medio', 'alto'] as Racing3DGraphicsQuality[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onUpdateConfig({ graphicsQuality: q })}
                className={`px-2 py-0.5 rounded text-[11px] font-bold capitalize ${
                  racing3d.config.graphicsQuality === q
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {q}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleMute}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10"
            title={muted ? 'Activar audio' : 'Silenciar'}
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-cyan-300" />
            )}
          </button>

          <button
            type="button"
            onClick={onReturnToLobby}
            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" /> Salir
          </button>
        </div>
      </header>

      {/* Lienzo 3D WebGL compartido + Overlays HUD por cada cámara */}
      <div className="relative flex-1 min-h-0">
        <div ref={rendererHostRef} className="absolute inset-0" />

        {/* Superposición HUD exacta por cada sector de pantalla dividida */}
        {racing3d.phase !== 'TRACK_INTRO' &&
          grid.slots.map((slot, idx) => {
            const style = splitSlotStyles[idx];

            // Casillero auxiliar para 3, 5 o 7 jugadores: Minimapa + Tabla en vivo
            if (slot.playerIndex === null) {
              const sorted = [...cars].sort((a, b) => a.rank - b.rank);
              return (
                <div
                  key={`aux-${slot.slotIndex}`}
                  style={style}
                  className="absolute border border-white/20 bg-[#070B13] p-3 flex flex-col justify-between pointer-events-none"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider font-extrabold text-cyan-300">
                      Mapa del Circuito
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {selectedTrack.name}
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 flex items-center justify-center py-1">
                    <TrackMinimap3D trackId={racing3d.config.trackId} cars={cars} compact />
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[11px]">
                    {sorted.slice(0, 6).map((c) => (
                      <div
                        key={c.playerId}
                        className="flex items-center justify-between px-2 py-0.5 rounded bg-white/5"
                      >
                        <span className="truncate font-semibold">
                          {c.rank}.º {c.nickname}
                        </span>
                        <span className="font-mono text-slate-400">V{c.lap}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            }

            const car = cars[slot.playerIndex];
            if (!car) return null;

            return (
              <SplitScreenCarHud
                key={car.playerId}
                car={car}
                totalLaps={racing3d.config.laps}
                compactHud={cars.length >= 5}
                style={style}
              />
            );
          })}

        {/* Minimapa compacto en modo 1 jugador */}
        {racing3d.phase === 'RACING' && cars.length === 1 && (
          <div className="absolute top-3 right-3 w-44 p-2 rounded-2xl bg-black/65 border border-white/15 pointer-events-none">
            <TrackMinimap3D trackId={racing3d.config.trackId} cars={cars} compact />
          </div>
        )}

        {/* Panel de telemetría de rendimiento únicamente en modo diagnóstico (?perf=1) */}
        {perfHudEnabled && perfSnap && perfSnap.framesRecorded > 0 && (
          <div className="absolute bottom-3 left-3 z-30 pointer-events-none bg-black/80 border border-cyan-400/40 rounded-lg px-2.5 py-1.5 font-mono text-[10px] leading-tight text-slate-200">
            <div className="text-cyan-300 font-bold">
              {perfSnap.avgFps} FPS (1% {perfSnap.low1PercentFps} / min {perfSnap.minFps}) ·{' '}
              {perfSnap.avgFrameMs}ms (p95 {perfSnap.p95FrameMs} / max {perfSnap.maxFrameMs})
            </div>
            <div>
              calls {perfSnap.drawCalls} · tris {(perfSnap.triangles / 1000).toFixed(1)}k · geom{' '}
              {perfSnap.geometries} · prog {perfSnap.programs} · dpr {perfSnap.pixelRatio}
            </div>
            <div>
              spikes &gt;20ms:{perfSnap.spikesOver20ms} &gt;33ms:{perfSnap.spikesOver33ms} · pkt{' '}
              {perfSnap.avgPacketGapMs}ms (max {perfSnap.maxPacketGapMs}) · extrap{' '}
              {perfSnap.extrapolationHits}
            </div>
          </div>
        )}

        {/* Banner de presentación aérea de circuito */}
        {racing3d.phase === 'TRACK_INTRO' && (
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 px-7 py-4 rounded-2xl bg-black/75 border border-cyan-400/40 text-center pointer-events-none">
            <p className="text-xs uppercase tracking-[0.2em] font-bold text-cyan-300">
              {selectedTrack.biomeLabel} · {selectedTrack.totalLengthMeters} m
            </p>
            <h2 className="font-display font-black text-3xl mt-0.5">{selectedTrack.name}</h2>
          </div>
        )}

        {/* Semáforo de Largada 3-2-1-¡YA! */}
        {countdownDisplay && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="px-10 py-6 rounded-3xl bg-black/70 border-2 border-cyan-400/60">
              <span className="font-display font-black text-7xl sm:text-8xl tracking-tight text-cyan-300 drop-shadow-lg">
                {countdownDisplay}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
