import { describe, expect, test } from 'vitest';
import { AFTERMATHS } from '../src/aftermath';
import type { World } from '../src/index';
import { callOf, talkAt } from './talkAt';

/**
 * The four calls a chase can end in (Dec 23): each is one man's conversation beside the wrecked car.
 * Every choice is played, and has to lead somewhere.
 */
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));

describe('where a chase ends', () => {
  for (const id of AFTERMATHS) {
    const scene = callOf(id).scenes![0]!;
    test(`${id}: every choice is reached and answered`, () => {
      for (const n of scene.nodes)
        for (const c of n.fork?.choices ?? []) {
          const w = talkAt(id, c.label);
          if (c.say) expect(said(w), c.label).toContain(c.say);
          const next = scene.nodes.find((x) => x.id === c.next)!;
          if (next.end) expect(w.mission.endReason, c.label).toBe(next.reason);
        }
    });
    test(`${id}: one who means to run does`, () => {
      const w = talkAt(id, 'nothing in particular', 'flee', 'warrant');
      expect(w.events.some((e) => e.type === 'flee')).toBe(true);
    });
  }
});
