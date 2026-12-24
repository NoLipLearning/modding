import { jetAt, type Frame } from '@ci/sim';
import { HOSE_MEN } from './fireCrewKit';

/**
 * Where a hose's water goes through things: every stream as a few straight lengths, and the wide place
 * where it lands. Flames are beaten flat along these, smoke is blown out of the way of them, and the haze
 * over the picture is slit open where they run, so water always does something to what it goes through.
 */
export type Cut = { ax: number; ay: number; az: number; bx: number; by: number; bz: number; r: number };

const PIECES = 3;
/** How many there can be: two hoses, three lengths each and the splash. */
export const MAX_CUTS = HOSE_MEN.length * (PIECES + 1);
const STREAM_R = 0.55;
const SPLASH_R = 1;

export function cutsOf(f: Frame | null | undefined): Cut[] {
  return (f?.fireCrew?.jets ?? [])
    .filter((j) => HOSE_MEN.includes(j.man) || j.man >= 20)
    .flatMap((j) => {
      const p = Array.from({ length: PIECES + 1 }, (_, k) => jetAt(j, (j.t * k) / PIECES));
      const end = p[PIECES]!;
      return [
        ...p.slice(1).map((b, k) => {
          const a = p[k]!;
          return { ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, r: STREAM_R };
        }),
        { ax: end.x, ay: 0, az: end.z, bx: end.x, by: end.y + 0.7, bz: end.z, r: SPLASH_R },
      ];
    })
    .slice(0, MAX_CUTS);
}

const hit = { k: 0, x: 0, z: 0 };
/** How much of the water a place gets (1 in the middle of it, 0 out of its reach), and which way is out of it. */
export function wetAt(cuts: readonly Cut[], x: number, y: number, z: number, wide = 1): typeof hit {
  hit.k = 0;
  for (const c of cuts) {
    const [dx, dy, dz] = [c.bx - c.ax, c.by - c.ay, c.bz - c.az];
    const l2 = dx * dx + dy * dy + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - c.ax) * dx + (y - c.ay) * dy + (z - c.az) * dz) / l2));
    const [ox, oy, oz] = [x - c.ax - dx * t, y - c.ay - dy * t, z - c.az - dz * t];
    const k = 1 - Math.hypot(ox, oy, oz) / (c.r * wide);
    if (k <= hit.k) continue;
    const flat = Math.hypot(ox, oz) || 1;
    hit.k = k;
    hit.x = ox / flat;
    hit.z = oz / flat;
  }
  return hit;
}
