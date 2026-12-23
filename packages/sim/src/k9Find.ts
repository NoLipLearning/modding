import { dist2d, type Vec3 } from '@ci/shared';
import { leadOfficer } from './backup';
import { say } from './dialogue/floor';
import { isCrisis } from './k9Calm';
import { k9Unit, SNIFF, TROT, type K9Unit } from './k9';
import { radio } from './mission';
import { findPath, walkable } from './nav';
import { pointAt } from './points';
import { createRng, type Rng } from './rng';
import { isStop } from './stop';
import { allSuspects, asSuspect, mainSuspect, unresolved } from './suspects';
import { DT, type World } from './types';
import { walkStep } from './walk';

/**
 * The K9 finds what people throw (Eric's K9 plan, step 3), and comes when he is called. Some runners
 * toss a baggie (or the gun in their waistband) mid-run; once things are quiet the dog noses it out and
 * stands over it. One time in three he proudly brings the officer the wrong thing first.
 * Once a shift the officer can radio for him on an ordinary call that did not get him, and sometimes
 * he is asleep. All dice here are made from the call's seed, never the call's own stream.
 */

/** Something a runner threw: where it is in the air or on the ground. `li`: its place in `world.litter`. */
export type Tossed = { what: 'bag' | 'gun'; si: number; from: Vec3; to: Vec3; at: number; li: number };

/** The dog at work on one find. `wrong`: what he brings first; `item`: what is in his mouth now. */
export type K9Find = {
  what: 'bag' | 'gun' | 'knife';
  at: Vec3;
  leg: 'fetch' | 'bring' | 'show' | 'seek' | 'nose' | 'over';
  since: number;
  wrong?: string;
  spot?: Vec3;
  item?: string;
};

export const TOSS_CHANCE = 0.4;
export const WRONG_CHANCE = 1 / 3;
export const ASLEEP_CHANCE = 0.25;
/** From the radio call to the dog getting there (seconds). */
export const K9_ETA = 20;
const FLY_S = 0.5;
/** In a hurry across the scene, on the way to whoever called. */
const RUN = 3.6;
/** He gives up on a leg he can't finish after this long, and on standing guard after GUARD_S. */
const LEG_S = 25;
const GUARD_S = 25;
/** How long his handler takes to bag a baggie. */
const BAG_S = 8;
const NOSE_S = 1.4;
const SHOW_S = 3.4;
/** He keeps this far from somebody who is not dealt with yet, whatever is lying there. */
const CLEAR_M = 4;

export const TOSS_LINES = ['Hey! I saw you throw that!', "What was that? What'd you just throw?"];
export const DENY_LINES = [
  "That's not mine.",
  "I've never seen that before in my life.",
  'Somebody must have dropped that.',
];
export const COMING_LINES = [
  "Copy, Unit 12. The K9's on his way. He was already in the car.",
  "Unit 12, K9 Unit 9 is coming to you. That's him barking.",
];
export const ASLEEP_LINE = "K9's asleep. I'm not waking him up, you wake him up.";
export const NO_DOG_LINE = 'Unit 12, negative on the K9.';
export const HERE_LINES = [
  "K9 Unit 9, we're here. Where do you want him?",
  'K9 Unit 9 on scene. Nobody feed him. I mean it this time.',
];
export const FOUND_LINES: Record<K9Find['what'], string> = {
  bag: "K9 Unit 9: Biscuit's got a baggie over here. He'd like everybody to come and look.",
  gun: 'K9 Unit 9: Biscuit found the gun. Can somebody with thumbs come and get it?',
  knife: 'K9 Unit 9: knife on the ground, by the dog. Can somebody grab that, please?',
};
/** The wrong things (client prop names), and what the officer says when handed one. */
export const WRONG_THINGS: Record<string, string> = {
  flipFlop: "That's a flip-flop, Biscuit.",
  hotDog: 'Is that a hot dog? Where did you get a hot dog?',
  tongs: 'Tongs. Okay. Thank you. Go look again.',
  can: "No, that's a beer can. That's just the street.",
};

const dice = (world: World, salt: number): Rng => createRng((world.seed ^ salt) >>> 0);

/** A call for finding things and for radioing him: not a Real Call, the person in crisis (he sits with him, k9Calm.ts), the grill, a barricade, the horde or the ride-along. */
export function ordinaryCall(world: World): boolean {
  const { incident, opts } = world;
  return !(
    incident.real ||
    incident.trip ||
    isCrisis(world) ||
    incident.tutorial ||
    incident.site?.kind === 'barricade' ||
    opts.horde ||
    opts.patrol
  );
}

