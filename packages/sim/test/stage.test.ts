import { describe, expect, test } from 'vitest';
import { IncidentSchema, siteExtrasOf, siteLevel, type Incident } from '@ci/shared';
import { CATALOG } from './content';
import { faceUntil } from '../src/stage';
import { createWorld, emptyInput, runAct, stateHash, step, toRecording } from '../src/index';
import { restore, snapshot } from '../src/snapshot';
import { makeWorld } from './helpers';

const town = CATALOG.levels['neighborhood']!;
const call = (id: string, stage: unknown): Incident =>
  IncidentSchema.parse({ ...CATALOG.incidents.find((i) => i.id === id)!, env: undefined, stage });
const shop = call('shoplifter', {
  pieces: [
    {
      id: 'stool',
      kind: 'stoolDown',
      at: 'clerkStart',
      off: { x: 1, z: 2 },
      solid: { w: 1, h: 0.5, d: 0.4 },
    },
    { kind: 'mail', at: 'lookoutStart', sites: ['somewhere-else'] },
  ],
  people: {
    driver: { hidesBack: true, wear: ['chickenBackpack'], hold: 'chips' },
    clerk: { do: 'sit', h: 0.75, hold: 'glass', off: { x: 0.5 } },
  },
});
const run = (w: ReturnType<typeof createWorld>, secs: number, input = emptyInput(w)) => {
  for (let i = 0; i < secs * 30; i++) step(w, input);
};
const make = (inc = shop, seed = 3) => createWorld(town, inc, { seed, driverMode: 'comply', twists: 'none' });

describe('a call dresses its own scene', () => {
  test('its pieces stand there only for that call, block the way, and the town is not rebuilt', () => {
    const w = make();
    // Pieces the town itself keeps standing (the rope posts in the credit union) are not the call's.
    const pieces = (l: { props: typeof town.props }) =>
      l.props.filter((p) => p.kind === 'set').map((p) => p.params!.model);
    const always = pieces(town);
    expect(pieces(w.level)).toEqual([...always, 'stoolDown']);
    expect(always).not.toContain('stoolDown');
    expect(w.level.solids.length).toBe(siteLevel(town, null).solids.length + 1);
    const plain = createWorld(town, call('shoplifter', undefined), { seed: 3, driverMode: 'comply' });
    expect(pieces(plain.level)).toEqual(always);
    expect(make().level.solids).toBe(w.level.solids);
  });

  test('people start where and how the stage says', () => {
    const w = make();
    const plain = createWorld(town, call('shoplifter', undefined), { seed: 3, driverMode: 'comply' });
    expect(w.civilians[0]!.pos.x - plain.civilians[0]!.pos.x).toBeCloseTo(0.5);
    run(w, 2);
    const f = w.frames.at(-1)!;
    expect(f.driver.wear).toEqual(['chickenBackpack']);
    expect(f.civilians![0]!.hold).toBe('glass');
    // Up on a bar stool, legs forward.
    expect(f.civilians![0]!.pose[0]).toBeGreaterThan(1.2);
    expect(f.civilians![0]!.pose[12]).toBeLessThan(-1);
  });

  // Eric, Dec 23: "make the grocery bag be held in the hand/arm as well".
  test('a grocery bag is held in the arm, and by its handles on a walk; a phone on a call is at the ear', () => {
    const w = make(
      call('shoplifter', {
        people: {
          driver: { hold: 'foodBag', to: 'clerk' },
          clerk: { arms: 'call', hold: 'phone' },
        },
      }),
    );
    run(w, 1);
    let f = w.frames.at(-1)!;
    expect([f.driver.hold, f.driver.folded]).toEqual(['foodBagArm', 'hugBag']);
    expect([f.civilians![0]!.hold, f.civilians![0]!.folded]).toEqual(['phoneEar', 'call']);
    runAct(w, { who: 'driver', do: 'walk', to: 'clerk', stop: 1 });
    run(w, 0.2);
    f = w.frames.at(-1)!;
    expect([f.driver.hold, f.driver.folded]).toEqual(['foodBag', undefined]);
  });

  test('a call without a stage plays exactly as it did', () => {
    const a = make(call('shoplifter', undefined));
    const b = make(call('shoplifter', { people: { driver: { wear: ['backpack'] } } }));
    run(a, 20);
    run(b, 20);
    expect(b.driver.pos).toEqual(a.driver.pos);
    expect(b.rng.state()).toEqual(a.rng.state());
  });

  test('the incident video and a co-op partner get the same scene', () => {
    const w = make();
    runAct(w, { piece: 'stool', set: 'up' });
    runAct(w, { who: 'clerk', do: 'walk', to: 'driver', stop: 1.5 });
    run(w, 3);
    const copy = restore(town, shop, snapshot(w));
    expect(copy.level.solids).toBe(w.level.solids);
    run(w, 5);
    run(copy, 5);
    expect(stateHash(copy)).toBe(stateHash(w));
    expect(copy.civilians[0]!.pos).toEqual(w.civilians[0]!.pos);
    const rec = toRecording(w);
    expect(siteLevel(town, rec.site!).props).toEqual(w.level.props);
    expect(rec.frames.at(-1)!.pieces!.stool!.set).toBe('up');
  });
});

