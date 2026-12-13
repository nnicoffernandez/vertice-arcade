interface PlayerAvatarBadgeProps {
  nickname: string;
  colorHex: string;
  emblem: string;
  size?: 'sm' | 'md' | 'lg';
}

export function PlayerAvatarBadge({
  nickname,
  colorHex,
  emblem,
  size = 'md',
}: PlayerAvatarBadgeProps) {
  const initial = nickname.trim().charAt(0).toUpperCase() || '?';

  const dimensions =
    size === 'lg'
      ? 'h-14 w-14 text-lg'
      : size === 'sm'
        ? 'h-9 w-9 text-sm'
        : 'h-11 w-11 text-base';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-xl font-display font-bold text-[#090B10] ${dimensions}`}
      style={{ backgroundColor: colorHex }}
      aria-hidden="true"
    >
      <span>{initial}</span>
      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-md border border-[#121620] bg-[#090B10] text-[10px] leading-none text-slate-100">
        {emblem}
      </span>
    </div>
  );
}
