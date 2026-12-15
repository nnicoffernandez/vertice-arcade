import {
  Eraser,
  Paintbrush,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  DRAW_BOARD_BG,
  DRAW_CANVAS_HEIGHT,
  DRAW_CANVAS_WIDTH,
  DRAW_PALETTE,
  DRAW_WIDTH_PRESETS,
} from '../../shared/draw/catalog.ts';
import type {
  DrawBrushWidth,
  DrawCanvasSyncPayload,
  DrawPoint,
  DrawStroke,
  DrawStrokeAppendBroadcast,
  DrawStrokeAppendPayload,
  DrawStrokeEndBroadcast,
  DrawStrokeEndPayload,
  DrawStrokeStartBroadcast,
  DrawStrokeStartPayload,
  DrawTool,
} from '../../shared/draw/types.ts';

export type DrawCanvasClientEvent =
  | { type: 'SYNC'; payload: DrawCanvasSyncPayload }
  | { type: 'START'; payload: DrawStrokeStartBroadcast }
  | { type: 'APPEND'; payload: DrawStrokeAppendBroadcast }
  | { type: 'END'; payload: DrawStrokeEndBroadcast };

interface DrawCanvasProps {
  mode: 'drawer' | 'viewer';
  matchId: string;
  roundIndex: number;
  latestSyncRef: MutableRefObject<DrawCanvasSyncPayload | null>;
  canvasListenersRef: MutableRefObject<Set<(evt: DrawCanvasClientEvent) => void>>;
  disabled?: boolean;
  serverCanUndo?: boolean;
  serverCanRedo?: boolean;
  onStrokeStart?: (payload: DrawStrokeStartPayload) => void;
  onStrokeAppend?: (payload: DrawStrokeAppendPayload) => void;
  onStrokeEnd?: (payload: DrawStrokeEndPayload) => void;
  onUndo?: (roundIndex: number) => void;
  onRedo?: (roundIndex: number) => void;
  onClear?: (roundIndex: number) => void;
  compactToolbar?: boolean;
}

function drawStrokeOnCtx(ctx: CanvasRenderingContext2D, stroke: DrawStroke): void {
  const pts = stroke.points;
  if (pts.length === 0) {
    return;
  }

  const color = stroke.tool === 'eraser' ? DRAW_BOARD_BG : stroke.color;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0][0], pts[0][1], Math.max(1, stroke.width / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);

  if (pts.length === 2) {
    ctx.lineTo(pts[1][0], pts[1][1]);
  } else {
    for (let i = 1; i < pts.length - 1; i += 1) {
      const midX = (pts[i][0] + pts[i + 1][0]) * 0.5;
      const midY = (pts[i][1] + pts[i + 1][1]) * 0.5;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0], last[1]);
  }

  ctx.stroke();
  ctx.restore();
}

