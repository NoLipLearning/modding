// PREVIEW ONLY: turns the sculpted young shepherd into the small model file the game loads (see tools/k9/bake.mjs).
import * as THREE from 'three';
import { realDog } from './k9Dogs';
import type { Prim, V } from './k9Sculpt';

type RigData = {
  parts: Prim[];
  torso: Prim[];
  skin: THREE.Mesh;
  cloth: THREE.Mesh[];
  head: THREE.Group;
  H: THREE.Vector3;
  nb: V;
  A: V;
  on: (t: number, u: number, x?: number) => V;
  tp: V[];
  size: number;
  x: number;
  Y: (y: number) => number;
};
const v3 = (a: V) => new THREE.Vector3(...a);

/**
 * The file: a length, a JSON header (joints at rest, size, counts), then the numbers of the body and of the
 * two vest patches. `render/dogView.ts` reads it.
 */
export function bakePup(res: number): Uint8Array {
  const src = realDog('puppy', 'stand', 0, res),
    R = src.userData.rig as RigData,
    { Y, x: X } = R;
  src.updateMatrixWorld(true);
  const un = 1 / R.size;
  // ---- joints at rest ----
  const rest: Record<string, THREE.Vector3> = {
    pelvis: v3(R.A),
    spine: v3(R.on(0.5, 0)),
    chest: v3(R.on(0.85, 0)),
    neck: v3(R.nb),
    head: R.H.clone().add(new THREE.Vector3(0, -0.045, -0.035)),
    ear: new THREE.Vector3(-0.112, 0.105, -0.02).add(R.H),
    t0: v3(R.tp[0]!),
    t1: v3(R.tp[1]!),
    t2: v3(R.tp[2]!),
  };
  const F = [Y(0.45), Y(0.3), Y(0.06)],
    B = [Y(0.46), Y(0.31), Y(0.165), 0.045];
  for (const [n, q] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    rest['fa' + n] = new THREE.Vector3(q * X * 1.02, F[0], 0.165);
    rest['fb' + n] = new THREE.Vector3(q * X * 1.12, F[1], 0.135);
    rest['fc' + n] = new THREE.Vector3(q * X * 1.1, F[2], 0.15);
    rest['ha' + n] = new THREE.Vector3(q * X, B[0], -0.2);
    rest['hb' + n] = new THREE.Vector3(q * X * 1.18, B[1], -0.15);
    rest['hc' + n] = new THREE.Vector3(q * X * 1.12, B[2], -0.262);
    rest['hd' + n] = new THREE.Vector3(q * X * 1.1, B[3], -0.24);
  }
  rest.t3 = v3(R.tp[3]!);
  const eyes = R.head.children.filter((c) => c.name === 'eye');
  eyes.forEach(
    (e) =>
      (rest[e.position.x > 0 ? 'eyeL' : 'eyeR'] = e.getWorldPosition(new THREE.Vector3()).multiplyScalar(un)),
  );
  const names = Object.keys(rest);
  const weigh = (g: THREE.BufferGeometry, parts: Prim[]) => {
    const p = g.attributes.position!,
      si: number[] = [],
      sw: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const a: V = [p.getX(i), p.getY(i), p.getZ(i)],
        w = new Map<number, number>();
      const ds = parts.map((q) =>
          (/L$/.test(q.bone) && a[0] < -0.004) || (/R$/.test(q.bone) && a[0] > 0.004) ? 9 : q.d(...a),
        ),
        lo = Math.min(...ds);
      parts.forEach((q, j) => {
        const k = names.indexOf(q.bone),
          rigid = q.bone === 'head' || q.bone === 'ear';
        w.set(k, Math.max(w.get(k) ?? 0, Math.exp(-(ds[j]! - lo) * (rigid ? 170 : 85))));
      });
      const top = [...w].sort((c, d) => d[1] - c[1]).slice(0, 4),
        sum = top.reduce((c, d) => c + d[1], 0);
      for (let q = 0; q < 4; q++) {
        si.push(top[q]?.[0] ?? 0);
        sw.push((top[q]?.[1] ?? 0) / sum);
      }
    }
    return { si, sw };
  };
  type Out = {
    pos: number[];
    nor: number[];
    col: number[];
    uv: number[];
    si: number[];
    sw: number[];
    idx: number[];
  };
  const blank = (): Out => ({ pos: [], nor: [], col: [], uv: [], si: [], sw: [], idx: [] });
  const put = (o: Out, m: THREE.Mesh, w: Prim[] | string) => {
    const g = m.geometry
        .clone()
        .applyMatrix4(m.matrixWorld)
        .applyMatrix4(new THREE.Matrix4().makeScale(un, un, un)),
      base = o.pos.length / 3,
      n = g.attributes.position!.count;
    const mat = m.material as THREE.MeshToonMaterial,
      c = g.attributes.color,
      uv = g.attributes.uv;
    // The sculpt's own colours; its material only dims them for the game's flashlight, which the game does itself.
    const flat = c ? null : mat.color;
    o.pos.push(...g.attributes.position!.array);
    o.nor.push(...g.attributes.normal!.array);
    for (let i = 0; i < n; i++) {
      if (flat) o.col.push(flat.r, flat.g, flat.b);
      else o.col.push(c!.getX(i), c!.getY(i), c!.getZ(i));
      o.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    if (typeof w === 'string')
      for (let i = 0; i < n; i++) {
        o.si.push(names.indexOf(w), 0, 0, 0);
        o.sw.push(1, 0, 0, 0);
      }
    else {
      const k = weigh(g, w);
      o.si.push(...k.si);
      o.sw.push(...k.sw);
    }
    for (const i of g.index!.array) o.idx.push(base + i);
  };
  const all = blank(),
    patch = blank();
  put(all, R.skin, R.parts);
  R.cloth.forEach((c, i) => put(i ? patch : all, c, R.torso));
  R.head.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const eye = o.parent?.name === 'eye' ? (o.parent.position.x > 0 ? 'eyeL' : 'eyeR') : 'head';
    put(all, o as THREE.Mesh, eye);
  });
  const chunks: Uint8Array[] = [];
  const add = (o: Out) => {
    const n = o.pos.length / 3;
    const raw = (a: ArrayBufferView) => chunks.push(new Uint8Array(a.buffer));
    raw(Int16Array.from(o.pos, (v) => Math.round(v * 32767)));
    raw(Int16Array.from(o.uv, (v) => Math.round(v * 32767)));
    raw(Uint16Array.from(o.idx));
    raw(Int8Array.from(o.nor, (v) => Math.round(v * 127)));
    // Stored as the square root, so the dark colours keep their steps.
    raw(Uint8Array.from(o.col, (v) => Math.round(Math.sqrt(Math.max(0, v)) * 255)));
    raw(Uint8Array.from(o.si));
    raw(Uint8Array.from(o.sw, (v) => Math.round(v * 255)));
    const len = chunks.reduce((t, c) => t + c.length, 0);
    if (len % 4) chunks.push(new Uint8Array(4 - (len % 4)));
    return { verts: n, index: o.idx.length };
  };
  const parts = [add(all), add(patch)];
  const joints = Object.fromEntries(names.map((n) => [n, rest[n]!.toArray().map((v) => +v.toFixed(5))]));
  let head = JSON.stringify({ size: R.size, joints, parts });
  while (head.length % 4) head += ' ';
  const bytes = new Uint8Array(4 + head.length + chunks.reduce((t, c) => t + c.length, 0));
  new DataView(bytes.buffer).setUint32(0, head.length, true);
  bytes.set(new TextEncoder().encode(head), 4);
  let at = 4 + head.length;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  return bytes;
}
