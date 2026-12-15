import type { KartVehicleId } from './types.ts';

export interface KartVehiclePhysics {
  maxSpeed: number;
  accel: number;
  brake: number;
  reverseMaxSpeed: number;
  coastDecel: number;
  grip: number;
  turnRate: number;
  driftTurnBonus: number;
  driftLateralSlip: number;
  driftChargeRate: number;
  driftBoostScale: number;
  recoveryRate: number;
  mass: number;
  pushPower: number;
  hitboxRadius: number;
  offRoadRetention: number;
}

export interface KartVehicleStatsUi {
  speed: number;
  acceleration: number;
  handling: number;
  drift: number;
  weight: number;
}

export interface KartVehicleDefinition {
  id: KartVehicleId;
  name: string;
  tagline: string;
  idealFor: string;
  physics: KartVehiclePhysics;
  uiStats: KartVehicleStatsUi;
  lengthPx: number;
  widthPx: number;
}

export const KART_VEHICLES: readonly KartVehicleDefinition[] = [
  {
    id: 'velocista',
    name: 'Velocista',
    tagline: 'Punta afilada, alerón doble y velocidad máxima dominante.',
    idealFor: 'Rectas largas y adelantamientos al límite',
    physics: {
      maxSpeed: 590,
      accel: 385,
      brake: 530,
      reverseMaxSpeed: 200,
      coastDecel: 140,
      grip: 0.96,
      turnRate: 2.38,
      driftTurnBonus: 1.16,
      driftLateralSlip: 0.68,
      driftChargeRate: 0.98,
      driftBoostScale: 1.08,
      recoveryRate: 0.96,
      mass: 0.92,
      pushPower: 0.88,
      hitboxRadius: 23,
      offRoadRetention: 0.66,
    },
    uiStats: {
      speed: 96,
      acceleration: 66,
      handling: 70,
      drift: 64,
      weight: 56,
    },
    lengthPx: 68,
    widthPx: 36,
  },
  {
    id: 'agil',
    name: 'Ágil',
    tagline: 'Chasis corto, salida explosiva y derrape milimétrico.',
    idealFor: 'Curvas cerradas y trazados técnicos',
    physics: {
      maxSpeed: 525,
      accel: 530,
      brake: 610,
      reverseMaxSpeed: 215,
      coastDecel: 170,
      grip: 1.25,
      turnRate: 3.15,
      driftTurnBonus: 1.28,
      driftLateralSlip: 0.42,
      driftChargeRate: 1.24,
      driftBoostScale: 1.05,
      recoveryRate: 1.2,
      mass: 0.78,
      pushPower: 0.74,
      hitboxRadius: 21,
      offRoadRetention: 0.73,
    },
    uiStats: {
      speed: 74,
      acceleration: 96,
      handling: 96,
      drift: 94,
      weight: 42,
    },
    lengthPx: 54,
    widthPx: 34,
  },
  {
    id: 'tanque',
    name: 'Tanque',
    tagline: 'Paragolpes reforzado, ruedas anchas y empuje imparable.',
    idealFor: 'Choques cuerpo a cuerpo y estabilidad total',
    physics: {
      maxSpeed: 538,
      accel: 335,
      brake: 495,
      reverseMaxSpeed: 185,
      coastDecel: 125,
      grip: 1.14,
      turnRate: 2.15,
      driftTurnBonus: 1.12,
      driftLateralSlip: 0.46,
      driftChargeRate: 0.94,
      driftBoostScale: 1.0,
      recoveryRate: 1.4,
      mass: 1.48,
      pushPower: 1.46,
      hitboxRadius: 27,
      offRoadRetention: 0.8,
    },
    uiStats: {
      speed: 80,
      acceleration: 56,
      handling: 62,
      drift: 74,
      weight: 98,
    },
    lengthPx: 64,
    widthPx: 46,
  },
  {
    id: 'equilibrado',
    name: 'Equilibrado',
    tagline: 'Monoplaza versátil de respuesta predecible en cualquier pista.',
    idealFor: 'Adaptarse rápido a cualquier circuito',
    physics: {
      maxSpeed: 552,
      accel: 450,
      brake: 560,
      reverseMaxSpeed: 205,
      coastDecel: 152,
      grip: 1.07,
      turnRate: 2.72,
      driftTurnBonus: 1.2,
      driftLateralSlip: 0.54,
      driftChargeRate: 1.06,
      driftBoostScale: 1.03,
      recoveryRate: 1.06,
      mass: 1.02,
      pushPower: 1.0,
      hitboxRadius: 23,
      offRoadRetention: 0.71,
    },
    uiStats: {
      speed: 84,
      acceleration: 82,
      handling: 84,
      drift: 82,
      weight: 72,
    },
    lengthPx: 60,
    widthPx: 38,
  },
] as const;

export function getKartVehicleById(vehicleId: KartVehicleId): KartVehicleDefinition {
  return KART_VEHICLES.find((v) => v.id === vehicleId) ?? KART_VEHICLES[3];
}
