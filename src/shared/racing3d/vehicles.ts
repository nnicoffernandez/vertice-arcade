import type {
  Racing3DCaliperColorId,
  Racing3DColorId,
  Racing3DDecalId,
  Racing3DPaintFinishId,
  Racing3DRimColorId,
  Racing3DRimStyleId,
  Racing3DSpoilerId,
  Racing3DVehicleId,
  Racing3DWindowTintId,
} from './types.ts';

export type VehicleBodyArchetype =
  | 'sport_coupe'
  | 'luxury_sedan'
  | 'italian_supercar'
  | 'muscle_v8'
  | 'jdm_coupe'
  | 'hot_hatch'
  | 'hypercar'
  | 'gt_endurance';

export interface Racing3DVehicleDimensions {
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  trackWidth: number;
  wheelRadius: number;
  wheelWidth: number;
  hoodSlope: number;
  cabinHeight: number;
  cabinLengthRatio: number;
  spoilerStyle: 'none' | 'lip' | 'sport' | 'gt_wing' | 'swan_neck' | 'ducktail';
  exhaustCount: 2 | 4;
}

export interface Racing3DVehiclePhysics {
  maxSpeed: number; // m/s (~52.5-56.5 => ~189-203 km/h normal)
  accel: number; // m/s^2
  brakeForce: number; // m/s^2
  reverseMax: number; // m/s
  turnRate: number; // rad/s base
  grip: number; // adherencia lateral normal
  driftSlip: number; // menor = desliza más en derrape (0.28..0.48)
  driftTurnBonus: number;
  driftChargeRate: number;
  turboPower: number; // multiplicador de empuje turbo
  turboDrainRate: number; // energía / s
  turboRechargeRate: number; // energía pasiva / s
  mass: number; // kg normalizados para choques
  pushPower: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  hitboxRadius: number;
}

export interface Racing3DVehicleDefinition {
  id: Racing3DVehicleId;
  name: string;
  classLabel: string;
  archetype: VehicleBodyArchetype;
  tagline: string;
  engineTimbre: 'v6_twin' | 'v8_deep' | 'v10_high' | 'i4_turbo' | 'v12_hyper' | 'gt_flat6';
  dimensions: Racing3DVehicleDimensions;
  physics: Racing3DVehiclePhysics;
  uiStats: {
    speed: number;
    acceleration: number;
    handling: number;
    drift: number;
    nitro: number;
    weight: number;
  };
}

