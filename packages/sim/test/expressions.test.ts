import { expect, test } from 'vitest';
import { makeWorld } from './helpers';
import { recordFrame } from '../src/recorder';
import { say } from '../src/dialogue/floor';
import { continuations, topics, fullTopics } from '../src/dialogue/checkin';
import { expressionFor } from '../src/dialogue/expressions';
test('all six driver turns per topic have a performance', () => {
  const lines = [...continuations, ...Object.values(topics).flat()].flatMap((t) => [
    t.open,
    t.detail,
    t.listen,
    t.close,
    t.help,
    t.heard,
  ]);
  expect(lines).toHaveLength(84);
  expect(lines.filter((x) => !expressionFor(x))).toEqual([]);
  expect(expressionFor('Unknown line')).toBeUndefined();
});
test('record the right driver and expire the cue', () => {
  const w = makeWorld();
  say(w, { type: 'speak', who: 'driver', text: 'For a sandwich?! Are you serious?' });
  recordFrame(w);
  const cue = w.frames.at(-1)!.driver.expression!;
  expect(cue.name).toBe('disbelief');
  expect(cue.from).toBe(w.t);
  w.t = cue.release!;
  recordFrame(w);
  expect(w.frames.at(-1)!.driver.expression).toBeUndefined();
  const other = makeWorld();
  other.extras.push({ ...other.driver });
  say(other, { type: 'speak', who: 'driver', si: 1, text: 'Sorry, I talk too much.' });
  recordFrame(other);
  expect(other.frames.at(-1)!.driver.expression).toBeUndefined();
  expect(other.frames.at(-1)!.extras![0]!.expression?.name).toBe('sheepish');
});
test('officer lines trigger listening reactions instead of the matching spoken line', () => {
  const w = makeWorld();
  say(w, { type: 'ask', text: 'Sorry, I talk too much.', id: 'check:detail' });
  recordFrame(w);
  expect(w.frames.at(-1)!.driver.expression?.name).not.toBe('sheepish');
});

test('the original longer check-ins and the arcade replies share performances', () => {
  for (const [id, group] of Object.entries(fullTopics))
    group.forEach((row, index) => {
      for (const field of ['open', 'detail', 'help', 'heard'] as const) {
        const full = expressionFor(row[field]);
        expect(full).toBeDefined();
        expect(expressionFor(topics[id]![index]![field])).toBe(full);
      }
    });
});

import { nextReaction } from '../src/dialogue/reactions';
import { asSuspect } from '../src/suspects';
test('a challenge uses existing temperament without changing story state or drawing random numbers', () => {
  const d = makeWorld().driver;
  const traits = d.brain!.traits;
  Object.assign(d.mood, { fear: 0, anger: 0, panic: 0 });
  const rng = d.brain!.rng;
  Object.assign(traits, { nervous: 0.85, bold: 0.3 });
  const q = nextReaction(d, 3, 2, { ask: 'callout:car' })!;
  expect(q.finish).toBe('panicked');
  d.reaction = q;
  const reply = nextReaction(d, 5.25, 1.5, { line: "Alright. It's borrowed. I'm giving it back." })!;
  expect(reply.name).toBe('panicked');
  expect(reply.finish).toBe('guilty');
  expect(reply.previous?.name).toBe('frozen');
  Object.assign(traits, { nervous: 0.1, bold: 0.8 });
  expect(nextReaction(d, 3, 2, { ask: 'callout:car' })?.finish).toBe('forcedSmile');
  expect(d.brain!.rng).toBe(rng);
});
test('cuts release the correct driver without rewriting recorded frames', () => {
  const w = makeWorld();
  w.extras.push({ ...w.driver });
  asSuspect(w, 1, () => say(w, { type: 'ask', text: 'Whose car is this?', id: 'car' }));
  recordFrame(w);
  const frame = w.frames.at(-1)!;
  expect(frame.driver.expression).toBeUndefined();
  expect(frame.extras![0]!.listening).toBeDefined();
  const cue = frame.extras![0]!.expression!;
  const release = cue.release;
  w.t += 0.1;
  say(w, { type: 'speak', who: 'officer', text: 'Hold on.' }, { how: 'cut' });
  expect(w.extras[0]!.reaction!.release).toBeCloseTo(w.t + 0.22);
  expect(cue.release).toBe(release);
});
test('long sessions keep one prior expression, all five intensity levels and a neutral reset', () => {
  const d = makeWorld().driver;
  const levels = new Set();
  Object.assign(d.mood, { fear: 0, panic: 0, anger: 0 });
  for (let i = 0; i < 500; i++) {
    d.brain!.traits.weird = (i % 5) / 4;
    const next = nextReaction(d, i, 1, {
      line: i % 2 ? "Put it on the internet. I'm famous here." : "Other people's mail. And a chicken.",
    })!;
    d.reaction = next;
    levels.add(next.level);
    if (i > 0) expect(next.previous).not.toHaveProperty('previous');
  }
  expect(levels.size).toBe(5);
  expect(nextReaction(d, 510, 2, { line: 'unrelated' })).toBeUndefined();
});
