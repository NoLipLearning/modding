import { dist2d, wrapAngle, type Vec3 } from '@ci/shared';
import { civActive, civSay } from '../civilians/ai';
import { onDuty } from '../crew';
import { ANYWHERE } from '../personalSpace';
import { collide } from '../player';
import { geometryNow } from '../stopCar';
import type { World } from '../types';
import { driverSay } from './actions';
import { endBrawl } from './brawl';

/**
 * Breaking up a fight together (Eric, Dec 26: "make sure the officers have to all help and break it up first").
 * With two or more officers a brawl does not stop because one of them walked up: each has to pull a man out of it
 * (`crew.pull` in the call, the use key) and stay with him, or he goes straight back in. It is over once every
 * officer who is here has a man at the same time, from both ends of the pile. Alone, `brawl.ts` is as it was.
 */
export const PULL = {
  /** Close enough to grab somebody, and how close to stay to keep him (m). */
  grab: 2,
  stay: 2.6,
  /** Left alone this long, he is off again (s). */
  loose: 1.5,
  /** How far from the middle of the fight they are dragged, and how fast (m, m/s). */
  out: 2.7,
  speed: 2.2,
  /** How far past an officer he is taken (m). */
  room: 0.9,
  /** Everybody has to have somebody for this long (s). */
  calm: 1,
  /** This close to the fight the key only ever pulls (m). */
  busy: 3.2,
  rest: 2.5,
  /** Somebody isn't helping: it blows over by itself this long after the first officer came in (s). */
  tired: 60,
} as const;

export type Held = {
  /** Which officer has him, and since when nobody has been near him. */
  oi: number;
  alone?: number;
  at: { x: number; z: number };
  /** Where he was fighting; `back` once he is on his way there again. */
  from: { x: number; z: number };
  back?: true;
};
export type Pull = {
  held: Record<string, Held>;
  /** Who has had his say about being dragged off, and about being let go. */
  said: string[];
  /** Since when there has been enough of them pulled out. */
  since: number;
  /** When it was over. */
  over?: number;
};

const civ = (w: World, id: string) => w.civilians.find((c) => c.id === id);
const posOf = (w: World, id: string): Vec3 | undefined => (id === 'driver' ? w.driver.pos : civ(w, id)?.pos);

/** This fight takes the whole crew to break up. */
export const takesAll = (w: World): boolean =>
  !!w.driver.brawl && !!w.incident.crew?.pull && !w.horde && onDuty(w).length > 1;

/** Dragged out of the fight right now. */
export const isHeld = (w: World, id: string): boolean => {
  const h = w.pull?.held[id];
  return !!h && !h.back;
};

/** The two fights in the pile: the two it started with, and everybody else. */
const sides = (w: World): string[][] => [['driver', w.driver.brawl!], Object.keys(w.pile?.spots ?? {})];
const inIt = (w: World, id: string): boolean => {
  if (id === 'driver') return w.driver.state === 'standing';
  const c = civ(w, id);
  return !!c && civActive(c) && !c.scared && c.state !== 'walk';
};
/** On his feet, so there is something to pull. */
const upright = (w: World, id: string): boolean =>
  inIt(w, id) && civ(w, id)?.state !== 'down' && !w.bodies?.[id] && !w.reels?.[id];

/** How many are pulled out, how many it takes, and whether one of the two fights has nobody on it. */
export function pullCount(w: World): { have: number; need: number; other: boolean } {
  const all = sides(w).map((s) => s.filter((id) => inIt(w, id)));
  const have = all.flat().filter((id) => isHeld(w, id)).length;
  const need = Math.min(onDuty(w).length, all.flat().length);
  return { have, need, other: all.some((s) => s.length > 1 && !s.some((id) => isHeld(w, id))) };
}

/** Which man this officer already has. */
const mine = (w: World): string | undefined => {
  const oi = w.officers.indexOf(w.officer);
  return Object.entries(w.pull?.held ?? {}).find(([, h]) => h.oi === oi && !h.back)?.[0];
};

/** Who the officer could pull out of it from here. */
export function pullHere(w: World): string | undefined {
  if (!w.officer.alive || !takesAll(w) || mine(w)) return undefined;
  const o = w.officer;
  const near = (id: string) => dist2d(posOf(w, id)!, o.pos);
  // They stand close together: whoever is most in front of the officer, not just the nearest.
  const off = (id: string) => {
    const at = posOf(w, id)!;
    return Math.abs(wrapAngle(Math.atan2(o.pos.x - at.x, o.pos.z - at.z) - o.yaw)) + near(id) * 0.3;
  };
  return sides(w)
    .flat()
    .filter((id) => w.incident.crew!.pull![id] && !isHeld(w, id) && upright(w, id) && near(id) < PULL.grab)
    .sort((a, b) => off(a) - off(b))[0];
}

const nearFight = (w: World, r: number): boolean =>
  sides(w)
    .flat()
    .some((id) => dist2d(posOf(w, id)!, w.officer.pos) < r);

/** What the use key does in the middle of this, or what is still to be done. */
export function pullHint(w: World): string | null {
  if (!takesAll(w) || !w.officer.alive) return null;
  const id = pullHere(w);
  if (id) return `F  ${w.incident.crew!.pull![id]!.label}`;
  const { have, need, other } = pullCount(w);
  if (!mine(w))
    return nearFight(w, PULL.busy * 2) ? `Grab one of them! ${have} of ${need} pulled apart` : null;
  return have >= need && other
    ? 'Stay with him! Nobody has the other fight'
    : `Stay with him! ${have} of ${need} pulled apart`;
}

