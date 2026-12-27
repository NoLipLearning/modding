import { blockingSolids, updateJump } from './jump';
import { bandaging, limping, woundSpeed } from './officerWounds';
import { clamp, damp, type Aabb2, type Vec3 } from '@ci/shared';
import { geometryNow } from './stopCar';
import { collideDoors } from './doors';
import { collideCars } from './vehicle';
import { makeRoom } from './personalSpace';
import { offStreet } from './streetStop';
import { DT, type Officer, type PlayerInput, type World } from './types';

/** How far the eye moves sideways at full lean, and how much it drops. */
export const LEAN_OFFSET = 0.38;
const LEAN_DROP = 0.06;
const DRIVER_RADIUS = 0.3;

/** The officer's eye (and gun) position, including crouch and lean. */
export function eyeOf(o: Officer): Vec3 {
  const rx = Math.cos(o.yaw);
  const rz = -Math.sin(o.yaw);
  return {
    x: o.pos.x + rx * o.lean * LEAN_OFFSET,
    y: o.pos.y + (o.seated ? 1.12 + (o.perch ?? 0) : (o.crouch ? 0.92 : 1.35) - Math.abs(o.lean) * LEAN_DROP),
    z: o.pos.z + rz * o.lean * LEAN_OFFSET,
  };
}

/** The player on their feet (and still in the game) closest to a point, or -1 when there is none. */
export function nearestPlayer(world: World, pos: Vec3): number {
  let best = -1;
  let far = Infinity;
  world.officers.forEach((o, i) => {
    if (o.ai || o.away || !o.alive) return;
    const d = Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z);
    if (d < far) [far, best] = [d, i];
  });
  return best;
}

/** True when a point is inside a solid footprint (with margin). */
function blocked(world: World, x: number, z: number, m: number): boolean {
  return geometryNow(world).solids.some(
    (s) => x > s.minX - m && x < s.maxX + m && z > s.minZ - m && z < s.maxZ + m,
  );
}

/** Leans toward the input, but never pushes the eye into a wall. */
function updateLean(world: World, want: number): void {
  const o = world.officer;
  let target = Math.max(-1, Math.min(1, want));
  const rx = Math.cos(o.yaw);
  const rz = -Math.sin(o.yaw);
  for (let k = 0; k < 4 && target !== 0; k++) {
    const x = o.pos.x + rx * target * LEAN_OFFSET;
    const z = o.pos.z + rz * target * LEAN_OFFSET;
    if (!blocked(world, x, z, 0.12)) break;
    target *= 0.5;
    if (Math.abs(target) < 0.1) target = 0;
  }
  o.lean = damp(o.lean, target, 10, DT);
  if (Math.abs(o.lean) < 1e-3) o.lean = 0;
}

/** The officer can't walk through the driver once he's out of the car and on his feet. */
function collideDriver(world: World): void {
  const o = world.officer;
  const d = world.driver;
  if (d.state === 'in_car' || d.ragdoll || d.state === 'prone' || d.state === 'down') return;
  const dx = o.pos.x - d.pos.x;
  const dz = o.pos.z - d.pos.z;
  const dist = Math.hypot(dx, dz);
  const min = OFFICER_RADIUS + DRIVER_RADIUS;
  if (dist >= min || dist < 1e-6) return;
  o.pos.x = d.pos.x + (dx / dist) * min;
  o.pos.z = d.pos.z + (dz / dist) * min;
}

/** Standing civilians are solid too. */
function collideCivilians(world: World): void {
  const o = world.officer;
  for (const c of world.civilians) {
    if (c.state === 'gone' || c.state === 'down') continue;
    const dx = o.pos.x - c.pos.x;
    const dz = o.pos.z - c.pos.z;
    const dist = Math.hypot(dx, dz);
    const min = OFFICER_RADIUS + DRIVER_RADIUS;
    if (dist >= min || dist < 1e-6) continue;
    o.pos.x = c.pos.x + (dx / dist) * min;
    o.pos.z = c.pos.z + (dz / dist) * min;
  }
}

