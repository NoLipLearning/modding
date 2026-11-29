import * as THREE from 'three';
import { BODY_SCALE, type Joint, type JointName, type Skeleton } from '@ci/sim';
import { std } from './materials';
import type { CharacterRig } from './character';
import { addHumanDetail } from './humanDetail';
import { createLife, type LifeInput } from './life';

export type HumanColors = {
  skin: number;
  top: number;
  bottom: number;
  hair: number;
  vest?: boolean;
  gloves?: boolean;
};
export type HumanView = {
  root: THREE.Group;
  /** Joint groups named like the sim skeleton, so wounds attach to the same pivot the sim reports. */
  pivots: Partial<Record<JointName, THREE.Object3D>>;
  head: THREE.Mesh;
  gun: THREE.Group;
  knife: THREE.Group;
  phone: THREE.Group;
  applyPose(p: readonly number[]): void;
  /** Like `applyPose`, but eased and brought to life on screen: walk, breathing, head tracking (see `life.ts`). */
  applyLivePose(p: readonly number[], f: LifeInput): void;
  /** A hit at time `t` (strength `k`, 1 = a pistol round) that knocks the body along (`dx`, `dz`). */
  jolt(t: number, k: number, dx: number, dz: number): void;
  /** Places every joint exactly where a sim skeleton says (used for ragdolls). */
  applySkeleton(skel: Skeleton): void;
  /** The box body parts (not the gun or phone), hidden when a skinned character takes over. */
  bodyMeshes: THREE.Mesh[];
  /** Pivots were moved by something else; `applyPose` must reset them first. */
  markFree(): void;
  /** Swaps in a skinned character (see `render/character.ts`); the box parts are hidden. */
  setCharacter(rig: CharacterRig): void;
  /** Shows the skinned character (if one was set) or the box body. */
  useCharacter(on: boolean): void;
  /** Re-dresses the box body (skin, clothes, hair). */
  setLook(c: Omit<HumanColors, 'vest' | 'gloves'>): void;
  /** Call once per rendered frame after posing, with the sim (or replay) time. */
  update(t: number): void;
};

/** Joints with a pivot group (feet are part of the knee group). */
type PivotName = Exclude<JointName, 'footL' | 'footR'>;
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

/** Sim joints store R row-major with the joint's axes as columns. */
function jointMatrix(j: Joint, out: THREE.Matrix4): THREE.Matrix4 {
  const R = j.R;
  return out.set(R[0], R[1], R[2], j.p.x, R[3], R[4], R[5], j.p.y, R[6], R[7], R[8], j.p.z, 0, 0, 0, 1);
}

/**
 * Box-built person. Hierarchy and offsets must match `forwardKinematics` in @ci/sim exactly.
 * Faces +z at yaw 0; left side is +x.
 */
let made = 0;

