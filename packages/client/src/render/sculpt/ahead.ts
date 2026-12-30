import {
  adoptShape,
  hasClothes,
  hasShapes,
  sculptQuality,
  setPainter,
  type SculptQuality,
  type ShapeAnswer,
} from './body';
import type { SculptColors } from './palette';
import type { ShapeJob } from './shapeWorker';

let worker: Worker | null = null;
/** One broke down: nobody waits for another. */
let broken = false;
/** Who may turn up later. */
let expected: readonly SculptColors[] = [];
/** Who stands there already, in clothes that are not painted yet, and how fine they were made. They go first. */
const waiting = new Map<SculptColors, SculptQuality>();
/** Whether the worker is at the clothes of those now. */
let painting = false;
/** For how long (ms) of the game it has said nothing, and when that was last counted. */
let silent = 0;
let countedAt = 0;
const TOO_SILENT = 4000;

function over(): void {
  if (worker) {
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
  }
  worker = null;
  painting = false;
}
function stopPainting(): void {
  broken = true;
  expected = [];
  waiting.clear();
  over();
}
function next(): void {
  if (worker || broken || typeof Worker === 'undefined') return;
  for (const [l, q] of waiting) if (hasClothes(l, q)) waiting.delete(l);
  // Auto picks another quality while people stand there: theirs stays, so one job for each.
  const quality = waiting.values().next().value ?? sculptQuality();
  const clothes = [...waiting].filter(([, q]) => q === quality).map(([l]) => l);
  for (const l of clothes) waiting.delete(l);
  const looks = clothes.length ? [] : expected.filter((l) => !hasShapes(l));
  if (!clothes.length) expected = looks;
  if (!clothes.length && !looks.length) return;
  let mine: Worker;
  try {
    mine = worker = new Worker(new URL('./shapeWorker.ts', import.meta.url), { type: 'module' });
  } catch {
    stopPainting();
    return;
  }
  painting = clothes.length > 0;
  silent = 0;
  mine.onmessage = ({ data }: MessageEvent<ShapeAnswer | null>) => {
    silent = 0;
    if (data) return adoptShape(data);
    if (worker !== mine) return;
    // Made for a quality that is no longer in force: once more.
    if (!painting && quality === sculptQuality()) expected = expected.filter((l) => !looks.includes(l));
    over();
    next();
  };
  mine.onerror = () => {
    if (worker === mine) stopPainting();
  };
  try {
    mine.postMessage({ clothes, looks, quality } satisfies ShapeJob);
  } catch {
    stopPainting();
  }
}

/**
 * Has these people's bodies sculpted on the side, for when they turn up. Where there is no worker (tests) or
 * it is not done in time nothing changes: a body that is needed is made on the spot.
 */
export function sculptAhead(looks: readonly SculptColors[]): void {
  // Unity has no worker to consume this queue.
  if (broken || typeof Worker === 'undefined') return;
  // Preserve in-flight references for the completion check.
  const byLook = new Map(expected.map((l) => [JSON.stringify(l), l]));
  const unique = new Set<SculptColors>();
  for (const l of looks) {
    const key = JSON.stringify(l);
    if (!byLook.has(key)) byLook.set(key, l);
    unique.add(byLook.get(key)!);
  }
  for (const l of expected) unique.add(l);
  // Speculative only. Older looks can use normal on-demand construction.
  expected = [...unique].slice(0, 64);
  next();
}

/** Somebody walked in whom nobody expected: the parts of their clothes come one after another. */
setPainter((look, q) => {
  // Nothing more can come for one whose clothes are all here.
  if (broken || typeof Worker === 'undefined' || hasClothes(look, q)) return false;
  const now = performance.now();
  // A long stop of the game itself is not the worker's silence.
  silent += Math.min(100, now - countedAt);
  countedAt = now;
  if (worker && silent > TOO_SILENT) {
    stopPainting();
    return false;
  }
  waiting.set(look, q);
  // Those who may turn up later can wait; what is made of them stays.
  if (worker && !painting) over();
  next();
  return !broken;
});
