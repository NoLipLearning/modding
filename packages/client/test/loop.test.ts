import { describe, expect, it } from 'vitest';
import { createFixedLoop } from '../src/loop';

describe('the fixed loop', () => {
  // Reported Dec 23: with the pause menu open every head shook, because the time between two ticks kept
  // running and jumping back 30 times a second.
  it('stands still while the game is paused, and goes on from there', () => {
    let ticks = 0;
    const loop = createFixedLoop(() => ticks++);
    const before = loop.advance(0.045);
    expect(before).toBeGreaterThan(0.1);
    const done = ticks;
    for (let i = 0; i < 200; i++) expect(loop.advance(1 / 60, true)).toBe(before);
    expect(ticks).toBe(done);
    loop.advance(1 / 30);
    expect(ticks).toBe(done + 1);
  });
});
