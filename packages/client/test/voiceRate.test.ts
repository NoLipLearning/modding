import { describe, expect, it } from 'vitest';
import { voicePick, voiceRate } from '../src/audio/voicePick';

describe('voiceRate', () => {
  it('keeps one person on one pitch and spreads people out', () => {
    const slots = Array.from({ length: 40 }, (_, i) => `call-${i}/driver`);
    const rates = slots.map((s) => voiceRate(voicePick(s)));
    for (const r of rates) {
      expect(r).toBeGreaterThanOrEqual(0.84);
      expect(r).toBeLessThanOrEqual(1.16);
    }
    expect(voiceRate(voicePick('bar-fight/driver'))).toBe(voiceRate(voicePick('bar-fight/driver')));
    expect(new Set(rates).size).toBeGreaterThan(15);
    expect(voiceRate(undefined)).toBe(1);
  });
});
