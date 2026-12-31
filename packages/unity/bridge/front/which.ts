import type { World } from '@ci/sim';

const all = new WeakMap<World, number>();
let last = 0;
/** A number of its own for every call there is, so that the display sees when another one has begun. */
export function whichWorld(w: World): number {
  let n = all.get(w);
  if (n === undefined) all.set(w, (n = ++last));
  return n;
}
