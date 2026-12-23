import { expect, test } from 'vitest';
import { audioLog } from '../src/audio/sfx';
import { createPieceSounds } from '../src/audio/pieceSounds';

test('a piece that buzzes, knocks or rings is heard once, from where it is', () => {
  const s = createPieceSounds();
  const props = [{ id: 'cord', pos: { x: 1, y: 0, z: 2 } }];
  const heard = () => audioLog.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ');
  for (const [set, name] of [
    ['buzz', 'trimmer'],
    ['knock', 'breadKnock'],
    ['bell', 'shopBell'],
  ] as const) {
    const t = set.length * 10;
    const before = audioLog.length;
    s.update(props, { cord: { set, t } } as never, t);
    s.update(props, { cord: { set, t } } as never, t + 0.1);
    expect(audioLog.length - before).toBe(1);
    expect(heard()).toContain(name);
  }
});
