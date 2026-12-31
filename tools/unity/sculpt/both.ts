/** Runs in both engines: with `hosts.sculpt` the C# makes the bodies, without it the TypeScript. See compare.mjs. */
import * as THREE from 'three';
import { BUILDS, HAIRDOS, HATS, OUTFITS } from '@ci/shared';
import {
  clothesOf,
  createSculptBody,
  getBuilt,
  setSculptQuality,
  shapesOf,
  variantFor,
  type SculptBody,
  type SculptQuality,
  type ShapeAnswer,
} from '../../../packages/client/src/render/sculpt/body';
import { SEGMENTS } from '../../../packages/client/src/render/sculpt/anatomy';
import { buildPalette, type SculptColors } from '../../../packages/client/src/render/sculpt/palette';
import { deliver, Worker } from '../../../packages/unity/bridge/side';

type Numbers = Float32Array | Uint8Array | Uint32Array | Float64Array;
const g = globalThis as unknown as Record<string, unknown> & { now(): number };
const SKINS = [0x8a5a3c, 0xf0c8a8, 0x4a2c1c, 0xc98f6b];
const TOPS = [0x2d3138, 0xb02a2a, 0xe8e4da, 0x3a6a4a, 0x6a2a6a];
const BOTTOMS = [0x2b3552, 0x3a3a3a, 0x7a6a4a];
const HAIRS = [0x14110f, 0x553311, 0xc8a050, 0x9a9a9a];
const A: SculptColors = { skin: SKINS[0]!, top: TOPS[0]!, bottom: BOTTOMS[0]!, hair: HAIRS[0]! };
/** The nth mix of colours: that also picks hair, beards, necklines and sizes. */
const mix = (n: number): SculptColors => ({
  skin: SKINS[n % 4]!,
  top: TOPS[(n * 7) % 5]!,
  bottom: BOTTOMS[(n * 5) % 3]!,
  hair: HAIRS[(n * 3) % 4]!,
});
const looks: [string, SculptColors][] = [
  ['man', A],
  ['woman', { ...A, sex: 'f' }],
  ['vest', { ...A, vest: true, gloves: true }],
  ['barefoot', { ...A, barefoot: true }],
  ['bare', { ...A, bare: true }],
  ['no trousers', { ...A, bottom: A.skin }],
  ['woman without trousers', { ...A, sex: 'f', bottom: A.skin }],
  ['sock and sandal', { ...A, feet: { L: 'sock', R: 'sandal' } }],
  ['flipflop', { ...A, feet: { R: 'flipflop' } }],
  ['big grill man', { ...A, big: true, outfit: 'apron' }],
  ['big officer', { ...A, big: true, vest: true }],
];
let n = 0;
for (const outfit of OUTFITS)
  for (const sex of ['m', 'f'] as const)
    for (const old of [false, true])
      looks.push([
        `${outfit} ${sex}${old ? ' old' : ''}`,
        { ...mix(n), outfit, sex, old, build: BUILDS[n++ % 4]! },
      ]);
for (const hairdo of HAIRDOS)
  for (const sex of ['m', 'f'] as const) {
    looks.push([`${hairdo} ${sex}`, { ...mix(n++), hairdo, sex }]);
    looks.push([`${hairdo} ${sex} hat`, { ...mix(n), hairdo, sex, hat: HATS[n++ % HATS.length]! }]);
    looks.push([`${hairdo} ${sex} strapped`, { ...mix(n++), hairdo, sex, strapped: true }]);
  }
for (let i = 0; i < 24; i++) looks.push([`any ${i}`, { ...mix(i * 11 + 1), sex: i % 2 ? 'f' : 'm' }]);
for (let i = 0; i < 12; i++)
  looks.push([`big ${i}`, { ...mix(i * 5 + 2), sex: i % 3 ? 'm' : 'f', big: true, build: BUILDS[i % 4]! }]);

