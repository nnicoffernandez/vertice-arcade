import { Compass, Globe, Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDistanceKm } from '../../shared/geo/catalog.ts';
import type { GeoPlayerAnswerReveal, GeoPromptKind } from '../../shared/geo/types.ts';
import {
  getWorldBorderLines,
  getWorldMapFeatures,
  latToNormY,
  lonToNormX,
  normXToLon,
  normYToLat,
} from './worldMapAtlas.ts';

const POLITICAL_PALETTE = [
  '#1F3A4D',
  '#224943',
  '#2B3F5E',
  '#32473A',
  '#274454',
  '#364159',
] as const;

const OCEAN_BG = '#071323';
const ANTARCTICA_FILL = '#132236';
const BORDER_STROKE_LOW = 'rgba(148, 163, 184, 0.48)';
const BORDER_STROKE_HIGH = 'rgba(203, 213, 225, 0.72)';

interface CameraState {
  centerX: number; // 0..1 (horizontalmente cíclico)
  centerY: number; // 0.08..0.88
  zoom: number; // 1..180
}

const DEFAULT_CAMERA: CameraState = {
  centerX: 0.515,
  centerY: 0.455,
  zoom: 1,
};

interface PointerTrack {
  x: number;
  y: number;
  downX: number;
  downY: number;
  movedPx: number;
}

export interface InteractiveWorldMapProps {
  mode: 'controller' | 'tv';
  disabled?: boolean;
  /** Pin propio en modo controlador */
  myPin?: { lat: number; lon: number; confirmed: boolean } | null;
  playerColorHex?: string;
  playerEmblem?: string;
  onSelectLocation?: (lat: number, lon: number) => void;
  /** Props de revelación para TV o resumen */
  revealActive?: boolean;
  revealStartedAt?: number;
  targetKind?: GeoPromptKind;
  targetName?: string;
  targetLat?: number | null;
  targetLon?: number | null;
  targetIsoId?: string | null;
  roundResults?: readonly GeoPlayerAnswerReveal[];
  tvFraming?: 'auto' | 'world';
  onToggleTvFraming?: () => void;
  className?: string;
}

function clampCamera(cam: CameraState): CameraState {
  const zoom = Math.max(1, Math.min(180, cam.zoom));
  const centerX = ((cam.centerX % 1) + 1) % 1;
  const centerY = Math.max(0.08, Math.min(0.88, cam.centerY));
  return { centerX, centerY, zoom };
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) ** 3;
}

