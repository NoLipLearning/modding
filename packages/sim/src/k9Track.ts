import { dist2d, roomAt, type Vec3 } from '@ci/shared';
import { leadOfficer } from './backup';
import { say } from './dialogue/floor';
import { setState } from './driver/actions';
import { coverPoints } from './driver/shootout';
import type { K9Unit } from './k9';
import { armed, canCallDog, dropFind, goTo, ordinaryCall } from './k9Find';
import { radio } from './mission';
import { findPath, walkable } from './nav';
import { eyeOf } from './player';
import { pointAt } from './points';
import { lineOfSight } from './raycast';
import { createRng, type Rng } from './rng';
import { scenePlaying } from './scene';
import { aboutSuspectText, allSuspects, asSuspect, suspectAt } from './suspects';
import { DT, type Driver, type World } from './types';

/**
 * Runners who hide, and the K9 who finds them (Eric's K9 plan). Somebody who has run out of sight may
 * duck down behind a car or a shed instead of running off the map. Whoever walks up on them finds them;
 * the dog follows where they really went, nose down, and sits and barks at the spot until an officer
 * comes. Nobody hides for good: left alone long enough they run for it again and get away as before.
 * Only on ordinary calls with a dog there, or one who can be radioed for. All dice are made from the
 * call's seed, never the call's own stream.
 */
export type Hide = {
  /** On the way there, down behind it, or done with hiding (once per call). */
  phase: 'run' | 'down' | 'over';
  at: Vec3;
  /** When this phase began. */
  since: number;
  /** An officer has said they lost him. */
  told?: true;
  /** The dog is sitting there: he is going nowhere. */
  held?: true;
};

export type K9Track = {
  who: number;
  leg: 'trail' | 'there';
  since: number;
  /** The next place on the trail, and since when he has been trying to get to it. */
  i: number;
  stepAt: number;
  /** Places in a row he could not get to (a locked door in the way). */
  stuck: number;
  /** Seconds he has stood waiting for the officer to catch up. */
  waited: number;
  barks: number;
  barkAt: number;
};

export const HIDE_CHANCE = 0.6;
/** Out of every officer's sight this long, and this far from the nearest one. */
const UNSEEN_S = 1.2;
const FAR_M = 11;
/** How far off he looks for something to get behind, and how close to an officer it may be. */
const REACH_M = 18;
const CLEAR_OF_OFFICER_M = 9;
/** Head height when he is down. */
const LOW_Y = 0.9;
/** An officer this close who can see him has found him; right on top of him, sight does not matter. */
const FOUND_M = 8;
/** Further off, only an officer looking his way spots him: this far, and this near the middle of the view. */
const SPOT_M = 18;
const SPOT_RAD = 0.45;
const ON_TOP_M = 2.2;
/** Nobody comes: he runs for it after this long (the dog's work stops the clock, up to the longest). */
export const HIDE_S = 75;
const HIDE_MAX_S = 200;
/** The dog is called off him: he waits at least this long before he dares to move. */
const DARE_S = 25;
/** A trail point every metre or so. */
const TRAIL_M = 1;
const TRAIL_MAX = 200;

/** Nose down, and still a pace somebody can jog behind. */
export const TRACK_SPEED = 3;
/** The officer is this far behind: he stops and looks round for them, but not for ever. */
const LEAD_M = 11;
const WAIT_S = 25;
const POINT_S = 5;
const TRACK_S = 90;
/** Where he sits: this far from them. */
const SIT_M = 1.4;
const BARK_EVERY_S = 3.5;
const BARK_S = 1.1;
/** After this many barks he only does it now and then. */
const BARKS = 10;
const BARK_LATER_S = 10;

export const LOST_LINES = [
  "Where'd he go? Where'd he go?",
  'I lost him. He was right there.',
  "Dispatch, I lost him. He's around here somewhere.",
];
export const OFFER_LINE = 'Copy, Twelve. You can ask for the K9. He finds people. Mostly people with food.';
export const SCENT_LINES = [
  "K9 Unit 9: Biscuit's got a scent. Just follow the dog.",
  "K9 Unit 9: nose is down, he's working. Stay behind him.",
];
export const THERE_LINES = [
  'K9 Unit 9: Biscuit says right there. Behind that.',
  "K9 Unit 9: he's sitting. That means somebody's in there.",
];
export const DOG_FOUND_LINES = [
  'No. No, no. Go home. Go home!',
  'Shh! Shh! Good dog. Shut up!',
  'Whose dog is this? Whose dog is this?',
];
export const FOUND_HIDING_LINES = [
  'Okay! Okay. You got me.',
  "I wasn't hiding. I'm just tired.",
  'How long were you gonna let me squat here?',
];

const dice = (world: World, salt: number): Rng => createRng((world.seed ^ salt) >>> 0);

