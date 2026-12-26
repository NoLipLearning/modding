import { dist2d, type Vec3 } from '@ci/shared';
import { dropPerson } from '../bodies';
import { ANYWHERE } from '../personalSpace';
import { collide } from '../player';
import { P } from '../ragdoll/body';
import { pose } from '../skeleton';
import { geometryNow } from '../stopCar';
import type { Civilian, World } from '../types';
import { runAct } from '../stage';
import { windingUp } from '../tells';
import { isHeld, pulledTo } from './pull';

/**
 * The rest of a bar fight (Eric, Dec 24: "more intense and closer together"): whoever has `brawls` in the call is
 * in the pile round the two who started it, with whatever was in reach. One swing at a time, each with room for the
 * arm and the thing in it, so nobody is hit through somebody else. It ends the moment the two are pulled apart.
 */
export const PILE = {
  /** One swing: up, down, and back on guard (s). Things land `land` seconds in. */
  up: 0.5,
  land: 0.6,
  strike: 0.85,
  swing: 1.15,
  /** Every so many times one of them is hit, they go over, and are up again after this long. */
  over: 3,
  out: 1.6,
  /** Close enough to their own spot to fight from it. */
  near: 0.18,
  /** An arm and a fish (m). */
  reach: 1.45,
} as const;

export type Pile = {
  /** Where each of them fights from. */
  spots: Record<string, { x: number; z: number }>;
  /** Who is swinging at whom, since when; `n` counts the swings. */
  n: number;
  from: number;
  by?: string;
  to?: string;
  landed?: true;
  /** How often each of them has been hit. */
  hits: Record<string, number>;
  over?: true;
};

// The arm is out far enough that the fish never goes through its owner's own face (pile.qa.test.ts).
export const GUARD = pose({
  hipsY: 0.92,
  spineX: 0.18,
  spineY: -0.25,
  shRx: -1.4,
  shRz: -0.8,
  elR: -0.5,
  shLx: -0.95,
  shLz: 0.35,
  elL: -1.45,
  kneeL: 0.3,
  hipLx: -0.3,
  kneeR: 0.2,
});
const RAISE = pose({
  hipsY: 0.94,
  spineX: -0.2,
  spineY: 0,
  shRx: -2.4,
  shRz: -0.4,
  elR: 0,
  shLx: -0.8,
  shLz: 0.3,
  elL: -0.8,
  kneeR: 0.3,
});
const CHOP = pose({
  hipsY: 0.9,
  spineX: 0.6,
  spineY: 0.35,
  shRx: -1.2,
  shRz: -0.4,
  elR: -0.5,
  shLx: 0.4,
  shLz: 0.5,
  elL: -0.6,
  kneeL: 0.4,
  hipLx: -0.5,
});
const HURT = pose({
  hipsY: 0.9,
  spineX: 0.4,
  headX: 0.25,
  shRx: -1.4,
  shLx: -1.2,
  elR: -0.5,
  elL: -1.9,
  shRz: -0.9,
});

/** Leaning back into it against somebody's grip, both arms out at the other man. */
export const HAULED = pose({
  hipsY: 0.93,
  spineX: 0.28,
  spineY: 0.2,
  headX: -0.15,
  shRx: -1.25,
  shRz: -0.35,
  elR: -0.35,
  shLx: -0.95,
  shLz: 0.4,
  elL: -0.6,
  kneeL: 0.35,
  hipLx: -0.35,
  kneeR: 0.15,
});

/** What each of them got hold of, by the order they stand in. */
const brawlers = (world: World) => (world.incident.civilians ?? []).filter((d) => d.brawls);
const civ = (world: World, id: string) => world.civilians.find((c) => c.id === id);

