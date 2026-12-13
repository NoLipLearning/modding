import * as THREE from 'three';
import { loadGltf } from './assets';

/**
 * TL80's front-loader (Blender: tools/blender/tl80.py). Three pieces: the truck, the lift arms
 * (hinged at the cab roof) and the dumpster the forks carry. Authoring frame: x forward, y up, z right.
 * `lift` runs 0 (forks at the kerb, bin on the ground) to 1 (bin tipped upside down over the hopper).
 */
const BASE = `${import.meta.env.BASE_URL}models/tl80/`;
/** Hinge of the arms in the truck's frame (Blender 1.9, 0, 2.25 -> glTF x, y, z). */
export const HINGE = new THREE.Vector3(1.9, 2.25, 0);
/** Where the bin sits in the arms' frame when the forks hold it (pockets on the tines). */
const BIN_IN_ARMS = new THREE.Vector3(3.7, -2.25, 0);
/** The fork pocket centre in the arms' frame, and the bin's origin from there: the bin curls about the forks. */
const POCKET = new THREE.Vector3(2.92, -1.45, 0);
const BIN_FROM_POCKET = BIN_IN_ARMS.clone().sub(POCKET);
/** The driver's hips, in the truck's frame (x forward, y up, z right; he sits on the left). */
export const SEAT = new THREE.Vector3(2.75, 1.42, -0.55);
/** The arm angle (radians) that tips the bin over the hopper. */
const LIFT_MAX = THREE.MathUtils.degToRad(130);
/** How far the forks tip the bin past level at the top, to pour it out. */
const TIP = THREE.MathUtils.degToRad(105);

export type Tl80Truck = {
  root: THREE.Group;
  arms: THREE.Group;
  /** The bin the forks hold; null while the forks are empty. */
  bin: THREE.Group | null;
  /** 0 to 1: forks down to bin tipped over the hopper. */
  setLift(t: number): void;
  /** Hand the bin to the forks (true) or set it down where it is (false). */
  hold(on: boolean): void;
  /** Beacon and lamps: `t` is the world time so the beacon can flash. */
  update(t: number, night: boolean): void;
};

/** `variant` is the detail level: 1 plain and chunky, 2 the v4 look (default), 3 the richest. */
export async function buildTl80Truck(
  parent: THREE.Object3D,
  variant: 1 | 2 | 3 = 2,
): Promise<Tl80Truck | null> {
  const [truck, arms, bin] = await Promise.all(
    ['tl80_truck', 'tl80_arms', 'tl80_bin'].map((n) => loadGltf(`${BASE}${n}_d${variant}.glb`)),
  );
  if (!truck || !arms || !bin) return null;
  const root = new THREE.Group();
  parent.add(root);
  const body = truck.scene.clone();
  root.add(body);
  const armG = new THREE.Group();
  armG.position.copy(HINGE);
  armG.add(arms.scene.clone());
  root.add(armG);
  const curl = new THREE.Group(); // the forks' tilt: keeps the bin level on the way up, then tips it
  curl.position.copy(POCKET);
  armG.add(curl);
  const binG = bin.scene.clone();
  binG.position.copy(BIN_FROM_POCKET);
  curl.add(binG);
  const beacons: THREE.MeshToonMaterial[] = [];
  const lamps: THREE.MeshToonMaterial[] = [];
  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const t = mat as THREE.MeshToonMaterial;
      if (t.name === 'glass') {
        t.transparent = true;
        t.opacity = 0.3;
        t.depthWrite = false;
      } else if (/^lamp_/.test(t.name)) {
        t.emissive.copy(t.color);
        t.emissiveIntensity = 1;
        (t.name === 'lamp_beacon' ? beacons : lamps).push(t);
      }
    }
  });
  const view: Tl80Truck = {
    root,
    arms: armG,
    bin: binG,
    setLift(t) {
      const k = THREE.MathUtils.clamp(t, 0, 1);
      // ease so the arms swing, hang a beat, and the bin tips a little extra at the top
      const rise = THREE.MathUtils.clamp(k / 0.72, 0, 1);
      const tip = THREE.MathUtils.clamp((k - 0.72) / 0.28, 0, 1);
      armG.rotation.z = LIFT_MAX * (rise * rise * (3 - 2 * rise));
      curl.rotation.z = -armG.rotation.z + TIP * (tip * tip * (3 - 2 * tip));
    },
    hold(on) {
      view.bin = on ? binG : null;
      if (!on) root.attach(binG);
      else {
        curl.add(binG);
        binG.position.copy(BIN_FROM_POCKET);
        binG.rotation.set(0, 0, 0);
      }
    },
    update(t, night) {
      for (const m of beacons) m.emissiveIntensity = Math.sin(t * 9) > 0 ? 2.4 : 0.2;
      for (const m of lamps) m.emissiveIntensity = night ? 2.2 : 0.8;
    },
  };
  view.setLift(0);
  return view;
}
