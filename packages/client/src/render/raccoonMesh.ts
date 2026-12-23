import * as THREE from 'three';

/**
 * One smooth raccoon, grown from soft shapes that melt together, with a skin stretched over them and
 * every point of it knowing which bones move it. An ordinary round raccoon in the game's flat colours.
 * An original design.
 */
export type Look = {
  head: number;
  belly: number;
  leg: number;
  snout: number;
  ear: number;
  eye: number;
  long: number;
};
export const LOOKS = {
  young: { head: 1.16, belly: 0.95, leg: 0.95, snout: 0.85, ear: 1.1, eye: 1.38, long: 0.8 },
  chubby: { head: 1.04, belly: 1.2, leg: 0.9, snout: 0.95, ear: 0.95, eye: 1.25, long: 0.92 },
  plain: { head: 0.95, belly: 0.98, leg: 1.15, snout: 1.15, ear: 1, eye: 1.15, long: 1 },
} satisfies Record<string, Look>;

type V = readonly [number, number, number];
export const B = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5, earL: 6, earR: 7, eyeL: 8, eyeR: 9,
  tail: 10, leg: 16, count: 32,
} as const; // prettier-ignore
export const TAIL_N = 6;
export const TAIL_L = 0.056;
/** What a point is made of: the painter in the shader goes by it. */
export const KIND = { body: 0, head: 1, tail: 2, paw: 3, eye: 4, tooth: 5, nose: 6, ear: 7, jaw: 8 } as const;

export type Joints = { at: V[]; headC: V; look: Look };
export function joints(k: Look): Joints {
  const y = 0.155 * k.leg + 0.035;
  const l = k.long;
  const at: V[] = Array.from({ length: B.count }, () => [0, 0, 0] as V);
  at[B.hips] = [0, y + 0.01, -0.12 * l];
  at[B.spine] = [0, y + 0.025, -0.02];
  at[B.chest] = [0, y + 0.02, 0.08 * l];
  at[B.neck] = [0, y + 0.035, 0.13 * l];
  const s = k.head;
  at[B.head] = [0, y + 0.075, 0.175 * l];
  const c: V = [0, y + 0.075 + 0.035 * s, 0.175 * l + 0.05 * s];
  at[B.jaw] = [0, c[1] - 0.04 * s, c[2] + 0.03 * s];
  for (const i of [0, 1]) {
    const d = i ? 1 : -1;
    at[B.earL + i] = [d * 0.069 * s, c[1] + 0.058 * s, c[2] - 0.012 * s];
    at[B.eyeL + i] = [d * 0.043 * s, c[1] + 0.006 * s, c[2] + 0.075 * s];
  }
  for (let i = 0; i < TAIL_N; i++) at[B.tail + i] = [0, y + 0.03, -0.215 * l - i * TAIL_L];
  for (let j = 0; j < 4; j++) {
    const x = j % 2 ? 1 : -1;
    const o = B.leg + j * 4;
    if (j < 2) {
      at[o] = [x * 0.062, y - 0.005, 0.085 * l];
      at[o + 1] = [x * 0.066, y * 0.52, 0.066 * l];
      at[o + 2] = [x * 0.064, 0.032, 0.09 * l];
      at[o + 3] = [x * 0.064, 0.018, 0.09 * l + 0.02];
    } else {
      at[o] = [x * 0.07, y - 0.01, -0.13 * l];
      at[o + 1] = [x * 0.08, y * 0.55, -0.095 * l];
      at[o + 2] = [x * 0.076, 0.034, -0.15 * l];
      at[o + 3] = [x * 0.076, 0.018, -0.15 * l + 0.03];
    }
  }
  return { at, headC: c, look: k };
}

type Sdf = (x: number, y: number, z: number) => number;
const ell =
  (c: V, r: V): Sdf =>
  (x, y, z) => {
    const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2]; // prettier-ignore
    const k0 = Math.hypot(a, b, d);
    const k1 = Math.hypot(a / r[0], b / r[1], d / r[2]);
    return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(...r);
  };
const cone =
  (a: V, b: V, ra: number, rb: number): Sdf =>
  (x, y, z) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]; // prettier-ignore
    const px = x - a[0], py = y - a[1], pz = z - a[2]; // prettier-ignore
    const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
  };
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const melt =
  (k: number, ...f: Sdf[]): Sdf =>
  (x, y, z) =>
    f.reduce((d, g) => smin(d, g(x, y, z), k), 9);
const carve =
  (k: number, a: Sdf, b: Sdf): Sdf =>
  (x, y, z) =>
    -smin(-a(x, y, z), b(x, y, z), k);

