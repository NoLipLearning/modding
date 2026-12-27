import { dist2d, type BeatName, type FaceName, type SimEvent, type Vec3 } from '@ci/shared';
import { holdStill } from './dialogue/takes';
import { otherBody, othersIn } from './others';
import { lineOfSight } from './raycast';
import { actBeat, faceFresh, facePassing, faceUntil, personOf } from './stage';
import { windingUp } from './tells';
import type { Civilian, Driver, World } from './types';

/**
 * Small starts and glances ("make everything in the game more fluid", Eric): a door slams, a car goes into
 * something, somebody hits the floor, and whoever is near jumps a little and looks where it came from, one
 * after the other. Looks only: nobody's mood, state or path changes, and no dice are thrown (the moment comes
 * from who they are), so every rule and every co-op player gets the same. It works for suspects, bystanders,
 * medics, firefighters, the handler and passers-by; what somebody then decides to do is up to `crowd.ts` and
 * their own rules.
 */
export type Jolts = {
  /** How many of `world.events` have been looked at. */
  at: number;
  /** Until when somebody has had enough of starts, and how loud the last one was. */
  had: Record<string, { until: number; loud: number }>;
  /** Where they look for it, and when. */
  look: Record<string, { x: number; z: number; from: number; until: number }>;
  /** Doors somebody walked into and opened this tick, and where they stood (`walk.ts`, `doors.ts`). */
  opened?: { id: string; x: number; z: number }[];
};

type Noise = {
  at: { x: number; y?: number; z: number };
  /** How far it is noticed (m), and inside what distance it makes them jump. */
  far: number;
  near: number;
  /** 0 is only worth a glance and has to be seen; 3 is a gunshot. */
  loud: 0 | 1 | 2 | 3;
  /** Whose own doing or misfortune it is: they have other things on their mind. */
  not?: readonly string[];
};

const JUMP: Record<Noise['loud'], readonly BeatName[]> = {
  0: ['drawBack', 'recoil'],
  1: ['drawBack', 'startle', 'recoil'],
  2: ['startle'],
  3: ['duck'],
};
/** A suspect's hands are how the player reads danger: he only starts with them open and in sight. */
const SUSPECT: Partial<Record<BeatName, BeatName>> = { recoil: 'drawBack' };
const FACES: Record<Noise['loud'], readonly FaceName[]> = {
  0: ['wincing', 'mockShock'],
  1: ['alarmed', 'wincing', 'mockShock'],
  2: ['alarmed', 'mockShock'],
  3: ['terrified', 'alarmed'],
};
/** Seconds before the same person starts again at something no louder. */
const AGAIN_S = [6, 4, 2.2, 1.6] as const;
const LOOK_S = [0.9, 1.2, 1.6, 1.8] as const;
/** Sound, and then a moment to take it in, a little different for everybody (s). */
const SOUND = 90;

/** The middle of a door. */
function doorAt(world: World, id: string): Vec3 | undefined {
  const d = world.level.doors?.find((x) => x.id === id);
  if (!d) return undefined;
  return {
    x: d.hinge.x + (Math.cos(d.rotY) * d.width) / 2,
    y: 1.2,
    z: d.hinge.z - (Math.sin(d.rotY) * d.width) / 2,
  };
}
const suspectId = (e: { si?: number }): string => (e.si ? `extra${e.si}` : 'driver');