export function InteractiveWorldMap({
  mode,
  disabled = false,
  myPin = null,
  playerColorHex = '#F59E0B',
  playerEmblem = '▲',
  onSelectLocation,
  revealActive = false,
  revealStartedAt = 0,
  targetKind = 'city',
  targetName,
  targetLat = null,
  targetLon = null,
  targetIsoId = null,
  roundResults = [],
  tvFraming = 'auto',
  onToggleTvFraming,
  className = '',
}: InteractiveWorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const features = useMemo(() => getWorldMapFeatures(), []);
  const borderLines = useMemo(() => getWorldBorderLines(), []);

  const cameraRef = useRef<CameraState>({ ...DEFAULT_CAMERA });
  const targetCameraRef = useRef<CameraState | null>(null);
  const pointersRef = useRef<Map<number, PointerTrack>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const pinchSessionActiveRef = useRef(false);
  const [zoomLevelDisplay, setZoomLevelDisplay] = useState(1);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 480 });

  const getWorldBaseWidth = useCallback((w: number, h: number) => {
    // Ajuste equilibrado para ver todos los continentes completos tanto en vertical como en panorámico
    return Math.max(w * 0.98, h * 1.32);
  }, []);

  // Calcular cámara óptima para TV cuando comienza la revelación
  const computeTvTargetCamera = useCallback((): CameraState => {
    if (!revealActive || tvFraming === 'world' || targetLat === null || targetLon === null) {
      return { ...DEFAULT_CAMERA };
    }

    const tX = lonToNormX(targetLon);
    const tY = latToNormY(targetLat);

    // Recolectar puntos para encuadrar objetivo + pines cercanos sin alejar innecesariamente
    const xs: number[] = [tX];
    const ys: number[] = [tY];

    if (targetKind === 'country' && targetIsoId) {
      const targetFeature = features.find((f) => f.isoNumericId === targetIsoId);
      if (targetFeature) {
        xs.push(targetFeature.bbox.minX, targetFeature.bbox.maxX);
        ys.push(targetFeature.bbox.minY, targetFeature.bbox.maxY);
      }
    }

    for (const res of roundResults) {
      if (res.answered && res.guessLat !== null && res.guessLon !== null) {
        // Ajustar wrap horizontal relativo a tX
        let gx = lonToNormX(res.guessLon);
        while (gx - tX > 0.5) gx -= 1;
        while (gx - tX < -0.5) gx += 1;
        xs.push(gx);
        ys.push(latToNormY(res.guessLat));
      }
    }

    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const spanX = Math.max(0.035, maxX - minX);
    const spanY = Math.max(0.035, maxY - minY);

    // Si los jugadores pincharon por todo el planeta, mantener contexto mundial/hemisférico cómodo
    const baseW = getWorldBaseWidth(canvasSize.width, canvasSize.height);
    const fitZoomX = (canvasSize.width * 0.68) / (spanX * baseW);
    const fitZoomY = (canvasSize.height * 0.68) / (spanY * baseW);
    const desiredZoom = Math.max(1, Math.min(8.5, Math.min(fitZoomX, fitZoomY)));

    return clampCamera({
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      zoom: desiredZoom,
    });
  }, [
    revealActive,
    tvFraming,
    targetLat,
    targetLon,
    targetKind,
    targetIsoId,
    features,
    roundResults,
    getWorldBaseWidth,
    canvasSize.width,
    canvasSize.height,
  ]);

  useEffect(() => {
    if (mode === 'tv') {
      targetCameraRef.current = computeTvTargetCamera();
    }
  }, [mode, computeTvTargetCamera]);

  // Resetear cámara al comenzar una nueva ronda en el controlador si el usuario vuelve a zoom 1
  const resetView = useCallback(() => {
    const next = { ...DEFAULT_CAMERA };
    cameraRef.current = next;
    targetCameraRef.current = null;
    setZoomLevelDisplay(1);
  }, []);

  const zoomAtPoint = useCallback(
    (factor: number, clientX?: number, clientY?: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const py = clientY !== undefined ? clientY - rect.top : rect.height / 2;

      const cam = cameraRef.current;
      const baseW = getWorldBaseWidth(rect.width, rect.height);
      const oldScale = baseW * cam.zoom;

      const anchorNormX = cam.centerX + (px - rect.width / 2) / oldScale;
      const anchorNormY = cam.centerY + (py - rect.height / 2) / oldScale;

      const nextZoom = Math.max(1, Math.min(180, cam.zoom * factor));
      const newScale = baseW * nextZoom;

      const nextCam = clampCamera({
        centerX: anchorNormX - (px - rect.width / 2) / newScale,
        centerY: anchorNormY - (py - rect.height / 2) / newScale,
        zoom: nextZoom,
      });

      cameraRef.current = nextCam;
      targetCameraRef.current = null;
      setZoomLevelDisplay(Math.round(nextCam.zoom * 10) / 10);
    },
    [getWorldBaseWidth],
  );

  // Observar tamaño real del contenedor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Bucle de renderizado 60fps en Canvas2D
  useEffect(() => {
    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = canvasSize.width;
      const height = canvasSize.height;
      const targetPixelW = Math.round(width * dpr);
      const targetPixelH = Math.round(height * dpr);
      if (canvas.width !== targetPixelW || canvas.height !== targetPixelH) {
        canvas.width = targetPixelW;
        canvas.height = targetPixelH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(render);
        return;
      }

      // Animar suavemente cámara en modo TV si hay objetivo de encuadre
      if (mode === 'tv' && targetCameraRef.current) {
        const tgt = targetCameraRef.current;
        const cur = cameraRef.current;
        let dx = tgt.centerX - cur.centerX;
        if (dx > 0.5) dx -= 1;
        if (dx < -0.5) dx += 1;
        const dy = tgt.centerY - cur.centerY;
        const dz = tgt.zoom - cur.zoom;
        if (Math.abs(dx) < 0.0004 && Math.abs(dy) < 0.0004 && Math.abs(dz) < 0.01) {
          cameraRef.current = { ...tgt };
          targetCameraRef.current = null;
        } else {
          cameraRef.current = clampCamera({
            centerX: cur.centerX + dx * 0.085,
            centerY: cur.centerY + dy * 0.085,
            zoom: cur.zoom + dz * 0.085,
          });
        }
      }

      const cam = cameraRef.current;
      const baseW = getWorldBaseWidth(width, height);
      const worldScale = baseW * cam.zoom;
      const halfW = width / 2;
      const halfH = height / 2;

      const worldToScreenX = (nx: number, wrapShift = 0) =>
        (nx + wrapShift - cam.centerX) * worldScale + halfW;
      const worldToScreenY = (ny: number) => (ny - cam.centerY) * worldScale + halfH;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = OCEAN_BG;
      ctx.fillRect(0, 0, width, height);

      // Retícula geográfica sutil (paralelos y meridianos cada 30°, ecuador y trópicos)
      ctx.save();
      ctx.lineWidth = 1;
      for (let lon = -150; lon <= 180; lon += 30) {
        const nx = lonToNormX(lon);
        for (const shift of [-1, 0, 1]) {
          const sx = worldToScreenX(nx, shift);
          if (sx < -2 || sx > width + 2) continue;
          ctx.strokeStyle =
            lon === 0 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(148, 163, 184, 0.07)';
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx, height);
          ctx.stroke();
        }
      }
      for (const lat of [-60, -30, -23.43, 0, 23.43, 30, 60]) {
        const sy = worldToScreenY(latToNormY(lat));
        if (sy < -2 || sy > height + 2) continue;
        ctx.strokeStyle =
          lat === 0
            ? 'rgba(245, 158, 11, 0.16)'
            : Math.abs(lat) === 23.43
              ? 'rgba(56, 189, 248, 0.09)'
              : 'rgba(148, 163, 184, 0.07)';
        if (Math.abs(lat) === 23.43) {
          ctx.setLineDash([4, 6]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      // Tiempo de animación progresiva en revelación TV
      const now = Date.now();
      const elapsedMs = revealActive ? Math.max(0, now - revealStartedAt) : 0;
      const pinsAnimT = revealActive ? easeOutCubic(Math.min(1, elapsedMs / 750)) : 1;
      const targetRevealT = revealActive
        ? easeOutCubic(Math.max(0, Math.min(1, (elapsedMs - 800) / 850)))
        : 0;
      const linesRevealT = revealActive
        ? easeOutCubic(Math.max(0, Math.min(1, (elapsedMs - 1700) / 1150)))
        : 0;

      // Visibilidad de límites en pantalla normalizados
      const viewMinX = cam.centerX - halfW / worldScale - 0.02;
      const viewMaxX = cam.centerX + halfW / worldScale + 0.02;
      const viewMinY = cam.centerY - halfH / worldScale - 0.02;
      const viewMaxY = cam.centerY + halfH / worldScale + 0.02;

      const wrapOffsets = [-1, 0, 1];
      const minStepSq = cam.zoom < 4 ? 0.5 : cam.zoom < 18 ? 0.2 : 0;

      // 1. Pasada de relleno de países (preservando microestados e islas pequeñas sin diezmado)
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      let targetCountryFeature: (typeof features)[number] | null = null;
      let targetHighlightAlpha = 0;

      for (const country of features) {
        const isTargetCountry =
          revealActive &&
          targetKind === 'country' &&
          targetIsoId &&
          country.isoNumericId === targetIsoId &&
          targetRevealT > 0.02;

        if (isTargetCountry) {
          targetCountryFeature = country;
          targetHighlightAlpha = targetRevealT;
        }

        const fillColor = country.isAntarctica
          ? ANTARCTICA_FILL
          : POLITICAL_PALETTE[country.colorIndex];

        for (const shift of wrapOffsets) {
          const cMinX = country.bbox.minX + shift;
          const cMaxX = country.bbox.maxX + shift;
          if (
            cMaxX < viewMinX ||
            cMinX > viewMaxX ||
            country.bbox.maxY < viewMinY ||
            country.bbox.minY > viewMaxY
          ) {
            continue;
          }

          ctx.fillStyle = fillColor;
          ctx.strokeStyle = fillColor;
          ctx.lineWidth = 0.6;

          for (const poly of country.polygons) {
            if (
              poly.maxX + shift < viewMinX ||
              poly.minX + shift > viewMaxX ||
              poly.maxY < viewMinY ||
              poly.minY > viewMaxY
            ) {
              continue;
            }

            ctx.beginPath();
            for (const ring of poly.rings) {
              const preserveAllVertices = ring.length <= 160 || minStepSq === 0;
              const firstX = (ring[0] + shift - cam.centerX) * worldScale + halfW;
              const firstY = (ring[1] - cam.centerY) * worldScale + halfH;
              ctx.moveTo(firstX, firstY);
              let lastDrawnX = firstX;
              let lastDrawnY = firstY;

              for (let i = 2; i < ring.length; i += 2) {
                const sx = (ring[i] + shift - cam.centerX) * worldScale + halfW;
                const sy = (ring[i + 1] - cam.centerY) * worldScale + halfH;
                if (!preserveAllVertices) {
                  const dx = sx - lastDrawnX;
                  const dy = sy - lastDrawnY;
                  if (dx * dx + dy * dy < minStepSq && i < ring.length - 2) {
                    continue;
                  }
                }
                ctx.lineTo(sx, sy);
                lastDrawnX = sx;
                lastDrawnY = sy;
              }
              ctx.closePath();
            }
            ctx.fill('evenodd');
            // Sello subpíxel del mismo color para evitar filtración del océano entre países limítrofes
            ctx.stroke();
          }
        }
      }

      // 1b. Pasada única de fronteras políticas (topojson.mesh) — evita líneas dobles o desplazadas
      ctx.strokeStyle = cam.zoom > 6 ? BORDER_STROKE_HIGH : BORDER_STROKE_LOW;
      ctx.lineWidth = cam.zoom > 8 ? 1.2 : 0.9;
      ctx.beginPath();
      for (const border of borderLines) {
        for (const shift of wrapOffsets) {
          if (
            border.maxX + shift < viewMinX ||
            border.minX + shift > viewMaxX ||
            border.maxY < viewMinY ||
            border.minY > viewMaxY
          ) {
            continue;
          }

          const pts = border.points;
          const preserveAllVertices = pts.length <= 140 || minStepSq === 0;
          const startX = (pts[0] + shift - cam.centerX) * worldScale + halfW;
          const startY = (pts[1] - cam.centerY) * worldScale + halfH;
          ctx.moveTo(startX, startY);
          let lastDrawnX = startX;
          let lastDrawnY = startY;

          for (let i = 2; i < pts.length; i += 2) {
            const sx = (pts[i] + shift - cam.centerX) * worldScale + halfW;
            const sy = (pts[i + 1] - cam.centerY) * worldScale + halfH;
            if (!preserveAllVertices) {
              const dx = sx - lastDrawnX;
              const dy = sy - lastDrawnY;
              if (dx * dx + dy * dy < minStepSq && i < pts.length - 2) {
                continue;
              }
            }
            ctx.lineTo(sx, sy);
            lastDrawnX = sx;
            lastDrawnY = sy;
          }
        }
      }
      ctx.stroke();

      // 1c. Resaltar país objetivo en revelación TV encima de las fronteras
      if (targetCountryFeature) {
        for (const shift of wrapOffsets) {
          if (
            targetCountryFeature.bbox.maxX + shift < viewMinX ||
            targetCountryFeature.bbox.minX + shift > viewMaxX ||
            targetCountryFeature.bbox.maxY < viewMinY ||
            targetCountryFeature.bbox.minY > viewMaxY
          ) {
            continue;
          }

          ctx.fillStyle = `rgba(16, 185, 129, ${(0.32 + 0.32 * targetHighlightAlpha).toFixed(3)})`;
          ctx.strokeStyle = '#34D399';
          ctx.lineWidth = 2.4;

          for (const poly of targetCountryFeature.polygons) {
            ctx.beginPath();
            for (const ring of poly.rings) {
              const firstX = (ring[0] + shift - cam.centerX) * worldScale + halfW;
              const firstY = (ring[1] - cam.centerY) * worldScale + halfH;
              ctx.moveTo(firstX, firstY);
              for (let i = 2; i < ring.length; i += 2) {
                const sx = (ring[i] + shift - cam.centerX) * worldScale + halfW;
                const sy = (ring[i + 1] - cam.centerY) * worldScale + halfH;
                ctx.lineTo(sx, sy);
              }
              ctx.closePath();
            }
            ctx.fill('evenodd');
            ctx.stroke();
          }
        }
      }

      // Helper para obtener la coordenada X más cercana a la cámara
      const projectGeoPoint = (lat: number, lon: number): { x: number; y: number } => {
        const nx = lonToNormX(lon);
        let bestShift = 0;
        let bestDist = Infinity;
        for (const shift of wrapOffsets) {
          const d = Math.abs(nx + shift - cam.centerX);
          if (d < bestDist) {
            bestDist = d;
            bestShift = shift;
          }
        }
        return {
          x: worldToScreenX(nx, bestShift),
          y: worldToScreenY(latToNormY(lat)),
        };
      };

      // 2. Líneas animadas desde cada pin hasta la ciudad o borde más cercano (solo TV Reveal)
      if (mode === 'tv' && revealActive && linesRevealT > 0.01) {
        for (const res of roundResults) {
          if (
            !res.answered ||
            res.guessLat === null ||
            res.guessLon === null ||
            res.nearestTargetLat === null ||
            res.nearestTargetLon === null ||
            res.insideTargetCountry
          ) {
            continue;
          }

          const pStart = projectGeoPoint(res.guessLat, res.guessLon);
          // Alinear punto destino en el mismo ciclo horizontal más cercano a pStart
          const tNx = lonToNormX(res.nearestTargetLon);
          const gNx = lonToNormX(res.guessLon);
          let bestEndX = worldToScreenX(tNx, 0);
          let minScreenDx = Math.abs(bestEndX - pStart.x);
          for (const s of [-1, 1]) {
            const candidateX = pStart.x + ((tNx - gNx + s) * worldScale);
            const dx = Math.abs(candidateX - pStart.x);
            if (dx < minScreenDx) {
              minScreenDx = dx;
              bestEndX = candidateX;
            }
          }
          // Asegurar consistencia con proyección del objetivo
          const pTarget = projectGeoPoint(res.nearestTargetLat, res.nearestTargetLon);
          if (Math.abs(pTarget.x - pStart.x) <= worldScale * 0.52) {
            bestEndX = pTarget.x;
          }
          const endY = worldToScreenY(latToNormY(res.nearestTargetLat));

          const curX = pStart.x + (bestEndX - pStart.x) * linesRevealT;
          const curY = pStart.y + (endY - pStart.y) * linesRevealT;

          ctx.save();
          ctx.strokeStyle = res.colorHex;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(pStart.x, pStart.y);
          ctx.lineTo(curX, curY);
          ctx.stroke();
          ctx.setLineDash([]);

          if (linesRevealT > 0.88 && res.distanceKm !== null) {
            const midX = (pStart.x + bestEndX) / 2;
            const midY = (pStart.y + endY) / 2;
            const label = formatDistanceKm(res.distanceKm);
            ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
            const textW = ctx.measureText(label).width;
            ctx.fillStyle = 'rgba(9, 11, 16, 0.88)';
            ctx.strokeStyle = res.colorHex;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(midX - textW / 2 - 7, midY - 10, textW + 14, 20, 6);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#F8FAFC';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, midX, midY + 0.5);
          }
          ctx.restore();
        }
      }

      // 3. Marcador del objetivo verdadero (TV Reveal)
      if (
        mode === 'tv' &&
        revealActive &&
        targetLat !== null &&
        targetLon !== null &&
        targetRevealT > 0.02
      ) {
        const pt = projectGeoPoint(targetLat, targetLon);
        const pulse = (Math.sin(now * 0.006) + 1) * 0.5;
        ctx.save();
        // Anillo pulsante
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, (14 + pulse * 12) * targetRevealT, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(16, 185, 129, ${(0.28 * (1 - pulse * 0.5)).toFixed(3)})`;
        ctx.fill();

        if (targetKind === 'city') {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 9 * targetRevealT, 0, Math.PI * 2);
          ctx.fillStyle = '#10B981';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 3 * targetRevealT, 0, Math.PI * 2);
          ctx.fillStyle = '#090B10';
          ctx.fill();
        }

        if (targetName && targetRevealT > 0.7) {
          ctx.font = '700 13px Inter, system-ui, sans-serif';
          const tw = ctx.measureText(targetName).width;
          ctx.fillStyle = 'rgba(6, 78, 59, 0.94)';
          ctx.strokeStyle = '#34D399';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(pt.x - tw / 2 - 10, pt.y - 36, tw + 20, 24, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ECFDF5';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(targetName, pt.x, pt.y - 24);
        }
        ctx.restore();
      }

      // 4. Pines de jugadores en revelación (TV)
      if (mode === 'tv' && revealActive && pinsAnimT > 0.02) {
        for (const res of roundResults) {
          if (!res.answered || res.guessLat === null || res.guessLon === null) continue;
          const pt = projectGeoPoint(res.guessLat, res.guessLon);
          drawPlayerPin(ctx, pt.x, pt.y, res.colorHex, res.emblem, {
            scale: pinsAnimT,
            label: res.nickname,
            confirmed: res.insideTargetCountry,
            pulsePhase: 0,
            showBadge: linesRevealT > 0.85,
            badgeText: res.insideTargetCountry ? '¡Exacto! +5.000' : `+${res.pointsEarned.toLocaleString('es-AR')}`,
          });
        }
      }

      // 5. Pin propio del jugador (Controlador)
      if (mode === 'controller' && myPin) {
        const pt = projectGeoPoint(myPin.lat, myPin.lon);
        const pulsePhase = myPin.confirmed ? 0 : (Math.sin(now * 0.007) + 1) * 0.5;
        drawPlayerPin(ctx, pt.x, pt.y, playerColorHex, playerEmblem, {
          scale: 1,
          confirmed: myPin.confirmed,
          pulsePhase,
        });
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    borderLines,
    canvasSize,
    features,
    getWorldBaseWidth,
    mode,
    myPin,
    playerColorHex,
    playerEmblem,
    revealActive,
    revealStartedAt,
    roundResults,
    targetIsoId,
    targetKind,
    targetLat,
    targetLon,
    targetName,
  ]);

  // Interacción táctil + mouse (pan, pinch-to-zoom de 2 dedos y tap para pin)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'controller') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      downX: e.clientX,
      downY: e.clientY,
      movedPx: 0,
    });

    if (pointersRef.current.size === 2) {
      pinchSessionActiveRef.current = true;
      const pts = Array.from(pointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'controller') return;
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const baseW = getWorldBaseWidth(rect.width, rect.height);

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    const nextMoved = prev.movedPx + Math.hypot(dx, dy);

    pointersRef.current.set(e.pointerId, {
      ...prev,
      x: e.clientX,
      y: e.clientY,
      movedPx: nextMoved,
    });

    if (pointersRef.current.size === 1 && !pinchSessionActiveRef.current) {
      const cam = cameraRef.current;
      const worldScale = baseW * cam.zoom;
      const nextCam = clampCamera({
        ...cam,
        centerX: cam.centerX - dx / worldScale,
        centerY: cam.centerY - dy / worldScale,
      });
      cameraRef.current = nextCam;
      targetCameraRef.current = null;
    } else if (pointersRef.current.size >= 2) {
      pinchSessionActiveRef.current = true;
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midClientX = (pts[0].x + pts[1].x) / 2;
      const midClientY = (pts[0].y + pts[1].y) / 2;

      if (pinchDistRef.current && pinchDistRef.current > 4 && dist > 4) {
        const factor = dist / pinchDistRef.current;
        zoomAtPoint(factor, midClientX, midClientY);
      }
      pinchDistRef.current = dist;
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'controller') return;
    const tracked = pointersRef.current.get(e.pointerId);
    const wasSingleTap =
      tracked &&
      !pinchSessionActiveRef.current &&
      pointersRef.current.size === 1 &&
      tracked.movedPx <= 9 &&
      e.type === 'pointerup' &&
      !disabled;

    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      pinchSessionActiveRef.current = false;
    }

    if (wasSingleTap && onSelectLocation) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      const cam = cameraRef.current;
      const baseW = getWorldBaseWidth(rect.width, rect.height);
      const worldScale = baseW * cam.zoom;

      const nx = cam.centerX + (px - rect.width / 2) / worldScale;
      const ny = cam.centerY + (py - rect.height / 2) / worldScale;

      const lat = normYToLat(ny);
      const lon = normXToLon(nx);
      onSelectLocation(lat, lon);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (mode !== 'controller') return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.22 : 1 / 1.22;
    zoomAtPoint(factor, e.clientX, e.clientY);
  };

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden bg-[#071323] select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onLostPointerCapture={handlePointerUpOrCancel}
        onWheel={handleWheel}
        className={`block h-full w-full ${
          mode === 'controller' ? 'touch-none cursor-crosshair' : 'pointer-events-none'
        }`}
      />

      {mode === 'controller' && (
        <div className="pointer-events-auto absolute right-3 bottom-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => zoomAtPoint(1.65)}
            aria-label="Acercar mapa"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-[#0C0F16]/90 text-slate-100 shadow-lg hover:border-emerald-400/60 active:scale-95 cursor-pointer"
          >
            <Plus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => zoomAtPoint(1 / 1.65)}
            aria-label="Alejar mapa"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-[#0C0F16]/90 text-slate-100 shadow-lg hover:border-emerald-400/60 active:scale-95 cursor-pointer"
          >
            <Minus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Ver mapa mundial completo"
            title="Ver mundo"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-[#0C0F16]/90 text-emerald-300 shadow-lg hover:border-emerald-400/60 active:scale-95 cursor-pointer"
          >
            <Globe className="h-4 w-4" />
          </button>
          {zoomLevelDisplay > 1.1 && (
            <div className="rounded-lg border border-white/15 bg-[#090B10]/90 px-1.5 py-0.5 text-center font-mono text-[10px] font-bold text-slate-300 tabular-nums">
              {zoomLevelDisplay >= 10 ? Math.round(zoomLevelDisplay) : zoomLevelDisplay.toFixed(1)}x
            </div>
          )}
        </div>
      )}

      {mode === 'tv' && revealActive && onToggleTvFraming && (
        <div className="pointer-events-auto absolute right-3 bottom-3">
          <button
            type="button"
            onClick={onToggleTvFraming}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/20 bg-[#090B10]/90 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-400/60 cursor-pointer"
          >
            <Compass className="h-4 w-4 text-emerald-400" />
            <span>{tvFraming === 'world' ? 'Enfocar zona' : 'Mapa mundial'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

function drawPlayerPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colorHex: string,
  emblem: string,
  options: {
    scale: number;
    label?: string;
    confirmed?: boolean;
    pulsePhase?: number;
    showBadge?: boolean;
    badgeText?: string;
  },
): void {
  const s = Math.max(0.1, options.scale);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  if (options.pulsePhase && options.pulsePhase > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, 10 + options.pulsePhase * 11, 0, Math.PI * 2);
    ctx.fillStyle = `${colorHex}33`;
    ctx.fill();
  }

  // Sombra de contacto
  ctx.beginPath();
  ctx.ellipse(0, 1, 7, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fill();

  // Cuerpo de marcador gota
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-10, -11, -13, -19, -13, -24);
  ctx.arc(0, -24, 13, Math.PI, 0, false);
  ctx.bezierCurveTo(13, -19, 10, -11, 0, 0);
  ctx.closePath();
  ctx.fillStyle = colorHex;
  ctx.fill();
  ctx.lineWidth = options.confirmed ? 2.6 : 2;
  ctx.strokeStyle = options.confirmed ? '#ECFDF5' : '#090B10';
  ctx.stroke();

  // Emblema interior
  ctx.fillStyle = '#090B10';
  ctx.font = '700 11px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emblem, 0, -24);

  if (options.label) {
    const caption = options.showBadge && options.badgeText
      ? `${options.label} · ${options.badgeText}`
      : options.label;
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(caption).width;
    ctx.fillStyle = 'rgba(9, 11, 16, 0.9)';
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-tw / 2 - 7, 5, tw + 14, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, 0, 15.5);
  }

  ctx.restore();
}
