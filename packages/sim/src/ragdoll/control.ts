import { heightAt, hilly, type Vec3, type Zone } from '@ci/shared';
import { dropOff, limpAmong, limpBeside } from '../limpCars';
import { DT, type World } from '../types';
import { forwardKinematics } from '../skeleton';
import { driverSkeleton } from '../raycast';
import { P, createRagdoll, type Ragdoll } from './body';
import { braceStep, startBrace } from './brace';
import { stepRagdoll } from './solver';
import { applyImpulse, cartwheel, pushBody } from './forces';
import { release, shock, shockStep } from './tase';
import { DEFAULT_RAGDOLL_STYLE } from './styles';
import { struggleDrive } from '../driver/struggle';
import { driverSay } from '../driver/actions';

/** `tase` locks a body instead of knocking it about (`tase.ts`). */
export type RagdollKind = 'tase' | 'beanbag' | 'shot' | 'fall' | 'takedown';
/** `sweep`: it takes the feet out from under them as well. */
export type Push = { particle: number; dir: Vec3; speed: number; sweep?: boolean };

/** Hit-volume part index → the particle an impulse lands on. */
export const PART_TO_PARTICLE: readonly number[] = [
  P.head,
  P.neck,
  P.pelvis,
  P.elbowL,
  P.handL,
  P.elbowR,
  P.handR,
  P.kneeL,
  P.footL,
  P.kneeR,
  P.footR,
];
/** Base knock-back speed (m/s) per body zone, before style and weapon multipliers. */
const ZONE_SPEED: Record<Zone, number> = { head: 3.2, torso: 2.6, arm: 1.4, leg: 1.8 };
/** How hard each weapon throws a body. Shotgun is for later weapons. */
export const WEAPON_POWER = { pistol: 1, shotgun: 3, rifle: 1.6, beanbag: 1.5 } as const;
export type WeaponKind = keyof typeof WEAPON_POWER;
/** Fraction of a hit's knock-back given to the whole body. */
const BODY_SHARE = 0.25;
/** The loose joints of each limb, in wound order: left arm, right arm, left leg, right leg. */
const LIMB_PARTICLES = [
  [P.elbowL, P.handL],
  [P.elbowR, P.handR],
  [P.kneeL, P.footL],
  [P.kneeR, P.footR],
] as const;
/** A beanbag folds people in half (m/s); a shotgun lifts them (m/s) and turns them over (radians a second). */
const FOLD = 1.6;
const SWEEP = { up: 2.3, over: [1, 4.2] } as const;
const SPIN_PARTS = [P.handL, P.handR, P.footL, P.footR, P.head] as const;

export const styleOf = (w: World) => w.opts.ragdoll ?? DEFAULT_RAGDOLL_STYLE;
/** Hidden roll: most hits look realistic, some are over the top. Cosmetic rng only. */
const drama = (w: World) => (w.rngFx.next() < styleOf(w).dramaChance ? styleOf(w).dramaBoost : 1);

export function horizontalAwayFromOfficer(w: World, at: Vec3): Vec3 {
  const dx = at.x - w.officer.pos.x;
  const dz = at.z - w.officer.pos.z;
  const l = Math.hypot(dx, dz) || 1;
  return { x: dx / l, y: 0, z: dz / l };
}

function spin(w: World, rd: Ragdoll, boost: number): void {
  const a = w.rngFx.range(0, Math.PI * 2);
  applyImpulse(
    rd,
    w.rngFx.pick(SPIN_PARTS),
    { x: Math.cos(a), y: 0.4, z: Math.sin(a) },
    styleOf(w).spin * 2 * boost,
  );
}

/**
 * Turns the driver into a ragdoll (or jolts the one he already is). Returns false while he is in
 * or getting out of the car (no ragdoll there). He stays a ragdoll unless he fights his way back up
 * after a tase (driver/struggle.ts).
 */
export function startRagdoll(w: World, kind: RagdollKind, push?: Push): boolean {
  const d = w.driver;
  if (d.state === 'in_car' || d.state === 'exiting') return false;
  const style = styleOf(w);
  if (kind === 'tase') return tased(w);
  if (!d.ragdoll) {
    d.ragdoll = createRagdoll(driverSkeleton(w), forwardKinematics(d.prevPose, d.prevPos, d.prevYaw), style);
    d.ragdolled = true;
    if ((kind === 'fall' || kind === 'takedown') && d.hp > 0) startBrace(d.ragdoll, w.t);
  }
  const rd = d.ragdoll;
  // The joints of a wounded arm or leg go fully loose: a shot arm flops while the rest still holds.
  if (kind !== 'beanbag') limpLimbs(rd, (k) => (d.wounds[3 + k * 2] ?? 0) + (d.wounds[4 + k * 2] ?? 0) > 0);
  hitBody(w, rd, kind, horizontalAwayFromOfficer(w, d.pos), push);
  return true;
}

