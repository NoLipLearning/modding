// On the wire people scream one thing at a time, to its end, and nobody says the same thing over and over
// (Eric, Dec 26: "when tased almost robot sound reaction and it repeated 3 times").
import { expect, test } from 'vitest';
import { createWorld, emptyInput, step } from '../src/index';
import { tase } from '../src/combat';
import { CATALOG } from '../test/content';

const calls = CATALOG.incidents.filter((i) => i.pain && Object.values(i.pain).some((p) => p?.tased));

test('there are calls to check', () => expect(calls.length).toBeGreaterThan(40));

test.each(calls.map((i) => i.id))('%s: nothing repeats and nothing is cut off by the next scream', (id) => {
  const inc = calls.find((i) => i.id === id)!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, {
    seed: 7,
    driverMode: inc.real ? 'asHappened' : 'comply',
    twists: 'none',
  });
  for (let i = 0; i < 15; i++) step(w, emptyInput(w));
  tase(w);
  const said: { t: number; until: number; text: string }[] = [];
  for (let i = 0; i < 5 * 30; i++) {
    const n = w.events.length;
    step(w, emptyInput(w));
    for (const e of w.events.slice(n))
      if (e.type === 'speak' && e.who === 'driver') {
        // (Somebody else may still be finishing theirs.)
        const now = w.floor.now.talk;
        said.push({ t: e.t, until: now && now.from >= e.t - 0.01 ? now.until : e.t, text: e.text });
      }
  }
  const texts = said.map((s) => s.text);
  expect(new Set(texts).size, texts.join(' / ')).toBe(texts.length);
  said
    .slice(1)
    .forEach((s, i) => expect(s.t, texts.join(' / ')).toBeGreaterThanOrEqual(said[i]!.until - 0.05));
});
