import { viewPass } from './viewPass';
const stride = viewPass('stride', 512);
/**
 * Feet that stand on the ground. A foot that is down stays exactly where it landed, whatever the body
 * above it does; the leg bends to reach it. Then it lifts, swings through and lands where the body is
 * going to be. It works for any way of moving (forwards, back, sideways, turning on the spot, a shove)
 * because it only looks at where the body is and how fast it goes. On screen only, like `life.ts`.
 *
 *  - on the move, the stride's phase says which foot is down (the sim's own phase when it has one, so the
 *    legs that are drawn are where the legs that get hit are);
 *  - standing, a foot takes one step when the body has drifted or turned too far from it;
 *  - kneeling, sitting and lying the pose has the legs, and the feet only keep out of the floor.
 */
import * as THREE from 'three';
import { BODY_SCALE, groundShare, RIG, strideLength } from '@ci/sim';
import { wrapAngle } from '@ci/shared';
import { groundY } from './terrain';

/** Sole to ankle, and knee to ankle (rig units): where the foot bends (`ANKLE_Y` in sculpt/body.ts). */
export const ANKLE_H = 0.0856;
export const SHIN = 0.205;
const THIGH = RIG.thigh;
const REACH = (THIGH + SHIN) * 0.998;
/** People are drawn this much higher than their pose while they stand: their shoes used to be in the floor. */
const RAISE = 0.026;
/** The ball of the foot in front of the ankle, and the back of the heel behind it. */
const BALL = 0.2;
const HEEL = -0.1;
const TIP = 0.27;
/** A standing foot is moved when it is this far (metres) or this much turned from where it belongs. */
const OFF = 0.07;
const TURNED = 0.42;
/** A foot is never further off to the side of its hip than this (share of the leg): past it, it is dragged along. */
const SPLITS = 0.95;
const TOE_OUT = 0.13;
/** Going up or down by itself this fast (m/s), not with the slope: a hop, and in the air the feet come along. */
const HOP = 0.35;
/** A foot in the air goes no faster than this (m/s) and so much more per m/s of the body: turning back, it leapt. */
const SWING = [5, 2.2] as const;
/** How a foot hangs when nothing holds it. */
const HANG = 0.2;
/** A foot in the air is never nearer than this under the hip, and gently kept from getting there (rig units). */
const TUCK = 0.11;

/** How they are moving, worked out by `life.ts`. */
export type Gait = {
  t: number;
  /** Set when time jumped: stand them there afresh. */
  fresh: boolean;
  moving: boolean;
  /** Smoothed velocity in the world, and its size. */
  vx: number;
  vz: number;
  speed: number;
  /** 0 is the left foot down right under them; it goes up by 2 pi a stride. */
  phase: number;
  /** 0 walking, 1 running. */
  run: number;
  limp?: string;
  /** How unsteady they are, 0 to 1: the feet land wide and uneven, and the hips roll. */
  loose?: number;
};

type Foot = {
  /** Where it stands or is over: the spot under the ankle (world), and which way it points. */
  x: number;
  z: number;
  yaw: number;
  /** In the air: how far through (0 to 1), and where it came from. */
  s: number;
  fx: number;
  fz: number;
  fyaw: number;
  pitch0: number;
  /** How long this one step takes when it isn't part of a stride. */
  dur: number;
  pitch: number;
  /** 1 while the ground has it, 0 while the pose does. */
  hold: number;
  /** Extra bend of the knee while the foot turns over. */
  kick: number;
  /** How far ahead of where it belongs the step in progress lands. */
  far: number;
  /** How far out to the side it lands (someone who can barely stay up). */
  wide: number;
};

export type LegJoints = { hip: THREE.Object3D; knee: THREE.Object3D };
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

const _h = new THREE.Vector3();
const _a = new THREE.Vector3();
const _k = new THREE.Vector3();
const _d = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _side = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _was = new THREE.Quaternion();
const _from = new THREE.Quaternion();
const _hq = new THREE.Quaternion();
const _e = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0);

