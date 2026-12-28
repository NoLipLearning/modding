import { shootHandler } from './k9';
import { getsUp, noteRound } from './bleed';
import { rocked, sprayPerson } from './handsOn';
import { onFoot } from './carHit';
import { FALLS, HANDLER, WINDED_S, dropPerson, hitAgain, type Blow, type Weapon } from './bodies';
import { startBolt } from './k9Bolt';
import { K9_TAG, hurtDog } from './k9Hurt';
import { hurtDrone, swarmUp } from './swarm';
import { droneIndex } from './swarmShape';
import { critterIndex, crittersInFront, hurtCritter, scareCritters, type HurtBy } from './critters';
import { rememberShot } from './recorder';
import { fakeDown, wildDamage } from './driver/wildcards';
import { hitZone, shaky, SHAKY_AIM, woundOfficer } from './officerWounds';
import { noteWound } from './bleed';
import { fireLongGun } from './beanbag';
import { STAGGER_S } from './driver/woundPose';
import { BIG_GUNS, clamp, normalize, type BigGun, type Hit, type Vec3, type Zone } from '@ci/shared';
import { apply, CHEST_Y, HEAD_Y, hitVolumes } from './skeleton';
import { eyeOf } from './player';
import { pointAt } from './points';
import { breakPanes, type PaneHit } from './carGlass';
import { driverSkeleton, lineOfSight, raycast, suspectSkeleton, walkerIndex, type RayHit } from './raycast';
import { driverSay, dropGun, setState } from './driver/actions';
import { holdsGun } from './driver/shootout';
import { asSuspect, suspectAt, targetSuspect } from './suspects';
import { officerFalls } from './officerDown';
import { shotPush, startRagdoll, type WeaponKind } from './ragdoll/control';
import { pushBody } from './ragdoll/forces';
import type { Officer, World } from './types';
import { damageCivilian } from './civilians/ai';
import { aggression } from './driver/mood';
import { shootMedic } from './ems';
import { shootFireman } from './fireCrew';
import { reeling } from './fists';
import { SHOT_YELPS, SPRAY_LINES, painOf, yelp } from './driver/yelps';
import { legDrop, onHisFeet, SWEPT } from './driver/legShot';
import { armedQuits, shotStaggers, sprayBlinds, takeHurt, type Hurt } from './driver/fight';

export const officerEye = (w: World): Vec3 => eyeOf(w.officer);
export const officerForward = (w: World): Vec3 => {
  const cp = Math.cos(w.officer.pitch);
  return { x: -Math.sin(w.officer.yaw) * cp, y: Math.sin(w.officer.pitch), z: -Math.cos(w.officer.yaw) * cp };
};

const STATE_REASON: Record<string, string> = {
  reaching: 'driver reaching into the car, no weapon visible',
  holding: 'driver holding a cell phone',
  hands_up: 'driver with hands raised',
  kneeling: 'driver kneeling',
  prone: 'driver lying on the ground',
  cuffed: 'driver in handcuffs',
  tased: 'driver on the ground',
  struggling: 'driver struggling on the ground, unarmed',
  rising: 'driver getting back up, unarmed',
  flee: 'driver running away, unarmed',
  standing: 'driver standing, unarmed',
  in_car: 'driver seated in the car',
  exiting: 'driver getting out of the car',
  down: 'driver already down',
};

const BIG_WORDS: Record<BigGun, string> = {
  shotgun: 'a shotgun',
  rifle: 'a rifle',
  lmg: 'a belt-fed machine gun',
};
/**
 * What a suspect's long gun does (Eric, Dec 24: "they have big guns"). Rounds come in a burst after one
 * wind-up; `damage` is each round, near and far (a shotgun's shell spreads out and stings from across a
 * room). A burst that lands hurts about as much as the pistol's two rounds; the shell up close is the one to fear.
 */
export const BIG_GUN: Record<
  BigGun,
  {
    rounds: number;
    gap: number;
    hit: number;
    near: [number, number];
    far: [number, number];
    range: [number, number];
  }
> = {
  shotgun: { rounds: 1, gap: 0, hit: 0.7, near: [44, 58], far: [9, 16], range: [4, 14] },
  rifle: { rounds: 3, gap: 0.1, hit: 0.44, near: [13, 19], far: [13, 19], range: [0, 1] },
  lmg: { rounds: 6, gap: 0.08, hit: 0.27, near: [11, 16], far: [11, 16], range: [0, 1] },
};
function bigDamage(world: World, big: BigGun, dist: number): number {
  const { near, far, range } = BIG_GUN[big];
  const k = clamp((dist - range[0]) / (range[1] - range[0]), 0, 1);
  return world.rng.range(near[0] + (far[0] - near[0]) * k, near[1] + (far[1] - near[1]) * k);
}

/** Within this range a knife is a deadly threat (the "21-foot rule"). */
export const KNIFE_THREAT_RANGE = 6.5;
/** Knife attacks: reach (m), time between swings (s), hit chance, damage. */
export const KNIFE = { reach: 1.25, interval: [0.9, 1.4], hit: 0.7, damage: [30, 45] } as const;