let found: [string, Numbers][] = [];
let took = 0;
/** How long each picture's work took while holes were dug. */
let digs: number[] | null = null;
const dug: number[] = [];
/** Counts only the work, not the reading of what came out. */
function timed<T>(f: () => T): T {
  const t = g.now();
  const r = f();
  const ms = g.now() - t;
  took += ms;
  if (digs) digs.push(ms);
  return r;
}
const keep = (name: string, a: ArrayLike<number> | null | undefined) => {
  // A copy: a body goes on changing its own lists after this.
  if (a) found.push([name, ArrayBuffer.isView(a) ? (a as Numbers).slice() : Float64Array.from(a)]);
};
function part(name: string, a: Pick<ShapeAnswer, 'grid' | 'mesh'>): void {
  const { d, slot, nx, ny, nz, ox, oy, oz, cell } = a.grid;
  keep(name + ' grid', [nx, ny, nz, ox, oy, oz, cell]);
  keep(name + ' distance', d);
  keep(name + ' material', slot);
  keep(name + ' index', a.mesh.index);
  keep(name + ' position', a.mesh.position);
  keep(name + ' normal', a.mesh.normal);
  keep(name + ' slots', a.mesh.slots);
}
function body(name: string, b: SculptBody): void {
  b.meshes.forEach((m, i) => {
    const at = `${name} ${i}`;
    keep(at + ' index', m.geometry.index!.array);
    for (const k of Object.keys(m.geometry.attributes).sort())
      keep(`${at} ${k}`, m.geometry.attributes[k]!.array);
    const s = m.geometry.boundingSphere!;
    keep(at + ' ball', [s.center.x, s.center.y, s.center.z, s.radius]);
  });
}
const picture = (b: SculptBody) => {
  // The clothes' picture is only ever handed to the shader.
  const s = {
    uniforms: {} as Record<string, { value: THREE.DataTexture }>,
    vertexShader: '',
    fragmentShader: '',
  };
  (
    b.meshes.find((m) => (m.material as THREE.Material).onBeforeCompile && m !== b.head)!
      .material as THREE.Material
  ).onBeforeCompile(s as never, null as never);
  return s.uniforms.uPaint!.value!.image.data as Uint8Array;
};
const pivotsFor = () => Object.fromEntries(SEGMENTS.map((s) => [s.name, new THREE.Group()]));
/** Rounds from every side at every part, some twice in one spot, small and large. */
const HITS: [string, number, number, number, number][] = [
  ['spine', 0.1, 0.3, 0.17, 0.03],
  ['spine', 0.12, 0.28, 0.17, 0.045],
  ['spine', -0.1, 0.42, -0.17, 0.05],
  ['neck', 0.05, 0.4, 0.2, 0.05],
  ['neck', -0.18, 0.3, 0.02, 0.03],
  ['hips', 0.1, 0.0, 0.16, 0.06],
  ['shoulderL', 0.1, -0.1, 0.02, 0.05],
  ['shoulderR', -0.1, -0.12, 0.02, 0.028],
  ['elbowL', 0.02, -0.12, 0.09, 0.05],
  ['elbowR', 0.02, -0.08, 0.09, 0.06],
  ['handL', 0.02, -0.12, 0.1, 0.04],
  ['hipL', 0.02, -0.1, 0.13, 0.055],
  ['hipR', 0.12, -0.12, 0.02, 0.07],
  ['kneeL', 0.02, -0.12, 0.1, 0.05],
  ['footL', 0.02, -0.26, 0.2, 0.06],
  ['kneeR', -0.02, -0.02, 0.1, 0.05],
];
function shot(name: string, c: SculptColors): void {
  const pivots = pivotsFor();
  // Somebody who lies askew: the blood runs another way in each part.
  Object.values(pivots).forEach((p, i) => p.rotation.set(0.3 * i, 0.2, 0.1 * i));
  const b = timed(() => createSculptBody(c, pivots));
  for (let i = 0; i < 12; i++) timed(() => b.update(0));
  body(name + ' whole', b);
  keep(name + ' picture', picture(b));
  b.setAnkle('L', new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.4));
  digs = dug;
  HITS.forEach(([p, x, y, z, r], i) =>
    timed(() =>
      b.carve(p as 'spine', { x: x * 1.2, y: y * 0.85, z: z * 1.2 }, r, 1000 * i + 17, i % 3 === 0),
    ),
  );
  digs = null;
  const looked = HITS.flatMap(([p, x, y, z]) => {
    const { enter, exit } = b.probe(
      p as 'spine',
      { x: x * 3, y, z: z * 3 },
      { x: -x * 3, y: 0, z: -z * 3 },
      2,
    );
    return [
      b.depth(p as 'spine', { x, y, z }),
      ...[enter, exit].flatMap((v) => (v ? [v.x, v.y, v.z] : [9, 9, 9])),
    ];
  });
  keep(name + ' ray', looked);
  for (let i = 1; i < 18; i++) timed(() => b.update(i / 60));
  body(name + ' shot', b);
  for (const t of [1, 3, 10.7]) timed(() => b.update(t));
  body(name + ' soaked', b);
  // A trunk with more holes than its shader draws: the corners carry the blood again.
  for (let i = 0; i < 9; i++)
    timed(() => b.carve('spine', { x: -0.2 + i * 0.05, y: 0.1 + (i % 3) * 0.12, z: 0.2 }, 0.035, i, false));
  for (const t of [11, 12, 15]) timed(() => b.update(t));
  body(name + ' riddled', b);
  timed(() => b.setPants(true));
  body(name + ' pants down', b);
  keep(name + ' picture pants down', picture(b));
  timed(() => b.setLook({ ...c, top: 0x3377aa, bottom: 0x884422 }));
  body(name + ' recoloured', b);
  keep(name + ' picture recoloured', picture(b));
  timed(() => b.heal());
  timed(() => b.carve('neck', { x: 0.1, y: 0.3, z: 0.25 }, 0.05, 5));
  body(name + ' healed', b);
}
const wait: ShapeAnswer[] = [];
let done = false;
const job = {
  clothes: [looks[0]![1], looks[1]![1], looks[14]![1]],
  looks: [looks[2]![1], looks[1]![1]],
  quality: 'low' as SculptQuality,
};
function* worker(): Generator<ShapeAnswer> {
  yield* clothesOf(job.clothes, job.quality);
  const sent = new Set<string>();
  for (const l of job.looks)
    for (const a of shapesOf(l, job.quality)) {
      if (sent.has(a.key + a.tileKey)) continue;
      sent.add(a.key + a.tileKey);
      yield a;
    }
}
const text = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

