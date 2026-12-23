import { keepPursuits, speedAt } from '../src';
import { expect, it } from 'vitest';
import { adaptReplay, type VideoPlan } from '../src';
const freeze = (t: number, label: string) => ({
  t,
  label,
  hold: 6,
  color: 'white',
  text: 'example',
  target: null,
});
const base = {
  duration: 90,
  dashCuts: [[0, 3.2]],
  skips: [[7, 35]],
  slow: [],
  windows: [
    [0, 7],
    [35, 90],
  ],
  freezes: [
    freeze(3, 'HANDGUN'),
    freeze(4, 'FIRST ROUND FIRED'),
    { ...freeze(4, 'RECONSTRUCTION'), orbit: { dist: 4 } },
    freeze(5, 'DRIVER STRUCK'),
  ],
} as unknown as VideoPlan;
it('shows the reveal and a single reconstruction without stacking holds', () => {
  const p = adaptReplay(base);
  expect(p.freezes.map((f) => f.hold)).toEqual([1.65, 5.5]);
  expect(p.slow[0]![0]).toBeLessThan(3);
  expect(p.dashCuts[0]![1]).toBeLessThan(3);
  expect(base.freezes.length).toBe(4);
});
it('preserves skips, never extends a slow interval across a skip, and retains a lone shot', () => {
  const p = adaptReplay({
    ...base,
    freezes: [freeze(35.2, 'FIRST ROUND FIRED')],
  });
  expect(p.skips).toEqual(base.skips);
  expect(p.freezes).toHaveLength(1);
  expect(p.slow[0]![0]).toBeGreaterThanOrEqual(35);
});

it('preserves the middle of a long escape and leaves quiet gaps outside the pursuit alone', () => {
  const p = keepPursuits(base, [
    { type: 'flee', t: 10 },
    { type: 'escaped', t: 31 },
  ]);
  expect(p.skips).toEqual([
    [7, 10],
    [31, 35],
  ]);
  expect(speedAt(p, 19)).toBe(1.5);
  expect(speedAt(p, 30)).toBe(1);
  expect(speedAt(p, 11)).toBe(1);
});

it('somebody who hides is not being chased: the wait is cut, and the second run is not', () => {
  const p = keepPursuits(base, [
    { type: 'flee', t: 2 },
    { type: 'hide', t: 8 },
    { type: 'flee', t: 30 },
    { type: 'escaped', t: 33 },
  ]);
  expect(p.pursuit).toEqual([
    [2, 8],
    [30, 33],
  ]);
  expect(p.skips[0]).toEqual([8, 30]);
});
