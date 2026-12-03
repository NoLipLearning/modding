import { describe, expect, test } from 'vitest';
import { emptyInput, step, toRecording, type World } from '@ci/sim';
import { aimAtDriver, makeWorld, run, runUntil } from '../../sim/test/helpers';
import { CLIP_MAX_S, CLIP_MIN_S, pickBestMoment } from '../src/index';

function scripted(shoot: boolean): World {
  const w = makeWorld({ driverMode: shoot ? 'fight' : 'comply', seed: 3 });
  w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
  w.officer.hp = 10_000;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  step(w, { ...emptyInput(w), command: 'hands' });
  w.driver.beatAt = w.t;
  runUntil(w, (x) => x.driver.state === 'armed' || x.driver.state === 'holding', 4);
  if (shoot) {
    for (let i = 0; i < 8 && w.driver.state !== 'down'; i++) {
      run(w, 0.6, { ...aimAtDriver(w), aim: true });
      step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, fire: true });
    }
  }
  run(w, 12);
  return w;
}
const inRange = (m: { start: number; end: number }, dur: number) => {
  expect(m.start).toBeGreaterThanOrEqual(0);
  expect(m.end).toBeLessThanOrEqual(dur + 1e-9);
  expect(m.end - m.start).toBeGreaterThanOrEqual(CLIP_MIN_S - 1e-9);
  expect(m.end - m.start).toBeLessThanOrEqual(CLIP_MAX_S + 1e-9);
};

describe('pickBestMoment', () => {
  test('is deterministic and 10-30 s inside the call', () => {
    const rec = toRecording(scripted(true));
    const a = pickBestMoment(rec);
    const b = pickBestMoment(structuredClone(rec));
    expect(a).toEqual(b);
    inRange(a, rec.duration);
  });

  test('a shooting is centred on the gunfire and includes the aftermath', () => {
    const rec = toRecording(scripted(true));
    const m = pickBestMoment(rec);
    const shots = rec.events.filter((e) => e.type === 'shot').map((e) => e.t);
    expect(shots.length).toBeGreaterThan(0);
    expect(shots.some((t) => t >= m.start && t <= m.end)).toBe(true);
    expect(m.end).toBeGreaterThan(m.peak);
    expect(m.peak - m.start).toBeGreaterThan(1);
  });

  test('a quiet call still gets a valid clip', () => {
    const rec = toRecording(scripted(false));
    inRange(pickBestMoment(rec), rec.duration);
  });

  test('picks the busier of two bursts, and prefers action to talk', () => {
    const base = { duration: 60 };
    const ev = [
      { t: 5, type: 'speak', who: 'driver', text: 'hi' },
      { t: 10, type: 'reach' },
      { t: 40, type: 'reveal', item: 'gun' },
      { t: 41, type: 'shot', by: 'officer', hit: { kind: 'driver' } },
      { t: 42, type: 'down', dead: true },
      { t: 44, type: 'speak', who: 'officer', text: 'x' },
    ] as never;
    const m = pickBestMoment({ ...base, events: ev });
    expect(m.peak).toBeGreaterThan(38);
    expect(m.peak).toBeLessThan(46);
    inRange(m, 60);
  });

  test('short and empty recordings never produce a window outside the call', () => {
    const empty = pickBestMoment({ duration: 5, events: [] });
    expect(empty.start).toBe(0);
    expect(empty.end).toBeLessThanOrEqual(5);
    const m = pickBestMoment({ duration: 12, events: [{ t: 11.5, type: 'cuffed' }] as never });
    inRange(m, 12);
  });
});
