import { expect, test } from 'vitest';
import { setOfficerAway } from '../src/index';
import { busyBot, shadowed, twoOnCall } from './coopNew';

/** The Real Calls that `coopNew` does not play: all of them can be started in a room. */
for (const id of ['real-in-use', 'real-professional-courtesy', 'real-third-time-today'])
  test(`${id}: two players, three copies stay the same, through rebuilds and a drop-out`, () => {
    const r = shadowed(twoOnCall(id, 2), 45, busyBot(2), {
      each: (_w, tick, all) => {
        if (tick === 300) all((x) => setOfficerAway(x, 1, true));
        if (tick === 700) all((x) => setOfficerAway(x, 1, false));
      },
    });
    expect(r.rebuilt).toBeGreaterThan(3);
  }, 120_000);
