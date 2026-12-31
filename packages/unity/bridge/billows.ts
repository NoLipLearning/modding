/**
 * Smoke, steam, flames and thrown water in C# (Assets/Scripts/Flecks/Billows.cs, `hosts.flecks.Billows`). The game's own code goes on
 * deciding where a puff rises, what burns and where the hose points (fireDepartment.ts, tyreSmoke.ts, swarmView.ts, fireKit.ts);
 * the browser's lumps are not made at all then. A mesh with nothing in it stands in each scene instead: when the stage
 * comes past it, it is really in the picture, and C# is told so.
 */
import * as THREE from 'three';
import { elsewhere } from '../../client/src/render/elsewhere';
import { groundY } from '../../client/src/render/terrain';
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
  /** Where big things land that are thrown once, and how much of a straight way is free (Flecks.cs). */
  Flights(thrown: Float32Array, floor: Float32Array | null, into: Float32Array): void;
  Free(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number;
  Spray(seed: number, about: Float32Array): void;
  StepSpray(dt: number): void;
  ClearSpray(): void;
  Gobs(max: number): void;
  ClearGobs(): void;
  Gob(floor: Float32Array | null): void;
  StepGobs(dt: number, one: number): number;
  AnswerGob(i: number, sticks: boolean, x: number, z: number): void;
  /** Whether it draws the flame out of a gun too (not with --old-flash). */
  Muzzles: boolean;
  Shot(about: Float32Array): void;
  StepShots(dt: number): number;
};

/** As in Billows.cs. */
const [PUFF, DROP, HAZE, THROWN, TICKS] = [12, 9, 13, 7, 90];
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

/** The ground round a place, `side` heights a side and a metre apart; null where it is flat. */
export function heights(x: number, z: number, side: number): Float32Array | null {
  const [x0, z0] = [Math.round(x) - (side - 1) / 2, Math.round(z) - (side - 1) / 2];
  const to = new Float32Array(4 + side * side);
  to.set([x0, z0, 1, side]);
  let flat = true;
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) if ((to[4 + j * side + i] = groundY(x0 + i, z0 + j))) flat = false;
  return flat ? null : to;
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
  elsewhere.haze = () => {
    // Said once, shown as often as the picture is drawn (a split screen, the video's small one).
    const all = new Float32Array(HAZE * 160);
    let n = 0;
    return {
      mesh: stand('haze', () => {
        if (!n) return;
        place();
        const at = more(2 + n);
        if (at < 0) return;
        shown[at] = 5;
        shown[at + 1] = n / HAZE;
        shown.set(all.subarray(0, n), at + 2);
      }),
      start: () => void (n = 0),
      put(from, at, r, color, hot, turn, age) {
        if (r < 0.002 || n + HAZE > all.length) return;
        c.set(color);
        for (const v of [from.x, from.y, from.z, at.x, at.y, at.z, r, c.r, c.g, c.b, hot ? 1 : 0, turn, age])
          all[n++] = v;
      },
    };
  };
  elsewhere.mist = () => {
    let left = 0;
    return {
      burst(seed, nozzle, eye, dir, range, cone, color, thick, powder) {
        place();
        c.set(color);
        left = 4;
        h.Spray(seed >>> 0, new Float32Array([nozzle.x, nozzle.y, nozzle.z, eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, range, cone, c.r, c.g, c.b, thick, powder ? 1 : 0])); // prettier-ignore
      },
      update(dt) {
        if (left <= 0) return;
        left -= dt;
        h.StepSpray(dt);
      },
      clear: () => ((left = 0), h.ClearSpray()),
    };
  };
  elsewhere.rain = () =>
    stand('rain', () => {
      place();
      const at = more(2);
      if (at > 0) shown.set([6, (performance.now() / 1000) % 3600], at);
    });
  elsewhere.gobs = (max) => {
    h.Gobs(max);
    const [p, into] = [new THREE.Vector3(), new THREE.Vector3()];
    let [some, moving] = [false, false];
    return {
      mesh: stand('lumps', () => {
        const at = some ? more(1) : -1;
        if (at > 0) shown[at] = 7;
      }),
      throw(i, n, sticky) {
        place();
        given[0] = i;
        given.set(n, 1);
        given[19] = sticky ? 1 : 0;
        h.Gob(heights(n[0]!, n[2]!, 13));
        some = moving = true;
      },
      step(dt, wall, slid, one = -1) {
        if (!moving) return;
        // Whoever waits at a wall goes on as soon as it knows what the wall is like, still in this step.
        for (let again = 0, d = dt; again < 20; again++, d = 0) {
          moving = h.StepGobs(d, one) > 0 || one >= 0;
          let asked = false;
          for (let k = 1; k < 1 + back[0]! * 7; k += 7) {
            const [i, what, x, y, z, ix, iz] = back.subarray(k, k + 7) as unknown as [number, number, number, number, number, number, number]; // prettier-ignore
            if (what === 2) {
              slid(i, y);
              continue;
            }
            asked = true;
            const to = wall(i, p.set(x, y, z), into.set(ix, 0, iz));
            h.AnswerGob(i, !!to, to?.x ?? 0, to?.z ?? 0);
          }
          if (!asked) break;
        }
      },
      clear() {
        some = moving = false;
        h.ClearGobs();
      },
    };
  };
  elsewhere.free = (a, b) => (place(), h.Free(a.x, a.y, a.z, b.x, b.y, b.z));
  elsewhere.flights = (at, thrown) => {
    place();
    const wide = 1 + TICKS * 3;
    const all = new Float32Array((thrown.length / THROWN) * wide);
    h.Flights(thrown, heights(at.x, at.z, 41), all);
    return {
      down: (i) => all[i * wide]!,
      place(i, age, to) {
        const o = i * wide + 1;
        const k = Math.min(TICKS - 1, Math.max(0, age * 30));
        const [a, b] = [o + Math.floor(k) * 3, o + Math.min(TICKS - 1, Math.floor(k) + 1) * 3];
        const f = k % 1;
        to.set(
          all[a]! + (all[b]! - all[a]!) * f,
          all[a + 1]! + (all[b + 1]! - all[a + 1]!) * f,
          all[a + 2]! + (all[b + 2]! - all[a + 2]!) * f,
        );
        return Math.min(age, all[i * wide]!);
      },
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
  /** One list said anew for every picture: `kind`, the time, how many numbers, then they. */
  const said = (name: string, kind: number, most: number, wet: () => readonly Cut[] = () => []) => {
    const all = new Float32Array(most);
    let [n, t] = [0, 0];
    return {
      mesh: stand(name, () => {
        if (!n) return;
        const cuts = wet();
        const at = more(5 + cuts.length * 7 + n);
        if (at < 0) return;
        const w = water(cuts, shown, at + 2);
        shown[at] = 3;
        shown[at + 1] = w;
        through = cuts;
        shown.set([kind, t, n], at + 2 + w);
        shown.set(all.subarray(0, n), at + 5 + w);
      }),
      start: (now: number) => ((n = 0), void (t = now)),
      put(...v: number[]) {
        if (n + v.length <= most) for (const x of v) all[n++] = x;
      },
    };
  };
  elsewhere.running = () => {
    let cuts: readonly Cut[] = [];
    const s = said('fireTrail', 8, 220 * 4, () => cuts);
    return { mesh: s.mesh, start: (t, c) => (s.start(t), void (cuts = c)), bit: s.put };
  };
  elsewhere.licks = () => {
    const s = said('licks', 9, 32 * 6);
    return { mesh: s.mesh, start: s.start, lick: s.put };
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
