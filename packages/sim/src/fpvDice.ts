import type { Fpv } from './fpv';
import { createRng } from './rng';

/** The drone call's own dice: rolled the same on both co-op machines. */
export function roll(f: Pick<Fpv, 'dice'>): number {
  const r = createRng(f.dice >>> 0);
  const v = r.next();
  f.dice = r.state();
  return v;
}
