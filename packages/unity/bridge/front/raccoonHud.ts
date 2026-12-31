import { crittersLeft, type World } from '@ci/sim';

/** How many raccoons are left once they have had enough (Hud/RaccoonHud.cs); 0: nothing to say. */
export const raccoonFacts = (w: World | null): number => (w?.critters?.flood ? crittersLeft(w) : 0);
