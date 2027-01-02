import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  createShift,
  createWorld,
  emptyInput,
  endMission,
  shiftWorld,
  step,
  stepShift,
  toRecording,
} from '../src/index';
import { captionAt, clockAt } from '@ci/shared';
import { CATALOG } from '../test/content';
import { canClear } from '../src/interactions';
import { leadOfficer } from '../src/backup';
import { makeWorld } from '../test/helpers';
import { canSearch } from '../src/commands';
import { driverReady } from '../test/helpers';

/** One check per bug fixed in the Dec 16 bug cleanup. */
describe('bug cleanup', () => {
  test('a dead suspect cannot be patted down; a downed live one can', () => {
    const w = driverReady('fight', 'armed', { seed: 2 });
    w.driver.state = 'down';
    w.officer.pos = { x: w.driver.pos.x + 0.8, y: 0, z: w.driver.pos.z };
    w.driver.hp = 50;
    expect(canSearch(w)).toBe(true);
    w.driver.hp = 0;
    expect(canSearch(w)).toBe(false);
  });
});

describe('bug cleanup: backup covers whoever is still on the call', () => {
  test('player 1 drops out of co-op: backup covers player 2', () => {
    const w = makeWorld();
    addOfficer(w);
    expect(leadOfficer(w)).toBe(w.officers[0]);
    w.officers[0]!.away = true;
    expect(leadOfficer(w)).toBe(w.officers[1]);
  });
});

describe('Dec 22: an overdose nobody treats', () => {
  const asleep = CATALOG.incidents.filter((i) => i.roles.driver.slumped);
  // A call about a drunk is about a drunk: he never overdoses, so there is nobody to save.
  const slumped = asleep.filter((i) => i.roles.driver.temper !== 'drunk');
  test.each(asleep.filter((i) => !slumped.includes(i)).map((i) => [i.id, i] as const))(
    '%s: a drunk asleep is only drunk',
    (_id, inc) => {
      for (const driverMode of ['comply', 'fight', 'flee'] as const)
        expect(createWorld(CATALOG.levels[inc.level]!, inc, { seed: 1, driverMode }).driver.slump).toBe(
          'drunk',
        );
    },
  );
  test('there are slumped-driver calls to check', () => expect(slumped.length).toBeGreaterThan(0));
  test.each(slumped.map((i) => [i.id, i] as const))(
    '%s: he dies at the wheel, and Code 4 still closes the call',
    (_id, inc) => {
      const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 1, driverMode: 'flee' });
      expect(w.driver.slump).toBe('overdose');
      // While he can still be saved, walking away is refused.
      expect(canClear(w)).toBe(false);
      for (let i = 0; i < 30 * 405; i++) step(w, emptyInput(w));
      expect(w.driver.hp).toBeLessThanOrEqual(0);
      step(w, { ...emptyInput(w), clear: true });
      for (let i = 0; i < 30 * 5; i++) step(w, emptyInput(w));
      expect(w.mission.ended).toBe(true);
    },
    60_000,
  );
});

describe('Jan 1: the picture stayed black between two calls', () => {
  test('Code 4 on patrol ends nothing and refuses nothing', () => {
    const shift = createShift(CATALOG.levels['neighborhood']!, { seed: 12, incidents: CATALOG.incidents });
    const w = shift.patrol;
    for (let i = 0; i < 30 * 25; i++)
      stepShift(shift, [{ ...emptyInput(shiftWorld(shift)), clear: i % 30 === 0 && !shift.call }]);
    expect(w.mission.ended).toBe(false);
    expect(w.mission.refused).toBeUndefined();
    endMission(w, 3, 'escaped');
    expect(w.mission.ended).toBe(false);
  });
});

describe('Jan 1: the video told another time than the bodycam in play', () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'end-of-the-pier')!;
  const clock = (time?: 'day' | 'dusk' | 'night') => {
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 1, driverMode: 'comply', time });
    return toRecording(w).clock;
  };
  test('by day and at dusk the recording has the hour of the shift, else the hour of the call', () => {
    expect(clock('day')).toBe(clockAt('day', inc.clock));
    expect(clock('dusk')).toBe(clockAt('dusk', inc.clock));
    expect(clock('night')).toBe(inc.clock);
    expect(clock()).toBe(inc.clock);
  });
});

describe('Jan 1: the title card of the video still had the hour of the call', () => {
  test.each(CATALOG.incidents.filter((i) => i.clock).map((i) => [i.id, i] as const))('%s', (_id, inc) => {
    const own = inc.briefing.caption;
    expect(captionAt(own, inc.clock, inc.clock)).toBe(own);
    const said = /\b\d{2}:\d{2}$/;
    if (said.test(own)) expect(captionAt(own, '14:15:00', inc.clock)).toBe(own.replace(said, '14:15'));
    else expect(own).not.toMatch(/\d:\d{2}/);
  });
});
