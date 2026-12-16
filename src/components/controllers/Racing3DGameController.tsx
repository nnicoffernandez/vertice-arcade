import {
  CheckCircle2,
  Disc,
  Flag,
  Gauge,
  Layers,
  LogOut,
  Palette,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Trophy,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GaragePreview3D } from '../../game/racing3d/GaragePreview3D.tsx';
import { getPlayerRacing3dStats } from '../../services/racing3dStats.ts';
import { getRacing3DTrackById, RACING3D_TRACKS } from '../../shared/racing3d/tracks.ts';
import type {
  Racing3DCaliperColorId,
  Racing3DCarSnapshot,
  Racing3DColorId,
  Racing3DDecalId,
  Racing3DFrameState,
  Racing3DGraphicsQuality,
  Racing3DInputPayload,
  Racing3DLapCount,
  Racing3DPaintFinishId,
  Racing3DPublicState,
  Racing3DRaceConfig,
  Racing3DRimColorId,
  Racing3DRimStyleId,
  Racing3DSpoilerId,
  Racing3DVehicleId,
  Racing3DWindowTintId,
} from '../../shared/racing3d/types.ts';
import {
  getRacing3DCaliperById,
  getRacing3DColorById,
  getRacing3DDecalById,
  getRacing3DFinishById,
  getRacing3DRimById,
  getRacing3DRimStyleById,
  getRacing3DSpoilerById,
  getRacing3DVehicleById,
  getRacing3DWindowTintById,
  RACING3D_CALIPERS,
  RACING3D_COLORS,
  RACING3D_DECALS,
  RACING3D_FINISHES,
  RACING3D_RIM_COLORS,
  RACING3D_RIM_STYLES,
  RACING3D_SPOILERS,
  RACING3D_VEHICLES,
  RACING3D_WINDOW_TINTS,
} from '../../shared/racing3d/vehicles.ts';
import type { Player } from '../../shared/types.ts';
import { Racing3DController } from './Racing3DController.tsx';

interface Racing3DGameControllerProps {
  roomCode: string;
  currentPlayer: Player;
  racing3d: Racing3DPublicState;
  latestFrameRef: { current: Racing3DFrameState | null };
  frameListenerSet: { current: Set<(frame: Racing3DFrameState) => void> };
  isConnected: boolean;
  actionError: string | null;
  onUpdateSetup: (payload: {
    vehicleId?: Racing3DVehicleId;
    colorId?: Racing3DColorId;
    finishId?: Racing3DPaintFinishId;
    rimStyleId?: Racing3DRimStyleId;
    rimColorId?: Racing3DRimColorId;
    caliperColorId?: Racing3DCaliperColorId;
    spoilerId?: Racing3DSpoilerId;
    decalId?: Racing3DDecalId;
    windowTintId?: Racing3DWindowTintId;
    ready?: boolean;
  }) => void;
  onUpdateConfig: (partial: Partial<Racing3DRaceConfig>) => void;
  onStartRace: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
  onSendInput: (payload: Racing3DInputPayload) => void;
}

type CustomTab = 'modelo' | 'pintura' | 'llantas' | 'accesorios' | 'vinilos';