export function DrawCanvas({
  mode,
  matchId,
  roundIndex,
  latestSyncRef,
  canvasListenersRef,
  disabled = false,
  serverCanUndo = false,
  serverCanRedo = false,
  onStrokeStart,
  onStrokeAppend,
  onStrokeEnd,
  onUndo,
  onRedo,
  onClear,
  compactToolbar = false,
}: DrawCanvasProps) {
  const [activeTool, setActiveTool] = useState<DrawTool>('brush');
  const [selectedColor, setSelectedColor] = useState<string>(DRAW_PALETTE[0].hex);
  const [selectedWidth, setSelectedWidth] = useState<DrawBrushWidth>(12);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [localHasStrokes, setLocalHasStrokes] = useState(false);

  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const committedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesMapRef = useRef<Map<string, DrawStroke>>(new Map());
  const strokeOrderRef = useRef<string[]>([]);
  const activePointerIdRef = useRef<number | null>(null);
  const activeStrokeIdRef = useRef<string | null>(null);
  const pendingPointsRef = useRef<DrawPoint[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localStrokeSeqRef = useRef(0);
  const rafPendingRef = useRef(false);

  const ensureCommittedCanvas = useCallback((): HTMLCanvasElement => {
    if (!committedCanvasRef.current) {
      const offscreen = document.createElement('canvas');
      offscreen.width = DRAW_CANVAS_WIDTH;
      offscreen.height = DRAW_CANVAS_HEIGHT;
      committedCanvasRef.current = offscreen;
    }
    return committedCanvasRef.current;
  }, []);

  const renderVisibleFrame = useCallback(() => {
    rafPendingRef.current = false;
    const canvas = displayCanvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const committed = ensureCommittedCanvas();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(committed, 0, 0, canvas.width, canvas.height);

    const scaleX = canvas.width / DRAW_CANVAS_WIDTH;
    const scaleY = canvas.height / DRAW_CANVAS_HEIGHT;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

    for (const id of strokeOrderRef.current) {
      const stroke = strokesMapRef.current.get(id);
      if (stroke && !stroke.completed) {
        drawStrokeOnCtx(ctx, stroke);
      }
    }
    ctx.restore();
  }, [ensureCommittedCanvas]);

  const scheduleRender = useCallback(() => {
    if (rafPendingRef.current) {
      return;
    }
    rafPendingRef.current = true;
    requestAnimationFrame(renderVisibleFrame);
  }, [renderVisibleFrame]);

  const rebuildCommittedLayer = useCallback(() => {
    const committed = ensureCommittedCanvas();
    const ctx = committed.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.fillStyle = DRAW_BOARD_BG;
    ctx.fillRect(0, 0, DRAW_CANVAS_WIDTH, DRAW_CANVAS_HEIGHT);

    for (const id of strokeOrderRef.current) {
      const stroke = strokesMapRef.current.get(id);
      if (stroke && stroke.completed) {
        drawStrokeOnCtx(ctx, stroke);
      }
    }
    setLocalHasStrokes(strokeOrderRef.current.length > 0);
    scheduleRender();
  }, [ensureCommittedCanvas, scheduleRender]);

  const stampCompletedStroke = useCallback(
    (stroke: DrawStroke) => {
      const committed = ensureCommittedCanvas();
      const ctx = committed.getContext('2d');
      if (!ctx) {
        return;
      }
      drawStrokeOnCtx(ctx, stroke);
    },
    [ensureCommittedCanvas],
  );

  const applySyncPayload = useCallback(
    (sync: DrawCanvasSyncPayload) => {
      if (sync.matchId !== matchId || sync.roundIndex !== roundIndex) {
        return;
      }
      const nextMap = new Map<string, DrawStroke>();
      const nextOrder: string[] = [];
      for (const stroke of sync.strokes) {
        nextMap.set(stroke.id, {
          ...stroke,
          points: stroke.points.map((pt) => [pt[0], pt[1]] as DrawPoint),
        });
        nextOrder.push(stroke.id);
      }
      strokesMapRef.current = nextMap;
      strokeOrderRef.current = nextOrder;
      rebuildCommittedLayer();
    },
    [matchId, rebuildCommittedLayer, roundIndex],
  );

  // Inicializar resolución del canvas visible y limpiar entre turnos
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (canvas) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(DRAW_CANVAS_WIDTH * dpr);
      canvas.height = Math.round(DRAW_CANVAS_HEIGHT * dpr);
    }

    strokesMapRef.current.clear();
    strokeOrderRef.current = [];
    activePointerIdRef.current = null;
    activeStrokeIdRef.current = null;
    pendingPointsRef.current = [];
    setConfirmingClear(false);

    const currentSync = latestSyncRef.current;
    if (currentSync && currentSync.matchId === matchId && currentSync.roundIndex === roundIndex) {
      applySyncPayload(currentSync);
    } else {
      rebuildCommittedLayer();
    }
  }, [applySyncPayload, latestSyncRef, matchId, rebuildCommittedLayer, roundIndex]);

  // Suscripción en vivo a eventos de trazo desde Socket.IO
  useEffect(() => {
    const handleEvent = (evt: DrawCanvasClientEvent) => {
      if (evt.type === 'SYNC') {
        applySyncPayload(evt.payload);
        return;
      }

      if (evt.payload.matchId !== matchId || evt.payload.roundIndex !== roundIndex) {
        return;
      }

      if (evt.type === 'START') {
        const incoming = evt.payload.stroke;
        if (!strokesMapRef.current.has(incoming.id)) {
          strokesMapRef.current.set(incoming.id, {
            ...incoming,
            points: incoming.points.map((pt) => [pt[0], pt[1]] as DrawPoint),
          });
          strokeOrderRef.current.push(incoming.id);
          setLocalHasStrokes(true);
          scheduleRender();
        }
        return;
      }

      if (evt.type === 'APPEND') {
        const target = strokesMapRef.current.get(evt.payload.strokeId);
        if (!target) {
          return;
        }
        // Si es nuestro propio trazo local ya pintado, evitar duplicar puntos exactos al final
        for (const pt of evt.payload.points) {
          const last = target.points[target.points.length - 1];
          if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
            target.points.push([pt[0], pt[1]]);
          }
        }
        scheduleRender();
        return;
      }

      if (evt.type === 'END') {
        const target = strokesMapRef.current.get(evt.payload.strokeId);
        if (target && !target.completed) {
          target.completed = true;
          stampCompletedStroke(target);
          scheduleRender();
        }
      }
    };

    const set = canvasListenersRef.current;
    set.add(handleEvent);
    return () => {
      set.delete(handleEvent);
    };
  }, [
    applySyncPayload,
    canvasListenersRef,
    matchId,
    roundIndex,
    scheduleRender,
    stampCompletedStroke,
  ]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
    };
  }, []);

  const toLogicalPoint = (clientX: number, clientY: number): DrawPoint | null => {
    const canvas = displayCanvasRef.current;
    if (!canvas) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    const x = ((clientX - rect.left) / rect.width) * DRAW_CANVAS_WIDTH;
    const y = ((clientY - rect.top) / rect.height) * DRAW_CANVAS_HEIGHT;
    return [
      Math.max(0, Math.min(DRAW_CANVAS_WIDTH, Math.round(x))),
      Math.max(0, Math.min(DRAW_CANVAS_HEIGHT, Math.round(y))),
    ];
  };

  const flushPendingPoints = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const strokeId = activeStrokeIdRef.current;
    if (!strokeId || pendingPointsRef.current.length === 0) {
      return;
    }
    const batch = pendingPointsRef.current.splice(0, pendingPointsRef.current.length);
    onStrokeAppend?.({
      matchId,
      roundIndex,
      strokeId,
      points: batch,
    });
  }, [matchId, onStrokeAppend, roundIndex]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'drawer' || disabled) {
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') {
      return;
    }
    if (activePointerIdRef.current !== null) {
      return;
    }

    const pt = toLogicalPoint(e.clientX, e.clientY);
    if (!pt) {
      return;
    }

    setConfirmingClear(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    localStrokeSeqRef.current += 1;
    const strokeId = `s-${roundIndex}-${localStrokeSeqRef.current}-${Math.random().toString(36).slice(2, 6)}`;
    activeStrokeIdRef.current = strokeId;
    pendingPointsRef.current = [];

    const color = activeTool === 'eraser' ? DRAW_BOARD_BG : selectedColor;
    const stroke: DrawStroke = {
      id: strokeId,
      tool: activeTool,
      color,
      width: selectedWidth,
      points: [pt],
      completed: false,
    };

    strokesMapRef.current.set(strokeId, stroke);
    strokeOrderRef.current.push(strokeId);
    setLocalHasStrokes(true);
    scheduleRender();

    onStrokeStart?.({
      matchId,
      roundIndex,
      strokeId,
      tool: activeTool,
      color,
      width: selectedWidth,
      point: pt,
    });
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'drawer' || disabled) {
      return;
    }
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeIdRef.current) {
      return;
    }

    const stroke = strokesMapRef.current.get(activeStrokeIdRef.current);
    if (!stroke) {
      return;
    }

    const nativeEvt = e.nativeEvent as PointerEvent;
    const coalesced =
      typeof nativeEvt.getCoalescedEvents === 'function'
        ? nativeEvt.getCoalescedEvents()
        : [nativeEvt];
    const samples = coalesced.length > 0 ? coalesced : [nativeEvt];

    let appendedLocally = false;
    for (const sample of samples) {
      const pt = toLogicalPoint(sample.clientX, sample.clientY);
      if (!pt) {
        continue;
      }
      const last = stroke.points[stroke.points.length - 1];
      if (last) {
        const dx = pt[0] - last[0];
        const dy = pt[1] - last[1];
        if (dx * dx + dy * dy < 4) {
          continue;
        }
      }
      stroke.points.push(pt);
      pendingPointsRef.current.push(pt);
      appendedLocally = true;
    }

    if (appendedLocally) {
      scheduleRender();
      if (pendingPointsRef.current.length >= 6) {
        flushPendingPoints();
      } else if (!flushTimerRef.current) {
        flushTimerRef.current = setTimeout(flushPendingPoints, 28);
      }
    }
  };

  const finishActiveStroke = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) {
      return;
    }
    const strokeId = activeStrokeIdRef.current;
    flushPendingPoints();

    if (strokeId) {
      const stroke = strokesMapRef.current.get(strokeId);
      if (stroke && !stroke.completed) {
        stroke.completed = true;
        stampCompletedStroke(stroke);
        scheduleRender();
      }
      onStrokeEnd?.({
        matchId,
        roundIndex,
        strokeId,
      });
    }

    activePointerIdRef.current = null;
    activeStrokeIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignorar si ya fue liberado
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="relative w-full overflow-hidden rounded-2xl border-2 border-white/15 bg-white shadow-xl">
        <canvas
          ref={displayCanvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishActiveStroke}
          onPointerCancel={finishActiveStroke}
          className={`block aspect-[4/3] w-full bg-white ${
            mode === 'drawer' && !disabled ? 'touch-none cursor-crosshair select-none' : 'pointer-events-none'
          }`}
        />
      </div>

      {mode === 'drawer' && (
        <div className="rounded-2xl border border-white/10 bg-[#121620] p-2.5 sm:p-3 space-y-2.5">
          {/* Fila 1: Herramienta (Pincel/Borrador), Grosor, Deshacer/Rehacer/Limpiar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={disabled}
                onClick={() => setActiveTool('brush')}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTool === 'brush'
                    ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                    : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/25'
                }`}
              >
                <Paintbrush className="h-4 w-4 shrink-0" />
                <span>Pincel</span>
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setActiveTool('eraser')}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTool === 'eraser'
                    ? 'border-amber-400 bg-amber-400/20 text-amber-100'
                    : 'border-white/10 bg-[#090B10] text-slate-300 hover:border-white/25'
                }`}
              >
                <Eraser className="h-4 w-4 shrink-0" />
                <span>Borrador</span>
              </button>
            </div>

            {/* Selector de grosor */}
            <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#090B10] p-1">
              {DRAW_WIDTH_PRESETS.map((preset) => {
                const isSelected = selectedWidth === preset.width;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedWidth(preset.width)}
                    title={`Grosor ${preset.label}`}
                    aria-label={`Grosor ${preset.label}`}
                    className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white/15 text-slate-50 ring-1 ring-white/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className="rounded-full shrink-0"
                      style={{
                        width: preset.previewPx,
                        height: preset.previewPx,
                        backgroundColor: activeTool === 'eraser' ? '#E2E8F0' : selectedColor,
                        border: '1px solid rgba(255,255,255,0.45)',
                      }}
                    />
                    {!compactToolbar && <span>{preset.label}</span>}
                  </button>
                );
              })}
            </div>

            {/* Deshacer, Rehacer, Limpiar */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={disabled || !serverCanUndo}
                onClick={() => {
                  setConfirmingClear(false);
                  onUndo?.(roundIndex);
                }}
                aria-label="Deshacer último trazo"
                title="Deshacer"
                className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-white/10 bg-[#090B10] px-2.5 text-slate-200 hover:border-white/30 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={disabled || !serverCanRedo}
                onClick={() => {
                  setConfirmingClear(false);
                  onRedo?.(roundIndex);
                }}
                aria-label="Rehacer trazo"
                title="Rehacer"
                className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-white/10 bg-[#090B10] px-2.5 text-slate-200 hover:border-white/30 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Redo2 className="h-4 w-4" />
              </button>

              {!confirmingClear ? (
                <button
                  type="button"
                  disabled={disabled || !localHasStrokes}
                  onClick={() => setConfirmingClear(true)}
                  aria-label="Limpiar lienzo"
                  title="Limpiar lienzo"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Limpiar</span>
                </button>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setConfirmingClear(false);
                      onClear?.(roundIndex);
                    }}
                    className="min-h-[42px] rounded-xl bg-rose-500 px-3 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer whitespace-nowrap"
                  >
                    Borrar todo
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="min-h-[42px] rounded-xl border border-white/15 bg-[#090B10] px-2.5 text-xs font-medium text-slate-300 cursor-pointer whitespace-nowrap"
                  >
                    No
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Fila 2: Paleta de 12 colores */}
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {DRAW_PALETTE.map((swatch) => {
              const isSelected = activeTool === 'brush' && selectedColor === swatch.hex;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setActiveTool('brush');
                    setSelectedColor(swatch.hex);
                  }}
                  title={swatch.label}
                  aria-label={`Color ${swatch.label}`}
                  className={`flex min-h-[38px] items-center justify-center rounded-xl border transition-transform active:scale-95 cursor-pointer ${
                    isSelected
                      ? 'border-white ring-2 ring-violet-400 scale-[1.03]'
                      : 'border-white/15 hover:border-white/40'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                >
                  {isSelected && (
                    <span className="h-2.5 w-2.5 rounded-full bg-white ring-2 ring-black/45" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
