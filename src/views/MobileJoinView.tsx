import { ArrowLeft, Smartphone } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useSocketStatus } from '../services/socket.ts';
import {
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  PLAYER_COLORS,
  ROOM_CODE_LENGTH,
} from '../shared/types.ts';

interface MobileJoinViewProps {
  initialCode?: string;
  isJoining: boolean;
  errorMessage: string | null;
  onJoinRoom: (payload: { code: string; nickname: string; colorId: string }) => void;
  onBack: () => void;
}

export function MobileJoinView({
  initialCode = '',
  isJoining,
  errorMessage,
  onJoinRoom,
  onBack,
}: MobileJoinViewProps) {
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [nickname, setNickname] = useState('');
  const [colorId, setColorId] = useState<string>(PLAYER_COLORS[0].id);
  const [localError, setLocalError] = useState<string | null>(null);
  const socketStatus = useSocketStatus();

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode.toUpperCase());
    }
  }, [initialCode]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanedCode = code.trim().toUpperCase();
    const cleanedNickname = nickname.replace(/\s+/g, ' ').trim();

    if (cleanedCode.length !== ROOM_CODE_LENGTH) {
      setLocalError(`El código de sala debe tener ${ROOM_CODE_LENGTH} caracteres.`);
      return;
    }

    if (cleanedNickname.length < MIN_NICKNAME_LENGTH) {
      setLocalError(`Tu apodo debe tener al menos ${MIN_NICKNAME_LENGTH} caracteres.`);
      return;
    }

    setLocalError(null);
    onJoinRoom({
      code: cleanedCode,
      nickname: cleanedNickname,
      colorId,
    });
  };

  const activeError = localError || errorMessage;

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-50 touch-safe">
      <header className="border-b border-white/10 bg-[#0C0F16]">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] min-w-[44px] items-center gap-2 text-sm font-medium text-slate-300 hover:text-slate-50 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver</span>
          </button>

          <span className="font-display text-base font-bold text-slate-50">Vértice Arcade</span>

          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {socketStatus === 'connected' ? 'En línea' : 'Conectando'}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12 md:items-start">
          <div className="md:col-span-5">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
              Conectá tu mando
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Ingresá el código que aparece en la pantalla principal y elegí cómo querés aparecer
              en la sala.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-white/10 bg-[#121620] p-5 sm:p-6 md:col-span-7"
          >
            {activeError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              >
                {activeError}
              </div>
            )}

            <div>
              <label htmlFor="join-code" className="block text-xs font-medium text-slate-300">
                Código de sala
              </label>
              <input
                id="join-code"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={ROOM_CODE_LENGTH}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="EJ: K7M2P"
                className="mt-2 min-h-[52px] w-full rounded-xl border border-white/15 bg-[#090B10] px-4 py-3 text-center font-mono text-2xl font-bold uppercase tracking-[0.22em] text-amber-400 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="mt-5">
              <label htmlFor="join-nickname" className="block text-xs font-medium text-slate-300">
                Tu apodo en la partida ({MIN_NICKNAME_LENGTH}–{MAX_NICKNAME_LENGTH} caracteres)
              </label>
              <input
                id="join-nickname"
                type="text"
                maxLength={MAX_NICKNAME_LENGTH}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Escribí tu nombre o apodo"
                className="mt-2 min-h-[48px] w-full rounded-xl border border-white/15 bg-[#090B10] px-4 py-3 text-base text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="mt-5">
              <span className="block text-xs font-medium text-slate-300">
                Color e insignia preferidos
              </span>
              <div className="mt-2.5 grid grid-cols-4 gap-2.5">
                {PLAYER_COLORS.map((color) => {
                  const selected = colorId === color.id;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      onClick={() => setColorId(color.id)}
                      className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-transform active:scale-95 cursor-pointer ${
                        selected
                          ? 'border-white ring-2 ring-amber-400'
                          : 'border-white/10 bg-[#090B10] hover:border-white/30'
                      }`}
                      style={selected ? { backgroundColor: color.hex, color: color.textOnColor } : undefined}
                    >
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold"
                        style={
                          selected
                            ? { backgroundColor: 'rgba(9, 11, 16, 0.18)', color: '#090B10' }
                            : { backgroundColor: color.hex, color: color.textOnColor }
                        }
                      >
                        {color.emblem}
                      </span>
                      <span className={selected ? 'text-[#090B10]' : 'text-slate-300'}>
                        {color.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={isJoining || socketStatus !== 'connected'}
              className="mt-6 flex min-h-[52px] w-full items-center justify-center rounded-xl bg-amber-400 px-6 py-3 text-base font-semibold text-[#090B10] hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isJoining
                ? 'Ingresando a la sala...'
                : socketStatus !== 'connected'
                  ? 'Conectando al servidor...'
                  : 'Entrar a la sala'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