/** Which of the four limbs (left arm, right arm, left leg, right leg) hang fully loose. */
export function limpLimbs(rd: Ragdoll, hurt: (limb: number) => boolean): void {
  LIMB_PARTICLES.forEach((ps, k) => {
    for (const p of ps) rd.limp[p] = hurt(k) ? 1 : 0;
  });
}

/**
 * What a hit does to a limp body, whoever it belongs to: suspects (above) and everyone else
 * (`bodies.ts`). `away` points from the officer to them.
 */
export function hitBody(
  w: World,
  rd: Ragdoll,
  kind: Exclude<RagdollKind, 'tase'>,
  away: Vec3,
  push?: Push,
): void {
  const style = styleOf(w);
  const boost = drama(w);
  // Hit by something else while the current was in him: the body is loose again.
  if (rd.tased) {
    delete rd.tased;
    rd.stiffUntil = 0;
    rd.drive = null;
  }
  if (kind === 'beanbag') {
    // The wind knocked out of him: he folds and goes over away from the officer.
    applyImpulse(rd, P.head, away, 1.6 * style.impulse);
    if (!push) return;
    // Square in the gut: the seat goes back, the feet and the hands stay behind, and down he sits.
    for (const p of [P.footL, P.footR, P.handL, P.handR]) applyImpulse(rd, p, push.dir, -FOLD * boost);
    applyImpulse(rd, P.pelvis, push.dir, FOLD * boost);
  }
  if (kind === 'takedown') applyImpulse(rd, P.neck, away, 2.5 * style.impulse * boost);
  if (push) {
    applyImpulse(rd, push.particle, push.dir, push.speed * boost);
    // Where it landed shapes the fall: a head or shoulder hit spins the body, a hip hit folds it.
    const side = { x: -push.dir.z, y: 0, z: push.dir.x };
    if (push.particle === P.head || push.particle === P.elbowL || push.particle === P.elbowR) {
      const left = push.particle === P.elbowL || (push.particle === P.head && push.dir.x > 0);
      applyImpulse(
        rd,
        left ? P.shoulderR : P.shoulderL,
        { x: -push.dir.x, y: 0, z: -push.dir.z },
        push.speed * boost * 0.5,
      );
      applyImpulse(rd, left ? P.shoulderL : P.shoulderR, side, push.speed * boost * 0.25);
    } else if (push.particle === P.pelvis) {
      applyImpulse(rd, P.head, { x: -push.dir.x, y: -0.2, z: -push.dir.z }, push.speed * boost * 0.6);
    }
    // A share of every hit moves the whole body, so the fall reads as a fluid knock-back.
    pushBody(rd, push.dir, push.speed * boost * BODY_SHARE);
    // A shotgun takes people off their feet: up and back, onto the seat of their pants or right over.
    if (push.sweep) {
      pushBody(rd, { x: 0, y: 1, z: 0 }, SWEEP.up * Math.sqrt(boost));
      cartwheel(rd, push.dir.x, push.dir.z, w.rngFx.range(...SWEEP.over) * Math.sqrt(boost));
    }
  }
  spin(w, rd, boost);
}

/** The taser (see `tase.ts`): the suspect's body, as he stands, gets the shock everybody gets. */
function tased(w: World): boolean {
  const d = w.driver;
  const lying = !!d.ragdoll || Math.abs(d.pose[1] ?? 0) > 0.6;
  d.ragdoll ??= createRagdoll(
    driverSkeleton(w),
    forwardKinematics(d.prevPose, d.prevPos, d.prevYaw),
    styleOf(w),
  );
  d.ragdolled = true;
  shock(w, d.ragdoll, {
    id: `driver:${w.si}`,
    yaw: d.yaw,
    pose: d.pose,
    vx: (d.pos.x - d.prevPos.x) / DT,
    vz: (d.pos.z - d.prevPos.z) / DT,
    lying,
  });
  return true;
}

/** Knock-back for a bullet hit at `part` along `dir`. `fall` (non-fatal knock-down) is gentler. */
export function shotPush(
  w: World,
  zone: Zone,
  part: number,
  dir: Vec3,
  fall: boolean,
  weapon: WeaponKind = 'pistol',
): Push {
  const l = Math.hypot(dir.x, dir.z) || 1;
  const speed = styleOf(w).impulse * ZONE_SPEED[zone] * WEAPON_POWER[weapon] * (fall ? 0.6 : 1);
  return {
    particle: PART_TO_PARTICLE[part] ?? P.neck,
    dir: { x: dir.x / l, y: 0.25, z: dir.z / l },
    speed,
    ...(weapon === 'shotgun' ? { sweep: true } : {}),
  };
}

