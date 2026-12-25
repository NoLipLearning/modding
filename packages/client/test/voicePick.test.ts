import { expect, test } from 'vitest';
import { voicePick } from '../src/audio/voicePick';
import { nextReaction } from '../src/audio/clips';

// ChatGPT's bug list (Dec 19): a suspect's yelp or taser scream was a random recording each time,
// so their voice jumped around. One person now always gets the same pick.
test('one person keeps the same voice pick, and people differ', () => {
  expect(voicePick('bar-fight/driver')).toBe(voicePick('bar-fight/driver'));
  const picks = new Set(
    ['bar-fight/driver', 'bar-fight/extra0', 'bar-fight/extra1', 'dui/driver'].map(voicePick),
  );
  expect(picks.size).toBe(4);
  const shots = ['shot_gasp', 'shot_cry', 'pain_deep_man', 'pain_high_voice'];
  expect(
    new Set(
      ['a/driver', 'b/driver', 'c/driver', 'd/driver', 'e/driver'].map((s) => voicePick(s) % shots.length),
    ).size,
  ).toBeGreaterThan(1);
});

// Eric, Dec 24: several takes of each scream. Every take gets its turn before one comes back.
test('a person with three screams never gives the same one twice in a row', () => {
  const heard = Array.from({ length: 9 }, () => nextReaction('bar-fight/driver', 'scream', 3));
  expect(new Set(heard)).toEqual(new Set([1, 2, 3]));
  for (let i = 1; i < heard.length; i++) expect(heard[i]).not.toBe(heard[i - 1]);
  expect(nextReaction('bar-fight/driver', 'yelp', 1)).toBe(1);
});
