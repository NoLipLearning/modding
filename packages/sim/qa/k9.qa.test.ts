import { readFileSync } from 'node:fs';
import { IncidentSchema, LevelSchema } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import {
  createShift,
  createWorld,
  emptyInput,
  endMission,
  pendingCall,
  shiftWorld,
  step,
  stepShift,
  useHint,
  type Shift,
  type World,
} from '../src';

/** Sergeant Biscuit (Eric's K9 plan, Dec 23): one name, can be petted, and is not on every call. */
const json = (dir: string, id: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../content/${dir}/${id}.json`, import.meta.url), 'utf8'));
const level = LevelSchema.parse(json('levels', 'route9'));
const incident = IncidentSchema.parse(json('incidents', 'traffic-stop'));
const stop = (seed: number, k9?: boolean) =>
  createWorld(level, incident, {
    seed,
    driverMode: 'comply',
    twists: 'none',
    ...(k9 === undefined ? {} : { k9 }),
  });
const until = (w: World, ok: () => boolean, s = 60) => {
  for (let i = 0; i < s * 30 && !ok(); i++) step(w, emptyInput(w));
  return ok();
};
const beside = (w: World) => {
  const d = w.k9!.dog.pos;
  w.officer.pos.x = d.x + 1.2;
  w.officer.pos.z = d.z;
  w.officer.yaw = Math.PI / 2;
};

describe('Sergeant Biscuit', () => {
  test('he can be petted once his sniff is done, never while he works', () => {
    for (const seed of [1, 2, 3, 4]) {
      const w = stop(seed, true);
      expect(until(w, () => w.k9?.phase === 'sniff')).toBe(true);
      beside(w);
      expect(useHint(w)).not.toBe('F  Pet Sergeant Biscuit');
      expect(until(w, () => w.k9?.phase === 'result')).toBe(true);
      beside(w);
      expect(useHint(w)).toBe('F  Pet Sergeant Biscuit');
      step(w, { ...emptyInput(w), interact: true });
      expect(w.k9!.dog.mode).toBe('pet');
      expect(w.events.filter((e) => e.type === 'k9' && e.result === 'pet')).toHaveLength(1);
      expect(useHint(w)).not.toBe('F  Pet Sergeant Biscuit');
      expect(until(w, () => w.k9!.dog.mode === 'play', 5)).toBe(true);
      // And he still goes home.
      expect(until(w, () => w.k9!.phase === 'gone', 60)).toBe(true);
    }
  });

  test('thirty pets in a row never trap him or the player', () => {
    const w = stop(2, true);
    until(w, () => w.k9?.phase === 'result');
    for (let i = 0; i < 30 && w.k9!.phase !== 'gone'; i++) {
      beside(w);
      step(w, { ...emptyInput(w), interact: true });
      until(w, () => w.k9!.dog.mode !== 'pet', 5);
      for (let k = 0; k < 65; k++) step(w, emptyInput(w));
    }
    expect(w.k9!.pets).toBeGreaterThan(3);
    expect(until(w, () => w.k9!.phase === 'gone', 90)).toBe(true);
  });

  test('he moves on his own feet: never a jump from one spot to another', () => {
    const w = stop(3, true);
    until(w, () => w.k9?.phase === 'approach');
    let far = 0;
    for (let i = 0; i < 60 * 30 && w.k9!.phase !== 'gone'; i++) {
      const was = { ...w.k9!.dog.pos };
      step(w, emptyInput(w));
      far = Math.max(far, Math.hypot(w.k9!.dog.pos.x - was.x, w.k9!.dog.pos.z - was.z));
    }
    expect(far).toBeLessThan(0.12);
  });

  test('he comes to some stops, not all, and to none when told to stay away', () => {
    let came = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const w = stop(seed * 7919);
      step(w, emptyInput(w));
      if (w.k9) came++;
      const no = stop(seed * 7919, false);
      step(no, emptyInput(no));
      expect(no.k9).toBeNull();
    }
    expect(came).toBeGreaterThan(40);
    expect(came).toBeLessThan(100);
  });

  test('a shift that has had him gets no more of him, and a first shift gets none', () => {
    const hood = LevelSchema.parse(json('levels', 'neighborhood'));
    const make = (firstShift: boolean) =>
      createShift(hood, {
        seed: 9,
        incidents: [incident],
        length: 900,
        time: 'night',
        ...(firstShift ? { firstShift } : {}),
      });
    const idle = (s: Shift) => shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i));
    /** Answers the next call and stands at it. */
    const nextCall = (s: Shift) => {
      for (let i = 0; i < 30 * 200 && pendingCall(s)?.state !== 'offered'; i++) stepShift(s, idle(s));
      const c = pendingCall(s)!;
      stepShift(
        s,
        idle(s).map((x) => ({ ...x, answer: true })),
      );
      s.patrol.officers[0]!.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
      for (let i = 0; i < 30 && !s.call; i++) stepShift(s, idle(s));
      return s.call!;
    };
    expect(nextCall(make(true)).opts.k9).toBe(false);

    const s = make(false);
    const w = nextCall(s);
    expect(w.opts.k9).toBeUndefined();
    w.opts.k9 = true;
    delete w.k9;
    for (let i = 0; i < 90; i++) stepShift(s, idle(s));
    expect(shiftWorld(s).k9?.phase).toBe('approach');
    endMission(w, 0.1, 'cleared');
    for (let i = 0; i < 30 * 20 && s.call; i++) stepShift(s, idle(s));
    expect(s.calls[0]!.k9).toBe(true);
    expect(nextCall(s).opts.k9).toBe(false);
  });
});
