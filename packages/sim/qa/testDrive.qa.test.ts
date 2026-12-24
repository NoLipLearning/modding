import { describe, expect, test } from 'vitest';
import { talkAt } from './talkAt';

const drive = (want: string | string[], mode?: 'comply' | 'flee' | 'fight', record?: string) =>
  talkAt('test-drive', want, mode, record, 'dales-lot');

describe('the test drive', () => {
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
