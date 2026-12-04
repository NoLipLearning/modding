import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const read = <T>(path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;
const index = read<{ clips: Record<string, string> }>('../public/voice/index.json').clips;
const trim = read<{ pad: number; clips: Record<string, [number, number, number]> }>(
  '../public/voice/trim.json',
);
const lengths = read<{ seconds: Record<string, number> }>(
  '../../../content/dialogue/lineLengths.json',
).seconds;

describe('voice clips are played without their dead air', () => {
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
      expect(gain, id).toBeGreaterThanOrEqual(0.6);
      expect(gain, id).toBeLessThanOrEqual(1.6);
      expect(Math.abs((lengths[id] ?? -1) - seconds), id).toBeLessThan(0.011);
    }
  });
});
