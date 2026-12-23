import { callback, repair } from '../src/dialogue/personal';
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
test('a finished check-in ends there: no stock questions follow it', () => {
  const w = scene();
  checkin(w, 'open');
  advance(w, 10);
  checkin(w, 'detail');
  advance(w, 14);
  expect(storyLines(w).filter((id) => id.startsWith('ask:check:'))).toEqual([
    'ask:check:help',
    'ask:check:heard',
  ]);
  checkin(w, 'help');
  advance(w, 16);
  expect(storyLines(w).some((id) => id.startsWith('ask:check:'))).toBe(false);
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
