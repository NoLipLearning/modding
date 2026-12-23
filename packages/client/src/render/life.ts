/**
 * Makes the box people move like people, on screen only (the sim's pose stays the truth for hits):
 *  - poses ease in and out with a spring per joint, and arms move a little ahead of the hips and
 *    knees, so going to hands up, kneeling or prone reads as one fluid motion instead of a snap;
 *  - a walk cycle whenever someone moves without the sim's own run cycle;
 *  - breathing and a slow weight shift from leg to leg while standing;
 *  - someone talking moves with their own voice: the head dips on the loud syllables;
 *  - the head turns to watch whoever they're watching (usually the nearest officer);
 *  - a hit (a bullet that doesn't drop him, a punch) knocks the body back and it wobbles as it
 *    recovers. Worked out from the hit's time, not stepped, so seeking a replay gives the same pose.
 */
import { listenNod } from './attention';
import { BODY_SCALE, RIG } from '@ci/sim';
import { wrapAngle } from '@ci/shared';

/** Spring stiffness per pose key (higher = quicker); order matches POSE_KEYS in @ci/sim. */
const OMEGA = [
  8, // hipsY
  8, // hipsRX
  10, // spineX
  10, // spineY
  12, // headX
  12, // headY
  13, // shLx
  13, // shLz
  14, // elL
  13, // shRx
  13, // shRz
  14, // elR
  9, // hipLx
  9, // kneeL
  9, // hipRx
  9, // kneeR
];
const LEG = BODY_SCALE * (RIG.thigh + RIG.shin);
const N = OMEGA.length;

export type LifeInput = {
  /** Sim or replay time (seconds). */
  t: number;
  x: number;
  z: number;
  /** Body yaw, as set on the view's root. */
  yaw: number;
  /** Where to look (world x/z), or null to look straight ahead. */
  lookAt: { x: number; z: number; y?: number; head?: number } | null;
  /** How high their own eyes are, to look up or down at somebody (left out: level). */
  eyes?: number;
  /** The hands are busy (a raised gun, a gurney): walk with the legs only, no arm swing. */
  armsHeld?: boolean;
  listener?: { since: number; personality?: string };
  /** How loud they are speaking right now, 0 (silent) to 3. */
  voice?: number;
  /** The gesture each hand is making (`Frame`'s `fingers`). */
  fingers?: readonly [string | null, string | null];
  /** In a call's conversation: the body acts too (bodyActing.ts). */
  acting?: { off?: boolean; holding?: boolean; take?: { at: number; kind: 'jump' | 'freeze' } };
};

/**
 * A spring alone is always late (a quarter of a second for a hand) and flattens anything quick, like a
 * nod. Aiming it a little ahead, along the way the joint is already going, wins most of that back.
 */
const AHEAD = 0.75;
/** A pose that changes faster than this (radians a second) is a cut or a shock, not a movement: no aiming ahead. */
const TOO_FAST = 11;

/** How long a hit's wobble lasts (seconds). */
const JOLT_FOR = 1.4;
type Jolt = { t: number; k: number; dx: number; dz: number };

/** A hit's wobble at `s` seconds after it: a quick knock, then a few dying swings. */
const swing = (s: number, w: number, lag: number) =>
  s < lag ? 0 : Math.exp(-4.2 * (s - lag)) * Math.sin(w * (s - lag));

