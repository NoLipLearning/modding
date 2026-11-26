import type { Level, Vec3 } from '@ci/shared';
import { DT, type World } from './types';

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

function closestOnSegment(p: Vec3, a: Vec3, b: Vec3): Vec3 {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const l2 = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2));
  return { x: a.x + abx * t, y: 0, z: a.z + abz * t };
}

/** Distance (XZ) from a point to a door panel as it stands now. */
export function doorDistance(world: World, i: number, p: Vec3): number {
  const def = world.level.doors![i]!;
  const [a, b] = doorSegment(def, world.doors[i]!.angle);
  const c = closestOnSegment(p, a, b);
  return Math.hypot(p.x - c.x, p.z - c.z);
}

/** Pushes a circle out of every door panel. */
export function collideDoors(world: World, p: Vec3, r: number): void {
  const defs = world.level.doors ?? [];
  defs.forEach((def, i) => {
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

export function toggleDoor(world: World, i: number): void {
  const st = world.doors[i]!;
  st.open = !st.open;
  world.events.push({ t: world.t, type: 'door', id: world.level.doors![i]!.id, open: st.open });
}

/** Swings doors toward open or closed. */
export function updateDoors(world: World): void {
  (world.level.doors ?? []).forEach((def, i) => {
    const st = world.doors[i]!;
    const target = st.open ? def.openAngle : 0;
    const d = target - st.angle;
    st.angle += Math.sign(d) * Math.min(Math.abs(d), SWING * DT);
  });
}
