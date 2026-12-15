import { useEffect, useRef } from 'react';
import {
  drawAnimalPortrait,
  drawKartComposite,
  type DriverMood,
} from '../../game/karts/kartArtRenderer.ts';
import type { KartCharacterId, KartColorId, KartVehicleId } from '../../shared/karts/types.ts';

interface KartCompositeCanvasProps {
  vehicleId: KartVehicleId;
  characterId: KartCharacterId;
  colorId: KartColorId;
  width?: number;
  height?: number;
  scale?: number;
  steer?: number;
  mood?: DriverMood;
  animate?: boolean;
  className?: string;
}

export function KartCompositeCanvas({
  vehicleId,
  characterId,
  colorId,
  width = 160,
  height = 104,
  scale = 1.48,
  steer = 0,
  mood = 'normal',
  animate = true,
  className = '',
}: KartCompositeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    let rafId = 0;
    const start = performance.now();

    const renderFrame = (now: number) => {
      const tSec = (now - start) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      drawKartComposite(ctx, {
        vehicleId,
        characterId,
        colorId,
        steer: animate && steer === 0 ? Math.sin(tSec * 2.2) * 0.35 : steer,
        throttle: animate,
        speedRatio: animate ? 0.85 : 0.15,
        mood,
        timeSec: tSec,
        withShadow: true,
      });
      ctx.restore();

      if (animate) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [vehicleId, characterId, colorId, width, height, scale, steer, mood, animate]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${width}px`, height: `${height}px` }}
      className={className}
    />
  );
}

interface AnimalPortraitCanvasProps {
  characterId: KartCharacterId;
  size?: number;
  mood?: DriverMood;
  className?: string;
}

export function AnimalPortraitCanvas({
  characterId,
  size = 56,
  mood = 'normal',
  className = '',
}: AnimalPortraitCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawAnimalPortrait(ctx, characterId, size, mood);
  }, [characterId, size, mood]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${size}px`, height: `${size}px` }}
      className={className}
    />
  );
}