/** True while the radio will take a request for him: this call has no dog, and nobody has asked this shift. */
export function canCallDog(world: World): boolean {
  return (
    world.k9 === null &&
    !world.k9Asked &&
    world.opts.k9Ask !== false &&
    !world.mission.ended &&
    ordinaryCall(world)
  );
}

/** The radio call for the K9. Asking counts, whatever the answer. */
export function callDog(world: World): void {
  if (!canCallDog(world)) return radio(world, NO_DOG_LINE);
  const rng = dice(world, 0xca11d0);
  if (rng.next() < ASLEEP_CHANCE) {
    world.k9Asked = 'asleep';
    return radio(world, ASLEEP_LINE);
  }
  world.k9Asked = 'coming';
  world.k9 = { ...k9Unit(world, world.t + K9_ETA, startFor(world)), asked: true };
  radio(world, rng.pick(COMING_LINES));
}

/** Where he gets out: by the police car (else where the call starts), on ground he can walk from. */
function startFor(world: World): Vec3 {
  const o = leadOfficer(world).pos;
  const by =
    world.cars.find((c) => c.police && !c.ai)?.pos ??
    pointAt(world, 'patrolCar') ??
    pointAt(world, world.incident.roles.officer?.start ?? 'playerStart') ??
    o;
  const away = Math.atan2(by.x - o.x, by.z - o.z);
  for (const r of [9, 6, 4])
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const p = { x: by.x + Math.sin(away + turn) * r, y: 0, z: by.z + Math.cos(away + turn) * r };
      if (walkable(world.level, p, p) && findPath(world.level, p, o)) return p;
    }
  return { ...o, y: 0 };
}

/** Somebody has a weapon in their hands. */
export const armed = (world: World): boolean =>
  allSuspects(world).some((d) => d.hp > 0 && !d.escaped && (d.gunOut || d.knifeOut || d.state === 'armed'));

/** Some runners throw what they don't want found on them. Only where a dog is here, or can be called. */
export function updateToss(world: World): void {
  const z = world.tossed;
  if (z) {
    const p = Math.min(1, (world.t - z.at) / FLY_S);
    if (world.t - z.at > FLY_S + DT) return;
    const pos = {
      x: z.from.x + (z.to.x - z.from.x) * p,
      y: z.from.y + (z.to.y - z.from.y) * p + 1.6 * p * (1 - p),
      z: z.from.z + (z.to.z - z.from.z) * p,
    };
    if (z.what === 'bag') world.litter = world.litter!.map((l, i) => (i === z.li ? { ...l, pos } : l));
    else if (world.groundGun.visible) world.groundGun.pos = pos;
    return;
  }
  const dog = world.k9 ? world.k9.phase !== 'gone' : canCallDog(world);
  if (!dog || !ordinaryCall(world)) return;
  allSuspects(world).forEach((d, si) => {
    if (world.tossed || d.state !== 'flee' || d.escaped || d.gunOut || d.knifeOut) return;
    const rng = dice(world, 0x7055ed + si * 7919);
    if (rng.next() >= TOSS_CHANCE || d.t < rng.range(1, 2.5)) return;
    const from = { x: d.pos.x, y: 1.2, z: d.pos.z };
    let to: Vec3 | null = null;
    for (let i = 0; i < 8 && !to; i++) {
      const a = d.yaw + (rng.next() < 0.5 ? -1 : 1) * rng.range(1, 2.4);
      const r = rng.range(1.8, 3.5);
      const p = { x: from.x + Math.sin(a) * r, y: 0.01, z: from.z + Math.cos(a) * r };
      if (walkable(world.level, from, p)) to = p;
    }
    if (!to) return;
    const ry = rng.range(0, 6);
    const what = d.waistGun && !world.groundGun.visible ? 'gun' : 'bag';
    world.tossed = { what, si, from, to, at: world.t, li: world.litter?.length ?? 0 };
    asSuspect(world, si, () => {
      if (what === 'gun') {
        d.waistGun = false;
        d.drawAt = 0;
        world.groundGun = { visible: true, pos: { ...from }, ry, item: 'gun' };
        world.events.push({ t: world.t, type: 'drop', pos: { ...to! }, ry, item: 'gun' });
      } else {
        world.litter = [...(world.litter ?? []), { item: 'baggie', pos: { ...from }, ry }];
        world.events.push({ t: world.t, type: 'dropItem' });
      }
      officerLine(world, rng.pick(TOSS_LINES));
    });
  });
}

