import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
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
  addShiftOfficer,
  applyShiftTick,
  createShift,
  emptyInput,
  fromWire,
  restoreShift,
  shiftHash,
  shiftSnapshot,
  shiftWorld,
  stepShift,
  toWire,
  type PlayerInput,
  type Shift,
} from '../src/index';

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

const inputs = (s: Shift, k: number): PlayerInput[] =>
  shiftWorld(s).officers.map((_o, i) => ({
    ...emptyInput(shiftWorld(s), i),
    move: { x: Math.sin(k * 0.05 + i), z: 1 },
    yaw: k * 0.01,
    answer: k % 200 === 0,
  }));
/** A JSON round trip, as over the wire. */
const copy = (s: Shift) => restoreShift(hood, cat.incidents, JSON.parse(JSON.stringify(shiftSnapshot(s))));

describe('co-op shift', () => {
  test('a restored shift steps exactly like the original, on patrol and on a call', () => {
    const a = createShift(hood, { seed: 21, incidents: cat.incidents, names: ['Eric', 'Sam'], length: 900 });
    a.nextCallAt = 5;
    let k = 0;
    for (; k < 30 * 8; k++) stepShift(a, inputs(a, k));
    const b = copy(a);
    expect(shiftHash(b)).toBe(shiftHash(a));
    for (let j = 0; j < 30 * 6; j++, k++) {
      stepShift(a, inputs(a, k));
      stepShift(b, inputs(b, k));
    }
    expect(shiftHash(b)).toBe(shiftHash(a));
    // Drive to the call (both copies), then copy again mid-call.
    const c = a.calls.find((x) => x.state === 'enRoute');
    expect(c).toBeTruthy();
    for (const s of [a, b]) s.patrol.officers[0]!.pos = { ...c!.at };
    stepShift(a, inputs(a, k));
    stepShift(b, inputs(b, k++));
    expect(a.call).not.toBeNull();
    const d = copy(a);
    for (let j = 0; j < 30 * 10; j++, k++) {
      stepShift(a, inputs(a, k));
      stepShift(b, inputs(b, k));
      stepShift(d, inputs(d, k));
    }
    expect(shiftHash(b)).toBe(shiftHash(a));
    expect(shiftHash(d)).toBe(shiftHash(a));
    expect(d.calls.map((x) => x.state)).toEqual(a.calls.map((x) => x.state));
  });

  test('a player joining mid-shift gets an officer on patrol and on the call', () => {
    const a = createShift(hood, { seed: 22, incidents: cat.incidents, length: 900 });
    a.nextCallAt = 1;
    for (let k = 0; k < 60; k++) stepShift(a, inputs(a, k));
    const c = a.calls[0]!;
    stepShift(a, inputs(a, 0)); // answers (k % 200 === 0)
    a.patrol.officers[0]!.pos = { ...c.at };
    stepShift(a, inputs(a, 1));
    expect(a.call).not.toBeNull();
    const b = copy(a);
    expect(addShiftOfficer(a, 'Sam')).toBe(1);
    expect(a.patrol.officers.length).toBe(2);
    expect(a.call!.officers.length).toBe(2);
    // Both step from the same wire inputs, as the server and a client do.
    const wire = inputs(a, 5).map(toWire);
    stepShift(a, wire.map(fromWire));
    const tick = { t: 'tick' as const, tick: 0, acks: [], joins: ['Sam'], inputs: wire };
    expect(applyShiftTick(b, { ...tick, hash: shiftHash(a) })).toBe(true);
  });
});
