import { adoptShape, hasShapes, sculptQuality, type ShapeAnswer } from './body';
import type { SculptColors } from './palette';
import type { ShapeJob } from './shapeWorker';

let worker: Worker | null = null;

/**
 * Has these people's bodies sculpted on the side, for when they turn up. Where there is no worker (tests) or
 * it is not done in time nothing changes: a body that is needed is made on the spot.
 */
export function sculptAhead(looks: readonly SculptColors[]): void {
  const missing = looks.filter((l) => !hasShapes(l));
  if (worker || !missing.length || typeof Worker === 'undefined') return;
  const mine = (worker = new Worker(new URL('./shapeWorker.ts', import.meta.url), { type: 'module' }));
  const over = () => {
    mine.terminate();
    if (worker === mine) worker = null;
  };
  mine.onmessage = ({ data }: MessageEvent<ShapeAnswer | null>) => (data ? adoptShape(data) : over());
  mine.onerror = over;
  mine.postMessage({ looks: missing, quality: sculptQuality() } satisfies ShapeJob);
}