describe('acts', () => {
  test('somebody who staggers and twitches still arrives, and the co-op partner sees the same', () => {
    const w = make();
    runAct(w, { who: 'clerk', do: 'walk', to: 'driver', stop: 1.5, limp: true, stagger: 1, twitch: 1 });
    run(w, 1);
    expect(w.civilians[0]!.stride).toMatchObject({ limp: 'L', loose: 1 });
    const copy = restore(town, shop, snapshot(w));
    run(w, 20);
    run(copy, 20);
    expect(stateHash(copy)).toBe(stateHash(w));
    expect(copy.civilians[0]!.pose).toEqual(w.civilians[0]!.pose);
    const [c, d] = [w.civilians[0]!.pos, w.driver.pos];
    expect(Math.hypot(c.x - d.x, c.z - d.z)).toBeLessThan(2);
  });

  test('someone walks over, stops short and stays standing there', () => {
    const w = make();
    runAct(w, { who: 'clerk', do: 'walk', to: 'driver', stop: 1.5, then: 'foldArms' });
    run(w, 14);
    const c = w.civilians[0]!;
    const d = Math.hypot(c.pos.x - w.driver.pos.x, c.pos.z - w.driver.pos.z);
    expect(d).toBeLessThan(1.6);
    expect(d).toBeGreaterThan(1.2);
    expect(c.stage!.arms).toBe('foldArms');
  });

  test('someone wary only moves while the officer looks elsewhere', () => {
    const w = make();
    const c = w.civilians[0]!;
    runAct(w, { who: 'clerk', do: 'walk', to: 'lookoutStart', wary: true });
    const moved = (looking: boolean) => {
      const from = { ...c.pos };
      for (let i = 0; i < 30; i++) {
        const at = Math.atan2(c.pos.x - w.officer.pos.x, c.pos.z - w.officer.pos.z) + Math.PI;
        step(w, { ...emptyInput(w), yaw: looking ? at : at + 2 });
      }
      return Math.hypot(c.pos.x - from.x, c.pos.z - from.z);
    };
    w.officer.pos = { x: c.pos.x - 4, y: 0, z: c.pos.z + 3 };
    moved(true);
    expect(moved(true)).toBeLessThan(0.01);
    expect(moved(false)).toBeGreaterThan(0.5);
    expect(moved(true)).toBeLessThan(0.15);
  });

  test('a short one ends by itself and he goes back to what he was doing', () => {
    const w = make();
    run(w, 1);
    runAct(w, { who: 'driver', do: 'point', to: 'clerk' });
    run(w, 0.5);
    expect(w.driver.stage!.once?.do).toBe('point');
    run(w, 3);
    expect(w.driver.stage!.once).toBeUndefined();
    expect(w.driver.stage!.busy).toBe(true);
  });

  test('an order that works ends it, and what was in the hand falls', () => {
    const w = make();
    run(w, 1);
    const near = { ...emptyInput(w), command: 'hands' as const };
    w.officer.pos = { x: w.driver.pos.x + 2, y: 0, z: w.driver.pos.z };
    for (let i = 0; i < 6 && w.driver.state === 'standing'; i++) {
      w.driver.compliance = 60;
      w.officer.yaw = Math.PI / 2;
      step(w, { ...near, yaw: Math.PI / 2 });
      run(w, 2, { ...emptyInput(w), yaw: Math.PI / 2 });
    }
    expect(w.driver.state).toBe('hands_up');
    expect(w.driver.stage!.busy).toBe(false);
    expect(w.driver.stage!.hold).toBeUndefined();
    expect(w.litter!.map((l) => l.item)).toEqual(['chips']);
    expect(w.driver.stage!.wear).toEqual(['chickenBackpack']);
  });

  test('a fright ends it too', () => {
    const w = make();
    run(w, 1);
    w.civilians[0]!.behavior = 'freeze';
    w.events.push({ t: w.t + 1 / 30, type: 'door', id: 'x', open: true, how: 'kick' } as never);
    run(w, 1);
    expect(w.civilians[0]!.state).toBe('cower');
    expect(w.litter!.map((l) => l.item)).toEqual(['glass']);
  });

  test('a trigger can do one', () => {
    const inc = call('shoplifter', { people: { clerk: { do: 'crouch' } } });
    inc.triggers = [{ id: 'up', when: { after: 1 }, do: [{ act: { who: 'clerk', do: 'stand' } }] }];
    const w = make(inc);
    run(w, 0.5);
    expect(w.civilians[0]!.stage!.body).toBe('crouch');
    run(w, 1);
    expect(w.civilians[0]!.stage!.body).toBe('stand');
  });
});

