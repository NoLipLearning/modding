import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  createWorld,
  emptyInput,
  hordeCivilians,
  restore,
  snapshot,
  spawnAmbient,
  step,
  type World,
} from '../src/index';
import { dropPerson } from '../src/bodies';
import { hitCivilian } from '../src/combat';
import { damageCivilian } from '../src/civilians/ai';
import { P } from '../src/ragdoll/body';
import { raycast } from '../src/raycast';
import { contentFolder } from './content';

const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
const run = (w: World, s: number) => {
  for (let i = 0; i < s * 30; i++) step(w, emptyInput(w));
};
function bar(seed = 3): World {
  const inc = { ...catalog.incidents.find((i) => i.id === 'bar-fight')!, scenes: undefined };
  const w = createWorld(catalog.levels[inc.level]!, inc, { seed, driverMode: 'comply', twists: 'none' });
  run(w, 1);
  return w;
}
const DIR = { x: 0, y: 0, z: 1 };
const height = (w: World, id: string, i: number) => w.bodies![id]!.rd.pos[i * 3 + 1]!;

describe('one limp body for everyone (Eric, Dec 23)', () => {
  test('a bystander who is shot goes limp, lands low, comes to rest and stays', () => {
    const w = bar();
    const c = w.civilians.find((x) => x.state === 'idle')!;
    hitCivilian(w, c.id, 'torso', 34, 'officer', 'pistol', { part: 1, dir: DIR });
    step(w, emptyInput(w));
    expect(w.frames.at(-1)!.civilians![w.civilians.indexOf(c)]!.body).toHaveLength(45);
    run(w, 6);
    expect(c.state).toBe('down');
    expect(height(w, c.id, P.pelvis)).toBeLessThan(0.45);
    expect(height(w, c.id, P.head)).toBeLessThan(0.6);
    expect(w.bodies![c.id]!.rd.sleeping).toBe(true);
    // At rest every frame shares one copy.
    const i = w.civilians.indexOf(c);
    expect(w.frames.at(-1)!.civilians![i]!.body).toBe(w.frames.at(-2)!.civilians![i]!.body);
  });

  test('two shots from different sides fall differently', () => {
    const lands = (x: number) => {
      const w = bar();
      const c = w.civilians.find((q) => q.state === 'idle')!;
      hitCivilian(w, c.id, 'torso', 34, 'officer', 'pistol', { part: 1, dir: { x, y: 0, z: 0 } });
      run(w, 3);
      return w.bodies![c.id]!.rd.pos[P.head * 3]!;
    };
    expect(Math.abs(lands(1) - lands(-1))).toBeGreaterThan(0.15);
  });

  test('a beanbag floors a bystander, and then they get up again', () => {
    const w = bar();
    const c = w.civilians.find((x) => x.state === 'idle')!;
    hitCivilian(w, c.id, 'torso', 0, 'officer', 'beanbag', { part: 1, dir: DIR, weapon: 'beanbag' });
    run(w, 2);
    expect(c.state).toBe('down');
    expect(height(w, c.id, P.head)).toBeLessThan(0.7);
    run(w, 8);
    expect(c.state).not.toBe('down');
    expect(w.bodies?.[c.id]).toBeUndefined();
  });

  // "Remember funny comes from the ragdolls" (Eric, Dec 23).
  test('a shotgun takes them off their feet, a beanbag folds them in half', () => {
    for (const seed of [3, 4, 5]) {
      const hit = (weapon: 'shotgun' | 'beanbag') => {
        const w = bar(seed);
        const c = w.civilians.find((x) => x.state === 'idle')!;
        const by = weapon === 'beanbag' ? 'beanbag' : 'pistol';
        hitCivilian(w, c.id, 'torso', by === 'pistol' ? 90 : 0, 'officer', by, { part: 1, dir: DIR, weapon });
        return { w, c, rd: w.bodies![c.id]!.rd };
      };
      const s = hit('shotgun');
      let air = 0;
      for (let i = 0; i < 20; i++) {
        step(s.w, emptyInput(s.w));
        const feet = Math.min(s.rd.pos[P.footL * 3 + 1]!, s.rd.pos[P.footR * 3 + 1]!);
        if (feet > 0.3) air++;
      }
      expect(air).toBeGreaterThan(5);

      const b = hit('beanbag');
      const len = (i: number, k: number) =>
        Math.hypot(...[0, 1, 2].map((x) => b.rd.pos[i * 3 + x]! - b.rd.pos[k * 3 + x]!));
      const tall = len(P.head, P.footL);
      let least = tall;
      for (let i = 0; i < 20; i++) {
        step(b.w, emptyInput(b.w));
        least = Math.min(least, len(P.head, P.footL), len(P.head, P.footR));
      }
      expect(least).toBeLessThan(tall * 0.8);
    }
  });

  test('shot while winded: they do not get up, and a round still finds the body', () => {
    const w = bar();
    const c = w.civilians.find((x) => x.state === 'idle')!;
    hitCivilian(w, c.id, 'torso', 0, 'officer', 'beanbag', { part: 1, dir: DIR });
    run(w, 3);
    const o = { x: c.pos.x, y: 3, z: c.pos.z };
    const hit = raycast(w, o, { x: 0, y: -1, z: 0 }, 5);
    expect(hit).toMatchObject({ kind: 'civilian', id: c.id });
    hitCivilian(w, c.id, 'torso', 34, 'officer', 'pistol', { part: 1, dir: DIR });
    run(w, 10);
    expect(c.state).toBe('down');
  });

  test('a passer-by on patrol falls limp, is hittable, and gets up from a beanbag', () => {
    const inc = catalog.incidents.find((i) => i.id === 'drunk-disorderly')!;
    const make = () => {
      const w = createWorld(catalog.levels[inc.level]!, inc, { seed: 3, driverMode: 'comply', patrol: true });
      spawnAmbient(w, 0, 6);
      run(w, 1);
      return w;
    };
    const w = make();
    hitCivilian(w, 'walker:0', 'head', 100, 'officer', 'pistol', { part: 0, dir: DIR });
    run(w, 12);
    expect(w.walkers[0]!.down).toBe(true);
    expect(w.frames.at(-1)!.walkers![0]!.body).toHaveLength(45);
    expect(height(w, 'walker:0', P.head)).toBeLessThan(0.6);
    const v = make();
    hitCivilian(v, 'walker:0', 'torso', 0, 'officer', 'beanbag', { part: 1, dir: DIR });
    run(v, 12);
    expect(v.walkers[0]!.down).toBeFalsy();
  });

  test('thrown (by a car): the body leaves the ground, goes the way it was thrown and gets up when told', () => {
    const w = bar();
    const c = w.civilians.find((x) => x.state === 'idle')!;
    const z = c.pos.z;
    dropPerson(w, c.id, 'fall', { thrown: { vel: { x: 0, y: 3, z: 5 }, at: P.kneeL }, up: 4 });
    c.state = 'down';
    let top = 0;
    for (let i = 0; i < 60; i++) {
      step(w, emptyInput(w));
      top = Math.max(top, height(w, c.id, P.footL));
    }
    expect(top).toBeGreaterThan(0.3);
    expect(c.pos.z - z).toBeGreaterThan(1);
    run(w, 6);
    expect(c.state).not.toBe('down');
  });

  test('a cleared rioter leaves no body behind for the next one in that slot', () => {
    const base = catalog.incidents.find((i) => i.id === 'bar-fight')!;
    const inc = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
    const w = createWorld(catalog.levels[inc.level]!, inc, { seed: 3, driverMode: 'comply', horde: true });
    for (let k = 0; k < 90 * 30; k++) {
      w.officer.hp = 1e9;
      step(w, emptyInput(w));
      if (k % 20 === 0) {
        const c = w.civilians.find((x) => x.fighter && x.state !== 'down' && x.state !== 'gone');
        if (c) damageCivilian(w, c, 'torso', 200, 'officer', 'pistol', { part: 1, dir: DIR });
      }
      for (const id of Object.keys(w.bodies ?? {}))
        expect(w.civilians.find((c) => c.id === id)!.state).toBe('down');
    }
    expect(w.horde!.downed).toBeGreaterThan(20);
  });

  test('a player who joins mid-fall sees the same body land the same way', () => {
    const w = bar();
    addOfficer(w, 'B');
    const c = w.civilians.find((x) => x.state === 'idle')!;
    hitCivilian(w, c.id, 'leg', 30, 'officer', 'pistol', { part: 7, dir: DIR });
    run(w, 0.3);
    const v = restore(w.level, w.incident, JSON.parse(JSON.stringify(snapshot(w))));
    run(w, 3);
    run(v, 3);
    expect(Array.from(v.bodies![c.id]!.rd.pos)).toEqual(Array.from(w.bodies![c.id]!.rd.pos));
  });
});
