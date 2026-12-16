import * as THREE from 'three';
import type { Racing3DSurfaceType } from '../../shared/racing3d/types.ts';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo crear contexto 2D para textura procedural.');
  }
  return [canvas, ctx];
}

export function getRoadSurfaceTexture(
  surface: Racing3DSurfaceType,
  asphaltHex: string,
  stripeHex: string,
): THREE.CanvasTexture {
  const key = `road-${surface}-${asphaltHex}-${stripeHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = asphaltHex;
  ctx.fillRect(0, 0, 512, 512);

  // Grano sutil de asfalto/tierra agrupado en 6 cubetas para evitar 3800 cambios de estilo
  const grainBuckets: string[] = [
    'rgba(0,0,0,0.075)',
    'rgba(0,0,0,0.05)',
    'rgba(0,0,0,0.025)',
    'rgba(255,255,255,0.018)',
    'rgba(255,255,255,0.036)',
    'rgba(255,255,255,0.054)',
  ];
  for (let b = 0; b < 6; b += 1) {
    ctx.fillStyle = grainBuckets[b];
    for (let i = b; i < 3800; i += 7) {
      const x = (i * 97) % 512;
      const y = (i * 233) % 512;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Líneas de borde laterales
  ctx.fillStyle = stripeHex;
  ctx.globalAlpha = surface === 'neon_grid' ? 0.92 : 0.72;
  ctx.fillRect(14, 0, 8, 512);
  ctx.fillRect(490, 0, 8, 512);

  // Línea central discontinua o guía neón
  ctx.globalAlpha = surface === 'neon_grid' ? 0.85 : 0.52;
  ctx.fillRect(252, 28, 8, 200);
  ctx.fillRect(252, 284, 8, 200);

  if (surface === 'neon_grid') {
    ctx.globalAlpha = 0.25;
    ctx.fillRect(128, 0, 3, 512);
    ctx.fillRect(381, 0, 3, 512);
    ctx.fillRect(0, 254, 512, 4);
  } else if (surface === 'coast_stone') {
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    for (let y = 0; y < 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  } else if (surface === 'snow_asphalt') {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, 0, 36, 512);
    ctx.fillRect(476, 0, 36, 512);
  } else if (surface === 'dirt' || surface === 'sand') {
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = surface === 'sand' ? '#FDE68A' : '#78350F';
    for (let x = 32; x < 480; x += 48) {
      ctx.fillRect(x, 0, 4, 512);
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

export function getCurbTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const key = `curb-${primaryHex}-${secondaryHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(64, 256);
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = secondaryHex;
  ctx.fillRect(0, 128, 64, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

export function getCheckeredBannerTexture(): THREE.CanvasTexture {
  const key = 'checkered-banner';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(512, 128);
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#F8FAFC' : '#090B10';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

export function getBoostPadTexture(accentHex: string): THREE.CanvasTexture {
  const key = `boost-${accentHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#090B10';
  ctx.fillRect(0, 0, 256, 512);

  // Tres chevrones luminosos apuntando hacia adelante (+V)
  const colors = ['#38BDF8', accentHex, '#FACC15'];
  for (let i = 0; i < 3; i += 1) {
    const cy = 95 + i * 155;
    ctx.strokeStyle = colors[i % colors.length];
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(36, cy + 56);
    ctx.lineTo(128, cy - 26);
    ctx.lineTo(220, cy + 56);
    ctx.stroke();
  }

  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 496);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getRampTexture(): THREE.CanvasTexture {
  const key = 'ramp-chevron';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#F59E0B';
  for (let y = 16; y < 240; y += 58) {
    ctx.beginPath();
    ctx.moveTo(28, y + 34);
    ctx.lineTo(128, y);
    ctx.lineTo(228, y + 34);
    ctx.lineTo(228, y + 50);
    ctx.lineTo(128, y + 16);
    ctx.lineTo(28, y + 50);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getGroundTexture(groundHex: string, accentHex: string): THREE.CanvasTexture {
  const key = `ground-${groundHex}-${accentHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = groundHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 240; i += 1) {
    const x = (i * 53) % 256;
    const y = (i * 113) % 256;
    const size = 4 + (i % 10);
    ctx.fillRect(x, y, size, size);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  textureCache.set(key, tex);
  return tex;
}

export function getSoftSmokeTexture(): THREE.CanvasTexture {
  const key = 'soft-smoke-particle';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.45, 'rgba(241,245,249,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getSkyDomeTexture(topHex: string, horizonHex: string, isNight: boolean): THREE.CanvasTexture {
  const key = `sky-${topHex}-${horizonHex}-${isNight ? 'n' : 'd'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.58, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (isNight) {
    ctx.fillStyle = '#F8FAFC';
    for (let i = 0; i < 140; i += 1) {
      const x = (i * 197) % 512;
      const y = (i * 89) % 135;
      const r = (i % 3 === 0 ? 1.6 : 0.9);
      ctx.globalAlpha = 0.4 + (i % 5) * 0.12;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    // Nubes estilizadas limpias en banda superior
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 14; i += 1) {
      const cx = (i * 79 + 20) % 512;
      const cy = 60 + (i % 4) * 18;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 34 + (i % 3) * 12, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getNumberDecalTexture(numText: string): THREE.CanvasTexture {
  const key = `number-decal-${numText}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 58px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numText, 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getCascadeStreamTexture(isLava: boolean): THREE.CanvasTexture {
  const key = `cascade-stream-${isLava ? 'lava' : 'water'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = isLava ? '#C2410C' : '#0284C7';
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 42; i += 1) {
    const x = (i * 29) % 120;
    const y = (i * 53) % 240;
    const w = 4 + (i % 6);
    const h = 36 + (i % 4) * 24;
    ctx.fillStyle = isLava
      ? i % 3 === 0
        ? 'rgba(254, 240, 138, 0.85)'
        : 'rgba(249, 115, 22, 0.72)'
      : i % 3 === 0
        ? 'rgba(248, 250, 252, 0.85)'
        : 'rgba(125, 211, 252, 0.65)';
    ctx.fillRect(x, y, w, h);
    if (y + h > 256) {
      ctx.fillRect(x, y - 256, w, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  textureCache.set(key, tex);
  return tex;
}

export function prewarmSharedRacingTextures(params: {
  surface: Racing3DSurfaceType;
  asphaltHex: string;
  asphaltStripeHex: string;
  curbPrimaryHex: string;
  curbSecondaryHex: string;
  groundHex: string;
  groundAccentHex: string;
  skyTopHex: string;
  skyHorizonHex: string;
  isNight: boolean;
  accentHex: string;
}): void {
  if (typeof document === 'undefined') return;
  getRoadSurfaceTexture(params.surface, params.asphaltHex, params.asphaltStripeHex);
  getCurbTexture(params.curbPrimaryHex, params.curbSecondaryHex);
  getGroundTexture(params.groundHex, params.groundAccentHex);
  getSkyDomeTexture(params.skyTopHex, params.skyHorizonHex, params.isNight);
  getBoostPadTexture(params.accentHex);
  getCheckeredBannerTexture();
  getRampTexture();
}

