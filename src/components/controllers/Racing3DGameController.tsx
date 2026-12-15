import {
  CheckCircle2,
  Flag,
  Gauge,
  LogOut,
  Play,
  RotateCcw,
  Sliders,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getPlayerRacing3dStats } from '../../services/racing3dStats.ts';
import { getRacing3DTrackById, RACING3D_TRACKS } from '../../shared/racing3d/tracks.ts';
import type {
  Racing3DCarSnapshot,
  Racing3DColorId,
  Racing3DDecalId,
  Racing3DFrameState,
  Racing3DGraphicsQuality,
  Racing3DInputPayload,
  Racing3DLapCount,
  Racing3DPublicState,
  Racing3DRaceConfig,
  Racing3DRimColorId,
  Racing3DVehicleId,
} from '../../shared/racing3d/types.ts';
import {
  getRacing3DColorById,
  getRacing3DVehicleById,
  RACING3D_COLORS,
  RACING3D_DECALS,
  RACING3D_RIM_COLORS,
  RACING3D_VEHICLES,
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
    rimColorId?: Racing3DRimColorId;
    decalId?: Racing3DDecalId;
    ready?: boolean;
  }) => void;
  onUpdateConfig: (partial: Partial<Racing3DRaceConfig>) => void;
  onStartRace: () => void;
  onPlayAgain: (keepSettings: boolean) => void;
  onReturnToLobby: () => void;
  onSendInput: (payload: Racing3DInputPayload) => void;
}

