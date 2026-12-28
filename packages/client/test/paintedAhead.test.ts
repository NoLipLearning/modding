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

type Job = { looks: SculptColors[]; quality: 'high' | 'low' };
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
  terminate() {}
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
  await import('../src/render/sculpt/ahead');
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
  return { ...body, wear };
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
  // Everybody who waits gets a turn.
  const { shapesOf } = await (vi.resetModules(), import('../src/render/sculpt/body'));
  for (let k = 0; k < Hired.all.length; k++) {
    const h = Hired.all[k]!;
    for (const look of h.job.looks)
      for (const a of shapesOf(look, h.job.quality)) h.onmessage!({ data: structuredClone(a) });
    h.onmessage!({ data: null });
  }
  expect([g.hasShapes(A), g.hasShapes(B)]).toEqual([true, true]);
}, 20000);

it.each(['no worker', 'one that breaks', 'one that never answers'])(
  'with %s they still get dressed',
  async (how) => {
    if (how !== 'no worker') vi.stubGlobal('Worker', Hired);
    const g = await game();
    const p = g.wear(A);
    for (let i = 0; i < 20; i++) {
      later(how === 'one that never answers' ? 500 : 40);
      p.update(i);
      if (how === 'one that breaks') Hired.all.at(-1)?.onerror?.();
    }
    // Trunk, hips, and an arm and a leg in two parts each: a right limb wears the left one's.
    expect(seen.painted).toBe(6);
  },
  20000,
);
