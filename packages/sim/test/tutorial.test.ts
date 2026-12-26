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
import {
  createShift,
  emptyInput,
  rideAlongStep,
  rookieBot,
  shiftWorld,
  stepShift,
  type PlayerInput,
  type Shift,
} from '../src/index';

const incident = IncidentSchema.parse(rideAlong);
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
const mk = () => createShift(hood, { seed: 7, incidents: cat.incidents, tutorial: incident });

function tick(s: Shift, p: Partial<PlayerInput> = {}, n = 1): void {
  for (let i = 0; i < n; i++) stepShift(s, [{ ...emptyInput(shiftWorld(s)), ...p }]);
}
const sec = (x: number) => Math.round(x * 30);

/** Plays the whole ride-along with the bot; returns the step ids in the order they were announced. */
function play(s: Shift): string[] {
  const bot = rookieBot(7);
  const seen: string[] = [];
  for (let i = 0; i < sec(900) && !s.ended; i++) {
    stepShift(s, [bot.input(s, shiftWorld(s))]);
    const id = rideAlongStep(s);
    if (id && seen.at(-1) !== id) seen.push(id);
  }
  return seen;
}

describe('ride-along (a guided shift in town)', () => {
  test('is a valid town incident with a step list', () => {
    expect(incident.level).toBe('neighborhood');
    expect(incident.tutorial!.length).toBeGreaterThan(12);
    expect(new Set(incident.tutorial!.map((s) => s.id)).size).toBe(incident.tutorial!.length);
  });

  test('starts in town on the first step, with no call until the answer step', () => {
    const s = mk();
    tick(s, {}, 3);
    expect(rideAlongStep(s)).toBe('intro');
    expect(s.calls).toHaveLength(0);
    // Nothing moves on by itself past the walk to the car.
    tick(s, {}, sec(60));
    expect(rideAlongStep(s)).toBe('walk');
    expect(s.calls).toHaveLength(0);
  });

  test('holding the skip key does the current step', () => {
    const s = mk();
    tick(s, {}, sec(20));
    expect(rideAlongStep(s)).toBe('walk');
    tick(s, { skipStep: true }, sec(1.2));
    tick(s, {}, sec(8));
    expect(rideAlongStep(s)).not.toBe('walk');
  });

  test('holding skip again and again gets through every step, the walk to the driver included', () => {
    const s = mk();
    const seen: string[] = [];
    for (let k = 0; k < 80 && rideAlongStep(s) && !s.ended; k++) {
      const id = rideAlongStep(s)!;
      if (seen.at(-1) !== id) seen.push(id);
      tick(s, { skipStep: true }, sec(1.2));
      tick(s, {}, sec(4));
    }
    expect(seen).toContain('approach');
    // It got past the walk-up: the steps after it were reached.
    expect(seen.indexOf('approach')).toBeLessThan(seen.length - 1);
    expect(seen).toContain('clear');
  });

  test('teaches the shift loop: answer, car, drive, arrive, then the stop to Code 4', () => {
    const s = mk();
    const seen = play(s);
    for (const id of ['walk', 'answer', 'getIn', 'lights', 'drive', 'approach', 'out', 'cuff', 'clear'])
      expect(seen, id).toContain(id);
    expect(seen.indexOf('answer')).toBeLessThan(seen.indexOf('drive'));
    expect(s.ended).toBe(true);
  });
});
