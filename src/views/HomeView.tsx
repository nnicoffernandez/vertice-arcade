import { ArrowRight, Gamepad2, Monitor, QrCode, Smartphone, Trophy, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { TopBar } from '../components/TopBar.tsx';
import { useSocketStatus } from '../services/socket.ts';
import { getGameCatalog } from '../shared/gameRegistry.ts';

interface HomeViewProps {
  onCreateRoom: () => void;
  onCreateTournamentRoom?: () => void;
  onOpenJoin: (prefillCode?: string) => void;
  onOpenMultiTestLab?: () => void;
  isCreatingRoom: boolean;
  errorMessage: string | null;
}

export function HomeView({
  onCreateRoom,
  onCreateTournamentRoom,
  onOpenJoin,
  onOpenMultiTestLab,
  isCreatingRoom,
  errorMessage,
}: HomeViewProps) {
  const [quickCode, setQuickCode] = useState('');
  const socketStatus = useSocketStatus();
  const catalog = getGameCatalog();

  const handleQuickJoinSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = quickCode.trim().toUpperCase();
    onOpenJoin(cleaned || undefined);
  };

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-50">
      <TopBar
        onNavigateHome={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onCreateRoom={onCreateRoom}
        onJoinMode={() => onOpenJoin()}
      />

      <main id="inicio">
        <section className="mx-auto max-w-7xl px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-7">
              <p className="text-sm font-medium text-amber-400">
                Plataforma multijugador online · Hasta 8 jugadores por sala
              </p>

              <h1
                className="mt-4 max-w-2xl font-display text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                Tu pantalla es la consola. Cada celular, un mando.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Abrí una sala desde tu computadora, notebook o Smart TV y conectá hasta 8 teléfonos
                por código QR o código de sala para jugar juntos en tiempo real sin instalar
                aplicaciones.
              </p>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-5 max-w-xl rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
                >
                  {errorMessage}
                </div>
              )}

              <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={onCreateRoom}
                  disabled={isCreatingRoom || socketStatus !== 'connected'}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-amber-400 px-6 py-3 text-sm font-semibold text-[#090B10] hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Monitor className="h-4 w-4" />
                  <span>
                    {isCreatingRoom
                      ? 'Creando sala...'
                      : socketStatus !== 'connected'
                        ? 'Conectando con el servidor...'
                        : 'Abrir pantalla principal'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenJoin()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#121620] px-6 py-3 text-sm font-semibold text-slate-100 hover:bg-[#181E2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Smartphone className="h-4 w-4 text-slate-300" />
                  <span>Unirse como jugador</span>
                </button>

                {onCreateTournamentRoom && (
                  <button
                    type="button"
                    onClick={onCreateTournamentRoom}
                    disabled={isCreatingRoom || socketStatus !== 'connected'}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/12 px-5 py-3 text-sm font-semibold text-amber-300 hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trophy className="h-4 w-4" />
                    <span>Torneos</span>
                  </button>
                )}
              </div>

              <form
                onSubmit={handleQuickJoinSubmit}
                className="mt-6 flex max-w-md flex-col gap-2 sm:flex-row"
              >
                <label htmlFor="quick-room-code" className="sr-only">
                  Código de sala
                </label>
                <input
                  id="quick-room-code"
                  type="text"
                  maxLength={5}
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                  placeholder="¿Ya tenés un código? Ej: K7M2P"
                  className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#121620] px-4 py-2.5 font-mono text-sm uppercase tracking-wider text-slate-100 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#181E2B] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#202839] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Entrar</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="lg:col-span-5">
              <div className="flex h-full flex-col justify-between rounded-2xl border border-white/10 bg-[#121620] p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between border-b border-white/10 pb-4">
                    <span className="font-display text-base font-semibold text-slate-100">
                      Arquitectura de sala en vivo
                    </span>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {socketStatus === 'connected'
                        ? 'Servidor listo'
                        : socketStatus === 'connecting'
                          ? 'Conectando...'
                          : 'Sin conexión'}
                    </span>
                  </div>

                  <div className="mt-6 space-y-5">
                    <div className="flex items-start gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
                        <Monitor className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-100">
                          1. Pantalla compartida
                        </p>
                        <p className="mt-1 text-sm text-slate-400">
                          Genera el código de sala, código QR, lista de jugadores y exhibe cada
                          partida.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-400/15 text-sky-400">
                        <QrCode className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-100">
                          2. Ingreso instantáneo por QR
                        </p>
                        <p className="mt-1 text-sm text-slate-400">
                          Cada amigo apunta la cámara de su Android o iPhone y elige su apodo.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-400">
                        <Users className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-100">
                          3. Anfitrión y hasta 8 controles
                        </p>
                        <p className="mt-1 text-sm text-slate-400">
                          El primer jugador asume el rol de anfitrión con traspaso automático si
                          sale de la sala.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-8 border-t border-white/10 pt-5 text-xs text-slate-400">
                  Modos disponibles: partidas rápidas individuales y <strong className="text-amber-300 font-semibold">Torneos multijuego</strong> en la misma sala.
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="como-funciona" className="border-t border-white/10 bg-[#0C0F16]">
          <div className="mx-auto max-w-7xl px-6 py-16">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
              Cómo funciona una partida
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-400 sm:text-base">
              Diseñado para que cualquier grupo empiece a jugar en menos de un minuto desde sus
              propios dispositivos.
            </p>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
                <p className="font-mono text-xs text-amber-400 tabular-nums">01</p>
                <h3 className="mt-2 font-display text-lg font-semibold text-slate-100">
                  Creá una sala en pantalla grande
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Desde la computadora o navegador de tu Smart TV presioná Crear sala para obtener un
                  código único y su código QR.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
                <p className="font-mono text-xs text-amber-400 tabular-nums">02</p>
                <h3 className="mt-2 font-display text-lg font-semibold text-slate-100">
                  Conectá hasta 8 celulares
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Cada jugador escanea el QR o escribe el código de 5 caracteres en el navegador de
                  su teléfono y personaliza su apodo y color.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
                <p className="font-mono text-xs text-amber-400 tabular-nums">03</p>
                <h3 className="mt-2 font-display text-lg font-semibold text-slate-100">
                  Elegí juego y competí
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  El mando táctil de cada celular se adapta automáticamente al título seleccionado en
                  el catálogo de la plataforma.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="catalogo" className="border-t border-white/10">
          <div className="mx-auto max-w-7xl px-6 py-16">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
                  Primeros títulos del catálogo
                </h2>
                <p className="mt-2 max-w-2xl text-sm text-slate-400 sm:text-base">
                  Arquitectura modular lista para incorporar nuevos géneros progresivamente a partir
                  de la Etapa 4.
                </p>
              </div>
              <span className="text-xs text-slate-400 whitespace-nowrap">
                {catalog.length} juegos disponibles en la biblioteca
              </span>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-2">
              {catalog.map((game) => (
                <article
                  key={game.id}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#121620]"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-[#181E2B]">
                    <img
                      src={game.coverImage}
                      alt={game.title}
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#121620] via-[#121620]/20 to-transparent" />
                  </div>

                  <div className="p-6">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-medium text-amber-400">{game.genreLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {game.minPlayers}–{game.maxPlayers} jugadores
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{game.durationLabel}</span>
                    </div>

                    <h3 className="mt-2 font-display text-xl font-bold text-slate-50">
                      {game.title}
                    </h3>

                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      {game.description}
                    </p>

                    <div className="mt-5 flex items-center justify-between gap-4 border-t border-white/10 pt-4 text-xs">
                      <span className="flex items-center gap-1.5 text-slate-400">
                        <Gamepad2 className="h-4 w-4 text-slate-400 shrink-0" />
                        <span>{game.controlSummary}</span>
                      </span>
                      <span className="font-medium text-emerald-300 whitespace-nowrap shrink-0">
                        {game.availability === 'PLAYABLE' ? 'Disponible ahora' : 'Próximamente'}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-[#090B10]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-slate-500 sm:flex-row sm:items-center">
          <span>Vértice Arcade · Plataforma web multijugador online</span>
          <div className="flex flex-wrap items-center gap-4">
            <span>{catalog.length} juegos jugables · Salas online de hasta 8 jugadores</span>
            {onOpenMultiTestLab && (
              <button
                type="button"
                onClick={onOpenMultiTestLab}
                className="text-slate-400 underline decoration-white/20 underline-offset-4 hover:text-amber-300 cursor-pointer"
              >
                Laboratorio multi-cliente
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
