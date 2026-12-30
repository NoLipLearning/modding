import { viewPass } from './viewPass';
const stride = viewPass('stride', 512);
/**
 * Feet on a slope. `steps.ts` works out where the feet go as if the ground were as level as it is right under the
 * body, so sideways or up a steep little hill one shoe hung in the air and the other was in the ground (Dec 26). This
 * comes after it: each foot goes up or down to its own ground and tilts with it, and the hips come down as far as the
 * lower leg needs. Where the ground is level nothing is touched. On screen only.
 */
import * as THREE from 'three';
import { BODY_SCALE, RIG } from '@ci/sim';
import { SHIN, type LegJoints } from './steps';
import { groundY } from './terrain';

const THIGH = RIG.thigh;
const REACH = (THIGH + SHIN) * 0.998;
/** The slope under a shoe is taken from this far each side of its middle (m). */
const SPAN = 0.12;
/** The most a foot tilts (radians). */
const TILT = 0.7;
/** The most the hips come down for a foot (rig units): standing, and on the move, or a long stride has them squatting. */
const LOWEST = 0.2;
const MOVING = 0.06;
/** Ground that is further up or down than this for how far away it is (m a metre) is an edge, not a slope. */
const CLIFF = 1;

/** Where a foot is (world), and how much the ground has it (`steps.ts`). */
type Stood = { readonly x: number; readonly z: number; readonly hold: number };

const UP = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const _n = new THREE.Vector3();
const _h = new THREE.Vector3();
const _s = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const smooth = (v: number) => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};