export function createLife(seed: number) {
  const jolts: Jolt[] = [];
  const pos = new Array<number>(N).fill(0);
  const vel = new Array<number>(N).fill(0);
  const out = new Array<number>(N).fill(0);
  const goal = new Array<number>(N).fill(0);
  const pace = new Array<number>(N).fill(0);
  let loud = 0;
  let stress = 0;
  let ready = false;
  let lastT = 0;
  let lastX = 0;
  let lastZ = 0;
  let speed = 0;
  let stride = 0;
  let look = 0;
  let tilt = 0;
  const ph = (seed % 997) * 0.37;

  return {
    /** Forget the motion so far (next call snaps to the pose): after a ragdoll or a jump in time. */
    reset() {
      ready = false;
    },
    /**
     * A hit at time `t` of strength `k` (1 is a pistol round), pushing the body along (`dx`, `dz`)
     * in world space. The same hit given twice (a replay rebuilt after a seek) counts once.
     */
    hit(t: number, k: number, dx: number, dz: number) {
      if (jolts.some((j) => j.t === t && j.k === k)) return;
      const l = Math.hypot(dx, dz) || 1;
      jolts.push({ t, k, dx: dx / l, dz: dz / l });
      if (jolts.length > 8) jolts.shift();
    },
    /** The pose to draw this frame, built from the sim's `pose`. */
    apply(pose: readonly number[], f: LifeInput): readonly number[] {
      const dt = f.t - lastT;
      if (!ready || dt < 0 || dt > 0.5) {
        for (let i = 0; i < N; i++) {
          pos[i] = pose[i] ?? 0;
          vel[i] = 0;
          goal[i] = pos[i]!;
          pace[i] = 0;
        }
        loud = stress = 0;
        ready = true;
        lastT = f.t;
        lastX = f.x;
        lastZ = f.z;
        stride = 0;
        speed = 0;
        look = tilt = 0;
        return pose;
      }
      lastT = f.t;
      if (dt > 0) {
        const v = Math.hypot(f.x - lastX, f.z - lastZ) / dt;
        speed += (Math.min(v, 6) - speed) * (1 - Math.exp(-8 * dt));
      }
      lastX = f.x;
      lastZ = f.z;

      // Critically damped springs: ease in, ease out, no overshoot. Stepped with the exact solution,
      // not a plain Euler step, which went unstable (arms whipping about) when a frame covered a lot
      // of time: the replay at 4x speed, or a slow frame.
      for (let i = 0; i < N; i++) {
        const w = OMEGA[i]!;
        const now = pose[i] ?? 0;
        if (dt > 0) {
          const v = (now - goal[i]!) / dt;
          const move = dt < 0.1 && Math.abs(v) < TOO_FAST ? v : 0;
          pace[i]! += (move - pace[i]!) * (1 - Math.exp(-45 * dt));
          goal[i] = now;
        }
        const target = now + (AHEAD * 2 * pace[i]!) / w;
        const x = pos[i]! - target;
        const v = vel[i]!;
        const e = Math.exp(-w * dt);
        const j = v + w * x;
        pos[i] = target + (x + j * dt) * e;
        vel[i] = (v - w * j * dt) * e;
        out[i] = pos[i]!;
      }

      const upright = (pose[0] ?? 0) > 0.8 && Math.abs(pose[1] ?? 0) < 0.3;
      // The sim already swings the legs when someone runs; only add a walk when the legs are still.
      const legsStill = Math.abs((pose[12] ?? 0) - (pose[14] ?? 0)) < 0.25;
      if (upright && legsStill && speed > 0.35) {
        const k = Math.min(1, (speed - 0.35) / 1.2);
        // 0 walking, 1 running: longer, higher strides, bent arms pumping, a lean and a lower body.
        const run = Math.min(1, Math.max(0, (speed - 2.2) / 1.8));
        // Each stance covers twice the ankle reach. Round the turns at toe-off and
        // heel strike, keeping the support foot moving nearly linearly under the hip.
        const reach = LEG * (0.52 + 0.2 * run);
        const strideLen = 4 * reach * Math.max(0.45, k) * (1 + 0.55 * run);
        stride += dt * ((Math.PI * 2 * speed) / strideLen);
        const s = Math.sin(stride);
        const c = Math.cos(stride);
        const travel = (2 / Math.PI) * Math.asin(s * 0.985);
        const angle = Math.asin((travel * reach) / LEG) * k;
        const lean = run * 0.18 * k;
        out[12]! += angle - lean;
        out[14]! -= angle + lean;
        // A knee folds while its leg swings forward (the hip angle falling) and stays nearly straight
        // while it carries the weight. The old cycle had this backwards: legs swung through stiff
        // and buckled while pushing off, which is what made the walk look so wrong.
        const kneeAmp = (0.75 + run * 0.85) * k;
        const lift = (v: number) => (v > 0 ? v * v * (3 - 2 * v) : 0);
        out[13]! += lift(-c) * kneeAmp + 0.08 * k;
        out[15]! += lift(c) * kneeAmp + 0.08 * k;
        if (!f.armsHeld) {
          const arm = (0.38 + run * 0.32) * k;
          out[6]! -= s * arm;
          out[9]! += s * arm;
          // Elbows: a relaxed bend walking, a tight pump running (kept if the pose bends them more).
          const el = -(0.25 + run * 1.05) * k;
          out[8] = Math.min(out[8]!, el + (pose[8] ?? 0) * 0.3);
          out[11] = Math.min(out[11]!, el + (pose[11] ?? 0) * 0.3);
          out[7]! += 0.06 * k;
          out[10]! -= 0.06 * k;
        }
        // Up at mid-stance, down as the feet pass; lower and bouncier running.
        out[0]! += Math.abs(c) * (0.022 + run * 0.03) * k - (0.012 + run * 0.04) * k;
        out[3]! += s * (0.07 + run * 0.05) * k;
        out[2]! += (0.04 + run * ((pose[2] ?? 0) > 0.2 ? 0.05 : 0.22)) * k;
      } else if (upright) {
        // Breathing and a slow shift of weight from foot to foot.
        const b = Math.sin(f.t * 1.7 + ph);
        // Stands on one leg for a while, then the other; the free knee goes slack.
        const lean = Math.tanh(3 * Math.sin(f.t * 0.31 + ph)) * (legsStill ? 0.13 : 0);
        const [hip, knee] = lean > 0 ? [12, 13] : [14, 15];
        out[hip]! -= Math.abs(lean) / 2;
        out[knee]! += Math.abs(lean);
        out[2]! += b * 0.012;
        out[7]! += b * 0.015;
        out[10]! -= b * 0.015;
        out[3]! += Math.sin(f.t * 0.37 + ph) * 0.05;
        out[4]! += Math.sin(f.t * 0.53 + ph * 2) * 0.03;
        out[8]! += Math.sin(f.t * 0.8 + ph) * 0.04;
        out[11]! += Math.sin(f.t * 0.9 + ph * 3) * 0.04;
      }

      // Talking: quick to rise with the voice, slow to fall, so it dips on stresses and rests in pauses.
      const v = Math.min(1, (f.voice ?? 0) / 3);
      loud += (v - loud) * (1 - Math.exp(-(v > loud ? 22 : 7) * dt));
      stress += (loud - stress) * (1 - Math.exp(-2.2 * dt));
      if (loud > 0.01) {
        const beat = loud - stress;
        out[4]! += beat * 0.17;
        out[2]! += beat * 0.05;
        out[5]! += stress * 0.09 * Math.sin(f.t * 1.9 + ph);
        if ((pose[0] ?? 0) > 0.45 && !f.armsHeld) {
          out[8]! -= Math.max(0, beat) * 0.14;
          out[11]! -= Math.max(0, beat) * 0.2;
        }
      }

      if (f.listener && speed < 0.35 && (pose[0] ?? 0) > 0.45 && !f.armsHeld) {
        const nod = listenNod(f.t - f.listener.since, f.listener.personality);
        out[4]! += nod;
        out[2]! += nod * 0.18;
      }

      // Head (and a little of the chest) turns to watch the target.
      let want = 0;
      let nod = 0;
      if (f.lookAt && (pose[0] ?? 0) > 0.45) {
        const dx = f.lookAt.x - f.x;
        const dz = f.lookAt.z - f.z;
        if (dx * dx + dz * dz < 14 * 14) {
          const rel = wrapAngle(Math.atan2(dx, dz) - f.yaw);
          const head = f.lookAt.head ?? 1;
          if (Math.abs(rel) < 2.2) want = Math.max(-1.1, Math.min(1.1, rel)) * head;
          // Down at somebody on the ground, up at somebody standing over them.
          if (Math.abs(rel) < 1.6 && f.lookAt.y !== undefined && f.eyes !== undefined)
            nod =
              Math.max(-0.4, Math.min(0.5, 0.7 * Math.atan2(f.eyes - f.lookAt.y, Math.hypot(dx, dz)))) * head;
        }
      }
      look += (want - look) * (1 - Math.exp(-5 * dt));
      tilt += (nod - tilt) * (1 - Math.exp(-5 * dt));
      out[4]! += tilt;
      out[5]! += look * 0.75;
      out[3]! += look * 0.25;

      // Hits: knocked the way the blow went, the head snapping a beat behind the chest.
      const sy = Math.sin(f.yaw);
      const cy = Math.cos(f.yaw);
      for (const j of jolts) {
        const s = f.t - j.t;
        if (s < 0 || s > JOLT_FOR) continue;
        const fb = (j.dx * sy + j.dz * cy) * j.k;
        const side = (j.dx * cy - j.dz * sy) * j.k;
        const a = swing(s, 15, 0);
        const b = swing(s, 13, 0.05);
        out[2]! += fb * a * 0.45;
        out[1]! += fb * a * 0.12;
        out[4]! += fb * b * 0.7;
        out[3]! += side * a * 0.4;
        out[5]! += side * b * 0.5;
        // Arms fling out, and the knees give a little.
        const fling = Math.abs(a) * j.k;
        out[7]! += fling * 0.5;
        out[10]! -= fling * 0.5;
        out[6]! -= fling * 0.3;
        out[9]! -= fling * 0.3;
        if (upright) out[0]! -= fling * 0.06;
      }
      return out;
    },
  };
}
export type Life = ReturnType<typeof createLife>;
