export interface SplitScreenViewportSlot {
  slotIndex: number;
  playerIndex: number | null; // null cuando el casillero queda como mapa/telemetría (3, 5, 7 jugadores)
  // Coordenadas normalizadas (0..1) con origen arriba-izquierda para superposición CSS
  leftNorm: number;
  topNorm: number;
  widthNorm: number;
  heightNorm: number;
  // Relación de aspecto relativa respecto al lienzo completo
  cols: number;
  rows: number;
}

export interface SplitScreenGridSpec {
  cols: number;
  rows: number;
  slots: SplitScreenViewportSlot[];
}

const gridCache = new Map<number, SplitScreenGridSpec>();

/**
 * Calcula la distribución exacta de 1 a 8 cámaras en pantalla dividida real (resultado cacheado).
 * En configuraciones impares (3, 5, 7) el último casillero queda reservado
 * para el minimapa en vivo y la tabla de posiciones sin deformar ninguna cámara.
 */
export function computeSplitScreenGrid(playerCount: number): SplitScreenGridSpec {
  const count = Math.max(1, Math.min(8, Math.floor(playerCount)));
  const cached = gridCache.get(count);
  if (cached) return cached;

  let spec: SplitScreenGridSpec;
  if (count === 1) {
    spec = {
      cols: 1,
      rows: 1,
      slots: [
        {
          slotIndex: 0,
          playerIndex: 0,
          leftNorm: 0,
          topNorm: 0,
          widthNorm: 1,
          heightNorm: 1,
          cols: 1,
          rows: 1,
        },
      ],
    };
  } else if (count === 2) {
    // 2 columnas lado a lado en pantallas anchas 16:9 / 16:10 (excelente visibilidad de curvas)
    spec = {
      cols: 2,
      rows: 1,
      slots: [0, 1].map((idx) => ({
        slotIndex: idx,
        playerIndex: idx,
        leftNorm: idx * 0.5,
        topNorm: 0,
        widthNorm: 0.5,
        heightNorm: 1,
        cols: 2,
        rows: 1,
      })),
    };
  } else {
    const cols = count <= 4 ? 2 : count <= 6 ? 3 : 4;
    const rows = 2;
    const totalSlots = cols * rows;
    const w = 1 / cols;
    const h = 1 / rows;

    const slots: SplitScreenViewportSlot[] = [];
    for (let i = 0; i < totalSlots; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      slots.push({
        slotIndex: i,
        playerIndex: i < count ? i : null,
        leftNorm: col * w,
        topNorm: row * h,
        widthNorm: w,
        heightNorm: h,
        cols,
        rows,
      });
    }
    spec = { cols, rows, slots };
  }

  gridCache.set(count, spec);
  return spec;
}
