import { describe, expect, test } from 'vitest';
import {
  createWorld,
  emptyInput,
  restore,
  snapshot,
  stateHash,
  step,
  type PlayerInput,
  type World,
} from '../src/index';
import { aimAtDriver, incident, level } from './helpers';

/** A busy scripted call: walk up, give orders, raise the weapon and fire a few times. */
function scriptedInput(w: World, i: number): PlayerInput {
  const base = emptyInput(w);
  if (i < 90) return { ...base, move: { x: 0, z: -1 } };
  if (i === 100) return { ...base, command: 'out' };
  if (i === 160) return { ...base, command: 'hands' };
  if (i === 220) return { ...base, command: 'calm' };
  if (i > 300 && i < 330) return { ...base, ...aimAtDriver(w), aim: true, fire: i % 10 === 0 };
  if (i > 400 && i < 430) return { ...base, ...aimAtDriver(w), aim: true, fire: i % 7 === 0 };
  return base;
}

const opts = { seed: 99, driverMode: 'fight' as const, twists: 'random' as const };
/** The driver gets out early so the script reaches the physical part of the call. */
const make = () => {
  const w = createWorld(level, incident, opts);
  w.driver.exitAt = 3;
  return w;
};
const eventsJson = (w: World) => JSON.stringify(w.events);

describe('co-op ready: inputs', () => {
  test('a JSON input log replayed into a fresh world gives the identical call', () => {
    const a = make();
    const log: string[] = [];
    for (let i = 0; i < 600; i++) {
      const input = scriptedInput(a, i);
      log.push(JSON.stringify(input));
      step(a, input);
    }
    const b = make();
    for (const line of log) step(b, JSON.parse(line) as PlayerInput);
    expect(stateHash(b)).toBe(stateHash(a));
    expect(eventsJson(b)).toBe(eventsJson(a));
    expect(JSON.stringify(b.frames)).toBe(JSON.stringify(a.frames));
  });
});

describe('co-op ready: snapshots', () => {
  for (const at of [50, 250, 320, 450]) {
    test(`a snapshot at tick ${at} resumes exactly`, () => {
      const a = make();
      for (let i = 0; i < at; i++) step(a, scriptedInput(a, i));
      const snap = JSON.parse(JSON.stringify(snapshot(a))) as ReturnType<typeof snapshot>;
      const b = restore(level, incident, snap);
      expect(snapshot(b)).toEqual(snap);
      const before = a.events.length;
      for (let i = at; i < 700; i++) {
        step(a, scriptedInput(a, i));
        step(b, scriptedInput(b, i));
      }
      expect(stateHash(b)).toBe(stateHash(a));
      expect(JSON.stringify(b.events)).toBe(JSON.stringify(a.events));
      expect(a.events.length).toBeGreaterThan(before);
    });
  }

  test('the scripted call gets physical, so snapshots cover ragdolls too', () => {
    const w = make();
    let ragdolled = false;
    for (let i = 0; i < 700; i++) {
      step(w, scriptedInput(w, i));
      ragdolled ||= !!w.driver.ragdoll;
    }
    expect(w.events.some((e) => e.type === 'shot')).toBe(true);
    expect(ragdolled).toBe(true);
  });

  test('snapshots stay small without the recording, and refuse the wrong content', () => {
    const w = make();
    for (let i = 0; i < 300; i++) step(w, scriptedInput(w, i));
    expect(snapshot(w).state.length).toBeLessThan(20_000);
    expect(JSON.stringify(snapshot(w, { frames: true })).length).toBeGreaterThan(100_000);
    expect(() => restore({ ...level, id: 'other' }, incident, snapshot(w))).toThrow(/route9/);
  });
});
