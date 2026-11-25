import { clamp, damp, type Aabb2, type Vec3 } from '@ci/shared';
import { DT, type PlayerInput, type World } from './types';

export const OFFICER_RADIUS = 0.35;
const SPEED = { crouch: 1.3, sprint: 5.7, aim: 1.7, walk: 2.5 };

/** Pushes a point out of every solid footprint (circle vs. axis-aligned box) and clamps to level bounds. */
export function collide(p: Vec3, r: number, solids: readonly Aabb2[], bounds: Aabb2): void {
  for (const s of solids) {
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

export function updateOfficerMovement(world: World, input: PlayerInput): void {
  const o = world.officer;
  if (!o.alive) {
    o.deathT += DT;
    o.vel.x *= 0.9;
    o.vel.z *= 0.9;
    return;
  }
  if (input.weapon !== undefined) o.weapon = input.weapon;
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
  const sprint = input.sprint && fz > 0 && !aiming;
  if (sprint && o.crouch) o.crouch = false;
  const speed = o.crouch ? SPEED.crouch : sprint ? SPEED.sprint : aiming ? SPEED.aim : SPEED.walk;
  const sy = Math.sin(o.yaw);
  const cy = Math.cos(o.yaw);
  // forward = (-sin yaw, -cos yaw); right = (cos yaw, -sin yaw)
  const wx = (-sy * fz + cy * fx) * speed;
  const wz = (-cy * fz - sy * fx) * speed;
  o.vel.x = damp(o.vel.x, wx, 9, DT);
  o.vel.z = damp(o.vel.z, wz, 9, DT);
  o.pos.x += o.vel.x * DT;
  o.pos.z += o.vel.z * DT;
  collide(o.pos, OFFICER_RADIUS, world.level.solids, world.level.bounds);
  o.aimBlend = damp(o.aimBlend, aiming ? 1 : 0, 11, DT);
  o.recoil = damp(o.recoil, 0, 10, DT);
}