/**
 * The people in the street too: they were walked straight through (Eric, Dec 26: "dont clip interact with the
 * world"). Whoever is free to move steps aside, so nobody can block a door.
 */
function collideWalkers(world: World): void {
  const o = world.officer;
  const min = OFFICER_RADIUS + DRIVER_RADIUS;
  for (const w of world.walkers) {
    if (w.down || offStreet(w) || w.ride !== undefined) continue;
    const dx = o.pos.x - w.pos.x;
    const dz = o.pos.z - w.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= min || dist < 1e-6) continue;
    if (!w.post && w.job === undefined) makeRoom(world, w.pos, { ...o.pos }, min);
    const far = Math.min(min, Math.max(dist, min - 0.12) + 0.04);
    if (dist >= far) continue;
    o.pos.x = w.pos.x + (dx / dist) * far;
    o.pos.z = w.pos.z + (dz / dist) * far;
  }
}

export const OFFICER_RADIUS = 0.35;
const SPEED = { crouch: 1.3, sprint: 5.7, aim: 1.7, walk: 2.5 };
/** How fast walking speed is reached, how fast a sprint builds, and how fast you stop (1/s, see `damp`). */
const WALK_BUILD = 9;
const SPRINT_BUILD = 5;
const STOP_RATE = 14;

/**
 * After the walls pushed you out, forget the part of your speed that was going into them (plan 16
 * M1). You still slide along the wall; you just don't keep pressing into it, so you don't lurch
 * forward when a wall or a car ends, and stopping beside one is clean.
 */
function dropPushIntoWall(o: { pos: Vec3; vel: Vec3 }, moved: { x: number; z: number }): void {
  const px = o.pos.x - moved.x;
  const pz = o.pos.z - moved.z;
  const d = Math.hypot(px, pz);
  if (d < 1e-6) return;
  const nx = px / d;
  const nz = pz / d;
  const into = o.vel.x * nx + o.vel.z * nz;
  if (into >= 0) return;
  o.vel.x -= nx * into;
  o.vel.z -= nz * into;
}

/** Pushes a point out of every solid footprint (circle vs. axis-aligned box) and clamps to level bounds. */
export function collide(p: Vec3, r: number, solids: readonly Aabb2[], bounds: Aabb2): void {
  const far = r + 1e-6;
  for (const s of solids) {
    // Most of the town is nowhere near.
    if (p.x < s.minX - far || p.x > s.maxX + far || p.z < s.minZ - far || p.z > s.maxZ + far) continue;
    const nx = clamp(p.x, s.minX, s.maxX);
    const nz = clamp(p.z, s.minZ, s.maxZ);
    const dx = p.x - nx;
    const dz = p.z - nz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      p.x = nx + (dx / d) * r;
      p.z = nz + (dz / d) * r;
    } else {
      const l = p.x - s.minX;
      const rr = s.maxX - p.x;
      const b = p.z - s.minZ;
      const f = s.maxZ - p.z;
      const mn = Math.min(l, rr, b, f);
      if (mn === l) p.x = s.minX - r;
      else if (mn === rr) p.x = s.maxX + r;
      else if (mn === b) p.z = s.minZ - r;
      else p.z = s.maxZ + r;
    }
  }
  p.x = clamp(p.x, bounds.minX, bounds.maxX);
  p.z = clamp(p.z, bounds.minZ, bounds.maxZ);
}

/** Officers on a co-op call don't walk through each other: this one steps aside. */
function collideOfficers(world: World): void {
  const o = world.officer;
  const min = OFFICER_RADIUS * 2;
  for (const other of world.officers) {
    if (other === o) continue;
    const dx = o.pos.x - other.pos.x;
    const dz = o.pos.z - other.pos.z;
    const d = Math.hypot(dx, dz);
    if (d >= min) continue;
    // Exactly on top of each other (a spawn glitch): push out along the officer's right.
    const nx = d > 1e-6 ? dx / d : Math.cos(o.yaw);
    const nz = d > 1e-6 ? dz / d : -Math.sin(o.yaw);
    o.pos.x = other.pos.x + nx * min;
    o.pos.z = other.pos.z + nz * min;
  }
}

