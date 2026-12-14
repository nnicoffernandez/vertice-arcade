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

function drawWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  wid: number,
  steerAngle = 0,
  rimColor = '#94A3B8',
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(steerAngle);
  ctx.fillStyle = '#0B0E14';
  roundRectPath(ctx, -len / 2, -wid / 2, len, wid, Math.min(4, wid * 0.35));
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Banda / llanta interior
  ctx.fillStyle = rimColor;
  roundRectPath(ctx, -len * 0.25, -wid * 0.22, len * 0.5, wid * 0.44, 1.5);
  ctx.fill();
  ctx.restore();
}

/**
 * Dibuja el kart completo mirando hacia la derecha (+X) en coordenadas locales centradas en (0, 0).
 * Escala base diseñada para ~76x54 px para buena lectura en cámara superior arcade.
 */
export function drawKartComposite(ctx: CanvasRenderingContext2D, pose: KartRenderPose): void {
  const color = getKartColorById(pose.colorId);
  const steer = Math.max(-1, Math.min(1, pose.steer ?? 0));
  const mood: DriverMood = pose.mood ?? 'normal';
  const t = pose.timeSec ?? 0;
  const frontWheelTurn = steer * 0.36;
  const engineVib = pose.throttle ? Math.sin(t * 48) * 0.7 : 0;

  ctx.save();

  if (pose.withShadow !== false) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    const shadowW = pose.vehicleId === 'velocista' ? 35 : pose.vehicleId === 'agil' ? 28 : 33;
    const shadowH = pose.vehicleId === 'tanque' ? 24 : 19;
    ctx.ellipse(-1, 3, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.translate(engineVib, 0);

  // 1. Ruedas propias según modelo de vehículo
  if (pose.vehicleId === 'velocista') {
    drawWheel(ctx, 21, -15, 13, 6.5, frontWheelTurn, '#CBD5E1');
    drawWheel(ctx, 21, 15, 13, 6.5, frontWheelTurn, '#CBD5E1');
    drawWheel(ctx, -19, -16, 15, 8.5, 0, '#E2E8F0');
    drawWheel(ctx, -19, 16, 15, 8.5, 0, '#E2E8F0');
  } else if (pose.vehicleId === 'agil') {
    drawWheel(ctx, 14, -15, 11.5, 6.5, frontWheelTurn, color.highlightHex);
    drawWheel(ctx, 14, 15, 11.5, 6.5, frontWheelTurn, color.highlightHex);
    drawWheel(ctx, -15, -16, 13, 7.5, 0, color.highlightHex);
    drawWheel(ctx, -15, 16, 13, 7.5, 0, color.highlightHex);
  } else if (pose.vehicleId === 'tanque') {
    drawWheel(ctx, 17, -20, 15, 10, frontWheelTurn, '#94A3B8');
    drawWheel(ctx, 17, 20, 15, 10, frontWheelTurn, '#94A3B8');
    drawWheel(ctx, -17, -21, 17, 11, 0, '#94A3B8');
    drawWheel(ctx, -17, 21, 17, 11, 0, '#94A3B8');
  } else {
    drawWheel(ctx, 17, -16, 12.5, 7, frontWheelTurn, '#CBD5E1');
    drawWheel(ctx, 17, 16, 12.5, 7, frontWheelTurn, '#CBD5E1');
    drawWheel(ctx, -17, -17, 14, 8, 0, '#CBD5E1');
    drawWheel(ctx, -17, 17, 14, 8, 0, '#CBD5E1');
  }

  // 2. Carrocería diferenciada por modelo
  if (pose.vehicleId === 'velocista') {
    // Alerón frontal fino
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, 25, -13, 6, 26, 2);
    ctx.fill();

    // Escapes gemelos
    ctx.fillStyle = '#64748B';
    roundRectPath(ctx, -31, -7, 8, 4, 1);
    ctx.fill();
    roundRectPath(ctx, -31, 3, 8, 4, 1);
    ctx.fill();

    // Cuerpo largo y afilado
    ctx.fillStyle = color.hex;
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.quadraticCurveTo(22, -11, 6, -12);
    ctx.lineTo(-22, -13);
    ctx.lineTo(-27, -8);
    ctx.lineTo(-27, 8);
    ctx.lineTo(-22, 13);
    ctx.lineTo(6, 12);
    ctx.quadraticCurveTo(22, 11, 30, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = color.shadeHex;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Franja aerodinámica central
    ctx.fillStyle = color.highlightHex;
    roundRectPath(ctx, 8, -3, 17, 6, 3);
    ctx.fill();

    // Doble alerón trasero deportivo
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, -30, -18, 7, 36, 2);
    ctx.fill();
    ctx.fillStyle = color.shadeHex;
    roundRectPath(ctx, -29, -15, 3, 30, 1);
    ctx.fill();
  } else if (pose.vehicleId === 'agil') {
    // Escapes angulados
    ctx.fillStyle = '#94A3B8';
    roundRectPath(ctx, -25, -8, 6, 4.5, 2);
    ctx.fill();
    roundRectPath(ctx, -25, 3.5, 6, 4.5, 2);
    ctx.fill();

    // Chasis compacto y redondeado
    ctx.fillStyle = color.hex;
    roundRectPath(ctx, -21, -13.5, 42, 27, 11);
    ctx.fill();
    ctx.strokeStyle = color.shadeHex;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Pontones laterales deportivos
    ctx.fillStyle = color.shadeHex;
    roundRectPath(ctx, -8, -16, 15, 4, 2);
    ctx.fill();
    roundRectPath(ctx, -8, 12, 15, 4, 2);
    ctx.fill();

    // Trompa corta con faros LED
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(17, -7, 2.2, 0, Math.PI * 2);
    ctx.arc(17, 7, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Arco antivuelco trasero liviano
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(-14, 0, 10, Math.PI * 0.65, Math.PI * 1.35);
    ctx.stroke();
  } else if (pose.vehicleId === 'tanque') {
    // Paragolpes frontal acorazado con barras
    ctx.fillStyle = '#334155';
    roundRectPath(ctx, 20, -19, 8, 38, 3);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    roundRectPath(ctx, 24, -14, 3, 7, 1);
    ctx.fill();
    roundRectPath(ctx, 24, 7, 3, 7, 1);
    ctx.fill();

    // Escapes verticales traseros gruesos
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(-25, -11, 3.6, 0, Math.PI * 2);
    ctx.arc(-25, 11, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Carrocería ancha y cuadrada blindada
    ctx.fillStyle = color.hex;
    roundRectPath(ctx, -24, -17, 46, 34, 6);
    ctx.fill();
    ctx.strokeStyle = color.shadeHex;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Refuerzos laterales y placas
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, -15, -18.5, 22, 4, 1.5);
    ctx.fill();
    roundRectPath(ctx, -15, 14.5, 22, 4, 1.5);
    ctx.fill();

    // Franjas de blindaje en capó
    ctx.fillStyle = color.highlightHex;
    roundRectPath(ctx, 10, -9, 7, 18, 2);
    ctx.fill();
  } else {
    // Equilibrado: monoplaza arcade versátil
    ctx.fillStyle = '#64748B';
    roundRectPath(ctx, -27, -7.5, 7, 4, 1.5);
    ctx.fill();
    roundRectPath(ctx, -27, 3.5, 7, 4, 1.5);
    ctx.fill();

    // Paragolpes frontal curvo
    ctx.fillStyle = '#1E293B';
    roundRectPath(ctx, 19, -13, 6, 26, 3);
    ctx.fill();

    // Chasis equilibrado
    ctx.fillStyle = color.hex;
    roundRectPath(ctx, -22, -14, 44, 28, 8);
    ctx.fill();
    ctx.strokeStyle = color.shadeHex;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Líneas racing
    ctx.fillStyle = color.highlightHex;
    roundRectPath(ctx, 10, -4, 9, 8, 2.5);
    ctx.fill();

    // Alerón trasero medio
    ctx.fillStyle = '#0F172A';
    roundRectPath(ctx, -26, -15, 5, 30, 2);
    ctx.fill();
  }

  // 3. Habitáculo y volante integrado
  const seatOffsetX = pose.vehicleId === 'velocista' ? -3 : pose.vehicleId === 'tanque' ? -2 : -1;
  ctx.save();
  ctx.translate(seatOffsetX, 0);

  // Asiento / Cockpit oscuro
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(-1, 0, 10, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Volante frente al piloto (gira con steer)
  ctx.save();
  ctx.translate(9, 0);
  ctx.rotate(steer * 0.45);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 5.2, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  ctx.restore();

  // 4. Piloto Animal integrado dentro del vehículo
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
  const boostPullX = mood === 'boost' ? -1.4 : mood === 'win' ? Math.abs(Math.sin(timeSec * 8)) * 1.6 : 0;

  ctx.save();
  ctx.translate(boostPullX, headLeanY);

  // Manitos / patitas sujetando el volante o festejando
  ctx.fillStyle = ch.primaryFurHex;
  if (mood === 'win') {
    const wave = Math.sin(timeSec * 12) * 2.5;
    ctx.beginPath();
    ctx.arc(3, -10.5 + wave, 3.1, 0, Math.PI * 2);
    ctx.arc(3, 10.5 - wave, 3.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(7.5, -5.2 + steer * 1.4, 2.8, 0, Math.PI * 2);
    ctx.arc(7.5, 5.2 + steer * 1.4, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hombros / traje de piloto
  ctx.fillStyle = ch.accentAccessoryHex;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 5.5, 8.2, 0, 0, Math.PI * 2);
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
    ctx.lineTo(-14, -4 + flutter);
    ctx.lineTo(-13, 3 + flutter);
    ctx.lineTo(-4, 2);
    ctx.closePath();
    ctx.fill();
  }

  // Orejas según especie
  if (characterId === 'fox' || characterId === 'cat') {
    ctx.fillStyle = ch.primaryFurHex;
    ctx.beginPath();
    ctx.moveTo(-1, -6);
    ctx.lineTo(-5, -12.5);
    ctx.lineTo(3, -8.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-1, 6);
    ctx.lineTo(-5, 12.5);
    ctx.lineTo(3, 8.5);
    ctx.closePath();
    ctx.fill();
  } else if (characterId === 'rabbit') {
    // Orejas largas de conejo hacia atrás con viento
    const earFlop = mood === 'sad' ? 0.35 : -0.1;
    ctx.fillStyle = ch.primaryFurHex;
    ctx.save();
    ctx.rotate(earFlop);
    roundRectPath(ctx, -14, -7.5, 12, 4.2, 2);
    ctx.fill();
    roundRectPath(ctx, -14, 3.3, 12, 4.2, 2);
    ctx.fill();
    ctx.fillStyle = ch.secondaryFurHex;
    roundRectPath(ctx, -12, -6.5, 8, 2.2, 1);
    ctx.fill();
    roundRectPath(ctx, -12, 4.3, 8, 2.2, 1);
    ctx.fill();
    ctx.restore();
  } else if (characterId === 'bear' || characterId === 'panda' || characterId === 'raccoon') {
    ctx.fillStyle = characterId === 'panda' ? '#111827' : ch.primaryFurHex;
    ctx.beginPath();
    ctx.arc(-2, -7.8, 3.4, 0, Math.PI * 2);
    ctx.arc(-2, 7.8, 3.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'dog') {
    ctx.fillStyle = '#92400E';
    roundRectPath(ctx, -6, -9.2, 7.5, 4.2, 2);
    ctx.fill();
    roundRectPath(ctx, -6, 5.0, 7.5, 4.2, 2);
    ctx.fill();
  }

  // Cabeza base
  ctx.fillStyle = ch.primaryFurHex;
  ctx.beginPath();
  ctx.arc(0.5, 0, 7.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(9, 11, 16, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Rasgos faciales característicos
  if (characterId === 'fox' || characterId === 'dog') {
    ctx.fillStyle = ch.secondaryFurHex;
    ctx.beginPath();
    ctx.ellipse(4.8, 0, 4.2, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'bear') {
    ctx.fillStyle = ch.secondaryFurHex;
    ctx.beginPath();
    ctx.ellipse(4.8, 0, 3.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'raccoon') {
    // Antifaz oscuro
    ctx.fillStyle = '#111827';
    roundRectPath(ctx, 1.2, -6.4, 4.4, 12.8, 2.2);
    ctx.fill();
  } else if (characterId === 'panda') {
    // Parches oculares negros
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(3.4, -3.2, 2.2, 2.6, 0, 0, Math.PI * 2);
    ctx.ellipse(3.4, 3.2, 2.2, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (characterId === 'penguin') {
    // Cara blanca y pico naranja
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(3.2, 0, 4.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(9.8, 0);
    ctx.lineTo(5.8, -2.6);
    ctx.lineTo(5.8, 2.6);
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
    // Antiparras / visor deportivo brillante
    ctx.fillStyle = ch.accentAccessoryHex;
    roundRectPath(ctx, 2.4, -5.6, 3.4, 4.4, 1.4);
    ctx.fill();
    roundRectPath(ctx, 2.4, 1.2, 3.4, 4.4, 1.4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(4.3, -4.7, 1, 2.4);
    ctx.fillRect(4.3, 2.1, 1, 2.4);
  } else {
    ctx.fillStyle = characterId === 'panda' ? '#FFFFFF' : '#090B10';
    ctx.beginPath();
    ctx.arc(4.2, -3.1, 1.35, 0, Math.PI * 2);
    ctx.arc(4.2, 3.1, 1.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hocico / naricita (no pingüino)
  if (characterId !== 'penguin') {
    ctx.fillStyle = characterId === 'rabbit' ? '#FB7185' : '#090B10';
    ctx.beginPath();
    ctx.arc(7.4, 0, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vincha / Gorra / Casco superior
  if (characterId === 'panda' || characterId === 'rabbit') {
    ctx.fillStyle = ch.accentAccessoryHex;
    roundRectPath(ctx, -3.2, -6.8, 3.2, 13.6, 1.4);
    ctx.fill();
  } else if (characterId === 'raccoon') {
    ctx.fillStyle = ch.accentAccessoryHex;
    ctx.beginPath();
    ctx.arc(-1.5, 0, 5.2, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
  }

  // Bigotes de gato
  if (characterId === 'cat') {
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(6, -4.5);
    ctx.lineTo(8, -7.5);
    ctx.moveTo(6, 4.5);
    ctx.lineTo(8, 7.5);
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

  // Fondo suave
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(0, -2, 28, 0, Math.PI * 2);
  ctx.fill();

  // Orejas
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

  // Cabeza
  ctx.fillStyle = ch.primaryFurHex;
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fill();

  // Máscara / hocico frontal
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

  // Vincha / Gorra / Antiparras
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

  // Ojos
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

  // Nariz / Pico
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

  // Pañuelo cuello (zorro / perro)
  if (characterId === 'fox' || characterId === 'dog') {
    ctx.fillStyle = ch.accentAccessoryHex;
    roundRectPath(ctx, -12, 16, 24, 6, 3);
    ctx.fill();
  }

  ctx.restore();
}
