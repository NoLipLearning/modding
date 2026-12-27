import { dist2d, type Vec3 } from '@ci/shared';
import { arriveLate, holdUp, stroll } from './civilians/ai';
import { raiseFlag } from './mission';
import { hashSeed } from './modifiers';
import { remark } from './scene';
import { placeOf, runAct } from './stage';
import type { Civilian, World } from './types';

/**
 * Something for a third and a fourth officer to do (`crew` in an incident file, docs/scenes.md): a scene can
 * keep two of them busy talking. The others look the floor over, and what they pick up gives the ones talking
 * something new to say; and somebody has to mind the door, because people walk off with things. Alone, one
 * officer can do the looking too; nobody sneaks out on fewer than three (Eric, Dec 26: always playable solo).
 */
export const CREW = {
  /** The first stranger, and people who sneak off, come with this many officers. */
  from: 3,
  /** Officers have to be there from the start for a stranger to come with them (s). */
  start: 5,
  reach: 1.5,
  /** How long after the fight is over the first one tries, and the wait between two tries (s). */
  first: 14,
  every: 17,
  /** Close enough to an officer to be stopped, once he has gone `off` from his spot (m). */
  stop: 1.6,
  off: 1.2,
  /** Nobody sneaks off before an officer is in the room (m). */
  near: 9,
  /** He stands there caught at least this long (s), and his answer is not kept back longer than `wait`. */
  caught: 2.2,
  wait: 14,
  /** The suspect gets ideas once no officer has been within `mind` metres of him for this long (s). */
  alone: 25,
  mind: 9,
} as const;

export type Crew = {
  /** The next one tries at this time (-1: the fight is still on). */
  next: number;
  /** How many times each of them has been stopped. */
  tries: Record<string, number>;
  /** Whose turn it is in the list. */
  turn: number;
  now?: { who: string; from: Vec3; caught?: number };
  /** When somebody was last near the suspect (on two officers or more). */
  watched?: number;
  /** Waiting for a gap in the talk to be said. */
  say?: { who: string; text: string; until: number };
};

/** Players on this call, there or dropped out for a moment. */
export const crewSize = (w: World): number => w.officers.filter((o) => !o.ai).length;
/** Players who can stand in a doorway right now. */
export const onDuty = (w: World) => w.officers.filter((o) => !o.ai && !o.away && o.alive);
const civ = (w: World, id: string) => w.civilians.find((c) => c.id === id);

/** One stranger who is sure to walk in for every officer past the second. */
export function bringStrangers(world: World): void {
  const list = world.incident.crew?.strangers ?? [];
  if (world.t > CREW.start || world.opts.patrol || world.horde) return;
  list.slice(0, Math.max(0, crewSize(world) - CREW.from + 1)).forEach((want, k) => {
    const chosen = (id: string) => list.includes(id);
    const defs = world.incident.civilians ?? [];
    if (want !== 'any') {
      if (!civ(world, want))
        arriveLate(
          world,
          defs.find((d) => d.id === want)!,
        );
      return;
    }
    // Any of the walk-ons: the same one however often this is asked, unless he is here already.
    if (world.strangers?.includes(k)) return;
    const pool = defs.filter((d) => d.chance !== undefined && !chosen(d.id) && !d.twist && !civ(world, d.id));
    if (!pool.length) return;
    world.strangers = [...(world.strangers ?? []), k];
    arriveLate(world, pool[hashSeed(`stranger:${world.seed}:${k}`) % pool.length]!);
  });
}

type Find = NonNullable<NonNullable<World['incident']['crew']>['finds']>[number];
/** What the officer could pick up here. */
export function findHere(w: World): Find | undefined {
  if (!w.officer.alive || w.driver.brawl || w.mission.ended) return undefined;
  return w.incident.crew?.finds?.find((f) => {
    const at = placeOf(w, f.piece);
    const there = !w.mission.flags.includes(f.id) && w.pieces?.[f.piece]?.set !== 'gone';
    return !!at && there && dist2d(at, w.officer.pos) < (f.reach ?? CREW.reach);
  });
}
export function takeFind(world: World): boolean {
  const f = findHere(world);
  if (!f) return false;
  if (!f.stays) runAct(world, { piece: f.piece, set: 'gone' });
  raiseFlag(world, f.id);
  world.events.push({ t: world.t, type: 'found', id: f.id, text: f.text });
  return true;
}

