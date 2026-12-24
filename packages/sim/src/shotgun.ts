import type { Blow } from './bodies';
import { rememberShot } from './recorder';
import { normalize, type Hit, type Vec3, type Zone } from '@ci/shared';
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
import { noteWound } from './bleed';
import { DEFAULT_EQUIPMENT } from './equipment';
import { limbFrom, takeLimb } from './limbs';
import { raycast, type RayHit } from './raycast';
import { asSuspect, targetSuspect } from './suspects';
import type { World } from './types';

/**
 * The shotgun (plan 08, step L4). One trigger pull throws a cone of pellets, each its own ray: up
 * close they land together and carve one big wound and throw the body back, far off they spread
 * and pepper whatever is there. Pellets that miss the suspect hit what is behind. One `shot` event
 * per pull (the review counts rounds, not pellets) with the other pellets listed on it.
 */

export const shotgunStats = (w: World) => w.equipment.shotgun ?? DEFAULT_EQUIPMENT.shotgun!;

/** How much of a pellet's damage is left at `dist`: all of it up close, `farScale` from far on. */
export function pelletScale(dist: number, falloff: readonly [number, number], farScale: number): number {
  const [near, far] = falloff;
  if (dist <= near) return 1;
  if (dist >= far) return farScale;
  return 1 - ((dist - near) / (far - near)) * (1 - farScale);
}

/** Where the ring of pellets starts, as a share of the cone. */
const RING_INNER = 0.65;

const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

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

type Pellet = { dir: Vec3; hit: RayHit | null; dmg: number };

/** The trigger with the shotgun up and a shell in it (the caller has checked both). */
export function fireShotgun(world: World, eye: Vec3, fwd: Vec3): void {
  const o = world.officer;
  const lg = o.longGun!;
  const sg = shotgunStats(world);
  lg.mag -= 1;
  lg.loadAt = 0;
  o.nextShot = world.t + sg.fireInterval;
  o.recoil = 1;
  // Two directions square to the barrel, to spread the pellets around it.
  const side = normalize(cross(fwd, { x: 0, y: 1, z: 0 }));
  const up = cross(side, fwd);
  const pellets: Pellet[] = [];
  for (let i = 0; i < sg.pellets; i++) {
    const a = world.rng.range(0, Math.PI * 2);
    // A shot pattern is a ring more than a disc: one pellet goes where the gun points and the rest
    // spread around it. Up close the ring is chest-sized; far off it is wider than a person.
    const u = world.rng.next();
    const rad = sg.cone * (i === 0 ? 0.15 * u : RING_INNER + (1 - RING_INNER) * u);
    const dir = normalize({
      x: fwd.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * rad,
      y: fwd.y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * rad,
      z: fwd.z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * rad,
    });
    const glass: PaneHit[] = [];
    const hit = raycast(world, eye, dir, sg.range, { shooter: world.officers.indexOf(o), glass });
    breakPanes(world, glass);
    const zone: Zone | null = hit && hit.kind !== 'world' ? hit.zone : null;
    const dmg = zone && hit ? sg.damage[zone] * pelletScale(hit.dist, sg.falloff, sg.farScale) : 0;
    pellets.push({ dir, hit, dmg });
  }
  // The pull is judged on the suspect it hit hardest, or the one it was aimed at.
  const onSuspect = pellets.filter((p) => p.hit?.kind === 'driver');
  const main =
    [...onSuspect].sort((x, y) => y.dmg - x.dmg)[0] ??
    pellets.find((p) => p.hit?.kind === 'civilian') ??
    pellets.find((p) => p.hit?.kind === 'world' && !!p.hit.part) ??
    pellets[0]!;
  const si = main.hit?.kind === 'driver' ? (main.hit.si ?? 0) : targetSuspect(world);
  const pest = atCritters(
    world,
    pellets.map((p) => p.hit),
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
      gun: 'shotgun',
      ...(pest ? { critter: true } : {}),
      from: eye,
      dir: main.dir,
      justified: th.threat,
      reason: th.reason,
      state: world.driver.state,
      hit: sharedHit(main.hit),
      pellets: pellets.filter((p) => p !== main).map((p) => ({ dir: p.dir, hit: sharedHit(p.hit) })),
      ...(si ? { si } : {}),
    });
  });
  // Each suspect hit takes all their pellets at once: the lighter ones as wounds, then the heaviest
  // decides how they react (stagger, drop the gun, fall), thrown back when it was close.
  const suspects = [...new Set(onSuspect.map((p) => (p.hit as { si?: number }).si ?? 0))].sort(
    (x, y) => x - y,
  );
  for (const k of suspects) {
    const all = onSuspect.filter((p) => ((p.hit as { si?: number }).si ?? 0) === k);
    asSuspect(world, k, () => {
      const d = world.driver;
      // Very close, enough of the pattern on a forearm or a lower leg takes it off. Those pellets
      // are spent on the limb: losing it puts him down, it does not kill him by itself.
      const hits = all.map((p) => p.hit as Extract<RayHit, { kind: 'driver' }>);
      const off = limbFrom(hits, sg.limbRange);
      const dir = [...all].sort((x, y) => y.dmg - x.dmg)[0]!.dir;
      if (off && takeLimb(world, off.limb, off.part, hits.find((h) => h.part === off.part)!.p, dir))
        for (const p of all) if ((p.hit as { part?: number }).part === off.part) p.dmg = 0;
      const mine = [...all].sort((x, y) => x.dmg - y.dmg);
      const last = mine.pop()!;
      for (const p of mine) {
        if (p.dmg <= 0) continue;
        const h = p.hit as Extract<RayHit, { kind: 'driver' }>;
        d.hp -= p.dmg;
        d.wounded = true;
        noteWound(d, h.zone, h.part, p.dmg);
        if (h.zone === 'leg') d.legHits += 1;
      }
      const h = last.hit as Extract<RayHit, { kind: 'driver' }>;
      damageDriver(world, h.zone, {
        part: h.part,
        dir: last.dir,
        dmg: last.dmg,
        weapon: h.dist <= sg.falloff[1] ? 'shotgun' : 'pistol',
      });
    });
  }
  // A bystander is hit once, by everything that reached them.
  const civs = new Map<string, { zone: Zone; dmg: number; top: number; blow: Blow }>();
  for (const p of pellets) {
    if (p.hit?.kind !== 'civilian') continue;
    const c = civs.get(p.hit.id) ?? {
      zone: p.hit.zone,
      dmg: 0,
      top: 0,
      blow: { part: p.hit.part, dir: p.dir },
    };
    c.dmg += p.dmg;
    if (p.dmg > c.top) {
      c.top = p.dmg;
      c.zone = p.hit.zone;
      c.blow = {
        part: p.hit.part,
        dir: p.dir,
        weapon: p.hit.dist <= sg.falloff[1] ? 'shotgun' : 'pistol',
      };
    }
    civs.set(p.hit.id, c);
  }
  for (const [id, c] of civs) hitCivilian(world, id, c.zone, c.dmg, 'officer', 'pistol', c.blow);
  // Crossfire: a partner or backup officer in the pattern takes one hit, however many pellets.
  const cops = new Set(
    pellets.flatMap((p) => (p.hit?.kind === 'world' && p.hit.tag.startsWith('officer:') ? [p.hit.tag] : [])),
  );
  for (const p of pellets) if (p.hit) critterShot(world, p.hit, 'shotgun', p.dir);
  for (const tag of cops) partnerHit(world, Number(tag.slice(8)), world.officers.indexOf(o));
}
