import { viewPass } from './viewPass';
const stride = viewPass('stride', 512);
/**
 * The body's share of a conversation, on screen only and on top of `life.ts`. Without it people in a
 * call were a cartoon head on a post:
 *  - weight on one hip, then across to the other, with the shoulders tipping the other way;
 *  - the chest comes round to whoever they are dealing with, not the head alone;
 *  - talking leans in and puts free hands on the loud words; listening goes back on the heels;
 *  - a take (`sim/src/dialogue/takes.ts`): dip, up, held dead still, let go.
 * Feet stay where they are: the legs undo whatever the hips do.
 */
import { wrapAngle } from '@ci/shared';

export type ActingInput = {
  t: number;
  x: number;
  z: number;
  yaw: number;
  /** 0 to 3, as in `life.ts`. */
  voice: number;
  lookAt: { x: number; z: number } | null;
  /** The hands are cuffed or full of work. */
  armsHeld?: boolean;
  /** Something is in the right hand: it is not waved about, even when it hangs at the side. */
  holding?: boolean;
  /** Nothing to act: a weapon is out, or they are hurt. */
  off?: boolean;
  /** The take that began at `at`. */
  take?: { at: number; kind: 'jump' | 'freeze' };
};

/** Added to the joints that `applyPose` has just set (radians, and rig metres for the hips). */
export type Acting = {
  hipsX: number;
  hipsY: number;
  hipsYaw: number;
  hipsRoll: number;
  legYaw: number;
  legRoll: number;
  thigh: number;
  knee: number;
  spineX: number;
  spineYaw: number;
  spineRoll: number;
  neckX: number;
  neckYaw: number;
  neckRoll: number;
  /** [forward, out, elbow], left then right. */
  arms: [[number, number, number], [number, number, number]];
};

const STILL = (): Acting => ({
  hipsX: 0,
  hipsY: 0,
  hipsYaw: 0,
  hipsRoll: 0,
  legYaw: 0,
  legRoll: 0,
  thigh: 0,
  knee: 0,
  spineX: 0,
  spineYaw: 0,
  spineRoll: 0,
  neckX: 0,
  neckYaw: 0,
  neckRoll: 0,
  arms: [
    [0, 0, 0],
    [0, 0, 0],
  ],
});

const smooth = (v: number) => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};
/** Hip to ankle, rig metres: how far a leg tips for the feet to stay put under a hip that slides. */
const LEG = 0.85;
/** Length of a take, and when it starts to let go. */
export const TAKE_S = 2.1;
const LET_GO = 1.5;

/** Standing up straight enough to shift about: not kneeling, sitting, leaning on something or running. */
const standing = (p: readonly number[]) =>
  (p[0] ?? 0) > 0.8 &&
  Math.abs(p[1] ?? 0) < 0.2 &&
  Math.abs(p[2] ?? 0) < 0.4 &&
  Math.abs((p[12] ?? 0) - (p[14] ?? 0)) < 0.45 &&
  Math.max(Math.abs(p[13] ?? 0), Math.abs(p[15] ?? 0)) < 0.6;