/** Where the ankle is over a foot on the ground turned up by `pitch` (heel up when positive): [up, forward]. */
function ankleOver(pitch: number): [number, number] {
  const p = pitch >= 0 ? BALL : HEEL;
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  return [ANKLE_H * c + p * s, p + ANKLE_H * s - p * c];
}

/** How far out the step that starts now lands (metres): most a little, now and then one a long way. */
function wideStep(phase: number, i: number): number {
  const n = Math.sin(Math.round(phase / Math.PI) * 12.9898 + i * 4.1) * 43758.5453;
  const luck = n - Math.floor(n);
  return luck > 0.72 ? 0.24 : 0.14 * luck;
}

export type Rest = { y: number; z: number; pitch: number; hold: number };

export function createSteps() {
  const feet: Foot[] = [0, 1].map(() => ({
    x: 0,
    z: 0,
    yaw: 0,
    s: -1,
    fx: 0,
    fz: 0,
    fyaw: 0,
    pitch0: 0,
    dur: 0.3,
    pitch: 0,
    hold: 0,
    kick: 0,
    far: 0,
    wide: 0,
  }));
  /** How each foot sits on its shin. */
  const ankles = [new THREE.Quaternion(), new THREE.Quaternion()] as const;
  /**
   * Bends a foot only as far as it takes to keep it out of the floor, the way it was already going, and no
   * faster than `most` radians: a foot turns, it doesn't snap round.
   */
  const clear = (i: number, was: THREE.Quaternion, ankleY: number, pitch: number, most: number) => {
    const a = ankles[i as 0 | 1];
    const bendOf = (q: THREE.Quaternion) => 2 * Math.atan2(q.x, q.w);
    const now = bendOf(a);
    const old = bendOf(was);
    const to = under(ankleY, pitch, now) >= 0 ? now : toeRoom(ankleY, pitch, old);
    a.multiply(_q2.setFromAxisAngle(X, to - now));
    const far = a.angleTo(was);
    if (far > most) a.copy(_from.copy(was).slerp(a, most / far));
  };
  const rest: Rest[] = [0, 1].map(() => ({ y: 0, z: 0, pitch: 0, hold: 0 }));
  let ready = false;
  let last = 0;
  let lastPhase = 0;
  let lx = 0;
  let lz = 0;
  let lh = 0;
  let lyaw = 0;
  let drop = 0;
  let going = 0;

  return {
    ankles,
    /** For tests and the measuring page: where each foot is. */
    feet: feet as readonly Readonly<Foot>[],
    reset() {
      ready = false;
    },
    /**
     * Where the pose alone would put the feet. Call it when the pose is set, before anything sways the hips.
     */
    pose(hips: THREE.Object3D, legs: readonly LegJoints[]) {
      const a = hips.rotation.x;
      const hy = hips.position.y + Math.cos(a) * RIG.hipY;
      const hz = Math.sin(a) * RIG.hipY;
      legs.forEach((l, i) => {
        const b = a + l.hip.rotation.x;
        const c = b + l.knee.rotation.x;
        const r = rest[i]!;
        r.y = hy - Math.cos(b) * THIGH - Math.cos(c) * SHIN;
        r.z = hz - Math.sin(b) * THIGH - Math.sin(c) * SHIN;
        r.pitch = c;
        // The right leg lets go of the ground first: people go down on one knee, then the other.
        const from = i ? 0.6 : 0.85;
        const seated = legs.every((g) => g.hip.rotation.x < -1.05);
        r.hold = seated
          ? 0
          : (1 - smooth((Math.abs(c) - from) / 0.4)) * (1 - smooth((r.y + 0.03 - ANKLE_H - 0.07) / 0.1));
      });
    },
    /** Moves the legs (and lowers the hips to what they can reach). The root and hips are already placed. */
    apply(root: THREE.Object3D, hips: THREE.Object3D, legs: readonly LegJoints[], g: Gait): void {
      const yaw = root.rotation.y;
      const sy = Math.sin(yaw);
      const cy = Math.cos(yaw);
      const { x: rx, z: rz } = root.position;
      let dt = g.t - last;
      const jumped = Math.hypot(rx - lx, rz - lz) > 0.6 + g.speed * Math.max(0, dt) * 2;
      const fresh = !ready || g.fresh || dt < 0 || dt > 0.5 || jumped;
      if (fresh) dt = 0;
      // Stepping down out of the ambulance: feet nailed to the spot under the seat pulled the legs into splits.
      const high = root.position.y - groundY(rx, rz);
      if (!fresh && dt > 0 && Math.abs(high - lh) > HOP * dt) {
        const [s, c] = [Math.sin(yaw - lyaw), Math.cos(yaw - lyaw)];
        for (const f of feet) {
          const [ox, oz] = [f.x - lx, f.z - lz];
          f.x = rx + ox * c + oz * s;
          f.z = rz - ox * s + oz * c;
          f.yaw = wrapAngle(f.yaw + yaw - lyaw);
        }
      }
      lh = high;
      lyaw = yaw;
      ready = true;
      last = g.t;
      lx = rx;
      lz = rz;
      const dPhase = fresh ? 0 : Math.max(0, g.phase - lastPhase);
      lastPhase = g.phase;
      going += ((g.moving ? 1 : 0) - going) * (1 - Math.exp(-9 * dt));

      // How far one foot travels while it is down, and where it lands in front of where it belongs.
      const share = groundShare(g.speed);
      const across = g.speed > 0.05 ? Math.abs(g.vx * cy - g.vz * sy) / g.speed : 0;
      /** 1 going the way they face, -1 backing off: only a step forwards rolls from heel to toe. */
      const facing = g.speed > 0.05 ? (g.vx * sy + g.vz * cy) / g.speed : 1;
      const roll = mix(1, Math.max(0, facing), going);
      const travel = strideLength(g.speed) * share * (1 - 0.35 * across);
      const [ux, uz] = g.speed > 0.05 ? [g.vx / g.speed, g.vz / g.speed] : [0, 0];
      const rate = (2 * Math.PI * g.speed) / strideLength(g.speed);

      const home = (i: number, dx: number, dz: number): [number, number] => {
        const side = (i ? -1 : 1) * (RIG.hipX - 0.012 * g.run) * BODY_SCALE;
        const fz = rest[i]!.z * BODY_SCALE;
        return [rx + side * cy + fz * sy + dx, rz - side * sy + fz * cy + dz];
      };
      const lift = (f: Foot, dur: number) => {
        f.s = 0;
        f.far = 0;
        f.fx = f.x;
        f.fz = f.z;
        f.fyaw = f.yaw;
        f.pitch0 = f.pitch;
        f.dur = dur;
      };
      const toeOut = (i: number) => yaw + (i ? -1 : 1) * TOE_OUT * (1 - 0.6 * going);

      feet.forEach((f, i) => {
        const r = rest[i]!;
        const other = feet[1 - i]!;
        if (fresh) {
          const back = g.moving ? 0.5 * travel * Math.sin(g.phase + i * Math.PI) : 0;
          [f.x, f.z] = home(i, -ux * back, -uz * back);
          f.yaw = toeOut(i);
          f.s = -1;
          f.pitch = 0;
          f.hold = r.hold;
          return;
        }
        // Up off the knees the foot comes to the ground gently; going down it is let go the same way.
        f.hold += Math.max(-7 * dt, Math.min((g.moving ? 12 : 5) * dt, r.hold - f.hold));
        if (f.hold < 0.02) {
          [f.x, f.z] = home(i, 0, 0);
          f.yaw = toeOut(i);
          f.s = -1;
          f.pitch = 0;
          return;
        }
        const sore = g.limp?.includes(i ? 'R' : 'L') ? 0.65 : 1;
        const down = Math.PI * share * sore;
        // -pi to pi, 0 when it is down right under them.
        const at = wrapAngle(g.phase + i * Math.PI);
        const swing = 2 * (Math.PI - down);
        /** How much of the swing is still to go. */
        const left = at > down ? 2 * Math.PI - down - at : at < -down ? -down - at : 0;
        if (g.moving && f.s < 0 && left > 0.3 * swing) {
          // Never both feet off the ground at a walk.
          if (g.run > 0.1 || other.s < 0 || other.s > 0.85) lift(f, 0);
        } else if (!g.moving && f.s < 0 && other.s < 0) {
          const [hx, hz] = home(i, 0, 0);
          const [ox, oz] = home(1 - i, 0, 0);
          const off = Math.max(
            Math.hypot(hx - f.x, hz - f.z) / OFF,
            Math.abs(wrapAngle(toeOut(i) - f.yaw)) / TURNED,
          );
          const its = Math.max(
            Math.hypot(ox - other.x, oz - other.z) / OFF,
            Math.abs(wrapAngle(toeOut(1 - i) - other.yaw)) / TURNED,
          );
          if (off > 1 && off >= its) lift(f, 0.3 - 0.08 * clamp01(off - 1.5));
        }
        if (f.s >= 0) {
          const before = f.s;
          if (g.moving && left > 0) f.s += (1 - f.s) * Math.min(1, dPhase / (left + dPhase));
          else f.s += dt / (f.dur || Math.max(0.12, (0.3 * swing) / Math.max(4, rate)));
          const more =
            g.moving && left > 0 ? left / Math.max(rate, 0.5) : Math.max(0, 1 - f.s) * (f.dur || 0.2);
          // Someone who stops with a foot in the air still puts it down about where it was going.
          f.far = g.moving ? 0.5 * travel * sore : f.far * Math.exp(-6 * dt);
          if (before === 0) f.wide = g.loose && g.moving ? g.loose * wideStep(g.phase, i) : 0;
          const ahead = f.far + g.speed * more;
          let [hx, hz] = home(i, ux * ahead, uz * ahead);
          // Going sideways the feet meet, they don't cross.
          const o = (hx - rx - ux * g.speed * more) * cy - (hz - rz - uz * g.speed * more) * sy;
          const min = 0.055 * BODY_SCALE;
          const push = i ? Math.min(0, -min - o) : Math.max(0, min - o);
          const out = push + (i ? -1 : 1) * f.wide;
          hx += out * cy;
          hz -= out * sy;
          // Toward where it lands from wherever it is now: the landing spot may still move.
          const was = smooth(before);
          const now = smooth(f.s);
          const part = was < 1 ? (now - was) / (1 - was) : 1;
          const leap = Math.hypot(hx - f.x, hz - f.z) * part;
          const go = part * Math.min(1, ((SWING[0] + SWING[1] * g.speed) * dt) / Math.max(leap, 1e-6));
          f.x += (hx - f.x) * go;
          f.z += (hz - f.z) * go;
          f.yaw += wrapAngle(toeOut(i) - f.yaw) * part;
          if (f.s >= 0.999) f.s = -1;
        }
        // The foot itself: heel up as it pushes off, toes up as it comes down.
        let want = 0;
        if (f.s >= 0) {
          const kick = mix(0.35 + 0.35 * going * roll - 0.1 * (1 - roll), 1.15, g.run * roll) * sore;
          const land = going * mix(-0.3, -0.05, g.run) * sore * mix(-0.5, 1, roll);
          want =
            f.s < 0.35
              ? mix(f.pitch0, Math.max(kick, f.pitch0), smooth(f.s / 0.35))
              : mix(Math.max(kick, f.pitch0), land, smooth((f.s - 0.35) / 0.5));
          f.pitch = want;
        } else {
          if (g.moving && at > 0)
            want =
              mix(0.55, 0.7, g.run) *
              smooth((at / down - 0.35) / 0.65) *
              sore *
              mix(0.3, 1, roll) *
              clamp01(g.speed / 0.9);
          f.pitch += (want - f.pitch) * (1 - Math.exp(-(want > f.pitch ? 30 : 22) * dt));
        }
        // Turned back in the middle of a stride, the foot stayed where it was and the leg went out level.
        const px = rx + (i ? -1 : 1) * RIG.hipX * BODY_SCALE * cy;
        const pz = rz - (i ? -1 : 1) * RIG.hipX * BODY_SCALE * sy;
        const off = Math.hypot(f.x - px, f.z - pz);
        // In line with where they are going it is a long stride, which a runner's is.
        const along = Math.abs((f.x - px) * ux + (f.z - pz) * uz) / Math.max(off, 1e-6);
        const most = (SPLITS + 0.5 * smooth((along - 0.88) / 0.1)) * REACH * BODY_SCALE;
        if (off > most) {
          f.x = px + ((f.x - px) * most) / off;
          f.z = pz + ((f.z - pz) * most) / off;
        }
      });

      // The hips ride over the foot that carries them, and give a little at the waist.
      const s = Math.sin(g.phase) * going;
      const c = Math.cos(g.phase) * going;
      const up = Math.max(feet[0]!.hold, feet[1]!.hold);
      const loose = g.loose ?? 0;
      hips.position.x += c * (0.012 * (1 - 0.5 * g.run) + 0.05 * loose) * up;
      hips.position.y += RAISE * up;
      hips.rotation.y += s * 0.1 * up;
      hips.rotation.z += c * (mix(0.045, 0.025, g.run) + 0.13 * loose) * up;
      _hq.setFromEuler(hips.rotation);

      // Where each ankle goes, in the root's own space (rig units).
      const goal = feet.map((f, i) => {
        const wx = (f.x - rx) / BODY_SCALE;
        const wz = (f.z - rz) / BODY_SCALE;
        if (stride) {
          const fy = wrapAngle(f.yaw - yaw);
          stride.data.set([
            wx,
            wz,
            cy,
            sy,
            f.pitch,
            fy,
            f.s,
            going,
            g.run,
            g.limp?.includes(i ? 'R' : 'L') ? 0.5 : 1,
            ANKLE_H,
            BALL,
            HEEL,
            TIP,
          ]);
          const d = stride.run(1, 14, 3);
          return { x: d[0]!, y: d[1]!, z: d[2]!, fy };
        }
        const [h, z] = ankleOver(f.pitch);
        const fy = wrapAngle(f.yaw - yaw);
        const arc = f.s >= 0 ? Math.sin(Math.PI * Math.pow(f.s, 0.8)) : 0;
        const sore = g.limp?.includes(i ? 'R' : 'L') ? 0.5 : 1;
        const high = arc * mix(0.035 + 0.02 * going, 0.1, g.run) * sore;
        return {
          x: wx * cy - wz * sy + z * Math.sin(fy),
          // In the air the whole shoe clears the ground, toes and all.
          y:
            Math.max(h, mix(h, ANKLE_H * Math.cos(f.pitch) + TIP * Math.max(0, Math.sin(f.pitch)), arc)) +
            high,
          z: wx * sy + wz * cy + z * Math.cos(fy),
          fy,
        };
      });
      const hipAt = (i: number, out: THREE.Vector3) =>
        out
          .set((i ? -1 : 1) * RIG.hipX, RIG.hipY, 0)
          .applyQuaternion(_hq)
          .add(hips.position);
      // Down to what the standing legs can reach: at once when they need it, and slowly up again.
      let need = 0;
      feet.forEach((f, i) => {
        if (f.s >= 0 || f.hold < 0.5) return;
        hipAt(i, _h);
        const far = Math.hypot(goal[i]!.x - _h.x, goal[i]!.z - _h.z);
        const most = goal[i]!.y + Math.sqrt(Math.max(0.01, REACH * REACH - far * far));
        need = Math.max(need, (_h.y - most) * smooth((f.hold - 0.5) * 2));
      });
      need = Math.min(0.14, need);
      // While walking they stay nearly that low and the knees give instead, or the head would bob.
      const rise = mix(14, mix(0.8, 9, g.run ** 3), going * (1 - loose));
      drop = fresh || need > drop ? need : drop + (need - drop) * (1 - Math.exp(-rise * dt));
      hips.position.y -= drop;

      feet.forEach((f, i) => {
        const leg = legs[i]!;
        const w = smooth(f.hold);
        const to = goal[i]!;
        const ankle = ankles[i as 0 | 1];
        _was.copy(ankle);
        hipAt(i, _h);
        if (w > 0) {
          // The knee points where the foot does (half way: the hip takes the rest).
          _q.copy(_hq).multiply(leg.hip.quaternion);
          _k.set(0, -THIGH, 0).applyQuaternion(_q).add(_h);
          _q2.setFromAxisAngle(X, leg.knee.rotation.x);
          _a.set(0, -SHIN, 0).applyQuaternion(_q2.premultiply(_q)).add(_k);
          _pole.set(0, 0, 1).applyQuaternion(_q);
          _d.set(Math.sin(to.fy * 0.6), 0.15, Math.cos(to.fy * 0.6));
          _side.set(1, 0, 0).applyQuaternion(_q);
          _pole.lerp(_d, w);
          _side.lerp(_d.set(Math.cos(to.fy * 0.6), 0, -Math.sin(to.fy * 0.6)), w);
          _a.lerp(_d.set(to.x, to.y, to.z), w);
          // A foot swinging through stays below the hip it hangs from: level with it (a runner bent low) the
          // leg had no way to point, and spun round.
          const room = _h.y - TUCK - _a.y;
          if (f.s >= 0 && room < TUCK) _a.y = _h.y - TUCK - TUCK * Math.exp(room / TUCK - 1);
          _d.subVectors(_a, _h);
          let len = _d.length();
          if (len > REACH) {
            _d.multiplyScalar(REACH / len);
            len = REACH;
          }
          len = Math.max(0.08, len);
          _y.copy(_d).normalize();
          // Bend plane: across it is the axis the knee turns on. With the heel up behind them the foot is right
          // opposite where the knee points, which says nothing about sideways: there the hip's own axis has it
          // (without that a runner's thigh went out sideways and over the top).
          _x.crossVectors(_pole, _y).divideScalar(_pole.length());
          _side.addScaledVector(_y, -_side.dot(_y)).normalize();
          const sure = smooth((_x.dot(_side) - 0.2) / 0.4);
          _x.normalize()
            .multiplyScalar(sure)
            .addScaledVector(_side, 1 - sure)
            .normalize();
          if (stride) stride.data.set([len, THIGH, SHIN]);
          const angles = stride?.run(2, 3, 2);
          const cosHip = (len * len + THIGH * THIGH - SHIN * SHIN) / (2 * len * THIGH);
          const cosKnee = (len * len - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN);
          const hipTurn = angles?.[0] ?? Math.acos(Math.max(-1, Math.min(1, cosHip)));
          const bend = angles?.[1] ?? Math.acos(Math.max(-1, Math.min(1, cosKnee)));
          _y.negate().applyAxisAngle(_x, -hipTurn); // up the thigh
          _z.crossVectors(_x, _y);
          _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
          leg.hip.quaternion.copy(_q2.copy(_hq).invert().multiply(_q));
          leg.knee.rotation.set(bend, 0, 0);
          _q.multiply(_q2.setFromAxisAngle(X, bend)); // the shin
          _q2.setFromEuler(_e.set(f.pitch, to.fy, 0, 'YXZ'));
          ankle.copy(_q.invert().multiply(_q2));
        }
        // Fast enough for a sprint, too slow to be seen snapping when the ground takes a foot back.
        const far = ankle.angleTo(_was);
        if (!fresh && far > 30 * dt) ankle.copy(_from.copy(_was).slerp(ankle, (30 * dt) / far));
        if (w >= 1) {
          // Back on the ground: what is left of the shin coming up goes back down.
          f.kick = f.kick < 0.01 ? 0 : f.kick * Math.exp(-16 * dt);
          leg.knee.rotation.x += f.kick;
        } else {
          // The pose has this leg: the toes point away from the floor instead of going through it.
          _q.copy(_hq).multiply(leg.hip.quaternion);
          _k.set(0, -THIGH, 0).applyQuaternion(_q).add(_h);
          _q.multiply(_q2.setFromAxisAngle(X, leg.knee.rotation.x));
          _a.set(0, -SHIN, 0).applyQuaternion(_q).add(_k);
          _y.set(0, 1, 0).applyQuaternion(_q);
          // Toward hanging loose, as far as the ground has let go of it: a foot turns, it doesn't snap round.
          if (w <= 0) ankle.identity();
          ankle.slerp(_q2.setFromAxisAngle(X, HANG), 1 - w);
          if (!fresh) ankle.copy(_from.copy(_was).slerp(ankle, 1 - Math.exp(-16 * dt)));
          const pitch = Math.atan2(-_z.set(0, 0, 1).applyQuaternion(_q).y, _y.y);
          clear(i, _was, _a.y, pitch, fresh ? 9 : 17 * dt);
          // On its way from the ground to lying behind the knee (or back) the foot has to turn over, and there
          // is no room for that under the ankle: the shin comes up off the floor to let it through.
          const passing = w > 0 ? 0.9 * (1 - w) * smooth((rest[i]!.pitch - 0.4) / 0.5) : 0;
          const more = Math.max(passing, heelUp(_a.y, pitch, 2 * Math.atan2(ankle.x, ankle.w)));
          f.kick =
            more > f.kick
              ? Math.min(more, f.kick + 13 * dt)
              : f.kick + (more - f.kick) * (1 - Math.exp(-10 * dt));
          leg.knee.rotation.x += f.kick;
        }
      });
    },
    /** While a fallen body has the legs: loose ankles, clear of the floor (`y` and `pitch` of each shin). */
    loose(i: 0 | 1, ankleY: number, pitch: number, k: number) {
      _was.copy(ankles[i]);
      ankles[i].slerp(_q2.setFromAxisAngle(X, HANG), k);
      clear(i, _was, ankleY, pitch, k);
    },
  };
}
export type Steps = ReturnType<typeof createSteps>;

