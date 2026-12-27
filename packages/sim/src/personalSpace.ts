import type { Aabb2, Vec3 } from '@ci/shared';
import { solidsNearPoint } from './colliderGrid';
import { onGurney } from './ems';
import { walkable } from './nav';
import { collide } from './player';
import { parkedCar } from './points';
import { geometryNow, stopCar } from './stopCar';
import { DT, type World } from './types';
import { carPoint } from './vehicle';

/** Two people with these big heads stand at least this far apart (m), or they are inside each other. */
export const ELBOW_ROOM = 0.7;

/**
 * Where somebody new can stand: at `p`, or, when somebody already does, the nearest spot next to them. (Two
 * walk-ons on one call used to be put on the very same spot, one inside the other: Eric, Dec 24.)
 */
export function freeSpot(world: World, p: Vec3, taken: readonly Vec3[]): Vec3 {
  const free = (q: Vec3) => taken.every((o) => Math.hypot(o.x - q.x, o.z - q.z) >= ELBOW_ROOM);
  if (free(p)) return { ...p };
  for (const far of [0.85, 1.2, 1.7])
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const q = { ...p, x: p.x + Math.sin(a) * far, z: p.z + Math.cos(a) * far };
      if (free(q) && walkable(world.level, p, q)) return q;
    }
  return { ...p };
}

/** How fast they make room for each other (m/s): a quick step aside. */
const ASIDE = 2;
/** Two people on their feet who got too close each step aside, unless there is a wall there. */
export function makeRoom(world: World, a: Vec3, b: Vec3, room = ELBOW_ROOM): void {
  let [dx, dz] = [b.x - a.x, b.z - a.z];
  let d = Math.hypot(dx, dz);
  if (d >= room) return;
  if (d < 0.01) [dx, dz, d] = [1, 0, 1];
  const step = Math.min((room - Math.hypot(b.x - a.x, b.z - a.z)) / 2, ASIDE * DT);
  for (const [p, k] of [
    [a, -step / d],
    [b, step / d],
  ] as const) {
    const to = { x: p.x + dx * k, y: p.y, z: p.z + dz * k };
    if (walkable(world.level, p, to)) Object.assign(p, { x: to.x, z: to.z });
  }
}

/** How much room somebody takes up on the floor (m), and how far from the hips a lying body still is one. */
const BODY = 0.26;
const LYING = 0.55;
/** Sitting, lying or leaning on it because the call has them there. */
const ON_IT: readonly string[] = [
  'sit',
  'slouch',
  'sitForward',
  'sitCross',
  'lean',
  'leanOver',
  'lie',
  'sitFloor',
];

const inside = (s: Aabb2, x: number, z: number, r: number) =>
  x > s.minX - r && x < s.maxX + r && z > s.minZ - r && z < s.maxZ + r;

/** The way out of the furniture somebody is standing in: the side they face, if there is room for them there. */
function wayOut(solids: readonly Aabb2[], p: Vec3, yaw: number): { x: number; z: number } | null {
  const s = solids.find((b) => inside(b, p.x, p.z, 0));
  if (!s) return null;
  const r = BODY + 0.02;
  let best: { x: number; z: number } | null = null;
  let least = Infinity;
  for (const [x, z] of [
    [s.minX - r, p.z],
    [s.maxX + r, p.z],
    [p.x, s.minZ - r],
    [p.x, s.maxZ + r],
  ] as const) {
    if (solids.some((b) => inside(b, x, z, BODY))) continue;
    const far = Math.hypot(x - p.x, z - p.z);
    const cost = far - 0.6 * (((x - p.x) * Math.sin(yaw) + (z - p.z) * Math.cos(yaw)) / (far || 1));
    if (cost < least) [least, best] = [cost, { x, z }];
  }
  return best;
}

