import { CheckCircle2, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { triggerHaptic } from '../../services/haptics.ts';
import {
  DEFAULT_TRIVIA_OPTIONS,
  type ControlInputPayload,
  type ControlSchema,
  type PlayerControlSnapshot,
  type TriviaOptionDefinition,
} from '../../shared/controlSchemas.ts';

interface TriviaControllerProps {
  schema: ControlSchema;
  hapticsEnabled: boolean;
  snapshot?: PlayerControlSnapshot;
  onSendInput: (payload: ControlInputPayload) => void;
}

export function TriviaController({
  schema,
  hapticsEnabled,
  snapshot,
  onSendInput,
}: TriviaControllerProps) {
  const options: readonly TriviaOptionDefinition[] =
    schema.triviaOptions ?? DEFAULT_TRIVIA_OPTIONS;
  const [optimisticOptionId, setOptimisticOptionId] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const seqRef = useRef(0);

  const serverLocked = Boolean(snapshot?.trivia?.locked);
  const serverSelectedId = snapshot?.trivia?.selectedOptionId ?? null;

  useEffect(() => {
    if (!snapshot?.trivia?.locked) {
      setOptimisticOptionId(null);
    }
  }, [snapshot]);

  const effectiveSelectedId = serverSelectedId ?? optimisticOptionId;
  const isLocked = serverLocked || optimisticOptionId !== null;

  const handleSelectOption = (optionId: 'A' | 'B' | 'C' | 'D') => {
    if (isLocked) {
      return;
    }
    triggerHaptic('confirm', hapticsEnabled);
    setOptimisticOptionId(optionId);
    seqRef.current += 1;
    onSendInput({
      layout: 'TRIVIA_OPTIONS',
      optionId,
      seq: seqRef.current,
    });
  };

  return (
    <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-6 touch-safe select-none">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#121620] px-4 py-3">
        <div>
          <p className="font-display text-base font-bold text-slate-50">{schema.title}</p>
          <p className="text-xs text-slate-400">
            {isLocked
              ? 'Respuesta bloqueada hasta que el anfitrión reinicie la ronda.'
              : schema.subtitle}
          </p>
        </div>
        {isLocked && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 shrink-0">
            <Lock className="h-3.5 w-3.5" />
            <span>Enviada</span>
          </span>
        )}
      </div>

      <div className="grid flex-1 grid-cols-1 gap-3.5 sm:grid-cols-2">
        {options.map((option) => {
          const isSelected = effectiveSelectedId === option.id;
          const isMuted = isLocked && !isSelected;

          return (
            <button
              key={option.id}
              type="button"
              disabled={isLocked}
              onClick={() => handleSelectOption(option.id)}
              className={`flex min-h-[84px] items-center justify-between gap-4 rounded-2xl border p-5 text-left transition-all ${
                isSelected
                  ? 'border-white ring-2 ring-amber-400'
                  : isMuted
                    ? 'border-white/5 bg-[#0F131C] opacity-40 cursor-not-allowed'
                    : 'border-white/15 bg-[#121620] hover:border-white/35 active:scale-[0.98] cursor-pointer'
              }`}
              style={
                isSelected
                  ? { backgroundColor: option.colorHex, color: '#090B10' }
                  : undefined
              }
            >
              <div className="flex items-center gap-4 min-w-0">
                <span
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-xl font-bold"
                  style={
                    isSelected
                      ? { backgroundColor: 'rgba(9, 11, 16, 0.2)', color: '#090B10' }
                      : { backgroundColor: option.colorHex, color: '#090B10' }
                  }
                >
                  {option.emblem}
                </span>
                <div className="min-w-0">
                  <p
                    className={`font-mono text-xs font-bold uppercase tracking-wider ${
                      isSelected ? 'text-[#090B10]/80' : 'text-slate-400'
                    }`}
                  >
                    {option.id}
                  </p>
                  <p
                    className={`truncate font-display text-lg font-bold ${
                      isSelected ? 'text-[#090B10]' : 'text-slate-50'
                    }`}
                  >
                    {option.label}
                  </p>
                </div>
              </div>

              {isSelected && <CheckCircle2 className="h-7 w-7 shrink-0 text-[#090B10]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
