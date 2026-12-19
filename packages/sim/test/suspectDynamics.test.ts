import { describe, expect, test } from 'vitest';
import { damageDriver, emptyInput, step, type DriverState, type World } from '../src/index';
import { stageOf } from '../src/driver/fight';
import { aimAndFire, aimAtDriver, driverReady, makeWorld, run, runUntil } from './helpers';

/**
 * Dec 19: suspects build up to a fight instead of sprinting at the officer, and put up a struggle
 * against pepper spray, the taser and a bullet that does not kill them (`driver/fight.ts`).
 */

/** An angry fist-fighter out of the car, `m` metres in front of the officer, who looks at him. */
function angry(seed: number, anger: number, m = 5): World {
  const w = makeWorld({ driverMode: 'fight', seed });
  w.officer.hp = 1e6;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  const o = w.officer;
  w.driver.pos = { x: o.pos.x - Math.sin(o.yaw) * m, y: 0, z: o.pos.z - Math.cos(o.yaw) * m };
  w.driver.beatAt = 1e9;
  w.driver.mood.anger = anger;
  return w;
}
const look = (w: World) => ({ ...emptyInput(w), ...aimAtDriver(w) });

/** Pepper spray at 2 m. */
function sprayed(intent: 'comply' | 'flee' | 'fight', seed: number, anger?: number): World {
  const w = makeWorld({ driverMode: intent, seed });
  w.officer.hp = 1e6;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  w.driver.beatAt = 1e9;
  if (anger !== undefined) w.driver.mood.anger = anger;
  const d = w.driver.pos;
  w.officer.pos = { x: d.x, y: 0, z: d.z - 2 };
  w.officer.weapon = 3;
  const a = aimAtDriver(w);
  w.officer.yaw = a.yaw;
  w.officer.pitch = a.pitch;
  run(w, 0.5, { weapon: 3, fire: true, aim: true, yaw: a.yaw, pitch: a.pitch });
  return w;
}

describe('the build-up to a fist fight', () => {
  test('an angry suspect does not sprint at the officer: he squares up, paces and circles first', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = angry(seed, 70);
      const stages: string[] = [];
      let fastBeforeRush = 0;
      for (let i = 0; i < 30 * 12; i++) {
        const px = w.driver.pos.x;
        const pz = w.driver.pos.z;
        step(w, look(w));
        const s = stageOf(w.driver);
        if (s && stages[stages.length - 1] !== s) stages.push(s);
        if (!stages.includes('rush'))
          fastBeforeRush = Math.max(
            fastBeforeRush,
            Math.hypot(w.driver.pos.x - px, w.driver.pos.z - pz) * 30,
          );
      }
      // Something other than a charge came first, and nothing before the charge was a run.
      expect(stages[0]).not.toBe('rush');
      expect(fastBeforeRush).toBeLessThan(3.5);
    }
  });

  test('the charge builds speed, and only a very angry man reaches a full sprint', () => {
    const topSpeed = (anger: number) => {
      let best = 0;
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const w = angry(seed, anger);
        for (let i = 0; i < 30 * 10; i++) {
          const px = w.driver.pos.x;
          const pz = w.driver.pos.z;
          step(w, look(w));
          best = Math.max(best, Math.hypot(w.driver.pos.x - px, w.driver.pos.z - pz) * 30);
        }
      }
      return best;
    };
    expect(topSpeed(60)).toBeLessThan(3.4);
    expect(topSpeed(98)).toBeGreaterThan(3.6);
  });

  test('a calm talking-to cools him off: no charge while the officer is talking him down', () => {
    let charged = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = angry(seed, 62);
      for (let i = 0; i < 30 * 10; i++) {
        // The officer keeps talking (a conversation holds the floor).
        w.floor.convUntil = w.t + 1;
        step(w, look(w));
      }
      if (w.events.some((e) => e.type === 'punch' && e.by === 'driver' && e.phase === 'windup')) charged++;
    }
    expect(charged).toBe(0);
  });

  test('he still shows the charge before it starts and the hook before it lands', () => {
    const w = angry(5, 95, 3);
    run(w, 10, aimAtDriver(w));
    const tells = w.events.filter((e) => e.type === 'tell' && 'who' in e && e.who === 'driver');
    expect(tells.some((e) => e.type === 'tell' && e.kind === 'charge')).toBe(true);
    expect(tells.some((e) => e.type === 'tell' && e.kind === 'swing')).toBe(true);
  });
});

