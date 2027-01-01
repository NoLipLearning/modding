import type * as THREE from 'three';
import { goreStyle, holeStyle, proTune } from '../goreStyle';
import type { Soak } from './carve';
import type { MeshData } from './mesher';
import type { ShapeAnswer, SculptQuality } from './body';
import type { SculptColors } from './palette';

/**
 * In Unity people's shapes, clothes and wounds are made in C# (packages/unity/Assets/Scripts/Sculpt). A browser has no
 * `hosts`: `made` is null there and the TypeScript beside this file does it all.
 */
type Raw = {
  Blood(style: string, hole: string, ring: number, stain: number, comic: boolean, painted: boolean): void;
  readonly Size: number;
  Fill(to: Uint8Array): void;
  Palette(look: string, to: Float32Array): void;
  Part(name: string, variant: string, quality: string): string;
  Tile(name: string, variant: string, quality: string): string;
  Dress(
    name: string,
    variant: string,
    quality: string,
    look: string,
    palette: Float32Array,
    edges: Float32Array,
    bareShins: boolean,
  ): string;
  Picture(
    variant: string,
    quality: string,
    ready: string,
    palette: Float32Array,
    thighs: Float32Array | null,
    shins: Float32Array | null,
    to: Uint8Array,
  ): void;
  Wound(name: string, variant: string, quality: string): Hurt;
};
/** A part of one body with holes in it. */
export type Hurt = {
  Dig(
    x: number,
    y: number,
    z: number,
    radius: number,
    seed: number,
    tall: number,
    thin: number,
    d: Float32Array,
  ): void;
  Make(
    what: number,
    look: string,
    palette: Float32Array,
    edges: Float32Array,
    bareShins: boolean,
    flow: boolean,
    soaks: Float64Array,
    now: number,
    numbers: Float64Array,
  ): string;
  Drop(): void;
};
/** What the corners of a part wear, as the shaders read it. */
export type Worn = { color: Float32Array; cloth?: Uint8Array; paint?: Uint8Array; edge?: Float32Array };
export type Bones = { bones?: Uint8Array; weights?: Float32Array };
type Remade = Worn & MeshData & Bones & { mask?: Float32Array };

const raw = (globalThis as unknown as { hosts?: { sculpt?: Raw } }).hosts?.sculpt;
const KINDS = { Float32Array, Uint8Array, Uint32Array };
/** The words of an answer, with its lists of numbers where the words name them. */
function whole<T>(words: string): T {
  const bytes = new Uint8Array(raw!.Size);
  raw!.Fill(bytes);
  return JSON.parse(words, (_, v: { $?: keyof typeof KINDS; at: number; n: number } | null) =>
    v?.$ ? new KINDS[v.$](bytes.buffer, v.at, v.n) : v,
  ) as T;
}

function host(h: Raw) {
  const { ring, stain, comic, flat } = proTune();
  h.Blood(goreStyle(), holeStyle(), ring, stain, comic, !!flat);
  return {
    palette: (c: SculptColors, to: Float32Array) => h.Palette(JSON.stringify(c), to),
    part: (name: string, v: string, q: SculptQuality) =>
      whole<Pick<ShapeAnswer, 'grid' | 'mesh'> & Ready>(h.Part(name, v, q)),
    tile(name: string, v: string, q: SculptQuality): Uint8Array | null {
      const words = h.Tile(name, v, q);
      return words === 'null' ? null : whole<{ tile: Uint8Array }>(words).tile;
    },
    dress: (
      name: string,
      v: string,
      q: SculptQuality,
      c: SculptColors,
      palette: Float32Array,
      edges: Float32Array,
      bareShins: boolean,
    ) => whole<Worn>(h.Dress(name, v, q, JSON.stringify(c), palette, edges, bareShins)),
    picture: (...a: Parameters<Raw['Picture']>) => h.Picture(...a),
    wound: (name: string, v: string, q: SculptQuality) => h.Wound(name, v, q),
    /** `what`: 0 makes the surface anew, 1 only dresses it, 2 only lets the blood spread. */
    remake<K extends 0 | 1 | 2>(
      hurt: Hurt,
      what: K,
      c: SculptColors,
      palette: Float32Array,
      edges: Float32Array,
      bareShins: boolean,
      flow: boolean,
      soaks: readonly Soak[],
      now: number,
      scale: THREE.Vector3Like,
      down: THREE.Vector3Like,
    ) {
      const marks = Float64Array.from(soaks.flatMap((s) => [s.x, s.y, s.z, s.t0, s.size ?? 1]));
      const drawn = Float64Array.of(scale.x, scale.y, down.x, down.y, down.z);
      const look = JSON.stringify(c);
      return whole<K extends 0 ? Remade : Worn>(
        hurt.Make(what, look, palette, edges, bareShins, flow, marks, now, drawn),
      );
    },
  };
}
/** What only C# sends with a part: a ball round it, and the bones of a lower leg. */
export type Ready = Bones & { ball?: readonly [number, number, number, number] };
export const made = raw ? host(raw) : null;