/** Deadly force is justified only by a gun in hand, or a knife close enough to reach the officer. */
export function threatNow(world: World): { threat: boolean; reason: string } {
  const d = world.driver;
  if (d.gunOut || holdsGun(d)) {
    const big = d.big ?? (d.gunOut ? undefined : BIG_GUNS.find((g) => g === d.stage?.hold));
    return { threat: true, reason: `driver holding ${big ? BIG_WORDS[big] : 'a handgun'}` };
  }
  if (d.knifeOut) {
    const near =
      Math.hypot(d.pos.x - world.officer.pos.x, d.pos.z - world.officer.pos.z) < KNIFE_THREAT_RANGE;
    return near
      ? { threat: true, reason: 'suspect closing in with a knife' }
      : { threat: false, reason: 'suspect holding a knife, out of reach' };
  }
  // Lunging for the gun he dropped is as good as holding it once he is nearly on it.
  if (d.grab && world.groundGun.visible && world.groundGun.item !== 'knife') {
    const g = world.groundGun.pos;
    if (Math.hypot(d.pos.x - g.x, d.pos.z - g.z) < 2.5)
      return { threat: true, reason: 'suspect grabbing for the dropped gun' };
  }
  return { threat: false, reason: STATE_REASON[world.driver.state] ?? 'no threat' };
}

function toHit(h: RayHit | null): Hit {
  if (!h) return null;
  if (h.kind === 'driver')
    return { kind: 'driver', zone: h.zone, part: h.part, local: h.local, p: h.p, n: h.n };
  if (h.kind === 'civilian')
    return { kind: 'civilian', id: h.id, zone: h.zone, part: h.part, local: h.local, p: h.p, n: h.n };
  return { kind: 'world', p: h.p, n: h.n, tag: h.tag };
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
export function damageDriver(
  world: World,
  zone: Zone,
  hit?: { part: number; dir: Vec3; dmg?: number; weapon?: WeaponKind },
): void {
  const d = world.driver;
  // A pistol round unless the caller says otherwise (a shotgun pellet, scaled by distance).
  const dmg = wildDamage(world, zone, hit?.dmg ?? world.equipment.pistol.damage[zone]);
  d.hp -= dmg;
  d.wounded = true;
  // Shot in the back seat of the patrol car: hurt enough to fall, they fall out of its open door.
  const door = d.loaded && d.hp < 50 && pointAt(world, 'unitDoor');
  if (door) {
    delete d.loaded;
    d.pos = { ...door };
  }
  noteWound(d, zone, hit?.part, dmg);
  d.flinch = 0.3;
  const push = (fall: boolean) =>
    hit ? shotPush(world, zone, hit.part, hit.dir, fall, hit.weapon ?? 'pistol') : undefined;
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
    world.events.push({
      t: world.t,
      type: 'down',
      pos: chestPos(world),
      dead: true,
      ragdoll,
      bleed: d.bleed,
    });
    return;
  }
  driverSay(world, yelp(world, painOf(world, 'shot', SHOT_YELPS[zone]), d.legHits), true);
  if (zone === 'head') d.staggerUntil = world.t + STAGGER_S;
  // A hit arm drops what it holds six times in ten; a second hit on the arms always does.
  if (zone === 'arm' && (d.gunOut || d.knifeOut)) {
    const lucky = world.rng.next() >= 0.6;
    const twice =
      (d.wounds[3] ?? 0) + (d.wounds[4] ?? 0) + (d.wounds[5] ?? 0) + (d.wounds[6] ?? 0) >=
      world.equipment.pistol.damage.arm * 2;
    if (!lucky || twice) dropGun(world);
  }
  if (zone === 'leg') d.legHits += 1;
  if (zone === 'leg' && hit && world.opts.legShots && !d.ragdoll && onHisFeet(d.state)) {
    takeHurt(d);
    dropGun(world);
    d.phoneOut = false;
    legDrop(world, hit.part, hit.dir);
    const ragdoll = startRagdoll(world, 'fall', push(true));
    if (d.ragdoll) pushBody(d.ragdoll, { x: -hit.dir.x, y: 0, z: -hit.dir.z }, SWEPT);
    setState(world, 'prone');
    world.events.push({ t: world.t, type: 'fall', pos: chestPos(world), ragdoll });
    return;
  }
  if (d.state !== 'down' && fakeDown(world, chestPos(world))) {
    if (d.gunOut || d.knifeOut) dropGun(world);
    return;
  }
  if (d.state === 'armed' && (d.gunOut || d.knifeOut)) {
    // Dec 19: a gunman who is hurt badly enough may drop it and quit (never on a shootout call).
    armedQuits(world, zone, hit);
    return;
  }
  if (d.state === 'flee' && zone !== 'leg' && d.hp > 45) return;
  if (d.state === 'down') {
    jolt();
    return;
  }
  // Dec 19: on his feet and not killed, he staggers and fights, runs or clutches before he goes down or quits.
  if (shotStaggers(world, zone, hit)) return;
  takeHurt(d);
  if (d.hp < 50) {
    d.phoneOut = false;
    const ragdoll = startRagdoll(world, 'shot', push(false));
    setState(world, 'down');
    world.events.push({
      t: world.t,
      type: 'down',
      pos: chestPos(world),
      dead: false,
      ragdoll,
      bleed: d.bleed,
    });
  } else if (d.state !== 'cuffed' && d.state !== 'prone') {
    d.phoneOut = false;
    const ragdoll = startRagdoll(world, 'fall', push(true));
    setState(world, 'prone');
    world.events.push({ t: world.t, type: 'fall', pos: chestPos(world), ragdoll });
  } else {
    jolt();
  }
}

