import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Shield, Smartphone, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { triggerHaptic } from '../../services/haptics.ts';
import type { ControlInputPayload, PlayerControlSnapshot } from '../../shared/controlSchemas.ts';

type PadActionId = 'primary' | 'secondary';

interface ActionPadControllerProps {
  accentHex: string;
  hapticsEnabled: boolean;
  snapshot?: PlayerControlSnapshot;
  onSendInput: (payload: ControlInputPayload) => void;
}

export function ActionPadController({
  accentHex,
  hapticsEnabled,
  onSendInput,
}: ActionPadControllerProps) {
  const [axis, setAxis] = useState<{ x: -1 | 0 | 1; y: -1 | 0 | 1 }>({ x: 0, y: 0 });
  const [primary, setPrimary] = useState(false);
  const [secondary, setSecondary] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);

  const dpadRef = useRef<HTMLDivElement | null>(null);
  const dpadPointerIdRef = useRef<number | null>(null);
  const buttonPointersRef = useRef<Map<number, PadActionId>>(new Map());
  const stateRef = useRef<{
    x: -1 | 0 | 1;
    y: -1 | 0 | 1;
    primary: boolean;
    secondary: boolean;
  }>({
    x: 0,
    y: 0,
    primary: false,
    secondary: false,
  });
  const seqRef = useRef(0);

  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth && window.innerWidth < 768);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  const emitActionPad = useCallback(
    (next: { x: -1 | 0 | 1; y: -1 | 0 | 1; primary: boolean; secondary: boolean }) => {
      const prev = stateRef.current;
      if (
        prev.x === next.x &&
        prev.y === next.y &&
        prev.primary === next.primary &&
        prev.secondary === next.secondary
      ) {
        return;
      }
      stateRef.current = next;
      seqRef.current += 1;
      onSendInput({
        layout: 'ACTION_COMBAT',
        x: next.x,
        y: next.y,
        primary: next.primary,
        secondary: next.secondary,
        seq: seqRef.current,
      });
    },
    [onSendInput],
  );

  const releaseAll = useCallback(() => {
    dpadPointerIdRef.current = null;
    buttonPointersRef.current.clear();
    setAxis({ x: 0, y: 0 });
    setPrimary(false);
    setSecondary(false);
    emitActionPad({ x: 0, y: 0, primary: false, secondary: false });
  }, [emitActionPad]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        releaseAll();
      }
    };
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [releaseAll]);

  const computeAxisFromPointer = (clientX: number, clientY: number): { x: -1 | 0 | 1; y: -1 | 0 | 1 } => {
    const pad = dpadRef.current;
    if (!pad) {
      return { x: 0, y: 0 };
    }
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const nx = (clientX - cx) / Math.max(1, rect.width / 2);
    const ny = (clientY - cy) / Math.max(1, rect.height / 2);
    const deadzone = 0.24;

    const x: -1 | 0 | 1 = nx < -deadzone ? -1 : nx > deadzone ? 1 : 0;
    const y: -1 | 0 | 1 = ny < -deadzone ? -1 : ny > deadzone ? 1 : 0;
    return { x, y };
  };

  const handleDpadDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dpadPointerIdRef.current = event.pointerId;
    const nextAxis = computeAxisFromPointer(event.clientX, event.clientY);
    if (nextAxis.x !== stateRef.current.x || nextAxis.y !== stateRef.current.y) {
      triggerHaptic('tap', hapticsEnabled);
    }
    setAxis(nextAxis);
    emitActionPad({ ...stateRef.current, x: nextAxis.x, y: nextAxis.y });
  };

  const handleDpadMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== event.pointerId) {
      return;
    }
    const nextAxis = computeAxisFromPointer(event.clientX, event.clientY);
    if (nextAxis.x !== stateRef.current.x || nextAxis.y !== stateRef.current.y) {
      triggerHaptic('tap', hapticsEnabled);
      setAxis(nextAxis);
      emitActionPad({ ...stateRef.current, x: nextAxis.x, y: nextAxis.y });
    }
  };

  const handleDpadRelease = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== event.pointerId) {
      return;
    }
    dpadPointerIdRef.current = null;
    setAxis({ x: 0, y: 0 });
    emitActionPad({ ...stateRef.current, x: 0, y: 0 });
  };

  const syncButtons = useCallback(() => {
    const active = new Set(buttonPointersRef.current.values());
    const nextPrimary = active.has('primary');
    const nextSecondary = active.has('secondary');
    setPrimary(nextPrimary);
    setSecondary(nextSecondary);
    emitActionPad({
      x: stateRef.current.x,
      y: stateRef.current.y,
      primary: nextPrimary,
      secondary: nextSecondary,
    });
  }, [emitActionPad]);

  const handleButtonDown = (btn: PadActionId, event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    buttonPointersRef.current.set(event.pointerId, btn);
    triggerHaptic('tap', hapticsEnabled);
    syncButtons();
  };

  const handleButtonRelease = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!buttonPointersRef.current.has(event.pointerId)) {
      return;
    }
    buttonPointersRef.current.delete(event.pointerId);
    syncButtons();
  };

  return (
    <div className="flex flex-1 flex-col justify-between gap-3 p-3 sm:p-5 touch-none select-none">
      {isPortrait && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          <Smartphone className="h-4 w-4 shrink-0 rotate-90" />
          <span>Recomendado girar en horizontal para moverte y atacar al mismo tiempo.</span>
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-12 items-center">
        {/* Cruceta direccional multi-touch */}
        <div className="md:col-span-6 flex items-center justify-center">
          <div
            ref={dpadRef}
            onPointerDown={handleDpadDown}
            onPointerMove={handleDpadMove}
            onPointerUp={handleDpadRelease}
            onPointerCancel={handleDpadRelease}
            onLostPointerCapture={handleDpadRelease}
            className="grid h-52 w-52 sm:h-60 sm:w-60 grid-cols-3 grid-rows-3 gap-2 rounded-3xl border border-white/15 bg-[#121620] p-3 touch-none select-none"
          >
            <div />
            <div
              className={`flex items-center justify-center rounded-xl border ${
                axis.y === -1
                  ? 'border-white text-[#090B10]'
                  : 'border-white/10 bg-[#181E2B] text-slate-300'
              }`}
              style={axis.y === -1 ? { backgroundColor: accentHex, color: '#090B10' } : undefined}
            >
              <ArrowUp className="h-7 w-7" />
            </div>
            <div />

            <div
              className={`flex items-center justify-center rounded-xl border ${
                axis.x === -1
                  ? 'border-white text-[#090B10]'
                  : 'border-white/10 bg-[#181E2B] text-slate-300'
              }`}
              style={axis.x === -1 ? { backgroundColor: accentHex, color: '#090B10' } : undefined}
            >
              <ArrowLeft className="h-7 w-7" />
            </div>
            <div className="flex items-center justify-center rounded-xl border border-white/5 bg-[#090B10] font-mono text-[10px] text-slate-500">
              PAD
            </div>
            <div
              className={`flex items-center justify-center rounded-xl border ${
                axis.x === 1
                  ? 'border-white text-[#090B10]'
                  : 'border-white/10 bg-[#181E2B] text-slate-300'
              }`}
              style={axis.x === 1 ? { backgroundColor: accentHex, color: '#090B10' } : undefined}
            >
              <ArrowRight className="h-7 w-7" />
            </div>

            <div />
            <div
              className={`flex items-center justify-center rounded-xl border ${
                axis.y === 1
                  ? 'border-white text-[#090B10]'
                  : 'border-white/10 bg-[#181E2B] text-slate-300'
              }`}
              style={axis.y === 1 ? { backgroundColor: accentHex, color: '#090B10' } : undefined}
            >
              <ArrowDown className="h-7 w-7" />
            </div>
            <div />
          </div>
        </div>

        {/* Botones de acción */}
        <div className="md:col-span-6 grid grid-cols-2 gap-3 h-full max-h-60">
          <button
            type="button"
            onPointerDown={(e) => handleButtonDown('secondary', e)}
            onPointerUp={handleButtonRelease}
            onPointerCancel={handleButtonRelease}
            onLostPointerCapture={handleButtonRelease}
            className={`flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-2xl border p-4 font-display text-sm font-bold transition-transform touch-none select-none cursor-pointer ${
              secondary
                ? 'scale-95 border-sky-300 bg-sky-400 text-[#090B10]'
                : 'border-white/15 bg-[#121620] text-sky-300'
            }`}
          >
            <Shield className="h-8 w-8" />
            <span>HABILIDAD</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => handleButtonDown('primary', e)}
            onPointerUp={handleButtonRelease}
            onPointerCancel={handleButtonRelease}
            onLostPointerCapture={handleButtonRelease}
            className={`flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-2xl border p-4 font-display text-sm font-bold transition-transform touch-none select-none cursor-pointer ${
              primary
                ? 'scale-95 border-white bg-amber-400 text-[#090B10]'
                : 'border-amber-400/40 bg-amber-400/15 text-amber-300'
            }`}
          >
            <Zap className="h-8 w-8" />
            <span>ACCIÓN / SALTO</span>
          </button>
        </div>
      </div>
    </div>
  );
}
