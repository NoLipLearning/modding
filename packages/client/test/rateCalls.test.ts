import { describe, expect, test } from 'vitest';
import { loadScores, nextCall, type Score } from '../src/ui/rateCalls';

const scored: Score = { n: 7, fav: false, text: '', at: 0, sent: true };

describe('rate the calls', () => {
  test('goes on with the next call that has no score, and round to the start', () => {
    const ids = ['a', 'b', 'c', 'd'];
    expect(nextCall(ids, {})).toBe('a');
    expect(nextCall(ids, { b: scored }, 'a')).toBe('c');
    expect(nextCall(ids, { d: scored }, 'c')).toBe('a');
    expect(nextCall(ids, { a: scored, b: scored, c: scored, d: scored }, 'b')).toBeNull();
  });
  test('a broken or missing save is an empty list, not a crash', () => {
    expect(loadScores({ getItem: () => 'nope{' })).toEqual({});
    expect(loadScores({ getItem: () => '[1]' })).toEqual({});
    expect(loadScores({ getItem: () => null })).toEqual({});
  });
});
