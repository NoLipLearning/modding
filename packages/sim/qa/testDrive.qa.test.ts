import { describe, expect, test } from 'vitest';
import type { World } from '../src/index';
import { callOf, talkAt } from './talkAt';

/** The test drive (Dec 23): the driver, Dale from the lot, and every choice between them. */
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));
const drive = (want: string | string[], mode?: 'comply' | 'flee' | 'fight', record?: string) =>
  talkAt('test-drive', want, mode, record, 'dales-lot');

describe('the test drive', () => {
  const scene = callOf('test-drive').scenes![0]!;
  test('every choice is reached and answered', () => {
    for (const n of scene.nodes)
      for (const c of n.fork?.choices ?? []) {
        // The question about sleeping only comes up once the pillow has.
        const w = drive([c.label, ...(c.if === 'slept' ? ["What's with the pillow?"] : [])]);
        if (c.say) expect(said(w), c.label).toContain(c.say);
        const next = scene.nodes.find((x) => x.id === c.next)!;
        if (next.end) expect(w.mission.endReason, c.label).toBe(next.reason);
      }
  });
  test('Dale walks over before he starts talking', () => {
    const w = drive('nothing');
    const dale = w.civilians.find((c) => c.id === 'dale')!;
    expect(Math.hypot(dale.pos.x - w.driver.pos.x, dale.pos.z - w.driver.pos.z)).toBeLessThan(4);
  });
  test('a wanted man who means to run drives off, and nothing of his is left hanging in the air', () => {
    const w = drive('nothing', 'flee', 'warrant');
    expect(w.events.some((e) => e.type === 'flee')).toBe(true);
    expect(w.pieces?.balloons?.set).toBe('gone');
  });
});
