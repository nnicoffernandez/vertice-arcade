import { COOP_WORLD_CATALOG } from './levelHelpers.ts';
import { COOP_LEVELS_PART1 } from './levels_part1.ts';
import { COOP_LEVELS_PART2 } from './levels_part2.ts';
import type { CoopConfig, CoopLevelDefinition } from './types.ts';

export { COOP_WORLD_CATALOG };

export const COOP_LEVELS: readonly CoopLevelDefinition[] = [
  ...COOP_LEVELS_PART1,
  ...COOP_LEVELS_PART2,
];

export function selectCoopPlaylist(config: CoopConfig): CoopLevelDefinition[] {
  const startWorld = Math.max(1, Math.min(6, config.startWorld));
  if (config.mode === 'single_world') {
    return COOP_LEVELS.filter((lvl) => lvl.worldIndex === startWorld);
  }
  return COOP_LEVELS.filter((lvl) => lvl.worldIndex >= startWorld);
}
