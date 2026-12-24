import { eachBoxOver } from './colliderGrid';
import { heightAt, hilly, levelGeometry, overWater, type Aabb2, type Level } from '@ci/shared';
import { geometryNow } from './stopCar';
import { bandaging, limping } from './officerWounds';
import { DT, type Officer, type PlayerInput, type World } from './types';

/**
 * Plan 13 step 4: the officer can hop and climb low things. Gravity and a small hop, plus two
 * forgiveness windows (a jump just after walking off an edge, a press just before landing).
 */
export const JUMP = {
  gravity: 18,
  speed: 3.6,
  /** Seconds after leaving an edge that a jump still counts, and before landing that a press is kept. */
  coyote: 0.1,
  buffer: 0.1,
  /** Steps up to this height are walked onto; anything taller is a wall unless you're above it. */
  step: 0.3,
  /** Mantle: a ledge this high above the feet, right in front, is climbed onto. */
  mantleMin: 0.4,
  mantleMax: 1.2,
  mantleReach: 0.6,
  mantleTime: 0.5,
  /** Horde only (dev toggle): a big jump with a slow fall. */
  bigSpeed: 3,
  bigGravity: 0.45,
};

export type OfficerJump = {
  vy: number;
  /** Seconds since last on the ground. */
  air: number;
  /** Seconds since jump was pressed (large = no press waiting). */
  buf: number;
  was: boolean;
  mantle?: { t: number; y0: number; y1: number; x0: number; z0: number; x1: number; z1: number };
};

const tops = new WeakMap<Level, number[]>();
/** How tall each solid is: the highest collider over its footprint (no collider: a full wall). */
export function solidTops(level: Level): number[] {
  const hit = tops.get(level);
  if (hit) return hit;
  const g = levelGeometry(level);
  const out = g.solids.map((s) => {
    let top = -1;
    eachBoxOver(g.colliders, s, (c) => {
      const ox = Math.min(s.maxX, c.center.x + c.half.x) - Math.max(s.minX, c.center.x - c.half.x);
      const oz = Math.min(s.maxZ, c.center.z + c.half.z) - Math.max(s.minZ, c.center.z - c.half.z);
      if (ox > 0.05 && oz > 0.05 && c.center.y - c.half.y < 0.2) top = Math.max(top, c.center.y + c.half.y);
    });
    return top < 0 ? 99 : top;
  });
  tops.set(level, out);
  return out;
}

/** What blocks somebody on the ground, worked out once for each list of solids. */
const onGround = new WeakMap<readonly Aabb2[], readonly Aabb2[]>();

/** The solids that block someone whose feet are at `y` (low ones they stand on or step over). */
export function blockingSolids(world: World, y: number): readonly Aabb2[] {
  const g = geometryNow(world);
  if (y < 0.01) {
    let out = onGround.get(g.solids);
    if (!out) {
      const t = solidTops(world.level);
      out = t.every((h) => h > JUMP.step) ? g.solids : g.solids.filter((_, i) => t[i]! > JUMP.step);
      onGround.set(g.solids, out);
    }
    return out;
  }
  const t = solidTops(world.level);
  return g.solids.filter((_, i) => t[i]! > y + JUMP.step);
}

/** Furthest the ground drops in one tick of a sprint down a steep bank (m). */
const DOWNHILL = 0.16;

/** Ground height under a point for feet at `y` (the tallest top that is not above a step). */
export function groundAt(world: World, x: number, z: number, y: number, r = 0.2): number {
  const g = geometryNow(world);
  const t = solidTops(world.level);
  let best = heightAt(world.level, x, z);
  for (let i = 0; i < t.length; i++) {
    const h = t[i]!;
    if (h > y + JUMP.step || h <= best) continue;
    const s = g.solids[i]!;
    if (x > s.minX - r && x < s.maxX + r && z > s.minZ - r && z < s.maxZ + r) best = h;
  }
  return best;
}

export const jumpOf = (o: Officer): OfficerJump => (o.jump ??= { vy: 0, air: 0, buf: 9, was: false });

/** True when the officer may not jump: seated, down, busy or hurt in the leg. */
function grounded(o: Officer): boolean {
  return !!o.seated || !o.alive || bandaging(o) || limping(o) || !!o.strip;
}

