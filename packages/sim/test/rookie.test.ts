import { describe, expect, test } from 'vitest';
import { buildCatalog, IncidentSchema } from '@ci/shared';
import rideAlong from '../../../content/incidents/ride-along.json';
import route9Json from '../../../content/levels/route9.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import motelJson from '../../../content/levels/motel-room.json';
import lobbyJson from '../../../content/levels/station-lobby.json';
import bankJson from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelJson from '../../../content/levels/cartel-yard.json';
import hoodJson from '../../../content/levels/neighborhood.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import domesticJson from '../../../content/incidents/domestic-3b.json';
import { createShift, PERSONAS, rookieBot, shiftWorld, stepShift } from '../src/index';
import { roadPath } from '../src/rookie';

const cat = buildCatalog(
  [
    route9Json,
    apartmentJson,
    houseJson,
    donutJson,
    motelJson,
    lobbyJson,
    bankJson,
    courthouseJson,
    jailJson,
    cartelJson,
    hoodJson,
  ],
  [trafficJson, domesticJson],
);
const hood = cat.levels.neighborhood!;

describe('the rookie bot (first-hour run)', () => {
  test('plays the ride-along (a guided shift in town) to the end at a reading pace', () => {
    const incident = IncidentSchema.parse(rideAlong);
    const s = createShift(hood, { seed: 7, incidents: cat.incidents, tutorial: incident });
    const bot = rookieBot(3);
    for (let i = 0; i < 30 * 900 && !s.ended; i++) stepShift(s, [bot.input(s, shiftWorld(s))]);
    expect(s.ended).toBe(true);
    // It reads: no player finishes the sergeant's script in under two minutes.
    expect(bot.clock).toBeGreaterThan(120);
  });

  test('answers, drives to and finishes calls on a first shift', () => {
    const s = createShift(hood, { seed: 11, incidents: cat.incidents, firstShift: true, length: 420 });
    const bot = rookieBot(11);
    for (let i = 0; i < 30 * 600 && !s.ended; i++) stepShift(s, [bot.input(s, shiftWorld(s))]);
    expect(s.calls.filter((c) => c.state === 'done').length).toBeGreaterThanOrEqual(1);
    expect(bot.clock).toBeGreaterThan(0);
  }, 60_000);

  test('same seed, same run', () => {
    const run = () => {
      const s = createShift(hood, { seed: 5, incidents: cat.incidents, firstShift: true, length: 200 });
      const bot = rookieBot(5);
      for (let i = 0; i < 30 * 200; i++) stepShift(s, [bot.input(s, shiftWorld(s))]);
      const w = shiftWorld(s);
      return [
        s.calls.map((c) => c.state).join(),
        w.officer.pos.x.toFixed(3),
        w.officer.pos.z.toFixed(3),
      ].join('|');
    };
    expect(run()).toBe(run());
  });

  test('the AI playtesters (B6) all finish the ride-along, each at its own pace', () => {
    const incident = IncidentSchema.parse(rideAlong);
    const took: Record<string, number> = {};
    for (const p of ['impatient', 'green', 'reader'] as const) {
      const s = createShift(hood, { seed: 7, incidents: cat.incidents, tutorial: incident });
      const bot = rookieBot(3, PERSONAS[p]);
      for (let i = 0; i < 30 * 1200 && !s.ended; i++) stepShift(s, [bot.input(s, shiftWorld(s))]);
      expect(s.ended, p).toBe(true);
      took[p] = bot.clock;
    }
    // Skimming is quicker than reading every word.
    expect(took.impatient!).toBeLessThan(took.reader!);
  }, 120_000);

  test('finds a road route across town', () => {
    const path = roadPath(hood, { x: 0, y: 0, z: -80 }, { x: 60, y: 0, z: 60 });
    expect(path.length).toBeGreaterThan(1);
  });
});
