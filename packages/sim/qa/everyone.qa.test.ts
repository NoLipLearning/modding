import { describe, expect, test } from 'vitest';
import { emptyInput, forwardKinematics, setFight, step } from '../src/index';
import type { Vec3 } from '@ci/shared';
import { hitCivilian } from '../src/combat';
import { waysOf } from '../src/fireWays';
import { woundOfficer } from '../src/officerWounds';
import { findPath, walkable } from '../src/nav';
import { P } from '../src/ragdoll/body';
import { newCar } from '../src/vehicle';
import {
  openRoad,
  PEOPLE,
  run,
  TOOLS,
  use,
  type Case,
  type Someone,
  type Tool,
  k9,
  officerState,
} from './people';

/**
 * Every tool on every kind of person (Eric, Dec 23: "why don't some systems translate across
 * characters"). New hits used to be built and tested on the suspect only. A tool that does nothing
 * to somebody now fails here, unless it is listed in KNOWN with the reason.
 *
 * Adding a new kind of person: add them to PEOPLE. Adding a new tool: add it to TOOLS.
 */

/** Gaps nobody has closed yet. Closing one makes its check fail: delete the line. */
const KNOWN: { who: string; tools: readonly Tool[]; why: string }[] = [];

describe.each(Object.keys(PEOPLE))('every tool does something to: %s', (who) => {
  test.each(TOOLS)('%s', (tool) => {
    const r = use(tool, PEOPLE[who]!());
    const known = KNOWN.find((k) => k.who === who && k.tools.includes(tool));
    if (known)
      expect(r.did, `${tool} on ${who} works now (${r.text}). Delete it from KNOWN in this file.`).toBe(
        false,
      );
    else expect(r.did, `${tool} does nothing to ${who} (${r.text})`).toBe(true);
  });
});

/** A patrol car with nobody braking drives into them at `speed`. What happened in the next seconds. */
function runInto(who: string, speed: number, seconds = 1.2, at?: { spot: Vec3; yaw: number; turn: number }) {
  const c = PEOPLE[who]!();
  const { w } = c;
  const o = w.officers[0]!;
  const id = who === 'suspect' ? 'suspect:0' : who === 'second suspect' ? 'suspect:1' : c.aimed!;
  // Out on the open road, or inside a building the car would only meet the wall.
  const { spot, yaw } = at ?? openRoad(w);
  Object.assign(c.who.pos, spot);
  if (at) Object.assign(c.who, { yaw: yaw + at.turn });
  if (who === 'K9 handler') Object.assign(w.k9!.dog.pos, { x: spot.x + 1.8, z: spot.z });
  w.cars = [];
  // Bumper to shins: people with somewhere to be would have walked on.
  const back = 2.4 + 0.25 + speed / 30;
  const car = newCar(
    'unit',
    { x: c.who.pos.x - Math.sin(yaw) * back, y: 0, z: c.who.pos.z - Math.cos(yaw) * back },
    yaw,
  );
  car.seats[0] = 0;
  o.seated = true;
  car.speed = speed;
  w.cars.push(car);
  const from = { ...c.who.pos };
  const seen = w.events.length;
  let high = 0;
  for (let n = 0; n < seconds * 30; n++) {
    step(w, emptyInput(w));
    const f = w.frames.at(-1)!;
    const body =
      f.driver.ragdoll && id === 'suspect:0'
        ? f.driver.ragdoll
        : id === 'suspect:1'
          ? f.extras?.[0]?.ragdoll
          : w.bodies?.[id]?.rd.pos;
    for (let k = 1; body && k < body.length; k += 3) high = Math.max(high, body[k]!);
  }
  const hits = w.events.slice(seen).filter((e) => e.type === 'carHit' && e.who === id);
  return { c, w, car, hits, high, moved: Math.hypot(c.who.pos.x - from.x, c.who.pos.z - from.z) };
}

