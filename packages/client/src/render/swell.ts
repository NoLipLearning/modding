import type { HumanView } from './humanView';
import { prebuild } from './sculpt';

type Person = Pick<HumanView, 'root' | 'look' | 'setBig'>;

/**
 * Everybody's big head (the grill call's powder), or their own one back. A head nobody has sculpted yet takes a
 * moment, and there can be twenty people: so one a picture, and only for who is there to be seen. All at once
 * froze the game for more than a second.
 */
export function swell(people: readonly (Person | null | undefined)[], on: boolean): void {
  for (const h of people) {
    if (!h || (on && (h.look().big || !h.root.visible))) continue;
    if (on && prebuild({ ...h.look(), big: true })) return;
    h.setBig(on);
  }
}
