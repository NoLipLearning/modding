import type { TwistId } from '@ci/shared';
import { createRng } from '../rng';
import type { DriverState, World } from '../types';
import { driverSay, setState } from './actions';
import { bump } from './mood';

/** Narration for each twist, used by the event log, the incident video and the review. */
export const TWIST_TEXT: Record<TwistId, string> = {
  waistband: 'The driver pulls a handgun from his waistband.',
  pullAway: 'While being handcuffed, the driver pulls away.',
  boltPatdown: 'During the pat-down, the driver breaks away and runs.',
  fakeSurrender: 'The driver raises his hands, then suddenly reaches back into the car.',
  stall: 'The driver refuses to get out of the car.',
  liesCar: "The driver's story about the car doesn't match the registration.",
  grandson: 'His drunk grandson is inside and does not want police there.',
};

/** Secretly picks 0-2 twists for this run. Uses its own seeded stream so other rolls are unchanged. */
export function rollTwists(world: World): TwistId[] {
  const mode = world.opts.twists ?? 'none';
  if (mode === 'none') return [];
  if (Array.isArray(mode)) return [...mode];
  if (mode === 'asHappened') return [...(world.incident.asHappened.twists ?? [])];
  const rng = createRng((world.seed ^ 0x9e3779b9) >>> 0);
  const max = world.incident.maxTwists ?? 2;
  const out: TwistId[] = [];
  for (const t of world.incident.twists ?? []) {
    const roll = rng.next();
    if (out.length < max && t.intents.includes(world.driver.intent) && roll < t.odds) out.push(t.id);
  }
  return out;
}

export const hasTwist = (w: World, id: TwistId): boolean =>
  w.twists.includes(id) && !w.twistsFired.includes(id);

/** Logs a twist as it happens (each fires once, and only if its preconditions still hold). */
export function fireTwist(world: World, id: TwistId): void {
  if (world.twistsFired.includes(id)) return;
  world.twistsFired.push(id);
  world.events.push({ t: world.t, type: 'twist', id, text: TWIST_TEXT[id] });
}

/** Sets up twist state at the start of the run. */
export function applyTwists(world: World): void {
  const d = world.driver;
  if (world.twists.includes('waistband')) {
    d.waistGun = true;
    // The gun is on him, not in the car: no reach into the car.
    d.beatDone = true;
  }
  if (world.twists.includes('stall')) d.exitAt += 40;
}

const DRAW_STATES: readonly DriverState[] = ['standing', 'hands_up', 'holding', 'kneeling'];

/** Per-tick twist timers: waistband draw and fake surrender. */
export function updateTwists(world: World): void {
  const d = world.driver;
  if (d.ragdolled || d.state === 'cuffed' || d.state === 'down') return;
  if (d.state === 'standing' && d.waistGun && !d.drawAt && d.t > 0.5)
    d.drawAt = world.t + world.rng.range(9, 16);
  if (d.waistGun && d.drawAt && world.t >= d.drawAt) {
    d.drawAt = 0;
    if (!DRAW_STATES.includes(d.state)) return;
    d.waistGun = false;
    d.gunOut = true;
    d.phoneOut = false;
    d.intent = 'fight';
    fireTwist(world, 'waistband');
    world.events.push({ t: world.t, type: 'reveal', item: 'gun' });
    setState(world, 'armed');
    d.fireCd = d.firstShot;
    driverSay(world, "You ain't taking me in!", true);
    return;
  }
  if (hasTwist(world, 'fakeSurrender') && d.state === 'hands_up' && !d.surrenderAt)
    d.surrenderAt = world.t + world.rng.range(2, 4);
  if (d.surrenderAt && world.t >= d.surrenderAt) {
    d.surrenderAt = 0;
    if (d.state !== 'hands_up' || d.gunOut) return;
    fireTwist(world, 'fakeSurrender');
    bump(world, 'deception', 20);
    if (d.waistGun) {
      d.drawAt = world.t;
      return;
    }
    d.beatDone = true;
    setState(world, 'reaching');
    world.events.push({ t: world.t, type: 'reach' });
    driverSay(world, 'Hold on—', true);
  }
}
