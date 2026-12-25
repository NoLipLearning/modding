import { clamp, damp, wrapAngle, type Vec3 } from '@ci/shared';
import { LEAN_OFFSET, type Frame } from '@ci/sim';
import { createRideFeel, type Ride } from './ride';

export type RigOut = {
  pos: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  /** Euler YXZ (pitch, yaw, roll) as a quaternion [x, y, z, w]. */
  quat: [number, number, number, number];
  bobX: number;
  bobY: number;
  angVel: number;
  rollShutter: number;
  /** Degrees to widen the view by: a small kick while sprinting, more in a fast car (scaled by the comfort setting). */
  fovKick: number;
};

/** Widest the sprint kick gets (degrees), and the speed (m/s) above walking where it starts. */
export const SPRINT_FOV = 5;
const KICK_FROM = 3.2;
const KICK_FULL = 5.4;
/** Camera tip (rad/s of spring speed) per m/s of speed lost in a hard stop. */
const SETTLE = 0.1;

type Officer = Frame['officer'];

function quatYXZ(pitch: number, yaw: number, roll: number): [number, number, number, number] {
  const c1 = Math.cos(pitch / 2),
    s1 = Math.sin(pitch / 2);
  const c2 = Math.cos(yaw / 2),
    s2 = Math.sin(yaw / 2);
  const c3 = Math.cos(roll / 2),
    s3 = Math.sin(roll / 2);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 - s1 * s2 * c3,
    c1 * c2 * c3 + s1 * s2 * s3,
  ];
}

/**
 * Chest-mounted bodycam: lags the officer's view, bobs with steps, rolls with strafing, slumps on death.
 * Pure function of officer state over time, so the incident video reproduces exactly what the player saw.
 */
export function createCameraRig() {
  let camYaw = 0;
  let camPitch = 0;
  let stepPhase = 0;
  let roll = 0;
  let eyeH = 1.35;
  let angVel = 0;
  let time = 0;
  let kick = 0;
  let lastSp = 0;
  let settle = 0;
  let settleV = 0;
  const feel = createRideFeel();

  return {
    reset(o: Officer): void {
      camYaw = o.yaw;
      camPitch = o.pitch;
      stepPhase = 0;
      roll = 0;
      eyeH = o.seated ? 1.22 + (o.perch ?? 0) : o.crouch ? 0.92 : 1.35;
      angVel = 0;
      time = 0;
      kick = 0;
      lastSp = Math.hypot(o.vel.x, o.vel.z);
      settle = settleV = 0;
      feel.reset();
    },
    /**
     * `comfort` (0-1) scales head bob, step roll and breathing: the comfort setting. The video uses 1.
     * `ride`: the car they sit in (see `rideOf`).
     */
    update(o: Officer, dt: number, comfort = 1, ride?: Ride): RigOut {
      time += dt;
      const vx = o.vel.x;
      const vz = o.vel.z;
      let bobX = 0;
      let bobY = 0;
      let targetPitch = o.pitch;
      if (!o.alive) {
        eyeH = damp(eyeH, 0.22, 3, dt);
        roll = damp(roll, 1.25, 2.5, dt);
        targetPitch = 0.35;
      } else {
        const sp = Math.hypot(vx, vz);
        stepPhase += sp * dt * 2.3;
        const m = clamp(sp / 2.5, 0, 1.8);
        bobX = Math.sin(stepPhase) * 0.018 * m * comfort;
        bobY = Math.abs(Math.cos(stepPhase)) * 0.03 * m * comfort;
        const lateral = (vx * Math.cos(o.yaw) - vz * Math.sin(o.yaw)) / 2.5;
        roll = damp(roll, (Math.sin(stepPhase) * 0.012 * m - lateral * 0.025) * comfort, 8, dt);
        // Ducking is quicker than standing back up.
        const eyeTo = o.seated ? 1.22 + (o.perch ?? 0) : o.crouch ? 0.92 : 1.35;
        eyeH = damp(eyeH, eyeTo, eyeTo < eyeH ? 12 : 8, dt);
        kick = damp(kick, o.seated ? 0 : clamp((sp - KICK_FROM) / (KICK_FULL - KICK_FROM), 0, 1), 4, dt);
        // Stopping hard tips the chest (and the camera on it) forward, then it rocks back level.
        if (dt > 0) {
          const lost = lastSp - sp;
          if (lost / dt > 6 && !o.seated) settleV -= Math.min(lost, 1) * SETTLE * comfort;
          const steps = Math.ceil(dt / (1 / 120));
          for (let i = 0; i < steps; i++) {
            const h = dt / steps;
            settleV += (-90 * settle - 13 * settleV) * h;
            settle += settleV * h;
          }
          settle = clamp(settle, -0.05, 0.05);
        }
        lastSp = sp;
      }
      const prevYaw = camYaw;
      const prevPitch = camPitch;
      camYaw += wrapAngle(o.yaw - camYaw) * (1 - Math.exp(-16 * dt));
      camPitch = damp(camPitch, targetPitch, o.alive ? 16 : 2, dt);
      if (dt > 0) {
        angVel = damp(
          angVel,
          Math.abs(wrapAngle(camYaw - prevYaw)) / dt + Math.abs(camPitch - prevPitch) / dt,
          10,
          dt,
        );
      }
      const rollShutter = dt > 0 ? clamp((wrapAngle(camYaw - prevYaw) / dt) * 0.006, -0.03, 0.03) : 0;
      const fx = -Math.sin(camYaw);
      const fz = -Math.cos(camYaw);
      const rx = Math.cos(camYaw);
      const rz = -Math.sin(camYaw);
      const breathe = Math.sin(time * 1.7) * 0.004 * comfort;
      // Lean: the sim owns the offset (shots come from the leaned eye); the camera also tilts into it.
      const lean = o.alive ? (o.lean ?? 0) : 0;
      const lx = Math.cos(o.yaw) * lean * LEAN_OFFSET;
      const lz = -Math.sin(o.yaw) * lean * LEAN_OFFSET;
      const leanRoll = -lean * 0.2;
      const car = feel.update(o.alive ? ride : undefined, o.yaw, dt, comfort);
      const pitch = camPitch + o.recoil * 0.02 + settle + car.pitch;
      const tilt = roll + leanRoll + car.roll;
      return {
        pos: {
          x: o.pos.x + fx * 0.18 + rx * bobX + lx + car.x,
          y: o.pos.y + eyeH + bobY + breathe - Math.abs(lean) * 0.06 + car.y,
          z: o.pos.z + fz * 0.18 + rz * bobX + lz + car.z,
        },
        yaw: camYaw,
        pitch,
        roll: tilt,
        quat: quatYXZ(pitch, camYaw, tilt),
        bobX,
        bobY,
        angVel,
        rollShutter,
        fovKick: o.alive ? kick * SPRINT_FOV * comfort + car.fov : 0,
      };
    },
  };
}