/** Eric, Dec 23: "ragdoll from a car hit, stumble from a car tap", the same for every kind of person. */
const LIMP = Object.keys(PEOPLE).filter((p) => p !== 'K9 dog');
describe.each(LIMP)('a car and: %s', (who) => {
  test('a tap makes them stumble, on their feet', () => {
    const r = runInto(who, 2);
    expect(r.hits[0]).toMatchObject({ kind: 'tap' });
    expect(['down', 'prone', 'out']).not.toContain(r.c.state());
    expect(r.moved).toBeGreaterThan(0.25);
  });
});
describe.each(LIMP)('a car at speed and: %s', (who) => {
  test('a hit sends them flying, limp', () => {
    const r = runInto(who, 9);
    expect(r.hits[0]).toMatchObject({ kind: 'hit' });
    expect(['down', 'prone', 'out']).toContain(r.c.state());
    expect(r.moved).toBeGreaterThan(1.5);
    // Off the ground, but never into orbit.
    expect(r.high).toBeGreaterThan(1);
    expect(r.high).toBeLessThan(5);
  });
});
/** Rioters are out of the fight; a suspect who meant to give up stays down. */
describe.each(LIMP.filter((p) => p !== 'rioter' && !p.includes('suspect')))('after a car: %s', (who) => {
  test('they get back up', () => {
    const r = runInto(who, 7, 10);
    expect(['down', 'prone', 'out']).not.toContain(r.c.state());
    expect(r.w.bodies ?? {}).toEqual({});
  });
});

/**
 * Dec 24: thrown on the hood between the car and a house wall, they stayed hooked there for up to 19 s,
 * and pushing up against the bumper counted as one new crash after another (eight thumps in a row).
 */
test.each([6, 6.5, 6.75, 7, 7.25, 8, 8.5])(
  'wedged between a car (%s m/s) and a wall, they get loose',
  (speed) => {
    // One in twenty lies there a little over 15 s before they get up, whatever the shape of the car.
    const r = runInto('medic', speed, 20, { spot: { x: -26, y: 0, z: -24 }, yaw: 0, turn: Math.PI });
    expect(r.c.state()).toBe('up');
    expect(r.w.events.filter((e) => e.type === 'carThump').length).toBeLessThan(5);
  },
);

/** Dec 24: a burning car's tyres roll through whoever is there, and embers land on anybody's hat. */
describe.each(Object.keys(PEOPLE))('fire and: %s', (who) => {
  const out = () => {
    const c = PEOPLE[who]!();
    setFight(c.w, 'hoses');
    const { spot } = openRoad(c.w);
    Object.assign(c.who.pos, spot);
    if (who === 'K9 handler') Object.assign(c.w.k9!.dog.pos, { x: spot.x + 1.8, z: spot.z });
    const id = who === 'suspect' ? 'suspect:0' : who === 'second suspect' ? 'suspect:1' : c.aimed!;
    return { c, id, w: c.w, spot };
  };
  test('a burning tyre takes their legs, and they get up from it', () => {
    const { c, w, spot } = out();
    // Right behind them: somebody with somewhere to be would have walked on.
    waysOf(w).tyres.push({
      x: spot.x,
      z: spot.z - 0.7,
      yaw: 0,
      roll: 0,
      speed: 5,
      from: w.t,
      drop: 0,
      of: -1,
      hit: [],
    });
    run(w, 0.6);
    expect(['down', 'prone', 'out']).toContain(c.state());
    if (who === 'rioter' || who.includes('suspect')) return;
    run(w, 11);
    expect(['down', 'out']).not.toContain(c.state());
  });
  test.skipIf(who === 'K9 dog')('an ember on the hat: they stumble about with it, on their feet', () => {
    const { c, w, id, spot } = out();
    waysOf(w).embers.push({ x: spot.x, y: 1.6, z: spot.z, vx: 0, vy: 0, vz: 0, from: w.t, t: 0.05, of: -1 });
    run(w, 0.3);
    expect(w.frames.at(-1)!.fireWays!.hats.map((h) => h.id)).toEqual([id]);
    if (who !== 'firefighter') expect(w.frames.at(-1)!.reels?.[id]).toBeDefined();
    expect(['down', 'prone', 'out']).not.toContain(c.state());
  });
});

/** How far the head is above the hips (m) of somebody who is limp, or null while they are posed. */
function limp(c: Case): number | null {
  const id = c.aimed ?? '';
  const rd =
    id === 'driver'
      ? ([c.w.driver, ...c.w.extras].find((d) => (d as Someone) === c.who)?.ragdoll ?? null)
      : (c.w.bodies?.[id]?.rd ?? null);
  if (!rd) return null;
  return rd.pos[P.head * 3 + 1]! - rd.pos[P.pelvis * 3 + 1]!;
}