/** What there was to hear or see in something that happened, if anything. */
function noiseOf(world: World, e: SimEvent): Noise | undefined {
  switch (e.type) {
    case 'shot':
      return e.critter ? undefined : { at: e.from, far: 26, near: 12, loud: 3 };
    case 'taser':
      return e.critter ? undefined : { at: e.a, far: 12, near: 5, loud: 1 };
    case 'beanbag':
      return e.critter ? undefined : { at: e.a, far: 20, near: 9, loud: 2 };
    case 'door': {
      const at = doorAt(world, e.id);
      if (!at) return undefined;
      if (e.how === 'kick') return { at, far: 14, near: 8, loud: 2 };
      if (e.how === 'slam') return { at, far: 12, near: 7, loud: 2 };
      return e.how === undefined && e.open ? { at, far: 6, near: 0, loud: 0 } : undefined;
    }
    case 'punch': {
      if (e.phase !== 'land' || !e.hit) return undefined;
      const by = e.by === 'officer' ? undefined : (e.from ?? suspectId(e));
      const at = by ? personOf(world, by)?.pos : world.officers[e.oi ?? 0]?.pos;
      return at && { at, far: 9, near: 3.5, loud: 1, ...(by ? { not: [by] } : {}) };
    }
    case 'brawlHit': {
      const at = personOf(world, e.id)?.pos;
      return at && { at, far: 9, near: 3.5, loud: 1, not: [e.id, e.by] };
    }
    case 'fall':
      return e.ragdoll ? { at: e.pos, far: 8, near: 2.6, loud: 0 } : undefined;
    case 'carHit':
      return { at: e.at, far: 16, near: e.kind === 'hit' ? 8 : 3, loud: e.kind === 'hit' ? 2 : 0, not: [e.who] }; // prettier-ignore
    case 'carThump':
      return { at: e.at, far: 14, near: 6, loud: 1, not: [e.who] };
    case 'carGlass':
      return { at: e.p, far: 12, near: 6, loud: 1 };
    case 'carCrash':
      return e.at && e.speed > 2 ? { at: e.at, far: 24, near: 12, loud: 2 } : undefined;
    case 'crash':
    case 'rammed':
      return { at: e.pos, far: 26, near: 13, loud: 2 };
    case 'spiked':
      return { at: e.pos, far: 14, near: 6, loud: 1 };
    case 'mess':
      return { at: e.at, far: 16, near: 7, loud: 1 };
    case 'carSkid':
      return { at: e.at, far: 14, near: 4, loud: 1 };
    case 'emsBoom':
      return { at: e.at, far: 40, near: 24, loud: 3 };
    case 'carHonk': {
      const at = world.cars.find((c) => c.id === e.id)?.pos;
      return at && { at, far: 14, near: 5, loud: 1 };
    }
    default:
      return undefined;
  }
}

/** A steady number for each person and moment, so a crowd never jumps on one tick and never twice alike. */
function own(who: string, t: number): number {
  let h = Math.round(t * 30) + 7;
  for (let i = 0; i < who.length; i++) h = (Math.imul(h, 31) + who.charCodeAt(i)) >>> 0;
  return Math.imul(h, 0x9e3779b1) >>> 8;
}

const SUSPECT_IN: readonly Driver['state'][] = ['in_car', 'standing', 'hands_up', 'kneeling', 'cuffed'];
const CIV_IN: readonly Civilian['state'][] = ['idle', 'argue', 'film', 'handsUp', 'cower', 'kneel', 'walk'];
type Near = { who: string; pos: Vec3; suspect?: true };

/** Everybody awake, on their own two feet or in a seat, and with nothing worse going on. */
function listeners(world: World): Near[] {
  const out: Near[] = [];
  [world.driver, ...world.extras].forEach((d, i) => {
    // (Between calls there is no suspect, only his empty place.)
    if (world.opts.patrol) return;
    // (In his own turn an extra swaps places with the main one; here nobody's turn it is.)
    if (d.hp <= 0 || !SUSPECT_IN.includes(d.state) || d.ragdoll || d.slump || d.loaded) return;
    if (d.gunOut || d.knifeOut || d.brawl || d.fight?.stage || d.walkBack || windingUp(d)) return;
    if (d.stage?.move) return;
    out.push({ who: i ? `extra${i}` : 'driver', pos: d.pos, suspect: true });
  });
  for (const c of world.civilians) {
    if (c.hp <= 0 || !CIV_IN.includes(c.state) || c.fighter || c.stage?.move || world.bodies?.[c.id])
      continue;
    if (world.driver.brawl === c.id) continue;
    out.push({ who: c.id, pos: c.pos });
  }
  for (const o of othersIn(world)) if (o.up && !o.who.startsWith('officer:')) out.push(o);
  return out;
}

