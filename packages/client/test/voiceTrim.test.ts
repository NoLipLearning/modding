import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const read = <T>(path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;
const index = read<{ clips: Record<string, string> }>('../public/voice/index.json').clips;
const trim = read<{ pad: number; clips: Record<string, [number, number, number]> }>(
  '../public/voice/trim.json',
);
const lengths = read<{ seconds: Record<string, number> }>(
  '../../../content/dialogue/lineLengths.json',
).seconds;

const cast = read<{ seconds: Record<string, number> }>('../../../content/voices/cast.json').seconds;
const levels = read<Record<string, number>>('../public/voice/castLevels.json');

describe("people's own takes are brought to talking level", () => {
  test('every recording is in the table (run "npm run line-lengths" after a voice run)', () => {
    expect(Object.keys(cast).filter((id) => levels[id] === undefined)).toEqual([]);
  });

  test('every take has a gain, within limits, and only for takes there are', () => {
    expect(Object.keys(levels).length).toBeGreaterThan(500);
    for (const [id, gain] of Object.entries(levels)) {
      expect(cast[id], id).toBeGreaterThan(0);
      expect(gain, id).toBeGreaterThanOrEqual(0.4);
      expect(gain, id).toBeLessThanOrEqual(16);
    }
  });

  test('hardly anybody is stuck at the largest gain, still too quiet (343 takes were, Dec 23)', () => {
    const most = Math.max(...Object.values(levels));
    expect(Object.keys(levels).filter((id) => levels[id]! >= most).length).toBeLessThan(10);
  });
});

test('the shared voices that were recorded softly are lifted as a whole, not only evened out among themselves', () => {
  // Measured Dec 23: civilians were recorded about 14 dB under the people with takes of their own.
  const median = (voice: string) => {
    const g = Object.entries(trim.clips)
      .filter(([id]) => id.startsWith(`${voice}/`))
      .map(([, c]) => c[2])
      .sort((a, b) => a - b);
    return g[g.length >> 1]!;
  };
  expect(median('civilian')).toBeGreaterThan(3);
  expect(median('officer')).toBeLessThan(1.5);
});

describe('voice clips are played without their dead air', () => {
  test("the silence at the end of dispatch's takes is cut too", () => {
    // ffmpeg's length runs a little past the last sound it hands over, so 151 windows kept up to 0.9 s of it (Dec 24).
    const [from, seconds] = trim.clips['dispatch/update-on-pine-court-elm-heights-b110ff']!;
    expect(from + seconds).toBeLessThan(7.1);
  });

  test('every clip has its window and level in the table (run "npm run line-lengths" after a voice run)', () => {
    const ids = Object.keys(index);
    expect(ids.length).toBeGreaterThan(900);
    expect(ids.filter((id) => !trim.clips[id])).toEqual([]);
  });

  test('a window keeps at most a twentieth of a second around the voice, and the game times that window', () => {
    expect(trim.pad).toBeLessThanOrEqual(0.05);
    for (const [id, [from, seconds, gain]] of Object.entries(trim.clips)) {
      expect(from, id).toBeGreaterThanOrEqual(0);
      expect(seconds, id).toBeGreaterThan(0.09);
      expect(gain, id).toBeGreaterThanOrEqual(0.4);
      expect(gain, id).toBeLessThanOrEqual(16);
      expect(Math.abs((lengths[id] ?? -1) - seconds), id).toBeLessThan(0.011);
    }
  });
});

/**
 * A take with dead air at its end keeps the mouth and the caption up, and everybody else waiting, after the
 * voice has stopped: 425 takes had over 0.6 s of it, one 5.7 s (Dec 24).
 */
describe("people's own takes are played without their dead air", () => {
  const windows = existsSync(new URL('../public/voice/castTrim.json', import.meta.url))
    ? read<Record<string, [number, number]>>('../public/voice/castTrim.json')
    : {};

  test('the takes with the most of it have a window', () => {
    expect(windows['s-case-bake-sale-cartel/driver/somebody-has-to-care-about-it-06ebea']).toBeDefined();
    expect(Object.keys(windows).length).toBeGreaterThan(1000);
  });

  test('the game waits for exactly the part that is played', () => {
    for (const [id, [from, seconds]] of Object.entries(windows)) {
      expect(from, id).toBeGreaterThanOrEqual(0);
      expect(seconds, id).toBeGreaterThan(0.09);
      expect(cast[id], id).toBe(seconds);
    }
  });
});
