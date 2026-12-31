import { viewPass } from './viewPass';
const falls = viewPass('falls', 224);
import type { Feet } from './sculpt/palette';
import { plant } from './underfoot';
import { drapeFlap } from './apron';
import { drapeSkirt, LAID } from './skirt';
import { copyHoles, isCloth, mendCloth, pierce } from './clothHoles';
import { stumpMesh } from './stump';
import { NO_BODY, type BodyFit } from './bodyFit';
import { createCarry, inFist, penInLeft, type Carry, type WornOn } from './carryKit';
import { createMateTools, type MateTools } from './worldTools';
import * as THREE from 'three';
import { wornCuffs, type HalfOn } from './cuffKit';
import { cigarette } from './smokes';
import { bendClear, bendOut, FOOT_POINTS, HAND_POINTS, liftOut, lollOver, SHIN_POINTS } from './offFloor';
import { createTip, deepIn, solidsBy, tipUp } from './offWalls';
import { groundY } from './terrain';
import { createHillFeet } from './hillFeet';
import type { Build, Hairdo, Hat, Outfit, Sex } from '@ci/shared';
import {
  AT_WHEEL,
  BODY_SCALE,
  CAR_ROOF,
  hipHeight,
  POSE_KEYS,
  RIG,
  type Joint,
  type JointName,
  type Skeleton,
  type Face,
} from '@ci/sim';
import type { CharacterRig } from './character';
import { addHumanDetail } from './humanDetail';
import { createSculptBody } from './sculpt';
import { toonUnique } from './style';
import { chunkOf, variantFor } from './sculpt/body';
import { addWear, hatSize, shapeHat, type Wear } from './outfitKit';
import { viewerNear, createFaceRig, liveFaces, type FaceInput, type FaceRig } from './faceRig';
import { leaveOut, unseen } from './unseen';
import { createFaceKit } from './faceKit';
import { holeStyle } from './goreStyle';

const _near = new THREE.Vector3();
/** The rolls of cloth over each shoe with the pants down: height on the shin, radius, thickness. */
const PANTS_FOLDS = [
  [-0.19, 0.112, 0.042],
  [-0.135, 0.1, 0.038],
] as const;
const _torn = new THREE.Vector3();
const _tornB = new THREE.Vector3();
import { createLife, type LifeInput } from './life';
import { armClear, clearArms } from './armClear';
import { bagHold, clearBag } from './bagClear';
import { createFold } from './foldArms';
import { HELD_AT, HELD_SIZE, WHEEL_WRISTS } from './grips';
import { secondHand } from './secondHand';
import { createPersonHands, FEM, type HandUse } from './personHands';
import { createBodyActing } from './bodyActing';
import { createNoPop, createTwistEase } from './noPop';
import { moves, SWAY, type Mover } from './moves';
import { createSteps, SHIN } from './steps';

export type HumanColors = {
  skin: number;
  top: number;
  bottom: number;
  hair: number;
  vest?: boolean;
  gloves?: boolean;
  /** What they wear (plan C8; see `@ci/shared` outfits). */
  outfit?: Outfit;
  build?: Build;
  hat?: Hat;
  glasses?: boolean;
  hairdo?: Hairdo;
  /** Lines round the eyes and mouth. */
  old?: boolean;
  /** No shoes on. */
  barefoot?: boolean;
  bare?: boolean;
  /** What the call has put on each foot (see `carry.wear`). */
  feet?: Feet;
  /** A strap round the head (see `carry.wear`): it presses the hair like a hat does. */
  strapped?: boolean;
  /** Man or woman (missing: a man). */
  sex?: Sex;
  /** Seen through the powder: a big head (sculpt/bigHead.ts). */
  big?: boolean;
};
export type HumanView = {
  root: THREE.Group;
  /** Joint groups named like the sim skeleton, so wounds attach to the same pivot the sim reports. */
  pivots: Partial<Record<JointName, THREE.Object3D>>;
  head: THREE.Mesh;
  /** What sits on the head hangs on this: it has the head's own size. */
  headMount: THREE.Object3D;
  gun: THREE.Group;
  /** Both hands shut on something that isn't his: somebody else's gun (`holds.grabbed`). */
  clench?: boolean;
  /** How big the hands are drawn, 1 for a man's. */
  handSize(): number;
  /** Which tool the gun hand shows (pistol, taser or spray), with its draw and kick. */
  tools: MateTools;
  knife: THREE.Group;
  phone: THREE.Group;
  /** A lit cigarette in the right hand. */
  smoke: THREE.Group;
  /** Handcuffs on the wrists, or off again. */
  setCuffs(on: boolean, half?: HalfOn): void;
  applyPose(p: readonly number[]): void;
  /** Like `applyPose`, but eased and brought to life on screen: walk, breathing, head tracking (see `life.ts`). */
  applyLivePose(p: readonly number[], f: LifeInput): void;
  /** A hit at time `t` (strength `k`, 1 = a pistol round) that knocks the body along (`dx`, `dz`). */
  jolt(t: number, k: number, dx: number, dz: number, up?: number, side?: number): void;
  /** Places every joint exactly where a sim skeleton says (used for ragdolls). */
  applySkeleton(skel: Skeleton, t?: number): void;
  /** The body parts (sculpted body and extras, not the gun or phone), hidden when a skinned character takes over. */
  bodyMeshes: THREE.Mesh[];
  /** Pivots were moved by something else; `applyPose` must reset them first. */
  markFree(): void;
  /** Swaps in a skinned character (see `render/character.ts`); the box parts are hidden. */
  setCharacter(rig: CharacterRig): void;
  /** Shows the skinned character (if one was set) or the sculpted body. */
  useCharacter(on: boolean): void;
  /** Re-dresses the sculpted body (skin, clothes, hair). */
  setLook(c: Omit<HumanColors, 'vest' | 'gloves'>): void;
  /** Takes every stitch off them, or dresses them again. */
  setBare(on: boolean): void;
  /** The hat or mask is off (`bareHead` in a call's `wear`), or back on. */
  setBareHead(on: boolean): void;
  /** Turns them into their big-head self and back (sculpt/bigHead.ts), wounds and all. */
  setBig(on: boolean): void;
  /**
   * Tears a ragged crater out of the sculpted body part on `pivot`. `local` is in that pivot's space
   * (the same space `pivots[...]` use), `radius` in world metres. Same seed, same hole.
   */
  /** The moment what happens next belongs to: a replay wound back takes its shots again before the next picture. */
  setClock(t: number): void;
  carve(pivot: JointName, local: THREE.Vector3Like, radius: number, seed: number, later?: boolean): void;
  /** Where a ray (pivot space, rig units) enters and leaves the sculpted part on `pivot`. */
  probe(
    pivot: JointName,
    from: THREE.Vector3Like,
    dir: THREE.Vector3Like,
    maxDist: number,
  ): { enter: THREE.Vector3 | null; exit: THREE.Vector3 | null };
  /** Mends every wound: the pristine shared geometry comes back (and anything knocked off goes back on). */
  heal(): void;
  /**
   * Knocks the hat (and on a hard hit the glasses) off at time `t`, flying along (`dx`, `dz`).
   * Plan C8: they tumble to the ground on their own and stay there until the body is re-dressed.
   */
  knockOff(t: number, dx: number, dz: number, what?: 'hat' | 'glasses' | 'all'): boolean;
  /** False while a skinned character is on show (wounds then ride as decals instead). */
  sculptShown(): boolean;
  /** Limbs a close shotgun blast took off (the sim's `Driver.lost`): the part goes and a stump shows. */
  setLost(lost: readonly { limb: string }[] | undefined): void;
  /** A round through a hand, in that hand's joint space: true when it took a finger off. */
  shotHand(side: 'L' | 'R', at: THREE.Vector3Like, dir: THREE.Vector3Like): boolean;
  /** A shot through loose cloth (an apron, a robe's skirt), in world space: it leaves holes of these radii (metres). */
  pierce(at: THREE.Vector3Like, dir: THREE.Vector3Like, rin: number, rout: number): void;
  /**
   * Which part the shot meets first: the one the rules named or one it is joined to (the rules have no
   * hand of its own, for one). `at` and `dir` are in the space of `pivot`.
   */
  partHit(pivot: JointName, at: THREE.Vector3Like, dir: THREE.Vector3Like): JointName;
  /** The colour of the clothes, shoe or skin at a spot on a part, before anybody shot it. */
  colorAt(pivot: JointName, local: THREE.Vector3Like): number | null;
  /** The K9 got him by the pants (the sim's `Driver.pantsDown`): they are round his ankles, underwear showing. */
  setPants(down: boolean): void;
  /** The body to lay something worn on, in a joint's space (see bodyFit.ts). */
  fitOf(on: WornOn): BodyFit;
  /** The colours the body is dressed in now. */
  look(): HumanColors;
  /** Shows a mood on the face (plan C9); undefined or 'calm' leaves the painted face alone. */
  setFace(
    face: Face | undefined,
    opening?: number,
    eyes?: import('./attention').Eyes,
    performance?: import('./expression').Performance,
    /** The line they are in the middle of saying, and whether they are being tased. */
    more?: {
      speaking?: import('../audio/mouthTrack').Speaking;
      shock?: boolean;
      /** Pepper spray in their eyes. */
      blind?: boolean;
      gaze?: { x: number; z: number; y?: number } | null;
    },
  ): void;
  /** The living face, when faces are live: it turns the neck itself, so nothing else has to. */
  readonly rig: FaceRig | null;
  /** Where a spot in a pivot's space is once the face has stretched it (only the head stretches). */
  bent(pivot: THREE.Object3D, local: THREE.Vector3): THREE.Vector3;
  disposePerformance(): void;
  /** Fingers in a net: caught in it (they open, hook a cord and let go again, each hand by itself), or pulling at it. */
  setNet(hands: 'caught' | 'pulling' | null): void;
  /** What the call's stage has them holding and wearing (see `carryKit.ts`). */
  carry: Carry;
  /** Call once per rendered frame after posing, with the sim (or replay) time. */
  update(t: number): void;
  /** Sits them low enough in a car that nothing on their head meets the roof, and lets them up once out of it. */
  fitRoof(t: number, inCar: boolean): void;
};

