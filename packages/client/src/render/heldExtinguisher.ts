import * as THREE from 'three';
import { buildHold } from './carryKit';
import { gestureLook, type HandPose } from './gestures';
import { ARMS_SCALE } from './handSleeve';
import { PartKit } from './partKit';

/** Where the powder leaves it, seen from the camera (m). */
const HORN = new THREE.Vector3(0.15, -0.17, -0.76);

/**
 * The fire extinguisher in the officer's own hands (Dec 26): the bottle hanging from the left fist, the horn in
 * the right one, and the short black hose between them. While it sprays, all of it buzzes.
 */
export function createHeldExtinguisher(arms: THREE.Group) {
  const group = new THREE.Group();
  group.visible = false;
  const bottle = buildHold('extinguisher')!;
  bottle.position.set(-0.2, -0.27, -0.56).divideScalar(ARMS_SCALE);
  bottle.rotation.set(0.12, 0.5, -0.12);
  const horn = new PartKit()
    .tube(0x14161a, [0.068, 0.022, 0.26], [0, 0, -0.07], [-Math.PI / 2, 0, 0], 12)
    .tube(0x14161a, [0.022, 0.022, 0.22], [0, 0, 0.16], [-Math.PI / 2, 0, 0], 10)
    .build('held:horn');
  horn.position.copy(HORN).divideScalar(ARMS_SCALE);
  horn.position.z += 0.2;
  const line = new THREE.CatmullRomCurve3([
    horn.position.clone().add(new THREE.Vector3(0, 0, 0.26)),
    horn.position.clone().add(new THREE.Vector3(-0.05, -0.16, 0.3)),
    bottle.position.clone().add(new THREE.Vector3(0.18, -0.12, 0.08)),
    bottle.position.clone().add(new THREE.Vector3(0.03, 0.05, 0.02)),
  ]);
  const hose = new THREE.Mesh(
    new THREE.TubeGeometry(line, 18, 0.014, 8),
    new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.7 }),
  );
  group.add(bottle, horn, hose);
  group.traverse((o) => (o.frustumCulled = false));
  arms.add(group);
  const shake = (on: boolean, t: number) => ({
    x: on ? Math.sin(t * 47) * 0.003 : 0,
    y: on ? Math.sin(t * 61 + 1) * 0.003 : 0,
  });
  return {
    group,
    set(on: boolean, t: number) {
      group.visible = true;
      const s = shake(on, t);
      group.position.set(s.x, s.y, 0);
    },
    hands(on: boolean, t: number): HandPose[] {
      const s = shake(on, t);
      return gestureLook('extinguisher', 0, { k: 0.6 }).map((p) => ({ ...p, x: p.x + s.x, y: p.y + s.y }));
    },
    /** The mouth of the horn in the world. */
    mouth: () => horn.localToWorld(new THREE.Vector3(0, 0, -0.2)),
  };
}
