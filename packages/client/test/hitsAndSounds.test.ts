import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Level } from '@ci/shared';
import { CATALOG } from '../../sim/test/content';
import { carSounds, passingPitch } from '../src/audio/carAudio';
import * as clips from '../src/audio/clips';
import { landedOn } from '../src/audio/fallSurface';
import { fistSound, punchedAt } from '../src/audio/fistSound';
import { nextTake } from '../src/audio/samples';
import { audioLog, sfx } from '../src/audio/sfx';
import { createHitStars } from '../src/render/hitStars';

afterEach(() => vi.restoreAllMocks());

test('no sound is the same recording twice in a row, and every take gets used', () => {
  const n = 3;
  const heard = Array.from({ length: 300 }, () => nextTake('t', n));
  for (let i = 1; i < heard.length; i++) expect(heard[i]).not.toBe(heard[i - 1]);
  expect(new Set(heard).size).toBe(n);
  expect(Array.from({ length: 5 }, () => nextTake('only one', 1))).toEqual([0, 0, 0, 0, 0]);
  // The dice at their very top must not point past the last take.
  for (let i = 0; i < 6; i++) expect(nextTake('top', 2, () => 0.999999)).toBeLessThan(2);
});

describe('what somebody lands on is what is heard', () => {
  const box = (tag: string, x: number, h = 0.5, half = 0.4) => ({
    center: { x, y: h, z: 0 },
    half: { x: half, y: h, z: half },
    tag,
  });
  const level = {
    solids: [],
    props: [],
    colliders: [box('bin', 0), box('fence', 10, 0.6), box('car', 20, 0.7, 1), box('wall', 30, 2)],
    edges: [
      { kind: 'water', area: { minX: 40, maxX: 60, minZ: -5, maxZ: 5 } },
      { kind: 'pier', area: { minX: 40, maxX: 45, minZ: -1, maxZ: 1 } },
    ],
  } as unknown as Level;
  test.each([
    ['against a bin', 0.7, 0.2, 'bin'],
    ['on a fence', 10, 1.2, 'fence'],
    ['on a car', 20, 1.4, 'car'],
    ['on the road beside a car', 21.2, 0.15, 'ground'],
    ['by a wall', 30.6, 0.2, 'ground'],
    ['a step away from the bin', 1.5, 0.2, 'ground'],
    ['in the water', 50, 0, 'water'],
    ['on the pier over it', 43, 0.1, 'ground'],
  ])('%s', (_what, x, y, on) => {
    expect(landedOn(level, { x, y, z: 0 })).toBe(on);
  });
  test('a car being driven counts, whichever way it points', () => {
    const car = { pos: { x: 5, y: 0, z: 0 }, yaw: Math.PI / 2, speed: 0 };
    const cars = [car] as unknown as Parameters<typeof landedOn>[2];
    expect(landedOn(undefined, { x: 6.9, y: 1, z: 0 }, cars)).toBe('car');
    expect(landedOn(undefined, { x: 5, y: 1, z: 1.9 }, cars)).toBe('ground');
  });
  test('the town has all of them', () => {
    const town = CATALOG.levels.neighborhood!;
    const found = new Set<string>();
    for (let x = town.bounds.minX; x < town.bounds.maxX; x += 0.5)
      for (let z = town.bounds.minZ; z < town.bounds.maxZ; z += 0.5)
        for (const y of [0.1, 1.2]) found.add(landedOn(town, { x, y, z }));
    expect([...found].sort()).toEqual(['bin', 'car', 'fence', 'ground', 'water']);
  }, 20_000);
});

test('every new sound has a recording, and more than one of what is heard often', () => {
  const read = (f: string) => readFileSync(new URL(`../public/sfx/${f}`, import.meta.url));
  const { sounds } = JSON.parse(read('index.json').toString()) as { sounds: Record<string, string[]> };
  for (const s of ['punch', 'swing', 'carCrash', 'fallBin', 'fallCar', 'fallFence'])
    expect(sounds[s]?.length, s).toBeGreaterThan(1);
  for (const s of ['fallWater', 'siren']) expect(sounds[s]?.length, s).toBe(1);
  for (const [s, list] of Object.entries(sounds))
    if (/^(fall|punch$|swing|carCrash|siren)/.test(s))
      for (const f of list) expect(read(f).length, f).toBeLessThan(300_000);
});

