import * as THREE from 'three';

/**
 * No joint is anywhere else from one picture to the next. Whatever has the arms changes hands all the time (a
 * stride, a bag, a door handle, a wall in the way), and now and then the new owner wants them somewhere else at
 * once: a medic's arm flicked right over the shoulder for a single picture when they picked something up. A jump
 * like that is taken out of the picture and let back in over a moment. Moving, however fast, is left alone, so
 * nothing lags.
 */
/** A joint that wants to go faster than this (rad/s), and at least this far (rad), jumps. */
const JUMP = 22;
const LEAST = 0.24;
/** How long it then gets for it: the further, the longer (s). */
const SECS = [0.14, 0.3] as const;

type One = {
  /** Where the joint was last told to be, how far off that it was drawn, and what is left of that. */
  want: THREE.Quaternion;
  off: THREE.Quaternion;
  from: number;
  secs: number;
};
const _q = new THREE.Quaternion();
const _none = new THREE.Quaternion();

export function createNoPop(joints: readonly THREE.Object3D[]) {
  const all: One[] = joints.map(() => ({
    want: new THREE.Quaternion(),
    off: new THREE.Quaternion(),
    from: -9,
    secs: 1,
  }));
  let last = -9;
  const left = (o: One, t: number): THREE.Quaternion => {
    const u = (t - o.from) / o.secs;
    if (u < 0 || u >= 1) return _q.identity();
    return _q.copy(o.off).slerp(_none, u * u * (3 - 2 * u));
  };
  return {
    /** Something else has the joints for a while (a ragdoll): only noted, so that what comes next starts there. */
    follow(t: number): void {
      last = t;
      joints.forEach((j, i) => {
        all[i]!.from = -9;
        all[i]!.want.copy(j.quaternion);
      });
    },
    /** Once per picture, when the joints are where the pose and everything after it wants them. */
    apply(t: number): void {
      const dt = t - last;
      const cut = dt < 0 || dt > 0.1;
      joints.forEach((j, i) => {
        const o = all[i]!;
        if (cut) o.from = -9;
        else if (dt > 0) {
          const jump = j.quaternion.angleTo(o.want);
          if (jump > Math.max(LEAST, JUMP * dt)) {
            // Shown last picture: what was wanted then, and what was left over.
            const shown = left(o, last).clone().multiply(o.want);
            o.off.copy(shown).multiply(_q.copy(j.quaternion).invert());
            o.from = last;
            o.secs = Math.min(SECS[1], SECS[0] + 0.07 * jump);
          }
        }
        o.want.copy(j.quaternion);
        j.quaternion.premultiply(left(o, t));
      });
      last = t;
    },
  };
}

/** How fast a limp arm may turn about its own length (rad/s). */
const TWIST = 11;
const Y = new THREE.Vector3(0, 1, 0);
const _u = new THREE.Quaternion();
const _f = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _t = new THREE.Quaternion();

/**
 * A limp arm says where its elbow and hand are; which way round it is turned is worked out from how it bends, and
 * that can go half way round in a picture or two as a straight arm starts to bend. Fading from standing to limp
 * across that swung the forearm through the air on its own. The turn is made to take a moment; the elbow and the
 * hand stay exactly where the ragdoll has them.
 */
export function createTwistEase(arms: readonly { sh: THREE.Object3D; el: THREE.Object3D }[]) {
  const was = arms.map(() => [new THREE.Quaternion(), new THREE.Quaternion()] as const);
  let last = -9;
  const ease = (q: THREE.Quaternion, from: THREE.Quaternion, most: number) => {
    // What is left between them, about the bone itself.
    _r.copy(from).invert().multiply(q);
    let a = 2 * Math.atan2(_r.y, _r.w);
    if (a > Math.PI) a -= 2 * Math.PI;
    if (a < -Math.PI) a += 2 * Math.PI;
    if (Math.abs(a) > most) q.multiply(_t.setFromAxisAngle(Y, Math.sign(a) * most - a));
    from.copy(q);
  };
  return {
    apply(t: number): void {
      const dt = t - last;
      // A jump in time, or asked again about the same moment: exactly what the ragdoll says.
      const cut = dt <= 0 || dt > 0.1;
      last = t;
      arms.forEach(({ sh, el }, i) => {
        const [u, f] = was[i]!;
        _u.copy(sh.quaternion);
        _f.copy(_u).multiply(el.quaternion);
        ease(_u, u, cut ? 9 : TWIST * dt);
        ease(_f, f, cut ? 9 : TWIST * dt);
        sh.quaternion.copy(_u);
        el.quaternion.copy(_u.invert().multiply(_f));
      });
    },
  };
}
