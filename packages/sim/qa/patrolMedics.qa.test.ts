import { expect, test } from 'vitest';
import { commandEnabled, shiftWorld, type Shift, type Walker } from '../src/index';
import { dist2d } from '@ci/shared';
import { faceTo, freeWalkers, roam, run, step } from './roam';

/** On the log's list of known problems (Dec 26): with no call open, the medics you radioed for never came. */

/** Shot once from a couple of steps away, and staying down. */
function shot(s: Shift, w: Walker): boolean {
  const o = shiftWorld(s).officers[0]!;
  for (let i = 0; i < 60 && !w.down; i++) {
    faceTo(s, w, 2.4);
    step(s, { weapon: 1, aim: true, yaw: 0, pitch: -0.18, fire: i > 25 && i % 5 === 0 });
  }
  run(s, 2, { weapon: 0 });
  o.pos.x += 2;
  return !!w.down;
}

test('a passer-by shot between calls: the ambulance comes, sees to them, and drives off', () => {
  for (const seed of [1, 2, 3]) {
    const s = roam(seed);
    run(s, 1);
    const w = freeWalkers(s)[0]!;
    expect(shot(s, w), 'they are down').toBe(true);
    const pw = shiftWorld(s);
    expect(commandEnabled(pw, 'ems')).toBe(true);
    step(s, { command: 'ems' });
    const phases: string[] = [];
    let near = Infinity;
    let them: Walker | undefined;
    for (let i = 0; i < 30 * 240 && pw.ems?.phase !== 'gone'; i++) {
      step(s);
      const e = pw.ems;
      if (e && phases.at(-1) !== e.phase) phases.push(e.phase);
      if (e?.phase !== 'treat') continue;
      them = pw.walkers[Number(e.patient?.split(':')[1])];
      if (them) near = Math.min(near, dist2d(e.medics[0]!.pos, them.pos));
    }
    expect(near, `seed ${seed}: metres from the medic to them (${phases.join(' ')})`).toBeLessThan(1.6);
    expect(pw.ems?.phase, phases.join(' ')).toBe('gone');
    expect(
      pw.cars.some((c) => c.ambulance),
      'the ambulance has left',
    ).toBe(false);
    // Whoever they came for (a stray shot can put a nearer one down) left with them.
    expect(them, 'the one they saw to').toBeTruthy();
    expect(them!.ride, 'gone from the street').toBeLessThan(-5);
  }
}, 60_000);

test('called out for nothing they still come to you, and go home', () => {
  const s = roam(4);
  const pw = shiftWorld(s);
  run(s, 1);
  const at = { ...pw.officers[0]!.pos };
  step(s, { command: 'ems' });
  let near = Infinity;
  for (let i = 0; i < 30 * 150 && pw.ems?.phase !== 'gone'; i++) {
    step(s);
    const van = pw.cars.find((c) => c.ambulance);
    if (van) near = Math.min(near, dist2d(van.pos, at));
  }
  expect(near).toBeLessThan(40);
  expect(pw.ems?.phase).toBe('gone');
}, 40_000);

test('a call starting while they work leaves no ambulance and no crew standing in the street', () => {
  const s = roam(1);
  run(s, 1);
  shot(s, freeWalkers(s)[0]!);
  step(s, { command: 'ems' });
  const pw = s.patrol;
  for (let i = 0; i < 30 * 90 && pw.ems?.phase !== 'treat'; i++) step(s);
  expect(pw.ems?.phase).toBe('treat');
  s.nextCallAt = 0;
  for (let i = 0; i < 30 * 60 && !s.call; i++) {
    const c = s.calls.at(-1);
    if (c?.state === 'enRoute') pw.officers[0]!.pos = { ...c.at, y: 0 };
    step(s, c?.state === 'offered' ? { answer: true } : {});
  }
  expect(s.call).toBeTruthy();
  expect(pw.ems).toBeUndefined();
  expect(pw.cars.some((c) => c.ambulance)).toBe(false);
}, 40_000);
