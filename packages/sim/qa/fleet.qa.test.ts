import { describe, expect, test } from 'vitest';
import {
  ALREADY,
  AMMO_INSIDE,
  carPoint,
  commandEnabled,
  createShift,
  createWorld,
  emptyInput,
  fleetCar,
  pendingCall,
  radioFor,
  restoreShift,
  shiftHash,
  shiftSnapshot,
  shiftWorld,
  stateHash,
  stepAll,
  stepShift,
  WEAR_BAD,
  type PlayerInput,
  type Shift,
  type World,
} from '../src';
import { CATALOG } from '../test/content';
import { findPath } from '../src/nav';
import { shadowed, twoOnCall } from './coopNew';

/** Ammo and cruiser repairs by radio (Eric, Dec 23): fleet services' drone, on patrol and on a call. */
const hood = CATALOG.levels.neighborhood!;
const patrol = (seed = 3): Shift => {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1800, time: 'night' });
  s.nextCallAt = s.nextOnViewAt = 1e9;
  s.patrol.cars = s.patrol.cars.filter((c) => !c.ai);
  s.patrol.walkers = [];
  return s;
};
const go = (s: Shift, secs: number, input: Partial<PlayerInput> = {}, until = () => false) => {
  for (let i = 0; i < secs * 30 && !until(); i++) {
    const w = shiftWorld(s);
    stepShift(
      s,
      w.officers.map((_o, k) => ({
        ...emptyInput(w, k),
        ...(k === 0 && (i === 0 || input.move) ? input : {}),
      })),
    );
  }
  return until();
};
const said = (w: World, text: string) => w.events.filter((e) => e.type === 'radio' && e.text === text).length;
const did = (w: World, type: string) => w.events.filter((e) => e.type === type).length;
const spend = (w: World, oi = 0) => {
  const o = w.officers[oi]!;
  Object.assign(o, { ammo: 2, mags: 0, taserSpares: 0, pepper: 0 });
  o.longGun = { id: 'shotgun', mag: 1, spare: 0 };
};
/** Walks an officer straight onto the crate. */
const toCrate = (w: World, oi = 0) => (w.officers[oi]!.pos = { ...w.fleet!.crate!.pos });

