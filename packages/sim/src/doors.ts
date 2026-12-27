import type { Level, Vec3 } from '@ci/shared';
import { DT, type DoorState, type World } from './types';

type DoorDef = NonNullable<Level['doors']>[number];

const SWING = 5; // rad/s
const THICK = 0.05;
export const USE_RANGE = 1.4;

/** Panel end points for a door at its current swing angle (three.js Y rotation convention). */
export function doorSegment(def: DoorDef, angle: number): [Vec3, Vec3] {
  const a = def.rotY + angle;
  const b = { x: def.hinge.x + Math.cos(a) * def.width, y: 0, z: def.hinge.z - Math.sin(a) * def.width };
  return [{ ...def.hinge }, b];
}

/** Whether a ray passes close enough to a door's hinge to touch the panel at any angle (quick, never misses one). */
export function doorNearRay(def: DoorDef, ro: Vec3, rd: Vec3, max: number): boolean {
  const hx = def.hinge.x - ro.x;
  const hz = def.hinge.z - ro.z;
  const flat = rd.x * rd.x + rd.z * rd.z;
  const t = flat > 1e-12 ? Math.max(0, Math.min(max, (hx * rd.x + hz * rd.z) / flat)) : 0;
  const dx = hx - rd.x * t;
  const dz = hz - rd.z * t;
  const reach = def.width + 0.05;
  return dx * dx + dz * dz <= reach * reach;
}

function closestOnSegment(p: Vec3, a: Vec3, b: Vec3): Vec3 {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const l2 = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2));
  return { x: a.x + abx * t, y: 0, z: a.z + abz * t };
}

/** The middle of the nearest shut door within `reach` metres, if there is one. */
export function shutDoorAt(world: World, p: Vec3, reach: number): Vec3 | null {
  let best: Vec3 | null = null;
  (world.level.doors ?? []).forEach((def, i) => {
    if (world.doors[i]!.open) return;
    const [a, b] = doorSegment(def, 0);
    const mid = { x: (a.x + b.x) / 2, y: 0, z: (a.z + b.z) / 2 };
    const far = Math.hypot(mid.x - p.x, mid.z - p.z);
    if (far >= reach) return;
    reach = far;
    best = mid;
  });
  return best;
}

/** Distance (XZ) from a point to a door panel as it stands now. */
export function doorDistance(world: World, i: number, p: Vec3): number {
  if (world.doors[i]!.off !== undefined) return Infinity;
  const def = world.level.doors![i]!;
  const [a, b] = doorSegment(def, world.doors[i]!.angle);
  const c = closestOnSegment(p, a, b);
  return Math.hypot(p.x - c.x, p.z - c.z);
}

/** Where (0-1 along a to b) the walk a to b runs into a door that is shut, or null. */
export function shutDoorCrossing(world: World, a: Vec3, b: Vec3): number | null {
  let best: number | null = null;
  (world.level.doors ?? []).forEach((def, i) => {
    const st = world.doors[i];
    if (!st || st.open || Math.abs(st.angle) > 0.3) return;
    const [p, q] = doorSegment(def, st.angle);
    const rx = b.x - a.x;
    const rz = b.z - a.z;
    const sx = q.x - p.x;
    const sz = q.z - p.z;
    const den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return;
    const t = ((p.x - a.x) * sz - (p.z - a.z) * sx) / den;
    const u = ((p.x - a.x) * rz - (p.z - a.z) * rx) / den;
    if (t >= 0 && t <= 1 && u >= -0.05 && u <= 1.05 && (best === null || t < best)) best = t;
  });
  return best;
}

