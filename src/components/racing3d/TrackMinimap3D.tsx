import { useMemo } from 'react';
import { getRacing3DTrackById } from '../../shared/racing3d/tracks.ts';
import type { Racing3DCarSnapshot, Racing3DTrackId } from '../../shared/racing3d/types.ts';

interface TrackMinimap3DProps {
  trackId: Racing3DTrackId;
  cars: readonly Racing3DCarSnapshot[];
  compact?: boolean;
}

export function TrackMinimap3D({ trackId, cars, compact = false }: TrackMinimap3DProps) {
  const track = getRacing3DTrackById(trackId);

  const proj = useMemo(() => {
    const pad = 16;
    const minX = track.boundsMinX - pad;
    const maxX = track.boundsMaxX + pad;
    const minZ = track.boundsMinZ - pad;
    const maxZ = track.boundsMaxZ + pad;
    const spanX = Math.max(10, maxX - minX);
    const spanZ = Math.max(10, maxZ - minZ);
    const w = 220;
    const h = 160;
    const scale = Math.min((w - 24) / spanX, (h - 24) / spanZ);
    const offX = (w - spanX * scale) * 0.5;
    const offZ = (h - spanZ * scale) * 0.5;

    const toSvg = (wx: number, wz: number): [number, number] => [
      offX + (wx - minX) * scale,
      offZ + (wz - minZ) * scale,
    ];

    const pts = track.samples
      .filter((_, i) => i % 3 === 0)
      .map((s) => {
        const [sx, sy] = toSvg(s.x, s.z);
        return `${sx.toFixed(1)},${sy.toFixed(1)}`;
      })
      .join(' ');

    const startSample = track.samples[0];
    const [startX, startY] = toSvg(startSample.x, startSample.z);

    return { w, h, pts, startX, startY, toSvg };
  }, [track]);

  return (
    <svg
      viewBox={`0 0 ${proj.w} ${proj.h}`}
      className={compact ? 'w-full h-full max-h-[150px]' : 'w-full h-full'}
      aria-label={`Minimapa de ${track.name}`}
    >
      <polygon
        points={proj.pts}
        fill="none"
        stroke="rgba(15, 23, 42, 0.9)"
        strokeWidth="12"
        strokeLinejoin="round"
      />
      <polygon
        points={proj.pts}
        fill="none"
        stroke="rgba(148, 163, 184, 0.55)"
        strokeWidth="6.5"
        strokeLinejoin="round"
      />
      <circle cx={proj.startX} cy={proj.startY} r="4.5" fill="#F8FAFC" stroke="#090B10" strokeWidth="1.5" />
      {cars.map((car) => {
        const [cx, cy] = proj.toSvg(car.x, car.z);
        return (
          <g key={car.playerId}>
            <circle
              cx={cx}
              cy={cy}
              r={car.rank === 1 ? 6 : 4.8}
              fill={car.colorHex}
              stroke="#090B10"
              strokeWidth="1.8"
            />
          </g>
        );
      })}
    </svg>
  );
}
