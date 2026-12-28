import { heightAt, type Level, type Vec3 } from '@ci/shared';
import { P, particlesFromSkeleton, type Ragdoll } from '../ragdoll/body';
import { forwardKinematics, POSES } from '../skeleton';
import type { World } from '../types';

type Box = Level['colliders'][number];

/**
 * A round in the leg takes somebody off his feet, whatever he was doing, and out of the fight: what he held is
 * gone, and once he has caught his breath he drags himself away on his arms. Only where `WorldOpts.legShots` asks
 * for it: today's calls have none of it.
 */
export type LegDrop = {
  at: number;
  /** Where it hit (`HIT_PARTS`) and which way the round was going, for whoever draws the fall. */
  part: number;
  dir: { x: number; z: number };
  /** Away from whoever shot him (a heading). */
  way: number;
  over?: true;
  /** He has looked round for the way out. */
  off?: true;
};

/** Not in a car, not on the ground already, and not in cuffs. */
export const onHisFeet = (s: World['driver']['state']): boolean =>
  !['in_car', 'exiting', 'prone', 'down', 'tased', 'struggling', 'cuffed'].includes(s);

/** He lies there this long (s), crawls this long at most, about this fast (m/s). */
const BREATH = 1.7;
const CRAWL = 5.5;
const SPEED = 0.42;
/** One pull of the arms (s). */
const PULL = 1.1;
/** How fast he comes round to the way he wants to go (rad/s). */
const TURN = 0.9;

export function legDrop(world: World, part: number, dir: Vec3): void {
  const d = world.driver;
  const o = world.officer.pos;
  d.legDrop = {
    at: world.t,
    part,
    dir: { x: dir.x, z: dir.z },
    way: Math.atan2(d.pos.x - o.x, d.pos.z - o.z),
  };
}

/** The leg goes with the round, and the rest of him comes down the other way. */
export const SWEPT = 0.9;

/** Room (m) before he runs into something, that way from where he lies. */
function room(boxes: readonly Box[], at: Vec3, way: number): number {
  let far = 3;
  const [dx, dz] = [Math.sin(way), Math.cos(way)];
  for (const b of boxes) {
    if (b.center.y - b.half.y > 0.3 || b.center.y + b.half.y < 0.1) continue;
    let [from, to] = [0, far];
    for (const [p, d, c, h] of [
      [at.x, dx, b.center.x, b.half.x + 0.28],
      [at.z, dz, b.center.z, b.half.z + 0.28],
    ] as const) {
      if (Math.abs(d) < 1e-6) {
        if (Math.abs(p - c) > h) from = Infinity;
        continue;
      }
      const [q, r] = [(c - h - p) / d, (c + h - p) / d];
      from = Math.max(from, Math.min(q, r));
      to = Math.min(to, Math.max(q, r));
    }
    // What he already lies against is only in the way if he goes further into it.
    const into = dx * (b.center.x - at.x) + dz * (b.center.z - at.z) > 0;
    if (from < to && (from > 0 || into)) far = Math.min(far, from);
  }
  return far;
}

/** Where there is room to go, and rather away from whoever shot him. */
function wayOut(world: World, away: number): number {
  let best = away;
  let most = -Infinity;
  for (let i = 0; i < 16; i++) {
    const way = away + (i * Math.PI) / 8;
    const good = room(world.level.colliders, world.driver.pos, way) + Math.cos(way - away);
    if (good > most + 1e-6) [best, most] = [way, good];
  }
  return best;
}

/** Is he on his way across the floor? An order, the cuffs or somebody's knee on him ends it. */
export function crawling(world: World, held: boolean): boolean {
  const l = world.driver.legDrop;
  if (!l || l.over || world.driver.state !== 'prone') return false;
  const t = world.t - l.at;
  const told = world.driver.handsBehind || world.proc.lastOrderAt > l.at + BREATH;
  if (held || told || t > BREATH + CRAWL) {
    l.over = true;
    return false;
  }
  if (t <= BREATH) return false;
  if (!l.off) {
    l.off = true;
    l.way = wayOut(world, l.way);
  }
  return true;
}

/** The muscles for it: flat on his front, one arm out after the other. The leg that was hit is limp, and drags. */
export function crawlDrive(world: World, rd: Ragdoll): NonNullable<Ragdoll['drive']> {
  const d = world.driver;
  const l = d.legDrop!;
  const t = world.t - l.at - BREATH;
  const pull = (t % PULL) / PULL;
  const left = Math.floor(t / PULL) % 2 === 0;
  const off = Math.atan2(Math.sin(l.way - d.yaw), Math.cos(l.way - d.yaw));
  const yaw = d.yaw + Math.max(-TURN, Math.min(TURN, off)) * 0.5;
  // Most of the way is made while the arm that is out pulls.
  const ahead = SPEED * (pull > 0.4 ? 0.42 : 0.12);
  // Facing the wrong way he slides off backwards first, and comes round as he goes.
  const x = rd.pos[P.pelvis * 3]! + Math.sin(l.way) * ahead;
  const z = rd.pos[P.pelvis * 3 + 2]! + Math.cos(l.way) * ahead;
  const target = particlesFromSkeleton(
    forwardKinematics(POSES.prone, { x, y: heightAt(world.level, x, z), z }, yaw),
  );
  const reach = (hand: number, elbow: number, side: number, out: number) => {
    const put = (p: number, f: number, s: number) => {
      target[p * 3] = x + Math.sin(yaw) * f + Math.cos(yaw) * s * side;
      target[p * 3 + 2] = z + Math.cos(yaw) * f - Math.sin(yaw) * s * side;
    };
    put(elbow, 0.42 + out * 0.16, 0.32);
    put(hand, 0.48 + out * 0.34, 0.24);
  };
  const out = pull < 0.4 ? pull / 0.4 : 1 - (pull - 0.4) / 0.6;
  reach(P.handL, P.elbowL, 1, left ? out : 0);
  reach(P.handR, P.elbowR, -1, left ? 0 : out);
  rd.sleeping = false;
  return { target, strength: Math.min(0.8, 0.3 + t * 0.6) };
}