const idle = (c: Civilian | undefined): c is Civilian =>
  !!c && ['idle', 'argue', 'film'].includes(c.state) && !c.scared && !c.fighter && c.hp > 0;

/** People who would like to be gone, one at a time, with something that isn't theirs. */
export function updateCrew(world: World): void {
  if (world.incident.crew?.until && crewSize(world) > 1 && !world.horde) {
    const c = (world.crew ??= { next: -1, tries: {}, turn: 0 });
    const near = onDuty(world).some((o) => dist2d(o.pos, world.driver.pos) < CREW.mind);
    if (near || world.driver.brawl) c.watched = world.t;
  }
  const sneaks = world.incident.crew?.sneaks;
  if (!sneaks?.length || world.horde) return;
  const c = (world.crew ??= { next: -1, tries: {}, turn: 0 });
  if (c.say && (world.t > c.say.until || remark(world, c.say.who, c.say.text))) delete c.say;
  if (world.mission.ended) return;
  if (world.driver.brawl || crewSize(world) < CREW.from) return;
  const due = sneaks.filter((s) => !s.after || world.mission.flags.includes(s.after));
  if (!due.length) return;
  if (c.next < 0) {
    const inside = due.some(({ who }) => {
      const p = civ(world, who);
      return !!p && onDuty(world).some((o) => dist2d(o.pos, p.pos) < CREW.near);
    });
    if (!inside) return;
    c.next = world.t + CREW.first;
  }
  if (c.now) return follow(world, c, c.now);
  if (world.t < c.next) return;
  for (let i = 0; i < sneaks.length; i++) {
    const s = sneaks[(c.turn + i) % sneaks.length]!;
    const p = civ(world, s.who);
    if (!due.includes(s) || !idle(p) || (c.tries[s.who] ?? 0) >= s.caught.length) continue;
    // Not under the nose of somebody who is standing right there.
    if (onDuty(world).some((o) => dist2d(o.pos, p.pos) < CREW.stop + 0.4)) continue;
    const from = { ...p.pos };
    if (!stroll(world, p, null)) continue;
    c.turn += i + 1;
    c.now = { who: s.who, from };
    raiseFlag(world, 'sneaking');
    return;
  }
}

function follow(world: World, c: Crew, now: NonNullable<Crew['now']>): void {
  const def = world.incident.crew!.sneaks!.find((s) => s.who === now.who)!;
  const p = civ(world, now.who)!;
  const over = () => {
    delete c.now;
    c.next = world.t + CREW.every;
  };
  if (now.caught !== undefined) {
    // He has said his piece, and back he goes.
    if (world.t < now.caught + CREW.caught || c.say) return;
    if (idle(p)) stroll(world, p, now.from);
    return over();
  }
  if (p.left !== undefined || p.state === 'gone') {
    raiseFlag(world, 'gotAway');
    if (def.gone) c.say = { ...def.gone, until: world.t + CREW.wait * 2 };
    return over();
  }
  const met = onDuty(world).some((o) => dist2d(o.pos, p.pos) < CREW.stop);
  const told = p.state === 'handsUp' || p.state === 'kneel';
  if (told || (p.state === 'walk' && met && dist2d(p.pos, now.from) > CREW.off)) {
    const n = c.tries[now.who] ?? 0;
    c.tries[now.who] = n + 1;
    holdUp(world, p);
    now.caught = world.t;
    c.say = { who: now.who, text: def.caught[n]!, until: world.t + CREW.wait };
    raiseFlag(world, 'caughtOne');
    return;
  }
  // Frightened, knocked down or sent somewhere else: that was that.
  if (p.state !== 'walk' || p.goal !== 'leave') over();
}
