import * as THREE from 'three';
import { groundY } from './terrain';

/** Lumps of lawn thrown up behind the back wheels of a car crossing one. Drawn only. */
const MAX = 70;
const LIFE = 1.6;
export function createClods(parent: THREE.Object3D) {
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.075, 0),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    MAX,
  );
  mesh.name = 'clods';
  mesh.frustumCulled = false;
  mesh.count = 0;
  const [mud, grass] = [new THREE.Color(0x4a2f18), new THREE.Color(0x4d7a35)];
  for (let i = 0; i < MAX; i++) mesh.setColorAt(i, i % 3 ? mud : grass);
  parent.add(mesh);
  type Clod = { t: number; x: number; z: number; vx: number; vy: number; vz: number; r: number };
  const list: (Clod | undefined)[] = Array.from({ length: MAX });
  let n = 0;
  let last = -1;
  const o = new THREE.Object3D();
  return {
    throw(car: { pos: { x: number; z: number }; yaw: number; speed: number }, t: number): void {
      if (Math.abs(t - last) < 0.02) return;
      last = t;
      const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
      for (const side of [-0.8, 0.8]) {
        const j = () => Math.random() - 0.5;
        const back = car.speed * 0.25 + 1 + Math.random() * 2;
        list[n++ % MAX] = {
          t,
          x: car.pos.x - s * 1.6 + c * side,
          z: car.pos.z - c * 1.6 - s * side,
          vx: -s * back + j() * 2,
          vz: -c * back + j() * 2,
          vy: 2.4 + Math.random() * 2.4,
          r: Math.random() * 6,
        };
      }
    },
    apply(t: number): void {
      if (!n) return;
      list.forEach((k, i) => {
        const age = k ? t - k.t : -1;
        if (!k || age < 0 || age > LIFE) o.scale.setScalar(0);
        else {
          const land = (k.vy + Math.sqrt(k.vy * k.vy + 19.6 * 0.15)) / 9.8;
          const a = Math.min(age, land);
          const x = k.x + k.vx * a;
          const z = k.z + k.vz * a;
          o.position.set(x, groundY(x, z) + Math.max(0.03, 0.15 + k.vy * a - 4.9 * a * a), z);
          o.rotation.set(k.r + a * 7, k.r, a * 5);
          o.scale.setScalar(Math.min(1, (LIFE - age) * 3) * (0.6 + (i % 5) * 0.2));
        }
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.count = MAX;
      mesh.instanceMatrix.needsUpdate = true;
      if (n && t - last > LIFE) {
        n = 0;
        mesh.count = 0;
        list.fill(undefined);
      }
    },
  };
}
