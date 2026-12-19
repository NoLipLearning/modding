import { expect, test } from 'vitest';
import { voicePick } from '../src/audio/voicePick';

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