export const RACING3D_VEHICLES: readonly Racing3DVehicleDefinition[] = [
  {
    id: 'valkyrie-gt',
    name: 'Valkyrie GT',
    classLabel: 'Coupé Deportivo Alemán',
    archetype: 'sport_coupe',
    tagline: 'Chasis equilibrado, dirección precisa y gran estabilidad en curvas rápidas.',
    engineTimbre: 'gt_flat6',
    dimensions: {
      length: 4.55,
      width: 2.04,
      height: 1.28,
      wheelbase: 2.74,
      trackWidth: 1.82,
      wheelRadius: 0.36,
      wheelWidth: 0.28,
      hoodSlope: 0.14,
      cabinHeight: 0.44,
      cabinLengthRatio: 0.46,
      spoilerStyle: 'sport',
      exhaustCount: 2,
    },
    physics: {
      maxSpeed: 54.5,
      accel: 23.5,
      brakeForce: 46,
      reverseMax: 18,
      turnRate: 2.38,
      grip: 8.8,
      driftSlip: 0.36,
      driftTurnBonus: 1.28,
      driftChargeRate: 1.08,
      turboPower: 1.21,
      turboDrainRate: 28,
      turboRechargeRate: 7.5,
      mass: 1420,
      pushPower: 1.0,
      suspensionStiffness: 1.0,
      suspensionDamping: 0.92,
      hitboxRadius: 1.68,
    },
    uiStats: {
      speed: 84,
      acceleration: 82,
      handling: 88,
      drift: 84,
      nitro: 82,
      weight: 66,
    },
  },
  {
    id: 'monza-s',
    name: 'Monza S',
    classLabel: 'Sedán Ejecutivo Sport',
    archetype: 'luxury_sedan',
    tagline: 'Aplomo firme en rectas largas, gran peso en contacto y frenada segura.',
    engineTimbre: 'v8_deep',
    dimensions: {
      length: 4.82,
      width: 2.08,
      height: 1.38,
      wheelbase: 2.92,
      trackWidth: 1.84,
      wheelRadius: 0.37,
      wheelWidth: 0.27,
      hoodSlope: 0.1,
      cabinHeight: 0.48,
      cabinLengthRatio: 0.54,
      spoilerStyle: 'lip',
      exhaustCount: 4,
    },
    physics: {
      maxSpeed: 53.8,
      accel: 22.2,
      brakeForce: 48,
      reverseMax: 18,
      turnRate: 2.22,
      grip: 9.2,
      driftSlip: 0.4,
      driftTurnBonus: 1.22,
      driftChargeRate: 1.0,
      turboPower: 1.2,
      turboDrainRate: 26,
      turboRechargeRate: 8.0,
      mass: 1680,
      pushPower: 1.18,
      suspensionStiffness: 0.9,
      suspensionDamping: 1.0,
      hitboxRadius: 1.76,
    },
    uiStats: {
      speed: 82,
      acceleration: 77,
      handling: 80,
      drift: 76,
      nitro: 84,
      weight: 86,
    },
  },
  {
    id: 'vortex-r8',
    name: 'Vortex R8',
    classLabel: 'Superdeportivo Italiano',
    archetype: 'italian_supercar',
    tagline: 'Motor central afilado, punta explosiva y trazada quirúrgica a fondo.',
    engineTimbre: 'v10_high',
    dimensions: {
      length: 4.52,
      width: 2.12,
      height: 1.18,
      wheelbase: 2.68,
      trackWidth: 1.88,
      wheelRadius: 0.36,
      wheelWidth: 0.31,
      hoodSlope: 0.2,
      cabinHeight: 0.38,
      cabinLengthRatio: 0.44,
      spoilerStyle: 'gt_wing',
      exhaustCount: 4,
    },
    physics: {
      maxSpeed: 56.1,
      accel: 24.2,
      brakeForce: 47,
      reverseMax: 17.5,
      turnRate: 2.34,
      grip: 9.0,
      driftSlip: 0.37,
      driftTurnBonus: 1.25,
      driftChargeRate: 1.04,
      turboPower: 1.22,
      turboDrainRate: 30,
      turboRechargeRate: 7.0,
      mass: 1360,
      pushPower: 0.94,
      suspensionStiffness: 1.15,
      suspensionDamping: 0.95,
      hitboxRadius: 1.66,
    },
    uiStats: {
      speed: 95,
      acceleration: 86,
      handling: 85,
      drift: 82,
      nitro: 88,
      weight: 60,
    },
  },
  {
    id: 'mustang-v8',
    name: 'Titan V8',
    classLabel: 'Muscle Car Americano',
    archetype: 'muscle_v8',
    tagline: 'Par brutal desde abajo, derrapes largos con humo denso e imponente presencia.',
    engineTimbre: 'v8_deep',
    dimensions: {
      length: 4.76,
      width: 2.12,
      height: 1.34,
      wheelbase: 2.8,
      trackWidth: 1.86,
      wheelRadius: 0.38,
      wheelWidth: 0.32,
      hoodSlope: 0.08,
      cabinHeight: 0.45,
      cabinLengthRatio: 0.43,
      spoilerStyle: 'ducktail',
      exhaustCount: 4,
    },
    physics: {
      maxSpeed: 55.0,
      accel: 25.4,
      brakeForce: 44,
      reverseMax: 19,
      turnRate: 2.16,
      grip: 8.1,
      driftSlip: 0.3,
      driftTurnBonus: 1.36,
      driftChargeRate: 1.18,
      turboPower: 1.22,
      turboDrainRate: 27,
      turboRechargeRate: 7.8,
      mass: 1720,
      pushPower: 1.24,
      suspensionStiffness: 0.95,
      suspensionDamping: 0.85,
      hitboxRadius: 1.78,
    },
    uiStats: {
      speed: 88,
      acceleration: 91,
      handling: 74,
      drift: 92,
      nitro: 87,
      weight: 90,
    },
  },
  {
    id: 'sakura-rs',
    name: 'Sakura RS',
    classLabel: 'Coupé Japonés JDM',
    archetype: 'jdm_coupe',
    tagline: 'Rey del derrape técnico: encadena mini-turbos nivel 3 en cada horquilla.',
    engineTimbre: 'i4_turbo',
    dimensions: {
      length: 4.46,
      width: 2.02,
      height: 1.26,
      wheelbase: 2.66,
      trackWidth: 1.8,
      wheelRadius: 0.35,
      wheelWidth: 0.28,
      hoodSlope: 0.15,
      cabinHeight: 0.43,
      cabinLengthRatio: 0.46,
      spoilerStyle: 'gt_wing',
      exhaustCount: 2,
    },
    physics: {
      maxSpeed: 53.2,
      accel: 24.8,
      brakeForce: 49,
      reverseMax: 18,
      turnRate: 2.54,
      grip: 8.6,
      driftSlip: 0.29,
      driftTurnBonus: 1.42,
      driftChargeRate: 1.28,
      turboPower: 1.21,
      turboDrainRate: 25,
      turboRechargeRate: 9.2,
      mass: 1290,
      pushPower: 0.88,
      suspensionStiffness: 1.05,
      suspensionDamping: 0.94,
      hitboxRadius: 1.62,
    },
    uiStats: {
      speed: 80,
      acceleration: 88,
      handling: 94,
      drift: 97,
      nitro: 92,
      weight: 54,
    },
  },
  {
    id: 'apex-rally',
    name: 'Apex Rally X',
    classLabel: 'Compacto Deportivo Turbo',
    archetype: 'hot_hatch',
    tagline: 'Tracción total imperturbable sobre tierra, arena y saltos en rampas.',
    engineTimbre: 'i4_turbo',
    dimensions: {
      length: 4.24,
      width: 2.0,
      height: 1.42,
      wheelbase: 2.58,
      trackWidth: 1.8,
      wheelRadius: 0.37,
      wheelWidth: 0.29,
      hoodSlope: 0.14,
      cabinHeight: 0.52,
      cabinLengthRatio: 0.58,
      spoilerStyle: 'sport',
      exhaustCount: 2,
    },
    physics: {
      maxSpeed: 52.5,
      accel: 26.2,
      brakeForce: 51,
      reverseMax: 19,
      turnRate: 2.6,
      grip: 9.7,
      driftSlip: 0.34,
      driftTurnBonus: 1.32,
      driftChargeRate: 1.15,
      turboPower: 1.2,
      turboDrainRate: 26,
      turboRechargeRate: 9.5,
      mass: 1320,
      pushPower: 0.96,
      suspensionStiffness: 0.86,
      suspensionDamping: 0.98,
      hitboxRadius: 1.6,
    },
    uiStats: {
      speed: 78,
      acceleration: 95,
      handling: 96,
      drift: 88,
      nitro: 90,
      weight: 58,
    },
  },
  {
    id: 'hyperion-x',
    name: 'Hyperion X',
    classLabel: 'Hypercar Futurista',
    archetype: 'hypercar',
    tagline: 'Aerodinámica extrema, punta récord y reserva de turbo de alta eficiencia.',
    engineTimbre: 'v12_hyper',
    dimensions: {
      length: 4.64,
      width: 2.16,
      height: 1.14,
      wheelbase: 2.76,
      trackWidth: 1.92,
      wheelRadius: 0.37,
      wheelWidth: 0.32,
      hoodSlope: 0.22,
      cabinHeight: 0.36,
      cabinLengthRatio: 0.42,
      spoilerStyle: 'swan_neck',
      exhaustCount: 4,
    },
    physics: {
      maxSpeed: 56.5,
      accel: 25.2,
      brakeForce: 48,
      reverseMax: 17.5,
      turnRate: 2.36,
      grip: 9.1,
      driftSlip: 0.38,
      driftTurnBonus: 1.24,
      driftChargeRate: 1.06,
      turboPower: 1.225,
      turboDrainRate: 29,
      turboRechargeRate: 8.2,
      mass: 1340,
      pushPower: 0.95,
      suspensionStiffness: 1.2,
      suspensionDamping: 0.98,
      hitboxRadius: 1.68,
    },
    uiStats: {
      speed: 99,
      acceleration: 91,
      handling: 87,
      drift: 80,
      nitro: 95,
      weight: 56,
    },
  },
  {
    id: 'endurance-lm',
    name: 'Sentinel GT3',
    classLabel: 'GT de Competición',
    archetype: 'gt_endurance',
    tagline: 'Alerón de resistencia, carga aerodinámica masiva y paso por curva sin piedad.',
    engineTimbre: 'v6_twin',
    dimensions: {
      length: 4.68,
      width: 2.14,
      height: 1.2,
      wheelbase: 2.78,
      trackWidth: 1.9,
      wheelRadius: 0.36,
      wheelWidth: 0.32,
      hoodSlope: 0.18,
      cabinHeight: 0.4,
      cabinLengthRatio: 0.45,
      spoilerStyle: 'swan_neck',
      exhaustCount: 2,
    },
    physics: {
      maxSpeed: 55.5,
      accel: 23.8,
      brakeForce: 52,
      reverseMax: 17,
      turnRate: 2.48,
      grip: 9.9,
      driftSlip: 0.39,
      driftTurnBonus: 1.27,
      driftChargeRate: 1.1,
      turboPower: 1.215,
      turboDrainRate: 26,
      turboRechargeRate: 8.5,
      mass: 1460,
      pushPower: 1.05,
      suspensionStiffness: 1.18,
      suspensionDamping: 1.02,
      hitboxRadius: 1.72,
    },
    uiStats: {
      speed: 91,
      acceleration: 84,
      handling: 95,
      drift: 83,
      nitro: 86,
      weight: 72,
    },
  },
] as const;

