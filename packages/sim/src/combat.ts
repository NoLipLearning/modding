import { clamp, normalize, type Hit, type Vec3, type Zone } from '@ci/shared';
import { apply } from './skeleton';
import { driverSkeleton, raycast, type RayHit } from './raycast';
import { driverSay, dropGun, setState } from './driver/actions';
import { endMission } from './mission';
import { shotPush, startRagdoll } from './ragdoll/control';
import type { World } from './types';

const DAMAGE: Record<Zone, number> = { head: 160, torso: 42, arm: 20, leg: 26 };

export const officerEye = (w: World): Vec3 => ({
  x: w.officer.pos.x,
  y: w.officer.crouch ? 0.95 : 1.38,
  z: w.officer.pos.z,
});
export const officerForward = (w: World): Vec3 => {
  const cp = Math.cos(w.officer.pitch);
  return { x: -Math.sin(w.officer.yaw) * cp, y: Math.sin(w.officer.pitch), z: -Math.cos(w.officer.yaw) * cp };
};

const STATE_REASON: Record<string, string> = {
  reaching: 'driver reaching into the car, no weapon visible',
  holding: 'driver holding a cell phone',
  hands_up: 'driver with hands raised',
  kneeling: 'driver on his knees',
  prone: 'driver lying on the ground',
  cuffed: 'driver in handcuffs',
  tased: 'driver on the ground',
  flee: 'driver running away, unarmed',
  standing: 'driver standing, unarmed',
  in_car: 'driver seated in the car',
  exiting: 'driver getting out of the car',
  down: 'driver already down',
};

/** Deadly force is justified only when a gun is visible in the driver's hand. */
export function threatNow(world: World): { threat: boolean; reason: string } {
  if (world.driver.gunOut) return { threat: true, reason: 'driver holding a handgun' };
  return { threat: false, reason: STATE_REASON[world.driver.state] ?? 'no threat' };
}

function toHit(h: RayHit | null): Hit {
  if (!h) return null;
  if (h.kind === 'driver')
    return { kind: 'driver', zone: h.zone, part: h.part, local: h.local, p: h.p, n: h.n };
  return { kind: 'world', p: h.p, n: h.n };
}

function chestPos(world: World): Vec3 {
  return { ...driverSkeleton(world).spine.p };
}

function noteForce(world: World, kind: string): void {
  if (!world.mission.firstForce)
    world.mission.firstForce = { t: world.t, kind, afterCmd: world.mission.cmdTotal > 0 };
}

/**
 * Applies a hit's damage and its reaction: flinch, knock-down, or death. Knock-downs and deaths
 * turn the driver into a ragdoll thrown along the shot (`hit`); hits on an already ragdolled
 * body jolt it.
 */
export function damageDriver(world: World, zone: Zone, hit?: { part: number; dir: Vec3 }): void {
  const d = world.driver;
  d.hp -= DAMAGE[zone];
  d.wounded = true;
  d.flinch = 0.3;
  const push = (fall: boolean) => (hit ? shotPush(world, zone, hit.part, hit.dir, fall) : undefined);
  const jolt = () => d.ragdoll && startRagdoll(world, 'shot', push(false));
  if (d.hp <= 0) {
    if (d.deadLogged) {
      jolt();
      return;
    }
    d.deadLogged = true;
    dropGun(world);
    d.phoneOut = false;
    const ragdoll = startRagdoll(world, 'shot', push(false));
    setState(world, 'down');
    world.events.push({ t: world.t, type: 'down', pos: chestPos(world), dead: true, ragdoll });
    return;
  }
  driverSay(world, zone === 'leg' ? 'Aah! My leg!' : 'Aah!', true);
  if (zone === 'arm' && d.gunOut && world.rng.next() < 0.6) dropGun(world);
  if (zone === 'leg') d.legHits += 1;
  if (d.state === 'armed' && d.gunOut) return;
  if (d.state === 'flee' && zone !== 'leg' && d.hp > 45) return;
  if (d.state === 'down') {
    jolt();
    return;
  }
  if (d.hp < 50) {
    d.phoneOut = false;
    const ragdoll = startRagdoll(world, 'shot', push(false));
    setState(world, 'down');
    world.events.push({ t: world.t, type: 'down', pos: chestPos(world), dead: false, ragdoll });
  } else if (d.state !== 'cuffed' && d.state !== 'prone') {
    d.phoneOut = false;
    const ragdoll = startRagdoll(world, 'fall', push(true));
    setState(world, 'prone');
    world.events.push({ t: world.t, type: 'fall', pos: chestPos(world), ragdoll });
  } else {
    jolt();
  }
}

export function officerHit(world: World): void {
  const o = world.officer;
  o.hp -= world.rng.range(24, 36);
  world.events.push({ t: world.t, type: 'officerHit', hp: o.hp });
  if (o.hp <= 0 && o.alive) {
    o.alive = false;
    world.events.push({ t: world.t, type: 'officerDown' });
    endMission(world, 5);
  }
}

