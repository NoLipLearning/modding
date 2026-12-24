import { dist2d } from '@ci/shared';
import type { K9Unit } from './k9';
import { isCrisis } from './k9Calm';
import { driverSay, setState } from './driver/actions';
import { officerSay, radio } from './mission';
import { findPath } from './nav';
import { P } from './ragdoll/body';
import { startRagdoll } from './ragdoll/control';
import { allSuspects, asSuspect, suspectAt } from './suspects';
import { DT, type Driver, type World } from './types';
import { walkStep } from './walk';

/**
 * The K9 after a runner (Eric's K9 plan, step 2). Somebody on foot runs, the officer sends the dog (or
 * his handler does, a few seconds later), he runs the man down and gets him by the pants. The pants
 * come down, the man goes down with them, and the dog hangs on until the cuffs are on.
 * He is never sent at a gun or a knife, and he leaves a man alone once he is cuffed.
 */

/** Faster than anybody on two legs (a healthy runner does about 4.9). */
const SPRINT = 6.6;
const BITE_M = 0.85;
/** The handler sends him by himself after this long. */
const HANDLER_SENDS_S = 3.5;
/** From his ankles to the dog's middle, while he pulls. */
const PULL_M = 0.62;
/** A chase he can't finish is called off. */
const GIVE_UP_S = 25;
/** How long he hangs on to the pants if nobody comes with the cuffs. */
const HOLD_S = 25;

export const SEND_LINES = [
  'Get him! Get him, Biscuit!',
  'Biscuit! Go!',
  "Sir, that's a dog. You can't outrun a dog.",
];
export const CAUGHT_RADIO =
  "K9 Unit 9: Sergeant Biscuit has him by the pants. It's just the pants. We think.";
export const CAUGHT_LINES = [
  "Ow! He's got my pants! He's got my pants!",
  'Okay! Okay! My pants! Get him off my pants!',
  "Dude, my pants! I'm not wearing the good ones!",
];

/** Somebody the dog may be sent after: on foot, running, with nothing in his hands. Suspect index, or -1. */
export function runner(world: World): number {
  // Nobody sets a dog on the man by the pond.
  if (isCrisis(world)) return -1;
  const runs = (d: Driver): boolean =>
    d.state === 'flee' && !d.escaped && !d.gunOut && !d.knifeOut && d.hp > 0;
  // An officer's order comes in the turn of the suspect it is about: that one first.
  return runs(world.driver) ? world.si : allSuspects(world).findIndex(runs);
}

/** Where the cloth is: between his ankles. */
function feetOf(d: Driver): { x: number; z: number } {
  const p = d.ragdoll?.pos;
  if (!p) return { x: d.pos.x - Math.sin(d.yaw) * 0.6, z: d.pos.z - Math.cos(d.yaw) * 0.6 };
  const [l, r] = [P.footL * 3, P.footR * 3];
  return { x: (p[l]! + p[r]!) / 2, z: (p[l + 2]! + p[r + 2]!) / 2 };
}

const free = (k: K9Unit): boolean =>
  k.phase !== 'waiting' && k.phase !== 'gone' && !k.chase && !k.bolt && !k.down && !k.lame;

/** True when this officer can send the dog right now. */
export function canSendDog(world: World): boolean {
  const k = world.k9;
  const o = world.officer;
  return !!k && free(k) && o.alive && !o.down && !o.seated && runner(world) >= 0;
}

function send(world: World, who: number): void {
  const k = world.k9!;
  k.chase = { who, at: world.t, pathAt: 0, caught: -1 };
  delete k.petUntil;
  k.path = [];
  k.dog.mode = 'walk';
  world.events.push({ t: world.t, type: 'k9', result: 'sent' });
}

/** The officer's order. */
export function sendDog(world: World): void {
  const n = world.k9!.sent ?? 0;
  world.k9!.sent = n + 1;
  delete world.k9!.tired;
  send(world, runner(world));
  officerSay(world, SEND_LINES[((world.seed >>> 4) + n) % SEND_LINES.length]!);
}

/** He is done with the man: back to waiting about, pleased with himself. */
function letGo(world: World, mode: 'play' | 'stand' | 'sit'): void {
  const k = world.k9!;
  delete k.chase;
  k.phase = 'result';
  k.since = world.t;
  k.dog.mode = mode;
}

/** Runs the chase and the hold. True while the dog is busy with it (the rest of his visit waits). */
export function updateChase(world: World): boolean {
  const k = world.k9!;
  if (!k.chase) {
    const who = free(k) ? runner(world) : -1;
    if (who < 0) {
      delete k.sawRun;
      return false;
    }
    k.sawRun ??= world.t;
    if (k.tired || world.t - k.sawRun < HANDLER_SENDS_S) return false;
    send(world, who);
  }
  const c = k.chase!;
  const d = suspectAt(world, c.who);
  if (!d || d.escaped || d.hp <= 0 || d.state === 'cuffed') {
    letGo(world, d?.state === 'cuffed' && c.caught >= 0 ? 'play' : 'stand');
    return true;
  }
  const dog = k.dog;
  if (c.caught < 0) {
    // He stopped, fell or pulled something: that is the officers' business again.
    // Beaten once, his handler doesn't send him again. An officer still can.
    if (world.t - c.at > GIVE_UP_S) k.tired = true;
    if (d.state !== 'flee' || d.gunOut || d.knifeOut || k.tired) {
      letGo(world, 'stand');
      return true;
    }
    if (dist2d(dog.pos, d.pos) > BITE_M) {
      if (world.t >= c.pathAt || !k.path.length) {
        k.path = findPath(world.level, dog.pos, d.pos) ?? [{ ...d.pos }];
        c.pathAt = world.t + 0.3;
      }
      dog.yaw = walkStep(world, dog.pos, k.path, SPRINT, 0.25).yaw;
      return true;
    }
    c.caught = world.t;
    k.path = [];
    dog.mode = 'tug';
    asSuspect(world, c.who, () => {
      startRagdoll(world, 'takedown');
      setState(world, 'prone');
      world.driver.pantsDown = true;
      world.events.push({ t: world.t, type: 'k9', result: 'grab', ...(c.who ? { si: c.who } : {}) });
      driverSay(world, CAUGHT_LINES[(world.seed >>> 5) % CAUGHT_LINES.length]!, true);
    });
    radio(world, CAUGHT_RADIO);
    return true;
  }
  // Back on his feet, or something in his hand: the dog lets go and gets clear, and the pants come up.
  if (d.gunOut || d.knifeOut || ['flee', 'rising', 'armed', 'reaching', 'standing'].includes(d.state)) {
    delete d.pantsDown;
    letGo(world, 'stand');
    return true;
  }
  // Hanging on: he backs off with the cloth in his teeth, always at the ankles.
  const feet = feetOf(d);
  const out = Math.hypot(feet.x - d.pos.x, feet.z - d.pos.z) || 1;
  const spot = {
    x: feet.x + ((feet.x - d.pos.x) / out) * PULL_M,
    z: feet.z + ((feet.z - d.pos.z) / out) * PULL_M,
  };
  const far = Math.hypot(spot.x - dog.pos.x, spot.z - dog.pos.z);
  const s = far > 0.03 ? Math.min(1, (2 * DT) / far) : 0;
  dog.pos.x += (spot.x - dog.pos.x) * s;
  dog.pos.z += (spot.z - dog.pos.z) * s;
  dog.yaw = Math.atan2(feet.x - dog.pos.x, feet.z - dog.pos.z);
  if (world.t - c.caught > HOLD_S) letGo(world, 'sit');
  return true;
}