/** How far the lowest of the toes and the heel is above the floor, bent this much (toes down is positive). */
function under(ankleY: number, pitch: number, bend: number): number {
  const s = Math.sin(pitch + bend);
  return ankleY - ANKLE_H * Math.cos(pitch + bend) - Math.max(TIP * s, HEEL * s);
}
/** How much further the knee bends to bring a foot that is in the floor out of it (0 when that is no help). */
function heelUp(ankleY: number, pitch: number, bend: number): number {
  let best = 0;
  let most = under(ankleY, pitch, bend);
  for (let k = 0.05; k < 1.3 && most < -0.005; k += 0.05) {
    const v = under(ankleY + SHIN * (Math.cos(pitch) - Math.cos(pitch + k)), pitch + k, bend);
    if (v > most + 0.002) [most, best] = [v, k];
  }
  return best;
}
/** The bend nearest to `now` that has the whole foot above the floor, or as near as an ankle goes. */
function toeRoom(ankleY: number, pitch: number, now: number): number {
  const from = Math.max(-0.7, Math.min(1.5, now));
  let best = from;
  let most = under(ankleY, pitch, best);
  if (most >= 0) return best;
  for (let d = 0.04; d < 2.2; d += 0.04)
    for (const b of [from + d, from - d]) {
      if (b > 1.5 || b < -0.7) continue;
      const v = under(ankleY, pitch, b);
      if (v >= 0) return b;
      if (v > most + 0.002) [most, best] = [v, b];
    }
  return best;
}