export function officerFire(world: World): void {
  const o = world.officer;
  if (!o.alive || world.t < o.nextShot || world.t < o.reloadUntil) return;
  const eye = officerEye(world);
  const fwd = officerForward(world);
  if (o.weapon === 1) {
    if (o.ammo <= 0) {
      o.nextShot = world.t + 0.25;
      world.events.push({ t: world.t, type: 'dryFire' });
      return;
    }
    o.ammo -= 1;
    o.nextShot = world.t + 0.16;
    o.recoil = 1;
    const moving = Math.hypot(o.vel.x, o.vel.z) / 2.4;
    const spread = (o.aimBlend > 0.8 ? 0.004 : 0.05) + moving * 0.012;
    const r = () => world.rng.range(-1, 1) * spread;
    const dir = normalize({ x: fwd.x + r(), y: fwd.y + r(), z: fwd.z + r() });
    const th = threatNow(world);
    noteForce(world, 'shot');
    const hit = raycast(world, eye, dir, 250);
    world.events.push({
      t: world.t,
      type: 'shot',
      by: 'officer',
      weapon: 'pistol',
      from: eye,
      dir,
      justified: th.threat,
      reason: th.reason,
      state: world.driver.state,
      hit: toHit(hit),
    });
    if (hit?.kind === 'driver') damageDriver(world, hit.zone, { part: hit.part, dir });
  } else if (o.weapon === 2) {
    if (o.taser <= 0) {
      o.nextShot = world.t + 0.25;
      world.events.push({ t: world.t, type: 'dryFire' });
      return;
    }
    o.taser = 0;
    o.nextShot = world.t + 0.5;
    noteForce(world, 'taser');
    const hit = raycast(world, eye, fwd, 9);
    const st = world.driver.state;
    const hitDriver = hit?.kind === 'driver' && st !== 'in_car' && st !== 'cuffed' && st !== 'down';
    const b = hit ? hit.p : { x: eye.x + fwd.x * 9, y: eye.y + fwd.y * 9, z: eye.z + fwd.z * 9 };
    world.events.push({ t: world.t, type: 'taser', hit: hitDriver, a: eye, b });
    if (hitDriver) {
      dropGun(world);
      world.driver.phoneOut = false;
      startRagdoll(world, 'tase');
      setState(world, 'tased');
      world.events.push({ t: world.t, type: 'tased' });
      driverSay(world, 'Aaagh!', true);
    }
  }
}

export function updateReload(world: World, reload: boolean): void {
  const o = world.officer;
  if (o.reloadDoneAt > 0 && world.t >= o.reloadDoneAt) {
    o.ammo = 15;
    o.reloadDoneAt = 0;
  }
  if (o.taserDoneAt > 0 && world.t >= o.taserDoneAt) {
    o.taser = 1;
    o.taserDoneAt = 0;
  }
  if (!reload || world.t < o.reloadUntil) return;
  if (o.weapon === 1 && o.ammo < 15 && o.mags > 0) {
    o.reloadUntil = world.t + 1.6;
    o.reloadDoneAt = world.t + 1.3;
    o.mags -= 1;
    world.events.push({ t: world.t, type: 'reload', weapon: 'pistol' });
  } else if (o.weapon === 2 && o.taser === 0) {
    o.reloadUntil = world.t + 2;
    o.taserDoneAt = world.t + 1.8;
    world.events.push({ t: world.t, type: 'reload', weapon: 'taser' });
  }
}

export function driverFire(world: World): void {
  const s = driverSkeleton(world);
  const m = apply(s.handR.R, { x: 0, y: -0.2, z: 0.03 });
  const muzzle = { x: s.handR.p.x + m.x, y: s.handR.p.y + m.y, z: s.handR.p.z + m.z };
  const o = world.officer;
  const target = { x: o.pos.x, y: (o.crouch ? 0.95 : 1.38) - 0.1, z: o.pos.z };
  const to = { x: target.x - muzzle.x, y: target.y - muzzle.y, z: target.z - muzzle.z };
  const dist = Math.hypot(to.x, to.y, to.z);
  const dir = normalize(to);
  const moving = Math.hypot(o.vel.x, o.vel.z) > 1;
  const p = clamp(0.62 - dist * 0.022 - (moving ? 0.16 : 0) - (o.crouch ? 0.12 : 0), 0.12, 0.8);
  const block = raycast(world, muzzle, dir, dist, { driver: false });
  let hit: Hit;
  if (block && block.dist < dist - 0.4) hit = toHit(block);
  else if (world.rng.next() < p) hit = { kind: 'officer' };
  else {
    const md = normalize({
      x: dir.x + world.rng.range(-0.08, 0.08),
      y: dir.y + world.rng.range(-0.06, 0.03),
      z: dir.z + world.rng.range(-0.08, 0.08),
    });
    hit = toHit(raycast(world, muzzle, md, 80, { driver: false }));
  }
  world.events.push({
    t: world.t,
    type: 'shot',
    by: 'driver',
    weapon: 'pistol',
    from: muzzle,
    dir,
    justified: true,
    reason: '',
    state: world.driver.state,
    hit,
  });
  if (hit?.kind === 'officer') officerHit(world);
}

export { noteForce };
