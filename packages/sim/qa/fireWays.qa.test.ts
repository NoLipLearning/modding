import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  createWorld,
  emptyInput,
  ENGINE,
  lightFire,
  restore,
  setFight,
  snapshot,
  stateHash,
  step,
  type Fight,
  type World,
} from '../src/index';
import { CELL, spreadOf, waysOf } from '../src/fireWays';
import { groundBurns, walled } from '../src/fuel';
import { sanity } from '../src/chaos';
import { CATALOG, contentFolder } from '../test/content';

/**
 * Dec 24, from Eric ("mix all three", of each): a car's tyres roll off alight, petrol and grass go up in a
 * wall, everything else spits embers; and the crew brings the roof gun, foam or a picnic blanket, whichever
 * fits the place, or their hoses.
 */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const begin = (call: string, seed: number): World => {
  const from = call.startsWith('real-') ? REAL : CATALOG;
  const inc = from.incidents.find((i) => i.id === call)!;
  const w = createWorld(from.levels[inc.level]!, inc, { seed, driverMode: 'comply', twists: 'none' });
  for (let i = 0; i < 20; i++) step(w, emptyInput(w));
  return w;
};
type At = Parameters<typeof lightFire>[1];
const CAR: At = { x: -1, y: 0, z: 11, size: 1.35, cause: 'car' };
const GAS: At = { x: 11, y: 0, z: -1.7, size: 1.25, cause: 'pump' };
const STOVE: At = { x: 11.3, y: 0.85, z: -60.5, size: 0.7, cause: 'stove' };
const BIN: At = { x: -1, y: 0, z: 11, size: 0.55, cause: 'bin' };

/** Plays the whole visit. */
function visit(w: World, at: At, how?: Fight, each?: (w: World) => void) {
  lightFire(w, at);
  const got = { tyres: 0, embers: 0, cells: 0, hats: 0, foam: 0, stomp: 0, gun: 0, took: 0, fight: how };
  let told = !how;
  const last: ({ x: number; z: number } | null)[] = [];
  for (let i = 0; i < 30 * 150 && w.fireCrew?.phase !== 'gone'; i++) {
    if (!told && w.fireCrew?.men.length) {
      setFight(w, how!);
      told = true;
    }
    step(w, emptyInput(w));
    got.fight ??= w.fireCrew?.fight;
    if (w.fireCrew?.phase === 'work') got.took += 1 / 30;
    const f = w.fireWays;
    got.tyres = Math.max(got.tyres, f?.tyres.length ?? 0);
    got.embers = Math.max(got.embers, f?.embers.length ?? 0);
    got.hats = Math.max(got.hats, f?.hats.length ?? 0);
    got.foam = Math.max(got.foam, f?.foam.length ?? 0);
    got.cells = Math.max(got.cells, Object.keys(f?.cells ?? {}).length);
    if (f?.sheet?.phase === 'stomp') got.stomp++;
    if (w.fireCrew?.jets.some((j) => j.man >= 20)) got.gun++;
    w.fireCrew?.men.forEach((m, k) => {
      const was = last[k];
      const roof = (m.up ?? 0) > 1.5;
      last[k] =
        m.gone || roof || ['fallen', 'down', 'tased'].includes(m.act) ? null : { x: m.pos.x, z: m.pos.z };
      if (was && last[k]) expect(walled(w, was, m.pos, 0.9), `man ${k} went through a wall`).toBe(false);
    });
    if (i % 15 === 0) expect(sanity(w).map(([k]) => k)).toEqual([]);
    each?.(w);
  }
  expect(w.fireCrew?.phase).toBe('gone');
  expect(w.fires!.filter((f) => f.outAt === undefined)).toEqual([]);
  expect(w.cars.some((c) => c.id === ENGINE)).toBe(false);
  // Whatever is left of it (the foam, mostly) goes by itself.
  for (let i = 0; i < 30 * 25 && w.fireWays; i++) step(w, emptyInput(w));
  expect(w.fireWays).toBeUndefined();
  return got;
}

