import { describe, expect, test } from 'vitest';
import {
  chaosBot,
  createWorld,
  damageDriver,
  emptyInput,
  isFinished,
  snapshot,
  step,
  type DriverState,
  type PlayerInput,
  type World,
} from '../src/index';
import { stageOf } from '../src/driver/fight';
import { CATALOG } from '../test/content';
import { aimAtDriver, makeWorld, runUntil } from '../test/helpers';

/**
 * Dec 19 (Eric): suspects should not always break into a full sprint at the officer when they get
 * angry, and should struggle against force instead of just giving up. These play it through the real
 * paths (a real shot, a real burst of spray, a real taser) across many seeds.
 */

const SEEDS = Array.from({ length: 24 }, (_x, i) => i + 1);
const look = (w: World): PlayerInput => ({ ...emptyInput(w), ...aimAtDriver(w) });
const hooks = (w: World) =>
  w.events.filter((e) => e.type === 'punch' && e.by === 'driver' && e.phase === 'windup').length;

function standingFighter(seed: number, anger: number): World {
  const w = makeWorld({ driverMode: 'fight', seed });
  w.officer.hp = 1e6;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  const o = w.officer;
  w.driver.pos = { x: o.pos.x - Math.sin(o.yaw) * 5, y: 0, z: o.pos.z - Math.cos(o.yaw) * 5 };
  w.driver.beatAt = 1e9;
  w.driver.mood.anger = anger;
  return w;
}

describe('suspect dynamics: approaches vary', () => {
  test('across seeds, angry suspects do not all charge the same way at the same moment', () => {
    const openings = new Set<string>();
    const firstRush: number[] = [];
    const tops: number[] = [];
    let instant = 0;
    for (const seed of SEEDS) {
      const w = standingFighter(seed, 75);
      const t0 = w.t;
      const seq: string[] = [];
      let top = 0;
      let rushAt = -1;
      for (let i = 0; i < 30 * 12; i++) {
        const px = w.driver.pos.x;
        const pz = w.driver.pos.z;
        step(w, look(w));
        top = Math.max(top, Math.hypot(w.driver.pos.x - px, w.driver.pos.z - pz) * 30);
        const s = stageOf(w.driver);
        if (s && seq[seq.length - 1] !== s) seq.push(s);
        if (s === 'rush' && rushAt < 0) rushAt = w.t - t0;
      }
      openings.add(seq.slice(0, 3).join('>'));
      if (rushAt >= 0) firstRush.push(rushAt);
      if (seq[0] === 'rush') instant++;
      tops.push(top);
    }
    // Many different openings, not one script.
    expect(openings.size).toBeGreaterThanOrEqual(8);
    // The charge comes at different moments.
    expect(Math.max(...firstRush) - Math.min(...firstRush)).toBeGreaterThan(2);
    // Hardly anyone opens with the charge, and most never reach a full sprint.
    expect(instant).toBeLessThanOrEqual(2);
    expect(tops.filter((v) => v > 3.8).length).toBeLessThan(SEEDS.length / 2);
  });

  test('all of it comes with tells: every fist that lands was wound up for 0.5 s or more', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const w = standingFighter(seed, 90);
      for (let i = 0; i < 30 * 14; i++) step(w, look(w));
      const ev = w.events.filter((e) => e.type === 'punch' && e.by === 'driver');
      for (let i = 0; i < ev.length; i++) {
        const e = ev[i]!;
        if (e.type !== 'punch' || e.phase !== 'land') continue;
        const wind = ev
          .slice(0, i)
          .reverse()
          .find((x) => x.type === 'punch' && x.phase === 'windup');
        expect(wind).toBeDefined();
        expect(e.t - wind!.t).toBeGreaterThanOrEqual(0.5 - 1e-6);
      }
    }
  });
});

