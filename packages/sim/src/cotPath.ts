import { wrapAngle, type Vec3 } from '@ci/shared';
import { ahead, clearance, cotHalf, cotIn, cotReach, GURNEY_HALF, standable, UPRIGHT, type Medic } from './emsCrew'; // prettier-ignore
import { headDir, lying, patientPos } from './emsPatient';
import { findPath, Heap } from './nav';
import { solidsNearPoint } from './colliderGrid';
import { geometryNow } from './stopCar';
import { DT, type World } from './types';

/**
 * The way for a medic with the stretcher in front of them: two and a half metres of it to get round every
 * corner. The ordinary way on foot (`wayTo`) only fits the medic, and the rest went through the side of the
 * ambulance, the doorposts, the sink and the patient's legs (Eric, Dec 24: nothing passes through anything).
 * So this looks for a way for all of it, turning on the spot, backing up and stepping sideways included.
 */
export type CotSpot = { x: number; z: number; yaw: number };

const CELL = 0.25;
const TURNS = 16;
const TURN = (Math.PI * 2) / TURNS;
/** How many places it looks at before it gives up (the old way does then). */
const MOST = 3500;
/** A long way is found a piece at a time (m). */
const PIECE = 7;
/** Touching by this much is touching nothing (m). */
const TOUCH = 0.02;
/** What a metre deep in something costs, in metres of walking: only when there is no other way at all. */
const DEEP = 20;
/** The room a medic takes up beside a car. */
const BODY = 0.25;
const PUSH = 2.6;
const SWING = 1.4;

type Lying = { x: number; z: number }[];

/** Points along whoever is lying about, for the wheels to miss: a head end, the hips, the feet. */
export function lyingAbout(world: World): Lying {
  const e = world.ems;
  const ids = [
    ...[world.driver, ...world.extras].map((_, i) => (i ? `extra${i}` : 'driver')),
    ...world.civilians.flatMap((c) => (c.state === 'down' ? [c.id] : [])),
    ...world.walkers.flatMap((w, i) => (w.down ? [`walker:${i}`] : [])),
    ...world.officers.flatMap((o, i) => (o.down ? [`officer:${i}`] : [])),
  ];
  return ids.flatMap((id) => {
    if (!lying(world, id) || e?.taken.includes(id) || (e?.held && e.patient === id)) return [];
    const p = patientPos(world, id);
    const yaw = headDir(world, id);
    const rd = world.driver.ragdoll && id === 'driver' ? world.driver.ragdoll : world.bodies?.[id]?.rd;
    if (rd) return Array.from({ length: 15 }, (_, i) => ({ x: rd.pos[i * 3]!, z: rd.pos[i * 3 + 2]! }));
    return [-0.75, -0.4, 0, 0.3, 0.55].map((d) => ({
      x: p.x + Math.sin(yaw) * d,
      z: p.z + Math.cos(yaw) * d,
    }));
  });
}

/** How far the stretcher would be over somebody (m). */
export function overThem(bodies: Lying, g: Vec3, yaw: number, tilt = 0): number {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  let deep = 0;
  for (const b of bodies) {
    const [dx, dz] = [b.x - g.x, b.z - g.z];
    if (Math.abs(dx) > 1.3 || Math.abs(dz) > 1.3) continue;
    const across = GURNEY_HALF.x + 0.1 - Math.abs(dx * c - dz * s);
    const along = cotHalf(tilt) + 0.1 - Math.abs(dx * s + dz * c);
    deep = Math.max(deep, Math.min(across, along));
  }
  return deep;
}

/** From the medic's hands to its far end there is a wall or a rail across it: a thin one is easily missed. */
export function cotAcross(world: World, g: Vec3, yaw: number, tilt = 0): boolean {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const [reach, all] = [cotReach(tilt), cotReach(tilt) + cotHalf(tilt)];
  const [bx, bz] = [g.x - s * reach, g.z - c * reach];
  const [dx, dz] = [s * all, c * all];
  return solidsNearPoint(geometryNow(world).solids, g.x, g.z, 2).some((b) => {
    let [t0, t1] = [0, 1];
    for (const [p, d, lo, hi] of [
      [bx, dx, b.minX, b.maxX],
      [bz, dz, b.minZ, b.maxZ],
    ] as const) {
      if (Math.abs(d) < 1e-9) {
        if (p <= lo || p >= hi) return false;
        continue;
      }
      const [u, v] = [(lo - p) / d, (hi - p) / d];
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
    }
    return t0 < t1 - 0.01;
  });
}
/** What that costs: as good as half a metre deep. */
const ACROSS = 0.5;

