import { viewmodelPass as native } from './handMotion';
/** What the tool in the hand reacts to, each frame. */
export type SwayIn = {
  /** Where the view points, radians. */
  yaw: number;
  pitch: number;
  /** Metres a second over the ground. */
  speed: number;
  /** Metres from the camera to the nearest wall, car or person in front of the tool (Infinity = clear). */
  wall: number;
  /** How far the aim is up, 0..1. */
  aim: number;
  /** Firing, reloading or just used: the tool stays up. */
  busy: boolean;
  /** The camera effects setting, 0..1: sway and shake scale with it, down to none. */
  fx: number;
};

/** Offsets to add to the tool's pose (camera space: +x right, +y up, +z toward the eye; radians). */
export type SwayOut = {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  roll: number;
  /** Only the trailing of a turn, for hands with no tool to tuck in or lower. */
  lagYaw: number;
  lagPitch: number;
  /** 0..1: pulled in against a wall. */
  tuck: number;
  /** 0..1: lowered out of the way. */
  low: number;
};

export type HandSway = {
  update(input: SwayIn, dt: number): SwayOut;
  /** Something shook the officer (shot at, hit): the hands tremble for a few seconds. 0..1. */
  rattle(amount: number): void;
  /** How shaky the hands are now, 0..1. */
  nerves(): number;
};

/** Seconds without aiming or using the tool before it lowers. */
export const LOW_AFTER = 4;
/** The tool starts to pull in when something is this close in front of it, and is fully in at the second number. */
export const TUCK_START = 1.05;
export const TUCK_FULL = 0.45;
/** Seconds the hands shake after a fright. */
export const NERVE_SECONDS = 5;
/** The most the sway and shake may move the tool at full camera effects; they scale down with the setting to nothing. */
export const SWAY_LIMIT = { rot: 0.14, pos: 0.02 };

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The tool's secondary motion: it trails the view a little when you turn, pulls in against a wall
 * instead of poking through it, lowers after a few seconds unused, and trembles after a fright or a
 * sprint. Look only: where a shot goes is the sim's business.
 */
export function createHandSway(): HandSway {
  let lastYaw = NaN;
  let lastPitch = 0;
  let lagYaw = 0;
  let lagPitch = 0;
  let idle = 0;
  let low = 0;
  let tuck = 0;
  let shake = 0;
  let sprint = 0;
  let clock = 0;
  let out: SwayOut = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, lagYaw: 0, lagPitch: 0, tuck: 0, low: 0 };
  return {
    rattle(amount) {
      shake = Math.max(shake, clamp(amount, 0, 1));
    },
    nerves: () => shake,
    update(i, dt) {
      if (dt <= 0) return out;
      if (native) {
        const b = native.data;
        b[0] = lastYaw;
        b[1] = lastPitch;
        b[2] = lagYaw;
        b[3] = lagPitch;
        b[4] = idle;
        b[5] = low;
        b[6] = tuck;
        b[7] = shake;
        b[8] = sprint;
        b[9] = clock;
        b[10] = i.yaw;
        b[11] = i.pitch;
        b[12] = i.speed;
        b[13] = i.wall;
        b[14] = i.aim;
        b[15] = +i.busy;
        b[16] = i.fx;
        b[17] = dt;
        native.run(1, 18, 18);
        lastYaw = b[0];
        lastPitch = b[1];
        lagYaw = b[2];
        lagPitch = b[3];
        idle = b[4];
        low = b[5];
        tuck = b[6];
        shake = b[7];
        sprint = b[8];
        clock = b[9];
        return (out = {
          x: b[10],
          y: b[11],
          z: b[12],
          pitch: b[13],
          yaw: b[14],
          roll: b[15],
          lagYaw: b[16],
          lagPitch: b[17],
          tuck,
          low,
        });
      }
      clock += dt;
      const fx = clamp(i.fx, 0, 1);
      // Lag: the tool trails a turn, then catches up.
      const yv = Number.isNaN(lastYaw) ? 0 : clamp(wrap(i.yaw - lastYaw) / dt, -6, 6);
      const pv = Number.isNaN(lastYaw) ? 0 : clamp((i.pitch - lastPitch) / dt, -6, 6);
      lastYaw = i.yaw;
      lastPitch = i.pitch;
      lagYaw = damp(lagYaw, clamp(-yv * 0.022, -0.08, 0.08), 10, dt);
      lagPitch = damp(lagPitch, clamp(-pv * 0.016, -0.05, 0.05), 10, dt);
      // Low ready: down after a few seconds unused, straight back up when wanted.
      idle = i.aim > 0.05 || i.busy ? 0 : idle + dt;
      const lowTo = idle > LOW_AFTER ? 1 : 0;
      low = damp(low, lowTo, lowTo ? 4 : 16, dt);
      if (Math.abs(low - lowTo) < 0.002) low = lowTo;
      // Tuck: in at once when something is close (it must never poke through), out again gently.
      const want = clamp((TUCK_START - i.wall) / (TUCK_START - TUCK_FULL), 0, 1);
      tuck = want >= tuck ? want : Math.max(want, damp(tuck, want, 7, dt));
      if (tuck < 0.002) tuck = 0;
      // Nerves: a sprint winds you, a fright rattles you; both fade over a few seconds.
      sprint = i.speed > 4.5 ? Math.min(3, sprint + dt) : Math.max(0, sprint - dt * 2);
      shake = Math.max(shake - dt / NERVE_SECONDS, Math.min(0.5, sprint / 4));
      const n = shake * fx;
      const nx = (Math.sin(clock * 31) + Math.sin(clock * 47.3)) * 0.5 * n;
      const ny = (Math.sin(clock * 37.7) + Math.sin(clock * 53.1)) * 0.5 * n;
      const t = tuck * tuck * (3 - 2 * tuck);
      out = {
        x: lagYaw * 0.08 * fx + nx * 0.0035 - t * 0.04,
        y: ny * 0.0035 - low * 0.07 * (1 - t) - t * 0.02,
        z: t * 0.24,
        pitch: lagPitch * fx + ny * 0.02 + t * 1.0 - low * 0.34 * (1 - t),
        yaw: lagYaw * fx + nx * 0.02 + t * 0.1,
        roll: lagYaw * 0.5 * fx,
        lagYaw: lagYaw * fx,
        lagPitch: lagPitch * fx,
        tuck,
        low,
      };
      return out;
    },
  };
}