/** Pushes a circle out of every door panel. `barge`: open ones are knocked aside and never hold him up. */
export function collideDoors(world: World, p: Vec3, r: number, barge = false): void {
  const defs = world.level.doors ?? [];
  defs.forEach((def, i) => {
    if ((barge && world.doors[i]!.open) || world.doors[i]!.off !== undefined) return;
    // Too far from the hinge for any part of the panel to reach.
    if (Math.hypot(p.x - def.hinge.x, p.z - def.hinge.z) > def.width + r + THICK + 0.01) return;
    const [a, b] = doorSegment(def, world.doors[i]!.angle);
    const c = closestOnSegment(p, a, b);
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const d = Math.hypot(dx, dz);
    const min = r + THICK;
    if (d >= min) return;
    if (d < 1e-6) {
      // Exactly on the panel: push along its normal.
      const nx = -(b.z - a.z);
      const nz = b.x - a.x;
      const nl = Math.hypot(nx, nz) || 1;
      p.x = c.x + (nx / nl) * min;
      p.z = c.z + (nz / nl) * min;
      return;
    }
    p.x = c.x + (dx / d) * min;
    p.z = c.z + (dz / d) * min;
  });
}

/** The nearest door the officer can reach, or -1. */
export function nearestDoor(world: World): number {
  let best = -1;
  let bestD = USE_RANGE;
  (world.level.doors ?? []).forEach((_, i) => {
    const d = doorDistance(world, i, world.officer.pos);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** How far a peeked door opens (radians), and how much faster a kicked door swings. */
export const PEEK_ANGLE = 0.32;
/** How long it takes to carry a door that came off to the wall beside it (s). */
const LIFT_S = 1.6;
const KICK_SWING = 4;
const KICK_COOLDOWN = 0.9;

export const doorEvent = (world: World, i: number, how?: 'peek' | 'kick' | 'slam' | 'wedge' | 'creak') => {
  const st = world.doors[i]!;
  world.events.push({
    t: world.t,
    type: 'door',
    id: world.level.doors![i]!.id,
    open: st.open || st.peek,
    ...(how ? { how } : {}),
  });
};

/**
 * Doors swing away from whoever opens them (plan W12), so walking through never means backing up
 * round the panel. Only a closed door picks its way; a gate keeps the way it was built.
 */
function swingAway(world: World, i: number, from: Vec3 = world.officer.pos): void {
  const def = world.level.doors![i]!;
  const st = world.doors[i]!;
  if (def.kind === 'gate' || st.angle !== 0) return;
  // A positive angle moves the panel toward -(sin rotY, cos rotY) from its closed line.
  const side = -(from.x - def.hinge.x) * Math.sin(def.rotY) - (from.z - def.hinge.z) * Math.cos(def.rotY);
  const toward = Math.sign(side) === Math.sign(def.openAngle);
  if (toward) st.dir = -1;
  else delete st.dir;
}

/** The angle a door swings to when open, the way it was opened. */
const openTo = (def: DoorDef, st: DoorState): number => (st.dir ? -def.openAngle : def.openAngle);

/** X on a door: open or close it. A locked door stays shut and says so. */
export function toggleDoor(world: World, i: number): void {
  const st = world.doors[i]!;
  if (st.locked) {
    world.events.push({ t: world.t, type: 'doorLocked', id: world.level.doors![i]!.id });
    return;
  }
  // A cracked door opens the rest of the way; otherwise X flips it.
  if (!st.open && !st.peek) swingAway(world, i);
  st.open = st.peek ? true : !st.open;
  st.peek = false;
  doorEvent(world, i);
}

/** Cracks a closed door open a hand's width to look through, or closes a cracked one. Gates don't peek. */
export function peekDoor(world: World, i: number): void {
  const def = world.level.doors![i]!;
  const st = world.doors[i]!;
  if (def.kind === 'gate' || st.open) return;
  if (st.locked) {
    world.events.push({ t: world.t, type: 'doorLocked', id: def.id });
    return;
  }
  if (!st.peek) swingAway(world, i);
  st.peek = !st.peek;
  doorEvent(world, i, 'peek');
}

/**
 * Unlocks and opens every door with this id (or `<building>:id`): someone inside was talked into
 * opening it. Returns how many it opened.
 */
export function unlockDoor(world: World, id: string): number {
  let n = 0;
  (world.level.doors ?? []).forEach((d, i) => {
    if (d.id !== id && !d.id.endsWith(`:${id}`)) return;
    const st = world.doors[i]!;
    if (!st.locked && st.open) return;
    st.locked = false;
    st.peek = false;
    st.open = true;
    doorEvent(world, i);
    n++;
  });
  return n;
}

/**
 * Takes a door clean off its hinges (`lift` in a trigger): whoever pulled is left holding it, and it is stood against
 * the wall on their side. From then on there is only the doorway. Returns how many it took off.
 */
export function liftDoor(world: World, id: string): number {
  let n = 0;
  (world.level.doors ?? []).forEach((d, i) => {
    if (d.id !== id && !d.id.endsWith(`:${id}`)) return;
    const st = world.doors[i]!;
    if (st.off !== undefined) return;
    const o = world.officer.pos;
    const side = (o.x - d.hinge.x) * Math.sin(d.rotY) + (o.z - d.hinge.z) * Math.cos(d.rotY);
    Object.assign(st, {
      off: 0,
      offSide: side < 0 ? -1 : 1,
      open: true,
      locked: false,
      peek: false,
      angle: 0,
    });
    delete st.sticky;
    doorEvent(world, i, 'kick');
    n++;
  });
  return n;
}

/** Kicks a door fully open at once, breaking a lock. Returns whether it did anything. */
export function kickDoor(world: World, i: number): boolean {
  const def = world.level.doors![i]!;
  const st = world.doors[i]!;
  const o = world.officer;
  if (def.kind === 'gate' || st.open || world.t < o.kickReadyAt) return false;
  o.kickReadyAt = world.t + KICK_COOLDOWN;
  swingAway(world, i);
  st.locked = false;
  st.peek = false;
  st.open = true;
  st.fast = true;
  // Off its hinges now: it stays where it is.
  delete st.sticky;
  doorEvent(world, i, 'kick');
  return true;
}

/** Notes who it was that opened a door by walking into it, so a hand goes to it (`jolts.ts`). */
export function openedBy(world: World, i: number, pos: Vec3): void {
  const j = (world.jolts ??= { at: 0, had: {}, look: {} });
  (j.opened ??= []).push({ id: world.level.doors![i]!.id, x: pos.x, z: pos.z });
}

/**
 * Somebody running for it goes through the door in front of him: he turns the lock or puts his shoulder to it,
 * and it swings away from him. Without this he ran on the spot against a locked door, or one opening on him.
 */
export function burstDoors(world: World, pos: Vec3): void {
  (world.level.doors ?? []).forEach((def, i) => {
    const st = world.doors[i]!;
    if (st.open || def.kind === 'gate' || doorDistance(world, i, pos) > 0.9) return;
    swingAway(world, i, pos);
    st.locked = false;
    st.peek = false;
    st.open = true;
    st.fast = true;
    doorEvent(world, i);
    openedBy(world, i, pos);
  });
}

/** Can the officer kick a door right now (the nearest one, if it's a closed door)? */
export function kickableDoor(world: World): number {
  if (!world.officer.alive) return -1;
  const i = nearestDoor(world);
  if (i < 0) return -1;
  const def = world.level.doors![i]!;
  return def.kind === 'gate' || world.doors[i]!.open ? -1 : i;
}

/** Swings doors toward open, cracked or closed. */
export function updateDoors(world: World): void {
  (world.level.doors ?? []).forEach((def, i) => {
    const st = world.doors[i]!;
    if (st.off !== undefined) {
      st.off = Math.min(1, st.off + DT / LIFT_S);
      return;
    }
    const to = openTo(def, st);
    const target = st.open ? to : st.peek ? Math.sign(to) * PEEK_ANGLE : 0;
    const d = target - st.angle;
    const rate = SWING * (st.fast ? KICK_SWING : 1);
    st.angle += Math.sign(d) * Math.min(Math.abs(d), rate * DT);
    if (Math.abs(target - st.angle) < 1e-9) st.fast = false;
  });
}
