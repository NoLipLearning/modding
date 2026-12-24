import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  backOnDuty,
  computeReview,
  DOWN_S,
  downInfo,
  emptyInput,
  restore,
  setOfficerAway,
  REVIVE_HP,
  REVIVE_S,
  reviveHint,
  snapshot,
  stateHash,
  step,
  stepAll,
  toRecording,
  type PlayerInput,
  type World,
} from '../src/index';
import { officerHit } from '../src/combat';
import { officerFalls } from '../src/officerDown';
import { P } from '../src/ragdoll/body';
import { incident, level, makeWorld, run, runUntil } from './helpers';

/** Puts officer `oi` on the ground the way a bullet would. */
function drop(w: World, oi = 0): void {
  const was = w.officer;
  w.officer = w.officers[oi]!;
  w.officer.hp = 1;
  officerHit(w);
  w.officer = was;
}
const has = (w: World, type: string) => w.events.some((e) => e.type === type);
const both = (w: World, a: Partial<PlayerInput>, b: Partial<PlayerInput> = {}) =>
  stepAll(w, [
    { ...emptyInput(w, 0), ...a },
    { ...emptyInput(w, 1), ...b },
  ]);
/** A two-officer call with officer 1 down and officer 0 beside them. */
function pair(): World {
  const w = makeWorld({ seed: 4 });
  addOfficer(w, 'P2');
  run(w, 1);
  drop(w, 1);
  const [a, b] = w.officers as [World['officers'][0], World['officers'][0]];
  a.pos = { x: b.pos.x + 1.2, y: 0, z: b.pos.z };
  return w;
}

