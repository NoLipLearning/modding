/** See coop.mjs: one player's copy of a call with two cars that crash, on the bridge and the C# of the Unity version. */
import '../../../packages/unity/bridge/page';
import type { World } from '@ci/sim';
import { springs } from '../../../packages/unity/bridge/cars';
import { elsewhere } from '../../../packages/client/src/render/elsewhere';

type Host = { Keep(id: number, to: Float32Array): void; Sits(id: number, k: number, to: Float32Array): void };
declare const hosts: { cars: Host };
declare const post: (from: string, to: string, json: string) => void;

const TICK = 1 / 30;
const car = (x: number, z: number, dents: object[], more: object) =>
  ({ pos: { x, y: 0, z }, yaw: 0, speed: 0, lights: false, siren: false, police: false, ...(dents.length ? { dents } : {}), ...more }); // prettier-ignore
const till = (t: number, all: [number, object][]) => all.filter(([at]) => t >= at - 1e-6).map(([, d]) => d);
/** What the rules say at `t`. The first runs into something at 1 s, is hit in the side twice, and backs off. */
const at = (t: number) => [
  car(0, Math.min(t, 1) * 12 - Math.min(Math.max(t - 3, 0), 2) * 3, till(t, [
    [1, { x: 0.5, z: 2.4, deep: 0.5 }],
    [2, { x: 0.95, z: 0.4, deep: 0.45 }],
    [6, { x: 0.95, z: 0.4, deep: 0.45 }],
  ]), { color: 1 }),
  // On two flat tyres from 0.9 s on (while one player stands still) for the rest of the call.
  car(20, t * 2, [], { color: 3, ...(t >= 0.9 ? { flats: 5 } : {}) }),
  // An ambulance: its door stays hanging, and it drives off at 9 s.
  car(9, Math.min(Math.max(t - 9, 0), 2) * 5, till(t, [[6.4, { x: -1.06, z: 1.1, deep: 0.5 }]]), { ambulance: true, color: 2 }), // prettier-ignore
]; // prettier-ignore

let world: { t: number; frames: { t: number; cars: object[] }[] } & Record<string, unknown>;
let mine = { id: '', all: false };
Object.assign(globalThis, {
  /** `all`: a call, which keeps every tick; else patrol, which keeps eight. It comes in at tick `n`. */
  enter(id: string, all: boolean, n: number) {
    mine = { id, all };
    world = {
      t: n * TICK,
      level: { id: 'none', colliders: [], solids: [], pieces: [] },
      frames: [],
      incident: { id: 'x' },
      seed: 1,
    };
    springs(() => world as unknown as World);
  },
  room(json: string) {
    const all = JSON.parse(json) as { id: string; seat: number }[];
    const me = all.find((p) => p.id === mine.id)!.seat;
    elsewhere.room = () => ({ me, all, tell: (to, data) => post(mine.id, to, JSON.stringify(data)) });
  },
  hear: (json: string) => elsewhere.heard!(JSON.parse(json)),
  tick(n: number) {
    world.t = n * TICK;
    world.frames.push({ t: world.t, cars: at(world.t) });
    if (!mine.all && world.frames.length > 8) world.frames.shift();
  },
  draw: () => elsewhere.cars!.picture(world.frames.at(-1)!.cars as never, world.t),
  /** Every part of both cars: how it is, and where it lies. */
  parts() {
    const out: number[] = [];
    for (const id of [ids()[0]!, ids()[2]!]) {
      const o = new Float32Array(100);
      hosts.cars.Keep(id, o);
      for (let e = 0; e < 8; e++) out.push(o[e * 12]!, ...(o[e * 12] === 2 ? o.slice(e * 12 + 5, e * 12 + 8) : [0, 0, 0])); // prettier-ignore
    }
    return JSON.stringify(out);
  },
});
/** The broken lamps and the cracked windscreen of all three. */
Object.assign(globalThis, {
  lamps() {
    const o = new Float32Array(103);
    return ids()
      .map((id) => (hosts.cars.Sits(id, 1, o), o.slice(83, 87).join(' ')))
      .join();
  },
});
/** How far the flat tyres went. */
Object.assign(globalThis, {
  ran() {
    const o = new Float32Array(100);
    hosts.cars.Keep(ids()[1]!, o);
    return o.slice(96).join();
  },
});
import { cars } from '../../../packages/unity/bridge/cars';
const ids = () => cars().map((c) => c.id);