/** As far round as a head goes on its shoulders (radians). */
export const NECK = 1.3;

/** Joints with a pivot group (feet are part of the knee group). */
type PivotName = Exclude<JointName, 'footL' | 'footR'>;
/** Which parts run into each other. The head is left out: its hair, face and ears have rules of their own. */
const JOINED: Partial<Record<PivotName, readonly PivotName[]>> = {
  neck: ['spine'],
  spine: ['neck', 'hips', 'shoulderL', 'shoulderR', 'hipL', 'hipR'],
  hips: ['spine', 'hipL', 'hipR'],
  shoulderL: ['spine', 'elbowL'],
  shoulderR: ['spine', 'elbowR'],
  elbowL: ['shoulderL', 'handL'],
  elbowR: ['shoulderR', 'handR'],
  handL: ['elbowL'],
  handR: ['elbowR'],
  hipL: ['hips', 'kneeL'],
  hipR: ['hips', 'kneeR'],
  kneeL: ['hipL'],
  kneeR: ['hipR'],
};
/** Every part with a skin of its own: a round lands on whichever of them it meets first. */
const SHOWN = Object.keys(JOINED) as PivotName[];
/** Pivots with their parent pivot, parents first. */
const PARENTS: readonly (readonly [PivotName, PivotName | null])[] = [
  ['root', null],
  ['hips', 'root'],
  ['spine', 'hips'],
  ['neck', 'spine'],
  ['shoulderL', 'spine'],
  ['elbowL', 'shoulderL'],
  ['handL', 'elbowL'],
  ['shoulderR', 'spine'],
  ['elbowR', 'shoulderR'],
  ['handR', 'elbowR'],
  ['hipL', 'hips'],
  ['kneeL', 'hipL'],
  ['hipR', 'hips'],
  ['kneeR', 'hipR'],
];
const _inv = new THREE.Matrix4();
const _local = new THREE.Matrix4();
const _scale = new THREE.Vector3();
/** Seconds to go from moving on their own to falling, and from lying there to getting up. */
const FALL_S = 0.12;
const RISE_S = 0.4;

/** Sim joints store R row-major with the joint's axes as columns. */
export function jointMatrix(j: Joint, out: THREE.Matrix4): THREE.Matrix4 {
  const R = j.R;
  return out.set(R[0], R[1], R[2], j.p.x, R[3], R[4], R[5], j.p.y, R[6], R[7], R[8], j.p.z, 0, 0, 0, 1);
}

/**
 * Box-built person. Hierarchy and offsets must match `forwardKinematics` in @ci/sim exactly.
 * Faces +z at yaw 0; left side is +x.
 */
let made = 0;
/** The ankle, on the shin. */
const ANKLE = new THREE.Vector3(0, -SHIN, 0);
/** What is worn on a leg lies on that part of it. */
const LEG_PARTS: Partial<Record<WornOn, JointName>> = {
  thighL: 'hipL',
  thighR: 'hipR',
  shinL: 'kneeL',
  shinR: 'kneeR',
};
/** How far anyone in a car seat tips their head and back, forward or back (radians). */
const NOD = 0.4;
/** From where a car stands to the underside of its roof, less a finger's width. */
export const HEADROOM = CAR_ROOF - 0.07 - 0.015;
/** From where somebody sits in a car back to the front of the seat back and headrest: the same in every car (metres). */
export const SEAT_BACK = 0.31;

