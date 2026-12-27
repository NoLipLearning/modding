/**
 * Which shapes stand still? Runs in the same bundle as `play.js` and looks at everything in the picture, the street
 * included, the way bridge/stage.ts hands it over: where it is, its shape, its paint, its copies, and whether it is seen.
 */
import '../../../packages/unity/bridge/video';
import { playing, views } from '../../../packages/unity/bridge/play';
import { handOver } from '../../../packages/unity/bridge/stage';
import type { WorldViews } from '../../../packages/client/src/views';
import * as THREE from 'three';

type Mesh = THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
type Mat = THREE.MeshToonMaterial;
/** What changed, as bits. */
const HOW = { moved: 1, shape: 2, paint: 4, seen: 8, copies: 16 };
type One = { o: Mesh; path: string; street: boolean; tris: number; copies: number; parts: number; was: number[]; matrix: Float32Array; how: number; times: number; ever: boolean }; // prettier-ignore

let all = new Map<THREE.Object3D, One>();
let pictures = 0;
/** Pictures in which something of the street was different, and how many of its shapes were, at most. */
let busy = 0;
let most = 0;
let handed = 0;

const version = (a: unknown): number => {
  const x = a as { version?: number; data?: { version: number } } | null | undefined;
  return x ? (x.version ?? x.data?.version ?? 0) : -1;
};
const ids = new WeakMap<object, number>();
let last = 0;
const idOf = (x: object | null | undefined): number => {
  if (!x) return 0;
  let n = ids.get(x);
  if (!n) ids.set(x, (n = ++last));
  return n;
};
const kindOf = (x: Mesh) => x.isMesh || x.isPoints || x.isLine || x.isSprite;
const materials = (o: Mesh): Mat[] => (Array.isArray(o.material) ? o.material : [o.material]) as Mat[];

/** Everything about a shape but its place, as numbers. The first `SHAPE` belong to its form, the rest to its paint. */
const SHAPE = 9;
function facts(o: Mesh): number[] {
  const g = o.geometry;
  const a = g.attributes;
  const f = [idOf(g), version(a.position), version(a.normal), version(a.uv), version(a.color), version(g.index), g.drawRange.start, g.drawRange.count, g.groups.length]; // prettier-ignore
  for (const m of materials(o))
    f.push(idOf(m), m.color ? m.color.getHex() : 0, m.opacity, m.emissive ? m.emissive.getHex() * (m.emissiveIntensity ?? 1) : 0, idOf(m.map), m.map?.version ?? 0, m.map?.offset.x ?? 0, m.map?.offset.y ?? 0, m.visible ? 1 : 0); // prettier-ignore
  return f;
}
const copiesOf = (o: Mesh) => {
  const i = o as unknown as THREE.InstancedMesh;
  return i.isInstancedMesh
    ? i.count * 1e6 + i.instanceMatrix.version + (i.instanceColor?.version ?? 0) * 1e3
    : 0;
};

function path(o: THREE.Object3D): string {
  let s = '';
  for (let p: THREE.Object3D | null = o; p && p !== views!.scene; p = p.parent)
    s = `${p.name || p.type}/${s}`;
  return s;
}

/** Compares this picture with the one before it. */
function look(): void {
  const { scene, level } = views!;
  let changed = 0;
  pictures++;
  const walk = (o: THREE.Object3D, seen: boolean, street: boolean) => {
    seen &&= o.visible;
    street ||= o === level.root;
    const x = o as Mesh;
    if (kindOf(x)) {
      let it = all.get(o);
      const now = facts(x);
      const c = copiesOf(x);
      const e = o.matrixWorld.elements;
      if (!it) {
        const g = x.geometry;
        const n = (g.index?.count ?? g.attributes.position?.count ?? 0) / 3;
        const many = (x as unknown as THREE.InstancedMesh).isInstancedMesh ? (x as unknown as THREE.InstancedMesh).count : 1; // prettier-ignore
        all.set(o, (it = { o: x, path: path(o), street, tris: n * many, copies: many, parts: Array.isArray(x.material) ? g.groups.length || 1 : 1, was: [...now, c, seen ? 1 : 0], matrix: Float32Array.from(e), how: 0, times: 0, ever: seen })); // prettier-ignore
        // Only what turns up in the middle of a call counts as a change.
        if (pictures > 1) it.how |= HOW.seen;
      } else {
        let how = 0;
        for (let i = 0; i < 16; i++)
          if (Math.abs(it.matrix[i]! - e[i]!) > 1e-5) {
            how |= HOW.moved;
            break;
          }
        const was = it.was;
        if (was.length !== now.length + 2) how |= HOW.paint;
        for (let i = 0; i < now.length; i++) if (was[i] !== now[i]) how |= i < SHAPE ? HOW.shape : HOW.paint;
        if (was.at(-2) !== c) how |= HOW.copies;
        if (was.at(-1) !== (seen ? 1 : 0)) how |= HOW.seen;
        // What nobody can see may move as it likes: it is handed over when it shows up.
        if (!seen) how &= HOW.seen;
        if (how) {
          it.how |= how;
          it.times++;
          if (street) changed++;
          it.matrix.set(e);
          it.was = [...now, c, seen ? 1 : 0];
        }
        it.ever ||= seen;
      }
    }
    for (const c of o.children) walk(c, seen, street);
  };
  walk(scene, true, false);
  if (changed) busy++;
  handed += changed;
  most = Math.max(most, changed);
}

(globalThis as unknown as Record<string, unknown>).still = {
  begin(): void {
    all = new Map();
    pictures = busy = most = handed = 0;
  },
  look,
  /** How long the real hand-over (bridge/stage.ts) takes in ms: as it is, and with the town in every picture. */
  cost(clock: () => number): number[] {
    const v = views!;
    const all = { scene: v.scene, camera: v.camera, level: { root: null } } as unknown as WorldViews;
    return [v, all].map((x) => {
      const took: number[] = [];
      for (let n = 0; n < 40; n++) {
        const t = clock();
        handOver(x, 74);
        took.push(clock() - t);
      }
      return took.sort((a, b) => a - b)[20]!;
    });
  },
  /** What was seen of it all, one line per shape: name, street or not, triangles, copies, parts, what changed, how often. */
  end: (): string =>
    JSON.stringify({
      map: (playing().world as { level: { id: string } }).level.id,
      pictures,
      busy,
      most,
      handed,
      all: [...all.values()]
        .filter((x) => x.ever)
        .map((x) => [x.path, x.street ? 1 : 0, Math.round(x.tris), x.copies, x.parts, x.how, x.times]),
    }),
};
