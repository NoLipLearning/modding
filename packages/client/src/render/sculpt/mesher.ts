/**
 * Naive surface nets over a signed-distance grid (negative inside), with per-vertex material slots.
 * Nodes sit at `origin + (i, j, k) * cell`; the grid needs at least one outside node of padding on
 * every side or the surface would be left open there.
 */
export type Grid = {
  nx: number;
  ny: number;
  nz: number;
  ox: number;
  oy: number;
  oz: number;
  cell: number;
  /** Signed distance per node, index (j * nz + k) * nx + i. */
  d: Float32Array;
  /** Material slot per node. */
  slot: Uint8Array;
};

export type MeshData = {
  position: Float32Array;
  normal: Float32Array;
  /** Per vertex: slot A, slot B and the weight of B (colours blend between the two). */
  slots: Float32Array;
  index: Uint32Array;
  vertexCount: number;
  triangleCount: number;
};

const EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];
/** The same edges end to end: which corner each starts and stops at. */
const EA = Uint8Array.from(EDGES, (e) => e[0]);
const EB = Uint8Array.from(EDGES, (e) => e[1]);
const CX = [0, 1, 0, 1, 0, 1, 0, 1];
const CY = [0, 0, 1, 1, 0, 0, 1, 1];
const CZ = [0, 0, 0, 0, 1, 1, 1, 1];

let vidBuf = new Int32Array(0);

export function allocGrid(
  nx: number,
  ny: number,
  nz: number,
  ox: number,
  oy: number,
  oz: number,
  cell: number,
): Grid {
  const n = nx * ny * nz;
  return { nx, ny, nz, ox, oy, oz, cell, d: new Float32Array(n), slot: new Uint8Array(n) };
}

export function meshGrid(g: Grid): MeshData {
  const { nx, ny, nz, d, slot, cell } = g;
  const n = nx * ny * nz;
  if (vidBuf.length < n) vidBuf = new Int32Array(n);
  const vid = vidBuf;
  vid.fill(-1, 0, n);
  const pos: number[] = [];
  const slots: number[] = [];
  const stride = [1, nx * nz, nx]; // node index step along i, j, k
  const off = new Int32Array(8);
  for (let c = 0; c < 8; c++) off[c] = CX[c]! * stride[0]! + CY[c]! * stride[1]! + CZ[c]! * stride[2]!;
  const [o2, o3, o4, o5, o6, o7] = [off[2]!, off[3]!, off[4]!, off[5]!, off[6]!, off[7]!];
  const vals = new Float64Array(8);
  const slotCount = new Uint8Array(64);
  const seen: number[] = [];

  for (let j = 0; j < ny - 1; j++)
    for (let k = 0; k < nz - 1; k++)
      for (let i = 0; i < nx - 1; i++) {
        const base = (j * nz + k) * nx + i;
        // Most cells are all inside or all outside: those are over with eight looks and no writing.
        const neg = d[base]! < 0;
        if (
          d[base + 1]! < 0 === neg &&
          d[base + o2]! < 0 === neg &&
          d[base + o3]! < 0 === neg &&
          d[base + o4]! < 0 === neg &&
          d[base + o5]! < 0 === neg &&
          d[base + o6]! < 0 === neg &&
          d[base + o7]! < 0 === neg
        )
          continue;
        for (let c = 0; c < 8; c++) vals[c] = d[base + off[c]!]!;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let cnt = 0;
        seen.length = 0;
        for (let e = 0; e < 12; e++) {
          const a = EA[e]!;
          const b = EB[e]!;
          const va = vals[a]!;
          const vb = vals[b]!;
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sx += CX[a]! + (CX[b]! - CX[a]!) * t;
          sy += CY[a]! + (CY[b]! - CY[a]!) * t;
          sz += CZ[a]! + (CZ[b]! - CZ[a]!) * t;
          cnt++;
          const s = slot[base + off[va < 0 ? a : b]!]!;
          if (slotCount[s] === 0) seen.push(s);
          slotCount[s]!++;
        }
        // The two most common slots among the crossings, and how far to blend toward the second.
        let sa = seen[0]!;
        let sb = sa;
        for (const s of seen) if (slotCount[s]! > slotCount[sa]!) sa = s;
        for (const s of seen) if (s !== sa && (sb === sa || slotCount[s]! > slotCount[sb]!)) sb = s;
        const wb = sb === sa ? 0 : slotCount[sb]! / (slotCount[sa]! + slotCount[sb]!);
        for (const s of seen) slotCount[s] = 0;
        vid[base] = pos.length / 3;
        pos.push(g.ox + (i + sx / cnt) * cell, g.oy + (j + sy / cnt) * cell, g.oz + (k + sz / cnt) * cell);
        slots.push(sa, sb, wb);
      }

  const ind: number[] = [];
  const quad = (v0: number, v1: number, v2: number, v3: number, flip: boolean) => {
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
    if (flip) ind.push(v0, v1, v2, v0, v2, v3);
    else ind.push(v0, v2, v1, v0, v3, v2);
  };
  const up = nx * nz;
  const at = (i: number, j: number, k: number) => (j * nz + k) * nx + i;
  for (let j = 1; j < ny - 1; j++)
    for (let k = 1; k < nz - 1; k++)
      for (let i = 1; i < nx - 1; i++) {
        const here = at(i, j, k);
        const a = d[here]! < 0;
        const px = d[here + 1]! < 0;
        const py = d[here + up]! < 0;
        const pz = d[here + nx]! < 0;
        if (a === px && a === py && a === pz) continue;
        if (a !== px)
          quad(vid[at(i, j - 1, k - 1)]!, vid[at(i, j, k - 1)]!, vid[here]!, vid[at(i, j - 1, k)]!, a);
        if (a !== py)
          quad(vid[at(i - 1, j, k - 1)]!, vid[at(i - 1, j, k)]!, vid[here]!, vid[at(i, j, k - 1)]!, a);
        if (a !== pz)
          quad(vid[at(i - 1, j - 1, k)]!, vid[at(i, j - 1, k)]!, vid[here]!, vid[at(i - 1, j, k)]!, a);
      }

  const position = Float32Array.from(pos);
  const index = Uint32Array.from(ind);
  const normal = new Float32Array(position.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]! * 3;
    const b = index[t + 1]! * 3;
    const c = index[t + 2]! * 3;
    const ux = position[b]! - position[a]!;
    const uy = position[b + 1]! - position[a + 1]!;
    const uz = position[b + 2]! - position[a + 2]!;
    const vx = position[c]! - position[a]!;
    const vy = position[c + 1]! - position[a + 1]!;
    const vz = position[c + 2]! - position[a + 2]!;
    const nxx = uy * vz - uz * vy;
    const nyy = uz * vx - ux * vz;
    const nzz = ux * vy - uy * vx;
    normal[a]! += nxx;
    normal[a + 1]! += nyy;
    normal[a + 2]! += nzz;
    normal[b]! += nxx;
    normal[b + 1]! += nyy;
    normal[b + 2]! += nzz;
    normal[c]! += nxx;
    normal[c + 1]! += nyy;
    normal[c + 2]! += nzz;
  }
  for (let p = 0; p < normal.length; p += 3) {
    const l = Math.hypot(normal[p]!, normal[p + 1]!, normal[p + 2]!) || 1;
    normal[p]! /= l;
    normal[p + 1]! /= l;
    normal[p + 2]! /= l;
  }
  return {
    position,
    normal,
    slots: Float32Array.from(slots),
    index,
    vertexCount: position.length / 3,
    triangleCount: index.length / 3,
  };
}
