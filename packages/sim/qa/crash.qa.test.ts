import { describe, expect, test } from 'vitest';
import { AFTERMATHS } from '../src/aftermath';
import { talkAt } from './talkAt';

/**
 * The four calls a chase can end in (Dec 23): each is one man's conversation beside the wrecked car.
 * Every choice is played, and has to lead somewhere.
 */

describe('where a chase ends', () => {
  for (const id of AFTERMATHS) {
    test(`${id}: one who means to run does`, () => {
      const w = talkAt(id, 'nothing in particular', 'flee', 'warrant');
      expect(w.events.some((e) => e.type === 'flee')).toBe(true);
    });
  }
});
