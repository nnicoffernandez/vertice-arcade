import { ArrowLeft, ArrowRight, Flame, RotateCcw, Smartphone, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { triggerHaptic } from '../../services/haptics.ts';
import type { ControlInputPayload, PlayerControlSnapshot } from '../../shared/controlSchemas.ts';
import { getKartItemById } from '../../shared/karts/items.ts';
import type { KartItemId } from '../../shared/karts/types.ts';

type ActionButtonId = 'throttle' | 'brake' | 'drift' | 'item';

interface KartControllerProps {
  accentHex: string;
  hapticsEnabled: boolean;
  snapshot?: PlayerControlSnapshot;
  heldItem?: KartItemId | null;
  driftChargeTier?: 0 | 1 | 2 | 3;
  onSendInput: (payload: ControlInputPayload) => void;
}

export function KartController({
  accentHex,
  hapticsEnabled,
  heldItem,
  driftChargeTier = 0,
  onSendInput,
}: KartControllerProps) {
  const [steer, setSteer] = useState<-1 | 0 | 1>(0);
  const [throttle, setThrottle] = useState(false);
  const [brake, setBrake] = useState(false);
  const [drift, setDrift] = useState(false);
  const [itemActive, setItemActive] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);

  const steerZoneRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);
  const actionPointersRef = useRef<Map<number, ActionButtonId>>(new Map());
  const stateRef = useRef<{
    steer: -1 | 0 | 1;
    throttle: boolean;
    brake: boolean;
    drift: boolean;
  }>({
    steer: 0,
    throttle: false,
    brake: false,
    drift: false,
  });
  const seqRef = useRef(0);
  const itemTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeItemDef = heldItem ? getKartItemById(heldItem) : null;
  const isRaceMode = heldItem !== undefined;

  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth && window.innerWidth < 768);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  const emitKartState = useCallback(
    (
      next: { steer: -1 | 0 | 1; throttle: boolean; brake: boolean; drift: boolean },
      useItem = false,
    ) => {
      const prev = stateRef.current;
      const changed =
        prev.steer !== next.steer ||
        prev.throttle !== next.throttle ||
        prev.brake !== next.brake ||
        prev.drift !== next.drift;

      if (!changed && !useItem) {
        return;
      }

      stateRef.current = next;
      seqRef.current += 1;
      onSendInput({
        layout: 'KART_HORIZONTAL',
        steer: next.steer,
        throttle: next.throttle,
        brake: next.brake,
        drift: next.drift,
        useItem,
        seq: seqRef.current,
      });
    },
    [onSendInput],
  );

  const syncActionsFromPointers = useCallback(
    (useItem = false) => {
      const activeButtons = new Set(actionPointersRef.current.values());
      const nextThrottle = activeButtons.has('throttle');
      const nextBrake = activeButtons.has('brake');
      const nextDrift = activeButtons.has('drift');

      setThrottle(nextThrottle);
      setBrake(nextBrake);
      setDrift(nextDrift);

      emitKartState(
        {
          steer: stateRef.current.steer,
          throttle: nextThrottle,
          brake: nextBrake,
          drift: nextDrift,
        },
        useItem,
      );
    },
    [emitKartState],
  );

  const releaseAllPointers = useCallback(() => {
    steerPointerIdRef.current = null;
    actionPointersRef.current.clear();
    setSteer(0);
    setThrottle(false);
    setBrake(false);
    setDrift(false);
    emitKartState({ steer: 0, throttle: false, brake: false, drift: false }, false);
  }, [emitKartState]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        releaseAllPointers();
      }
    };
    window.addEventListener('blur', releaseAllPointers);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', releaseAllPointers);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (itemTimerRef.current) {
        clearTimeout(itemTimerRef.current);
      }
    };
  }, [releaseAllPointers]);

  const computeSteerFromClientX = (clientX: number): -1 | 0 | 1 => {
    const zone = steerZoneRef.current;
    if (!zone) {
      return 0;
    }
    const rect = zone.getBoundingClientRect();
    const relX = (clientX - rect.left) / Math.max(1, rect.width);
    if (relX < 0.45) {
      return -1;
    }
    if (relX > 0.55) {
      return 1;
    }
    return relX < 0.5 ? -1 : 1;
  };

  const handleSteerPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    steerPointerIdRef.current = event.pointerId;
    const nextSteer = computeSteerFromClientX(event.clientX);
    if (nextSteer !== stateRef.current.steer) {
      triggerHaptic('tap', hapticsEnabled);
    }
    setSteer(nextSteer);
    emitKartState({ ...stateRef.current, steer: nextSteer });
  };

  const handleSteerPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (steerPointerIdRef.current !== event.pointerId) {
      return;
    }
    const nextSteer = computeSteerFromClientX(event.clientX);
    if (nextSteer !== stateRef.current.steer) {
      triggerHaptic('tap', hapticsEnabled);
      setSteer(nextSteer);
      emitKartState({ ...stateRef.current, steer: nextSteer });
    }
  };

  const handleSteerPointerRelease = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (steerPointerIdRef.current !== event.pointerId) {
      return;
    }
    steerPointerIdRef.current = null;
    setSteer(0);
    emitKartState({ ...stateRef.current, steer: 0 });
  };

  const handleActionPointerDown = (
    button: ActionButtonId,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    actionPointersRef.current.set(event.pointerId, button);

    if (button === 'item') {
      triggerHaptic('item', hapticsEnabled);
      setItemActive(true);
      if (itemTimerRef.current) {
        clearTimeout(itemTimerRef.current);
      }
      itemTimerRef.current = setTimeout(() => setItemActive(false), 180);
      syncActionsFromPointers(true);
      return;
    }

    triggerHaptic('tap', hapticsEnabled);
    syncActionsFromPointers(false);
  };

  const handleActionPointerRelease = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!actionPointersRef.current.has(event.pointerId)) {
      return;
    }
    actionPointersRef.current.delete(event.pointerId);
    syncActionsFromPointers(false);
  };

  const driftActiveClass =
    driftChargeTier === 3
      ? 'scale-95 border-purple-300 bg-purple-500 text-white'
      : driftChargeTier === 2
        ? 'scale-95 border-amber-300 bg-amber-400 text-[#090B10]'
        : drift
          ? 'scale-95 border-sky-300 bg-sky-400 text-[#090B10]'
          : 'border-white/15 bg-[#121620] text-sky-300';

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="flex flex-1 flex-col justify-between gap-3 p-3 sm:p-5 touch-none select-none"
    >
      {isPortrait && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          <Smartphone className="h-4 w-4 shrink-0 rotate-90" />
          <span>Girá tu celular en horizontal para usar ambos pulgares con mayor comodidad.</span>
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-12 items-stretch">
        {/* Zona izquierda: Dirección deslizante multi-touch */}
        <div className="md:col-span-6 flex flex-col">
          <div
            ref={steerZoneRef}
            onPointerDown={handleSteerPointerDown}
            onPointerMove={handleSteerPointerMove}
            onPointerUp={handleSteerPointerRelease}
            onPointerCancel={handleSteerPointerRelease}
            onLostPointerCapture={handleSteerPointerRelease}
            className="grid flex-1 min-h-[136px] grid-cols-2 gap-2.5 rounded-2xl border border-white/15 bg-[#121620] p-2.5 touch-none select-none"
          >
            <div
              className={`flex flex-col items-center justify-center rounded-xl border transition-colors ${
                steer === -1
                  ? 'border-white bg-amber-400 text-[#090B10]'
                  : 'border-white/10 bg-[#181E2B] text-slate-200'
              }`}
              style={steer === -1 ? { backgroundColor: accentHex, color: '#090B10' } : undefined}
            >
              <ArrowLeft className="h-9 w-9 sm:h-11 sm:w-11" />
              <span className="mt-1.5 font-display text-sm font-bold tracking-wide">IZQUIERDA</span>
            </div>

            <div
              className={`flex flex-col items-center justify-center rounded-xl border transition-colors ${
                steer === 1
                  ? 'border-white bg-amber-400 text-[#090B10]'
                  : 'border-white/10 bg-[#181E2B] text-slate-200'
              }`}
              style={steer === 1 ? { backgroundColor: accentHex, color: '#090B10' } : undefined}
            >
              <ArrowRight className="h-9 w-9 sm:h-11 sm:w-11" />
              <span className="mt-1.5 font-display text-sm font-bold tracking-wide">DERECHA</span>
            </div>
          </div>
        </div>

        {/* Zona derecha: Acelerar, Freno/Reversa, Derrape y Objeto */}
        <div className="md:col-span-6 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onPointerDown={(e) => handleActionPointerDown('item', e)}
              onPointerUp={handleActionPointerRelease}
              onPointerCancel={handleActionPointerRelease}
              onLostPointerCapture={handleActionPointerRelease}
              className={`flex min-h-[64px] items-center justify-center gap-2 rounded-2xl border px-4 py-3 font-display text-sm font-bold transition-transform touch-none select-none cursor-pointer ${
                itemActive
                  ? 'scale-95 border-white bg-amber-400 text-[#090B10]'
                  : activeItemDef
                    ? 'border-white text-[#090B10]'
                    : isRaceMode
                      ? 'border-white/10 bg-[#121620] text-slate-500'
                      : 'border-white/15 bg-[#121620] text-amber-300'
              }`}
              style={
                !itemActive && activeItemDef
                  ? { backgroundColor: activeItemDef.accentHex, color: '#090B10' }
                  : undefined
              }
            >
              <Sparkles className="h-5 w-5 shrink-0" />
              <span className="truncate">
                {activeItemDef
                  ? activeItemDef.shortName
                  : isRaceMode
                    ? 'SIN OBJETO'
                    : 'OBJETO'}
              </span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => handleActionPointerDown('drift', e)}
              onPointerUp={handleActionPointerRelease}
              onPointerCancel={handleActionPointerRelease}
              onLostPointerCapture={handleActionPointerRelease}
              className={`flex min-h-[64px] items-center justify-center gap-2 rounded-2xl border px-4 py-3 font-display text-sm font-bold transition-transform touch-none select-none cursor-pointer ${driftActiveClass}`}
            >
              <Flame className="h-5 w-5" />
              <span>
                {driftChargeTier > 0 ? `TURBO N${driftChargeTier}` : 'DERRAPE'}
              </span>
            </button>
          </div>

          <div className="grid flex-1 grid-cols-5 gap-3">
            <button
              type="button"
              onPointerDown={(e) => handleActionPointerDown('brake', e)}
              onPointerUp={handleActionPointerRelease}
              onPointerCancel={handleActionPointerRelease}
              onLostPointerCapture={handleActionPointerRelease}
              className={`col-span-2 flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl border px-3 py-3 font-display text-sm font-bold transition-transform touch-none select-none cursor-pointer ${
                brake
                  ? 'scale-95 border-rose-300 bg-rose-500 text-white'
                  : 'border-white/15 bg-[#181E2B] text-rose-300'
              }`}
            >
              <RotateCcw className="h-5 w-5" />
              <span>FRENO / REV</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => handleActionPointerDown('throttle', e)}
              onPointerUp={handleActionPointerRelease}
              onPointerCancel={handleActionPointerRelease}
              onLostPointerCapture={handleActionPointerRelease}
              className={`col-span-3 flex min-h-[84px] flex-col items-center justify-center rounded-2xl border px-4 py-3 font-display text-base font-bold tracking-wide transition-transform touch-none select-none cursor-pointer ${
                throttle
                  ? 'scale-95 border-white bg-emerald-400 text-[#090B10]'
                  : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              <span>ACELERAR</span>
              <span className="mt-0.5 text-[11px] font-medium opacity-80">
                {throttle ? 'A fondo' : 'Mantener presionado'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
