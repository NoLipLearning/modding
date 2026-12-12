import { levelGeometry, type Vec3, type Zone } from '@ci/shared';
import { DT, type World } from '../types';
import { forwardKinematics } from '../skeleton';
import { driverSkeleton } from '../raycast';
import { P, createRagdoll } from './body';
import { stepRagdoll } from './solver';
import { applyImpulse, convulse, pushBody } from './forces';
import { DEFAULT_RAGDOLL_STYLE } from './styles';
import { struggleDrive } from '../driver/struggle';
import { driverSay } from '../driver/actions';

export type RagdollKind = 'tase' | 'shot' | 'fall' | 'takedown';
export type Push = { particle: number; dir: Vec3; speed: number };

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
export const WEAPON_POWER = { pistol: 1, shotgun: 3, rifle: 1.6 } as const;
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
const SPIN_PARTS = [P.handL, P.handR, P.footL, P.footR, P.head] as const;

const styleOf = (w: World) => w.opts.ragdoll ?? DEFAULT_RAGDOLL_STYLE;
/** Hidden roll: most hits look realistic, some are over the top. Cosmetic rng only. */
const drama = (w: World) => (w.rngFx.next() < styleOf(w).dramaChance ? styleOf(w).dramaBoost : 1);

function horizontalAwayFromOfficer(w: World): Vec3 {
  const dx = w.driver.pos.x - w.officer.pos.x;
  const dz = w.driver.pos.z - w.officer.pos.z;
  const l = Math.hypot(dx, dz) || 1;
  return { x: dx / l, y: 0, z: dz / l };
}

function spin(w: World, boost: number): void {
  const rd = w.driver.ragdoll;
  if (!rd) return;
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
  if (!d.ragdoll) {
    d.ragdoll = createRagdoll(driverSkeleton(w), forwardKinematics(d.prevPose, d.prevPos, d.prevYaw), style);
    d.ragdolled = true;
  }
  const rd = d.ragdoll;
  const boost = drama(w);
  if (kind === 'tase') {
    // Comedic plank: the body locks rigid and tips over away from the officer, twitching.
    rd.stiffUntil = w.t + style.stiffDuration * (boost > 1 ? 1.3 : 1);
    applyImpulse(rd, P.head, horizontalAwayFromOfficer(w), 1.6 * style.impulse * boost);
  } else if (kind === 'takedown') {
    applyImpulse(rd, P.neck, horizontalAwayFromOfficer(w), 2.5 * style.impulse * boost);
  }
  // The joints of a wounded arm or leg go fully loose: a shot arm flops while the rest still holds.
  LIMB_PARTICLES.forEach((ps, k) => {
    const hurt = (d.wounds[3 + k * 2] ?? 0) + (d.wounds[4 + k * 2] ?? 0) > 0;
    for (const p of ps) rd.limp[p] = hurt ? 1 : 0;
  });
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
  }
  spin(w, boost);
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
  return { particle: PART_TO_PARTICLE[part] ?? P.neck, dir: { x: dir.x / l, y: 0.25, z: dir.z / l }, speed };
}

/** Seconds a cuffed body stays awake while the cuffs go on; a tantrum lasts longer. */
export const CUFF_SETTLE_S = 1.5;
export const CUFF_TANTRUM_S = 4;

/** Same answer on every machine for this call and suspect: about 1 in 20 spin when cuffed. */
export function cuffTantrum(w: World): boolean {
  let h = (w.seed >>> 0) ^ 0x9e3779b9 ^ Math.imul(w.si + 1, 2654435761);
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return h % 20 === 0;
}

/** Per tick while ragdolled: step physics, taser twitches, cuffs, follow the body, report settling. */
export function updateRagdollFollow(w: World): void {
  const d = w.driver;
  const rd = d.ragdoll;
  if (!rd) return;
  const style = styleOf(w);
  // The whole cycle shakes him, hardest at the start and easing off as the charge runs down.
  if (d.state === 'tased') {
    const left = 1 - d.t / w.equipment.taser.tasedFor;
    if (left > 0.08) convulse(rd, w.rngFx, d.t, style.twitch * (1.6 + 2.2 * left));
  }
  struggleDrive(w);
  rd.handsBehind = d.state === 'cuffed';
  // Eric (Dec 12): the cuffs used to keep the body awake forever, and the hands-behind pull on a body
  // lying down set it spinning without end. Now it only stays awake while the cuffs go on, then rests.
  // Kept on purpose as a rare gag: about 1 in 20 cuffed suspects throws a short spinning tantrum.
  if (rd.handsBehind && d.t < (cuffTantrum(w) ? CUFF_TANTRUM_S : CUFF_SETTLE_S)) rd.sleeping = false;
  if (rd.handsBehind && cuffTantrum(w) && d.t < DT * 1.5)
    driverSay(w, "I'm not resisting! I'm SPINNING!", true);
  stepRagdoll(rd, DT, w.t, levelGeometry(w.level).colliders, w.level.bounds, w.rngFx);
  const px = rd.pos[P.pelvis * 3]!;
  const pz = rd.pos[P.pelvis * 3 + 2]!;
  d.pos = { x: px, y: 0, z: pz };
  d.yaw = Math.atan2(rd.pos[P.head * 3]! - px, rd.pos[P.head * 3 + 2]! - pz);
  if (rd.settledOnce && !d.settledLogged) {
    d.settledLogged = true;
    w.events.push({ t: w.t, type: 'settled', pos: { x: px, y: 0, z: pz }, bleed: w.driver.bleed });
  }
}
