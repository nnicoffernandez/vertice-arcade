export type HapticKind = 'tap' | 'item' | 'bump' | 'confirm';

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 12,
  item: [22, 28, 32],
  bump: 42,
  confirm: [16, 20, 24],
};

export function supportsHaptics(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerHaptic(kind: HapticKind, enabled = true): void {
  if (!enabled || !supportsHaptics()) {
    return;
  }
  try {
    navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    // Algunos navegadores bloquean vibración sin interacción reciente; ignorar de forma segura.
  }
}
