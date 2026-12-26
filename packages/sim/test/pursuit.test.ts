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
import {
  CAR_DOORS,
  carPoint,
  createShift,
  emptyInput,
  GAP_S,
  pendingCall,
  pursuitCars,
  pursuitInfo,
  restore,
  roadPath,
  snapshot,
  spikeCallIndex,
  spikePoints,
  startPursuit,
  stateHash,
  stepAll,
  stepShift,
  STRIP_LEN,
  TRUNK,
  type PlayerInput,
  type Shift,
  type World,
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
  [trafficJson],
);
const hood = cat.levels.neighborhood!;
const POINTS = spikePoints(hood);

function patrol(seed = 1, traffic = false): World {
  const w = createShift(hood, { seed, incidents: cat.incidents }).patrol;
  if (!traffic) w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  return w;
}
const tick = (w: World, input: Partial<PlayerInput> = {}) =>
  stepAll(
    w,
    w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(i === 0 ? input : {}) })),
  );
/** Whether the road runs along x at a spike point (else along z). */
function roadAlongX(id: string): boolean {
  const p = POINTS.find((x) => x.id === id)!;
  const i = p.path.findIndex((_q, k) => {
    const a = p.path[k]!;
    const b = p.path[k + 1];
    return (
      !!b &&
      Math.min(a.x, b.x) - 1 <= p.at.x &&
      p.at.x <= Math.max(a.x, b.x) + 1 &&
      Math.min(a.z, b.z) - 1 <= p.at.z &&
      p.at.z <= Math.max(a.z, b.z) + 1
    );
  });
  return Math.abs(p.path[i + 1]!.x - p.path[i]!.x) > Math.abs(p.path[i + 1]!.z - p.path[i]!.z);
}
/** A strip across the road at the spike point. */
function stripAt(w: World, id: string): void {
  const p = POINTS.find((x) => x.id === id)!;
  const h = STRIP_LEN / 2;
  w.strips = [
    roadAlongX(id)
      ? { a: { x: p.at.x, z: p.at.z - h }, b: { x: p.at.x, z: p.at.z + h }, by: 0, t: w.t }
      : { a: { x: p.at.x - h, z: p.at.z }, b: { x: p.at.x + h, z: p.at.z }, by: 0, t: w.t },
  ];
}
const radio = (w: World) =>
  w.events.flatMap((e) => (e.type === 'radio' ? [{ t: e.t, text: e.text, from: e.from }] : []));
/** Runs a pursuit to its end, checking the line of cars every tick. Returns what happened. */
function chase(w: World, id: string, seed: number, strip: boolean, countdown?: number) {
  expect(startPursuit(w, { point: id, seed, ...(countdown ? { countdown } : {}) })).toBe(true);
  if (strip) stripAt(w, id);
  const point = POINTS.find((x) => x.id === id)!;
  let closest = Infinity;
  let closestT = 0;
  let minGap = Infinity;
  for (let i = 0; i < 30 * 150 && w.pursuit!.phase !== 'over'; i++) {
    tick(w);
    const line = pursuitCars(w);
    const runner = line.find((c) => c.id === 'runner');
    if (runner) {
      const d = Math.hypot(runner.pos.x - point.at.x, runner.pos.z - point.at.z);
      if (d < closest) {
        closest = d;
        closestT = w.t;
      }
    }
    // In order, apart, never level.
    for (let k = 1; k < line.length; k++) {
      // (Once the runner has left the road for a building, only the cars behind are still in a line.)
      if (k === 1 && w.pursuit!.crash) continue;
      // (The hider lets them all go by: `runaways.qa.test.ts` checks that nobody touches.)
      if (k === 1 && w.pursuit!.style === 'hider') continue;
      expect(line[k]!.rail!).toBeLessThan(line[k - 1]!.rail!);
      const gap = Math.hypot(line[k]!.pos.x - line[k - 1]!.pos.x, line[k]!.pos.z - line[k - 1]!.pos.z);
      // Just onto the map they are still bunched at the edge, out of sight.
      if (line[k]!.rail! > 5 && !(k === 1 && w.pursuit!.style === 'rammer')) minGap = Math.min(minGap, gap);
    }
  }
  return { closest, closestT, minGap, p: w.pursuit!, line: pursuitCars(w) };
}

