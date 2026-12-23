import type { World } from '../types';
import { personOf } from '../stage';
import type { Expression } from './expressions';
import { toneOf } from '../laughs';
import { canAct } from './gestures';

/**
 * The take: somebody hears a line about them and their whole body answers, once, and holds it. In
 * comedy the laugh is on the face of whoever is listening, so a listener's face from a line's `acting`
 * can bring one along. One at a time and not often: with two of them at once nobody knows where to look.
 *
 *  - `jump`: a quick dip, up and back, and held there;
 *  - `freeze`: shoulders up round the ears and dead still.
 */
export type Take = 'jump' | 'freeze';
const TAKES: Partial<Record<Expression, Take>> = {
  stunned: 'jump',
  mockShock: 'jump',
  offended: 'jump',
  alarmed: 'jump',
  disbelief: 'jump',
  disgusted: 'jump',
  caught: 'freeze',
  frozen: 'freeze',
};
/** Seconds from one to the next, whoever does it. */
export const TAKE_GAP = 12;
/** How long everyone else keeps their hands still, so that it is seen. */
export const TAKE_HOLD = 1.7;
/** Nobody's shock is a joke here. */
export const NO_JOKE = ['person-in-crisis', 'slumped-driver', 'welfare-check'];

const drawn = (w: World) =>
  w.officer.weapon > 0 ||
  (w.officers ?? []).some((o) => o.weapon > 0) ||
  [w.driver, ...w.extras].some((d) => d.gunOut || d.knifeOut);

/** `who` has just pulled this face at what somebody else said: gives it a take, if there is room for one. */
export function bigTake(world: World, who: string, name: Expression): void {
  // The dry calls are played straight: there they go stiff, nobody jumps.
  const kind = TAKES[name] && toneOf(world.incident) === 'dry' ? 'freeze' : TAKES[name];
  const s = world.scene;
  if (!kind || !s || NO_JOKE.includes(world.incident.id) || world.incident.real) return;
  if (s.took && world.t - s.took.t < TAKE_GAP) return;
  const face = personOf(world, who)?.stage?.face;
  // Only with a face that begins now: the body and the face go together.
  if (face?.from !== world.t || face.name !== name) return;
  if (drawn(world) || !canAct(world, who)) return;
  face.take = kind;
  s.took = { t: world.t, who };
}

/** Somebody's take is being held: everyone but the one talking leaves their hands where they are. */
export const holdStill = (world: World): boolean =>
  !!world.scene?.took && world.t - world.scene.took.t < TAKE_HOLD;
