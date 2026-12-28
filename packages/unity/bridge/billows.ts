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
  Seen(pool: number): void;
  StepSmoke(pool: number, dt: number, fresh: Float32Array | null, water: Float32Array | null): number;
  StepWater(pool: number, dt: number, fresh: Float32Array | null, into: Float32Array): number;
  /** Whether it draws the flame out of a gun too (not with --old-flash). */
  Muzzles: boolean;
  Shot(about: Float32Array): void;
  StepShots(dt: number): number;
  SeenMuzzles(): void;
  Burn(seats: number, t: number, size: number, to: Float32Array, water: Float32Array | null): void;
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

const water = (cuts: readonly Cut[]) =>
  cuts.length ? new Float32Array(cuts.flatMap((c) => [c.ax, c.ay, c.az, c.bx, c.by, c.bz, c.r])) : null;

/** What came in since the last step, in one list, so there is one call a picture and not one for each. */
function inbox(max: number, wide: number) {
  const all = new Float32Array(max * wide);
  let n = 0;
  return {
    many: () => n,
    put: (...v: number[]) => all.set(v, n++ * wide),
    take: () => (n ? all.slice(0, n * wide) : null),
    clear: () => void (n = 0),
  };
}

/** `place`: tells C# what stands fast here, if it does not know yet. */
export function billows(h: BillowHost, place: () => void): void {
  const c = new THREE.Color();
  elsewhere.puffs = (max) => {
    const pool = h.Smoke(max);
    const box = inbox(max, PUFF);
    let n = 0;
    return {
      mesh: stand('smokePuffs', () => n && h.Seen(pool)),
      add(x, y, z, { up = 0.6, vx = 0, vz = 0, r = 0.25, grow = 1.4, life = 6, color = 0xd8dadc }) {
        if (n + box.many() >= max) return;
        c.set(color);
        box.put(x, y, z, vx, up, vz, r, grow, life, c.r, c.g, c.b);
      },
      update(dt, _eye, cuts = []) {
        if (!n && !box.many()) return;
        place();
        n = h.StepSmoke(pool, dt, box.take(), water(cuts));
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
    const down = new Float32Array(1 + max * 4);
    let n = 0;
    const put = (...v: number[]) => void (n + box.many() < max && box.put(...v));
    return {
      mesh: stand('waterDrops', () => n && h.Seen(pool)),
      put,
      update(dt) {
        if (!n && !box.many()) return;
        place();
        n = h.StepWater(pool, dt, box.take(), down);
        box.clear();
        // Each may throw up new ones: those go with the next picture.
        for (let i = 0; i < down[0]!; i++)
          landed(down[1 + i * 4]!, down[2 + i * 4]!, down[3 + i * 4]!, down[4 + i * 4]!);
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
        mesh: stand('muzzle', () => n && h.SeenMuzzles()),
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
    return {
      mesh: stand(`${name}:lumps`, (o) => {
        if (now[1] > 0.01)
          h.Burn(id, now[0], now[1], new Float32Array(o.matrixWorld.elements), water(now[2]));
      }),
      draw: (t, size, cuts) => void (now = [t, size, cuts]),
    };
  };
}
