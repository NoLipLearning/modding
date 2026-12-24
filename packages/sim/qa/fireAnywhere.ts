import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld, doomCrew, emptyInput, ENGINE, lightFire, step, type World } from '../src/index';
import { FUEL_SIZE, fuelOf, groundBurns, seatOn, solids, walled } from '../src/fuel';
import { putOut } from '../src/fires';
import { pointInBox } from '../src/raycastTags';
import { CATALOG, contentFolder } from '../test/content';

/**
 * Dec 23, from Eric: a fire has to make sense wherever it is. It goes to what would burn, it runs at the
 * fire truck in a line they have to cut off, and the crew gets to it on any map, by the door.
 */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
type Where = { x: number; y: number; z: number; size: number; cause: 'car' };
const begin = (call: string, seed: number): World => {
  const from = call.startsWith('real-') ? REAL : CATALOG;
  const inc = from.incidents.find((i) => i.id === call)!;
  const w = createWorld(from.levels[inc.level]!, inc, { seed, driverMode: 'comply', twists: 'none' });
  for (let i = 0; i < 20; i++) step(w, emptyInput(w));
  return w;
};
/** The `n`th thing in sixty metres that burns, or the nearest of one kind. */
const thing = (w: World, n: number, tag?: string): Where => {
  const o = w.driver.pos;
  const off = (b: { center: { x: number; z: number } }) => Math.hypot(b.center.x - o.x, b.center.z - o.z);
  const all = solids(w)
    .filter((b) => fuelOf(b.tag) && (!tag || b.tag === tag) && b.center.y - b.half.y < 1 && off(b) < 60)
    .sort((a, b) => off(a) - off(b));
  const b = all[(n * 7919) % all.length]!;
  const kind = fuelOf(b.tag)!;
  return { ...seatOn(b, kind, o), size: FUEL_SIZE[kind], cause: kind as 'car' };
};
const SOLID = /^(wall|house|building|car|pump|furniture:(counter|fridge|shelf))$/;

/** Plays a whole visit, checking everybody's every step. */
function visit(w: World, at: Where, lose = false) {
  lightFire(w, at);
  const last: ({ x: number; z: number } | null)[] = [];
  const got = { line: 0, cut: 0, there: 0, near: 99 };
  const seen = new Set<number>();
  for (let i = 0; i < 30 * 150 && w.fireCrew?.phase !== 'gone'; i++) {
    if (lose && w.fireCrew?.phase === 'work') doomCrew(w);
    step(w, emptyInput(w));
    for (const l of w.fireLines ?? []) {
      if (l.to !== 'engine') continue;
      if (!seen.has(l.id)) got.line++;
      seen.add(l.id);
      if (l.end && !seen.has(-l.id - 1)) {
        seen.add(-l.id - 1);
        got[l.end]++;
      }
    }
    w.fireCrew?.men.forEach((m, k) => {
      const was = last[k];
      const limp = ['fallen', 'down', 'tased'].includes(m.act);
      last[k] = m.gone || limp ? null : { x: m.pos.x, z: m.pos.z };
      if (m.gone) return;
      // (Limp against one, his hips may press into it a little: he gets up beside it.)
      if (was && !limp) expect(walled(w, was, m.pos, 0.9), `man ${k} went through a wall`).toBe(false);
      if (i % 10 || limp) return;
      const p = { x: m.pos.x, y: 0.7, z: m.pos.z };
      const inside = solids(w).find((s) => SOLID.test(s.tag ?? '') && pointInBox(p, s, -0.05));
      expect(inside?.tag, `man ${k} is standing in something`).toBeUndefined();
    });
  }
  expect(w.fireCrew?.phase).toBe('gone');
  expect(w.fires!.every((f) => f.outAt !== undefined)).toBe(true);
  expect(w.cars.some((c) => c.id === ENGINE)).toBe(false);
  return got;
}

