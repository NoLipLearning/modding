import * as THREE from 'three';
import { BODY_SCALE } from '@ci/sim';
import { unbent } from './faceBend';
import { holeStyle } from './goreStyle';
import { hits as host, plainShape } from './hitPass';

/**
 * Loose cloth (a robe's skirt, an apron's, a ski mask): too big to be shot off in one piece, so a
 * round goes through it and leaves a ragged, bloody hole. The holes are cut in the material, so any
 * number of corners will do, and the way out is as big as the hole in the body behind it.
 */
const MAX = 8;
type Cloth = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
type Holes = {
  at: THREE.Vector4[];
  count: { value: number };
  plain: THREE.Material;
  cut: THREE.Material;
  next: number;
  /** Its number in C#, in the Unity version. */
  id: number;
};

/** Marks a worn mesh as cloth that takes holes. `trims` (hems sewn on it) get the same holes as the cloth. */
export const asCloth = (m: THREE.Mesh, trims: THREE.Mesh[] = []): void => {
  m.userData.cloth = true;
  if (trims.length) m.userData.trims = trims;
  for (const t of trims) t.userData.cloth = t.userData.trim = true;
};
export const isCloth = (m: THREE.Mesh): boolean => !!m.userData.cloth;

function open(m: Cloth): Holes {
  const was = m.userData.holes as Holes | undefined;
  if (was) return was;
  // A mask bends with the face: the holes go in underneath the bend, which is put back on by itself.
  const plain = unbent(m.material);
  const mat = plain.clone();
  const holes: Holes = {
    at: Array.from({ length: MAX }, () => new THREE.Vector4()),
    count: { value: 0 },
    plain,
    cut: mat,
    next: 0,
    id: host?.Cloth() ?? -1,
  };
  const before = plain.onBeforeCompile;
  const key = plain.customProgramCacheKey();
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = (s, r) => {
    before.call(plain, s, r);
    s.uniforms.uHoles = { value: holes.at };
    s.uniforms.uHoleN = holes.count;
    s.uniforms.uHoleSize = { value: m.scale }; // live: a big head's trunk is fitted after this
    // Cloth that is laid over the knees keeps its holes where they were made in it.
    const spot = m.geometry.hasAttribute('rest') ? 'rest' : 'position';
    s.vertexShader =
      `${spot === 'rest' ? 'attribute vec3 rest;\n' : ''}varying vec3 vCloth;\nuniform vec3 uHoleSize;\n` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n vCloth = ${spot} * uHoleSize;`,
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
    // Ragged all round, but smooth where the angle spins on the spot (it drew little stars there).
    float turn = smoothstep(.2, .8, length(vec2(q.y, q.x + q.z)) / max(length(q), 1e-4));
    float rag = 1. + turn * (.16 * sin(a * 5. + float(i) * 2.1) + .1 * sin(a * 11. + float(i)));
    float hole = uHoles[i].w * rag;
    if (length(q) < hole) discard;
    // A wet edge, and the blood runs down from it: a hand's width at most, however big the hole.
    q.xz *= 1. + .7 * clamp(-q.y / (uHoles[i].w * 2.), 0., 1.);
    q.y += clamp(-q.y, 0., min(uHoles[i].w * 1.6, .05));
    wet = max(wet, step(length(q), hole + min(uHoles[i].w * .6, .016)));
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .004, .008), wet); }`,
      );
  };
  mat.customProgramCacheKey = () => key + (m.geometry.hasAttribute('rest') ? '/holesRest' : '/holes');
  m.material = mat;
  m.userData.holes = holes;
  return holes;
}

const ray = new THREE.Raycaster();
const from = new THREE.Vector3();
const corner = new THREE.Vector3();
/** Puts a hole in `m` wherever the shot passes through it: `rin` metres the first time, `rout` after that. */
export function pierce(
  m: THREE.Mesh,
  at: THREE.Vector3Like,
  dir: THREE.Vector3,
  rin: number,
  rout: number,
): void {
  if (holeStyle() === 'now' || m.userData.trim) return;
  m.updateWorldMatrix(true, false);
  ray.set(from.copy(at as THREE.Vector3).addScaledVector(dir, -0.4), dir);
  ray.far = 1.2;
  const mesh = m as Cloth;
  const through = host ? cross(m, dir) : -1;
  if (host && through >= 0) {
    if (!through) return;
    for (const c of [mesh, ...((m.userData.trims as Cloth[] | undefined) ?? [])]) {
      const o = open(c);
      host.Pierce(o.id, rin, rout);
      told(o);
    }
    return;
  }
  const side = mesh.material.side;
  mesh.material.side = THREE.DoubleSide;
  const hits = ray.intersectObject(mesh, false);
  mesh.material.side = side;
  let last = -1;
  hits.forEach((h, i) => {
    if (h.distance - last < 0.03) return; // the two faces of one thin sheet
    last = h.distance;
    const p = m.worldToLocal(h.point);
    const rest = m.geometry.getAttribute('rest');
    if (rest && h.face && h.barycoord) {
      p.set(0, 0, 0);
      [h.face.a, h.face.b, h.face.c].forEach((v, k) =>
        p.addScaledVector(corner.fromBufferAttribute(rest, v), h.barycoord!.getComponent(k)),
      );
    }
    p.multiply(m.scale);
    for (const c of [mesh, ...((m.userData.trims as Cloth[] | undefined) ?? [])]) {
      const o = open(c);
      o.at[o.next % MAX]!.set(p.x, p.y, p.z, (i ? rout : rin) / BODY_SCALE);
      o.next++;
      o.count.value = Math.min(MAX, o.next);
    }
  });
}

const about = new Float64Array(42);
const inv = new THREE.Matrix4();
const slots = new Float64Array(32);
/** The Unity version looks for them in C# (HitHost.cs). How often it went through, or -1: not on this one. */
function cross(m: THREE.Mesh, dir: THREE.Vector3): number {
  const g = plainShape(m);
  if (!g) return -1;
  about.set(m.matrixWorld.elements);
  about.set(inv.copy(m.matrixWorld).invert().elements, 16);
  about.set([from.x, from.y, from.z, dir.x, dir.y, dir.z, ray.far, m.scale.x, m.scale.y, m.scale.z], 32);
  const rest = m.geometry.getAttribute('rest');
  if (rest && !(rest.array instanceof Float32Array)) return -1;
  return host!.Cross(g.places, g.triangles, (rest?.array as Float32Array | undefined) ?? null, about);
}
/** What C# knows of the holes, for the paint. */
function told(o: Holes): void {
  o.count.value = host!.Holes(o.id, slots);
  o.at.forEach((v, i) => (i < o.count.value ? v.fromArray(slots, i * 4) : v));
}

/** How many holes are in it. */
export const holesIn = (m: THREE.Mesh): number => (m.userData.holes as Holes | undefined)?.count.value ?? 0;

/** Whole again (`heal`), or taken off for good: gives the material back. */
export function mendCloth(m: THREE.Mesh): void {
  const o = m.userData.holes as Holes | undefined;
  if (!o) return;
  o.cut.dispose();
  m.material = o.plain;
  delete m.userData.holes;
}
/** The same person dressed again (the grill call's big heads): the holes go with them. */
export function copyHoles(old: THREE.Mesh, now: THREE.Mesh): void {
  const o = old.userData.holes as Holes | undefined;
  if (!o) return;
  const n = open(now as Cloth);
  host?.Copy(o.id, n.id);
  o.at.forEach((v, i) => n.at[i]!.copy(v));
  n.next = o.next;
  n.count.value = o.count.value;
}
