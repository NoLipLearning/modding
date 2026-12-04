import * as THREE from 'three';
import { createHandMotion, type HandPose } from './handMotion';
import { toon } from './style';
import { HAND_SHAPES, handGeometry, handMaterial, paintHand, type HandLook } from './handSculpt';
import { buildHands } from './handGrips';
import { buildPepper, buildPistol, buildTaser, GRIP, MAG_TRAVEL, SLIDE_TRAVEL } from './weaponModels';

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
  /** Whether the pistol's magazine is empty: the slide then stays locked back. Call before `set`. */
  pistolState(empty: boolean): void;
  /** A round left the pistol: the trigger breaks and a spent case flips out and lands at `groundY`. */
  shot(groundY: number): void;
  /** The trigger was pulled on an empty tool: a click and a small dip, nothing else. */
  dryFire(): void;
  /** Test only: how far back the slide is (0 forward, 1 fully back), and the cases in the air or on the ground. */
  pistolLook(): { slide: number; casings: number };
  /** Test only: where the pistol's front and rear sights are on screen, in pixels from the middle of a view `height` tall. */
  sights(height: number): { front: { x: number; y: number }; rear: { x: number; y: number } };
  /** Which tool is on screen and how far up it is (0 = at the belt, 1 = in the hand). */
  hand(): HandPose;
  /** Skin and glove colours of the officer's hands. */
  setHandLook(look: HandLook): void;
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
  vm.add(pistol, taser, pepperParts.group, hands.group);
  vm.scale.setScalar(VM_SCALE);
  // The left hand that reaches up to the camera's button, shown only while the bodycam is switched off:
  // fingers forward, palm down.
  const hand = new THREE.Group();
  hand.visible = false;
  camera.add(hand);
  const offHand = new THREE.Mesh(handGeometry(HAND_SHAPES.open, true), handMaterial());
  offHand.frustumCulled = false;
  offHand.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, -1, 0),
    ),
  );
  offHand.position.set(0, 0, 0.03);
  hand.add(offHand);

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

  // The pistol's aimed pose: the front sight's dot sits exactly on the crosshair (the middle of the
  // view) and the rear sight a touch below it, so you look just over the top of the slide.
  const SIGHT_DIST = 0.53;
  const REAR_DROP = 0.0036;
  const front = pistolParts.frontSight.clone().multiplyScalar(VM_SCALE);
  const rear = pistolParts.rearSight.clone().multiplyScalar(VM_SCALE);
  const sightLen = front.distanceTo(rear);
  const AIM_PITCH = Math.asin(REAR_DROP / sightLen) - Math.atan2(front.y - rear.y, rear.z - front.z);
  const AIM_POS = new THREE.Vector3(0, 0, -SIGHT_DIST).sub(
    front.clone().applyEuler(new THREE.Euler(AIM_PITCH, 0, 0)),
  );

  // Moving parts of the pistol.
  let empty = false;
  let startedEmpty = false;
  let slideAt = 0;
  let trig = 0;
  /** Set by each shot so the slide is fully back on that very frame, whatever the sim's recoil reads. */
  let slideKick = 0;
  let dry = 0;
  let flashT = 0;
  let shots = 0;
  let kickSide = 0.6;
  const magDown = new THREE.Vector3(0, -1, 0).applyEuler(new THREE.Euler(GRIP.tilt, 0, 0));
  const magFloor = new THREE.Vector3(0, -0.06, 0.003)
    .applyEuler(new THREE.Euler(GRIP.tilt, 0, 0))
    .add(new THREE.Vector3(0, GRIP.y, GRIP.z));
  const carry = new THREE.Vector3();
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  // Spent cases: a small pool, thrown from the ejection port, bouncing once or twice where they land.
  type Casing = {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
    ground: number;
    age: number;
    hops: number;
  };
  const casings: Casing[] = [];
  const casingGeo = new THREE.CapsuleGeometry(0.0055, 0.016, 2, 6);
  const casingMat = toon(0xc9a23a, { raw: true, emissive: 0xc9a23a, emissiveIntensity: 0.4 });
  const CASING_LIFE = 4;
  const root = (): THREE.Object3D => {
    let o: THREE.Object3D = camera;
    while (o.parent) o = o.parent;
    return o;
  };
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camBack = new THREE.Vector3();
  const throwCasing = (groundY: number): void => {
    let c = casings.find((k) => !k.mesh.visible);
    if (!c) {
      if (casings.length < 8) {
        const mesh = new THREE.Mesh(casingGeo, casingMat);
        mesh.visible = false;
        c = { mesh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), ground: 0, age: 0, hops: 0 };
        casings.push(c);
      } else c = casings.reduce((a, k) => (k.age > a.age ? k : a));
    }
    const scene = root();
    if (c.mesh.parent !== scene) scene.add(c.mesh);
    camera.updateMatrixWorld();
    c.mesh.position.copy(pistol.localToWorld(pistolParts.port.clone()));
    camera.matrixWorld.extractBasis(camRight, camUp, camBack);
    const r = (n: number) => 1 + (Math.random() - 0.5) * n;
    c.vel
      .copy(camRight)
      .multiplyScalar(1.5 * r(0.5))
      .addScaledVector(camUp, 1.7 * r(0.4))
      .addScaledVector(camBack, 0.5 * r(1));
    c.spin.set(14 * r(1), 9 * r(1), 20 * r(1));
    c.ground = groundY + 0.006;
    c.age = 0;
    c.hops = 0;
    c.mesh.visible = true;
  };
  const stepCasings = (dt: number): void => {
    for (const c of casings) {
      if (!c.mesh.visible) continue;
      c.age += dt;
      if (c.age > CASING_LIFE) {
        c.mesh.visible = false;
        continue;
      }
      if (c.hops > 2) continue;
      c.vel.y -= 9.8 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.spin.x * dt;
      c.mesh.rotation.y += c.spin.y * dt;
      c.mesh.rotation.z += c.spin.z * dt;
      if (c.mesh.position.y < c.ground && c.vel.y < 0) {
        c.mesh.position.y = c.ground;
        c.hops++;
        c.vel.y *= -0.38;
        c.vel.x *= 0.55;
        c.vel.z *= 0.55;
        c.spin.multiplyScalar(0.5);
        // At rest it lies flat.
        if (c.hops > 2) c.mesh.rotation.set(Math.PI / 2, 0, c.mesh.rotation.z);
      }
    }
  };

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
    setHandLook(look) {
      hands.setLook(look);
      paintHand(offHand.geometry, look);
    },
    pistolState(isEmpty) {
      empty = isEmpty;
    },
    shot(groundY) {
      trig = 1;
      slideKick = 1;
      flashT = 1;
      shots++;
      // Mostly up and to the right, now and then to the left, never the same twice running.
      kickSide = 0.35 + ((shots * 7919) % 11) / 11 - (shots % 4 === 3 ? 1.1 : 0);
      throwCasing(groundY);
    },
    dryFire() {
      trig = 1;
      dry = 1;
    },
    pistolLook: () => ({ slide: slideAt, casings: casings.filter((c) => c.mesh.visible).length }),
    sights(height) {
      camera.updateMatrixWorld();
      const px = (local: THREE.Vector3) => {
        const p = pistol.localToWorld(local.clone()).project(camera);
        const aspect = (camera as THREE.PerspectiveCamera).aspect ?? 1;
        return { x: (p.x * aspect * height) / 2, y: (-p.y * height) / 2 };
      };
      return { front: px(pistolParts.frontSight), rear: px(pistolParts.rearSight) };
    },
    set(want, a, recoil, bx, by, flashlight, reload = 0, dt) {
      // A shot fired mid-draw finishes the draw: the flash must leave from the muzzle.
      const pose = dt === undefined || recoil > 0.3 ? motion.snap(want) : motion.update(want, dt);
      const weapon = pose.shown;
      pistol.visible = weapon === 1;
      taser.visible = weapon === 2;
      pepperParts.group.visible = weapon === 3;
      vm.visible = weapon !== 0;
      // Drawn: low and to the right. Aimed: the pistol comes to the middle with its sights on the
      // crosshair; the taser and spray stay lower right, out of the way.
      const gun = weapon === 1;
      const ax = gun ? AIM_POS.x : 0.11;
      const ay = gun ? AIM_POS.y : -0.08;
      const az = gun ? AIM_POS.z : -0.4;
      vm.position.set(
        lerp(0.13, ax, a) + bx * (1 - a * 0.7),
        lerp(-0.17, ay, a) - by * 0.4 * (1 - a * 0.6) + recoil * 0.012,
        lerp(-0.37, az, a) + recoil * 0.06,
      );
      // The kick goes up and a little to one side, then settles.
      const side = gun ? kickSide : 0;
      vm.rotation.set(
        lerp(-0.35, gun ? AIM_PITCH : 0.03, a) + recoil * 0.22,
        lerp(0.15, gun ? 0 : 0.055, a) - recoil * 0.05 * side,
        -recoil * 0.09 * side,
      );
      const step = dt ?? 0;
      trig = Math.max(0, trig - step * 9);
      dry = Math.max(0, dry - step * 10);
      flashT = Math.max(0, flashT - step * 16);
      vm.rotation.x -= dry * 0.03;
      vm.position.z -= dry * 0.005;
      // The muzzle flash lights the hands for a frame or two.
      handMaterial().emissiveIntensity = 0.32 + flashT * 1.3;
      stepCasings(step);
      // Reload: the gun cants up toward the eye, the magazine (or taser cartridge) drops out and back in.
      const rl = reload > 0 ? Math.sin(Math.min(1, reload) * Math.PI) : 0;
      if (rl > 0) {
        if (gun) {
          // The pistol comes up toward the middle and rolls its magazine well over to the left hand.
          const big = 1 - a * 0.6;
          vm.rotation.z -= rl * (0.3 + big * 0.3);
          vm.rotation.x += rl * (0.12 + big * 0.2);
          vm.rotation.y += rl * big * 0.25;
          vm.position.y += rl * (0.02 + big * 0.075);
          vm.position.x -= rl * (0.02 + big * 0.07);
        } else {
          vm.rotation.z += rl * 0.4;
          vm.rotation.x += rl * 0.25;
          vm.position.y += rl * 0.025;
          vm.position.x -= rl * 0.03;
        }
      }
      const out =
        reload > 0
          ? Math.max(0, Math.min(1, reload < 0.5 ? (reload - 0.12) / 0.14 : (0.78 - reload) / 0.14))
          : 0;
      // The pistol's reload is staged: the old magazine drops away, the left hand brings a fresh one
      // up (top round showing), seats it, and the slide runs forward if it was locked back.
      if (reload <= 0 || !gun) startedEmpty = empty;
      const r = gun ? reload : 0;
      const magOut =
        r <= 0
          ? 0
          : r < 0.22
            ? smooth(0.1, 0.22, r) ** 2
            : r < 0.62
              ? lerp(1, 0.14, smooth(0.34, 0.62, r))
              : lerp(0.14, 0, smooth(0.62, 0.7, r));
      pistolParts.mag.position.copy(magDown).multiplyScalar(magOut * MAG_TRAVEL);
      pistolParts.mag.visible = !(r > 0.22 && r < 0.34);
      const carryW = r > 0 ? smooth(0.26, 0.36, r) * (1 - smooth(0.7, 0.8, r)) : 0;
      carry.copy(magFloor).add(pistolParts.mag.position);
      // The slide: back on the frame of each shot, locked back while empty, released late in a reload.
      const pulse = gun ? Math.max(smooth(0.3, 0.85, recoil), slideKick) : 0;
      slideKick = Math.max(0, slideKick - step * 14);
      const locked = gun && (r > 0 ? startedEmpty && r < 0.82 : empty);
      const slideTo = Math.max(pulse, locked ? 0.9 : 0);
      slideAt = slideTo >= slideAt || dt === undefined ? slideTo : Math.max(slideTo, slideAt - dt * 14);
      pistolParts.slide.position.z = slideAt * SLIDE_TRAVEL;
      pistolParts.trigger.rotation.x = -0.4 * trig;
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
      // The left hand comes up to support the pistol as it is aimed, and lets go to reload.
      hands.pose(weapon, a * (1 - rl), carry, carryW);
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