/** Said by the officer who is dealing with it, if there is room. */
function officerLine(world: World, text: string): void {
  const oi = world.officers.indexOf(leadOfficer(world));
  say(world, { type: 'speak', who: 'officer', text, ...(oi > 0 ? { oi } : {}) }, { how: 'remark' });
}

/** What is lying about for him to find, not found yet. */
function loot(world: World): Pick<K9Find, 'what' | 'at'> | null {
  const g = world.groundGun;
  const z = world.tossed;
  if (z && world.t - z.at <= FLY_S + DT) return null;
  const seen = world.k9!.found ?? [];
  const gun = g.item === 'knife' ? 'knife' : 'gun';
  if (g.visible && !seen.includes(gun)) return { what: gun, at: { ...g.pos, y: 0 } };
  if (z?.what === 'bag' && !seen.includes('bag')) return { what: 'bag', at: { ...z.to, y: 0 } };
  return null;
}

/** Quiet enough to go looking: nobody running or fighting, and nobody loose beside the thing. */
const quiet = (world: World, at: Vec3): boolean =>
  !allSuspects(world).some(
    (d) =>
      (d.state === 'flee' && !d.escaped) ||
      d.state === 'struggling' ||
      (unresolved(d) && d.hp > 0 && dist2d(d.pos, at) < CLEAR_M),
  );

/** Walks him to within `near` of `to`; true once there (or as near as he can get). */
export function goTo(world: World, to: Vec3, near: number, speed: number): boolean {
  const k = world.k9!;
  if (dist2d(k.dog.pos, to) <= near) return true;
  if (!k.path.length || world.t >= (k.pathAt ?? 0)) {
    const path = findPath(world.level, k.dog.pos, to);
    if (!path?.length) return true;
    k.path = path;
    k.pathAt = world.t + 0.5;
  }
  const s = walkStep(world, k.dog.pos, k.path, speed, 0.25);
  k.dog.yaw = s.yaw;
  return s.arrived;
}

const face = (k: K9Unit, p: Vec3): void => {
  if (dist2d(k.dog.pos, p) > 0.05) k.dog.yaw = Math.atan2(p.x - k.dog.pos.x, p.z - k.dog.pos.z);
};

/** Called to a call with no stopped car to sniff: straight to the officer who wanted him. */
function arriving(world: World): boolean {
  const k = world.k9!;
  if (!k.asked || (k.phase !== 'waiting' && !k.toOfficer)) return false;
  if (k.phase === 'waiting') {
    if (world.t < k.at) return true;
    if (world.mission.ended) {
      k.phase = 'gone';
      return true;
    }
    // Somebody is waving a weapon about: he stays in the car until that is over.
    if (armed(world)) return true;
    if (isStop(world) && world.driver.state === 'in_car' && pointAt(world, 'suspectCar')) return false;
    k.toOfficer = true;
    k.phase = 'approach';
    k.since = world.t;
    k.path = [];
    world.events.push({ t: world.t, type: 'k9', result: 'arrived' });
    radio(world, dice(world, 0x4e2e).pick(HERE_LINES));
  }
  const held = armed(world);
  k.dog.mode = held ? 'stand' : 'walk';
  if (!held && (goTo(world, leadOfficer(world).pos, 2.2, RUN) || world.t - k.since > LEG_S)) {
    delete k.toOfficer;
    k.phase = 'result';
    k.since = world.t;
    k.path = [];
    k.dog.mode = 'sit';
  }
  return true;
}

/** A reachable spot a few metres off, where the wrong thing turns up. */
function elsewhere(world: World, rng: Rng, at: Vec3): Vec3 | undefined {
  for (let i = 0; i < 8; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(3, 6);
    const p = { x: at.x + Math.sin(a) * r, y: 0, z: at.z + Math.cos(a) * r };
    if (walkable(world.level, p, p) && quiet(world, p) && findPath(world.level, world.k9!.dog.pos, p))
      return p;
  }
  return undefined;
}

function begin(world: World): boolean {
  const k = world.k9!;
  const what = loot(world);
  if (!what || !quiet(world, what.at) || !findPath(world.level, k.dog.pos, what.at)) return false;
  k.found = [...(k.found ?? []), what.what];
  const rng = dice(world, 0xb15c17 + k.found.length);
  const f: K9Find = { ...what, leg: 'seek', since: world.t };
  if (rng.next() < WRONG_CHANCE) {
    const spot = elsewhere(world, rng, what.at);
    if (spot) Object.assign(f, { leg: 'fetch', spot, wrong: rng.pick(Object.keys(WRONG_THINGS)) });
  }
  k.find = f;
  k.phase = 'result';
  k.path = [];
  return true;
}

