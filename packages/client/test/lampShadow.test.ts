import { describe, expect, test } from 'vitest';
import { LAMP_SHADOW_MS, shadowDue } from '../src/render/levelView';

describe('indoor lamp shadows', () => {
  test('always draw the first map', () => {
    expect(shadowDue(500, 9, null)).toBe(true);
  });
  test('redraw a few times a second near the lamp, not every frame', () => {
    expect(shadowDue(4, 9, 16)).toBe(false);
    expect(shadowDue(4, 9, LAMP_SHADOW_MS)).toBe(true);
  });
  test('stop redrawing once the camera is well away', () => {
    expect(shadowDue(40, 9, 10_000)).toBe(false);
  });
});
