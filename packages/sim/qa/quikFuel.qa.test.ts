import { describe, expect, test } from 'vitest';
import type { DriverMode, World, WorldOpts } from '../src/index';
import { callOf, talkAt } from './talkAt';

/** The man at the Quik Fuel counter (Dec 23): every choice, the gun on the counter, and the clerk's phone. */
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));
const talk = (want: string | string[], mode?: DriverMode, more: Partial<WorldOpts> = {}) =>
  talkAt('gas-station-armed', want, mode, undefined, 'gas-station', more);
const FINGERS = 'Two fingers. Set it on the counter';
const GROUND = "Don't touch it. Get on the ground.";

describe('armed man at the Quik Fuel', () => {
  const scene = callOf('gas-station-armed').scenes![0]!;
  test('every choice is reached and answered', () => {
    for (const n of scene.nodes)
      for (const c of n.fork?.choices ?? []) {
        const w = talk([c.label, FINGERS]);
        expect(said(w), c.label).toContain(c.say);
      }
  });
  test('talked down: the gun is on the counter, he sits, and the clerk is still on the phone', () => {
    const w = talk([FINGERS, "Sit. Right there. Don't move."]);
    expect(w.mission.flags).toContain('gunDown');
    expect(w.mission.endReason).toBe('cleared');
    expect(w.driver.gunOut).toBe(false);
    expect(said(w)).toContain("I'm gonna stay on.");
    expect(w.civilians.find((c) => c.id === 'clerk')!.hp).toBeGreaterThan(0);
  });
  test('told to lie down with it still on him, he lies down', () => {
    expect(talk(GROUND).driver.state).toBe('prone');
  });
  test('a man set on fighting sometimes goes for it and sometimes puts it down', () => {
    const reached = new Set<boolean>();
    for (let seed = 1; seed <= 6; seed++) {
      const w = talk(FINGERS, 'fight', { seed });
      reached.add(w.events.some((e) => e.type === 'reach'));
    }
    expect([...reached].sort()).toEqual([false, true]);
  });
  test('the pizza driver stays out until the gun is down, then asks about pump two', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = talk([FINGERS, "Sit. Right there. Don't move."], 'comply', { seed, twists: 'random' });
      if (!w.civilians.some((c) => c.id === 'pizza')) continue;
      const at = (text: string) => w.events.findIndex((e) => 'text' in e && e.text === text);
      expect(at("Hey, two's not working.")).toBeGreaterThan(at("I wasn't gonna do it."));
      expect(w.mission.endReason).toBe('cleared');
      return;
    }
    throw new Error('she never turned up');
  });
});
