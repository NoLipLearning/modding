import { describe, expect, test } from 'vitest';
import { addOfficer, emptyInput, step, stepAll, type World } from '../src/index';
import { lineLabel, quickLines } from '../src/menu';
import { options, topicFor, topics, prompt } from '../src/dialogue/checkin';
import { replyBeat } from '../src/dialogue/beats';
import { say } from '../src/dialogue/floor';
import { heard, makeWorld, run } from './helpers';

function face(w: World) {
  w.driver.exitAt = 0;
  w.driver.beatAt = 9999;
  run(w, 3);
  heard(w);
  w.driver.state = 'hands_up';
  w.driver.compliance = 80;
  w.officer.pos = { x: w.driver.pos.x + 1.2, y: 0, z: w.driver.pos.z };
  w.officer.yaw = Math.PI / 2;
}
function ask(w: World, turn: string) {
  step(w, { ...emptyInput(w), ask: 'check:' + turn });
}
const replies = (w: World) => w.events.filter((e) => e.type === 'speak' && e.checkin);

describe('check-in conversations', () => {
  test('a response reflects what the officer actually let them finish saying', () => {
    for (const turn of ['detail', 'listen'] as const) {
      const w = makeWorld({ personality: 'nervous' });
      face(w);
      ask(w, 'open');
      heard(w);
      ask(w, turn);
      heard(w);
      const t = topicFor(w)!;
      const text = turn === 'listen' ? t.afterListen : t.afterDetail;
      expect(prompt(w, 'heard', true)).toBe(text);
      ask(w, 'heard');
      heard(w);
      expect(w.events.some((e) => e.type === 'ask' && e.text === text)).toBe(true);
      expect(replies(w)).toHaveLength(3);
      expect(options(w)).toEqual([]);
    }
  });
  test('every branch has distinct recorded-script text and selectable conditions', () => {
    const lines = new Set<string>();
    const all = Object.values(topics).flat();
    expect(all).toHaveLength(32);
    for (const [id, topicsForRole] of Object.entries(topics)) {
      const w = makeWorld({ personality: id.startsWith('case-') ? 'nervous' : id });
      if (id.startsWith('case-')) w.incident = { ...w.incident, id };
      const available = new Set([topicFor(w)?.label, topicFor({ ...w, seed: w.seed + 1 })?.label]);
      for (const t of topicsForRole) {
        expect(available.has(t.label)).toBe(true);
        for (const [field, value] of Object.entries(t))
          if (field !== 'label') {
            expect(value.trim().length).toBeGreaterThan(1);
            lines.add(value);
          }
      }
    }
    expect(lines.size).toBe(288);
  });

  test('an opening waits for an ongoing line, including its final word', () => {
    const w = makeWorld();
    face(w);
    say(w, { type: 'speak', who: 'driver', text: 'Sorry, just give me one second to finish this.' });
    const first = w.events.at(-1)!;
    if (first.type !== 'speak') throw Error('expected a driver line');
    ask(w, 'open');
    expect(w.floor.exchange?.until).toBeUndefined();
    heard(w);
    const question = w.events.find((e) => e.type === 'ask' && e.id === 'check:open');
    expect(question?.t).toBeGreaterThanOrEqual(first.t + first.dur!);
    expect(replies(w)).toHaveLength(1);
  });
  test('the player gets a quiet window before the topic expires', () => {
    const w = makeWorld();
    face(w);
    ask(w, 'open');
    heard(w);
    const n = w.events.filter((e) => e.type === 'speak').length;
    run(w, 11);
    expect(options(w)).toContain('detail');
    expect(w.events.filter((e) => e.type === 'speak')).toHaveLength(n);
    run(w, 8);
    expect(options(w)).toEqual([]);
  });
  test('offers a labeled opening and waits for the spoken answer before follow-ups', () => {
    const w = makeWorld();
    face(w);
    expect(options(w)).toEqual(['open']);
    expect(quickLines(w)).toContain('ask:check:open');
    expect(lineLabel(w, 'ask:check:open')).toBe('Check in');
    ask(w, 'open');
    expect(options(w)).toEqual([]);
    heard(w);
    expect(replies(w)).toHaveLength(1);
    expect(options(w)).toEqual(['detail', 'listen', 'close']);
    expect(quickLines(w)).toContain('ask:check:detail');
    expect(lineLabel(w, 'ask:check:detail')).toBe(topicFor(w)!.label);
    ask(w, 'detail');
    heard(w);
    expect(options(w)).toEqual(['help', 'heard']);
    ask(w, 'help');
    heard(w);
    expect(options(w)).toEqual([]);
    expect(replies(w)).toHaveLength(3);
  });

  test('repeated and stale actions cannot overlap or duplicate a reply', () => {
    const w = makeWorld();
    face(w);
    for (let i = 0; i < 90; i++) ask(w, 'open');
    heard(w);
    expect(replies(w)).toHaveLength(1);
    ask(w, 'open');
    heard(w);
    expect(replies(w)).toHaveLength(1);
    const lines = w.events
      .filter((e) => e.type === 'ask' || e.type === 'speak')
      .filter((e) => e.dur !== undefined);
    for (let i = 1; i < lines.length; i++) {
      const prev = lines[i - 1]!;
      expect(lines[i]!.t).toBeGreaterThanOrEqual(prev.t + (prev.dur ?? 0) - 0.001);
    }
  });

  test('follow-up branches use the selected topic and apply mood changes', () => {
    for (const turn of ['detail', 'listen', 'close'] as const) {
      const w = makeWorld();
      face(w);
      const topic = topicFor(w)!;
      ask(w, 'open');
      heard(w);
      ask(w, turn);
      heard(w);
      expect(replies(w).map((e) => (e.type === 'speak' ? e.text : ''))).toEqual([topic.open, topic[turn]]);
      expect(options(w)).toEqual(turn === 'close' ? [] : ['help', 'heard']);
    }
  });

  test('personalities give different, repeatable answers', () => {
    const answers: string[] = [];
    for (const personality of ['nervous', 'chief']) {
      const w = makeWorld({ personality });
      face(w);
      const seed = w.seed;
      const topic = topicFor(w)!;
      expect(topicFor(w)).toEqual(topic);
      expect(w.seed).toBe(seed);
      ask(w, 'open');
      heard(w);
      expect(replies(w).map((e) => (e.type === 'speak' ? e.text : ''))).toEqual([topic.open]);
      answers.push(topic.open);
    }
    expect(answers[0]).not.toBe(answers[1]);
  });

  test('listening reduces anger and offering help reduces fear', () => {
    const w = makeWorld();
    face(w);
    ask(w, 'open');
    heard(w);
    w.driver.mood.anger = 30;
    ask(w, 'listen');
    expect(w.driver.mood.anger).toBeLessThan(28);
    heard(w);
    w.driver.mood.fear = 30;
    ask(w, 'help');
    expect(w.driver.mood.fear).toBeLessThan(28);
  });

  test('an order ends the exchange and stale follow-ups stay unavailable', () => {
    const w = makeWorld();
    face(w);
    ask(w, 'open');
    heard(w);
    step(w, { ...emptyInput(w), command: 'hands' });
    heard(w);
    expect(options(w)).toEqual([]);
    const n = replies(w).length;
    ask(w, 'detail');
    heard(w);
    expect(replies(w)).toHaveLength(n);
  });

  test('co-op accepts the same conversation and rejects a simultaneous duplicate', () => {
    const w = makeWorld();
    face(w);
    addOfficer(w);
    w.officers[1]!.pos = { x: w.driver.pos.x - 1.2, y: 0, z: w.driver.pos.z };
    stepAll(
      w,
      w.officers.map((_o, i) => ({ ...emptyInput(w, i), ask: 'check:open' })),
    );
    for (let i = 0; i < 600; i++)
      stepAll(
        w,
        w.officers.map((_o, j) => emptyInput(w, j)),
      );
    expect(replies(w)).toHaveLength(1);
    expect(options(w)).toEqual(['detail', 'listen', 'close']);
  });
});

