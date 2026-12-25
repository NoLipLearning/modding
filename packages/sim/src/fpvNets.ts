import { clamp, dist2d, heightAt, type Vec3 } from '@ci/shared';
import { say } from './dialogue/floor';
import { drop, finish, mode, trip, who, yell, type Fpv } from './fpv';
import { roll } from './fpvDice';
import { twitch } from './ragdoll/forces';
import { geometryNow } from './stopCar';
import { DT, type PlayerInput, type World } from './types';

/**
 * The net launcher under the drone. A net flies where the camera points, opens in the air and takes whoever it
 * lands on off their feet: a loose fall, then thrashing about under it. The other one comes back to pull them out,
 * which is the moment to catch both. Nets come back by flying close: every third pass loads one.
 */
export type NetShot = { pos: Vec3; vel: Vec3; at: number };
export const NET_MAX = 4;
export const NET_START = 1;
/** Close passes it takes to load another. */
export const NET_EVERY = 3;
/** Seconds somebody needs to get out from under one alone, and with help. */
const ALONE_S = 13;
const HELP_S = 2.6;
const SPEED = 21;
const OPEN_S = 0.22;
const EVERY_S = 0.7;

/** 0 (a bundle) to 1 (all of it, 1.2 m to each side). */
export const netOpen = (world: World, n: NetShot): number => clamp((world.t - n.at) / OPEN_S, 0, 1);

/** Where it goes: where the camera points, with a helping hand toward a runner who is nearly in the middle. */
function aimOf(world: World, f: Fpv): Vec3 {
  const c = Math.cos(f.pitch);
  const dir = { x: -Math.sin(f.yaw) * c, y: Math.sin(f.pitch), z: -Math.cos(f.yaw) * c };
  let best = 0.955;
  let to = dir;
  for (const i of [0, 1] as const) {
    const d = who(world, i)!;
    if (f.runners[i].out || f.runners[i].net) continue;
    const far = Math.hypot(d.pos.x - f.pos.x, d.pos.z - f.pos.z);
    if (far > 24) continue;
    const t = far / SPEED;
    // Ahead of them by as long as it flies, and up a little for the drop.
    const p = {
      x: d.pos.x + ((d.pos.x - d.prevPos.x) / DT) * t - f.pos.x,
      y: d.pos.y + 0.9 + 2 * t * t - f.pos.y,
      z: d.pos.z + ((d.pos.z - d.prevPos.z) / DT) * t - f.pos.z,
    };
    const l = Math.hypot(p.x, p.y, p.z) || 1;
    const dot = (p.x * dir.x + p.y * dir.y + p.z * dir.z) / l;
    if (dot > best) [best, to] = [dot, { x: p.x / l, y: p.y / l, z: p.z / l }];
  }
  return to;
}

function shoot(world: World, f: Fpv): void {
  const dir = aimOf(world, f);
  f.ammo--;
  f.shotAt = world.t;
  f.nets.push({
    pos: { x: f.pos.x + dir.x * 0.3, y: f.pos.y + dir.y * 0.3 - 0.1, z: f.pos.z + dir.z * 0.3 },
    vel: { x: dir.x * SPEED, y: dir.y * SPEED, z: dir.z * SPEED },
    at: world.t,
  });
  // It kicks: the nose comes up and it is pushed back.
  f.vel.x -= dir.x * 2.4;
  f.vel.z -= dir.z * 2.4;
  f.tilt.f -= 0.35;
  world.events.push({ t: world.t, type: 'fpvNet', at: { ...f.pos }, left: f.ammo });
}

function caught(world: World, f: Fpv, i: 0 | 1): void {
  const r = f.runners[i];
  r.net = world.t;
  f.caught++;
  f.score += 250;
  r.panic = 1;
  drop(world, i);
  drop(world, i);
  world.events.push({ t: world.t, type: 'fpvNet', at: { ...who(world, i)!.pos }, left: f.ammo, si: i });
  // Somebody halfway up again goes back down under it.
  if (r.mode !== 'fallen' || who(world, i)!.state !== 'prone') trip(world, i);
  r.until = world.t + ALONE_S;
  yell(world, i, 'netted', true);
  const other = f.runners[1 - i]!;
  if (other.net || other.out) return finish(world, f, 'netted');
  other.goal = null;
  const lines = world.incident.fpv!.net;
  say(
    world,
    { type: 'speak', who: 'officer', text: lines[(f.caught - 1) % lines.length]! },
    { how: 'remark' },
  );
}

