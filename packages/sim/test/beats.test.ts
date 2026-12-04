import { describe, expect, test } from 'vitest';
import type { SimEvent, Temper } from '@ci/shared';
import {
  ACK_EVERY,
  BEATS,
  emptyInput,
  LIE_BEAT,
  PANIC_AT,
  PANIC_BEAT,
  REACT_EVERY,
  REACT_MIN_LINE,
  stateHash,
  step,
  type World,
} from '../src/index';
import { driverSay } from '../src/driver/actions';
import { COMMON } from '../src/dialogue/story';
import { heard, makeWorld, run } from './helpers';

type Spoken = Extract<SimEvent, { type: 'speak' | 'cmd' | 'ask' | 'radio' }>;
type React = Extract<SimEvent, { type: 'react' }>;
const TEMPERS: Temper[] = ['calm', 'nervous', 'drunk', 'hostile'];
const QUESTIONS = ['name', 'from', 'drinking', 'owner', 'headed'] as const;
/** A thirtieth of a second: the floor only looks once a tick. */
const TICK = 0.04;

const spoken = (w: World) =>
  w.events.filter((e): e is Spoken => ['speak', 'cmd', 'ask', 'radio'].includes(e.type));
const reacts = (w: World) => w.events.filter((e): e is React => e.type === 'react');

/** A stop with the person out of the car, the officer beside him, and nothing else going on. */
function talking(temper: Temper, seed = 1): World {
  const w = makeWorld({ seed, temper });
  w.driver.exitAt = 0;
  run(w, 4);
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z + 0.4 };
  w.driver.beatAt = 9999;
  heard(w, 0, true);
  return w;
}

/** Asks one question and gives back the seconds of quiet between its end and the answer's start. */
function gapAfter(w: World, ask: (typeof QUESTIONS)[number]): { gap: number; tell: boolean } | null {
  const from = w.events.length;
  step(w, { ...emptyInput(w), ask });
  heard(w);
  const fresh = w.events.slice(from);
  const q = fresh.find((e): e is Spoken => e.type === 'ask');
  const a = fresh.find((e): e is Spoken => e.type === 'speak' && e.who === 'driver' && e.t > (q?.t ?? 0));
  // Cut off mid-question by the person (step 4): there is no pause to measure.
  if (!q || !a || fresh.some((e) => e.type === 'interrupt')) return null;
  return { gap: a.t - (q.t + q.dur!), tell: fresh.some((e) => e.type === 'tell' && e.kind === 'hesitate') };
}

