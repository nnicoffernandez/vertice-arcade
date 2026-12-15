import { getKartCharacterById } from '../../shared/karts/characters.ts';
import { getKartColorById } from '../../shared/karts/colors.ts';
import type { KartCharacterId, KartColorId, KartVehicleId } from '../../shared/karts/types.ts';

export type DriverMood = 'normal' | 'boost' | 'hit' | 'win' | 'sad';

export interface KartRenderPose {
  vehicleId: KartVehicleId;
  characterId: KartCharacterId;
  colorId: KartColorId;
  steer?: number; // -1..1
  throttle?: boolean;
  brake?: boolean;
  drifting?: boolean;
  speedRatio?: number; // 0..1.3
  mood?: DriverMood;
  timeSec?: number;
  withShadow?: boolean;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawDetailedWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  wid: number,
  options: {
    steerAngle?: number;
    rimHex?: string;
    style: 'slick' | 'rally' | 'heavy' | 'gt';
    spinPhase?: number;
    drifting?: boolean;
  },
): void {
  const { steerAngle = 0, rimHex = '#CBD5E1', style, spinPhase = 0, drifting = false } = options;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(steerAngle);

  // Sombra de contacto de neumático
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  roundRectPath(ctx, -len / 2 - 1, -wid / 2 + 1.5, len + 2, wid + 1, Math.min(4.5, wid * 0.4));
  ctx.fill();

  // Cubierta / neumático exterior con degradado cilíndrico 3D
  const tireGrad = ctx.createLinearGradient(0, -wid / 2, 0, wid / 2);
  tireGrad.addColorStop(0, '#090B10');
  tireGrad.addColorStop(0.28, '#262F3D');
  tireGrad.addColorStop(0.55, '#171D26');
  tireGrad.addColorStop(1, '#07090D');
  ctx.fillStyle = tireGrad;
  roundRectPath(ctx, -len / 2, -wid / 2, len, wid, Math.min(4, wid * 0.35));
  ctx.fill();

  // Dibujo animado de la banda de rodadura
  const treadCount = style === 'heavy' ? 5 : 4;
  const phaseNorm = ((spinPhase % 1) + 1) % 1;
  ctx.strokeStyle = style === 'heavy' ? 'rgba(148, 163, 184, 0.32)' : 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = style === 'heavy' ? 1.5 : 1.1;
  for (let i = 0; i < treadCount; i += 1) {
    const frac = ((i + phaseNorm) / treadCount) - 0.5;
    const tx = frac * (len * 0.86);
    ctx.beginPath();
    if (style === 'rally') {
      ctx.moveTo(tx - 1, -wid * 0.42);
      ctx.lineTo(tx + 1.2, 0);
      ctx.lineTo(tx - 1, wid * 0.42);
    } else {
      ctx.moveTo(tx, -wid * 0.42);
      ctx.lineTo(tx, wid * 0.42);
    }
    ctx.stroke();
  }

  // Borde exterior de goma y brillo de derrape si aplica
  ctx.strokeStyle = drifting ? 'rgba(248, 250, 252, 0.42)' : '#334155';
  ctx.lineWidth = 1.15;
  roundRectPath(ctx, -len / 2, -wid / 2, len, wid, Math.min(4, wid * 0.35));
  ctx.stroke();

  // Llanta metálica interior y detalles mecánicos
  ctx.fillStyle = rimHex;
  roundRectPath(ctx, -len * 0.24, -wid * 0.27, len * 0.48, wid * 0.54, 1.8);
  ctx.fill();

  // Tuerca / cubo central + radios sutiles
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(-len * 0.08, -wid * 0.24, len * 0.16, wid * 0.48);
  ctx.fillStyle = style === 'slick' ? '#FACC15' : '#E2E8F0';
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(1.6, wid * 0.16), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawExhaustPlume(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  boosting: boolean,
  throttle: boolean,
  timeSec: number,
  scale = 1,
): void {
  if (!boosting && !throttle) return;
  const flicker = 0.82 + Math.sin(timeSec * 42 + y) * 0.24;
  const len = (boosting ? 18 : 7.5) * flicker * scale;
  const wid = (boosting ? 4.4 : 2.2) * scale;

  ctx.save();
  ctx.translate(x, y);
  const grad = ctx.createLinearGradient(0, 0, -len, 0);
  grad.addColorStop(0, boosting ? '#E0F2FE' : '#FDE047');
  grad.addColorStop(0.35, boosting ? '#38BDF8' : '#FB923C');
  grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -wid);
  ctx.quadraticCurveTo(-len * 0.6, -wid * 0.65, -len, 0);
  ctx.quadraticCurveTo(-len * 0.6, wid * 0.65, 0, wid);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeadlightBeam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  beamLen: number,
  beamSpread: number,
  tintHex: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  const grad = ctx.createLinearGradient(0, 0, beamLen, 0);
  grad.addColorStop(0, tintHex);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -1.6);
  ctx.lineTo(beamLen, -beamSpread);
  ctx.lineTo(beamLen, beamSpread);
  ctx.lineTo(0, 1.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBrakeLight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  braking: boolean,
): void {
  ctx.save();
  if (braking) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.5)';
    roundRectPath(ctx, x - 3, y - 2, w + 5, h + 4, 2.5);
    ctx.fill();
  }
  ctx.fillStyle = braking ? '#FF3B3B' : '#991B1B';
  roundRectPath(ctx, x, y, w, h, 1.4);
  ctx.fill();
  ctx.restore();
}