export function updateOfficerMovement(world: World, input: PlayerInput): void {
  const o = world.officer;
  if (!o.alive) {
    // On the ground you can still look around.
    if (o.down) {
      o.yaw = input.yaw;
      o.pitch = input.pitch;
    }
    o.deathT += DT;
    o.vel.x *= 0.9;
    o.vel.z *= 0.9;
    return;
  }
  // A spike strip takes both hands: nothing can be drawn while carrying one.
  if (o.strip || o.hose || o.ext) o.weapon = 0;
  // Weapon 4 is the long gun from the trunk: only there once you've taken one.
  else if (
    input.weapon !== undefined &&
    (input.weapon !== 4 || o.longGun) &&
    !(input.weapon === 1 && o.disarmed)
  )
    o.weapon = input.weapon;
  // Every call starts holstered; raising your hands with nothing drawn draws the pistol.
  else if (input.aim && o.weapon === 0 && !o.disarmed) o.weapon = 1;
  if (input.crouchToggle) o.crouch = !o.crouch;
  if (input.flashlightToggle) o.fl = !o.fl;
  o.yaw = input.yaw;
  o.pitch = clamp(input.pitch, -1.35, 1.35);

  let fx = input.move.x;
  let fz = input.move.z;
  const l = Math.hypot(fx, fz);
  if (l > 1) {
    fx /= l;
    fz /= l;
  }
  const aiming = input.aim && o.weapon !== 0;
  // A leg hit means no sprinting, and wounds slow the walk (plan O2).
  const sprint = input.sprint && fz > 0 && !aiming && !limping(o) && !bandaging(o);
  if (sprint && o.crouch) o.crouch = false;
  const speed =
    (o.crouch ? SPEED.crouch : sprint ? SPEED.sprint : aiming ? SPEED.aim : SPEED.walk) * woundSpeed(o);
  const sy = Math.sin(o.yaw);
  const cy = Math.cos(o.yaw);
  // forward = (-sin yaw, -cos yaw); right = (cos yaw, -sin yaw)
  const wx = (-sy * fz + cy * fx) * speed;
  const wz = (-cy * fz - sy * fx) * speed;
  // Weight, then control: speeding up takes a moment (a sprint builds over half a second), letting go
  // stops you quickly but not dead (plan 16 Track M).
  const speedingUp = Math.hypot(wx, wz) >= Math.hypot(o.vel.x, o.vel.z) - 0.05;
  const rate = speedingUp ? (sprint ? SPRINT_BUILD : WALK_BUILD) : STOP_RATE;
  o.vel.x = damp(o.vel.x, wx, rate, DT);
  o.vel.z = damp(o.vel.z, wz, rate, DT);
  if (updateJump(world, input, !!world.opts.horde && !!world.opts.bigJump)) return;
  o.pos.x += o.vel.x * DT;
  o.pos.z += o.vel.z * DT;
  const moved = { x: o.pos.x, z: o.pos.z };
  collideDriver(world);
  collideCivilians(world);
  collideWalkers(world);
  collideOfficers(world);
  collideCars(world, o.pos, OFFICER_RADIUS);
  collideDoors(world, o.pos, OFFICER_RADIUS);
  collide(o.pos, OFFICER_RADIUS, blockingSolids(world, o.pos.y), world.level.bounds);
  dropPushIntoWall(o, moved);
  updateLean(world, sprint ? 0 : (input.lean ?? 0));
  o.aimBlend = damp(o.aimBlend, aiming ? 1 : 0, 11, DT);
  o.recoil = damp(o.recoil, 0, 10, DT);
}
