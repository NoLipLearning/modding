import { expect, test } from 'vitest';
import { expressionNames } from '../../sim/src/dialogue/expressions';
import { performanceAt, act } from '../src/render/expression';
test('older recordings and overriding moods keep their original faces', () => {
  expect(performanceAt(undefined, 2)).toBeUndefined();
  for (const face of ['out', 'drunk', 'pain'] as const)
    expect(performanceAt({ name: 'amused', from: 0, until: 3 }, 1, face)).toBeUndefined();
});
test('all reactions reset, seek consistently and stay within neck limits', () => {
  const poses = new Set<string>();
  for (const name of expressionNames) {
    const cue = { name, from: 23, until: 26 };
    expect(performanceAt(cue, 22)).toBeUndefined();
    expect(performanceAt(cue, 26)).toBeUndefined();
    const peak = performanceAt(cue, 24);
    for (let i = 0; i < 90; i++) {
      const neck = { rotation: { x: 0, y: 0, z: 0 } };
      act(neck, performanceAt(cue, 23 + i / 30));
      for (const angle of Object.values(neck.rotation)) expect(Math.abs(angle)).toBeLessThan(0.36);
    }
    expect(performanceAt(JSON.parse(JSON.stringify(cue)), 24)).toEqual(peak);
    poses.add(JSON.stringify([peak?.pitch, peak?.yaw, peak?.roll]));
  }
  expect(poses.size).toBe(expressionNames.length);
});
test('the next turn inherits the prior expression, including the head pose', () => {
  const a = { name: 'smug' as const, from: 2, until: 4, release: 5.1 };
  const b = { name: 'confused' as const, from: 4.25, until: 6, release: 7.1, previous: a };
  const old = performanceAt(a, b.from)!,
    next = performanceAt(b, b.from)!;
  expect(next.values).toEqual(old.values);
  expect(next.yaw).toBeCloseTo(old.yaw);
  expect(performanceAt(b, 4.5)!.values).not.toEqual(old.values);
  expect(performanceAt(b, 7.1)).toBeUndefined();
});