describe('pepper spray blinds, it does not just settle him', () => {
  test('nobody kneels on the spot: for a moment he stumbles blind', () => {
    for (const intent of ['comply', 'flee', 'fight'] as const) {
      const w = sprayed(intent, 2);
      expect(w.driver.fight?.blind).toBeDefined();
      expect(w.driver.state).not.toBe('kneeling');
    }
  });

  test('some give up and kneel, some fight through, across seeds', () => {
    let knelt = 0;
    let fought = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const w = sprayed('fight', seed, 75);
      const swings0 = w.events.filter(
        (e) => e.type === 'punch' && e.by === 'driver' && e.phase === 'windup',
      ).length;
      run(w, 14, { ...aimAtDriver(w), weapon: 0 });
      const swings = w.events.filter(
        (e) => e.type === 'punch' && e.by === 'driver' && e.phase === 'windup',
      ).length;
      if (w.driver.state === 'kneeling') knelt++;
      if (swings > swings0) fought++;
    }
    expect(knelt).toBeGreaterThan(0);
    expect(fought).toBeGreaterThan(0);
  });

  test('a blind man swings worse than a man who sees', () => {
    let blindHits = 0;
    let blindSwings = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = sprayed('fight', seed, 90);
      w.driver.fight!.blind!.mode = 'fight';
      w.driver.fight!.blind!.endAt = w.t + 6;
      run(w, 6, { ...aimAtDriver(w), weapon: 0 });
      blindSwings += w.events.filter(
        (e) => e.type === 'punch' && e.by === 'driver' && e.phase === 'land',
      ).length;
      blindHits += w.events.filter(
        (e) => e.type === 'punch' && e.by === 'driver' && e.phase === 'land' && e.hit,
      ).length;
    }
    expect(blindSwings).toBeGreaterThan(0);
    expect(blindHits / blindSwings).toBeLessThan(0.6);
  });

  test('a runner who is sprayed is slower and may trip or quit', () => {
    let resolved = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const w = sprayed('flee', seed);
      run(w, 12, { ...aimAtDriver(w), weapon: 0 });
      const s = w.driver.state as DriverState;
      if (s === 'kneeling' || s === 'prone') resolved++;
    }
    expect(resolved).toBeGreaterThan(0);
  });
});

describe('the taser is not a guaranteed off switch', () => {
  test('now and then one probe misses: a jolt and a yelp, but he stays on his feet', () => {
    let partial = 0;
    let shots = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const w = driverReady('flee', 'holding', { seed });
      w.officer.hp = 1e6;
      aimAndFire(w, 2);
      shots++;
      const e = w.events.find((x) => x.type === 'taser');
      if (e && e.type === 'taser' && e.partial) {
        partial++;
        expect(w.driver.state).not.toBe('tased');
        expect(w.officer.taserLink).toBe(-1);
      }
    }
    expect(partial).toBeGreaterThan(0);
    expect(partial / shots).toBeLessThan(0.4);
  });

  test('a man on the ground can tear the wires out, and then the trigger only clicks', () => {
    let pulled = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = driverReady('fight', 'armed', { seed });
      w.officer.hp = 1e6;
      aimAndFire(w, 2);
      if (w.driver.state !== 'tased') continue;
      w.groundGun.visible = false;
      run(w, 9);
      if (!w.driver.fight?.probesOut) continue;
      pulled++;
      // Wires out: pulling the trigger again does nothing (he is no longer linked).
      const before = w.events.filter((e) => e.type === 'dryFire').length;
      w.officer.pos = { x: w.driver.pos.x, y: 0, z: w.driver.pos.z - 2 };
      step(w, { ...look(w), aim: true, weapon: 2, fire: true });
      expect(w.events.filter((e) => e.type === 'dryFire').length).toBe(before + 1);
    }
    expect(pulled).toBeGreaterThan(0);
  });
});