describe('suspect dynamics: struggle under force, then it resolves', () => {
  test('pepper spray: nobody drops in one tick; across seeds some give up, some fight on, all resolve or recover', () => {
    const outcomes = new Set<string>();
    for (const intent of ['comply', 'flee', 'fight'] as const) {
      for (const seed of SEEDS.slice(0, 12)) {
        const w = makeWorld({ driverMode: intent, seed });
        w.officer.hp = 1e6;
        w.driver.exitAt = 0;
        runUntil(w, (x) => x.driver.state === 'standing', 5);
        w.driver.beatAt = 1e9;
        const d = w.driver.pos;
        w.officer.pos = { x: d.x, y: 0, z: d.z - 2 };
        w.officer.weapon = 3;
        const a = aimAtDriver(w);
        w.officer.yaw = a.yaw;
        w.officer.pitch = a.pitch;
        for (let i = 0; i < 15; i++) step(w, { ...emptyInput(w), weapon: 3, fire: i === 0, aim: true, ...a });
        expect(w.driver.state).not.toBe('kneeling');
        const swingsBefore = hooks(w);
        for (let i = 0; i < 30 * 25 && !w.driver.escaped; i++) step(w, { ...look(w), weapon: 0 });
        const s = w.driver.state as DriverState;
        outcomes.add(
          s === 'kneeling' || s === 'prone'
            ? 'quit'
            : hooks(w) > swingsBefore
              ? 'fought'
              : w.driver.escaped
                ? 'ran'
                : s,
        );
        // Whatever he did, the blindness wore off.
        expect(w.driver.fight?.blind?.until ?? 0).toBeLessThan(w.t + 1);
      }
    }
    expect(outcomes.has('quit')).toBe(true);
    expect(outcomes.has('fought')).toBe(true);
  });

  test('taser: a probe sometimes misses, some men tear the wires out, some stay down, all of them end up somewhere', () => {
    let partial = 0;
    let pulled = 0;
    let stayedDown = 0;
    let gotUp = 0;
    for (const seed of SEEDS) {
      for (const intent of ['flee', 'fight'] as const) {
        const w = makeWorld({ driverMode: intent, seed });
        w.officer.hp = 1e6;
        w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
        w.driver.exitAt = 0;
        runUntil(w, (x) => x.driver.state === 'standing', 5);
        w.driver.beatAt = 1e9;
        w.officer.weapon = 2;
        for (let i = 0; i < 18; i++) step(w, { ...look(w), aim: true, weapon: 2 });
        step(w, { ...look(w), aim: true, weapon: 2, fire: true });
        const e = w.events.find((x) => x.type === 'taser');
        if (e?.type === 'taser' && e.partial) {
          partial++;
          continue;
        }
        w.groundGun.visible = false;
        for (let i = 0; i < 30 * 14; i++) step(w, look(w));
        if (w.driver.fight?.probesOut) pulled++;
        if (w.events.some((x) => x.type === 'getUp')) gotUp++;
        else if (w.driver.state === 'prone') stayedDown++;
      }
    }
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(SEEDS.length * 2 * 0.3);
    expect(pulled).toBeGreaterThan(0);
    expect(gotUp).toBeGreaterThan(0);
    expect(stayedDown).toBeGreaterThan(0);
  });

  test('a bullet that does not kill: he staggers (no instant drop), then goes down or gives up; the dead stay silent', () => {
    const dir = { x: 0, y: 0, z: 1 };
    const ends = new Set<string>();
    for (const intent of ['comply', 'flee', 'fight'] as const) {
      for (const seed of SEEDS.slice(0, 10)) {
        const w = makeWorld({ driverMode: intent, seed });
        w.officer.hp = 1e6;
        w.driver.exitAt = 0;
        runUntil(w, (x) => x.driver.state === 'standing', 5);
        w.driver.beatAt = 1e9;
        if (intent === 'fight') w.driver.mood.anger = 80;
        damageDriver(w, 'torso', { part: 1, dir });
        expect(w.driver.state).toBe('standing');
        for (let i = 0; i < 30 * 7; i++) step(w, look(w));
        ends.add(w.driver.state);
        expect(['kneeling', 'prone', 'down']).toContain(w.driver.state);
      }
    }
    expect(ends.has('kneeling')).toBe(true);
    expect(ends.has('prone') || ends.has('down')).toBe(true);
    // A killing shot is still instant and silent afterwards.
    const w = makeWorld({ driverMode: 'fight', seed: 2 });
    w.driver.exitAt = 0;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    damageDriver(w, 'head', { part: 0, dir });
    expect(w.driver.state).toBe('down');
    const n = w.events.filter((e) => e.type === 'speak' && e.who === 'driver').length;
    for (let i = 0; i < 30 * 5; i++) step(w, emptyInput(w));
    expect(w.events.filter((e) => e.type === 'speak' && e.who === 'driver').length).toBe(n);
  });
});

describe('suspect dynamics: determinism', () => {
  /** The same scripted fight (stand off, spray, taser, shot) twice from the same seed. */
  function script(seed: number): string[] {
    const w = makeWorld({ driverMode: 'fight', seed });
    w.officer.hp = 1e6;
    w.driver.exitAt = 0;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    w.driver.mood.anger = 85;
    const states: string[] = [];
    for (let i = 0; i < 30 * 40; i++) {
      const t = i / 30;
      const a = aimAtDriver(w);
      const input: PlayerInput = { ...emptyInput(w), ...a };
      if (t > 6 && t < 6.5) Object.assign(input, { weapon: 3, aim: true, fire: t < 6.1 });
      if (t > 20 && t < 21) Object.assign(input, { weapon: 2, aim: true, fire: t > 20.9 });
      if (t > 30 && t < 31) Object.assign(input, { weapon: 1, aim: true, fire: t > 30.9 });
      step(w, input);
      if (i % 30 === 0) states.push(snapshot(w).state);
    }
    return states;
  }
  test('two worlds on one seed with the same inputs stay identical, second by second', () => {
    for (const seed of [1, 5, 9]) expect(script(seed)).toEqual(script(seed));
  });

  test('whole calls with the chaos bot (spray, taser, shots, fists) end the same way twice', () => {
    for (const inc of CATALOG.incidents.slice(0, 6)) {
      const run = (seed: number) => {
        const w = createWorld(CATALOG.levels[inc.level]!, inc, {
          seed,
          driverMode: 'fight',
          twists: 'random',
        });
        const bot = chaosBot(seed);
        for (let i = 0; i < 30 * 40 && !isFinished(w); i++) step(w, bot(w, 0));
        return snapshot(w).state;
      };
      expect(run(3)).toEqual(run(3));
    }
  }, 120_000);
});
