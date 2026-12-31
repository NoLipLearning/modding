import { viewPass } from './viewPass';
export const dronePass = viewPass('drones', 24000);
import * as THREE from 'three';
import { cellOf, type Shape } from './bodyShape';

/** Knots along one side, and the side of a net laid out (m). */
export const KNOTS = 21;
export const NET_SIDE = 2.5;
const N = KNOTS * KNOTS;
const GAP = NET_SIDE / (KNOTS - 1);
const STEP = 1 / 60;
const PASSES = 12;
/** Cord is light: it floats down, and doesn't drag itself off somebody's head. */
const GRAVITY = 6;

export const CORDS: readonly (readonly [a: number, b: number, rim: boolean])[] = (() => {
  const out: [number, number, boolean][] = [];
  const last = KNOTS - 1;
  for (let j = 0; j < KNOTS; j++)
    for (let i = 0; i < KNOTS; i++) {
      const k = j * KNOTS + i;
      if (i < last) out.push([k, k + 1, j === 0 || j === last]);
      if (j < last) out.push([k, k + KNOTS, i === 0 || i === last]);
    }
  return out;
})();
export const RIM: readonly number[] = Array.from({ length: N }, (_, k) => k).filter((k) => {
  const [i, j] = [k % KNOTS, Math.floor(k / KNOTS)];
  return i === 0 || j === 0 || i === KNOTS - 1 || j === KNOTS - 1;
});

/**
 * A thick line through a body that the net can't get into. `shape`: how thick it is each way round, `r` at most;
 * `turn` takes a direction in the world to the part's own space.
 */
export type Limb = {
  a: THREE.Vector3;
  b: THREE.Vector3;
  r: number;
  shape?: Shape;
  turn?: THREE.Matrix3;
};
/** Half a cord, and a hair's breadth. */
const CLEAR = 0.012;

/**
 * A net of cord, second by second: it falls, lies on whoever is in it and moves with them, draws together round
 * the edge like a sack, and goes where hands pull it. Cords only ever pull, so it folds and hangs like a net, not
 * like a sheet. Only for looking at: nothing in the game depends on where a knot is.
 */