import { continuations } from '../src/dialogue/checkin';
import { defOf } from '../src/driver/personality';
import { updateUnasked } from '../src/dialogue/unasked';

describe('responding to a spontaneous remark', () => {
  for (const [i, t] of continuations.entries()) {
    test(t.personality + ' / ' + t.label, () => {
      const w = makeWorld({ personality: t.personality });
      face(w);
      const lines = defOf(w.driver)!.unasked!;
      expect(lines).toContain(t.open);
      delete w.driver.personality!.hook;
      const u = w.floor.unasked;
      u.nextAt = 0;
      u.back = null;
      u.due = null;
      u.said = lines.flatMap((s, k) => (s === t.open ? [] : [k]));
      u.asked = (defOf(w.driver)!.questionsBack ?? []).map((_, k) => k);
      w.floor.endedAt.talk = w.t - 15;
      w.floor.freeAt.talk = w.t;
      w.floor.convUntil = 0;
      updateUnasked(w);
      expect(w.floor.remark?.index).toBe(i);
      expect(options(w)).toEqual([]);
      heard(w);
      expect(quickLines(w)).toContain('ask:check:detail');
      expect(lineLabel(w, 'ask:check:detail')).toBe(t.label);
      const turn = i % 2 ? 'listen' : 'detail';
      ask(w, turn);
      heard(w);
      expect(prompt(w, 'heard', true)).toBe(turn === 'listen' ? t.afterListen : t.afterDetail);
      ask(w, 'heard');
      heard(w);
      expect(replies(w).map((e) => (e.type === 'speak' ? e.text : ''))).toEqual([t[turn], t.heard]);
      expect(options(w)).toEqual([]);
    });
  }
  test('an expired remark or unrelated speech cannot supply a follow-up', () => {
    const w = makeWorld({ personality: 'chief' });
    face(w);
    w.floor.remark = { index: 0, end: w.t - 19 };
    expect(options(w)).toEqual(['open']);
    w.floor.remark = { index: 0, end: w.t };
    say(w, { type: 'speak', who: 'driver', text: 'Excuse me.' }, { how: 'cut' });
    expect(w.floor.remark).toBeUndefined();
  });
});

