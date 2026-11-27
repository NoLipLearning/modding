import { describe, expect, test } from 'vitest';
import { lineKey, normalizeLine } from '../src/voice';

describe('voice line keys', () => {
  test('shouting the same line uses the same clip', () => {
    expect(lineKey('Police! Show me your hands!')).toBe(lineKey('POLICE! SHOW ME YOUR HANDS!'));
    expect(normalizeLine("Don't move.")).toBe('dont move');
  });
  test('a key starts with the words so a person can find the file', () => {
    expect(lineKey('Police! Show me your hands!')).toMatch(/^police-show-me-your-hands-[0-9a-f]{6}$/);
    expect(lineKey('Get on the ground!')).not.toBe(lineKey('Get on your knees!'));
  });
});
