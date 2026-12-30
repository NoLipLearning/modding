import { viewmodelPass as native } from './handMotion';
import { fistLook, shoveLook } from './handPunch';
import type { HandPose as GestureHand } from './gestures';
import { handProp } from './handProps';
import { createJointedHand, stillHand, type JointedHand } from './handRig';
import { ARMS_SCALE } from './handSleeve';
import { createHeldExtinguisher } from './heldExtinguisher';
import { createHeldNozzle } from './heldNozzle';
import { POSES } from './handPoses';
import * as THREE from 'three';
import { createCasings } from './casings';
import { createHandMotion, type HandPose } from './handMotion';
import { createHandSway, type SwayIn, type SwayOut } from './handSway';
import { HAND_SHAPES, handMaterial, paintHand, type HandLook } from './handSculpt';
import { buildHands } from './handGrips';
import { createTaserRig, type TaserState } from './taserModel';
import { createSprayRig } from './sprayModel';
import { buildLongGuns } from './longGunModel';
import type { LongGunId } from '@ci/sim';
import { buildPistol, GRIP, MAG_TRAVEL, SLIDE_TRAVEL } from './weaponModels';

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
    tick?: number,
  ): void;
  /** Whether the pistol's magazine is empty: the slide then stays locked back. Call before `set`. */
  pistolState(empty: boolean): void;
  /** A round left the pistol: the trigger breaks and a spent case flips out and lands at `groundY`. */
  shot(groundY: number): void;
  /** Drops what is left of the last shot (slide, trigger, flash): the video jumped somewhere else. */
  settle(): void;
  /** The trigger was pulled on an empty tool: a click and a small dip, nothing else. */
  dryFire(): void;
  /** What the taser is doing (cartridge, wires, the cycle's seconds left). Call before `set`. */
  taserState(s: TaserState): void;
  /** The taser's trigger sent a cycle: the arc snaps at the front. */
  taserFired(): void;
  /** Bursts left in the pepper spray, for its gauge. Call before `set`. */
  sprayState(charges: number): void;
  /** Which long gun is slung in the hands (weapon 4); a placeholder model until L3 to L5. */
  longGunLook(id: LongGunId | undefined): void;
  /** The spray's button went down. */
  sprayPressed(): void;
  /** Test only: how far the spray's guard is flipped up (0..1) and how many gauge lights are lit. */
  sprayLook(): { guard: number; lit: number; press: number };
  /** Test only: the taser's readout, and whether its arc and cartridge doors show. */
  taserLook(): { readout: string; arc: boolean; doors: boolean };
  /** Test only: how far back the slide is (0 forward, 1 fully back), and the cases in the air or on the ground. */
  pistolLook(): { slide: number; casings: number; landed: number };
  /** Test only: where the pistol's front and rear sights are on screen, in pixels from the middle of a view `height` tall. */
  sights(height: number): { front: { x: number; y: number }; rear: { x: number; y: number } };
  /** Which tool is on screen and how far up it is (0 = at the belt, 1 = in the hand). */
  hand(): HandPose;
  /** Where the view points, how fast you move, and how close a wall is: the tool sways, tucks and lowers. Call before `set`. */
  moving(m: Omit<SwayIn, 'aim' | 'busy'> & { beam?: number }): void;
  /** A fright (shot at, hit): the hands shake for a few seconds. 0..1. */
  rattle(amount: number): void;
  /** Test only: the sway now (tuck and low ready 0..1, and the offsets). */
  swayLook(): SwayOut;
  /** Skin and glove colours of the officer's hands. */
  setHandLook(look: HandLook): void;
  /** Bodycam-off sequence: gun lowers, the gloved left hand reaches for the camera. Call after `set`. */
  camOff(lower: number, reach: number, press: number): void;
  /** Plan 13: the big hook, `u` seconds after its wind-up started (negative = none). Call after `set`. Returns a camera roll. */
  punch(u: number, hand: 'L' | 'R'): number;
  /** Plan 13: both hands shove forward, `u` seconds after the shove (negative = none). Call after `set`. */
  shove(u: number): void;
  /** Plan 13 step 5: the arm gestures (door, radio, cuffs, point...). Call after `set`; [] hides them. */
  gesture(hands: readonly GestureHand[]): void;
  /** The fire hose in both hands (`load`: how hard it fights them), or null. Call after `set`. */
  hose(h: { load?: number; on?: boolean } | null, t: number): void;
  /** The fire extinguisher in both hands, or null. Call after `set`. */
  extinguisher(e: { on: boolean } | null, t: number): void;
  /**
   * The fight for the gun (Dec 18): his two bare hands clamp onto the tool and it is wrenched about.
   * `bar` is how much of it you have (0..1), `jolt` the kick of his last yank (1 just now, fading to 0).
   * Call after `set`; null hides his hands.
   */
  tug(t: { bar: number; jolt: number; side: number } | null): void;
  /** The same, worked out elsewhere (`holds.pull`): moves the gun, and says where the front of it is now. */
  pulled(o: ArrayLike<number>): THREE.Matrix4 | null;
  muzzleWorld(): THREE.Vector3;
  setShadowMapSize(size: number): void;
};

