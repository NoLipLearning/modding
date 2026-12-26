import { clamp, dist2d, heightAt, type Vec3 } from '@ci/shared';
import { say } from './dialogue/floor';
import { drop, finish, mode, trip, who, wingmen, yell, type Fpv } from './fpv';
import { roll } from './fpvDice';
import { HOOD_S, NETRUN_S, PEEL_S, RESCUES, runsInNet, TANGLE_S, TRIES, TRY_S } from './fpvNetActs';
import { geometryNow } from './stopCar';
import { DT, type PlayerInput, type World } from './types';

/**
 * The net launcher under the drone. A net flies where the camera points and opens in the air. Whoever it lands on
 * mostly runs on in it and has it off over their head a few seconds later. Now and then it takes them off their feet:
 * a loose fall, thrashing about under it, and the other one comes back to pull them out. Both at once wins it. Nets come back by flying close: every third pass loads one.
 */
export type NetShot = { pos: Vec3; vel: Vec3; at: number };
export const NET_MAX = 4;
export const NET_START = 1;
/** Close passes it takes to load another: one more with two officers, two more from three up. */
const NET_EVERY = 3;
export const netEvery = (wing: number): number => NET_EVERY + Math.min(2, wing);
/** Seconds somebody needs to get out from under one alone. */
const ALONE_S = 10;
/** How often it takes somebody down. The rest of the time they keep running. */
const FALLS = 0.25;
/** The other one is this long gone before it sinks in, and comes back (seconds after the catch). */
const MISSED_S = TANGLE_S + 1.3;
/** Each drone past the first takes this much off the time they run on in one. */
const NET_HURRY = 0.15;
const SPEED = 21;
const OPEN_S = 0.22;
const EVERY_S = 0.7;
/** How long one takes to come down once it is off somebody. */
const SHED_S = 1.3;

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

/** With more drones after them they have less time to stand about in one. */
const hurry = (world: World) => 1 - NET_HURRY * wingmen(world);

function caught(world: World, f: Fpv, i: 0 | 1): void {
  const r = f.runners[i];
  const other = f.runners[1 - i]!;
  r.net = world.t;
  r.pulls = 0;
  r.fit = Math.floor(roll(f) * 4);
  f.caught++;
  f.score += 250;
  r.panic = 1;
  drop(world, i);
  drop(world, i);
  world.events.push({ t: world.t, type: 'fpvNet', at: { ...who(world, i)!.pos }, left: f.ammo, si: i });
  // Somebody halfway up again goes back down under it.
  if (r.mode === 'fallen') {
    if (who(world, i)!.state !== 'prone') trip(world, i);
  } else if (other.net || other.out || roll(f) < FALLS) mode(world, r, 'tangle', ALONE_S);
  else mode(world, r, 'netrun', (NETRUN_S + roll(f)) * hurry(world));
  if (!runsInNet(r.mode)) r.until = world.t + ALONE_S;
  yell(world, i, 'netted', true);
  if (other.net || other.out) {
    // That is both of them: the one still running in theirs goes down as well.
    if (runsInNet(other.mode)) mode(world, other, 'tangle', ALONE_S);
    return finish(world, f, 'netted');
  }
  other.goal = null;
  const lines = world.incident.fpv!.net;
  say(
    world,
    { type: 'speak', who: 'officer', text: lines[(f.caught - 1) % lines.length]! },
    { how: 'remark' },
  );
}

/** The net on `i` comes off: `by` themselves (-1), or it goes with whoever pulled at it, over their head (`on`). */
export function freeNet(world: World, i: 0 | 1, by: 0 | 1 | -1 = -1, on = false): void {
  const f = world.fpv!;
  const r = f.runners[i];
  if (!r.net) return;
  const ran = runsInNet(r.mode);
  if (r.mode === 'tangle' || ran) mode(world, r, 'run', 0);
  dropShed(world, f);
  const at = who(world, i)!.pos;
  r.net = 0;
  r.until = world.t;
  r.safe = world.t + 2;
  // Thrown off to one side, back over the shoulder of somebody running, or past whoever pulled.
  const a = ran ? who(world, i)!.yaw + Math.PI : roll(f) * 6.28;
  const far = ran ? 0.6 : 0.9;
  let to = { x: at.x + Math.sin(a) * far, y: 0, z: at.z + Math.cos(a) * far };
  if (by >= 0) {
    const h = who(world, by)!.pos;
    const l = dist2d(h, at) || 1;
    to = { x: h.x + ((h.x - at.x) / l) * 1.3, y: 0, z: h.z + ((h.z - at.z) / l) * 1.3 };
  }
  to.y = heightAt(world.level, to.x, to.z);
  f.shed = { at: world.t, until: world.t + (on ? HOOD_S : SHED_S), from: i, by, on, to };
}

