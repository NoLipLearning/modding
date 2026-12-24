import type { Vec3 } from '@ci/shared';
import { ahead, standable, towards } from './emsCrew';
import { burning, douse, lightFire, type Fire } from './fires';
import { groundBurns, walled } from './fuel';
import { DT, type World } from './types';
import { aimJet, jetAt, jetTime, type Jet } from './water';

/**
 * Other ways for a fire to spread and for the crew to fight it, for picking from (preview only so far:
 * nothing in the game sets `world.fireWays`).
 */
export type Spread = 'line' | 'carpet' | 'embers' | 'tyre';
export type Fight = 'hoses' | 'cannon' | 'foam' | 'blanket';
export type FireWays = {
  spread: Spread;
  fight: Fight;
  /** Ground that is burning, by square: where, since when, and when it lights the next. */
  cells: Record<string, { x: number; z: number; at: number; next: number; wet?: true }>;
  embers: (Jet & { from: number; t: number })[];
  nextEmber: number;
  /** A man with his hat alight, and until when. */
  hats: { man: number; until: number }[];
  tyres: { x: number; z: number; yaw: number; roll: number; speed: number; from: number; drop: number }[];
  trail: { x: number; z: number; at: number }[];
  nextTyre: number;
  /** The roof gun: where its water is, and which way it points. */
  at?: Vec3;
  aim?: number;
  /** Foam lying about: where, how wide, how high. */
  foam: { x: number; z: number; r: number }[];
  /** The blanket: where its middle is, how high they have it, and how flat it lies. */
  sheet?: {
    x: number;
    z: number;
    yaw: number;
    y: number;
    down: number;
    phase: 'go' | 'over' | 'stomp' | 'up';
    since: number;
    fire: number;
  };
};
export const newWays = (spread: Spread, fight: Fight): FireWays => ({
  spread,
  fight,
  cells: {},
  embers: [],
  nextEmber: 0,
  hats: [],
  tyres: [],
  trail: [],
  nextTyre: 0,
  foam: [],
});

const CELL = 0.62;
const CELL_BURN = 6;
const key = (x: number, z: number) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;

const people = (world: World) => (world.fireCrew?.men ?? []).filter((m) => !m.gone && m.act !== 'down');

export function updateSpread(world: World, knock: (i: number, from: Vec3) => void): void {
  const w = world.fireWays;
  if (!w || w.spread === 'line') return;
  const live = (world.fires ?? []).filter((f) => burning(f) && world.t - f.litAt > 3);
  const beaten =
    !!world.fireCrew &&
    world.fireCrew.phase !== 'work' &&
    world.fireCrew.phase !== 'driving' &&
    world.fireCrew.phase !== 'enRoute';
  if (w.spread === 'carpet') carpet(world, w, live, beaten);
  if (w.spread === 'embers') embers(world, w, live, beaten);
  if (w.spread === 'tyre') tyres(world, w, live, beaten, knock);
}

function carpet(world: World, w: FireWays, live: Fire[], beaten: boolean): void {
  const catchFire = (x: number, z: number) => {
    const k = key(x, z);
    if (w.cells[k]) return;
    const p = { x: Math.round(x / CELL) * CELL, y: 0, z: Math.round(z / CELL) * CELL };
    if (!standable(world, p)) return;
    // Quick over grass, slow over road.
    const slow = groundBurns(world, p) ? 0.8 : 1.1;
    w.cells[k] = {
      x: p.x + world.rng.range(-0.16, 0.16),
      z: p.z + world.rng.range(-0.16, 0.16),
      at: world.t,
      next: world.t + world.rng.range(1, 2.9) * slow,
    };
  };
  if (!beaten)
    for (const f of live)
      if (world.t - f.litAt < 6)
        for (let a = 0; a < 6.3; a += 0.7) catchFire(f.x + Math.sin(a) * f.size, f.z + Math.cos(a) * f.size);
  for (const c of Object.values(w.cells)) {
    if (c.wet || beaten || world.t < c.next) continue;
    c.next = Infinity;
    if (Object.keys(w.cells).length > 330) continue;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      if (world.rng.next() < 0.86) catchFire(c.x + dx * CELL, c.z + dz * CELL);
  }
}