const FALLERS = Object.keys(PEOPLE).filter((p) => p !== 'partner' && p !== 'Unit 14' && p !== 'K9 dog');
/** Winded, not wounded: back on their feet after a while. Rioters are out of the round; a medic's shift is over. */
const GET_UP = ['bystander', 'passer-by', 'firefighter', 'K9 handler'];

// "Funny comes from the ragdolls" (Eric, Dec 23): everyone goes down loose, nobody plays a stiff pose.
describe.each(FALLERS)('goes down as a limp body: %s', (who) => {
  test.each(['pistol', 'shotgun', 'beanbag'] as const)('%s', (tool) => {
    const c = PEOPLE[who]!();
    use(tool, c);
    // A suspect may take a round standing up; two more settle it.
    for (let n = 0; n < 4 && !limp(c); n++) use(tool, c);
    expect(limp(c), `${who} is posed, not limp, after the ${tool}`).not.toBeNull();
    if (GET_UP.includes(who) && tool === 'beanbag') {
      run(c.w, 12);
      expect(c.state(), `${who} never got up from a beanbag`).not.toBe('down');
      expect(limp(c)).toBeNull();
      return;
    }
    if (tool === 'beanbag') return;
    // Long enough to slide off a fire engine they landed sitting against.
    // A round in the leg or arm is not the end of somebody: they may be getting up by then.
    const lay: number[] = [];
    for (let n = 0; n < 5 * 30; n++) {
      step(c.w, emptyInput(c.w));
      const at = limp(c);
      if (at === null) break;
      lay.push(at);
    }
    expect(lay.length / 30, `${who} got straight up from the ${tool}`).toBeGreaterThan(2);
    const b = lay.at(-1)!;
    // Lying on the floor, or draped over whatever they landed on.
    expect(b, `${who} is still upright`).toBeLessThan(0.5);
  });
});

/** What hands and spray do to everybody who is not a suspect. A rioter keeps his own rules (`horde.qa`). */
const HANDLED = LIMP.filter((p) => p !== 'rioter' && !p.includes('suspect'));
describe.each(HANDLED)('hands on: %s', (who) => {
  const isDown = (c: Case) => ['down', 'out'].includes(c.state());

  test('a shove sends them stumbling, a second one puts them on their back, and they get up', () => {
    const c = PEOPLE[who]!();
    const id = c.aimed!;
    // Their own truck right behind them would stop them.
    for (const car of c.w.cars) {
      const [dx, dz] = [c.who.pos.x - car.pos.x, c.who.pos.z - car.pos.z];
      if (Math.abs(dx) < 2 && dz > 0 && dz < 6) c.who.pos.z += 1.5;
    }
    const from = { ...c.who.pos };
    hitWith(c, 'shove');
    expect(c.w.frames.at(-1)!.reels?.[id], 'not stumbling').toBeDefined();
    expect(isDown(c)).toBe(false);
    run(c.w, 1);
    expect(Math.hypot(c.who.pos.x - from.x, c.who.pos.z - from.z)).toBeGreaterThan(0.4);
    hitWith(c, 'shove');
    expect(isDown(c), 'still up after the second').toBe(true);
    expect(limp(c), 'posed, not limp').not.toBeNull();
    // On their feet at some point: a firefighter may well be hosed down by a colleague straight after.
    let up = false;
    for (let n = 0; n < 9 * 30 && !up; n++) {
      step(c.w, emptyInput(c.w));
      up = !isDown(c);
    }
    expect(up, 'never got up').toBe(true);
  });

  test('pepper spray: hands over their eyes, blundering about, and then they are fine', () => {
    const c = PEOPLE[who]!();
    const id = c.aimed!;
    use('spray', c);
    let blind = 0;
    let far = 0;
    let last = { ...c.who.pos };
    for (let n = 0; n < 30 * 12; n++) {
      step(c.w, emptyInput(c.w));
      if (c.w.frames.at(-1)!.reels?.[id]?.[2]) blind++;
      const moved = Math.hypot(c.who.pos.x - last.x, c.who.pos.z - last.z);
      expect(moved, 'jumped').toBeLessThan(0.6);
      far += moved;
      last = { ...c.who.pos };
    }
    expect(blind).toBeGreaterThan(15);
    expect(far).toBeGreaterThan(0.3);
    expect(c.w.frames.at(-1)!.reels?.[id]).toBeUndefined();
    expect(isDown(c)).toBe(false);
  });
});