/** The one that was coming off lies on the ground now. */
function dropShed(world: World, f: Fpv): void {
  if (!f.shed) return;
  leaveNet(world, f.shed.to);
  f.shed = null;
}

/** Nets on their way off, and people blundering about in one on their feet. */
function wear(world: World, f: Fpv): void {
  for (const i of [0, 1] as const) {
    const r = f.runners[i];
    if (r.mode !== 'tangle' || !r.net || world.t - r.at < TANGLE_S) continue;
    const { until } = r;
    trip(world, i, 'over');
    r.until = until;
  }
  const s = f.shed;
  if (!s) return;
  if (s.on && s.by >= 0) {
    // It comes off the second one when they have had enough, or when they go over in it.
    const r = f.runners[s.by as 0 | 1];
    if (r.mode === 'hood' && !r.out && world.t < s.until) return;
    const at = who(world, s.by)!;
    const a = at.yaw + Math.PI;
    s.to = { x: at.pos.x + Math.sin(a) * 0.9, y: at.pos.y, z: at.pos.z + Math.cos(a) * 0.9 };
    Object.assign(s, { on: false, at: world.t, until: world.t + SHED_S, from: s.by, by: -1 });
    if (r.mode === 'hood') mode(world, r, 'run', 0);
  } else if (world.t >= s.until) dropShed(world, f);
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

/** One tick of a drone's launcher. */
export function shootNet(world: World, f: Fpv, input: PlayerInput): void {
  if (input.fire && !f.fireHeld && f.phase === 'fly' && !f.spareAt) {
    if (f.ammo > 0 && world.t - f.shotAt > EVERY_S) shoot(world, f);
    else if (f.ammo <= 0) world.events.push({ t: world.t, type: 'fpvNet', at: { ...f.pos }, left: -1 });
  }
  f.fireHeld = input.fire;
}

/** One tick of the nets in the air and whoever lies under one. */
export function updateNets(world: World, f: Fpv): void {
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
  wear(world, f);
  for (const i of [0, 1] as const) {
    const r = f.runners[i];
    if (!r.net || (!r.out && world.t < r.until)) continue;
    if (r.mode === 'netrun' && !r.out) mode(world, r, 'peel', PEEL_S);
    else freeNet(world, i);
  }
}

/** The one still on their feet goes back for the other. True while that is what they are doing. */
export function rescue(world: World, i: 0 | 1): boolean {
  const f = world.fpv!;
  const r = f.runners[i];
  const other = f.runners[1 - i]!;
  if (!other.net || f.phase !== 'fly' || other.mode !== 'fallen' || world.t - other.net < MISSED_S) {
    if (r.mode === 'help') mode(world, r, 'run', 0);
    return false;
  }
  const at = who(world, 1 - i)!.pos;
  const d = who(world, i)!;
  if (r.mode === 'help') {
    const j = (1 - i) as 0 | 1;
    // Halfway through every try the one inside has a complaint.
    if (world.t - r.at >= 0.8 && world.t - r.at - DT < 0.8) yell(world, j, RESCUES[r.v]!, true);
    if (world.t < r.until) return true;
    if (++other.pulls < TRIES) {
      mode(world, r, 'help', TRY_S);
      yell(world, i, 'help', true);
      return true;
    }
    // It comes away all at once: over their own head, or they go over backward with it.
    const hood = roll(f) < 0.5;
    world.events.push({ t: world.t, type: 'fpvPop', at: { ...at }, si: i });
    freeNet(world, j, i, hood);
    if (hood) {
      mode(world, r, 'hood', HOOD_S);
      yell(world, i, 'hood', true);
    } else {
      const l = dist2d(d.pos, at) || 1;
      trip(world, i, 'flop', { x: (d.pos.x - at.x) / l, y: 0.5, z: (d.pos.z - at.z) / l });
    }
    return true;
  }
  if (r.mode !== 'run') return false;
  r.goal = { ...at };
  if (dist2d(d.pos, at) < 1.05) {
    mode(world, r, 'help', TRY_S);
    r.goal = null;
    yell(world, i, 'help', true);
  }
  return true;
}