export function createHumanView(c: HumanColors, parent: THREE.Object3D): HumanView {
  const life = createLife(++made * 7919);
  const acting = createBodyActing(made);
  const steps = createSteps();
  let mover: Mover | undefined;
  const hill = createHillFeet();
  const around = armClear();
  const fold = createFold();
  let colors = c;
  let variant = variantFor(c);
  const root = new THREE.Group();
  root.scale.setScalar(BODY_SCALE); // box rig is authored at 1.96 m; sim skeleton applies the same scale
  root.userData.person = true;
  parent.add(root);
  const hips = new THREE.Group();
  hips.position.y = hipHeight(0.97);
  root.add(hips);
  const meshes: THREE.Mesh[] = [];
  const group = (p: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };
  const spine = group(hips, 0, RIG.spineY, 0);
  const neck = group(spine, 0, RIG.neckY, 0);
  // Hats, glasses and hair details were made for the small head: they ride a group the head's size.
  const headMount = group(neck, 0, 0, 0);
  /** For what a call straps round the head: the size of hat this one takes. */
  const browMount = group(headMount, 0, 0, 0);
  const arm = (side: number) => {
    const sh = group(spine, side * RIG.shoulderX, RIG.shoulderY, 0);
    const el = group(sh, 0, -RIG.upperArm, 0);
    const hand = group(el, 0, -RIG.foreArm, 0);
    return { sh, el, hand };
  };
  const L = arm(1);
  const R = arm(-1);
  const leg = (side: number) => {
    const hip = group(hips, side * RIG.hipX, RIG.hipY, 0);
    const knee = group(hip, 0, -RIG.thigh, 0);
    return { hip, knee };
  };
  const LL = leg(1);
  const RL = leg(-1);
  const legs = [LL, RL];
  plant(root, { knees: [LL.knee, RL.knee], hips, neck });
  const pivots: Record<PivotName, THREE.Object3D> = {
    root,
    hips,
    spine,
    neck,
    shoulderL: L.sh,
    elbowL: L.el,
    handL: L.hand,
    shoulderR: R.sh,
    elbowR: R.el,
    handR: R.hand,
    hipL: LL.hip,
    kneeL: LL.knee,
    hipR: RL.hip,
    kneeR: RL.knee,
  };
  let sculpt = createSculptBody(c, pivots);
  meshes.push(...sculpt.meshes);
  /** In a car. An arm held out in front there has the wheel in its hand. */
  let driving = false;
  const onWheel = (a: { sh: THREE.Object3D; el: THREE.Object3D }) => {
    // Further along on the elbow when they lean on it (`headOnWheel`).
    const lean = Math.max(0, Math.min(1, (AT_WHEEL.elL - a.el.rotation.x) / 0.526));
    const near = (x: number, to: number) => Math.abs(x - to) < 0.13;
    return (
      near(a.sh.rotation.x, AT_WHEEL.shLx + lean * 0.221) &&
      near(Math.abs(a.sh.rotation.z), AT_WHEEL.shLz + lean * 0.056) &&
      near(a.el.rotation.x, AT_WHEEL.elL - lean * 0.526)
    );
  };
  const fingers = createPersonHands(
    { L: L.hand, R: R.hand },
    (side) => sculpt.meshes.find((m) => m.parent === (side === 'L' ? L.hand : R.hand)),
    () => colors.sex === 'f' && !colors.vest,
  );
  let doing: HandUse['doing'];
  let net: 'caught' | 'pulling' | null = null;
  const inNet = (t: number, i: number) =>
    net === 'pulling'
      ? 'clasp'
      : (['fling', 'clasp', 'scratch', 'clasp'] as const)[Math.floor(t * 2.3 + i * 1.5) % 4]!;
  const mounts = {
    hips,
    spine,
    neck: headMount,
    hands: [L.hand, R.hand],
    shoulders: [L.sh, R.sh],
    knees: [LL.knee, RL.knee],
  };
  /** Hats sit on the crown they have; glasses stay with the eyes, which a big head has in the same place. */
  const fitHead = () => {
    const big = variantFor(colors).big;
    const k = chunkOf('neck', big);
    headMount.scale.set(k[0], k[1], k[0]);
    const size = hatSize(variantFor(colors).hair);
    browMount.scale.set(size, 1, size);
    for (const l of wear.loose) {
      const g = l.obj;
      if (g.parent !== l.home) continue;
      if (l.what === 'hat') shapeHat(g, big);
      else if (big) {
        g.scale.set(1.12, 1.12, 1.3);
        g.position.set(0, -0.02, 0.012);
      } else {
        g.scale.set(1, 1, 1);
        g.position.set(0, 0, 0);
      }
    }
  };
  meshes.push(...addHumanDetail(c, mounts));
  let wear: Wear = addWear(c, mounts);
  meshes.push(...wear.meshes);
  /** What decides the sculpted shape and the add-ons: when it changes, they are rebuilt. */
  const shapeKey = (x: HumanColors) => JSON.stringify(variantFor(x)) + (x.build ?? '');
  const wearKey = (x: HumanColors) =>
    `${x.outfit}|${x.build}|${x.hat}|${x.glasses}|${x.top}|${x.sex}|${x.hairdo}|${variantFor(x).hair}`;
  let shape = shapeKey(c);
  let wearing = wearKey(c);
  /** Hats and glasses in the air or on the ground, with their motion. */
  const flying: { obj: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3; last: number }[] = [];

  /** Every hole dug since the last heal, in units of the part as sculpted, to dig again when the shape changes. */
  /** One hole in one part. */
  const dig = (pivot: PivotName, at: THREE.Vector3Like, radius: number, seed: number, later?: boolean) => {
    const [w, h] = sculpt.scaleOf(pivot);
    // Kept as it is on the straight leg: the foot may be turned another way when it is dug again.
    const flat = sculpt.straight(pivot, at);
    digs.push({ pivot, x: flat.x / w, y: flat.y / h, z: flat.z / w, r: radius, seed });
    sculpt.carve(pivot, at, radius, seed, later);
    if (pivot === 'handL' || pivot === 'handR')
      fingers.wound(pivot === 'handL' ? 'L' : 'R', at, (radius * 0.5) / BODY_SCALE);
  };
  /** How far they are let down into a car's seat, and when that was last looked at. */
  let sunk = 0;
  let sunkAt = 0;
  let crowned: { of: THREE.BufferGeometry; hat: boolean; r: number } | null = null;
  /** The highest anything on the head gets above the neck joint, however far they nod (`NOD`) either way. */
  const crown = (): number => {
    const of = sculpt.head.geometry;
    const hats = wear.loose.filter((l) => l.what === 'hat' && l.obj.parent === l.home).map((l) => l.obj);
    if (crowned?.of === of && crowned.hat === !!hats.length) return crowned.r;
    root.updateMatrixWorld(true);
    const back = neck.matrixWorld.clone().invert();
    const p = new THREE.Vector3();
    let r = 0;
    for (const o of [sculpt.head, ...hats])
      o.traverse((x) => {
        const at = (x as THREE.Mesh).isMesh ? (x as THREE.Mesh).geometry.attributes.position : undefined;
        if (!at) return;
        const to = back.clone().multiply(x.matrixWorld);
        for (let i = 0; i < at.count; i++) {
          p.fromBufferAttribute(at, i).applyMatrix4(to);
          const lean = Math.atan2(Math.abs(p.z), p.y);
          r = Math.max(r, Math.hypot(p.y, p.z) * Math.cos(Math.max(0, lean - NOD)));
        }
      });
    crowned = { of, hat: !!hats.length, r };
    return r;
  };
  let skull: { of: THREE.BufferGeometry; hat: boolean; at: THREE.Vector3[] } | null = null;
  /** The points that stick out furthest on the head and hat, all the way round, from the neck joint. */
  const outline = (): THREE.Vector3[] => {
    const of = sculpt.head.geometry;
    const hats = wear.loose.filter((l) => l.what === 'hat' && l.obj.parent === l.home).map((l) => l.obj);
    if (skull?.of === of && skull.hat === !!hats.length) return skull.at;
    root.updateMatrixWorld(true);
    const back = neck.matrixWorld.clone().invert();
    const all: THREE.Vector3[] = [];
    for (const o of [sculpt.head, ...hats])
      o.traverse((x) => {
        const at = (x as THREE.Mesh).isMesh ? (x as THREE.Mesh).geometry.attributes.position : undefined;
        if (!at) return;
        const to = back.clone().multiply(x.matrixWorld);
        for (let i = 0; i < at.count; i++)
          all.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(to));
      });
    const far = new Set<THREE.Vector3>();
    for (let i = 0; i < 16; i++)
      for (let j = -2; j <= 2; j++) {
        const [a, b] = [(i / 16) * Math.PI * 2, j * 0.4];
        const way = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b));
        let best = all[0];
        for (const p of all) if (best && p.dot(way) > best.dot(way)) best = p;
        if (best) far.add(best);
      }
    skull = { of, hat: !!hats.length, at: [...far] };
    return skull.at;
  };
  const inSeat = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  /** How far the head is into the seat behind it (metres; below 0 is clear of it). */
  const intoSeat = (): number => {
    neck.updateWorldMatrix(true, false);
    inSeat.copy(root.matrixWorld).invert().multiply(neck.matrixWorld);
    let z = 9;
    for (const p of outline()) z = Math.min(z, spot.copy(p).applyMatrix4(inSeat).z);
    return -z * BODY_SCALE - SEAT_BACK;
  };
  /** A seat stops whoever leans back in it: the back comes up straight, then the head tips forward. */
  const againstSeat = () => {
    for (const [part, most] of [
      [spine, Math.max(0, -spine.rotation.x)],
      [neck, NOD],
    ] as const) {
      const from = part.rotation.x;
      for (let i = 0; i < 4; i++) {
        const deep = intoSeat();
        if (deep < 0.002) return;
        part.rotation.x = Math.min(from + most, part.rotation.x + deep / (part === spine ? 0.75 : 0.35));
      }
    }
  };
  const digs: { pivot: JointName; x: number; y: number; z: number; r: number; seed: number }[] = [];

  const bodyMeshes = meshes.slice();
  const face = createFaceKit(
    () => sculpt.faceHead(),
    c.skin,
    (c.top ^ c.hair ^ (c.bottom >> 3)) & 3,
    c.sex === 'f' && !c.vest,
    !!c.old,
    liveFaces(),
  );
  /** Badges, pockets and belts were placed on the slim trunk: push them out with the wide one. */
  const fitTrunk = () => {
    const skip = new Set<THREE.Object3D>([...Object.values(pivots), ...sculpt.meshes]);
    const big = variantFor(colors).big;
    for (const [p, k] of [
      [spine, chunkOf('spine', big)],
      [hips, chunkOf('hips', big)],
    ] as const)
      for (const ch of p.children) {
        if (skip.has(ch)) continue;
        // What it was last fitted for: a big head's trunk is a little wider or slimmer.
        const was = (ch.userData.fitted as readonly [number, number] | undefined) ?? [1, 1];
        const [w, h] = [k[0] / was[0], k[1] / was[1]];
        if (w === 1 && h === 1) continue;
        ch.userData.fitted = k;
        ch.position.set(ch.position.x * w, ch.position.y * h, ch.position.z * w);
        ch.scale.set(ch.scale.x * w, ch.scale.y * h, ch.scale.z * w);
        // Shot off for now: the size it comes back at has to fit too.
        const torn = ch.userData.torn as THREE.Vector3 | undefined;
        torn?.set(torn.x * w, torn.y * h, torn.z * w);
      }
  };
  /** Builds the sculpted body again for `colors` (its shapes are cached per variant). */
  const reshape = () => {
    const shown = bodyMeshes.length ? bodyMeshes[0]!.visible : true;
    sculpt.heal(); // Restore hidden base geometry before disposing the old body.
    for (const m of sculpt.meshes) {
      m.removeFromParent();
      // Each body has its own shapes (only the cached vertex data is shared), so the old ones
      // must be freed here: a new call restyles the suspect and leaked ~16 shapes every time.
      m.geometry.dispose();
      bodyMeshes.splice(bodyMeshes.indexOf(m), 1);
    }
    sculpt.dispose();
    sculpt = createSculptBody(colors, pivots);
    sculpt.setPants(pantsDown);
    for (const m of sculpt.meshes) m.visible = shown;
    bodyMeshes.push(...sculpt.meshes);
  };
  /** Puts what `colors` wears on again: hat, glasses and the rest. */
  const rewear = () => {
    const shown = bodyMeshes.length ? bodyMeshes[0]!.visible : true;
    const cloth = digs.length ? wear.meshes.filter(isCloth) : [];
    for (const m of wear.meshes) {
      m.removeFromParent();
      const i = bodyMeshes.indexOf(m);
      if (i >= 0) bodyMeshes.splice(i, 1);
    }
    for (const l of wear.loose) l.obj.removeFromParent();
    flying.length = 0;
    const old = wear.meshes;
    const own = [...(wear.skirts ?? []), ...(wear.flap ? [wear.flap] : [])];
    wear = addWear(colors, mounts);
    for (const m of wear.meshes) m.visible = shown;
    wear.meshes.filter(isCloth).forEach((m, i) => cloth[i] && copyHoles(cloth[i], m));
    old.forEach(mendCloth);
    for (const m of own) m.geometry.dispose();
    bodyMeshes.push(...wear.meshes);
    wearing = wearKey(colors);
  };
  /**
   * Anything worn over a hole (an apron, a name tag, a tie) is shot off with it, or it would float
   * over the wound and hide it.
   */
  const tear = (pivot: JointName, local: THREE.Vector3Like, radius: number) => {
    const home = pivots[pivot as PivotName];
    if (!home || holeStyle() === 'now') return;
    home.updateWorldMatrix(true, false);
    const world = home.localToWorld(_torn.set(local.x, local.y, local.z));
    for (const m of wear.meshes) {
      if (isCloth(m)) continue; // that gets a hole of its own: see `pierce`
      if (m.userData.torn || wear.loose.some((l) => l.obj === m)) continue;
      m.geometry.computeBoundingBox();
      m.updateWorldMatrix(true, false);
      const p = m.worldToLocal(_tornB.copy(world));
      if (
        m.geometry.boundingBox!.distanceToPoint(p) * BODY_SCALE >
        Math.max(radius * 0.9, holeStyle() === 'pro' ? 0.05 : 0)
      )
        continue;
      m.userData.torn = m.scale.clone();
      m.scale.setScalar(1e-4);
    }
  };
  fitTrunk();
  fitHead();
  bodyMeshes.push(...face.meshes);
  const rig: FaceRig | null = liveFaces()
    ? createFaceRig({
        seed: made,
        quirk: (c.top ^ c.hair ^ (c.bottom >> 3)) & 7,
        neck,
        root,
        head: () => sculpt.head,
        mesh: face.meshes[0]!,
        torn: face.torn,
      })
    : null;
  rig?.dressAs(c.skin, c.sex === 'f' && !c.vest, !!c.old);
  let clock = 0;
  /** Whether anybody asked for a face since the last picture; if not, the body gets on with its own. */
  let asked = false;
  /** When the face last moved, until when it has something going on, and what it showed. */
  let moved = -1;
  let busy = 0;
  let showed = '';
  const moveFace = (t: number, i: FaceInput) => {
    rig!.step(t, i);
    moved = t;
  };
  /** In every picture for whoever can be seen, speaks or was just hit; for the rest a few times a second. */
  const faceOn = (t: number, i: FaceInput) => {
    const now = `${i.performance?.name}|${i.face}|${!!i.shock}|${!!i.blind}`;
    if (now !== showed || i.speaking || i.opening || t < busy - 2) busy = t + 1.5;
    showed = now;
    const since = t - moved;
    if (t >= busy && since >= 0 && since < 0.4 && unseen(root, neck)) {
      away = true;
      return leaveOut({ root, neck, move: () => faceBack(t, i) });
    }
    if (away) faceBack(t, i);
    else moveFace(t, i);
  };
  /** After a gap: the head seems to come from elsewhere (never twice the same), or the way walked meanwhile swings the cheeks. */
  let elsewhere = 0;
  let away = false;
  const faceBack = (t: number, i: FaceInput) => {
    const e = neck.matrixWorld.elements;
    const y = e[13]!;
    away = false;
    elsewhere = elsewhere === 1.5 ? 3 : 1.5;
    e[13] = y + elsewhere;
    moveFace(t, i);
    e[13] = y;
  };
  // Held things sit in the middle of the big mitt, a size up so they are not lost in it.
  const held = group(R.hand, ...HELD_AT);
  held.scale.setScalar(HELD_SIZE);
  const gun = group(held, 0, 0, 0);
  // A size up again: a normal pistol vanishes against the goofy mitts.
  gun.scale.setScalar(1.5);
  // The hand's -y runs out along the arm, past the knuckles. The tool models point their barrel
  // along -z with the grip down -y: turn them so the barrel leaves the front of the fist (along the
  // arm) and the grip sits in the mitt. They used to point straight down out of the bottom of the
  // chunky mitt, so an aimed gun was hidden inside the fist and forearm.
  gun.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 1, 0),
    ),
  );
  const tools = createMateTools(gun);
  gun.visible = false;
  const knife = group(held, 0, 0, 0);
  const handSize = () => (colors.sex === 'f' && !colors.vest ? FEM : 1);
  knife.add(inFist('knife', handSize())!);
  knife.visible = false;
  /** How far a spot is outside the trunk and the neck, standing straight: what worn things lie on. */
  const fitOf = (on: WornOn): BodyFit => {
    const leg = LEG_PARTS[on];
    if (leg) return { depth: (p) => sculpt.depth(leg, p) };
    const up = on === 'spine' ? 0 : on === 'hips' ? RIG.spineY : on === 'neck' ? -RIG.neckY : null;
    if (up === null) return NO_BODY;
    return {
      depth: ({ x, y, z }) =>
        Math.min(
          sculpt.depth('spine', { x, y: y - up, z }),
          sculpt.depth('hips', { x, y: y - up + RIG.spineY, z }),
          sculpt.depth('neck', { x, y: y - up - RIG.neckY, z }),
        ),
    };
  };
  const carry = createCarry(
    held,
    { spine, neck, head: browMount, hips, footL: LL.knee, footR: RL.knee, handL: L.hand, thighL: LL.hip, thighR: RL.hip, shinL: LL.knee, shinR: RL.knee }, // prettier-ignore
    (feet, strapped) => {
      colors = { ...colors, feet, strapped: strapped || undefined };
      remake();
    },
    fitOf,
    handSize,
  );
  // Whether their phone is out: the model itself is the carry's, so it comes and goes like everything else.
  const phone = group(held, 0, 0, 0);
  phone.visible = false;
  const smoke = group(R.hand, 0.02, -0.15, 0.07);
  smoke.visible = false;
  const cuffs = wornCuffs(root, [L.el, R.el], RIG.foreArm * 1.17);
  let pen: THREE.Group | null = null;

  /** Corners of a small thing in the hand (a phone, a glass), in the hand's space: they stay out of the face too. */
  let propKey = '';
  let propPoints: THREE.Vector3[] = [];
  /**
   * Things that needn't keep out of the face: a weapon, and a phone that is meant to be against the ear.
   * On its way down from there too, or the arm is pushed round behind the head.
   */
  let atEar = -Infinity;
  const apart = (t: number) => {
    if (carry.kind() === 'phoneEar' || carry.kind() === 'foodBagArm') atEar = t;
    return gun.visible || knife.visible || Math.abs(t - atEar) < 0.8;
  };
  const propCorners = (): THREE.Vector3[] => {
    const key = carry.kind() ?? '';
    if (key === propKey) return propPoints;
    // Still on its way into the hand: its size isn't its own yet.
    if (carry.settled()) propKey = key;
    propPoints = [];
    held.updateMatrix();
    const box = new THREE.Box3();
    held.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.computeBoundingBox();
      const m = new THREE.Matrix4();
      for (let q: THREE.Object3D = mesh; q !== R.hand; q = q.parent!) {
        q.updateMatrix();
        m.premultiply(q.matrix);
      }
      box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(m));
    });
    const size = box.getSize(new THREE.Vector3());
    if (box.isEmpty() || Math.max(size.x, size.y, size.z) > 0.4) return propPoints;
    for (let i = 0; i < 8; i++)
      propPoints.push(
        new THREE.Vector3(
          i & 1 ? box.max.x : box.min.x,
          i & 2 ? box.max.y : box.min.y,
          i & 4 ? box.max.z : box.min.z,
        ),
      );
    return propPoints;
  };

  /** The ends of whatever is in the fist, gun or bag, in `held`'s space: they stay out of walls and the ground. */
  let endsKey = '';
  let ends: THREE.Vector3[] = [];
  const endsOf = (): THREE.Vector3[] => {
    const { tool, rise } = tools.look();
    const key = `${gun.visible ? tool : ''} ${tools.long() ?? ''} ${knife.visible} ${carry.kind() ?? ''}`;
    if (key === endsKey) return ends;
    // Still on its way into the hand: its size isn't its own yet.
    if (carry.settled() && (!gun.visible || rise === 1)) endsKey = key;
    const box = new THREE.Box3();
    held.updateWorldMatrix(true, true);
    const back = held.matrixWorld.clone().invert();
    held.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(back.clone().multiply(mesh.matrixWorld)));
    });
    ends = [];
    const { min, max } = box;
    if (!box.isEmpty() && min.distanceTo(max) > 0.12)
      for (let i = 0; i < 8; i++) ends.push(new THREE.Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)); // prettier-ignore
    return ends;
  };
  const shoulderAt = new THREE.Vector3();
  const hipsAt = new THREE.Vector3();
  const wallOut = new THREE.Vector3();
  const chestTurn = new THREE.Quaternion();
  /** What is solid round here, for the arms: worked out once a picture. */
  let nearby: ReturnType<typeof solidsBy> = [];
  const wallsHere = () => {
    spine.updateWorldMatrix(true, false);
    const near = (nearby = solidsBy(shoulderAt.setFromMatrixPosition(spine.matrixWorld)));
    if (!near.length) return undefined;
    spine.getWorldQuaternion(chestTurn).invert();
    return (p: THREE.Vector3, sh: THREE.Object3D, r: number, out: THREE.Vector3) => {
      shoulderAt.copy(sh.position).applyMatrix4(spine.matrixWorld);
      const d = deepIn(near, p.applyMatrix4(spine.matrixWorld), shoulderAt, r * BODY_SCALE, out);
      if (d) out.applyQuaternion(chestTurn);
      return d / BODY_SCALE;
    };
  };
  const R_ELBOW = POSE_KEYS.indexOf('elR');
  const bag = bagHold();
  /** A bag in the hand is carried clear of the body: never while they lie, or with a gun out instead. */
  const clearHung = (t: number, raised: number) => {
    const hung = gun.visible || knife.visible ? undefined : carry.hanging();
    if (hung) {
      R.sh.updateWorldMatrix(true, false);
      const up = shoulderAt.setFromMatrixPosition(R.sh.matrixWorld).y - hips.getWorldPosition(hipsAt).y;
      if (up > 0.15) {
        const wall = nearby.length
          ? (p: THREE.Vector3) =>
              deepIn(nearby, p, shoulderAt.setFromMatrixPosition(R.sh.matrixWorld), 0.01, wallOut)
          : undefined;
        const depth = (part: JointName, p: THREE.Vector3) => sculpt.depth(part, p);
        clearBag({ shoulder: R.sh, elbow: R.el }, hung.spot, hung.shell, pivots, root, depth, groundY, wall, hung.rest, bag, t, raised, hung.hugged); // prettier-ignore
        return true;
      }
    }
    bag.t = -1;
    bag.carrier = null;
    return false;
  };
  const tip = createTip();
  const noPop = createNoPop([L.sh, L.el, R.sh, R.el]);
  const twist = createTwistEase([L, R]);
  const tipHeld = (t: number) => {
    R.sh.updateWorldMatrix(true, false);
    shoulderAt.setFromMatrixPosition(R.sh.matrixWorld);
    // (Glass stops hands, not a muzzle: people do aim out through a window.)
    const solid = nearby.some((s) => s.glass) ? nearby.filter((s) => !s.glass) : nearby;
    tipUp(held, endsOf(), solid, shoulderAt, groundY, tip, t);
  };

  // Rest offsets: applySkeleton moves pivots freely, applyPose puts them back.
  const restPos = new Map<PivotName, THREE.Vector3>();
  for (const [name] of PARENTS) restPos.set(name, pivots[name].position.clone());
  const worlds = new Map<PivotName, THREE.Matrix4>(PARENTS.map(([n]) => [n, new THREE.Matrix4()]));
  let free = false;
  let ragdoll = false;
  const setAnkles = () => {
    sculpt.setAnkle('L', steps.ankles[0]);
    sculpt.setAnkle('R', steps.ankles[1]);
  };
  // Going down and getting up: the joints go from where they were last drawn to where they are now.
  const joints = PARENTS.map(([n]) => pivots[n]);
  const from = joints.map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() }));
  let crossAt = -9;
  let crossFor = 0;
  let drawn = false;
  /** When this body was last drawn. */
  let drawnAt = 0;
  const crossover = (t: number, over: number, to: THREE.Vector3Like = root.position) => {
    crossAt = -9;
    // A cut, a seek or another call: nothing to blend from.
    if (!drawn || t < drawnAt || t - drawnAt > 0.5) return;
    joints.forEach((j, i) => {
      from[i]!.p.copy(j.position);
      from[i]!.q.copy(j.quaternion);
    });
    // Somewhere else altogether: that is a cut too.
    if (rootWas.p.distanceTo(to as THREE.Vector3) > 2) return;
    from[0]!.p.copy(rootWas.p);
    from[0]!.q.copy(rootWas.q);
    crossAt = t;
    crossFor = over;
  };
  const rootWas = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const settle = (t: number) => {
    if (t < drawnAt) crossAt = -9;
    drawn = true;
    drawnAt = t;
    const u = (t - crossAt) / (crossFor || 1);
    if (u >= 0 && u < 1) {
      const k = 1 - u * u * (3 - 2 * u);
      joints.forEach((j, i) => {
        j.position.lerp(from[i]!.p, k);
        j.quaternion.slerp(from[i]!.q, k);
      });
    }
    rootWas.p.copy(root.position);
    rootWas.q.copy(root.quaternion);
  };
  /** The last thing that is done to a pose or a fall: the hands (and limp feet) lie on the ground, not in it. */
  const offFloor = (limp: boolean) => {
    const low = limp || liftOut(pivots);
    // Somebody on their feet has `clearArms` for this.
    if (limp) hips.updateWorldMatrix(true, false);
    const near = limp ? solidsBy(_near.setFromMatrixPosition(hips.matrixWorld)) : [];
    for (const a of [L, R]) {
      a.el.updateWorldMatrix(true, false);
      bendClear(a.el, a.hand.position, a.hand.quaternion, HAND_POINTS[a === L ? 'L' : 'R'], near);
      bendOut(a.el, a.hand.position, a.hand.quaternion, HAND_POINTS[a === L ? 'L' : 'R']);
    }
    if (!low) return;
    [LL, RL].forEach((l, i) => {
      if (!limp) {
        l.hip.updateWorldMatrix(true, false);
        bendOut(l.hip, l.knee.position, l.knee.quaternion, SHIN_POINTS);
      }
      l.knee.updateWorldMatrix(true, false);
      bendClear(l.knee, ANKLE, steps.ankles[i as 0 | 1], FOOT_POINTS, near);
      bendOut(l.knee, ANKLE, steps.ankles[i as 0 | 1], FOOT_POINTS);
    });
    setAnkles();
  };
  /** The time of the live pose being set, or null for a pose on its own. */
  let live: number | null = null;
  let lastPose: readonly number[] = [];
  let character: CharacterRig | null = null;
  let wantCharacter = true;
  // Lost limbs (plan 08, step L8): the joint a limb hangs from shrinks to nothing, taking what it
  // holds with it, and a raw stump sits where it was.
  const LIMB_PIVOT: Record<string, THREE.Object3D> = {
    handL: L.hand,
    armL: L.el,
    handR: R.hand,
    armR: R.el,
    legL: LL.knee,
    legR: RL.knee,
  };
  const stumps = new Map<string, THREE.Mesh>();
  let lostNow: readonly { limb: string }[] = [];
  let lostKey = '';
  /** The pants bunched up over the shoes, made when they first come down. */
  let bunched: THREE.Mesh[] = [];
  let pantsDown = false;
  const applyLost = () => {
    for (const [limb, pivot] of Object.entries(LIMB_PIVOT)) {
      const gone = lostNow.some((l) => l.limb === limb);
      const k = gone ? 0.001 : 1;
      pivot.scale.setScalar(k);
      character?.setBoneScale(pivot, k);
      let stump = stumps.get(limb);
      if (gone && !stump) {
        stump = stumpMesh(limb.startsWith('leg') ? 0.235 : limb.startsWith('arm') ? 0.18 : 0.13);
        pivot.parent!.add(stump);
        stumps.set(limb, stump);
      }
      if (!stump) continue;
      stump.visible = gone;
      stump.position.copy(pivot.position); // at the joint, where the limb hung
    }
  };
  const showCharacter = () => {
    const on = !!character && wantCharacter;
    for (const m of bodyMeshes) m.visible = !on;
    if (character) character.object.visible = on;
    if (!on) free = true; // pivots may have been moved onto the bones
  };

  /** The body again for `colors`, with the same holes in the same places on the new shape. */
  const remake = () => {
    const wounds = digs.slice();
    variant = variantFor(colors);
    reshape();
    fingers.dress();
    shape = shapeKey(colors);
    const nextWear = wearKey(colors);
    // Knocked off already: a hat that is on the ground stays there.
    if (nextWear !== wearing && !flying.length) rewear();
    fitTrunk();
    fitHead();
    carry.refit();
    if (lostNow.length) applyLost();
    face.sync();
    rig?.dress(true);
    // The same holes, in the same places on the new shape.
    for (const d of wounds) {
      const [w, h] = sculpt.scaleOf(d.pivot);
      const at = _torn.set(d.x * w, d.y * h, d.z * w);
      if (d.pivot === 'neck') {
        // The skin is somewhere else on this head: come in from outside to find it.
        const mid = new THREE.Vector3(0, 0.17 * h, 0);
        const inward = mid.clone().sub(at).normalize();
        const from = mid.clone().addScaledVector(inward, -1.2);
        const skin = sculpt.probe('neck', from, inward, 1.2).enter;
        if (skin && skin.distanceTo(at) < 0.4) at.set(skin.x, skin.y, skin.z);
      }
      sculpt.carve(d.pivot, at, d.r, d.seed, true);
    }
    setAnkles();
  };

  rig?.dress();
  return {
    root,
    get head() {
      return sculpt.head;
    },
    gun,
    tools,
    handSize,
    knife,
    phone,
    smoke,
    setCuffs(on, half) {
      cuffs.set(on, half);
      // The arms have moved since this picture's own update.
      if (half) cuffs.update();
    },
    headMount,
    pivots,
    bodyMeshes,
    carry,
    markFree() {
      free = true;
    },
    rig,
    bent(pivot, local) {
      if (!rig || pivot !== neck) return local;
      const k = sculpt.head.scale.x;
      return rig.bent(local.clone().divideScalar(k)).multiplyScalar(k);
    },
    setClock(t) {
      clock = t;
    },
    carve(pivot, local, radius, seed, later) {
      dig(pivot as PivotName, local, radius, seed, later);
      // The parts run into each other at the joints: whatever else the hole reaches is dug too, or the
      // neighbour's cloth would show, whole, in the bottom of it.
      const own = pivots[pivot as PivotName];
      for (const near of JOINED[pivot as PivotName] ?? []) {
        const other = pivots[near];
        if (other.scale.x < 0.5) continue; // shot off
        own.updateWorldMatrix(true, false);
        other.updateWorldMatrix(true, false);
        const p = other.worldToLocal(own.localToWorld(_near.copy(local as THREE.Vector3)));
        const reach = near.startsWith('hand') ? 0.1 : 0.6;
        if (sculpt.depth(near, p) * BODY_SCALE < radius * reach) dig(near, p, radius, seed, true);
      }
      busy = clock + 1.5;
      if (rig && pivot === 'neck') {
        const k = sculpt.head.scale.x;
        rig.wound(local.x / k, local.y / k, local.z / k, clock, radius / BODY_SCALE / k);
      }
      if (pivot === 'neck' || pivot === 'spine') rig?.cough(clock);
      tear(pivot, local, radius);
    },
    shotHand: (side, at, dir) => fingers.shot(side, at, dir),
    pierce(at, dir, rin, rout) {
      const d = _near.copy(dir as THREE.Vector3).normalize();
      for (const m of wear.meshes) if (isCloth(m)) pierce(m, at, d, rin, rout);
    },
    partHit(pivot, at, dir) {
      const own = pivots[pivot as PivotName];
      if (!own) return pivot;
      own.updateWorldMatrix(true, false);
      const d = new THREE.Vector3().copy(dir as THREE.Vector3).normalize();
      const a = new THREE.Vector3().copy(at as THREE.Vector3).addScaledVector(d, -0.08);
      const b = own.localToWorld(a.clone().add(d));
      const wa = own.localToWorld(a.clone());
      let best: JointName = pivot;
      let first = sculpt.probe(pivot, a, d, 0.6).enter?.distanceTo(a) ?? 1e9;
      for (const near of SHOWN) {
        if (near === pivot) continue;
        const other = pivots[near];
        if (other.scale.x < 0.5) continue;
        other.updateWorldMatrix(true, false);
        const p = other.worldToLocal(wa.clone());
        const q = other.worldToLocal(b.clone()).sub(p).normalize();
        const far = sculpt.probe(near, p, q, 0.6).enter?.distanceTo(p) ?? 1e9;
        if (far < first - 0.004) {
          first = far;
          best = near;
        }
      }
      return best;
    },
    colorAt: (pivot, local) => sculpt.colorAt(pivot, local)?.getHex() ?? null,
    probe(pivot, from, dir, maxDist) {
      return sculpt.probe(pivot, from, dir, maxDist);
    },
    heal() {
      digs.length = 0;
      sculpt.heal();
      fingers.heal();
      wear.meshes.forEach(mendCloth);
      for (const m of wear.meshes)
        if (m.userData.torn) {
          m.scale.copy(m.userData.torn as THREE.Vector3);
          m.userData.torn = undefined;
        }
      for (const item of wear.loose)
        if (item.obj.parent !== item.home) {
          item.home.add(item.obj);
          item.obj.position.set(0, 0, 0);
          item.obj.rotation.set(0, 0, 0);
          item.obj.scale.set(1, 1, 1);
        }
      flying.length = 0;
      fitHead();
      rig?.heal();
    },
    sculptShown() {
      return !(character && wantCharacter);
    },
    fitOf,
    look() {
      return colors;
    },
    setLost(lost) {
      const key = lost?.map((l) => l.limb).join() ?? '';
      if (key === lostKey) return;
      lostKey = key;
      lostNow = lost ?? [];
      applyLost();
    },
    setPants(down) {
      if (down === pantsDown) return;
      pantsDown = down;
      sculpt.setPants(down);
      for (const m of bunched) {
        m.removeFromParent();
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      bunched = [];
      if (!down) return;
      const cloth = toonUnique({ color: colors.bottom });
      for (const knee of [LL.knee, RL.knee])
        for (const [y, r, thick] of PANTS_FOLDS) {
          const m = new THREE.Mesh(new THREE.TorusGeometry(r, thick, 7, 18), cloth);
          m.rotation.set(Math.PI / 2 + y * 0.9, 0.12, 0);
          m.position.set(0, y, -0.01);
          m.castShadow = true;
          knee.add(m);
          bunched.push(m);
        }
    },
    disposePerformance() {
      sculpt.dispose();
      face.disposePerformance();
      rig?.release();
    },
    setFace(f, opening, eyes, performance, more) {
      if (!rig) return face.set(f, opening, eyes, performance);
      asked = true;
      faceOn(clock, {
        face: f,
        eyes,
        performance,
        opening: ((opening ?? 0) & 3) / 3,
        neck: !ragdoll,
        ...more,
      });
    },
    setCharacter(rig) {
      if (character && character !== rig) character.object.removeFromParent();
      character = rig;
      if (lostNow.length) applyLost();
      showCharacter();
    },
    setBig(on) {
      if (!!colors.big === on) return;
      colors = { ...colors, big: on || undefined };
      remake();
    },
    setBareHead(on) {
      for (const l of wear.loose) if (l.what === 'hat') l.obj.visible = !on;
    },
    setBare(on) {
      if (on !== !!colors.bare) this.setLook({ ...colors, bare: on });
    },
    setLook(look) {
      // Wear fields left out mean none (a look without them is a plain tee on an average build).
      colors = {
        ...colors,
        outfit: undefined,
        build: undefined,
        hat: undefined,
        glasses: undefined,
        sex: undefined,
        hairdo: undefined,
        old: undefined,
        barefoot: undefined,
        bare: undefined,
        big: undefined,
        ...look,
      };
      variant = variantFor(colors);
      const nextShape = shapeKey(colors);
      const nextWear = wearKey(colors);
      const reshaped = nextShape !== shape;
      if (reshaped) {
        digs.length = 0;
        reshape();
        shape = nextShape;
      } else sculpt.setLook(colors);
      fingers.dress();
      const fem = colors.sex === 'f' && !colors.vest;
      if (rig) rig.dressAs(colors.skin, fem, !!colors.old);
      else {
        face.setSkin(colors.skin);
        face.setFem(fem);
        face.setOld(!!colors.old);
      }
      face.sync();
      if (nextWear !== wearing || flying.length) rewear();
      fitTrunk();
      fitHead();
      if (reshaped) carry.refit();
      rig?.dress(true);
    },
    knockOff(t, dx, dz, what = 'hat') {
      let any = false;
      const l = Math.hypot(dx, dz) || 1;
      for (const item of wear.loose) {
        if (item.obj.parent !== item.home || (what !== 'all' && item.what !== what)) continue;
        const scene = root.parent;
        if (!scene) continue;
        scene.attach(item.obj); // keeps where it is in the world
        const kick = item.what === 'hat' ? 2.6 : 1.6;
        flying.push({
          obj: item.obj,
          v: new THREE.Vector3((dx / l) * kick, 2.2, (dz / l) * kick),
          spin: new THREE.Vector3(6 * Math.sign(dz || 1), 3, -5 * Math.sign(dx || 1)),
          last: t,
        });
        any = true;
      }
      return any;
    },
    useCharacter(on) {
      wantCharacter = on;
      showCharacter();
    },
    fitRoof(t, inCar) {
      driving = inCar;
      const dt = t - sunkAt;
      sunkAt = t;
      if (inCar) {
        againstSeat();
        const top = neck.getWorldPosition(new THREE.Vector3()).y + crown() * BODY_SCALE;
        sunk = Math.max(0, top - root.position.y - HEADROOM);
      } else if (sunk) sunk = dt < 0 || dt > 0.5 ? 0 : Math.max(0, sunk - dt * 0.4);
      root.position.y -= sunk;
    },
    update(t) {
      clock = t;
      // A stump rides the joint it replaced (ragdolls move the joints about).
      for (const [limb, stump] of stumps)
        if (stump.visible) {
          const pv = LIMB_PIVOT[limb]!;
          stump.position.copy(pv.position);
          stump.quaternion.copy(pv.quaternion);
        }
      sculpt.update(t);
      cuffs.update();
      if (smoke.visible && !smoke.children.length) smoke.add(cigarette());
      if (wear.flap) drapeFlap(wear.flap, legs);
      for (const m of wear.skirts ?? []) drapeSkirt(m, legs);
      // Put on over the rest later (a gown).
      for (const g of pivots.hips?.children ?? [])
        if (g.children[0]?.name === LAID) drapeSkirt(g.children[0] as THREE.Mesh, legs);
      const wheel = [driving && onWheel(L), driving && onWheel(R)] as const;
      [L, R].forEach((a, i) => {
        if (wheel[i]) a.hand.quaternion.copy(WHEEL_WRISTS[i]!);
      });
      const two = free || driving || gun.visible || knife.visible ? undefined : carry.inBoth();
      const both = two ? secondHand(L, two.kind, two.spot, handSize()) > 0.5 : false;
      const mine = !(character && wantCharacter);
      carry.phone(phone.visible);
      const { clench } = this;
      const hold = clench ? undefined : gun.visible ? 'gun' : knife.visible ? 'knife' : carry.kind();
      fingers.step(
        t,
        mine && viewerNear(root.position),
        {
          ...(hold ? { hold } : {}),
          ...(clench ? {} : net ? { doing: [inNet(t, 0), inNet(t, 1)] as const } : doing ? { doing } : {}),
          wheel: clench ? [true, true] : wheel,
          both,
          bent: [Math.abs(L.el.rotation.x), Math.abs(R.el.rotation.x)],
        },
        mine,
      );
      carry.update(t, bag.carrier ?? undefined);
      face.sync(); // a wound on the head takes the face with it
      for (const f of flying) {
        const dt = Math.min(Math.max(t - f.last, 0), 0.1);
        f.last = t;
        const floor = groundY(f.obj.position.x, f.obj.position.z) + 0.03;
        if (!dt || f.obj.position.y <= floor) continue;
        f.v.y -= 9.8 * dt;
        f.obj.position.addScaledVector(f.v, dt);
        f.obj.rotation.x += f.spin.x * dt;
        f.obj.rotation.y += f.spin.y * dt;
        f.obj.rotation.z += f.spin.z * dt;
        if (f.obj.position.y <= floor) {
          // Landed: flat on the ground, where it fell.
          f.obj.position.y = floor;
          f.obj.rotation.x = Math.round(f.obj.rotation.x / Math.PI) * Math.PI;
          f.obj.rotation.z = 0;
        }
      }
      if (character && wantCharacter) character.update(t, ragdoll, lastPose);
      // Passers-by, drivers, partners: nobody tells them what to feel, but they blink and look about.
      if (rig && !asked) faceOn(t, { neck: !ragdoll });
      asked = false;
    },
    applySkeleton(skel, t = clock) {
      if (!ragdoll) {
        crossover(t, FALL_S, skel.root.p);
      }
      bag.t = -1;
      bag.carrier = null;
      life.reset();
      mover?.reset();
      doing = undefined;
      if (pen) pen.visible = false;
      acting.reset();
      free = true;
      ragdoll = true;
      if (falls) {
        let i = 0;
        for (const [name] of PARENTS) {
          jointMatrix(skel[name], worlds.get(name)!).toArray(falls.data, i);
          i += 16;
        }
        falls.run(0, i, i);
        i = 0;
        for (const [name, parent] of PARENTS) {
          _local.fromArray(falls.data, i).decompose(pivots[name].position, pivots[name].quaternion, _scale);
          if (parent) pivots[name].position.divideScalar(BODY_SCALE);
          i += 16;
        }
      } else
        for (const [name, parent] of PARENTS) {
          const world = jointMatrix(skel[name], worlds.get(name)!);
          _local.copy(world);
          if (parent) _local.premultiply(_inv.copy(worlds.get(parent)!).invert());
          _local.decompose(pivots[name].position, pivots[name].quaternion, _scale);
          // Sim joints are in world metres; pivots live under the scaled root.
          if (parent) pivots[name].position.divideScalar(BODY_SCALE);
        }
      twist.apply(t);
      steps.reset();
      hill.reset();
      for (const i of [0, 1]) {
        // Loose feet, clear of the floor. The shin's own axes say how it lies.
        const e = worlds.get(i ? 'kneeR' : 'kneeL')!.elements;
        const floor = groundY(e[12]! - e[4]! * SHIN * BODY_SCALE, e[14]! - e[6]! * SHIN * BODY_SCALE);
        const ankleY = (e[13]! - e[5]! * SHIN * BODY_SCALE - floor) / BODY_SCALE;
        steps.loose(i as 0 | 1, ankleY, Math.atan2(-e[9]!, e[5]!), 0.25);
      }
      settle(t);
      noPop.follow(t);
      if (colors.hat === 'fireHelmet' || (colors.hairdo === 'bun' && colors.sex === 'f')) lollOver(neck);
      offFloor(true);
    },
    setNet(hands) {
      net = hands;
    },
    jolt(t, k, dx, dz, up = 1, side = 0) {
      const l = Math.hypot(dx, dz) || 1;
      mover?.hit({ t, k, dx: dx / l, dz: dz / l, up, side });
      busy = Math.max(busy, t + 1.5);
      if (Math.abs(t - clock) < 0.3) rig?.flinch(k, dx, dz);
      life.hit(t, k, dx, dz);
    },
    applyLivePose(a, f) {
      const sway = (mover ??= moves.body?.())?.step(f, a, life.gait);
      if (sway) {
        // He is where his weight has got to, and so are his feet.
        const [dx, dz] = [sway[SWAY.x]!, sway[SWAY.z]!];
        root.position.x += dx;
        root.position.z += dz;
        f = { ...f, x: f.x + dx, z: f.z + dz };
      }
      live = f.t;
      this.applyPose(life.apply(a, f, !!sway));
      live = null;
      // A taser undoes crossed arms.
      const folded = f.tased !== undefined ? undefined : f.hurtArms ? life.clutch : f.folded;
      const signing = folded === 'signing';
      const limpHand = (side: 'L' | 'R') => !!f.hurtArms?.includes(side);
      const fingers = f.fingers && ([limpHand('L') ? null : f.fingers[0], limpHand('R') ? null : f.fingers[1]] as const); // prettier-ignore
      doing = signing ? ['write', null] : fingers;
      if (signing && !pen) L.hand.add((pen = penInLeft(handSize())));
      if (pen) pen.visible = signing;
      const stand = () => {
        if (sway) {
          const add = (r: THREE.Euler, i: number) => {
            r.x += sway[i]!;
            r.y += sway[i + 1]!;
            r.z += sway[i + 2]!;
          };
          add(spine.rotation, SWAY.spine);
          add(neck.rotation, SWAY.neck);
          for (const [arm, i] of [
            [L, SWAY.arms],
            [R, SWAY.arms + 3],
          ] as const) {
            arm.sh.rotation.x += sway[i]!;
            arm.sh.rotation.z += sway[i + 1]!;
            arm.el.rotation.x = Math.max(Math.min(arm.el.rotation.x, -2.3), arm.el.rotation.x + sway[i + 2]!);
          }
          hips.position.y -= sway[SWAY.sink]! / BODY_SCALE;
          hips.rotation.z += sway[SWAY.hipRoll]!;
        }
        const roll = hips.rotation.z;
        hill.undo(steps.ankles);
        steps.apply(root, hips, legs, life.gait);
        hill.apply(root, hips, legs, steps.ankles, steps.feet, f.t);
        // The hips rock from leg to leg; the back takes it up, so the head rides level
        // (less so for someone who is barely on their feet).
        const rock = (hips.rotation.z - roll) * (1 - 0.6 * (life.gait.loose ?? 0));
        spine.rotation.z -= rock * 0.75;
        neck.rotation.z -= rock * 0.25;
        // The pose, where they look and how they act can together ask for more than a neck has.
        neck.rotation.y = Math.max(-NECK, Math.min(NECK, neck.rotation.y));
        setAnkles();
        settle(f.t);
      };
      const clear = () => {
        fold.apply([L, R], folded, [!!f.fingers?.[0], !!f.fingers?.[1]], f.t);
        clearArms(pivots, variant, apart(f.t) ? [] : propCorners(), around, f.t, wallsHere());
        offFloor(false);
        const hung = clearHung(f.t, THREE.MathUtils.smoothstep(-(a[R_ELBOW] ?? 0), 0.7, 1));
        noPop.apply(f.t);
        if (hung) held.quaternion.identity();
        else tipHeld(f.t);
      };
      steps.pose(hips, legs);
      if (!f.acting) {
        acting.reset();
        stand();
        return clear();
      }
      const o = acting.step(a, { ...f, voice: f.voice ?? 0, ...f.acting });
      hips.position.x = o.hipsX;
      hips.position.y += o.hipsY;
      hips.rotation.y = o.hipsYaw;
      hips.rotation.z = o.hipsRoll;
      for (const l of [LL, RL]) {
        l.hip.rotation.x += o.thigh;
        l.hip.rotation.y = o.legYaw;
        l.hip.rotation.z = o.legRoll;
        l.knee.rotation.x += o.knee;
      }
      spine.rotation.x += o.spineX;
      spine.rotation.y += o.spineYaw;
      spine.rotation.z = o.spineRoll;
      neck.rotation.x += o.neckX;
      neck.rotation.y += o.neckYaw;
      neck.rotation.z = o.neckRoll;
      for (const [arm, [x, z, el]] of [
        [L, o.arms[0]],
        [R, o.arms[1]],
      ] as const) {
        arm.sh.rotation.x += x;
        arm.sh.rotation.z += z;
        arm.el.rotation.x += el;
      }
      stand();
      clear();
    },
    applyPose(a) {
      if (live !== null) {
        if (ragdoll) crossover(live, RISE_S);
      } else {
        // Just a pose (sitting in the car): nothing is left of the last step they took.
        drawn = false;
        steps.reset();
        hill.reset();
        for (const q of steps.ankles) q.identity();
        setAnkles();
      }
      ragdoll = false;
      lastPose = a;
      if (free) {
        free = false;
        for (const [name] of PARENTS) {
          if (name === 'root') continue;
          pivots[name].position.copy(restPos.get(name)!);
          pivots[name].quaternion.identity();
        }
      }
      const v = (i: number) => a[i] ?? 0;
      hips.position.set(0, hipHeight(v(0)), 0);
      hips.rotation.set(v(1), 0, 0);
      spine.rotation.set(v(2), v(3), 0);
      neck.rotation.set(v(4), v(5), 0);
      L.sh.rotation.set(v(6), 0, v(7));
      L.el.rotation.x = v(8);
      R.sh.rotation.set(v(9), 0, v(10));
      R.el.rotation.x = v(11);
      L.hand.quaternion.identity();
      R.hand.quaternion.identity();
      LL.hip.rotation.set(v(12), 0, 0);
      LL.knee.rotation.set(v(13), 0, 0);
      RL.hip.rotation.set(v(14), 0, 0);
      RL.knee.rotation.set(v(15), 0, 0);
    },
  };
}
