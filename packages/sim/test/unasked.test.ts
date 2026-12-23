import { beforeAll, describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import {
  BACK_OPEN_S,
  backAnswers,
  emptyInput,
  lineLabel,
  lineText,
  quickLines,
  stateHash,
  step,
  UNASKED_EVERY,
  type World,
} from '../src/index';
import { PERSONALITIES } from '../src/driver/personality';
import { COMMON } from '../src/dialogue/story';
import { aimAtDriver, heard, makeWorld, run, runUntil } from './helpers';

const of = <T extends SimEvent['type']>(w: World, type: T) =>
  w.events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
type Spoken = Extract<SimEvent, { type: 'speak' | 'cmd' | 'ask' }>;
const spoken = (w: World) => w.events.filter((e): e is Spoken => ['speak', 'cmd', 'ask'].includes(e.type));
const look = (w: World) => ({ ...emptyInput(w), ...aimAtDriver(w) });

/** Out of the car, face to face with the officer, nothing being said. */
function stop(personality: string, seed = 1): World {
  const w = makeWorld({ seed, personality });
  w.driver.exitAt = 0;
  run(w, 4);
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z + 0.4 };
  w.driver.beatAt = 9999;
  heard(w, 0, true);
  return w;
}
/** Stands there for `seconds`, looking at them. */
function wait(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 30); i++) step(w, look(w));
}
const untilQuestion = (w: World) =>
  runUntil(
    w,
    (x) => backAnswers(x).length > 0,
    120,
    (x) => look(x),
  );

// The drivers' own are in their conversations now, so these two are made up.
const MADE_UP = {
  unasked: ['Is it always this slow?', 'My seat belt was on, by the way.', 'I like that light bar.'],
  questionsBack: [
    {
      ask: 'You do this every night?',
      answers: [
        { label: 'Most nights', say: 'Most nights, yeah.', reply: 'Better you than me.', anger: -5 },
        { label: 'Not your concern', say: "Don't worry about it.", reply: 'I was only asking.', anger: 5 },
      ],
    },
  ],
};
beforeAll(() => {
  for (const id of ['chief', 'hurry'])
    Object.assign(
      PERSONALITIES.find((p) => p.id === id)!,
      MADE_UP,
    );
});

describe('people start things', () => {
  test('someone with things on their mind brings them up, never twice and never too close together', () => {
    const w = stop('chief');
    wait(w, 120);
    const mine = of(w, 'unasked');
    expect(mine.filter((e) => e.kind === 'line').length).toBeGreaterThanOrEqual(2);
    expect(mine.filter((e) => e.kind === 'question').length).toBeGreaterThanOrEqual(1);
    const said = spoken(w).filter((e) => mine.some((m) => m.t === e.t && e.type === 'speak'));
    expect(new Set(said.map((e) => e.text)).size).toBe(said.length);
    for (let i = 1; i < mine.length; i++)
      if (mine[i]!.kind !== 'comment' && mine[i - 1]!.kind !== 'comment')
        expect(mine[i]!.t - mine[i - 1]!.t).toBeGreaterThanOrEqual(UNASKED_EVERY - 0.04);
    // Nothing is started while someone else has the floor.
    for (const m of mine)
      expect(spoken(w).find((e) => e.t < m.t && e.t + (e.dur ?? 0) > m.t)).toBeUndefined();
  });

  test('a question puts its answers on the quick list, and answering it gets a reply', () => {
    const w = stop('chief');
    expect(untilQuestion(w)).toBe(true);
    const answers = backAnswers(w);
    const ids = quickLines(w).filter((id) => id.startsWith('ask:back:'));
    expect(ids.length).toBe(Math.min(answers.length, 3));
    expect(lineLabel(w, ids[0]!)).toBe(answers[0]!.label);
    expect(lineText(w, ids[1]!)).toBe(answers[1]!.say);
    heard(w);
    const anger = w.driver.mood.anger;
    // The answer that goes down well, whichever question he asked.
    const pick = answers.findIndex((x) => (x.anger ?? 0) < 0);
    step(w, { ...look(w), ask: `back:${pick}` });
    heard(w);
    expect(of(w, 'answered').length).toBe(1);
    expect(spoken(w).some((e) => e.type === 'ask' && e.text === answers[pick]!.say)).toBe(true);
    expect(spoken(w).some((e) => e.type === 'speak' && e.text === answers[pick]!.reply)).toBe(true);
    expect(w.driver.mood.anger).toBeLessThan(anger);
    expect(backAnswers(w)).toEqual([]);
  });

  test('a question nobody answers goes away', () => {
    const w = stop('hurry');
    expect(untilQuestion(w)).toBe(true);
    wait(w, BACK_OPEN_S + 0.5);
    expect(backAnswers(w)).toEqual([]);
    expect(quickLines(w).some((id) => id.startsWith('ask:back:'))).toBe(false);
    step(w, { ...look(w), ask: 'back:0' });
    expect(of(w, 'answered')).toEqual([]);
  });

  test('a pistol out on someone doing as they are told gets one remark, by mood', () => {
    const w = stop('nervous');
    w.floor.unasked.nextAt = 9999;
    for (let i = 0; i < 30 * 12; i++) step(w, { ...look(w), weapon: 1 });
    const about = of(w, 'unasked').filter((e) => e.kind === 'comment');
    expect(about.map((e) => e.about)).toEqual(['drawn']);
    const all = Object.values(COMMON.comments.drawn).flat();
    expect(spoken(w).some((e) => e.t === about[0]!.t && all.includes(e.text))).toBe(true);
  });

  test('the same seed starts the same things at the same moments', () => {
    const a = stop('stoner', 5);
    const b = stop('stoner', 5);
    wait(a, 90);
    wait(b, 90);
    expect(a.events).toEqual(b.events);
    expect(stateHash(a)).toBe(stateHash(b));
  });
});
