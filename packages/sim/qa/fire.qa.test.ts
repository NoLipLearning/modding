import { describe, expect, test } from 'vitest';
import {
  createWorld,
  emptyInput,
  ENGINE,
  FIRE_CREW,
  lightFire,
  setFight,
  smokeAt,
  SMOKE_LINES,
  smokeReach,
  step,
  stateHash,
  type World,
} from '../src/index';
import { sanity } from '../src/chaos';
import { CATALOG } from '../test/content';

/**
 * Dec 23: the fire department comes to any fire. It has to turn up, hose it out, get in its own way,
 * pack up and go, every time, wherever the fire is, with every co-op copy of the game agreeing.
 */
const start = (level: string, seed: number, cause: 'bin' | 'car' = 'bin'): World => {
  const incident =
    CATALOG.incidents.find((i) => i.level === level && !i.stage) ??
    CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w = createWorld(CATALOG.levels[level]!, incident, { seed, driverMode: 'comply', twists: 'none' });
  for (let i = 0; i < 20; i++) step(w, emptyInput(w));
  const o = w.officer.pos;
  lightFire(w, { x: o.x + 5, y: 0, z: o.z + 5, size: 1.2, cause });
  return w;
};

describe('the fire department', () => {
  test.each([
    ['route9', 1],
    ['route9', 2],
    ['neighborhood', 1],
    ['neighborhood', 4],
  ])('comes, makes a mess, puts it out and goes (%s, %i), the same on two machines', (level, seed) => {
    const w = start(level, seed);
    const twin = start(level, seed);
    let most = 0;
    for (let i = 0; i < 30 * 110 && w.fireCrew?.phase !== 'gone'; i++) {
      step(w, emptyInput(w));
      step(twin, emptyInput(twin));
      if (i % 30 === 0) expect(stateHash(twin)).toBe(stateHash(w));
      expect(sanity(w).map(([k]) => k)).toEqual([]);
      most = Math.max(most, w.frames.at(-1)!.fireCrew?.men.length ?? 0);
    }
    const falls = w.events.filter((e) => e.type === 'soaked' && e.man !== undefined).length;
    expect(w.fireCrew?.phase).toBe('gone');
    expect(w.fires!.every((f) => f.outAt !== undefined)).toBe(true);
    expect(
      w.events
        .filter((e) => e.type === 'fireCrew')
        .map((e) => e.phase)
        .slice(0, 3),
    ).toEqual(['arrived', 'water', 'off']);
    expect(most).toBe(FIRE_CREW);
    expect(falls).toBeGreaterThan(3);
    expect(w.events.filter((e) => e.type === 'yell').length).toBeGreaterThan(20);
    expect(w.cars.some((c) => c.id === ENGINE)).toBe(false);
  });

  test('it creeps and comes back, everybody goes round, and they win; when it beats them the engine burns and they run', () => {
    const spread: number[] = [];
    let back = 0;
    let whirls = 0;
    for (const seed of [2, 3, 4, 5, 6, 7]) {
      const lost = seed > 5;
      // Petrol, which gets everywhere.
      const w = start(seed % 2 ? 'route9' : 'neighborhood', seed, 'car');
      let most = 0;
      for (let i = 0; i < 30 * 150 && w.fireCrew?.phase !== 'gone'; i++) {
        const c = w.fireCrew;
        if (c?.phase === 'work') {
          // The hoses are what whirls.
          if (c.fight !== 'hoses') setFight(w, 'hoses');
          if (lost) c.doomed = true;
          else delete c.doomed;
        }
        step(w, emptyInput(w));
        for (const m of w.fireCrew?.men ?? []) if (m.spin?.from === w.t) whirls++;
        most = Math.max(most, w.fires!.filter((f) => f.outAt === undefined).length);
      }
      const did = w.events.flatMap((e) => (e.type === 'fireCrew' ? [e.phase] : []));
      spread.push(most);
      back += w.events.filter((e) => e.type === 'fire' && e.phase === 'flare').length;
      // Won or lost, nothing is still burning and nobody is still there at the end.
      expect(w.fireCrew?.phase).toBe('gone');
      expect(w.fires!.filter((f) => f.outAt === undefined)).toEqual([]);
      expect(w.cars.some((c) => c.id === ENGINE)).toBe(false);
      expect(did.includes('off')).toBe(!lost);
      expect(w.fireCrew!.lost !== undefined).toBe(lost);
    }
    expect(Math.min(...spread)).toBeGreaterThan(1);
    expect(back).toBeGreaterThan(1);
    expect(whirls).toBeGreaterThan(5);
  });

  test('they nearly always have it beaten: it is decided for the worst about one time in twenty-five', () => {
    let lost = 0;
    for (let seed = 1; seed <= 75; seed++) {
      const w = start('route9', seed);
      for (let i = 0; i < 30 * 40 && w.fireCrew?.phase !== 'work'; i++) step(w, emptyInput(w));
      expect(w.fireCrew?.phase).toBe('work');
      if (w.fireCrew!.doomed) lost++;
    }
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThan(9);
  });

  test('fire after fire in one call: each gets its visit and nothing piles up', () => {
    const w = start('route9', 7);
    for (let n = 0; n < 4; n++) {
      for (let i = 0; i < 30 * 110 && (w.fireCrew?.phase ?? 'gone') !== 'gone'; i++) step(w, emptyInput(w));
      // Give it a moment to be sent for.
      const o = w.officer.pos;
      lightFire(w, { x: o.x + 5 + n * 3, y: 0, z: o.z + 5, size: 0.6, cause: 'bin' });
      for (let i = 0; i < 10; i++) step(w, emptyInput(w));
      expect(w.fireCrew?.phase).not.toBe('gone');
    }
    expect(w.fires!.length).toBeLessThanOrEqual(8);
    expect(w.cars.filter((c) => c.id === ENGINE).length).toBeLessThanOrEqual(1);
  });

  test('a couple of rounds into a trash can starts one, and a fire is all it takes to send them', () => {
    const w = createWorld(
      CATALOG.levels.neighborhood!,
      CATALOG.incidents.find((i) => i.level === 'neighborhood' && !i.stage) ?? CATALOG.incidents[0]!,
      { seed: 3, driverMode: 'comply', twists: 'none' },
    );
    step(w, emptyInput(w));
    const can = w.level.colliders.find((c) => c.tag === 'trashcan')!;
    const p = { ...can.center, z: can.center.z + can.half.z };
    const shot = () =>
      w.events.push({
        t: w.t,
        type: 'shot',
        by: 'officer',
        from: { x: 0, y: 1, z: 0 },
        hit: { kind: 'world', p, n: { x: 0, y: 0, z: 1 }, tag: 'trashcan' },
      } as unknown as (typeof w.events)[number]);
    shot();
    step(w, emptyInput(w));
    expect(w.fires ?? []).toHaveLength(0);
    shot();
    step(w, emptyInput(w));
    expect(w.fires).toHaveLength(1);
    step(w, emptyInput(w));
    expect(w.fireCrew?.phase).toBe('enRoute');
  });

  test('the smoke rolls over everybody: they cough and complain, and stop once it has gone', () => {
    const incident = CATALOG.incidents.find((i) => i.id === 'shoplifter')!;
    const w = createWorld(CATALOG.levels[incident.level]!, incident, {
      seed: 3,
      driverMode: 'comply',
      twists: 'none',
    });
    for (let i = 0; i < 60; i++) step(w, emptyInput(w));
    const p = w.civilians[0]!.pos;
    lightFire(w, { x: p.x + 2, y: 0, z: p.z + 2, size: 1.2, cause: 'bin' });
    let widest = 0;
    let clear = 0;
    for (let i = 0; i < 30 * 220 && clear < 30 * 10; i++) {
      step(w, emptyInput(w));
      const reach = Math.max(
        ...w.fires!.map((x) =>
          smokeReach(x.size, w.t - x.litAt, x.outAt === undefined ? undefined : w.t - x.outAt),
        ),
      );
      widest = Math.max(widest, reach);
      if (reach === 0) clear++;
      // Nobody coughs in clean air.
      for (const e of w.events)
        if (e.type === 'cough' && e.t === w.t) expect(smokeAt(w, e.at.x, e.at.z)).toBeGreaterThan(0);
    }
    const coughs = w.events.filter((e) => e.type === 'cough');
    const who = new Set(coughs.map((e) => e.who));
    expect(widest).toBeGreaterThan(12);
    expect(coughs.length).toBeGreaterThan(30);
    expect([...who].filter((n) => n.startsWith('fire:')).length).toBeGreaterThan(5);
    expect(who.has(w.civilians[0]!.id)).toBe(true);
    const said = w.events.flatMap((e) =>
      e.type === 'speak' && (SMOKE_LINES as readonly string[]).includes(e.text) ? [e.text] : [],
    );
    expect(said.length).toBeGreaterThan(2);
    expect(new Set(said).size).toBe(said.length);
    expect(clear).toBe(30 * 10);
    expect(coughs.at(-1)!.t).toBeLessThan(w.t - 9);
  });
});
