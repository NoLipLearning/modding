import { describe, expect, test } from 'vitest';
import type { CommandId, TwistId } from '@ci/shared';
import {
  availableOrders,
  computeReview,
  createWorld,
  emptyInput,
  smartDefault,
  step,
  toRecording,
  visibleCues,
  type World,
} from '../src/index';
import { aimAtDriver, incident, level, makeWorld, heard, run, runUntil } from './helpers';

const say = (w: World, command: CommandId) => {
  step(w, { ...emptyInput(w), command });
  heard(w, 1.2);
};
const types = (w: World) => w.events.map((e) => e.type);
const twistsFired = (w: World) => w.events.flatMap((e) => (e.type === 'twist' ? [e.id] : []));

function standing(intent: 'fight' | 'comply' | 'flee', twists: TwistId[] = []): World {
  const w = makeWorld({ driverMode: intent, twists, temper: 'calm', personality: 'nervous' });
  w.officer.pos = { x: -2.6, y: 0, z: 2.5 };
  w.driver.exitAt = 0;
  expect(runUntil(w, (x) => x.driver.state === 'standing', 5)).toBe(true);
  w.driver.beatAt = 999;
  return w;
}

describe('twist rolls', () => {
  test('no twists unless asked for, so scripted runs stay exact', () => {
    expect(makeWorld({ seed: 4 }).twists).toEqual([]);
  });

  test('random rolls are seeded, respect intent and cap at 2', () => {
    let any = 0;
    for (let s = 1; s <= 300; s++) {
      const a = makeWorld({ seed: s, driverMode: 'random', twists: 'random' });
      const b = makeWorld({ seed: s, driverMode: 'random', twists: 'random' });
      expect(a.twists).toEqual(b.twists);
      expect(a.twists.length).toBeLessThanOrEqual(2);
      for (const id of a.twists) {
        const def = incident.twists!.find((t) => t.id === id)!;
        expect(def.intents).toContain(a.driver.intent);
      }
      if (a.twists.length) any++;
    }
    expect(any).toBeGreaterThan(60);
  });

  test('twists do not change the intent roll', () => {
    for (let s = 1; s <= 50; s++) {
      const a = createWorld(level, incident, { seed: s, driverMode: 'random' });
      const b = createWorld(level, incident, { seed: s, driverMode: 'random', twists: 'random' });
      expect(a.driver.intent).toBe(b.driver.intent);
    }
  });

  test('"As it happened" uses the real call\'s twists (none)', () => {
    expect(makeWorld({ driverMode: 'asHappened', twists: 'asHappened' }).twists).toEqual([]);
  });
});

describe('orders and talk', () => {
  test('"knees" keeps him kneeling; "ground" then puts him prone', () => {
    const w = standing('comply');
    say(w, 'hands');
    say(w, 'knees');
    say(w, 'knees');
    expect(w.driver.state).toBe('kneeling');
    run(w, 3);
    expect(w.driver.state).toBe('kneeling');
    say(w, 'ground');
    run(w, 2);
    expect(w.driver.state).toBe('prone');
  });

  test('every talk line gets a spoken answer from the driver', () => {
    for (const id of ['license', 'weapons', 'whose', 'calm', 'explain'] as const) {
      const w = standing('comply');
      const before = w.events.length;
      say(w, id);
      const after = w.events.slice(before);
      expect(after.some((e) => e.type === 'speak' && e.who === 'driver')).toBe(true);
    }
  });

  test('radio calls answer on the radio and do not count as orders', () => {
    const w = standing('comply');
    say(w, 'backup');
    expect(types(w)).toContain('radio');
    expect(w.mission.cmdTotal).toBe(0);
  });

  test('shouting the same order three times fast is over-aggressive and winds him up', () => {
    const w = standing('comply');
    const anger0 = w.driver.mood.anger;
    for (let i = 0; i < 3; i++) say(w, 'stop');
    expect(types(w)).toContain('aggression');
    expect(w.driver.mood.anger).toBeGreaterThan(anger0);
  });

  test('keeping a gun on a suspect with his hands up is over-aggressive', () => {
    const w = standing('comply');
    say(w, 'hands');
    say(w, 'hands');
    expect(w.driver.state).toBe('hands_up');
    run(w, 6, { ...aimAtDriver(w), aim: true });
    expect(w.events.find((e) => e.type === 'aggression')).toMatchObject({
      reason: 'kept a gun pointed at a suspect who was complying',
    });
  });

  test('de-escalation lowers anger and panic', () => {
    const w = standing('fight');
    const m0 = { ...w.driver.mood };
    say(w, 'calm');
    expect(w.driver.mood.anger).toBeLessThan(m0.anger);
    expect(w.driver.mood.panic).toBeLessThan(m0.panic);
  });

  test('panic flips a compliant driver into running', () => {
    const w = standing('comply');
    w.driver.mood.panic = 95;
    run(w, 0.1);
    expect(w.driver.intent).toBe('flee');
    expect(twistsFired(w)).toContain('panic');
  });
});