describe('punches', () => {
  const punch = (p: object) => ({ t: 0, type: 'punch', hand: 'R', hit: false, ...p }) as never;
  const heard = (e: never): string[] => {
    audioLog.length = 0;
    fistSound(e);
    return [...audioLog];
  };
  test('a miss is only air, a hit is heard once, and a fist on an officer goes with their own hit', () => {
    expect(heard(punch({ by: 'officer', phase: 'windup' }))).toEqual(['swing']);
    expect(heard(punch({ by: 'officer', phase: 'land' }))).toEqual([]);
    expect(heard(punch({ by: 'officer', phase: 'land', hit: true, target: 'civ' }))).toEqual(['punch']);
    expect(heard(punch({ by: 'driver', phase: 'windup' }))).toEqual([]);
    expect(heard(punch({ by: 'driver', phase: 'land' }))).toEqual(['swing']);
    expect(heard(punch({ by: 'driver', phase: 'land', hit: true, target: 'officer' }))).toEqual([]);
  });
  test('is heard from whoever took it, every kind of person, not from the suspect', () => {
    const at = (x: number) => ({ pos: { x, y: 0, z: 0 } });
    const w = {
      civilians: [{ id: 'patron', ...at(1) }],
      walkers: [at(2), at(3)],
      ems: { medics: [at(4), at(5)] },
      fireCrew: { men: [at(6)] },
      k9: { dog: at(7), handler: at(8) },
    } as never;
    const x = (target: string) =>
      punchedAt(w, punch({ by: 'officer', phase: 'land', hit: true, target }), { x: 99, y: 0, z: 0 })?.x;
    const ids = ['patron', 'walker:1', 'medic:1', 'fire:0', 'k9', 'k9:handler', 'driver'];
    expect(ids.map(x)).toEqual([1, 3, 5, 6, 7, 8, 99]);
  });
  test('a star shows where it landed for a moment, facing the camera', () => {
    const scene = new THREE.Scene();
    const eye = new THREE.PerspectiveCamera();
    eye.rotation.y = 1;
    const s = createHitStars(scene);
    s.add(5, new THREE.Vector3(1, 1.2, 0));
    const at = (t: number) => (s.update(t, eye), s.up());
    expect([at(4.9), at(5), at(5.1), at(5.2), at(5.05)]).toEqual([0, 1, 1, 0, 1]);
    expect(scene.children.find((c) => c.visible)!.quaternion.angleTo(eye.quaternion)).toBeCloseTo(0);
    for (let i = 0; i < 40; i++) s.add(6 + i, new THREE.Vector3());
    expect(scene.children.length).toBeLessThan(6);
  });
});

describe('the siren', () => {
  const car = (x: number, z: number, more = {}) => ({
    pos: { x, y: 0, z },
    yaw: 0,
    speed: 20,
    siren: true,
    ...more,
  });
  const w = (...cars: object[]) => ({ officer: { pos: { x: 0, z: 0 } }, cars }) as never;

  test('goes by: heard from its car, higher coming and lower going', () => {
    const set = vi.spyOn(sfx, 'setSiren');
    carSounds(w(car(4, -30)));
    const [near, at, rate] = set.mock.lastCall!;
    expect(at).toMatchObject({ x: 4, z: -30 });
    expect(rate!).toBeGreaterThan(1.03);
    carSounds(w(car(4, 30)));
    expect(set.mock.lastCall![2]!).toBeLessThan(0.97);
    expect(set.mock.lastCall![0]).toBeCloseTo(near);
    carSounds(w(car(4, 0)));
    expect(set.mock.lastCall![2]!).toBeCloseTo(1, 1);
    expect(passingPitch(car(0, 0.4), { x: 0, z: 0 })).toBe(1);
  });

  test('is the nearest one that is on, and drops while somebody talks', () => {
    const set = vi.spyOn(sfx, 'setSiren');
    carSounds(w(car(1, 1, { siren: false }), car(0, 50), car(0, 10)));
    expect(set.mock.lastCall![1]).toMatchObject({ z: 10 });
    const loud = set.mock.lastCall![0];
    vi.spyOn(clips, 'clipsPlaying').mockReturnValue(1);
    carSounds(w(car(0, 10)));
    expect(set.mock.lastCall![0]).toBeLessThanOrEqual(loud * 0.55);
  });
});

test('the call and its video use the same sounds for fists, falls and crashes', () => {
  const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  for (const f of ['play.ts', 'video/player.ts'])
    for (const s of ['createBodyFalls(fallSound(', 'fistSound(', 'sfx.carCrash(', 'sfx.punch'])
      expect(src(f).includes(s), `${f}: ${s}`).toBe(true);
});
