import { RotateCcw, WifiOff, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { triggerHaptic } from '../../services/haptics.ts';
import type { Racing3DCarSnapshot, Racing3DInputPayload } from '../../shared/racing3d/types.ts';
import type { Player } from '../../shared/types.ts';

interface Racing3DControllerProps {
  roomCode: string;
  currentPlayer: Player;
  myCar: Racing3DCarSnapshot | null;
  totalRacers: number;
  totalLaps: number;
  countdownLabel: string | null;
  isConnected: boolean;
  onSendInput: (payload: Racing3DInputPayload) => void;
}

export function Racing3DController({
  roomCode,
  currentPlayer,
  myCar,
  totalRacers,
  totalLaps,
  countdownLabel,
  isConnected,
  onSendInput,
}: Racing3DControllerProps) {
  const [steerVal, setSteerVal] = useState(0);
  const [throttleOn, setThrottleOn] = useState(false);
  const [brakeOn, setBrakeOn] = useState(false);
  const [driftOn, setDriftOn] = useState(false);
  const [turboOn, setTurboOn] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);

  const steerZoneRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);
  const buttonPointersRef = useRef<Map<number, 'throttle' | 'brake' | 'drift' | 'turbo'>>(
    new Map(),
  );
  const keyStateRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
    drift: false,
    turbo: false,
  });

  const seqRef = useRef(1);
  const recoverPulseRef = useRef(false);
  const lastEmitAtRef = useRef(0);
  const lastEmittedSteerRef = useRef(0);
  const stateRef = useRef({
    steer: 0,
    throttle: false,
    brake: false,
    drift: false,
    turbo: false,
  });

  const emitInput = useCallback(
    (forceRecover = false) => {
      seqRef.current += 1;
      const cur = stateRef.current;
      lastEmitAtRef.current = performance.now();
      lastEmittedSteerRef.current = cur.steer;
      onSendInput({
        steer: Number(cur.steer.toFixed(3)),
        throttle: cur.throttle,
        brake: cur.brake,
        drift: cur.drift,
        turbo: cur.turbo,
        recover: forceRecover || recoverPulseRef.current,
        seq: seqRef.current,
      });
      recoverPulseRef.current = false;
    },
    [onSendInput],
  );

  // Detectar orientación vertical en móviles para sugerir giro horizontal cómodo
  useEffect(() => {
    const checkOrientation = () => {
      if (typeof window === 'undefined') return;
      const small = Math.min(window.innerWidth, window.innerHeight) < 620;
      setIsPortraitMobile(small && window.innerHeight > window.innerWidth);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  // Latido de entrada continuo mientras se mantiene acelerador/dirección/turbo
  useEffect(() => {
    const interval = setInterval(() => {
      const s = stateRef.current;
      if (s.throttle || s.brake || s.drift || s.turbo || Math.abs(s.steer) > 0.01) {
        emitInput(false);
      }
    }, 65);
    return () => clearInterval(interval);
  }, [emitInput]);

  // Soporte completo de teclado para pruebas en escritorio o jugador en PC
  useEffect(() => {
    const syncKeys = () => {
      const k = keyStateRef.current;
      const steer = (k.left ? -1 : 0) + (k.right ? 1 : 0);
      if (steerPointerIdRef.current === null) {
        stateRef.current.steer = steer;
        setSteerVal(steer);
      }
      stateRef.current.throttle = k.up;
      stateRef.current.brake = k.down;
      stateRef.current.drift = k.drift;
      stateRef.current.turbo = k.turbo;
      setThrottleOn(k.up);
      setBrakeOn(k.down);
      setDriftOn(k.drift);
      setTurboOn(k.turbo);
      emitInput(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') keyStateRef.current.left = true;
      else if (code === 'ArrowRight' || code === 'KeyD') keyStateRef.current.right = true;
      else if (code === 'ArrowUp' || code === 'KeyW') keyStateRef.current.up = true;
      else if (code === 'ArrowDown' || code === 'KeyS') keyStateRef.current.down = true;
      else if (code === 'Space') {
        e.preventDefault();
        keyStateRef.current.drift = true;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
        keyStateRef.current.turbo = true;
      } else if (code === 'KeyR') {
        recoverPulseRef.current = true;
        emitInput(true);
        return;
      } else {
        return;
      }
      syncKeys();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') keyStateRef.current.left = false;
      else if (code === 'ArrowRight' || code === 'KeyD') keyStateRef.current.right = false;
      else if (code === 'ArrowUp' || code === 'KeyW') keyStateRef.current.up = false;
      else if (code === 'ArrowDown' || code === 'KeyS') keyStateRef.current.down = false;
      else if (code === 'Space') keyStateRef.current.drift = false;
      else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
        keyStateRef.current.turbo = false;
      } else {
        return;
      }
      syncKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [emitInput]);

  const computeSteerFromPointer = (clientX: number, immediate = false) => {
    const el = steerZoneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    // Zona muerta central muy pequeña + respuesta progresiva suave calibrada a las flechas
    const clamped = Math.max(-1, Math.min(1, rel * 1.35));
    const finalSteer = Math.abs(clamped) < 0.08 ? 0 : clamped;
    stateRef.current.steer = finalSteer;
    setSteerVal(finalSteer);
    const now = performance.now();
    const steerDelta = Math.abs(finalSteer - lastEmittedSteerRef.current);
    if (immediate || steerDelta >= 0.05 || now - lastEmitAtRef.current >= 14) {
      emitInput(false);
    }
  };

  const setActionButton = (action: 'throttle' | 'brake' | 'drift' | 'turbo', active: boolean) => {
    stateRef.current[action] = active;
    if (action === 'throttle') setThrottleOn(active);
    if (action === 'brake') setBrakeOn(active);
    if (action === 'drift') setDriftOn(active);
    if (action === 'turbo') setTurboOn(active);
    if (active) {
      triggerHaptic(action === 'turbo' ? 'item' : 'tap', true);
    }
    emitInput(false);
  };

  const recalcButtonStates = () => {
    const active = new Set(buttonPointersRef.current.values());
    setActionButton('throttle', active.has('throttle'));
    setActionButton('brake', active.has('brake'));
    setActionButton('drift', active.has('drift'));
    setActionButton('turbo', active.has('turbo'));
  };

  const nitroPct = myCar ? Math.max(0, Math.min(100, myCar.turboEnergy)) : 100;
  const speedKmh = myCar?.speedKmh ?? 0;
  const driftTier = myCar?.driftTier ?? 0;

  return (
    <div
      className="fixed inset-0 flex flex-col bg-[#080B12] text-white select-none touch-none overflow-hidden"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Barra superior compacta de telemetría */}
      <header className="flex items-center justify-between px-3 py-2 border-b border-white/10 bg-[#0D1320]/95 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{ backgroundColor: currentPlayer.colorHex }}
          />
          <span className="font-display font-bold text-sm truncate">{currentPlayer.nickname}</span>
          <span className="text-[11px] font-mono text-slate-400">#{roomCode}</span>
          {!isConnected && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400">
              <WifiOff className="w-3.5 h-3.5" /> Reconectando
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {myCar && (
            <>
              <div className="px-2.5 py-0.5 rounded-md bg-white/10 font-display font-extrabold text-sm tabular-nums">
                {myCar.rank}.º <span className="text-slate-400 text-xs">/ {totalRacers}</span>
              </div>
              <div className="px-2.5 py-0.5 rounded-md bg-white/10 font-mono font-bold text-xs tabular-nums">
                V{myCar.lap}/{totalLaps}
              </div>
              <div className="px-2.5 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/30 font-mono font-extrabold text-xs text-cyan-300 tabular-nums">
                {speedKmh} km/h
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', true);
              recoverPulseRef.current = true;
              emitInput(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 border border-white/15 text-xs font-bold text-slate-200"
            title="Volver a la pista"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Recuperar</span>
          </button>
        </div>
      </header>

      {/* Banner de giro horizontal si está en vertical */}
      {isPortraitMobile && (
        <div className="px-3 py-1.5 bg-amber-500/15 border-b border-amber-400/30 text-amber-200 text-[11px] font-semibold text-center shrink-0">
          Girá tu celular en horizontal para manejar con mayor comodidad y precisión.
        </div>
      )}

      {/* Avisos de carrera en vivo */}
      {(countdownLabel || myCar?.wrongWay || myCar?.offRoad) && (
        <div className="px-3 py-1 bg-slate-900/90 border-b border-white/10 text-center text-xs font-bold shrink-0">
          {countdownLabel ? (
            <span className="text-cyan-300 tracking-wider uppercase">{countdownLabel}</span>
          ) : myCar?.wrongWay ? (
            <span className="text-rose-400 uppercase tracking-wider">¡Sentido contrario! Girá 180°</span>
          ) : (
            <span className="text-amber-300">Fuera del asfalto — volvé a la pista</span>
          )}
        </div>
      )}

      {/* Zona principal de mando horizontal dual */}
      <div className="flex-1 min-h-0 grid grid-cols-12 gap-3 p-3">
        {/* MANO IZQUIERDA: Volante táctil continuo de alta precisión */}
        <div className="col-span-6 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-bold text-slate-400 px-1">
            <span>◀ Izquierda</span>
            <span className="text-cyan-300 font-mono">
              Volante {Math.round(steerVal * 100)}%
            </span>
            <span>Derecha ▶</span>
          </div>

          <div
            ref={steerZoneRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              steerPointerIdRef.current = e.pointerId;
              triggerHaptic('tap', true);
              computeSteerFromPointer(e.clientX, true);
            }}
            onPointerMove={(e) => {
              if (steerPointerIdRef.current === e.pointerId) {
                computeSteerFromPointer(e.clientX, false);
              }
            }}
            onPointerUp={(e) => {
              if (steerPointerIdRef.current === e.pointerId) {
                steerPointerIdRef.current = null;
                stateRef.current.steer = 0;
                setSteerVal(0);
                emitInput(false);
              }
            }}
            onPointerCancel={(e) => {
              if (steerPointerIdRef.current === e.pointerId) {
                steerPointerIdRef.current = null;
                stateRef.current.steer = 0;
                setSteerVal(0);
                emitInput(false);
              }
            }}
            className="relative flex-1 min-h-[140px] rounded-2xl border-2 border-white/15 bg-gradient-to-b from-slate-900 to-slate-950 overflow-hidden flex items-center justify-center px-3 cursor-ew-resize active:border-cyan-400/60"
          >
            {/* Guía de carril del volante con flechas moderadamente más cercanas */}
            <div className="w-full max-w-[272px] flex items-center justify-center pointer-events-none">
              <div className="w-16 h-16 shrink-0 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-2xl font-black text-slate-300">
                ◀
              </div>
              <div className="flex-1 mx-2.5 h-2.5 rounded-full bg-white/10 relative">
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-5 bg-white/30" />
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full border-2 border-cyan-300 bg-cyan-400/30 shadow-lg transition-transform duration-75"
                  style={{ left: `${50 + steerVal * 42}%` }}
                />
              </div>
              <div className="w-16 h-16 shrink-0 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-2xl font-black text-slate-300">
                ▶
              </div>
            </div>
          </div>
        </div>

        {/* MANO DERECHA: Pedales, Derrape y Turbo Nitro */}
        <div className="col-span-6 grid grid-cols-2 grid-rows-2 gap-2.5">
          {/* DERRAPE */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              buttonPointersRef.current.set(e.pointerId, 'drift');
              recalcButtonStates();
            }}
            onPointerUp={(e) => {
              buttonPointersRef.current.delete(e.pointerId);
              recalcButtonStates();
            }}
            onPointerCancel={(e) => {
              buttonPointersRef.current.delete(e.pointerId);
              recalcButtonStates();
            }}
            className={`rounded-2xl border-2 flex flex-col items-center justify-center font-display font-black transition-transform active:scale-95 ${
              driftOn
                ? driftTier === 3
                  ? 'bg-fuchsia-500/35 border-fuchsia-400 text-fuchsia-100'
                  : driftTier === 2
                    ? 'bg-orange-500/35 border-orange-400 text-orange-100'
                    : 'bg-amber-500/35 border-amber-400 text-amber-100'
                : 'bg-slate-900 border-white/15 text-slate-200'
            }`}
          >
            <span className="text-base sm:text-lg tracking-wide">DERRAPE</span>
            <span className="text-[11px] font-mono text-slate-300">
              {driftOn && driftTier > 0 ? `MINI-TURBO N${driftTier}` : 'Espacio / Mantener'}
            </span>
          </button>

          {/* TURBO NITRO */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              buttonPointersRef.current.set(e.pointerId, 'turbo');
              recalcButtonStates();
            }}
            onPointerUp={(e) => {
              buttonPointersRef.current.delete(e.pointerId);
              recalcButtonStates();
            }}
            onPointerCancel={(e) => {
              buttonPointersRef.current.delete(e.pointerId);
              recalcButtonStates();
            }}
            className={`relative overflow-hidden rounded-2xl border-2 flex flex-col items-center justify-center font-display font-black transition-transform active:scale-95 ${
              turboOn && nitroPct > 4
                ? 'bg-cyan-500/40 border-cyan-300 text-white'
                : 'bg-slate-900 border-cyan-500/30 text-cyan-200'
            }`}
          >
            <div
              className="absolute bottom-0 left-0 right-0 bg-cyan-400/20 transition-all duration-100 pointer-events-none"
              style={{ height: `${nitroPct}%` }}
            />
            <span className="relative flex items-center gap-1.5 text-base sm:text-lg tracking-wide">
              <Zap className="w-5 h-5" /> TURBO
            </span>
            <span className="relative text-xs font-mono font-bold tabular-nums">
              {Math.round(nitroPct)}% NITRO
            </span>
          </button>

          {/* FRENO / REVERSA */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              buttonPointersRef.current.set(e.pointerId, 'brake');
              recalcButtonStates();
            }}
            onPointerUp={(e) => {
              buttonPointersRef.current.delete(e.pointerId);
              recalcButtonStates();
            }}
            onPointerCancel={(e) => {
              buttonPointersRef.current.delete(e.pointerId);
              recalcButtonStates();
            }}
            className={`rounded-2xl border-2 flex flex-col items-center justify-center font-display font-black transition-transform active:scale-95 ${
              brakeOn
                ? 'bg-rose-500/40 border-rose-400 text-white'
                : 'bg-slate-900 border-rose-500/30 text-rose-200'
            }`}
          >
            <span className="text-base sm:text-lg tracking-wide">FRENO / REV</span>
            <span className="text-[11px] font-mono text-rose-200/75">S / ↓</span>
          </button>

          {/* ACELERADOR */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              buttonPointersRef.current.set(e.pointerId, 'throttle');
              recalcButtonStates();
            }}
            onPointerUp={(e) => {
              buttonPointersRef.current.delete(e.pointerId);
              recalcButtonStates();
            }}
            onPointerCancel={(e) => {
              buttonPointersRef.current.delete(e.pointerId);
              recalcButtonStates();
            }}
            className={`rounded-2xl border-2 flex flex-col items-center justify-center font-display font-black transition-transform active:scale-95 ${
              throttleOn
                ? 'bg-emerald-500/45 border-emerald-300 text-white'
                : 'bg-emerald-950/70 border-emerald-400/40 text-emerald-200'
            }`}
          >
            <span className="text-lg sm:text-xl tracking-wide">ACELERAR</span>
            <span className="text-[11px] font-mono text-emerald-200/80">W / ↑</span>
          </button>
        </div>
      </div>
    </div>
  );
}
