import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { dist2d, IncidentSchema, loadLevel } from '@ci/shared';
import neighborhoodJson from '../../../content/levels/neighborhood.json';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { run } from './helpers';

/** The bar fight is happening when the officer gets there, and stops when he breaks it up. */
const bar = IncidentSchema.parse(
  JSON.parse(readFileSync(new URL('../../../content/incidents/bar-fight.json', import.meta.url), 'utf8')),
);
const level = loadLevel(neighborhoodJson);
const world = (seed = 3) => createWorld(level, bar, { seed, driverMode: 'fight' });
const hits = (w: World) => w.events.filter((e) => e.type === 'brawlHit').length;
const other = (w: World) => w.civilians.find((c) => c.id === 'otherMan')!;

describe('bar fight in progress', () => {
  test('before the officer is close, he is on the other man, throwing punches', () => {
    const w = world();
    expect(w.driver.brawl).toBe('otherMan');
    run(w, 6);
    expect(hits(w)).toBeGreaterThan(2);
    expect(dist2d(w.driver.pos, other(w).pos)).toBeLessThan(1.3);
    expect(w.driver.brawl).toBe('otherMan');
    // Busy fighting: the reach beat hasn't started counting.
    expect(w.driver.beatAt).toBe(0);
  });

  test('an order breaks it up: he turns to the officer and the punches stop', () => {
    const w = world();
    run(w, 3);
    w.officer.pos = { x: w.driver.pos.x + 4, y: 0, z: w.driver.pos.z };
    w.officer.yaw = Math.atan2(4, 0);
    step(w, { ...emptyInput(w), yaw: w.officer.yaw, command: 'hands' });
    run(w, 0.5);
    expect(w.driver.brawl).toBeNull();
    const n = hits(w);
    run(w, 3);
    expect(hits(w)).toBe(n);
    expect(w.driver.beatAt).toBeGreaterThan(0);
  });

  test('walking up to them pulls them apart', () => {
    const w = world();
    run(w, 3);
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z };
    run(w, 0.2);
    expect(w.driver.brawl).toBeNull();
  });
});

describe('slumped driver', () => {
  const slumped = IncidentSchema.parse(
    JSON.parse(
      readFileSync(new URL('../../../content/incidents/slumped-driver.json', import.meta.url), 'utf8'),
    ),
  );
  const od = () => {
    const lv = loadLevel(
      JSON.parse(
        readFileSync(new URL(`../../../content/levels/${slumped.level}.json`, import.meta.url), 'utf8'),
      ),
    );
    return createWorld(lv, slumped, { seed: 5, driverMode: 'flee' });
  };

  test('an overdose does not answer questions, and his story is the pills', () => {
    const w = od();
    expect(w.driver.slump).toBe('overdose');
    expect(w.driver.story!.facts.find((f) => f.id === 'took')!.truth).toMatch(/pills/);
    w.officer.pos = { x: w.driver.pos.x + 1.2, y: 0, z: w.driver.pos.z };
    step(w, { ...emptyInput(w), ask: 'ok' });
    run(w, 3);
    expect(w.events.some((e) => e.type === 'speak' && e.who === 'driver')).toBe(false);
  });

  test('Narcan brings him round a few seconds after first aid', () => {
    const w = od();
    w.officer.pos = { x: w.driver.pos.x + 1.2, y: 0, z: w.driver.pos.z };
    step(w, { ...emptyInput(w), aid: true });
    expect(w.driver.aided).toBe(true);
    run(w, 8);
    expect(w.events.some((e) => e.type === 'revived')).toBe(true);
    expect(w.driver.slump).toBeNull();
    // Awake: now he answers.
    step(w, { ...emptyInput(w), ask: 'ok' });
    run(w, 2);
    expect(w.events.filter((e) => e.type === 'speak' && e.who === 'driver').length).toBeGreaterThan(1);
  });
});

describe('bystanders', () => {
  test("every civilian has lines of their own (the generic ones don't fit every call)", () => {
    const dir = new URL('../../../content/incidents/', import.meta.url);
    for (const f of readdirSync(dir)) {
      const inc = IncidentSchema.parse(JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
      for (const c of inc.civilians ?? []) expect(c.say?.length, `${inc.id}: ${c.id}`).toBeGreaterThan(0);
    }
  });
});