/** A dog is on this call, or can still be asked for. */
const dogAbout = (world: World): boolean => (world.k9 ? world.k9.phase !== 'gone' : canCallDog(world));

/** Down behind something, and nobody has found him yet. */
export const isHiding = (d: Driver): boolean => d.hide?.phase === 'down';

/** Any officer within `far` who can see a spot, crouch high. */
const seenAt = (world: World, p: Vec3, far: number, y = LOW_Y): boolean =>
  world.officers.some(
    (o) =>
      o.alive && !o.away && dist2d(o.pos, p) < far && lineOfSight(world, eyeOf(o), { x: p.x, y, z: p.z }),
  );

/** An officer further off who has him in plain view, and is looking at him. */
const spotted = (world: World, p: Vec3): boolean =>
  world.officers.some((o) => {
    if (!o.alive || o.away || dist2d(o.pos, p) >= SPOT_M) return false;
    const off = Math.atan2(o.pos.x - p.x, o.pos.z - p.z) - o.yaw;
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > SPOT_RAD) return false;
    return lineOfSight(world, eyeOf(o), { x: p.x, y: LOW_Y, z: p.z });
  });

const nearest = (world: World, p: Vec3): number =>
  Math.min(...world.officers.filter((o) => o.alive && !o.away).map((o) => dist2d(o.pos, p)));

/** The nearest thing outdoors he can get behind that no officer can see, or nothing. */
function pickSpot(world: World, d: Driver): Vec3 | null {
  const { level } = world;
  const near = coverPoints(level)
    .map((p) => ({ p, m: dist2d(p, d.pos) }))
    .filter(
      ({ p, m }) =>
        m > 2.5 &&
        m < REACH_M &&
        nearest(world, p) > CLEAR_OF_OFFICER_M &&
        !roomAt(level, p.x, p.z) &&
        walkable(level, p, p),
    )
    .sort((a, b) => a.m - b.m || a.p.x - b.p.x || a.p.z - b.p.z);
  let tries = 0;
  for (const { p } of near) {
    if (seenAt(world, p, Infinity)) continue;
    if (++tries > 6) return null;
    const path = findPath(level, d.pos, p);
    if (!path) continue;
    let m = 0;
    path.forEach((q, i) => (m += dist2d(q, i ? path[i - 1]! : d.pos)));
    if (m < REACH_M * 1.4) return { x: p.x, y: 0, z: p.z };
  }
  return null;
}

/**
 * Only where the call says which way they run. Without that they run straight down a stretch of open
 * road and through whatever is on it (driver/ai.ts), which is no way to start from behind a shed.
 */
const hasWayOut = (world: World, d: Driver): boolean => {
  const to = d.extra ? d.extra.fleeTo : world.incident.roles.driver.fleeTo;
  return !!to && !!pointAt(world, to);
};

/** On his own two feet, nothing in his hands or his waistband, and not in the middle of something else. */
const fit = (d: Driver): boolean =>
  d.state === 'flee' &&
  !d.escaped &&
  d.hp > 0 &&
  !d.gunOut &&
  !d.knifeOut &&
  !d.waistGun &&
  !d.reachGun &&
  !d.dashTo &&
  !d.ragdoll &&
  !d.legHits &&
  !d.bleed &&
  !d.fight?.blind;

/** The dog is after him and close: no point in hiding. */
const dogOnHim = (world: World, si: number, d: Driver): boolean =>
  world.k9?.chase?.who === si && dist2d(world.k9.dog.pos, d.pos) < 12;

function officerSays(world: World, text: string): void {
  const oi = world.officers.indexOf(leadOfficer(world));
  say(world, { type: 'speak', who: 'officer', text, ...(oi > 0 ? { oi } : {}) }, { how: 'remark' });
}

/** Said by whoever is hiding; call it inside their turn. */
const hiderSays = (world: World, text: string): boolean =>
  say(world, { type: 'speak', who: 'driver', text }, { how: 'remark' });

/** Once a tick: where every runner has been, and the ones who hide. */
export function updateHide(world: World): void {
  if (!ordinaryCall(world)) return;
  const dog = dogAbout(world);
  for (let si = 0; si <= world.extras.length; si++) {
    const d = suspectAt(world, si)!;
    if (d.state === 'flee' && !d.escaped && dog) {
      const last = d.trail?.at(-1);
      if (!last || (dist2d(last, d.pos) >= TRAIL_M && d.trail!.length < TRAIL_MAX))
        d.trail = [...(d.trail ?? []), { x: d.pos.x, y: 0, z: d.pos.z }];
    }
    if (d.hide?.phase === 'over') continue;
    if (d.hide) asSuspect(world, si, () => hiding(world, si));
    else if (dog && fit(d)) maybeHide(world, si, d);
    else delete d.unseen;
  }
}