describe('a bullet that does not kill', () => {
  const dir = { x: 0, y: 0, z: 1 };
  function shot(intent: 'comply' | 'flee' | 'fight', zone: 'torso' | 'arm' | 'leg', seed: number): World {
    const w = makeWorld({ driverMode: intent, seed });
    w.officer.hp = 1e6;
    w.driver.exitAt = 0;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    w.driver.beatAt = 1e9;
    if (intent === 'fight') w.driver.mood.anger = 80;
    const o = w.officer;
    w.driver.pos = { x: o.pos.x - Math.sin(o.yaw) * 3, y: 0, z: o.pos.z - Math.cos(o.yaw) * 3 };
    damageDriver(w, zone, { part: zone === 'torso' ? 1 : zone === 'arm' ? 4 : 10, dir });
    return w;
  }

  test('he does not drop on the spot: he staggers, then goes down or gives up', () => {
    let gaveUp = 0;
    let wentDown = 0;
    for (let seed = 1; seed <= 12; seed++) {
      for (const zone of ['torso', 'arm', 'leg'] as const) {
        const w = shot('fight', zone, seed);
        expect(w.driver.state).toBe('standing');
        expect(w.driver.ragdoll).toBeNull();
        run(w, 6, look(w));
        const s = w.driver.state as DriverState;
        expect(['kneeling', 'prone', 'down']).toContain(s);
        if (s === 'kneeling') gaveUp++;
        else wentDown++;
      }
    }
    expect(gaveUp).toBeGreaterThan(0);
    expect(wentDown).toBeGreaterThan(0);
  });

  test('a man who wanted to fight keeps coming for a moment, slowly', () => {
    let closed = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const w = shot('fight', 'torso', seed);
      const from = Math.hypot(w.driver.pos.x - w.officer.pos.x, w.driver.pos.z - w.officer.pos.z);
      run(w, 1.5, look(w));
      const to = Math.hypot(w.driver.pos.x - w.officer.pos.x, w.driver.pos.z - w.officer.pos.z);
      if (to < from - 0.3) closed++;
      // Never at a sprint.
      expect(from - to).toBeLessThan(2.5);
    }
    expect(closed).toBeGreaterThan(0);
  });

  test('a second hit while he reels puts him down at once, and a killing shot is still instant', () => {
    const w = shot('fight', 'torso', 3);
    damageDriver(w, 'torso', { part: 1, dir });
    expect(['down', 'prone']).toContain(w.driver.state);
    const dead = shot('comply', 'torso', 3);
    damageDriver(dead, 'head', { part: 0, dir });
    expect(dead.driver.state).toBe('down');
    const before = dead.events.filter((e) => e.type === 'speak' && e.who === 'driver').length;
    run(dead, 5);
    expect(dead.events.filter((e) => e.type === 'speak' && e.who === 'driver').length).toBe(before);
  });
});

describe('comply, then bolt', () => {
  test('some runners hold their bolt, hands up, until the officer looks away', () => {
    let waited = 0;
    let bolted = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const w = driverReady('flee', 'holding', { seed });
      w.officer.pos = { x: w.driver.pos.x + 0, y: 0, z: w.driver.pos.z - 2.5 };
      const a = aimAtDriver(w);
      // Looking straight at him: a sly one waits.
      for (let i = 0; i < 30 * 2.5; i++) step(w, { ...emptyInput(w), ...a });
      if (w.driver.fight?.sly && w.driver.state !== 'flee') waited++;
      // The officer turns his back.
      for (let i = 0; i < 30 * 4; i++) step(w, { ...emptyInput(w), yaw: a.yaw + Math.PI, pitch: 0 });
      if (w.driver.state === 'flee') bolted++;
    }
    expect(waited).toBeGreaterThan(0);
    expect(bolted).toBeGreaterThan(0);
  });
});
