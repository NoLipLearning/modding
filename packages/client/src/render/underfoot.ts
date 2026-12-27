import * as THREE from 'three';
import { groundY, layOnHill } from './terrain';
import { SHIN } from './steps';

/**
 * The soft dark patch where somebody touches the ground: under each shoe, a knee that is down, a body that is
 * lying there. The sun's shadow map only starts a hand's width away from what throws it (`shadow.bias` in
 * `levelView.ts`), and at night or on low graphics there is none, so a man on his knees seemed to float (Dec 27).
 * Every person of a scene is in one draw call, two triangles a patch. On screen only.
 */
type Feet = { knees: readonly THREE.Object3D[]; hips: THREE.Object3D; neck: THREE.Object3D };
export type Patch = { x: number; z: number; yaw: number; long: number; wide: number; dark: number };

const MOST = 144;
/** Nobody further off than this (m) gets one: it is a few pixels there. */
const FAR = 30;
const DARK = 0.85;
/** Just over the planks of the pier (`PLANKS` in edgeKit.ts). */
const OVER = 0.018;

/** Marks somebody as standing on the ground, for `patchesUnder`. */
export const plant = (root: THREE.Object3D, feet: Feet): void => void (root.userData.feet = feet);

/** 1 when it touches the ground, 0 from `gone` metres up. */
const near = (h: number, touch: number, gone: number): number =>
  h < -0.3 ? 0 : Math.max(0, Math.min(1, (gone - h) / (gone - touch)));

const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
/** One patch along the line from `a` to `b`, only as long as the part of it that is down. */
function between(downA: number, downB: number, pad: number, wide: number): Patch | null {
  const dark = Math.max(downA, downB);
  if (dark < 0.05) return null;
  const share = downB / (downA + downB);
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const both = Math.min(downA, downB) / dark;
  return {
    x: a.x + dx * share,
    z: a.z + dz * share,
    yaw: Math.atan2(dx, dz),
    long: Math.hypot(dx, dz) * both + pad * 2,
    wide: wide * 2,
    dark,
  };
}

/** Where this person touches the ground, as they are drawn now (world matrices up to date). */
export function patchesUnder(root: THREE.Object3D): Patch[] {
  const f = root.userData.feet as Feet | undefined;
  if (!f) return [];
  const out: (Patch | null)[] = f.knees.map((knee) => {
    a.setFromMatrixPosition(knee.matrixWorld);
    // The middle of the shoe, a little in front of the ankle.
    b.set(0, -SHIN, 0.05).applyMatrix4(knee.matrixWorld);
    const down = [
      near(a.y - groundY(a.x, a.z), 0.14, 0.32),
      near(b.y - groundY(b.x, b.z), 0.14, 0.4),
    ] as const;
    return between(...down, 0.32, 0.28);
  });
  a.setFromMatrixPosition(f.hips.matrixWorld);
  b.setFromMatrixPosition(f.neck.matrixWorld);
  const lying = Math.min(near(a.y - groundY(a.x, a.z), 0.3, 0.5), near(b.y - groundY(b.x, b.z), 0.3, 0.5));
  out.push(between(lying, lying, 0.35, 0.45));
  return out.filter((p) => p !== null);
}

function softSpot(): THREE.DataTexture {
  const n = 32;
  const px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r = Math.hypot(((i % n) + 0.5) / n - 0.5, (Math.floor(i / n) + 0.5) / n - 0.5) * 2;
    const v = Math.max(0, 1 - r);
    px.fill(Math.round(255 * Math.min(1, v * 1.5)), i * 4, i * 4 + 4);
  }
  const t = new THREE.DataTexture(px, n, n);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Draws them for everybody standing in `scene` itself. Make it before anything else hooks the scene's rendering. */
export function createUnderfoot(scene: THREE.Scene): THREE.InstancedMesh {
  const mat = new THREE.MeshBasicMaterial({
    map: softSpot(),
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    // What is there already, darkened by the patch.
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.OneMinusSrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, MOST);
  mesh.name = 'underfoot';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.count = 0;
  const dark = new THREE.Color();
  mesh.setColorAt(0, dark);
  scene.add(mesh);

  const eye = new THREE.Vector3();
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const lay = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0);
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (gl, sc, camera, ...rest) {
    before.call(this, gl, sc, camera, ...rest);
    eye.setFromMatrixPosition(camera.matrixWorld);
    let n = 0;
    for (const o of scene.children) {
      if (!o.userData.feet || !o.visible || at.setFromMatrixPosition(o.matrixWorld).distanceTo(eye) > FAR)
        continue;
      for (const p of patchesUnder(o)) {
        if (n === MOST) break;
        turn.setFromAxisAngle(UP, p.yaw);
        layOnHill(turn, p.x, p.z);
        at.set(p.x, groundY(p.x, p.z) + OVER, p.z);
        mesh.setMatrixAt(n, lay.compose(at, turn, size.set(p.wide, 1, p.long)));
        mesh.setColorAt(n++, dark.setScalar(p.dark * DARK));
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  };
  return mesh;
}
