import * as THREE from 'three';
import { createHandMotion, type HandPose } from './handMotion';
import { buildHands, buildPepper, buildPistol, buildTaser } from './weaponModels';

export type ChestRig = {
  /** weapon 0 = holstered, 1 = pistol, 2 = taser, 3 = pepper spray; aim 0..1; recoil 0..1; bob from the camera rig. */
  set(
    weapon: number,
    aim: number,
    recoil: number,
    bobX: number,
    bobY: number,
    flashlight: boolean,
    /** Reload progress 0..1 (0 = not reloading). */
    reload?: number,
    /**
     * Seconds since the last frame: the tool is drawn, holstered and switched with a motion.
     * Left out (the video, the menu), it is simply there or not.
     */
    dt?: number,
  ): void;
  /** Which tool is on screen and how far up it is (0 = at the belt, 1 = in the hand). */
  hand(): HandPose;
  /** Bodycam-off sequence: gun lowers, the gloved left hand reaches for the camera. Call after `set`. */
  camOff(lower: number, reach: number, press: number): void;
  muzzleWorld(): THREE.Vector3;
  setShadowMapSize(size: number): void;
};

const VM_SCALE = 1.05;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Pistol/taser held up into the chest camera's view, plus the chest-mounted flashlight. */
export function createChestRig(camera: THREE.Camera): ChestRig {
  const vm = new THREE.Group();
  camera.add(vm);
  const pistolParts = buildPistol();
  const taserParts = buildTaser();
  const pepperParts = buildPepper();
  const pistol = pistolParts.group;
  const taser = taserParts.group;
  const hands = buildHands();
  vm.add(pistol, taser, pepperParts.group, hands);
  vm.scale.setScalar(VM_SCALE);
  const box = (
    g: THREE.Group,
    w: number,
    h: number,
    d: number,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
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

  const lensCam = new THREE.Vector3();
  const gunDir = new THREE.Vector3();
  const camFwd = new THREE.Vector3(0, 0, -1);
  const mountPos = torch.position.clone();
  const mountTarget = target.position.clone();

  const motion = createHandMotion();
  // Where each tool sits on the belt, as an offset from the drawn pose: [x, y, z, pitch, yaw, roll].
  // The pistol is on the right hip, the taser across on the left, the spray front and centre.
  const BELT: readonly (readonly [number, number, number, number, number, number])[] = [
    [0, 0, 0, 0, 0, 0],
    [0.11, -0.3, 0.14, -1.05, 0.1, -0.35],
    [-0.3, -0.27, 0.12, -0.9, 0.55, 0.5],
    [-0.1, -0.3, 0.1, -0.7, 0.25, 0.3],
  ];

  return {
    hand: () => motion.pose(),
    set(want, a, recoil, bx, by, flashlight, reload = 0, dt) {
      // A shot fired mid-draw finishes the draw: the flash must leave from the muzzle.
      const pose = dt === undefined || recoil > 0.3 ? motion.snap(want) : motion.update(want, dt);
      const weapon = pose.shown;
      pistol.visible = weapon === 1;
      taser.visible = weapon === 2;
      pepperParts.group.visible = weapon === 3;
      vm.visible = weapon !== 0;
      // Drawn: low and to the right; aimed: up in the lower middle of the view, sights on the crosshair.
      vm.position.set(
        lerp(0.13, 0.11, a) + bx * (1 - a * 0.7),
        lerp(-0.17, -0.08, a) - by * 0.4 * (1 - a * 0.6) + recoil * 0.012,
        lerp(-0.37, -0.4, a) + recoil * 0.06,
      );
      vm.rotation.set(lerp(-0.35, 0.03, a) + recoil * 0.22, lerp(0.15, 0.055, a), 0);
      // Reload: the gun cants up toward the eye, the magazine (or taser cartridge) drops out and back in.
      const rl = reload > 0 ? Math.sin(Math.min(1, reload) * Math.PI) : 0;
      if (rl > 0) {
        vm.rotation.z += rl * 0.4;
        vm.rotation.x += rl * 0.25;
        vm.position.y += rl * 0.025;
        vm.position.x -= rl * 0.03;
      }
      const out =
        reload > 0
          ? Math.max(0, Math.min(1, reload < 0.5 ? (reload - 0.12) / 0.14 : (0.78 - reload) / 0.14))
          : 0;
      pistolParts.mag.position.set(0, -out * 0.09, out * 0.022);
      pistolParts.mag.visible = !(reload > 0.26 && reload < 0.64);
      taserParts.cartridge.position.z = -out * 0.07;
      taserParts.cartridge.visible = !(reload > 0.26 && reload < 0.64);
      // Drawing and holstering: the tool travels between its place on the belt and the hand.
      const away = 1 - pose.up;
      if (away > 0) {
        const b = BELT[weapon] ?? BELT[0]!;
        vm.position.x += b[0] * away;
        vm.position.y += b[1] * away;
        vm.position.z += b[2] * away;
        vm.rotation.x += b[3] * away;
        vm.rotation.y += b[4] * away;
        vm.rotation.z += b[5] * away;
      }
      vm.updateMatrix();
      // The flashlight is the pistol's weapon light while the pistol is up (otherwise the chest mount).
      // Mostly camera-forward so it still lights the scene at low ready.
      if (weapon === 1) {
        lensCam.copy(pistolParts.lens).applyMatrix4(vm.matrix);
        gunDir.set(0, 0, -1).applyQuaternion(vm.quaternion).lerp(camFwd, 0.75).normalize();
        torch.position.copy(lensCam).addScaledVector(gunDir, 0.03);
        target.position.copy(lensCam).addScaledVector(gunDir, 6);
      } else {
        torch.position.copy(mountPos);
        target.position.copy(mountTarget);
      }
      spill.position.copy(torch.position);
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
        ? pistol.localToWorld(pistolParts.muzzle.clone())
        : pepperParts.group.visible
          ? pepperParts.group.localToWorld(pepperParts.muzzle.clone())
          : taser.localToWorld(taserParts.muzzle.clone());
    },
    setShadowMapSize(size) {
      torch.shadow.mapSize.set(size, size);
      torch.shadow.map?.dispose();
      torch.shadow.map = null;
    },
  };
}