const next = (world: World, leg: K9Find['leg']): void => {
  const k = world.k9!;
  k.find!.leg = leg;
  k.find!.since = world.t;
  k.path = [];
};

function done(world: World, mode: 'play' | 'stand'): void {
  const k = world.k9!;
  delete k.find;
  k.path = [];
  k.phase = 'result';
  k.since = world.t;
  k.dog.mode = mode;
}

/** Called off after a runner: whatever is in his mouth is dropped, and he looks for the real thing again later. */
export function dropFind(world: World): void {
  const f = world.k9!.find;
  if (!f) return;
  if (f.leg === 'over') {
    delete world.k9!.find;
    return;
  }
  delete f.item;
  f.leg = 'seek';
  f.since = world.t;
}

/** Nose down for the last couple of metres. */
function noseTo(world: World, to: Vec3): boolean {
  const near = dist2d(world.k9!.dog.pos, to) < 2.4;
  world.k9!.dog.mode = near ? 'sniff' : 'walk';
  return goTo(world, to, 0.55, near ? SNIFF : TROT);
}

/** Runs his arrival when called, and his finds. True while he is busy with it (the rest of his visit waits). */
export function updateFind(world: World): boolean {
  if (!ordinaryCall(world)) return false;
  if (arriving(world)) return true;
  const k = world.k9!;
  if (k.phase !== 'result' && k.phase !== 'leaving') return false;
  if (armed(world)) {
    if (!k.find) return false;
    k.find.since += DT;
    k.dog.mode = 'stand';
    return true;
  }
  if (!k.find && !begin(world)) return false;
  const f = k.find!;
  const late = world.t - f.since > LEG_S;
  // Somebody picked it up before he got to it.
  if (['seek', 'nose', 'over'].includes(f.leg) && f.what !== 'bag' && !world.groundGun.visible) {
    done(world, f.leg === 'over' ? 'play' : 'stand');
    return true;
  }
  switch (f.leg) {
    case 'fetch':
      if (noseTo(world, f.spot!) || late) {
        f.item = f.wrong!;
        next(world, 'bring');
      }
      break;
    case 'bring':
      k.dog.mode = 'walk';
      if (goTo(world, leadOfficer(world).pos, 1.4, TROT) || late) {
        next(world, 'show');
        officerLine(world, WRONG_THINGS[f.wrong!]!);
      }
      break;
    case 'show':
      k.dog.mode = 'sit';
      face(k, leadOfficer(world).pos);
      if (world.t - f.since > SHOW_S) {
        const { pos, yaw } = k.dog;
        const at = { x: pos.x + Math.sin(yaw) * 0.6, y: 0.01, z: pos.z + Math.cos(yaw) * 0.6 };
        world.litter = [...(world.litter ?? []), { item: f.item!, pos: at, ry: yaw }];
        delete f.item;
        next(world, 'seek');
      }
      break;
    case 'seek':
      if (noseTo(world, f.at)) next(world, 'nose');
      else if (late) done(world, 'stand');
      break;
    case 'nose':
      k.dog.mode = 'sniff';
      face(k, f.at);
      if (world.t - f.since > NOSE_S) {
        next(world, 'over');
        // The same alert a sniff gives: Internal Affairs already counts it as evidence.
        world.events.push({ t: world.t, type: 'k9', result: 'alert' });
        radio(world, FOUND_LINES[f.what]);
        const d = mainSuspect(world);
        const his = f.what === 'bag' && world.tossed?.si === 0 && !d.escaped && d.hp > 0;
        if (his && dist2d(d.pos, leadOfficer(world).pos) < 15)
          say(
            world,
            { type: 'speak', who: 'driver', text: dice(world, 0xde27).pick(DENY_LINES) },
            { how: 'remark' },
          );
      }
      break;
    case 'over':
      k.dog.mode = 'stand';
      face(k, f.at);
      if (f.what === 'bag' && world.t - f.since > BAG_S) {
        world.litter = world.litter!.filter((_, i) => i !== world.tossed!.li);
        done(world, 'play');
      } else if (world.t - f.since > GUARD_S) done(world, 'stand');
      break;
  }
  return true;
}
