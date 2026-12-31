import * as THREE from 'three';

/**
 * The K9 smelling food: his tongue hangs out, and drool runs from both corners of his mouth, stretches
 * and drips. It hangs on his head joint, and only two materials and three shapes are made, once.
 */
const PERIOD_S = 2.4;
/** The part of each run spent stretching; then the drop falls. */
const HANG = 0.72;
const LONG_M = 0.15;
const FALL_M = 0.42;
/** Corners of the mouth, from the head joint. */
const CORNERS = [
  { x: 0.036, y: -0.052, z: 0.195, off: 0 },
  { x: -0.036, y: -0.052, z: 0.195, off: 0.43 },
];

export function createDrool(): {
  root: THREE.Group;
  update(t: number, on: boolean): void;
  /** The same, worked out in Unity (`animalHost.ts`): numbers from `d[i]` on. */
  put(d: Float64Array, i: number): void;
  dispose(): void;
} {
  const root = new THREE.Group();
  root.visible = false;
  const pink = new THREE.MeshLambertMaterial({ color: 0xc9606c });
  const wet = new THREE.MeshLambertMaterial({ color: 0xdfeaf0, transparent: true, opacity: 0.75 });
  const lick = new THREE.SphereGeometry(1, 10, 8);
  // Its top is at the origin, so making it longer stretches it down.
  const thread = new THREE.CylinderGeometry(0.0022, 0.0034, 1, 5).translate(0, -0.5, 0);
  const bead = new THREE.SphereGeometry(0.0075, 6, 5);
  const tongue = new THREE.Mesh(lick, pink);
  tongue.scale.set(0.018, 0.038, 0.008);
  tongue.position.set(0, -0.076, 0.238);
  tongue.rotation.x = -0.25;
  root.add(tongue);
  const runs = CORNERS.map((c) => {
    const strand = new THREE.Mesh(thread, wet);
    const drop = new THREE.Mesh(bead, wet);
    strand.position.set(c.x, c.y, c.z);
    drop.position.set(c.x, c.y, c.z);
    root.add(strand, drop);
    return { ...c, strand, drop };
  });
  return {
    root,
    update(t, on) {
      root.visible = on;
      if (!on) return;
      // Panting.
      tongue.scale.y = 0.038 + Math.sin(t * 19) * 0.004;
      for (const r of runs) {
        const u = t / PERIOD_S + r.off;
        const f = u - Math.floor(u);
        const falling = f > HANG;
        const long = falling ? 0.02 : 0.02 + (LONG_M - 0.02) * (f / HANG) ** 2;
        r.strand.scale.y = long;
        const v = falling ? ((f - HANG) / (1 - HANG)) * 1.6 : 0;
        const y = falling ? LONG_M + (FALL_M - LONG_M) * v * v : long;
        r.drop.visible = y < FALL_M;
        r.drop.position.y = r.y - Math.min(FALL_M, y);
      }
    },
    put(d, i) {
      root.visible = d[i] === 1;
      if (!root.visible) return;
      tongue.scale.y = d[i + 1]!;
      runs.forEach((r, n) => {
        const k = i + 2 + n * 3;
        r.strand.scale.y = d[k]!;
        r.drop.visible = d[k + 1] === 1;
        r.drop.position.y = r.y - d[k + 2]!;
      });
    },
    dispose() {
      root.removeFromParent();
      for (const x of [pink, wet, lick, thread, bead]) x.dispose();
    },
  };
}