describe('the pause before an answer', () => {
  for (const temper of TEMPERS) {
    test(`a ${temper} person starts answering inside the ${temper} range`, () => {
      const [lo, hi] = BEATS[temper];
      const gaps: number[] = [];
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const w = talking(temper, seed);
        w.driver.mood.panic = Math.min(w.driver.mood.panic, PANIC_AT - 30);
        for (const q of QUESTIONS) {
          const g = gapAfter(w, q);
          // A hesitation is a longer silence on purpose; it is checked on its own below.
          if (g && !g.tell) gaps.push(g.gap);
        }
      }
      expect(gaps.length).toBeGreaterThan(10);
      for (const g of gaps) {
        expect(g).toBeGreaterThanOrEqual(lo - TICK);
        // A lie adds its own beat on top.
        expect(g).toBeLessThanOrEqual(hi + LIE_BEAT[1] + TICK);
      }
      // Truthful answers alone stay inside the plain range, and they are not all the same length.
      const plain = gaps.filter((g) => g <= hi + TICK);
      expect(plain.length).toBeGreaterThan(5);
      expect(Math.max(...plain) - Math.min(...plain)).toBeGreaterThan(0.05);
    });
  }

  test('the four moods are in order: hostile snaps back, the drunk one takes longest', () => {
    const mean = (temper: Temper) => {
      const gaps: number[] = [];
      for (const seed of [1, 2, 3, 4]) {
        const w = talking(temper, seed);
        w.driver.mood.panic = 0;
        for (const q of QUESTIONS) {
          const g = gapAfter(w, q);
          if (g && !g.tell) gaps.push(g.gap);
        }
      }
      return gaps.reduce((a, b) => a + b, 0) / gaps.length;
    };
    const [hostile, calm, nervous, drunk] = [mean('hostile'), mean('calm'), mean('nervous'), mean('drunk')];
    expect(hostile).toBeLessThan(calm);
    expect(calm).toBeLessThan(nervous);
    expect(nervous).toBeLessThan(drunk);
  });

  test('a panicking person answers almost before the question is done', () => {
    const w = talking('drunk');
    w.driver.mood.panic = PANIC_AT + 10;
    const from = w.events.length;
    step(w, { ...emptyInput(w), command: 'calm' });
    heard(w);
    const q = spoken(w).find((e) => w.events.indexOf(e) >= from && e.type === 'cmd')!;
    w.driver.mood.panic = PANIC_AT + 10;
    const at = w.t;
    driverSay(w, 'Please, please, I did not do anything!', true);
    heard(w);
    const a = spoken(w).find((e) => e.t >= at && e.type === 'speak' && e.who === 'driver')!;
    expect(q).toBeTruthy();
    expect(a.t - at).toBeLessThanOrEqual(PANIC_BEAT[1] + TICK);
  });

  test('a hesitation is a longer silence than the mood alone', () => {
    let seen = 0;
    for (let seed = 1; seed <= 30 && seen < 3; seed++) {
      const w = talking('nervous', seed);
      w.driver.mood.panic = 60;
      for (const q of QUESTIONS) {
        const g = gapAfter(w, q);
        if (!g?.tell) continue;
        seen++;
        expect(g.gap).toBeGreaterThan(BEATS.nervous[0] + 1);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('short reactions', () => {
  /** A long talk with every mood, asking and calming in turn. */
  function longTalk(temper: Temper, seed: number): World {
    const w = talking(temper, seed);
    for (let i = 0; i < 12; i++) {
      const input = i % 3 === 2 ? { command: 'calm' as const } : { ask: QUESTIONS[i % QUESTIONS.length]! };
      step(w, { ...emptyInput(w), ...input });
      heard(w);
      run(w, 0.6);
    }
    return w;
  }

  test('people drop a word in under the officer, and the officer acknowledges a long answer', () => {
    const who = new Set<string>();
    for (const temper of TEMPERS)
      for (const seed of [1, 2, 3]) for (const r of reacts(longTalk(temper, seed))) who.add(r.who);
    expect(who.has('driver')).toBe(true);
    expect(who.has('officer')).toBe(true);
  });

  test('a reaction comes from its own short list, is rare, and sits inside the line it reacts to', () => {
    for (const temper of TEMPERS) {
      const w = longTalk(temper, 7);
      // The word someone gets in when they are cut off is an interruption (step 4), tested there.
      const cutWords = TEMPERS.flatMap((k) => COMMON.interruptions[k]);
      const all = reacts(w).filter((r) => !cutWords.includes(r.text));
      for (const who of ['driver', 'officer'] as const) {
        const mine = all.filter((r) => r.who === who);
        const every = who === 'driver' ? REACT_EVERY : ACK_EVERY;
        for (let i = 1; i < mine.length; i++)
          expect(mine[i]!.t - mine[i - 1]!.t).toBeGreaterThanOrEqual(every - TICK);
      }
      for (const r of all) {
        // Talking someone down can change their mood mid-call, so any mood's list will do.
        const list =
          r.who === 'driver' ? TEMPERS.flatMap((k) => COMMON.reactions[k]) : COMMON.reactions.officer;
        expect(list).toContain(r.text);
        expect(r.dur).toBeLessThanOrEqual(1.5);
        const under = spoken(w).find((e) => e.type !== 'radio' && e.t <= r.t && e.t + e.dur! > r.t);
        if (r.who === 'driver') {
          // Under an officer's line long enough to react to, and finished before it is.
          expect(under && under.type !== 'speak').toBeTruthy();
          expect(under!.dur!).toBeGreaterThanOrEqual(REACT_MIN_LINE);
          expect(r.t + r.dur).toBeLessThanOrEqual(under!.t + under!.dur! + TICK);
        } else {
          // Into silence only.
          expect(under).toBeUndefined();
        }
      }
    }
  });

  test('a reaction never delays or cuts a full line: the same call without them is word for word the same', () => {
    for (const temper of TEMPERS) {
      const withThem = longTalk(temper, 3);
      const lists = COMMON.reactions as Record<string, string[]>;
      const saved = Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, [...v]]));
      let without: World;
      try {
        // With nothing to say, nobody reacts.
        for (const k of Object.keys(lists)) lists[k]!.length = 0;
        without = longTalk(temper, 3);
      } finally {
        for (const k of Object.keys(lists)) lists[k]!.push(...saved[k]!);
      }
      expect(reacts(without)).toEqual([]);
      const script = (w: World) => w.events.filter((e) => e.type !== 'react');
      expect(script(withThem)).toEqual(script(without));
      expect(withThem.events.filter((e) => e.type === 'cutOff')).toEqual(
        without.events.filter((e) => e.type === 'cutOff'),
      );
    }
  });

  test('the same seed gives the same pauses and reactions', () => {
    const a = longTalk('nervous', 9);
    const b = longTalk('nervous', 9);
    expect(a.events).toEqual(b.events);
    expect(stateHash(a)).toBe(stateHash(b));
  });
});