/** The net on `i` comes off. */
export function freeNet(world: World, i: 0 | 1): void {
  const r = world.fpv!.runners[i];
  if (!r.net) return;
  const a = roll(world.fpv!) * 6.28;
  const at = who(world, i)!.pos;
  r.net = 0;
  r.until = world.t;
  r.safe = world.t + 2;
  // Thrown off to one side.
  leaveNet(world, { x: at.x + Math.cos(a) * 0.9, y: at.y, z: at.z + Math.sin(a) * 0.9 });
}

function leaveNet(world: World, at: Vec3): void {
  world.litter = [
    ...(world.litter ?? []),
    {
      item: 'droneNet',
      pos: { x: at.x, y: heightAt(world.level, at.x, at.z) + 0.01, z: at.z },
      ry: roll(world.fpv!) * 6.28,
    },
  ];
}

/** One tick of the launcher, the nets in the air and whoever lies under one. */
export function updateNets(world: World, f: Fpv, input: PlayerInput): void {
  if (input.fire && !f.fireHeld && f.phase === 'fly' && !f.spareAt) {
    if (f.ammo > 0 && world.t - f.shotAt > EVERY_S) shoot(world, f);
    else if (f.ammo <= 0) world.events.push({ t: world.t, type: 'fpvNet', at: { ...f.pos }, left: -1 });
  }
  f.fireHeld = input.fire;
  f.nets = f.nets.filter((n) => {
    n.vel.y -= 5 * DT;
    n.pos = { x: n.pos.x + n.vel.x * DT, y: n.pos.y + n.vel.y * DT, z: n.pos.z + n.vel.z * DT };
    const r = 0.3 + 0.85 * netOpen(world, n);
    for (const i of [0, 1] as const) {
      const d = who(world, i)!;
      const w = f.runners[i];
      if (w.out || w.net || f.phase !== 'fly') continue;
      const high = w.mode === 'fallen' ? 0.4 : 1.4;
      if (
        dist2d(n.pos, d.pos) < r * 0.8 + 0.2 &&
        n.pos.y > d.pos.y - 0.2 &&
        n.pos.y < d.pos.y + high + r * 0.6
      ) {
        caught(world, f, i);
        return false;
      }
    }
    // Against something solid it goes limp and drops.
    if (n.vel.x || n.vel.z)
      for (const c of geometryNow(world).colliders)
        if (
          Math.abs(n.pos.x - c.center.x) < c.half.x + 0.1 &&
          Math.abs(n.pos.y - c.center.y) < c.half.y + 0.1 &&
          Math.abs(n.pos.z - c.center.z) < c.half.z + 0.1
        ) {
          // Back out to the side it came from.
          n.pos.x -= n.vel.x * DT * 1.5;
          n.pos.z -= n.vel.z * DT * 1.5;
          n.vel = { x: 0, y: 0, z: 0 };
          break;
        }
    if (n.pos.y > heightAt(world.level, n.pos.x, n.pos.z) + 0.05) return true;
    leaveNet(world, n.pos);
    return false;
  });
  for (const i of [0, 1] as const) {
    const r = f.runners[i];
    if (!r.net) continue;
    if (r.out || world.t >= r.until) {
      freeNet(world, i);
      continue;
    }
    const rd = who(world, i)!.ragdoll;
    // Fits of kicking, with a rest in between to think about it.
    if (rd && world.t - r.net > 0.7 && Math.sin((world.t - r.net) * 2.4) > -0.35 && roll(f) < DT * 7)
      twitch(rd, world.rngFx, 1.5);
  }
}

/** The one still on their feet goes back for the other. True while that is what they are doing. */
export function rescue(world: World, i: 0 | 1): boolean {
  const f = world.fpv!;
  const r = f.runners[i];
  const other = f.runners[1 - i]!;
  if (!other.net || f.phase !== 'fly' || world.t - other.net < 0.6) {
    if (r.mode === 'help') mode(world, r, 'run', 0);
    return false;
  }
  const at = who(world, 1 - i)!.pos;
  const d = who(world, i)!;
  if (r.mode === 'help') {
    if (world.t < r.until) return true;
    freeNet(world, (1 - i) as 0 | 1);
    // It comes away all at once, and whoever was pulling goes over backward.
    if (roll(f) < 0.45) trip(world, i, 'back');
    else mode(world, r, 'run', 0);
    return true;
  }
  if (r.mode !== 'run') return false;
  r.goal = { ...at };
  if (dist2d(d.pos, at) < 1.05) {
    mode(world, r, 'help', HELP_S);
    r.goal = null;
    yell(world, i, 'help', true);
  }
  return true;
}
