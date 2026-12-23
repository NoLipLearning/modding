import { describe, expect, test } from 'vitest';
import {
  createWorld,
  damageDriver,
  emptyInput,
  step,
  type DriverMode,
  type World,
  type WorldOpts,
} from '../src/index';
import { CATALOG } from '../test/content';
import { callOf, talkAt } from './talkAt';

/** The calls at people's homes, the donut shop and the four story cases (Dec 23): every choice is reached and answered. */
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));
const play = (
  id: string,
  want: string | string[],
  mode: DriverMode = 'comply',
  more: Partial<WorldOpts> = {},
  until?: string,
) => talkAt(id, want, mode, undefined, '', more, id !== 'hedge-feud', until);

/** Choices that lead to a part, first to last, so a test can walk there. */
function wayTo(id: string, scene: number, label: string): string[] {
  const nodes = new Map(callOf(id).scenes![scene]!.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const walk = (at: string): string[] | null => {
    if (seen.has(at)) return null;
    seen.add(at);
    const n = nodes.get(at)!;
    for (const c of n.fork?.choices ?? []) if (c.label === label) return [label];
    const on = [
      ...(n.next ? [[null, n.next] as const] : []),
      ...(n.random ?? []).map((x) => [null, x] as const),
      ...(n.branch ?? []).map((b) => [null, b.next] as const),
      ...(n.fork?.choices ?? []).map((c) => [c.label, c.next] as const),
    ];
    for (const [l, next] of on) {
      const rest = walk(next);
      if (rest) return l ? [l, ...rest] : rest;
    }
    return null;
  };
  return walk(callOf(id).scenes![scene]!.start) ?? [label];
}

const CALLS: [string, string][] = [
  ['welfare-check', 'floor'],
  ['gamer-welfare', 'floor'],
  ['hedge-feud', 'door'],
  ['donut-heist', 'counter'],
  ['case-captains-father', 'cars'],
  ['case-mailbox-bandit', 'bag'],
  ['case-last-cruller', 'counter'],
  ['case-the-will', 'floor'],
];

describe.each(CALLS)('%s', (id, sceneId) => {
  const i = callOf(id).scenes!.findIndex((s) => s.id === sceneId);
  const labels = [
    ...new Set(callOf(id).scenes![i]!.nodes.flatMap((n) => (n.fork?.choices ?? []).map((c) => c.label))),
  ];
  const choices = callOf(id).scenes![i]!.nodes.flatMap((n) => n.fork?.choices ?? []);
  test('every choice is reached and answered', () => {
    const left = new Set(labels);
    const more = (seed: number): Partial<WorldOpts> => ({
      seed,
      ...(['welfare-check', 'case-the-will'].includes(id) ? { twists: ['grandson'] } : {}),
    });
    const tick = (w: World) => {
      const heard = said(w);
      for (const c of choices) if (!c.say || heard.includes(c.say)) left.delete(c.label);
    };
    // As many new ones as fit in each go, then straight at whatever is still left.
    for (let was = -1; left.size && was !== left.size;) {
      was = left.size;
      tick(play(id, [...left], 'comply', more(2)));
    }
    for (const label of [...left])
      for (const seed of [2, 3, 5]) {
        if (!left.has(label)) break;
        const say = choices.find((c) => c.label === label)?.say;
        tick(play(id, [label, ...wayTo(id, i, label)], 'comply', more(seed), say));
      }
    expect([...left]).toEqual([]);
  });
});

test.each(['welfare-check', 'gamer-welfare', 'case-the-will'])(
  '%s: the man on the floor is awake, eyes open',
  (id) => {
    const w = talkAt(id, 'x', 'comply', undefined, '', { seed: 2, temper: 'calm' }, true);
    expect(w.driver.state).toBe('down');
    expect(w.frames.some((f) => f.driver.face === 'out')).toBe(false);
  },
);

test('the gamer sits and plays until he is shot, then he is down like anyone', () => {
  const w = createWorld(CATALOG.levels['neighborhood']!, callOf('gamer-welfare'), {
    seed: 2,
    driverMode: 'comply',
  });
  const run = (secs: number) => {
    for (let i = 0; i < secs * 30; i++) step(w, emptyInput(w));
  };
  run(3);
  expect(w.driver.stage).toMatchObject({ busy: true, body: 'sitFloor' });
  damageDriver(w, 'torso', { part: 1, dir: { x: 0, y: 0, z: 1 } });
  run(1);
  expect(w.driver.stage?.busy).toBe(false);
});
