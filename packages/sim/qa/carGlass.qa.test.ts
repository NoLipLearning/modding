import { describe, expect, test } from 'vitest';
import { buildCatalog, type Vec3 } from '@ci/shared';
import {
  addOfficer,
  computeReview,
  createWorld,
  emptyInput,
  PANES,
  pointAt,
  restore,
  snapshot,
  step,
  stopCar,
  toRecording,
  type BodyType,
  type World,
} from '../src/index';
import type { PaneHit, PaneName } from '../src/carGlass';
import { freshGun } from '../src/longGuns';
import { fireLongGun } from '../src/beanbag';
import { raycast, suspectSkeleton, type RayHit } from '../src/raycast';
import { hitVolumes } from '../src/skeleton';
import { carPoint, newCar, seatsIn } from '../src/vehicle';
import { CATALOG, contentFolder } from '../test/content';
import { beanbagPartner, damageDriver, hitCivilian, tasePartner } from '../src/combat';
import { setState } from '../src/driver/actions';
import { driveOff } from '../src/stopCar';
import { run, until } from './people';

/**
 * People in cars can be hit through the glass, and nowhere else (Dec 24: every round stopped at the car, so a
 * driver could not be shot at all). Every car shape, every seat somebody can be in.
 */
type Sat = { w: World; car: { pos: Vec3; yaw: number }; head: () => Vec3; is: (h: RayHit | null) => boolean };

const CIVIL = ['sedan', 'pickup', 'hatch', 'workTruck'] as const;
function stop(type: BodyType = 'sedan', mode: 'comply' | 'fight' = 'comply', id = 'traffic-stop'): World {
  const inc = CATALOG.incidents.find((i) => i.id === id)!;
  const level = structuredClone(CATALOG.levels[inc.level]!);
  for (const p of level.props) if (p.id === 'sedan') p.params = { ...p.params, type };
  const w = createWorld(level, inc, { seed: 3, driverMode: mode, twists: 'none' });
  run(w, 0.5);
  return w;
}
const face = (w: World): Vec3 => {
  const { a, b } = hitVolumes(suspectSkeleton(w.driver)).find((v) => v.zone === 'head')!;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
};
function suspectIn(type: BodyType, seat: number): Sat {
  const w = stop(type);
  const p = w.level.props.find((x) => x.id === 'sedan')!;
  const car = { pos: p.pos, yaw: p.rotY ?? 0 };
  // Its seats are higher, as they are on the call it is from.
  if (type === 'workTruck') w.driver.pos.y += 0.2;
  // Over on the other seat.
  if (seat) w.driver.pos.x -= 2 * (w.driver.pos.x - p.pos.x);
  return { w, car, head: () => face(w), is: (h) => h?.kind === 'driver' };
}
function officerIn(suv: boolean, seat: number): Sat {
  const w = stop();
  const oi = addOfficer(w);
  const car = newCar('unit', { x: 0, y: 0, z: 30 }, 0.4);
  if (suv) car.suv = true;
  w.cars.push(car);
  car.seats[seat] = oi;
  const o = w.officers[oi]!;
  o.seated = true;
  o.pos = carPoint(car, seatsIn(car)[seat]!);
  return {
    w,
    car,
    head: () => ({ ...o.pos, y: 1.26 }),
    is: (h) => h?.kind === 'world' && h.tag === `officer:${oi}`,
  };
}
function medicIn(seat: number): Sat {
  const w = stop();
  step(w, { ...emptyInput(w), command: 'ems' });
  until(w, () => !!w.ems?.medics.some((m) => m.seat), 60);
  run(w, 1);
  const car = w.cars.find((c) => c.ambulance)!;
  const i = w.ems!.medics.findIndex((m) => !!m.seat && m.seat.x > 0 === (seat === 0));
  const m = w.ems!.medics[i]!;
  return {
    w,
    car,
    head: () => ({ ...m.pos, y: m.pos.y + (m.up ?? 0) + 1.3 }),
    is: (h) => h?.kind === 'civilian' && h.id === `medic:${i}`,
  };
}
const SEATED: Record<string, { sat: () => Sat; back: boolean }> = {};
for (const seat of [0, 1]) {
  const at = seat ? 'passenger' : 'driver';
  for (const t of CIVIL) SEATED[`${t}, ${at}`] = { sat: () => suspectIn(t, seat), back: true };
  SEATED[`patrol sedan, ${at}`] = { sat: () => officerIn(false, seat), back: true };
  SEATED[`patrol SUV, ${at}`] = { sat: () => officerIn(true, seat), back: true };
  SEATED[`ambulance, ${at}`] = { sat: () => medicIn(seat), back: false };
}

