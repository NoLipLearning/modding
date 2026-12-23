import { describe, expect, it } from 'vitest';
import { heightAt, loadLevel, type Level } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { contentFolder } from './content';
import { buildCatalog } from '@ci/shared';

/** Ground that slopes: people stand on it, fall on it and are shot on it. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-raccoon-flood')!;
const FLAT = REAL.levels[CALL.level]!;
/** Up 2 m over the 8 m from z = 12 back to z = 4, and level on top. */
const rows = Array.from({ length: 41 }, (_, j) => {
  const z = -30 + j * 2;
  return Array(41).fill(Math.max(0, Math.min(2, (12 - z) / 4))) as number[];
});
const HILL: Level = loadLevel({ ...FLAT, terrain: { at: { x: -40, z: -30 }, cell: 2, heights: rows } });
const make = (level: Level): World => createWorld(level, CALL, { seed: 3, driverMode: 'asHappened' });

describe('sloping ground', () => {
  it('is flat everywhere without terrain, and smooth between the points with it', () => {
    expect(heightAt(FLAT, 1, 5)).toBe(0);
    expect(heightAt(HILL, 0, 12)).toBeCloseTo(0);
    expect(heightAt(HILL, 0.7, 8)).toBeCloseTo(1);
    expect(heightAt(HILL, 0, 9)).toBeCloseTo(0.75);
    expect(heightAt(HILL, 200, 0)).toBe(0);
  });

  it('carries the officer up and down without leaving the ground', () => {
    const w = make(HILL);
    let top = 0;
    for (let i = 0; i < 420; i++) {
      step(w, { ...emptyInput(w), yaw: i < 210 ? 0 : Math.PI, move: { x: 0, z: 1 } });
      const o = w.officer;
      expect(Math.abs(o.pos.y - heightAt(HILL, o.pos.x, o.pos.z))).toBeLessThan(0.05);
      top = Math.max(top, o.pos.y);
    }
    expect(top).toBeGreaterThan(0.8);
  });

  it('stands everyone else on it, and a body comes to rest on it', () => {
    const w = make(HILL);
    step(w, emptyInput(w));
    const d = w.driver;
    expect(d.pos.y).toBeCloseTo(heightAt(HILL, d.pos.x, d.pos.z), 3);
    const o = w.officer;
    let shot = false;
    for (let i = 0; i < 300; i++) {
      const eye = o.pos.y + 1.35;
      const dx = d.pos.x - o.pos.x;
      const dz = d.pos.z - o.pos.z;
      const dist = Math.hypot(dx, dz);
      step(w, {
        ...emptyInput(w),
        yaw: Math.atan2(-dx, -dz),
        pitch: Math.atan2(d.pos.y + 1 - eye, dist),
        weapon: 1,
        fire: i > 40 && i % 12 < 2 && d.hp > 0,
      });
      shot ||= w.events.some((e) => e.type === 'shot' && e.hit?.kind === 'driver');
    }
    expect(shot).toBe(true);
    expect(d.ragdoll).toBeTruthy();
    const low = Math.min(...[...d.ragdoll!.pos].filter((_, i) => i % 3 === 1));
    expect(low).toBeGreaterThan(heightAt(HILL, d.pos.x, d.pos.z) - 0.35);
  });
});
