/**
 * Smoke, steam, flames and thrown water in C# (Assets/Scripts/Flecks/Billows.cs, `hosts.flecks.Billows`). The game's own code goes on
 * deciding where a puff rises, what burns and where the hose points (fireDepartment.ts, tyreSmoke.ts, swarmView.ts, fireKit.ts);
 * the browser's lumps are not made at all then. A mesh with nothing in it stands in each scene instead: when the stage
 * comes past it, it is really in the picture, and C# is told so.
 */
import * as THREE from 'three';
import { elsewhere } from '../../client/src/render/elsewhere';
import type { Cut } from '../../client/src/render/waterCuts';

export type BillowHost = {
  Smoke(max: number): number;
  Water(max: number): number;
  Seats(seats: Float32Array): number;
  Clear(pool: number): void;
  /** Three lists that both sides keep: what is new, what came down, and what is in the picture. */
  Share(given: Float32Array, back: Float32Array, shown: Float32Array): void;
  /** `many`, `water`: how many numbers of each stand in `given`, one after the other. */
  StepSmoke(pool: number, dt: number, many: number, water: number): number;
  StepWater(pool: number, dt: number, many: number): number;
  /** Whether it draws the flame out of a gun too (not with --old-flash). */
  Muzzles: boolean;
  Shot(about: Float32Array): void;
  StepShots(dt: number): number;
};

/** As in Billows.cs. */
const [PUFF, DROP] = [12, 9];
const none = new THREE.BufferGeometry();
const plain = new THREE.MeshBasicMaterial();

/** Nothing to draw, but it knows when it would have been. */
function stand(name: string, seen: (o: THREE.Object3D) => void): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(none, plain, 0);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = () => seen(mesh);
  return mesh;
}

/** The water, into `to` from `at` on; how many numbers that is. */
function water(cuts: readonly Cut[], to: Float32Array, at: number): number {
  const from = at;
  for (const c of cuts) {
    if (at + 7 > to.length) break;
    to[at++] = c.ax;
    to[at++] = c.ay;
    to[at++] = c.az;
    to[at++] = c.bx;
    to[at++] = c.by;
    to[at++] = c.bz;
    to[at++] = c.r;
  }
  return at - from;
}

/** What came in since the last step, in one list, so there is one call a picture and not one for each. */
function inbox(max: number, wide: number) {
  const all = new Float32Array(max * wide);
  let n = 0;
  return {
    many: () => n,
    put: (...v: number[]) => all.set(v, n++ * wide),
    /** All of it into `to`; how many numbers that is. */
    take(to: Float32Array) {
      if (n) to.set(n < max ? all.subarray(0, n * wide) : all);
      return n * wide;
    },
    clear: () => void (n = 0),
  };
}

/** `place`: tells C# what stands fast here, if it does not know yet. */
export function billows(h: BillowHost, place: () => void): void {
  const c = new THREE.Color();
  // Never a new list for a picture: C# would leave them all to the garbage collector, and it stops the game to clear them.
  const [given, back, shown] = [new Float32Array(16384), new Float32Array(4096), new Float32Array(32768)];
  h.Share(given, back, shown);
  /** Room for `n` more numbers in what is in this picture, or -1. C# sets the first one back to 0 once it has drawn. */
  const more = (n: number) => {
    const at = shown[0]! + 1;
    if (at + n > shown.length) return -1;
    if (at === 1) through = null;
    shown[0] = at + n - 1;
    return at;
  };
  const seen = (pool: number) => {
    const at = more(2);
    if (at > 0) shown.set([1, pool], at);
  };
  let through: readonly Cut[] | null = null;
  elsewhere.puffs = (max) => {
    const pool = h.Smoke(max);
    const box = inbox(max, PUFF);
    let n = 0;
    return {
      mesh: stand('smokePuffs', () => n && seen(pool)),
      add(x, y, z, { up = 0.6, vx = 0, vz = 0, r = 0.25, grow = 1.4, life = 6, color = 0xd8dadc }) {
        if (n + box.many() >= max) return;
        c.set(color);
        box.put(x, y, z, vx, up, vz, r, grow, life, c.r, c.g, c.b);
      },
      update(dt, _eye, cuts = []) {
        if (!n && !box.many()) return;
        place();
        const many = box.take(given);
        n = h.StepSmoke(pool, dt, many, water(cuts, given, many));
        box.clear();
      },
      clear() {
        n = 0;
        box.clear();
        h.Clear(pool);
      },
      count: () => n + box.many(),
    };
  };
  elsewhere.drops = (max, landed) => {
    const pool = h.Water(max);
    const box = inbox(max, DROP);
    let n = 0;
    const put = (...v: number[]) => void (n + box.many() < max && box.put(...v));
    return {
      mesh: stand('waterDrops', () => n && seen(pool)),
      put,
      update(dt) {
        if (!n && !box.many()) return;
        place();
        n = h.StepWater(pool, dt, box.take(given));
        box.clear();
        // Each may throw up new ones: those go with the next picture.
        for (let i = 1; i < 1 + back[0]! * 4; i += 4)
          landed(back[i]!, back[i + 1]!, back[i + 2]!, back[i + 3]!);
      },
      clear() {
        n = 0;
        box.clear();
        h.Clear(pool);
      },
      count: () => n + box.many(),
    };
  };
  if (h.Muzzles)
    elsewhere.muzzle = () => {
      let n = 0;
      return {
        mesh: stand('muzzle', () => {
          const at = n ? more(1) : -1;
          if (at > 0) shown[at] = 2;
        }),
        shot(p, { dir, gun, t }) {
          place();
          n = 1;
          h.Shot(new Float32Array([p.x, p.y, p.z, dir.x, dir.y, dir.z, gun ? ['', 'rifle', 'shotgun'].indexOf(gun) : 0, (t * 7.31) % 6.28])); // prettier-ignore
        },
        update: (dt) => void (n && (n = h.StepShots(dt))),
      };
    };
  // The same few fires again and again: everybody who burns burns alike.
  const known = new Map<string, number>();
  elsewhere.fire = (name, seats) => {
    const flat = seats.flatMap((s) => [s.x, s.y, s.z, s.h]);
    const key = flat.join();
    let id = known.get(key);
    if (id === undefined) known.set(key, (id = h.Seats(new Float32Array(flat))));
    let now: [number, number, readonly Cut[]] = [0, 0, []];
    const put = (at: number, o: THREE.Object3D, t: number, size: number) => {
      shown[at] = 4;
      shown[at + 1] = id;
      shown[at + 2] = t;
      shown[at + 3] = size;
      shown.set(o.matrixWorld.elements, at + 4);
    };
    return {
      mesh: stand(`${name}:lumps`, (o) => {
        const [t, size, cuts] = now;
        if (size <= 0.01) return;
        const at = more(20);
        if (at < 0) return;
        // The water first, once for all the fires it goes through.
        if (through !== cuts) {
          through = cuts;
          const wet = water(cuts, shown, at + 2);
          shown[at] = 3;
          shown[at + 1] = wet;
          shown[0] = at + 1 + wet;
          const fire = more(20);
          if (fire > 0) put(fire, o, t, size);
        } else put(at, o, t, size);
      }),
      draw: (t, size, cuts) => void (now = [t, size, cuts]),
    };
  };
}