/** A shot from a place in the car's own frame (x left, z ahead) and height, at a point. */
function shoot(s: Sat, from: { x: number; z: number; y: number }, to: Vec3, glass: PaneHit[] | 'stop' = []) {
  const [c, k] = [Math.cos(s.car.yaw), Math.sin(s.car.yaw)];
  const o = {
    x: s.car.pos.x + from.x * c + from.z * k,
    y: s.car.pos.y + from.y,
    z: s.car.pos.z - from.x * k + from.z * c,
  };
  const d = { x: to.x - o.x, y: to.y - o.y, z: to.z - o.z };
  return raycast(s.w, o, d, 40, { shooter: 0, glass });
}
/** Where a point is in the car's own frame. */
const local = (s: Sat, p: Vec3) => {
  const [dx, dz] = [p.x - s.car.pos.x, p.z - s.car.pos.z];
  const [c, k] = [Math.cos(s.car.yaw), Math.sin(s.car.yaw)];
  return { x: dx * c - dz * k, z: dx * k + dz * c, y: p.y - s.car.pos.y };
};

describe('a round through the window', () => {
  for (const [name, { sat, back }] of Object.entries(SEATED))
    test(name, () => {
      const s = sat();
      const head = s.head();
      const at = local(s, head);
      const side = Math.sign(at.x);
      const own: PaneName = side > 0 ? 'driver' : 'passenger';
      const through = (from: { x: number; z: number; y: number }, pane: PaneName) => {
        const glass: PaneHit[] = [];
        const hit = shoot(s, from, head, glass);
        expect(s.is(hit), `${pane}: ${JSON.stringify(hit)}`).toBe(true);
        expect(glass.map((g) => g.pane)).toEqual([pane]);
      };
      through({ x: side * 3, z: at.z, y: at.y }, own);
      through({ x: at.x, z: 6, y: Math.max(at.y, 1.45) }, 'front');
      const rear = { x: at.x, z: -6, y: Math.max(at.y, 1.45) };
      if (back) through(rear, 'back');
      else expect(s.is(shoot(s, rear, head))).toBe(false);
      // The door is metal, all the way along and right up to the glass.
      for (const y of [0.4, 0.6, 0.85])
        for (const dz of [-0.3, 0, 0.3]) {
          const level = { ...head, y: s.car.pos.y + y };
          const hit = shoot(s, { x: side * 3, z: at.z + dz, y }, level);
          expect(hit, `door at ${y}`).toMatchObject({ kind: 'world', tag: 'car' });
        }
    });

  test('from inside, a round goes out the same way', () => {
    const s = suspectIn('sedan', 0);
    const glass: PaneHit[] = [];
    const head = s.head();
    const hit = raycast(s.w, head, { x: 1, y: 0.02, z: 0 }, 3, { driver: false, glass });
    expect(hit?.kind === 'world' && hit.tag === 'car').toBe(false);
    expect(glass.map((g) => g.pane)).toEqual(['driver']);
    // Aimed down at the door itself, below the glass.
    expect(raycast(s.w, head, { x: 1, y: -1.2, z: 0 }, 3, { driver: false, glass: [] })).toMatchObject({
      tag: 'car',
    });
  });
});

