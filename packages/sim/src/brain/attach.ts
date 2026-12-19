import { dist2d, type Vec3 } from '@ci/shared';
import type { Driver, World } from '../types';
import { driverHint } from './hints';
import { noticeFight } from './life';
import { noticed } from './memory';
import { makeBrain, type Brain } from './traits';

/** The brain for a suspect or driver, agreeing with the personality and temper they just rolled. */
export function driverBrain(world: World, d: Driver, personId: string): Brain {
  return makeBrain(world.seed, personId, driverHint(d.personality?.id, d.temper.start));
}

/** How far a gunshot, a taser crack, a spray or an order carries (metres). */
const HEARD = { shot: 45, taser: 18, spray: 12, ordered: 8, punch: 14, aid: 10 } as const;

type Listener = { brain: Brain; pos: Vec3 };

/** Everyone in the world who has a brain and a place, in a fixed order. */
function listeners(world: World): Listener[] {
  const out: Listener[] = [];
  const add = (b: Brain | undefined, pos: Vec3) => {
    if (b) out.push({ brain: b, pos });
  };
  // Patrol keeps a placeholder suspect hidden under the map: not a person.
  if (!world.opts.patrol) add(world.driver.brain, world.driver.pos);
  for (const x of world.extras) add(x.brain, x.pos);
  for (const c of world.civilians) if (c.state !== 'gone') add(c.brain, c.pos);
  for (const w of world.walkers) add(w.brain, w.pos);
  for (const o of world.officers) if (o.ai) add(o.brain, o.pos);
  if (world.k9) add(world.k9.brain, world.k9.dog.pos);
  return out;
}

/**
 * Lets everyone nearby note what just happened, from the events the sim already records (a shot, a
 * taser, spray, an order shouted). Changes nothing but their own memory: no behavior reads it yet.
 * Cheap on a quiet tick: it only looks at events it has not seen.
 */
export function feedBrains(world: World): void {
  const from = world.brainAt ?? 0;
  const events = world.events;
  if (from >= events.length) return;
  world.brainAt = events.length;
  let people: Listener[] | null = null;
  for (let i = from; i < events.length; i++) {
    const e = events[i]!;
    let at: Vec3 | null = null;
    let kind: keyof typeof HEARD | null = null;
    let who: string | undefined;
    if (e.type === 'shot') {
      kind = 'shot';
      at = e.from;
      who = e.by;
    } else if (e.type === 'taser') {
      kind = 'taser';
      at = e.a;
      who = 'officer';
    } else if (e.type === 'spray') {
      kind = 'spray';
      at = e.a;
      who = 'officer';
    } else if (e.type === 'cmd') {
      kind = 'ordered';
      at = world.officers[0]?.pos ?? null;
      who = 'officer';
    } else if (e.type === 'punch' && e.phase === 'land' && e.by === 'officer') {
      // Someone saw the officer hit somebody. The punch has no spot of its own: it is where they stand.
      kind = 'punch';
      at = world.officers[e.oi ?? 0]?.pos ?? null;
      who = 'officer';
    } else if (e.type === 'aid' || e.type === 'revived' || (e.type === 'emsTreat' && e.outcome !== 'dead')) {
      // The officer helped someone (first aid, Narcan, a medic's hand): people close by think better of them.
      kind = 'aid';
      at = world.officers[0]?.pos ?? null;
      who = 'officer';
    } else if ((e.type === 'punch' && e.phase === 'land' && e.by !== 'officer') || e.type === 'brawlHit') {
      // A fistfight between others (a rioter, the suspect, a bar brawl): bystanders turn to look.
      const civ = world.civilians.find((c) => c.id === (e.type === 'brawlHit' ? e.by : e.from));
      const spot = civ?.pos ?? (e.type === 'punch' && !e.from ? world.driver.pos : null);
      if (spot) noticeFight(world, spot);
      continue;
    } else if (e.type === 'tased') {
      if (world.driver.brain) noticed(world.driver.brain, 'tased', e.t, 'officer');
      continue;
    }
    if (!kind || !at) continue;
    people ??= listeners(world);
    const reach = HEARD[kind];
    for (const p of people) if (dist2d(p.pos, at) <= reach) noticed(p.brain, kind, e.t, who);
  }
}
