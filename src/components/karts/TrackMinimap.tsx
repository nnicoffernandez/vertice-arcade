import { useEffect, useRef } from 'react';
import { getKartTrackById } from '../../shared/karts/tracks.ts';
import type { KartEntitySnapshot, KartTrackId } from '../../shared/karts/types.ts';

interface TrackMinimapProps {
  trackId: KartTrackId;
  karts?: readonly KartEntitySnapshot[];
  width?: number;
  height?: number;
  className?: string;
}

export function TrackMinimap({
  trackId,
  karts = [],
  width = 210,
  height = 144,
  className = '',
}: TrackMinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const track = getKartTrackById(trackId);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const pad = 12;
    const sx = (width - pad * 2) / track.worldWidth;
    const sy = (height - pad * 2) / track.worldHeight;
    const scale = Math.min(sx, sy);
    const offsetX = (width - track.worldWidth * scale) / 2;
    const offsetY = (height - track.worldHeight * scale) / 2;

    const mapX = (wx: number) => offsetX + wx * scale;
    const mapY = (wy: number) => offsetY + wy * scale;

    // Atajos
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const sc of track.shortcuts) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      sc.samples.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(mapX(p.x), mapY(p.y));
        else ctx.lineTo(mapX(p.x), mapY(p.y));
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Trazo principal
    ctx.strokeStyle = track.palette.accentHex;
    ctx.lineWidth = 7;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    track.samples.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(mapX(p.x), mapY(p.y));
      else ctx.lineTo(mapX(p.x), mapY(p.y));
    });
    ctx.closePath();
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Marca de largada
    const start = track.samples[0];
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(mapX(start.x), mapY(start.y), 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Corredores en vivo
    for (const kart of karts) {
      const kx = mapX(kart.x);
      const ky = mapY(kart.y);
      ctx.fillStyle = '#090B10';
      ctx.beginPath();
      ctx.arc(kx, ky, kart.rank === 1 ? 6.5 : 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = kart.kartColorHex;
      ctx.beginPath();
      ctx.arc(kx, ky, kart.rank === 1 ? 5 : 3.8, 0, Math.PI * 2);
      ctx.fill();

      if (kart.rank === 1) {
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }, [trackId, karts, width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${width}px`, height: `${height}px` }}
      className={className}
    />
  );
}
