import { dist2d } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, useHint, type World, type WorldOpts } from '../src';
import {
  CALM_CIV_DOG_LINES,
  CALM_CIV_OFFICER_LINES,
  CALM_DOG_LINES,
  CALM_OFFICER_LINES,
  CRISIS_DOG_LINES,
  CRISIS_OFFICER_LINES,
} from '../src/k9Calm';
import { CATALOG } from '../test/content';
import { callOf, talkAt } from './talkAt';

/** Sergeant Biscuit sits with somebody frightened (Eric's K9 plan): leans on them, and they come down slowly. */
const did = (w: World, r: string) => w.events.filter((e) => e.type === 'k9' && e.result === r).length;
const said = (w: World, lines: readonly string[]) =>
  w.events.filter((e) => e.type === 'speak' && lines.includes(e.text));

/** Steps the call, checking every tick that he walks on his own feet. */
function run(w: World, secs: number, until: () => boolean = () => false): boolean {
  for (let i = 0; i < secs * 30 && !until(); i++) {
    const was = { ...w.k9!.dog.pos };
    const h = { ...w.k9!.handler.pos };
    step(w, emptyInput(w));
    expect(dist2d(was, w.k9!.dog.pos)).toBeLessThan(0.25);
    expect(dist2d(h, w.k9!.handler.pos)).toBeLessThan(0.25);
  }
  return until();
}

/** A traffic stop, his sniff done, and the driver out of the car and frightened. */
function scared(seed: number): World {
  const w = createWorld(CATALOG.levels['route9']!, callOf('traffic-stop'), {
    seed,
    driverMode: 'comply',
    temper: 'nervous',
    twists: 'none',
    k9: true,
  });
  step(w, emptyInput(w));
  expect(run(w, 60, () => w.k9?.phase === 'result')).toBe(true);
  const d = w.driver;
  d.pos = { x: w.officer.pos.x + 1, y: 0, z: w.officer.pos.z + 3 };
  d.state = 'standing';
  d.t = 0;
  d.mood = { fear: 70, anger: 30, panic: 55, deception: 0 };
  d.compliance = 20;
  return w;
}
const leaning = (w: World) => w.k9!.dog.mode === 'lean';

/** Any other call, with the dog already there and waiting. */
function elsewhere(id: string, level = 'neighborhood'): World {
  const w = createWorld(CATALOG.levels[level]!, callOf(id), {
    seed: 5,
    driverMode: 'comply',
    twists: 'none',
  });
  const at = { x: w.officer.pos.x, y: 0, z: w.officer.pos.z };
  w.k9 = {
    phase: 'result',
    at: 0,
    since: 0,
    dog: { pos: { ...at }, yaw: 0, mode: 'sit' },
    handler: { pos: { ...at }, yaw: 0 },
    path: [],
    home: { ...at },
    hit: false,
  };
  return w;
}

describe('the K9 with somebody frightened', () => {
  test('he goes over by himself, leans on them, and they come down slowly and talk', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const w = scared(seed);
      expect(
        run(w, 20, () => leaning(w)),
        `seed ${seed}`,
      ).toBe(true);
      expect(dist2d(w.k9!.dog.pos, w.driver.pos)).toBeLessThan(0.5);
      expect(useHint(w)).not.toBe('F  Pet Sergeant Biscuit');
      const [was, easy] = [{ ...w.driver.mood }, w.driver.compliance];
      run(w, 1);
      expect(was.fear - w.driver.mood.fear).toBeLessThan(5);
      expect(w.driver.compliance - easy).toBeLessThan(4);
      run(w, 40, () => !w.k9!.calm);
      expect(w.driver.mood.fear, `seed ${seed}`).toBeLessThan(was.fear - 25);
      expect(w.driver.mood.panic).toBeLessThan(was.panic);
      expect(w.driver.mood.fear).toBeGreaterThan(10);
      expect(w.driver.compliance).toBeLessThan(easy + 25);
      expect(said(w, CALM_DOG_LINES), `seed ${seed}`).toHaveLength(1);
      expect(said(w, CALM_OFFICER_LINES), `seed ${seed}`).toHaveLength(1);
      // Once per person, and he still goes home.
      Object.assign(w.driver.mood, { fear: 90, panic: 60 });
      expect(run(w, 60, () => w.k9!.phase === 'gone')).toBe(true);
      expect(did(w, 'calm')).toBe(1);
    }
  });

  test('a weapon, a runner, cuffs or an aimed gun: he goes back to his handler', () => {
    const stops: Record<string, (w: World) => void> = {
      gun: (w) => (w.driver.gunOut = true),
      knife: (w) => (w.driver.knifeOut = true),
      boxCutter: (w) => (w.driver.stage = { body: 'stand', arms: 'free', busy: false, hold: 'boxCutter' }),
      cuffs: (w) => (w.driver.state = 'cuffed'),
      runs: (w) => (w.driver.state = 'flee'),
    };
    for (const [name, stop] of Object.entries(stops)) {
      const w = scared(3);
      run(w, 20, () => leaning(w));
      stop(w);
      step(w, emptyInput(w));
      expect(w.k9!.calm?.phase, name).toBe('back');
      expect(w.k9!.dog.mode, name).not.toBe('lean');

      const never = scared(3);
      stop(never);
      run(never, 3);
      expect(did(never, 'calm'), name).toBe(0);
    }
  });

  test('somebody who walks off with him there has him walking along', () => {
    const w = scared(4);
    run(w, 20, () => leaning(w));
    w.driver.pos = { ...w.driver.pos, x: w.driver.pos.x - 2 };
    step(w, emptyInput(w));
    expect(w.k9!.dog.mode).toBe('walk');
    expect(run(w, 6, () => leaning(w))).toBe(true);
    expect(did(w, 'calm')).toBe(1);
  });

  test('a frightened bystander on another kind of call gets up off the floor', () => {
    const w = elsewhere('person-in-crisis');
    // Not the pond's own rules: any call with a bystander.
    w.incident = { ...w.incident, id: 'some-other-call' };
    delete w.driver.stage;
    w.driver.mood = { fear: 0, anger: 0, panic: 0, deception: 0 };
    delete w.scene;
    const c = w.civilians[0]!;
    Object.assign(c, { scared: true, state: 'cower', behavior: 'freeze' });
    expect(run(w, 30, () => leaning(w))).toBe(true);
    expect(w.k9!.calm!.who).toBe('c:jogger');
    run(w, 5);
    expect(c.state).toBe('cower');
    run(w, 5);
    expect(c.state).toBe('idle');
    expect(c.scared).toBe(false);
    run(w, 30, () => !w.k9!.calm);
    expect(said(w, CALM_CIV_DOG_LINES)).toHaveLength(1);
    expect(said(w, CALM_CIV_OFFICER_LINES).length).toBeLessThan(2);
  });

  test('the same seed and inputs give the same dog', () => {
    const play = () => {
      const w = scared(7);
      run(w, 25);
      return JSON.stringify([w.k9, w.driver.mood, w.driver.compliance, w.events]);
    };
    expect(play()).toBe(play());
  });

  test('he never does it on a Real Call', () => {
    const w = scared(2);
    w.incident = { ...w.incident, real: { ...w.incident.real } as NonNullable<typeof w.incident.real> };
    run(w, 8);
    expect(did(w, 'calm')).toBe(0);
  });
});

