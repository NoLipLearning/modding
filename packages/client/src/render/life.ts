import { viewPass } from './viewPass';
const tasers = viewPass('tasers', 97);
/**
 * Makes the box people move like people, on screen only (the sim's pose stays the truth for hits):
 *  - poses ease in and out with a spring per joint, and arms move a little ahead of the hips and
 *    knees, so going to hands up, kneeling or prone reads as one fluid motion instead of a snap;
 *  - how far through a stride someone is, and what their arms and back do about it (the feet: `steps.ts`);
 *  - breathing and a slow weight shift from leg to leg while standing;
 *  - someone talking moves with their own voice: the head dips on the loud syllables;
 *  - the head turns to watch whoever they're watching (usually the nearest officer);
 *  - a hit (a bullet that doesn't drop him, a punch) knocks the body back and it wobbles as it
 *    recovers. Worked out from the hit's time, not stepped, so seeking a replay gives the same pose.
 */
import { listenNod } from './attention';
import {
  hangArm,
  limpPose,
  reelPose,
  setOff,
  strideRate,
  TASED,
  tasedShake,
  swing as unswing,
  type Legs,
  type Stride,
} from '@ci/sim';
import type { Folded } from './foldArms';
import type { Gait } from './steps';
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
import { viewPass as stridePass } from './viewPass';
const stride = stridePass('stride', 512);
const N = OMEGA.length;
/** A body that has locked up snaps to the pose: no easing about. */
const LOCKED = 38;

/** An arm with nobody in charge of it: a loose weight on a hinge, driven by how the body moves and turns. */
function flailing() {
  let [ang, vel, wide, wideV, yaw, turn, vf] = [0, 0, 0, 0, 0, 0, 0];
  return {
    /** How far forward (minus) or back it has swung, and how far out from the body. */
    step(dt: number, f: LifeInput, g: Gait, off: number, held: number): [number, number] {
      if (dt <= 0) return [ang, wide];
      const fwd = g.vx * Math.sin(f.yaw) + g.vz * Math.cos(f.yaw);
      const push = Math.max(-14, Math.min(14, (fwd - vf) / dt));
      const spin = Math.max(-9, Math.min(9, wrapAngle(f.yaw - yaw) / dt));
      vf = fwd;
      yaw = f.yaw;
      turn += (spin - turn) * (1 - Math.exp(-12 * dt));
      const free = 1 - 0.8 * held;
      const stride = g.moving ? Math.sin(g.phase + off - 0.6) * (4 + 9 * g.run) : 0;
      const reel = f.reel ? Math.sin(f.t * 8 + off) * 26 * f.reel[1] : 0;
      const n = Math.max(1, Math.ceil(dt * 120));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        vel += ((push * 1.7 + stride + reel) * free - 34 * ang - (1.9 + 7 * held) * vel) * h;
        wideV += ((Math.abs(turn) * 5 + Math.abs(reel) * 0.5) * free - 30 * wide - 2.4 * wideV) * h;
        ang = Math.max(-1.3, Math.min(0.9, ang + vel * h));
        wide += wideV * h;
        if (wide < -0.03) [wide, wideV] = [-0.03, -wideV * 0.3];
      }
      return [ang, wide];
    },
  };
}

