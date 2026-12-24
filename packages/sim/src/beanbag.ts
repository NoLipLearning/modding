import { normalize, type Vec3 } from '@ci/shared';
import { atCritters, beanbagPartner, critterShot, damageDriver, hitCivilian } from './combat';
import { breakPanes } from './carGlass';
import { driverSay, dropGun, setState } from './driver/actions';
import { DEFAULT_EQUIPMENT } from './equipment';
import { raycast } from './raycast';
import { shotPush, startRagdoll } from './ragdoll/control';
import { fireRifle, rifleStats } from './rifle';
import { fireShotgun, shotgunStats } from './shotgun';
import { asSuspect, suspectAt, targetSuspect } from './suspects';
import type { World } from './types';

/**
 * Long guns fired from the hands (weapon 4). Plan 08, step L3: the beanbag shotgun. One heavy
 * beanbag per shot: inside the knock-down range a body hit puts a person flat without hurting them,
 * past it they only stagger, and a head hit is a serious injury. The review grades it like the taser.
 * The shotgun's own firing is in `shotgun.ts` (L4) and the rifle's in `rifle.ts` (L5).
 */

const beanbagStats = (w: World) => w.equipment.beanbag ?? DEFAULT_EQUIPMENT.beanbag!;

/** States in which a beanbag can still put him down (not already down, cuffed or in a car). */
const STANDING: readonly string[] = [
  'standing',
  'hands_up',
  'holding',
  'reaching',
  'armed',
  'flee',
  'exiting',
  'kneeling',
  'rising',
  'struggling',
  'fighting',
];
const KNOCKED = ['OOF!', 'Agh! My ribs!', 'Ow! What was that, a sock?!', 'Okay! Okay! I felt that one!'];
const STAGGER = ['Ow! Hey!', 'Ow! That stings!', 'Did you just throw a bean bag at me?!'];

/** The trigger with a long gun up. */
export function fireLongGun(world: World, eye: Vec3, fwd: Vec3): void {
  const o = world.officer;
  const lg = o.longGun;
  if (!lg) return;
  // A rifle with the magazine out does nothing at all.
  if (lg.id === 'rifle' && lg.loadAt) return;
  if (lg.mag <= 0) {
    o.nextShot = world.t + 0.25;
    world.events.push({ t: world.t, type: 'dryFire' });
    return;
  }
  if (lg.id === 'shotgun') return fireShotgun(world, eye, fwd);
  if (lg.id === 'rifle') return fireRifle(world, eye, fwd);
  const bb = beanbagStats(world);
  lg.mag -= 1;
  lg.loadAt = 0;
  o.nextShot = world.t + bb.fireInterval;
  o.recoil = 1;
  const r = () => world.rng.range(-1, 1) * bb.spread;
  const dir = normalize({ x: fwd.x + r(), y: fwd.y + r(), z: fwd.z + r() });
  const hit = raycast(world, eye, dir, bb.range, {
    critters: true,
    shooter: world.officers.indexOf(o),
    glass: 'stop',
  });
  if (hit?.kind === 'world' && hit.pane) breakPanes(world, [hit.pane]);
  const cop = hit?.kind === 'world' && hit.tag.startsWith('officer:') ? Number(hit.tag.slice(8)) : -1;
  if (cop >= 0) beanbagPartner(world, cop, world.officers.indexOf(o), dir);
  const pest = atCritters(world, [hit]);
  const thumped = !!hit && critterShot(world, hit, 'beanbag', dir, 2);
  if (!world.mission.firstForce && !pest)
    world.mission.firstForce = { t: world.t, kind: 'beanbag', afterCmd: world.mission.cmdTotal > 0 };
  const b = hit
    ? hit.p
    : { x: eye.x + dir.x * bb.range, y: eye.y + dir.y * bb.range, z: eye.z + dir.z * bb.range };
  if (hit?.kind === 'civilian') {
    // A bystander goes down either way; only a head hit hurts.
    hitCivilian(world, hit.id, hit.zone, hit.zone === 'head' ? bb.headDamage : 0, 'officer', 'beanbag', {
      part: hit.part,
      dir,
      weapon: 'beanbag',
    });
  }
  if (hit?.kind !== 'driver') {
    const si = targetSuspect(world);
    world.events.push({
      t: world.t,
      type: 'beanbag',
      a: eye,
      b,
      hit: thumped || cop >= 0,
      down: cop >= 0,
      ...(pest ? { critter: true } : {}),
      ...(si ? { si } : {}),
    });
    return;
  }
  const si = hit.si ?? 0;
  asSuspect(world, si, () => {
    const d = world.driver;
    const st = suspectAt(world, si)!.state;
    const close = hit.dist <= bb.knockDownRange;
    const head = hit.zone === 'head';
    const down = (close || head) && STANDING.includes(st);
    const kills = head && d.hp > 0 && d.hp <= bb.headDamage;
    if (head && !kills) d.hp -= bb.headDamage;
    world.events.push({
      t: world.t,
      type: 'beanbag',
      a: eye,
      b,
      hit: true,
      down,
      zone: hit.zone,
      ...(si ? { si } : {}),
    });
    // One to the head can finish a man who was already badly hurt: he dies of it like of any other hit.
    if (kills) {
      damageDriver(world, 'head', { part: hit.part, dir, dmg: bb.headDamage, weapon: 'beanbag' });
    } else if (down) {
      dropGun(world);
      d.phoneOut = false;
      startRagdoll(world, 'beanbag', shotPush(world, hit.zone, hit.part, dir, false, 'beanbag'));
      setState(world, 'tased');
      driverSay(world, world.rng.pick(KNOCKED), true);
    } else if (STANDING.includes(st)) driverSay(world, world.rng.pick(STAGGER), true);
    // In through a window that is out: the seat holds him up, and he has something to say.
    else if (st === 'in_car' && !d.slump) driverSay(world, STAGGER[world.tick % STAGGER.length]!, true);
  });
}

/**
 * Reload with a long gun up: shells go in one at a time from the spares while R was pressed, until
 * the gun is full or the spares run out. Firing stops the loading.
 */
export function updateLongGunLoad(world: World, reload: boolean): void {
  const o = world.officer;
  const lg = o.longGun;
  if (!lg) return;
  if (lg.id === 'rifle') {
    // A magazine change: the rounds come from the spares once the new one is seated.
    const rf = rifleStats(world);
    if (lg.loadAt && world.t >= lg.loadAt) {
      const n = Math.min(rf.magSize - lg.mag, lg.spare);
      lg.mag += n;
      lg.spare -= n;
      lg.loadAt = 0;
    }
    if (reload && o.weapon === 4 && !lg.loadAt && lg.mag < rf.magSize && lg.spare > 0)
      lg.loadAt = world.t + rf.reloadReadyAt;
    return;
  }
  // Both shotguns load the same way, one shell at a time.
  const bb = lg.id === 'shotgun' ? shotgunStats(world) : beanbagStats(world);
  if (lg.loadAt && world.t >= lg.loadAt) {
    lg.mag += 1;
    lg.spare -= 1;
    lg.loadAt = lg.mag < bb.shells && lg.spare > 0 ? world.t + bb.shellTime : 0;
  }
  if (reload && o.weapon === 4 && !lg.loadAt && lg.mag < bb.shells && lg.spare > 0)
    lg.loadAt = world.t + bb.shellTime;
}