/** The officer beside the driver's door, looking at the driver's face. */
function atWindow(w: World, slot: number, away = 2.4) {
  const o = w.officer;
  const car = w.level.props.find((p) => p.id === 'sedan')!;
  const f = face(w);
  o.pos = { x: car.pos.x + away, y: 0, z: f.z };
  const eye = 1.35;
  return {
    ...emptyInput(w),
    yaw: Math.atan2(-(f.x - o.pos.x), -(f.z - o.pos.z)),
    pitch: Math.atan2(f.y - eye, Math.hypot(f.x - o.pos.x, f.z - o.pos.z)),
    aim: true,
    weapon: slot,
  } as ReturnType<typeof emptyInput>;
}
function fire(w: World, slot: number): void {
  for (let i = 0; i < 24; i++) step(w, atWindow(w, slot));
  step(w, { ...atWindow(w, slot), fire: true });
}
const broken = (w: World) => w.events.filter((e) => e.type === 'carGlass').map((e) => 'pane' in e && e.pane);

describe('at the window of a real stop', () => {
  test('shot at the wheel: the window goes, they fall out, the call ends and is written up as a shooting', () => {
    const w = stop();
    fire(w, 1);
    expect(broken(w)).toEqual(['driver']);
    expect(w.events.some((e) => e.type === 'shot' && e.hit?.kind === 'driver')).toBe(true);
    run(w, 0.2);
    for (let i = 0; i < 4 && w.driver.hp > 0; i++) {
      fire(w, 1);
      run(w, 0.4);
    }
    expect(w.driver.hp).toBeLessThanOrEqual(0);
    run(w, 3);
    expect(w.driver.state).toBe('down');
    const car = w.level.props.find((p) => p.id === 'sedan')!;
    expect(w.driver.pos.x - car.pos.x).toBeGreaterThan(0.9);
    // Whole the first time only.
    expect(broken(w).filter((p) => p === 'driver')).toHaveLength(1);
    for (let i = 0; i < 30 * 90 && !w.mission.ended; i++) step(w, { ...emptyInput(w), clear: i % 60 === 30 });
    expect(w.mission.ended).toBeTruthy();
    const review = JSON.stringify(computeReview(toRecording(w)));
    expect(review).not.toMatch(/Warning issued|went home|No force used/i);
    expect(review).toMatch(/shot|shoot|deadly/i);
  });

  test('taser darts and pepper spray stop at whole glass and go in where it is out', () => {
    for (const slot of [2, 3]) {
      const w = stop();
      fire(w, slot);
      run(w, 0.3);
      expect(broken(w), `tool ${slot}`).toEqual([]);
      expect(w.events.some((e) => e.type === 'tased')).toBe(false);
      expect(w.driver.zapped ?? null).toBeNull();
      const v = stop();
      const key = Object.keys(v.glass ?? {});
      expect(key).toEqual([]);
      const glass: PaneHit[] = [];
      const s: Sat = { ...suspectIn('sedan', 0), w: v };
      shoot(s, { x: 3, z: local(s, face(v)).z, y: 1.3 }, face(v), glass);
      v.glass = { [glass[0]!.car]: 1 << PANES.indexOf('driver') };
      const said = v.events.length;
      fire(v, slot);
      run(v, 1.5);
      const after = v.events.slice(said);
      if (slot === 2) expect(!!v.driver.zapped || after.some((e) => e.type === 'tased')).toBe(true);
      else expect(['exiting', 'standing', 'hands_up']).toContain(v.driver.state);
    }
  });

  test('a beanbag takes the window out and the next one gets in', () => {
    const w = stop();
    const s: Sat = { ...suspectIn('sedan', 0), w };
    w.officer.longGun = freshGun('beanbag', w.equipment);
    w.officer.pos = { x: s.car.pos.x + 2.6, y: 0, z: face(w).z };
    const shot = () => {
      const f = face(w);
      const eye = { x: w.officer.pos.x, y: 1.35, z: w.officer.pos.z };
      const l = Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z);
      w.officer.nextShot = 0;
      fireLongGun(w, eye, { x: (f.x - eye.x) / l, y: (f.y - eye.y) / l, z: (f.z - eye.z) / l });
    };
    w.officer.aimBlend = 1;
    const hp = w.driver.hp;
    shot();
    expect(broken(w)).toEqual(['driver']);
    expect(w.driver.hp).toBe(hp);
    shot();
    expect(w.driver.hp).toBeLessThan(hp);
  });

  test('a partner who joins sees the same broken windows, and both games stay the same', () => {
    const a = stop('sedan', 'fight');
    fire(a, 1);
    const b = restore(a.level, a.incident, snapshot(a));
    expect(b.glass).toEqual(a.glass);
    expect(Object.keys(a.glass!)).toHaveLength(1);
    expect(a.frames.at(-1)!.glass).toEqual(a.glass);
    for (let i = 0; i < 180; i++) {
      const keys = { ...emptyInput(a), fire: i % 40 === 5, aim: true, weapon: 1 as const };
      step(a, keys);
      step(b, { ...keys });
    }
    const state = (w: World) => ({ ...JSON.parse(snapshot(w).state), frames: 0 });
    expect(state(b)).toEqual(state(a));
  });

  test('a medic shot in the cab falls out of it, and the ambulance stops', () => {
    const s = medicIn(0);
    const { w } = s;
    const m = w.ems!.medics.find((x) => !!x.seat && x.seat.x > 0)!;
    const from = carPoint(
      w.cars.find((c) => c.ambulance)!,
      { x: 3, z: 1.2 },
    );
    w.officer.pos = from;
    const h = s.head();
    const input = {
      ...emptyInput(w),
      yaw: Math.atan2(-(h.x - from.x), -(h.z - from.z)),
      pitch: Math.atan2(h.y - 1.35, 2.5),
      weapon: 1 as const,
      aim: true,
    };
    w.officer.aimBlend = 1;
    w.officer.yaw = input.yaw;
    w.officer.pitch = input.pitch;
    step(w, { ...input, fire: true });
    expect(m.down).toBeTruthy();
    expect(m.seat).toBeUndefined();
    run(w, 3);
    expect(w.cars.find((c) => c.ambulance)!.speed).toBe(0);
  });
});

