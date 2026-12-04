import { describe, expect, test } from 'vitest';
import {
  CAPTION_SYNC,
  captionLive,
  captionShown,
  PHRASE_MIN_SECONDS,
  phrasesOf,
} from '../src/audio/captionTime';

describe('captions follow the voice', () => {
  const line = 'Okay, okay. I was at my sister’s place, we had dinner, and then I drove home. That is all.';

  test('a line is split where the speaker would breathe', () => {
    expect(phrasesOf('Okay. Hands up, now!')).toEqual(['Okay.', 'Hands up,', 'now!']);
    expect(phrasesOf('License and registration')).toEqual(['License and registration']);
  });

  test('a long line comes up a phrase at a time and is whole by the end', () => {
    const seconds = 6;
    const seen = new Set<string>();
    let last = '';
    for (let t = 0; t <= seconds; t += 0.05) {
      const shown = captionShown(line, t, seconds);
      // It only ever grows, a phrase at a time.
      expect(shown.startsWith(last)).toBe(true);
      last = shown;
      seen.add(shown);
    }
    expect(captionShown(line, 0, seconds)).toBe('Okay,');
    expect(seen.size).toBe(phrasesOf(line).length);
    expect(captionShown(line, seconds, seconds)).toBe(line);
  });

  test('no phrase is on screen more than a fifth of a second before the voice reaches it', () => {
    const seconds = 6;
    const parts = phrasesOf(line);
    const total = parts.reduce((n, p) => n + p.length, 0);
    let before = 0;
    for (let i = 0; i < parts.length; i++) {
      const voiceAt = (before / total) * seconds;
      const early = Math.max(0, voiceAt - CAPTION_SYNC - 0.01);
      if (i > 0 && early > 0) expect(captionShown(line, early, seconds)).not.toContain(parts[i]!);
      expect(captionShown(line, voiceAt, seconds)).toContain(parts[i]!);
      before += parts[i]!.length;
    }
  });

  test('a short line, or one with no place to breathe, shows whole at once', () => {
    expect(captionShown('Okay. Fine.', 0, PHRASE_MIN_SECONDS - 0.5)).toBe('Okay. Fine.');
    expect(captionShown('License and registration please', 0, 4)).toBe('License and registration please');
  });

  test('a caption is bright while its voice is on and a fifth of a second after, then dimmed', () => {
    expect(captionLive(10, 9)).toBe(true);
    expect(captionLive(10, 10 + CAPTION_SYNC)).toBe(true);
    expect(captionLive(10, 10 + CAPTION_SYNC + 0.01)).toBe(false);
    expect(CAPTION_SYNC).toBeLessThanOrEqual(0.2);
  });
});
