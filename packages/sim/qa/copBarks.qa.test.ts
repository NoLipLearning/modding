import { describe, expect, test } from 'vitest';
import { COP_LINES, emptyInput, step, type World } from '../src/index';
import { BARK_MAX } from '../src/copBarks';
import { makeWorld, run, runUntil } from '../test/helpers';

/** Eric, Dec 24: Unit 14 is a funny cop, but he never gets in the way and is quiet on the serious calls. */
const ALL = Object.values(COP_LINES).flat();
const barks = (w: World) =>
  w.events.flatMap((e) => (e.type === 'speak' && e.oi && ALL.includes(e.text) ? [e.text] : []));
function withUnit14(seed?: number): World {
  const w = seed === undefined ? makeWorld() : makeWorld({ seed } as never);
  step(w, { ...emptyInput(w), command: 'backup' });
  expect(runUntil(w, (x) => x.officers.some((o) => o.ai && o.ai.onSceneAt >= 0), 40)).toBe(true);
  return w;
}

describe('Unit 14 talks', () => {
  test('left standing about, he gets bored out loud, once', () => {
    const w = withUnit14();
    run(w, 60);
    const b = barks(w);
    expect(b.filter((t) => COP_LINES.idle.includes(t)).length).toBe(1);
    expect(new Set(b).size).toBe(b.length);
    expect(b.length).toBeLessThanOrEqual(BARK_MAX);
  });

  test('he complains when he has to run', () => {
    const w = withUnit14();
    run(w, 12);
    w.driver.state = 'flee';
    run(w, 6);
    expect(barks(w).some((t) => COP_LINES.chase.includes(t))).toBe(true);
  });

  test('not a word of it on the calls played straight', () => {
    for (const mark of ['crisis', 'real'] as const) {
      const w = withUnit14();
      w.incident = {
        ...w.incident,
        ...(mark === 'real' ? { real: { title: 'x' } as never } : { id: 'person-in-crisis' }),
      };
      run(w, 45);
      expect(barks(w)).toEqual([]);
    }
  });
});