const cases: [string, string, () => void][] = [];
cases.push([
  'colours',
  'palettes',
  () =>
    looks.forEach(([name, c]) =>
      keep(
        name + ' colours',
        timed(() => buildPalette(c)),
      ),
    ),
]);
for (const q of ['high', 'low'] as const)
  for (const [name, c] of looks)
    cases.push([
      'parts ' + q,
      `${name} ${q}`,
      () => {
        const v = variantFor(c);
        keep(name + ' keys', text(SEGMENTS.map((s) => s.variantKey(v)).join()));
        for (const s of SEGMENTS)
          part(
            s.name,
            timed(() => getBuilt(s, v, q)),
          );
      },
    ]);
for (const q of ['high', 'low'] as const)
  for (const [name, c] of looks)
    cases.push([
      'pictures ' + q,
      `${name} ${q}`,
      () => {
        for (const a of timed(() => [...shapesOf(c, q)])) keep(a.name + ' tile', a.tile);
      },
    ]);
for (const q of ['high', 'low'] as const)
  for (const [name, c] of looks.filter((_, i) => i < 11 || i % 7 === 0))
    cases.push([
      'shot ' + q,
      `${name} ${q} shot`,
      () => {
        setSculptQuality(q);
        shot(name, c);
      },
    ]);
const api = {
  count: cases.length,
  group: (i: number) => cases[i]![0],
  title: (i: number) => cases[i]![1],
  run(i: number): number {
    found = [];
    took = 0;
    cases[i]![2]();
    return found.length;
  },
  took: () => took,
  /** How long each hole took, the quickest first. */
  dug: () => Float64Array.from(dug).sort(),
  name: (i: number) => found[i]![0],
  list: (i: number) => found[i]![1],
  /** People made ahead: by the generator the worker runs, or by the C# thread through bridge/side.ts. */
  hire(): void {
    if (!Worker) {
      wait.push(...timed(() => [...worker()]));
      done = true;
      return;
    }
    const w = new Worker('shapes');
    w.onmessage = ({ data }) => {
      if (data) wait.push(data as ShapeAnswer);
      else done = true;
    };
    w.onerror = (e) => {
      throw e;
    };
    w.postMessage(job);
  },
  deliver(): boolean {
    deliver();
    return done;
  },
  delivered(): number {
    found = [];
    for (const a of wait) {
      keep(
        a.key + ' keys',
        text(`${a.key} ${a.name} ${a.tileKey} ${a.mesh.vertexCount} ${a.mesh.triangleCount}`),
      );
      part(a.key, a);
      keep(a.key + ' tile', a.tile);
    }
    return found.length;
  },
};
g.both = api;
