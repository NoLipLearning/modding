// PREVIEW ONLY: the people in the calls, as they are really dressed there.
import { rollLook } from '@ci/sim';
import { WARDROBE } from '../../../sim/src/wardrobe';
import type { HumanColors } from '../render/humanView';

export const dressed = (): HumanColors[] =>
  Object.values(WARDROBE)
    .flatMap((call) => Object.entries(call))
    .map(
      ([who, wear], i) => ({ ...(rollLook(i, who) as HumanColors), hat: undefined, ...wear }) as HumanColors,
    );
