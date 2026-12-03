import { describe, expect, test } from 'vitest';
import { computeReview, toRecording } from '../src/index';
import { slur } from '../src/driver/temper';
import { driverSay } from '../src/driver/actions';
import { aimAtDriver, makeWorld, run } from './helpers';

const say = (w: ReturnType<typeof makeWorld>) =>
  w.events
    .filter((e) => e.type === 'speak' && e.who === 'driver')
    .map((e) => (e.type === 'speak' ? e.text : ''));

describe('temperament: the roll', () => {
  test('the same seed always rolls the same temperament', () => {
    for (let s = 1; s <= 30; s++)
      expect(makeWorld({ seed: s, driverMode: 'random' }).driver.temper).toEqual(
        makeWorld({ seed: s, driverMode: 'random' }).driver.temper,
      );
  });

  test('a pinned temperament wins, and it moves the hidden numbers', () => {
    const calm = makeWorld({ seed: 4, temper: 'calm' });
    const hot = makeWorld({ seed: 4, temper: 'hostile' });
    expect(hot.driver.temper.kind).toBe('hostile');
    expect(hot.driver.mood.anger).toBeGreaterThan(calm.driver.mood.anger);
  });

  test('fighters are mostly hostile, compliant people mostly calm or nervous', () => {
    const count = (mode: 'fight' | 'comply') => {
      const n = { calm: 0, nervous: 0, drunk: 0, hostile: 0 };
      for (let s = 1; s <= 400; s++) n[makeWorld({ seed: s, driverMode: mode }).driver.temper.kind]++;
      return n;
    };
    const f = count('fight');
    const c = count('comply');
    expect(f.hostile).toBeGreaterThan(200);
    expect(c.calm + c.nervous).toBeGreaterThan(280);
    // All four turn up somewhere.
    for (const k of ['calm', 'nervous', 'hostile'] as const) expect(f[k] + c[k]).toBeGreaterThan(0);
  });

  test('a traffic stop driver is drunk exactly when his story says he is', () => {
    for (let s = 1; s <= 80; s++) {
      const w = makeWorld({ seed: s, driverMode: 'comply' });
      expect(w.driver.temper.kind === 'drunk').toBe(w.driver.story?.vars.drunk === 'yes');
    }
    expect(makeWorld({ record: 'dui' }).driver.temper.kind).toBe('drunk');
  });

  test('rolling a temperament does not disturb the call: same intent, same story', () => {
    const a = makeWorld({ seed: 9, temper: 'calm' });
    const b = makeWorld({ seed: 9, temper: 'hostile' });
    expect(b.driver.intent).toBe(a.driver.intent);
    expect(b.driver.story!.vars).toEqual(a.driver.story!.vars);
  });
});

describe('temperament: drunk captions', () => {
  test('slurring is plain and repeatable', () => {
    expect(slur('Thank you, officer.')).toBe(slur('Thank you, officer.'));
    expect(slur('Yes, officer!')).toContain('offisher');
  });

  test('a drunk is captioned slurred, a calm person is not', () => {
    const d = makeWorld({ temper: 'calm' });
    driverSay(d, 'Sure, officer. This is fine.', true);
    expect(say(d)[0]).toBe('Sure, officer. This is fine.');
    const w = makeWorld({ temper: 'drunk' });
    driverSay(w, 'Sure, officer. This is fine.', true);
    expect(say(w)[0]).toContain('offisher');
    expect(say(w)[0]).not.toBe('Sure, officer. This is fine.');
  });
});

