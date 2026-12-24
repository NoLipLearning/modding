import { expect, it } from 'vitest';
import { CATALOG } from '../test/content';
import { dist2d } from '@ci/shared';
import { patientPos } from '../src/emsPatient';
import { chaosBot } from '../src/chaos';
import { solidsNearPoint } from '../src/colliderGrid';
import { createWorld, step, type World } from '../src/index';
import { geometryNow } from '../src/stopCar';

/**
 * The stretcher goes round walls, rails and furniture, not through them, and still gets there (Eric, Dec 24:
 * nothing merges through anything). Seconds of it in something, over a whole ambulance job. A squeeze in a
 * narrow hallway is let off; before the route planner these were about 25, 24 and 22 seconds.
 */
const [LONG, WIDE, HANDS] = [0.95, 0.33, 1.4];

/** Down the middle from the medic's hands to the far end, and along both sides. */
function inSomething(w: World): boolean {
  const g = w.ems!.gurney;
  const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)];
  const near = solidsNearPoint(geometryNow(w).solids, g.pos.x, g.pos.z, 2);
  const deep = (u: number, v: number, by: number) => {
    const [x, z] = [g.pos.x + u * c + v * s, g.pos.z - u * s + v * c];
    return near.some((b) => Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z) > by);
  };
  for (let v = -HANDS; v <= LONG; v += 0.05) if (deep(0, v, 0.02)) return true;
  for (let v = -LONG; v <= LONG; v += 0.19) if (deep(WIDE, v, 0.08) || deep(-WIDE, v, 0.08)) return true;
  return false;
}

for (const [id, seed, until] of [
  ['motel-noise', 23, 182],
  ['noise-complaint', 23, 85],
  ['end-of-the-pier', 2, 80],
] as const)
  it(`the stretcher keeps out of the walls and gets to them: ${id}`, () => {
    const inc = CATALOG.incidents.find((i) => i.id === id)!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'random', twists: 'random' });
    const bot = chaosBot(seed);
    let ticks = 0;
    let loaded = false;
    let near = Infinity;
    let out = false;
    for (let i = 0; i < until * 30 && !loaded; i++) {
      step(w, bot(w, 0));
      const e = w.ems;
      loaded = e?.phase === 'board';
      out ||= !!e?.out;
      // (Parked across the whole pier, they once looked him over from eleven metres off.)
      if (e?.phase === 'treat' && e.patient)
        near = Math.min(near, dist2d(e.medics[0]!.pos, patientPos(w, e.patient)));
      if (e?.gurney.visible && e.out && !e.gurney.up && !loaded && inSomething(w)) ticks++;
    }
    expect(loaded, 'never got them to the ambulance').toBe(true);
    expect(out, 'the stretcher came out').toBe(true);
    expect(near, 'metres from the medic to the patient').toBeLessThan(1.5);
    expect(ticks / 30, 'seconds in a wall').toBeLessThan(3);
  }, 60000);