function formatMobileTime(ms: number | null): string {
  if (ms === null || ms < 0) return '—';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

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

  const mySetup = racing3d.setups.find((s) => s.playerId === currentPlayer.id);
  const activeTrack = getRacing3DTrackById(racing3d.config.trackId);

  useEffect(() => {
    const setRef = frameListenerSet.current;
    let lastSync = 0;

    const handler = (frame: Racing3DFrameState) => {
      const mine = frame.cars.find((c) => c.playerId === currentPlayer.id) ?? null;
      const now = performance.now();
      if (now - lastSync >= 95) {
        lastSync = now;
        setMyCar(mine);
        setTotalRacers(frame.cars.length || 1);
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
                Historial local: {career.racesPlayed} carreras · {career.wins} victorias · Récord{' '}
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

  // FASE GARAGE (Personalización del auto + controles del anfitrión)
  const selectedVehicle = getRacing3DVehicleById(mySetup?.vehicleId ?? 'valkyrie-gt');
  const selectedColor = getRacing3DColorById(mySetup?.colorId ?? 'rojo-corsa');

  return (
    <div className="min-h-screen bg-[#080B12] text-white flex flex-col p-4 pb-10 max-w-xl mx-auto">
      <header className="flex items-center justify-between pb-3 border-b border-white/10">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-cyan-400 font-bold">
            Vértice Racing 3D · Garaje
          </p>
          <h1 className="font-display font-extrabold text-lg">
            {currentPlayer.nickname} · #{roomCode}
          </h1>
        </div>
        {!isConnected && <WifiOff className="w-5 h-5 text-rose-400" />}
      </header>

      {actionError && (
        <div className="mt-3 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
          {actionError}
        </div>
      )}

      {/* Botón Listo prominente */}
      <button
        type="button"
        onClick={() => onUpdateSetup({ ready: !(mySetup?.ready ?? false) })}
        className={`mt-3 w-full py-3.5 rounded-2xl font-display font-black text-base flex items-center justify-center gap-2 border-2 transition-transform active:scale-98 ${
          mySetup?.ready
            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
            : 'bg-cyan-500 text-slate-950 border-cyan-300'
        }`}
      >
        <CheckCircle2 className="w-5 h-5" />
        {mySetup?.ready ? 'LISTO EN LA GRILLA (Tocar para editar)' : 'MARCAR COMO LISTO'}
      </button>

      {/* Selector de Vehículo (8 autos reales estilizados) */}
      <section className="mt-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs uppercase tracking-wider font-bold text-slate-400">
            1. Elegí tu Automóvil
          </h2>
          <span className="text-xs font-semibold text-cyan-300">{selectedVehicle.classLabel}</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {RACING3D_VEHICLES.map((v) => {
            const active = v.id === selectedVehicle.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onUpdateSetup({ vehicleId: v.id, ready: false })}
                className={`text-left p-2.5 rounded-xl border transition-all ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15'
                    : 'border-white/10 bg-white/5 hover:bg-white/10'
                }`}
              >
                <p className="font-display font-bold text-sm truncate">{v.name}</p>
                <p className="text-[11px] text-slate-400 truncate">{v.classLabel}</p>
              </button>
            );
          })}
        </div>

        {/* Barras de rendimiento del auto elegido */}
        <div className="mt-2.5 p-3 rounded-xl bg-slate-900/90 border border-white/10 space-y-1.5">
          <p className="text-xs text-slate-300 mb-2">{selectedVehicle.tagline}</p>
          {[
            ['Vel. Máxima', selectedVehicle.uiStats.speed],
            ['Aceleración', selectedVehicle.uiStats.acceleration],
            ['Manejo', selectedVehicle.uiStats.handling],
            ['Derrape', selectedVehicle.uiStats.drift],
            ['Nitro', selectedVehicle.uiStats.nitro],
          ].map(([label, val]) => (
            <div key={String(label)} className="flex items-center gap-2 text-[11px]">
              <span className="w-20 text-slate-400">{label}</span>
              <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Number(val)}%`, backgroundColor: selectedColor.hex }}
                />
              </div>
              <span className="w-7 text-right font-mono text-slate-300">{val}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Pintura, Llantas y Calcomanía */}
      <section className="mt-4 space-y-3">
        <div>
          <h2 className="text-xs uppercase tracking-wider font-bold text-slate-400 mb-2">
            2. Pintura de Carrocería ({selectedColor.name})
          </h2>
          <div className="flex flex-wrap gap-2">
            {RACING3D_COLORS.map((c) => {
              const active = c.id === mySetup?.colorId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onUpdateSetup({ colorId: c.id })}
                  className={`w-9 h-9 rounded-full border-2 transition-transform ${
                    active ? 'border-white scale-110' : 'border-white/20'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.name}
                />
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="text-xs uppercase tracking-wider font-bold text-slate-400 mb-1.5">
            3. Llantas y Estilo
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {RACING3D_RIM_COLORS.map((r) => {
              const active = r.id === mySetup?.rimColorId;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onUpdateSetup({ rimColorId: r.id })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/20 text-white'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  {r.name}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {RACING3D_DECALS.map((d) => {
              const active = d.id === mySetup?.decalId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onUpdateSetup({ decalId: d.id })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                    active
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  {d.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Panel exclusivo de Anfitrión en celular */}
      {currentPlayer.isHost && (
        <section className="mt-5 p-3.5 rounded-2xl border border-cyan-500/30 bg-slate-900/80 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider font-bold text-cyan-300 flex items-center gap-1.5">
              <Sliders className="w-4 h-4" /> Control de Anfitrión
            </span>
            <span className="text-xs text-slate-400">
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
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/15'
                      : 'border-white/10 bg-white/5'
                  }`}
                >
                  <div>
                    <p className="font-display font-bold text-sm">{t.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {t.biomeLabel} · {t.totalLengthMeters} m
                    </p>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white/10">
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
                  className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                    racing3d.config.laps === laps
                      ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                      : 'border-white/15 bg-white/5 text-slate-300'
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
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold capitalize border ${
                    racing3d.config.graphicsQuality === q
                      ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                      : 'border-white/15 bg-white/5 text-slate-300'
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
              className="py-3 rounded-xl bg-emerald-500 text-slate-950 font-display font-black text-sm flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Play className="w-4 h-4 fill-current" /> Largar Carrera
            </button>
            <button
              type="button"
              onClick={onReturnToLobby}
              className="py-3 rounded-xl bg-slate-800 border border-white/15 text-white font-display font-bold text-sm flex items-center justify-center gap-1.5 active:scale-95"
            >
              <LogOut className="w-4 h-4" /> Volver al Lobby
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