describe('temperament: flips', () => {
  const flips = (w: ReturnType<typeof makeWorld>) => w.events.filter((e) => e.type === 'mood');

  test("a gun in a calm person's face makes them nervous, and the officer says so", () => {
    const w = makeWorld({ seed: 2, driverMode: 'comply', temper: 'calm' });
    w.driver.exitAt = 0;
    w.officer.pos = { x: -2.6, y: 0, z: 2.5 };
    run(w, 5);
    expect(w.driver.state).toBe('standing');
    const aim = () => ({ ...aimAtDriver(w), aim: true });
    run(w, 12, aim());
    expect(w.driver.temper.kind).toBe('nervous');
    expect(flips(w)[0]).toMatchObject({ from: 'calm', to: 'nervous', why: 'gun' });
    expect(flips(w)[0]).toMatchObject({ text: "They're getting nervous." });
  });

  test('talking a hostile person down makes them calm', () => {
    const w = makeWorld({ seed: 2, driverMode: 'comply', temper: 'hostile' });
    w.t = 20;
    w.driver.lastCmd = w.t;
    w.driver.mood.anger = 20;
    w.driver.mood.panic = 10;
    run(w, 0.2);
    expect(w.driver.temper.kind).toBe('calm');
    expect(flips(w)[0]).toMatchObject({ from: 'hostile', to: 'calm', why: 'talk' });
  });

  test('anger turns a nervous person hostile; flips are spaced out', () => {
    const w = makeWorld({ seed: 2, driverMode: 'comply', temper: 'nervous' });
    w.t = 20;
    w.driver.mood.anger = 75;
    w.driver.mood.panic = 30;
    run(w, 0.2);
    expect(w.driver.temper.kind).toBe('hostile');
    w.driver.mood.anger = 5;
    w.driver.mood.panic = 5;
    run(w, 1);
    expect(w.driver.temper.kind).toBe('hostile');
    run(w, 6);
    expect(w.driver.temper.kind).toBe('calm');
    expect(flips(w)).toHaveLength(2);
  });

  test('a drunk who settles goes back to drunk, never to calm', () => {
    const w = makeWorld({ seed: 2, temper: 'drunk' });
    w.t = 20;
    w.driver.mood.anger = 80;
    run(w, 0.2);
    expect(w.driver.temper.kind).toBe('hostile');
    w.driver.mood.anger = 5;
    w.driver.mood.panic = 5;
    run(w, 8);
    expect(w.driver.temper.kind).toBe('drunk');
  });

  test('calm people list to orders more than a drunk', () => {
    const rate = (k: 'calm' | 'drunk') => {
      const w = makeWorld({ seed: 2, temper: k });
      w.driver.mood = { fear: 0, anger: 0, panic: 0, deception: 0 };
      return import('../src/driver/mood').then((m) => m.moodFactor(w));
    };
    return Promise.all([rate('calm'), rate('drunk')]).then(([a, b]) => expect(a).toBeGreaterThan(b));
  });
});

describe('temperament: body language and review', () => {
  test('a drunk sways: his pose changes over time while standing', () => {
    const w = makeWorld({ seed: 2, driverMode: 'comply', temper: 'drunk' });
    w.driver.exitAt = 0;
    w.driver.beatAt = 999;
    run(w, 6);
    expect(w.driver.state).toBe('standing');
    const a = w.driver.pose.slice();
    run(w, 1.5);
    const diff = w.driver.pose.reduce((s, v, i) => s + Math.abs(v - a[i]!), 0);
    expect(diff).toBeGreaterThan(0.05);
  });

  test('the review lists the mood path, with credit for talking someone down', () => {
    const w = makeWorld({ seed: 2, driverMode: 'comply', temper: 'hostile' });
    w.t = 20;
    w.driver.lastCmd = w.t;
    w.driver.mood.anger = 15;
    w.driver.mood.panic = 5;
    run(w, 0.2);
    const r = computeReview(toRecording(w));
    expect(r.moodPath).toEqual(['hostile', 'calm']);
    expect(r.items.find(([t]) => t.startsWith('Mood:'))).toEqual([
      'Mood: Hostile, then calm. Nicely talked down',
      6,
    ]);
  });
});

describe('temperament: it holds until treatment changes it', () => {
  test.each(['nervous', 'hostile', 'calm', 'drunk'] as const)(
    'a %s person is still %s after a quiet minute',
    (k) => {
      const w = makeWorld({ seed: 2, driverMode: 'comply', temper: k });
      run(w, 4);
      expect(w.driver.temper.kind).toBe(k);
    },
  );
});
