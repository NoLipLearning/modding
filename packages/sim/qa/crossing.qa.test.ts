import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, type DriverMode, type World } from '../src/index';
import { sendPassing } from '../src/passing';
import { CATALOG } from '../test/content';
import { callOf, talkAt } from './talkAt';

/** The man at the crossing (Dec 23): every choice, the truck that comes, and the barrier after it. */
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));
const talk = (want: string | string[], mode?: DriverMode) =>
  talkAt('stuck-at-crossing', want, mode, undefined, 'rail-crossing');
const truck = (w: World) => w.cars.find((c) => c.hirail);

describe('stuck at the crossing', () => {
  const scene = callOf('stuck-at-crossing').scenes![0]!;
  test('every choice is reached and answered', () => {
    for (const n of scene.nodes)
      for (const c of n.fork?.choices ?? []) {
        const out = c.if === 'standing' ? ['Step out of the car, sir'] : [];
        const w = talk([c.label, ...out]);
        expect(said(w), c.label).toContain(c.say);
        const next = scene.nodes.find((x) => x.id === c.next)!;
        if (next.end !== undefined) expect(w.mission.endReason, c.label).toBe(next.reason);
      }
  });
  test('the truck goes by, then the barrier goes up, and he drives across', () => {
    const w = talk('Go ahead. Straight home');
    expect(w.mission.flags).toContain('passed');
    expect(w.pieces?.arm?.set).toBe('up');
    expect(w.cars.find((c) => c.id === 'sedan')!.pos.x).toBeLessThan(-97);
  });
  test('it stops for an officer standing on the rails, and goes on once they step off', () => {
    const w = createWorld(CATALOG.levels.neighborhood!, callOf('stuck-at-crossing'), {
      seed: 3,
      driverMode: 'comply',
      site: 'rail-crossing',
    });
    w.officer.pos = { x: -95.5, y: 0, z: -80 };
    sendPassing(w);
    const wait = (s: number) => {
      for (let i = 0; i < 30 * s; i++) step(w, emptyInput(w));
    };
    wait(30);
    expect(truck(w)!.speed).toBeCloseTo(0);
    expect(truck(w)!.pos.z).toBeLessThan(-83);
    expect(w.officer.hp).toBe(100);
    w.officer.pos = { x: -91, y: 0, z: -80 };
    wait(40);
    expect(w.mission.flags).toContain('passed');
    expect(truck(w)).toBeUndefined();
  });
});