/** What it costs to be there, on top of the way: 0 with room all round, Infinity where nobody can stand. */
function costOf(world: World, bodies: Lying, start: Vec3, at: CotSpot): number {
  const p = { x: at.x, y: 0, z: at.z };
  const off = !standable(world, p) || world.cars.some((c) => clearance(c, p) < BODY);
  // Up against something already: any way out of it will do.
  if (off && Math.hypot(at.x - start.x, at.z - start.z) > 0.6) return Infinity;
  const flat = cotStuck(world, bodies, at);
  if (flat <= TOUCH) return off ? 0.5 : 0;
  const up = cotStuck(world, bodies, at, UPRIGHT);
  return (off ? 0.5 : 0) + STANDING + (up > TOUCH ? up * DEEP : 0);
}

/** How far the stretcher is in something with its medic at `at` (m). */
function cotStuck(world: World, bodies: Lying, at: CotSpot, tilt = 0): number {
  const g = ahead({ x: at.x, y: 0, z: at.z }, at.yaw, cotReach(tilt));
  return Math.max(
    cotIn(world, g, at.yaw, tilt),
    overThem(bodies, g, at.yaw, tilt),
    cotAcross(world, g, at.yaw, tilt) ? ACROSS : 0,
  );
}
/** What a metre with it stood on end costs, on top of the metre: a longer way round is better, if there is one. */
const STANDING = 2.5;

/** How long it takes to stand it up (s), how far ahead they see that it has to be (m), and how long it stays up after. */
const TILT_S = 0.8;
const SEE = 0.9;
const STAY_S = 0.5;
/**
 * Stands the stretcher up in time for a corner it won't get round flat, and lets it down after. `was`: where its
 * medic stood before this tick; they wait there while it isn't up yet.
 */
/** Once a visit, with somebody strapped to it. */
export const STAND_UP_LINE = "Stand 'em up. We'll go round.";
export function standUp(world: World, m: Medic, was: { pos: Vec3; yaw: number }): void {
  const g = world.ems!.gurney;
  const here = { x: m.pos.x, z: m.pos.z, yaw: m.yaw };
  const phase = world.ems!.phase;
  // Flat for the lift, and for the ambulance.
  const no = g.up > 0 || phase === 'load' || phase === 'board' || (!g.tilt && !world.ems!.grip);
  const flat = (at: CotSpot) => cotStuck(world, [], at);
  // Let go of, it stays where it is, however far off its medic gets.
  const now = no ? 0 : world.ems!.grip ? flat(here) : cotIn(world, g.pos, g.yaw);
  let want = now > TOUCH;
  if (!no && !want && world.ems!.grip) {
    let left = SEE;
    let a = here;
    for (const b of m.cot?.way && m.cot.goal === m.goal ? m.cot.way : []) {
      const d = Math.max(Math.hypot(b.x - a.x, b.z - a.z), Math.abs(wrapAngle(b.yaw - a.yaw)) * 0.5);
      for (let k = 0.2; k < d + 0.2 && !want && left > 0; k += 0.2, left -= 0.2)
        want = flat(between(a, b, Math.min(1, k / Math.max(d, 0.001)))) > TOUCH;
      if (want || left <= 0) break;
      a = b;
    }
  }
  if (want) g.stay = world.t + STAY_S;
  const up = want || (!no && world.t < (g.stay ?? 0));
  const tilt = Math.max(0, Math.min(UPRIGHT, (g.tilt ?? 0) + ((up ? 1 : -1) * UPRIGHT * DT) / TILT_S));
  if (tilt) g.tilt = tilt;
  else delete g.tilt;
  if (
    now > TOUCH &&
    tilt < UPRIGHT * 0.9 &&
    now > flat({ x: was.pos.x, z: was.pos.z, yaw: was.yaw }) + 0.002
  ) {
    Object.assign(m.pos, was.pos);
    m.yaw = was.yaw;
  }
}

/** The spot `far` metres along the way on foot, or the end of it. */
function along(way: readonly Vec3[], far: number): { at: Vec3; part: boolean } {
  let left = far;
  for (let i = 0; i + 1 < way.length; i++) {
    const [a, b] = [way[i]!, way[i + 1]!];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d > left && d > 0)
      return {
        at: { x: a.x + ((b.x - a.x) * left) / d, y: 0, z: a.z + ((b.z - a.z) * left) / d },
        part: true,
      };
    left -= d;
  }
  return { at: way.at(-1)!, part: false };
}

