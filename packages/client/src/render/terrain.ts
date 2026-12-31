import * as THREE from 'three';
import { carOnGround, heightAt, hilly, type Level } from '@ci/shared';

/**
 * The hills of the level on show (`terrain` or `hills` in its file), for everything drawn on the ground: marks,
 * shells, torn limbs. Every other level is flat, where the height is 0 and nothing is tilted.
 */
let level: Level | null = null;

/** Called when a level's view is built, before anything of it is drawn. */
export function setTerrain(next: Level): void {
  level = hilly(next) ? next : null;
  edges = [];
}
/** The level whose hills those are, for the code in Unity that needs its own copy (`animalHost.ts`). */
export const hillsNow = (): Level | null => level;
let edges: number[] = [];
/** The kerbs of that level, noted down as they are built: least and most x, least and most z of each. */
export const kerbs = (): readonly number[] => edges;
export const kerbAt = (x: number, z: number, wide: number, long: number): void =>
  void edges.push(x - wide / 2, x + wide / 2, z - long / 2, z + long / 2);
export const groundY = (x: number, z: number): number => (level ? heightAt(level, x, z) : 0);

/** How a car sits on the ground there (see `carOnGround`). */
export const carSits = (p: { x: number; z: number }, yaw: number) =>
  level ? carOnGround(level, p, yaw) : { y: 0, nose: 0, left: 0 };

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

/** The flat ground round a level (a square, laid flat by whoever adds it), with a hole where its water is. */
export function dryGround(l: Level, size: number, n: number): THREE.BufferGeometry {
  const sea = l.edges?.find((e) => e.kind === 'water' && e.area)?.area;
  if (!sea) return new THREE.PlaneGeometry(size, size, n, n);
  const [cx, cz] = [(l.bounds.minX + l.bounds.maxX) / 2, (l.bounds.minZ + l.bounds.maxZ) / 2];
  const h = size / 2;
  const fit = (v: number) => Math.max(-h, Math.min(h, v));
  // (On the plane before it is laid down, up is -z.)
  const [x0, x1, y0, y1] = [fit(sea.minX - cx), fit(sea.maxX - cx), fit(cz - sea.maxZ), fit(cz - sea.minZ)];
  const parts = [
    [-h, x0, -h, h],
    [x1, h, -h, h],
    [x0, x1, -h, y0],
    [x0, x1, y1, h],
  ].filter(([a, b, c, d]) => b! - a! > 0.01 && d! - c! > 0.01) as [number, number, number, number][];
  const pos = parts.flatMap(([a, b, c, d]) => [a, c, 0, b, c, 0, b, d, 0, a, c, 0, b, d, 0, a, d, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  );
  const uv = pos.flatMap((v, i) => (i % 3 === 2 ? [] : [v / size + 0.5]));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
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

const RINGS = 9;
const SPOKES = 28;
/**
 * The little grassy hills of a level (`hills`), smooth, with the same grass on them as the flat ground (`lot` says how
 * that is laid) and a lighter crown, so that a low hump still shows on a dull day.
 */
export function knollGeometry(
  l: Level,
  lot: { x: number; z: number; size: number },
  /** Only these of the level's hills (all of them if left out). */
  some = l.hills,
): THREE.BufferGeometry | null {
  if (!some?.length) return null;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  for (const k of some) {
    const first = pos.length / 3;
    for (let r = 0; r <= RINGS; r++)
      for (let s = 0; s < SPOKES; s++) {
        const a = (s / SPOKES) * Math.PI * 2;
        const x = k.x + Math.cos(a) * k.rx * (r / RINGS);
        const z = k.z + Math.sin(a) * k.rz * (r / RINGS);
        const y = heightAt(l, x, z);
        pos.push(x, y, z);
        const e = 0.1;
        normal
          .set(
            heightAt(l, x - e, z) - heightAt(l, x + e, z),
            2 * e,
            heightAt(l, x, z - e) - heightAt(l, x, z + e),
          )
          .normalize();
        nor.push(normal.x, normal.y, normal.z);
        uv.push((x - lot.x + lot.size / 2) / 5, (lot.z - z + lot.size / 2) / 5);
        // Lighter and yellower toward the top, a touch darker round the foot where the ground turns up.
        const up = Math.min(1, y / 1.2);
        const foot = Math.sin(Math.min(1, (1 - r / RINGS) / 0.45) * Math.PI) * 0.1;
        col.push(1 + up * 1.9 - foot, 1 + up * 1.25 - foot, 1 + up * 0.5 - foot);
        if (r === RINGS) continue;
        const [i, j] = [first + r * SPOKES + s, first + r * SPOKES + ((s + 1) % SPOKES)];
        if (r > 0) index.push(i, j, i + SPOKES);
        index.push(j, j + SPOKES, i + SPOKES);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}
