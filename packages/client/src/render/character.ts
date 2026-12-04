import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { JointName } from '@ci/sim';
import { setFlat } from './style';
import { loadGltf, PACKS, setAnisotropy } from './assets';

/**
 * Quaternius Universal Base Characters driven by the sim. The box rig in `humanView` stays the
 * source of truth (it carries the gun, phone, wounds and face-blur anchor); this skinned body is
 * layered on top:
 *  - standing still in the neutral pose, walking or running: a Universal Animation Library clip
 *    plays, and the box pivots are moved to follow the animated bones;
 *  - any other sim pose (hands up, kneeling, prone, aiming...) and ragdolls: each bone copies the
 *    world rotation of its box pivot (a fixed per-bone offset maps the box rest pose onto the
 *    character's rest pose).
 * Clip time is the sim/replay time, so the incident video shows the same animation as live play.
 */

export type CharacterAssets = { body: GLTF; clips: Map<string, THREE.AnimationClip> };
export type CharacterLook = { skin: 'dark' | 'light' };

const BODY = 'Superhero_Male_FullBody.gltf';
const LIGHT_SKIN = 'packs/base-characters/Base Characters/Textures/T_Superhero_Male_Ligh.png';
const CLIPS = { idle: 'Idle_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', run: 'Sprint_Loop' } as const;
type ClipKey = keyof typeof CLIPS;
const CLIP_KEYS = Object.keys(CLIPS) as ClipKey[];

let pending: Promise<CharacterAssets | null> | null = null;
/** Loads the base body and the animation library once. Null if either pack is missing. */
export function loadCharacterAssets(): Promise<CharacterAssets | null> {
  pending ??= Promise.all([
    loadGltf(`${PACKS.characters}${BODY}`),
    loadGltf(`${PACKS.animations}UAL1_Standard.glb`),
  ]).then(([body, anims]) => {
    if (!body || !anims) return null;
    const clips = new Map<string, THREE.AnimationClip>();
    for (const name of Object.values(CLIPS)) {
      const c = anims.animations.find((a) => a.name === name);
      if (!c) continue;
      // Rotations only (plus the pelvis bob): the library's bone offsets belong to its mannequin.
      const tracks = c.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'pelvis.position');
      clips.set(name, new THREE.AnimationClip(name, c.duration, tracks));
    }
    return { body, clips };
  });
  return pending;
}

let lightSkin: THREE.Texture | null = null;

/** Bone -> box pivot, plus the child the bone is aimed at when lining up the rest poses. */
const MAP: readonly (readonly [string, JointName, string | null, 1 | -1 | 0])[] = [
  ['pelvis', 'hips', null, 0],
  ['spine_01', 'spine', 'neck_01', 1],
  ['neck_01', 'neck', 'Head', 1],
  ['upperarm_l', 'shoulderL', 'lowerarm_l', -1],
  ['lowerarm_l', 'elbowL', 'hand_l', -1],
  ['hand_l', 'handL', 'middle_01_l', -1],
  ['upperarm_r', 'shoulderR', 'lowerarm_r', -1],
  ['lowerarm_r', 'elbowR', 'hand_r', -1],
  ['hand_r', 'handR', 'middle_01_r', -1],
  ['thigh_l', 'hipL', 'calf_l', -1],
  ['calf_l', 'kneeL', 'foot_l', -1],
  ['thigh_r', 'hipR', 'calf_r', -1],
  ['calf_r', 'kneeR', 'foot_r', -1],
];
/** Box rest height of the hips pivot (`humanView`). */
const HIPS_Y = 0.97;

export type CharacterHost = {
  root: THREE.Group;
  pivots: Partial<Record<JointName, THREE.Object3D>>;
  /** Tells the box rig its pivots were moved and must be reset before the next pose. */
  markFree(): void;
};
export type CharacterRig = {
  object: THREE.Object3D;
  /** Call after the box rig was posed for time `t`. */
  update(t: number, ragdoll: boolean, pose: readonly number[]): void;
  /** Shrinks the bone that follows `pivot` (and everything past it) to nothing, or back: a lost limb. */
  setBoneScale(pivot: THREE.Object3D, scale: number): void;
};

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _mInv = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

