import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, rookieBot, stateHash, step, useHint, type World } from '../src';
import { dropTrack, HIDE_S, isHiding, OFFER_LINE } from '../src/k9Track';
import { canClear } from '../src/interactions';
import { findPath, walkable } from '../src/nav';
import { lineOfSight } from '../src/raycast';
import { targetSuspect } from '../src/suspects';
import { CATALOG } from '../test/content';
import { callOf } from './talkAt';

/** Runners who hide, and Sergeant Biscuit nosing them out (Eric's K9 plan). */
const did = (w: World, r: string) => w.events.filter((e) => e.type === 'k9' && e.result === r).length;
const run = (w: World, s: number, until: () => boolean = () => false) => {
  for (let i = 0; i < s * 30 && !until(); i++) step(w, emptyInput(w));
  return until();
};
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const CALLS = ['shoplifter', 'case-karaoke-night', 'alley-prowler', 'case-mailbox-bandit', 'case-pump-three'];

/** Suspect `si` has just run off, with the officer a few steps behind and not following. */
function fled(id: string, seed: number, si = 0): World {
  const inc = callOf(id);
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'flee', twists: 'none' });
  run(w, 2);
  w.scene = undefined as never;
  const start = { ...w.driver.pos };
  const all = [w.driver, ...w.extras];
  all.forEach((x, i) => {
    if (i !== si) Object.assign(x, { state: 'cuffed', t: 0, waistGun: false });
  });
  const d = all[si]!;
  Object.assign(d, { pos: start, state: 'flee', fledOnce: true, t: 0, waistGun: false });
  delete d.stage;
  // A few steps off, on the same side of any fence.
  const near = [2.5, -2.5].flatMap((x) => [-2, 2].map((z) => ({ x: start.x + x, y: 0, z: start.z + z })));
  w.officer.pos = near.find((p) => walkable(w.level, start, p)) ?? { ...start };
  return w;
}
/** The first seed on which they hide, already down behind something. */
function hidden(id: string, si = 0): World {
  for (let seed = 1; seed <= 25; seed++) {
    const w = fled(id, seed, si);
    const d = [w.driver, ...w.extras][si]!;
    if (run(w, 25, () => isHiding(d) || d.escaped) && isHiding(d)) return w;
  }
  throw new Error(`nobody hides on ${id}`);
}
/** Puts the dog beside the officer, done with whatever he was doing. */
function withDog(w: World): World {
  const at = { x: w.officer.pos.x + 1, y: 0, z: w.officer.pos.z };
  w.k9 = {
    phase: 'result',
    at: 0,
    since: w.t,
    dog: { pos: { ...at }, yaw: 0, mode: 'sit' },
    handler: { pos: { ...at }, yaw: 0 },
    path: [],
    home: { ...at },
    hit: false,
  };
  return w;
}
/** The officer jogs after the dog at 3.4 m/s and stops `near` short of him. */
function follow(w: World, near = 5): void {
  const o = w.officer.pos;
  const dog = w.k9!.dog.pos;
  if (gap(o, dog) <= near) return;
  const p = findPath(w.level, o, dog)?.[0];
  if (!p) return;
  const m = gap(p, o) || 1;
  const s = Math.min(1, 3.4 / 30 / m);
  o.x += (p.x - o.x) * s;
  o.z += (p.z - o.z) * s;
}

