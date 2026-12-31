import type * as THREE from 'three';
import { viewPass } from './viewPass';

/** What a hit leaves behind, worked out in C# in the Unity version (Assets/Scripts/HitHost.cs, --old-hits). Never in a browser. */
type Host = {
  /** The same holes in a robe's skirt and in the hem sewn on it: one crossing, then a `Pierce` for each. */
  Cloth(): number;
  Copy(from: number, to: number): void;
  Holes(cloth: number, slots: Float64Array): number;
  Cross(places: Float32Array, triangles: List | null, rest: Float32Array | null, about: Float64Array): number;
  Pierce(cloth: number, entry: number, exit: number): void;
  Bend(places: Float32Array, triangles: List | null, to: Float64Array, dents: Float64Array, bent: Float32Array, faces: Float32Array): boolean; // prettier-ignore
  Boxes(places: Float32Array, triangles: List | null): number;
  Forget(shape: number): void;
};
type List = Uint16Array | Uint32Array;

export const hits = (globalThis as unknown as { hosts?: { hits?: Host } }).hosts?.hits;
export const hitPass = viewPass('hits', 513);

/** Its corners and triangles as C# takes them, or null when it is anything out of the ordinary: that one stays here. */
export function plainShape(m: THREE.Mesh): { places: Float32Array; triangles: List | null } | null {
  const g = m.geometry;
  const p = g.attributes.position;
  const ix = g.index?.array ?? null;
  const odd =
    (m as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh ||
    g.morphAttributes.position?.length ||
    Array.isArray(m.material) ||
    g.drawRange.start !== 0 ||
    g.drawRange.count !== Infinity;
  if (odd || !(p?.array instanceof Float32Array) || 'data' in p || p.itemSize !== 3) return null;
  if (ix && !(ix instanceof Uint16Array) && !(ix instanceof Uint32Array)) return null;
  return { places: p.array, triangles: ix };
}
