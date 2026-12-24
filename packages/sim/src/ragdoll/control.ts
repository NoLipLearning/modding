import { heightAt, type Vec3, type Zone } from '@ci/shared';
import { limpAmong } from '../limpCars';
import { DT, type World } from '../types';
import { forwardKinematics } from '../skeleton';
import { driverSkeleton } from '../raycast';
import { P, createRagdoll, lockShape, particlesFromSkeleton, type Ragdoll } from './body';
import { stepRagdoll } from './solver';
import { applyImpulse, cartwheel, convulse, pushBody, topple } from './forces';
import { TASED, lockedPose, tasedNow, tasedPower } from '../tased';
import { DEFAULT_RAGDOLL_STYLE } from './styles';
import { struggleDrive } from '../driver/struggle';
import { driverSay } from '../driver/actions';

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

/** How fast a locked body starts to go over (radians a second), and the most a runner is carried along (m/s). */
const TOPPLE = 1.5;
const CARRY = 2.6;

/**
 * The taser (see `tased.ts`): he locks where he stands, shaking, goes over like a plank and shakes on the
 * ground until the cycle ends. The same for everyone, every time: no dice, no bigger one now and then. One
 * who is on the ground already locks as he lies.
 */
function tased(w: World): boolean {
  const d = w.driver;
  const up = !d.ragdoll;
  const lying = up && Math.abs(d.pose[1] ?? 0) > 0.6;
  const vx = (d.pos.x - d.prevPos.x) / DT;
  const vz = (d.pos.z - d.prevPos.z) / DT;
  const k = Math.min(1, CARRY / Math.max(CARRY, Math.hypot(vx, vz)));
  const { back } = tasedNow(w, d.pos, d.yaw);
  const running = Math.hypot(vx, vz) > 1.5;
  const rd = (d.ragdoll ??= createRagdoll(
    driverSkeleton(w),
    forwardKinematics(d.prevPose, d.prevPos, d.prevYaw),
    styleOf(w),
  ));
  d.ragdolled = true;
  rd.limp.fill(0);
  // Wires in him while he is still on his feet from the last cycle: it goes on where it was.
  if (rd.tased && !rd.tased.over) return true;
  rd.tased = {
    at: up && !lying ? w.t : w.t - TASED.lock - TASED.fall,
    // Running, he goes the way he was going.
    back: back && !running,
    yaw: d.yaw,
    pose: lockedPose(d.pose),
    vx: vx * k,
    vz: vz * k,
    over: false,
  };
  rd.sleeping = false;
  return true;
}

/** One tick of the current: held up by his own locked muscles, then over he goes, then shaking on the ground. */
function tasedStep(w: World): void {
  const d = w.driver;
  const rd = d.ragdoll!;
  const z = rd.tased!;
  const s = w.t - z.at;
  if (d.state !== 'tased' || s >= TASED.cycle + TASED.fall + TASED.lock) {
    delete rd.tased;
    rd.stiffUntil = Math.min(rd.stiffUntil, w.t);
    return;
  }
  if (s < TASED.lock) {
    // A runner's last steps carry him a little before he locks.
    const go = 0.18 * Math.exp(-s * 7);
    const x = rd.pos[P.pelvis * 3]! + z.vx * go;
    const zz = rd.pos[P.pelvis * 3 + 2]! + z.vz * go;
    rd.drive = {
      target: particlesFromSkeleton(
        forwardKinematics(z.pose, { x, y: heightAt(w.level, x, zz), z: zz }, z.yaw),
      ),
      strength: 1,
    };
  } else {
    rd.drive = null;
    if (!z.over) {
      z.over = true;
      lockShape(rd);
      rd.stiffUntil = w.t + w.equipment.taser.tasedFor - d.t;
      const way = z.back ? -1 : 1;
      if (s < TASED.lock + TASED.fall)
        topple(rd, Math.sin(z.yaw) * way, Math.cos(z.yaw) * way, TOPPLE, z.vx * 0.25, z.vz * 0.25);
    }
  }
  convulse(rd, d.t, tasedPower(d.t) * styleOf(w).twitch, s < TASED.lock);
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

/** Per tick while ragdolled: step physics, taser twitches, cuffs, follow the body, report settling. */
export function updateRagdollFollow(w: World): void {
  const d = w.driver;
  const rd = d.ragdoll;
  if (!rd) return;
  struggleDrive(w);
  // The whole cycle shakes him, easing off as the charge runs down.
  if (rd.tased) tasedStep(w);
  rd.handsBehind = d.state === 'cuffed';
  // Eric (Dec 18): cuffed suspects spun without end every time. The cuffs now only chain the wrists
  // together (see handsBehind in solver.ts), so the body comes to rest by itself.
  const tantrum = rd.handsBehind && cuffTantrum(w) && d.t < CUFF_TANTRUM_S;
  if (rd.handsBehind && (d.t < CUFF_SETTLE_S || tantrum)) rd.sleeping = false;
  if (tantrum) tantrumSpin(w);
  if (tantrum && d.t < DT * 1.5) driverSay(w, "I'm not resisting! I'm SPINNING!", true);
  const hill = w.level.terrain ? (x: number, z: number) => heightAt(w.level, x, z) : undefined;
  const { colliders, cars } = limpAmong(w, rd);
  stepRagdoll(rd, DT, w.t, colliders, w.level.bounds, w.rngFx, hill, cars);
  const px = rd.pos[P.pelvis * 3]!;
  const pz = rd.pos[P.pelvis * 3 + 2]!;
  d.pos = { x: px, y: heightAt(w.level, px, pz), z: pz };
  d.yaw = Math.atan2(rd.pos[P.head * 3]! - px, rd.pos[P.head * 3 + 2]! - pz);
  if (rd.settledOnce && !d.settledLogged) {
    d.settledLogged = true;
    w.events.push({ t: w.t, type: 'settled', pos: { ...d.pos }, bleed: w.driver.bleed });
  }
}