export function getRacing3DVehicleById(id: Racing3DVehicleId): Racing3DVehicleDefinition {
  return RACING3D_VEHICLES.find((v) => v.id === id) ?? RACING3D_VEHICLES[0];
}

export interface Racing3DColorOption {
  id: Racing3DColorId;
  name: string;
  hex: string;
}

export const RACING3D_COLORS: readonly Racing3DColorOption[] = [
  { id: 'rojo-corsa', name: 'Rojo Corsa', hex: '#EF4444' },
  { id: 'bordo-profundo', name: 'Bordó Profundo', hex: '#881337' },
  { id: 'azul-cobalto', name: 'Azul Cobalto', hex: '#2563EB' },
  { id: 'azul-electrico', name: 'Azul Eléctrico', hex: '#0284C7' },
  { id: 'celeste-glaciar', name: 'Celeste Glaciar', hex: '#38BDF8' },
  { id: 'verde-racing', name: 'Verde Racing', hex: '#15803D' },
  { id: 'verde-esmeralda', name: 'Verde Esmeralda', hex: '#10B981' },
  { id: 'amarillo-solar', name: 'Amarillo Solar', hex: '#FACC15' },
  { id: 'naranja-magma', name: 'Naranja Magma', hex: '#F97316' },
  { id: 'blanco-perla', name: 'Blanco Perla', hex: '#F8FAFC' },
  { id: 'negro-obsidiana', name: 'Negro Obsidiana', hex: '#090B10' },
  { id: 'grafito-mate', name: 'Grafito', hex: '#334155' },
  { id: 'plateado-mercurio', name: 'Plateado Mercurio', hex: '#CBD5E1' },
  { id: 'violeta-neon', name: 'Violeta Neón', hex: '#8B5CF6' },
  { id: 'rosa-fucsia', name: 'Rosa Fucsia', hex: '#EC4899' },
  { id: 'dorado-puro', name: 'Dorado Puro', hex: '#F59E0B' },
  { id: 'cian-electrico', name: 'Cian Eléctrico', hex: '#06B6D4' },
  { id: 'magenta-turbo', name: 'Magenta Turbo', hex: '#D946EF' },
] as const;

