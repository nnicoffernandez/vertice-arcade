import type { KartCharacterId } from './types.ts';

export interface KartCharacterDefinition {
  id: KartCharacterId;
  species: string;
  driverName: string;
  trait: string;
  primaryFurHex: string;
  secondaryFurHex: string;
  accentAccessoryHex: string;
  accessoryLabel: string;
}

export const KART_CHARACTERS: readonly KartCharacterDefinition[] = [
  {
    id: 'fox',
    species: 'Zorro',
    driverName: 'Zorro',
    trait: 'Visor aerodinámico y bufanda naranja',
    primaryFurHex: '#EA580C',
    secondaryFurHex: '#FFF7ED',
    accentAccessoryHex: '#38BDF8',
    accessoryLabel: 'Visor aéreo',
  },
  {
    id: 'cat',
    species: 'Gato',
    driverName: 'Gato',
    trait: 'Pelaje atigrado y antiparras deportivas',
    primaryFurHex: '#64748B',
    secondaryFurHex: '#E2E8F0',
    accentAccessoryHex: '#F59E0B',
    accessoryLabel: 'Antiparras ámbar',
  },
  {
    id: 'rabbit',
    species: 'Conejo',
    driverName: 'Conejo',
    trait: 'Orejas altas con cinta de competición',
    primaryFurHex: '#F1F5F9',
    secondaryFurHex: '#FDA4AF',
    accentAccessoryHex: '#EC4899',
    accessoryLabel: 'Cinta turbo',
  },
  {
    id: 'bear',
    species: 'Oso',
    driverName: 'Oso',
    trait: 'Casco abierto y gafas retro de cuero',
    primaryFurHex: '#92400E',
    secondaryFurHex: '#FDE68A',
    accentAccessoryHex: '#F97316',
    accessoryLabel: 'Gafas retro',
  },
  {
    id: 'raccoon',
    species: 'Mapache',
    driverName: 'Mapache',
    trait: 'Antifaz natural y gorra de mecánico',
    primaryFurHex: '#6B7280',
    secondaryFurHex: '#1F2937',
    accentAccessoryHex: '#84CC16',
    accessoryLabel: 'Gorra técnica',
  },
  {
    id: 'panda',
    species: 'Panda',
    driverName: 'Panda',
    trait: 'Parches clásicos y vincha roja',
    primaryFurHex: '#F8FAFC',
    secondaryFurHex: '#111827',
    accentAccessoryHex: '#EF4444',
    accessoryLabel: 'Vincha veloz',
  },
  {
    id: 'dog',
    species: 'Perro',
    driverName: 'Perro',
    trait: 'Orejas caídas, casco y pañuelo azul',
    primaryFurHex: '#D97706',
    secondaryFurHex: '#FEF3C7',
    accentAccessoryHex: '#2563EB',
    accessoryLabel: 'Pañuelo piloto',
  },
  {
    id: 'penguin',
    species: 'Pingüino',
    driverName: 'Pingüino',
    trait: 'Plumaje polar y gafas de nieve cian',
    primaryFurHex: '#1E293B',
    secondaryFurHex: '#F8FAFC',
    accentAccessoryHex: '#06B6D4',
    accessoryLabel: 'Gafas polares',
  },
] as const;

export function getKartCharacterById(characterId: KartCharacterId): KartCharacterDefinition {
  return KART_CHARACTERS.find((c) => c.id === characterId) ?? KART_CHARACTERS[0];
}
