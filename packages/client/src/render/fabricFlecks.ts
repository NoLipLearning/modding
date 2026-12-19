import * as THREE from 'three';
import { hash32 } from './sculpt/sdf';

// Short, bounded flecks of thread in the garment colour. A single batch across all bodies.
export function createFabricFlecks(scene: THREE.Scene) {
  const pool = Array.from({ length: 48 }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    life: 0,
    spin: 0,
    length: 0,
    color: new THREE.Color(),
  }));
  const batch = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    pool.length,
  );
  batch.count = 0;
  batch.frustumCulled = false;
  scene.add(batch);
  let next = 0;
  const transform = new THREE.Object3D();
  return {
    start(at: THREE.Vector3, normal: THREE.Vector3Like, seed: number, tint: number, amount: number) {
      const rand = (i: number) => (hash32(seed, i) % 10000) / 10000;
      for (let j = 0; j < Math.min(10, Math.round(amount * 10)); j++) {
        const f = pool[next++ % pool.length]!,
          angle = j * 2.4 + rand(j),
          v = 0.6 + rand(j + 20);
        f.p.copy(at);
        f.v
          .set(Math.cos(angle) * v, Math.sin(angle) * v + 0.48, 0.2 * rand(j + 40))
          .addScaledVector(normal, 0.55);
        f.spin = angle;
        f.length = 0.005 + 0.011 * rand(j + 81);
        f.life = 0.17 + rand(j + 60) * 0.13;
        f.color.setHex(tint).multiplyScalar(j % 2 ? 0.34 : 1.25);
      }
    },
    update(dt: number) {
      let n = 0;
      for (const f of pool) {
        if (f.life <= 0) continue;
        f.life -= dt;
        if (f.life <= 0) continue;
        f.p.addScaledVector(f.v, dt);
        f.v.y -= dt * 5.5;
        transform.position.copy(f.p);
        const s = Math.min(1, f.life * 9);
        transform.scale.set(f.length * s, 0.002 * s, 0.0015 * s);
        transform.rotation.set(f.life * 6, f.spin, f.spin + f.life * 14);
        transform.updateMatrix();
        batch.setMatrixAt(n, transform.matrix);
        batch.setColorAt(n++, f.color);
      }
      batch.count = n;
      if (n) {
        batch.instanceMatrix.needsUpdate = true;
        batch.instanceColor!.needsUpdate = true;
      }
    },
    reset() {
      for (const f of pool) f.life = 0;
      next = 0;
      batch.count = 0;
    },
  };
}
