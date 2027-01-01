import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import type { Frame } from '@ci/sim';
import { BEST_N, bestFall, bestSeconds, bestSpeed, FALL_SPEED, planBest } from '../src/index';

type Who = 'driver' | 'civilian' | 'walker' | 'medic' | 'fire' | 'handler' | 'extra' | 'mate';
/** Somebody goes limp at `at`, flies `far` metres sideways and comes down, `z` metres in front of the officer. */
const falls = (o: { who?: Who; at?: number; far?: number; z?: number; dur?: number; step?: number } = {}) => {
  const { who = 'driver', at = 20, far = 1, z = -4, dur = 40, step = 1 / 30 } = o;
  const me = { pos: { x: 0, y: 0, z: 0 }, yaw: 0 };
  return Array.from({ length: Math.round(dur / step) }, (_, i) => {
    const t = i * step;
    const u = Math.min(1, (t - at) / 0.8);
    const body = Array.from({ length: 45 }, () => 0);
    if (t >= at) {
      body.splice(3, 3, u * far, 1.3 - 1.1 * u, z);
      body.splice(6, 3, u * far, 0.8 - 0.6 * u, z);
    }
    const limp = t >= at && t < at + 5 ? { body } : {};
    return {
      t,
      officer: me,
      driver: who === 'driver' && limp.body ? { ragdoll: limp.body } : {},
      ...(who === 'extra' ? { extras: [limp] } : {}),
      ...(who === 'civilian' ? { civilians: [limp] } : {}),
      ...(who === 'walker' ? { walkers: [limp] } : {}),
      ...(who === 'medic' ? { ems: { medics: [limp] } } : {}),
      ...(who === 'handler' ? { k9: { handler: limp } } : {}),
      ...(who === 'fire' ? { fireCrew: { men: [{ i: 0, ...limp }] } } : {}),
      ...(who === 'mate' ? { others: [{ ...me, ...limp }] } : {}),
    } as unknown as Frame;
  });
};
const rec = (events: Partial<SimEvent>[], duration = 180, frames: Frame[] = []) => ({
  events: events as SimEvent[],
  duration,
  frames,
});
const shot = (t: number): Partial<SimEvent> =>
  ({ t, type: 'shot', by: 'officer', hit: { kind: 'driver' } }) as never;

describe('your three best moments', () => {
  test('three of a busy shift, the best one last, each inside its call', () => {
    const recs = [
      rec([{ t: 30, type: 'flee' }]),
      rec([shot(90)]),
      rec([{ t: 12, type: 'taser', hit: true } as never], 40),
      rec([{ t: 2, type: 'carCrash' } as never]),
      rec([]),
    ];
    const parts = planBest(recs);
    expect(parts).toHaveLength(BEST_N);
    expect(parts.at(-1)).toMatchObject({ index: 1, label: 'Shots fired' });
    for (const p of parts) {
      expect(p.start).toBeGreaterThanOrEqual(0);
      expect(p.end).toBeLessThanOrEqual(recs[p.index]!.duration);
      expect(p.end).toBeGreaterThan(p.start);
    }
    expect(parts.reduce((s, p) => s + bestSeconds(p), 0)).toBeLessThan(30);
  });

  test('a moment at the very end of a call stops before the bodycam goes black', () => {
    const late = rec([shot(97), { t: 99.2, type: 'camOff' } as never], 101);
    const [p] = planBest([late]);
    expect(p!.end).toBeLessThan(99.2 + 0.19);
    expect(p!.end - p!.start).toBeCloseTo(8);
  });

  test('a shift of one call can fill the list with different moments; a quiet one shows nothing', () => {
    const one = planBest([rec([shot(20), { t: 90, type: 'taser', hit: true } as never])]);
    expect(one).toHaveLength(2);
    expect(planBest([rec([]), rec([{ t: 4, type: 'cmd' } as never])])).toEqual([]);
    expect(planBest([])).toEqual([]);
  });
});

describe('slow motion for the best fall', () => {
  test.each<Who>(['driver', 'extra', 'civilian', 'walker', 'medic', 'fire', 'handler', 'mate'])(
    'works on everyone: %s',
    (who) => {
      const [p] = planBest([rec([], 40, falls({ who }))]);
      expect(p).toMatchObject({ label: 'Best fall', cam: 0 });
      expect(bestSpeed(p!, 20.5)).toBe(FALL_SPEED);
      expect(bestSpeed(p!, 18)).toBe(1);
      expect(bestSpeed(p!, 23)).toBe(1);
    },
  );

  test('a man who stands stiff for two seconds first is slow when he drops, not before', () => {
    const frames = falls({ at: 22 }).map((f) => {
      const b = Array.from({ length: 45 }, () => 0);
      b.splice(3, 6, 0, 1.3, -4, 0, 0.8, -4);
      return f.t >= 20 && f.t < 22 ? ({ ...f, driver: { ragdoll: b } } as unknown as Frame) : f;
    });
    const [p] = planBest([rec([], 40, frames)]);
    expect(bestSpeed(p!, 20.5)).toBe(1);
    expect(bestSpeed(p!, 22.3)).toBe(FALL_SPEED);
  });

  test('the biggest fall of the shift wins, and is always one of the three', () => {
    const recs = [
      rec([shot(100)], 180, falls({ far: 0.5 })),
      rec([shot(100)]),
      rec([shot(100)], 180, falls({ far: 5 })),
      rec([shot(100)]),
    ];
    expect(bestFall(recs)?.index).toBe(2);
    const parts = planBest(recs);
    expect(parts).toHaveLength(3);
    expect(parts.filter((p) => p.slow)).toHaveLength(1);
  });

  test('nobody was looking, a wall was in the way, or the footage is too thin: no slow motion', () => {
    expect(bestFall([rec([], 40, falls({ z: 4 }))])).toBeNull();
    expect(bestFall([rec([], 40, falls())], () => false)).toBeNull();
    expect(bestFall([rec([], 40, falls({ step: 0.5 }))])).toBeNull();
  });
});