/** Vertical motion for one tick, after the officer's flat move. Returns true while mantling. */
export function updateJump(world: World, input: PlayerInput, big = false): boolean {
  const o = world.officer;
  const j = jumpOf(o);
  const press = !!input.jump && !j.was;
  j.was = !!input.jump;
  j.buf = press ? 0 : j.buf + DT;
  if (grounded(o)) {
    j.vy = 0;
    j.mantle = undefined;
    o.pos.y = o.seated ? o.pos.y : groundAt(world, o.pos.x, o.pos.z, o.pos.y);
    return false;
  }
  if (j.mantle) {
    const m = j.mantle;
    m.t += DT / JUMP.mantleTime;
    const u = Math.min(1, m.t);
    // Up first (hands on the edge), then over.
    const up = Math.min(1, u / 0.6);
    const over = Math.max(0, (u - 0.4) / 0.6);
    o.pos.y = m.y0 + (m.y1 - m.y0) * (1 - (1 - up) * (1 - up));
    o.pos.x = m.x0 + (m.x1 - m.x0) * over;
    o.pos.z = m.z0 + (m.z1 - m.z0) * over;
    o.vel.x = 0;
    o.vel.z = 0;
    if (u >= 1) j.mantle = undefined;
    return true;
  }
  const floor = groundAt(world, o.pos.x, o.pos.z, o.pos.y);
  // Walking downhill the feet stay on the slope instead of hopping down it.
  if (hilly(world.level) && j.vy <= 0 && o.pos.y > floor && o.pos.y - floor < DOWNHILL) o.pos.y = floor;
  const onGround = o.pos.y <= floor + 1e-3 && j.vy <= 0;
  j.air = onGround ? 0 : j.air + DT;
  const wants = j.buf <= JUMP.buffer;
  if (wants && j.air <= JUMP.coyote) {
    j.buf = 9;
    if (tryMantle(world, o, j)) return true;
    j.vy = JUMP.speed * (big ? JUMP.bigSpeed : 1);
    j.air = JUMP.coyote + DT;
    o.crouch = false;
    world.events.push({ t: world.t, type: 'jump', ...tag(world) });
  }
  const gravity = JUMP.gravity * (big && j.vy < 0 ? JUMP.bigGravity : 1);
  j.vy -= gravity * DT;
  o.pos.y += j.vy * DT;
  if (o.pos.y <= floor) {
    if (j.vy < -4) world.events.push({ t: world.t, type: 'land', ...tag(world), hard: j.vy < -9 });
    o.pos.y = floor;
    j.vy = 0;
  }
  return false;
}

/** A low ledge right in front: climb onto it instead of hopping. */
function tryMantle(world: World, o: Officer, j: OfficerJump): boolean {
  const fx = -Math.sin(o.yaw);
  const fz = -Math.cos(o.yaw);
  const g = geometryNow(world);
  const t = solidTops(world.level);
  for (let i = 0; i < g.solids.length; i++) {
    const h = t[i]! - o.pos.y;
    if (h < JUMP.mantleMin || h > JUMP.mantleMax) continue;
    const s = g.solids[i]!;
    const x = o.pos.x + fx * JUMP.mantleReach;
    const z = o.pos.z + fz * JUMP.mantleReach;
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    // Land a little past the edge, on top (or just beyond a thin wall).
    const x1 = o.pos.x + fx * (JUMP.mantleReach + 0.35);
    const z1 = o.pos.z + fz * (JUMP.mantleReach + 0.35);
    // Not over the railing into the sea: there is no way back up.
    if (overWater(world.level, o.pos.x + fx * 1.4, o.pos.z + fz * 1.4)) continue;
    j.mantle = { t: 0, y0: o.pos.y, y1: t[i]!, x0: o.pos.x, z0: o.pos.z, x1, z1 };
    world.events.push({ t: world.t, type: 'mantle', ...tag(world) });
    return true;
  }
  return false;
}

const tag = (w: World) => {
  const oi = w.officers.indexOf(w.officer);
  return oi > 0 ? { oi } : {};
};
