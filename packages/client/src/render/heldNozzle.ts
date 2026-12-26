import * as THREE from 'three';
import { NOZZLE, nozzleFight } from '@ci/sim';
import { buildHold } from './carryKit';
import { gestureLook, type HandPose } from './gestures';
import { ARMS_SCALE } from './handSleeve';
import { paint } from './partKit';

type Pull = { load?: number; on?: boolean };

/**
 * The fire hose in the officer's own hands (Dec 25): the nozzle low in the picture where the water leaves it
 * (`NOZZLE` in the sim), the hose going back under the arm, both hands on it. The more it has built up the
 * harder it shakes and swings, exactly as far as the water does.
 */
export function createHeldNozzle(arms: THREE.Group) {
  const group = new THREE.Group();
  group.visible = false;
  // The lip of the model is 0.26 m ahead of its middle, and the arms are drawn at their own scale.
  const at = new THREE.Vector3(NOZZLE.right, -NOZZLE.down, -NOZZLE.ahead).divideScalar(ARMS_SCALE);
  at.z += 0.26;
  group.position.copy(at);
  group.rotation.order = 'YXZ';
  const gun = buildHold('fireNozzle')!;
  gun.rotation.y = Math.PI;
  const line = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.06, 0.3),
    new THREE.Vector3(0.06, -0.16, 0.5),
    new THREE.Vector3(0.22, -0.4, 0.75),
    new THREE.Vector3(0.4, -0.9, 0.9),
  ]);
  const hose = new THREE.Mesh(new THREE.TubeGeometry(line, 18, 0.044, 10), paint(0xe8d9a8));
  group.add(gun, hose);
  group.traverse((o) => (o.frustumCulled = false));
  arms.add(group);
  /** Water on: it buzzes in the hands, and jumps about more the longer it runs. */
  const shake = (h: Pull, t: number) => {
    const k = h.on ? 0.0025 + (h.load ?? 0) * 0.011 : 0;
    return { x: Math.sin(t * 41) * k, y: Math.sin(t * 53 + 1) * k };
  };
  return {
    group,
    set(h: Pull, t: number) {
      group.visible = true;
      const s = shake(h, t);
      const f = nozzleFight(h.load ?? 0, t);
      group.position.set(at.x + s.x, at.y + s.y, at.z);
      group.rotation.set(0.1 + f.pitch, f.yaw, 0);
    },
    /** The hands stay on it as it swings. */
    hands(h: Pull, t: number): HandPose[] {
      const s = shake(h, t);
      const f = nozzleFight(h.load ?? 0, t);
      return gestureLook('hose', 0, { k: 0.6 }).map((p) => {
        const ahead = at.z - p.z;
        return { ...p, x: p.x + s.x - f.yaw * ahead, y: p.y + s.y + f.pitch * ahead };
      });
    },
  };
}