describe('knocked about in a car, not killed', () => {
  test.each(['beanbag', 'taser'])(
    'a partner hit by a %s at the wheel stays in the seat and comes round',
    (tool) => {
      const w = stop();
      const mate = addOfficer(w);
      const o = w.officers[mate]!;
      const car = w.cars[0] ?? newCar('unit', { x: 8, y: 0, z: 8 }, 0);
      if (!w.cars.length) w.cars.push(car);
      car.seats[0] = mate;
      o.seated = true;
      o.pos = carPoint(car, seatsIn(car)[0]!);
      if (tool === 'taser') tasePartner(w, mate, 0);
      else beanbagPartner(w, mate, 0, { x: 1, y: 0, z: 0 });
      expect(o.down).toBeTruthy();
      expect(w.bodies?.[`officer:${mate}`]).toBeUndefined();
      run(w, 12);
      expect(o.down).toBeUndefined();
      expect(o.alive).toBe(true);
      expect(o.seated).toBe(true);
    },
  );

  test('a medic knocked out of the ambulance as it leaves gets back in before it goes', () => {
    const { w } = medicIn(0);
    const e = w.ems!;
    const until = (done: () => boolean, s: number) => {
      for (let n = 0; n < s * 30 && !done(); n++) step(w, emptyInput(w));
      return done();
    };
    expect(until(() => e.phase === 'leaving', 200)).toBe(true);
    run(w, 1.5);
    const i = e.medics.findIndex((m) => !!m.seat);
    hitCivilian(w, `medic:${i}`, 'torso', 10, 'officer', 'beanbag');
    expect(e.medics[i]!.down).toBeTruthy();
    expect(until(() => e.phase === 'leaving', 60)).toBe(true);
    expect(e.medics.every((m) => m.seat && !m.down)).toBe(true);
    expect(until(() => !w.cars.some((c) => c.ambulance), 60)).toBe(true);
  });
});