export function createNetCloth() {
  const pos = new Float32Array(N * 3);
  const was = new Float32Array(N * 3);
  let old: Limb[] = [];
  const p = new THREE.Vector3();

  const put = (k: number, x: number, y: number, z: number, vx = 0, vy = 0, vz = 0) => {
    pos.set([x, y, z], k * 3);
    was.set([x - vx * STEP, y - vy * STEP, z - vz * STEP], k * 3);
  };

  /** How far (x, y, z) has to move to be out of a limb, in `push`; `along` says where on it. */
  const push = [0, 0, 0];
  let along = 0;
  const inside = (x: number, y: number, z: number, l: Limb, more = 0): boolean => {
    const { a, b, r } = l;
    const [ux, uy, uz] = [b.x - a.x, b.y - a.y, b.z - a.z];
    const [px, py, pz] = [x - a.x, y - a.y, z - a.z];
    along = Math.min(1, Math.max(0, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz || 1)));
    const [dx, dy, dz] = [px - ux * along, py - uy * along, pz - uz * along];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= (r + more) * (r + more)) return false;
    const d = Math.sqrt(d2);
    let thick = r + more;
    if (l.shape) {
      const m = l.turn!.elements;
      const x1 = m[0]! * dx + m[3]! * dy + m[6]! * dz;
      const y1 = m[1]! * dx + m[4]! * dy + m[7]! * dz;
      const z1 = m[2]! * dx + m[5]! * dy + m[8]! * dz;
      thick = l.shape[cellOf(along, x1, y1, z1)]! + CLEAR + more;
      if (d >= thick) return false;
    }
    if (d < 1e-4) [push[0], push[1], push[2]] = [0, thick, 0];
    else {
      const k = (thick - d) / d;
      push[0] = dx * k;
      push[1] = dy * k;
      push[2] = dz * k;
    }
    return true;
  };
  /** Knots and cords out of the bodies: a cord counts too, or a head comes up through the mesh. */
  const clear = (limbs: readonly Limb[]) => {
    for (const l of limbs) {
      for (let o = 0; o < N * 3; o += 3)
        if (inside(pos[o]!, pos[o + 1]!, pos[o + 2]!, l)) for (let x = 0; x < 3; x++) pos[o + x]! += push[x]!;
      for (const [a, b] of CORDS) {
        const [i, j] = [a * 3, b * 3];
        const mid = (x: number) => (pos[i + x]! + pos[j + x]!) / 2;
        if (inside(mid(0), mid(1), mid(2), l))
          for (let x = 0; x < 3; x++) {
            pos[i + x]! += push[x]!;
            pos[j + x]! += push[x]!;
          }
      }
    }
  };
  /** What lies on a body goes along with it. */
  const cling = (now: readonly Limb[], before: readonly Limb[]) =>
    now.forEach((l, n) => {
      const from = before[n]!;
      for (let o = 0; o < N * 3; o += 3) {
        if (!inside(pos[o]!, pos[o + 1]!, pos[o + 2]!, l, 0.02)) continue;
        for (const [x, k] of (['x', 'y', 'z'] as const).entries()) {
          const m = (l.a[k] - from.a[k]) * (1 - along) + (l.b[k] - from.b[k]) * along;
          const v = pos[o + x]! - was[o + x]!;
          was[o + x] = pos[o + x]! - (v + (m - v) * 0.7);
        }
      }
    });

  return {
    pos,
    clear,
    /** Lays it out: knot k at `at(u, v)`, u and v from -0.5 to 0.5, moving at `vel`. */
    lay(at: (u: number, v: number, k: number) => THREE.Vector3, vel?: THREE.Vector3): void {
      for (let k = 0; k < N; k++) {
        const c = at((k % KNOTS) / (KNOTS - 1) - 0.5, Math.floor(k / KNOTS) / (KNOTS - 1) - 0.5, k);
        put(k, c.x, c.y, c.z, vel?.x, vel?.y, vel?.z);
      }
      old = [];
    },
    /** All of it goes along by this much. */
    shift(by: THREE.Vector3): void {
      for (let k = 0; k < N * 3; k += 3)
        for (const [x, m] of [by.x, by.y, by.z].entries()) {
          pos[k + x]! += m;
          was[k + x]! += m;
        }
    },
    /** Gives all of it a speed: `v` for the middle, a bit more or less for every knot. */
    throwAt(v: THREE.Vector3): void {
      for (let k = 0; k < N; k++) {
        const s = 0.8 + 0.4 * Math.abs(Math.sin(k * 12.9));
        put(k, pos[k * 3]!, pos[k * 3 + 1]!, pos[k * 3 + 2]!, v.x * s, v.y * s, v.z * s);
      }
      old = [];
    },
    /**
     * `drawn`: how far the edge is pulled together (0 to 1). `heap`: how far all of it is in a heap (0 to 1), at `to`.
     * `held`: knots in somebody's hands, and where those are.
     */
    step(
      dt: number,
      limbs: readonly Limb[],
      floor: number,
      o: {
        drawn: number;
        heap?: number;
        to?: THREE.Vector3;
        held?: readonly { k: number; at: THREE.Vector3; pull?: number }[];
      },
    ): void {
      const n = Math.min(8, Math.max(1, Math.round(dt / STEP)));
      // Two 441-knot grids, step settings, hand pins and swept body parts.
      const native = dronePass;
      if (native && limbs.length <= 64 && (o.held?.length ?? 0) <= 80) {
        const b = native.data;
        b.set(pos);
        b.set(was, pos.length);
        let j = pos.length * 2;
        b[j++] = n;
        b[j++] = floor;
        b[j++] = o.drawn;
        b[j++] = o.heap ?? 0;
        b[j++] = +!!o.to;
        b[j++] = o.to?.x ?? 0;
        b[j++] = o.to?.z ?? 0;
        b[j++] = o.held?.length ?? 0;
        if (o.held)
          for (const h of o.held) {
            b[j++] = h.k;
            h.at.toArray(b, j);
            j += 3;
            b[j++] = h.pull ?? 0.7;
          }
        b[j++] = limbs.length;
        if (old.length !== limbs.length) old = limbs.map((l) => ({ a: l.a.clone(), b: l.b.clone(), r: l.r }));
        for (let i = 0; i < limbs.length; i++) {
          const l = limbs[i]!,
            prev = old[i]!;
          prev.a.toArray(b, j);
          prev.b.toArray(b, j + 3);
          l.a.toArray(b, j + 6);
          l.b.toArray(b, j + 9);
          j += 12;
          prev.a.copy(l.a);
          prev.b.copy(l.b);
          b[j++] = l.r;
          b[j++] = +!!l.shape;
          if (l.shape) {
            b.set(l.turn!.elements, j);
            j += 9;
            b.set(l.shape, j);
            j += l.shape.length;
          }
        }
        native.run(0, j, pos.length * 2);
        for (let i = 0; i < pos.length; i++) {
          pos[i] = b[i]!;
          was[i] = b[i + pos.length]!;
        }
        return;
      }
      const from = old.length === limbs.length ? old : limbs;
      const heap = o.heap ?? 0;
      for (let s = 1; s <= n; s++) {
        const mid = (k: number): Limb[] =>
          limbs.map((l, i) => ({
            a: new THREE.Vector3().lerpVectors(from[i]!.a, l.a, k / n),
            b: new THREE.Vector3().lerpVectors(from[i]!.b, l.b, k / n),
            r: l.r,
            ...(l.shape ? { shape: l.shape, turn: l.turn! } : {}),
          }));
        const [prev, now] = [mid(s - 1), mid(s)];
        for (let i = 0; i < N * 3; i++) {
          const v = Math.max(-0.2, Math.min(0.2, (pos[i]! - was[i]!) * 0.985));
          was[i] = pos[i]!;
          pos[i]! += v - (i % 3 === 1 ? GRAVITY * STEP * STEP : 0);
        }
        for (const k of RIM) pos[k * 3 + 1]! -= 1.5 * STEP * STEP;
        if (o.to && heap > 0)
          for (let k = 0; k < N; k++) {
            pos[k * 3]! += (o.to.x - pos[k * 3]!) * 0.05 * heap;
            pos[k * 3 + 2]! += (o.to.z - pos[k * 3 + 2]!) * 0.05 * heap;
          }
        for (let pass = 0; pass < PASSES; pass++) {
          for (const h of o.held ?? []) {
            for (const [x, v] of [h.at.x, h.at.y, h.at.z].entries())
              pos[h.k * 3 + x]! += (v - pos[h.k * 3 + x]!) * (h.pull ?? 0.7);
          }
          for (const [a, b, rim] of CORDS) {
            const [i, j] = [a * 3, b * 3];
            const [dx, dy, dz] = [pos[j]! - pos[i]!, pos[j + 1]! - pos[i + 1]!, pos[j + 2]! - pos[i + 2]!];
            const d = Math.hypot(dx, dy, dz) || 1e-5;
            const max = GAP * (rim ? 1 - 0.77 * o.drawn : 1) * (1 - 0.35 * heap);
            const min = GAP * 0.22;
            const want = d > max ? max : d < min ? min : d;
            if (want === d) continue;
            const c = ((d - want) / d) * 0.48;
            pos[i]! += dx * c;
            pos[i + 1]! += dy * c;
            pos[i + 2]! += dz * c;
            pos[j]! -= dx * c;
            pos[j + 1]! -= dy * c;
            pos[j + 2]! -= dz * c;
          }
          if (pass % 3 === 2) clear(now);
        }
        cling(now, prev);
        for (let k = 0; k < N; k++) {
          const y = floor + 0.012 + 0.012 * Math.abs(Math.sin(k * 7.7));
          if (pos[k * 3 + 1]! >= y) continue;
          pos[k * 3 + 1] = y;
          for (const x of [0, 2]) was[k * 3 + x]! += (pos[k * 3 + x]! - was[k * 3 + x]!) * 0.4;
          was[k * 3 + 1] = y;
        }
      }
      old = limbs.map((l) => ({ a: l.a.clone(), b: l.b.clone(), r: l.r }));
    },
    /** The knots nearest to these spots, never the same one twice; `edge` for only those of the edge. */
    grab(hands: readonly THREE.Vector3[], edge = false): number[] {
      const out: number[] = [];
      for (const h of hands) {
        let best = Infinity;
        let k = 0;
        for (let i = 0; i < N; i++) {
          const d = h.distanceToSquared(p.fromArray(pos, i * 3));
          if (d < best && !out.includes(i) && (!edge || RIM.includes(i))) [best, k] = [d, i];
        }
        out.push(k);
      }
      return out;
    },
  };
}
export type NetCloth = ReturnType<typeof createNetCloth>;
