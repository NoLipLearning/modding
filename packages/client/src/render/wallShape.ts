import type { Piece } from '@ci/shared';
import * as THREE from 'three';

type Span = [number, number];
type P3 = [number, number, number];
type Box = { lo: P3; hi: P3; color: string };
/** A piece's end: which way it faces, and the other pieces of the wall that carry on from there. */
type End = { cover: Span[]; cuts: number[] };

/** To a hundredth of a millimetre, so two pieces that touch get the very same number. */
const snap = (v: number) => Math.round(v * 1e5) / 1e5;

/**
 * A wall that meets another one ends inside it, a third short of the far face. Left flush with its far face, the two are in the
 * very same place there: the kitchen wall of the donut shop was a flickering grey stripe on the pink outside.
 * One at a time, so at a corner the second wall still reaches the outside and closes it.
 */
function tuckIn(boxes: Box[]): void {
  const faces = new Map<string, Box[]>();
  for (const b of boxes)
    for (const axis of [0, 2] as const)
      for (const end of ['lo', 'hi'] as const) {
        const k = `${axis}${end}${b[end][axis]}`;
        const list = faces.get(k);
        if (list) list.push(b);
        else faces.set(k, [b]);
      }
  for (const a of boxes)
    for (const axis of [0, 2] as const)
      for (const end of ['lo', 'hi'] as const) {
        const across = (2 - axis) as 0 | 2;
        const on = faces.get(`${axis}${end === 'lo' ? 'hi' : 'lo'}${a[end][axis]}`);
        // Not where its own wall goes on (the block above a door, say).
        if (on?.some((b) => b.lo[across] === a.lo[across] && b.hi[across] === a.hi[across])) continue;
        const into = faces
          .get(`${axis}${end}${a[end][axis]}`)
          ?.find(
            (b) =>
              b !== a &&
              b[end][axis] === a[end][axis] &&
              b.hi[axis] - b.lo[axis] < a.hi[axis] - a.lo[axis] &&
              ([1, across] as const).every((k) => b.lo[k] <= a.lo[k] && b.hi[k] >= a.hi[k]),
          );
        if (into)
          a[end][axis] = snap(a[end][axis] + ((end === 'lo' ? 1 : -1) * (into.hi[axis] - into.lo[axis])) / 3);
      }
}

/**
 * The drawn shape of each wall block (`levelGeometry` pieces, not furniture), in the world. The blocks of
 * one wall are drawn as one skin: no end faces where the wall carries on, and every corner of a block is
 * also a corner of the block next to it. As plain boxes, single dots stayed open along the edge beside a
 * door or window, and the lit end inside the wall showed through them and flickered as you moved.
 */
export function wallShapes(blocks: readonly Piece[]): THREE.BufferGeometry[] {
  const boxes = blocks.map((p): Box => ({
    lo: [snap(p.center.x - p.half.x), snap(p.center.y - p.half.y), snap(p.center.z - p.half.z)],
    hi: [snap(p.center.x + p.half.x), snap(p.center.y + p.half.y), snap(p.center.z + p.half.z)],
    color: String(p.color),
  }));
  tuckIn(boxes);
  /** Pieces by the end they have at a place: only one of the same thickness and colour carries a wall on. */
  const ends = new Map<string, Box[]>();
  const key = (b: Box, axis: 0 | 2, up: boolean, at: number) =>
    [axis, up, at, b.lo[2 - axis], b.hi[2 - axis], b.color].join();
  for (const b of boxes)
    for (const axis of [0, 2] as const)
      for (const up of [false, true]) {
        const k = key(b, axis, up, (up ? b.hi : b.lo)[axis]);
        const list = ends.get(k);
        if (list) list.push(b);
        else ends.set(k, [b]);
      }
  const endOf = (b: Box, axis: 0 | 2, up: boolean): End => {
    const next = ends.get(key(b, axis, !up, (up ? b.hi : b.lo)[axis])) ?? [];
    const cover = next
      .map((n): Span => [Math.max(b.lo[1], n.lo[1]), Math.min(b.hi[1], n.hi[1])])
      .filter(([y0, y1]) => y1 > y0);
    return { cover, cuts: [...new Set([b.lo[1], b.hi[1], ...cover.flat()])].sort((p, q) => p - q) };
  };
  return boxes.map((b) => {
    const pos: number[] = [];
    const normal: number[] = [];
    const uv: number[] = [];
    /** A triangle that faces along `axis`, whichever way round its corners are given; uv in metres. */
    const tri = (axis: 0 | 1 | 2, up: boolean, p: number[], q: number[], r: number[]) => {
      const [i, j] = [(axis + 1) % 3, (axis + 2) % 3];
      const turn = (q[i]! - p[i]!) * (r[j]! - p[j]!) - (q[j]! - p[j]!) * (r[i]! - p[i]!);
      for (const c of turn > 0 === up ? [p, q, r] : [p, r, q]) {
        pos.push(...c);
        for (let k = 0; k < 3; k++) normal.push(k === axis ? (up ? 1 : -1) : 0);
        uv.push(axis === 0 ? c[2]! : c[0]!, axis === 1 ? c[2]! : c[1]!);
      }
    };
    const side = { 0: [endOf(b, 0, false), endOf(b, 0, true)], 2: [endOf(b, 2, false), endOf(b, 2, true)] };
    for (const axis of [0, 2] as const)
      for (const up of [false, true]) {
        const across = (2 - axis) as 0 | 2;
        const mine = side[axis][+up]!;
        const at = (across: number, y: number) => {
          const c = [0, y, 0];
          c[axis] = (up ? b.hi : b.lo)[axis];
          c[2 - axis] = across;
          return c;
        };
        // The two upright edges of this face, with a corner wherever a piece beside either face has one.
        const edges = side[across].map((s) => [...new Set([...s.cuts, ...mine.cuts])].sort((p, q) => p - q));
        for (let k = 0; k + 1 < mine.cuts.length; k++) {
          const [y0, y1] = [mine.cuts[k]!, mine.cuts[k + 1]!];
          if (mine.cover.some(([a, z]) => a <= y0 && z >= y1)) continue;
          const [l, r] = edges.map((e) => e.filter((y) => y >= y0 && y <= y1)) as [number[], number[]];
          for (let i = 0, j = 0; i + 1 < l.length || j + 1 < r.length;) {
            const left = j + 1 >= r.length || (i + 1 < l.length && l[i + 1]! <= r[j + 1]!);
            const [p, q] = [at(b.lo[across], l[i]!), at(b.hi[across], r[j]!)];
            tri(axis, up, p, q, left ? at(b.lo[across], l[++i]!) : at(b.hi[across], r[++j]!));
          }
        }
      }
    for (const up of [false, true]) {
      const y = (up ? b.hi : b.lo)[1];
      const [p, q, r, s] = [
        [b.lo[0], y, b.lo[2]],
        [b.hi[0], y, b.lo[2]],
        [b.hi[0], y, b.hi[2]],
        [b.lo[0], y, b.hi[2]],
      ] as const;
      tri(1, up, [...p], [...q], [...r]);
      tri(1, up, [...p], [...r], [...s]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  });
}
