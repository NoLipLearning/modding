import { describe, expect, it } from 'vitest';
import { buildCatalog, fillText } from '@ci/shared';
import { createWorld } from '../src/index';
import { questionsFor, rollStory, storyText } from '../src/dialogue/story';
import { contentFolder } from './content';

/** Answers with something filled in ("It's {claim}.") have to read like somebody said them. */
const GAME = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
const BAD: readonly [string, RegExp][] = [
  ['two full stops', /[^.]\.\.(?!\.)|[!?]\.|\.,/],
  ['a word said twice', /\b(they're|the|it's|in|to|a) \1\b/i],
  ['words that do not join', /\b(in over|in on|it's they're|it's (put|going)|heading (the|my))\b/i],
  ['a capital in the middle', /\b(it's|from|heading|was) (A|My|The|Borrowed|Going|To|Work|Home)\b/],
  ['no gap between sentences', /[a-z] What gun/],
];

describe('filled-in answers', () => {
  it('a value that ends its own sentence takes the full stop with it', () => {
    const v = { claim: 'three beers. Small ones.', who: 'my dad' };
    expect(fillText('{claim}. Why?', v)).toBe('Three beers. Small ones. Why?');
    expect(fillText('{claim}, officer.', v)).toBe('Three beers. Small ones, officer.');
    // A piece of a sentence keeps its small letter until it opens one.
    expect(fillText('{who}', v, true)).toBe('my dad');
    expect(fillText("It's {who}, officer.", v)).toBe("It's my dad, officer.");
  });

  it('every answer, call-out and confession in every call reads right', () => {
    const wrong = new Set<string>();
    for (const inc of Object.values(GAME.incidents)) {
      if (!inc.story) continue;
      const w = createWorld(GAME.levels[inc.level]!, inc, { seed: 1, driverMode: 'fight' });
      for (let roll = 0; roll < 150; roll++) {
        const story = rollStory(w, w.driver, roll);
        if (!story) continue;
        for (const f of story.facts) {
          const def = inc.story.facts.find((x) => x.id === f.id)!;
          const lines = questionsFor(w)
            .filter((q) => q.fact === f.id)
            .flatMap((q) => (f.lying && q.lie ? q.lie : q.truth));
          if (f.lying)
            lines.push(def.callout ?? "That's not what this says. It says {truth}.", ...(def.confess ?? []));
          for (const l of lines) {
            const said = storyText(story, l, f);
            for (const [why, re] of BAD) if (re.test(said)) wrong.add(`${inc.id} (${why}): ${said}`);
          }
        }
      }
    }
    expect([...wrong]).toEqual([]);
  });
});
