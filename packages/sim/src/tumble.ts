import { heightAt } from '@ci/shared';
import { onFoot, reel, startle, type OnFoot } from './carHit';
import { knockOver } from './handsOn';
import { P, SUBSTEPS, TICK, type Ragdoll } from './ragdoll/body';
import type { World } from './types';

/**
 * One shove drops a crowd (Eric's yes, Dec 25): whoever goes over takes the ones standing right behind them
 * along, six at the most. The people being dealt with (suspects) and the officers are only knocked off balance:
 * nobody loses a call to a falling bystander. In a horde round it would be a cheat, so there it does nothing.
 */
export const DOMINO = {
  most: 6,
  /** How long after the first the last can go (s). */
  secs: 4,
  /** How near (m), and how fast somebody has to come (m/s). */
  reach: 0.5,
  /** Stumbling, arms going round: a little further. */
  arms: 0.65,
  fast: 0.9,
  /** Only on the way down, this long (s). */
  falling: 0.9,
} as const;
const H = TICK / SUBSTEPS;
type Mover = { id: string; x: number; z: number; vx: number; vz: number; r: number };

const kindOf = (id: string) => (id.startsWith('suspect') ? 'driver' : id);

function falling(world: World, id: string, rd: Ragdoll, out: Mover[]): void {
  if (rd.brace === undefined || world.t - rd.brace > DOMINO.falling) return;
  for (const i of [P.neck, P.pelvis]) {
    const o = i * 3;
    const [x, y, z] = [rd.pos[o]!, rd.pos[o + 1]!, rd.pos[o + 2]!];
    // Already on the ground: they roll against somebody's shins.
    if (y - heightAt(world.level, x, z) < 0.22) continue;
    out.push({ id, x, z, vx: (x - rd.prev[o]!) / H, vz: (z - rd.prev[o + 2]!) / H, r: DOMINO.reach });
  }
}

/** One tick, after every body and every stumble has moved. */
export function stepTumble(world: World): void {
  againDown(world);
  if (world.horde || (!world.bodies && !world.reels && !world.driver.ragdoll)) return;
  const movers: Mover[] = [];
  for (const [id, b] of Object.entries(world.bodies ?? {})) falling(world, id, b.rd, movers);
  [world.driver, ...world.extras].forEach(
    (d, i) => d.ragdoll && falling(world, `suspect:${i}`, d.ragdoll, movers),
  );
  const up = onFoot(world);
  // Sent stumbling by a shove, not yet over.
  for (const [id, r] of Object.entries(world.reels ?? {}))
    if (!r.blind && world.t >= r.at && Math.hypot(r.vx, r.vz) > 1.2) {
      const p = up.find((q) => q.id === id);
      if (p) movers.push({ id, x: p.pos.x, z: p.pos.z, vx: r.vx, vz: r.vz, r: DOMINO.arms });
    }
  if (!movers.length) return;
  const over = new Set<string>();
  for (const m of movers) {
    const v = Math.hypot(m.vx, m.vz);
    if (v < DOMINO.fast) continue;
    const dir = { x: m.vx / v, z: m.vz / v };
    for (const p of up) {
      if (p.id === m.id || over.has(p.id) || kindOf(p.id) === kindOf(m.id)) continue;
      const [dx, dz] = [p.pos.x - m.x, p.pos.z - m.z];
      const l = Math.hypot(dx, dz);
      // In their way, not beside or behind them.
      if (l > m.r || dx * dir.x + dz * dir.z < l * 0.4) continue;
      if (!into(world, p, dir, v)) continue;
      over.add(p.id);
      // Whoever was only stumbling goes down with them.
      const first = up.find((q) => q.id === m.id);
      if (first && soft(first) && !over.has(first.id) && world.reels?.[first.id]) {
        knockOver(world, first, dir, 1.6);
        over.add(first.id);
      }
    }
  }
}

/** Somebody who may be knocked over by a bystander. */
const soft = (p: OnFoot): boolean => p.kind !== 'suspect' && p.kind !== 'officer';

function into(world: World, p: OnFoot, dir: { x: number; z: number }, v: number): boolean {
  if ((world.reels?.[p.id]?.until ?? -1) > world.t && !soft(p)) return false;
  if (!soft(p)) {
    reel(world, p.id, dir, 1.3);
    startle(world, p);
    return true;
  }
  // The first counts as well.
  const run =
    world.domino && world.t < world.domino.until ? world.domino : { n: 1, until: world.t + DOMINO.secs };
  if (run.n >= DOMINO.most) return false;
  world.domino = { ...run, n: run.n + 1 };
  // Never dead straight back: a row of them ends up in a heap, not in a line.
  const lean = (run.n % 2 ? 1 : -1) * 0.22;
  knockOver(world, p, { x: dir.x + dir.z * lean, z: dir.z - dir.x * lean }, Math.min(2.6, Math.max(1.9, v)));
  return true;
}

/** Nearly up, and there they go again: back onto the seat of their pants. */
function againDown(world: World): void {
  for (const [id, r] of Object.entries(world.reels ?? {})) {
    if (!r.again || world.t < r.until - r.secs * 0.45) continue;
    delete r.again;
    const p = onFoot(world).find((q) => q.id === id);
    const v = Math.hypot(r.vx, r.vz) || 1;
    if (p && soft(p)) knockOver(world, p, { x: r.vx / v, z: r.vz / v }, 1.1);
  }
}
