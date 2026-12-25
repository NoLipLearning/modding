import { describe, expect, test } from 'vitest';
import type { CommandId, SimEvent } from '@ci/shared';
import { emptyInput, step, type World } from '../src/index';
import { makeWorld, run } from './helpers';

type Cmd = Extract<SimEvent, { type: 'cmd' }>;
const order = (w: World, command: CommandId, firm = false) => {
  step(w, { ...emptyInput(w), command, ...(firm ? { firm } : {}) });
  run(w, 1.4);
  return w.events.filter((e): e is Cmd => e.type === 'cmd').at(-1)!;
};
const shouted = (e: Cmd) => e.text === e.text.toUpperCase();

/** Eric, Dec 24: the officer repeats an order in many different takes, louder and angrier each time. */
describe('an order said again', () => {
  test('gets angrier every time, stays loud, and no recording plays twice in a row', () => {
    const w = makeWorld({ driverMode: 'fight' });
    const said = Array.from({ length: 12 }, () => order(w, 'behind'));
    const takes = said.map((e) => e.take ?? 1);
    expect(takes.slice(0, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(takes.slice(8).every((t) => t >= 5)).toBe(true);
    for (let i = 1; i < takes.length; i++) expect(takes[i]).not.toBe(takes[i - 1]);
    expect(said.map(shouted)).toEqual([false, ...Array<boolean>(11).fill(true)]);
  });

  test('a new moment starts calm again, in another take than the last calm one', () => {
    const w = makeWorld({ driverMode: 'fight' });
    expect(order(w, 'behind').take ?? 1).toBe(1);
    run(w, 30);
    const later = order(w, 'behind');
    expect(later.take).toBe(2);
    expect(shouted(later)).toBe(false);
  });

  test('each order has its own count, and both officers of a pair get the same takes', () => {
    const play = () => {
      const w = makeWorld({ driverMode: 'fight' });
      return (['hands', 'ground', 'hands', 'ground', 'stop'] as const).map((id) => order(w, id).take ?? 1);
    };
    expect(play()).toEqual([1, 1, 2, 2, 1]);
    expect(play()).toEqual(play());
  });
});