describe('the pursuit', () => {
  test('the town has six spike points, each on a straight stretch of the runner’s way', () => {
    expect(POINTS).toHaveLength(6);
    for (const p of POINTS) expect(p.path.length).toBeGreaterThanOrEqual(2);
  });

  test('the runner reaches the spike point when the countdown reaches zero', () => {
    for (const p of POINTS) {
      const w = patrol();
      const r = chase(w, p.id, 5, false);
      expect(r.closest, p.id).toBeLessThan(1.5);
      expect(Math.abs(r.closestT - r.p.hitAt), p.id).toBeLessThan(1);
      // About a minute, and the countdown the HUD shows ends there.
      expect(r.p.hitAt - r.p.startedAt).toBeGreaterThanOrEqual(59);
    }
  });

  test('with a strip down the runner loses its tyres and the cars behind stop short of the strip', () => {
    for (const p of POINTS) {
      const w = patrol();
      const r = chase(w, p.id, 9, true);
      expect(r.p.outcome, p.id).toBe('spiked');
      const [runner, ...behind] = r.line;
      expect(runner!.flats).toBeGreaterThan(0);
      expect(behind.length).toBeGreaterThanOrEqual(2);
      for (const c of behind) {
        expect(c.flats, `${p.id} ${c.id}`).toBeUndefined();
        expect(c.police).toBe(true);
        expect(c.speed).toBe(0);
      }
      // The runner ends up in a building within sight of the strip.
      expect(Math.hypot(runner!.pos.x - p.at.x, runner!.pos.z - p.at.z)).toBeLessThan(85);
      expect(w.pursuit!.crashed).toBe(true);
      const spiked = w.events.filter((e) => e.type === 'spiked');
      expect(spiked.length).toBeGreaterThanOrEqual(1);
      for (const e of spiked) expect('id' in e && e.id).toBe('runner');
    }
  });

  test('nobody lays a strip: he gets past, the radio says so, and it ends further on', () => {
    const p = POINTS[0]!;
    const w = patrol();
    const r = chase(w, p.id, 3, false);
    expect(r.p.outcome).toBe('missed');
    expect(radio(w).some((l) => /past you/.test(l.text))).toBe(true);
    // Two blocks on he finds a building by himself, and that is where the marker goes.
    expect(r.p.crashed).toBe(true);
    expect(Math.hypot(r.p.endedAt!.x - p.at.x, r.p.endedAt!.z - p.at.z)).toBeGreaterThan(45);
    expect(w.events.some((e) => e.type === 'crash')).toBe(true);
  });

  test('300 seeded chases: the cars behind hold their gaps, never overtake and never touch', () => {
    let n = 0;
    let tightest = Infinity;
    for (let seed = 1; seed <= 25; seed++)
      for (const p of POINTS)
        for (const strip of [true, false]) {
          const w = patrol();
          // (No minute of waiting first: the runner comes straight onto the map.)
          const r = chase(w, p.id, seed * 7919, strip, 1);
          tightest = Math.min(tightest, r.minGap);
          expect(r.p.outcome).toBe(strip ? 'spiked' : 'missed');
          n++;
        }
    expect(n).toBe(300);
    // A car is 4.8 m long: more than that between centres, always.
    expect(tightest).toBeGreaterThan(5.5);
  }, 120_000);

  test('the street names on the radio match the road the runner is on', () => {
    for (const p of POINTS) {
      const w = patrol();
      startPursuit(w, { point: p.id, seed: 4 });
      const heard: string[] = [];
      let seen = 0;
      for (let i = 0; i < 30 * 150 && w.pursuit!.phase !== 'over'; i++) {
        tick(w);
        const runner = pursuitCars(w)[0];
        for (const e of w.events.slice(seen)) {
          const m = e.type === 'radio' ? / on ([A-Z0-9][\w ]+? (?:St|Ave|Ln|Ct))\b/.exec(e.text) : null;
          if (!m || !runner) continue;
          heard.push(m[1]!);
          const on = (hood.surfaces ?? []).filter(
            (s) =>
              s.kind === 'road' &&
              runner.pos.x >= s.area.minX - 2 &&
              runner.pos.x <= s.area.maxX + 2 &&
              runner.pos.z >= s.area.minZ - 2 &&
              runner.pos.z <= s.area.maxZ + 2,
          );
          expect(
            on.map((s) => s.name),
            `${p.id}: "${(e as { text: string }).text}"`,
          ).toContain(m[1]);
        }
        seen = w.events.length;
      }
      expect(heard.length, p.id).toBeGreaterThanOrEqual(1);
    }
  });

  test('the HUD is told where and how long, and co-op players and a snapshot agree', () => {
    const go = () => {
      const w = patrol(2, true);
      startPursuit(w, { point: 'fifth-main', seed: 11 });
      stripAt(w, 'fifth-main');
      for (let i = 0; i < 30 * 50; i++) tick(w);
      return w;
    };
    const a = go();
    const b = go();
    const info = pursuitInfo(a)!;
    expect(info.name).toBe('5th St at Main St');
    expect(info.left).toBeGreaterThan(5);
    expect(info.left).toBeLessThan(15);
    expect(stateHash(a)).toBe(stateHash(b));
    const back = restore(hood, a.incident, snapshot(a));
    for (let i = 0; i < 30 * 30; i++) {
      tick(a);
      tick(back);
    }
    expect(a.pursuit!.phase).toBe('over');
    expect(stateHash(back)).toBe(stateHash(a));
    expect(GAP_S).toBeGreaterThan(1);
  });
});

