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

test('the safe swings open and the dye pack goes off out loud, and only then', () => {
  const s = createPieceSounds();
  const at = { x: 0, y: 0, z: 0 };
  const props = [
    { id: 'safe', pos: at, params: { model: 'bankVault' } },
    { id: 'bag', pos: at, params: { model: 'dyeBag' } },
  ];
  const names = (from: number) => JSON.stringify(audioLog.slice(from));
  let n = audioLog.length;
  s.update(props, { safe: { set: 'count', t: 5 } } as never, 5);
  expect(audioLog.length).toBe(n);
  s.update(props, { safe: { set: 'open', t: 75 } } as never, 75);
  expect(names(n)).toContain('gate:open');
  n = audioLog.length;
  s.update(props, { bag: { set: 'burst', t: 90 } } as never, 90);
  expect(names(n)).toContain('boom');
});