describe('runners who hide, and the K9 who finds them', () => {
  test('the dog follows where they ran, sits and barks there, and the officer cuffs them', () => {
    for (const id of CALLS) {
      const w = withDog(hidden(id));
      const d = w.driver;
      const trail = d.trail!.map((p) => ({ ...p }));
      let far = 0;
      let fast = 0;
      let off = 0;
      for (let i = 0; i < 30 * 120 && !did(w, 'found') && isHiding(d); i++) {
        const was = { ...w.k9!.dog.pos };
        follow(w, 9);
        step(w, emptyInput(w));
        const dog = w.k9!.dog.pos;
        far = Math.max(far, gap(dog, was));
        if (w.k9!.track) fast = Math.max(fast, gap(dog, was) * 30);
        if (w.k9!.track && w.k9!.dog.mode === 'sniff') {
          off = Math.max(off, Math.min(...trail.map((p) => gap(p, dog))));
        }
      }
      expect(did(w, 'track'), id).toBe(1);
      // The officer keeps behind the dog; on some calls they see the man before the dog has sat down.
      if (isHiding(d)) {
        expect(did(w, 'found'), id).toBe(1);
        expect(gap(w.k9!.dog.pos, d.pos), id).toBeLessThan(2.9);
      }
      expect(far, id).toBeLessThan(0.4);
      expect(fast, id).toBeLessThan(3.3);
      expect(off, id).toBeLessThan(2.6);
      w.officer.pos = { x: d.pos.x + 1, y: 0, z: d.pos.z };
      step(w, emptyInput(w));
      expect(isHiding(d), id).toBe(false);
      for (let i = 0; i < 30 * 4 && (d.state as string) !== 'cuffed'; i++)
        step(w, { ...emptyInput(w), interact: true });
      expect(d.state, id).toBe('cuffed');
      run(w, 1);
      expect(w.k9!.track, id).toBeUndefined();
    }
  });

  test('left alone, he waits there with the dog and barks until somebody comes', () => {
    const w = withDog(hidden('case-karaoke-night'));
    // The officer stays put: the dog looks round for them a while, then goes on without them.
    expect(run(w, 130, () => did(w, 'found') === 1)).toBe(true);
    const at = { ...w.k9!.dog.pos };
    const modes = new Set<string>();
    for (let i = 0; i < 30 * 100; i++) {
      step(w, emptyInput(w));
      modes.add(w.k9!.dog.mode);
    }
    expect([...modes].sort()).toEqual(['bark', 'sit']);
    expect(did(w, 'bark')).toBeGreaterThan(8);
    expect(w.k9!.dog.pos).toEqual(at);
    expect(isHiding(w.driver)).toBe(true);
  });

  test('no dog, or nobody comes: they run for it again and the call ends', () => {
    for (const id of CALLS) {
      const w = hidden(id);
      expect(
        w.events.some((e) => e.type === 'escaped'),
        id,
      ).toBe(false);
      expect(
        run(w, HIDE_S + 60, () => w.mission.ended),
        id,
      ).toBe(true);
      expect(w.mission.endReason, id).toBe('escaped');
    }
  });

  test('the new-player bot finishes a call where somebody hides', () => {
    for (const id of CALLS) {
      const w = hidden(id);
      const bot = rookieBot(3);
      for (let i = 0; i < 30 * 200 && !w.mission.ended; i++) step(w, bot.input(null, w));
      expect(w.mission.ended, id).toBe(true);
    }
  });

  test('dispatch offers the dog, and radioed for, he comes and finds them', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const w = fled('case-karaoke-night', seed);
      if (!run(w, 25, () => isHiding(w.driver) || w.driver.escaped) || !isHiding(w.driver)) continue;
      run(w, 12);
      expect(w.events.some((e) => e.type === 'radio' && e.text === OFFER_LINE)).toBe(true);
      step(w, { ...emptyInput(w), command: 'k9' });
      if (w.k9Asked !== 'coming') continue;
      expect(run(w, 180, () => did(w, 'found') === 1)).toBe(true);
      return;
    }
    throw new Error('he never came');
  });

  test('he stops dead for a gun, and a hider who pulls one is not tracked', () => {
    const w = withDog(hidden('shoplifter'));
    expect(run(w, 10, () => !!w.k9!.track)).toBe(true);
    const x = w.extras[0]!;
    Object.assign(x, { state: 'armed', gunOut: true, t: 0, fireCd: 999 });
    step(w, emptyInput(w));
    const at = { ...w.k9!.dog.pos };
    for (let i = 0; i < 60; i++) {
      x.fireCd = 999;
      step(w, emptyInput(w));
    }
    expect(w.k9!.dog.pos).toEqual(at);
    Object.assign(x, { state: 'cuffed', gunOut: false });
    w.driver.gunOut = true;
    run(w, 0.2);
    expect(w.k9!.track).toBeUndefined();
  });

  test('called off after a runner or by gunfire, he picks the trail up again', () => {
    const w = withDog(hidden('shoplifter'));
    expect(run(w, 10, () => !!w.k9!.track)).toBe(true);
    const x = w.extras[0]!;
    Object.assign(x, { state: 'flee', t: 0, hp: 100, ragdoll: null, fledOnce: true });
    x.pos = { x: w.k9!.dog.pos.x + 2, y: 0, z: w.k9!.dog.pos.z };
    w.k9!.chase = { who: 1, at: w.t, pathAt: 0, caught: -1 };
    step(w, emptyInput(w));
    expect(w.k9!.track).toBeUndefined();
    Object.assign(x, { state: 'cuffed', ragdoll: null });
    delete w.k9!.chase;
    expect(run(w, 5, () => !!w.k9!.track)).toBe(true);
    expect(w.k9!.track!.who).toBe(0);
    dropTrack(w);
    expect(w.k9!.track).toBeUndefined();
    expect(run(w, 5, () => !!w.k9!.track)).toBe(true);
    expect(run(w, 120, () => did(w, 'found') === 1)).toBe(true);
    dropTrack(w);
    expect(w.driver.hide!.held).toBeUndefined();
  });

  test('a second suspect who hides is the one he finds', () => {
    const w = withDog(hidden('shoplifter', 1));
    expect(run(w, 130, () => did(w, 'found') === 1)).toBe(true);
    expect(w.events.find((e) => e.type === 'k9' && e.result === 'found')!.si).toBe(1);
    const x = w.extras[0]!;
    expect(gap(w.k9!.dog.pos, x.pos)).toBeLessThan(2.9);
    w.officer.pos = { x: x.pos.x + 1, y: 0, z: x.pos.z };
    step(w, emptyInput(w));
    expect(useHint(w)).toBe('Hold F to handcuff');
  });

  test('the call ending stops it, and nobody pets him while he works', () => {
    const w = withDog(hidden('case-karaoke-night'));
    expect(run(w, 10, () => !!w.k9!.track)).toBe(true);
    expect(useHint(w) ?? '').not.toContain('Pet');
    w.mission.ended = true;
    w.mission.endAt = w.t + 9;
    run(w, 1);
    expect(w.k9!.track).toBeUndefined();
  });

  test('nobody hides on the calls the dog keeps out of, or with no dog to ask for', () => {
    for (const how of ['real', 'noDog'] as const)
      for (let seed = 1; seed <= 6; seed++) {
        const w = fled('case-karaoke-night', seed);
        if (how === 'real') w.incident = { ...w.incident, real: {} as never };
        else w.k9Asked = 'asleep';
        run(w, 20, () => w.driver.escaped);
        expect(w.driver.hide).toBeUndefined();
      }
  });

  test('a door he cannot get through: he gives up once, and the call still ends', () => {
    const w = withDog(hidden('case-karaoke-night'));
    expect(run(w, 10, () => !!w.k9!.track)).toBe(true);
    w.k9!.track!.stuck = 3;
    expect(run(w, HIDE_S + 60, () => w.mission.ended)).toBe(true);
    expect(did(w, 'track')).toBe(1);
  });

  test('the same seed plays the same twice', () => {
    const play = () => {
      const w = withDog(hidden('alley-prowler'));
      const out: string[] = [];
      for (let i = 0; i < 30 * 60; i++) {
        step(w, emptyInput(w));
        if (i % 30 === 0) out.push(`${stateHash(w)} ${JSON.stringify([w.k9!.dog, w.k9!.track])}`);
      }
      return out;
    };
    expect(play()).toEqual(play());
  });

  /* Seven faults a second reader found (Dec 23): hiding looked like giving up to the rest of the game. */
  test('somebody with a surprise gun does not hide, so nobody shoots from a hiding place', () => {
    for (const id of ['fakeQuit', 'secondGun'] as const)
      for (const call of CALLS)
        for (let seed = 1; seed <= 6; seed++) {
          const w = fled(call, seed);
          w.wildcard = { id, tellAt: -1, firedAt: -1, away: 0 };
          run(w, 20, () => w.driver.escaped);
          expect(w.driver.hide, `${call} ${seed}`).toBeUndefined();
        }
  });

  /** A place `m` from the hider with a clear view of him, looking straight at him. */
  const inView = (w: World, m: number): boolean => {
    const d = w.driver;
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      const p = { x: d.pos.x + Math.sin(a) * m, y: 0, z: d.pos.z + Math.cos(a) * m };
      const eye = { ...p, y: 1.4 };
      if (![0.3, 0.6, 0.9].every((y) => lineOfSight(w, eye, { ...d.pos, y }))) continue;
      w.officer.pos = p;
      w.officer.yaw = Math.atan2(-(d.pos.x - p.x), -(d.pos.z - p.z));
      return true;
    }
    return false;
  };
  test('looking right at him from 12 m finds him; with your back to him it does not', () => {
    let tried = 0;
    for (const id of CALLS) {
      const w = hidden(id);
      if (!inView(w, 12)) continue;
      tried++;
      const yaw = w.officer.yaw;
      step(w, { ...emptyInput(w), yaw: yaw + Math.PI });
      expect(isHiding(w.driver), id).toBe(true);
      run(w, 0.2);
      w.officer.yaw = yaw;
      for (let i = 0; i < 10; i++) step(w, { ...emptyInput(w), yaw });
      expect(isHiding(w.driver), id).toBe(false);
    }
    expect(tried).toBeGreaterThan(1);
  });

  test('a gun pointed at a wall he is behind is not held against you', () => {
    for (const id of CALLS) {
      const w = hidden(id);
      const [o, d] = [w.officer, w.driver];
      o.weapon = 1;
      const yaw = Math.atan2(-(d.pos.x - o.pos.x), -(d.pos.z - o.pos.z));
      for (let i = 0; i < 30 * 15 && isHiding(d); i++) {
        if (gap(o.pos, d.pos) > 20) {
          o.pos.x = d.pos.x + Math.sin(yaw) * 18;
          o.pos.z = d.pos.z + Math.cos(yaw) * 18;
        }
        step(w, { ...emptyInput(w), yaw, aim: true });
      }
      expect(
        w.events.some((e) => e.type === 'aggression'),
        id,
      ).toBe(false);
    }
  });

  test('no Code 4, and no orders sent his way, while a second suspect is hiding', () => {
    const w = hidden('shoplifter', 1);
    const x = w.extras[0]!;
    expect(canClear(w)).toBe(false);
    Object.assign(w.driver, { state: 'standing', pos: { x: x.pos.x + 12, y: 0, z: x.pos.z } });
    w.officer.pos = { x: x.pos.x + 14, y: 0, z: x.pos.z + 3 };
    w.officer.yaw = Math.atan2(-(x.pos.x - w.officer.pos.x), -(x.pos.z - w.officer.pos.z));
    expect(targetSuspect(w)).toBe(0);
  });

  test('the dog called off him by a shot: he does not vanish that second', () => {
    const w = withDog(hidden('case-karaoke-night'));
    expect(run(w, 130, () => did(w, 'found') === 1)).toBe(true);
    run(w, 70);
    dropTrack(w);
    w.k9!.tracked = [0];
    run(w, 15);
    expect(isHiding(w.driver)).toBe(true);
    expect(run(w, 40, () => !isHiding(w.driver))).toBe(true);
  });

  test('going into hiding is noted, so the video does not play the whole wait', () => {
    const w = hidden('case-karaoke-night');
    expect(w.events.filter((e) => e.type === 'hide')).toHaveLength(1);
  });
});
