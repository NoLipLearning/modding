import { dist2d, type TwistId, type Vec3 } from '@ci/shared';
import { createRng } from '../rng';
import type { DriverState, World } from '../types';
import { freshLine } from './lines';
import { driverSay, setState, startExit } from './actions';
import { bump } from './mood';
import { windupReady } from '../tells';
import { aboutSuspectText } from '../suspects';

/** Narration for each twist, used by the event log, the incident video and the review. */
export const TWIST_TEXT: Record<TwistId, string> = {
  waistband: 'The driver pulls a handgun from his waistband.',
  pullAway: 'While being handcuffed, the driver pulls away.',
  boltPatdown: 'During the pat-down, the driver breaks away and runs.',
  fakeSurrender: 'The driver raises his hands, then suddenly reaches back into the car.',
  stall: 'The driver refuses to get out of the car.',
  liesCar: "The driver's story about the car doesn't match the registration.",
  grandson: 'His drunk grandson is inside and does not want police there.',
  jumpsOut: 'The driver gets out without being told.',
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
  world.events.push({ t: world.t, type: 'twist', id, text: aboutSuspectText(world, TWIST_TEXT[id]) });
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
  if (world.twists.includes('jumpsOut')) {
    const rng = createRng((world.seed ^ 0x5bd1e995) >>> 0);
    d.jumpMode = Math.floor(rng.next() * 3) as 0 | 1 | 2;
    d.jumpDelay = rng.range(2, 8);
  }
}

/** How long the "got out without being told" cue shows. */
const BAILED_CUE_S = 8;

/**
 * A driver with the jump-out twist, still seated, gets out unasked at his own moment: as the officer
 * closes in, a few seconds after reaching the window, or as the officer walks back to the car.
 */
export function updateJumpOut(world: World, atWindow: boolean, seat: Vec3): void {
  const d = world.driver;
  if (!hasTwist(world, 'jumpsOut') || d.state !== 'in_car') return;
  if (atWindow && d.atWindowAt < 0) d.atWindowAt = world.t;
  const away = dist2d(world.officer.pos, seat);
  const go =
    d.jumpMode === 0
      ? away < 6
      : d.jumpMode === 1
        ? d.atWindowAt >= 0 && world.t >= d.atWindowAt + d.jumpDelay
        : d.atWindowAt >= 0 && !atWindow && away > 8;
  if (!go) return;
  fireTwist(world, 'jumpsOut');
  startExit(world);
  d.tell = { kind: 'bailed', until: world.t + BAILED_CUE_S };
  driverSay(world, freshLine(world, 'agit'), true);
}

const DRAW_STATES: readonly DriverState[] = ['standing', 'hands_up', 'holding', 'kneeling'];

/** Per-tick twist timers: waistband draw and fake surrender. */
export function updateTwists(world: World): void {
  const d = world.driver;
  if (d.ragdolled || d.state === 'cuffed' || d.state === 'down') return;
  if (d.state === 'standing' && d.waistGun && !d.drawAt && d.t > 0.5)
    d.drawAt = world.t + world.rng.range(9, 16);
  if (d.waistGun && d.drawAt && world.t >= d.drawAt) {
    if (!DRAW_STATES.includes(d.state)) {
      d.drawAt = 0;
      return;
    }
    // Plan 16 N3: his hand drifts to his waistband for a beat before the gun is out.
    if (!windupReady(world, d, 'draw')) return;
    d.drawAt = 0;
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