/** Up close from the start: two on one side, one on the other, a metre from whoever they are after. */
export function startPile(world: World): void {
  const d = world.driver;
  // Part of the staging: without the call's scenes they are only three more people in the bar.
  if (!world.incident.scenes) return;
  const foe = d.brawl ? civ(world, d.brawl) : undefined;
  const all = brawlers(world).flatMap((def) => civ(world, def.id) ?? []);
  if (!foe || !all.length) return;
  const l = dist2d(foe.pos, d.pos) || 1;
  const u = { x: (d.pos.x - foe.pos.x) / l, z: (d.pos.z - foe.pos.z) / l };
  const solids = geometryNow(world).solids;
  const at = (side: number, along: number, off: number): Vec3 => ({
    x: foe.pos.x + u.x * along - u.z * off * side,
    y: foe.pos.y,
    z: foe.pos.z + u.z * along + u.x * off * side,
  });
  const lay = (side: number) => [at(side, -0.1, 1.05), at(side, 0.95, 1.12), at(-side, 0.45, 0.98)];
  // The two on the side with the room.
  const pushed = (side: number) =>
    lay(side).reduce((sum, p, i) => {
      const q = { ...p };
      collide(q, 0.3, solids, ANYWHERE);
      return sum + dist2d(p, q) * (i < 2 ? 3 : 1);
    }, 0);
  const spots = lay(pushed(1) <= pushed(-1) ? 1 : -1);
  const pile: Pile = { spots: {}, n: 0, from: world.t, hits: {} };
  all.slice(0, spots.length).forEach((c, i) => {
    const p = spots[i]!;
    collide(p, 0.3, solids, ANYWHERE);
    Object.assign(c.pos, p);
    pile.spots[c.id] = { x: p.x, z: p.z };
    c.yaw = Math.atan2(foe.pos.x - p.x, foe.pos.z - p.z);
    c.pose = GUARD.slice();
    c.blend = GUARD.slice();
    const def = brawlers(world).find((b) => b.id === c.id)!;
    runAct(world, { who: c.id, face: 'furious' });
    c.stage = {
      body: 'stand',
      arms: 'free',
      busy: false,
      ...c.stage,
      hold: def.brawls!,
      ...(def.cap ? { wear: ['bareHead', def.cap] } : {}),
    };
  });
  world.pile = pile;
}

const upFor = (world: World, id: string): boolean => {
  const c = civ(world, id);
  return !!c && c.state === 'idle' && !c.scared && !world.bodies?.[id] && !world.reels?.[id];
};
/** On their spot and able to fight. */
const ready = (world: World, id: string): boolean => {
  const s = world.pile?.spots[id];
  return (
    !!s && upFor(world, id) && Math.hypot(civ(world, id)!.pos.x - s.x, civ(world, id)!.pos.z - s.z) < 0.35
  );
};

/** Whose turn it is: the first two go at each other, the third at the two in the middle. */
function next(world: World, p: Pile): { by: string; to: string } | undefined {
  const [a, b, c] = Object.keys(p.spots);
  const mid = p.n % 4 === 1 ? world.driver.brawl! : 'driver';
  const turns = [a && b && [a, b], c && [c, mid], a && b && [b, a], c && [c, mid]];
  for (let i = 0; i < 4; i++) {
    const t = turns[(p.n + i) % 4];
    if (!t) continue;
    const [by, to] = t as [string, string];
    if (!ready(world, by) || isHeld(world, by) || isHeld(world, to)) continue;
    if (p.spots[to] && !ready(world, to)) continue;
    // Not across the big man's own punch.
    if (!p.spots[to] && (windingUp(world.driver, 'swing') || world.driver.punchT > 0)) continue;
    p.n += i;
    return { by, to };
  }
  return undefined;
}

/** The hats end up on the wrong heads, and a shoe comes off. */
function mixUp(world: World, by: Civilian, to: Civilian): void {
  const hat = (c: Civilian) => c.stage?.wear?.find((w) => w.startsWith('hat:'));
  const [x, y] = [hat(by), hat(to)];
  const swap = (c: Civilian, off?: string, on?: string) => {
    c.stage = {
      ...c.stage!,
      wear: [...(c.stage?.wear ?? []).filter((w) => w !== off), ...(on ? [on] : [])],
    };
  };
  if (x && y) {
    swap(by, x, y);
    swap(to, y, x);
  }
  if (!to.stage?.wear?.includes('sockL')) {
    swap(to, undefined, 'sockL');
    world.litter = [
      ...(world.litter ?? []),
      { item: 'lostShoe', pos: { x: to.pos.x, y: 0.01, z: to.pos.z }, ry: world.t % 6 },
    ];
  }
}