/** People stand outside the edges a player is kept in: on a neighbour's side of a wall, say. */
export const ANYWHERE = { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
type Placed = { pos: Vec3; yaw: number; path?: Vec3[]; stage?: { body?: string; move?: unknown } };

/**
 * Nobody stands, kneels or lies in a wall, a table or the sofa they just got up from: whoever does takes a
 * quick step out of it (Eric, Dec 24). Walking people already go round things; this is for the ones who are
 * put somewhere, get up, or go down where they are. Straight there on the first tick of a call.
 */
function stepOut(world: World, p: Placed, lying: boolean): void {
  if (p.pos.y < -1 || p.stage?.move) return;
  const near = solidsNearPoint(geometryNow(world).solids, p.pos.x, p.pos.z, 1.2);
  if (!near.length) return;
  let to = wayOut(near, p.pos, p.yaw);
  if (!to) {
    // Beside it, but too close; a body on the floor is long.
    const [sx, cx] = [Math.sin(p.yaw) * LYING, Math.cos(p.yaw) * LYING];
    to = { x: p.pos.x, z: p.pos.z };
    for (const k of lying ? [0, 1, -1] : [0]) {
      const at = { x: p.pos.x + sx * k, y: 0, z: p.pos.z + cx * k };
      const out = { ...at };
      collide(out, BODY, near, ANYWHERE);
      to.x += out.x - at.x;
      to.z += out.z - at.z;
    }
    // Out of one thing and into the next: better left where they are.
    if (near.some((b) => inside(b, to!.x, to!.z, BODY - 0.02))) return;
  }
  const [dx, dz] = [to.x - p.pos.x, to.z - p.pos.z];
  const d = Math.hypot(dx, dz);
  if (d < 0.005) return;
  const k = world.tick <= 1 ? 1 : Math.min(1, (ASIDE * DT) / d);
  p.pos.x += dx * k;
  p.pos.z += dz * k;
}

/**
 * Standing about and able to step aside, or scared on the floor and able to shuffle (Dec 26: a man on his knees
 * in the bar's back door was walked through); and how much room (m) they give: seen coming, so early.
 */
const ON_FEET: readonly string[] = ['idle', 'handsUp', 'film', 'argue', 'cower', 'kneel'];
const BY = 1;
/**
 * Whoever stands about in a doorway steps aside for the ones on their way out: in the bar fight two patrons
 * left through the lawyer who had just walked in by that door (Dec 24). Only the one standing moves.
 */
function letBy(world: World): void {
  const here = world.civilians.filter(
    (c) => c.state !== 'gone' && c.state !== 'down' && !world.bodies?.[c.id],
  );
  for (const c of here) {
    if (c.path.length || c.fighter || c.stage?.move || !ON_FEET.includes(c.state) || onGurney(world, c.id))
      continue;
    if (ON_IT.includes(c.stage?.body ?? '')) continue;
    for (const o of here)
      if (o.path.length && (o.goal === 'leave' || o.goal === 'flee') && Math.abs(o.pos.y - c.pos.y) < 1)
        stepAside(world, c.pos, o.pos, o.path[0]!);
  }
}

/**
 * Out of the line somebody walks, to the side they are already on: pushed straight away from them they only
 * went ahead of them through the door, slower, and were walked through. No room either side: straight away.
 */
function stepAside(world: World, p: Vec3, from: Vec3, to: Vec3): void {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const l = Math.hypot(dx, dz);
  const [px, pz] = [p.x - from.x, p.z - from.z];
  if (Math.hypot(px, pz) >= BY) return;
  const off = l > 0.01 ? (px * dz - pz * dx) / l : BY;
  if (l > 0.01 && Math.abs(off) < ELBOW_ROOM && px * dx + pz * dz > 0)
    for (const side of off < 0 ? [-1, 1] : [1, -1]) {
      const k = (side * ASIDE * DT) / l;
      const q = { x: p.x + dz * k, y: p.y, z: p.z - dx * k };
      if (!walkable(world.level, p, q)) continue;
      Object.assign(p, { x: q.x, z: q.z });
      return;
    }
  makeRoom(world, p, { ...from }, BY);
}

/** Nearer than this (m) and two people on their feet are in each other. */
const IN_EACH_OTHER = 0.5;
/** How fast they get round each other (m/s), and how long (s) they try before one squeezes past after all. */
const ROUND = 1.6;
const SQUEEZE_S = 2.5;
type Upright = { id: string; pos: Vec3; fixed?: true };

/** Everybody on their feet who can step aside, and (`fixed`) those with their hands full, to be walked round. */
function upright(world: World): Upright[] {
  const out: Upright[] = [];
  const near = (p: Vec3) => p.y > -1;
  [world.driver, ...world.extras].forEach((d, i) => {
    const id = i ? `extra${i}` : 'driver';
    if (d.ragdoll || d.loaded || d.hp <= 0 || d.brawl || d.stage?.move || onGurney(world, id)) return;
    if (!['standing', 'hands_up', 'kneeling', 'flee'].includes(d.state) || !near(d.pos)) return;
    const put = d.state === 'kneeling' || (d.stage?.busy && ON_IT.includes(d.stage.body));
    out.push({ id, pos: d.pos, ...(put ? { fixed: true } : {}) });
  });
  for (const c of world.civilians) {
    if (c.state === 'gone' || c.state === 'down' || c.fighter || c.stage?.move || !near(c.pos)) continue;
    if (world.bodies?.[c.id] || onGurney(world, c.id)) continue;
    const put = c.state === 'idle' && ON_IT.includes(c.stage?.body ?? '');
    out.push({ id: c.id, pos: c.pos, ...(put ? { fixed: true } : {}) });
  }
  world.ems?.medics.forEach((m, i) => {
    if (m.gone || m.seat || m.up || m.down || m.hop || world.ems!.lift) return;
    const full = m.busy || (i === 1 && world.ems!.grip);
    out.push({ id: `medic:${i}`, pos: m.pos, ...(full ? { fixed: true } : {}) });
  });
  return out;
}

/**
 * Nobody walks into anybody: what of their step goes into the other one is turned into a step round them,
 * and two who are in each other already part. Where there is no room to get round (a narrow hallway), one
 * waits, and squeezes past in the end. The same for suspects, bystanders and medics (the animation test).
 */
function keepApart(world: World): void {
  const here = upright(world);
  const was = world.stood ?? {};
  const tight: Record<string, number> = {};
  here.forEach((a, n) => {
    for (const b of here.slice(n + 1)) {
      const [dx, dz] = [b.pos.x - a.pos.x, b.pos.z - a.pos.z];
      const d = Math.hypot(dx, dz);
      if (d >= IN_EACH_OTHER || d < 0.001 || Math.abs(a.pos.y - b.pos.y) > 1) continue;
      const key = `${a.id} ${b.id}`;
      const since = (tight[key] = world.tight?.[key] ?? world.t);
      const [ux, uz] = [dx / d, dz / d];
      if (world.t - since < SQUEEZE_S)
        for (const [p, k] of [
          [a, 1],
          [b, -1],
        ] as const) {
          const from = was[p.id];
          if (!from || p.fixed) continue;
          const [vx, vz] = [p.pos.x - from.x, p.pos.z - from.z];
          const into = (vx * ux + vz * uz) * k;
          // Somewhere else all at once: put there, not walked.
          if (into <= 0 || Math.hypot(vx, vz) > 0.4) continue;
          const back = { ...p.pos, x: p.pos.x - ux * k * into, z: p.pos.z - uz * k * into };
          // Round them, on the side they are already going to; dead ahead, both keep right.
          const side = (vx * uz - vz * ux) * k < -0.002 ? -1 : 1;
          const step = Math.min(into, ROUND * DT);
          const to = [side, -side]
            .map((s) => ({ ...back, x: back.x + uz * k * s * step, z: back.z - ux * k * s * step }))
            .find((q) => walkable(world.level, back, q));
          const at = to ?? back;
          if (at === back && !walkable(world.level, from, back)) continue;
          Object.assign(p.pos, { x: at.x, z: at.z });
        }
      if (a.fixed && b.fixed) continue;
      // Whoever has their hands full stays put: the other one makes all the room.
      if (a.fixed) makeRoom(world, b.pos, { ...a.pos }, IN_EACH_OTHER);
      else if (b.fixed) makeRoom(world, a.pos, { ...b.pos }, IN_EACH_OTHER);
      else makeRoom(world, a.pos, b.pos, IN_EACH_OTHER);
    }
  });
  if (Object.keys(tight).length) world.tight = tight;
  else delete world.tight;
  world.stood = Object.fromEntries(here.map((p) => [p.id, { x: p.pos.x, z: p.pos.z }]));
}

/** The stopped car's front door: its hinge, how long it is, and from which angle it is open (car.ts draws it). */
const CAR_DOOR = { x: 0.93, z: 0.85, w: 1.15, open: -0.3 };
/** How near (m) to the open door somebody may stand. */
const BY_DOOR = 0.08;
/** From the hinge to the edge of that door while it stands open. */
export function openCarDoor(world: World): readonly [Vec3, Vec3] | null {
  const a = world.driver.doorAngle;
  if (a > CAR_DOOR.open) return null;
  const still = parkedCar(world);
  const car = stopCar(world) ?? (still && { pos: still.pos, yaw: still.rotY ?? 0 });
  if (!car) return null;
  const at = (x: number, z: number) => carPoint(car, { x, z });
  const [x, z] = [CAR_DOOR.x - Math.sin(a) * CAR_DOOR.w, CAR_DOOR.z - Math.cos(a) * CAR_DOOR.w];
  return [at(CAR_DOOR.x, CAR_DOOR.z), at(x, z)];
}
/**
 * On their way to the other side of the open door: along it to its free edge, and round that. True when they
 * were in its way. Straight off it alone, they walked against it until somebody shut it.
 */
function roundCarDoor(world: World, p: Placed, [a, b]: readonly [Vec3, Vec3]): boolean {
  const to = p.path?.[0];
  if (!to) return false;
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  const [ex, ez] = [(b.x - a.x) / l, (b.z - a.z) / l];
  /** How far along the door from its hinge, and how far off it. */
  const at = (q: Vec3) => {
    const [x, z] = [q.x - a.x, q.z - a.z];
    return [x * ex + z * ez, x * ez - z * ex] as const;
  };
  const [[u, off], [u1, off1]] = [at(p.pos), at(to)];
  if (off * off1 >= 0) return false;
  const through = u + ((u1 - u) * off) / (off - off1);
  if (Math.abs(off) > BODY + 0.02 || u < -BODY || through < 0 || through > l + BODY) return false;
  const side = off < 0 ? -1 : 1;
  // Out along the door while beside it, then across past its edge.
  const [along, across] = u < l + BODY ? [1, u < l ? BODY - Math.abs(off) : 0] : [0, -1];
  const k = ASIDE * DT;
  const n = across < 0 ? -k : Math.min(k, across);
  const q = {
    ...p.pos,
    x: p.pos.x + ex * along * k + ez * n * side,
    z: p.pos.z + ez * along * k - ex * n * side,
  };
  if (solidsNearPoint(geometryNow(world).solids, q.x, q.z, 1).some((s) => inside(s, q.x, q.z, BODY)))
    return false;
  Object.assign(p.pos, { x: q.x, z: q.z });
  return true;
}

/** Out of that door, and nobody lies down through it: a quick step to the side of it they are on. */
function offCarDoor(world: World, p: Placed, lying: boolean): void {
  const door = openCarDoor(world);
  if (!door || p.stage?.move) return;
  if (!lying && roundCarDoor(world, p, door)) return;
  const [a, b] = door;
  const [lx, lz] = [b.x - a.x, b.z - a.z];
  const l2 = lx * lx + lz * lz;
  if (Math.hypot(p.pos.x - a.x, p.pos.z - a.z) > 2.5) return;
  // Which side of the panel most of them is on.
  const l = Math.sqrt(l2);
  const [nx, nz] = [lz / l, -lx / l];
  const side = (p.pos.x - a.x) * nx + (p.pos.z - a.z) * nz < 0 ? -1 : 1;
  // On their feet they may stand right by it, as whoever just got out does.
  const room = lying ? BODY : BY_DOOR;
  let deep = 0;
  for (const k of lying ? [0, 0.5, 1, -0.5, -1] : [0]) {
    const [x, z] = [p.pos.x + Math.sin(p.yaw) * LYING * k - a.x, p.pos.z + Math.cos(p.yaw) * LYING * k - a.z];
    const t = (x * lx + z * lz) / l2;
    if (t < -0.15 || t > 1.15) continue;
    deep = Math.max(deep, room - (x * nx + z * nz) * side);
  }
  if (deep <= 0) return;
  const far = Math.min(deep, ASIDE * DT) * side;
  const near = solidsNearPoint(geometryNow(world).solids, p.pos.x, p.pos.z, 1);
  // Straight off it; the car in the way there: along the car, or away from it.
  for (const [x, z] of [
    [nx, nz],
    [nx - lx / l, nz - lz / l],
    [nx + lx / l, nz + lz / l],
  ] as const) {
    const to = { ...p.pos, x: p.pos.x + x * far, z: p.pos.z + z * far };
    if (near.some((s) => inside(s, to.x, to.z, BODY))) continue;
    Object.assign(p.pos, { x: to.x, z: to.z });
    return;
  }
}

const FLOORED: readonly string[] = ['prone', 'cuffed'];
export function standClear(world: World): void {
  letBy(world);
  if (!world.incident.real) keepApart(world);
  for (const m of world.ems?.medics ?? [])
    if (m.path.length && !m.gone && !m.seat && !m.up && !m.down && !m.hop) offCarDoor(world, m, false);
  for (const c of world.civilians) {
    if (
      c.fighter ||
      c.state === 'gone' ||
      c.state === 'down' ||
      world.bodies?.[c.id] ||
      onGurney(world, c.id)
    )
      continue;
    if (c.path.length) {
      offCarDoor(world, c, false);
      continue;
    }
    if (c.state === 'idle' && ON_IT.includes(c.stage?.body ?? '')) continue;
    stepOut(world, c, false);
    offCarDoor(world, c, false);
  }
  for (const [k, d] of [world.driver, ...world.extras].entries()) {
    if (onGurney(world, k ? `extra${k}` : 'driver')) continue;
    if (d.ragdoll || d.loaded || d.state === 'in_car' || d.state === 'exiting' || d.state === 'down')
      continue;
    if (d.state === 'standing' && ON_IT.includes(d.stage?.body ?? '')) continue;
    const flat = FLOORED.includes(d.state) && !d.onFeet;
    stepOut(world, d, flat);
    // Reaching in, the door is right where they want to be.
    if (d.state !== 'reaching') offCarDoor(world, d, flat);
  }
}
