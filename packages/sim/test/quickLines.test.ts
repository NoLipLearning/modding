import { describe, expect, test } from 'vitest';
import type { CommandId, TwistId } from '@ci/shared';
import { emptyInput, followUps, louderNext, quickLines, smartDefault, step, type World } from '../src/index';
import { makeWorld, run, runUntil } from './helpers';

const say = (w: World, command: CommandId) => {
  step(w, { ...emptyInput(w), command });
  run(w, 1.2);
};
const lastCmdText = (w: World) => {
  const e = w.events.filter((x) => x.type === 'cmd').at(-1) as { text: string } | undefined;
  return e?.text;
};

function standing(intent: 'fight' | 'comply' | 'flee', twists: TwistId[] = []): World {
  const w = makeWorld({ driverMode: intent, twists });
  w.officer.pos = { x: -2.6, y: 0, z: 2.5 };
  w.driver.exitAt = 0;
  expect(runUntil(w, (x) => x.driver.state === 'standing', 5)).toBe(true);
  w.driver.beatAt = 999;
  return w;
}

describe('look and speak: quick lines', () => {
  test('the best line comes first, with up to 3 more that fit the moment', () => {
    const w = standing('comply');
    const lines = quickLines(w);
    // A calm driver standing by his car: no order is needed, so the next question leads.
    expect(smartDefault(w)).toBeNull();
    expect(lines[0]).toBe('ask:why');
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.length).toBeLessThanOrEqual(4);
    expect(new Set(lines).size).toBe(lines.length);
  });

  test('a calm driver who stepped out when asked is talked to, not told to show his hands', () => {
    const w = standing('comply');
    w.proc.lastOrder = 'out';
    w.driver.temper.kind = 'calm';
    w.driver.mood.anger = 10;
    w.driver.mood.panic = 10;
    w.driver.tell = null;
    w.driver.phoneOut = false;
    expect(quickLines(w)[0]).not.toBe('hands');
    // Something in his hand changes that: hands first.
    w.driver.phoneOut = true;
    expect(quickLines(w)[0]).toBe('hands');
  });

  test('offers a question not asked yet, and stops offering it once asked', () => {
    // The traffic stop has a story, so its questions come from it (docs/dialogue.md).
    const w = standing('comply');
    expect(quickLines(w)).toContain('ask:why');
    step(w, { ...emptyInput(w), ask: 'why' });
    run(w, 1.2);
    expect(quickLines(w)).not.toContain('ask:why');
    expect(quickLines(w)).toContain('ask:license');
  });

  test('an answer opens a follow-up for a few seconds', () => {
    const w = standing('comply', ['liesCar']);
    say(w, 'whose');
    expect(followUps(w)).toEqual(['plate']);
    expect(quickLines(w)).toContain('plate');
    run(w, 10);
    expect(followUps(w)).toEqual([]);
  });

  test('saying the same order again right away comes out louder', () => {
    const w = standing('fight');
    say(w, 'stop');
    expect(lastCmdText(w)).toBe("Stop! Don't move!");
    expect(louderNext(w, 'stop')).toBe(true);
    say(w, 'stop');
    expect(lastCmdText(w)).toBe("STOP! DON'T MOVE!");
    expect(louderNext(w, 'stop')).toBe(false);
  });
});
