import { PUNCH, SHOVE } from '@ci/sim';

/**
 * Plan 13: the officer's own fists, seen from the chest camera. A pure function of the time since
 * the punch's wind-up started, so play and the incident video draw the same thing.
 *
 * The house punch is a pitcher's hook: the fist drops back low and out to its side (the wind-up),
 * then whips round across the whole view in about a tenth of a second and carries on past.
 */

export type FistLook = {
  /** Camera-space wrist position. */
  x: number;
  y: number;
  z: number;
  /** Wrist turn (radians): roll, yaw, pitch. */
  rz: number;
  ry: number;
  rx: number;
  visible: boolean;
  /** A small kick of the camera as the swing goes through (radians); a comfort setting scales it. */
  roll: number;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const SWING = 0.12;
/** Seconds the whole punch is on screen. */
export const PUNCH_SHOWN = PUNCH.windup + SWING + 0.4;

/** `u`: seconds since the wind-up started. `side`: +1 right hand, -1 left. */
export function fistLook(u: number, hand: 'L' | 'R'): FistLook {
  const s = hand === 'R' ? 1 : -1;
  const hide: FistLook = { x: 0, y: -1, z: -0.4, rz: 0, ry: 0, rx: 0, visible: false, roll: 0 };
  if (u < 0 || u > PUNCH_SHOWN) return hide;
  // Wind-up: rises from below the frame at its own side, cocked back and out.
  const w = ease(clamp01(u / PUNCH.windup));
  if (u < PUNCH.windup) {
    return {
      x: s * lerp(0.3, 0.34, w),
      y: lerp(-0.6, -0.04, w),
      z: lerp(-0.45, -0.42, w),
      rz: s * lerp(0.2, 0.9, w),
      ry: s * lerp(0, 0.5, w),
      rx: 0.2,
      visible: true,
      roll: 0,
    };
  }
  // The swing: right across the view, a little up, out at arm's length.
  const k = clamp01((u - PUNCH.windup) / SWING);
  if (k < 1) {
    const e = k * k;
    return {
      x: s * lerp(0.34, -0.4, e),
      y: lerp(-0.04, 0.02, Math.sin(k * Math.PI)),
      z: lerp(-0.42, -0.55, Math.sin(k * Math.PI * 0.5)),
      rz: s * lerp(0.9, -0.3, e),
      ry: s * lerp(0.5, -0.9, e),
      rx: 0.1,
      visible: true,
      roll: -s * 0.05 * Math.sin(k * Math.PI),
    };
  }
  // Follow-through: carries on past and drops out of view.
  const f = ease(clamp01((u - PUNCH.windup - SWING) / 0.4));
  return {
    x: s * lerp(-0.4, -0.65, f),
    y: lerp(-0.05, -0.7, f),
    z: lerp(-0.55, -0.45, f),
    rz: s * -0.3,
    ry: s * -0.9,
    rx: 0.1,
    visible: f < 0.98,
    roll: 0,
  };
}

/** Both open hands thrust forward and back: `u` seconds since the shove. */
export function shoveLook(u: number): { reach: number; visible: boolean } {
  if (u < 0 || u > SHOVE.cd * 0.6) return { reach: 0, visible: false };
  const r = u < 0.12 ? ease(u / 0.12) : 1 - ease(clamp01((u - 0.12) / 0.3));
  return { reach: r, visible: r > 0.01 };
}