const VM_SCALE = 1.05;
/** The front of a pistol's slide, where somebody else would grab it. */
const FRONT = new THREE.Matrix4().makeTranslation(0, 0.015, -0.1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Pistol/taser held up into the chest camera's view, plus the chest-mounted flashlight. */
/** The bodycam-off hand: where the wrist starts and ends (camera space), and how the finger points. */
const OFF_HAND = (() => {
  const scale = 0.85;
  // The way the finger points at the end: across and up from the lower left, seen from the side so the
  // straight index finger reads clearly (pointing straight at the lens just made a blob).
  const dir = new THREE.Vector3(0.8, 0.5, 0.25).normalize();
  // Palm down, over the button, as when you prod your own chest.
  const back = new THREE.Vector3(0, -1, 0);
  const x = new THREE.Vector3().crossVectors(dir, back).normalize();
  const z = new THREE.Vector3().crossVectors(x, dir).normalize();
  const qTo = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, dir, z));
  const qFrom = qTo.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.7, 0.3, 0.5)));
  // Where the index fingertip sits in the pointing hand's own shape (see HAND_SHAPES.point).
  const tip = new THREE.Vector3(-0.029, 0.184, 0.01).multiplyScalar(scale).applyQuaternion(qTo);
  // The fingertip ends on the button: dead centre, just under the lens, a finger's width away.
  const to = new THREE.Vector3(-0.006, -0.018, -0.07).sub(tip);
  return { dir, qTo, qFrom, scale, from: new THREE.Vector3(-0.42, -0.5, -0.42), to };
})();

/** How far (camera metres) a tool slides back from something close before it tips down instead. */
const CLEAR_BACK = 0.08;