export function createBodyActing(seed: number) {
  const ph = (seed % 997) * 1.7;
  let ready = false;
  let lastT = 0;
  let lastX = 0;
  let lastZ = 0;
  let speed = 0;
  let on = 0;
  let talk = 0;
  let beat = 0;
  let quiet = 9;
  let turn = 0;
  let side = seed % 2 ? 1 : -1;
  const free = [0, 0];
  let took: { at: number; kind: 'jump' | 'freeze' } | undefined;

  return {
    /** Forget the motion so far: after a fall or a jump in time. */
    reset() {
      ready = false;
    },
    step(pose: readonly number[], f: ActingInput): Acting {
      const out = STILL();
      const dt = f.t - lastT;
      if (!ready || dt < 0 || dt > 0.5) {
        ready = true;
        on = talk = beat = turn = speed = free[0] = free[1] = 0;
        quiet = 9;
        took = undefined;
      } else if (dt > 0)
        speed += (Math.min(6, Math.hypot(f.x - lastX, f.z - lastZ) / dt) - speed) * (1 - Math.exp(-8 * dt));
      const d = Math.max(0, Math.min(0.5, dt));
      const toward = (now: number, want: number, rate: number) =>
        now + (want - now) * (1 - Math.exp(-rate * d));
      lastT = f.t;
      lastX = f.x;
      lastZ = f.z;

      on = toward(on, !f.off && standing(pose) && speed < 0.35 ? 1 : 0, f.off ? 9 : 5);
      const v = Math.min(1, f.voice / 2);
      if (v > 0.1 && quiet > 0.7) side = -side; // the other hand for the next thing they say
      quiet = v > 0.1 ? 0 : quiet + d;
      talk = toward(talk, quiet < 0.5 ? 1 : 0, 5);
      beat = toward(beat, v, v > beat ? 16 : 6);
      let rel = 0;
      if (f.lookAt) rel = wrapAngle(Math.atan2(f.lookAt.x - f.x, f.lookAt.z - f.z) - f.yaw);
      turn = toward(turn, Math.abs(rel) < 2.2 ? Math.max(-1.2, Math.min(1.2, rel)) : 0, 3);

      if (f.take && f.take.at !== took?.at && f.t - f.take.at < TAKE_S) took = f.take;
      const s = took ? f.t - took.at : -1;
      const held =
        s >= 0 && s < TAKE_S ? smooth(s / 0.15) * (1 - smooth((s - LET_GO) / (TAKE_S - LET_GO))) : 0;

      // A take holds everything else still.
      const sway = on * (1 - 0.85 * held);
      if (stride) {
        stride.data.set([f.t, ph, sway, turn, on, talk, beat]);
        const a = stride.run(4, 7, 11);
        out.hipsX = a[0]!;
        out.hipsRoll = a[1]!;
        out.spineRoll = a[2]!;
        out.neckRoll = a[3]!;
        out.hipsYaw = a[4]!;
        out.spineYaw = a[5]!;
        out.neckYaw = a[6]!;
        out.legYaw = a[7]!;
        out.spineX = a[8]!;
        out.neckX = a[9]!;
        out.hipsY = a[10]!;
      } else {
        const w = Math.tanh(2.6 * Math.sin(f.t * (0.8 + 0.25 * Math.sin(ph)) + ph)) * sway;
        out.hipsX = w * 0.055;
        out.hipsRoll = -w * 0.08;
        out.spineRoll = w * 0.13;
        out.neckRoll = -w * 0.05;
        out.hipsYaw = turn * 0.2 * on;
        out.spineYaw = turn * 0.3 * on;
        out.neckYaw = -turn * 0.5 * on;
        out.legYaw = -out.hipsYaw;
        out.spineX = (0.12 * talk + 0.06 * beat - 0.05 * (1 - talk)) * sway;
        out.neckX = -0.1 * talk * sway;
        out.hipsY = -0.012 * beat * sway;
      }

      for (const i of [0, 1] as const) {
        const sh = 6 + i * 3;
        // Only a hand with nothing to do: a gesture, a prop or crossed arms keep it.
        const idle =
          !f.armsHeld &&
          !(i && f.holding) &&
          Math.abs(pose[sh] ?? 0) < 0.35 &&
          Math.abs(pose[sh + 1] ?? 0) < 0.35 &&
          Math.abs(pose[sh + 2] ?? 0) < 0.6;
        free[i] = toward(free[i]!, idle ? 1 : 0, 8);
        const g = talk * free[i]! * (i === (side > 0 ? 0 : 1) ? 1 : 0.3) * sway;
        const outward = i ? -1 : 1;
        const a = out.arms[i];
        a[0] = -g * (0.3 + 0.4 * beat);
        a[1] = outward * g * (0.15 + 0.28 * beat);
        a[2] = -g * (0.85 + 0.45 * beat);
      }

      if (held > 0 || (s >= 0 && s < TAKE_S)) {
        const jump = took!.kind === 'jump';
        const dip = jump ? smooth(s / 0.2) * (1 - smooth((s - 0.2) / 0.18)) * on : 0;
        const u = s - (jump ? 0.2 : 0);
        const gone = 1 - smooth((s - LET_GO) / (TAKE_S - LET_GO));
        // Past the mark and back once, then nothing moves until it is let go.
        const up = u <= 0 ? 0 : smooth(u / 0.12) * (1 - Math.exp(-9 * u) * Math.cos(16 * u)) * gone * on;
        const k = jump ? 1 : 0.45;
        out.hipsY += -0.07 * dip - (jump ? 0 : 0.015) * up;
        out.thigh = -0.34 * dip - (jump ? 0 : 0.09) * up;
        out.knee = 0.68 * dip + (jump ? 0 : 0.18) * up;
        out.spineX += 0.22 * dip - (jump ? 0.32 : 0.1) * up;
        out.neckX += 0.3 * dip - (jump ? 0.1 : -0.12) * up;
        for (const i of [0, 1] as const) {
          const a = out.arms[i];
          a[1] += (i ? -1 : 1) * 0.5 * k * up * free[i]!;
          a[2] -= 0.5 * k * up * free[i]!;
        }
      }
      out.legRoll = -out.hipsRoll - out.hipsX / LEG;
      return out;
    },
  };
}
