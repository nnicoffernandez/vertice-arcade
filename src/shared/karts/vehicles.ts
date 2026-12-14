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
      maxSpeed: 552,
      accel: 345,
      brake: 510,
      reverseMaxSpeed: 190,
      coastDecel: 135,
      grip: 0.94,
      turnRate: 2.35,
      driftTurnBonus: 1.15,
      driftLateralSlip: 0.72,
      driftChargeRate: 0.96,
      driftBoostScale: 1.08,
      recoveryRate: 0.94,
      mass: 0.92,
      pushPower: 0.88,
      hitboxRadius: 21,
      offRoadRetention: 0.65,
    },
    uiStats: {
      speed: 96,
      acceleration: 64,
      handling: 68,
      drift: 62,
      weight: 56,
    },
    lengthPx: 54,
    widthPx: 30,
  },
  {
    id: 'agil',
    name: 'Ágil',
    tagline: 'Chasis corto, salida explosiva y derrape milimétrico.',
    idealFor: 'Curvas cerradas y trazados técnicos',
    physics: {
      maxSpeed: 492,
      accel: 495,
      brake: 590,
      reverseMaxSpeed: 205,
      coastDecel: 165,
      grip: 1.24,
      turnRate: 3.12,
      driftTurnBonus: 1.28,
      driftLateralSlip: 0.44,
      driftChargeRate: 1.22,
      driftBoostScale: 1.04,
      recoveryRate: 1.18,
      mass: 0.78,
      pushPower: 0.74,
      hitboxRadius: 19,
      offRoadRetention: 0.72,
    },
    uiStats: {
      speed: 72,
      acceleration: 95,
      handling: 96,
      drift: 92,
      weight: 42,
    },
    lengthPx: 44,
    widthPx: 30,
  },
  {
    id: 'tanque',
    name: 'Tanque',
    tagline: 'Paragolpes reforzado, ruedas anchas y empuje imparable.',
    idealFor: 'Choques cuerpo a cuerpo y estabilidad total',
    physics: {
      maxSpeed: 504,
      accel: 295,
      brake: 470,
      reverseMaxSpeed: 175,
      coastDecel: 120,
      grip: 1.12,
      turnRate: 2.08,
      driftTurnBonus: 1.1,
      driftLateralSlip: 0.48,
      driftChargeRate: 0.92,
      driftBoostScale: 0.98,
      recoveryRate: 1.38,
      mass: 1.48,
      pushPower: 1.46,
      hitboxRadius: 24,
      offRoadRetention: 0.78,
    },
    uiStats: {
      speed: 78,
      acceleration: 52,
      handling: 58,
      drift: 74,
      weight: 98,
    },
    lengthPx: 50,
    widthPx: 38,
  },
  {
    id: 'equilibrado',
    name: 'Equilibrado',
    tagline: 'Monoplaza versátil de respuesta predecible en cualquier pista.',
    idealFor: 'Adaptarse rápido a cualquier circuito',
    physics: {
      maxSpeed: 518,
      accel: 415,
      brake: 540,
      reverseMaxSpeed: 195,
      coastDecel: 148,
      grip: 1.05,
      turnRate: 2.68,
      driftTurnBonus: 1.2,
      driftLateralSlip: 0.56,
      driftChargeRate: 1.05,
      driftBoostScale: 1.02,
      recoveryRate: 1.05,
      mass: 1.02,
      pushPower: 1.0,
      hitboxRadius: 21,
      offRoadRetention: 0.7,
    },
    uiStats: {
      speed: 82,
      acceleration: 80,
      handling: 82,
      drift: 82,
      weight: 72,
    },
    lengthPx: 48,
    widthPx: 33,
  },
] as const;

export function getKartVehicleById(vehicleId: KartVehicleId): KartVehicleDefinition {
  return KART_VEHICLES.find((v) => v.id === vehicleId) ?? KART_VEHICLES[3];
}
