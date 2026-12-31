import { IncidentSchema, loadLevel } from '@ci/shared';
import { addOfficer, createWorld, emptyInput, step, type Vehicle } from '@ci/sim';
import { PerspectiveCamera } from 'three';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { frameAt } from '../../client/src/video/frames';

/** Anybody hit by a car gets Unity's body: started once, the same at any picture speed, and at the end the rules' one again. */

afterAll(() => vi.unstubAllGlobals());
beforeEach(() => vi.resetModules());

const SPOT = { x: 0.2, y: 0, z: -14 };

async function hit(who: 'suspect:0' | 'officer:1', pictures: number | 'stutter', drawn = true) {
  const asked: string[] = [];
  const say =
    (what: string) =>
    (...a: (number | Float32Array)[]) =>
      void asked.push([what, ...a.map((x) => (typeof x === 'number' ? x : x.join(',')))].join(' '));
  const quiet = () => {};
  vi.stubGlobal('hosts', {
    limp: {
      Room: quiet, Thing: quiet, Again: quiet, Gun: quiet, Hit: quiet, Put: quiet, Things: quiet,
      Fall: say('fall'), Throw: say('throw'), Want: say('want'), Free: say('free'), Follow: say('follow'),
      Step: say('step'), Shape: say('shape'), Cars: say('cars'),
      // Unity's body, far enough from the rules' one to tell them apart.
      Body: (_: number, to: Float32Array) => void to.fill(50),
    },
  }); // prettier-ignore
  const { bodies, limpOf } = await import('../bridge/limp');
  const { elsewhere } = await import('../../client/src/render/elsewhere');
  const incident = { ...IncidentSchema.parse(incidentJson), scenes: undefined };
  const w = createWorld(loadLevel(levelJson), incident, { seed: 2, driverMode: 'comply' });
  addOfficer(w, 'B');
  bodies(() => w);
  const him = who === 'suspect:0' ? w.driver : w.officers[1]!;
  const car = { id: 'runs', pos: { ...SPOT, z: SPOT.z + 6 }, yaw: Math.PI, speed: 0, steer: 0, lights: false, siren: false, seats: [-1], police: true } as Vehicle; // prettier-ignore
  const eye = new PerspectiveCamera();
  let ours = 0;
  let next = 0;
  let off = 0;
  for (let n = 0; n < 200; n++) {
    if (n === 10) w.cars.push(car);
    if (n >= 10 && !w.events.some((e) => e.type === 'carHit')) {
      Object.assign(him.pos, SPOT);
      if (him === w.driver) w.driver.state = 'standing';
      car.speed = 11;
    } else car.speed *= 0.95;
    step(w, emptyInput(w));
    const gap = pictures === 'stutter' ? [0.004, 0.21, 0.03][n % 3]! : 1 / pictures;
    for (; next < w.t; next += gap) {
      const f = frameAt(w.frames, next);
      if (f) elsewhere.picture?.(f, eye);
      if (!drawn) continue;
      const r = f && f.t > w.t - 0.2 ? limpOf(w, f, who) : null;
      if (!r) continue;
      const seen = elsewhere.limp!(who, f!, r);
      if (seen) ours++;
      off = Math.max(...(seen ?? r).map((v, i) => Math.abs(v - r[i]!)));
    }
  }
  return { asked, ours, off };
}

test.each(['suspect:0', 'officer:1'] as const)('%s', async (who) => {
  const { asked, ours, off } = await hit(who, 60);
  expect(asked.filter((a) => a.startsWith('throw'))).toHaveLength(1);
  expect(asked.some((a) => a.startsWith('shape'))).toBe(true);
  expect(ours).toBeGreaterThan(60);
  // In the last picture he lies on the ground he lies on, he is where the rules have him.
  expect(off).toBeLessThan(1e-6);
  expect(asked.some((a) => a.startsWith('free'))).toBe(true);
  // Until he is let go of; how long the empty room goes on after that is all the same.
  const flight = (all: string[]) =>
    all.slice(
      0,
      all.findIndex((a) => a.startsWith('free')),
    );
  for (const pictures of [31, 125, 'stutter'] as const) {
    vi.resetModules();
    expect(flight((await hit(who, pictures)).asked)).toEqual(flight(asked));
  }
});

// Two players had the next body 18 cm apart: the one who was run over first does not see himself, and never threw himself.
test('the same for the one who is run over', async () => {
  const seen = (await hit('officer:1', 60)).asked;
  vi.resetModules();
  const own = (await hit('officer:1', 60, false)).asked;
  expect(own.filter((a) => a.startsWith('throw'))).toHaveLength(1);
  expect(own).toEqual(seen);
});