/** The two calls whose people drive off, or end up in the back of the patrol car. */
describe('out of a car on the Real Calls', () => {
  const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
  const real = (id: string) => {
    const c = REAL.incidents.find((i) => i.id === id)!;
    const w = createWorld(REAL.levels[c.level]!, c, { seed: 1, driverMode: 'asHappened' });
    run(w, 0.5);
    return w;
  };
  const unit = (w: World) => w.cars.find((c) => c.id === 'unit')!;
  const shotDead = (w: World) => {
    const h = face(w);
    const out = pointAt(w, 'unitDoor')!;
    const at = w.driver.loaded ? out : carPoint(stopCar(w)!, { x: 3, z: 0.15 });
    const l = Math.hypot(at.x - h.x, at.z - h.z);
    const from = { x: h.x + ((at.x - h.x) / l) * 2.4, y: h.y + 0.1, z: h.z + ((at.z - h.z) / l) * 2.4 };
    const hit = raycast(w, from, { x: h.x - from.x, y: h.y - from.y, z: h.z - from.z }, 9, { glass: [] });
    expect(hit?.kind).toBe('driver');
    damageDriver(w, 'head', { part: 0, dir: { x: -1, y: 0, z: 0 } });
    expect(w.driver.hp).toBeLessThanOrEqual(0);
  };

  test('shot while driving off: the truck rolls to a stop and they fall out of it', () => {
    const w = real('real-eighty-dollar-ticket');
    driveOff(w, 'leave');
    run(w, 4);
    const car = stopCar(w)!;
    expect(car.speed).toBeGreaterThan(3);
    shotDead(w);
    run(w, 8);
    expect(car.speed).toBe(0);
    expect(w.driver.state).toBe('down');
    expect(Math.hypot(w.driver.pos.x - car.pos.x, w.driver.pos.z - car.pos.z)).toBeGreaterThan(0.9);
  });

  test('shot in the back of the patrol car: out of its open door', () => {
    const w = real('real-eighty-dollar-ticket');
    setState(w, 'cuffed');
    w.driver.loaded = true;
    run(w, 1);
    shotDead(w);
    run(w, 3);
    expect(w.driver.loaded).toBeUndefined();
    expect(w.driver.state).toBe('down');
    const car = unit(w);
    expect(Math.hypot(w.driver.pos.x - car.pos.x, w.driver.pos.z - car.pos.z)).toBeGreaterThan(1);
  });

  test('somebody else at the wheel is shot: they lie beside it and it stops', () => {
    const w = real('real-ten-dollars-of-regular');
    const route = Object.keys(w.incident.stopCar!.routes).find((r) =>
      JSON.stringify(w.incident.scenes).includes(`"drive":"${r}","by":"buddy"`),
    )!;
    driveOff(w, route, 'buddy');
    run(w, 0.4);
    const car = stopCar(w)!;
    const buddy = w.civilians.find((c) => c.id === 'buddy')!;
    expect(car.by).toBe('buddy');
    hitCivilian(w, 'buddy', 'head', 160, 'officer', 'pistol');
    run(w, 4);
    expect(car.by).toBeUndefined();
    expect(car.speed).toBe(0);
    expect(buddy.state).toBe('down');
    expect(Math.hypot(buddy.pos.x - car.pos.x, buddy.pos.z - car.pos.z)).toBeGreaterThan(1);
  });
});
