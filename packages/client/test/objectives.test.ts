import { describe, expect, test } from 'vitest';
import drone from '../../../content/real/drone-shoplifters.json';
import {
  currentObjective,
  objectivesFor,
  OBJECTIVE_FLASH_S,
  trackObjectives,
  type ObjectiveState,
  type ObjectiveWatch,
} from '../src/hud/objectives';

const fresh = (): ObjectiveWatch => ({ until: 0, changedAt: [] });
const texts = ['Make contact', 'Search the car', 'Keep it calm'];

describe('objective tracking', () => {
  test('the first look never raises a toast, even for objectives already done', () => {
    const w = fresh();
    trackObjectives(w, ['done', 'active', 'active'], texts, 5);
    expect(w.toast).toBeUndefined();
    expect(w.until).toBe(0);
  });

  test('an objective turning done stamps its time, keeps the list up and raises a toast', () => {
    const w = fresh();
    trackObjectives(w, ['active', 'active', 'active'], texts, 1);
    trackObjectives(w, ['done', 'active', 'active'], texts, 7);
    expect(w.changedAt[0]).toBe(7);
    expect(w.changedAt[1]).toBe(-1);
    expect(w.until).toBe(7 + OBJECTIVE_FLASH_S);
    expect(w.toast).toEqual({ text: 'Make contact', kind: 'done', at: 7 });
  });

  test('a failure toasts as failed, and an unchanged list changes nothing', () => {
    const w = fresh();
    trackObjectives(w, ['active', 'active', 'active'], texts, 1);
    trackObjectives(w, ['active', 'active', 'failed'], texts, 9);
    expect(w.toast).toEqual({ text: 'Keep it calm', kind: 'failed', at: 9 });
    const until = w.until;
    trackObjectives(w, ['active', 'active', 'failed'], texts, 12);
    expect(w.until).toBe(until);
    expect(w.toast!.at).toBe(9);
  });
});

describe('current objective', () => {
  const st = (...s: ObjectiveState[]) => s;
  test('is the first open required one', () => {
    expect(currentObjective(st('done', 'active', 'active'), [false, false, false])).toBe(1);
  });
  test('skips optional ones while a required one is open, else takes the first optional', () => {
    expect(currentObjective(st('active', 'active'), [true, false])).toBe(1);
    expect(currentObjective(st('done', 'active'), [false, true])).toBe(1);
  });
  test('is one whose moment has come, before any required one', () => {
    expect(currentObjective(st('active', 'active'), [false, true], [false, true])).toBe(1);
    expect(currentObjective(st('active', 'done'), [false, true], [false, true])).toBe(0);
  });
  // Reported Dec 23: after the ticket at the gas station, "Get in his truck and drive it out of the fire".
  test('is never one whose moment has not come', () => {
    expect(currentObjective(st('done', 'active'), [false, true], [false, false], [false, true])).toBe(-1);
  });
  test('is none once everything is done or failed', () => {
    expect(currentObjective(st('done', 'failed'), [false, false])).toBe(-1);
  });
});

test('every officer on the drone call is told to fly; a call can still have a line for the partners', () => {
  const officers = [{}, {}] as never[];
  const line = (i: number, objectives: unknown) =>
    objectivesFor({ incident: { objectives }, officers, officer: officers[i]! } as never)[0]!.text;
  expect(line(0, drone.objectives)).toMatch(/^Fly close/);
  expect(line(1, drone.objectives)).toMatch(/^Fly close/);
  const own = [{ id: 'a', text: 'Drive', mate: 'Hold on' }];
  expect([line(0, own), line(1, own)]).toEqual(['Drive', 'Hold on']);
});
