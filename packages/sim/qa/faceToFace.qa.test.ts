// Whoever says something turns to the one they say it to (the animation test, Dec 27).
import { expect, it } from 'vitest';
import { chaosBot } from '../src/chaos';
import { speakerNow, updateAttention } from '../src/dialogue/attention';
import { addOfficer, createWorld, emptyInput, step, type World } from '../src/index';
import { standClear } from '../src/personalSpace';
import { personOf } from '../src/stage';
import { parkedCar } from '../src/points';
import { carPoint } from '../src/vehicle';
import { CATALOG } from '../test/content';

/** The hour the animation test plays each call at. */
const whenOf = (inc: { when?: unknown }): 'day' | 'night' => (inc.when === 'night' ? 'night' : 'day');
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// They told the officer their story with their back to them, facing a washing machine, a car or a letter slot.
it.each(['motel-noise', 'report-an-officer', 'evidence-return', 'hedge-feud'])(
  'nobody on their feet answers the officer with their back turned (%s)',
  (id) => {
    const inc = CATALOG.incidents.find((i) => i.id === id)!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, {
      seed: 2,
      driverMode: 'random',
      twists: 'random',
      time: whenOf(inc),
    });
    const bot = chaosBot(2);
    let [talked, back] = [0, 0];
    const was = new Map<string, { x: number; z: number }>();
    for (let i = 0; i < 45 * 30; i++) {
      step(w, bot(w, 0));
      const who = speakerNow(w);
      const p = who && who !== 'officer' ? personOf(w, who) : undefined;
      if (!p) continue;
      const b = was.get(who!);
      was.set(who!, { x: p.pos.x, z: p.pos.z });
      // A second to turn round in; walking, held, ordered to face away or on the ground is something else.
      if (w.t < w.floor.now.talk!.from + 1 || w.floor.heard?.before !== 'officer') continue;
      if (!b || Math.hypot(p.pos.x - b.x, p.pos.z - b.z) > 0.01) continue;
      if (!['standing', 'idle', 'argue'].includes(p.state) || ('facingAway' in p && p.facingAway)) continue;
      const o = w.officer.pos;
      if (Math.hypot(o.x - p.pos.x, o.z - p.pos.z) > 8) continue;
      talked++;
      if (Math.abs(wrap(Math.atan2(o.x - p.pos.x, o.z - p.pos.z) - p.yaw)) > 1.6) back++;
    }
    expect(talked, 'ticks of talk').toBeGreaterThan(15);
    expect(back / 30, 'seconds with their back turned').toBeLessThan(0.45);
  },
);

/** Everybody on their feet, by name. */
function standing(w: World): [string, { x: number; y: number; z: number }][] {
  const up = (s: string) => !['in_car', 'exiting', 'prone', 'cuffed', 'down', 'tased', 'gone'].includes(s);
  return [
    ...[w.driver, ...w.extras].flatMap((d, i) =>
      up(d.state) && !d.ragdoll ? [[`suspect ${i}`, d.pos]] : [],
    ),
    ...w.civilians.flatMap((c) => (up(c.state) && c.pos.y > -1 && !w.bodies?.[c.id] ? [[c.id, c.pos]] : [])),
    ...(w.ems?.medics ?? []).flatMap((m, i) =>
      m.gone || m.seat || m.up || m.down ? [] : [[`medic ${i}`, m.pos]],
    ),
  ] as [string, { x: number; y: number; z: number }][];
}

// Two men with their hands up stood in one another for 48 seconds; two medics walked in each other for five.
it.each(['bar-fight', 'domestic-3b', 'barricaded-man'])(
  'nobody on their feet stays in anybody else (%s)',
  (id) => {
    const inc = CATALOG.incidents.find((i) => i.id === id)!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, {
      seed: 2,
      driverMode: 'random',
      twists: 'random',
      time: whenOf(inc),
    });
    const bot = chaosBot(2);
    const secs: Record<string, number> = {};
    for (let i = 0; i < 60 * 30; i++) {
      step(w, bot(w, 0));
      const all = standing(w);
      all.forEach(([a, p], n) => {
        for (const [b, q] of all.slice(n + 1))
          if (Math.hypot(p.x - q.x, p.z - q.z) < 0.3 && Math.abs(p.y - q.y) < 1)
            secs[`${a} in ${b}`] = (secs[`${a} in ${b}`] ?? 0) + 1 / 30;
      });
    }
    expect(Math.max(0, ...Object.values(secs)), JSON.stringify(secs)).toBeLessThan(1);
  },
);