function embers(world: World, w: FireWays, live: Fire[], beaten: boolean): void {
  if (live.length && !beaten && world.t >= w.nextEmber) {
    w.nextEmber = world.t + world.rng.range(0.7, 1.7);
    const f = world.rng.pick(live);
    const man = people(world).length && world.rng.next() < 0.3 ? world.rng.pick(people(world)) : undefined;
    for (let n = 0; n < 8; n++) {
      const to =
        man && n === 0
          ? { ...man.pos, y: 1.3 }
          : { ...ahead({ x: f.x, y: 0, z: f.z }, world.rng.range(0, 6.28), world.rng.range(3, 7.5)) };
      if (!standable(world, { ...to, y: 0 }) || walled(world, f, { x: to.x, z: to.z })) continue;
      const j = aimJet({ x: f.x, y: 1.6, z: f.z }, to, world.rng.range(8.6, 9.6), true);
      w.embers.push({ ...j, from: world.t, t: jetTime(j, to.y) });
      break;
    }
  }
  w.embers = w.embers.filter((e) => {
    if (world.t - e.from < e.t) return true;
    const p = jetAt(e, e.t);
    const men = world.fireCrew?.men ?? [];
    const hit = men.findIndex(
      (m) => !m.gone && m.act !== 'down' && Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < 0.7,
    );
    if (hit >= 0) w.hats.push({ man: hit, until: world.t + 5 });
    else if (live.length < 7)
      lightFire(world, { x: p.x, y: 0, z: p.z, size: world.rng.range(0.4, 0.62), cause: 'ground' });
    const root = world.fires?.[0];
    const lit = world.fires?.at(-1);
    if (root && lit && lit !== root && !lit.root) {
      lit.root = root.root ?? root.id;
      lit.called = true;
    }
    return false;
  });
  w.hats = w.hats.filter((h) => world.t < h.until);
}

function tyres(
  world: World,
  w: FireWays,
  live: Fire[],
  beaten: boolean,
  knock: (i: number, from: Vec3) => void,
): void {
  if (live.length && !beaten && world.fireCrew?.phase === 'work' && world.t >= w.nextTyre) {
    w.nextTyre = world.t + world.rng.range(3.4, 5);
    const f = world.rng.pick(live);
    const men = people(world);
    // Always at somebody.
    const at = men.length
      ? world.rng.pick(men).pos
      : ahead({ x: f.x, y: 0, z: f.z }, world.rng.range(0, 6.28), 5);
    w.tyres.push({
      x: f.x,
      z: f.z,
      yaw: towards({ x: f.x, y: 0, z: f.z }, at),
      roll: 0,
      speed: 5.2,
      from: world.t,
      drop: 0,
    });
  }
  w.tyres = w.tyres.filter((o) => {
    const age = world.t - o.from;
    o.speed = Math.max(0, 5.2 - age * 0.85);
    // It wobbles, and curls round as it slows down.
    o.yaw += (Math.sin(age * 5) * 0.35 + age * 0.12) * DT;
    const p = ahead({ x: o.x, y: 0, z: o.z }, o.yaw, o.speed * DT);
    if (age > 0.4 && !standable(world, p)) o.yaw += Math.PI * 0.8;
    else {
      o.x = p.x;
      o.z = p.z;
    }
    o.roll += (o.speed * DT) / 0.36;
    if (world.t >= o.drop) {
      o.drop = world.t + 0.4 / Math.max(1, o.speed);
      w.trail.push({ x: o.x, z: o.z, at: world.t });
    }
    if (o.speed > 0.8)
      (world.fireCrew?.men ?? []).forEach((m, i) => {
        if (!m.gone && Math.hypot(m.pos.x - o.x, m.pos.z - o.z) < 0.62) knock(i, { x: o.x, y: 0, z: o.z });
      });
    if (o.speed > 0.15) return true;
    if (live.length < 6) {
      const lit = lightFire(world, { x: o.x, y: 0, z: o.z, size: 0.55, cause: 'ground' });
      const root = world.fires?.[0];
      if (lit && root) {
        lit.root = root.root ?? root.id;
        lit.called = true;
      }
    }
    return false;
  });
  w.trail = w.trail.filter((b) => world.t - b.at < 5.5);
}

export function douseWays(world: World, x: number, z: number, r = 1.05): void {
  const w = world.fireWays;
  if (!w) return;
  for (const c of Object.values(w.cells)) if (Math.hypot(c.x - x, c.z - z) < r) c.wet = true;
  w.trail = w.trail.filter((b) => Math.hypot(b.x - x, b.z - z) > r * 0.7);
}

/** The nearest bit of burning ground to somebody with a hose. */
export function edgeOf(world: World, p: Vec3): Vec3 | undefined {
  const w = world.fireWays;
  if (w?.spread !== 'carpet') return undefined;
  let best: { x: number; z: number; d: number } | undefined;
  for (const c of Object.values(w.cells)) {
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    if (!c.wet && world.t - c.at < CELL_BURN && d > 1.4 && (!best || d < best.d))
      best = { x: c.x, z: c.z, d };
  }
  return best && { x: best.x, y: 0, z: best.z };
}

/** Foam landing: it piles up, and what is under it goes out. */
export function foamAt(world: World, x: number, z: number): void {
  const w = world.fireWays!;
  const near = w.foam.filter((f) => Math.hypot(f.x - x, f.z - z) < 0.75);
  const best = near[0];
  if (best) best.r = Math.min(1.5, best.r + DT * 3.2);
  else if (w.foam.length < 90) w.foam.push({ x, z, r: 0.35 });
  // Full up here: it slides outwards.
  if (best && best.r >= 0.95 && world.rng.next() < 0.6) {
    const p = ahead({ x: best.x, y: 0, z: best.z }, world.rng.range(0, 6.28), 0.95);
    if (
      standable(world, p) &&
      !w.foam.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 0.7) &&
      w.foam.length < 90
    )
      w.foam.push({ ...p, r: 0.35 });
  }
}