/** How far it is on foot to `to` from everywhere up to `most` metres from it, by square (see `cotWay`). */
function distances(
  world: World,
  to: Vec3,
  key: (i: number, j: number) => number,
  at: (i: number, j: number) => Vec3,
  from: [number, number],
  most: number,
): Map<number, number> {
  // prettier-ignore
  const out = new Map<number, number>();
  const shut = new Set<number>();
  const cells = new Map<number, [number, number]>();
  const open = new Heap();
  const cars = world.cars.filter((c) => Math.hypot(c.pos.x - to.x, c.pos.z - to.z) < most + 6);
  const first = key(...from);
  out.set(first, 0);
  cells.set(first, from);
  open.push(first, 0);
  while (open.size) {
    const k = open.pop();
    if (shut.has(k)) continue;
    shut.add(k);
    const [i, j] = cells.get(k)!;
    const d = out.get(k)!;
    if (d > most) break;
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const q = key(i + di, j + dj);
        const n = d + Math.hypot(di, dj) * CELL;
        if (shut.has(q) || n >= (out.get(q) ?? Infinity)) continue;
        const p = at(i + di, j + dj);
        if (!standable(world, p) || cars.some((c) => clearance(c, p) < BODY)) continue;
        out.set(q, n);
        cells.set(q, [i + di, j + dj]);
        open.push(q, n);
      }
  }
  return out;
}

/**
 * The way from here to `end` (facing `endFace` there, if that matters), or the first `part` of a long one.
 * As near as it gets on the way to a patient, and otherwise null, when it can't find one. `onFoot`: the way there for the medic alone.
 */
export function cotWay(
  world: World,
  from: CotSpot,
  onFoot: readonly Vec3[],
  end: Vec3,
  endFace: number | null,
): { way: CotSpot[]; part: boolean } | null {
  // Not even on foot.
  if (!findPath(world.level, { x: from.x, y: 0, z: from.z }, end)) return null;
  const bodies = lyingAbout(world);
  const start = { x: from.x, y: 0, z: from.z };
  // On the same squares as the way on foot, and square to the walls: a doorway leaves a hand's width.
  const { minX, minZ } = world.level.bounds;
  const line = (v: number, min: number) => min + (Math.floor((v - min) / CELL) + 0.5) * CELL;
  const [x0, z0] = [line(from.x, minX), line(from.z, minZ)];
  const h0 = (Math.round(from.yaw / TURN) + TURNS) % TURNS;
  const spot = (i: number, j: number, h: number): CotSpot => ({
    x: x0 + i * CELL,
    z: z0 + j * CELL,
    yaw: wrapAngle(h * TURN),
  });
  const W = 1024;
  const foot = [start, ...onFoot, end];
  // Nearly there already: all of it.
  const part = along(foot, PIECE * 1.5).part;
  const to = part ? along(foot, PIECE).at : end;
  const face = part ? null : endFace;
  const square = (i: number, j: number) => (i + W / 2) * W + (j + W / 2);
  const goal: [number, number] = [Math.round((line(to.x, minX) - x0) / CELL), Math.round((line(to.z, minZ) - z0) / CELL)]; // prettier-ignore
  const far = distances(world, to, square, (i, j) => ({ x: x0 + i * CELL, y: 0, z: z0 + j * CELL }), goal, PIECE * 1.5 + 5); // prettier-ignore
  const left = (i: number, j: number) => far.get(square(i, j)) ?? PIECE * 3;
  const key = (i: number, j: number, h: number) => ((i + W / 2) * W + (j + W / 2)) * TURNS + h;
  const cost = new Map<number, number>();
  const at = (k: number, s: CotSpot) => {
    let c = cost.get(k);
    if (c === undefined) cost.set(k, (c = costOf(world, bodies, start, s)));
    return c;
  };
  const g = new Map<number, number>();
  const came = new Map<number, number>();
  const shut = new Set<number>();
  const open = new Heap();
  const turnsTo = (yaw: number) => (face === null ? 0 : Math.abs(wrapAngle(face - yaw)));
  const guess = (i: number, j: number, s: CotSpot) => {
    const d = left(i, j);
    return d * 1.5 + (d < 3 && !part ? turnsTo(s.yaw) * 0.6 : 0);
  };
  const first = key(0, 0, h0);
  g.set(first, 0);
  open.push(first, guess(0, 0, from));
  const unkey = (k: number): [number, number, number] => {
    const h = k % TURNS;
    const ij = (k - h) / TURNS;
    const j = ij % W;
    return [(ij - j) / W - W / 2, j - W / 2, h];
  };
  let near = { k: first, d: left(0, 0) };
  const back = (k: number): CotSpot[] => {
    const way: CotSpot[] = [];
    for (let q: number | undefined = k; q !== undefined; q = came.get(q)) way.push(spot(...unkey(q)));
    way.reverse();
    way[0] = { ...from };
    return way;
  };
  for (let n = 0; n < MOST && open.size;) {
    const k = open.pop();
    if (shut.has(k)) continue;
    shut.add(k);
    n++;
    const [i, j, h] = unkey(k);
    const s = spot(i, j, h);
    const there = part
      ? left(i, j) < 0.6 && at(k, s) < 0.8
      : Math.hypot(s.x - end.x, s.z - end.z) < 0.2 && turnsTo(s.yaw) <= TURN * 0.51;
    if (there) {
      const way = back(k);
      if (!part) way.push({ x: end.x, z: end.z, yaw: face ?? s.yaw });
      return { way: smooth(world, bodies, start, way), part };
    }
    if (left(i, j) < near.d - 0.1 && !at(k, s)) near = { k, d: left(i, j) };
    const here = g.get(k)!;
    const go = (ni: number, nj: number, nh: number, step: number) => {
      if (Math.abs(ni) >= W / 2 - 1 || Math.abs(nj) >= W / 2 - 1) return;
      const q = key(ni, nj, nh);
      if (shut.has(q)) return;
      const to = spot(ni, nj, nh);
      const extra = at(q, to);
      if (extra === Infinity) return;
      const d = here + step + extra * Math.max(step, 0.2);
      if (d >= (g.get(q) ?? Infinity)) return;
      g.set(q, d);
      came.set(q, k);
      open.push(q, d + guess(ni, nj, to));
    };
    for (const turn of [1, TURNS - 1]) go(i, j, (h + turn) % TURNS, 0.3);
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const ahead = Math.cos(Math.atan2(di, dj) - s.yaw);
        // Straight on is easy, backwards is slower, and sideways is awkward.
        const hard = ahead > 0.9 ? 1 : ahead > 0.6 ? 1.3 : ahead < -0.9 ? 1.8 : 2.6;
        go(i + di, j + dj, h, Math.hypot(di, dj) * CELL * hard);
      }
  }
  // On the way to them it goes as far as it fits, and they are carried the rest.
  if (world.ems?.phase !== 'approach' || near.d > 5) return null;
  return { way: smooth(world, bodies, start, back(near.k)), part: false };
}

