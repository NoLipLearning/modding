import * as THREE from 'three';
import { BODY_SCALE } from '@ci/sim';
import { holeStyle } from './goreStyle';

/**
 * Loose cloth over the legs (a robe's skirt, an apron's): too big to be shot off in one piece, so a
 * round goes through it and leaves a ragged, bloody hole. The holes are cut in the material, so any
 * number of corners will do, and the way out is as big as the hole in the body behind it.
 */
const MAX = 8;
type Cloth = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
type Holes = { at: THREE.Vector4[]; count: { value: number }; plain: THREE.Material; next: number };

/** Marks a worn mesh as cloth that takes holes. */
export const asCloth = (m: THREE.Mesh): void => void (m.userData.cloth = true);
export const isCloth = (m: THREE.Mesh): boolean => !!m.userData.cloth;

function open(m: Cloth): Holes {
  const was = m.userData.holes as Holes | undefined;
  if (was) return was;
  const holes: Holes = {
    at: Array.from({ length: MAX }, () => new THREE.Vector4()),
    count: { value: 0 },
    plain: m.material,
    next: 0,
  };
  const mat = m.material.clone();
  const before = m.material.onBeforeCompile;
  const key = m.material.customProgramCacheKey();
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = (s, r) => {
    before.call(m.material, s, r);
    s.uniforms.uHoles = { value: holes.at };
    s.uniforms.uHoleN = holes.count;
    s.uniforms.uHoleSize = { value: m.scale }; // live: a big head's trunk is fitted after this
    s.vertexShader =
      'varying vec3 vCloth;\nuniform vec3 uHoleSize;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vCloth = position * uHoleSize;',
      );
    s.fragmentShader =
      `varying vec3 vCloth;\nuniform vec4 uHoles[${MAX}];\nuniform int uHoleN;\n` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{ float wet = 0.;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uHoleN) break;
    vec3 q = vCloth - uHoles[i].xyz;
    float a = atan(q.y, q.x + q.z);
    float rag = 1. + .16 * sin(a * 5. + float(i) * 2.1) + .1 * sin(a * 11. + float(i));
    float e = length(q) / (uHoles[i].w * rag);
    if (e < 1.) discard;
    // The blood runs down from the hole.
    q.y *= q.y < 0. ? .42 : 1.2;
    wet = max(wet, step(length(q) / (uHoles[i].w * rag), 1.75));
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .004, .008), wet); }`,
      );
  };
  mat.customProgramCacheKey = () => key + '/holes';
  m.material = mat;
  m.userData.holes = holes;
  return holes;
}

const ray = new THREE.Raycaster();
const from = new THREE.Vector3();
/** Puts a hole in `m` wherever the shot passes through it: `rin` metres the first time, `rout` after that. */
export function pierce(
  m: THREE.Mesh,
  at: THREE.Vector3Like,
  dir: THREE.Vector3,
  rin: number,
  rout: number,
): void {
  if (holeStyle() === 'now') return;
  m.updateWorldMatrix(true, false);
  ray.set(from.copy(at as THREE.Vector3).addScaledVector(dir, -0.4), dir);
  ray.far = 1.2;
  const mesh = m as Cloth;
  const side = mesh.material.side;
  mesh.material.side = THREE.DoubleSide;
  const hits = ray.intersectObject(mesh, false);
  mesh.material.side = side;
  let last = -1;
  hits.forEach((h, i) => {
    if (h.distance - last < 0.03) return; // the two faces of one thin sheet
    last = h.distance;
    const o = open(mesh);
    const p = m.worldToLocal(h.point).multiply(m.scale);
    o.at[o.next % MAX]!.set(p.x, p.y, p.z, (i ? rout : rin) / BODY_SCALE);
    o.next++;
    o.count.value = Math.min(MAX, o.next);
  });
}

/** How many holes are in it. */
export const holesIn = (m: THREE.Mesh): number => (m.userData.holes as Holes | undefined)?.count.value ?? 0;

/** Whole again (`heal`), or taken off for good: gives the material back. */
export function mendCloth(m: THREE.Mesh): void {
  const o = m.userData.holes as Holes | undefined;
  if (!o) return;
  (m.material as THREE.Material).dispose();
  m.material = o.plain;
  delete m.userData.holes;
}
/** The same person dressed again (the grill call's big heads): the holes go with them. */
export function copyHoles(old: THREE.Mesh, now: THREE.Mesh): void {
  const o = old.userData.holes as Holes | undefined;
  if (!o) return;
  const n = open(now as Cloth);
  o.at.forEach((v, i) => n.at[i]!.copy(v));
  n.next = o.next;
  n.count.value = o.count.value;
}
