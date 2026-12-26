import { describe, expect, test } from 'vitest';
import { addOfficer, createWorld, emptyInput, stepAll, useHint, type World } from '../src/index';
import { isHeld, PULL } from '../src/driver/pull';
import { CATALOG } from './content';

/** The bar fight takes the whole crew to break up (Eric, Dec 26). */
const BAR = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
function bar(officers: number, seed = 1): World {
  const w = createWorld(CATALOG.levels[BAR.level]!, BAR, { seed, driverMode: 'comply' });
  for (let i = 1; i < officers; i++) addOfficer(w, `P${i}`);
  return w;
}
const at = (w: World, id: string) =>
  id === 'driver' ? w.driver.pos : w.civilians.find((c) => c.id === id)!.pos;
/** Each officer goes to his man, grabs him, and stays with him (or stands where he is, without one). */
function crew(w: World, secs: number, men: (string | undefined)[], extra: object = {}): void {
  for (let i = 0; i < secs * 30 && w.driver.brawl; i++) {
    men.forEach((id, oi) => {
      if (!id) return;
      const p = at(w, id);
      if (!isHeld(w, id)) w.officers[oi]!.pos = { x: p.x + 1, y: p.y, z: p.z };
      w.officers[oi]!.yaw = Math.PI / 2;
    });
    stepAll(
      w,
      w.officers.map((_o, oi) => ({ ...emptyInput(w, oi), interact: !!men[oi] && i % 10 === 0, ...extra })),
    );
  }
}
const MEN = ['driver', 'birthdayBoy', 'otherMan', 'fisherman'];

describe('a fight that takes everybody', () => {
  test.each([2, 3, 4])('%i officers, each with a man, have it over in a few seconds', (n) => {
    for (const seed of [1, 2, 3]) {
      const w = bar(n, seed);
      crew(w, 20, MEN.slice(0, n));
      expect(w.driver.brawl).toBeNull();
      expect(w.t).toBeLessThan(15);
      expect(w.mission.flags).toContain('brokenUp');
    }
  });
  test('one officer standing by and it does not stop, whatever is shouted', () => {
    for (const n of [2, 3, 4]) {
      const w = bar(n);
      crew(w, 30, MEN.slice(0, n - 1), { command: 'calm' });
      expect(w.driver.brawl).toBe('otherMan');
    }
  });
  test('two officers on the same pair leave the other fight going', () => {
    const w = bar(2);
    crew(w, 20, ['driver', 'otherMan']);
    expect(w.driver.brawl).toBe('otherMan');
    w.officer = w.officers[0]!;
    expect(useHint(w)).toContain('other fight');
  });
  test('one more officer pressing the key throws nobody on the floor and does not end it for the rest', () => {
    const w = bar(4);
    crew(w, 12, ['driver', 'driver', 'driver', 'driver']);
    expect(w.events.some((e) => e.type === 'takedown')).toBe(false);
    expect(w.driver.brawl).toBe('otherMan');
    w.officer = w.officers[3]!;
    expect(useHint(w)).not.toContain('Take down');
  });
  test('left alone, he goes back in', () => {
    const w = bar(2);
    crew(w, 6, ['driver', undefined]);
    expect(isHeld(w, 'driver')).toBe(true);
    const far = at(w, 'driver');
    w.officers[0]!.pos = { x: far.x + 6, y: far.y, z: far.z };
    crew(w, PULL.loose + 4, []);
    expect(isHeld(w, 'driver')).toBe(false);
    const [a, b] = [at(w, 'driver'), at(w, 'otherMan')];
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1.3);
    expect(w.events.some((e) => e.type === 'speak' && e.text === BAR.crew!.pull!.driver!.back)).toBe(true);
  });
  test('nobody helping cannot hold up the call for ever, and one officer alone needs no help', () => {
    const w = bar(2);
    crew(w, PULL.tired + 15, ['driver', undefined]);
    expect(w.driver.brawl).toBeNull();
    const solo = bar(1);
    for (let i = 0; i < 200 && solo.driver.brawl; i++) {
      const p = solo.driver.pos;
      solo.officer.pos = { x: p.x + 1.5, y: p.y, z: p.z + 1 };
      stepAll(solo, [emptyInput(solo, 0)]);
    }
    expect(solo.driver.brawl).toBeNull();
    expect(solo.pull).toBeUndefined();
  });
});
