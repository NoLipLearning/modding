import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
import type { SimEvent, Vec3 } from '@ci/shared';
import { createWorld, emptyInput, step, type Frame, type World } from '@ci/sim';
import { CATALOG } from '../../sim/test/content';
import { hitCivilian } from '../../sim/src/combat';
import { limpBodies } from '@ci/director';
import { createBodyFalls } from '../src/audio/bodyFalls';
import { crashFelt, smallSound } from '../src/audio/smallSounds';
import { carSounds } from '../src/audio/carAudio';
import { audioLog, sfx } from '../src/audio/sfx';

const heard = (make: () => void): string[] => {
  audioLog.length = 0;
  make();
  return [...audioLog];
};

describe('nothing seen to happen is silent (Dec 24)', () => {
  test.each([
    [{ type: 'coneHit', pos: { x: 0, y: 0, z: 0 } }, 'clatter'],
    [{ type: 'drop', pos: { x: 0, y: 0, z: 0 }, ry: 0 }, 'clatter'],
    [{ type: 'stripTaken', from: 'car' }, 'clatter'],
    [{ type: 'stripStowed' }, 'clatter'],
    [{ type: 'trunkOpened' }, 'door:open'],
    [{ type: 'longGun', gun: 'shotgun', how: 'taken' }, 'door:open'],
    [{ type: 'longGun', gun: 'shotgun', how: 'returned' }, 'door:close'],
    [{ type: 'hordeProp', id: 'b', kind: 'bottle', phase: 'break' }, 'glass'],
    [{ type: 'hordeProp', id: 'c', kind: 'chair', phase: 'break' }, 'door:kick'],
    [{ type: 'land', hard: true }, 'thud'],
    [{ type: 'emsShock', at: { x: 0, y: 0, z: 0 }, got: [] }, 'taser'],
    [{ type: 'carSkid', id: 'traffic1', at: { x: 0, y: 0, z: 0 } }, 'skid'],
  ])('%o', (e, sound) => {
    expect(heard(() => smallSound({ t: 0, ...e } as SimEvent))).toEqual([sound]);
  });
});

test('a car crash shakes the one in the car, a little whoever stands by, and nobody down the street', () => {
  const ear = { x: 0, y: 0, z: 0 };
  expect(crashFelt({ x: 80, y: 0, z: 0 }, ear, true)).toBe(1);
  expect(crashFelt({ x: 3, y: 0, z: 0 }, ear, false)).toBeGreaterThan(0.2);
  expect(crashFelt({ x: 40, y: 0, z: 0 }, ear, false)).toBe(0);
});

describe('a body is heard meeting the ground', () => {
  const bar = (): World => {
    const inc = { ...CATALOG.incidents.find((i) => i.id === 'bar-fight')!, scenes: undefined };
    const w = createWorld(CATALOG.levels[inc.level]!, inc, {
      seed: 3,
      driverMode: 'comply',
      twists: 'none',
    } as never);
    for (let n = 0; n < 30; n++) step(w, emptyInput(w));
    return w;
  };
  const run = (w: World, seconds: number) => {
    const at: { t: number; at: Vec3 }[] = [];
    const falls = createBodyFalls((p) => at.push({ t: w.t, at: p }));
    falls.update(w.frames.at(-1)!);
    return {
      at,
      go: () => {
        for (let n = 0; n < seconds * 30; n++) {
          step(w, emptyInput(w));
          falls.update(w.frames.at(-1)!);
        }
      },
    };
  };

  test('a bystander shot dead lands once, where they lie, within a second and a half', () => {
    const w = bar();
    const c = w.civilians.find((x) => x.state === 'idle')!;
    const r = run(w, 5);
    const t0 = w.t;
    hitCivilian(w, c.id, 'torso', 200, 'officer', 'pistol');
    r.go();
    const mine = r.at.filter((x) => Math.hypot(x.at.x - c.pos.x, x.at.z - c.pos.z) < 1.5);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.length).toBeLessThan(3);
    expect(mine[0]!.t - t0).toBeGreaterThan(0.15);
    expect(mine[0]!.t - t0).toBeLessThan(1.5);
    expect(mine[0]!.at.y - c.pos.y).toBeLessThan(0.6);
  });

  test('nobody falling: nothing heard; a body already lying there when you look: nothing either', () => {
    const w = bar();
    const c = w.civilians.find((x) => x.state === 'idle')!;
    hitCivilian(w, c.id, 'torso', 200, 'officer', 'pistol');
    for (let n = 0; n < 150; n++) step(w, emptyInput(w));
    const late = run(w, 2);
    late.go();
    expect(late.at).toEqual([]);
  });

  test('every kind of person is watched', () => {
    const body = Array.from({ length: 45 }, () => 0);
    const f = {
      officer: { body },
      others: [{ body }],
      driver: { ragdoll: body },
      extras: [{ ragdoll: body }],
      civilians: [{ body }],
      walkers: [{ body }],
      ems: { medics: [{ body }] },
      k9: { handler: { body } },
      fireCrew: { men: [{ i: 4, body }] },
    } as unknown as Frame;
    expect([...limpBodies(f)].map(([id]) => id)).toEqual([
      'officer:0',
      'officer:1',
      'suspect:0',
      'suspect:1',
      'civ:0',
      'walker:0',
      'medic:0',
      'handler:0',
      'fire:4',
    ]);
  });
});

test("a partner's beanbag round is theirs: every event with a case for a teammate gets there", () => {
  // It played as your own shot, lit your muzzle and kicked your camera (Dec 24).
  const play = readFileSync(new URL('../src/play.ts', import.meta.url), 'utf8');
  const body = play.slice(play.indexOf('function onMateEvent'), play.indexOf('const OWN = new Set(['));
  const cases = [...body.matchAll(/^ {6}case '(\w+)':/gm)].map((m) => m[1]);
  const set = play.slice(play.indexOf('const OWN = new Set(['));
  const own = [...set.slice(0, set.indexOf(']')).matchAll(/'(\w+)'/g)].map((m) => m[1]);
  expect(cases.length).toBeGreaterThan(8);
  expect(own.slice().sort()).toEqual(cases.slice().sort());
});

test('a paused game holds the siren and the engine', () => {
  const siren = vi.spyOn(sfx, 'setSiren');
  const engine = vi.spyOn(sfx, 'setEngine');
  const car = { pos: { x: 2, y: 0, z: 0 }, speed: 10, siren: true };
  const w = { officer: { pos: { x: 0, y: 0, z: 0 } }, cars: [car] } as unknown as World;
  carSounds(w);
  expect(siren.mock.lastCall![0]).toBeGreaterThan(0.5);
  carSounds(w, true);
  expect(siren.mock.lastCall![0]).toBe(0);
  expect(engine.mock.lastCall![0]).toBe(0);
});