/** Dec 25: shoved or blinded next to a parked car, they went into it, and were thrown out of it again later. */
test.each([
  ['shove', 'bystander'],
  ['spray', 'bystander'],
  ['shove', 'firefighter'],
  ['spray', 'firefighter'],
  ['spray', 'K9 handler'],
] as const)('a %s next to a parked car never puts them in it: %s', (tool, who) => {
  const c = PEOPLE[who]!();
  const { w } = c;
  const { spot } = openRoad(w);
  Object.assign(c.who.pos, spot);
  // Right behind them, seen from the officer.
  const car = newCar('unit', { x: spot.x, y: 0, z: spot.z - 1.5 }, Math.PI / 2);
  w.cars = [car];
  if (tool === 'shove') hitWith(c, 'shove');
  else use('spray', c);
  let deepest = -9;
  for (let n = 0; n < 60 && c.state() === 'up'; n++) {
    step(w, emptyInput(w));
    deepest = Math.max(deepest, 0.95 - Math.abs(c.who.pos.z - car.pos.z));
    if (Math.abs(c.who.pos.x - car.pos.x) > 2.2) break;
  }
  expect(deepest, 'in the car (m)').toBeLessThan(0.01);
});

/** One use of a hand, with no wait after it. */
function hitWith(c: Case, tool: 'shove'): void {
  const o = c.w.officers[0]!;
  o.weapon = 0;
  o.pos = { x: c.who.pos.x, y: c.who.pos.y, z: c.who.pos.z + 0.8 };
  step(c.w, { ...emptyInput(c.w), yaw: 0, [tool]: true });
}

describe.each(HANDLED.filter((p) => p !== 'partner' && p !== 'Unit 14'))('shot in the leg: %s', (who) => {
  test('down, then up again, limping, with a trail of blood behind them', () => {
    const c = PEOPLE[who]!();
    const { w } = c;
    const id = c.aimed!;
    const seen = w.events.length;
    hitCivilian(w, id, 'leg', 30, 'officer', 'pistol', { part: 9, dir: { x: 0, y: 0, z: 1 } });
    expect(c.state()).toBe('down');
    // (Not a fixed wait: the fire crew falls over plenty without any help.)
    for (let n = 0; n < 30 * 12 && c.state() === 'down'; n++) step(w, emptyInput(w));
    expect(c.state(), 'never got up').not.toBe('down');
    run(w, 0.2);
    const civ = w.civilians.find((x) => x.id === id);
    expect(civ ? civ.sore : w.frames.at(-1)!.limps?.[id]).toBe('R');
    // (A medic has a patient to see to first.)
    for (let n = 0; n < 60 || (n < 1800 && !w.events.slice(seen).some((e) => e.type === 'drip')); n++) {
      if (n < 60) c.who.pos.x += 0.05;
      step(w, emptyInput(w));
    }
    expect(w.events.slice(seen).some((e) => e.type === 'drip')).toBe(true);
  });

  test('once is luck: a second round and they stay there', () => {
    const c = PEOPLE[who]!();
    const round = () =>
      hitCivilian(c.w, c.aimed!, 'leg', 30, 'officer', 'pistol', { part: 9, dir: { x: 0, y: 0, z: 1 } });
    round();
    run(c.w, 1);
    round();
    run(c.w, 12);
    expect(c.state()).toBe('down');
  });
});

describe.each(['bystander', 'passer-by'])('pushed about: %s', (who) => {
  test.each(['shove', 'punch'] as const)(
    'a %s frightens them, once they have caught their balance',
    (tool) => {
      const c = PEOPLE[who]!();
      const { w } = c;
      const civ = w.civilians.find((x) => x.id === c.aimed);
      use(tool, c);
      run(w, 2.5);
      if (civ) expect(civ.scared, 'stands there as if nothing happened').toBe(true);
      else expect(w.walkers[0]!.react?.mode).toBe('flee');
    },
  );
});