/** The stagger after a shot is over (or he was shot again): the same fall the shot would have caused at once. */
export function collapseDriver(world: World, h: Pick<Hurt, 'zone' | 'part' | 'dir' | 'weapon'>): void {
  const d = world.driver;
  const push = (fall: boolean) => shotPush(world, h.zone, h.part, h.dir, fall, h.weapon ?? 'pistol');
  d.phoneOut = false;
  if (d.hp < 50) {
    const ragdoll = startRagdoll(world, 'shot', push(false));
    setState(world, 'down');
    world.events.push({
      t: world.t,
      type: 'down',
      pos: chestPos(world),
      dead: false,
      ragdoll,
      bleed: d.bleed,
    });
  } else if (d.state !== 'cuffed' && d.state !== 'prone') {
    const ragdoll = startRagdoll(world, 'fall', push(true));
    setState(world, 'prone');
    world.events.push({ t: world.t, type: 'fall', pos: chestPos(world), ragdoll });
  }
}

/**
 * Anybody who is not a suspect or an officer is hit by something. A round leaves them bleeding; spray blinds
 * them, unless they are a rioter, or already on the ground.
 */
export function hitCivilian(
  world: World,
  id: string,
  zone: Zone,
  dmg: number,
  by: 'officer' | 'driver',
  weapon: Weapon = 'pistol',
  blow?: Blow,
): void {
  if (
    weapon === 'spray' &&
    sprayPerson(world, id, by, by === 'officer' ? world.officer.pos : world.driver.pos)
  )
    return;
  landOn(world, id, zone, dmg, by, weapon, blow);
  if (weapon === 'pistol') noteRound(world, id, zone, blow?.part);
}

function landOn(
  world: World,
  id: string,
  zone: Zone,
  dmg: number,
  by: 'officer' | 'driver',
  weapon: Weapon = 'pistol',
  blow?: Blow,
): void {
  const wi = walkerIndex(id);
  if (wi >= 0) {
    // A passer-by: no story role, so they simply go down where they stand (and the review counts it).
    const w = world.walkers[wi];
    if (!w) return;
    const dead = blow?.dead ?? dmg >= 60;
    if (w.down) return hitAgain(world, id, zone, weapon, { blow, by, dead });
    dropPerson(world, id, FALLS[weapon], {
      zone,
      blow,
      dead,
      up: getsUp(world, id, zone, weapon, dead, blow),
    });
    w.down = true;
    world.events.push({ t: world.t, type: 'civilianHit', id, zone, dead, by, weapon });
    return;
  }
  if (id === HANDLER) return shootHandler(world, zone, dmg, by, weapon, blow);
  if (id.startsWith('fire:')) return shootFireman(world, Number(id.slice(5)), zone, dmg, by, weapon, blow);
  if (id.startsWith('medic:')) return shootMedic(world, Number(id.slice(6)), zone, dmg, by, weapon, blow);
  const c = world.civilians.find((x) => x.id === id);
  if (!c) return;
  if (c.state !== 'down') return damageCivilian(world, c, zone, dmg, by, weapon, blow);
  c.hp -= dmg;
  hitAgain(world, id, zone, weapon, { blow, by, dead: c.hp <= 0 });
}

export function officerHit(world: World, by: 'gun' | 'knife' = 'gun', dmg?: number): void {
  const o = world.officer;
  // An officer whose player has dropped out cannot be hurt until they are back.
  if (o.away) return;
  const oi = world.officers.indexOf(o);
  const tag = oi > 0 ? { oi } : {};
  const [d0, d1] = by === 'knife' ? KNIFE.damage : world.equipment.suspectPistol.damage;
  o.hp -= dmg ?? world.rng.range(d0, d1);
  // Where it landed: a limp, a shaky aim or a bad bleed (plan O2).
  const zone = hitZone(world, oi, by);
  woundOfficer(o, zone);
  // Where it came from, so the screen can show which side (plan W13).
  const at = { x: Math.round(world.driver.pos.x * 100) / 100, z: Math.round(world.driver.pos.z * 100) / 100 };
  world.events.push({
    t: world.t,
    type: 'officerHit',
    hp: o.hp,
    ...(by === 'knife' ? { by } : {}),
    at,
    zone,
    ...tag,
  });
  // Down, not dead: a partner (or Unit 14, once) can get them back up (see `officerDown.ts`).
  if (o.hp <= 0 && o.alive) officerFalls(world, o, world.driver.pos);
}

