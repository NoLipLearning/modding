import { rememberShot } from './recorder';
import { normalize, type Hit, type Level, type Vec3 } from '@ci/shared';
import {
  atCritters,
  critterShot,
  damageDriver,
  hitCivilian,
  noteForce,
  partnerHit,
  threatNow,
  VERMIN,
} from './combat';
import { breakPanes, type PaneHit } from './carGlass';
import { DEFAULT_EQUIPMENT } from './equipment';
import { K9_TAG } from './k9Hurt';
import { raycast, type RayHit } from './raycast';
import { asSuspect, targetSuspect } from './suspects';
import type { World } from './types';

/**
 * The patrol rifle (plan 08, step L5). One accurate round, about three times the pistol's damage,
 * that goes through thin things: interior walls, doors, furniture, car bodies, fences and people.
 * It loses power each time and stops at the ground or an outside wall. What is behind the target
 * matters: everyone it reaches is hit, and the review counts them.
 */

export const rifleStats = (w: World) => w.equipment.rifle ?? DEFAULT_EQUIPMENT.rifle!;

/**
 * True when the wall struck at `p` (facing `n`) has a room's floor on both sides: a partition
 * inside a building. An outside wall has open ground, or nothing, on one side.
 */
export function innerWall(level: Level, p: Vec3, n: Vec3): boolean {
  const floors = level.interior?.floors ?? [];
  const onFloor = (x: number, z: number) =>
    floors.some((f) => x >= f.area.minX && x <= f.area.maxX && z >= f.area.minZ && z <= f.area.maxZ);
  return onFloor(p.x + n.x * 0.5, p.z + n.z * 0.5) && onFloor(p.x - n.x * 0.5, p.z - n.z * 0.5);
}

/** Whether a rifle round carries on through what it just struck. */
function passes(world: World, hit: RayHit, tags: readonly string[]): boolean {
  if (hit.kind !== 'world') return tags.includes('person');
  const tag = hit.tag;
  if (tag === 'ground') return false;
  if (tag.startsWith('critter:') || tag.startsWith('drone:')) return true;
  if (tag.startsWith('door:')) return tags.includes('door');
  if (tag.startsWith('furniture')) return tags.includes('furniture');
  if (tag === 'wall') return tags.includes('wall:inner') && innerWall(world.level, hit.p, hit.n);
  return tags.includes(tag);
}

function sharedHit(h: RayHit | null): Hit {
  if (!h) return null;
  if (h.kind === 'driver')
    return {
      kind: 'driver',
      zone: h.zone,
      part: h.part,
      local: h.local,
      p: h.p,
      n: h.n,
      ...(h.si ? { si: h.si } : {}),
    };
  if (h.kind === 'civilian')
    return { kind: 'civilian', id: h.id, zone: h.zone, part: h.part, local: h.local, p: h.p, n: h.n };
  return { kind: 'world', p: h.p, n: h.n, tag: h.tag };
}

const personOf = (h: RayHit): string | null =>
  h.kind === 'driver'
    ? `s${h.si ?? 0}`
    : h.kind === 'civilian'
      ? h.id
      : h.tag.startsWith('critter:') || h.tag.startsWith('drone:') || h.tag === K9_TAG
        ? h.tag
        : null;

/** Everything one round strikes, in order, with the share of its damage left at each. */
export function rifleTrace(
  world: World,
  eye: Vec3,
  dir: Vec3,
  glass: PaneHit[] = [],
): { hit: RayHit; scale: number }[] {
  const rf = rifleStats(world);
  const out: { hit: RayHit; scale: number }[] = [];
  const seen = new Set<string>();
  let origin = eye;
  let left = rf.range;
  let scale = 1;
  let pierced = 0;
  // A body is several shapes: stepping out of one can land on the next of the same person.
  for (let guard = 0; guard < 24 && left > 0; guard++) {
    const hit = raycast(world, origin, dir, left, { shooter: world.officers.indexOf(world.officer), glass });
    if (!hit) break;
    const step = hit.dist + 0.02;
    const next = { x: origin.x + dir.x * step, y: origin.y + dir.y * step, z: origin.z + dir.z * step };
    const who = personOf(hit);
    if (who && seen.has(who)) {
      origin = next;
      left -= step;
      continue;
    }
    if (who) seen.add(who);
    out.push({ hit, scale });
    // A raccoon barely slows it down: a line of them goes in one round.
    const small = hit.kind === 'world' && !!hit.part;
    if ((!small && pierced >= rf.pierce.max) || !passes(world, hit, rf.pierce.tags)) break;
    if (!small) {
      pierced++;
      scale *= rf.pierce.keep;
    }
    origin = next;
    left -= step;
  }
  return out;
}

/** The trigger with the rifle up and a round in it (the caller has checked both). */
export function fireRifle(world: World, eye: Vec3, fwd: Vec3): void {
  const o = world.officer;
  const lg = o.longGun!;
  const rf = rifleStats(world);
  lg.mag -= 1;
  o.nextShot = world.t + rf.fireInterval;
  o.recoil = 1;
  const moving = Math.hypot(o.vel.x, o.vel.z) / 2.4;
  const spread = (o.aimBlend > 0.8 ? rf.spreadAim : rf.spreadHip) + moving * rf.spreadMove;
  const r = () => world.rng.range(-1, 1) * spread;
  const dir = normalize({ x: fwd.x + r(), y: fwd.y + r(), z: fwd.z + r() });
  const glass: PaneHit[] = [];
  const trace = rifleTrace(world, eye, dir, glass);
  breakPanes(world, glass);
  const first = trace[0]?.hit ?? null;
  // Judged on the first suspect it reached, or the one it was aimed at.
  const onSuspect = trace.find((s) => s.hit.kind === 'driver')?.hit as
    Extract<RayHit, { kind: 'driver' }> | undefined;
  const si = onSuspect ? (onSuspect.si ?? 0) : targetSuspect(world);
  const pest = atCritters(
    world,
    trace.map((s) => s.hit),
  );
  asSuspect(world, si, () => {
    const th = pest ? VERMIN : threatNow(world);
    rememberShot(world, si);
    if (!pest) noteForce(world, 'shot');
    world.events.push({
      t: world.t,
      type: 'shot',
      by: 'officer',
      weapon: 'pistol',
      gun: 'rifle',
      ...(pest ? { critter: true } : {}),
      from: eye,
      dir,
      justified: th.threat,
      reason: th.reason,
      state: world.driver.state,
      hit: sharedHit(first),
      ...(trace.length > 1 ? { pellets: trace.slice(1).map((s) => ({ dir, hit: sharedHit(s.hit) })) } : {}),
      ...(si ? { si } : {}),
    });
  });
  for (const { hit, scale } of trace) {
    if (hit.kind === 'driver')
      asSuspect(world, hit.si ?? 0, () =>
        damageDriver(world, hit.zone, {
          part: hit.part,
          dir,
          dmg: rf.damage[hit.zone] * scale,
          weapon: 'rifle',
        }),
      );
    else if (hit.kind === 'civilian')
      hitCivilian(world, hit.id, hit.zone, rf.damage[hit.zone] * scale, 'officer', 'pistol', {
        part: hit.part,
        dir,
        weapon: 'rifle',
      });
    else if (critterShot(world, hit, 'rifle', dir, 3)) continue;
    else if (hit.tag.startsWith('officer:'))
      partnerHit(world, Number(hit.tag.slice(8)), world.officers.indexOf(world.officer));
  }
}