describe('twists', () => {
  test('stall: stays in the car until the stop is explained', () => {
    const w = makeWorld({ twists: ['stall'] });
    w.officer.pos = { x: -2.2, y: 0, z: 6.5 };
    run(w, 1);
    expect(w.driver.state).toBe('in_car');
    say(w, 'out');
    expect(w.driver.state).toBe('in_car');
    expect(twistsFired(w)).toContain('stall');
    say(w, 'explain');
    say(w, 'out');
    expect(['exiting', 'standing']).toContain(w.driver.state);
  });

  test('waistband: a pat-down finds the gun, and the review credits it', () => {
    const w = standing('fight', ['waistband']);
    // Orders back to back, the way they are shouted (each one cuts in on the last).
    const order = (id: CommandId) => {
      step(w, { ...emptyInput(w), command: id });
      run(w, 1.2);
    };
    order('hands');
    order('knees');
    for (let i = 0; i < 4 && w.driver.state !== 'kneeling'; i++) order('knees');
    expect(w.driver.state).toBe('kneeling');
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
    say(w, 'search');
    expect(w.events.find((e) => e.type === 'search')).toMatchObject({ found: 'gun' });
    // The pat-down lists what it found, gun first (playtest Dec 10).
    const ev = w.events.find((e) => e.type === 'search');
    expect(ev?.type === 'search' && ev.finds?.[0]?.kind).toBe('gun');
    expect(w.driver.waistGun).toBe(false);
    run(w, 20);
    expect(w.driver.gunOut).toBe(false);
    const r = computeReview(toRecording(w));
    expect(r.truth.text).toContain('waistband');
    expect(r.items.map((i) => i[0])).toContain('Patted the suspect down before transport');
  });

  test('waistband: left unsearched, he pulls it later', () => {
    const w = standing('fight', ['waistband']);
    expect(runUntil(w, (x) => x.driver.gunOut, 20)).toBe(true);
    expect(twistsFired(w)).toContain('waistband');
    expect(types(w)).not.toContain('reach');
  });

  test('pull away: he yanks free mid-cuffing', () => {
    const w = standing('flee', ['pullAway']);
    w.driver.state = 'prone';
    w.driver.t = 0;
    w.driver.fledOnce = true;
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
    run(w, 2, { interact: true });
    expect(twistsFired(w)).toContain('pullAway');
    expect(types(w)).not.toContain('cuffed');
  });

  test('bolt during the pat-down', () => {
    const w = standing('flee', ['boltPatdown']);
    w.driver.fledOnce = false;
    w.driver.state = 'kneeling';
    w.driver.stayKneel = true;
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
    say(w, 'search');
    expect(twistsFired(w)).toContain('boltPatdown');
    expect(w.driver.state).toBe('flee');
  });

  test('fake surrender: hands up, then a reach for the gun', () => {
    const w = standing('fight', ['fakeSurrender']);
    w.driver.state = 'hands_up';
    w.driver.compliance = 90;
    expect(runUntil(w, (x) => x.driver.gunOut, 8)).toBe(true);
    expect(twistsFired(w)).toContain('fakeSurrender');
  });

  test('lies about the car: running the plate exposes it', () => {
    const w = standing('comply', ['liesCar']);
    const p0 = w.driver.mood.panic;
    say(w, 'whose');
    say(w, 'plate');
    expect(twistsFired(w)).toContain('liesCar');
    expect(w.driver.mood.panic).toBeGreaterThan(p0);
  });
});

describe('wheel menu', () => {
  test('orders change with the situation and the smart default fits', () => {
    const w = makeWorld();
    expect(availableOrders(w)[0]).toBe('out');
    expect(smartDefault(w)).toBe('out');
    expect(visibleCues(w)).toContain('in vehicle');
    w.driver.state = 'armed';
    w.driver.gunOut = true;
    expect(smartDefault(w)).toBe('drop');
    expect(visibleCues(w)).toContain('GUN');
    expect(availableOrders(w).length).toBeLessThanOrEqual(5);
  });

  test('Handcuff from the wheel keeps cuffing without holding X', () => {
    const w = standing('comply');
    w.driver.state = 'prone';
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
    expect(smartDefault(w)).toBe('cuff');
    step(w, { ...emptyInput(w), command: 'cuff' });
    run(w, 2);
    expect(w.driver.state).toBe('cuffed');
    expect(smartDefault(w)).toBe('search');
  });
});