// Eric: physical things work on every kind of character. Only suspects fell the new way when nothing but a car had hit them.
test('an officer who goes down without a car', async () => {
  const thrown: number[] = [];
  const quiet = () => {};
  vi.stubGlobal('hosts', {
    falls: {},
    limp: {
      Room: quiet, Thing: quiet, Again: quiet, Gun: quiet, Hit: quiet, Put: quiet, Things: quiet, Fall: quiet, Want: quiet,
      Free: quiet, Follow: quiet, Step: quiet, Shape: quiet, Cars: quiet, Body: (_: number, to: Float32Array) => void to.fill(50),
      Throw: (who: number) => void thrown.push(who),
    },
  }); // prettier-ignore
  const { bodies, limpOf } = await import('../bridge/limp');
  const { elsewhere } = await import('../../client/src/render/elsewhere');
  const { officerFalls } = await import('../../sim/src/officerDown');
  const incident = { ...IncidentSchema.parse(incidentJson), scenes: undefined };
  const w = createWorld(loadLevel(levelJson), incident, { seed: 2, driverMode: 'comply' });
  addOfficer(w, 'B');
  bodies(() => w);
  const eye = new PerspectiveCamera();
  let ours = 0;
  for (let n = 0; n < 60; n++) {
    if (n < 10) Object.assign(w.officers[1]!.pos, SPOT);
    if (n === 10) officerFalls(w, w.officers[1]!, { ...SPOT, x: SPOT.x - 3 }, 3);
    step(w, emptyInput(w));
    const f = w.frames.at(-1)!;
    elsewhere.picture?.(f, eye);
    const r = limpOf(w, f, 'officer:1');
    if (r && elsewhere.limp!('officer:1', f, r)) ours++;
  }
  expect(thrown).toHaveLength(1);
  expect(ours).toBeGreaterThan(20);
});

// A taser is a shaky tense-up on his feet, then down: Unity has him from the moment he tips over, never before, and once.
test('an officer who is tased', async () => {
  const seen: string[] = [];
  const quiet = () => {};
  vi.stubGlobal('hosts', {
    falls: {}, shocks: true,
    limp: {
      Room: quiet, Thing: quiet, Again: quiet, Gun: quiet, Hit: quiet, Put: quiet, Things: quiet, Fall: quiet, Want: quiet,
      Free: quiet, Follow: quiet, Step: quiet, Shape: quiet, Cars: quiet, Body: (_: number, to: Float32Array) => void to.fill(50),
      Throw: () => void seen.push('throw'), Shock: () => void seen.push('shock'),
    },
  }); // prettier-ignore
  const { bodies } = await import('../bridge/limp');
  const { elsewhere } = await import('../../client/src/render/elsewhere');
  const { dropPerson } = await import('../../sim/src/bodies');
  const incident = { ...IncidentSchema.parse(incidentJson), scenes: undefined };
  const w = createWorld(loadLevel(levelJson), incident, { seed: 2, driverMode: 'comply' });
  addOfficer(w, 'B');
  bodies(() => w);
  const eye = new PerspectiveCamera();
  let over = 0;
  for (let n = 0; n < 120; n++) {
    if (n < 10) Object.assign(w.officers[1]!.pos, SPOT);
    if (n === 10) {
      Object.assign(w.officers[1]!, {
        alive: false,
        down: { at: w.t, until: w.t + 6, prog: 0, heldAt: -1, tased: true },
      });
      dropPerson(w, 'officer:1', 'tase');
      const z = w.bodies!['officer:1']!.rd.tased!;
      over = z.at + z.lock + z.low;
    }
    step(w, emptyInput(w));
    elsewhere.picture?.(w.frames.at(-1)!, eye);
    if (over && w.t < over) expect(seen).toEqual([]);
  }
  expect(seen).toEqual(['throw', 'shock']);
});

// He sat down politely in a takedown: Unity only heard how fast his hips went, and not that he was pushed over by the neck.
test('a suspect who is taken down is thrown', async () => {
  const seen: string[] = [];
  let [neck, hips] = [0, 0];
  const quiet = () => {};
  vi.stubGlobal('hosts', {
    falls: {},
    limp: {
      Room: quiet, Thing: quiet, Again: quiet, Gun: quiet, Hit: quiet, Put: quiet, Things: quiet, Want: quiet, Free: quiet,
      Follow: quiet, Step: quiet, Shape: quiet, Cars: quiet, Body: (_: number, to: Float32Array) => void to.fill(50),
      Fall: () => void seen.push('fall'),
      Throw: (_: number, now: Float32Array, was: Float32Array, dt: number) => {
        seen.push('throw');
        const fast = (i: number) => Math.hypot(now[i]! - was[i]!, now[i + 2]! - was[i + 2]!) / dt;
        [neck, hips] = [fast(3), fast(6)];
      },
    },
  }); // prettier-ignore
  const { bodies } = await import('../bridge/limp');
  const { elsewhere } = await import('../../client/src/render/elsewhere');
  const { startRagdoll } = await import('../../sim/src/ragdoll/control');
  const incident = { ...IncidentSchema.parse(incidentJson), scenes: undefined };
  const w = createWorld(loadLevel(levelJson), incident, { seed: 2, driverMode: 'comply' });
  bodies(() => w);
  const eye = new PerspectiveCamera();
  for (let n = 0; n < 40; n++) {
    if (n < 10) {
      Object.assign(w.driver.pos, SPOT);
      w.driver.state = 'standing';
    }
    if (n === 10) {
      startRagdoll(w, 'takedown');
      w.driver.state = 'prone';
    }
    step(w, emptyInput(w));
    elsewhere.picture?.(w.frames.at(-1)!, eye);
  }
  expect(seen).toEqual(['throw']);
  expect(neck).toBeGreaterThan(hips * 1.5);
});
