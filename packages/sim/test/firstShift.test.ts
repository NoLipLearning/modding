import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import route9Json from '../../../content/levels/route9.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import hoodJson from '../../../content/levels/neighborhood.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import domesticJson from '../../../content/incidents/domestic-3b.json';
import {
  createShift,
  emptyInput,
  FIRST_SHIFT_LENGTH,
  pendingCall,
  shiftWorld,
  stepShift,
  type Shift,
  type ShiftOpts,
} from '../src/index';
import { PERSONALITIES } from '../src/driver/personality';

const cat = buildCatalog([route9Json, apartmentJson, houseJson, hoodJson], [trafficJson, domesticJson]);
const hood = cat.levels.neighborhood!;

const make = (seed: number, extra: Partial<ShiftOpts> = {}): Shift =>
  createShift(hood, { seed, incidents: cat.incidents, ...extra });
const idle = (s: Shift) => shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i));
function untilOffer(s: Shift): number {
  for (let i = 0; i < 30 * 120 && !pendingCall(s); i++) stepShift(s, idle(s));
  return s.t;
}

describe('first shift', () => {
  test('is 15 minutes unless told otherwise; a normal shift is 30', () => {
    expect(make(1, { firstShift: true }).length).toBe(FIRST_SHIFT_LENGTH);
    expect(FIRST_SHIFT_LENGTH).toBe(900);
    expect(make(1).length).toBe(1800);
    expect(make(1, { firstShift: true, length: 120 }).length).toBe(120);
  });

  test('the first call is offered within about 8 to 12 seconds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = make(seed, { firstShift: true });
      expect(s.nextCallAt).toBeGreaterThanOrEqual(8);
      expect(s.nextCallAt).toBeLessThanOrEqual(12);
      const t = untilOffer(s);
      expect(t).toBeLessThan(13);
    }
  });

  test('a normal shift still waits 20 to 40 seconds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = make(seed);
      expect(s.nextCallAt).toBeGreaterThanOrEqual(20);
      expect(s.nextCallAt).toBeLessThanOrEqual(40);
    }
  });

  test('the first call is always the traffic stop, with a funny driver and a clean-enough record', () => {
    const funny = ['chief', 'stoner', 'streamer', 'traveler'];
    for (let seed = 1; seed <= 12; seed++) {
      const s = make(seed, { firstShift: true });
      untilOffer(s);
      const c = pendingCall(s)!;
      expect(c.incidentId).toBe('traffic-stop');
      expect(funny).toContain(c.pinned!.personality);
      expect(PERSONALITIES.some((p) => p.id === c.pinned!.personality)).toBe(true);
      expect(['clean', 'expired', 'suspended']).toContain(c.pinned!.record);
    }
  });

  test('the call that starts has that driver, his record, and no violence', () => {
    const s = make(3, { firstShift: true });
    untilOffer(s);
    const c = pendingCall(s)!;
    // Answer and drive straight to the site.
    stepShift(
      s,
      idle(s).map((x) => ({ ...x, answer: true })),
    );
    shiftWorld(s).officer.pos = { ...c.at };
    stepShift(s, idle(s));
    const w = s.call!;
    expect(w).not.toBeNull();
    expect(w.driver.personality?.id).toBe(c.pinned!.personality);
    expect(w.driver.story?.vars.record).toBe(c.pinned!.record);
    expect(w.driver.intent).toBe('comply');
    expect(w.twists).toEqual([]);
  });

  test('later calls are ordinary again', () => {
    const s = make(2, { firstShift: true });
    untilOffer(s);
    expect(pendingCall(s)!.pinned).toBeDefined();
    s.calls[0]!.state = 'handedOff';
    s.nextCallAt = s.t + 1;
    untilOffer(s);
    expect(s.calls).toHaveLength(2);
    expect(s.calls[1]!.pinned).toBeUndefined();
  });

  test('Sgt. Dozer points the player at the patrol car on the radio', () => {
    const s = make(1, { firstShift: true });
    expect(s.radio[0]).toMatchObject({ who: 'sergeant' });
    expect(s.radio[0]!.text).toContain("Car's right there");
    expect(make(1).radio).toEqual([]);
  });

  test('every shift starts with the officer facing the patrol car', () => {
    for (const first of [false, true]) {
      const s = make(4, { firstShift: first });
      const o = shiftWorld(s).officer;
      const car = shiftWorld(s).cars.find((c) => !c.ai)!;
      const want = Math.atan2(-(car.pos.x - o.pos.x), -(car.pos.z - o.pos.z));
      expect(Math.cos(o.yaw - want)).toBeCloseTo(1, 5);
    }
  });

  test('a normal shift is unchanged by the option existing: same offers as before', () => {
    const a = make(9);
    const b = make(9);
    untilOffer(a);
    untilOffer(b);
    expect(a.calls[0]).toEqual(b.calls[0]);
    expect(a.calls[0]!.pinned).toBeUndefined();
  });
});