test('a round from a partner rocks an officer who stays on their feet', () => {
  const c = PEOPLE.partner!();
  use('pistol', c);
  expect(officerState(c.w.officers[1]!)).toBe('up');
  expect(c.w.events.some((e) => e.type === 'officerStagger' && e.oi === 1)).toBe(true);
});

test('somebody cowering has both feet on the ground', () => {
  const c = PEOPLE.bystander!();
  const civ = c.w.civilians.find((x) => x.id === c.aimed)!;
  civ.scared = true;
  civ.state = 'cower';
  run(c.w, 2);
  const sk = forwardKinematics(civ.pose, { x: 0, y: 0, z: 0 }, 0);
  for (const p of [sk.footL.p, sk.footR.p, sk.kneeL.p, sk.kneeR.p]) expect(p.y).toBeGreaterThan(-0.08);
  expect(Math.min(sk.footL.p.y, sk.kneeL.p.y), 'left leg in the air').toBeLessThan(0.07);
  expect(Math.min(sk.footR.p.y, sk.kneeR.p.y), 'right leg in the air').toBeLessThan(0.07);
});

test('the K9 handler, left behind, walks round a house to his dog and not through it', () => {
  const w = k9();
  const { dog, handler } = w.k9!;
  // Two spots with a wall between them and a way round it.
  const b = w.level.bounds;
  const spots: Vec3[][] = [];
  for (let x = b.minX + 6; x < b.maxX - 14 && spots.length < 4; x += 5)
    for (let z = b.minZ + 6; z < b.maxZ - 6 && spots.length < 4; z += 5) {
      const [from, to] = [
        { x, y: 0, z },
        { x: x + 8, y: 0, z },
      ];
      if (!walkable(w.level, from, from) || !walkable(w.level, to, to) || walkable(w.level, from, to))
        continue;
      if ((findPath(w.level, from, to)?.length ?? 0) > 1) spots.push([from, to]);
    }
  expect(spots.length).toBeGreaterThan(2);
  for (const [from, to] of spots) {
    Object.assign(handler.pos, from);
    let through = 0;
    for (let n = 0; n < 30 * 15; n++) {
      Object.assign(dog.pos, to);
      const was = { ...handler.pos };
      step(w, emptyInput(w));
      if (!walkable(w.level, was, handler.pos)) through++;
    }
    expect(through, 'walked through a wall').toBe(0);
    expect(Math.hypot(handler.pos.x - to!.x, handler.pos.z - to!.z), 'never got there').toBeLessThan(2.5);
  }
});

test('the K9 runs from a shove and from spray, and a punch only knocks him over', () => {
  for (const tool of ['shove', 'spray'] as const) {
    const c = PEOPLE['K9 dog']!();
    use(tool, c);
    expect(c.w.k9!.bolt, tool).toBeDefined();
    expect(c.w.k9!.down, tool).toBeUndefined();
  }
  const c = PEOPLE['K9 dog']!();
  use('punch', c);
  expect(c.w.events.some((e) => e.type === 'k9Hit' && e.by === 'punch')).toBe(true);
  run(c.w, 8);
  expect(c.w.k9!.down).toBeUndefined();
});

/** Dec 24: a hurt arm used to hang on suspects only. */
describe.each(['bystander', 'passer-by', 'medic', 'firefighter', 'K9 handler'])(
  'shot in the arm: %s',
  (who) => {
    test('that arm hangs once they are up again, and the other one does not', () => {
      const c = PEOPLE[who]!();
      hitCivilian(c.w, c.aimed!, 'arm', 25, 'officer', 'pistol', {
        part: 6,
        dir: { x: 1, y: 0, z: 0 },
        weapon: 'pistol',
      });
      run(c.w, 10);
      expect(c.state()).not.toBe('down');
      expect(c.w.frames.at(-1)!.arms).toEqual({ [c.aimed!]: 'R' });
    });
  },
);

test('an officer shot in the arm lets the one without the gun hang', () => {
  const c = PEOPLE.partner!();
  woundOfficer(c.w.officers[1]!, 'arm');
  run(c.w, 0.1);
  expect(c.w.frames.at(-1)!.arms).toEqual({ 'officer:1': 'L' });
});