export function getRacing3DColorById(id: Racing3DColorId): Racing3DColorOption {
  return RACING3D_COLORS.find((c) => c.id === id) ?? RACING3D_COLORS[0];
}

export interface Racing3DPaintFinishOption {
  id: Racing3DPaintFinishId;
  name: string;
  description: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen?: number;
  iridescence?: number;
}

export const RACING3D_FINISHES: readonly Racing3DPaintFinishOption[] = [
  {
    id: 'brillante',
    name: 'Brillante',
    description: 'Laca de alto brillo con capa transparente reflectiva profunda.',
    metalness: 0.15,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  },
  {
    id: 'mate',
    name: 'Mate',
    description: 'Superficie sedosa antideslumbrante de competición.',
    metalness: 0.1,
    roughness: 0.68,
    clearcoat: 0,
    clearcoatRoughness: 0.1,
  },
  {
    id: 'metalizado',
    name: 'Metalizado',
    description: 'Partículas de aluminio brillante bajo esmalte cristalino.',
    metalness: 0.82,
    roughness: 0.22,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  },
  {
    id: 'perlado',
    name: 'Perlado',
    description: 'Tonalidades multicapa con reflejos nacarados de ángulo variable.',
    metalness: 0.35,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    sheen: 0.85,
  },
  {
    id: 'cromado',
    name: 'Cromado',
    description: 'Espejo puro reflectivo de máxima reflectancia lumínica.',
    metalness: 0.98,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  },
  {
    id: 'satinado',
    name: 'Satinado',
    description: 'Textura suave sedosa con brillo aterciopelado intermedio.',
    metalness: 0.45,
    roughness: 0.38,
    clearcoat: 0.4,
    clearcoatRoughness: 0.12,
  },
  {
    id: 'iridiscente',
    name: 'Iridiscente',
    description: 'Pigmento camaleónico tornasolado que muta con la luz.',
    metalness: 0.5,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    iridescence: 1.0,
  },
] as const;