type BoneInfo = {
  bone: THREE.Bone;
  pivot: THREE.Object3D | null;
  /** Bone world rotation when its pivot's world rotation is the root's (box rest pose). */
  offset: THREE.Quaternion;
  restQ: THREE.Quaternion;
  restP: THREE.Vector3;
  clipQ: THREE.Quaternion;
  clipP: THREE.Vector3;
  /** World rotation after blending, filled parents first. */
  worldQ: THREE.Quaternion;
};

export function createCharacterRig(
  host: CharacterHost,
  assets: CharacterAssets,
  look: CharacterLook,
  maxAniso: number,
): CharacterRig {
  const model = cloneSkinned(assets.body.scene);
  const holder = new THREE.Group();
  holder.add(model);
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false; // ragdolls leave the bind-pose bounds far behind
    if (look.skin === 'light' && m.isSkinnedMesh) {
      const mat = (m.material as THREE.MeshToonMaterial).clone();
      setFlat(mat, true);
      if (/Superhero/.test(mat.name)) {
        lightSkin ??= new THREE.TextureLoader().load(encodeURI(LIGHT_SKIN), undefined, undefined, () =>
          console.warn(`asset not loaded (${LIGHT_SKIN})`),
        );
        lightSkin.flipY = false;
        lightSkin.colorSpace = THREE.SRGBColorSpace;
        mat.map = lightSkin;
      }
      m.material = mat;
    }
  });
  setAnisotropy(model, maxAniso);

  const byName = new Map<string, THREE.Bone>();
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) byName.set(o.name, o as THREE.Bone);
  });
  const pelvis = byName.get('pelvis')!;
  // Bones in hierarchy order (parents first).
  const bones: THREE.Bone[] = [];
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone);
  });

  // Scale so the pelvis sits where the box rig's hips do.
  holder.updateMatrixWorld(true);
  const pelvisY = pelvis.getWorldPosition(_v).y;
  holder.scale.setScalar(HIPS_Y / pelvisY);
  holder.updateMatrixWorld(true);

  // Bend the bind (T-)pose into the box rest pose: limbs straight down, spine and neck straight up.
  for (const [name, , child, dir] of MAP) {
    if (!child || !dir) continue;
    const b = byName.get(name)!;
    const c = byName.get(child)!;
    const from = c.getWorldPosition(_v).sub(b.getWorldPosition(_v2)).normalize();
    const turn = _q.setFromUnitVectors(from, dir > 0 ? UP : DOWN);
    const world = b.getWorldQuaternion(_q2).premultiply(turn);
    const parentQ = b.parent!.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(parentQ.invert().multiply(world));
    b.updateMatrixWorld(true);
  }

  const info = new Map<THREE.Bone, BoneInfo>();
  for (const bone of bones)
    info.set(bone, {
      bone,
      pivot: null,
      offset: bone.getWorldQuaternion(new THREE.Quaternion()),
      restQ: bone.quaternion.clone(),
      restP: bone.position.clone(),
      clipQ: new THREE.Quaternion(),
      clipP: new THREE.Vector3(),
      worldQ: new THREE.Quaternion(),
    });
  for (const [name, pivot] of MAP) info.get(byName.get(name)!)!.pivot = host.pivots[pivot] ?? null;
  // Pelvis position in the hips pivot's frame (rest pose: hips pivot at (0, HIPS_Y, 0), unrotated).
  const pelvisInHips = pelvis.getWorldPosition(new THREE.Vector3()).sub(_v.set(0, HIPS_Y, 0));
  const mapped = MAP.map(([name, pivot]) => [info.get(byName.get(name)!)!, pivot] as const);

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<ClipKey, THREE.AnimationAction>();
  for (const k of CLIP_KEYS) {
    const clip = assets.clips.get(CLIPS[k]);
    if (!clip) continue;
    const a = mixer.clipAction(clip);
    a.play();
    a.setEffectiveWeight(0);
    actions.set(k, a);
  }
  const weights: Record<ClipKey, number> = { idle: 1, walk: 0, jog: 0, run: 0 };

  host.root.add(holder);

  let lastT = Number.NaN;
  const lastPos = new THREE.Vector3();
  let speed = 0;
  /** 0 = animation clip, 1 = follow the box pivots. */
  let follow = 1;

  return {
    object: holder,
    setBoneScale(pivot, scale) {
      for (const [i] of mapped) if (i.pivot === pivot) i.bone.scale.setScalar(scale);
    },
    update(t, ragdoll, pose) {
      const dt = t - lastT;
      const continuous = dt >= 0 && dt < 0.5;
      const pos = host.root.position;
      if (continuous && dt > 1e-4)
        speed += (Math.hypot(pos.x - lastPos.x, pos.z - lastPos.z) / dt - speed) * Math.min(1, dt * 12);
      else if (!continuous) speed = 0;
      lastPos.copy(pos);
      lastT = t;

      const neutral =
        Math.abs((pose[0] ?? HIPS_Y) - HIPS_Y) < 0.05 && pose.slice(1).every((v) => Math.abs(v) < 0.2);
      let clip: ClipKey = 'idle';
      if (speed > 3.2) clip = 'run';
      else if (speed > 1.7) clip = 'jog';
      else if (speed > 0.35) clip = 'walk';
      const target = ragdoll || (clip === 'idle' && !neutral) ? 1 : 0;
      const k = continuous && !ragdoll ? 1 - Math.exp(-10 * Math.max(dt, 0)) : 1;
      follow += (target - follow) * k;
      let sum = 0;
      for (const c of CLIP_KEYS) sum += weights[c] += ((c === clip ? 1 : 0) - weights[c]) * k;
      for (const [c, a] of actions) {
        a.setEffectiveWeight(weights[c] / sum);
        a.time = t % a.getClip().duration;
      }

      // 1. Clip pose.
      if (follow < 0.999) mixer.update(0);
      for (const b of bones) {
        const i = info.get(b)!;
        if (follow < 0.999) {
          i.clipQ.copy(b.quaternion);
          i.clipP.copy(b.position);
        } else {
          i.clipQ.copy(i.restQ);
          i.clipP.copy(i.restP);
        }
      }
      // 2. Blend towards the box pivots, parents first.
      host.root.updateMatrixWorld(true);
      const armatureQ = model.getWorldQuaternion(_q2);
      for (const b of bones) {
        const i = info.get(b)!;
        const parentQ =
          b.parent && info.has(b.parent as THREE.Bone)
            ? info.get(b.parent as THREE.Bone)!.worldQ
            : b.parent!.getWorldQuaternion(armatureQ);
        let target = i.restQ;
        if (i.pivot)
          target = _q
            .copy(parentQ)
            .invert()
            .multiply(i.pivot.getWorldQuaternion(new THREE.Quaternion()).multiply(i.offset));
        b.quaternion.copy(i.clipQ).slerp(target, follow);
        b.position.copy(i.clipP);
        if (b === pelvis && i.pivot && follow > 0) {
          const w = _v.copy(pelvisInHips).applyMatrix4(i.pivot.matrixWorld);
          b.parent!.updateWorldMatrix(false, false);
          const local = b.parent!.worldToLocal(w);
          b.position.lerp(local, follow);
        }
        i.worldQ.copy(parentQ).multiply(b.quaternion);
      }
      holder.updateMatrixWorld(true);

      // 3. While a clip shows, move the box pivots onto the bones so props and wounds follow.
      if (follow < 0.999) {
        for (const [i, name] of mapped) {
          const p = i.pivot;
          if (!p || name === 'root') continue;
          const worldQ = i.bone
            .getWorldQuaternion(new THREE.Quaternion())
            .multiply(_q.copy(i.offset).invert());
          const worldP = i.bone.getWorldPosition(new THREE.Vector3());
          if (name === 'hips') worldP.sub(_v.copy(pelvisInHips).applyQuaternion(worldQ));
          _m.compose(worldP, worldQ, _v2.set(1, 1, 1));
          _m.premultiply(_mInv.copy(p.parent!.matrixWorld).invert());
          _m.decompose(p.position, p.quaternion, _v2);
          p.updateMatrixWorld(true);
        }
        host.markFree();
      }
    },
  };
}
