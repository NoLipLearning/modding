import { describe, expect, test } from 'vitest';
import { emptyInput, freshGun, step, suspectSkeleton } from '../src/index';
import { setState } from '../src/driver/actions';
import { officerFalls } from '../src/officerDown';
import { eyeOf } from '../src/player';
import { P } from '../src/ragdoll/body';
import { DOING, HAPPENS, him, pair, run, type Setup } from './pairs';
import { twin } from './twins';

/**
 * One thing happening on top of another (Dec 24). `tools/pairs.ts` tries every pair; the ones that
 * went wrong are kept here so they can't come back.
 */
const at = (s: Setup, k: number) => {
  const r = him(s).ragdoll!.pos;
  return { x: r[k * 3]!, y: r[k * 3 + 1]!, z: r[k * 3 + 2]! };
};

describe('hit in the seat, or halfway out of the car: he falls out of it, limp', () => {
  // Seconds into getting out (0: still behind the wheel, where only a round reaches him).
  test.each([
    [0, 'shot dead', 'down'],
    [0, 'shot in the leg', 'prone'],
    [0.3, 'shot dead', 'down'],
    [1.1, 'shot in the leg', 'prone'],
    [1.1, 'taser', 'tased'],
    [1.5, 'beanbag', 'tased'],
  ])('%s s out, %s', (wait, what, state) => {
    const s = DOING['sitting in his car']!();
    const seat = { ...s.w.driver.pos };
    if (wait) {
      setState(s.w, 'exiting');
      run(s.w, wait);
    }
    HAPPENS[what]!(s);
    expect(him(s).state).toBe(state);
    run(s.w, 3);
    expect(him(s).ragdoll, 'stiff as a board').not.toBeNull();
    // His hips are out beside the car (its side is half a metre from the middle of the seat).
    const hips = at(s, P.pelvis);
    expect(Math.hypot(hips.x - seat.x, hips.z - seat.z)).toBeGreaterThan(0.5);
    expect(hips.y).toBeLessThan(0.6);
  });
});

test('knocked flat while reeling from a shot: he does not drop a second time after getting up', () => {
  const r = pair('reeling from a shot', 'a car');
  expect([...r.bad.keys()]).toEqual([]);
  expect(r.path).not.toMatch(/standing > [\d.]+ down/);
});

test('a beanbag to the head of a badly hurt man kills him: he is not left half dead', () => {
  const s = DOING.standing!();
  const d = him(s);
  d.hp = 20;
  const o = s.w.officer;
  o.longGun = freshGun('beanbag', s.w.equipment);
  Object.assign(o, { weapon: 4, aimBlend: 1, nextShot: 0 });
  for (let n = 0; n < 40 && d.hp > 0; n++) {
    o.pos = { x: d.pos.x, y: d.pos.y, z: d.pos.z + 2 };
    o.nextShot = 0;
    o.longGun.mag = 4;
    d.hp = 20;
    if (d.state !== 'standing') break;
    const pitch = Math.atan2(suspectSkeleton(d).neck.p.y + 0.3 - eyeOf(o).y, 2);
    step(s.w, { ...emptyInput(s.w), yaw: 0, pitch, weapon: 4, aim: true, fire: n % 2 === 1 });
  }
  expect(s.w.events.some((e) => e.type === 'beanbag' && e.zone === 'head')).toBe(true);
  expect(d.hp).toBeLessThanOrEqual(0);
  expect(d.state).toBe('down');
  expect(s.w.events.filter((e) => e.type === 'down')).toMatchObject([{ dead: true }]);
});

test('shot in handcuffs: he goes down with his hands still behind him', () => {
  const s = DOING.cuffed!();
  HAPPENS['shot dead']!(s);
  run(s.w, 4);
  const [l, r] = [at(s, P.handL), at(s, P.handR)];
  expect(Math.hypot(l.x - r.x, l.y - r.y, l.z - r.z)).toBeLessThan(0.3);
  expect(him(s).state).toBe('down');
});

describe('an officer who is only winded', () => {
  const winded = () => {
    const s = DOING.standing!();
    s.w.officer.hp = 100;
    officerFalls(s.w, s.w.officer, undefined, 3);
    run(s.w, 1);
    return s.w;
  };
  test('pressing Code 4 on the ground does not end the call as "officer down"', () => {
    const w = winded();
    step(w, { ...emptyInput(w), clear: true });
    run(w, 4);
    expect(w.officer.alive).toBe(true);
    expect(w.mission.ended).toBe(false);
  });
});

test('a partner who joins in the middle of it sees exactly the same call', () => {
  for (const [x, y] of [
    ['sitting in his car', 'shot dead'],
    ['cuffed', 'taser'],
    ['standing', 'beanbag'],
  ] as const)
    expect(twin(x, y, 9, 5), `${x} + ${y}`).toBeNull();
});
