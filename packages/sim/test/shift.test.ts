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
import shopJson from '../../../content/incidents/shoplifter.json';
import crisisJson from '../../../content/incidents/person-in-crisis.json';
import welfareJson from '../../../content/incidents/welfare-check.json';
import {
  createShift,
  createWorld,
  step,
  emptyInput,
  endMission,
  fromWire,
  pendingCall,
  shiftWorld,
  stepShift,
  toWire,
  OFFER_FOR,
  EN_ROUTE_FOR,
  restoreShift,
  shiftSnapshot,
  BANTER_EVERY,
  banterLine,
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

function shift(seed = 5, names?: string[]): Shift {
  return createShift(hood, {
    seed,
    incidents: cat.incidents,
    length: 600,
    time: 'night',
    ...(names ? { names } : {}),
  });
}
const idle = (s: Shift): PlayerInput[] => shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i));
function run(s: Shift, seconds: number, input: (s: Shift) => PlayerInput[] = idle): void {
  for (let i = 0; i < Math.round(seconds * 30); i++) stepShift(s, input(s));
}
function untilOffer(s: Shift): void {
  for (let i = 0; i < 30 * 120 && !pendingCall(s); i++) stepShift(s, idle(s));
  expect(pendingCall(s)?.state).toBe('offered');
}
/** Answers the radio for one tick. */
function answer(s: Shift): void {
  stepShift(
    s,
    idle(s).map((x) => ({ ...x, answer: true })),
  );
}

