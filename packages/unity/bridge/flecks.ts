/**
 * What flies off when a round lands on something, in C# (Assets/Scripts/Flecks, `globalThis.hosts.flecks`): chips that bounce
 * off the furniture, windows that come down piece by piece, sparks, dust, and blood in the air. The game's own code (render/impacts.ts) goes on
 * deciding what was hit, in which colours and with which dice; its own chips and dust are not made at all then.
 * Without `hosts.flecks` (or with --old-flecks) everything is as in the browser.
 */
import * as THREE from 'three';
import { elsewhere } from '../../client/src/render/elsewhere';
import { LIQUID } from '../../client/src/render/liquid';
import { billows, type BillowHost } from './billows';
import { groundY } from '../../client/src/render/terrain';

type Host = {
  /** What stands fast: six numbers a box, its middle and half sizes. */
  Place(boxes: Float32Array): void;
  Hit(
    seed: number,
    about: Float32Array,
    what: number,
    colours: Float32Array,
    pane: Float32Array | null,
    floor: Float32Array | null,
  ): void;
  Dust(seed: number, about: Float32Array): void;
  Blood(seed: number, about: Float32Array, floor: Float32Array | null): void;
  Landed(into: Float32Array): number;
  Step(dt: number): void;
  Reset(): void;
  Count(): number;
  /** Smoke, fire and water, unless --old-billows. */
  Billows?: BillowHost | null;
};
/** In the order of the numbers at the top of Flecks.cs. */
export const WHAT = ['wall', 'wood', 'prop', 'plant', 'ground', 'paint', 'metal', 'tyre', 'glass'];

const SIDE = 9;
/** The heights round a hit on a hill, a metre apart; null where it is flat. */
export function hill(x: number, z: number): Float32Array | null {
  const [x0, z0] = [Math.round(x) - (SIDE - 1) / 2, Math.round(z) - (SIDE - 1) / 2];
  const to = new Float32Array(4 + SIDE * SIDE);
  to.set([x0, z0, 1, SIDE]);
  let flat = true;
  for (let j = 0; j < SIDE; j++)
    for (let i = 0; i < SIDE; i++) if ((to[4 + j * SIDE + i] = groundY(x0 + i, z0 + j))) flat = false;
  return flat ? null : to;
}

const c = new THREE.Color();
const light = (hex: number) => c.setHex(hex).toArray();

export function flecks(): void {
  const h = (globalThis as unknown as { hosts?: { flecks?: Host } }).hosts?.flecks;
  if (!h) return;
  // What stands fast in the place we are in: the chips are told, and smoke and water ask too.
  let here = () => {};
  if (h.Billows) billows(h.Billows, () => here());
  elsewhere.chips = (boxes) => {
    let placed: unknown = null;
    h.Reset();
    const place = () => {
      const now = boxes();
      if (now === placed) return;
      placed = now;
      h.Place(new Float32Array(now.flatMap((b) => [b.center.x, b.center.y, b.center.z, b.half.x, b.half.y, b.half.z]))); // prettier-ignore
    };
    here = place;
    const red = light(LIQUID.blood.air);
    const down = new Float32Array(8 * 400);
    return {
      throw(p, n, many, seed, colours, fly, o) {
        place();
        h.Hit(
          seed >>> 0,
          new Float32Array([p.x, p.y, p.z, n.x, n.y, n.z, many, o.speed, o.size, fly ? 1 : 0]),
          Math.max(0, WHAT.indexOf(o.what ?? (o.flat ? 'glass' : 'wall'))),
          new Float32Array(colours.flatMap(light)),
          o.pane ? new Float32Array(o.pane) : null,
          hill(p.x, p.z),
        );
      },
      puff(p, n, many, seed, colour) {
        h.Dust(seed >>> 0, new Float32Array([p.x, p.y, p.z, n.x, n.y, n.z, many, ...light(colour)]));
      },
      blood(p, way, many, speed, seed) {
        place();
        h.Blood(seed >>> 0, new Float32Array([p.x, p.y, p.z, way.x, way.y, way.z, many, speed, ...red]), hill(p.x, p.z)); // prettier-ignore
      },
      landed() {
        const to = [];
        for (let i = 0, n = h.Landed(down); i < n; i += 8) {
          const [x, y, z, nx, ny, nz, size, flew] = down.subarray(i, i + 8) as unknown as [number, number, number, number, number, number, number, number]; // prettier-ignore
          to.push({ x, y, z, n: { x: nx, y: ny, z: nz }, size, way: flew % 10, fast: Math.floor(flew / 10) });
        }
        return to;
      },
      update: (dt) => void (dt > 0 && h.Step(dt)),
      reset: () => h.Reset(),
      count: () => h.Count(),
    };
  };
}
