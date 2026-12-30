import * as THREE from 'three';
import { elsewhere } from './elsewhere';
import type { Seat } from './fireKit';
import { wetAt, type Cut } from './waterCuts';

/**
 * The one flame everything in the game burns with (Eric picked it from three, Dec 23): fat balls of fire
 * that roll up out of each seat, redden and pinch out, made of the same stuff as the smoke, with sparks
 * and a glow on the ground. A function of the time alone (no state), three draw calls, no lights.
 */
const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 91.7 + k * 233.1) * 43758.5453;
  return v - Math.floor(v);
};
const cycle = (v: number) => ((v % 1) + 1) % 1;

let glowMat: THREE.Material | null = null;
let sparkMat: THREE.Material | null = null;
const GLOW_FRAG = /* glsl */ `
varying vec2 vUv;
void main() {
  float k = max(0.0, 1.0 - length(vUv - 0.5) * 2.0);
  gl_FragColor = vec4(1.0, 0.16, 0.012, k * k * 0.7);
  #include <colorspace_fragment>
}`;

const mat4 = new THREE.Matrix4();
const at = new THREE.Vector3();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const s = new THREE.Vector3();
const tint = new THREE.Color();
const LEAST = new THREE.Vector3(1e-4, 1e-4, 1e-4);

export const HOT = [0xfff3b0, 0xffc933, 0xff8a12, 0xf0480a, 0xa81c06].map((c) => new THREE.Color(c));

/** A ball of fire: lumpy, and drawn up to a lick at the top. */
export function lump(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, 2);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.16 * Math.sin(x * 11 + z * 5) * Math.cos(y * 9 + x * 4);
    const up = Math.max(0, y) * 2;
    p.setXYZ(i, x * k * (1 - 0.45 * up) + 0.1 * up * up, y * k * (1 + 0.75 * up), z * k * (1 - 0.45 * up));
  }
  return g;
}

/** Fat balls of fire rolling up out of each seat, leaning in together, reddening and pinching out. */
function blobs(seats: Seat[]) {
  const EACH = 8;
  const count = seats.length * EACH;
  const mesh = new THREE.InstancedMesh(
    lump(),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    count,
  );
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
  return {
    mesh,
    draw(t: number, size: number, cuts: readonly Cut[], space: THREE.Object3D) {
      const [o, sc] = [space.position, space.scale];
      for (let i = 0; i < count; i++) {
        const p = seats[i % seats.length]!;
        const k = cycle(t * (0.75 + rnd(i, 1) * 0.5) + rnd(i, 2));
        const h = p.h * size;
        const pull = 1 - 0.65 * k;
        let r = h * (0.36 + 0.3 * rnd(i, 5)) * Math.min(1, 0.45 + k * 3.2) * (1 - k) ** 0.75;
        at.set(
          p.x * pull + Math.sin(t * 3.1 + i) * 0.1 * k,
          p.y + 0.1 * h + k * h * 1.75,
          p.z * pull + Math.cos(t * 2.7 + i * 1.7) * 0.1 * k,
        );
        if (cuts.length) {
          // Water through it: what is in the way goes out, and the rest is thrown to either side.
          const wet = wetAt(cuts, o.x + at.x * sc.x, o.y + at.y * sc.y, o.z + at.z * sc.z, 1.35);
          if (wet.k > 0) {
            r *= Math.max(0, 1 - wet.k * 2.2);
            at.x += (wet.x * wet.k * 0.55) / sc.x;
            at.z += (wet.z * wet.k * 0.55) / sc.z;
            at.y *= 1 - 0.5 * wet.k;
          }
        }
        e.set(0, i, Math.sin(t * 2 + i) * 0.25 * k);
        mesh.setMatrixAt(
          i,
          mat4.compose(at, q.setFromEuler(e), s.set(r, r * (1.05 + 1.1 * k), r).max(LEAST)),
        );
        const f = Math.min(HOT.length - 1.001, (0.2 + k * 1.25 + Math.hypot(p.x, p.z) * 0.22) * 3.4);
        tint.copy(HOT[Math.floor(f)]!).lerp(HOT[Math.floor(f) + 1]!, Math.round((f % 1) * 2) / 2);
        mesh.setColorAt(i, tint);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },
  };
}

/** The flames of one fire on these seats. */
export function flames(
  name: string,
  seats: Seat[],
): {
  group: THREE.Group;
  /** `cuts`: water going through it, in the space `space` stands in. */
  draw(t: number, size: number, cuts?: readonly Cut[], space?: THREE.Object3D): void;
} {
  const group = new THREE.Group();
  group.name = name;
  const cs = elsewhere.fire?.(name, seats);
  const body = cs ?? blobs(seats);
  body.mesh.frustumCulled = false;
  const SPARKS = 18;
  sparkMat ??= new THREE.MeshBasicMaterial({ color: 0xffb52e, toneMapped: false });
  const sparks = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.035), sparkMat, cs ? 0 : SPARKS);
  sparks.frustumCulled = false;
  glowMat ??= new THREE.ShaderMaterial({
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: GLOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMat);
  glow.position.y = 0.02;
  group.add(glow, body.mesh, sparks);
  const reach = Math.max(...seats.map((p) => Math.hypot(p.x, p.z)));
  const draw = (t: number, size: number, cuts: readonly Cut[] = [], space: THREE.Object3D = group) => {
    group.visible = size > 0.01;
    if (!group.visible) return;
    body.draw(t, size, cuts, space);
    glow.scale.setScalar(
      reach * 5 * Math.min(1.3, size) * (0.94 + 0.06 * Math.sin(t * 13) * Math.sin(t * 7.3)),
    );
    if (cs) return;
    for (let i = 0; i < SPARKS; i++) {
      const k = cycle(t * (0.35 + rnd(i, 7) * 0.4) + rnd(i, 8));
      const a = rnd(i, 9) * 6.3 + k * 2;
      const d = reach * (0.2 + 0.7 * rnd(i, 10)) + k * 0.3;
      at.set(Math.cos(a) * d, 0.3 + k * (1.6 + rnd(i, 11) * 1.6) * Math.min(1.3, size), Math.sin(a) * d);
      e.set(t * 5 + i, t * 7, i);
      s.setScalar(Math.max(1e-4, (1 - k) * Math.min(1, size) * Math.min(1, k * 10)));
      sparks.setMatrixAt(i, mat4.compose(at, q.setFromEuler(e), s));
    }
    sparks.instanceMatrix.needsUpdate = true;
  };
  draw(0, 1);
  return { group, draw };
}