describe('patrol shift', () => {
  test('starts on a quiet patrol world: nobody about, no objectives, only the last few frames kept', () => {
    const s = shift();
    const w = shiftWorld(s);
    expect(w.opts.patrol).toBe(true);
    expect(w.site).toBeNull();
    expect(w.civilians).toEqual([]);
    expect(w.mission.objectives).toEqual([]);
    expect(w.officer.pos).toEqual(hood.points.playerStart);
    run(s, 5);
    expect(w.frames.length).toBeLessThanOrEqual(8);
    expect(w.frames.at(-1)!.cars!.filter((c) => c.police)).toHaveLength(1);
    expect(w.mission.ended).toBe(false);
  });

  test('dispatch offers a call at a site that fits it, and gives it away if nobody answers', () => {
    const s = shift();
    untilOffer(s);
    const c = pendingCall(s)!;
    const site = hood.sites!.find((x) => x.id === c.siteId)!;
    const inc = cat.incidents.find((i) => i.id === c.incidentId)!;
    expect(site.kinds).toContain(inc.site.kind);
    expect(s.radio.at(-1)!.text).toContain(c.address);
    run(s, OFFER_FOR / 2 + 1);
    expect(s.radio.at(-1)!.text).toMatch(/do you copy/);
    run(s, OFFER_FOR / 2 + 1);
    expect(c.state).toBe('handedOff');
    // Another radio line (an on-view event) can land in the same moment, so look at the last few.
    expect(s.radio.slice(-3).some((r) => /Unit 14/.test(r.text))).toBe(true);
  });

  test('answer, go there, and the call runs at its site; when it ends you are back on patrol with a grade', () => {
    const s = shift(9);
    untilOffer(s);
    const c = pendingCall(s)!;
    answer(s);
    expect(c.state).toBe('enRoute');
    // Get there (teleport stands in for driving until the patrol car exists).
    const o = s.patrol.officers[0]!;
    o.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
    o.ammo = 9;
    stepShift(s, idle(s));
    expect(c.state).toBe('onScene');
    const w = shiftWorld(s);
    expect(w).not.toBe(s.patrol);
    expect(w.site!.id).toBe(c.siteId);
    // Your own position carries in, except at a roadside stop, which starts behind its stopped car.
    const roadside =
      c.siteId.startsWith('main-st-s') || c.siteId.startsWith('main-st-n') || c.siteId === 'birch-ave';
    expect(w.officer.pos.x).toBeCloseTo(roadside ? c.at.x : c.at.x + 3);
    expect(w.officer.ammo).toBe(9);
    run(s, 3);
    endMission(w, 0, 'Test over.');
    run(s, 0.5);
    expect(c.state).toBe('done');
    expect(c.result!.grade).toMatch(/^[SABCDF]$/);
    // Code 4 on patrol: IA's verdict and the cover story are ready the moment the call ends.
    expect(c.result!.ia!.consequence).toBeTruthy();
    expect(c.result!.ia!.cover!.length).toBeGreaterThan(10);
    expect(c.recording!.siteId).toBe(c.siteId);
    expect(shiftWorld(s)).toBe(s.patrol);
    expect(s.patrol.officers[0]!.ammo).toBe(9);
    expect(s.radio.at(-1)!.text).toContain('clear');
  });

  test('somebody at the next call has heard about it, until it has been brought up', () => {
    const s = shift(9);
    const next = () => {
      untilOffer(s);
      const c = pendingCall(s)!;
      answer(s);
      s.patrol.officers[0]!.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
      stepShift(s, idle(s));
      return { c, w: shiftWorld(s) };
    };
    const over = (w: ReturnType<typeof shiftWorld>) => (endMission(w, 0, 'Test over.'), run(s, 0.5));
    const one = next();
    expect(one.w.opts.heardOf).toBeUndefined();
    one.w.events.push({ t: one.w.t, type: 'tased' });
    over(one.w);
    const two = next();
    expect(two.w.opts.heardOf).toEqual({ deed: 'tased', call: one.c.incidentId, n: one.c.n });
    // He never got to it: it is still news at the next one. Once said, it is not.
    over(two.w);
    const three = next();
    expect(three.w.opts.heardOf).toEqual(two.w.opts.heardOf);
    three.w.scene!.heard = {};
    over(three.w);
    expect(one.c.broughtUp).toBe(true);
  });

  test('two stops alike: the one that was brought up is done, not the other', () => {
    const s = shift(9);
    const next = () => {
      untilOffer(s);
      const c = pendingCall(s)!;
      answer(s);
      s.patrol.officers[0]!.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
      stepShift(s, idle(s));
      return { c, w: shiftWorld(s) };
    };
    const over = (w: ReturnType<typeof shiftWorld>) => (endMission(w, 0, 'Test over.'), run(s, 0.5));
    const quiet = next();
    over(quiet.w);
    const loud = next();
    loud.w.events.push({ t: loud.w.t, type: 'tased' });
    over(loud.w);
    // Stops the player makes himself are all "traffic-stop".
    quiet.c.incidentId = loud.c.incidentId;
    const last = next();
    last.w.scene!.heard = {};
    over(last.w);
    expect(loud.c.broughtUp).toBe(true);
    expect(quiet.c.broughtUp).toBeUndefined();
  });

  test('backup called on a shift call comes, and stays behind when you clear', () => {
    const s = shift(9);
    untilOffer(s);
    const c = pendingCall(s)!;
    answer(s);
    const o = s.patrol.officers[0]!;
    o.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
    stepShift(s, idle(s));
    const w = shiftWorld(s);
    stepShift(s, [{ ...idle(s)[0]!, command: 'backup' }]);
    run(s, 25);
    expect(w.officers.some((x) => x.ai)).toBe(true);
    endMission(w, 0, 'Test over.');
    run(s, 0.5);
    expect(c.state).toBe('done');
    expect(s.patrol.officers).toHaveLength(1);
    expect(s.patrol.cars.some((car) => car.id === 'backup')).toBe(false);
  });

  test('the shift ends on time and no new call comes near the end', () => {
    const s = createShift(hood, { seed: 3, incidents: cat.incidents, length: 120 });
    run(s, 125);
    expect(s.ended).toBe(true);
    expect(s.endReason).toBe('End of shift.');
    for (const c of s.calls) expect(c.offeredAt).toBeLessThan(120 - 90 + 1e-6);
  });

  test('an unreachable call is reassigned after a while, and cancelled when the shift ends', () => {
    const s = shift(9);
    untilOffer(s);
    const c = pendingCall(s)!;
    answer(s);
    run(s, EN_ROUTE_FOR + 1);
    expect(c.state).toBe('handedOff');
    // Another radio line (an on-view event) can land in the same moment, so look at the last few.
    expect(s.radio.slice(-3).some((r) => /Unit 14/.test(r.text))).toBe(true);
    expect(s.ended).toBe(false);
    const e = createShift(hood, { seed: 9, incidents: cat.incidents, length: 200 });
    untilOffer(e);
    const ec = pendingCall(e)!;
    answer(e);
    run(e, 200 - e.t + 1);
    expect(ec.state).toBe('handedOff');
    expect(e.ended).toBe(true);
    expect(e.radio.at(-2)!.text).toMatch(/disregard, Unit 14 will handle\. End of shift/);
  });

  test('the same seed and inputs give the same shift', () => {
    const a = shift(21);
    const b = shift(21);
    run(a, 200);
    run(b, 200);
    expect(a.calls.map((c) => [c.incidentId, c.siteId, c.seed, c.state])).toEqual(
      b.calls.map((c) => [c.incidentId, c.siteId, c.seed, c.state]),
    );
  });

  test('co-op: every officer goes into the call and comes back out', () => {
    const s = shift(9, ['Ana', 'Ben']);
    expect(s.patrol.officers.map((o) => o.name)).toEqual(['Ana', 'Ben']);
    untilOffer(s);
    const c = pendingCall(s)!;
    // Either player can answer.
    stepShift(
      s,
      idle(s).map((x, i) => (i === 1 ? { ...x, answer: true } : x)),
    );
    expect(c.state).toBe('enRoute');
    s.patrol.officers[1]!.pos = { x: c.at.x, y: 0, z: c.at.z + 2 };
    stepShift(s, idle(s));
    const w = shiftWorld(s);
    expect(w.officers.map((o) => o.name)).toEqual(['Ana', 'Ben']);
    const roadside = w.cars.length === 0;
    if (!roadside) expect(w.officers[1]!.pos.z).toBeCloseTo(c.at.z + 2);
  });

  test('answering travels over the wire', () => {
    expect(fromWire(toWire({ ...emptyInput(shiftWorld(shift())), answer: true })).answer).toBe(true);
  });
});