export function getRacing3DFinishById(id: Racing3DPaintFinishId): Racing3DPaintFinishOption {
  return RACING3D_FINISHES.find((f) => f.id === id) ?? RACING3D_FINISHES[0];
}

export interface Racing3DRimStyleOption {
  id: Racing3DRimStyleId;
  name: string;
  description: string;
  spokeCount: number;
}

export const RACING3D_RIM_STYLES: readonly Racing3DRimStyleOption[] = [
  { id: 'multirradio', name: 'Multirradio Sport', description: '10 radios ultrafinos de alta rigidez torsional.', spokeCount: 10 },
  { id: 'cinco-radios', name: '5 Radios Star', description: 'Diseño clásico deportivo de 5 radios en estrella.', spokeCount: 5 },
  { id: 'agresiva-estrella', name: 'V-Spoke Cóncava', description: 'Radios bífidos agresivos con centro embutido.', spokeCount: 6 },
  { id: 'competicion-gt', name: 'GT Turbofan', description: 'Aro aerodinámico de refrigeración de frenos de pista.', spokeCount: 12 },
  { id: 'clasica-dish', name: 'Deep Dish Muscle', description: 'Garganta profunda con aro escalonado clásico.', spokeCount: 5 },
  { id: 'futurista-aero', name: 'Aero Cyber Blade', description: 'Aspas asimétricas de flujo laminar aerodinámico.', spokeCount: 3 },
] as const;

export function getRacing3DRimStyleById(id: Racing3DRimStyleId): Racing3DRimStyleOption {
  return RACING3D_RIM_STYLES.find((r) => r.id === id) ?? RACING3D_RIM_STYLES[0];
}

export interface Racing3DRimOption {
  id: Racing3DRimColorId;
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
}

export const RACING3D_RIM_COLORS: readonly Racing3DRimOption[] = [
  { id: 'cromo', name: 'Cromo Plata', hex: '#E2E8F0', metalness: 0.94, roughness: 0.14 },
  { id: 'negro-mate', name: 'Negro Mate', hex: '#18181B', metalness: 0.4, roughness: 0.65 },
  { id: 'dorado', name: 'Dorado Racing', hex: '#EAB308', metalness: 0.88, roughness: 0.22 },
  { id: 'titanio', name: 'Titanio', hex: '#94A3B8', metalness: 0.85, roughness: 0.26 },
  { id: 'bronce', name: 'Bronce Oscuro', hex: '#B45309', metalness: 0.84, roughness: 0.28 },
  { id: 'blanco-nieve', name: 'Blanco Competición', hex: '#F8FAFC', metalness: 0.2, roughness: 0.35 },
  { id: 'rojo-anodizado', name: 'Rojo Anodizado', hex: '#DC2626', metalness: 0.82, roughness: 0.24 },
] as const;

export function getRacing3DRimById(id: Racing3DRimColorId): Racing3DRimOption {
  return RACING3D_RIM_COLORS.find((r) => r.id === id) ?? RACING3D_RIM_COLORS[0];
}

export interface Racing3DCaliperOption {
  id: Racing3DCaliperColorId;
  name: string;
  hex: string;
}

