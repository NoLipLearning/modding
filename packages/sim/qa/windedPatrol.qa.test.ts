// Knocked flat for a moment is not "officer down": a car bumping you on patrol ended the whole shift (Dec 24).
import { describe, expect, it } from 'vitest';
import { officerFalls } from '../src/officerDown';
import { createShift, emptyInput, shiftWorld, stepShift } from '../src/index';
import { CATALOG } from '../test/content';

const patrol = (seed: number) =>
  createShift(CATALOG.levels.neighborhood!, {
    seed,
    incidents: Object.values(CATALOG.incidents).filter((i) => i.site && !i.tutorial && !i.case),
    length: 600,
  });

describe('knocked over on patrol', () => {
  it.each([3, 13, 77])('you get up again and the shift goes on (seed %i)', (seed) => {
    const s = patrol(seed);
    for (let i = 0; i < 30; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    const w = shiftWorld(s);
    officerFalls(w, w.officers[0]!, undefined, 3);
    for (let i = 0; i < 30 * 5; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    expect(s.ended, s.endReason).toBe(false);
    expect(shiftWorld(s).officers[0]!.alive).toBe(true);
  });

  it('and really beaten, with nobody to help, still ends it', () => {
    const s = patrol(3);
    for (let i = 0; i < 30; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    const w = shiftWorld(s);
    officerFalls(w, w.officers[0]!);
    for (let i = 0; i < 30 * 60 && !s.ended; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    expect(s.endReason).toBe('Officer down.');
  });
});