describe('arriving on a shift call', () => {
  test('dispatch briefs you within a second of arrival; a single call keeps its own timing', () => {
    const first = (w: ReturnType<typeof shiftWorld>) => w.events.find((e) => e.type === 'radio');
    for (const seed of [3, 4, 9]) {
      const s = shift(seed);
      untilOffer(s);
      const c = pendingCall(s)!;
      answer(s);
      s.patrol.officers[0]!.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
      stepShift(s, idle(s));
      const w = s.call!;
      run(s, 2);
      const line = first(w);
      expect(line, `${c.incidentId} briefs on arrival`).toBeDefined();
      expect(line!.t).toBeLessThanOrEqual(1);
    }
    // The same incident as a stand-alone call still opens at the script's own time.
    const w = createWorld(
      hood,
      cat.incidents.find((i) => i.id === 'traffic-stop')!,
      {
        seed: 1,
        driverMode: 'comply',
      },
    );
    for (let i = 0; i < 30 * 3; i++) step(w, emptyInput(w));
    expect(w.events.find((e) => e.type === 'radio')!.t).toBeGreaterThan(1);
  });
});

describe('day shifts (town step 14)', () => {
  // Calls for every time: night (traffic stop), dusk and night (domestic, welfare), day (shoplifter, crisis).
  const all = buildCatalog(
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
    [trafficJson, domesticJson, shopJson, crisisJson, welfareJson],
  );
  const idle = (s: Shift): PlayerInput[] =>
    shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i));
  test('shifts from different seeds come at all three times, about half at night', () => {
    const seen = { day: 0, dusk: 0, night: 0 };
    for (let seed = 1; seed <= 200; seed++)
      seen[createShift(hood, { seed, incidents: cat.incidents, length: 60 }).time]++;
    expect(seen.day).toBeGreaterThan(20);
    expect(seen.dusk).toBeGreaterThan(20);
    expect(seen.night).toBeGreaterThan(70);
    expect(seen.night).toBeLessThan(130);
  });

  test('the time is fixed by the seed (co-op players share it), and Full Moon and a first shift keep it at night', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const a = createShift(hood, { seed, incidents: cat.incidents, length: 60 });
      const b = createShift(hood, { seed, incidents: cat.incidents, length: 60, names: ['A', 'B'] });
      expect(b.time).toBe(a.time);
      expect(restoreShift(hood, cat.incidents, shiftSnapshot(a)).time).toBe(a.time);
      expect(createShift(hood, { seed, incidents: cat.incidents, length: 60, mods: ['fullMoon'] }).time).toBe(
        'night',
      );
      expect(createShift(hood, { seed, incidents: cat.incidents, length: 60, firstShift: true }).time).toBe(
        'night',
      );
    }
  });

  test('dispatch only sends calls that fit the time, and a day shift is busier on the street', () => {
    for (const time of ['day', 'dusk', 'night'] as const) {
      const s = createShift(hood, { seed: 5, incidents: all.incidents, length: 3600, time });
      for (let i = 0; i < 30 * 60 * 25 && s.calls.length < 6; i++) {
        stepShift(s, idle(s));
        const c = s.calls.at(-1);
        if (c?.state === 'offered') c.state = 'handedOff';
      }
      expect(s.calls.length).toBeGreaterThan(2);
      for (const c of s.calls) {
        const inc = all.incidents.find((x) => x.id === c.incidentId)!;
        expect(!inc.when || inc.when.includes(time), `${c.incidentId} at ${time}`).toBe(true);
      }
    }
    const day = createShift(hood, { seed: 5, incidents: cat.incidents, length: 60, time: 'day' });
    const night = createShift(hood, { seed: 5, incidents: cat.incidents, length: 60, time: 'night' });
    expect(day.patrol.walkers.length).toBeGreaterThan(night.patrol.walkers.length);
  });

  test('no radio line says "tonight" on a day shift', () => {
    let heard = 0;
    for (let seed = 0; seed < 400; seed++)
      for (let t = 0; t < BANTER_EVERY * 3; t += 1) {
        const line = banterLine(seed, t, 1, 'day');
        if (!line) continue;
        heard++;
        expect(line).not.toMatch(/tonight|last night/i);
      }
    expect(heard).toBeGreaterThan(500);
  });

  describe('leaving an open call', () => {
    test('dispatch says the call is still open and how to close it', () => {
      const s = shift(9);
      untilOffer(s);
      const c = pendingCall(s)!;
      answer(s);
      s.patrol.officers[0]!.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
      stepShift(s, idle(s));
      expect(c.state).toBe('onScene');
      const w = shiftWorld(s);
      const open = () => s.radio.filter((r) => /is still open/.test(r.text)).length;
      run(s, 40);
      expect(open()).toBe(0);
      // Wander off to the far corner of the map and stay there.
      const b = w.level.bounds;
      const far = [b.minX + 5, b.maxX - 5]
        .flatMap((x) => [b.minZ + 5, b.maxZ - 5].map((z) => ({ x, y: 0, z })))
        .sort((p, q) => Math.hypot(q.x - c.at.x, q.z - c.at.z) - Math.hypot(p.x - c.at.x, p.z - c.at.z))[0]!;
      const hold = (sec: number) => {
        for (let k = 0; k < sec * 30 && c.state === 'onScene'; k++) {
          w.officer.pos = { ...far };
          stepShift(s, idle(s));
        }
      };
      hold(35);
      expect(open()).toBe(1);
      expect(s.radio.find((r) => /is still open/.test(r.text))!.text).toContain(c.address);
      hold(65);
      expect(open()).toBe(2);
    });
  });
});