import { patrolGap } from '../src/shift';
test('the next dispatch gap adapts to the previous call', () => {
  expect(patrolGap([{ state: 'handedOff', kind: 'Noise' }])).toEqual([15, 20]);
  expect(patrolGap([{ state: 'done', kind: 'Noise', startedAt: 5, endedAt: 28 }])).toEqual([15, 20]);
  expect(patrolGap([{ state: 'done', kind: 'Noise', startedAt: 5, endedAt: 90 }])).toEqual([18, 26]);
  expect(patrolGap([{ state: 'done', kind: 'Noise', startedAt: 5, endedAt: 220 }])).toEqual([24, 30]);
});
test('a new question breaks out of an optional monologue without leaving an answer behind', () => {
  const w = makeWorld({ personality: 'nervous' });
  face(w);
  ask(w, 'story');
  for (let i = 0; i < 200 && !replies(w).length; i++) run(w, 1 / 30);
  expect(replies(w)).toHaveLength(1);
  step(w, { ...emptyInput(w), ask: 'name' });
  expect(w.events.at(-1)?.type).toBeDefined();
  expect(w.events.some((e) => e.type === 'cutOff' && e.who === 'driver')).toBe(true);
  expect(options(w)).toEqual([]);
});

test('shared traits change detail and timing without rerolling the driver or story', () => {
  const w = makeWorld({ personality: 'nervous', temper: 'calm' });
  const b = w.driver.brain!;
  const before = [w.rng.state(), b.rng];
  Object.assign(b.traits, { chatty: 0, nervous: 0, bold: 1 });
  const short = topicFor(w)!;
  const fast = replyBeat(w);
  Object.assign(b.traits, { chatty: 1, nervous: 1, bold: 0 });
  const long = topicFor(w)!;
  expect(long.label).toBe(short.label);
  expect(long.open).toBe(short.open);
  expect(long.detail.length).toBeGreaterThan(short.detail.length);
  expect(replyBeat(w)).toBeGreaterThan(fast);
  expect([w.rng.state(), b.rng]).toEqual(before);
  delete w.driver.brain;
  expect(topicFor(w)).toEqual(short);
});
