import { dist2d } from '@ci/shared';
import { pointAt } from './points';
import { civSay } from './civilians/ai';
import { tickFighter, type FighterWeapon } from './horde';
import { DT, type Civilian, type World } from './types';

/**
 * Plan 13 step 8: a rampage runs hot. Bad shooting where people can see or hear it raises the
 * call's heat; scared bystanders then sometimes stop running and step in, with fists or (rarer)
 * something they went and got. Justified shootings add nothing.
 */
export const HEAT = {
  round: 1,
  kill: 2,
  earshot: 30,
  perHeat: 0.08,
  maxChance: 0.5,
  /** Off (Eric, Dec 8: rampage backlash was too much). Raise to bring bystanders stepping in back. */
  maxInterveners: 0,
  fetch: [8, 15] as const,
  /** Chance an intervener goes for a weapon instead of rushing in (higher where there's one about). */
  fetchChance: 0.2,
};

export type HeatState = {
  n: number;
  interveners: number;
  /** Fist hits that landed on the officer (the first two cannot drop him). */
  landed: number;
  /** Heat level the bystanders last rolled at. */
  rolled: number;
  /** A bystander gone to fetch a weapon: who, and when he comes back. */
  fetching?: { id: string; at: number; weapon: FighterWeapon };
};

const heatOf = (w: World): HeatState => (w.heat ??= { n: 0, interveners: 0, landed: 0, rolled: 0 });

/** Someone can see or hear it: a civilian on scene within earshot. */
const witnessed = (w: World) =>
  w.civilians.some(
    (c) => c.state !== 'gone' && c.state !== 'down' && dist2d(c.pos, w.officer.pos) < HEAT.earshot,
  );

/** After the tick's shots are in: add heat and maybe turn a bystander. */
export function updateHeat(world: World): void {
  if (world.horde || !world.civilians.length) return;
  const h = heatOf(world);
  const now = world.events.filter((e) => e.t >= world.t - DT / 2);
  let add = 0;
  for (const e of now) {
    if (e.type === 'shot' && e.by === 'officer' && !e.justified) add += HEAT.round;
    if (e.type === 'down' && e.dead && unjustifiedKill(world, e.si ?? 0)) add += HEAT.kill;
  }
  if (add && witnessed(world)) {
    h.n += add;
    world.events.push({ t: world.t, type: 'heat', n: h.n });
  }
  if (h.n > h.rolled) {
    h.rolled = h.n;
    rollInterveners(world, h);
  }
  // Back with what he fetched.
  if (h.fetching && world.t >= h.fetching.at) {
    const c = world.civilians.find((x) => x.id === h.fetching!.id);
    const weapon = h.fetching.weapon;
    h.fetching = undefined;
    if (c && c.state !== 'down') {
      const exit = world.incident.civilians?.find((d) => d.id === c.id)?.exit;
      const p = exit ? pointAt(world, exit) : undefined;
      if (p) c.pos = { ...p };
      c.state = 'idle';
      makeFighter(world, c, weapon);
      civSay(world, c, weapon === 'pistol' ? "I'm armed too, psycho!" : 'Drop it, you maniac!', true);
      world.events.push({ t: world.t, type: 'intervene', id: c.id, weapon, phase: 'back' });
    }
  }
  for (const c of world.civilians) {
    if (!c.fighter || c.state === 'down' || c.state === 'gone') continue;
    c.fighter.slot = true;
    tickFighter(world, c);
  }
}

/** The last officer shot on that suspect was not justified. */
function unjustifiedKill(world: World, si: number): boolean {
  for (let i = world.events.length - 1; i >= 0; i--) {
    const e = world.events[i]!;
    if (e.type === 'shot' && e.by === 'officer' && (e.si ?? 0) === si) return !e.justified;
  }
  return false;
}

function rollInterveners(world: World, h: HeatState): void {
  const chance = Math.min(HEAT.maxChance, HEAT.perHeat * h.n);
  const active = world.civilians.some((c) => c.fighter && c.state !== 'down') || !!h.fetching;
  if (active || h.interveners >= HEAT.maxInterveners) return;
  for (const c of world.civilians) {
    if (!c.scared || c.fighter || c.state === 'down' || c.state === 'gone') continue;
    if (world.rng.next() >= chance) continue;
    h.interveners++;
    const shop = ['gasStation', 'store', 'bar', 'diner'].includes(world.incident.site.kind);
    if (world.rng.next() < HEAT.fetchChance * (shop ? 2 : 1)) {
      const weapon: FighterWeapon = world.rng.next() < 0.5 ? 'pistol' : 'knife';
      h.fetching = { id: c.id, at: world.t + world.rng.range(HEAT.fetch[0], HEAT.fetch[1]), weapon };
      civSay(world, c, "That's it! I'm getting my piece!", true);
      // Off scene to get it (back at his exit point later).
      c.state = 'gone';
      world.events.push({ t: world.t, type: 'intervene', id: c.id, weapon, phase: 'fetch' });
    } else {
      makeFighter(world, c, 'fist');
      civSay(
        world,
        c,
        world.rng.pick(['Somebody stop him!', "I'm not gonna stand here and watch!", 'Get him!']),
        true,
      );
      world.events.push({ t: world.t, type: 'intervene', id: c.id, weapon: 'fist', phase: 'rush' });
    }
    return;
  }
}

export function makeFighter(world: World, c: Civilian, weapon: FighterWeapon): void {
  c.fighter = {
    weapon,
    slot: true,
    windAt: -1,
    hand: 'R',
    from: { x: 0, z: 0 },
    cd: world.rng.range(0.5, 1.2),
    follow: 0,
    missed: false,
    strafe: world.rng.next() < 0.5 ? 1 : -1,
    strafeAt: 0,
    downAt: -1,
    pathAt: 0,
  };
}