export function createHumanView(c: HumanColors, parent: THREE.Object3D): HumanView {
  const life = createLife(++made * 7919);
  const root = new THREE.Group();
  root.scale.setScalar(BODY_SCALE); // box rig is authored at 1.96 m; sim skeleton applies the same scale
  parent.add(root);
  const hips = new THREE.Group();
  hips.position.y = 0.97;
  root.add(hips);
  const mSkin = std(c.skin, 0.62);
  const mTop = std(c.top, 0.92);
  const mBot = std(c.bottom, 0.86);
  const mShoe = std(0x121212, 0.7);
  const mHair = std(c.hair, 0.95);
  const meshes: THREE.Mesh[] = [];
  const part = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    p: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    meshes.push(m);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    p.add(m);
    return m;
  };
  const group = (p: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };
  part(new THREE.BoxGeometry(0.36, 0.22, 0.22), mBot, hips, 0, 0, 0);
  const spine = group(hips, 0, 0.08, 0);
  part(new THREE.BoxGeometry(0.42, 0.56, 0.25), mTop, spine, 0, 0.3, 0);
  if (c.vest) part(new THREE.BoxGeometry(0.44, 0.42, 0.28), std(0x121418, 0.8), spine, 0, 0.36, 0);
  const neck = group(spine, 0, 0.6, 0);
  part(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), mSkin, neck, 0, 0.03, 0);
  const head = part(new THREE.SphereGeometry(0.115, 16, 12), mSkin, neck, 0, 0.17, 0.01);
  head.scale.set(0.9, 1.1, 1);
  part(new THREE.SphereGeometry(0.122, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mHair, neck, 0, 0.19, -0.006);
  const arm = (side: number) => {
    const sh = group(spine, side * 0.26, 0.54, 0);
    part(new THREE.CylinderGeometry(0.056, 0.05, 0.3, 8), mTop, sh, 0, -0.15, 0);
    const el = group(sh, 0, -0.3, 0);
    part(new THREE.CylinderGeometry(0.048, 0.04, 0.27, 8), mTop, el, 0, -0.135, 0);
    const hand = group(el, 0, -0.29, 0);
    part(new THREE.BoxGeometry(0.07, 0.1, 0.04), c.gloves ? mShoe : mSkin, hand, 0, -0.02, 0);
    return { sh, el, hand };
  };
  const L = arm(1);
  const R = arm(-1);
  const leg = (side: number) => {
    const hip = group(hips, side * 0.1, -0.05, 0);
    part(new THREE.CylinderGeometry(0.075, 0.06, 0.45, 8), mBot, hip, 0, -0.225, 0);
    const knee = group(hip, 0, -0.45, 0);
    part(new THREE.CylinderGeometry(0.058, 0.045, 0.44, 8), mBot, knee, 0, -0.22, 0);
    part(new THREE.BoxGeometry(0.1, 0.07, 0.25), mShoe, knee, 0, -0.45, 0.05);
    return { hip, knee };
  };
  const LL = leg(1);
  const RL = leg(-1);
  meshes.push(
    ...addHumanDetail(c, {
      hips,
      spine,
      neck,
      hands: [L.hand, R.hand],
      shoulders: [L.sh, R.sh],
      knees: [LL.knee, RL.knee],
    }),
  );

  const bodyMeshes = meshes.slice();
  const gm = std(0x101114, 0.45, 0.6);
  const gun = group(R.hand, 0, 0, 0);
  part(new THREE.BoxGeometry(0.03, 0.17, 0.045), gm, gun, 0, -0.1, 0.03);
  part(new THREE.BoxGeometry(0.028, 0.05, 0.1), gm, gun, 0, -0.02, -0.01);
  gun.visible = false;
  const knife = group(R.hand, 0, 0, 0);
  part(new THREE.BoxGeometry(0.026, 0.11, 0.032), std(0x1a1410, 0.7, 0), knife, 0, -0.07, 0.03);
  part(new THREE.BoxGeometry(0.004, 0.2, 0.034), std(0xc8ccd2, 0.25, 0.9), knife, 0, -0.225, 0.03);
  knife.visible = false;
  const phone = group(R.hand, 0, 0, 0);
  part(new THREE.BoxGeometry(0.075, 0.15, 0.012), std(0x0a0a0c, 0.3, 0.3), phone, 0, -0.08, 0.035);
  const scr = part(
    new THREE.PlaneGeometry(0.066, 0.13),
    new THREE.MeshStandardMaterial({ color: 0, emissive: 0xaec8ff, emissiveIntensity: 1.6 }),
    phone,
    0,
    -0.08,
    0.042,
  );
  scr.castShadow = false;
  phone.visible = false;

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
  // Rest offsets: applySkeleton moves pivots freely, applyPose puts them back.
  const restPos = new Map<PivotName, THREE.Vector3>();
  for (const [name] of PARENTS) restPos.set(name, pivots[name].position.clone());
  const worlds = new Map<PivotName, THREE.Matrix4>(PARENTS.map(([n]) => [n, new THREE.Matrix4()]));
  let free = false;
  let ragdoll = false;
  let lastPose: readonly number[] = [];
  let character: CharacterRig | null = null;
  let wantCharacter = true;
  const showCharacter = () => {
    const on = !!character && wantCharacter;
    for (const m of bodyMeshes) m.visible = !on;
    if (character) character.object.visible = on;
    if (!on) free = true; // pivots may have been moved onto the bones
  };

  return {
    root,
    head,
    gun,
    knife,
    phone,
    pivots,
    bodyMeshes,
    markFree() {
      free = true;
    },
    setCharacter(rig) {
      if (character && character !== rig) character.object.removeFromParent();
      character = rig;
      showCharacter();
    },
    setLook(look) {
      mSkin.color.setHex(look.skin);
      mTop.color.setHex(look.top);
      mBot.color.setHex(look.bottom);
      mHair.color.setHex(look.hair);
    },
    useCharacter(on) {
      wantCharacter = on;
      showCharacter();
    },
    update(t) {
      if (character && wantCharacter) character.update(t, ragdoll, lastPose);
    },
    applySkeleton(skel) {
      life.reset();
      free = true;
      ragdoll = true;
      for (const [name, parent] of PARENTS) {
        const world = jointMatrix(skel[name], worlds.get(name)!);
        _local.copy(world);
        if (parent) _local.premultiply(_inv.copy(worlds.get(parent)!).invert());
        _local.decompose(pivots[name].position, pivots[name].quaternion, _scale);
        // Sim joints are in world metres; pivots live under the scaled root.
        if (parent) pivots[name].position.divideScalar(BODY_SCALE);
      }
    },
    jolt(t, k, dx, dz) {
      life.hit(t, k, dx, dz);
    },
    applyLivePose(a, f) {
      this.applyPose(life.apply(a, f));
    },
    applyPose(a) {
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
      hips.position.y = v(0);
      hips.rotation.x = v(1);
      spine.rotation.set(v(2), v(3), 0);
      neck.rotation.set(v(4), v(5), 0);
      L.sh.rotation.set(v(6), 0, v(7));
      L.el.rotation.x = v(8);
      R.sh.rotation.set(v(9), 0, v(10));
      R.el.rotation.x = v(11);
      LL.hip.rotation.x = v(12);
      LL.knee.rotation.x = v(13);
      RL.hip.rotation.x = v(14);
      RL.knee.rotation.x = v(15);
    },
  };
}
