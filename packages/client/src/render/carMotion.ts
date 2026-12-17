/**
 * Car body motion (plan 16 V1), drawn only: the body dips its nose under braking, squats under
 * throttle, leans out of turns and bobs after a hit. Nothing here touches the sim, so co-op can't
 * drift. Each car keeps a small spring per axis, fed by the speed and heading the frames carry.
 *
 * Signs, with the car facing +z and its left at +x (as the models are built), group order YXZ:
 * pitch > 0 dips the nose, roll > 0 lifts the left side (the body leans right, out of a left turn).
 */

export type MotionState = {
  pitch: number;
  roll: number;
  heave: number;
  vp: number;
  vr: number;
  vh: number;
  /** Smoothed accelerations (m/s²): along the car and sideways (toward its left). */
  long: number;
  lat: number;
  last?: { t: number; speed: number; yaw: number };
};

export type CarSample = { speed: number; yaw: number };

/** Spring stiffness and damping (a little under critical, so a hard stop rocks once). */
const K = 60;
const C = 10;
/** Radians of lean per m/s² of acceleration, and the most the body ever leans. */
const PITCH_PER = 0.004;
const ROLL_PER = 0.004;
export const MAX_PITCH = 0.07;
export const MAX_ROLL = 0.087;
/** A change of speed this sudden (m/s²) is a hit, not braking: the body gets a kick instead. */
const HIT_ACC = 40;
/** How fast the acceleration readings settle (1/s): frames come at 30 Hz, the screen at 60+. */
const SMOOTH = 14;

export function newMotion(): MotionState {
  return { pitch: 0, roll: 0, heave: 0, vp: 0, vr: 0, vh: 0, long: 0, lat: 0 };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x: number, m: number) => Math.max(-m, Math.min(m, x));

/** Moves the springs on to time `t` from the car's speed and heading now. */
export function stepMotion(m: MotionState, c: CarSample, t: number): MotionState {
  const last = m.last;
  m.last = { t, speed: c.speed, yaw: c.yaw };
  if (!last) return m;
  const raw = t - last.t;
  // Time went backwards (a replay rewound) or jumped (tab hidden): start again from rest.
  if (raw < 0 || raw > 0.5) {
    Object.assign(m, newMotion(), { last: m.last });
    return m;
  }
  if (raw === 0) return m;
  const dt = Math.min(raw, 0.1);
  const dv = c.speed - last.speed;
  const acc = dv / raw;
  const yawRate = wrap(c.yaw - last.yaw) / raw;
  const blend = 1 - Math.exp(-SMOOTH * dt);
  if (Math.abs(acc) > HIT_ACC) {
    // A crash: the nose dives (or kicks up when hit from behind) and the body drops and bounces.
    m.vp += clamp(-dv * 0.06, 0.9);
    m.vh -= Math.min(0.5, Math.abs(dv) * 0.03);
  } else m.long += (acc - m.long) * blend;
  m.lat += (c.speed * yawRate - m.lat) * blend;
  const tp = clamp(-m.long * PITCH_PER, MAX_PITCH);
  const tr = clamp(m.lat * ROLL_PER, MAX_ROLL);
  // Small fixed steps keep the spring steady whatever the frame rate.
  const n = Math.ceil(dt / (1 / 120));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    m.vp += (K * (tp - m.pitch) - C * m.vp) * h;
    m.vr += (K * (tr - m.roll) - C * m.vr) * h;
    m.vh += (K * -m.heave - C * m.vh) * h;
    m.pitch += m.vp * h;
    m.roll += m.vr * h;
    m.heave += m.vh * h;
  }
  m.pitch = clamp(m.pitch, MAX_PITCH * 1.5);
  m.roll = clamp(m.roll, MAX_ROLL * 1.5);
  m.heave = clamp(m.heave, 0.08);
  return m;
}

/** True while the tyres would be screaming: a hard stop or a fast turn (for skid marks). */
export function skidding(m: MotionState, speed: number): boolean {
  return (
    (m.long * Math.sign(speed) < -11 && Math.abs(speed) > 6) || (Math.abs(m.lat) > 18 && Math.abs(speed) > 8)
  );
}
