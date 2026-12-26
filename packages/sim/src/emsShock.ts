import type { Vec3 } from '@ci/shared';
import { dropPerson } from './bodies';
import { onFoot, type OnFoot } from './carHit';
import { tase } from './combat';
import type { EmsCall } from './ems';
import { suspectOf } from './emsPatient';
import { floored } from './handsOn';
import { officerWho } from './others';
import { P, type Ragdoll } from './ragdoll/body';
import { shock } from './ragdoll/tase';
import { createRng } from './rng';
import { POSES } from './skeleton';
import { asSuspect } from './suspects';
import { TASED } from './tased';
import { say } from './dialogue/floor';
import type { World } from './types';

/**
 * The medic's countdown (Eric, Dec 25: "three, two, one, and everybody gets their hands off"). Only for a
 * heart that has stopped, which is at most once a call. Whoever is still up against the patient when it goes
 * off gets the same as he does: they lock up and shake like under the taser (`ragdoll/tase.ts`) and go over.
 * Mostly that is an officer who was told, now and then it is the medic's own partner.
 */
export const SHOCK = {
  /** This near any part of him is touching (m): standing on him, over him or right up against him. */
  touch: 0.45,
  /** Seconds between the numbers. */
  beat: 1.05,
  /** How long he shakes himself. */
  patient: 0.9,
  /** One in so many partners is not listening. */
  dozy: 0.22,
} as const;

/** What the medic says at each number; with somebody too close, it is said to them. */
const COUNT = {
  three: ['Okay. Three.', 'Charged. Three.', 'Here we go. Three.'],
  two: ['Two.'],
  twoYou: ['Two. Hands off! Hands off!', 'Two. Officer, hands!', 'Two. Back up, back up.'],
  one: ['One. Clear!'],
} as const;
const TOLD = ['I said clear!', 'I counted! I counted down!', 'Three, two, one! What do you people want?'];
const TOLD_PARTNER = ['Aw, come on, man!', 'Again? Again?', 'I was counting, dude!'];

/** The patient's body, whoever it is. */
const bodyOf = (world: World, id: string): Ragdoll | undefined =>
  suspectOf(world, id)?.ragdoll ?? world.bodies?.[id]?.rd ?? undefined;

const PARTS = [P.head, P.neck, P.pelvis, P.handL, P.handR, P.kneeL, P.kneeR, P.footL, P.footR];
/** Everybody on their feet who is up against the patient. The crew at work are kneeling beside him, not on him. */
export function touching(world: World, id: string): OnFoot[] {
  const rd = bodyOf(world, id);
  if (!rd) return [];
  return onFoot(world).filter(
    (p) =>
      p.kind !== 'medic' &&
      p.id !== id &&
      PARTS.some((k) => Math.hypot(rd.pos[k * 3]! - p.pos.x, rd.pos[k * 3 + 2]! - p.pos.z) < SHOCK.touch),
  );
}

const pick = (world: World, n: number) => createRng((world.seed ^ Math.imul(n, 0x9e3779b1)) >>> 0);
/** Whether the second medic has missed it, this time. */
export const dozes = (world: World, e: EmsCall): boolean =>
  e.medics.length > 1 && pick(world, 77).next() < SHOCK.dozy;

/** Three, two, one: `n` is the number. It is said over anybody: he has to be heard. */
export function countDown(world: World, id: string, n: 3 | 2 | 1): void {
  const rng = pick(world, 80 + n);
  const near = n === 2 && touching(world, id).some((p) => p.kind === 'officer');
  const text = rng.pick(n === 3 ? COUNT.three : n === 1 ? COUNT.one : near ? COUNT.twoYou : COUNT.two);
  say(world, { type: 'speak', who: 'medic', text }, { how: 'cut' });
}

/** It goes off. */
export function shockPatient(world: World, e: EmsCall, id: string): void {
  if (e.done.includes('shock')) return;
  const rd = bodyOf(world, id);
  if (!rd) return;
  const at: Vec3 = { x: rd.pos[P.neck * 3]!, y: rd.pos[P.neck * 3 + 1]!, z: rd.pos[P.neck * 3 + 2]! };
  const got = touching(world, id);
  const mate = dozes(world, e) ? onFoot(world).find((p) => p.id === 'medic:1') : undefined;
  if (mate && Math.hypot(mate.pos.x - at.x, mate.pos.z - at.z) < 1.8) got.push(mate);
  // Him first: a short one, and no leaping off the ground.
  shock(world, rd, { id, yaw: 0, pose: POSES.down, vx: 0, vz: 0, lying: true });
  if (rd.tased) rd.tased.zap = world.t - TASED.cycle + SHOCK.patient;
  world.events.push({ t: world.t, type: 'emsShock', at, got: got.map((p) => p.id) });
  for (const p of got) zap(world, p);
  if (got.length)
    say(
      world,
      {
        type: 'speak',
        who: 'medic',
        text: pick(world, 90).pick(mate && got.length === 1 ? TOLD_PARTNER : TOLD),
      },
      { how: 'wait' },
    );
}

/** The same for everybody: rigid, shaking, over, and up again when it has worn off. */
function zap(world: World, p: OnFoot): void {
  if (world.reels) delete world.reels[p.id];
  if (p.kind === 'suspect') return asSuspect(world, p.i, () => tase(world));
  if (p.kind === 'officer') {
    const o = world.officers[p.i]!;
    dropPerson(world, officerWho(p.i), 'tase');
    o.alive = false;
    o.down = { at: world.t, until: world.t + TASED.cycle, prog: 0, heldAt: -1, tased: true };
    world.events.push({ t: world.t, type: 'officerFell', ...(p.i ? { oi: p.i } : {}) });
    return;
  }
  dropPerson(world, p.id, 'tase', { up: true });
  floored(world, p, TASED.cycle);
}