type Skin = { p: number[]; n: number[]; tri: number[] };
/** A skin over a soft shape ("surface nets"), its points pulled exactly onto the surface. */
function skin(f: Sdf, from: V, hi: V, cell: number): Skin {
  // Room under the lowest point, or the soles of the feet are left open.
  const lo: V = [from[0] - cell, from[1] - cell * 1.5, from[2] - cell];
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i]! - lo[i]!) / cell) + 1) as [number, number, number];
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const d = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++) d[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(d.length).fill(-1);
  const out: Skin = { p: [], n: [], tri: [] };
  const e = cell * 0.2;
  const grad = (x: number, y: number, z: number): V => {
    const a = f(x + e, y, z) - f(x - e, y, z);
    const b = f(x, y + e, z) - f(x, y - e, z);
    const c = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(a, b, c) || 1;
    return [a / l, b / l, c / l];
  };
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        let sx = 0, sy = 0, sz = 0, m = 0; // prettier-ignore
        for (let a = 0; a < 8; a++)
          for (let ax = 0; ax < 3; ax++) {
            if (a & (1 << ax)) continue;
            const b = a | (1 << ax);
            const da = d[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))]!;
            const db = d[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]!;
            if (da < 0 === db < 0) continue;
            const t = da / (da - db);
            sx += (a & 1) + (ax === 0 ? t : 0);
            sy += ((a >> 1) & 1) + (ax === 1 ? t : 0);
            sz += (a >> 2) + (ax === 2 ? t : 0);
            m++;
          }
        if (!m) continue;
        let x = lo[0] + (i + sx / m) * cell;
        let y = lo[1] + (j + sy / m) * cell;
        let z = lo[2] + (k + sz / m) * cell;
        for (let r = 0; r < 2; r++) {
          const g = grad(x, y, z);
          const v = Math.max(-cell, Math.min(cell, f(x, y, z)));
          x -= g[0] * v;
          y -= g[1] * v;
          z -= g[2] * v;
        }
        id[at(i, j, k)] = out.p.length / 3;
        out.p.push(x, y, z);
        out.n.push(...grad(x, y, z));
      }
  const quad = (a: number, b: number, c: number, e2: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || e2 < 0) return;
    if (flip) out.tri.push(a, c, b, a, e2, c);
    else out.tri.push(a, b, c, a, c, e2);
  };
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const s = d[at(i, j, k)]! < 0;
        const q = (a: number, b: number, c: number) => id[at(i - a, j - b, k - c)]!;
        if (s !== d[at(i + 1, j, k)]! < 0) quad(q(0, 1, 1), q(0, 0, 1), q(0, 0, 0), q(0, 1, 0), !s);
        if (s !== d[at(i, j + 1, k)]! < 0) quad(q(1, 0, 1), q(1, 0, 0), q(0, 0, 0), q(0, 0, 1), !s);
        if (s !== d[at(i, j, k + 1)]! < 0) quad(q(1, 1, 0), q(0, 1, 0), q(0, 0, 0), q(1, 0, 0), !s);
      }
  return out;
}

const fromGeo = (g: THREE.BufferGeometry, m: THREE.Matrix4): Skin => {
  g.applyMatrix4(m);
  return {
    p: [...g.attributes.position!.array],
    n: [...g.attributes.normal!.array],
    tri: [...g.index!.array],
  };
};

