import { describe, expect, test } from 'vitest';
import { callsFirst, FAR, NEAR, proximityGain, teammateMix } from '../src/net/voiceMix';

describe('co-op voice mix', () => {
  test('full volume up close, fading with distance, silent across the scene', () => {
    expect(proximityGain(0)).toBe(1);
    expect(proximityGain(NEAR)).toBe(1);
    expect(proximityGain(8)).toBeLessThan(1);
    expect(proximityGain(8)).toBeGreaterThan(proximityGain(15));
    expect(proximityGain(FAR)).toBe(0);
    expect(proximityGain(100)).toBe(0);
  });

  test('the radio reaches you at any distance while they hold the key', () => {
    expect(teammateMix({ dist: 200, radio: true, muted: false, alive: true })).toEqual({ prox: 0, radio: 1 });
    expect(teammateMix({ dist: 1, radio: false, muted: false, alive: true })).toEqual({ prox: 1, radio: 0 });
  });

  test('a muted or downed teammate is silent', () => {
    expect(teammateMix({ dist: 1, radio: true, muted: true, alive: true })).toEqual({ prox: 0, radio: 0 });
    expect(teammateMix({ dist: 1, radio: true, muted: false, alive: false })).toEqual({ prox: 0, radio: 0 });
  });

  test('exactly one of each pair places the call', () => {
    expect(callsFirst('p2', 'p10')).toBe(true);
    expect(callsFirst('p10', 'p2')).toBe(false);
    expect(callsFirst('p3', 'p3')).toBe(false);
  });
});
