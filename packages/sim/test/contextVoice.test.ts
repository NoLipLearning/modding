import { test, expect } from 'vitest';
import { CATALOG } from './content';
import { createShift, radioFollowup, stepShift, shiftWorld } from '../src/shift';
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
  expect(s.t).toBeGreaterThanOrEqual(1799);
  expect(s.radio.length).toBeLessThan(1000);
}, 480000);