/**
 * Friendly fire (plan O9, it stays on): officer `oi` takes a round from partner `by`. Same damage
 * and wounds as a suspect's round; the event names who fired it, for the review and the awards.
 */
export function partnerHit(world: World, oi: number, by: number): void {
  const o = world.officers[oi];
  if (!o || o.away || !o.alive) return;
  const [d0, d1] = world.equipment.suspectPistol.damage;
  o.hp -= world.rng.range(d0, d1);
  const zone = hitZone(world, oi, 'gun');
  woundOfficer(o, zone);
  const from = world.officers[by]!.pos;
  world.events.push({
    t: world.t,
    type: 'officerHit',
    hp: o.hp,
    at: { x: Math.round(from.x * 100) / 100, z: Math.round(from.z * 100) / 100 },
    zone,
    ff: by,
    ...(oi > 0 ? { oi } : {}),
  });
  if (o.hp <= 0 && o.alive) officerFalls(world, o, from);
  else rocked(world, oi, from);
}

/** Seconds a tased officer lies rigid on the ground, the same cycle a suspect gets. */
export const OFFICER_TASED_S = 5.5;

/**
 * Eric (Dec 12): a partner (player or Unit 14) caught by the probes goes down like anyone else: rigid
 * on the ground for one cycle, no harm done, then back up on their own (or a partner can help them up).
 */
export function tasePartner(world: World, oi: number, by: number): void {
  const o = world.officers[oi];
  if (!o || o.away || !o.alive || o.down) return;
  const from = world.officers[by]?.pos ?? o.pos;
  world.events.push({
    t: world.t,
    type: 'officerHit',
    hp: o.hp,
    by: 'taser',
    at: { x: Math.round(from.x * 100) / 100, z: Math.round(from.z * 100) / 100 },
    ff: by,
    ...(oi > 0 ? { oi } : {}),
  });
  o.alive = false;
  // In a car they go limp in the seat: dropped as a body they came out through the roof.
  if (!o.seated) dropPerson(world, `officer:${oi}`, 'tase');
  o.down = { at: world.t, until: world.t + OFFICER_TASED_S, prog: 0, heldAt: -1, tased: true };
  world.events.push({ t: world.t, type: 'officerFell', ...(oi > 0 ? { oi } : {}) });
}

/** A beanbag in the back of a partner: flat on their face, winded, and up again in a moment. */
export function beanbagPartner(world: World, oi: number, by: number, dir: Vec3): void {
  const o = world.officers[oi];
  if (!o || o.away || !o.alive || o.down) return;
  const from = world.officers[by]?.pos ?? o.pos;
  world.events.push({
    t: world.t,
    type: 'officerHit',
    hp: o.hp,
    by: 'beanbag',
    at: { x: Math.round(from.x * 100) / 100, z: Math.round(from.z * 100) / 100 },
    ff: by,
    ...(oi > 0 ? { oi } : {}),
  });
  if (!o.seated)
    dropPerson(world, `officer:${oi}`, 'beanbag', {
      zone: 'torso',
      blow: { part: 1, dir, weapon: 'beanbag' },
    });
  officerFalls(world, o, undefined, WINDED_S);
}

/** What the review says of a round spent on a raccoon: nothing. */
export const VERMIN = { threat: true, reason: 'raccoons' };

/** Rounds fired at raccoons, or that went wide of them once they are all over the place: nobody grades those. */
export function atCritters(world: World, hits: readonly (RayHit | null)[]): boolean {
  // Nor a round the K9 stopped: everybody there has already said what they think of it.
  if (
    hits.some((h) => h?.kind === 'world' && h.tag === K9_TAG) &&
    hits.every((h) => !h || h.kind === 'world')
  )
    return true;
  if (swarmUp(world) && !hits.some((h) => h && h.kind !== 'world')) return true;
  if (!world.critters || hits.some((h) => h && h.kind !== 'world')) return false;
  if (hits.some((h) => h?.kind === 'world' && critterIndex(h.tag) >= 0)) return true;
  if (world.critters.flood && !world.critters.cleared) return true;
  // Before or after that, a miss with a raccoon in the sights was meant for the raccoon.
  return crittersInFront(world, world.officer, 25, 0.12).length > 0;
}

