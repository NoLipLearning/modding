import * as THREE from 'three';
import { Bag, GRIP, gripSpace, mats, v } from './weaponModels';
import { toonUnique } from './style';

export type SprayRig = {
  group: THREE.Group;
  /** The nozzle, in the can's own space. */
  muzzle: THREE.Vector3;
  /** Call each frame: bursts left in the can, how far the aim is up (0..1), seconds since last frame. */
  update(charges: number, aim: number, dt: number): void;
  /** The button went down: a burst, or an empty hiss. */
  pressed(): void;
  look(): { guard: number; lit: number; press: number };
};

/** How many bursts the gauge can show. */
export const GAUGE_PIPS = 5;
const GUARD_OPEN = -1.9;

/**
 * A can of pepper spray held in the right fist: orange body, a tall black head with the nozzle, a
 * yellow flip-top guard over the button, and a gauge of lights facing you, one per burst left.
 */
export function createSprayRig(): SprayRig {
  const M = mats();
  const group = new THREE.Group();
  const gs = gripSpace;
  const b = new Bag();
  b.limb(M.orange, gs(0, -0.05, 0), gs(0, 0.04, 0), 0.026);
  b.limb(M.black, gs(0, -0.054, 0), gs(0, -0.046, 0), 0.027); // base
  b.limb(M.black, gs(0, 0.04, 0), gs(0, 0.058, 0), 0.027); // shoulder
  b.box(0.05, 0.026, 0.002, M.yellow, 0, gs(0, 0, 0).y, gs(0, 0, 0).z - 0.026, GRIP.tilt, 0, 0, 0.001); // label
  b.box(
    0.01,
    0.07,
    0.002,
    M.black,
    0,
    gs(0, -0.005, 0.026).y,
    gs(0, -0.005, 0.026).z,
    GRIP.tilt,
    0,
    0,
    0.001,
  ); // seam
  // The head: a block with the nozzle out of the front, tilted with the can.
  const head = gs(0, 0.07, -0.002);
  b.box(0.036, 0.026, 0.04, M.black, 0, head.y, head.z, GRIP.tilt, 0, 0, 0.005);
  const noz = gs(0, 0.072, -0.03);
  b.box(0.012, 0.012, 0.022, M.dark, 0, noz.y, noz.z, GRIP.tilt, 0, 0, 0.002);
  b.build(group);

  // The button, under the thumb: it sinks when pressed.
  const button = new THREE.Group();
  const bt = gs(0, 0.086, 0.004);
  new Bag().box(0.02, 0.006, 0.02, M.orange, 0, 0, 0, 0, 0, 0, 0.002).build(button);
  button.position.copy(bt);
  button.rotation.x = GRIP.tilt;
  group.add(button);

  // The flip-top guard: a hoop hinged at the back of the head, down over the button until the thumb flips it.
  const guard = new THREE.Group();
  guard.position.copy(gs(0, 0.084, 0.018));
  const g = new Bag();
  g.box(0.004, 0.004, 0.036, M.yellow, -0.016, 0.006, -0.018, 0, 0, 0, 0.001);
  g.box(0.004, 0.004, 0.036, M.yellow, 0.016, 0.006, -0.018, 0, 0, 0, 0.001);
  g.box(0.036, 0.008, 0.005, M.yellow, 0, 0.004, -0.036, 0, 0, 0, 0.002);
  g.build(guard);
  const hinge = new THREE.Group();
  hinge.position.copy(guard.position);
  hinge.rotation.x = GRIP.tilt;
  guard.position.set(0, 0, 0);
  hinge.add(guard);
  group.add(hinge);

  // The gauge: a row of lights on the back of the head, facing the camera. Lit = a burst left.
  const pips: THREE.Mesh[] = [];
  const on = toonUnique({ color: 0x1c7a30, emissive: 0x2cff55, emissiveIntensity: 2.4, raw: true });
  const off = toonUnique({ color: 0x1a1d1a, emissive: 0x000000, emissiveIntensity: 0, raw: true });
  for (let i = 0; i < GAUGE_PIPS; i++) {
    const at = gs((i - (GAUGE_PIPS - 1) / 2) * 0.0068, 0.068, 0.0185);
    const pip = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.012, 0.003), on);
    pip.position.copy(at);
    pip.rotation.x = GRIP.tilt;
    pip.frustumCulled = false;
    pips.push(pip);
    group.add(pip);
  }

  let open = 0;
  let press = 0;
  let hold = 0;
  let lit = GAUGE_PIPS;
  return {
    group,
    muzzle: v(0, gs(0, 0.072, 0).y, gs(0, 0.072, 0).z - 0.05),
    pressed() {
      press = 1;
      hold = 0.9;
    },
    look: () => ({ guard: open, lit, press }),
    update(charges, aim, dt) {
      // The thumb flips the guard as the can comes up to aim, and it stays up a moment after a burst.
      hold = Math.max(0, hold - dt);
      const want = aim > 0.35 || hold > 0 ? 1 : 0;
      open = dt > 0 ? Math.max(0, Math.min(1, open + (want ? 1 : -1) * dt * 9)) : want;
      guard.rotation.x = GUARD_OPEN * open * open * (3 - 2 * open);
      press = Math.max(0, press - dt * 4);
      button.position.copy(bt).y -= 0.004 * Math.min(1, press * 2);
      lit = Math.max(0, Math.min(GAUGE_PIPS, charges));
      pips.forEach((pip, i) => (pip.material = i < lit ? on : off));
    },
  };
}
