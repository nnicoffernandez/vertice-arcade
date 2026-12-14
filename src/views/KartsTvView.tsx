import Phaser from 'phaser';
import {
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Flag,
  LogOut,
  Music,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  AnimalPortraitCanvas,
  KartCompositeCanvas,
} from '../components/karts/KartVisualPreviews.tsx';
import { TrackMinimap } from '../components/karts/TrackMinimap.tsx';
import { VerticeKartsScene, type CameraFocusMode } from '../game/karts/VerticeKartsScene.ts';
import { kartsAudio } from '../services/kartsAudio.ts';
import { getKartCharacterById } from '../shared/karts/characters.ts';
import { getKartColorById } from '../shared/karts/colors.ts';
import { getKartItemById } from '../shared/karts/items.ts';
import { getKartTrackById, KART_TRACKS } from '../shared/karts/tracks.ts';
import type {
  KartEntitySnapshot,
  KartFrameState,
  KartLapCount,
  KartPublicState,
  KartRaceConfig,
} from '../shared/karts/types.ts';
import { getKartVehicleById } from '../shared/karts/vehicles.ts';
import type { RoomState } from '../shared/types.ts';

interface KartsTvViewProps {
  room: RoomState;
  karts: KartPublicState;
  latestFrameRef: { current: KartFrameState | null };
  frameListenerSet: { current: Set<(frame: KartFrameState) => void> };
  actionError: string | null;
  onUpdateConfig: (partial: Partial<KartRaceConfig>) => void;
  onStartRace: () => void;
  onPlayAgain: (keepTrack: boolean) => void;
  onReturnToLobby: () => void;
}