export function createHillFeet() {
  /** The ankles as `steps.ts` left them: it goes on from those, not from the tilted ones. */
  const level = [new THREE.Quaternion(), new THREE.Quaternion()] as const;
  const goal = [0, 1].map(() => ({ at: new THREE.Vector3(), tilt: new THREE.Quaternion() }));
  let tilted = false;
  let drop = 0;
  let last = -9;
  let lx = 0;
  let lz = 0;
  /** 0 standing, 1 on the move. */
  let going = 0;
  return {
    /** Before the next steps are worked out. */
    undo(ankles: readonly THREE.Quaternion[]): void {
      if (tilted) ankles.forEach((a, i) => a.copy(level[i as 0 | 1]));
      tilted = false;
    },
    /** They fell, or sit somewhere: nothing is left of the slope. */
    reset(): void {
      tilted = false;
      drop = 0;
      last = -9;
    },
    /** After the steps: the root is placed and stands upright, and the legs are set. */
    apply(
      root: THREE.Object3D,
      hips: THREE.Object3D,
      legs: readonly LegJoints[],
      ankles: readonly THREE.Quaternion[],
      feet: readonly Stood[],
      t: number,
    ): void {
      const dt = t - last;
      last = t;
      const fresh = dt < 0 || dt > 0.5;
      const { x: rx, y: ry, z: rz } = root.position;
      const speed = fresh || !dt ? 0 : Math.hypot(rx - lx, rz - lz) / dt;
      going = fresh ? 0 : going + (smooth(speed / 0.6) - going) * (1 - Math.exp(-7 * dt));
      [lx, lz] = [rx, rz];
      const here = groundY(rx, rz);
      // On both feet, and on the ground: not on a car, on a step or in the air.
      const on =
        smooth(Math.min(feet[0]!.hold, feet[1]!.hold)) * (1 - smooth((Math.abs(ry - here) - 0.04) / 0.1));
      const sy = Math.sin(root.rotation.y);
      const cy = Math.cos(root.rotation.y);
      let sloped = false;
      const rise = feet.map((f, i) => {
        const g = goal[i]!;
        g.tilt.identity();
        if (!on) return 0;
        const up = groundY(f.x, f.z) - here;
        const gx = groundY(f.x - SPAN, f.z) - groundY(f.x + SPAN, f.z);
        const gz = groundY(f.x, f.z - SPAN) - groundY(f.x, f.z + SPAN);
        if (!up && !gx && !gz) return 0;
        const far = Math.hypot(f.x - rx, f.z - rz);
        if (stride) {
          stride.data.set([up, gx, gz, far, on, CLIFF, cy, sy, SPAN, TILT, BODY_SCALE]);
          const a = stride.run(3, 11, 5);
          if (!a[3]) return 0;
          sloped = true;
          _n.fromArray(a);
          _q.setFromUnitVectors(UP, _n);
          g.tilt.identity().slerp(_q, a[3]);
          return a[4]!;
        }
        const k = on * (1 - smooth((Math.abs(up) - CLIFF * far) / 0.1));
        if (!k) return 0;
        sloped = true;
        // The way up out of the ground, as the root sees it.
        _n.set(gx * cy - gz * sy, 2 * SPAN, gx * sy + gz * cy).normalize();
        g.tilt.setFromUnitVectors(UP, _n);
        const angle = Math.acos(Math.min(1, _n.y));
        _q.copy(g.tilt);
        g.tilt.identity().slerp(_q, k * Math.min(1, TILT / Math.max(angle, 1e-6)));
        return (up * k) / BODY_SCALE;
      });
      if (!sloped && (fresh || drop < 1e-4)) {
        drop = 0;
        return;
      }
      // Where each ankle goes: turned with the slope about the spot it stands on, and up or down with it.
      let need = 0;
      legs.forEach((l, i) => {
        const f = feet[i]!;
        const g = goal[i]!;
        const [wx, wz] = [(f.x - rx) / BODY_SCALE, (f.z - rz) / BODY_SCALE];
        _s.set(wx * cy - wz * sy, 0, wx * sy + wz * cy);
        l.hip.updateMatrix();
        l.knee.updateMatrix();
        g.at.set(0, -SHIN, 0).applyMatrix4(l.knee.matrix).applyMatrix4(l.hip.matrix);
        g.at.applyQuaternion(hips.quaternion).add(hips.position);
        g.at.sub(_s).applyQuaternion(g.tilt).add(_s);
        g.at.y += rise[i]!;
        _h.copy(l.hip.position).applyQuaternion(hips.quaternion).add(hips.position);
        const far = Math.hypot(g.at.x - _h.x, g.at.z - _h.z);
        need = Math.max(need, _h.y - g.at.y - Math.sqrt(Math.max(0.01, REACH * REACH - far * far)));
      });
      need = Math.min(LOWEST + (MOVING - LOWEST) * going, need);
      // Down quickly, and slowly up again: or they bob at every step (as in `steps.ts`).
      if (fresh) drop = need;
      else if (need > drop) drop = Math.min(need, drop + (2 - 1.4 * going) * dt);
      else drop += (need - drop) * (1 - Math.exp(-4 * dt));
      hips.position.y -= drop;

      legs.forEach((l, i) => {
        const g = goal[i]!;
        const ankle = ankles[i]!;
        level[i as 0 | 1].copy(ankle);
        _h.copy(l.hip.position).applyQuaternion(hips.quaternion).add(hips.position);
        // The thigh, and the shoe, as they were.
        _q.copy(hips.quaternion).multiply(l.hip.quaternion);
        _x.copy(X).applyQuaternion(_q);
        _q.multiply(l.knee.quaternion).multiply(ankle).premultiply(g.tilt);
        ankle.copy(_q);
        // The leg reaches for the spot in the plane it was bent in.
        _y.subVectors(g.at, _h);
        const len = Math.max(0.08, Math.min(REACH, _y.length()));
        _y.normalize();
        _x.addScaledVector(_y, -_x.dot(_y)).normalize();
        const cosHip = (len * len + THIGH * THIGH - SHIN * SHIN) / (2 * len * THIGH);
        const cosKnee = (len * len - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN);
        const bend = Math.acos(Math.max(-1, Math.min(1, cosKnee)));
        _y.negate().applyAxisAngle(_x, -Math.acos(Math.max(-1, Math.min(1, cosHip)))); // up the thigh
        _z.crossVectors(_x, _y);
        _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
        l.hip.quaternion.copy(_q2.copy(hips.quaternion).invert().multiply(_q));
        l.knee.rotation.set(bend, 0, 0);
        ankle.premultiply(_q.multiply(l.knee.quaternion).invert());
      });
      tilted = true;
    },
  };
}