/** He is going to give up and pull a gun, or has a second one: that is for when somebody is there. */
const surprise = (world: World, si: number): boolean =>
  si === 0 && (world.wildcard?.id === 'fakeQuit' || world.wildcard?.id === 'secondGun');

function maybeHide(world: World, si: number, d: Driver): void {
  if (world.mission.ended || world.incident.shootout || world.incident.roles.driver.boltFor) return;
  if (!hasWayOut(world, d) || surprise(world, si)) return;
  if (dice(world, 0x41de + si * 7919).next() >= HIDE_CHANCE) return;
  if (nearest(world, d.pos) < FAR_M || seenAt(world, d.pos, Infinity, 1.4)) {
    delete d.unseen;
    return;
  }
  d.unseen = (d.unseen ?? 0) + DT;
  if (d.unseen < UNSEEN_S || scenePlaying(world) || armed(world) || dogOnHim(world, si, d)) return;
  // Looking for a spot is not cheap: a few times a second is plenty.
  if (world.tick % 8 !== 0) return;
  const at = pickSpot(world, d);
  if (!at) return;
  delete d.unseen;
  d.hide = { phase: 'run', at, since: world.t };
  d.path = [];
}

const over = (world: World): void => {
  const h = world.driver.hide!;
  h.phase = 'over';
  h.since = world.t;
  world.driver.path = [];
};

/** One tick of somebody hiding (in their turn). */
function hiding(world: World, si: number): void {
  const d = world.driver;
  const h = d.hide!;
  if (h.phase === 'run') {
    if (!fit(d)) return over(world);
    const there = dist2d(d.pos, h.at) < 0.6;
    if (!there && world.t - h.since < 15) return;
    if (!there || world.mission.ended || seenAt(world, d.pos, 25) || dogOnHim(world, si, d))
      return over(world);
    d.trail?.push({ x: d.pos.x, y: 0, z: d.pos.z });
    d.stayKneel = true;
    d.handsBehind = false;
    setState(world, 'kneeling');
    // Locked to something heavy, he can't get down.
    if ((d.state as string) !== 'kneeling') return over(world);
    h.phase = 'down';
    h.since = world.t;
    world.events.push({ t: world.t, type: 'hide' });
    return;
  }
  // Shot, tased, cuffed, a gun came out: that is somebody else's business now.
  if (d.state !== 'kneeling' || d.hp <= 0 || d.gunOut || d.knifeOut) return over(world);
  const rng = dice(world, 0xf0d1 + si * 7919);
  if (nearest(world, d.pos) < ON_TOP_M || seenAt(world, d.pos, FOUND_M) || spotted(world, d.pos)) {
    // Found: he stays on his knees, ready for the cuffs.
    over(world);
    d.compliance = Math.max(d.compliance, 70);
    hiderSays(world, rng.pick(FOUND_HIDING_LINES));
    return;
  }
  if (!h.told && world.t - h.since > 1.5 && !world.mission.ended) {
    h.told = true;
    officerSays(world, aboutSuspectText(world, rng.pick(LOST_LINES)));
    if (canCallDog(world)) radio(world, OFFER_LINE);
  }
  if (h.held) return;
  const k = world.k9;
  const dogWorking = !!k && (k.track?.who === si || (!!k.asked && (k.phase === 'waiting' || !!k.toOfficer)));
  const wait = world.t - h.since;
  if (wait < HIDE_S || (dogWorking && wait < HIDE_MAX_S)) return;
  // Nobody is coming: off he goes, and this time he keeps going.
  over(world);
  d.stayKneel = false;
  setState(world, 'flee');
  world.events.push({ t: world.t, type: 'flee' });
}

/** Called off for something else (a runner, gunfire): he may pick the trail up again later. */
export function dropTrack(world: World): void {
  const k = world.k9;
  if (!k?.track) return;
  // Without the dog sitting on them, they are free to run for it again.
  const h = suspectAt(world, k.track.who)?.hide;
  if (h) {
    delete h.held;
    h.since = Math.max(h.since, world.t - HIDE_S + DARE_S);
  }
  delete k.track;
  k.path = [];
}

const finish = (world: World, mode: 'play' | 'stand'): void => {
  const k = world.k9!;
  delete k.track;
  k.path = [];
  k.phase = 'result';
  k.since = world.t;
  k.dog.mode = mode;
};

/** Where on the trail he picks it up: the place nearest to him, the later one if he has crossed it twice. */
function joinTrail(dog: Vec3, trail: readonly Vec3[]): number {
  let best = 0;
  let bestM = Infinity;
  trail.forEach((p, i) => {
    const m = dist2d(p, dog);
    if (m <= bestM) [best, bestM] = [i, m];
  });
  return best;
}

