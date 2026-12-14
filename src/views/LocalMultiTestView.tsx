import { ArrowLeft, Monitor, Plus, RotateCcw, Smartphone, Trash2 } from 'lucide-react';
import { useState } from 'react';

interface LocalMultiTestViewProps {
  onExit: () => void;
}

export function LocalMultiTestView({ onExit }: LocalMultiTestViewProps) {
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [appliedCode, setAppliedCode] = useState('');
  const [clientCount, setClientCount] = useState(2);
  const [tvVersion, setTvVersion] = useState(1);

  const clientUrl = (index: number) => {
    const params = new URLSearchParams();
    params.set('ephemeral', '1');
    params.set('clientSlot', String(index + 1));
    if (appliedCode) {
      params.set('join', appliedCode);
    }
    return `/?${params.toString()}`;
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-50 flex flex-col">
      <header className="border-b border-white/10 bg-[#0C0F16] px-4 py-3">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-3 text-xs font-semibold text-slate-200 hover:border-white/30 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Volver</span>
            </button>
            <div>
              <h1 className="font-display text-base font-bold text-slate-50">
                Laboratorio Multi-Cliente Real (hasta 8 jugadores)
              </h1>
              <p className="text-[11px] text-slate-400">
                Cada panel ejecuta una conexión Socket.IO independiente en modo aislado (?ephemeral=1).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedCode(roomCodeInput.trim().toUpperCase());
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                maxLength={5}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="Código sala (ej. K7M2P)"
                className="min-h-[38px] w-40 rounded-lg border border-white/15 bg-[#121620] px-3 font-mono text-xs uppercase text-slate-100 placeholder:font-sans placeholder:normal-case placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-amber-400 px-3 text-xs font-bold text-[#090B10] hover:bg-amber-300 cursor-pointer"
              >
                Cargar código en controles
              </button>
            </form>

            <button
              type="button"
              disabled={clientCount >= 8}
              onClick={() => setClientCount((c) => Math.min(8, c + 1))}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 bg-[#121620] px-3 text-xs font-semibold text-slate-200 hover:border-amber-400/50 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Agregar jugador ({clientCount}/8)</span>
            </button>

            <button
              type="button"
              disabled={clientCount <= 1}
              onClick={() => setClientCount((c) => Math.max(1, c - 1))}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 bg-[#121620] px-2.5 text-xs font-semibold text-slate-300 hover:border-rose-400/40 disabled:opacity-40 cursor-pointer"
              title="Quitar último panel de jugador"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setTvVersion((v) => v + 1)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 bg-[#121620] px-3 text-xs font-semibold text-slate-300 hover:border-white/30 cursor-pointer"
              title="Reiniciar pantalla TV"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reiniciar TV</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 p-4">
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0C0F16]">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-2 font-semibold">
              <Monitor className="h-4 w-4 text-amber-400" />
              <span>Pantalla principal (PC / Smart TV) — Creá la sala acá y copiá el código arriba</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400">Cliente TV real</span>
          </div>
          <iframe
            key={`tv-${tvVersion}`}
            title="Pantalla Principal TV"
            src="/?ephemeral=1"
            className="h-[520px] w-full bg-[#090B10]"
          />
        </section>

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: clientCount }).map((_, idx) => (
            <div
              key={`client-${idx}-${appliedCode}`}
              className="overflow-hidden rounded-2xl border border-white/10 bg-[#0C0F16]"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <Smartphone className="h-4 w-4 text-sky-400" />
                  <span>Celular #{idx + 1}</span>
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {appliedCode ? `Pre-cargado: ${appliedCode}` : 'Ingresar código manual'}
                </span>
              </div>
              <iframe
                title={`Cliente Móvil ${idx + 1}`}
                src={clientUrl(idx)}
                className="h-[360px] w-full bg-[#090B10]"
              />
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