describe('more ammo by radio', () => {
  test('between calls: it flies in, sets a crate down within reach, and walking up fills everything', () => {
    const s = patrol();
    const w = s.patrol;
    // On the pavement outside the station. (Asked for indoors, the crate waits outside: qa/station.qa.test.ts.)
    w.officer.pos = { ...w.officer.pos, x: 8.6 };
    spend(w);
    expect(radioFor(w)).toEqual(['ems', 'ammo', 'repair']);
    go(s, 1, { command: 'ammo' });
    expect(go(s, 25, {}, () => did(w, 'crateDown') > 0)).toBe(true);
    const c = w.fleet!.crate!.pos;
    expect(Math.hypot(c.x - w.officer.pos.x, c.z - w.officer.pos.z)).toBeLessThan(6);
    toCrate(w);
    go(s, 0.1);
    const eq = w.equipment;
    expect(w.officer).toMatchObject({
      mags: eq.pistol.mags,
      taserSpares: eq.taser.spareCartridges,
      pepper: eq.pepper.charges,
    });
    expect(w.officer.longGun!.spare).toBe(eq.shotgun!.spareShells);
    // It goes home, and it can be asked again as often as they like.
    expect(go(s, 10, {}, () => !w.fleet?.jobs.length)).toBe(true);
    for (let n = 2; n <= 5; n++) {
      spend(w);
      go(s, 1, { command: 'ammo' });
      expect(
        go(s, 25, {}, () => did(w, 'crateDown') === n),
        `time ${n}`,
      ).toBe(true);
      toCrate(w);
      go(s, 6);
      expect(w.officer.mags, `time ${n}`).toBe(eq.pistol.mags);
    }
  });

  test('every other radio call still does nothing between calls', () => {
    const s = patrol();
    for (const command of ['backup', 'shotsFired', 'hands'] as const) go(s, 2, { command });
    expect(did(s.patrol, 'cmd')).toBe(0);
  });

  test('asked twice there is still one drone, and it chases a moving car until it stops', () => {
    const s = patrol();
    const w = s.patrol;
    const car = w.cars[0]!;
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    go(s, 0.1, { interact: true });
    expect(w.officer.seated).toBe(true);
    spend(w);
    go(s, 2, { command: 'ammo' });
    go(s, 4, { command: 'ammo' });
    expect(said(w, ALREADY)).toBe(1);
    expect(w.fleet!.jobs).toHaveLength(1);
    // Held at a steady roll, whatever is in the way.
    for (let i = 0; i < 30 * 14; i++) {
      car.speed = 6;
      go(s, 1 / 30);
    }
    expect(did(w, 'crateDown')).toBe(0);
    expect(w.fleet!.jobs[0]!.phase).toBe('fly');
    car.speed = 0;
    expect(go(s, 12, {}, () => did(w, 'ammoTaken') > 0)).toBe(true);
    expect(w.officer.mags).toBe(w.equipment.pistol.mags);
  });

  test('on every ordinary call: it arrives somewhere they can walk to, indoors too', () => {
    let seen = 0;
    const places = new Set<string>();
    for (const inc of CATALOG.incidents) {
      const w = createWorld(CATALOG.levels[inc.level]!, inc, {
        seed: 5,
        driverMode: 'comply',
        twists: 'none',
      });
      const offered = radioFor(w).includes('ammo');
      expect(offered, inc.id).toBe(
        !(inc.real || inc.serious || inc.tutorial || CATALOG.levels[inc.level]!.terrain),
      );
      if (!offered) continue;
      seen++;
      // One of each place is enough to fly: the way in is the place's, not the call's.
      const place = `${inc.level}:${inc.site?.kind ?? ''}`;
      if (places.has(place)) continue;
      places.add(place);
      const step = (x: Partial<PlayerInput> = {}) => stepAll(w, [{ ...emptyInput(w), ...x }]);
      // Asked for straight away, before anything has happened (at the data center: once they are on the roof).
      while (w.swarm?.phase === 'open') step();
      w.mission.cmdReadyAt = 0;
      const o = w.officer;
      step({ command: 'ammo' });
      expect(w.fleet, inc.id).toBeDefined();
      for (let i = 0; i < 30 * 30 && !w.fleet?.crate && !w.mission.ended; i++) step();
      if (w.mission.ended) continue;
      expect(w.fleet?.crate, inc.id).toBeDefined();
      const c = w.fleet!.crate!.pos;
      expect(Math.hypot(c.x - o.pos.x, c.z - o.pos.z), inc.id).toBeLessThan(26);
      const end = findPath(w.level, o.pos, c)?.at(-1);
      expect(end && Math.hypot(end.x - c.x, end.z - c.z), inc.id).toBeLessThan(1);
      // On a floor, not out in the nothing behind the apartment's walls.
      if (inc.level === 'apartment') expect(c.z, inc.id).toBeLessThan(0);
    }
    expect(seen).toBeGreaterThan(30);
  }, 60_000);

  test('inside a house it is left outside, and they are told', () => {
    const s = patrol();
    const w = s.patrol;
    const room = w.level.interior!.rooms[0]!;
    const q = room.areas[0]!;
    w.officer.pos = { x: (q.minX + q.maxX) / 2, y: 0, z: (q.minZ + q.maxZ) / 2 };
    go(s, 1, { command: 'ammo' });
    expect(go(s, 25, {}, () => did(w, 'crateDown') > 0)).toBe(true);
    const c = w.fleet!.crate!.pos;
    expect(c.x > q.minX && c.x < q.maxX && c.z > q.minZ && c.z < q.maxZ).toBe(false);
    go(s, 5);
    expect(said(w, AMMO_INSIDE)).toBe(1);
  });
});

