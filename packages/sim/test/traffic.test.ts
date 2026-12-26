import { describe, expect, test } from 'vitest';
import { buildCatalog, moveSite, surfaceAt, trafficPlate } from '@ci/shared';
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
  carPoint,
  createShift,
  emptyInput,
  pointAt,
  shiftWorld,
  stepShift,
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

function shift(seed = 4): Shift {
  return createShift(hood, { seed, incidents: cat.incidents, length: 1200, time: 'night' });
}
const idle = (s: Shift): PlayerInput[] => shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i));
function run(s: Shift, seconds: number, input: (s: Shift) => Partial<PlayerInput> = () => ({})): void {
  for (let i = 0; i < Math.round(seconds * 30); i++)
    stepShift(
      s,
      idle(s).map((x) => ({ ...x, ...input(s) })),
    );
}

describe('ambient traffic and pedestrians', () => {
  test('cars drive their routes and stay on the road; people walk the sidewalks', () => {
    const s = shift();
    // Keep dispatch quiet for this one.
    s.nextCallAt = 1e9;
    s.nextOnViewAt = 1e9;
    const w = s.patrol;
    const ai = w.cars.filter((c) => c.ai);
    expect(ai.length).toBeGreaterThanOrEqual(6);
    // (Not counting the people in the courthouse and the jail, who stay put.)
    expect(w.walkers.filter((x) => !x.post).length).toBe(10);
    const travelled = ai.map(() => 0);
    let last = ai.map((c) => ({ ...c.pos }));
    const walker0 = { ...w.walkers[0]!.pos };
    let offRoad = 0;
    let samples = 0;
    for (let k = 0; k < 6; k++) {
      for (let j = 0; j < 10; j++) {
        run(s, 1);
        ai.forEach((c, i) => (travelled[i]! += Math.hypot(c.pos.x - last[i]!.x, c.pos.z - last[i]!.z)));
        last = ai.map((c) => ({ ...c.pos }));
      }
      for (const c of ai) {
        samples++;
        if (surfaceAt(hood, c.pos.x, c.pos.z) !== 'road') offRoad++;
      }
    }
    expect(offRoad / samples).toBeLessThan(0.05);
    const moved = travelled.filter((d) => d > 150);
    expect(moved.length).toBeGreaterThanOrEqual(ai.length - 1);
    expect(Math.hypot(w.walkers[0]!.pos.x - walker0.x, w.walkers[0]!.pos.z - walker0.z)).toBeGreaterThan(20);
  });

  test('a car never runs over an officer standing in its lane: it swings round (plan 16 N7)', () => {
    const s = shift();
    s.nextCallAt = 1e9;
    s.nextOnViewAt = 1e9;
    const w = s.patrol;
    const car = w.cars.find((c) => c.ai)!;
    w.cars = w.cars.filter((c) => !c.ai || c === car);
    // Stand 15 m ahead of it, in its lane.
    w.officer.pos = carPoint(car, { x: 0, z: 15 });
    let closest = Infinity;
    for (let i = 0; i < 30 * 8; i++) {
      run(s, 1 / 30);
      const dx = w.officer.pos.x - car.pos.x;
      const dz = w.officer.pos.z - car.pos.z;
      const ahead = dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw);
      const side = dx * -Math.cos(car.yaw) + dz * Math.sin(car.yaw);
      if (Math.abs(ahead) < 2.4) closest = Math.min(closest, Math.abs(side));
    }
    // Either it went round (clear of the body) or it stopped short of him.
    const gap = Math.hypot(car.pos.x - w.officer.pos.x, car.pos.z - w.officer.pos.z);
    expect(closest > 1.1 || (Math.abs(car.speed) < 0.5 && gap > 3)).toBe(true);
  });
});