/**
 * Dibuja el kart completo mirando hacia la derecha (+X) en coordenadas locales centradas en (0, 0).
 * Escala base diseñada para ~92x64 px con altísimo detalle mecánico, sombreado 3D y lectura superior.
 */
export function drawKartComposite(ctx: CanvasRenderingContext2D, pose: KartRenderPose): void {
  const color = getKartColorById(pose.colorId);
  const steer = Math.max(-1, Math.min(1, pose.steer ?? 0));
  const mood: DriverMood = pose.mood ?? 'normal';
  const t = pose.timeSec ?? 0;
  const throttle = Boolean(pose.throttle);
  const brake = Boolean(pose.brake);
  const drifting = Boolean(pose.drifting);
  const boosting = mood === 'boost';
  const speedRatio = pose.speedRatio ?? (boosting ? 1.25 : throttle ? 0.82 : 0.15);
  const spinPhase = t * (2.5 + speedRatio * 10);
  const frontWheelTurn = steer * 0.38;
  const engineVib = throttle || boosting ? Math.sin(t * 50) * 0.55 : 0;
  const bodyRollY = steer * 1.15;

  ctx.save();

  // Sombra proyectada del chasis
  if (pose.withShadow !== false) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    const shadowW =
      pose.vehicleId === 'velocista' ? 44 : pose.vehicleId === 'agil' ? 33 : pose.vehicleId === 'tanque' ? 41 : 38;
    const shadowH = pose.vehicleId === 'tanque' ? 28 : 22;
    ctx.ellipse(-1, 3.5, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.translate(engineVib, bodyRollY);

  // =========================================================================
  // MODELO 1: VELOCISTA (Fórmula Aero de nariz afilada, brazos expuestos y doble alerón)
  // =========================================================================
  if (pose.vehicleId === 'velocista') {
    // Brazos de suspensión de carbono visibles
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(22, -7);
    ctx.lineTo(25, -17);
    ctx.moveTo(16, -7);
    ctx.lineTo(25, -17);
    ctx.moveTo(22, 7);
    ctx.lineTo(25, 17);
    ctx.moveTo(16, 7);
    ctx.lineTo(25, 17);
    ctx.moveTo(-20, -9);
    ctx.lineTo(-22, -18);
    ctx.moveTo(-20, 9);
    ctx.lineTo(-22, 18);
    ctx.stroke();

    // Ruedas slick anchas y deportivas
    drawDetailedWheel(ctx, 25, -18, 15.5, 8, {
      steerAngle: frontWheelTurn,
      rimHex: '#E2E8F0',
      style: 'slick',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, 25, 18, 15.5, 8, {
      steerAngle: frontWheelTurn,
      rimHex: '#E2E8F0',
      style: 'slick',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, -22, -19, 17.5, 10, {
      rimHex: '#FACC15',
      style: 'slick',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, -22, 19, 17.5, 10, {
      rimHex: '#FACC15',
      style: 'slick',
      spinPhase,
      drifting,
    });

    // Llamas de escape traseras
    drawExhaustPlume(ctx, -37, -6.5, boosting, throttle, t, 1.05);
    drawExhaustPlume(ctx, -37, 6.5, boosting, throttle, t, 1.05);

    // Tubos de escape titanio
    ctx.fillStyle = '#64748B';
    roundRectPath(ctx, -38, -8.5, 10, 4, 1.5);
    ctx.fill();
    roundRectPath(ctx, -38, 4.5, 10, 4, 1.5);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(-38, -7.8, 2.5, 2.5);
    ctx.fillRect(-38, 5.3, 2.5, 2.5);

    // Alerón delantero esculpido con endplates
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, 30, -17, 7, 34, 2);
    ctx.fill();
    ctx.fillStyle = color.hex;
    ctx.fillRect(30.5, -17.5, 6.5, 3);
    ctx.fillRect(30.5, 14.5, 6.5, 3);
    ctx.fillStyle = color.highlightHex;
    ctx.fillRect(34, -13, 1.8, 26);

    // Pontones laterales y entradas de aire
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, -10, -15, 18, 30, 5);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(4, -14.2, 3, 5);
    ctx.fillRect(4, 9.2, 3, 5);

    // Monocasco aerodinámico principal con degradado 3D
    const hullGrad = ctx.createLinearGradient(0, -14, 0, 14);
    hullGrad.addColorStop(0, color.highlightHex);
    hullGrad.addColorStop(0.28, color.hex);
    hullGrad.addColorStop(0.75, color.hex);
    hullGrad.addColorStop(1, color.shadeHex);
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.moveTo(39, 0);
    ctx.quadraticCurveTo(30, -9, 13, -10);
    ctx.lineTo(2, -14.5);
    ctx.lineTo(-22, -14);
    ctx.lineTo(-31, -9.5);
    ctx.lineTo(-31, 9.5);
    ctx.lineTo(-22, 14);
    ctx.lineTo(2, 14.5);
    ctx.lineTo(13, 10);
    ctx.quadraticCurveTo(30, 9, 39, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = color.shadeHex;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Franja aerodinámica y reflejo metálico
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, 13, -3.5, 20, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = color.highlightHex;
    roundRectPath(ctx, 16, -1.8, 15, 3.6, 1.8);
    ctx.fill();

    // Líneas de panel y toma de aire superior
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(10, -8);
    ctx.lineTo(-18, -11.5);
    ctx.moveTo(10, 8);
    ctx.lineTo(-18, 11.5);
    ctx.stroke();

    // Faros delanteros LED afilados + haz sutil
    drawHeadlightBeam(ctx, 32, -6.2, 16, 4.5, 'rgba(224, 242, 254, 0.35)');
    drawHeadlightBeam(ctx, 32, 6.2, 16, 4.5, 'rgba(224, 242, 254, 0.35)');
    ctx.fillStyle = '#E0F2FE';
    roundRectPath(ctx, 29, -7.2, 4, 2.2, 1);
    ctx.fill();
    roundRectPath(ctx, 29, 5, 4, 2.2, 1);
    ctx.fill();

    // Luz trasera central de lluvia / freno
    drawBrakeLight(ctx, -33.5, -2.5, 3, 5, brake);

    // Doble alerón trasero estilo competición
    ctx.fillStyle = '#0B0F19';
    roundRectPath(ctx, -36, -21, 9, 42, 2);
    ctx.fill();
    ctx.fillStyle = color.hex;
    roundRectPath(ctx, -35, -18.5, 4.2, 37, 1.2);
    ctx.fill();
    ctx.fillStyle = color.highlightHex;
    ctx.fillRect(-35.5, -21.5, 8.5, 2.8);
    ctx.fillRect(-35.5, 18.7, 8.5, 2.8);

  // =========================================================================
  // MODELO 2: ÁGIL (Buggy Rally / Drift compacto, arco tubular y faros dobles)
  // =========================================================================
  } else if (pose.vehicleId === 'agil') {
    // Brazos tubulares ligeros
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(15, -10);
    ctx.lineTo(18, -17.5);
    ctx.moveTo(15, 10);
    ctx.lineTo(18, 17.5);
    ctx.moveTo(-16, -10);
    ctx.lineTo(-18, -18.5);
    ctx.moveTo(-16, 10);
    ctx.lineTo(-18, 18.5);
    ctx.stroke();

    // Ruedas rally ágiles con llantas anodizadas del color del equipo
    drawDetailedWheel(ctx, 18, -18, 13.5, 7.5, {
      steerAngle: frontWheelTurn,
      rimHex: color.highlightHex,
      style: 'rally',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, 18, 18, 13.5, 7.5, {
      steerAngle: frontWheelTurn,
      rimHex: color.highlightHex,
      style: 'rally',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, -18, -19, 15, 8.8, {
      rimHex: color.highlightHex,
      style: 'rally',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, -18, 19, 15, 8.8, {
      rimHex: color.highlightHex,
      style: 'rally',
      spinPhase,
      drifting,
    });

    // Escapes deportivos dobles angulados
    drawExhaustPlume(ctx, -30, -8.5, boosting, throttle, t, 0.9);
    drawExhaustPlume(ctx, -30, 8.5, boosting, throttle, t, 0.9);
    ctx.fillStyle = '#94A3B8';
    roundRectPath(ctx, -30, -10.5, 7.5, 4.2, 2);
    ctx.fill();
    roundRectPath(ctx, -30, 6.3, 7.5, 4.2, 2);
    ctx.fill();

    // Paragolpes tubular delantero estilo rally
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(17, 0, 12.5, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();

    // Carrocería compacta redondeada con degradado cálido 3D
    const agilGrad = ctx.createLinearGradient(0, -16, 0, 16);
    agilGrad.addColorStop(0, color.highlightHex);
    agilGrad.addColorStop(0.32, color.hex);
    agilGrad.addColorStop(0.75, color.hex);
    agilGrad.addColorStop(1, color.shadeHex);
    ctx.fillStyle = agilGrad;
    roundRectPath(ctx, -25, -15.5, 50, 31, 13.5);
    ctx.fill();
    ctx.strokeStyle = color.shadeHex;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Estribos laterales deportivos (nerf bars)
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, -9, -18, 18, 4.2, 2);
    ctx.fill();
    roundRectPath(ctx, -9, 13.8, 18, 4.2, 2);
    ctx.fill();
    ctx.fillStyle = color.highlightHex;
    ctx.fillRect(-5, -16.8, 10, 1.5);
    ctx.fillRect(-5, 15.3, 10, 1.5);

    // Doble franja deportiva sobre capó
    ctx.fillStyle = '#F8FAFC';
    ctx.globalAlpha = 0.85;
    roundRectPath(ctx, 11, -5.2, 11, 2.8, 1.2);
    ctx.fill();
    roundRectPath(ctx, 11, 2.4, 11, 2.8, 1.2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Faros rally circulares dobles con haz
    drawHeadlightBeam(ctx, 25, -7.2, 15, 5, 'rgba(254, 240, 138, 0.35)');
    drawHeadlightBeam(ctx, 25, 7.2, 15, 5, 'rgba(254, 240, 138, 0.35)');
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(22.5, -7.2, 2.6, 0, Math.PI * 2);
    ctx.arc(22.5, 7.2, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Luces traseras de freno
    drawBrakeLight(ctx, -25.8, -10.5, 3, 5.5, brake);
    drawBrakeLight(ctx, -25.8, 5, 3, 5.5, brake);

    // Jaula antivuelco trasera liviana
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(-16, 0, 11, Math.PI * 0.62, Math.PI * 1.38);
    ctx.stroke();

  // =========================================================================
  // MODELO 3: TANQUE (Blindado Off-Road robusto, defensas de acero, ruedas anchas)
  // =========================================================================
  } else if (pose.vehicleId === 'tanque') {
    // Ejes reforzados de acero
    ctx.fillStyle = '#334155';
    ctx.fillRect(16, -24, 5, 48);
    ctx.fillRect(-22, -25, 5, 50);

    // Ruedas todo-terreno gigantes y anchas
    drawDetailedWheel(ctx, 18.5, -23.5, 17, 11.5, {
      steerAngle: frontWheelTurn,
      rimHex: '#94A3B8',
      style: 'heavy',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, 18.5, 23.5, 17, 11.5, {
      steerAngle: frontWheelTurn,
      rimHex: '#94A3B8',
      style: 'heavy',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, -19.5, -24.5, 19, 12.5, {
      rimHex: '#CBD5E1',
      style: 'heavy',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, -19.5, 24.5, 19, 12.5, {
      rimHex: '#CBD5E1',
      style: 'heavy',
      spinPhase,
      drifting,
    });

    // Escapes industriales traseros gruesos con fuego
    drawExhaustPlume(ctx, -35, -12, boosting, throttle, t, 1.15);
    drawExhaustPlume(ctx, -35, 12, boosting, throttle, t, 1.15);
    ctx.fillStyle = '#475569';
    roundRectPath(ctx, -35, -15, 10, 6, 2);
    ctx.fill();
    roundRectPath(ctx, -35, 9, 10, 6, 2);
    ctx.fill();

    // Paragolpes frontal acorazado con ariete de acero y balizas ámbar
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, 23, -22, 9.5, 44, 3.5);
    ctx.fill();
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    roundRectPath(ctx, 29, -16, 3.5, 7.5, 1.2);
    ctx.fill();
    roundRectPath(ctx, 29, 8.5, 3.5, 7.5, 1.2);
    ctx.fill();

    // Carrocería blindada voluminosa con degradado metálico
    const tankGrad = ctx.createLinearGradient(0, -20, 0, 20);
    tankGrad.addColorStop(0, color.highlightHex);
    tankGrad.addColorStop(0.24, color.hex);
    tankGrad.addColorStop(0.76, color.hex);
    tankGrad.addColorStop(1, color.shadeHex);
    ctx.fillStyle = tankGrad;
    roundRectPath(ctx, -28, -19.5, 55, 39, 6.5);
    ctx.fill();
    ctx.strokeStyle = color.shadeHex;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Placas laterales blindadas y remaches
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, -18, -21, 28, 4.8, 1.8);
    ctx.fill();
    roundRectPath(ctx, -18, 16.2, 28, 4.8, 1.8);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    for (let rx = -14; rx <= 6; rx += 10) {
      ctx.beginPath();
      ctx.arc(rx, -18.6, 1, 0, Math.PI * 2);
      ctx.arc(rx, 18.6, 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Placa frontal reforzada de capó + rejilla
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, 11, -12.5, 13, 25, 3);
    ctx.fill();
    ctx.fillStyle = color.highlightHex;
    roundRectPath(ctx, 13.5, -9, 8, 18, 2);
    ctx.fill();

    // Faros cuadrados de alta potencia + haz
    drawHeadlightBeam(ctx, 32, -12, 18, 6, 'rgba(254, 240, 138, 0.38)');
    drawHeadlightBeam(ctx, 32, 12, 18, 6, 'rgba(254, 240, 138, 0.38)');
    ctx.fillStyle = '#FEF9C3';
    roundRectPath(ctx, 27, -15, 4, 5.5, 1);
    ctx.fill();
    roundRectPath(ctx, 27, 9.5, 4, 5.5, 1);
    ctx.fill();

    // Barra trasera de freno ancha y paragolpes posterior
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, -31, -18, 4.5, 36, 2);
    ctx.fill();
    drawBrakeLight(ctx, -30, -10, 3, 20, brake);

  // =========================================================================
  // MODELO 4: EQUILIBRADO (GT Moderno Versátil, splitter delantero y alerón GT)
  // =========================================================================
  } else {
    // Brazos y ejes GT
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(19, -12);
    ctx.lineTo(20, -18.5);
    ctx.moveTo(19, 12);
    ctx.lineTo(20, 18.5);
    ctx.moveTo(-19, -12);
    ctx.lineTo(-20, -19.5);
    ctx.moveTo(-19, 12);
    ctx.lineTo(-20, 19.5);
    ctx.stroke();

    drawDetailedWheel(ctx, 20, -18.5, 14.5, 8, {
      steerAngle: frontWheelTurn,
      rimHex: '#CBD5E1',
      style: 'gt',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, 20, 18.5, 14.5, 8, {
      steerAngle: frontWheelTurn,
      rimHex: '#CBD5E1',
      style: 'gt',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, -20, -19.5, 16, 9.2, {
      rimHex: '#E2E8F0',
      style: 'gt',
      spinPhase,
      drifting,
    });
    drawDetailedWheel(ctx, -20, 19.5, 16, 9.2, {
      rimHex: '#E2E8F0',
      style: 'gt',
      spinPhase,
      drifting,
    });

    // Escapes gemelos cromados
    drawExhaustPlume(ctx, -33, -7, boosting, throttle, t, 1.0);
    drawExhaustPlume(ctx, -33, 7, boosting, throttle, t, 1.0);
    ctx.fillStyle = '#94A3B8';
    roundRectPath(ctx, -33, -9, 8.5, 4.2, 1.8);
    ctx.fill();
    roundRectPath(ctx, -33, 4.8, 8.5, 4.2, 1.8);
    ctx.fill();

    // Splitter frontal aerodinámico GT
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, 23, -15.5, 7, 31, 3);
    ctx.fill();
    ctx.fillStyle = color.highlightHex;
    ctx.fillRect(27.5, -11, 1.8, 22);

    // Carrocería GT moderna esculpida con degradado 3D
    const gtGrad = ctx.createLinearGradient(0, -16, 0, 16);
    gtGrad.addColorStop(0, color.highlightHex);
    gtGrad.addColorStop(0.28, color.hex);
    gtGrad.addColorStop(0.72, color.hex);
    gtGrad.addColorStop(1, color.shadeHex);
    ctx.fillStyle = gtGrad;
    ctx.beginPath();
    ctx.moveTo(28, -9);
    ctx.quadraticCurveTo(30, 0, 28, 9);
    ctx.lineTo(15, 15.5);
    ctx.lineTo(-22, 16);
    ctx.lineTo(-28, 11);
    ctx.lineTo(-28, -11);
    ctx.lineTo(-22, -16);
    ctx.lineTo(15, -15.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = color.shadeHex;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Faldones laterales GT
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, -11, -17, 22, 3.2, 1.4);
    ctx.fill();
    roundRectPath(ctx, -11, 13.8, 22, 3.2, 1.4);
    ctx.fill();

    // Toma frontal y franja racing bicolor
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, 11, -6.5, 13, 13, 3.5);
    ctx.fill();
    ctx.fillStyle = color.highlightHex;
    roundRectPath(ctx, 13, -4, 9, 8, 2);
    ctx.fill();

    // Faros LED prismáticos + haz
    drawHeadlightBeam(ctx, 28, -9.5, 16, 4.8, 'rgba(248, 250, 252, 0.32)');
    drawHeadlightBeam(ctx, 28, 9.5, 16, 4.8, 'rgba(248, 250, 252, 0.32)');
    ctx.fillStyle = '#F8FAFC';
    roundRectPath(ctx, 23.5, -11.5, 4.5, 3.2, 1.2);
    ctx.fill();
    roundRectPath(ctx, 23.5, 8.3, 4.5, 3.2, 1.2);
    ctx.fill();

    // Luces traseras segmentadas
    drawBrakeLight(ctx, -29, -12, 3, 7, brake);
    drawBrakeLight(ctx, -29, 5, 3, 7, brake);

    // Alerón trasero GT
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, -31.5, -17.5, 6, 35, 2);
    ctx.fill();
    ctx.fillStyle = color.hex;
    ctx.fillRect(-30.5, -15, 3.2, 30);
  }

  // =========================================================================
  // 3. HABITÁCULO, BUTACA DEPORTIVA Y VOLANTE INTEGRADO (COMÚN SIN TAPAR PILOTO)
  // =========================================================================
  const seatOffsetX =
    pose.vehicleId === 'velocista'
      ? -3.5
      : pose.vehicleId === 'tanque'
        ? -2.5
        : pose.vehicleId === 'agil'
          ? -1.5
          : -1.5;

  ctx.save();
  ctx.translate(seatOffsetX, 0);

  // Cojines laterales de butaca deportiva
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.ellipse(-1.5, 0, 12.2, 11.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#090B10';
  ctx.beginPath();
  ctx.ellipse(-1, 0, 10.5, 9.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Respaldo envolvente trasero del asiento
  ctx.strokeStyle = color.highlightHex;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-2, 0, 10.5, Math.PI * 0.65, Math.PI * 1.35);
  ctx.stroke();

  // Columna y volante deportivo (gira con steer)
  ctx.fillStyle = '#475569';
  ctx.fillRect(6, -1.2, 4, 2.4);
  ctx.save();
  ctx.translate(10, 0);
  ctx.rotate(steer * 0.48);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 5.6, -Math.PI * 0.46, Math.PI * 0.46);
  ctx.stroke();
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(4.2, -1.2, 2, 2.4);
  ctx.restore();

  // 4. Piloto Animal integrado dentro del habitáculo (siempre legible y arriba de la carrocería)
  drawAnimalDriverInCockpit(ctx, pose.characterId, steer, mood, t);

  ctx.restore();
  ctx.restore();
}

function drawAnimalDriverInCockpit(
  ctx: CanvasRenderingContext2D,
  characterId: KartCharacterId,
  steer: number,
  mood: DriverMood,
  timeSec: number,
): void {
  const ch = getKartCharacterById(characterId);
  const headLeanY = steer * 2.2;
  const headLeanAngle = steer * 0.22 + (mood === 'hit' ? Math.sin(timeSec * 22) * 0.25 : 0);
  const boostPullX =
    mood === 'boost' ? -1.4 : mood === 'win' ? Math.abs(Math.sin(timeSec * 8)) * 1.6 : 0;

  ctx.save();
  ctx.translate(boostPullX, headLeanY);

  // Manitos / patitas sujetando el volante o festejando
  ctx.fillStyle = ch.primaryFurHex;
  if (mood === 'win') {
    const wave = Math.sin(timeSec * 12) * 2.6;
    ctx.beginPath();
    ctx.arc(3, -11 + wave, 3.2, 0, Math.PI * 2);
    ctx.arc(3, 11 - wave, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(8.5, -5.4 + steer * 1.4, 2.9, 0, Math.PI * 2);
    ctx.arc(8.5, 5.4 + steer * 1.4, 2.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hombros / traje de piloto
  ctx.fillStyle = ch.accentAccessoryHex;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 5.8, 8.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cabeza rotada ligeramente hacia la curva
  ctx.save();
  ctx.rotate(headLeanAngle);

  // Bufanda / pañuelo trasero animado (zorro y perro)
  if (characterId === 'fox' || characterId === 'dog') {
    const flutter = Math.sin(timeSec * 16) * 2.2;
    ctx.fillStyle = ch.accentAccessoryHex;
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(-14.5, -4 + flutter);
    ctx.lineTo(-13.5, 3 + flutter);
    ctx.lineTo(-4, 2);
    ctx.closePath();
    ctx.fill();
  }

  // Orejas según especie
  if (characterId === 'fox' || characterId === 'cat') {
    ctx.fillStyle = ch.primaryFurHex;
    ctx.beginPath();
    ctx.moveTo(-1, -6.2);
    ctx.lineTo(-5.2, -13);
    ctx.lineTo(3.2, -8.8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-1, 6.2);
    ctx.lineTo(-5.2, 13);
    ctx.lineTo(3.2, 8.8);
    ctx.closePath();
    ctx.fill();
  } else if (characterId === 'rabbit') {
    const earFlop = mood === 'sad' ? 0.35 : -0.1;
    ctx.fillStyle = ch.primaryFurHex;
    ctx.save();
    ctx.rotate(earFlop);
    roundRectPath(ctx, -14.5, -7.8, 12.5, 4.4, 2);
    ctx.fill();
    roundRectPath(ctx, -14.5, 3.4, 12.5, 4.4, 2);
    ctx.fill();
    ctx.fillStyle = ch.secondaryFurHex;
    roundRectPath(ctx, -12.5, -6.7, 8.2, 2.3, 1);
    ctx.fill();
    roundRectPath(ctx, -12.5, 4.4, 8.2, 2.3, 1);
    ctx.fill();
    ctx.restore();
  } else if (characterId === 'bear' || characterId === 'panda' || characterId === 'raccoon') {
    ctx.fillStyle = characterId === 'panda' ? '#111827' : ch.primaryFurHex;
    ctx.beginPath();
    ctx.arc(-2, -8, 3.5, 0, Math.PI * 2);
    ctx.arc(-2, 8, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'dog') {
    ctx.fillStyle = '#92400E';
    roundRectPath(ctx, -6.2, -9.6, 7.8, 4.3, 2);
    ctx.fill();
    roundRectPath(ctx, -6.2, 5.2, 7.8, 4.3, 2);
    ctx.fill();
  }

  // Cabeza base
  ctx.fillStyle = ch.primaryFurHex;
  ctx.beginPath();
  ctx.arc(0.5, 0, 7.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(9, 11, 16, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Rasgos faciales característicos
  if (characterId === 'fox' || characterId === 'dog') {
    ctx.fillStyle = ch.secondaryFurHex;
    ctx.beginPath();
    ctx.ellipse(5, 0, 4.3, 4.9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'bear') {
    ctx.fillStyle = ch.secondaryFurHex;
    ctx.beginPath();
    ctx.ellipse(5, 0, 3.6, 4.3, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'raccoon') {
    ctx.fillStyle = '#111827';
    roundRectPath(ctx, 1.3, -6.5, 4.5, 13, 2.2);
    ctx.fill();
  } else if (characterId === 'panda') {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(3.5, -3.3, 2.3, 2.7, 0, 0, Math.PI * 2);
    ctx.ellipse(3.5, 3.3, 2.3, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'penguin') {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(3.3, 0, 4.6, 5.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(10.2, 0);
    ctx.lineTo(6, -2.7);
    ctx.lineTo(6, 2.7);
    ctx.closePath();
    ctx.fill();
  }

  // Ojos / gafas de piloto según expresión
  if (mood === 'hit') {
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(2.5, -4);
    ctx.lineTo(4.8, -2);
    ctx.moveTo(4.8, -4);
    ctx.lineTo(2.5, -2);
    ctx.moveTo(2.5, 2);
    ctx.lineTo(4.8, 4);
    ctx.moveTo(4.8, 2);
    ctx.lineTo(2.5, 4);
    ctx.stroke();
  } else if (characterId === 'fox' || characterId === 'cat' || characterId === 'bear' || characterId === 'penguin') {
    ctx.fillStyle = ch.accentAccessoryHex;
    roundRectPath(ctx, 2.5, -5.8, 3.5, 4.5, 1.4);
    ctx.fill();
    roundRectPath(ctx, 2.5, 1.3, 3.5, 4.5, 1.4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(4.4, -4.8, 1, 2.4);
    ctx.fillRect(4.4, 2.2, 1, 2.4);
  } else {
    ctx.fillStyle = characterId === 'panda' ? '#FFFFFF' : '#090B10';
    ctx.beginPath();
    ctx.arc(4.3, -3.2, 1.4, 0, Math.PI * 2);
    ctx.arc(4.3, 3.2, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (characterId !== 'penguin') {
    ctx.fillStyle = characterId === 'rabbit' ? '#FB7185' : '#090B10';
    ctx.beginPath();
    ctx.arc(7.6, 0, 1.45, 0, Math.PI * 2);
    ctx.fill();
  }

  if (characterId === 'panda' || characterId === 'rabbit') {
    ctx.fillStyle = ch.accentAccessoryHex;
    roundRectPath(ctx, -3.3, -7, 3.3, 14, 1.4);
    ctx.fill();
  } else if (characterId === 'raccoon') {
    ctx.fillStyle = ch.accentAccessoryHex;
    ctx.beginPath();
    ctx.arc(-1.5, 0, 5.4, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
  }

  if (characterId === 'cat') {
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(6.2, -4.6);
    ctx.lineTo(8.3, -7.7);
    ctx.moveTo(6.2, 4.6);
    ctx.lineTo(8.3, 7.7);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Dibuja retrato frontal estilizado del personaje animal para tarjetas de selección y podio.
 */
export function drawAnimalPortrait(
  ctx: CanvasRenderingContext2D,
  characterId: KartCharacterId,
  size: number,
  mood: DriverMood = 'normal',
): void {
  const ch = getKartCharacterById(characterId);
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2 + size * 0.04);
  const s = size / 64;
  ctx.scale(s, s);

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(0, -2, 28, 0, Math.PI * 2);
  ctx.fill();

  if (characterId === 'fox' || characterId === 'cat') {
    ctx.fillStyle = ch.primaryFurHex;
    ctx.beginPath();
    ctx.moveTo(-18, -8);
    ctx.lineTo(-22, -26);
    ctx.lineTo(-5, -17);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, -8);
    ctx.lineTo(22, -26);
    ctx.lineTo(5, -17);
    ctx.closePath();
    ctx.fill();
  } else if (characterId === 'rabbit') {
    ctx.fillStyle = ch.primaryFurHex;
    roundRectPath(ctx, -14, -31, 9, 22, 4.5);
    ctx.fill();
    roundRectPath(ctx, 5, -31, 9, 22, 4.5);
    ctx.fill();
    ctx.fillStyle = ch.secondaryFurHex;
    roundRectPath(ctx, -11.5, -27, 4, 14, 2);
    ctx.fill();
    roundRectPath(ctx, 7.5, -27, 4, 14, 2);
    ctx.fill();
  } else if (characterId === 'bear' || characterId === 'panda' || characterId === 'raccoon') {
    ctx.fillStyle = characterId === 'panda' ? '#111827' : ch.primaryFurHex;
    ctx.beginPath();
    ctx.arc(-16, -16, 7.5, 0, Math.PI * 2);
    ctx.arc(16, -16, 7.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'dog') {
    ctx.fillStyle = '#92400E';
    roundRectPath(ctx, -23, -12, 8, 22, 4);
    ctx.fill();
    roundRectPath(ctx, 15, -12, 8, 22, 4);
    ctx.fill();
  }

  ctx.fillStyle = ch.primaryFurHex;
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fill();

  if (characterId === 'fox' || characterId === 'dog' || characterId === 'bear') {
    ctx.fillStyle = ch.secondaryFurHex;
    ctx.beginPath();
    ctx.ellipse(0, 6.5, 11.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'raccoon') {
    ctx.fillStyle = '#111827';
    roundRectPath(ctx, -15, -6, 30, 10, 5);
    ctx.fill();
  } else if (characterId === 'panda') {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(-7, -2, 5.2, 6.4, -0.2, 0, Math.PI * 2);
    ctx.ellipse(7, -2, 5.2, 6.4, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'penguin') {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(0, 3, 13.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (characterId === 'panda' || characterId === 'rabbit') {
    ctx.fillStyle = ch.accentAccessoryHex;
    roundRectPath(ctx, -17, -14, 34, 5.5, 2.5);
    ctx.fill();
  } else if (characterId === 'fox' || characterId === 'cat' || characterId === 'bear' || characterId === 'penguin') {
    ctx.fillStyle = ch.accentAccessoryHex;
    roundRectPath(ctx, -13, -15, 11, 6, 2.5);
    ctx.fill();
    roundRectPath(ctx, 2, -15, 11, 6, 2.5);
    ctx.fill();
  } else if (characterId === 'raccoon') {
    ctx.fillStyle = ch.accentAccessoryHex;
    roundRectPath(ctx, -14, -19, 28, 7, 3);
    ctx.fill();
  }

  ctx.fillStyle = characterId === 'panda' ? '#FFFFFF' : '#090B10';
  if (mood === 'win') {
    ctx.strokeStyle = characterId === 'panda' ? '#FFFFFF' : '#090B10';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-6.5, -1, 3, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6.5, -1, 3, Math.PI, 0);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-6.5, -1.5, 2.7, 0, Math.PI * 2);
    ctx.arc(6.5, -1.5, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-5.7, -2.3, 0.9, 0, Math.PI * 2);
    ctx.arc(7.3, -2.3, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  if (characterId === 'penguin') {
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(-5, 3);
    ctx.lineTo(5, 3);
    ctx.lineTo(0, 9.5);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = characterId === 'rabbit' ? '#FB7185' : '#090B10';
    ctx.beginPath();
    ctx.ellipse(0, 5.5, 3.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (characterId === 'fox' || characterId === 'dog') {
    ctx.fillStyle = ch.accentAccessoryHex;
    roundRectPath(ctx, -12, 16, 24, 6, 3);
    ctx.fill();
  }

  ctx.restore();
}
