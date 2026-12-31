import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import type { SculptColors } from '../src/render/sculpt/palette';

// Dec 27: a horde walked in, and each of its people had their clothes painted while the game waited: 50 ms for one
// part, on a fast PC. Beside the game there is a worker that makes bodies already.
const A: SculptColors = { skin: 0x8a5a3c, top: 0x2d3138, bottom: 0x2b3552, hair: 0x14110f };
const B: SculptColors = { ...A, outfit: 'suit', hair: 0x553311 };

/** How many parts were painted while the game waited. */
const seen = vi.hoisted(() => ({ painted: 0 }));
vi.mock('../src/render/sculpt/paint', async (real) => {
  const paint = await real<typeof import('../src/render/sculpt/paint')>();
  return {
    ...paint,
    bakeTile: (...a: Parameters<typeof paint.bakeTile>) => {
      seen.painted++;
      return paint.bakeTile(...a);
    },
  };
});

type Job = { clothes: SculptColors[]; looks: SculptColors[]; quality: 'high' | 'low' };
class Hired {
  static all: Hired[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  job!: Job;
  constructor() {
    Hired.all.push(this);
  }
  postMessage(job: Job) {
    this.job = job;
  }
  gone = false;
  terminate() {
    this.gone = true;
  }
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function game() {
  vi.resetModules();
  Hired.all = [];
  seen.painted = 0;
  const body = await import('../src/render/sculpt/body');
  const { sculptAhead } = await import('../src/render/sculpt/ahead');
  const wear = (c: SculptColors) => {
    const pivots = Object.fromEntries(
      [
        'spine',
        'hips',
        'neck',
        'shoulderL',
        'shoulderR',
        'elbowL',
        'elbowR',
        'hipL',
        'hipR',
        'kneeL',
        'kneeR',
      ].map((n) => [n, new THREE.Group()]),
    );
    return body.createSculptBody(c, pivots);
  };
  return { ...body, sculptAhead, wear };
}
/** The worker does every job there is, and those that come of it. What it paints does not count. */
async function answer(from = 0) {
  if (from >= Hired.all.length) return;
  vi.resetModules();
  const { clothesOf, shapesOf } = await import('../src/render/sculpt/body');
  const mine = seen.painted;
  for (let k = from; k < Hired.all.length; k++) {
    const h = Hired.all[k]!;
    // Completion may have started another job that answer() already drained.
    if (h.gone) continue;
    const { clothes, looks, quality } = h.job;
    const parts = [...clothesOf(clothes, quality), ...looks.flatMap((l) => [...shapesOf(l, quality)])];
    for (const a of parts) h.onmessage!({ data: structuredClone(a) });
    h.onmessage!({ data: null });
  }
  seen.painted = mine;
}
let now = 1000;
const later = (ms: number) => vi.spyOn(performance, 'now').mockReturnValue((now += ms));

it('the clothes of whoever walks in are painted beside the game', async () => {
  vi.stubGlobal('Worker', Hired);
  const g = await game();
  const people = [g.wear(A), g.wear(B)];
  for (let i = 0; i < 20; i++) {
    later(40);
    for (const p of people) p.update(i);
  }
  expect(seen.painted, 'parts painted while the game waited').toBe(0);
  await answer();
  expect([g.hasClothes(A), g.hasClothes(B)]).toEqual([true, true]);
  for (const p of people) p.update(99);
  const jobs = Hired.all.length;
  for (const p of people) p.update(100);
  expect(Hired.all.length, 'nobody asks for what is there').toBe(jobs);
}, 20000);

it('somebody who stands there goes before people who may turn up', async () => {
  vi.stubGlobal('Worker', Hired);
  const g = await game();
  const maybe: SculptColors = { ...A, top: 0x992211, outfit: 'hoodie' };
  g.sculptAhead([maybe]);
  expect(Hired.all.at(-1)!.job.looks).toEqual([maybe]);
  const p = g.wear(B);
  later(40);
  p.update(0);
  expect(Hired.all[0]!.gone, 'the job for later is put aside').toBe(true);
  expect(Hired.all.at(-1)!.job.clothes).toEqual([B]);
  await answer(Hired.all.length - 1);
  expect([g.hasClothes(B), g.hasShapes(maybe)], 'and done afterwards').toEqual([true, true]);
  expect(seen.painted).toBe(0);
}, 20000);

// In the bar fight somebody asked for clothes in every picture, and each time the worker began again with the others.
it.each(['another look', 'another quality'])(
  'with %s since they were made nobody asks for ever',
  async (what) => {
    vi.stubGlobal('Worker', Hired);
    const g = await game();
    const p = g.wear(A);
    if (what === 'another look') p.setLook({ ...B });
    else g.setSculptQuality('low');
    const live = (n: number) => {
      for (let i = 0; i < n; i++) {
        later(40);
        p.update(i);
      }
    };
    live(1);
    await answer();
    live(20);
    g.sculptAhead([{ ...A, outfit: 'hoodie' }]);
    const job = Hired.all.at(-1)!;
    expect(job.job.looks.length).toBe(1);
    live(20);
    expect(job.gone, 'the work for later is left alone').toBe(false);
  },
  20000,
);

// Dec 28: at the start of a patrol Auto picked another quality while everybody in town was being dressed. From then on their
// clothes were painted while the game waited: 23 pictures a second instead of 50.
it('also when the quality changes while they wait', async () => {
  vi.stubGlobal('Worker', Hired);
  const g = await game();
  const people = [g.wear(A), g.wear(B)];
  g.setSculptQuality('low');
  people.push(g.wear({ ...B, outfit: 'hoodie' }));
  const live = () => {
    for (let i = 0; i < 20; i++) {
      later(40);
      for (const p of people) p.update(i);
    }
  };
  live();
  for (let k = 0, n = -1; n !== Hired.all.length; k = n) {
    n = Hired.all.length;
    await answer(k);
    live();
  }
  expect(seen.painted, 'parts painted while the game waited').toBe(0);
  expect(new Set(Hired.all.map((h) => h.job.quality))).toEqual(new Set(['high', 'low']));
  const jobs = Hired.all.length;
  live();
  expect(Hired.all.length, 'nobody asks for ever').toBe(jobs);
}, 20000);

it('who may turn up is made once more when the quality has changed meanwhile, and two lists are both made', async () => {
  vi.stubGlobal('Worker', Hired);
  const g = await game();
  g.sculptAhead([A]);
  g.setSculptQuality('low');
  g.sculptAhead([B]);
  await answer();
  expect([g.hasShapes(A), g.hasShapes(B)]).toEqual([true, true]);
  expect(Hired.all.length).toBeLessThan(5);
}, 20000);

it.each(['no worker', 'one that breaks', 'one that never answers'])(
  'with %s they still get dressed',
  async (how) => {
    if (how !== 'no worker') vi.stubGlobal('Worker', Hired);
    const g = await game();
    const p = g.wear(A);
    for (let i = 0; i < 150; i++) {
      later(40);
      p.update(i);
      if (how === 'one that breaks') Hired.all.at(-1)?.onerror?.();
    }
    // Trunk, hips, and an arm and a leg in two parts each: a right limb wears the left one's.
    expect(seen.painted).toBe(6);
  },
  20000,
);
