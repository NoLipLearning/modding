import * as THREE from 'three';
import { heightAt, type Level } from '@ci/shared';

/**
 * The hills of the level on show (`terrain` in its file), for everything drawn on the ground: marks,
 * shells, torn limbs. Every other level is flat, where the height is 0 and nothing is tilted.
 */
let level: Level | null = null;

/** Called when a level's view is built, before anything of it is drawn. */
export function setTerrain(next: Level): void {
  level = next.terrain ? next : null;
}
export const groundY = (x: number, z: number): number => (level ? heightAt(level, x, z) : 0);

const UP = new THREE.Vector3(0, 1, 0);
const normal = new THREE.Vector3();
const tilt = new THREE.Quaternion();
/** Tips something laid flat so that it lies along the slope there. */
export function layOnHill(q: THREE.Quaternion, x: number, z: number): THREE.Quaternion {
  if (!level) return q;
  const e = 0.12;
  normal.set(groundY(x - e, z) - groundY(x + e, z), 2 * e, groundY(x, z - e) - groundY(x, z + e)).normalize();
  return q.premultiply(tilt.setFromUnitVectors(UP, normal));
}

const TONES = [0x6b5a35, 0x705d36, 0x665734, 0x756136, 0x6d5833].map((c) => new THREE.Color(c));
/** The hill itself: one mesh over every square of the grid that isn't flat at 0, in leaf-litter colours. */
export function hillGeometry(l: Level): THREE.BufferGeometry | null {
  const t = l.terrain;
  if (!t) return null;
  const pos: number[] = [];
  const col: number[] = [];
  const N = 2;
  const s = t.cell / N;
  const tone = (i: number, j: number) => {
    const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return TONES[Math.floor((v - Math.floor(v)) * TONES.length)]!;
  };
  for (let j = 0; j < t.heights.length - 1; j++)
    for (let i = 0; i < t.heights[0]!.length - 1; i++) {
      const [a, b] = [t.heights[j]!, t.heights[j + 1]!];
      if (!(a[i]! || a[i + 1]! || b[i]! || b[i + 1]!)) continue;
      for (let v = 0; v < N; v++)
        for (let u = 0; u < N; u++) {
          const x = t.at.x + i * t.cell + u * s;
          const z = t.at.z + j * t.cell + v * s;
          const p = (dx: number, dz: number) => {
            // The far edge of the grid belongs to it.
            const px = Math.min(x + dx * s, t.at.x + (t.heights[0]!.length - 1) * t.cell);
            const pz = Math.min(z + dz * s, t.at.z + (t.heights.length - 1) * t.cell);
            return [px, heightAt(l, px, pz), pz] as const;
          };
          const q = [p(0, 0), p(0, 1), p(1, 1), p(0, 0), p(1, 1), p(1, 0)];
          const c = tone(i * N + u, j * N + v);
          for (const w of q) {
            pos.push(...w);
            col.push(c.r, c.g, c.b);
          }
        }
    }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
