import { adoptShape, hasClothes, hasShapes, sculptQuality, setPainter, type ShapeAnswer } from './body';
import type { SculptColors } from './palette';
import type { ShapeJob } from './shapeWorker';

let worker: Worker | null = null;
/** One broke down: nobody waits for another. */
let broken = false;
/** Who may turn up later. */
let expected: readonly SculptColors[] = [];
/** Who stands there already, in clothes that are not painted yet. They go first. */
const waiting = new Set<SculptColors>();
/** Whether the worker is at the clothes of those now. */
let painting = false;
/** For how long (ms) of the game it has said nothing, and when that was last counted. */
let silent = 0;
let countedAt = 0;
const TOO_SILENT = 4000;

function over(): void {
  worker?.terminate();
  worker = null;
  painting = false;
}
function next(): void {
  if (worker || broken || typeof Worker === 'undefined') return;
  const clothes = [...waiting].filter((l) => !hasClothes(l));
  waiting.clear();
  const looks = clothes.length ? [] : expected.filter((l) => !hasShapes(l));
  if (!clothes.length) expected = [];
  if (!clothes.length && !looks.length) return;
  const mine = (worker = new Worker(new URL('./shapeWorker.ts', import.meta.url), { type: 'module' }));
  painting = clothes.length > 0;
  silent = 0;
  mine.onmessage = ({ data }: MessageEvent<ShapeAnswer | null>) => {
    silent = 0;
    if (data) return adoptShape(data);
    if (worker !== mine) return;
    if (!painting) expected = [];
    over();
    next();
  };
  mine.onerror = () => {
    broken = true;
    if (worker === mine) over();
  };
  if (!painting) expected = looks;
  mine.postMessage({ clothes, looks, quality: sculptQuality() } satisfies ShapeJob);
}

/**
 * Has these people's bodies sculpted on the side, for when they turn up. Where there is no worker (tests) or
 * it is not done in time nothing changes: a body that is needed is made on the spot.
 */
export function sculptAhead(looks: readonly SculptColors[]): void {
  if (expected.length) return;
  expected = looks;
  next();
}

/** Somebody walked in whom nobody expected: the parts of their clothes come one after another. */
setPainter((look) => {
  // Nothing more can come for one whose clothes are all here.
  if (broken || typeof Worker === 'undefined' || hasClothes(look)) return false;
  const now = performance.now();
  // A long stop of the game itself is not the worker's silence.
  silent += Math.min(100, now - countedAt);
  countedAt = now;
  if (worker && silent > TOO_SILENT) return false;
  waiting.add(look);
  // Those who may turn up later can wait; what is made of them stays.
  if (worker && !painting) over();
  next();
  return true;
});
