import { describe, expect, test } from 'vitest';
import type { TimeOfDay } from '@ci/shared';
import { CATALOG } from './content';
import {
  BIG_CALLS,
  createShift,
  EASY_CALLS,
  emptyInput,
  endMission,
  HOME_LINE,
  LONG_SHIFT_LENGTH,
  shiftWorld,
  stationAt,
  stepShift,
  type Shift,
} from '../src/index';

// Eric, Dec 25: "Easy. Build up. Rest. Big one. Video." and no dead last minute.
const hood = CATALOG.levels.neighborhood!;
const incidents = Object.values(CATALOG.incidents).filter((i) => !i.tutorial && !i.case);
const step = (s: Shift, answer = false) =>
  stepShift(
    s,
    shiftWorld(s).officers.map((_o, i) => ({
      ...emptyInput(shiftWorld(s), i),
      ...(answer ? { answer: true } : {}),
    })),
  );

/** Plays a shift the quick way: a 50 second drive and a 100 second scene for every call. */
function play(seed: number, time: TimeOfDay, length?: number, onHome?: (s: Shift) => boolean): Shift {
  const s = createShift(hood, { seed, incidents, time, ...(length ? { length } : {}) });
  s.nextOnViewAt = Infinity;
  for (let k = 0; k < 30 * 60 * 20 && !s.ended; k++) {
    const c = s.calls.at(-1);
    if (s.call && c) {
      s.t += 100;
      endMission(s.call, 0, 'cleared');
      s.call.mission.endAt = s.call.t;
      step(s);
    } else if (c?.state === 'offered') step(s, true);
    else if (c?.state === 'enRoute' && c.pursuit) {
      s.t += 80;
      s.patrol.pursuit!.phase = 'over';
      step(s);
    } else if (c?.state === 'enRoute') {
      s.t += 50;
      s.patrol.officers[0]!.pos = { ...c.at };
      step(s);
    } else step(s, !!s.home && !!onHome?.(s));
  }
  return s;
}

describe('the shape of a shift', () => {
  test.each(['day', 'dusk', 'night'] as const)(
    'easy first, one big one last, then home (%s)',
    (time) => {
      for (let seed = 1; seed <= 3; seed++) {
        const s = play(seed, time);
        const note = `${time} ${seed}: ${s.calls.map((c) => c.incidentId).join(', ')}`;
        expect(s.ended, note).toBe(true);
        expect(EASY_CALLS.has(s.calls[0]!.incidentId), note).toBe(true);
        const big = s.calls.findIndex((c) => c.big);
        expect(big, note).toBeGreaterThanOrEqual(2);
        expect(BIG_CALLS.has(s.calls[big]!.incidentId) || s.calls[big]!.pursuit, note).toBe(true);
        for (const c of s.calls.slice(0, big)) expect(BIG_CALLS.has(c.incidentId), note).toBe(false);
        // Only the wreck the runaway left can still follow it.
        expect(
          s.calls.slice(big + 1).every((c) => c.incidentId.startsWith('aftermath')),
          note,
        ).toBe(true);
        // The quiet before it.
        const rest = s.calls[big]!.offeredAt - s.calls[big - 1]!.endedAt!;
        expect(rest, note).toBeGreaterThan(14);
        expect(rest, note).toBeLessThan(47);
        // About a quarter of an hour, and no waiting for the clock.
        expect(s.t, note).toBeGreaterThan(10 * 60);
        expect(s.t, note).toBeLessThan(17 * 60);
        expect(s.t - s.calls.at(-1)!.endedAt!, note).toBeLessThan(90);
        expect(
          s.radio.filter((r) => r.text === HOME_LINE),
          note,
        ).toHaveLength(1);
      }
    },
    60000,
  );

  test('back at the station, or signing off on the radio, ends it at once', () => {
    const driven = play(3, 'dusk', undefined, (s) => {
      s.patrol.officers[0]!.pos = { ...stationAt(s) };
      return false;
    });
    const radioed = play(3, 'dusk', undefined, () => true);
    for (const s of [driven, radioed]) {
      expect(s.endReason).toBe('End of shift.');
      expect(s.t - s.calls.at(-1)!.endedAt!).toBeLessThan(13);
    }
  });

  test('the long shift is still there: thirty minutes, more calls, the big one last', () => {
    const s = play(4, 'dusk', LONG_SHIFT_LENGTH);
    expect(s.t).toBeGreaterThan(22 * 60);
    expect(s.calls.length).toBeGreaterThan(play(4, 'dusk').calls.length + 2);
    expect(s.calls.filter((c) => c.big)).toHaveLength(1);
  });
});

// Before this check a night shift opened with the same traffic stop more than half the time and ended with the
// same shootout in 28 of 40: one had the most places in town, the other the least visited part of it.
test.each(['day', 'dusk', 'night'] as const)('shifts do not all start and end the same (%s)', (time) => {
  const first = new Map<string, number>();
  const last = new Map<string, number>();
  const all = Object.values(CATALOG.incidents).filter((i) => !i.tutorial);
  for (let k = 0; k < 40; k++) {
    const s = createShift(hood, { seed: (k * 2654435761) >>> 0, incidents: all, time });
    s.nextOnViewAt = Infinity;
    for (const at of [0, 5, 10, 560]) {
      s.t = Math.max(s.t, at);
      s.nextCallAt = s.t;
      const had = s.calls.length;
      for (let i = 0; i < 9 && s.calls.length === had; i++) step(s);
      const c = s.calls.at(-1)!;
      c.state = 'done';
      c.endedAt = s.t;
    }
    const count = (m: Map<string, number>, id: string) => m.set(id, (m.get(id) ?? 0) + 1);
    count(first, s.calls[0]!.incidentId);
    if (!s.calls.at(-1)!.pursuit) count(last, s.calls.at(-1)!.incidentId);
  }
  expect(first.size).toBeGreaterThanOrEqual(8);
  expect(Math.max(...first.values()), JSON.stringify([...first])).toBeLessThanOrEqual(14);
  expect(last.size).toBeGreaterThanOrEqual(3);
  expect(Math.max(...last.values()), JSON.stringify([...last])).toBeLessThanOrEqual(14);
});
