import { viewPass } from './viewPass';
const ground = viewPass('ground', 4801);
import * as THREE from 'three';
import { hash32 } from './sculpt/sdf';
import { toonUnique } from './style';

/**
 * What every liquid in the game looks like: one deep, solid, glossy toon colour lying flat on the ground
 * with a round lumpy edge, thrown about as flecks and splashes of the same stuff. Blood set the look;
 * water (and whatever is spilled next) is the same recipe in another colour. No foam, no white rims and
 * nothing see-through: a new liquid is a new line in `LIQUID`, not a new material.
 */
export const LIQUID = {
  /** `pool`: lying on the ground. `air`: flying, a shade brighter, as it has the light behind it. */
  blood: { pool: 0x3a0000, air: 0x6a0202 },
  water: { pool: 0x0e394f, air: 0x226a8c },
  /** What a bank puts in a bag of money it would like back. Hot pink, so nobody takes it for blood. */
  dye: { pool: 0xc4187a, air: 0xf0409a },
} as const;

export function liquidMaterial(color: THREE.ColorRepresentation, smooth = false): THREE.MeshToonMaterial {
  return toonUnique({
    color,
    raw: true,
    smooth,
    roughness: 0.18,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}

/** Splashes: blobs with a lumpy rim (perfect circles read as dots, not liquid). `spiky` is the comic look. */
export function splashBlobs(spiky = false): THREE.BufferGeometry[] {
  return [0, 1, 2, 3].map((v) => {
    const g = new THREE.CircleGeometry(1, 22);
    const a = g.attributes.position!;
    if (ground) {
      ground.data[0] = +spiky;
      for (let i = 1; i <= 22; i++) ground.data[i] = (hash32(v, i) % 1000) / 1000;
      ground.run(7, 23, 23);
      for (let i = 1; i <= 22; i++) a.setXY(i, a.getX(i) * ground.data[i]!, a.getY(i) * ground.data[i]!);
    } else
      for (let i = 1; i < a.count; i++) {
        const k = spiky
          ? i % 2
            ? 1.15 + ((hash32(v, i) % 1000) / 1000) * 0.5
            : 0.5
          : 0.62 + ((hash32(v, i) % 1000) / 1000) * 0.55;
        a.setXY(i, a.getX(i) * k, a.getY(i) * k);
      }
    // Close the rim on itself.
    a.setXY(a.count - 1, a.getX(1), a.getY(1));
    return g;
  });
}

/** A flung streak: a drop with a long thin tail behind it (the tail points back along +x). */
export function splashStreak(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(1, 18);
  const p = g.attributes.position!;
  for (let i = 1; i < p.count; i++) {
    const x = p.getX(i);
    if (x > 0) p.setXY(i, x * 4.5, p.getY(i) * (1 - x) * (1 - x));
  }
  return g;
}
