import { describe, expect, test } from 'vitest';
import type { SimEvent, Temper } from '@ci/shared';
import {
  BUTT_EVERY,
  BUTT_MIN_LINE,
  emptyInput,
  INTERRUPT_MOOD,
  stateHash,
  step,
  type World,
} from '../src/index';
import { say } from '../src/dialogue/floor';
import { COMMON } from '../src/dialogue/story';
import { heard, makeWorld, run } from './helpers';

type Spoken = Extract<SimEvent, { type: 'speak' | 'cmd' | 'ask' | 'radio' }>;
const TEMPERS: Temper[] = ['calm', 'nervous', 'drunk', 'hostile'];
const LONG =
  'So what happened was, I was at my cousin Darryl’s place, and he says to me, he says, you have to try this.';
const spoken = (w: World) =>
  w.events.filter((e): e is Spoken => ['speak', 'cmd', 'ask', 'radio'].includes(e.type));
const of = <T extends SimEvent['type']>(w: World, type: T) =>
  w.events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

function talking(temper: Temper, seed = 1): World {
  const w = makeWorld({ seed, temper });
  w.driver.exitAt = 0;
  run(w, 4);
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z + 0.4 };
  w.driver.beatAt = 9999;
  heard(w, 0, true);
  return w;
}
/** The person is a second into a long answer. */
function midAnswer(temper: Temper, seed = 1): World {
  const w = talking(temper, seed);
  say(w, { type: 'speak', who: 'driver', text: LONG });
  run(w, 1);
  return w;
}

describe('the officer cuts in on an answer', () => {
  for (const temper of TEMPERS) {
    test(`a ${temper} person stops at once and takes it the ${temper} way`, () => {
      const w = midAnswer(temper);
      const mood = { ...w.driver.mood };
      const at = w.t;
      step(w, { ...emptyInput(w), ask: 'name' });
      // Stopped within a fifth of a second (in fact the same tick), and the question is being asked.
      const cut = of(w, 'cutOff').find((e) => e.who === 'driver')!;
      expect(cut.t - at).toBeLessThanOrEqual(0.2);
      const q = spoken(w).at(-1)!;
      expect(q.type).toBe('ask');
      expect(q.t - at).toBeLessThanOrEqual(0.2);
      expect(of(w, 'interrupt')).toMatchObject([{ by: 'officer', mood: temper }]);
      // Their mood moves by what this kind of person makes of it.
      expect(w.driver.mood.anger - mood.anger).toBeCloseTo(INTERRUPT_MOOD[temper].anger, 0);
      expect(w.driver.mood.panic - mood.panic).toBeGreaterThanOrEqual(INTERRUPT_MOOD[temper].panic - 1);
      // And they say so, under the officer's line, from their own list.
      heard(w);
      const r = of(w, 'react').find((e) => e.t >= at)!;
      expect(r).toBeTruthy();
      expect(COMMON.interruptions[temper]).toContain(r.text);
      expect(r.t).toBeGreaterThanOrEqual(q.t);
      expect(r.t).toBeLessThan(q.t + q.dur!);
      // The question still gets its answer, after the officer has finished.
      const a = spoken(w).find((e) => e.type === 'speak' && e.who === 'driver' && e.t > q.t)!;
      expect(a.t).toBeGreaterThanOrEqual(q.t + q.dur!);
    });
  }

  test('the drunk one is the slowest to notice, the hostile one the quickest', () => {
    const delay = (temper: Temper) => {
      const w = midAnswer(temper);
      const at = w.t;
      step(w, { ...emptyInput(w), command: 'calm' });
      heard(w);
      return of(w, 'react').find((e) => e.t >= at)!.t - at;
    };
    expect(delay('hostile')).toBeLessThan(delay('calm'));
    expect(delay('calm')).toBeLessThan(delay('drunk'));
  });

  test('a flustered nervous person sometimes has to find their place before answering', () => {
    let lost = 0;
    let plain = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = midAnswer('nervous', seed);
      step(w, { ...emptyInput(w), ask: 'name' });
      heard(w);
      const a = [...spoken(w)].reverse().find((e) => e.type === 'speak' && e.who === 'driver')!;
      if (COMMON.lostPlace.some((l) => a.text.startsWith(l))) lost++;
      else plain++;
    }
    expect(lost).toBeGreaterThan(0);
    expect(plain).toBeGreaterThan(0);
  });

  test('an order mid-answer is obeyed exactly as it would be otherwise, with no hurt feelings', () => {
    const outcome = (mid: boolean) => {
      const w = talking('calm', 4);
      if (mid) {
        say(w, { type: 'speak', who: 'driver', text: LONG });
        run(w, 1);
      } else run(w, 1);
      const mood = { ...w.driver.mood };
      step(w, { ...emptyInput(w), command: 'hands' });
      const after = { ...w.driver.mood };
      run(w, 4);
      return { state: w.driver.state, d: after.anger - mood.anger, interrupts: of(w, 'interrupt').length, w };
    };
    const a = outcome(true);
    const b = outcome(false);
    expect(a.state).toBe(b.state);
    expect(a.d).toBeCloseTo(b.d, 5);
    expect(a.interrupts).toBe(0);
    expect(of(a.w, 'cutOff').some((e) => e.who === 'driver')).toBe(true);
  });
});