describe('the spike call on a shift', () => {
  const shiftOf = (seed: number): Shift =>
    createShift(hood, { seed, incidents: cat.incidents, spike: 'always', length: 900 });
  const run = (shift: Shift, seconds: number, input: Partial<PlayerInput> = {}) => {
    for (let i = 0; i < seconds * 30 && !shift.ended; i++)
      stepShift(
        shift,
        shift.patrol.officers.map((_o, k) => ({ ...emptyInput(shift.patrol, k), ...(k === 0 ? input : {}) })),
      );
  };
  const offered = (shift: Shift) => {
    for (let i = 0; i < 30 * 200 && pendingCall(shift)?.state !== 'offered'; i++) run(shift, 1 / 30);
    return pendingCall(shift)!;
  };

  test('a unit asks for spikes by name; answering starts the chase; doing nothing lets him past', () => {
    const shift = shiftOf(3);
    const c = offered(shift);
    expect(c.pursuit).toBe(true);
    expect(shift.radio.at(-1)!.text).toMatch(/Unit 14\. We're behind .+ Can you get spikes across .+\?/);
    run(shift, 1 / 30, { answer: true });
    expect(shift.patrol.pursuit?.phase).toBe('coming');
    expect(pendingCall(shift)?.state).toBe('enRoute');
    const at = { ...c.at };
    run(shift, 120);
    expect(shift.patrol.pursuit?.outcome).toBe('missed');
    expect(c.state).toBe('done');
    // The marker moved to where he ended up.
    expect(Math.hypot(c.at.x - at.x, c.at.z - at.z)).toBeGreaterThan(20);
    expect(shift.call).toBeNull();
    // Only once a shift.
    expect(shift.calls.filter((x) => x.pursuit)).toHaveLength(1);
    run(shift, 200);
    expect(shift.calls.filter((x) => x.pursuit)).toHaveLength(1);
  });

  test('nobody answers: another unit deals with it and the shift carries on', () => {
    const shift = shiftOf(4);
    const c = offered(shift);
    run(shift, 60);
    expect(c.state).toBe('handedOff');
    expect(shift.patrol.pursuit).toBeUndefined();
    expect(shift.radio.some((l) => /He hit a building/.test(l.text))).toBe(true);
  });

  test('ordinary shifts: the pursuit comes in about one shift in three, and never as the first call', () => {
    let withSpike = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const at = spikeCallIndex(seed * 2654435761);
      expect(at).not.toBe(0);
      if (at > 0) withSpike++;
    }
    expect(withSpike).toBeGreaterThan(150);
    expect(withSpike).toBeLessThan(250);
    // A shift whose seed has none plays as it always did: no pursuit call turns up.
    let seed = 1;
    while (spikeCallIndex(seed) >= 0) seed++;
    const shift = createShift(hood, { seed, incidents: cat.incidents, length: 600 });
    run(shift, 300);
    expect(shift.calls.some((c) => c.pursuit)).toBe(false);
  });
});