function formatRaceTime(ms: number | null): string {
  if (ms === null || ms < 0) return '—';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function KartsTvView({
  room,
  karts,
  latestFrameRef,
  frameListenerSet,
  actionError,
  onUpdateConfig,
  onStartRace,
  onPlayAgain,
  onReturnToLobby,
}: KartsTvViewProps) {
  const [muted, setMuted] = useState(kartsAudio.isMuted());
  const [musicEnabled, setMusicEnabled] = useState(kartsAudio.isMusicEnabled());
  const [audioReady, setAudioReady] = useState(kartsAudio.isUnlocked());
  const [cameraMode, setCameraMode] = useState<CameraFocusMode>('AUTO_PACK');
  const [hudFrame, setHudFrame] = useState<KartFrameState | null>(latestFrameRef.current);
  const [nowMs, setNowMs] = useState(Date.now());

  const phaserHostRef = useRef<HTMLDivElement | null>(null);
  const phaserGameRef = useRef<Phaser.Game | null>(null);
  const phaserSceneRef = useRef<VerticeKartsScene | null>(null);
  const clockOffsetRef = useRef(karts.serverNow - Date.now());
  const lastCountdownStepRef = useRef<number | null>(null);
  const lastEventIdRef = useRef<string | null>(null);
  const prevPhaseRef = useRef(karts.phase);

  const selectedTrack = getKartTrackById(karts.config.trackId);

  useEffect(() => {
    clockOffsetRef.current = karts.serverNow - Date.now();
    setNowMs(Date.now() + clockOffsetRef.current);
  }, [karts.serverNow, karts.phase]);

  // Temporizador fluido para cuenta regresiva y gracia de llegada
  useEffect(() => {
    if (karts.phase !== 'COUNTDOWN' && karts.phase !== 'TRACK_INTRO' && karts.phase !== 'RACING') {
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now() + clockOffsetRef.current);
    }, 90);
    return () => clearInterval(timer);
  }, [karts.phase]);

  // Sincronización de audio por fase
  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = karts.phase;

    if (karts.phase === 'RACING') {
      if (prev === 'COUNTDOWN') {
        kartsAudio.playCountdownBeep(true);
      }
      kartsAudio.startRaceAudio();
    } else {
      kartsAudio.stopRaceAudio();
    }

    if (karts.phase === 'PODIUM' && prev !== 'PODIUM') {
      kartsAudio.playPodiumFanfare();
    }

    if (karts.phase !== 'COUNTDOWN') {
      lastCountdownStepRef.current = null;
    }
  }, [karts.phase]);

  // Limpiar audio al desmontar
  useEffect(() => {
    return () => {
      kartsAudio.stopRaceAudio();
    };
  }, []);

  // Sonido de cuenta regresiva 3 - 2 - 1
  const countdownRemainingSec =
    karts.phase === 'COUNTDOWN' && karts.phaseEndsAt
      ? Math.max(0, Math.ceil((karts.phaseEndsAt - nowMs) / 1000))
      : 0;

  useEffect(() => {
    if (karts.phase === 'COUNTDOWN' && countdownRemainingSec >= 1 && countdownRemainingSec <= 3) {
      if (lastCountdownStepRef.current !== countdownRemainingSec) {
        lastCountdownStepRef.current = countdownRemainingSec;
        kartsAudio.playCountdownBeep(false);
      }
    }
  }, [karts.phase, countdownRemainingSec]);

  // Montar Phaser 3 durante las fases de pista (TRACK_INTRO, COUNTDOWN, RACING)
  const isTrackStage =
    karts.phase === 'TRACK_INTRO' || karts.phase === 'COUNTDOWN' || karts.phase === 'RACING';

  useEffect(() => {
    if (!isTrackStage || !phaserHostRef.current) {
      return;
    }

    const scene = new VerticeKartsScene(karts.config.trackId);
    phaserSceneRef.current = scene;

    if (latestFrameRef.current) {
      scene.pushServerFrame(latestFrameRef.current);
    }

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: phaserHostRef.current,
      width: phaserHostRef.current.clientWidth || 1280,
      height: phaserHostRef.current.clientHeight || 720,
      backgroundColor: selectedTrack.palette.bgHex,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      render: {
        antialias: true,
        powerPreference: 'high-performance',
      },
      scene: [scene],
    });

    phaserGameRef.current = game;

    return () => {
      phaserSceneRef.current = null;
      game.destroy(true);
      phaserGameRef.current = null;
    };
  }, [isTrackStage, karts.matchId, karts.config.trackId]);

  useEffect(() => {
    phaserSceneRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  // Suscripción directa a frames a 30 Hz (sin saturar re-renders de React)
  useEffect(() => {
    let lastHudUpdate = 0;

    const onFrame = (frame: KartFrameState) => {
      phaserSceneRef.current?.pushServerFrame(frame);

      // Telemetría de audio motor / derrape + eventos
      if (frame.phase === 'RACING' && frame.karts.length > 0) {
        const avgRatio =
          frame.karts.reduce((acc, k) => acc + Math.min(1.25, k.speed / 520), 0) /
          frame.karts.length;
        const anyDrifting = frame.karts.some((k) => k.drifting);
        const anyBoosting = frame.karts.some((k) => k.boostMs > 0);
        const leader = frame.karts.find((k) => k.rank === 1);
        kartsAudio.updateRaceTelemetry({
          avgSpeedRatio: avgRatio,
          anyDrifting,
          anyBoosting,
          leadVehicleId: leader?.vehicleId,
        });

        const topEvent = frame.recentEvents[0];
        if (topEvent && topEvent.id !== lastEventIdRef.current) {
          lastEventIdRef.current = topEvent.id;
          if (topEvent.type === 'item') kartsAudio.playItemPickup();
          else if (topEvent.type === 'boost') kartsAudio.playBoost();
          else if (topEvent.type === 'hit') kartsAudio.playImpact();
          else if (topEvent.type === 'shield') kartsAudio.playShieldBlock();
          else if (topEvent.type === 'lap') kartsAudio.playLap(false);
          else if (topEvent.type === 'finish') kartsAudio.playFinish();
        }
      }

      const now = performance.now();
      if (now - lastHudUpdate >= 95 || frame.phase !== hudFrame?.phase) {
        lastHudUpdate = now;
        setHudFrame(frame);
      }
    };

    const setRef = frameListenerSet.current;
    setRef.add(onFrame);
    return () => {
      setRef.delete(onFrame);
    };
  }, [frameListenerSet, hudFrame?.phase]);

  const handleToggleMute = () => {
    kartsAudio.unlock();
    setAudioReady(true);
    const next = !muted;
    setMuted(next);
    kartsAudio.setMuted(next);
  };

  const handleToggleMusic = () => {
    kartsAudio.unlock();
    setAudioReady(true);
    const next = !musicEnabled;
    setMusicEnabled(next);
    kartsAudio.setMusicEnabled(next);
  };

  const handleUnlockAudio = () => {
    kartsAudio.unlock();
    setAudioReady(true);
  };

  const sortedHudKarts: KartEntitySnapshot[] = hudFrame
    ? [...hudFrame.karts].sort((a, b) => a.rank - b.rank)
    : [];

  return (
    <div
      onPointerDown={handleUnlockAudio}
      className="flex min-h-screen flex-col bg-[#090B10] text-slate-50"
    >
      {/* CABECERA COMPACTA */}
      <header className="border-b border-white/10 bg-[#0C0F16]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-lg font-bold text-amber-400 whitespace-nowrap">
              Vértice Karts
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
              Sala {room.code}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-600">
              ·
            </span>
            <span className="hidden sm:inline text-xs text-slate-400 truncate">
              {selectedTrack.name} · {karts.config.laps} vueltas
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!audioReady && (
              <button
                type="button"
                onClick={handleUnlockAudio}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-300 cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Activar audio</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleMusic}
              title={musicEnabled ? 'Silenciar música' : 'Activar música'}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                musicEnabled
                  ? 'border-white/15 bg-[#121620] text-slate-200'
                  : 'border-white/10 bg-[#090B10] text-slate-500'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{musicEnabled ? 'Música' : 'Sin música'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? 'Activar sonido' : 'Silenciar todo'}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/30 cursor-pointer whitespace-nowrap"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
              <span className="hidden sm:inline">{muted ? 'Silenciado' : 'Sonido'}</span>
            </button>

            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-rose-400/40 hover:text-rose-200 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Salir al lobby</span>
            </button>
          </div>
        </div>
      </header>

      {actionError && (
        <div className="mx-auto mt-3 w-full max-w-[1440px] px-5">
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">
            {actionError}
          </div>
        </div>
      )}

      {/* ================= FASE SETUP: GARAGE Y CIRCUITO ================= */}
      {karts.phase === 'SETUP' && (
        <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-6 px-5 py-6 lg:grid-cols-12">
          {/* Parrilla de corredores (8 slots reales) */}
          <section className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#121620] px-5 py-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-50">
                  Parrilla de pilotos y vehículos
                </h1>
                <p className="mt-0.5 text-xs text-slate-400">
                  Cada jugador elige animal, kart y color único desde su celular.
                </p>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                <Users className="h-4 w-4 text-amber-400" />
                <span className="text-slate-200">
                  {karts.readyCount}/{karts.connectedCount} listos
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              {karts.setups.map((setup) => {
                const char = getKartCharacterById(setup.characterId);
                const veh = getKartVehicleById(setup.vehicleId);
                const color = getKartColorById(setup.kartColorId);

                return (
                  <div
                    key={setup.playerId}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                      !setup.connected
                        ? 'border-amber-400/30 bg-[#121620]/60 opacity-65'
                        : setup.ready
                          ? 'border-emerald-400/60 bg-[#151D29]'
                          : 'border-white/10 bg-[#121620]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-display text-base font-bold text-slate-50">
                          {setup.nickname}
                        </p>
                        <p className="text-xs text-slate-400">
                          {char.driverName} · {veh.name}
                        </p>
                      </div>
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-white/40"
                        style={{ backgroundColor: color.hex }}
                        title={color.name}
                      />
                    </div>

                    <div className="my-2 flex items-center justify-center rounded-xl bg-[#090B10] py-2">
                      <KartCompositeCanvas
                        vehicleId={setup.vehicleId}
                        characterId={setup.characterId}
                        colorId={setup.kartColorId}
                        width={142}
                        height={88}
                        scale={1.55}
                        animate={setup.connected}
                      />
                    </div>

                    <div className="space-y-1.5 text-[11px] text-slate-300">
                      <StatMiniBar label="Vel." value={veh.uiStats.speed} accentHex={color.hex} />
                      <StatMiniBar label="Acel." value={veh.uiStats.acceleration} accentHex={color.hex} />
                      <StatMiniBar label="Giro" value={veh.uiStats.handling} accentHex={color.hex} />
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-xs">
                      <span className="text-slate-400">{color.name}</span>
                      {!setup.connected ? (
                        <span className="font-semibold text-amber-300">Reconectando</span>
                      ) : setup.ready ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Listo</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">Eligiendo...</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Selector de circuito, vueltas e inicio */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-white/10 bg-[#121620] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Flag className="h-5 w-5 text-amber-400" />
                <h2 className="font-display text-lg font-bold text-slate-50">
                  Circuito y carrera
                </h2>
              </div>

              <div className="space-y-2.5">
                {KART_TRACKS.map((track) => {
                  const active = track.id === karts.config.trackId;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => onUpdateConfig({ trackId: track.id })}
                      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-[#181E2B]'
                          : 'border-white/10 bg-[#090B10] hover:border-white/25'
                      }`}
                    >
                      <div className="shrink-0 rounded-lg border border-white/10 bg-[#0C0F16] p-1">
                        <TrackMinimap trackId={track.id} width={88} height={60} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-slate-100">
                            {track.name}
                          </span>
                          <span className="text-[11px] font-semibold text-amber-400">
                            {track.difficultyLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-400 line-clamp-2">
                          {track.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Cantidad de vueltas</span>
                  <div className="flex items-center gap-1.5">
                    {([2, 3, 4, 5] as KartLapCount[]).map((lapsOption) => (
                      <button
                        key={lapsOption}
                        type="button"
                        onClick={() => onUpdateConfig({ laps: lapsOption })}
                        className={`min-h-[38px] min-w-[40px] rounded-lg border font-mono text-xs font-bold cursor-pointer ${
                          karts.config.laps === lapsOption
                            ? 'border-amber-400 bg-amber-400 text-[#090B10]'
                            : 'border-white/15 bg-[#090B10] text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {lapsOption}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4 space-y-2.5">
                {!karts.allPlayersReady && karts.connectedCount > 0 && (
                  <p className="text-xs text-amber-300">
                    Faltan {karts.connectedCount - karts.readyCount} por confirmar. Podés largar
                    igual usando su selección actual.
                  </p>
                )}

                <button
                  type="button"
                  disabled={karts.connectedCount === 0}
                  onClick={() => {
                    handleUnlockAudio();
                    onStartRace();
                  }}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-[#090B10] hover:bg-amber-300 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Play className="h-4 w-4" />
                  <span>Iniciar carrera</span>
                </button>
              </div>
            </div>
          </aside>
        </main>
      )}

      {/* ================= FASES EN PISTA (PHASER 3 + HUD EN VIVO) ================= */}
      {isTrackStage && (
        <main className="relative flex-1 overflow-hidden bg-[#090B10]" style={{ minHeight: 'calc(100vh - 64px)' }}>
          {/* Lienzo Phaser 3 */}
          <div ref={phaserHostRef} className="absolute inset-0 h-full w-full" />

          {/* Barra superior izquierda: Clasificación en vivo (1.º a 8.º) */}
          <div className="pointer-events-auto absolute left-4 top-4 z-20 w-64 rounded-2xl border border-white/12 bg-[#090B10]/85 p-3 backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs">
              <span className="font-display font-bold text-slate-100">Posiciones en vivo</span>
              <span className="font-mono text-amber-400 tabular-nums">
                {hudFrame ? formatRaceTime(hudFrame.raceElapsedMs) : '0:00.00'}
              </span>
            </div>

            <div className="mt-2 space-y-1">
              {sortedHudKarts.map((kart) => {
                const item = getKartItemById(kart.heldItem);
                const isFocused = cameraMode === kart.playerId;
                return (
                  <button
                    key={kart.playerId}
                    type="button"
                    onClick={() =>
                      setCameraMode((prev) => (prev === kart.playerId ? 'AUTO_PACK' : kart.playerId))
                    }
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                      isFocused ? 'bg-amber-400/20 ring-1 ring-amber-400' : 'hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-5 font-mono font-bold tabular-nums ${
                          kart.rank === 1 ? 'text-amber-400' : 'text-slate-300'
                        }`}
                      >
                        {kart.rank}.º
                      </span>
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-white/40"
                        style={{ backgroundColor: kart.kartColorHex }}
                      />
                      <span className="truncate font-semibold text-slate-100">
                        {kart.nickname}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] tabular-nums">
                      {item && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold text-[#090B10]"
                          style={{ backgroundColor: item.accentHex }}
                        >
                          {item.shortName}
                        </span>
                      )}
                      {kart.shieldMs > 0 && <Shield className="h-3.5 w-3.5 text-cyan-300" />}
                      {kart.boostMs > 0 && <Zap className="h-3.5 w-3.5 text-amber-400" />}
                      <span className="text-slate-400">
                        {kart.finished ? 'META' : `V${kart.lap}/${karts.config.laps}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selector de cámara */}
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-white/10 pt-2">
              <Camera className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={() => setCameraMode('AUTO_PACK')}
                className={`flex-1 rounded-md py-1 text-[11px] font-semibold cursor-pointer ${
                  cameraMode === 'AUTO_PACK'
                    ? 'bg-amber-400 text-[#090B10]'
                    : 'bg-[#121620] text-slate-300'
                }`}
              >
                Pelotón
              </button>
              <button
                type="button"
                onClick={() => setCameraMode('OVERVIEW')}
                className={`flex-1 rounded-md py-1 text-[11px] font-semibold cursor-pointer ${
                  cameraMode === 'OVERVIEW'
                    ? 'bg-amber-400 text-[#090B10]'
                    : 'bg-[#121620] text-slate-300'
                }`}
              >
                Circuito
              </button>
            </div>
          </div>

          {/* Avisos de carrera recientes */}
          {hudFrame && hudFrame.recentEvents.length > 0 && (
            <div className="pointer-events-none absolute right-4 top-4 z-20 flex w-72 flex-col gap-1.5">
              {hudFrame.recentEvents.slice(0, 3).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-white/10 bg-[#090B10]/85 px-3 py-2 text-xs text-slate-100 backdrop-blur-md"
                >
                  <span
                    className="mr-2 inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: ev.colorHex }}
                  />
                  <span>{ev.text}</span>
                </div>
              ))}
            </div>
          )}

          {/* Minimapa en tiempo real */}
          <div className="pointer-events-none absolute bottom-4 right-4 z-20 rounded-2xl border border-white/12 bg-[#090B10]/85 p-2.5 backdrop-blur-md">
            <TrackMinimap
              trackId={karts.config.trackId}
              karts={hudFrame?.karts ?? []}
              width={216}
              height={148}
            />
          </div>

          {/* Tiempo de gracia si alguien ya cruzó la meta */}
          {hudFrame?.finishGraceEndsAt && karts.phase === 'RACING' && (
            <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-amber-400/50 bg-[#090B10]/90 px-5 py-2.5 text-center backdrop-blur-md">
              <p className="flex items-center gap-2 font-mono text-sm font-bold text-amber-300 tabular-nums">
                <Clock className="h-4 w-4" />
                <span>
                  Cierre de llegada en{' '}
                  {Math.max(0, Math.ceil((hudFrame.finishGraceEndsAt - nowMs) / 1000))}s
                </span>
              </p>
            </div>
          )}

          {/* Presentación de circuito (TRACK_INTRO) */}
          {karts.phase === 'TRACK_INTRO' && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#090B10]/55 backdrop-blur-[2px]">
              <div className="max-w-lg rounded-2xl border border-amber-400/40 bg-[#0C0F16]/95 px-8 py-6 text-center">
                <p className="text-xs font-semibold text-amber-400">
                  Circuito seleccionado · {selectedTrack.difficultyLabel}
                </p>
                <h2 className="mt-1 font-display text-4xl font-bold text-slate-50">
                  {selectedTrack.name}
                </h2>
                <p className="mt-2 text-sm text-slate-300">{selectedTrack.subtitle}</p>
                <p className="mt-3 font-mono text-xs text-slate-400 tabular-nums">
                  {karts.config.laps} vueltas · {karts.connectedCount} corredores en parrilla
                </p>
              </div>
            </div>
          )}

          {/* Semáforo y cuenta regresiva (COUNTDOWN) */}
          {karts.phase === 'COUNTDOWN' && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
              <div className="rounded-3xl border border-white/15 bg-[#090B10]/90 px-10 py-6 text-center backdrop-blur-md">
                <div className="mb-3 flex items-center justify-center gap-3">
                  {[3, 2, 1].map((lamp) => {
                    const lit = countdownRemainingSec <= lamp && countdownRemainingSec > 0;
                    return (
                      <span
                        key={lamp}
                        className={`h-6 w-6 rounded-full border ${
                          countdownRemainingSec === 0
                            ? 'border-emerald-300 bg-emerald-400'
                            : lit
                              ? 'border-rose-300 bg-rose-500'
                              : 'border-white/15 bg-[#181E2B]'
                        }`}
                      />
                    );
                  })}
                </div>
                <p className="font-display text-6xl font-bold text-amber-400 tabular-nums">
                  {countdownRemainingSec > 0 ? countdownRemainingSec : '¡YA!'}
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Prepará los pulgares en tu celular
                </p>
              </div>
            </div>
          )}
        </main>
      )}

      {/* ================= FASE PODIUM: PODIO Y TABLA COMPLETA ================= */}
      {karts.phase === 'PODIUM' && (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center space-y-6 px-6 py-8">
          <div className="text-center">
            <p className="text-xs font-semibold text-amber-400">
              {selectedTrack.name} · {karts.config.laps} vueltas completadas
            </p>
            <h1 className="mt-1 font-display text-4xl font-bold text-slate-50 sm:text-5xl">
              Podio y clasificación final
            </h1>
          </div>

          {/* Podio 1.º - 2.º - 3.º */}
          {karts.standings.length > 0 && (
            <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
              {[1, 0, 2].map((idx) => {
                const row = karts.standings[idx];
                if (!row) {
                  return <div key={`empty-pod-${idx}`} className="hidden md:block" />;
                }
                const isFirst = row.rank === 1;
                const isSecond = row.rank === 2;
                const char = getKartCharacterById(row.characterId);
                const veh = getKartVehicleById(row.vehicleId);
                const accent = isFirst
                  ? 'text-amber-400'
                  : isSecond
                    ? 'text-slate-200'
                    : 'text-orange-300';
                const border = isFirst
                  ? 'border-amber-400 bg-[#181E2B] md:min-h-[275px]'
                  : isSecond
                    ? 'border-slate-300/35 bg-[#121620] md:min-h-[240px]'
                    : 'border-orange-400/35 bg-[#121620] md:min-h-[215px]';

                return (
                  <div
                    key={row.playerId}
                    className={`flex flex-col items-center justify-center rounded-2xl border p-5 text-center ${border}`}
                  >
                    <div className={`mb-2 inline-flex items-center gap-1.5 font-mono text-sm font-bold ${accent}`}>
                      {isFirst ? <Trophy className="h-5 w-5" /> : <Award className="h-5 w-5" />}
                      <span>{row.rank}.º Puesto</span>
                    </div>

                    <KartCompositeCanvas
                      vehicleId={row.vehicleId}
                      characterId={row.characterId}
                      colorId={row.kartColorId}
                      width={150}
                      height={92}
                      scale={1.65}
                      mood="win"
                      animate
                    />

                    <h2 className="mt-1 font-display text-xl font-bold text-slate-50">
                      {row.nickname}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {char.driverName} · {veh.name}
                    </p>
                    <p className={`mt-2 font-mono text-lg font-bold tabular-nums ${accent}`}>
                      {row.finished ? formatRaceTime(row.finishTimeMs) : `Vuelta ${row.lapReached}`}
                    </p>
                    {row.gapMs !== null && row.gapMs > 0 && (
                      <p className="font-mono text-xs text-slate-400 tabular-nums">
                        +{formatRaceTime(row.gapMs)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Tabla completa del 1.º al 8.º */}
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121620]">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <h2 className="font-display text-base font-bold text-slate-100">
                Resultados oficiales de carrera
              </h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {karts.standings.length} {karts.standings.length === 1 ? 'corredor' : 'corredores'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0E121B] text-xs font-semibold text-slate-400">
                    <th className="w-20 px-5 py-3">Puesto</th>
                    <th className="px-4 py-3">Piloto y kart</th>
                    <th className="hidden sm:table-cell px-4 py-3 text-right">Mejor vuelta</th>
                    <th className="hidden md:table-cell px-4 py-3 text-right">Mini-Turbos</th>
                    <th className="hidden md:table-cell px-4 py-3 text-right">Impactos</th>
                    <th className="px-5 py-3 text-right">Tiempo / Dif.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {karts.standings.map((row) => {
                    const char = getKartCharacterById(row.characterId);
                    const veh = getKartVehicleById(row.vehicleId);
                    const mood = row.rank <= 3 ? 'win' : row.rank >= 6 ? 'sad' : 'normal';
                    const rankClass =
                      row.rank === 1
                        ? 'text-amber-400'
                        : row.rank === 2
                          ? 'text-slate-200'
                          : row.rank === 3
                            ? 'text-orange-300'
                            : 'text-slate-400';

                    return (
                      <tr
                        key={row.playerId}
                        className={row.rank === 1 ? 'bg-amber-400/[0.06]' : undefined}
                      >
                        <td className={`px-5 py-3 font-mono font-bold tabular-nums ${rankClass}`}>
                          #{row.rank}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <AnimalPortraitCanvas characterId={row.characterId} size={40} mood={mood} />
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30"
                              style={{ backgroundColor: row.kartColorHex }}
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-100">{row.nickname}</p>
                              <p className="text-[11px] text-slate-400">
                                {char.driverName} · {veh.name}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="hidden sm:table-cell px-4 py-3 text-right font-mono text-slate-300 tabular-nums">
                          {formatRaceTime(row.bestLapMs)}
                        </td>
                        <td className="hidden md:table-cell px-4 py-3 text-right font-mono text-slate-300 tabular-nums">
                          {row.driftBoosts}
                        </td>
                        <td className="hidden md:table-cell px-4 py-3 text-right font-mono text-slate-300 tabular-nums">
                          {row.hitsLanded}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          <p className={`font-bold ${row.rank === 1 ? 'text-amber-400' : 'text-slate-100'}`}>
                            {row.finished ? formatRaceTime(row.finishTimeMs) : `En pista (V${row.lapReached})`}
                          </p>
                          {row.gapMs !== null && row.gapMs > 0 && (
                            <p className="text-[11px] text-slate-400">+{formatRaceTime(row.gapMs)}</p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onPlayAgain(true)}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-[#090B10] hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Repetir carrera</span>
            </button>
            <button
              type="button"
              onClick={() => onPlayAgain(false)}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-5 py-2.5 text-sm font-semibold text-slate-200 hover:border-white/30 cursor-pointer whitespace-nowrap"
            >
              <Sliders className="h-4 w-4" />
              <span>Cambiar circuito y karts</span>
            </button>
            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-5 py-2.5 text-sm font-semibold text-slate-300 hover:border-white/30 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              <span>Volver al lobby</span>
            </button>
          </div>
        </main>
      )}
    </div>
  );
}

function StatMiniBar({
  label,
  value,
  accentHex,
}: {
  label: string;
  value: number;
  accentHex: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-9 text-slate-400">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#090B10]">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${Math.min(100, Math.max(10, value))}%`, backgroundColor: accentHex }}
        />
      </div>
      <span className="w-6 text-right font-mono text-[10px] text-slate-400 tabular-nums">
        {value}
      </span>
    </div>
  );
}
