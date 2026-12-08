import { describe, expect, test } from 'vitest';
import { step, emptyInput, type World } from '../src/index';
import { rollWildcard, setWildcard, WILD, wildDamage } from '../src/driver/wildcards';
import { aimAtDriver, makeWorld, run, runUntil } from './helpers';

/** Plan 13 step 6: wildcards are rare, telegraphed, and fair. */

function out(seed = 3, mode: 'fight' | 'flee' | 'comply' = 'fight'): World {
  const w = makeWorld({ driverMode: mode, seed });
  w.officer.hp = 10_000;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  w.driver.beatAt = 1e9;
  return w;
}

const fired = (w: World) => w.events.find((e) => e.type === 'wildcard' && e.phase === 'fire');
const tellT = (w: World) => w.events.find((e) => e.type === 'wildcard' && e.phase === 'tell')?.t ?? -1;
const hurtBefore = (w: World, t: number) => w.events.some((e) => e.type === 'officerHit' && e.t < t);

describe('wildcards (plan 13)', () => {
  test('fake surrender: tell for 3 s, then a 0.6 s reach, before any harm', () => {
    const w = out(3, 'comply');
    setWildcard(w, 'fakeQuit');
    const aim = () => ({ ...aimAtDriver(w), aim: true });
    run(w, 0.6, aim());
    step(w, { ...emptyInput(w), ...aim(), command: 'hands' });
    run(w, 1.2, aim());
    step(w, { ...emptyInput(w), ...aim(), command: 'hands' });
    run(w, 0.1, aim());
    expect(w.driver.state).toBe('hands_up');
    // Walk right up with nothing drawn: the worst case.
    const o = w.officer;
    o.pos = { x: w.driver.pos.x, y: 0, z: w.driver.pos.z + 1.5 };
    for (let i = 0; i < 30 * 8; i++) {
      step(w, { ...emptyInput(w), ...aimAtDriver(w), weapon: 0 });
    }
    const t0 = tellT(w);
    expect(t0).toBeGreaterThanOrEqual(0);
    const f = fired(w);
    expect(f).toBeDefined();
    expect(f!.t - t0).toBeGreaterThanOrEqual(WILD.tell - 1e-6);
    expect(hurtBefore(w, t0 + WILD.tell + 0.6)).toBe(false);
  });

  test('second gun: looking away after the drop lets him draw it, a search finds it', () => {
    const a = out(5);
    setWildcard(a, 'secondGun');
    a.events.push({ t: a.t, type: 'drop', pos: { ...a.driver.pos }, ry: 0, item: 'gun' });
    a.driver.state = 'kneeling';
    for (let i = 0; i < 30 * 7; i++) {
      if (!fired(a)) a.driver.state = 'kneeling';
      step(a, { ...emptyInput(a), yaw: aimAtDriver(a).yaw + Math.PI, weapon: 1 });
    }
    const f = fired(a);
    expect(f).toBeDefined();
    expect(f!.t - tellT(a)).toBeGreaterThanOrEqual(WILD.tell - 1e-6);
    expect(hurtBefore(a, tellT(a) + WILD.tell + 0.6)).toBe(false);

    const b = out(5);
    setWildcard(b, 'secondGun');
    b.events.push({ t: b.t, type: 'drop', pos: { ...b.driver.pos }, ry: 0, item: 'gun' });
    step(b, emptyInput(b));
    b.proc.searchedAt = b.t + 0.1;
    for (let i = 0; i < 30 * 6; i++) step(b, { ...emptyInput(b), yaw: aimAtDriver(b).yaw + Math.PI });
    expect(fired(b)).toBeUndefined();
    expect(b.events.some((e) => e.type === 'wildcard' && e.phase === 'countered')).toBe(true);
  });

  test('tough guy: body hits shrugged, head hits not', () => {
    const w = out(7);
    setWildcard(w, 'tough');
    expect(wildDamage(w, 'torso', 50)).toBeCloseTo(20);
    expect(wildDamage(w, 'head', 50)).toBe(50);
  });

  test('rare: about 3 in 10 calls, none on a pinned or ride-along run', () => {
    let n = 0;
    for (let s = 0; s < 300; s++) {
      const w = makeWorld({ seed: s, driverMode: 'fight', twists: 'random' });
      if (w.wildcard) n++;
    }
    expect(n).toBeGreaterThan(60);
    expect(n).toBeLessThan(120);
    const pinned = makeWorld({ seed: 1, driverMode: 'fight', twists: 'none' });
    rollWildcard(pinned);
    expect(pinned.wildcard).toBeUndefined();
  });
});