function begin(world: World): boolean {
  const k = world.k9!;
  if (k.phase === 'waiting' || k.phase === 'gone' || k.toOfficer || world.mission.ended) return false;
  if (!ordinaryCall(world) || armed(world)) return false;
  const who = allSuspects(world).findIndex((d, si) => isHiding(d) && !k.tracked?.includes(si));
  const d = who < 0 ? undefined : suspectAt(world, who);
  // He gives the officers a moment to work it out for themselves.
  if (!d || world.t - d.hide!.since < 4 || !findPath(world.level, k.dog.pos, d.pos)) return false;
  k.track = {
    who,
    leg: 'trail',
    since: world.t,
    i: joinTrail(k.dog.pos, d.trail ?? []),
    stepAt: world.t,
    stuck: 0,
    waited: 0,
    barks: 0,
    barkAt: 0,
  };
  delete k.calm;
  dropFind(world);
  k.phase = 'result';
  k.path = [];
  if (!world.events.some((e) => e.type === 'k9' && e.result === 'track')) {
    const rng = dice(world, 0x5ce17);
    radio(world, rng.pick(SCENT_LINES));
  }
  world.events.push({ t: world.t, type: 'k9', result: 'track', ...(who ? { si: who } : {}) });
  return true;
}

const face = (k: K9Unit, p: Vec3): void => {
  if (dist2d(k.dog.pos, p) > 0.05) k.dog.yaw = Math.atan2(p.x - k.dog.pos.x, p.z - k.dog.pos.z);
};

/** Runs the tracking. True while the dog is busy with it (the rest of his visit waits). */
export function updateTrack(world: World): boolean {
  const k = world.k9!;
  if (!k.track && !begin(world)) return false;
  const tr = k.track!;
  const d = suspectAt(world, tr.who);
  if (!d || !isHiding(d) || world.mission.ended) {
    finish(world, tr.leg === 'there' ? 'play' : 'stand');
    return true;
  }
  // Somebody has a gun or a knife out: he stays exactly where he is.
  if (armed(world)) {
    tr.since += DT;
    tr.stepAt += DT;
    k.dog.mode = 'stand';
    return true;
  }
  if (tr.leg === 'trail') trail(world, tr, d);
  else guard(world, tr, d);
  return true;
}

function trail(world: World, tr: K9Track, d: Driver): void {
  const k = world.k9!;
  if (world.t - tr.since > TRACK_S || tr.stuck >= 3) {
    k.tracked = [...(k.tracked ?? []), tr.who];
    return finish(world, 'stand');
  }
  const o = leadOfficer(world);
  if (tr.waited < WAIT_S && o.alive && dist2d(o.pos, k.dog.pos) > LEAD_M) {
    // Too far ahead: he looks round for whoever is meant to be following.
    tr.waited += DT;
    tr.since += DT;
    tr.stepAt += DT;
    k.dog.mode = 'stand';
    face(k, o.pos);
    return;
  }
  const pts = d.trail ?? [];
  const p = pts[tr.i];
  // Nose down once he is on it.
  k.dog.mode = p && dist2d(k.dog.pos, p) > 2.5 ? 'walk' : 'sniff';
  if (p && dist2d(k.dog.pos, d.pos) > SIT_M) {
    const there = goTo(world, p, 0.5, TRACK_SPEED);
    if (there || world.t - tr.stepAt > POINT_S) {
      tr.stuck = there ? 0 : tr.stuck + 1;
      tr.i++;
      tr.stepAt = world.t;
      k.path = [];
    }
    return;
  }
  if (!goTo(world, d.pos, SIT_M, TRACK_SPEED) && world.t - tr.stepAt < POINT_S * 2) return;
  // As near as he can get is not near enough: he has lost it.
  if (dist2d(k.dog.pos, d.pos) > SIT_M * 2) {
    k.tracked = [...(k.tracked ?? []), tr.who];
    return finish(world, 'stand');
  }
  tr.leg = 'there';
  tr.since = world.t;
  k.path = [];
  d.hide!.held = true;
  const rng = dice(world, 0x7e4e + tr.who);
  world.events.push({ t: world.t, type: 'k9', result: 'found', ...(tr.who ? { si: tr.who } : {}) });
  radio(world, rng.pick(THERE_LINES));
  asSuspect(world, tr.who, () => hiderSays(world, rng.pick(DOG_FOUND_LINES)));
}

/** Sat at the hiding place, barking, until an officer comes. */
function guard(world: World, tr: K9Track, d: Driver): void {
  const k = world.k9!;
  face(k, d.pos);
  if (world.t >= tr.barkAt) {
    tr.barks++;
    tr.barkAt = world.t + (tr.barks < BARKS ? BARK_EVERY_S : BARK_LATER_S);
    tr.since = world.t;
    world.events.push({ t: world.t, type: 'k9', result: 'bark' });
  }
  k.dog.mode = world.t - tr.since < BARK_S ? 'bark' : 'sit';
}