function land(world: World, p: Pile, by: Civilian): void {
  p.landed = true;
  const id = p.to!;
  // They moved: a big swing at nothing.
  const at = id === 'driver' ? world.driver.pos : civ(world, id)?.pos;
  if (!at || dist2d(at, by.pos) > PILE.reach) return;
  world.events.push({ t: world.t, type: 'brawlHit', by: by.id, id });
  const to = civ(world, id);
  if (!to) return;
  to.stagger = 0.5;
  if (!p.spots[id]) return;
  const n = (p.hits[id] = (p.hits[id] ?? 0) + 1);
  if (n % PILE.over !== 1) return;
  // Over they go, away from the others.
  const l = dist2d(by.pos, to.pos) || 1;
  const [x, z] = [(to.pos.x - by.pos.x) / l, (to.pos.z - by.pos.z) / l];
  mixUp(world, by, to);
  dropPerson(world, id, 'fall', {
    up: PILE.out,
    thrown: { vel: { x: x * 2.4, y: 1.7, z: z * 2.4 }, at: P.neck },
  });
  to.state = 'down';
  to.t = 0;
}

/** Pulled apart: suddenly nobody here was ever fighting. */
function calmDown(world: World, p: Pile): void {
  p.over = true;
  Object.keys(p.spots).forEach((id) => {
    const c = civ(world, id);
    const s = c?.stage;
    if (!c || !s || c.scared || c.state === 'gone') return;
    runAct(world, { who: id, face: null });
    if (s.hold === 'trafficCone') {
      // It was a hat all along.
      s.wear = [...(s.wear ?? []).filter((w) => !w.startsWith('hat:')), 'coneHat'];
      delete s.hold;
      Object.assign(s, { busy: true, arms: 'foldArms', shy: true });
    } else if (s.hold === 'foldingChair') {
      const y = c.yaw;
      world.litter = [
        ...(world.litter ?? []),
        {
          item: s.hold,
          pos: { x: c.pos.x + Math.sin(y) * 0.4, y: 0.01, z: c.pos.z + Math.cos(y) * 0.4 },
          ry: y,
        },
      ];
      delete s.hold;
      Object.assign(s, { busy: true, arms: 'holdNose' });
    }
  });
}

/** Once a tick: whose swing it is, and what it hits. */
export function updatePile(world: World): void {
  const p = world.pile;
  if (!p || p.over) return;
  if (!world.driver.brawl) return calmDown(world, p);
  const s = world.t - p.from;
  const by = p.by ? civ(world, p.by) : undefined;
  if (by && s < PILE.swing && upFor(world, by.id)) {
    if (!p.landed && s >= PILE.land) land(world, p, by);
    return;
  }
  const turn = next(world, p);
  delete p.by;
  delete p.to;
  delete p.landed;
  if (!turn) return;
  Object.assign(p, turn, { from: world.t, n: p.n + 1 });
}

/** What somebody in the pile does this tick; null when they are not (or no longer) in it. */
export function inPile(
  world: World,
  c: Civilian,
): { pose: number[]; yaw: number; to?: { x: number; z: number }; k: number } | null {
  const p = world.pile;
  const drag = pulledTo(world, c.id);
  if (drag && !c.scared) {
    // Hauled off by an officer, still looking at whoever he was hitting; or on his way back to it.
    const off = Math.hypot(drag.x - c.pos.x, drag.z - c.pos.z);
    const d = world.driver.pos;
    return {
      pose: isHeld(world, c.id) ? HAULED : GUARD,
      yaw: Math.atan2(d.x - c.pos.x, d.z - c.pos.z),
      ...(off > 0.12 ? { to: drag } : {}),
      k: 8,
    };
  }
  const spot = p?.spots[c.id];
  if (!p || p.over || !spot || !world.driver.brawl || c.scared) return null;
  const [a, b] = Object.keys(p.spots);
  const swing = p.by === c.id;
  const foe = swing ? p.to! : c.id === a && b ? b : c.id === b ? a! : world.driver.brawl;
  const at = foe === 'driver' ? world.driver.pos : civ(world, foe)?.pos;
  const yaw = at ? Math.atan2(at.x - c.pos.x, at.z - c.pos.z) : c.yaw;
  const s = world.t - p.from;
  const off = Math.hypot(spot.x - c.pos.x, spot.z - c.pos.z);
  if (off > PILE.near)
    return { pose: GUARD, yaw: Math.atan2(spot.x - c.pos.x, spot.z - c.pos.z), to: spot, k: 8 };
  if (c.stagger > 0) return { pose: HURT, yaw, k: 14 };
  if (swing && s < PILE.strike) return { pose: s < PILE.up ? RAISE : CHOP, yaw, k: s < PILE.up ? 9 : 24 };
  return { pose: GUARD, yaw, k: 8 };
}
