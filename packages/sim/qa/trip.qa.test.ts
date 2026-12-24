import { describe, expect, test } from 'vitest';
import { CATALOG } from '../test/content';
import {
  createWorld,
  emptyInput,
  hitVolumes,
  restore,
  snapshot,
  stateHash,
  step,
  tripping,
} from '../src/index';
import { POSES } from '../src/skeleton';
import { forwardKinematics } from '../src/skeleton';

/**
 * The powder at the grill (Eric, Dec 23): walk up to him and he throws it, every time, whatever mood
 * he is in; it always lands; it lasts until the call is over; and no other call has any.
 */
const town = CATALOG.levels['neighborhood']!;
const call = CATALOG.incidents.find((i) => i.id === 'grill-incident')!;
const walkUp = (mode: 'fight' | 'comply' | 'flee', seed: number, order?: 'hands') => {
  const w = createWorld(town, call, { seed, driverMode: mode, site: 'trailer-court' });
  return {
    w,
    go(seconds: number) {
      for (let i = 0; i < 30 * seconds; i++) {
        const input = emptyInput(w);
        const dx = w.driver.pos.x - w.officer.pos.x;
        const dz = w.driver.pos.z - w.officer.pos.z;
        input.yaw = Math.atan2(-dx, -dz);
        if (Math.hypot(dx, dz) > 2.2) input.move = { x: 0, z: 1 };
        if (order && i % 120 === 60) input.command = order;
        step(w, input);
      }
      return w;
    },
  };
};

describe('the powder at the grill', () => {
  for (const mode of ['fight', 'comply', 'flee'] as const)
    test(`he throws it at whoever walks up, once, and it lands (${mode})`, () => {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const w = walkUp(mode, seed, seed % 2 ? 'hands' : undefined).go(45);
        const e = w.events.filter((x) => x.type === 'trip');
        expect(
          e.map((x) => x.phase),
          `seed ${seed}, he was ${w.driver.state}`,
        ).toEqual(['throw', 'hit']);
        expect(e[1]!.t - e[0]!.t).toBeCloseTo(0.3, 1);
        expect(tripping(w)).toBe(!w.mission.ended);
        const said = w.events
          .filter((x) => x.type === 'speak' && x.t >= e[0]!.t - 1)
          .map((x) => 'text' in x && x.text);
        expect(
          call.trip!.throw.some((l) => said.includes(l.say.text)),
          `seed ${seed}: ${said}`,
        ).toBe(true);
      }
    });

  test('it stays in sync, survives a snapshot, and wears off when the call ends', () => {
    const a = walkUp('comply', 3);
    const b = walkUp('comply', 3);
    a.go(20);
    b.go(20);
    expect(tripping(a.w)).toBe(true);
    expect(stateHash(a.w)).toBe(stateHash(b.w));
    const back = restore(town, call, snapshot(a.w));
    expect(tripping(back)).toBe(true);
    a.w.mission.ended = true;
    expect(tripping(a.w)).toBe(false);
  });

  test('a big head is a bigger target, and nothing else about the body is', () => {
    const skel = forwardKinematics(POSES.idle, { x: 0, y: 0, z: 0 }, 0);
    const plain = hitVolumes(skel);
    const big = hitVolumes(skel, true);
    expect(big[0]!.r).toBeGreaterThan(plain[0]!.r * 1.3);
    // The edge of the head (`rim`) grows with it.
    const rest = (v: typeof plain) => v.slice(1).filter((h) => !h.rim);
    expect(rest(big)).toEqual(rest(plain));
    expect(rest(big)).toHaveLength(plain.length - 2);
  });

  test('no other call has any', () => {
    expect(CATALOG.incidents.filter((i) => i.trip).map((i) => i.id)).toEqual(['grill-incident']);
  });
});
