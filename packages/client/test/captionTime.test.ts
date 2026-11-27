import { describe, expect, test } from 'vitest';
import { clipCaptionSeconds, estimateCaptionSeconds, speechSafetyCap } from '../src/audio/captionTime';

describe('caption timing', () => {
  test('estimate grows with the words and never drops under 1.8 s', () => {
    expect(estimateCaptionSeconds('Stop')).toBe(1.8);
    expect(estimateCaptionSeconds('one two three four five six seven eight')).toBeCloseTo(8 / 2.6 + 0.8);
  });
  test('clips add a short tail and the browser-voice cap is longer than the estimate', () => {
    expect(clipCaptionSeconds(2)).toBeCloseTo(2.6);
    const t = 'Hands where I can see them, sir, right now please';
    expect(speechSafetyCap(t)).toBeGreaterThan(estimateCaptionSeconds(t));
  });
});
