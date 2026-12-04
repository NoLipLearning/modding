import type { Surface } from '@ci/shared';
import { createToolCues, type ToolCues } from './audio/toolSounds';
import type { ChestRig } from './render/viewmodel';

export type ChestCues = {
  /** Call once a frame, after the hands are posed. `quiet` remembers without playing (pause, seek). */
  update(
    s: { weapon: number; reload: number; empty: boolean; left: number; lying: number; surface: Surface },
    quiet?: boolean,
  ): string[];
  reset(): void;
};

/** The sounds of your own tools, read off what the hands on screen are doing. */
export function createChestCues(chest: ChestRig, cues: ToolCues = createToolCues()): ChestCues {
  return {
    update(s, quiet) {
      return cues.update(
        {
          ...s,
          guard: chest.sprayLook().guard > 0.5,
          arc: chest.taserLook().arc,
          landed: chest.pistolLook().landed,
        },
        quiet,
      );
    },
    reset: () => cues.reset(),
  };
}
