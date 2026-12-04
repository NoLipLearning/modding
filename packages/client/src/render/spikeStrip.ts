import * as THREE from 'three';
import { toon } from './style';

type End = { x: number; z: number };
type Laid = { a: End; b: End };

/** Strips a scene can show at once (two per patrol car, two cars). */
const MAX = 4;
const WIDTH = 0.32;

/** One strip, a metre long along +z, lying on the ground: a dark mat with two rows of steel spikes. */
function stripGeometry(): { mat: THREE.BufferGeometry; spikes: THREE.BufferGeometry } {
  const mat = new THREE.BoxGeometry(WIDTH, 0.025, 1);
  mat.translate(0, 0.0125, 0.5);
  const pos: number[] = [];
  const n = 10;
  for (let i = 0; i < n; i++)
    for (const side of [-1, 1]) {
      const z = (i + 0.5) / n;
      const x = side * 0.09 + (i % 2 ? 0.02 : -0.02);
      // A thin three-sided spike.
      const r = 0.012;
      const h = 0.07;
      const base = [0, 1, 2].map((k) => [
        x + Math.cos(k * 2.094) * r,
        0.025,
        z + Math.sin(k * 2.094) * r * 0.25,
      ]);
      for (let k = 0; k < 3; k++) pos.push(...base[k]!, ...base[(k + 1) % 3]!, x, 0.025 + h, z);
    }
  const spikes = new THREE.BufferGeometry();
  spikes.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  spikes.computeVertexNormals();
  return { mat, spikes };
}

/**
 * Spike strips on the road, drawn from each frame, plus the outline of where the one you are
 * carrying will land (trunk and spikes plan, K2).
 */
export function createSpikeStrips(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.name = 'spikeStrips';
  scene.add(root);
  const geo = stripGeometry();
  const matMat = toon(0x15171a);
  const steel = toon(0xc9ced6);
  const make = (): THREE.Group => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo.mat, matMat), new THREE.Mesh(geo.spikes, steel));
    g.visible = false;
    root.add(g);
    return g;
  };
  const laid = Array.from({ length: MAX }, make);
  const ghost = new THREE.Mesh(
    geo.mat,
    new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  ghost.visible = false;
  ghost.name = 'stripGhost';
  root.add(ghost);
  const place = (o: THREE.Object3D, s: Laid, y: number) => {
    const dx = s.b.x - s.a.x;
    const dz = s.b.z - s.a.z;
    o.position.set(s.a.x, y, s.a.z);
    o.rotation.y = Math.atan2(dx, dz);
    o.scale.set(1, 1, Math.hypot(dx, dz));
    o.visible = true;
  };
  return {
    /** The strips lying on the road in this frame. */
    apply(strips: readonly Laid[] | undefined): void {
      laid.forEach((g, i) => {
        const s = strips?.[i];
        if (s) place(g, s, 0.012);
        else g.visible = false;
      });
    },
    /** The outline of where a carried strip will land, or null for none. */
    setGhost(s: Laid | null): void {
      if (s) place(ghost, s, 0.03);
      else ghost.visible = false;
    },
    /** Strips shown, and whether the outline is (tests). */
    shown: () => ({ laid: laid.filter((g) => g.visible).length, ghost: ghost.visible }),
  };
}
export type SpikeStrips = ReturnType<typeof createSpikeStrips>;
