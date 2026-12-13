interface TopBarProps {
  onNavigateHome: () => void;
  onCreateRoom: () => void;
  onJoinMode: () => void;
}

export function TopBar({ onNavigateHome, onCreateRoom, onJoinMode }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090B10]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 hover:text-amber-300 transition-colors cursor-pointer"
        >
          Vértice Arcade
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          <a
            href="#inicio"
            onClick={onNavigateHome}
            className="hover:text-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Inicio
          </a>
          <a
            href="#como-funciona"
            className="hover:text-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Cómo funciona
          </a>
          <a
            href="#catalogo"
            className="hover:text-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Catálogo
          </a>
          <button
            type="button"
            onClick={onJoinMode}
            className="hover:text-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Unirse con código
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onCreateRoom}
            className="rounded-lg bg-amber-400 px-4 py-2 text-xs sm:text-sm font-semibold text-[#090B10] hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Crear sala
          </button>
        </div>
      </div>
    </header>
  );
}
