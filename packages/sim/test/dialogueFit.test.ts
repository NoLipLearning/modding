import { describe, expect, test } from 'vitest';
import { quickLines, storyLines } from '../src/index';
import { lineFits } from '../src/menu';
import { say } from '../src/dialogue/floor';
import { RADIO_ASIDE_KEEP } from '../src/dialogue/delivery';
import { makeWorld, run } from './helpers';

describe('lines that fit the moment', () => {
  test('a man in cuffs is not asked why he was stopped, for his license, or about weapons after a pat-down', () => {
    const w = makeWorld();
    run(w, 1);
    expect(lineFits(w, 'why')).toBe(true);
    expect(lineFits(w, 'license')).toBe(true);
    w.driver.state = 'cuffed';
    w.proc.searchedAt = w.t;
    for (const id of ['why', 'license', 'explain', 'weapons', 'stash']) expect(lineFits(w, id)).toBe(false);
    const offered = [...quickLines(w), ...storyLines(w)];
    for (const id of ['ask:why', 'ask:license', 'ask:stash', 'explain', 'weapons'])
      expect(offered).not.toContain(id);
    // He can still be asked who he is.
    expect(storyLines(w)).toContain('ask:name');
  });

  test('face down and not yet cuffed, the quick list does not lead with small talk', () => {
    const w = makeWorld();
    run(w, 1);
    w.driver.state = 'prone';
    expect(quickLines(w).filter((id) => id.startsWith('ask:'))).toEqual([]);
  });
});

describe("dispatch's colour waits for a quiet moment", () => {
  const radioTexts = (w: ReturnType<typeof makeWorld>) =>
    w.events.filter((e) => e.type === 'radio').map((e) => (e as { text: string }).text);

  test('it is held while someone at the scene is talking and said in the gap after', () => {
    const w = makeWorld();
    run(w, 12);
    say(w, {
      type: 'speak',
      who: 'driver',
      text: 'This is a long story about my evening, officer, sit down.',
    });
    say(w, { type: 'radio', text: 'Unit 12, the ducks seem fine with it.' }, { aside: true });
    run(w, 1);
    expect(radioTexts(w)).not.toContain('Unit 12, the ducks seem fine with it.');
    run(w, 10);
    expect(radioTexts(w)).toContain('Unit 12, the ducks seem fine with it.');
  });

  test('with no quiet moment it is let go, and it never holds up news behind it', () => {
    const w = makeWorld();
    run(w, 12);
    w.driver.state = 'flee';
    say(w, { type: 'radio', text: 'Unit 12, the ducks seem fine with it.' }, { aside: true });
    say(w, { type: 'radio', text: 'Copy, Unit 12. Unit 14 is en route.' });
    for (let i = 0; i < RADIO_ASIDE_KEEP + 3; i++) {
      w.driver.state = 'flee';
      run(w, 1);
    }
    expect(radioTexts(w)).toContain('Copy, Unit 12. Unit 14 is en route.');
    expect(radioTexts(w)).not.toContain('Unit 12, the ducks seem fine with it.');
  });
});