describe('people interrupt back', () => {
  /** Says the long calming line over and over, a while apart. */
  function lecture(temper: Temper, seed: number, times = 8): World {
    const w = talking(temper, seed);
    for (let i = 0; i < times; i++) {
      w.mission.cmdReadyAt = 0;
      step(w, { ...emptyInput(w), command: 'calm' });
      heard(w);
      run(w, 3);
    }
    return w;
  }
  const butts = (w: World) => of(w, 'interrupt').filter((e) => e.by === 'driver');

  test('hostile and drunk people sometimes cut into a long line; calm and nervous people never do', () => {
    // "Calm down" often works the first time, so a hostile person gets few chances: ask enough of them.
    // (Stops at the first one: playing all thirty of each can outlast the time limit on a slow machine.)
    const ever = (temper: Temper) =>
      Array.from({ length: 30 }, (_, i) => i + 1).some((seed) => butts(lecture(temper, seed)).length > 0);
    expect(ever('hostile')).toBe(true);
    expect(ever('drunk')).toBe(true);
    expect(ever('calm')).toBe(false);
    expect(ever('nervous')).toBe(false);
  });

  test('it stops the officer mid-line, is rare, and nobody ends up talking at once', () => {
    for (const temper of ['hostile', 'drunk'] as const)
      for (const seed of [1, 2, 3, 4]) {
        const w = lecture(temper, seed);
        const all = butts(w);
        for (let i = 1; i < all.length; i++)
          expect(all[i]!.t - all[i - 1]!.t).toBeGreaterThanOrEqual(BUTT_EVERY - 0.04);
        for (const b of all) {
          const cut = of(w, 'cutOff').find((e) => e.t === b.t);
          expect(cut?.who).toBe('officer');
          const line = spoken(w).find((e) => e.t === b.t)!;
          expect(line).toMatchObject({ type: 'speak', who: 'driver' });
          const over = [...spoken(w)].reverse().find((e) => e.t < b.t && e.type === 'cmd')!;
          expect(over.dur!).toBeGreaterThanOrEqual(BUTT_MIN_LINE);
          expect(b.t).toBeLessThan(over.t + over.dur!);
        }
        // Lines at the scene, each ended by its own finish or by the cut that stopped it, never overlap.
        const scene = spoken(w).filter(
          (e) => e.type !== 'radio' && !(e.type === 'speak' && e.who === 'dispatch'),
        );
        const cuts = of(w, 'cutOff').filter((c) => !c.radio);
        for (let i = 1; i < scene.length; i++) {
          const prev = scene[i - 1]!;
          const cut = cuts.find((c) => c.t > prev.t && c.t <= scene[i]!.t);
          const end = cut ? cut.t : prev.t + prev.dur!;
          expect(scene[i]!.t).toBeGreaterThanOrEqual(end - 0.001);
        }
      }
  });

  test('the same seed gives the same interruptions', () => {
    const a = lecture('hostile', 2);
    const b = lecture('hostile', 2);
    expect(a.events).toEqual(b.events);
    expect(stateHash(a)).toBe(stateHash(b));
  });
});