function formatMobileTime(ms: number | null): string {
  if (ms === null || ms < 0) return '—';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

const STORAGE_KEY_PREFIX = 'vertice_racing3d_customization_v2_';

export function Racing3DGameController({
  roomCode,
  currentPlayer,
  racing3d,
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
}: Racing3DGameControllerProps) {
  const [myCar, setMyCar] = useState<Racing3DCarSnapshot | null>(() => {
    return latestFrameRef.current?.cars.find((c) => c.playerId === currentPlayer.id) ?? null;
  });
  const [totalRacers, setTotalRacers] = useState(racing3d.connectedCount || 1);
  const [nowMs, setNowMs] = useState(Date.now());
  const [activeTab, setActiveTab] = useState<CustomTab>('modelo');
  const initialSyncDoneRef = useRef(false);

  const mySetup = racing3d.setups.find((s) => s.playerId === currentPlayer.id);
  const activeTrack = getRacing3DTrackById(racing3d.config.trackId);

  // Cargar personalización guardada del jugador desde localStorage al conectar
  useEffect(() => {
    if (initialSyncDoneRef.current) return;
    try {
      const savedRaw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${currentPlayer.nickname}`);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        onUpdateSetup({
          vehicleId: parsed.vehicleId,
          colorId: parsed.colorId,
          finishId: parsed.finishId,
          rimStyleId: parsed.rimStyleId,
          rimColorId: parsed.rimColorId,
          caliperColorId: parsed.caliperColorId,
          spoilerId: parsed.spoilerId,
          decalId: parsed.decalId,
          windowTintId: parsed.windowTintId,
          ready: false,
        });
        initialSyncDoneRef.current = true;
      }
    } catch {
      // Ignorar error de parsing
    }
  }, [currentPlayer.nickname]);

  // Persistir cambios locales en localStorage
  const handleCustomChange = (updates: Parameters<typeof onUpdateSetup>[0]) => {
    onUpdateSetup(updates);
    try {
      const merged = {
        vehicleId: updates.vehicleId ?? mySetup?.vehicleId ?? 'valkyrie-gt',
        colorId: updates.colorId ?? mySetup?.colorId ?? 'rojo-corsa',
        finishId: updates.finishId ?? mySetup?.finishId ?? 'brillante',
        rimStyleId: updates.rimStyleId ?? mySetup?.rimStyleId ?? 'cinco-radios',
        rimColorId: updates.rimColorId ?? mySetup?.rimColorId ?? 'cromo',
        caliperColorId: updates.caliperColorId ?? mySetup?.caliperColorId ?? 'rojo',
        spoilerId: updates.spoilerId ?? mySetup?.spoilerId ?? 'serie',
        decalId: updates.decalId ?? mySetup?.decalId ?? 'ninguna',
        windowTintId: updates.windowTintId ?? mySetup?.windowTintId ?? 'oscuro',
      };
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${currentPlayer.nickname}`, JSON.stringify(merged));
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const setRef = frameListenerSet.current;
    let lastSync = 0;
    let lastKey = '';

    const handler = (frame: Racing3DFrameState) => {
      const now = performance.now();
      if (now - lastSync < 110) return;
      lastSync = now;

      const mine = frame.cars.find((c) => c.playerId === currentPlayer.id) ?? null;
      const racers = frame.cars.length || 1;
      const key = mine
        ? `${mine.rank}|${mine.lap}|${mine.speedKmh}|${Math.round(mine.turboEnergy)}|${mine.driftTier}|${mine.wrongWay ? 1 : 0}|${mine.offRoad ? 1 : 0}|${mine.finished ? 1 : 0}|${racers}`
        : `none|${racers}`;
      if (key !== lastKey) {
        lastKey = key;
        setMyCar(mine);
        setTotalRacers(racers);
      }
    };

    setRef.add(handler);
    return () => {
      setRef.delete(handler);
    };
  }, [currentPlayer.id, frameListenerSet]);

  useEffect(() => {
    if (racing3d.phase !== 'COUNTDOWN' && racing3d.phase !== 'TRACK_INTRO') return;
    const t = setInterval(() => setNowMs(Date.now()), 120);
    return () => clearInterval(t);
  }, [racing3d.phase]);

  // VISTA DURANTE CARRERA: Control táctil con volante/botones, nitro y derrape
  if (
    racing3d.phase === 'TRACK_INTRO' ||
    racing3d.phase === 'COUNTDOWN' ||
    racing3d.phase === 'RACING'
  ) {
    let countdownLabel: string | null = null;
    if (racing3d.phase === 'TRACK_INTRO') {
      countdownLabel = `Presentando: ${activeTrack.name}`;
    } else if (racing3d.phase === 'COUNTDOWN' && racing3d.phaseEndsAt) {
      const rem = Math.max(0, racing3d.phaseEndsAt - nowMs);
      const sec = Math.ceil(rem / 1000);
      countdownLabel = sec >= 1 ? `¡Preparate! ${sec}...` : '¡YA!';
    }

    return (
      <Racing3DController
        roomCode={roomCode}
        currentPlayer={currentPlayer}
        myCar={myCar}
        totalRacers={totalRacers}
        totalLaps={racing3d.config.laps}
        countdownLabel={countdownLabel}
        isConnected={isConnected}
        onSendInput={onSendInput}
      />
    );
  }

  // VISTA DE PODIO Y CLASIFICACIÓN
  if (racing3d.phase === 'PODIUM') {
    const myStanding = racing3d.standings.find((s) => s.playerId === currentPlayer.id);
    const career = getPlayerRacing3dStats(currentPlayer.nickname);

    return (
      <div className="min-h-screen bg-[#080B12] text-white flex flex-col p-4 pb-8 max-w-xl mx-auto">
        <header className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-cyan-400 font-bold">
              Vértice Racing 3D · Podio Final
            </p>
            <h1 className="font-display font-extrabold text-xl">{activeTrack.name}</h1>
          </div>
          <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-white/10">#{roomCode}</span>
        </header>

        {myStanding && (
          <section className="mt-4 rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-slate-900 to-slate-950 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center font-display font-black text-2xl text-cyan-300">
                  {myStanding.rank}.º
                </div>
                <div>
                  <p className="font-display font-bold text-lg">{myStanding.nickname}</p>
                  <p className="text-xs text-slate-400">
                    {getRacing3DVehicleById(myStanding.vehicleId).name}
                  </p>
                </div>
              </div>
              <Trophy
                className={`w-7 h-7 ${
                  myStanding.rank === 1
                    ? 'text-amber-400'
                    : myStanding.rank <= 3
                      ? 'text-slate-300'
                      : 'text-slate-600'
                }`}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 mt-4 text-center">
              <div className="rounded-xl bg-white/5 p-2">
                <p className="text-[10px] uppercase text-slate-400">Tiempo</p>
                <p className="font-mono font-bold text-xs mt-0.5">
                  {formatMobileTime(myStanding.finishTimeMs)}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <p className="text-[10px] uppercase text-slate-400">Mejor Vuelta</p>
                <p className="font-mono font-bold text-xs mt-0.5 text-cyan-300">
                  {formatMobileTime(myStanding.bestLapMs)}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <p className="text-[10px] uppercase text-slate-400">Vel. Máx</p>
                <p className="font-mono font-bold text-xs mt-0.5 text-amber-300">
                  {myStanding.topSpeedKmh} km/h
                </p>
              </div>
            </div>

            {career && (
              <p className="text-xs text-slate-400 mt-3 text-center">
                Historial: {career.racesPlayed} carreras · {career.wins} victorias · Récord{' '}
                {career.bestSpeedKmh} km/h
              </p>
            )}
          </section>
        )}

        <section className="mt-4 space-y-2 flex-1">
          <p className="text-xs uppercase tracking-wider font-bold text-slate-400">
            Clasificación Completa
          </p>
          {racing3d.standings.map((row) => (
            <div
              key={row.playerId}
              className={`flex items-center justify-between px-3 py-2.5 rounded-xl border ${
                row.playerId === currentPlayer.id
                  ? 'border-cyan-400/50 bg-cyan-500/10'
                  : 'border-white/10 bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-display font-black text-sm w-6 text-slate-300">
                  {row.rank}.º
                </span>
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: row.colorHex }}
                />
                <span className="font-semibold text-sm truncate">{row.nickname}</span>
              </div>
              <span className="font-mono text-xs text-slate-300">
                {row.finished ? formatMobileTime(row.finishTimeMs) : `V${row.lapReached}`}
              </span>
            </div>
          ))}
        </section>

        {currentPlayer.isHost ? (
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onPlayAgain(true)}
              className="py-3 rounded-xl bg-cyan-500 text-slate-950 font-display font-extrabold text-sm flex items-center justify-center gap-2 active:scale-95"
            >
              <RotateCcw className="w-4 h-4" /> Volver al Garaje
            </button>
            <button
              type="button"
              onClick={onReturnToLobby}
              className="py-3 rounded-xl bg-slate-800 border border-white/15 text-white font-display font-bold text-sm flex items-center justify-center gap-2 active:scale-95"
            >
              <LogOut className="w-4 h-4" /> Lobby Principal
            </button>
          </div>
        ) : (
          <p className="mt-5 text-center text-xs text-slate-400">
            Esperando a que el anfitrión inicie la próxima carrera...
          </p>
        )}
      </div>
    );
  }

  // FASE GARAGE: ESTUDIO DE PERSONALIZACIÓN COMPLETO
  const selectedVehicle = getRacing3DVehicleById(mySetup?.vehicleId ?? 'valkyrie-gt');
  const selectedColor = getRacing3DColorById(mySetup?.colorId ?? 'rojo-corsa');
  const selectedFinish = getRacing3DFinishById(mySetup?.finishId ?? 'brillante');
  const selectedRimStyle = getRacing3DRimStyleById(mySetup?.rimStyleId ?? 'cinco-radios');
  const selectedRimColor = getRacing3DRimById(mySetup?.rimColorId ?? 'cromo');
  const selectedCaliper = getRacing3DCaliperById(mySetup?.caliperColorId ?? 'rojo');
  const selectedSpoiler = getRacing3DSpoilerById(mySetup?.spoilerId ?? 'serie');
  const selectedDecal = getRacing3DDecalById(mySetup?.decalId ?? 'ninguna');
  const selectedTint = getRacing3DWindowTintById(mySetup?.windowTintId ?? 'oscuro');

  return (
    <div className="min-h-screen bg-[#080B12] text-white flex flex-col p-3 pb-12 max-w-xl mx-auto">
      {/* Encabezado */}
      <header className="flex items-center justify-between pb-2.5 border-b border-white/10">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-cyan-400 font-bold flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Taller de Personalización
          </p>
          <h1 className="font-display font-extrabold text-base">
            {currentPlayer.nickname} · #{roomCode}
          </h1>
        </div>
        {!isConnected && <WifiOff className="w-5 h-5 text-rose-400" />}
      </header>

      {actionError && (
        <div className="mt-2.5 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
          {actionError}
        </div>
      )}

      {/* VISOR 3D INDIVIDUAL DEL AUTOMÓVIL (Giro en tiempo real) */}
      <div className="relative mt-2.5 h-[195px] rounded-2xl border border-white/12 bg-gradient-to-b from-[#0E172A] to-[#060912] overflow-hidden shadow-xl">
        <GaragePreview3D
          vehicleId={mySetup?.vehicleId ?? 'valkyrie-gt'}
          colorId={mySetup?.colorId ?? 'rojo-corsa'}
          finishId={mySetup?.finishId ?? 'brillante'}
          rimStyleId={mySetup?.rimStyleId ?? 'cinco-radios'}
          rimColorId={mySetup?.rimColorId ?? 'cromo'}
          caliperColorId={mySetup?.caliperColorId ?? 'rojo'}
          spoilerId={mySetup?.spoilerId ?? 'serie'}
          decalId={mySetup?.decalId ?? 'ninguna'}
          windowTintId={mySetup?.windowTintId ?? 'oscuro'}
          raceNumber={1}
          accentHex={selectedColor.hex}
          autoRotate={true}
        />

        <div className="absolute top-2.5 left-3 pointer-events-none">
          <p className="text-[10px] uppercase font-bold text-cyan-300">
            {selectedVehicle.classLabel}
          </p>
          <p className="font-display font-black text-base leading-tight text-white">
            {selectedVehicle.name}
          </p>
        </div>

        <div className="absolute bottom-2 left-3 pointer-events-none text-[10px] text-slate-300 bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded-lg border border-white/10">
          {selectedColor.name} · {selectedFinish.name}
        </div>
      </div>

      {/* Botón de Confirmación / Listo */}
      <button
        type="button"
        onClick={() => onUpdateSetup({ ready: !(mySetup?.ready ?? false) })}
        className={`mt-2.5 w-full py-3 rounded-2xl font-display font-black text-sm flex items-center justify-center gap-2 border-2 transition-all active:scale-98 shadow-lg ${
          mySetup?.ready
            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-emerald-500/20'
            : 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-cyan-500/30'
        }`}
      >
        <CheckCircle2 className="w-5 h-5" />
        {mySetup?.ready ? '¡LISTO EN LA GRILLA! (Tocar para editar)' : 'CONFIRMAR Y MARCAR COMO LISTO'}
      </button>

      {/* PESTAÑAS DE PERSONALIZACIÓN */}
      <div className="grid grid-cols-5 gap-1 mt-3 p-1 rounded-xl bg-slate-900 border border-white/10">
        {[
          { id: 'modelo', label: 'Carrocería', icon: Shield },
          { id: 'pintura', label: 'Pintura', icon: Palette },
          { id: 'llantas', label: 'Llantas', icon: Disc },
          { id: 'accesorios', label: 'Alerón', icon: Wrench },
          { id: 'vinilos', label: 'Detalles', icon: Layers },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as CustomTab)}
              className={`flex flex-col items-center py-1.5 px-1 rounded-lg text-[10px] font-bold transition-all ${
                active
                  ? 'bg-cyan-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* CONTENIDO DE LA PESTAÑA SELECCIONADA */}
      <div className="mt-3 flex-1">
        {/* PESTAÑA 1: MODELO / CARROCERÍA */}
        {activeTab === 'modelo' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {RACING3D_VEHICLES.map((v) => {
                const active = v.id === selectedVehicle.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleCustomChange({ vehicleId: v.id, ready: false })}
                    className={`text-left p-2.5 rounded-xl border transition-all ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 ring-1 ring-cyan-400/50'
                        : 'border-white/10 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <p className="font-display font-bold text-xs truncate">{v.name}</p>
                    <p className="text-[10px] text-slate-400 truncate">{v.classLabel}</p>
                  </button>
                );
              })}
            </div>

            {/* Ficha técnica y estadísticas */}
            <div className="p-3 rounded-xl bg-slate-900/90 border border-white/10 space-y-1.5">
              <p className="text-[11px] text-slate-300 mb-2 leading-relaxed">
                {selectedVehicle.tagline}
              </p>
              {[
                ['Vel. Máxima', selectedVehicle.uiStats.speed],
                ['Aceleración', selectedVehicle.uiStats.acceleration],
                ['Manejo', selectedVehicle.uiStats.handling],
                ['Derrape', selectedVehicle.uiStats.drift],
                ['Nitro', selectedVehicle.uiStats.nitro],
              ].map(([label, val]) => (
                <div key={String(label)} className="flex items-center gap-2 text-[11px]">
                  <span className="w-20 text-slate-400 text-[10px]">{label}</span>
                  <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${Number(val)}%`, backgroundColor: selectedColor.hex }}
                    />
                  </div>
                  <span className="w-6 text-right font-mono text-[10px] text-slate-300">{val}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PESTAÑA 2: PINTURA & ACABADO */}
        {activeTab === 'pintura' && (
          <div className="space-y-4">
            {/* Color de carrocería (18 colores) */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs uppercase tracking-wider font-bold text-slate-400">
                  Color de Carrocería
                </span>
                <span className="text-xs font-semibold text-cyan-300">{selectedColor.name}</span>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {RACING3D_COLORS.map((c) => {
                  const active = c.id === mySetup?.colorId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleCustomChange({ colorId: c.id })}
                      className={`h-9 rounded-xl border-2 transition-transform flex items-center justify-center ${
                        active ? 'border-white scale-110 shadow-lg' : 'border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.name}
                    >
                      {active && <span className="w-2 h-2 rounded-full bg-white shadow-sm" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Acabado PBR (7 tipos) */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs uppercase tracking-wider font-bold text-slate-400">
                  Tipo de Acabado (Física PBR)
                </span>
                <span className="text-xs font-semibold text-cyan-300">{selectedFinish.name}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {RACING3D_FINISHES.map((f) => {
                  const active = f.id === (mySetup?.finishId ?? 'brillante');
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleCustomChange({ finishId: f.id })}
                      className={`p-2 rounded-xl text-left border transition-all ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <p className="font-bold text-xs">{f.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">{f.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA 3: LLANTAS & FRENOS */}
        {activeTab === 'llantas' && (
          <div className="space-y-4">
            {/* Modelo de Llantas (6 estilos) */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs uppercase tracking-wider font-bold text-slate-400">
                  Diseño de Llanta
                </span>
                <span className="text-xs font-semibold text-cyan-300">{selectedRimStyle.name}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {RACING3D_RIM_STYLES.map((rs) => {
                  const active = rs.id === (mySetup?.rimStyleId ?? 'cinco-radios');
                  return (
                    <button
                      key={rs.id}
                      type="button"
                      onClick={() => handleCustomChange({ rimStyleId: rs.id })}
                      className={`p-2 rounded-xl text-left border transition-all ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <p className="font-bold text-xs">{rs.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">{rs.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Acabado metálico de llanta */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs uppercase tracking-wider font-bold text-slate-400">
                  Material de Llanta
                </span>
                <span className="text-xs font-semibold text-cyan-300">{selectedRimColor.name}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {RACING3D_RIM_COLORS.map((r) => {
                  const active = r.id === (mySetup?.rimColorId ?? 'cromo');
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleCustomChange({ rimColorId: r.id })}
                      className={`flex items-center gap-2 p-2 rounded-xl text-left border transition-all ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                        style={{ backgroundColor: r.hex }}
                      />
                      <span className="text-xs font-medium truncate">{r.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cálipers de Freno */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs uppercase tracking-wider font-bold text-slate-400">
                  Cálipers de Freno
                </span>
                <span className="text-xs font-semibold text-cyan-300">{selectedCaliper.name}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {RACING3D_CALIPERS.map((cal) => {
                  const active = cal.id === (mySetup?.caliperColorId ?? 'rojo');
                  return (
                    <button
                      key={cal.id}
                      type="button"
                      onClick={() => handleCustomChange({ caliperColorId: cal.id })}
                      className={`flex items-center gap-2 p-2 rounded-xl border transition-all ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                        style={{ backgroundColor: cal.hex }}
                      />
                      <span className="text-[11px] font-semibold truncate">{cal.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA 4: ACCESORIOS EXTERIORES & ALERONES */}
        {activeTab === 'accesorios' && (
          <div className="space-y-4">
            {/* Alerón / Spoiler */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs uppercase tracking-wider font-bold text-slate-400">
                  Alerón Posterior
                </span>
                <span className="text-xs font-semibold text-cyan-300">{selectedSpoiler.name}</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {RACING3D_SPOILERS.map((sp) => {
                  const active = sp.id === (mySetup?.spoilerId ?? 'serie');
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => handleCustomChange({ spoilerId: sp.id })}
                      className={`p-2.5 rounded-xl text-left border transition-all ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 text-white ring-1 ring-cyan-400/50'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <p className="font-bold text-xs">{sp.name}</p>
                      <p className="text-[10px] text-slate-400">{sp.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tintado de Cristales */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs uppercase tracking-wider font-bold text-slate-400">
                  Tintado de Cristales
                </span>
                <span className="text-xs font-semibold text-cyan-300">{selectedTint.name}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {RACING3D_WINDOW_TINTS.map((wt) => {
                  const active = wt.id === (mySetup?.windowTintId ?? 'oscuro');
                  return (
                    <button
                      key={wt.id}
                      type="button"
                      onClick={() => handleCustomChange({ windowTintId: wt.id })}
                      className={`flex items-center gap-2 p-2 rounded-xl text-left border transition-all ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                        style={{ backgroundColor: wt.hex }}
                      />
                      <span className="text-[11px] font-semibold truncate">{wt.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA 5: VINILOS Y CALCOMANÍAS */}
        {activeTab === 'vinilos' && (
          <div className="space-y-3">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs uppercase tracking-wider font-bold text-slate-400">
                Gráficos y Adhesivos Oficiales
              </span>
              <span className="text-xs font-semibold text-cyan-300">{selectedDecal.name}</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {RACING3D_DECALS.map((d) => {
                const active = d.id === (mySetup?.decalId ?? 'ninguna');
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleCustomChange({ decalId: d.id })}
                    className={`p-2.5 rounded-xl text-left border transition-all ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-white ring-1 ring-cyan-400/50'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <p className="font-bold text-xs">{d.name}</p>
                    <p className="text-[10px] text-slate-400">{d.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* PANEL DE CONTROL EXCLUSIVO DEL ANFITRIÓN */}
      {currentPlayer.isHost && (
        <section className="mt-6 p-3.5 rounded-2xl border border-cyan-500/30 bg-slate-900/90 space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider font-bold text-cyan-300 flex items-center gap-1.5">
              <Sliders className="w-4 h-4" /> Control de Anfitrión
            </span>
            <span className="text-xs font-bold text-slate-300">
              {racing3d.readyCount}/{racing3d.connectedCount} listos
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {RACING3D_TRACKS.map((t) => {
              const active = t.id === racing3d.config.trackId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdateConfig({ trackId: t.id })}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-all ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/15'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <div>
                    <p className="font-display font-bold text-xs">{t.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {t.biomeLabel} · {t.totalLengthMeters} m
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10">
                    {t.difficultyLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-300 flex items-center gap-1">
              <Flag className="w-3.5 h-3.5" /> Vueltas:
            </span>
            <div className="flex gap-1.5">
              {([2, 3, 4, 5] as Racing3DLapCount[]).map((laps) => (
                <button
                  key={laps}
                  type="button"
                  onClick={() => onUpdateConfig({ laps })}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                    racing3d.config.laps === laps
                      ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {laps}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-300 flex items-center gap-1">
              <Gauge className="w-3.5 h-3.5" /> Gráficos TV:
            </span>
            <div className="flex gap-1.5">
              {(['bajo', 'medio', 'alto'] as Racing3DGraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateConfig({ graphicsQuality: q })}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold capitalize border transition-all ${
                    racing3d.config.graphicsQuality === q
                      ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onStartRace}
              className="py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 shadow-lg shadow-emerald-500/20"
            >
              <Play className="w-4 h-4 fill-current" /> Largar Carrera
            </button>
            <button
              type="button"
              onClick={onReturnToLobby}
              className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95"
            >
              <LogOut className="w-4 h-4" /> Volver al Lobby
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
