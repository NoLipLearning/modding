import * as THREE from 'three';
import { toonUnique } from './style';
import { std } from './materials';

export type ChestRig = {
  /** weapon 0 = holstered, 1 = pistol, 2 = taser; aim 0..1; recoil 0..1; bob from the camera rig. */
  set(weapon: number, aim: number, recoil: number, bobX: number, bobY: number, flashlight: boolean): void;
  /** Bodycam-off sequence: gun lowers, the gloved left hand reaches for the camera. Call after `set`. */
  camOff(lower: number, reach: number, press: number): void;
  muzzleWorld(): THREE.Vector3;
  setShadowMapSize(size: number): void;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Pistol/taser held up into the chest camera's view, plus the chest-mounted flashlight. */
export function createChestRig(camera: THREE.Camera): ChestRig {
  const vm = new THREE.Group();
  camera.add(vm);
  const polymer = std(0x0e0f12, 0.55, 0.2);
  const glove = std(0x08080a, 0.85);
  const tritium = toonUnique({
    color: 0x0a1a0a,
    emissive: 0x44ff66,
    emissiveIntensity: 2.5,
  });
  const box = (
    g: THREE.Group,
    w: number,
    h: number,
    d: number,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
  ) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.rotation.x = rx;
    g.add(b);
    return b;
  };
  const pistol = new THREE.Group();
  vm.add(pistol);
  box(pistol, 0.03, 0.034, 0.19, std(0x1b1c20, 0.35, 0.7), 0, 0, -0.095);
  box(pistol, 0.028, 0.026, 0.17, polymer, 0, -0.03, -0.085);
  box(pistol, 0.03, 0.11, 0.05, polymer, 0, -0.085, -0.005, 0.28);
  box(pistol, 0.005, 0.009, 0.005, tritium, 0, 0.021, -0.183);
  box(pistol, 0.006, 0.008, 0.005, polymer, -0.009, 0.02, -0.01);
  box(pistol, 0.006, 0.008, 0.005, polymer, 0.009, 0.02, -0.01);
  box(pistol, 0.003, 0.004, 0.004, tritium, -0.009, 0.021, -0.0125);
  box(pistol, 0.003, 0.004, 0.004, tritium, 0.009, 0.021, -0.0125);
  box(pistol, 0.042, 0.06, 0.06, glove, 0, -0.075, 0.015, 0.28);
  const taser = new THREE.Group();
  vm.add(taser);
  const yellow = std(0xd7c21c, 0.5);
  box(taser, 0.036, 0.05, 0.15, yellow, 0, -0.01, -0.08);
  box(taser, 0.04, 0.055, 0.05, std(0x111111, 0.6), 0, -0.01, -0.175);
  box(taser, 0.032, 0.1, 0.045, yellow, 0, -0.08, 0, 0.25);
  box(taser, 0.05, 0.07, 0.07, glove, 0, -0.07, 0.02, 0.28);

  // The left hand that reaches up to the camera's button, shown only while the bodycam is switched off.
  const hand = new THREE.Group();
  hand.visible = false;
  hand.scale.setScalar(0.65);
  camera.add(hand);
  // Unlit, so the car's red and blue strobes can't tint the hand.
  const sleeve = new THREE.MeshBasicMaterial({ color: 0x0c1226 });
  const handGlove = new THREE.MeshBasicMaterial({ color: 0x050506 });
  box(hand, 0.06, 0.045, 0.06, sleeve, 0, 0, 0.045); // navy cuff behind the palm
  box(hand, 0.075, 0.03, 0.09, handGlove, 0, 0.0, -0.02); // palm
  for (let i = 0; i < 4; i++) box(hand, 0.016, 0.018, 0.075, handGlove, -0.027 + i * 0.018, 0.0, -0.1);
  box(hand, 0.022, 0.02, 0.06, handGlove, 0.045, 0.0, -0.05).rotation.y = -0.5; // thumb

  // A softer falloff than physical (decay 1.25, not 2): far things stay lit as before, but a wall or
  // a person a step away no longer turns pure white.
  const torch = new THREE.SpotLight(0xf2f4ff, 9, 30, 0.36, 0.55, 1.25);
  torch.castShadow = true;
  torch.shadow.bias = -0.0005;
  torch.shadow.camera.near = 0.2;
  torch.position.set(0.08, -0.1, -0.62);
  camera.add(torch);
  const target = new THREE.Object3D();
  target.position.set(0.05, -0.15, -5);
  camera.add(target);
  torch.target = target;
  // The dim outer ring of spill around the beam, so the edges of the view aren't pitch black.
  const spill = new THREE.SpotLight(0xe6ebff, 3, 16, 0.8, 1, 1.25);
  spill.position.copy(torch.position);
  spill.target = target;
  camera.add(spill);

  return {
    set(weapon, a, recoil, bx, by, flashlight) {
      pistol.visible = weapon === 1;
      taser.visible = weapon === 2;
      vm.visible = weapon !== 0;
      vm.position.set(
        lerp(0.05, 0, a) + bx * (1 - a * 0.7),
        lerp(-0.27, -0.046, a) - by * 0.4 * (1 - a * 0.6) + recoil * 0.012,
        lerp(-0.42, -0.5, a) + recoil * 0.06,
      );
      vm.rotation.set(lerp(-0.55, 0, a) + recoil * 0.22, lerp(0.08, 0, a), 0);
      // Dimmed, never hidden: a light leaving the scene changes the light count, and every
      // material in view would rebuild its shader (a second-long freeze on a laptop).
      torch.intensity = flashlight ? 9 : 0;
      spill.intensity = flashlight ? 2.2 : 0;
      torch.shadow.autoUpdate = flashlight;
    },
    camOff(lower, reach, press) {
      vm.position.y -= lower * 0.4;
      vm.visible = vm.visible && lower < 1;
      hand.visible = reach > 0.001;
      hand.scale.setScalar(lerp(0.6, 0.85, reach));
      // From low in the bottom-left, up to just in front of the lens; the push moves it forward.
      hand.position.set(
        lerp(-0.5, -0.14, reach),
        lerp(-0.5, -0.09, reach),
        lerp(-0.5, -0.27, reach) - press * 0.03,
      );
      hand.rotation.set(lerp(0.45, 0.3, reach), lerp(0.4, -0.2, reach), lerp(0.2, 0.1, reach));
    },
    muzzleWorld() {
      camera.updateMatrixWorld();
      return pistol.visible
        ? pistol.localToWorld(new THREE.Vector3(0, 0, -0.2))
        : taser.localToWorld(new THREE.Vector3(0, -0.01, -0.2));
    },
    setShadowMapSize(size) {
      torch.shadow.mapSize.set(size, size);
      torch.shadow.map?.dispose();
      torch.shadow.map = null;
    },
  };
}