/** A round (or the taser's probes) that found a raccoon, a drone or the K9. */
export function critterShot(world: World, hit: RayHit, by: HurtBy, dir: Vec3, dmg = 1): boolean {
  if (hit.kind !== 'world') return false;
  if (hit.tag === K9_TAG) {
    hurtDog(world, by, hit.part ?? 'body', dir, hit.p);
    return true;
  }
  const drone = droneIndex(hit.tag);
  if (drone >= 0) {
    hurtDrone(world, drone, dir, hit.p, dmg);
    return true;
  }
  const id = critterIndex(hit.tag);
  if (id < 0) return false;
  hurtCritter(world, id, by, dir, hit.p, dmg, undefined, hit.part, hit.dist);
  return true;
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
    const gun = world.equipment.pistol;
    o.ammo -= 1;
    o.nextShot = world.t + gun.fireInterval;
    o.recoil = 1;
    const moving = Math.hypot(o.vel.x, o.vel.z) / 2.4;
    const spread =
      ((o.aimBlend > 0.8 ? gun.spreadAim : gun.spreadHip) + moving * gun.spreadMove) *
      (shaky(o) || reeling(o) ? SHAKY_AIM : 1);
    const r = () => world.rng.range(-1, 1) * spread;
    const dir = normalize({ x: fwd.x + r(), y: fwd.y + r(), z: fwd.z + r() });
    const shooter = world.officers.indexOf(o);
    const glass: PaneHit[] = [];
    const hit = raycast(world, eye, dir, gun.range, { shooter, glass });
    breakPanes(world, glass);
    // The shot is judged on the suspect it hit, or the one it was aimed at.
    const si = hit?.kind === 'driver' ? (hit.si ?? 0) : targetSuspect(world);
    const pest = atCritters(world, [hit]);
    asSuspect(world, si, () => {
      const th = pest ? VERMIN : threatNow(world);
      rememberShot(world, si);
      if (!pest) noteForce(world, 'shot');
      world.events.push({
        t: world.t,
        type: 'shot',
        by: 'officer',
        weapon: 'pistol',
        ...(pest ? { critter: true } : {}),
        from: eye,
        dir,
        justified: th.threat,
        reason: th.reason,
        state: world.driver.state,
        hit: toHit(hit),
        ...(si ? { si } : {}),
      });
      if (hit?.kind === 'driver') damageDriver(world, hit.zone, { part: hit.part, dir });
    });
    if (hit?.kind === 'civilian')
      hitCivilian(world, hit.id, hit.zone, gun.damage[hit.zone], 'officer', 'pistol', {
        part: hit.part,
        dir,
      });
    if (hit?.kind === 'world' && hit.tag.startsWith('officer:'))
      partnerHit(world, Number(hit.tag.slice(8)), shooter);
    if (hit) critterShot(world, hit, 'gun', dir);
  } else if (o.weapon === 2) {
    if (o.taser <= 0) {
      // The probes are still in him: the trigger sends another cycle down the wires.
      if (linkedSuspect(world) >= 0) return recycleTaser(world, eye);
      o.nextShot = world.t + 0.25;
      world.events.push({ t: world.t, type: 'dryFire' });
      return;
    }
    const tz = world.equipment.taser;
    o.taser = 0;
    o.nextShot = world.t + tz.fireInterval;
    // Eric (Dec 12): the taser works on everybody, partners included.
    const hit = raycast(world, eye, fwd, tz.range, { shooter: world.officers.indexOf(o), glass: 'stop' });
    const pest = atCritters(world, [hit]);
    const zapped = !!hit && critterShot(world, hit, 'taser', fwd);
    if (!pest) noteForce(world, 'taser');
    const si = hit?.kind === 'driver' ? (hit.si ?? 0) : 0;
    const st = suspectAt(world, si)!.state;
    // Through an open or broken window it hurts (the seat holds them up); whole glass stops the darts.
    const inSeat = hit?.kind === 'driver' && !si && st === 'in_car';
    const hitDriver =
      hit?.kind === 'driver' && (inSeat || (st !== 'in_car' && st !== 'cuffed' && st !== 'down'));
    if (hit?.kind === 'civilian') hitCivilian(world, hit.id, 'torso', 0, 'officer', 'taser');
    const hitCop = hit?.kind === 'world' && hit.tag.startsWith('officer:');
    if (hitCop) tasePartner(world, Number(hit.tag.slice(8)), world.officers.indexOf(o));
    const r = tz.range;
    const b = hit ? hit.p : { x: eye.x + fwd.x * r, y: eye.y + fwd.y * r, z: eye.z + fwd.z * r };
    world.events.push({
      t: world.t,
      type: 'taser',
      hit: hitDriver || hitCop || zapped,
      ...(pest ? { critter: true } : {}),
      a: eye,
      b,
      ...(si ? { si } : {}),
    });
    o.taserLink = hitDriver && !inSeat ? si : -1;
    if (inSeat) taseInSeat(world);
    else if (hitDriver) asSuspect(world, si, () => tase(world));
  } else if (o.weapon === 3) spray(world, eye, fwd);
  else if (o.weapon === 4) fireLongGun(world, eye, fwd);
}