function hear(world: World, n: Noise, people: readonly Near[]): void {
  const j = world.jolts!;
  for (const p of people) {
    const d = dist2d(p.pos, n.at as Vec3);
    // Right on top of it, it is them who did it.
    if (d > n.far || d < 0.9 || n.not?.includes(p.who)) continue;
    const had = j.had[p.who];
    if (had && world.t < had.until && had.loud >= n.loud) continue;
    if (n.loud < 2 && !lineOfSight(world, { ...n.at, y: 1.2 }, { ...p.pos, y: 1.3 }, true)) continue;
    const k = own(p.who, world.t);
    const from = world.t + d / SOUND + 0.04 + (k % 8) * 0.035;
    j.had[p.who] = { until: from + AGAIN_S[n.loud], loud: n.loud };
    j.look[p.who] = { x: n.at.x, z: n.at.z, from: from + 0.12, until: from + LOOK_S[n.loud] + (k % 5) * 0.1 };
    if (d > n.near) continue;
    // Further off a shot is a start, not a dive.
    const loud = n.loud === 3 && d > n.near * 0.7 ? 2 : n.loud;
    const jump = JUMP[loud][k % JUMP[loud].length]!;
    const name = p.suspect ? (SUSPECT[jump] ?? jump) : jump;
    const body = personOf(world, p.who) ? undefined : otherBody(world, p.who);
    // A passer-by who is already diving or running has that to do.
    const walker = /^walker:(\d+)$/.exec(p.who);
    if (walker && world.walkers[Number(walker[1])]?.react) continue;
    actBeat(world, p.who, { do: name });
    const beats = (body ?? personOf(world, p.who)?.stage)?.beats;
    if (beats) beats[beats.length - 1] = { ...beats.at(-1)!, from };
    if (!faceFresh(world, p.who) && !facePassing(world, p.who))
      faceUntil(world, p.who, FACES[loud][k % FACES[loud].length]!, from + 1.3);
  }
}

/** How far (m) somebody can have moved between opening a door and the end of the tick. */
const SINCE = 0.4;
/** Whoever walked up to a door and opened it puts a hand to it: the one on the side it is held, not across themselves. */
function pushes(world: World, o: NonNullable<Jolts['opened']>[number]): void {
  const def = world.level.doors?.find((x) => x.id === o.id);
  const mid = doorAt(world, o.id);
  if (!def || !mid) return;
  const suspects = [world.driver, ...world.extras].flatMap((d, i): Near[] =>
    !world.opts.patrol && ['standing', 'flee'].includes(d.state) && !d.ragdoll && !windingUp(d)
      ? [{ who: i ? `extra${i}` : 'driver', pos: d.pos }]
      : [],
  );
  const civs = world.civilians.filter((c) => c.path.length && c.hp > 0).map((c) => ({ who: c.id, pos: c.pos })); // prettier-ignore
  // Crew with a patient or a stretcher in their hands put a shoulder to it instead.
  const full = (who: string) => {
    const i = who.startsWith('medic:') ? Number(who.slice(6)) : -1;
    return i >= 0 && (!!world.ems!.medics[i]!.busy || (i === 1 && !!world.ems!.grip));
  };
  // (An officer's own hands are another matter; he is in the list so nobody else gets his door.)
  const others = othersIn(world).filter((p) => p.up);
  const at = { x: o.x, y: 0, z: o.z };
  let by: Near | undefined;
  for (const p of [...suspects, ...civs, ...others])
    if (dist2d(p.pos, at) < (by ? dist2d(by.pos, at) : SINCE)) by = p;
  if (!by || by.who.startsWith('officer:') || full(by.who)) return;
  const free = { x: 2 * mid.x - def.hinge.x, z: 2 * mid.z - def.hinge.z };
  const to =
    Math.atan2(free.x - by.pos.x, free.z - by.pos.z) - Math.atan2(mid.x - by.pos.x, mid.z - by.pos.z);
  actBeat(world, by.who, { do: 'pushDoor', hand: Math.sin(to) > 0 ? 'left' : 'right' });
}

/** Once a tick, after everybody has moved and before anybody looks at anybody. */
export function updateJolts(world: World): void {
  const j = (world.jolts ??= { at: 0, had: {}, look: {} });
  const events = world.events;
  const from = Math.min(j.at, events.length);
  j.at = events.length;
  const opened = j.opened ?? [];
  delete j.opened;
  if (world.incident.real) return;
  for (const o of opened) pushes(world, o);
  let people: Near[] | undefined;
  for (let i = from; i < events.length; i++) {
    const e = events[i]!;
    const n = noiseOf(world, e);
    // While somebody holds a take, only something really loud breaks it.
    // (A bang from nowhere, as some tests make them, is heard by nobody.)
    if (n?.at && (n.loud > 1 || !holdStill(world))) hear(world, n, (people ??= listeners(world)));
  }
  for (const [who, l] of Object.entries(j.look)) {
    if (world.t >= l.until) delete j.look[who];
    else if (world.t >= l.from && !personOf(world, who)) {
      const b = otherBody(world, who);
      if (b) b.gaze = { x: l.x, z: l.z };
    }
  }
}

/** Where somebody is looking for a noise right now. */
export function joltLook(world: World, who: string): { x: number; z: number } | undefined {
  const l = world.jolts?.look[who];
  return l && world.t >= l.from && world.t < l.until ? { x: l.x, z: l.z } : undefined;
}