describe('officer down, revive and drag (O3)', () => {
  test('an officer whose health runs out is down, not dead, and the call goes on', () => {
    const w = pair();
    const b = w.officers[1]!;
    expect(b.alive).toBe(false);
    expect(b.down).toBeDefined();
    expect(has(w, 'officerFell')).toBe(true);
    expect(has(w, 'officerDown')).toBe(false);
    expect(w.mission.ended).toBe(false);
    expect(downInfo(w, 1)!.left).toBeCloseTo(DOWN_S, 0);
    expect(reviveHint(w)).toMatch(/Hold F to get P2 up/);
  });

  test('a partner holding use for four seconds gets them up, wounded; letting go starts over', () => {
    const w = pair();
    const b = w.officers[1]!;
    for (let i = 0; i < 30 * (REVIVE_S - 1); i++) both(w, { interact: true });
    expect(b.down!.prog).toBeGreaterThan(0.6);
    both(w, {});
    expect(b.down!.prog).toBe(0);
    for (let i = 0; i < 30 * REVIVE_S + 2 && !b.alive; i++) both(w, { interact: true });
    expect(b.alive).toBe(true);
    expect(b.down).toBeUndefined();
    expect(b.hp).toBe(REVIVE_HP);
    const up = w.events.find((e) => e.type === 'officerUp')!;
    expect(up).toMatchObject({ by: 0, oi: 1 });
    expect(w.mission.ended).toBe(false);
    // And they can act again.
    const x = b.pos.x;
    for (let i = 0; i < 30; i++) both(w, {}, { move: { x: 0, z: 1 } });
    expect(Math.hypot(b.pos.x - x, 0) + Math.abs(b.vel.z)).toBeGreaterThan(0);
  });

  test('holding use while walking drags them along instead', () => {
    const w = pair();
    const [a, b] = w.officers as [World['officers'][0], World['officers'][0]];
    const from = { ...b.pos };
    for (let i = 0; i < 90; i++) both(w, { interact: true, move: { x: 0, z: 1 }, yaw: 0 });
    expect(Math.hypot(b.pos.x - from.x, b.pos.z - from.z)).toBeGreaterThan(1.5);
    expect(Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z)).toBeLessThan(1.3);
    expect(b.down!.prog).toBe(0);
    expect(b.alive).toBe(false);
  });

  test('two copies of the game agree through a fall and a revive', () => {
    const w = pair();
    const copy = restore(level, incident, snapshot(w));
    for (const x of [w, copy]) {
      for (let i = 0; i < 30 * REVIVE_S + 5; i++) both(x, { interact: true });
      for (let i = 0; i < 60; i++) both(x, {});
    }
    expect(copy.officers[1]!.alive).toBe(true);
    expect(stateHash(copy)).toBe(stateHash(w));
  });

  test('alone, the clock runs out: out for the call, which ends as officer down', () => {
    const w = makeWorld({ seed: 2 });
    run(w, 1);
    drop(w);
    run(w, DOWN_S - 2);
    expect(w.mission.ended).toBe(false);
    expect(has(w, 'officerDown')).toBe(false);
    run(w, 3);
    expect(has(w, 'officerDown')).toBe(true);
    expect(w.officer.down).toBeUndefined();
    expect(runUntil(w, (x) => x.mission.ended, 8)).toBe(true);
    expect(w.mission.endReason).toBe('officerDown');
    const r = computeReview(toRecording(w));
    expect(r.officerDown).toBe(true);
    expect(r.items.some(([t]) => /medical leave, fully paid/.test(t))).toBe(true);
  });

  test('on the ground, the Code 4 key gives up at once', () => {
    const w = makeWorld({ seed: 2 });
    run(w, 1);
    drop(w);
    run(w, 2);
    step(w, { ...emptyInput(w), clear: true });
    expect(has(w, 'officerDown')).toBe(true);
    expect(runUntil(w, (x) => x.mission.ended, 8)).toBe(true);
  });

  test('alone with backup called from the ground, Unit 14 gets you up once and only once', () => {
    const w = makeWorld({ seed: 3 });
    run(w, 1);
    drop(w);
    run(w, 1);
    step(w, { ...emptyInput(w), command: 'backup' });
    expect(w.events.some((e) => e.type === 'cmd' && e.id === 'backup')).toBe(true);
    expect(runUntil(w, (x) => x.officer.alive, DOWN_S - 5)).toBe(true);
    const up = w.events.find((e) => e.type === 'officerUp')!;
    expect(up).toMatchObject({ backup: true });
    expect(w.officer.hp).toBe(REVIVE_HP);
    expect(w.mission.ended).toBe(false);
    const r = computeReview(toRecording(w));
    expect(r.officerDown).toBe(false);
    expect(r.items.some(([t]) => /Unit 14 got them up/.test(t))).toBe(true);
    // A second time he leaves you there.
    drop(w);
    run(w, DOWN_S + 1);
    expect(w.officer.alive).toBe(false);
    expect(has(w, 'officerDown')).toBe(true);
  });

  test('everyone down in co-op: the call waits for the clocks, then ends', () => {
    const w = makeWorld({ seed: 5 });
    addOfficer(w, 'P2');
    run(w, 1);
    drop(w, 0);
    drop(w, 1);
    expect(w.mission.ended).toBe(false);
    for (let i = 0; i < 30 * (DOWN_S + 8) && !w.mission.ended; i++) both(w, {});
    expect(w.mission.ended).toBe(true);
    expect(w.mission.endReason).toBe('officerDown');
  });

  test('back on duty for the next call', () => {
    const w = makeWorld({ seed: 2 });
    run(w, 1);
    drop(w);
    backOnDuty(w.officer, 100);
    expect(w.officer).toMatchObject({ alive: true, hp: 100 });
    expect(w.officer.down).toBeUndefined();
  });

  test('an officer whose player dropped out cannot be hurt, and does not keep the call going', () => {
    const w = makeWorld({ seed: 4 });
    addOfficer(w, 'Partner');
    setOfficerAway(w, 1, true);
    const hash = stateHash(w);
    const hp = w.officers[1]!.hp;
    drop(w, 1);
    expect(w.officers[1]!.hp).toBe(1);
    expect(w.officers[1]!.down).toBeUndefined();
    w.officers[1]!.hp = hp;
    expect(stateHash(w)).toBe(hash);
    // A copy of the world keeps the flag, and coming back clears it.
    expect(restore(level, incident, snapshot(w)).officers[1]!.away).toBe(true);
    // The one player still here goes down and gives up: nobody is left, so the call ends.
    drop(w, 0);
    runUntil(
      w,
      () => w.mission.ended,
      20,
      () => ({ clear: true }),
    );
    expect(w.mission.ended).toBe(true);
    setOfficerAway(w, 1, false);
    expect(w.officers[1]!.away).toBeUndefined();
  });
});

test('a shot officer goes limp and ends up flat on the ground, legs and all', () => {
  for (const oi of [0, 1]) {
    const w = pair();
    delete w.officers[1]!.down;
    w.officers[1]!.alive = true;
    delete w.bodies;
    drop(w, oi);
    run(w, 4);
    const body = toRecording(w).frames.at(-1)!;
    const o = oi ? body.others![0]! : body.officer;
    expect(o.body, `officer ${oi}`).toBeDefined();
    const heights = o.body!.filter((_, k) => k % 3 === 1);
    expect(Math.max(...heights), `officer ${oi}`).toBeLessThan(0.6);
  }
});

test('nobody hops into the air as they go limp: the feet stay on the road', () => {
  const w = makeWorld({ seed: 4 });
  addOfficer(w, 'P2');
  run(w, 1);
  const feet = () => [P.footL, P.footR].map((k) => w.bodies!['officer:1']!.rd.pos[k * 3 + 1]!);
  officerFalls(w, w.officers[1]!);
  let most = 0;
  for (let i = 0; i < 15; i++) {
    step(w, emptyInput(w));
    most = Math.max(most, ...feet());
  }
  expect(most).toBeLessThan(0.12);
  run(w, 4);
  const heights = w.bodies!['officer:1']!.rd.pos.filter((_, k) => k % 3 === 1);
  expect(Math.max(...heights)).toBeLessThan(0.6);
});
