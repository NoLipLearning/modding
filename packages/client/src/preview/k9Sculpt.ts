// Sculpting tools: soft blobs blended together, turned into one smooth skinned mesh with short fur.
import * as THREE from 'three';
export type V = [number, number, number];
export type Prim = { bone: string; k: number; sub?: boolean; d: (x: number, y: number, z: number) => number };
export const cone = (bone: string, a: V, b: V, ra: number, rb: number, k = 0.03): Prim => {
  const bx = b[0] - a[0],
    by = b[1] - a[1],
    bz = b[2] - a[2];
  const l2 = bx * bx + by * by + bz * bz || 1e-9;
  return {
    bone,
    k,
    d: (x, y, z) => {
      const px = x - a[0],
        py = y - a[1],
        pz = z - a[2];
      const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / l2));
      return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
    },
  };
};
export const ell = (bone: string, c: V, r: V, k = 0.03, rot?: V, sub = false): Prim => {
  const m = rot ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).elements : null;
  return {
    bone,
    k,
    sub,
    d: (x, y, z) => {
      let px = x - c[0],
        py = y - c[1],
        pz = z - c[2];
      if (m) {
        const qx = m[0]! * px + m[1]! * py + m[2]! * pz,
          qy = m[4]! * px + m[5]! * py + m[6]! * pz,
          qz = m[8]! * px + m[9]! * py + m[10]! * pz;
        px = qx;
        py = qy;
        pz = qz;
      }
      const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
      if (k0 < 1e-6) return -Math.min(...r);
      const k1 = Math.hypot(px / r[0] ** 2, py / r[1] ** 2, pz / r[2] ** 2);
      return (k0 * (k0 - 1)) / k1;
    },
  };
};
/** A flat leaf (ear): from base a, along dir, length len; widths along it; thin in the facing direction. */
export const leaf = (
  bone: string,
  a: V,
  dir: V,
  face: V,
  y0: number,
  y1: number,
  w: (t: number) => number,
  thick: number,
  k: number,
): Prim => {
  const Y = new THREE.Vector3(...dir).normalize();
  const X = new THREE.Vector3().crossVectors(Y, new THREE.Vector3(...face)).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y);
  return {
    bone,
    k,
    d: (x, y, z) => {
      const px = x - a[0],
        py = y - a[1],
        pz = z - a[2];
      const u = px * X.x + py * X.y + pz * X.z,
        v = px * Y.x + py * Y.y + pz * Y.z,
        q = px * Z.x + py * Z.y + pz * Z.z;
      const vv = Math.min(y1, Math.max(y0, v));
      const ww = Math.max(0.002, w(vv));
      const cup = ((u * u) / Math.max(ww, 0.02)) * 0.45; // cupped forward at the edges
      const du = Math.max(0, Math.abs(u) - ww * 0.8);
      return Math.hypot(du, v - vv, q - cup) - thick;
    },
  };
};
export function field(prims: Prim[]) {
  return (x: number, y: number, z: number) => {
    let d = 1e3;
    for (const p of prims) {
      const e = p.d(x, y, z),
        k = p.k;
      if (p.sub) {
        const h = Math.max(k - Math.abs(-e - d), 0) / k;
        d = Math.max(d, -e) + h * h * k * 0.25;
      } else {
        const h = Math.max(k - Math.abs(e - d), 0) / k;
        d = Math.min(d, e) - h * h * k * 0.25;
      }
    }
    return d;
  };
}
type F = (x: number, y: number, z: number) => number;
/** Surface nets over a box, skipping empty blocks. */
export function skinField(f: F, lo: V, hi: V, s: number) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i]! - lo[i]!) / s) + 1) as V;
  const [nx, ny, nz] = n;
  const val = new Float32Array(nx * ny * nz);
  const B = 5,
    R = B * s * 1.9;
  for (let k = 0; k < nz; k += B)
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const c = f(lo[0] + (i + B / 2) * s, lo[1] + (j + B / 2) * s, lo[2] + (k + B / 2) * s);
        const far = Math.abs(c) > R;
        for (let kk = k; kk < Math.min(nz, k + B); kk++)
          for (let jj = j; jj < Math.min(ny, j + B); jj++)
            for (let ii = i; ii < Math.min(nx, i + B); ii++)
              val[ii + nx * (jj + ny * kk)] = far ? c : f(lo[0] + ii * s, lo[1] + jj * s, lo[2] + kk * s);
      }
  const id = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [],
    idx: number[] = [];
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let neg = 0,
          cx = 0,
          cy = 0,
          cz = 0,
          c = 0;
        const v: number[] = [];
        for (let q = 0; q < 8; q++) {
          const e = val[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]!;
          v.push(e);
          if (e < 0) neg++;
        }
        if (neg === 0 || neg === 8) continue;
        for (let a = 0; a < 8; a++)
          for (const bit of [1, 2, 4]) {
            if (a & bit) continue;
            const b = a | bit;
            if (v[a]! < 0 === v[b]! < 0) continue;
            const t = v[a]! / (v[a]! - v[b]!);
            cx += (a & 1) + (bit === 1 ? t : 0);
            cy += ((a >> 1) & 1) + (bit === 2 ? t : 0);
            cz += (a >> 2) + (bit === 4 ? t : 0);
            c++;
          }
        id[at(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (i + cx / c) * s, lo[1] + (j + cy / c) * s, lo[2] + (k + cz / c) * s);
      }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v = val[at(i, j, k)]! < 0;
        if (v !== val[at(i + 1, j, k)]! < 0)
          quad(id[at(i, j - 1, k - 1)]!, id[at(i, j, k - 1)]!, id[at(i, j, k)]!, id[at(i, j - 1, k)]!, !v);
        if (v !== val[at(i, j + 1, k)]! < 0)
          quad(id[at(i - 1, j, k - 1)]!, id[at(i - 1, j, k)]!, id[at(i, j, k)]!, id[at(i, j, k - 1)]!, !v);
        if (v !== val[at(i, j, k + 1)]! < 0)
          quad(id[at(i - 1, j - 1, k)]!, id[at(i, j - 1, k)]!, id[at(i, j, k)]!, id[at(i - 1, j, k)]!, !v);
      }
  // Pull each point onto the real surface and read its direction.
  const nor: number[] = [];
  const e = s * 0.4;
  for (let i = 0; i < pos.length; i += 3)
    for (let pass = 0; pass < 2; pass++) {
      const x = pos[i]!,
        y = pos[i + 1]!,
        z = pos[i + 2]!;
      let gx = f(x + e, y, z) - f(x - e, y, z),
        gy = f(x, y + e, z) - f(x, y - e, z),
        gz = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1;
      gx /= l;
      gy /= l;
      gz /= l;
      if (pass === 0) {
        const d = Math.max(-s * 0.7, Math.min(s * 0.7, f(x, y, z)));
        pos[i] = x - gx * d;
        pos[i + 1] = y - gy * d;
        pos[i + 2] = z - gz * d;
      } else nor.push(gx, gy, gz);
    }
  return { pos, nor, idx };
}