describe('the K9 at the pond', () => {
  const ASK = 'Are you thinking about suicide?';
  const talk = (last: string, more: Partial<WorldOpts> = {}) =>
    talkAt('person-in-crisis', [ASK, last], 'comply', undefined, 'park', { k9: true, ...more });

  test('he waits well back until the blade is down, then sits with him to the end', () => {
    let lines = 0;
    for (const last of ["Let's wait here for the medics.", 'Do you want to call her?'])
      for (let seed = 1; seed <= 2; seed++) {
        const w = talk(last, { seed });
        const why = `${last} seed ${seed}`;
        const down = w.events.find((e) => e.type === 'flag' && e.name === 'bladeDown')!.t;
        const sat = w.events.find((e) => e.type === 'k9' && e.result === 'calm');
        expect(sat, why).toBeDefined();
        expect(sat!.t).toBeGreaterThan(down);
        for (const f of w.frames)
          if (f.k9 && f.driver.hold === 'boxCutter')
            expect(dist2d(f.k9.dog.pos, f.driver.pos), why).toBeGreaterThan(6);
        // Dispatch's warning about the blade still comes first.
        const heard = w.events.filter((e) => e.type === 'radio');
        expect(heard[0]!.text).toContain('with a blade');
        expect(heard[0]!.t).toBeLessThan(15);
        expect(w.mission.endReason, why).toBe('cleared');
        expect(did(w, 'alert') + did(w, 'clear') + did(w, 'sent')).toBe(0);
        expect(said(w, CRISIS_DOG_LINES), why).toHaveLength(1);
        // None of the lines cut anybody off.
        expect(
          w.events.some(
            (e) => e.type === 'cutOff' && said(w, CRISIS_DOG_LINES).some((x) => x.t <= e.t && e.t < x.t + 1),
          ),
        ).toBe(false);
        lines += said(w, CRISIS_OFFICER_LINES).length;
      }
    expect(lines).toBeGreaterThan(1);
  });

  test('if he runs, nobody sends the dog', () => {
    const w = elsewhere('person-in-crisis');
    w.driver.state = 'flee';
    expect(useHint(w)).not.toBe('F  Send Sergeant Biscuit');
    run(w, 6);
    expect(did(w, 'sent')).toBe(0);
  });

  // In two halves: a hundred towns in one test ran out of time on GitHub's slower machines.
  test.each([0, 50])(
    'he comes to some of these calls, not all, and to none when told to stay away (%i on)',
    (from) => {
      const at = (seed: number, more: Partial<WorldOpts> = {}, inc = callOf('person-in-crisis')) => {
        const w = createWorld(CATALOG.levels['neighborhood']!, inc, { seed, driverMode: 'comply', ...more });
        step(w, emptyInput(w));
        return w.k9;
      };
      let came = 0;
      for (let seed = from + 1; seed <= from + 50; seed++) {
        if (at(seed * 7919)) came++;
        if (seed - from < 5) expect(at(seed * 7919, { k9: false })).toBeFalsy();
      }
      expect(came).toBeGreaterThan(8);
      expect(came).toBeLessThan(27);
    },
  );
});