export const inFoam = (world: World, p: Vec3): boolean =>
  !!world.fireWays?.foam.some((f) => f.r > 0.7 && Math.hypot(f.x - p.x, f.z - p.z) < f.r * 0.8);

/** Which corner of the blanket each of them has. */
export const BLANKET_MEN = [1, 2, 3, 4, 6, 7];
const HALF = 2.1;
export const cornerOf = (s: { x: number; z: number; yaw: number }, n: number, out = 1): Vec3 => {
  const [a, b] = [
    [-1, 1],
    [0, 1],
    [1, 1],
    [1, -1],
    [0, -1],
    [-1, -1],
  ][n]! as [number, number];
  const [sn, cs] = [Math.sin(s.yaw), Math.cos(s.yaw)];
  const [u, v] = [a * HALF * out, b * HALF * out];
  return { x: s.x + u * cs + v * sn, y: 0, z: s.z - u * sn + v * cs };
};

export function updateSheet(
  world: World,
  base: Vec3,
  live: Fire[],
  ready: boolean,
  thrown: (from: Vec3) => void,
): void {
  const w = world.fireWays!;
  const s = (w.sheet ??= {
    x: base.x,
    z: base.z,
    yaw: 0,
    y: 1,
    down: 0,
    phase: 'go',
    since: world.t,
    fire: -1,
  });
  const f = live.find((x) => x.id === s.fire) ?? live[0];
  const to = (p: NonNullable<FireWays['sheet']>['phase']) => {
    s.phase = p;
    s.since = world.t;
  };
  const age = world.t - s.since;
  if (s.phase === 'go') {
    s.y += (1.0 - s.y) * 0.06;
    s.down = Math.max(0, s.down - DT * 3);
    if (!f || !ready) return;
    s.fire = f.id;
    const d = Math.hypot(f.x - s.x, f.z - s.z);
    const yaw = Math.atan2(f.x - s.x, f.z - s.z);
    if (d > 1.5) s.yaw += Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)) * 0.05;
    const k = Math.min(1, (2.7 * DT) / Math.max(0.01, d));
    // Up over their heads as they get to it.
    if (d < 4) s.y += (1.75 - s.y) * 0.1;
    s.x += (f.x - s.x) * k;
    s.z += (f.z - s.z) * k;
    if (d < 0.15) to('over');
  } else if (s.phase === 'over') {
    s.y += (0.2 - s.y) * 0.12;
    s.down = Math.min(1, s.down + DT * 2.4);
    if (age > 0.6) to('stomp');
  } else if (s.phase === 'stomp') {
    s.down = 1;
    if (f && f.id === s.fire) {
      f.steam = 0.6;
      f.heat = Math.max(0.03, f.heat - DT * 0.2);
    }
    douseWays(world, s.x, s.z, HALF);
    // Once, it throws the lot of them off.
    if (f && !f.flared && age > 1.8) {
      f.flared = true;
      f.heat = 1.4;
      thrown({ x: s.x, y: 0, z: s.z });
      s.y = 2.6;
      to('up');
      return;
    }
    if (age > 3.6) {
      if (f) douse(world, f.x, f.z, 9);
      to('go');
    }
  } else {
    // Sailing back down.
    s.down = 0;
    s.y += (0.25 - s.y) * 0.025;
    if (age > 2.9) to('go');
  }
}

/** What the picture needs of it. */
export function waysFrame(world: World) {
  const w = world.fireWays;
  if (!w) return undefined;
  const t = world.t;
  const bits: number[] = [];
  if (w.spread === 'carpet')
    for (const c of Object.values(w.cells)) {
      const age = t - c.at;
      if (c.wet || age > CELL_BURN) continue;
      bits.push(
        c.x,
        c.z,
        (age < 1.4 ? 1.15 : 0.75) * Math.min(1, 0.2 + age / 0.4) * Math.min(1, (CELL_BURN - age) / 1.6),
      );
    }
  for (const b of w.trail) bits.push(b.x, b.z, 0.75 * Math.min(1, (5.5 - (t - b.at)) / 2));
  return {
    bits,
    embers: [
      ...w.embers.map((e) => ({ ...jetAt(e, t - e.from), big: 0.5 })),
      ...w.hats.map((h) => {
        const m = world.fireCrew!.men[h.man]!;
        return { x: m.pos.x, y: 1.5, z: m.pos.z, big: 0.85 };
      }),
    ],
    tyres: w.tyres.map(({ x, z, yaw, roll, speed }) => ({ x, z, yaw, roll, speed })),
    foam: w.foam.flatMap((f) => [f.x, f.z, f.r]),
    ...(w.sheet ? { sheet: { ...w.sheet } } : {}),
    foamy: w.fight === 'foam',
  };
}
export type WaysFrame = NonNullable<ReturnType<typeof waysFrame>>;