/** States in which a burst of spray settles him: on his feet, or running. */
const SPRAYABLE: readonly string[] = [
  'standing',
  'hands_up',
  'holding',
  'reaching',
  'armed',
  'flee',
  'exiting',
];
/** States in which he is already giving up: spraying him is over-aggressive. */
const GIVING_UP: readonly string[] = ['hands_up', 'kneeling', 'prone'];
/** Pepper spray: a short cone. The first suspect or bystander in it takes the burst. */
function spray(world: World, eye: Vec3, fwd: Vec3): void {
  const o = world.officer;
  const pz = world.equipment.pepper;
  if (o.pepper <= 0) {
    o.nextShot = world.t + 0.25;
    world.events.push({ t: world.t, type: 'dryFire' });
    return;
  }
  o.pepper -= 1;
  o.nextShot = world.t + pz.fireInterval;
  const stung = crittersInFront(world, o, pz.range, pz.cone * 1.6);
  scareCritters(world, stung, o.pos, 7);
  if (!stung.length && !atCritters(world, [])) noteForce(world, 'spray');
  const cosCone = Math.cos(pz.cone);
  /** Distance to a point if it is inside the cone and in view, else -1. */
  const inCone = (p: Vec3, inCar = false): number => {
    const to = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
    const d = Math.hypot(to.x, to.y, to.z);
    if (d > pz.range || d < 0.01) return -1;
    if ((to.x * fwd.x + to.y * fwd.y + to.z * fwd.z) / d < cosCone) return -1;
    if (!inCar) return lineOfSight(world, eye, p) ? d : -1;
    const hit = raycast(world, eye, to, d, { driver: false, civilians: false, glass: 'stop' });
    return hit ? -1 : d;
  };
  let best: { d: number; si: number; civ?: string } | null = null;
  const consider = (d: number, si: number, civ?: string) => {
    if (d >= 0 && (!best || d < best.d)) best = { d, si, ...(civ ? { civ } : {}) };
  };
  for (let si = 0; si <= world.extras.length; si++) {
    const s = suspectAt(world, si)!;
    if (s.escaped) continue;
    if (s.state === 'in_car') {
      // Behind whole glass he never feels it; through a window that is open or broken he does.
      const { a, b } = hitVolumes(suspectSkeleton(s)).find((v) => v.zone === 'head')!;
      consider(inCone({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, true), si);
      continue;
    }
    // Spray goes for the face, so a level aim at arm's length still lands on the short new bodies.
    consider(inCone({ x: s.pos.x, y: HEAD_Y, z: s.pos.z }), si);
  }
  for (const p of onFoot(world))
    if (p.kind !== 'suspect' && !(p.kind === 'officer' && world.officers[p.i] === o))
      consider(inCone({ x: p.pos.x, y: p.pos.y + HEAD_Y, z: p.pos.z }), -1, p.id);
  const k = world.k9;
  if (k && !k.down && k.phase !== 'waiting' && k.phase !== 'gone')
    consider(inCone({ x: k.dog.pos.x, y: k.dog.pos.y + 0.35, z: k.dog.pos.z }), -1, K9_TAG);
  const hit = best as { d: number; si: number; civ?: string } | null;
  const b = hit
    ? { x: eye.x + fwd.x * hit.d, y: eye.y + fwd.y * hit.d, z: eye.z + fwd.z * hit.d }
    : { x: eye.x + fwd.x * pz.range, y: eye.y + fwd.y * pz.range, z: eye.z + fwd.z * pz.range };
  const si = hit && hit.si > 0 ? hit.si : 0;
  world.events.push({ t: world.t, type: 'spray', hit: !!hit, a: eye, b, ...(si ? { si } : {}) });
  if (!hit) return;
  // The dog wants nothing to do with it: off he goes.
  if (hit.civ === K9_TAG) return startBolt(world, o.pos);
  if (hit.civ?.startsWith('officer:')) return void sprayPerson(world, hit.civ, 'officer', o.pos);
  if (hit.civ) return hitCivilian(world, hit.civ, 'torso', 0, 'officer', 'spray');
  asSuspect(world, hit.si, () => {
    const d = world.driver;
    if (GIVING_UP.includes(d.state) || (d.state === 'standing' && d.compliance >= 60))
      aggression(world, 'pepper spray on a compliant suspect');
    if (d.state === 'in_car' && !d.slump) {
      // Shut in there with it: he has to come out for air (once whoever is talking has done).
      d.phoneOut = false;
      d.exitAt = Math.min(d.exitAt, world.t + 1);
      const lines = painOf(world, 'sprayed', SPRAY_LINES);
      driverSay(world, lines[Math.round(world.t * 30) % lines.length]!, true);
      return;
    }
    if (!SPRAYABLE.includes(d.state)) return;
    dropGun(world);
    d.phoneOut = false;
    // Dec 19: it blinds him (he flails, stumbles, fights through or quits) unless he was already giving up.
    if (sprayBlinds(world)) {
      driverSay(world, world.rng.pick(painOf(world, 'sprayed', SPRAY_LINES)), true);
      return;
    }
    d.stayKneel = true;
    d.compliance = 100;
    setState(world, 'kneeling');
    world.events.push({ t: world.t, type: 'kneel' });
    driverSay(world, world.rng.pick(painOf(world, 'sprayed', SPRAY_LINES)), true);
  });
}

/** Tased where they sit: they jolt and yell, and are still behind the wheel afterwards. */
function taseInSeat(world: World): void {
  world.driver.tasedCount += 1;
  world.driver.zapped = { at: world.t };
  world.driver.phoneOut = false;
  world.events.push({ t: world.t, type: 'tased' });
  driverSay(world, 'Aaagh!', true);
}

/** The current suspect takes a taser cycle: rigid, down, and dropping whatever he held. */
export function tase(world: World): void {
  dropGun(world);
  world.driver.phoneOut = false;
  world.driver.tasedCount += 1;
  startRagdoll(world, 'tase');
  setState(world, 'tased');
  world.events.push({ t: world.t, type: 'tased' });
  driverSay(world, 'Aaagh!', true);
}

/** States in which the probes stay in him (once he is up and moving, they have pulled out). */
const LINKED: readonly string[] = ['tased', 'struggling', 'rising'];

/**
 * The suspect an officer's spent cartridge still has its wires in, or -1. Read-only: the screen
 * draws the wires from this, so they are there exactly as long as the trigger can send another cycle.
 */
export function taserLinkOf(world: World, o: Officer): number {
  if (o.taserLink < 0) return -1;
  const s = suspectAt(world, o.taserLink);
  const reach = world.equipment.taser.range + 0.5;
  if (
    !s ||
    s.fight?.probesOut ||
    !LINKED.includes(s.state) ||
    Math.hypot(s.pos.x - o.pos.x, s.pos.z - o.pos.z) > reach
  )
    return -1;
  return o.taserLink;
}

/** The suspect the spent cartridge's wires still reach, or -1. */
export function linkedSuspect(world: World): number {
  const o = world.officer;
  o.taserLink = taserLinkOf(world, o);
  return o.taserLink;
}

/** Another cycle through the probes already in him (no new cartridge needed). */
function recycleTaser(world: World, eye: Vec3): void {
  const o = world.officer;
  const si = o.taserLink;
  o.nextShot = world.t + world.equipment.taser.fireInterval;
  noteForce(world, 'taser');
  asSuspect(world, si, () => {
    const p = world.driver.pos;
    const b = { x: p.x, y: world.driver.ragdoll ? 0.3 : CHEST_Y, z: p.z };
    world.events.push({ t: world.t, type: 'taser', hit: true, a: eye, b, ...(si ? { si } : {}) });
    tase(world);
  });
}

export function updateReload(world: World, reload: boolean): void {
  const o = world.officer;
  const { pistol, taser } = world.equipment;
  if (o.reloadDoneAt > 0 && world.t >= o.reloadDoneAt) {
    o.ammo = pistol.magSize;
    o.reloadDoneAt = 0;
  }
  if (o.taserDoneAt > 0 && world.t >= o.taserDoneAt) {
    o.taser = 1;
    o.taserDoneAt = 0;
    // A fresh cartridge: the old wires are let go.
    o.taserLink = -1;
  }
  if (!reload || world.t < o.reloadUntil) return;
  if (o.weapon === 1 && o.ammo < pistol.magSize && o.mags > 0) {
    o.reloadUntil = world.t + pistol.reloadTime;
    o.reloadDoneAt = world.t + pistol.reloadReadyAt;
    o.mags -= 1;
    world.events.push({ t: world.t, type: 'reload', weapon: 'pistol' });
  } else if (o.weapon === 2 && o.taser === 0 && o.taserSpares > 0 && o.taserDoneAt === 0) {
    o.taserSpares -= 1;
    o.reloadUntil = world.t + taser.reloadTime;
    o.taserDoneAt = world.t + taser.reloadReadyAt;
    world.events.push({ t: world.t, type: 'reload', weapon: 'taser' });
  }
}

/**
 * Every armed suspect shows it for at least this long before the first shot or swing (plan W13):
 * the reach, the weapon coming out. A player always gets a beat to react to what is on screen.
 */
export const TELL_S = 0.6;
/** Further off the middle of the officer's view than this (about 65 degrees) counts as off screen. */
const OFF_SCREEN_COS = 0.42;

/** False while the suspect whose turn it is has not yet shown their hand for `TELL_S`. */
function toldEnough(world: World): boolean {
  const d = world.driver;
  if (d.toldAt === undefined) {
    const tell = world.events.find(
      (e) => (e.type === 'reach' || e.type === 'reveal') && (e.si ?? 0) === world.si,
    );
    // No tell on record (a scripted draw): the clock starts now, with the weapon in view.
    d.toldAt = tell ? tell.t : world.t;
  }
  return world.t >= d.toldAt + TELL_S - 1e-9;
}

export function driverFire(world: World): void {
  if (!toldEnough(world)) return;
  const s = driverSkeleton(world);
  const m = apply(s.handR.R, { x: 0, y: -0.2, z: 0.03 });
  const muzzle = { x: s.handR.p.x + m.x, y: s.handR.p.y + m.y, z: s.handR.p.z + m.z };
  const o = world.officer;
  const e = eyeOf(o);
  const target = { x: e.x, y: e.y - 0.1, z: e.z };
  const to = { x: target.x - muzzle.x, y: target.y - muzzle.y, z: target.z - muzzle.z };
  const dist = Math.hypot(to.x, to.y, to.z);
  const dir = normalize(to);
  const moving = Math.hypot(o.vel.x, o.vel.z) > 1;
  const sp = world.equipment.suspectPistol;
  const big = world.driver.big;
  const p = clamp(
    (big ? BIG_GUN[big].hit : sp.baseHit) -
      dist * sp.hitFalloff -
      (moving ? sp.movingPenalty : 0) -
      (o.crouch ? sp.crouchPenalty : 0),
    sp.hitRange[0],
    sp.hitRange[1],
  );
  /** The windows each round he lets off goes through: those come down once it is known which way it went. */
  const round = (d: Vec3, range: number) => {
    const glass: PaneHit[] = [];
    return { glass, hit: raycast(world, muzzle, d, range, { driver: false, critters: true, glass }) };
  };
  const straight = round(dir, dist);
  let glass = straight.glass;
  const block = straight.hit;
  let hit: Hit;
  let stray: RayHit | null = null;
  // Fair play (plan W13): a suspect's first shot never hits an officer who does not have them on
  // screen. It cracks past instead, and from then on the officer knows.
  const first = world.driver.firedAt === undefined;
  world.driver.firedAt ??= world.t;
  const offScreen = first && -Math.sin(o.yaw) * -dir.x + -Math.cos(o.yaw) * -dir.z < OFF_SCREEN_COS;
  if (block && block.dist < dist - 0.4) hit = toHit((stray = block));
  else if (world.rng.next() < p && !offScreen) hit = { kind: 'officer' };
  else if (offScreen) {
    const md = normalize({ x: dir.x + 0.07, y: dir.y + 0.02, z: dir.z - 0.07 });
    const wide = round(md, 80);
    const far = wide.hit;
    glass = wide.glass;
    stray = far;
    // A warning shot must not drop a bystander either.
    hit = far?.kind === 'civilian' ? null : toHit(far);
  } else {
    const md = normalize({
      x: dir.x + world.rng.range(-0.08, 0.08),
      y: dir.y + world.rng.range(-0.06, 0.03),
      z: dir.z + world.rng.range(-0.08, 0.08),
    });
    ({ hit: stray, glass } = round(md, 80));
    hit = toHit(stray);
  }
  breakPanes(world, glass);
  if (big) {
    const { rounds, gap } = BIG_GUN[big];
    const left = (world.driver.burst?.left ?? rounds) - 1;
    if (left > 0) world.driver.burst = { left, at: world.t + gap };
    else delete world.driver.burst;
  }
  // The rest of a shell goes into whatever is behind you.
  const pellets =
    big === 'shotgun'
      ? Array.from({ length: 5 }, () => {
          const md = normalize({
            x: dir.x + world.rng.range(-0.09, 0.09),
            y: dir.y + world.rng.range(-0.06, 0.06),
            z: dir.z + world.rng.range(-0.09, 0.09),
          });
          const { hit: far, glass: also } = round(md, 60);
          breakPanes(world, also);
          return { dir: md, hit: far?.kind === 'world' ? toHit(far) : null };
        }).filter((x) => x.hit)
      : [];
  world.events.push({
    t: world.t,
    type: 'shot',
    by: 'driver',
    weapon: 'pistol',
    ...(big ? { gun: big === 'shotgun' ? big : 'rifle' } : {}),
    ...(pellets.length ? { pellets } : {}),
    ...(world.si ? { si: world.si } : {}),
    from: muzzle,
    dir,
    justified: true,
    reason: '',
    state: world.driver.state,
    hit,
  });
  if (stray?.kind === 'world' && stray.tag === K9_TAG)
    hurtDog(world, 'gun', stray.part ?? 'body', dir, stray.p, 'driver');
  if (hit?.kind === 'officer') officerHit(world, 'gun', big && bigDamage(world, big, dist));
  else if (hit?.kind === 'civilian') {
    const [d0, d1] = sp.damage;
    const dmg = big ? bigDamage(world, big, dist) : world.rng.range(d0, d1);
    hitCivilian(world, hit.id, hit.zone, dmg, 'driver', 'pistol', {
      part: hit.part ?? 1,
      dir,
      ...(big ? { weapon: big === 'shotgun' ? ('shotgun' as const) : ('rifle' as const) } : {}),
    });
  }
}

/** One knife swing at the officer (the caller checks reach). */
export function driverStab(world: World): void {
  if (!toldEnough(world)) return;
  const hit = world.rng.next() < KNIFE.hit - (world.officer.crouch ? 0.1 : 0);
  world.events.push({ t: world.t, type: 'stab', hit });
  if (hit) officerHit(world, 'knife');
}

export { noteForce };