describe('every fire spreads its own way', () => {
  test('a car: tyres roll off, alight, and somebody goes over', () => {
    const w = begin('traffic-stop', 2);
    const got = visit(w, CAR);
    expect(got.tyres).toBeGreaterThan(0);
    expect(w.events.some((e) => e.type === 'carHit' && e.car === 'tyre' && e.kind === 'hit')).toBe(true);
  });
  test('a pump: a wall of flame, on the grass and in the petrol and nowhere else', () => {
    const w = begin('real-ten-dollars-of-regular', 1);
    const got = visit(w, GAS, undefined, (x) => {
      for (const c of Object.values(x.fireWays?.cells ?? {})) {
        if (x.t - c.at > 0.05) continue;
        // (Each flame stands a hand's width off the middle of its own patch of ground.)
        const patch = { x: Math.round(c.x / CELL) * CELL, z: Math.round(c.z / CELL) * CELL };
        // Petrol: round this pump, or the next one once that has caught too.
        const petrol = x.fires!.some((f) => f.cause === 'pump' && Math.hypot(c.x - f.x, c.z - f.z) < 5);
        expect(groundBurns(x, patch) || petrol).toBe(true);
      }
    });
    expect(got.cells).toBeGreaterThan(30);
  });
  test('a bin: embers, that light grass but only smoulder on the road', () => {
    let embers = 0;
    let hats = 0;
    for (const seed of [1, 2, 3]) {
      const w = begin('traffic-stop', seed);
      const got = visit(w, BIN);
      embers += got.embers;
      hats += got.hats;
      for (const e of w.events)
        if (e.type === 'fire' && e.phase === 'lit' && e.cause === 'ground')
          expect(groundBurns(w, e.at)).toBe(true);
    }
    expect(embers).toBeGreaterThan(2);
    expect(hats).toBeGreaterThan(0);
  });
  test("a scene's own fire does nothing of its own", () => {
    const w = begin('real-ten-dollars-of-regular', 1);
    const f = lightFire(w, { ...GAS, cause: 'piece', piece: 'fuel' })!;
    expect(spreadOf(w, f)).toBeNull();
    for (let i = 0; i < 300; i++) step(w, emptyInput(w));
    expect(w.fireWays).toBeUndefined();
  });
});

describe('every way of fighting it works and is cleared away', () => {
  test.each([
    ['cannon', 'traffic-stop', CAR, 'gun'],
    ['foam', 'real-ten-dollars-of-regular', GAS, 'foam'],
    ['foam', 'donut-heist', STOVE, 'foam'],
    ['blanket', 'traffic-stop', BIN, 'stomp'],
    ['hoses', 'traffic-stop', CAR, 'tyres'],
  ] as const)('%s (%s)', (how, call, at, seen) => {
    for (const seed of [1, 2]) {
      const w = begin(call, seed);
      const got = visit(w, at, how);
      expect(got[seen]).toBeGreaterThan(0);
      expect(w.fireCrew!.lost).toBeUndefined();
      // A fight, but one they win.
      expect(got.took).toBeGreaterThan(8);
      expect(got.took).toBeLessThan(74);
    }
  });
  test('each is picked where it fits, and none of them every time', () => {
    const seen: Record<string, Set<string>> = { car: new Set(), bin: new Set(), pump: new Set() };
    for (let seed = 1; seed <= 14; seed++)
      for (const [call, at] of [
        ['traffic-stop', CAR],
        ['traffic-stop', BIN],
        ['real-ten-dollars-of-regular', GAS],
      ] as const) {
        const w = begin(call, seed);
        lightFire(w, at);
        for (let i = 0; i < 30 * 40 && !w.fireCrew?.fight; i++) step(w, emptyInput(w));
        seen[at.cause]!.add(w.fireCrew!.fight!);
      }
    expect([...seen.car!].sort()).toEqual(['cannon', 'hoses']);
    expect([...seen.bin!].sort()).toEqual(['blanket', 'cannon', 'hoses']);
    expect([...seen.pump!].sort()).toEqual(['foam', 'hoses']);
  });
});

test.each([
  ['traffic-stop', CAR, 'cannon'],
  ['real-ten-dollars-of-regular', GAS, 'foam'],
  ['traffic-stop', BIN, 'blanket'],
] as const)('two players, and one who joins late, have the same fire (%s, %o, %s)', (call, at, how) => {
  const a = begin(call, 5);
  let b = begin(call, 5);
  for (const w of [a, b]) lightFire(w, at);
  for (let i = 0; i < 30 * 60; i++) {
    if (i === 30 * 16) for (const w of [a, b]) setFight(w, how);
    step(a, emptyInput(a));
    step(b, emptyInput(b));
    if (i % 100 === 50) {
      expect(stateHash(b)).toBe(stateHash(a));
      // Thrown away and rebuilt, the way a late join is.
      b = restore(b.level, b.incident, JSON.parse(JSON.stringify(snapshot(b))));
    }
  }
  expect(stateHash(b)).toBe(stateHash(a));
});

test('foam is slippery for everybody, the player too', () => {
  const w = begin('traffic-stop', 1);
  const o = w.officer;
  for (let n = 0; n < 60 && !o.down; n++) {
    // A field of it, all the way.
    waysOf(w).foam = [{ x: o.pos.x, z: o.pos.z, r: 1.3, at: w.t }];
    for (let i = 0; i < 10; i++) step(w, { ...emptyInput(w), move: { x: 0, z: 1 }, sprint: true } as never);
  }
  expect(o.down?.winded).toBe(true);
});