// Ordered to the ground beside his car, he lay down through the door he had just opened.
it('nobody lies down through the open door of the car', () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 2, driverMode: 'comply' });
  const car = parkedCar(w)!;
  const at = (x: number, z: number) => carPoint({ pos: car.pos, yaw: car.rotY ?? 0 }, { x, z });
  w.driver.doorAngle = -1.05;
  let worst = 0;
  for (const [x, z, turned] of [
    [1.7, 0.3, 0],
    [1.4, 0.9, 1.5],
    [1.3, 0.2, 3],
    [1.9, 0.6, 4.5],
  ] as const) {
    Object.assign(w.driver, { state: 'prone', pos: at(x, z), yaw: turned, t: 0, ragdoll: null });
    for (let i = 0; i < 20; i++) step(w, emptyInput(w));
    const [a, b] = [at(0.93, 0.85), at(1.93, 0.28)];
    // Head, middle and legs all on one side of the panel, or past either end of it.
    const sides = [-0.55, 0, 0.55].flatMap((k) => {
      const p = {
        x: w.driver.pos.x + Math.sin(w.driver.yaw) * k,
        z: w.driver.pos.z + Math.cos(w.driver.yaw) * k,
      };
      const t = ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / 1.32;
      return t < 0 || t > 1 ? [] : [((p.x - a.x) * (b.z - a.z) - (p.z - a.z) * (b.x - a.x)) / 1.15];
    });
    for (const s of sides) worst = Math.max(worst, 0.2 - Math.abs(s));
    if (sides.some((s) => s > 0) && sides.some((s) => s < 0)) worst = 1;
  }
  expect(worst, 'metres of him in the door').toBeLessThan(0.05);
});

// Walking along the car, they stood against the panel for as long as the door was open.
it.each([1.3, 1.5, 1.7, 2])('they walk round the open car door, %s m out from the middle of the car', (x) => {
  const inc = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 2, driverMode: 'comply' });
  const car = parkedCar(w)!;
  const at = (z: number) => carPoint({ pos: car.pos, yaw: car.rotY ?? 0 }, { x, z });
  w.driver.doorAngle = -1.05;
  for (const [from, to] of [
    [-1.5, 2.8],
    [2.8, -1.5],
  ] as const) {
    const end = at(to);
    Object.assign(w.driver, { state: 'standing', pos: at(from), path: [end], ragdoll: null });
    let ticks = 0;
    for (; ticks < 300; ticks++) {
      const p = w.driver.pos;
      const [dx, dz] = [end.x - p.x, end.z - p.z];
      const d = Math.hypot(dx, dz);
      if (d < 0.3) break;
      Object.assign(p, { x: p.x + (dx / d) * 0.045, z: p.z + (dz / d) * 0.045 });
      standClear(w);
    }
    expect(ticks / 30, `seconds from ${from} to ${to}`).toBeLessThan(5);
  }
});

// In co-op they turned their back on the officer in front of them, to face the first one across the road.
it('with two officers they answer the one who asked, or the nearest when that one is gone', () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'report-an-officer')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 2, driverMode: 'comply' });
  addOfficer(w, 'Unit 2');
  const p = w.driver;
  p.stage = { body: 'stand', arms: 'free', busy: false };
  p.state = 'standing';
  w.floor.heard = { who: 'officer' };
  w.floor.now.talk = { ...w.floor.now.talk!, who: 'driver:driver:0', from: w.t, until: w.t + 3 };
  Object.assign(w.officers[0]!.pos, { x: p.pos.x + 6, z: p.pos.z });
  Object.assign(w.officers[1]!.pos, { x: p.pos.x - 2, z: p.pos.z });
  w.floor.react.askedBy = 1;
  updateAttention(w);
  expect(p.stage.hears).toMatchObject({ x: p.pos.x - 2, says: true });
  w.officers[1]!.away = true;
  updateAttention(w);
  expect(p.stage.hears).toMatchObject({ x: p.pos.x + 6, says: true });
});
