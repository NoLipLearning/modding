import { viewPass } from './viewPass';
const microFX = viewPass('microFX', 512);
import * as THREE from 'three';
import { elsewhere } from './elsewhere';
import { groundY, layOnHill } from './terrain';

/**
 * Rubber left on the road by hard stops and fast turns: thin dark strips laid behind the rear
 * tyres. One instanced mesh holds them all (one draw call); when it is full the oldest strips are
 * reused. Drawn only, so co-op never needs to agree on them.
 */
export const SKID_CAP = 600;
/** Where every wheel leaves its own (elsewhere.ts), up to three on top of each other for the darkest. */
const MANY = 1800;
/** Rear tyres in the car's own frame (x left, z forward). */
const TYRES = [
  { x: 0.78, z: -1.42 },
  { x: -0.78, z: -1.42 },
];
const Y = 0.024;
/** One layer of rubber of those that are laid on top of each other. */
const THIN = 0.34;
/** A gap longer than this (m) between two readings starts a fresh strip instead of a long streak. */
const MAX_SEG = 2.5;

export type SkidCar = { pos: { x: number; z: number }; yaw: number };

/** `mud`: brown ruts in a lawn instead of rubber on the road. */
export function createSkidMarks(parent: THREE.Object3D, mud = false) {
  const geo = new THREE.PlaneGeometry(mud ? 0.3 : 0.2, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: mud ? 0x3a2412 : 0x0c0c0c,
    transparent: true,
    opacity: mud ? 0.9 : elsewhere.cars ? THIN : 0.5,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const cap = elsewhere.cars ? MANY : SKID_CAP;
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.name = mud ? 'lawnRuts' : 'skidMarks';
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  parent.add(mesh);
  let next = 0;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);

  const tyres = (c: SkidCar) => {
    const s = Math.sin(c.yaw);
    const k = Math.cos(c.yaw);
    return TYRES.map((t) => ({ x: c.pos.x + t.x * k + t.z * s, z: c.pos.z - t.x * s + t.z * k }));
  };

  function strip(a: { x: number; z: number }, b: { x: number; z: number }, wide = 1, over = 0.04): void {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    if (microFX) {
      microFX.data.set([a.x, a.z, b.x, b.z, MAX_SEG]);
      microFX.run(2, 5, 4);
    }
    const len = microFX?.data[0] ?? Math.hypot(dx, dz);
    if (len < 0.02 || len > MAX_SEG) return;
    q.setFromAxisAngle(up, microFX?.data[1] ?? Math.atan2(dx, dz));
    pos.set(microFX?.data[2] ?? (a.x + b.x) / 2, Y, microFX?.data[3] ?? (a.z + b.z) / 2);
    pos.y += groundY(pos.x, pos.z);
    layOnHill(q, pos.x, pos.z);
    scale.set(wide, 1, len + over);
    mesh.setMatrixAt(next, m4.compose(pos, q, scale));
    next = (next + 1) % cap;
    mesh.count = Math.max(mesh.count, next === 0 ? cap : next);
    mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    /**
     * Where a car's rear tyres were last frame, or null. Pass back what this returns each frame;
     * strips are laid between the two while `on`.
     */
    track(
      c: SkidCar,
      on: boolean,
      was: { x: number; z: number }[] | null,
    ): { x: number; z: number }[] | null {
      if (!on) return null;
      const now = tyres(c);
      if (was) now.forEach((p, i) => strip(was[i]!, p));
      return now;
    },
    /** One strip of a tyre this wide (m), the darker the harder it slid (0 to 1). */
    lay(ax: number, az: number, bx: number, bz: number, dark: number, wide: number): void {
      for (let n = mud ? 1 : Math.ceil(dark * 3); n > 0; n--)
        strip({ x: ax, z: az }, { x: bx, z: bz }, wide / (mud ? 0.3 : 0.2), 0.01);
    },
    /** How many strips are on the road now. */
    count: () => mesh.count,
    clear(): void {
      mesh.count = 0;
      next = 0;
    },
  };
}
export type SkidMarks = ReturnType<typeof createSkidMarks>;