const between = (a: CotSpot, b: CotSpot, t: number): CotSpot => ({
  x: a.x + (b.x - a.x) * t,
  z: a.z + (b.z - a.z) * t,
  yaw: wrapAngle(a.yaw + wrapAngle(b.yaw - a.yaw) * t),
});
/** One flowing move instead of a step, a turn, a step: as many of them at a time as there is room for. */
function smooth(world: World, bodies: Lying, start: Vec3, way: CotSpot[]): CotSpot[] {
  const costs = way.map((s) => costOf(world, bodies, start, s));
  const out: CotSpot[] = [];
  for (let i = 0; i < way.length - 1;) {
    let to = i + 1;
    for (let j = Math.min(way.length - 1, i + 14); j > i + 1; j--) {
      const [a, b] = [way[i]!, way[j]!];
      const far = Math.hypot(b.x - a.x, b.z - a.z);
      if (Math.abs(wrapAngle(b.yaw - a.yaw)) > 1.3) continue;
      const most = Math.max(...costs.slice(i, j + 1)) + 0.001;
      const n = Math.ceil(far / 0.15 + Math.abs(wrapAngle(b.yaw - a.yaw)) / 0.15);
      let ok = true;
      for (let k = 1; ok && k < n; k++) ok = costOf(world, bodies, start, between(a, b, k / n)) <= most;
      if (!ok) continue;
      to = j;
      break;
    }
    out.push(way[to]!);
    i = to;
  }
  return out;
}

/** One tick along that way: position and heading get to each spot together. True once at the end of it. */
export function pushAlong(m: Medic, way: CotSpot[]): boolean {
  let left = DT;
  while (left > 1e-6 && way.length) {
    const to = way[0]!;
    const far = Math.hypot(to.x - m.pos.x, to.z - m.pos.z);
    const turn = wrapAngle(to.yaw - m.yaw);
    const need = Math.max(far / PUSH, Math.abs(turn) / SWING);
    const t = need > left ? left / need : 1;
    m.pos.x += (to.x - m.pos.x) * t;
    m.pos.z += (to.z - m.pos.z) * t;
    m.yaw = wrapAngle(m.yaw + turn * t);
    left -= need;
    if (t === 1) way.shift();
  }
  return !way.length;
}
