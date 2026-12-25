import type { SimEvent, Vec3 } from '@ci/shared';
import { walkerIndex, type World } from '@ci/sim';
import { sfx } from './sfx';

/** Seconds into an officer's wind-up when the arm comes round, so the air is heard just before the fist lands. */
const COMES_ROUND = 0.16;

/**
 * A punch, for the call and its video alike: the arm through the air, then the fist if it finds somebody. A miss is
 * only air. `by` and `who`: where the one swinging and the one hit are (left out, it is your own arm).
 */
export function fistSound(e: Extract<SimEvent, { type: 'punch' }>, by?: Vec3, who?: Vec3): void {
  if (e.phase === 'windup') {
    // Theirs is a long tell with a grunt of its own: the air comes with the swing itself.
    if (e.by === 'officer') sfx.swing(by, COMES_ROUND);
    return;
  }
  // On an officer it is heard with their own hit event, which knows which officer it was.
  if (e.hit && e.target !== 'officer') sfx.punch(who);
  else if (!e.hit && e.by !== 'officer') sfx.swing(by);
}

type Hittable = Pick<World, 'civilians' | 'walkers' | 'ems' | 'fireCrew' | 'k9'>;

/**
 * Where the person a punch landed on stands (`suspect`: where the suspect is). Whoever took it, it was heard from
 * the suspect, and it was he who grunted (found Dec 25).
 */
export function punchedAt(
  w: Hittable,
  e: Extract<SimEvent, { type: 'punch' }>,
  suspect: Vec3,
): Vec3 | undefined {
  const id = e.target ?? '';
  const n = Number(id.split(':')[1]);
  const p =
    id === 'driver'
      ? { pos: suspect }
      : id === 'k9'
        ? w.k9?.dog
        : id === 'k9:handler'
          ? w.k9?.handler
          : id.startsWith('medic:')
            ? w.ems?.medics[n]
            : id.startsWith('fire:')
              ? w.fireCrew?.men[n]
              : (w.walkers[walkerIndex(id)] ?? w.civilians.find((x) => x.id === id));
  return p && { ...p.pos, y: p.pos.y + 1.2 };
}