/** Seconds a cuffed body is kept awake while the cuffs go on, so the wrists get drawn together. */
export const CUFF_SETTLE_S = 1;
/** The rare tantrum: how long he spins on the spot, and how fast at full tilt (radians a second). */
export const CUFF_TANTRUM_S = 4;
const TANTRUM_SPIN = 9;

/** Same answer on every machine for this call and suspect: about 1 in 20 spin when cuffed. */
export function cuffTantrum(w: World): boolean {
  let h = (w.seed >>> 0) ^ 0x9e3779b9 ^ Math.imul(w.si + 1, 2654435761);
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return h % 20 === 0;
}

/**
 * Eric (Dec 18): keep the spinning joke, just not the bug. About 1 in 20 cuffed suspects throws a
 * tantrum: he spins on the spot around his hips, winds up, then winds down and stops by
 * CUFF_TANTRUM_S. Each tick steers every part's sideways motion toward the turn, so it can't run away.
 */
function tantrumSpin(w: World): void {
  const rd = w.driver.ragdoll!;
  const t = w.driver.t;
  const ease = Math.min(1, t / 0.6, (CUFF_TANTRUM_S - t) / 1.2);
  const turn = (w.seed % 2 ? -1 : 1) * TANTRUM_SPIN * Math.max(0, ease);
  const px = rd.pos[P.pelvis * 3]!;
  const pz = rd.pos[P.pelvis * 3 + 2]!;
  // The solver's step is a quarter tick, and motion is position minus previous position.
  const h = DT / 4;
  for (let o = 0; o < rd.pos.length; o += 3) {
    const rx = rd.pos[o]! - px;
    const rz = rd.pos[o + 2]! - pz;
    const want = { x: -rz * turn * h, z: rx * turn * h };
    const vx = rd.pos[o]! - rd.prev[o]!;
    const vz = rd.pos[o + 2]! - rd.prev[o + 2]!;
    rd.prev[o] = rd.pos[o]! - (vx + (want.x - vx) * 0.6);
    rd.prev[o + 2] = rd.pos[o + 2]! - (vz + (want.z - vz) * 0.6);
  }
}

/** Neck this near (m) over the hips: sitting up, not lying. */
const SITTING_UP = 0.25;

/** Per tick while ragdolled: step physics, taser twitches, cuffs, follow the body, report settling. */
export function updateRagdollFollow(w: World): void {
  const d = w.driver;
  const rd = d.ragdoll;
  if (!rd) return;
  struggleDrive(w);
  // The whole cycle shakes him, easing off as the charge runs down.
  if (rd.tased) {
    if (d.state === 'tased') shockStep(w, rd);
    else release(rd, w.t);
  }
  // Told to put them behind his back, he does that lying down too, cuffs or no cuffs.
  const behind = d.state === 'cuffed' || !!d.inCuffs || (d.state === 'prone' && d.handsBehind);
  if (behind && !rd.handsBehind) rd.sleeping = false;
  rd.handsBehind = behind;
  // Eric (Dec 18): cuffed suspects spun without end every time. The cuffs now only chain the wrists
  // together (see handsBehind in solver.ts), so the body comes to rest by itself.
  const tantrum = d.state === 'cuffed' && cuffTantrum(w) && d.t < CUFF_TANTRUM_S;
  if (rd.handsBehind && (d.t < CUFF_SETTLE_S || tantrum)) rd.sleeping = false;
  if (tantrum) tantrumSpin(w);
  if (tantrum && d.t < DT * 1.5) driverSay(w, "I'm not resisting! I'm SPINNING!", true);
  const hill = hilly(w.level) ? (x: number, z: number) => heightAt(w.level, x, z) : undefined;
  const { colliders, cars } = limpAmong(w, rd);
  const held = rd.handsBehind && !tantrum;
  braceStep(rd, w.t, heightAt(w.level, rd.pos[P.pelvis * 3]!, rd.pos[P.pelvis * 3 + 2]!));
  dropOff(w, rd);
  if (!rd.sleeping)
    stepRagdoll(rd, DT, w.t, colliders, w.level.bounds, w.rngFx, hill, cars, held, limpBeside(w, rd));
  const px = rd.pos[P.pelvis * 3]!;
  const pz = rd.pos[P.pelvis * 3 + 2]!;
  d.pos = { x: px, y: heightAt(w.level, px, pz), z: pz };
  // Sitting up, his head is over his hips and points nowhere: he keeps the way he had instead of turning on the spot.
  if (Math.hypot(rd.pos[P.neck * 3]! - px, rd.pos[P.neck * 3 + 2]! - pz) > SITTING_UP)
    d.yaw = Math.atan2(rd.pos[P.head * 3]! - px, rd.pos[P.head * 3 + 2]! - pz);
  if (rd.settledOnce && !d.settledLogged) {
    d.settledLogged = true;
    w.events.push({ t: w.t, type: 'settled', pos: { ...d.pos }, bleed: w.driver.bleed });
  }
}