describe('on-view traffic stops', () => {
  test('a speeder comes by now and then, and gets away if not stopped', () => {
    const s = shift(6);
    s.nextCallAt = 1e9;
    s.nextOnViewAt = 1;
    // Stand on Main St, where the loops run past.
    s.patrol.officer.pos = { x: 10, y: 0, z: 20 };
    run(s, 2);
    expect(s.speeder).not.toBeNull();
    const car = s.patrol.cars.find((c) => c.id === s.speeder!.id)!;
    expect(car.ai!.violator).toBe(true);
    expect(s.radio.at(-1)!.who).toBe('notice');
    run(s, 46);
    expect(s.speeder).toBeNull();
    expect(car.ai!.violator).toBe(false);
  });

  test('lights on right behind a car pull it over, and the stop is staged where it stopped', () => {
    const s = shift(7);
    s.nextCallAt = 1e9;
    s.nextOnViewAt = 1e9;
    const w = s.patrol;
    const target = w.cars.find((c) => c.ai)!;
    w.cars = w.cars.filter((c) => !c.ai || c === target);
    const unit = w.cars.find((c) => !c.ai)!;
    // Park the unit car 10 m behind it, lights on, as if following it.
    unit.pos = carPoint(target, { x: 0, z: -10 });
    unit.yaw = target.yaw;
    unit.lights = true;
    target.speed = 0;
    let i = 0;
    for (; i < 30 * 20 && !s.call; i++) {
      // Keep the unit car tucked in behind while it pulls over.
      if (target.ai?.mode !== 'stopped') {
        const p = carPoint(target, { x: 0, z: -10 });
        unit.pos = p;
        unit.yaw = target.yaw;
      }
      stepShift(s, idle(s));
    }
    expect(s.call).not.toBeNull();
    const c = s.calls.at(-1)!;
    expect(c).toMatchObject({ kind: 'Traffic stop', place: 'on view', state: 'onScene' });
    expect(s.patrol.cars.includes(target)).toBe(false);
    const call = s.call!;
    expect(call.site!.id).toBe(c.siteId);
    expect(call.site!.yaw).toBeCloseTo(target.yaw, 5);
    // The staged sedan sits where the car stopped; the driver is in it.
    const sedan = call.level.props.find((p) => p.id === 'sedan')!;
    expect(Math.hypot(sedan.pos.x - target.pos.x, sedan.pos.z - target.pos.z)).toBeLessThan(0.01);
    // It is still the car you followed: same paint, same body.
    expect(sedan.params).toMatchObject({ color: target.color, was: trafficPlate(target.color) });
    const seat = pointAt(call, 'driverSeat')!;
    expect(Math.hypot(call.driver.pos.x - seat.x, call.driver.pos.z - seat.z)).toBeLessThan(0.01);
    expect(Math.hypot(seat.x - target.pos.x, seat.z - target.pos.z)).toBeLessThan(2);
    // A car you lit up for speeding was stopped for speeding.
    expect(call.driver.story!.vars.reason).toBe('doing 58 in a 35');
    expect(call.officer.seated).toBe(false);
    // The traffic-stop rules come along: he stays seated until ordered out.
    expect(call.incident.roles.driver.staysInCar).toBe(true);
    expect(call.driver.exitAt).toBeGreaterThan(1e8);
  });
});

describe('a call you have not answered is not a traffic stop (playtest Dec 13)', () => {
  test('lights on behind a car while dispatch is ringing do not drop you into a stop', () => {
    const s = shift(7);
    s.nextOnViewAt = 1e9;
    s.nextCallAt = 0;
    stepShift(s, idle(s));
    const offered = s.calls.at(-1)!;
    expect(offered.state).toBe('offered');
    const w = s.patrol;
    const target = w.cars.find((c) => c.ai)!;
    w.cars = w.cars.filter((c) => !c.ai || c === target);
    const unit = w.cars.find((c) => !c.ai)!;
    unit.lights = true;
    target.speed = 0;
    // Nobody answers: 20 s, shorter than the 30 s the call stays on offer.
    for (let i = 0; i < 30 * 20; i++) {
      unit.pos = carPoint(target, { x: 0, z: -10 });
      unit.yaw = target.yaw;
      stepShift(s, idle(s));
    }
    expect(s.call).toBeNull();
    expect(offered.state).toBe('offered');
    expect(target.ai?.mode).not.toBe('stopped');
  });

  test('on the way to a call you accepted, cars do not pull over and pull you out of it', () => {
    const s = shift(7);
    s.nextOnViewAt = 1e9;
    s.nextCallAt = 0;
    stepShift(s, idle(s));
    stepShift(
      s,
      idle(s).map((x) => ({ ...x, answer: true })),
    );
    expect(s.calls.at(-1)!.state).toBe('enRoute');
    const w = s.patrol;
    const target = w.cars.find((c) => c.ai)!;
    w.cars = w.cars.filter((c) => !c.ai || c === target);
    const unit = w.cars.find((c) => !c.ai)!;
    unit.lights = true;
    target.speed = 0;
    for (let i = 0; i < 30 * 15; i++) {
      unit.pos = carPoint(target, { x: 0, z: -10 });
      unit.yaw = target.yaw;
      stepShift(s, idle(s));
    }
    // (The call itself may be a traffic stop: a shift opens with an easy one.)
    expect(s.calls.filter((c) => c.place === 'on view')).toHaveLength(0);
    expect(s.calls.at(-1)!.state).toBe('enRoute');
  });
});

