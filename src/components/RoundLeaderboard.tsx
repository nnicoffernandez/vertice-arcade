import { ArrowDown, ArrowRight, ArrowUp, Award, Clock, Crown, Trophy } from 'lucide-react';
import { motion } from 'motion/react';
import { PlayerAvatarBadge } from './PlayerAvatarBadge.tsx';

export interface RoundLeaderboardEntry {
  playerId: string;
  nickname: string;
  colorHex: string;
  emblem: string;
  connected: boolean;
  rank: number;
  rankDelta: number;
  roundPoints: number;
  totalScore: number;
  metaText?: string | null;
}

interface RoundLeaderboardProps {
  title?: string;
  subtitle: string;
  accent: 'amber' | 'violet' | 'emerald';
  entries: readonly RoundLeaderboardEntry[];
  remainingSec: number;
  progressPct: number;
  nextLabel: string;
  countdownPrefix?: string;
  onNextPhase?: () => void;
  highlightPlayerId?: string;
  compact?: boolean;
}

const ACCENT_MAP = {
  amber: {
    subtitle: 'text-amber-400',
    button: 'bg-amber-400 text-[#090B10] hover:bg-amber-300',
    bar: 'bg-amber-400',
    timer: 'border-amber-400/40 bg-amber-400/15 text-amber-300',
    firstBorder: 'border-amber-400/70 bg-[#181E2B]',
    firstText: 'text-amber-400',
    deltaPos: 'text-emerald-300',
  },
  violet: {
    subtitle: 'text-violet-300',
    button: 'bg-violet-500 text-white hover:bg-violet-400',
    bar: 'bg-violet-400',
    timer: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
    firstBorder: 'border-violet-400/70 bg-[#181E2B]',
    firstText: 'text-amber-300',
    deltaPos: 'text-emerald-300',
  },
  emerald: {
    subtitle: 'text-emerald-400',
    button: 'bg-emerald-400 text-[#090B10] hover:bg-emerald-300',
    bar: 'bg-emerald-400',
    timer: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-300',
    firstBorder: 'border-emerald-400/70 bg-[#181E2B]',
    firstText: 'text-amber-300',
    deltaPos: 'text-emerald-300',
  },
} as const;

