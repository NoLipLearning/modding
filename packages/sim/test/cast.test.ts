import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { buildCatalog, type SimEvent } from '@ci/shared';
import { chaosBot, createWorld, inflection, step } from '../src/index';
import { CAST_RATES } from '../src/dialogue/floor';

const folder = (name: string) => {
  const dir = new URL(`../../../content/${name}/`, import.meta.url);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as unknown);
};
const catalog = buildCatalog(folder('levels'), folder('incidents'));

/**
 * Plan S4: two people in the same call never share a voice. People who use the same recorded voice
 * get different takes on it (playback rates), and each person keeps theirs for the whole call.
 */
describe('the cast', () => {
  test('over 200 seeded calls, no two speakers share a voice', () => {
    let crowded = 0;
    for (let i = 0; i < 200; i++) {
      const inc = catalog.incidents[i % catalog.incidents.length]!;
      const w = createWorld(catalog.levels[inc.level]!, inc, {
        seed: 500 + i,
        driverMode: 'random',
        twists: 'random',
      });
      const bot = chaosBot(500 + i);
      for (let k = 0; k < 30 * 60 && !w.mission.ended; k++) step(w, bot(w, 0));
      const cast = w.floor.cast ?? {};
      const seen = new Map<string, string>();
      for (const [who, c] of Object.entries(cast)) {
        expect(CAST_RATES).toContain(c.rate);
        const id = `${c.voice}@${c.rate}`;
        expect(
          seen.get(id),
          `${inc.id} seed ${500 + i}: ${who} and ${seen.get(id)} share ${id}`,
        ).toBeUndefined();
        seen.set(id, who);
      }
      if (Object.keys(cast).length > 2) crowded++;
    }
    expect(crowded).toBeGreaterThan(20);
  }, 600_000);

  test('a person keeps the same take all call, and the main suspect keeps the recorded voice', () => {
    const inc = catalog.incidents.find((x) => x.id === 'bar-fight')!;
    const w = createWorld(catalog.levels[inc.level]!, inc, {
      seed: 3,
      driverMode: 'random',
      twists: 'random',
    });
    const bot = chaosBot(3);
    for (let k = 0; k < 30 * 60 && !w.mission.ended; k++) step(w, bot(w, 0));
    const rates = new Map<string, Set<number>>();
    for (const e of w.events as SimEvent[]) {
      if (e.type !== 'speak' || e.who === 'dispatch') continue;
      const who = `${e.who}:${e.civ ?? ''}:${e.si ?? 0}`;
      const cast = w.floor.cast?.[who];
      if (!cast) continue;
      expect(cast.rate).toBeGreaterThan(0);
      if (!rates.has(who)) rates.set(who, new Set());
      // Their take on the voice, with the line's own delivery (a shout, a stumble) taken out.
      if (e.who !== 'driver')
        rates.get(who)!.add(Math.round(((e.rate ?? 1) / inflection(e.text)) * 100) / 100);
    }
    for (const [who, set] of rates) expect(set.size, who).toBeLessThanOrEqual(1);
    expect(w.floor.cast?.['driver::0']?.rate ?? 1).toBe(1);
  }, 60_000);
});