describe('moving a site', () => {
  test('turning a roadside scene a quarter turn keeps its layout', () => {
    const tpl = hood.sites!.find((x) => x.id === 'main-st-south')!;
    const a = tpl.points!.suspectCar!;
    const moved = moveSite(tpl, 'suspectCar', { x: 50, z: 50 }, Math.PI / 2, 'x');
    expect(moved.points!.suspectCar).toMatchObject({ x: 50, z: 50 });
    // The patrol car was 10 m behind (−z); facing +x, behind is −x.
    const p = tpl.points!.patrolCar!;
    const q = moved.points!.patrolCar!;
    expect(q.x - 50).toBeCloseTo(p.z - a.z, 5);
    expect(q.z - 50).toBeCloseTo(-(p.x - a.x), 5);
    const box = moved.adds!.solids![0]!;
    const orig = tpl.adds!.solids![0]!;
    expect(box.maxX - box.minX).toBeCloseTo(orig.maxZ - orig.minZ, 5);
  });
});

describe('passers-by can be shot (playtest round 2)', () => {
  test('a round fired at a walker drops them, they stop walking, and it is logged as a bystander hit', async () => {
    const { officerFire } = await import('../src/combat');
    const { raycast } = await import('../src/raycast');
    const s = shift();
    s.nextCallAt = 1e9;
    s.nextOnViewAt = 1e9;
    const w = s.patrol;
    const walker = w.walkers[0]!;
    walker.speed = 0;
    const o = w.officer;
    o.pos = { x: walker.pos.x, y: 0, z: walker.pos.z + 4 };
    o.yaw = 0;
    o.pitch = 0;
    o.weapon = 1;
    o.aimBlend = 1;
    o.vel = { x: 0, y: 0, z: 0 };
    w.cars = w.cars.filter((c) => Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z) > 8);
    const ray = raycast(w, { x: o.pos.x, y: 1.4, z: o.pos.z }, { x: 0, y: 0, z: -1 }, 10);
    expect(ray).toMatchObject({ kind: 'civilian', id: 'walker:0' });
    // Where on the body, so the wound can be dug there (chunky gore on passers-by too).
    expect(ray?.kind === 'civilian' && typeof ray.part === 'number' && !!ray.local).toBe(true);
    officerFire(w);
    const shot = w.events.find((e) => e.type === 'shot');
    expect(shot?.type === 'shot' && shot.hit?.kind === 'civilian' && shot.hit.part !== undefined).toBe(true);
    expect(walker.down).toBe(true);
    expect(w.events.some((e) => e.type === 'civilianHit' && e.id === 'walker:0' && e.by === 'officer')).toBe(
      true,
    );
    // They fall limp, so they slide a little; then they lie still and never walk on.
    const stood = { ...walker.pos };
    walker.speed = 1.4;
    run(s, 6);
    const at = { ...walker.pos };
    expect(Math.hypot(at.x - stood.x, at.z - stood.z)).toBeLessThan(2.5);
    run(s, 2);
    expect(walker.pos).toEqual(at);
  });
});

describe('street life (town step 13)', () => {
  test('day-only walks stay empty on a night shift', () => {
    const level = {
      ...hood,
      walks: [
        {
          id: 'sun',
          points: [
            { x: 0, z: 0 },
            { x: 10, z: 0 },
          ],
          when: ['day' as const],
        },
        {
          id: 'moon',
          points: [
            { x: 0, z: 2 },
            { x: 10, z: 2 },
          ],
          when: ['night' as const],
        },
      ],
      waits: [],
    };
    const s = createShift(level, { seed: 3, incidents: cat.incidents, length: 600 });
    expect(s.patrol.walkers.length).toBeGreaterThan(0);
    expect(s.patrol.walkers.every((w) => w.post || w.job !== undefined || w.walk === 'moon')).toBe(true);
  });

  test('a passer-by stops at a wait point for its time, then walks on', () => {
    const level = {
      ...hood,
      walks: [
        {
          id: 'line',
          points: [
            { x: -20, z: 0.2 },
            { x: 20, z: 0.2 },
          ],
        },
      ],
      waits: [{ at: { x: 0, z: 0.2 }, secs: [3, 4] as [number, number], pose: 'phone' }],
    };
    const s = createShift(level, { seed: 3, incidents: cat.incidents, length: 600 });
    s.nextCallAt = 1e9;
    s.nextOnViewAt = 1e9;
    const w = s.patrol.walkers[0]!;
    s.patrol.walkers.length = 1;
    w.pos = { x: -3, y: 0, z: 0.2 };
    w.next = 1;
    let waited = 0;
    let pose: string | undefined;
    for (let i = 0; i < 30 * 12; i++) {
      run(s, 1 / 30);
      if (w.waitT) {
        waited += 1 / 30;
        pose = w.pose;
      }
    }
    expect(pose).toBe('phone');
    expect(waited).toBeGreaterThanOrEqual(2.9);
    expect(waited).toBeLessThanOrEqual(4.1);
    expect(w.pos.x).toBeGreaterThan(2);
  });
});