export function RoundLeaderboard({
  title = 'Clasificación acumulada',
  subtitle,
  accent,
  entries,
  remainingSec,
  progressPct,
  nextLabel,
  countdownPrefix = 'Siguiente en',
  onNextPhase,
  highlightPlayerId,
  compact = false,
}: RoundLeaderboardProps) {
  const palette = ACCENT_MAP[accent];
  const topThree = entries.slice(0, 3);
  const restEntries = entries.slice(3);

  // Orden visual del podio para TV: 2.º - 1.º - 3.º cuando hay 3+ jugadores
  const podiumOrder =
    !compact && topThree.length === 3
      ? [topThree[1], topThree[0], topThree[2]]
      : topThree;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className={`font-mono text-xs font-semibold tabular-nums ${palette.subtitle}`}>
              {subtitle}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-50 sm:text-3xl">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${palette.timer}`}
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span>
                {countdownPrefix} {remainingSec}s
              </span>
            </div>

            {onNextPhase && (
              <button
                type="button"
                onClick={onNextPhase}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap sm:text-sm ${palette.button}`}
              >
                <span>{nextLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[#181E2B]">
          <div
            className={`h-full transition-none ${palette.bar}`}
            style={{ width: `${Math.max(0, Math.min(100, progressPct))}%` }}
          />
        </div>
      </div>

      {/* Podio parcial Top 3 */}
      {topThree.length > 0 && !compact && (
        <div
          className={`grid grid-cols-1 gap-3 items-end ${
            topThree.length === 1
              ? 'md:grid-cols-1 max-w-md mx-auto w-full'
              : topThree.length === 2
                ? 'md:grid-cols-2'
                : 'md:grid-cols-3'
          }`}
        >
          {podiumOrder.map((entry) => {
            const isFirst = entry.rank === 1;
            const isSecond = entry.rank === 2;
            const cardClass = isFirst
              ? `${palette.firstBorder} md:min-h-[178px]`
              : isSecond
                ? 'border-slate-300/35 bg-[#121620] md:min-h-[156px]'
                : 'border-orange-400/35 bg-[#121620] md:min-h-[144px]';
            const rankBadgeClass = isFirst
              ? 'text-amber-400'
              : isSecond
                ? 'text-slate-200'
                : 'text-orange-300';

            return (
              <motion.div
                key={entry.playerId}
                layout
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className={`flex flex-col justify-between rounded-2xl border p-4 ${cardClass} ${
                  entry.connected ? '' : 'opacity-65'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 font-mono text-sm font-bold ${rankBadgeClass}`}>
                    {isFirst ? (
                      <Crown className="h-4 w-4" />
                    ) : isSecond ? (
                      <Trophy className="h-4 w-4" />
                    ) : (
                      <Award className="h-4 w-4" />
                    )}
                    <span>{entry.rank}.º Puesto</span>
                  </span>

                  <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
                    {entry.rankDelta > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-300">
                        <ArrowUp className="h-3.5 w-3.5" />
                        <span>+{entry.rankDelta}</span>
                      </span>
                    )}
                    {entry.rankDelta < 0 && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-rose-300">
                        <ArrowDown className="h-3.5 w-3.5" />
                        <span>{entry.rankDelta}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3 min-w-0">
                  <PlayerAvatarBadge
                    nickname={entry.nickname}
                    colorHex={entry.colorHex}
                    emblem={entry.emblem}
                    size={isFirst ? 'md' : 'sm'}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg font-bold text-slate-50">
                      {entry.nickname}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {!entry.connected
                        ? 'Desconectado'
                        : entry.metaText
                          ? entry.metaText
                          : 'En juego'}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-white/10 pt-2.5">
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      entry.roundPoints > 0 ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                  >
                    +{entry.roundPoints.toLocaleString('es-AR')} ronda
                  </span>
                  <span className={`font-mono text-xl font-bold tabular-nums ${rankBadgeClass}`}>
                    {entry.totalScore.toLocaleString('es-AR')} pts
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Resto de jugadores (#4 a #8 en TV, o todos en móvil compacto) */}
      {(compact ? entries : restEntries).length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121620]">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs font-semibold text-slate-400">
            <span>{compact ? 'Clasificación general' : 'Posiciones siguientes'}</span>
            <span className="font-mono tabular-nums">
              {entries.length} {entries.length === 1 ? 'jugador' : 'jugadores'}
            </span>
          </div>

          <div className="divide-y divide-white/10">
            {(compact ? entries : restEntries).map((entry) => {
              const isSelf = highlightPlayerId === entry.playerId;
              const rankText =
                entry.rank === 1
                  ? 'text-amber-400'
                  : entry.rank === 2
                    ? 'text-slate-200'
                    : entry.rank === 3
                      ? 'text-orange-300'
                      : 'text-slate-400';

              return (
                <motion.div
                  key={entry.playerId}
                  layout
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                  className={`flex items-center justify-between gap-3 px-4 py-2.5 ${
                    isSelf ? 'bg-white/[0.06]' : ''
                  } ${entry.connected ? '' : 'opacity-65'}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-7 font-mono text-sm font-bold tabular-nums shrink-0 ${rankText}`}>
                      {entry.rank}.º
                    </span>
                    <PlayerAvatarBadge
                      nickname={entry.nickname}
                      colorHex={entry.colorHex}
                      emblem={entry.emblem}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-100">
                          {entry.nickname}
                          {isSelf ? ' (Vos)' : ''}
                        </p>
                        {entry.rankDelta > 0 && (
                          <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-emerald-300 shrink-0">
                            <ArrowUp className="h-3 w-3" />+{entry.rankDelta}
                          </span>
                        )}
                        {entry.rankDelta < 0 && (
                          <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-rose-300 shrink-0">
                            <ArrowDown className="h-3 w-3" />
                            {entry.rankDelta}
                          </span>
                        )}
                      </div>
                      {(entry.metaText || !entry.connected) && (
                        <p className="truncate text-[11px] text-slate-400">
                          {!entry.connected ? 'Desconectado' : entry.metaText}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-base font-bold text-slate-50 tabular-nums">
                      {entry.totalScore.toLocaleString('es-AR')} pts
                    </p>
                    <p
                      className={`font-mono text-[11px] font-semibold tabular-nums ${
                        entry.roundPoints > 0 ? 'text-emerald-300' : 'text-slate-500'
                      }`}
                    >
                      +{entry.roundPoints.toLocaleString('es-AR')} ronda
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
