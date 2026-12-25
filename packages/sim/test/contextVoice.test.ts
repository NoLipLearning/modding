import { test, expect } from 'vitest';
import { CATALOG } from './content';
import {
  createShift,
  noteWhatHappened,
  radioFollowup,
  stepShift,
  shiftWorld,
  type Shift,
} from '../src/shift';
import { restoreShift, shiftHash, shiftSnapshot } from '../src/shiftSnapshot';
import { emptyInput } from '../src/index';
import responses from '../../../content/dialogue/afterCall.json' with { type: 'json' };
const setup = () =>
  createShift(CATALOG.levels.neighborhood!, {
    seed: 48,
    incidents: CATALOG.incidents.filter((i) => !!i.site),
    names: ['Eric', 'Sam'],
    mods: ['rookie'],
    length: 1800,
  });
test('Dale waits for dispatch and yields to emergencies', () => {
  for (const emergency of [true, false]) {
    const s = setup();
    s.t = 12;
    s.nextCallAt = 120;
    s.radio = [];
    s.calls.push({
      n: 1,
      incidentId: 'spin-cycle',
      siteId: 'spin-cycle',
      address: 'Spin Cycle',
      kind: 'Laundry',
      place: 'Spin Cycle',
      at: { x: 900, y: 0, z: 900 },
      seed: 4,
      acceptedAt: 1,
      offeredAt: 0,
      state: 'enRoute',
    });
    radioFollowup(s);
    expect(s.radio[0]?.text).toBe(responses.laundry[0]);
    if (emergency) s.radio.push({ t: 14, who: 'dispatch', text: 'Shots fired!' });
    s.t = 19;
    radioFollowup(s);
    radioFollowup(s);
    expect(s.radio.filter((l) => l.who === 'partner')).toHaveLength(emergency ? 0 : 1);
  }
});
test('two officers can finish a thirty minute patrol with bounded radio chatter', () => {
  const s = setup();
  for (let i = 0; i < 30 * 1810 && !s.ended; i++) {
    const w = shiftWorld(s);
    stepShift(
      s,
      w.officers.map((_, j) => emptyInput(w, j)),
    );
  }
  expect(s.ended).toBe(true);
  expect(s.calls.length).toBeGreaterThan(3);
  // Nobody answered anything, so dispatch sends them home once there is no time for another call.
  expect(s.t).toBeGreaterThanOrEqual(1710);
  expect(s.radio.length).toBeLessThan(1000);
}, 480000);

/** A finished call whose recording had gunfire in it (ChatGPT's co-op repro, Dec 19). */
const shotCall = () =>
  ({
    n: 2,
    incidentId: 'spin-cycle',
    siteId: 'spin-cycle',
    address: 'Spin Cycle',
    kind: 'Laundry',
    place: 'Spin Cycle',
    at: { x: 900, y: 0, z: 900 },
    seed: 4,
    acceptedAt: 1,
    offeredAt: 0,
    startedAt: 2,
    endedAt: 10,
    state: 'done',
    recording: { events: [{ t: 3, type: 'shot', hit: false }] },
  }) as unknown as Shift['calls'][number];

test('a player who joins after a shooting hears the same after-call radio as the host', () => {
  const host = setup();
  host.t = 16;
  host.nextCallAt = 120;
  host.radio = [];
  host.calls = [shotCall()];
  noteWhatHappened(host.calls[0]!);
  const joiner = restoreShift(
    CATALOG.levels.neighborhood!,
    CATALOG.incidents.filter((i) => !!i.site),
    shiftSnapshot(host),
  );
  radioFollowup(host);
  radioFollowup(joiner);
  expect(host.radio.at(-1)?.text).toBe(responses.shots[0]);
  expect(joiner.radio.at(-1)?.text).toBe(host.radio.at(-1)?.text);
});

test('the co-op sync check notices when two players heard different radio', () => {
  const a = setup();
  const b = setup();
  a.radio.push({ t: 1, who: 'dispatch', text: responses.shots[0]! });
  b.radio.push({ t: 1, who: 'dispatch', text: responses.peace[0]! });
  expect(shiftHash(a)).not.toBe(shiftHash(b));
});

test('Dale holds his joke when shots are fired on the drive (officer radio or gunfire)', () => {
  for (const kind of ['cmd', 'shot'] as const) {
    const s = setup();
    s.t = 12;
    s.nextCallAt = 120;
    s.radio = [];
    s.calls.push({ ...shotCall(), state: 'enRoute', endedAt: undefined, recording: undefined });
    radioFollowup(s);
    expect(s.radio[0]?.text).toBe(responses.laundry[0]);
    s.patrol.events.push(
      kind === 'cmd'
        ? { t: s.patrol.t, type: 'cmd', id: 'shotsFired', text: 'Unit 12, shots fired! Shots fired!' }
        : ({ t: s.patrol.t, type: 'shot', hit: false } as never),
    );
    s.t = 19;
    radioFollowup(s);
    radioFollowup(s);
    expect(s.radio.filter((l) => l.who === 'partner')).toHaveLength(0);
  }
});
