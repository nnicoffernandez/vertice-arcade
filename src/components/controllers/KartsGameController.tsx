import {
  CheckCircle2,
  Flag,
  LogOut,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Trophy,
  Vibrate,
  VolumeX,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { supportsHaptics, triggerHaptic } from '../../services/haptics.ts';
import type { ControlInputPayload } from '../../shared/controlSchemas.ts';
import { KART_CHARACTERS, getKartCharacterById } from '../../shared/karts/characters.ts';
import { KART_COLORS, getKartColorById } from '../../shared/karts/colors.ts';
import { getKartTrackById, KART_TRACKS } from '../../shared/karts/tracks.ts';
import type {
  KartCharacterId,
  KartColorId,
  KartEntitySnapshot,
  KartFrameState,
  KartLapCount,
  KartPublicState,
  KartRaceConfig,
  KartVehicleId,
} from '../../shared/karts/types.ts';
import { KART_VEHICLES, getKartVehicleById } from '../../shared/karts/vehicles.ts';
import type { Player } from '../../shared/types.ts';
import { AnimalPortraitCanvas, KartCompositeCanvas } from '../karts/KartVisualPreviews.tsx';
import { KartController } from './KartController.tsx';

interface KartsGameControllerProps {
  roomCode: string;
  currentPlayer: Player;
  karts: KartPublicState;
  latestFrameRef: { current: KartFrameState | null };
  frameListenerSet: { current: Set<(frame: KartFrameState) => void> };
  isConnected: boolean;
  actionError: string | null;
  onUpdateSetup: (payload: {
    characterId?: KartCharacterId;
    vehicleId?: KartVehicleId;
    kartColorId?: KartColorId;
    ready?: boolean;
  }) => void;
  onUpdateConfig: (partial: Partial<KartRaceConfig>) => void;
  onStartRace: () => void;
  onPlayAgain: (keepTrack: boolean) => void;
  onReturnToLobby: () => void;
  onSendInput: (payload: ControlInputPayload) => void;
}

function formatMobileTime(ms: number | null): string {
  if (ms === null || ms < 0) return '—';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function KartsGameController({
  roomCode,
  currentPlayer,
  karts,
  latestFrameRef,
  frameListenerSet,
  isConnected,
  actionError,
  onUpdateSetup,
  onUpdateConfig,
  onStartRace,
  onPlayAgain,
  onReturnToLobby,
  onSendInput,
}: KartsGameControllerProps) {
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [myKartSnap, setMyKartSnap] = useState<KartEntitySnapshot | null>(() => {
    const f = latestFrameRef.current;
    return f?.karts.find((k) => k.playerId === currentPlayer.id) ?? null;
  });
  const [totalRacers, setTotalRacers] = useState(karts.connectedCount || 1);
  const hasVibration = supportsHaptics();

  const prevSpinRef = useRef(0);
  const prevItemRef = useRef<string | null>(null);
  const prevLapRef = useRef(1);

  const mySetup = karts.setups.find((s) => s.playerId === currentPlayer.id);
  const colorOwnerByKartColor = new Map<KartColorId, string>();
  for (const s of karts.setups) {
    if (s.playerId !== currentPlayer.id) {
      colorOwnerByKartColor.set(s.kartColorId, s.nickname);
    }
  }

  useEffect(() => {
    let lastUiSync = 0;

    const onFrame = (frame: KartFrameState) => {
      const mine = frame.karts.find((k) => k.playerId === currentPlayer.id) ?? null;
      if (mine) {
        if (mine.spinMs > 0 && prevSpinRef.current <= 0) {
          triggerHaptic('bump', hapticsEnabled);
        }
        if (mine.heldItem && mine.heldItem !== prevItemRef.current) {
          triggerHaptic('item', hapticsEnabled);
        }
        if (mine.lap > prevLapRef.current) {
          triggerHaptic('confirm', hapticsEnabled);
        }
        prevSpinRef.current = mine.spinMs;
        prevItemRef.current = mine.heldItem;
        prevLapRef.current = mine.lap;
      }

      const now = performance.now();
      if (now - lastUiSync >= 95 || mine?.heldItem !== myKartSnap?.heldItem) {
        lastUiSync = now;
        setMyKartSnap(mine);
        setTotalRacers(Math.max(1, frame.karts.length));
      }
    };

    const setRef = frameListenerSet.current;
    setRef.add(onFrame);
    return () => {
      setRef.delete(onFrame);
    };
  }, [frameListenerSet, currentPlayer.id, hapticsEnabled, myKartSnap?.heldItem]);

  // ================= FASE SETUP EN CELULAR =================
  if (karts.phase === 'SETUP' && mySetup) {
    const selectedChar = getKartCharacterById(mySetup.characterId);
    const selectedVehicle = getKartVehicleById(mySetup.vehicleId);
    const selectedColor = getKartColorById(mySetup.kartColorId);
    const track = getKartTrackById(karts.config.trackId);

    return (
      <div className="min-h-screen bg-[#090B10] text-slate-50 touch-safe">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0C0F16]/95 backdrop-blur-md">
          <div className="mx-auto flex h-13 max-w-3xl items-center justify-between gap-3 px-4">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-sm font-bold text-amber-400 tabular-nums">
                {roomCode}
              </span>
              <span className="text-slate-600">·</span>
              <span className="truncate text-xs font-semibold text-slate-200">
                Garaje de Vértice Karts
              </span>
            </div>
            {currentPlayer.isHost && (
              <button
                type="button"
                onClick={onReturnToLobby}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-3 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Lobby</span>
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-3xl space-y-5 px-4 py-5 pb-24">
          {!isConnected && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2.5 text-xs text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>Reconectando con la sala...</span>
            </div>
          )}

          {actionError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {actionError}
            </div>
          )}

          {/* Vista previa grande en vivo */}
          <section className="rounded-2xl border border-white/10 bg-[#121620] p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-400">Tu equipo actual</p>
                <h1 className="font-display text-xl font-bold text-slate-50">
                  {selectedChar.driverName} · {selectedVehicle.name}
                </h1>
                <p className="text-xs font-medium" style={{ color: selectedColor.hex }}>
                  Color {selectedColor.name}
                </p>
              </div>
              <div className="rounded-xl bg-[#090B10] px-2 py-1">
                <KartCompositeCanvas
                  vehicleId={mySetup.vehicleId}
                  characterId={mySetup.characterId}
                  colorId={mySetup.kartColorId}
                  width={136}
                  height={84}
                  scale={1.55}
                  animate
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('confirm', hapticsEnabled);
                onUpdateSetup({ ready: !mySetup.ready });
              }}
              className={`mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border text-sm font-bold transition-transform active:scale-[0.98] cursor-pointer ${
                mySetup.ready
                  ? 'border-emerald-300 bg-emerald-400 text-[#090B10]'
                  : 'border-amber-400 bg-amber-400 text-[#090B10]'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{mySetup.ready ? '¡Confirmado! Tocar para editar' : 'Confirmar selección'}</span>
            </button>
          </section>

          {/* 1. Selección de Animal */}
          <section className="rounded-2xl border border-white/10 bg-[#121620] p-4">
            <p className="font-display text-sm font-bold text-slate-100">
              1. Elegí tu piloto animal
            </p>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {KART_CHARACTERS.map((ch) => {
                const active = mySetup.characterId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap', hapticsEnabled);
                      onUpdateSetup({ characterId: ch.id });
                    }}
                    className={`flex min-h-[78px] flex-col items-center justify-center rounded-xl border p-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-[#181E2B]'
                        : 'border-white/10 bg-[#090B10] hover:border-white/25'
                    }`}
                  >
                    <AnimalPortraitCanvas characterId={ch.id} size={42} mood={active ? 'win' : 'normal'} />
                    <span className="mt-1 text-[11px] font-semibold text-slate-200 truncate max-w-full">
                      {ch.driverName}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Selección de Modelo de Kart */}
          <section className="rounded-2xl border border-white/10 bg-[#121620] p-4">
            <p className="font-display text-sm font-bold text-slate-100">
              2. Elegí el modelo de vehículo
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {KART_VEHICLES.map((veh) => {
                const active = mySetup.vehicleId === veh.id;
                return (
                  <button
                    key={veh.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap', hapticsEnabled);
                      onUpdateSetup({ vehicleId: veh.id });
                    }}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-[#181E2B]'
                        : 'border-white/10 bg-[#090B10] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-slate-100">
                        {veh.name}
                      </span>
                      <span className="text-[11px] font-semibold text-amber-400">
                        {active ? 'Elegido' : 'Seleccionar'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{veh.idealFor}</p>
                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] text-slate-300 tabular-nums">
                      <span>Vel: {veh.uiStats.speed}</span>
                      <span>Acel: {veh.uiStats.acceleration}</span>
                      <span>Giro: {veh.uiStats.handling}</span>
                      <span>Peso: {veh.uiStats.weight}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Selección de Color Exclusivo */}
          <section className="rounded-2xl border border-white/10 bg-[#121620] p-4">
            <p className="font-display text-sm font-bold text-slate-100">
              3. Color exclusivo del chasis
            </p>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {KART_COLORS.map((color) => {
                const isMine = mySetup.kartColorId === color.id;
                const ownerName = colorOwnerByKartColor.get(color.id);
                const taken = Boolean(ownerName);
                return (
                  <button
                    key={color.id}
                    type="button"
                    disabled={taken}
                    onClick={() => {
                      triggerHaptic('tap', hapticsEnabled);
                      onUpdateSetup({ kartColorId: color.id });
                    }}
                    className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-[11px] font-semibold transition-transform active:scale-95 ${
                      isMine
                        ? 'border-white ring-2 ring-amber-400'
                        : taken
                          ? 'border-white/5 bg-[#090B10] opacity-40 cursor-not-allowed'
                          : 'border-white/10 bg-[#090B10] hover:border-white/30 cursor-pointer'
                    }`}
                    style={
                      isMine ? { backgroundColor: color.hex, color: color.textOnColor } : undefined
                    }
                  >
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold"
                      style={
                        isMine
                          ? { backgroundColor: 'rgba(9,11,16,0.22)', color: color.textOnColor }
                          : { backgroundColor: color.hex, color: color.textOnColor }
                      }
                    >
                      {ownerName ? ownerName.charAt(0).toUpperCase() : ''}
                    </span>
                    <span className={`mt-1 truncate max-w-full ${isMine ? '' : 'text-slate-300'}`}>
                      {color.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Controles del Anfitrión en el celular */}
          {currentPlayer.isHost && (
            <section className="rounded-2xl border border-white/10 bg-[#121620] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Flag className="h-4 w-4 text-amber-400" />
                <p className="font-display text-sm font-bold text-slate-100">
                  Control del anfitrión: Circuito y largada
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {KART_TRACKS.map((t) => {
                  const active = t.id === karts.config.trackId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateConfig({ trackId: t.id })}
                      className={`min-h-[48px] rounded-xl border px-2 py-2 text-xs font-semibold cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-[#181E2B] text-amber-300'
                          : 'border-white/10 bg-[#090B10] text-slate-300'
                      }`}
                    >
                      {t.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-300">Vueltas ({track.name})</span>
                <div className="flex gap-1.5">
                  {([2, 3, 4, 5] as KartLapCount[]).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => onUpdateConfig({ laps: l })}
                      className={`min-h-[38px] min-w-[38px] rounded-lg border font-mono text-xs font-bold cursor-pointer ${
                        karts.config.laps === l
                          ? 'border-amber-400 bg-amber-400 text-[#090B10]'
                          : 'border-white/15 bg-[#090B10] text-slate-300'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onStartRace}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-[#090B10] cursor-pointer"
              >
                <Play className="h-4 w-4" />
                <span>Iniciar carrera ({karts.readyCount}/{karts.connectedCount} listos)</span>
              </button>
            </section>
          )}
        </main>
      </div>
    );
  }

  // ================= FASE PODIO EN CELULAR =================
  if (karts.phase === 'PODIUM') {
    const mine = karts.standings.find((s) => s.playerId === currentPlayer.id);
    return (
      <div className="min-h-screen bg-[#090B10] text-slate-50 touch-safe">
        <header className="border-b border-white/10 bg-[#0C0F16] px-4 py-3">
          <div className="mx-auto flex max-w-3xl items-center justify-between">
            <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
              Sala {roomCode} · Resultado final
            </span>
            {currentPlayer.isHost && (
              <button
                type="button"
                onClick={onReturnToLobby}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-3 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Lobby</span>
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
          {mine && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-amber-400/35 bg-[#121620] p-5">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                  <Trophy className="h-4 w-4" />
                  <span>Puesto #{mine.rank}</span>
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-slate-50">
                  {mine.nickname}
                </h1>
                <p className="mt-1 font-mono text-sm text-slate-300 tabular-nums">
                  {mine.finished
                    ? `Tiempo: ${formatMobileTime(mine.finishTimeMs)}`
                    : `Alcanzó Vuelta ${mine.lapReached}`}
                </p>
              </div>
              <KartCompositeCanvas
                vehicleId={mine.vehicleId}
                characterId={mine.characterId}
                colorId={mine.kartColorId}
                width={126}
                height={78}
                scale={1.45}
                mood={mine.rank <= 3 ? 'win' : mine.rank >= 6 ? 'sad' : 'normal'}
                animate
              />
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121620]">
            <div className="border-b border-white/10 px-4 py-3 text-sm font-display font-bold text-slate-100">
              Podio y tabla final
            </div>
            <div className="divide-y divide-white/10">
              {karts.standings.map((row) => {
                const isSelf = row.playerId === currentPlayer.id;
                const veh = getKartVehicleById(row.vehicleId);
                return (
                  <div
                    key={row.playerId}
                    className={`flex items-center justify-between gap-3 px-4 py-2.5 text-xs ${
                      isSelf ? 'bg-amber-400/10' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-6 font-mono font-bold tabular-nums ${
                          row.rank === 1 ? 'text-amber-400' : 'text-slate-300'
                        }`}
                      >
                        #{row.rank}
                      </span>
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: row.kartColorHex }}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-100">
                          {row.nickname}
                          {isSelf ? ' (Vos)' : ''}
                        </p>
                        <p className="text-[11px] text-slate-400">{veh.name}</p>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-slate-200 tabular-nums shrink-0">
                      {row.finished ? formatMobileTime(row.finishTimeMs) : `V${row.lapReached}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {currentPlayer.isHost && (
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => onPlayAgain(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-[#090B10] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Repetir carrera</span>
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onPlayAgain(false)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-3 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <Sliders className="h-4 w-4" />
                  <span>Otro circuito</span>
                </button>
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-3 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Lobby</span>
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  // ================= FASES DE CARRERA: MANDO MULTI-TOUCH ETAPA 3 =================
  const speedKmh = myKartSnap ? Math.round(myKartSnap.speed * 0.28) : 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#090B10] text-slate-50 touch-none select-none">
      <header className="border-b border-white/10 bg-[#0C0F16]">
        <div className="mx-auto flex h-13 max-w-5xl items-center justify-between gap-3 px-3 sm:px-5">
          <div className="flex items-center gap-3 min-w-0 font-mono text-xs tabular-nums">
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/50"
              style={{ backgroundColor: mySetup ? getKartColorById(mySetup.kartColorId).hex : currentPlayer.colorHex }}
            />
            <span className="font-bold text-amber-400">
              {myKartSnap ? `${myKartSnap.rank}.º/${totalRacers}` : 'Listo'}
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-200">
              Vuelta {myKartSnap?.lap ?? 1}/{karts.config.laps}
            </span>
            <span className="hidden sm:inline text-slate-600">·</span>
            <span className="hidden sm:inline text-slate-300">{speedKmh} km/h</span>
            {myKartSnap && myKartSnap.shieldMs > 0 && (
              <Shield className="h-4 w-4 text-cyan-300 shrink-0" />
            )}
            {myKartSnap && myKartSnap.boostMs > 0 && (
              <Zap className="h-4 w-4 text-amber-400 shrink-0" />
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isConnected && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2 py-1 text-[11px] text-amber-200">
                <WifiOff className="h-3.5 w-3.5" />
              </span>
            )}

            {hasVibration && (
              <button
                type="button"
                onClick={() => setHapticsEnabled((prev) => !prev)}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-medium cursor-pointer ${
                  hapticsEnabled
                    ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                    : 'border-white/15 bg-[#121620] text-slate-400'
                }`}
              >
                {hapticsEnabled ? <Vibrate className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            )}

            {currentPlayer.isHost && (
              <button
                type="button"
                onClick={onReturnToLobby}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/15 bg-[#121620] px-2.5 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {(karts.phase === 'TRACK_INTRO' || karts.phase === 'COUNTDOWN') && (
        <div className="border-b border-amber-400/25 bg-amber-400/10 px-4 py-1.5 text-center text-xs font-semibold text-amber-200">
          {karts.phase === 'TRACK_INTRO'
            ? `Presentando ${getKartTrackById(karts.config.trackId).name}...`
            : '¡Cuenta regresiva en pantalla! Prepará los pulgares.'}
        </div>
      )}

      <KartController
        accentHex={mySetup ? getKartColorById(mySetup.kartColorId).hex : currentPlayer.colorHex}
        hapticsEnabled={hapticsEnabled}
        heldItem={myKartSnap?.heldItem ?? null}
        driftChargeTier={myKartSnap?.driftChargeTier ?? 0}
        onSendInput={onSendInput}
      />
    </div>
  );
}