/** Two files' worth, so the halves play side by side. */
export function fireReached(): void {
  describe('a fire anywhere', () => {
    test.each([
      ['traffic-stop', 1],
      ['traffic-stop', 4],
      ['traffic-stop', 10],
      ['bar-fight', 3],
      ['welfare-check', 2],
      ['noise-complaint', 1],
      ['domestic-3b', 6],
      ['real-eighty-dollar-ticket', 6],
      ['real-raccoon-flood', 5],
    ])('they get to it, never through a wall, and put it out (%s, %i)', (call, n) => {
      const w = begin(call, n);
      const at = thing(w, n);
      visit(w, at);
      // Close enough to do something about it, indoors or out.
      expect(w.fireCrew!.lost).toBeUndefined();
    });

    test('the kitchen of the donut shop, and the gas station', () => {
      const shop = begin('donut-heist', 1);
      visit(shop, thing(shop, 0, 'furniture:stove'));
      let line = 0;
      for (const seed of [1, 2]) {
        const gas = begin('real-ten-dollars-of-regular', seed);
        line += visit(gas, thing(gas, 0, 'pump')).line;
        expect(gas.events.filter((e) => e.type === 'fire' && e.phase === 'lit').length).toBeGreaterThan(1);
      }
      expect(line).toBeGreaterThan(0);
    });

    test("the gas station call's own fire: put out before they come, it goes up again for them", () => {
      for (const seed of [1, 2, 3]) {
        const w = begin('real-ten-dollars-of-regular', seed);
        const f = lightFire(w, { x: 11, y: 0, z: -1.7, size: 1, cause: 'piece', piece: 'fuel' })!;
        for (let i = 0; i < 150; i++) step(w, emptyInput(w));
        putOut(w, f);
        expect(w.fireCrew).toBeUndefined();
        for (let i = 0; i < 30 * 150 && w.fireCrew?.phase !== 'gone'; i++) step(w, emptyInput(w));
        expect(w.fireCrew?.phase).toBe('gone');
        expect(w.events.filter((e) => e.type === 'fire' && e.phase === 'lit').length).toBeGreaterThan(2);
        expect(w.fires!.every((x) => x.outAt !== undefined)).toBe(true);
      }
    });
  });
}

export function fireSpreads(): void {
  describe('a fire anywhere', () => {
    test('it only goes to what would burn, and not through walls', () => {
      let spread = 0;
      for (const [call, n] of [
        ['traffic-stop', 1],
        ['traffic-stop', 3],
        ['bar-fight', 3],
        ['noise-complaint', 1],
      ] as const) {
        const w = begin(call, n);
        visit(w, thing(w, n));
        const lit = w.events.flatMap((e) => (e.type === 'fire' && e.phase === 'lit' ? [e] : []));
        const petrol = lit.some((e) => e.cause === 'car' || e.cause === 'pump');
        for (const e of lit.slice(1)) {
          spread++;
          if (e.cause === 'ground') expect(petrol || groundBurns(w, e.at)).toBe(true);
          else
            expect(
              solids(w).some(
                (b) =>
                  fuelOf(b.tag) === e.cause &&
                  Math.abs(b.center.x - e.at.x) <= b.half.x + 0.1 &&
                  Math.abs(b.center.z - e.at.z) <= b.half.z + 0.1,
              ),
            ).toBe(true);
        }
      }
      expect(spread).toBeGreaterThan(5);
    });

    test('it runs at the truck: they cut it off, and only on the worst day it gets there', () => {
      const all = { line: 0, cut: 0, there: 0 };
      for (const seed of [1, 2, 3, 4]) {
        const w = begin('traffic-stop', seed);
        const got = visit(w, thing(w, seed, 'car'));
        all.line += got.line;
        all.there += got.there;
        expect(w.fireCrew!.lost).toBeUndefined();
      }
      expect(all.line).toBeGreaterThan(2);
      expect(all.there).toBe(0);
      const bad = begin('traffic-stop', 1);
      const got = visit(bad, thing(bad, 1, 'car'), true);
      expect(got.there).toBe(1);
      expect(bad.fireCrew!.lost).toBeDefined();
    });
  });
}