export const RACING3D_CALIPERS: readonly Racing3DCaliperOption[] = [
  { id: 'rojo', name: 'Rojo Racing', hex: '#EF4444' },
  { id: 'amarillo', name: 'Amarillo Ácido', hex: '#FACC15' },
  { id: 'azul', name: 'Azul Sport', hex: '#0284C7' },
  { id: 'verde', name: 'Verde Lima', hex: '#10B981' },
  { id: 'cromo', name: 'Cromo Espejo', hex: '#E2E8F0' },
  { id: 'negro', name: 'Negro Sigilo', hex: '#18181B' },
] as const;

export function getRacing3DCaliperById(id: Racing3DCaliperColorId): Racing3DCaliperOption {
  return RACING3D_CALIPERS.find((c) => c.id === id) ?? RACING3D_CALIPERS[0];
}

export interface Racing3DSpoilerOption {
  id: Racing3DSpoilerId;
  name: string;
  description: string;
}

export const RACING3D_SPOILERS: readonly Racing3DSpoilerOption[] = [
  { id: 'serie', name: 'Serie Original', description: 'Alerón diseñado a medida según el chasis de fábrica.' },
  { id: 'lip', name: 'Lip Deportivo', description: 'Extensión discreta integrada sobre la tapa de baúl.' },
  { id: 'gt_ala', name: 'Ala GT de Carbono', description: 'Gran alerón con pilares de soporte y derivas laterales.' },
  { id: 'cola_pato', name: 'Ducktail Clásico', description: 'Curva ascendente muscular estilo retro de competición.' },
  { id: 'aleta_tiburon', name: 'Aleta Central', description: 'Aleta vertical central estilo prototipo LMP1 de resistencia.' },
  { id: 'sin_aleron', name: 'Sin Alerón (Clean)', description: 'Línea limpia y pura sin apéndices posteriores.' },
] as const;

export function getRacing3DSpoilerById(id: Racing3DSpoilerId): Racing3DSpoilerOption {
  return RACING3D_SPOILERS.find((s) => s.id === id) ?? RACING3D_SPOILERS[0];
}

export interface Racing3DDecalOption {
  id: Racing3DDecalId;
  name: string;
  description: string;
}

export const RACING3D_DECALS: readonly Racing3DDecalOption[] = [
  { id: 'ninguna', name: 'Limpia', description: 'Pintura uniforme sin adhesivos.' },
  { id: 'franja-doble', name: 'Doble Franja GT', description: 'Dos franjas longitudinales continuas sobre capó y baúl.' },
  { id: 'lateral-gt', name: 'Línea Lateral GT', description: 'Franja inferior que recorre ambos laterales entre ruedas.' },
  { id: 'numero-pro', name: 'Dorsal Oficial', description: 'Círculo de competición con número en capó.' },
  { id: 'geometria-cyber', name: 'Gráficos Cyber', description: 'Patrón angular de líneas vectoriales geométricas.' },
  { id: 'capo-carbono', name: 'Capó Carbono', description: 'Capó frontal acabado en fibra de carbono oscura contrastante.' },
  { id: 'techo-oscuro', name: 'Techo Bicolor', description: 'Techo en negro contraste para perfil más bajo.' },
] as const;

export function getRacing3DDecalById(id: Racing3DDecalId): Racing3DDecalOption {
  return RACING3D_DECALS.find((d) => d.id === id) ?? RACING3D_DECALS[0];
}

export interface Racing3DWindowTintOption {
  id: Racing3DWindowTintId;
  name: string;
  hex: string;
  opacity: number;
}

export const RACING3D_WINDOW_TINTS: readonly Racing3DWindowTintOption[] = [
  { id: 'oscuro', name: 'Ahumado Oscuro 5%', hex: '#090B10', opacity: 0.94 },
  { id: 'claro', name: 'Cristal Suave 35%', hex: '#334155', opacity: 0.72 },
  { id: 'azul', name: 'Polar Azul', hex: '#0369A1', opacity: 0.82 },
  { id: 'ambar', name: 'Ámbar Vintage', hex: '#B45309', opacity: 0.8 },
  { id: 'camaleon', name: 'Tornasol Violeta', hex: '#7C3AED', opacity: 0.86 },
] as const;

export function getRacing3DWindowTintById(id: Racing3DWindowTintId): Racing3DWindowTintOption {
  return RACING3D_WINDOW_TINTS.find((w) => w.id === id) ?? RACING3D_WINDOW_TINTS[0];
}
