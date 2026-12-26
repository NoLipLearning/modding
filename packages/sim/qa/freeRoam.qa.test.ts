import { describe, expect, test } from 'vitest';
import { createShift, GAS_FIRE_LINE, OFFER_FOR, shiftWorld, stopHint, type Shift } from '../src/index';
import { CATALOG } from '../test/content';
import { faceTo, freeWalkers, hood, roam, run, step, tap } from './roam';

describe('free roam: no clock', () => {
  test('two hours in it is still going, and two presses of the answer key end it', () => {
    const s = roam(1);
    s.t = 7200;
    run(s, 2);
    expect(s.ended).toBe(false);
    expect(s.home).toBeFalsy();
    step(s, { answer: true });
    run(s, 8);
    // One press on its own is only a question.
    expect(s.ended).toBe(false);
    expect(s.bye).toBeUndefined();
    step(s, { answer: true });
    run(s, 1);
    step(s, { answer: true });
    expect(s.ended).toBe(true);
    expect(s.endReason).toBe('End of shift.');
  });

  test('the key answers a call that is ringing, and never signs you off by accident', () => {
    const s = roam(2, false);
    s.nextCallAt = 1;
    run(s, 3);
    expect(s.calls.at(-1)?.state).toBe('offered');
    step(s, { answer: true });
    expect(s.bye).toBeUndefined();
    expect(s.calls.at(-1)?.state).toBe('enRoute');
    // The partner who pressed it a moment later.
    step(s, { answer: true });
    expect(s.bye).toBeUndefined();
  });

  test('a normal shift still ends by the clock and nobody on it can be stopped', () => {
    const s = createShift(hood, { seed: 1, incidents: CATALOG.incidents, length: 60, time: 'dusk' });
    s.nextCallAt = s.nextOnViewAt = 1e9;
    const w = freeWalkers(s)[0]!;
    faceTo(s, w);
    tap(s);
    expect(w.stop).toBeUndefined();
    expect(stopHint(shiftWorld(s))).toBeNull();
    run(s, 62);
    // Out of time: back to the station, as before.
    expect(s.ended || !!s.home).toBe(true);
  });

  test('there are a lot more people about', () => {
    const one = createShift(hood, { seed: 3, incidents: CATALOG.incidents, time: 'dusk' });
    const n = freeWalkers(one).length;
    expect(freeWalkers(roam(3)).length).toBeGreaterThanOrEqual(n + 10);
  });
});

describe('free roam: the ignored call', () => {
  const firstGasCall = (seed: number, answer: boolean): Shift => {
    const s = roam(seed, false);
    for (let i = 0; i < 30 * 420; i++) {
      const c = s.calls.at(-1);
      const gas = c?.incidentId === 'pump-dispute';
      step(s, gas && answer && c?.state === 'offered' ? { answer: true } : {});
      if (gas && (c!.state === 'handedOff' ? s.gasFire?.lit : c!.state === 'enRoute')) break;
    }
    return s;
  };

  test('nobody comes to the gas station, and a pump goes up', () => {
    for (const seed of [1, 2, 3]) {
      const s = firstGasCall(seed, false);
      const n = s.calls.findIndex((c) => c.incidentId === 'pump-dispute');
      expect(n, `seed ${seed}`).toBeGreaterThanOrEqual(0);
      expect(s.gasFire?.lit, `seed ${seed}`).toBe(true);
      expect(s.radio.some((l) => l.text === GAS_FIRE_LINE)).toBe(true);
      const w = shiftWorld(s);
      expect(w.fires?.some((f) => f.cause === 'pump' && Math.hypot(f.x - 17, f.z + 24) < 5)).toBe(true);
      // Once is enough.
      run(s, 5);
      expect(s.radio.filter((l) => l.text === GAS_FIRE_LINE).length).toBe(1);
    }
  });

  test('somebody does, and it does not', () => {
    const s = firstGasCall(1, true);
    expect(s.calls.at(-1)?.state).toBe('enRoute');
    run(s, OFFER_FOR + 20);
    expect(s.gasFire).toBeUndefined();
  });
});