export type LifeInput = {
  /** Sim or replay time (seconds). */
  t: number;
  /** Their name in the frame's lists (`suspect:0`, a bystander's id), for `moves.ts`. */
  who?: string | undefined;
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
  /** Seconds since the taser got them: every muscle locked, and shaking (`tased.ts` in the sim). */
  tased?: number;
  /** Knocked off balance: seconds since, and how much of it is left, 1 to 0 (`carHit.ts` in the sim). */
  reel?: readonly [since: number, left: number, blind?: 1];
  /** Hurt by a car: the leg they limp on. */
  limp?: 'L' | 'R';
  /** Shot in these arms: they hang, unless the hand has a job. */
  hurtArms?: Legs | undefined;
  /** The good hand is holding something: it can't grab the hurt arm. */
  handsFull?: boolean;
  /** The stride the sim has already swung into the pose (`Frame`'s `stride`). */
  stride?: Stride;
  listener?: { since: number; personality?: string };
  /** How loud they are speaking right now, 0 (silent) to 3. */
  voice?: number;
  /** The gesture each hand is making (`Frame`'s `fingers`). */
  fingers?: readonly [string | null, string | null];
  /** Arms crossed or wrapped round themselves (`Frame`'s `folded`). */
  folded?: Folded;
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

/** They brace against losing this much speed at once (m/s), and with all their weight at so much more. */
const BRACE = [1.3, 2.6] as const;

/** How briskly a head turns (per second). */
const LOOK = 10;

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
  /** How much they are on the move, and which way and how fast they went a moment ago. */
  let going = 0;
  let slowX = 0;
  let slowZ = 0;
  /** Weight thrown against a stop or a turn back, 0 to 1. */
  let braced = 0;
  const gait: Gait = {
    t: 0,
    fresh: true,
    moving: false,
    vx: 0,
    vz: 0,
    speed: 0,
    phase: (seed % 2) * Math.PI,
    run: 0,
  };
  const still = new Array<number>(N).fill(0);
  /** How far round the head is, how fast it goes, and the shoulders coming after it. */
  let look = 0;
  let lookV = 0;
  let chest = 0;
  /** How fast the whole body turns (rad/s). */
  let round = 0;
  let lastYaw = 0;
  /** How much the head goes ahead of the turn. */
  let leads = 1;
  /** How far each arm has gone limp, left and right. */
  const slack = [0, 0];
  const flail = [flailing(), flailing()] as const;
  /** How far the good hand has got hold of the hurt arm. */
  let grab = 0;
  let clutch: 'holdL' | 'holdR' | undefined;
  let tilt = 0;
  const ph = (seed % 997) * 0.37;

  return {
    gait,
    /** The good hand has hold of the hurt arm (`foldArms.ts` lays it there). */
    get clutch() {
      return clutch;
    },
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
    /** `weighed`: the body's own weight is somebody else's work (`moves.ts`): no wobble, lean or lurch here. */
    apply(posed: readonly number[], f: LifeInput, weighed = false): readonly number[] {
      clutch = undefined;
      let pose = posed;
      if (f.stride) {
        // The sim's own leg and arm swing comes out again: `steps.ts` plants the feet in the same step.
        for (let i = 0; i < N; i++) still[i] = posed[i] ?? 0;
        unswing(still, f.stride, -1);
        pose = still;
      }
      const dt = f.t - lastT;
      gait.t = f.t;
      gait.fresh = false;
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
        speed = slowX = slowZ = going = braced = 0;
        gait.fresh = true;
        gait.moving = false;
        gait.vx = gait.vz = gait.speed = gait.run = 0;
        look = lookV = chest = round = tilt = 0;
        lastYaw = f.yaw;
        return pose === still ? still.slice() : pose;
      }
      lastT = f.t;
      if (dt > 0) {
        const [vx, vz] = [(f.x - lastX) / dt, (f.z - lastZ) / dt];
        const cap = Math.min(1, 7 / Math.max(7, Math.hypot(vx, vz)));
        const k = 1 - Math.exp(-14 * dt);
        gait.vx += (vx * cap - gait.vx) * k;
        gait.vz += (vz * cap - gait.vz) * k;
        speed = Math.hypot(gait.vx, gait.vz);
      }
      lastX = f.x;
      lastZ = f.z;

      // Critically damped springs: ease in, ease out, no overshoot. Stepped with the exact solution,
      // not a plain Euler step, which went unstable (arms whipping about) when a frame covered a lot
      // of time: the replay at 4x speed, or a slow frame.
      const locked = f.tased !== undefined && f.tased < TASED.cycle;
      if (stride) {
        const a = stride.data;
        a.set([N, dt, TOO_FAST, AHEAD]);
        for (let i = 0; i < N; i++) {
          const j = 4 + i * 6;
          a[j] = locked ? LOCKED : OMEGA[i]!;
          a[j + 1] = pose[i] ?? 0;
          a[j + 2] = goal[i]!;
          a[j + 3] = pace[i]!;
          a[j + 4] = pos[i]!;
          a[j + 5] = vel[i]!;
        }
        stride.run(0, 4 + 6 * N, 4 + 6 * N);
        for (let i = 0; i < N; i++) {
          const j = 4 + i * 6;
          goal[i] = a[j + 2]!;
          pace[i] = a[j + 3]!;
          out[i] = pos[i] = a[j + 4]!;
          vel[i] = a[j + 5]!;
        }
      } else
        for (let i = 0; i < N; i++) {
          const w = locked ? LOCKED : OMEGA[i]!;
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

      // The stride: a phase that goes round with the ground covered. The legs themselves are `steps.ts`.
      gait.speed = speed;
      const was = gait.moving;
      gait.moving = speed > (was ? 0.2 : 0.32);
      if (gait.moving) {
        if (!was) gait.phase = f.stride ? f.stride.phase : setOff(gait.phase);
        else gait.phase += dt * strideRate(speed);
        // In step with the legs that get hit.
        if (f.stride)
          gait.phase += wrapAngle(f.stride.phase - gait.phase) * (was ? 1 - Math.exp(-9 * dt) : 1);
      }
      gait.run = Math.min(1, Math.max(0, (speed - 2) / 1.7));
      gait.limp = f.stride?.limp ?? f.limp;
      gait.loose = f.stride?.loose ?? 0;
      going += ((gait.moving ? 1 : 0) - going) * (1 - Math.exp(-8 * dt));

      const upright = !locked && (pose[0] ?? 0) > 0.8 && Math.abs(pose[1] ?? 0) < 0.3;
      const kneels = !locked && (pose[0] ?? 0) > 0.45 && Math.abs(pose[1] ?? 0) < 0.3;
      if (!locked && (pose[0] ?? 0) > 0.3 && Math.abs(pose[1] ?? 0) < 0.6 && going > 0.02) {
        const { run } = gait;
        const k = going * Math.min(1, 0.35 + speed / 1.6);
        const s = Math.sin(gait.phase);
        // Each arm goes with the other side's leg, unless it has something to do.
        const arm = (0.4 + run * 0.4) * k * (f.armsHeld ? 0 : 1);
        for (const i of [0, 1] as const) {
          const [sh, side, el] = [6 + i * 3, 7 + i * 3, i ? 11 : 8];
          const idle = 1 - 0.8 * Math.min(1, Math.max(0, (Math.abs(pose[sh] ?? 0) - 0.3) / 0.5));
          const swings = (i ? s : -s) * arm * idle;
          out[sh]! += swings;
          if (f.armsHeld) continue;
          // Elbows: a relaxed bend walking, a tight pump running (kept if the pose bends them more).
          const bend = -(0.25 + run * 1.05) * k * idle;
          out[el] = Math.min(out[el]!, bend + (pose[el] ?? 0) * 0.3) + Math.min(0, swings) * 0.35;
          out[side]! += (i ? -0.06 : 0.06) * k * idle;
        }
        // Running, the whole body leaves the ground and comes down again.
        out[0]! -= Math.cos(2 * gait.phase) * 0.035 * run * k + 0.05 * run * k;
        // The shoulders turn against the hips (`steps.ts` turns those).
        out[3]! -= s * (0.19 + run * 0.05) * k;
        out[5]! += s * 0.09 * k;
        out[2]! += (0.04 + run * ((pose[2] ?? 0) > 0.2 ? 0.05 : 0.2)) * k;
        // Leans into speeding up and against slowing down, the more so when they turn right back.
        const lean = (gait.vx - slowX) * Math.sin(f.yaw) + (gait.vz - slowZ) * Math.cos(f.yaw);
        out[2]! += dt > 0 && !weighed ? Math.max(-0.26, Math.min(0.16, lean * 0.16)) : 0;
      }
      // Stopping dead or turning back at a run, they sink into their knees over a planted foot, arms out.
      const against =
        -(slowX * (gait.vx - slowX) + slowZ * (gait.vz - slowZ)) / Math.max(0.5, Math.hypot(slowX, slowZ));
      const brace = upright && !weighed ? Math.min(1, Math.max(0, (against - BRACE[0]) / BRACE[1])) : 0;
      braced += (brace - braced) * (1 - Math.exp(-(brace > braced ? 20 : 7) * dt));
      if (braced > 0.01) {
        out[0]! -= 0.1 * braced;
        out[4]! += 0.1 * braced;
        // Unless they are in cuffs, up, or at work.
        if (!f.armsHeld && Math.max(Math.abs(pose[6] ?? 0), Math.abs(pose[9] ?? 0)) < 0.42) {
          out[7]! += 0.45 * braced;
          out[10]! -= 0.45 * braced;
        }
      }
      const late = 1 - Math.exp(-4 * dt);
      slowX += (gait.vx - slowX) * late;
      slowZ += (gait.vz - slowZ) * late;
      if (upright && going < 0.98) {
        // Breathing and a slow shift of weight from foot to foot.
        const still = 1 - going;
        const b = Math.sin(f.t * 1.7 + ph) * still;
        // Stands on one leg for a while, then the other; the free knee goes slack.
        const lean =
          Math.tanh(3 * Math.sin(f.t * 0.31 + ph)) *
          still *
          (Math.abs((pose[12] ?? 0) - (pose[14] ?? 0)) < 0.25 ? 0.13 : 0);
        const [hip, knee] = lean > 0 ? [12, 13] : [14, 15];
        out[hip]! -= Math.abs(lean) / 2;
        out[knee]! += Math.abs(lean);
        out[2]! += b * 0.012;
        out[7]! += b * 0.015;
        out[10]! -= b * 0.015;
        out[3]! += Math.sin(f.t * 0.37 + ph) * 0.05 * still;
        out[4]! += Math.sin(f.t * 0.53 + ph * 2) * 0.03 * still;
        out[8]! += Math.sin(f.t * 0.8 + ph) * 0.04 * still;
        out[11]! += Math.sin(f.t * 0.9 + ph * 3) * 0.04 * still;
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
      if (f.lookAt && !locked && (pose[0] ?? 0) > 0.45) {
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
      if (dt > 0) {
        const spin = Math.max(-9, Math.min(9, wrapAngle(f.yaw - lastYaw) / dt));
        round += (spin - round) * (1 - Math.exp(-12 * dt));
        lastYaw = f.yaw;
        // Sets off gently, gets there, and the shoulders come along behind.
        const e = Math.exp(-LOOK * dt);
        const x = look - want;
        const j = lookV + LOOK * x;
        look = want + (x + j * dt) * e;
        lookV = (lookV - LOOK * j * dt) * e;
        chest += (look - chest) * (1 - Math.exp(-6 * dt));
      }
      tilt += (nod - tilt) * (1 - Math.exp(-5 * dt));
      out[4]! += tilt;
      // Nobody swings their eyes round level: the chin dips on the way.
      out[4]! += Math.min(0.12, Math.abs(lookV) * 0.03);
      out[5]! += look * 0.75;
      out[3]! += chest * 0.25;
      // Turning round with nothing to look at, the head goes first and the body follows.
      // (Eased: with something to look at halfway round, the head was straight again in one picture.)
      leads += ((!f.lookAt && upright ? 1 : 0) - leads) * (1 - Math.exp(-8 * dt));
      out[5]! += Math.max(-0.4, Math.min(0.4, round * 0.07)) * leads;

      if (f.limp && upright && !(weighed && gait.moving))
        limpPose(out, f.limp, gait.moving ? gait.phase : null);
      (['L', 'R'] as const).forEach((side, i) => {
        const hangs = !!f.hurtArms?.includes(side) && (upright || kneels) && !f.armsHeld;
        slack[i]! += ((hangs ? 1 : 0) - slack[i]!) * (1 - Math.exp(-7 * dt));
        if (slack[i]! < 0.01) return;
        hangArm(out, side, slack[i]);
        if (weighed) return;
        // Dead weight: it is thrown about by whatever the body does.
        const [swung, wide] = flail[i]!.step(dt, f, gait, Math.PI * (i ? 0 : 1), grab);
        const at = i ? 9 : 6;
        out[at]! += swung * slack[i]!;
        out[at + 1]! += (i ? -wide : wide) * slack[i]!;
        out[at + 2]! -= Math.max(0, -swung) * 0.9 * slack[i]!;
      });
      // One arm hurt and the other with nothing to do: it holds the hurt one, bent over it.
      const good = f.hurtArms === 'L' ? 9 : 6;
      // Swinging along at a walk is nothing to do; pointing, or up over their head, is.
      const idle = (pose[good] ?? 0) > -1.15;
      const holds = f.hurtArms && f.hurtArms !== 'LR' && upright && idle && !f.armsHeld;
      clutch = holds && !f.handsFull && !f.reel ? (good === 9 ? 'holdL' : 'holdR') : undefined;
      grab += ((clutch ? 1 : 0) - grab) * (1 - Math.exp(-6 * dt));
      if (grab > 0.01) {
        out[2]! += 0.16 * grab;
        out[4]! += 0.14 * grab;
        out[5]! += (good === 9 ? 0.3 : -0.3) * grab;
      }
      if (f.reel && !(weighed && !f.reel[2])) reelPose(out, seed, f.t, f.reel);
      if (locked && tasers) {
        const a = tasers.data;
        a[0] = f.tased!;
        a[1] = seed;
        for (let i = 0; i < 16; i++) a[i + 2] = out[i] ?? 0;
        tasers.run(1, 18, 16);
        for (let i = 0; i < 16; i++) out[i] = a[i]!;
      } else if (locked) tasedShake(out, seed, f.tased!);

      // Hits: knocked the way the blow went, the head snapping a beat behind the chest.
      if (weighed) return out;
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
