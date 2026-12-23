import { TRAITS } from '../src/brain';
import {
  bodies,
  callback,
  inquiries,
  manner,
  personalAnswer,
  repair,
  styles,
} from '../src/dialogue/personal';
import { fullTopics, continuations } from '../src/dialogue/checkin';
import { say } from '../src/dialogue/floor';
import { expect, test } from 'vitest';
import { makeCaseWorld as makeWorld } from '../test/helpers';
import { checkin, topicFor } from '../src/dialogue/checkin';
import { updateFloor } from '../src/dialogue/floor';
import { storyLines } from '../src/menu';

function scene() {
  const w = makeWorld({ personality: 'nervous' });
  w.t = 10;
  w.driver.state = 'hands_up';
  w.officer.pos = { ...w.driver.pos, x: w.driver.pos.x + 1 };
  w.mission.cmdReadyAt = 0;
  return w;
}
function advance(w: ReturnType<typeof scene>, seconds: number) {
  for (let i = 0; i < seconds * 30; i++) {
    w.t += 1 / 30;
    w.tick++;
    updateFloor(w);
  }
}
test('walking out of earshot drops the optional exchange before the reply starts', () => {
  const w = scene();
  checkin(w, 'open');
  w.officer.pos.x += 14;
  advance(w, 5);
  expect(w.events.some((e) => e.type === 'speak' && e.checkin)).toBe(false);
  expect(w.floor.waiting).toHaveLength(0);
  expect(storyLines(w)).not.toContain('ask:check:resume');
  w.officer.pos.x -= 14;
  expect(storyLines(w)).toContain('ask:check:resume');
  expect(topicFor(w)).toBeDefined();
});
test('a sudden interruption keeps just one resumable answer, including across snapshots', () => {
  const w = scene();
  checkin(w, 'story');
  for (let n = 0; n < 300 && w.floor.exchange!.until === undefined; n++) advance(w, 1 / 30);
  expect(w.floor.now.talk?.who).toMatch(/^driver/);
  const original = w.floor.exchange!.reply;
  w.driver.mood.panic = 91;
  advance(w, 0.2);
  expect(w.floor.now.talk).toBeNull();
  expect(w.events.filter((e) => e.type === 'cutOff')).toHaveLength(1);
  w.driver.mood.panic = 10;
  w.floor = JSON.parse(JSON.stringify(w.floor));
  checkin(w, 'resume');
  advance(w, 12);
  expect(w.floor.exchange?.reply).toBe(original);
  expect(storyLines(w)).toContain('ask:check:detail');
  expect(storyLines(w)).not.toContain('ask:check:resume');
});
test('resume is forgotten on timeout, incapacity or the player changing the subject', () => {
  for (const kind of ['timeout', 'incapacity', 'order', 'different question']) {
    const w = scene();
    checkin(w, 'open');
    w.officer.pos.x += 16;
    advance(w, 1);
    w.officer.pos.x -= 16;
    if (kind === 'timeout') advance(w, 13);
    if (kind === 'incapacity') {
      w.driver.slump = 'drunk';
      advance(w, 1);
      w.driver.slump = null;
    }
    if (kind === 'order')
      say(w, { type: 'cmd', id: 'hands', group: 'order', text: 'Hands up!' }, { how: 'cut' });
    if (kind === 'different question') say(w, { type: 'ask', id: 'name', text: "What's your name?" });
    expect(storyLines(w)).not.toContain('ask:check:resume');
  }
});
test('each follow-up works on a normal topic, stops repeats and excludes a third extra turn', () => {
  for (const q of inquiries) {
    const w = scene();
    checkin(w, 'open');
    advance(w, 10);
    checkin(w, 'detail');
    advance(w, 14);
    expect(storyLines(w)).toContain('ask:check:' + q);
    const previous = w.rng.state(),
      brain = w.driver.brain!.rng;
    checkin(w, q);
    const first = w.floor.exchange!.reply;
    expect(bodies[topicFor(w)!.label]![q].some((t) => first.endsWith(t))).toBe(true);
    advance(w, 16);
    expect(storyLines(w)).not.toContain('ask:check:' + q);
    const other = q === 'reset' ? 'need' : 'reset';
    expect(storyLines(w)).toContain('ask:check:' + other);
    checkin(w, other);
    advance(w, 16);
    expect(storyLines(w).some((id) => id.startsWith('ask:check:'))).toBe(false);
    expect([w.rng.state(), w.driver.brain!.rng]).toEqual([previous, brain]);
  }
});
test('all 14 topics have their own endings and six styles, and all voice keys are stable', () => {
  const labels = [...Object.values(fullTopics).flat(), ...continuations].map((r) => r.label);
  expect(Object.keys(bodies).sort()).toEqual(labels.sort());
  const seen = new Set<string>();
  for (const label of labels)
    for (const q of inquiries) {
      expect(bodies[label]![q]).toHaveLength(3);
      for (const line of bodies[label]![q]) {
        expect(line.trim()).toBeTruthy();
        seen.add(line);
      }
    }
  expect(seen.size).toBe(168);
  for (const q of inquiries) for (const t of TRAITS) expect(styles[q][t]).toHaveLength(10);
});
test('dominant traits affect the same prompt and sensitive cases avoid flippant leads', () => {
  const w = scene();
  Object.assign(w.driver.mood, { anger: 10, fear: 10, panic: 10 });
  w.floor.exchange = { step: 'follow', extended: true, reply: 'ok' };
  for (const trait of TRAITS) {
    for (const t of TRAITS) w.driver.brain!.traits[t] = Number(t === trait);
    expect(manner(w)).toBe(trait);
    const reply = personalAnswer(w, 'The little ramp', 'worry');
    expect(styles.worry[trait].some((a) => reply.startsWith(a + ' '))).toBe(true);
    if (trait === 'weird' || trait === 'dumb' || trait === 'rude')
      expect(bodies['The empty chair']!.worry).toContain(personalAnswer(w, 'The empty chair', 'worry'));
  }
});
test('a broken promise is remembered only for the officer who interrupted, then expires', () => {
  const w = scene();
  checkin(w, 'open');
  advance(w, 9);
  checkin(w, 'promise');
  for (let n = 0; n < 300 && w.floor.exchange!.until === undefined; n++) advance(w, 1 / 30);
  say(w, { type: 'ask', text: 'Your name?', id: 'name' });
  expect(repair.promise).toContain(callback(w, 'small'));
  w.oiTag = 1;
  expect(callback(w, 'small')).toBeUndefined();
  w.oiTag = 0;
  advance(w, 26);
  expect(callback(w, 'small')).toBeUndefined();
});
test('the driver who heard an accusation can acknowledge an apology without changing the facts', () => {
  const w = scene();
  say(w, { type: 'ask', text: 'Are you lying?', id: 'accuse' });
  expect(repair.accuse).toContain(callback(w, 'small'));
  expect(repair.sorry).toContain(callback(w, 'sorry'));
  expect(callback(scene(), 'sorry')).toBeUndefined();
});
test('interrupting an unrelated speaker never cuts their line or holds the next question', () => {
  const w = scene();
  say(w, { type: 'speak', who: 'officer', text: 'Hold on, I need to check something first.' });
  checkin(w, 'open');
  w.officer.pos.x += 15;
  advance(w, 0.1);
  expect(w.floor.now.talk?.voice).toBe('officer');
  expect(w.floor.waiting).toHaveLength(0);
  expect(w.events.some((e) => e.type === 'cutOff')).toBe(false);
});

test('quick follow-ups avoid long preambles, repeated starts and stacked questions', () => {
  const w = scene();
  w.floor.exchange = { step: 'follow', reply: 'ok' };
  const failures: string[] = [];
  for (const label of Object.keys(bodies))
    for (const action of inquiries)
      for (let seed = 1; seed <= 100; seed++) {
        w.seed = seed;
        const reply = personalAnswer(w, label, action);
        if (reply.split(/\s+/).length > 11 || /^(\S+ \S+) .*?[.?!] \1 /i.test(reply) || /\?.*\?/.test(reply))
          failures.push(reply);
      }
  expect(failures.slice(0, 3)).toEqual([]);
});
