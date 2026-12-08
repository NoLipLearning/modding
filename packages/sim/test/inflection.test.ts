import { describe, expect, test } from 'vitest';
import { inflection } from '../src/index';
import { RATE_HESITANT, RATE_SHOUT, RATE_YELL } from '../src/dialogue/delivery';
import { makeWorld, run } from './helpers';
import { say } from '../src/dialogue/floor';

describe('lines are delivered the way their words ask', () => {
  test('a shout is quicker, a yell in capitals more so, a stumble drags, plain talk is as recorded', () => {
    expect(inflection('Police! Show me your hands!')).toBe(RATE_SHOUT);
    expect(inflection('POLICE! SHOW ME YOUR HANDS!')).toBe(RATE_YELL);
    expect(inflection('From... the library. Yeah.')).toBe(RATE_HESITANT);
    expect(inflection('Uh, nothing. That is it.')).toBe(RATE_HESITANT);
    expect(inflection('Where are you coming from tonight?')).toBe(1);
    // One exclamation mark at the end of a long, calm sentence is not a shout.
    expect(
      inflection('Well, officer, I think you will find that everything here is in perfectly good order!'),
    ).toBe(1);
  });

  test('the sim times the line at that speed, and the radio is left alone', () => {
    const w = makeWorld();
    run(w, 12);
    say(w, { type: 'speak', who: 'civilian', civ: 'x', text: 'Get away from me!' }, { how: 'cut' });
    say(w, { type: 'radio', text: 'Unit 12, shots fired! Shots fired!' }, { how: 'cut' });
    const talk = [...w.events].reverse().find((e) => e.type === 'speak')!;
    const radio = [...w.events].reverse().find((e) => e.type === 'radio')!;
    expect((talk as { rate?: number }).rate).toBeGreaterThan(1);
    expect((radio as { rate?: number }).rate).toBeUndefined();
  });
});