describe('a player can make it', () => {
  const yawTo = (from: { x: number; z: number }, to: { x: number; z: number }) =>
    Math.atan2(-(to.x - from.x), -(to.z - from.z));
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

  /**
   * Plays the call the plain way: get in, drive there along the roads, park short of the spot, take a
   * strip from the back of the car, walk to the side of the road, throw it across, step back.
   * Returns the time the strip went down.
   */
  function playIt(shift: Shift): number | null {
    const w = shift.patrol;
    const car = w.cars.find((c) => !c.ai && c.rail === undefined)!;
    let route: { x: number; z: number }[] | null = null;
    let laidAt: number | null = null;
    let pressed = false;
    let rounded = false;
    for (let i = 0; i < 30 * 140 && w.pursuit?.phase !== 'over'; i++) {
      const o = w.officer;
      const input = emptyInput(w);
      const info = pursuitInfo(w)!;
      const walk = (to: { x: number; z: number }, reach: number) => {
        const d = Math.hypot(to.x - o.pos.x, to.z - o.pos.z);
        if (d <= reach) return true;
        input.yaw = yawTo(o.pos, to);
        input.move = { x: 0, z: 1 };
        input.sprint = d > 2;
        return false;
      };
      const press = () => {
        input.interact = !pressed;
        pressed = !pressed;
      };
      const toSpot = Math.hypot(car.pos.x - info.at.x, car.pos.z - info.at.z);
      if (laidAt !== null) {
        // Off the road, out of the way.
        walk({ x: o.pos.x + (o.pos.x - info.at.x), z: o.pos.z + (o.pos.z - info.at.z) }, 0);
      } else if (o.strip) {
        // To the edge of the road beside the spot, then face across it and throw.
        const kerb = roadAlongX(w.pursuit!.point)
          ? { x: info.at.x, z: info.at.z + 4.2 }
          : { x: info.at.x + 4.2, z: info.at.z };
        // Round the car on the kerb's side first, like a player would, rather than into its corner.
        const s = Math.sin(car.yaw);
        const c = Math.cos(car.yaw);
        const side = (kerb.x - car.pos.x) * c - (kerb.z - car.pos.z) * s >= 0 ? 1 : -1;
        const beside = carPoint(car, { x: side * 2.2, z: 0 });
        const along = (p: { x: number; z: number }) => (p.x - car.pos.x) * s + (p.z - car.pos.z) * c;
        if (!rounded && Math.abs(along(o.pos)) > 2 && Math.sign(along(o.pos)) !== Math.sign(along(kerb)))
          rounded = walk(beside, 0.6);
        else if (walk(kerb, 0.5)) {
          input.yaw = yawTo(o.pos, info.at);
          if (Math.abs(wrap(o.yaw - input.yaw)) < 0.05) press();
          if (w.strips?.length) laidAt = w.t;
        }
      } else if (o.seated && toSpot > 16) {
        route ??= roadPath(w.level, car.pos, info.at);
        while (route.length > 1 && Math.hypot(route[0]!.x - car.pos.x, route[0]!.z - car.pos.z) < 6)
          route.shift();
        const to = route[0]!;
        const err = wrap(Math.atan2(to.x - car.pos.x, to.z - car.pos.z) - car.yaw);
        const want = Math.abs(err) > 0.35 ? 6 : toSpot < 40 ? 8 : 15;
        input.move = {
          x: Math.max(-1, Math.min(1, -err * 2.2)),
          z: car.speed < want - 0.5 ? 1 : car.speed > want + 0.5 ? -1 : 0,
        };
      } else if (o.seated) {
        // Close enough: stop and get out.
        input.move = { x: 0, z: car.speed > 0.3 ? -1 : 0 };
        if (Math.abs(car.speed) < 1) press();
      } else if (toSpot > 16) {
        if (walk(carPoint(car, CAR_DOORS[0]!), 0.6)) press();
      } else if (walk(carPoint(car, TRUNK), 0.5)) press();
      stepShift(shift, [input]);
      if (laidAt === null && w.strips?.length) laidAt = w.t;
    }
    return laidAt;
  }

  test('from the offer, the strip is down with at least 15 seconds to spare, from anywhere within 200 metres', () => {
    // The unit's car parked in three different parts of town.
    const starts = [
      null,
      { x: 82, z: 40, yaw: Math.PI },
      { x: -54, z: 20, yaw: 0 },
      { x: 40, z: -78, yaw: -Math.PI / 2 },
    ];
    let runs = 0;
    for (const [n, start] of starts.entries())
      for (const seed of [2, 7, 12]) {
        const shift = createShift(hood, {
          seed: seed + n * 100,
          incidents: cat.incidents,
          spike: 'always',
          length: 900,
        });
        const w = shift.patrol;
        w.cars = w.cars.filter((c) => !c.ai);
        w.walkers = [];
        const car = w.cars[0]!;
        if (start) {
          car.pos = { x: start.x, y: 0, z: start.z };
          car.yaw = start.yaw;
          w.officer.pos = carPoint(car, { x: 2.2, z: 0 });
        }
        for (let i = 0; i < 30 * 200 && pendingCall(shift)?.state !== 'offered'; i++)
          stepShift(shift, [emptyInput(w)]);
        const c = pendingCall(shift)!;
        expect(Math.hypot(c.at.x - w.officer.pos.x, c.at.z - w.officer.pos.z)).toBeLessThanOrEqual(200);
        stepShift(shift, [{ ...emptyInput(w), answer: true }]);
        const hitAt = w.pursuit!.hitAt;
        const laidAt = playIt(shift);
        const label = `start ${n} seed ${seed} to ${c.siteId}`;
        expect(laidAt, label).not.toBeNull();
        expect(hitAt - laidAt!, label).toBeGreaterThanOrEqual(15);
        expect(w.pursuit!.outcome, label).toBe('spiked');
        // The officer was not run over on the way.
        expect(w.officer.alive).toBe(true);
        runs++;
      }
    expect(runs).toBe(12);
  }, 120_000);
});
