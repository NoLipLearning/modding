import { wrapAngle } from '@ci/shared';
import { checkCondition } from './mission';
import type { PlayerInput, World } from './types';

/** How far the officer walks, and how far they turn (radians), before "move" and "look" count. */
const WALK_M = 1.5;
const TURN_RAD = 0.6;
/** Seconds a step stays up before it can finish, unless the step says otherwise. */
const HOLD_S = 1.5;

export function setFlag(w: World, name: string): void {
  if (w.mission.flags.includes(name)) return;
  w.mission.flags.push(name);
  w.events.push({ t: w.t, type: 'flag', name });
}

/**
 * The ride-along tutorial (an incident with `tutorial` steps). Watches what the first officer does
 * and sets `did:*` flags the steps' conditions can use: moved, looked, light (flashlight switched), pistol, taser,
 * holster, notes. Then it walks the steps in order: each is announced with a `tutorial` event
 * when it comes up, and finishes once it has been up for its `hold` time and its `done` holds.
 * Pure sim: the same inputs always give the same steps.
 */
export function updateTutorial(world: World, input: PlayerInput | undefined): void {
  const tut = world.mission.tut;
  const steps = world.incident.tutorial;
  const o = world.officers[0];
  if (!tut || !steps || !o || (world.opts.patrol && !world.opts.rideAlong)) return;
  if (world.tick === 1 && tut.step === 0) {
    tut.x = o.pos.x;
    tut.z = o.pos.z;
    tut.yaw = o.yaw;
  }
  if (Math.hypot(o.pos.x - tut.x, o.pos.z - tut.z) > WALK_M) setFlag(world, 'did:moved');
  if (Math.abs(wrapAngle(o.yaw - tut.yaw)) > TURN_RAD) setFlag(world, 'did:looked');
  if (input?.flashlightToggle) setFlag(world, 'did:light');
  if (o.weapon === 1) setFlag(world, 'did:pistol');
  if (o.weapon === 2) setFlag(world, 'did:taser');
  if (o.weapon === 0 && world.mission.flags.includes('did:taser')) setFlag(world, 'did:holster');
  if (input?.notes) setFlag(world, 'did:notes');

  const step = steps[tut.step];
  if (!step) return;
  if (tut.at < 0) {
    tut.at = world.t;
    world.events.push({ t: world.t, type: 'tutorial', id: step.id, n: tut.step, text: step.say });
  } else if (world.t - tut.at >= (step.hold ?? HOLD_S) && checkCondition(world, step.done)) {
    tut.step += 1;
    tut.at = -1;
  }
}
