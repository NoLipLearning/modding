import { describe, expect, test } from 'vitest';
import { step, emptyInput, createWorld, type World } from '../src/index';
import { CATALOG } from '../test/content';
import { callOf, talkAt } from './talkAt';

/** The two calls at pump three (Dec 23): four dollars twelve at the counter, and Ron on his bike lock. */
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));
const talk = (id: string, want: string | string[], mode?: 'comply' | 'flee' | 'fight') =>
  talkAt(id, want, mode, 'clean', 'gas-station');
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** What has to be picked first for a choice to come up. */
const FIRST: Record<string, string[]> = {
  'Is it the card?': ['So pay the twelve cents'],
  'Come over here a second': ['So pay the twelve cents'],
  "I'll pay it": ['So pay the twelve cents'],
  "Pay it or you're under arrest": ['So pay the twelve cents'],
  "I've got twelve cents": ['Come talk to me over here'],
  'Go tell her that': ['Come talk to me over here'],
  'You still have to pay it': ['Come talk to me over here'],
  'Turn around. Hands behind you': ['So pay the twelve cents', 'Is it the card?'],
  'Leave the four. Get out of here': ['So pay the twelve cents', 'Is it the card?'],
};

describe.each(['pump-dispute', 'case-pump-three'])('%s', (id) => {
  const scene = callOf(id).scenes![0]!;
  test('every choice is reached and answered', () => {
    for (const n of scene.nodes)
      for (const c of n.fork?.choices ?? []) {
        const w = talk(id, [c.label, ...(FIRST[c.label] ?? [])]);
        expect(w.scene?.done.length || w.mission.ended, `${c.label}: it never finished`).toBeTruthy();
        if (c.say) expect(said(w), c.label).toContain(c.say);
      }
  });
  test('nobody stands in anybody else', () => {
    const w = talk(id, ['Come talk to me over here', 'Go tell her that']);
    const all = [w.driver, ...w.civilians].map((p) => p.pos);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(apart(a, b)).toBeGreaterThan(0.6)));
  });
});

test('Ron cannot walk, run or kneel while he is locked to the pump', () => {
  const town = CATALOG.levels['neighborhood']!;
  for (const driverMode of ['flee', 'fight', 'comply'] as const) {
    const w = createWorld(town, callOf('case-pump-three'), { seed: 3, driverMode, site: 'gas-station' });
    const at = { ...w.driver.pos };
    for (let i = 0; i < 30 * 60 && !w.mission.ended; i++) {
      const input = emptyInput(w);
      // Shouting orders and never answering him: whatever he came to do, now is when he would.
      if (i % 90 === 0) input.command = (['ground', 'hands', 'knees', 'walkback'] as const)[(i / 90) % 4]!;
      step(w, input);
      expect(apart(w.driver.pos, at)).toBeLessThan(0.05);
      expect(['flee', 'kneeling', 'prone']).not.toContain(w.driver.state);
    }
  }
});
test('unlocked, the one who means to run does', () => {
  const w = talk('case-pump-three', 'Get the key', 'flee');
  expect(w.events.some((e) => e.type === 'flee')).toBe(true);
});
