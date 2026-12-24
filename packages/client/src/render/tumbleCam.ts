import * as THREE from 'three';
import { ragdollSkeleton, type LimpBody } from '@ci/sim';
import { jointMatrix } from './humanView';
import { groundY } from './terrain';

/**
 * The bodycam of an officer who has been thrown (a car, see `carHit.ts` in the sim): it is on their chest, so
 * it goes where the chest goes, over and over, until the body stops. Then the picture settles back into
 * whatever the camera on the ground was showing. `fx` is the comfort setting: 0 only follows, without turning.
 */
export function createTumbleCam() {
  const m = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const chest = new THREE.Vector3();
  const last = new THREE.Vector3();
  const size = new THREE.Vector3();
  const out = new THREE.Vector3();
  const about = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  /** How much of the picture is the chest's: 1 in the air, 0 at rest. */
  let k = 0;
  let at = -1;
  return {
    apply(cam: THREE.Camera, body: LimpBody | undefined, t: number, fx = 1): void {
      if (!body) {
        k = 0;
        at = -1;
        return;
      }
      m.copy(jointMatrix(ragdollSkeleton(body).spine, m));
      m.decompose(chest, turn, size);
      const dt = t - at;
      if (at < 0 || dt < 0 || dt > 0.5) k = 1;
      else if (dt > 0) {
        const speed = chest.distanceTo(last) / dt;
        const want = Math.min(1, Math.max(0, (speed - 0.25) / 1.5));
        k += (want - k) * (1 - Math.exp(-(want > k ? 14 : 3) * dt));
      }
      if (dt > 0 || at < 0) last.copy(chest);
      at = t;
      turn.multiply(about);
      // On the front of the vest, and never under the road.
      out.set(0, 0.1, -0.2).applyQuaternion(turn).add(chest);
      out.y = Math.max(groundY(out.x, out.z) + 0.16, out.y);
      cam.position.lerp(out, Math.max(k, 0.0));
      cam.quaternion.slerp(turn, k * Math.min(1, fx));
    },
  };
}
