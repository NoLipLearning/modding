import { describe, expect, test } from 'vitest';
import type { DriverMode, World } from '../src/index';
import { callOf, talkAt } from './talkAt';

/** The man who marries people at The Anchor (Dec 23): every choice, and the walk out past the coat rack. */
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));
const talk = (want: string | string[], mode?: DriverMode) =>
  talkAt('drunk-disorderly', want, mode, undefined, 'harbor-bar');

describe('drunk at The Anchor', () => {
  const scene = callOf('drunk-disorderly').scenes![0]!;
  const LOUD = 'Get out. Now. Move.';
  test('every choice is reached and answered', () => {
    for (const n of scene.nodes)
      for (const c of n.fork?.choices ?? []) {
        const w = talk(n.id === 'shout' ? [c.label, LOUD] : c.label);
        expect(said(w), c.label).toContain(c.say);
        const next = scene.nodes.find((x) => x.id === c.next)!;
        if (next.end !== undefined) expect(w.mission.endReason, c.label).toBe(next.reason);
      }
  });
  test('told to look at the pictures, he goes over to them and still comes along after', () => {
    const w = talk(['You gotta go home, man', "I'll walk out with you"]);
    expect(said(w).join(' ')).toContain("That's Phil.");
    expect(w.driver.pos.x).toBeGreaterThan(-18.5);
    expect(w.mission.endReason).toBe('warned');
  });
  test.each(['fight', 'flee'] as const)('a man set on %s still gets to the end of the wedding', (mode) => {
    const w = talk("I'll walk out with you", mode);
    expect(said(w).join(' ')).toContain("I know it's a D");
  });
});
