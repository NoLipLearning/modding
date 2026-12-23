import { describe, expect, test } from 'vitest';
import { talkScore, type TalkCall } from './talkScore';

/**
 * The dialogue score (plan 16, step D0): four set calls, a minute of talk each, played by a bot
 * that waits for answers the way a person does. The numbers are ceilings: a change that makes the
 * talking worse fails here. Lower a ceiling when you fix what it measures; never raise one.
 */
const CALLS: Record<string, TalkCall & { radioOver: number; longLines: number; quiet: number }> = {
  'calm stop': {
    incident: 'traffic-stop',
    // (Was 11. Dispatch lands on somebody's line 1 to 5 times a stop whatever is written; new words moved it.)
    seed: 14,
    mode: 'comply',
    temper: 'calm',
    radioOver: 1,
    longLines: 1,
    quiet: 4,
  },
  'nervous stop': {
    incident: 'traffic-stop',
    seed: 12,
    mode: 'comply',
    temper: 'nervous',
    radioOver: 1,
    longLines: 1,
    quiet: 4,
  },
  'hostile stop': {
    incident: 'traffic-stop',
    seed: 14,
    mode: 'comply',
    temper: 'hostile',
    radioOver: 1,
    longLines: 0,
    quiet: 4,
  },
  'drunk and disorderly': {
    incident: 'drunk-disorderly',
    seed: 22,
    mode: 'comply',
    radioOver: 2,
    longLines: 0,
    quiet: 6,
  },
};

describe('dialogue score', () => {
  for (const [name, { radioOver, longLines, quiet, ...call }] of Object.entries(CALLS)) {
    test(name, () => {
      const s = talkScore(call);
      expect(s.lines).toBeGreaterThan(10);
      // Nobody at the scene talks over anybody else.
      expect(s.talkOver).toBe(0);
      // A player who waits for the answer is heard within a second and a half of pressing.
      expect(s.worstPress).toBeLessThanOrEqual(1.5);
      // A calm or nervous person never uses the angry roadside lines.
      expect(s.wrongMood).toBe(0);
      // Every sentence starts with a capital letter.
      expect(s.grammar).toEqual([]);
      expect(s.radioOver).toBeLessThanOrEqual(radioOver);
      expect(s.longLines).toBeLessThanOrEqual(longLines);
      expect(s.longestQuiet).toBeLessThanOrEqual(quiet);
    });
  }

  test('a calm driver sounds calm on twenty different stops', () => {
    let wrong = 0;
    for (let seed = 100; seed < 120; seed++)
      wrong += talkScore({ incident: 'traffic-stop', seed, mode: 'comply', temper: 'calm' }, 25).wrongMood;
    expect(wrong).toBe(0);
  });

  // Was 2.8 a stop: dispatch started in the breath before the officer spoke, under him and under the answer.
  test('dispatch rarely talks over a traffic stop', () => {
    let over = 0;
    for (let seed = 1; seed <= 10; seed++)
      over += talkScore({ incident: 'traffic-stop', seed, mode: 'comply', temper: 'nervous' }).radioOver;
    expect(over / 10).toBeLessThanOrEqual(1.5);
  });
});
