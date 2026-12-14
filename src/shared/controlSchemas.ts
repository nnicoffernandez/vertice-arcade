import type { ControlLayoutType } from './types.ts';

export type OrientationPreference = 'landscape' | 'portrait' | 'any';

export interface TriviaOptionDefinition {
  id: 'A' | 'B' | 'C' | 'D';
  label: string;
  colorHex: string;
  emblem: string;
}

export interface ControlSchema {
  layout: ControlLayoutType;
  title: string;
  subtitle: string;
  orientation: OrientationPreference;
  hapticsEnabledByDefault: boolean;
  triviaOptions?: readonly TriviaOptionDefinition[];
}

export interface KartInputState {
  steer: -1 | 0 | 1;
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  itemPressedAt: number | null;
}

export interface ActionPadInputState {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
  primary: boolean;
  secondary: boolean;
}

export interface TriviaInputState {
  selectedOptionId: 'A' | 'B' | 'C' | 'D' | null;
  locked: boolean;
  answeredAt: number | null;
}

export type ControlInputPayload =
  | {
      layout: 'KART_HORIZONTAL';
      steer: -1 | 0 | 1;
      throttle: boolean;
      brake: boolean;
      drift: boolean;
      useItem?: boolean;
      seq: number;
    }
  | {
      layout: 'TRIVIA_OPTIONS';
      optionId: 'A' | 'B' | 'C' | 'D';
      seq: number;
    }
  | {
      layout: 'ACTION_COMBAT';
      x: -1 | 0 | 1;
      y: -1 | 0 | 1;
      primary: boolean;
      secondary: boolean;
      seq: number;
    };

export interface PlayerControlSnapshot {
  playerId: string;
  layout: ControlLayoutType;
  updatedAt: number;
  lastSeq: number;
  kart?: KartInputState;
  trivia?: TriviaInputState;
  actionPad?: ActionPadInputState;
}

export const DEFAULT_TRIVIA_OPTIONS: readonly TriviaOptionDefinition[] = [
  { id: 'A', label: 'Opción A', colorHex: '#F59E0B', emblem: '▲' },
  { id: 'B', label: 'Opción B', colorHex: '#38BDF8', emblem: '●' },
  { id: 'C', label: 'Opción C', colorHex: '#34D399', emblem: '◆' },
  { id: 'D', label: 'Opción D', colorHex: '#FB7185', emblem: '■' },
] as const;

export const CONTROL_SCHEMA_PRESETS: Record<
  Exclude<ControlLayoutType, 'LOBBY_WAITING'>,
  ControlSchema
> = {
  KART_HORIZONTAL: {
    layout: 'KART_HORIZONTAL',
    title: 'Mando de Carreras',
    subtitle: 'Girá con el pulgar izquierdo y acelerá o usá objetos con el derecho.',
    orientation: 'landscape',
    hapticsEnabledByDefault: true,
  },
  TRIVIA_OPTIONS: {
    layout: 'TRIVIA_OPTIONS',
    title: 'Mando de Trivia',
    subtitle: 'Tocá tu respuesta antes de que termine el tiempo.',
    orientation: 'any',
    hapticsEnabledByDefault: true,
    triviaOptions: DEFAULT_TRIVIA_OPTIONS,
  },
  ACTION_COMBAT: {
    layout: 'ACTION_COMBAT',
    title: 'Mando de Acción y Plataformas',
    subtitle: 'Movete con la cruceta izquierda y ejecutá acciones con el pulgar derecho.',
    orientation: 'landscape',
    hapticsEnabledByDefault: true,
  },
};

export function getControlSchemaForLayout(layout: ControlLayoutType): ControlSchema | null {
  if (layout === 'LOBBY_WAITING') {
    return null;
  }
  return CONTROL_SCHEMA_PRESETS[layout];
}