describe('the stopped car', () => {
  const stop = call('traffic-stop', {
    car: { color: 0x123456 },
    pieces: [{ id: 'cake', kind: 'mail', at: 'suspectCar', off: { z: 3 } }],
    people: { driver: { hold: 'cup' } },
  });
  test('takes the call’s own paint, and pieces keep their place as it turns', () => {
    for (const s of town.sites!.filter((x) => x.kinds.includes(stop.site.kind))) {
      const w = createWorld(town, stop, { seed: 1, driverMode: 'comply', site: s.id });
      const car = w.level.props.find((p) => p.id === 'sedan')!;
      const cake = w.level.props.find((p) => p.id === 'cake')!;
      expect(car.params!.color).toBe(0x123456);
      // The town that is already drawn stays; only the call's own things are added.
      expect(siteExtrasOf(siteLevel(town, w.site))?.props).toContain(cake);
      const yaw = car.rotY ?? 0;
      expect(cake.pos.x).toBeCloseTo(car.pos.x + Math.sin(yaw) * 3);
      expect(cake.pos.z).toBeCloseTo(car.pos.z + Math.cos(yaw) * 3);
    }
  });
  test('the driver can hold something in the seat', () => {
    const w = createWorld(town, stop, { seed: 1, driverMode: 'comply' });
    run(w, 2);
    const f = w.frames.at(-1)!.driver;
    expect(f.hold).toBe('cup');
    expect(f.pose[12]).toBeLessThan(-1.3);
  });
});

test('a face that goes with a line never becomes the face he is left with', () => {
  const w = makeWorld({ seed: 1 });
  const face = () => {
    const f = w.driver.stage?.face;
    return f && (f.release ?? 0) > w.t ? f.name : undefined;
  };
  w.t = 10;
  faceUntil(w, 'driver', 'yelling', 12);
  // His next line starts while that one still melts: a first thought, and the script's own in the same instant.
  w.t = 12.2;
  faceUntil(w, 'driver', 'skeptical', 14);
  faceUntil(w, 'driver', 'proud', 14);
  expect(face()).toBe('proud');
  expect(w.driver.stage!.passing).toEqual({});
});