/** Out he comes, past the officer's shoulder, on the side with the room. */
function spotFor(w: World, id: string): { x: number; z: number } {
  const at = posOf(w, id)!;
  const foe = civ(w, w.driver.brawl!)!.pos;
  const mid = { x: (foe.x + w.driver.pos.x) / 2, z: (foe.z + w.driver.pos.z) / 2 };
  const o = w.officer.pos;
  const way = Math.atan2(o.x - mid.x, o.z - mid.z);
  const solids = geometryNow(w).solids;
  // Not on top of somebody else who was pulled out, and not through an officer on the way: that is a face in the camera.
  const taken = Object.entries(w.pull!.held).flatMap(([k, h]) => (k !== id && !h.back ? [h.at] : []));
  const byWay = (q: Vec3, to: Vec3) => {
    const [dx, dz] = [to.x - at.x, to.z - at.z];
    const k = ((q.x - at.x) * dx + (q.z - at.z) * dz) / (dx * dx + dz * dz || 1);
    const c = Math.max(0, Math.min(1, k));
    return Math.hypot(at.x + dx * c - q.x, at.z + dz * c - q.z);
  };
  const tries = [0.9, -0.9, 1.3, -1.3, 0.5, -0.5, 1.8, -1.8].map((turn) => {
    const want = {
      x: mid.x + Math.sin(way + turn) * PULL.out,
      y: at.y,
      z: mid.z + Math.cos(way + turn) * PULL.out,
    };
    const p = { ...want };
    collide(p, 0.3, solids, ANYWHERE);
    const crowd = taken.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 0.9) ? 2 : 0;
    const through = w.officers.filter((x) => byWay(x.pos, p) < PULL.room).length;
    return { p, cost: dist2d(p, want) + crowd + through + Math.abs(Math.abs(turn) - 0.9) * 0.1 };
  });
  const { p } = tries.sort((a, b) => a.cost - b.cost)[0]!;
  return { x: p.x, z: p.z };
}

function sayOnce(world: World, id: string, which: 'off' | 'back'): void {
  const p = world.pull!;
  const key = `${id}:${which}`;
  if (p.said.includes(key)) return;
  p.said.push(key);
  const text = world.incident.crew!.pull![id]![which];
  const c = civ(world, id);
  if (id === 'driver') driverSay(world, text, true);
  else if (c) civSay(world, c, text, true);
}

/** The use key: this one comes with me. With somebody in hand already, it does nothing else. */
export function takePull(world: World): boolean {
  const id = pullHere(world);
  // Nor for a moment after it is over: a finger still on the key would throw a man who has just calmed down.
  // And with nobody free to grab, one more officer pressing it must not throw a man on the floor and end it for all.
  if (!id)
    return (
      (takesAll(world) && nearFight(world, PULL.busy)) || world.t - (world.pull?.over ?? -99) < PULL.rest
    );
  const p = (world.pull ??= { held: {}, said: [], since: -1 });
  const at = posOf(world, id)!;
  const from = p.held[id]?.from ?? { x: at.x, z: at.z };
  p.held[id] = { oi: world.officers.indexOf(world.officer), at: spotFor(world, id), from };
  world.events.push({ t: world.t, type: 'pulled', id });
  sayOnce(world, id, 'off');
  return true;
}

/** Once a tick: who is let go of, and whether that is all of them apart. */
export function updatePull(world: World): void {
  // Tased, shot at or on the floor: that ends it for everybody, whoever has hold of whom.
  const loud = (e: World['events'][number]) =>
    e.type === 'shot' || e.type === 'tased' || e.type === 'takedown';
  if (takesAll(world) && (world.driver.state !== 'standing' || world.events.some(loud))) endBrawl(world);
  const p = world.pull;
  if (!p || p.over !== undefined) return;
  if (!world.driver.brawl) {
    p.over = world.t;
    p.held = {};
    return;
  }
  const crew = onDuty(world);
  for (const [id, h] of Object.entries(p.held)) {
    const at = posOf(world, id);
    if (!at || !inIt(world, id)) {
      delete p.held[id];
      continue;
    }
    if (h.back) {
      if (Math.hypot(at.x - h.from.x, at.z - h.from.z) < 0.25) delete p.held[id];
      continue;
    }
    const o = world.officers[h.oi];
    if (o && crew.includes(o) && dist2d(o.pos, at) < PULL.stay) {
      delete h.alone;
      continue;
    }
    h.alone ??= world.t;
    if (world.t - h.alone < PULL.loose) continue;
    h.back = true;
    sayOnce(world, id, 'back');
  }
  const { have, need, other } = pullCount(world);
  if (have < need || other) p.since = -1;
  else if (p.since < 0) p.since = world.t;
}

/** Whether the crew has it broken up (or it has run out of steam). */
export const pulledApart = (w: World): boolean =>
  (!!w.pull && w.pull.since >= 0 && w.t - w.pull.since >= PULL.calm) ||
  (w.driver.brawlSeenAt >= 0 && w.t - w.driver.brawlSeenAt > PULL.tired);

/** Where somebody pulled out of the fight is going: to the officer's side, or back into it. */
export function pulledTo(w: World, id: string): { x: number; z: number } | undefined {
  const h = w.driver.brawl ? w.pull?.held[id] : undefined;
  return h && (h.back ? h.from : h.at);
}