describe('cruiser repairs by radio', () => {
  test('hard crashes wear it down: it smokes, then it is slower, and it never stops', () => {
    const s = patrol();
    const w = s.patrol;
    const car = w.cars[0]!;
    expect(car.wear).toBeUndefined();
    car.wear = 1;
    car.pos = { x: 0, y: 0, z: 0 };
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    go(s, 0.1, { interact: true });
    let top = 0;
    for (let i = 0; i < 30 * 4; i++) {
      // On the spot, so nothing is in the way.
      car.pos = { x: 0, y: 0, z: 0 };
      go(s, 1 / 30, { move: { x: 0, z: 1 } });
      top = Math.max(top, car.speed);
    }
    expect(top).toBeGreaterThan(14);
    expect(top).toBeLessThan(18);
  });

  test('it waits for the car to stop, fixes tyres and all, and goes home', () => {
    const s = patrol();
    const w = s.patrol;
    const car = fleetCar(w)!;
    for (let n = 1; n <= 4; n++) {
      car.wear = WEAR_BAD + 0.1;
      car.flats = 0b0101;
      go(s, 1, { command: 'repair' });
      expect(
        go(s, 25, {}, () => did(w, 'cruiserFixed') === n),
        `time ${n}`,
      ).toBe(true);
      expect(car.wear).toBeUndefined();
      expect(car.flats).toBeUndefined();
      go(s, 6);
      expect(w.fleet).toBeUndefined();
    }
    expect(did(w, 'tyresFixed')).toBe(0);
  });

  test('no cruiser, nothing to ask for', () => {
    const s = patrol();
    s.patrol.cars = [];
    expect(radioFor(s.patrol)).toEqual(['ems', 'ammo']);
    expect(commandEnabled(s.patrol, 'repair')).toBe(false);
  });
});

describe('a call starts or ends while it is on its way', () => {
  test('it turns up at the call, and afterwards the car keeps its wear', () => {
    const s = createShift(hood, {
      seed: 9,
      incidents: CATALOG.incidents.filter((i) => i.id === 'welfare-check'),
      length: 1800,
      time: 'night',
    });
    go(s, 200, {}, () => pendingCall(s)?.state === 'offered');
    const c = pendingCall(s)!;
    go(s, 0.1, { answer: true });
    s.patrol.cars.find((x) => x.id === 'unit')!.wear = 0.5;
    spend(s.patrol);
    go(s, 4, { command: 'ammo' });
    expect(s.patrol.fleet!.jobs).toHaveLength(1);
    s.patrol.officers[0]!.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
    expect(go(s, 5, {}, () => !!s.call)).toBe(true);
    const w = s.call!;
    expect(s.patrol.fleet).toBeUndefined();
    expect(w.cars.find((x) => x.id === 'unit')!.wear).toBe(0.5);
    expect(go(s, 25, {}, () => did(w, 'crateDown') > 0)).toBe(true);
  });
});

describe('co-op', { timeout: 60_000 }, () => {
  test('two on a call, both asking: each copy agrees, rebuilt from a snapshot all the way through', () => {
    const w = twoOnCall('noise-complaint', 4, 'comply');
    spend(w, 0);
    spend(w, 1);
    const r = shadowed(
      w,
      40,
      (x, oi, tick) => {
        if (tick === 40 + oi * 45) return { command: 'ammo' };
        const c = x.fleet?.crate?.pos;
        if (!c) return {};
        const o = x.officers[oi]!;
        return { yaw: Math.atan2(o.pos.x - c.x, o.pos.z - c.z), move: { x: 0, z: 1 } };
      },
      { rebuild: 15 },
    );
    expect(r.rebuilt).toBeGreaterThan(20);
    expect(did(w, 'crateDown')).toBe(1);
    expect(
      w.events
        .filter((e) => e.type === 'ammoTaken')
        .map((e) => e.oi ?? 0)
        .sort(),
    ).toEqual([0, 1]);
  });

  test('a patrol shift rebuilt from a snapshot mid-repair ends the same, and the hash sees the drone', () => {
    const a = patrol();
    fleetCar(a.patrol)!.wear = 0.9;
    go(a, 11, { command: 'repair' });
    expect(a.patrol.fleet!.jobs[0]!.phase).toBe('fly');
    const b = restoreShift(hood, CATALOG.incidents, JSON.parse(JSON.stringify(shiftSnapshot(a))));
    const was = stateHash(a.patrol);
    a.patrol.fleet!.jobs[0]!.pos.x += 1;
    expect(stateHash(a.patrol)).not.toBe(was);
    a.patrol.fleet!.jobs[0]!.pos.x -= 1;
    for (let i = 0; i < 15; i++) {
      go(a, 1);
      go(b, 1);
      expect(shiftHash(a)).toBe(shiftHash(b));
    }
    expect(fleetCar(b.patrol)!.wear).toBeUndefined();
  });
});