export function createChestRig(camera: THREE.Camera): ChestRig {
  const vm = new THREE.Group();
  camera.add(vm);
  const pistolParts = buildPistol();
  const taserParts = createTaserRig();
  let taserNow: TaserState = { armed: true, linked: false, left: 0 };
  let clock = 0;
  const pepperParts = createSprayRig();
  let bursts = 3;
  const pistol = pistolParts.group;
  const taser = taserParts.group;
  const hands = buildHands();
  const longParts = buildLongGuns();
  vm.add(pistol, taser, pepperParts.group, longParts.group, hands.group);
  vm.scale.setScalar(VM_SCALE);
  // The left hand that switches the bodycam off: it comes up from the bottom-left with the index
  // finger out and puts the fingertip on the button under the lens, the way a real one is pressed.
  const hand = new THREE.Group();
  hand.visible = false;
  camera.add(hand);
  const offHand = stillHand(HAND_SHAPES.point, true);
  for (const g of offHand) hand.add(new THREE.Mesh(g, handMaterial()));
  hand.traverse((o) => (o.frustumCulled = false));
  // The officer's empty hands, every joint of them (handRig.ts): the gestures, the big hook and the shove.
  // One each side, taken by the first of those that wants it this frame.
  const jointed: Record<'L' | 'R', JointedHand> = { L: createJointedHand('L'), R: createJointedHand('R') };
  const taken = { L: false, R: false };
  const arms = new THREE.Group();
  arms.scale.setScalar(ARMS_SCALE);
  camera.add(arms);
  const looking = new THREE.Euler();
  /** The tool has moved: the arms follow it. */
  const armsFollow = () => {
    vm.updateMatrix();
    hands.arms(vm.matrix, pitchNow());
  };
  const pitchNow = () => looking.setFromQuaternion(camera.quaternion, 'YXZ').x;
  for (const j of [jointed.L, jointed.R]) {
    j.group.visible = false;
    arms.add(j.group);
  }
  const nozzle = createHeldNozzle(arms);
  const bottle = createHeldExtinguisher(arms);
  const handQ = new THREE.Quaternion();
  const handE = new THREE.Euler();
  const NOSE_DOWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  /** How far the left hand is off doing something else: it lets go of the pistol for that long. */
  let leftAway = 0;
  // The suspect's bare hands for the fight over the gun: they reach in from the front and clamp on.
  const BARE: HandLook = { glove: 0xb9805a, skin: 0xb9805a, guard: 0xb9805a };
  const grabAt = new THREE.Matrix4();
  const theirHands = new THREE.Group();
  theirHands.visible = false;
  for (const [i, left] of [
    [0, true],
    [1, false],
  ] as const) {
    const m = new THREE.Group();
    for (const g of stillHand(HAND_SHAPES.fist, left)) {
      paintHand(g, BARE);
      m.add(new THREE.Mesh(g, handMaterial()));
    }
    m.traverse((o) => (o.frustumCulled = false));
    // Knuckles toward us: the hands come from his side and wrap the slide and the barrel.
    m.rotation.set(Math.PI / 2, i ? 0.5 : -0.5, i ? -0.4 : 0.4);
    m.position.set(i ? 0.035 : -0.035, i ? -0.02 : 0.015, i ? -0.1 : -0.15);
    m.scale.setScalar(1.1);
    theirHands.add(m);
  }
  vm.add(theirHands);
  // What a gesture hand holds, one per thing and side, made the first time it is needed.
  const gestureProps = new Map<string, THREE.Object3D>();
  const gestureProp = (kind: string, side: 'L' | 'R') => {
    const key = `${kind}:${side}`;
    let p = gestureProps.get(key);
    if (!p) {
      p = handProp(kind, side);
      gestureProps.set(key, p);
      jointed[side].hand.add(p);
    }
    return p;
  };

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
  const tip = new THREE.Vector3();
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
  let previousTick: number | undefined;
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

  const brass = createCasings(camera);

  const motion = createHandMotion();
  const sway = createHandSway();
  let nearDim = 1;
  /** Nearer than this (m) the beam is held to the brightness it has at this distance. */
  const BEAM_REF = 4.5;
  let move: Omit<SwayIn, 'aim' | 'busy'> & { beam?: number } = {
    yaw: 0,
    pitch: 0,
    speed: 0,
    wall: Infinity,
    fx: 1,
  };
  let swayNow: SwayOut = {
    x: 0,
    y: 0,
    z: 0,
    pitch: 0,
    yaw: 0,
    roll: 0,
    lagYaw: 0,
    lagPitch: 0,
    tuck: 0,
    low: 0,
  };
  // Where each tool sits on the belt, as an offset from the drawn pose: [x, y, z, pitch, yaw, roll].
  // The pistol is on the right hip, the taser across on the left, the spray front and centre.
  const BELT: readonly (readonly [number, number, number, number, number, number])[] = [
    [0, 0, 0, 0, 0, 0],
    [0.11, -0.3, 0.14, -1.05, 0.1, -0.35],
    [-0.3, -0.27, 0.12, -0.9, 0.55, 0.5],
    [-0.1, -0.3, 0.1, -0.7, 0.25, 0.3],
    [0.2, -0.4, 0.2, -1.2, 0.3, -0.5],
  ];

  return {
    hand: () => motion.pose(),
    moving(m) {
      move = m;
    },
    rattle: (amount) => sway.rattle(amount),
    swayLook: () => swayNow,
    setHandLook(look) {
      hands.setLook(look);
      for (const g of offHand) paintHand(g, look);
      jointed.L.setLook(look);
      jointed.R.setLook(look);
    },
    settle: () => void (trig = slideKick = flashT = 0),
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
      brass.eject(pistol.localToWorld(pistolParts.port.clone()), groundY);
    },
    dryFire() {
      trig = 1;
      dry = 1;
    },
    taserState(s) {
      taserNow = s;
    },
    taserFired: () => taserParts.fired(),
    sprayState(charges) {
      bursts = charges;
    },
    longGunLook(id) {
      longParts.look(id);
    },
    sprayPressed: () => pepperParts.pressed(),
    sprayLook: () => pepperParts.look(),
    taserLook: () => taserParts.look(),
    pistolLook: () => ({ slide: slideAt, casings: brass.count(), landed: brass.landed() }),
    sights(height) {
      camera.updateMatrixWorld();
      const px = (local: THREE.Vector3) => {
        const p = pistol.localToWorld(local.clone()).project(camera);
        const aspect = (camera as THREE.PerspectiveCamera).aspect ?? 1;
        return { x: (p.x * aspect * height) / 2, y: (-p.y * height) / 2 };
      };
      return { front: px(pistolParts.frontSight), rear: px(pistolParts.rearSight) };
    },
    set(want, a, recoil, bx, by, flashlight, reload = 0, dt, tick) {
      const frameDt = dt;
      if (native && tick !== undefined) {
        dt =
          dt === 0
            ? 0
            : previousTick === undefined || tick < previousTick
              ? 1 / 30
              : (tick - previousTick) / 30;
        previousTick = tick;
      }
      // A shot fired mid-draw finishes the draw: the flash must leave from the muzzle.
      const pose = dt === undefined || recoil > 0.3 ? motion.snap(want) : motion.update(want, dt);
      const weapon = pose.shown;
      pistol.visible = weapon === 1;
      taser.visible = weapon === 2;
      pepperParts.group.visible = weapon === 3;
      longParts.group.visible = weapon === 4;
      vm.visible = weapon !== 0;
      // Drawn: low and to the right. Aimed: the pistol comes to the middle with its sights on the
      // crosshair; the taser and spray stay lower right, out of the way.
      const gun = weapon === 1;
      const ax = gun ? AIM_POS.x : 0.11;
      const ay = gun ? AIM_POS.y : -0.08;
      const az = gun ? AIM_POS.z : -0.4;
      const step = dt ?? 0;
      let rl: number, carryW: number;
      if (native) {
        const b = native.data;
        b[0] = a;
        b[1] = ax;
        b[2] = ay;
        b[3] = az;
        b[4] = bx;
        b[5] = by;
        b[6] = recoil;
        b[7] = +gun;
        b[8] = kickSide;
        b[9] = AIM_PITCH;
        b[10] = step;
        b[11] = trig;
        b[12] = dry;
        b[13] = flashT;
        b[14] = reload;
        b[15] = +empty;
        b[16] = +startedEmpty;
        b[17] = slideKick;
        b[18] = slideAt;
        b[19] = +(dt === undefined);
        native.run(4, 20, 16);
        vm.position.set(b[0], b[1], b[2]);
        vm.rotation.set(b[3], b[4], b[5]);
        trig = b[6];
        dry = b[7];
        flashT = b[8];
        rl = b[9];
        startedEmpty = !!b[10];
        pistolParts.mag.position.copy(magDown).multiplyScalar(b[11] * MAG_TRAVEL);
        pistolParts.mag.visible = !!b[12];
        carryW = b[13];
        carry.copy(magFloor).add(pistolParts.mag.position);
        slideKick = b[14];
        slideAt = b[15];
        pistolParts.slide.position.z = slideAt * SLIDE_TRAVEL;
        pistolParts.trigger.rotation.x = -0.4 * trig;
      } else {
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

        trig = Math.max(0, trig - step * 9);
        dry = Math.max(0, dry - step * 10);
        flashT = Math.max(0, flashT - step * 16);
        vm.rotation.x -= dry * 0.03;
        vm.position.z -= dry * 0.005;
        // Reload: the gun cants up toward the eye, the magazine (or taser cartridge) drops out and back in.
        rl = reload > 0 ? Math.sin(Math.min(1, reload) * Math.PI) : 0;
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
        carryW = r > 0 ? smooth(0.26, 0.36, r) * (1 - smooth(0.7, 0.8, r)) : 0;
        carry.copy(magFloor).add(pistolParts.mag.position);
        // The slide: back on the frame of each shot, locked back while empty, released late in a reload.
        const pulse = gun ? Math.max(smooth(0.3, 0.85, recoil), slideKick) : 0;
        slideKick = Math.max(0, slideKick - step * 14);
        const locked = gun && (r > 0 ? startedEmpty && r < 0.82 : empty);
        const slideTo = Math.max(pulse, locked ? 0.9 : 0);
        slideAt = slideTo >= slideAt || dt === undefined ? slideTo : Math.max(slideTo, slideAt - dt * 14);
        pistolParts.slide.position.z = slideAt * SLIDE_TRAVEL;
        pistolParts.trigger.rotation.x = -0.4 * trig;
      }
      // The muzzle flash lights the hands for a frame or two.
      handMaterial().emissiveIntensity = 0.32 + flashT * 1.3;
      brass.update(frameDt ?? 0);
      // The taser: its arc buzzes in the hand, and its reload brings a fresh cartridge up in the left hand.
      const tz = taserParts.update(taserNow, weapon === 2 ? reload : 0, step);
      clock += step;
      pepperParts.update(bursts, weapon === 3 ? a : 0, frameDt ?? 0);
      if (weapon === 2 && tz.buzz > 0) {
        vm.position.x += Math.sin(clock * 97) * 0.0012 * tz.buzz;
        vm.position.y += Math.sin(clock * 131) * 0.0012 * tz.buzz;
        vm.rotation.z += Math.sin(clock * 113) * 0.006 * tz.buzz;
      }
      // Drawing and holstering: the tool travels between its place on the belt and the hand.
      // Sway, tuck against a wall, low ready and nerves (none in the video or the menu, where there is no `dt`).
      const busy = recoil > 0.02 || reload > 0 || trig > 0 || taserNow.left > 0 || pose.up < 1;
      swayNow = sway.update({ ...move, aim: a, busy }, dt ?? 0);
      // Bare hands trail a turn and ride your steps as the tools do.
      arms.position.set(bx * 0.8, -by * 0.35, 0);
      arms.rotation.set(swayNow.lagPitch, swayNow.lagYaw, swayNow.lagYaw * 0.5);
      vm.position.x += swayNow.x;
      vm.position.y += swayNow.y;
      vm.position.z += swayNow.z;
      vm.rotation.x += swayNow.pitch;
      vm.rotation.y += swayNow.yaw;
      vm.rotation.z += swayNow.roll;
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
      // The left hand comes up to support the pistol as it is aimed, and lets go to reload. A long gun always has both.
      if (weapon === 2) hands.pose(weapon, 0, taserParts.carry, tz.carryW);
      else hands.pose(weapon, (weapon === 4 ? 1 : a) * (1 - rl) * (1 - leftAway), carry, carryW);
      const off = jointed.L.group.visible ? 1 : 0;
      leftAway = dt === undefined ? off : leftAway + (off - leftAway) * Math.min(1, dt * 16);
      for (const k of ['L', 'R'] as const) taken[k] = jointed[k].group.visible = false;
      nozzle.group.visible = bottle.group.visible = false;
      vm.updateMatrix();
      // Whatever the pose, the tip never reaches the wall: this close, the whole tool comes back.
      if (weapon && move.wall < 1.5) {
        const local =
          weapon === 1
            ? pistolParts.muzzle
            : weapon === 2
              ? taserParts.muzzle
              : weapon === 4
                ? longParts.muzzle
                : pepperParts.muzzle;
        const over = -tip.copy(local).applyMatrix4(vm.matrix).z - (move.wall * 0.8 - 0.04);
        if (over > 0) {
          // A little way back, then the tool tips down to low ready the way a real officer does
          // up close. Sliding it all the way back pulled the hands in behind the camera, so with a
          // suspect at arm's length the gun floated with no hands on it (friends' playtest, Dec 10).
          const back = Math.min(over, CLEAR_BACK);
          const rest = over - back;
          vm.position.z += back;
          vm.position.y -= Math.min(0.12, rest * 0.5);
          vm.rotation.x -= Math.min(0.75, rest * 2.2);
          vm.updateMatrix();
        }
      }
      if (weapon) armsFollow();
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
      // Up against a wall or a car door the beam would burn it to plain white, so it dims as you close in.
      // The beam's own falloff is distance^1.25, so the dimming follows the same curve: a wall at arm's
      // length is lit about as hard as one BEAM_REF metres away, never a white blob in the middle of the view.
      const near = Math.min(
        1,
        Math.max(0.05, Math.pow(Math.max(0, Math.min(move.wall, move.beam ?? Infinity)) / BEAM_REF, 1.25)),
      );
      nearDim += (near - nearDim) * (dt ? Math.min(1, dt * 8) : 1);
      torch.intensity = flashlight ? 9 * nearDim : 0;
      spill.intensity = flashlight ? 2.2 * nearDim : 0;
      torch.shadow.autoUpdate = flashlight;
    },
    camOff(lower, reach, press) {
      vm.position.y -= lower * 0.4;
      if (vm.visible) armsFollow();
      vm.visible = vm.visible && lower < 1;
      hand.visible = reach > 0.001;
      hand.scale.setScalar(OFF_HAND.scale);
      // The wrist comes up from low on the left; the finger swings round to point at the lens, and
      // the push carries the fingertip the last couple of centimetres onto the button.
      const k = Math.min(1, reach + press * 0.12);
      hand.position.lerpVectors(OFF_HAND.from, OFF_HAND.to, k).addScaledVector(OFF_HAND.dir, press * 0.016);
      hand.quaternion.slerpQuaternions(OFF_HAND.qFrom, OFF_HAND.qTo, reach);
    },
    punch(u, side) {
      const f = fistLook(u, side);
      if (!f.visible) return 0;
      // Knuckles forward.
      handQ.setFromEuler(handE.set(f.rx, f.ry, f.rz)).multiply(NOSE_DOWN);
      jointed[side].pose(f, handQ, POSES.fist, pitchNow());
      jointed[side].group.visible = taken[side] = true;
      return f.roll;
    },
    shove(u) {
      const s = shoveLook(u);
      if (!s.visible) return;
      for (const k of ['L', 'R'] as const) {
        if (taken[k]) continue;
        const flip = k === 'R' ? 1 : -1;
        const at = { x: 0.2 * flip, y: lerp(-0.6, -0.2, s.reach), z: lerp(-0.3, -0.52, s.reach) };
        jointed[k].pose(
          at,
          handQ.setFromEuler(handE.set(0.15, Math.PI - 0.25 * flip, 0)),
          POSES.press,
          pitchNow(),
        );
        jointed[k].group.visible = taken[k] = true;
      }
    },
    gesture(hands) {
      for (const p of gestureProps.values()) p.visible = false;
      for (const h of hands) {
        if (taken[h.side]) continue;
        const j = jointed[h.side];
        j.pose(h, handQ.set(...h.q), h.fingers, pitchNow());
        j.group.visible = true;
        if (h.holds) gestureProp(h.holds, h.side).visible = true;
      }
    },
    hose(h, t) {
      if (!h) return;
      nozzle.set(h, t);
      this.gesture(nozzle.hands(h, t));
    },
    extinguisher(e, t) {
      if (!e) return;
      bottle.set(e.on, t);
      this.gesture(bottle.hands(e.on, t));
    },
    tug(t) {
      theirHands.visible = !!t && vm.visible;
      if (!t || !vm.visible) return;
      // Losing drags the tool out toward him; winning hauls it back to your chest.
      const out = 1 - Math.max(0, Math.min(1, t.bar));
      vm.position.z -= out * 0.12 - 0.03;
      vm.position.y += out * 0.03;
      // Always wrestling a little; each yank wrenches it hard to one side and up.
      const w = 0.6 + out * 0.6;
      vm.position.x += Math.sin(clock * 23) * 0.007 * w + t.jolt * t.side * 0.06;
      vm.position.y += Math.sin(clock * 29) * 0.005 * w + t.jolt * 0.02;
      vm.rotation.z += Math.sin(clock * 17) * 0.06 * w + t.jolt * t.side * 0.45;
      vm.rotation.x += Math.sin(clock * 13) * 0.04 * w + t.jolt * 0.2;
      vm.rotation.y += t.jolt * t.side * 0.25;
      armsFollow();
    },
    pulled(o) {
      if (!vm.visible || !(pistol.visible || taser.visible)) return null;
      vm.position.x += o[2]!;
      vm.position.y += o[1]!;
      vm.position.z -= o[0]!;
      vm.rotation.x += o[4]!;
      vm.rotation.y -= o[5]!;
      vm.rotation.z -= o[3]!;
      armsFollow();
      camera.updateMatrixWorld(true);
      return grabAt.copy((pistol.visible ? pistol : taser).matrixWorld).multiply(FRONT);
    },
    muzzleWorld() {
      camera.updateMatrixWorld();
      if (bottle.group.visible) return bottle.mouth();
      return pistol.visible
        ? pistol.localToWorld(pistolParts.muzzle.clone())
        : pepperParts.group.visible
          ? pepperParts.group.localToWorld(pepperParts.muzzle.clone())
          : longParts.group.visible
            ? longParts.group.localToWorld(longParts.muzzle.clone())
            : taser.localToWorld(taserParts.muzzle.clone());
    },
    setShadowMapSize(size) {
      torch.shadow.mapSize.set(size, size);
      torch.shadow.map?.dispose();
      torch.shadow.map = null;
    },
  };
}
