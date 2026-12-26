import { buildCatalog } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import {
  callEnding,
  canClear,
  computeReview,
  createWorld,
  emptyInput,
  pointAt,
  step,
  toRecording,
  type DriverMode,
  type PlayerInput,
  type World,
} from '../src/index';
import { contentFolder } from '../test/content';
import { PERSONAS } from './personas';

/**
 * Eric (Dec 24): "make sure all calls, especially real ones, have a resolution". A Real Call stayed open
 * forever when the officer walked off, never went up to them, broke the talk up, or kept saying the same
 * thing; and one that killed somebody on the first line was over two seconds later without a word.
 */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
type Play = (w: World, k: number) => Partial<PlayerInput>;

function play(id: string, how: Play, seconds: number, start?: (w: World) => void): World {
  const inc = REAL.incidents.find((i) => i.id === id)!;
  const w = createWorld(REAL.levels[inc.level]!, inc, { seed: 1, driverMode: 'asHappened' as DriverMode });
  start?.(w);
  for (let k = 0; k < seconds * 30 && !w.mission.ended; k++) step(w, { ...emptyInput(w), ...how(w, k) });
  // Whoever is still in the middle of something does not keep a call that is over open.
  for (let k = 0; k < 12 * 30 && w.t < w.mission.endAt; k++) step(w, emptyInput(w));
  return w;
}
const CALLS = REAL.incidents.filter((i) => !i.fpv).map((i) => i.id);
const ending = (w: World) => callEnding(w.incident, computeReview(toRecording(w)))?.id;
const heard = (w: World) =>
  w.events.flatMap((e) => (e.type === 'radio' || e.type === 'speak' ? [e.text] : []));
/** Asked for medical, or called in the shots, which sends an ambulance as well (Eric, Dec 26). */
const calledIn = (w: World) =>
  heard(w).some((t) => t.includes('I need medical')) ||
  (!!w.ems && w.events.some((e) => e.type === 'cmd' && e.id === 'shotsFired'));
const beside = (w: World, m: number) => {
  w.officer.pos = { x: w.driver.pos.x + m, y: 0, z: w.driver.pos.z };
};

describe('a Real Call ends whatever the officer does', () => {
  test.each(CALLS)('%s: he walks off in the middle', (id) => {
    // The third call jumps ahead twice by itself when nobody answers: it needs longer.
    const w = play(id, PERSONAS['leaves while someone talks']!, 330);
    expect(w.mission.ended).toBe(true);
    expect(w.t, 'the camera goes off').toBeGreaterThanOrEqual(w.mission.endAt);
    expect(heard(w)).toContain('Twelve, are you okay?');
    expect(heard(w).at(-1)).toBe("Twelve, you're back in service.");
    // It says so, instead of claiming that something got worse. (The raccoons have a line that fits.)
    expect(ending(w)).toBe(id === 'real-raccoon-flood' ? 'open' : 'left');
  });

  test.each(['real-eighty-dollar-ticket', 'real-professional-courtesy', 'real-raccoon-flood'])(
    '%s: he never goes up to them',
    (id) => expect(play(id, () => ({}), 200).mission.ended).toBe(true),
  );

  test.each(CALLS.filter((id) => id !== 'real-third-time-today'))(
    '%s: he shoots somebody on the first line, and it is called in before it is over',
    (id) => {
      let early = false;
      const w = play(
        id,
        (x, k) => {
          const hurt = x.driver.hp <= 0 || x.driver.state === 'down';
          early ||= hurt && canClear(x) && !calledIn(x);
          return { ...PERSONAS['shoots the suspect']!(x, k), clear: hurt && k % 10 === 0 };
        },
        60,
      );
      expect(w.driver.hp).toBeLessThanOrEqual(0);
      expect(early).toBe(false);
      expect(w.mission.ended).toBe(true);
      expect(calledIn(w)).toBe(true);
    },
  );

  test('Professional Courtesy: he says nothing at all', () => {
    const w = play(
      'real-professional-courtesy',
      () => ({}),
      260,
      (x) => {
        const at = pointAt(x, 'driverStand')!;
        x.officer.pos = { ...at, x: at.x + 0.3 };
      },
    );
    expect(w.mission.endReason).toBe('scene');
  });

  test('Professional Courtesy: the talk is broken up by a drawn gun, and he can still call it done', () => {
    const w = play(
      'real-professional-courtesy',
      (x) => ({ weapon: 1, clear: canClear(x) }),
      60,
      (x) => beside(x, -1.6),
    );
    expect(w.mission.ended).toBe(true);
  });

  test.each([
    ['real-eighty-dollar-ticket', 'out'],
    ['real-ten-dollars-of-regular', 'hands'],
  ] as const)('%s: the same order over and over does not stop the clock', (id, command) => {
    const inc = REAL.incidents.find((i) => i.id === id)!;
    const visits = new Set<string>();
    const w = play(
      id,
      (x, k) => {
        visits.add(x.scene!.node);
        return k % 75 === 5 ? { command } : {};
      },
      120,
      (x) => beside(x, id.includes('ten') ? 2.4 : -1.7),
    );
    expect(inc.scenes![0]!.nodes.length).toBeGreaterThan(5);
    expect(w.mission.ended || visits.size >= 4, [...visits].join(' ')).toBe(true);
  });
});
