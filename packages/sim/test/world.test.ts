import { describe, expect, test } from 'vitest';
import { createRng, emptyInput, stateHash, step } from '../src/index';
import { makeWorld } from './helpers';

function scripted(seed: number): string {
  const w = makeWorld({ seed, driverMode: 'random' });
  for (let i = 0; i < 300; i++) {
    const inp = emptyInput(w);
    inp.move = { x: Math.sin(i / 20), z: 1 };
    inp.yaw = Math.PI + Math.sin(i / 40) * 0.5;
    step(w, inp);
  }
  return stateHash(w);
}

describe('world', () => {
  test('same seed and inputs give the same state hash', () => {
    expect(scripted(42)).toBe(scripted(42));
  });

  test('a different seed gives a different state hash', () => {
    expect(scripted(43)).not.toBe(scripted(42));
  });

  test('step advances exactly one 30 Hz tick', () => {
    const w = makeWorld();
    step(w, emptyInput(w));
    expect(w.t).toBeCloseTo(1 / 30, 10);
  });

  test('rng is deterministic and in [0,1)', () => {
    const a = createRng(7);
    const b = createRng(7);
    for (let i = 0; i < 100; i++) {
      const x = a.next();
      expect(x).toBe(b.next());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});