/** The whole animal as one mesh. `fine` is the size of its smallest facet: bigger for far away. */
export function raccoonGeometry(j: Joints, fine = 1): THREE.BufferGeometry {
  const { at, headC: c, look: k } = j;
  const s = k.head;
  const l = k.long;
  const pos: number[] = [], nor: number[] = [], tri: number[] = [], bi: number[] = [], bw: number[] = [], kinds: number[] = []; // prettier-ignore
  const add = (
    m: Skin,
    kind: number,
    bones: number | ((p: V) => [number, number][]),
    extra = (_: V) => 0,
  ) => {
    const o = pos.length / 3;
    for (let i = 0; i < m.p.length; i += 3) {
      const p: V = [m.p[i]!, m.p[i + 1]!, m.p[i + 2]!];
      pos.push(...p);
      nor.push(m.n[i]!, m.n[i + 1]!, m.n[i + 2]!);
      const w = typeof bones === 'number' ? [[bones, 1] as [number, number]] : bones(p);
      w.sort((a, b) => b[1] - a[1]);
      const sum = w.slice(0, 4).reduce((a, b) => a + b[1], 0);
      for (let q = 0; q < 4; q++) {
        bi.push(w[q]?.[0] ?? 0);
        bw.push((w[q]?.[1] ?? 0) / sum);
      }
      kinds.push(kind + extra(p));
    }
    for (const t of m.tri) tri.push(o + t);
  };
  const near = (p: V, list: [number, V, V, number][]): [number, number][] =>
    list.map(([b, a, e, r]) => {
      const bx = e[0] - a[0], by = e[1] - a[1], bz = e[2] - a[2]; // prettier-ignore
      const px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2]; // prettier-ignore
      const q2 = bx * bx + by * by + bz * bz;
      // A joint with no length is a point: dividing by it would poison every weight after it.
      const h = q2 > 0 ? Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / q2)) : 0;
      const q = Math.max(0, Math.hypot(px - bx * h, py - by * h, pz - bz * h) - r) + 0.016;
      return [b, 1 / (q * q * q * q)];
    });

  // Trunk, neck and legs: a pear, fat end at the back.
  const y = at[B.spine]![1] - 0.025;
  const b = k.belly;
  const trunk = melt(
    0.06,
    ell([0, y + 0.004, -0.11 * l], [0.124 * b, 0.122 * (0.4 + 0.6 * b), 0.125 * l]),
    ell([0, y - 0.012 * b, -0.015], [0.112 * b, 0.1 * b, 0.15 * l]),
    ell([0, y + 0.004, 0.085 * l], [0.092, 0.092, 0.095]),
    cone([0, y + 0.02, 0.09 * l], [0, c[1] - 0.02, c[2] - 0.045], 0.08, 0.072 * s),
  );
  const legs = [0, 1, 2, 3].map((i) => {
    const o = B.leg + i * 4;
    const f = i < 2;
    return melt(
      0.03,
      cone(at[o]!, at[o + 1]!, f ? 0.048 : 0.066, f ? 0.037 : 0.045),
      cone(at[o + 1]!, at[o + 2]!, f ? 0.036 : 0.04, f ? 0.028 : 0.029),
    );
  });
  add(
    skin((x, v, z) => legs.reduce((d, g) => smin(d, g(x, v, z), 0.035), trunk(x, v, z)), [-0.2, 0.004, -0.3], [0.2, 0.45, 0.32], 0.0125 * fine), // prettier-ignore
    KIND.body,
    (p) =>
      near(p, [
        [B.hips, [0, y, -0.2 * l], [0, y, -0.09 * l], 0.07],
        [B.spine, [0, y, -0.045], [0, y, 0.015], 0.07],
        [B.chest, [0, y, 0.06 * l], [0, y, 0.1 * l], 0.065],
        [B.neck, at[B.neck]!, at[B.head]!, 0.055],
        [B.head, c, c, 0.085 * s],
        ...[0, 1, 2, 3].flatMap((i): [number, V, V, number][] => {
          if (p[0] * (i % 2 ? 1 : -1) < -0.004) return [];
          const o = B.leg + i * 4;
          return [
            [o, at[o]!, at[o + 1]!, i < 2 ? 0.006 : 0.012],
            [o + 1, at[o + 1]!, at[o + 2]!, 0.016],
          ];
        }),
      ]),
    // How far out on a leg, for the dark socks: never on the belly between them.
    (p) => 0.45 * THREE.MathUtils.clamp(trunk(...p) / 0.012, 0, 1),
  );

  // Head: a wide soft skull, full cheeks and a small muzzle.
  const H = (a: number, v: number, d: number): V => [c[0] + a * s, c[1] + v * s, c[2] + d * s];
  const tip = 0.082 + 0.04 * k.snout;
  const skull = melt(
    0.035 * s,
    ell(H(0, 0.004, -0.004), [0.106 * s, 0.087 * s, 0.09 * s]),
    ell(H(-0.07, -0.03, 0.004), [0.054 * s, 0.043 * s, 0.05 * s]),
    ell(H(0.07, -0.03, 0.004), [0.054 * s, 0.043 * s, 0.05 * s]),
    cone(H(0, -0.024, 0.058), H(0, -0.03, tip - 0.018), 0.041 * s, 0.024 * s),
  );
  add(
    skin(skull, [c[0] - 0.15 * s, c[1] - 0.12 * s, c[2] - 0.13 * s], [0.15 * s, c[1] + 0.13 * s, c[2] + 0.18 * s], 0.0078 * s * fine), // prettier-ignore
    KIND.head,
    B.head,
  );
  add(
    skin(melt(0.012, cone(H(0, -0.05, 0.03), H(0, -0.049, tip - 0.027), 0.023 * s, 0.0145 * s), ell(H(0, -0.05, 0.04), [0.032 * s, 0.013 * s, 0.028 * s])), [-0.07 * s, c[1] - 0.1 * s, c[2] - 0.02], [0.07 * s, c[1], c[2] + 0.18 * s], 0.006 * s * fine), // prettier-ignore
    KIND.jaw,
    B.jaw,
  );
  const place = (p: V, r: V, rx = 0, rz = 0) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)),
      new THREE.Vector3(...r),
    );
  for (const i of [0, 1]) {
    const d = i ? 1 : -1;
    const e = at[B.earL + i]!;
    const q = s * k.ear;
    const m: V = [e[0] + d * 0.008 * q, e[1] + 0.018 * q, e[2]];
    add(
      skin(carve(0.008, melt(0.02 * q, ell(m, [0.032 * q, 0.032 * q, 0.017 * q]), ell([m[0] + d * 0.004 * q, m[1] + 0.017 * q, m[2]], [0.019 * q, 0.024 * q, 0.012 * q])), ell([m[0], m[1] + 0.002 * q, m[2] + 0.02 * q], [0.021 * q, 0.029 * q, 0.014 * q])), [m[0] - 0.05 * q, m[1] - 0.05 * q, m[2] - 0.03 * q], [m[0] + 0.05 * q, m[1] + 0.06 * q, m[2] + 0.03 * q], 0.0052 * s * fine), // prettier-ignore
      KIND.ear,
      B.earL + i,
    );
    // Small dark eyes, sunk a little into the face wherever its surface is.
    const v = at[B.eyeL + i]!;
    let z = v[2] + 0.06 * s;
    while (skull(v[0], v[1], z) > 0) z -= 0.0005;
    const r = 0.0142 * s * k.eye;
    add(fromGeo(new THREE.SphereGeometry(1, 18, 14), place([v[0], v[1], z - r * 0.35], [r, r * 1.08, r * 0.8])), KIND.eye, B.eyeL + i); // prettier-ignore
    at[B.eyeL + i] = [v[0], v[1], z - r * 0.35];
    // Two small teeth, inside the mouth until it opens.
    add(fromGeo(new THREE.ConeGeometry(0.0042 * s, 0.015 * s, 7), place(H(d * 0.013, -0.05, tip - 0.034), [1, 1, 1], Math.PI)), KIND.tooth, B.head); // prettier-ignore
  }
  add(fromGeo(new THREE.SphereGeometry(1, 16, 12), place(H(0, -0.0175, tip + 0.001), [0.0165 * s, 0.0115 * s, 0.011 * s])), KIND.nose, B.head); // prettier-ignore

  // Tail: a fat soft brush with a round end.
  const R = [0.034, 0.045, 0.052, 0.054, 0.051, 0.043, 0.028];
  const T = (i: number): V => [0, at[B.tail]![1], at[B.tail]![2] - TAIL_L * i];
  add(
    skin(melt(0.03, cone([0, y + 0.012, -0.15 * l], T(0), 0.05, R[0]!), ...Array.from({ length: TAIL_N }, (_, i) => cone(T(i), T(i + 1), R[i]!, R[i + 1]!))), [-0.09, T(0)[1] - 0.1, T(TAIL_N)[2] - 0.05], [0.09, T(0)[1] + 0.1, -0.1], 0.0115 * fine), // prettier-ignore
    KIND.tail,
    (p) =>
      near(p, [
        [B.hips, [0, y, -0.18 * l], [0, y, -0.12 * l], 0.05],
        ...Array.from({ length: TAIL_N }, (_, i): [number, V, V, number] => [
          B.tail + i,
          T(i),
          T(i + 1),
          0.03,
        ]),
      ]),
  );

  // Paws: soft mitts with four toes just showing.
  for (let i = 0; i < 4; i++) {
    const o = B.leg + i * 4;
    const f = i < 2;
    const w = at[o + 2]!;
    const q = at[o + 3]!;
    const long = f ? 0.03 : 0.037;
    const mitt = melt(
      0.012,
      cone([w[0], w[1] + 0.006, w[2]], [q[0], q[1] + 0.003, q[2]], 0.027, 0.022),
      ell([q[0], 0.0185, q[2] + 0.006], [0.031, 0.0185, long]),
      ...[-1.5, -0.5, 0.5, 1.5].map((a) => ell([q[0] + a * 0.0135, 0.0125, q[2] + 0.006 + long * (0.86 - 0.09 * a * a)], [0.0085, 0.0118, 0.013])), // prettier-ignore
    );
    add(
      skin(
        mitt,
        [q[0] - 0.05, -0.004, w[2] - 0.045],
        [q[0] + 0.05, w[1] + 0.045, q[2] + 0.07],
        0.0058 * fine,
      ),
      KIND.paw,
      (p) => {
        const t = THREE.MathUtils.smoothstep(p[2], q[2], q[2] + 0.03);
        const up = THREE.MathUtils.smoothstep(p[1], w[1] - 0.002, w[1] + 0.024) * (1 - t);
        return [[o + 3, t + 1e-4], [o + 2, (1 - t) * (1 - up) + 1e-4], [o + 1, up + 1e-5]]; // prettier-ignore
      },
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('bone', new THREE.Uint8BufferAttribute(bi, 4));
  g.setAttribute('boneW', new THREE.Float32BufferAttribute(bw, 4));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kinds, 1));
  g.setIndex(tri);
  return g;
}
