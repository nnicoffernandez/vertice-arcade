import { ArrowLeft, Vibrate, VolumeX, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { supportsHaptics } from '../../services/haptics.ts';
import type {
  ControlInputPayload,
  ControlSchema,
  PlayerControlSnapshot,
} from '../../shared/controlSchemas.ts';
import type { Player } from '../../shared/types.ts';
import { PlayerAvatarBadge } from '../PlayerAvatarBadge.tsx';
import { ActionPadController } from './ActionPadController.tsx';
import { KartController } from './KartController.tsx';
import { TriviaController } from './TriviaController.tsx';

interface ControlRendererProps {
  schema: ControlSchema;
  roomCode: string;
  currentPlayer: Player;
  snapshot?: PlayerControlSnapshot;
  isConnected: boolean;
  onSendInput: (payload: ControlInputPayload) => void;
  onExitToLobby?: () => void;
}

export function ControlRenderer({
  schema,
  roomCode,
  currentPlayer,
  snapshot,
  isConnected,
  onSendInput,
  onExitToLobby,
}: ControlRendererProps) {
  const [hapticsEnabled, setHapticsEnabled] = useState(schema.hapticsEnabledByDefault);
  const hasVibrationApi = supportsHaptics();

  return (
    <div className="flex min-h-screen flex-col bg-[#090B10] text-slate-50 touch-none select-none">
      {/* Cabecera compacta <= 12% del alto visible */}
      <header className="border-b border-white/10 bg-[#0C0F16]">
        <div className="mx-auto flex h-13 max-w-5xl items-center justify-between gap-3 px-3 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <PlayerAvatarBadge
              nickname={currentPlayer.nickname}
              colorHex={currentPlayer.colorHex}
              emblem={currentPlayer.emblem}
              size="sm"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-100">
                {currentPlayer.nickname}
              </p>
              <p className="font-mono text-[11px] text-amber-400 tabular-nums">
                Sala {roomCode} · {schema.title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isConnected && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 text-[11px] text-amber-200">
                <WifiOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reconectando...</span>
              </span>
            )}

            {hasVibrationApi && (
              <button
                type="button"
                onClick={() => setHapticsEnabled((prev) => !prev)}
                aria-label={hapticsEnabled ? 'Desactivar vibración' : 'Activar vibración'}
                title={hapticsEnabled ? 'Vibración activada' : 'Vibración silenciada'}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  hapticsEnabled
                    ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                    : 'border-white/15 bg-[#121620] text-slate-400'
                }`}
              >
                {hapticsEnabled ? (
                  <Vibrate className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">
                  {hapticsEnabled ? 'Vibración' : 'Sin vibración'}
                </span>
              </button>
            )}

            {currentPlayer.isHost && onExitToLobby && (
              <button
                type="button"
                onClick={onExitToLobby}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#121620] px-3 py-1 text-xs font-semibold text-slate-200 hover:border-white/30 cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Volver al lobby</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col">
        {schema.layout === 'KART_HORIZONTAL' && (
          <KartController
            accentHex={currentPlayer.colorHex}
            hapticsEnabled={hapticsEnabled}
            snapshot={snapshot}
            onSendInput={onSendInput}
          />
        )}

        {schema.layout === 'TRIVIA_OPTIONS' && (
          <TriviaController
            schema={schema}
            hapticsEnabled={hapticsEnabled}
            snapshot={snapshot}
            onSendInput={onSendInput}
          />
        )}

        {schema.layout === 'ACTION_COMBAT' && (
          <ActionPadController
            accentHex={currentPlayer.colorHex}
            hapticsEnabled={hapticsEnabled}
            snapshot={snapshot}
            onSendInput={onSendInput}
          />
        )}
      </main>
    </div>
  );
}
