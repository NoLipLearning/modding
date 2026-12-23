import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCatalog, dist2d, type Vec3 } from '@ci/shared';
import {
  callEnding,
  computeReview,
  createWorld,
  emptyInput,
  pointAt,
  sceneChoices,
  sceneUse,
  stateHash,
  step,
  stopCar,
  toRecording,
  type PlayerInput,
  type World,
} from '../src/index';
import { contentFolder } from './content';

/** "Ten Dollars of Regular", played with nothing but a player's keys. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-ten-dollars-of-regular')!;
const make = (seed = 1): World =>
  createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
const flag = (w: World, f: string) => w.mission.flags.includes(f);
const face = (w: World, at: Vec3, y = 1): Partial<PlayerInput> => {
  const o = w.officer.pos;
  const d = Math.max(0.3, Math.hypot(at.x - o.x, at.z - o.z));
  return { yaw: Math.atan2(-(at.x - o.x), -(at.z - o.z)), pitch: Math.atan2(at.y + y - 1.6, d) };
};
const go = (w: World, extra: Partial<PlayerInput> = {}) => step(w, { ...emptyInput(w), ...extra });
const until = (
  w: World,
  seconds: number,
  done: () => boolean,
  extra: () => Partial<PlayerInput> = () => ({}),
) => {
  for (let i = 0; i < seconds * 30 && !done(); i++) go(w, extra());
  return done();
};
const walkTo = (w: World, name: string, near = 0.6, seconds = 20) =>
  until(
    w,
    seconds,
    () => dist2d(w.officer.pos, pointAt(w, name)!) < near,
    () => ({ ...face(w, pointAt(w, name)!), move: { x: 0, z: 1 } }),
  );
const texts = (w: World) =>
  w.events.flatMap((e) => (e.type === 'speak' || e.type === 'radio' ? [e.text] : []));
const endedAs = (w: World) => callEnding(CALL, computeReview(toRecording(w)))?.id;
const wears = (w: World) => w.driver.stage?.wear ?? [];

/** Stands behind the truck, near the pump, making the named choices as they come up. */
function atPump(w: World, picks: string[], seconds: number, done: () => boolean): boolean {
  if (!flag(w, 'close')) walkTo(w, 'talkSpot', 0.5);
  return until(w, seconds, done, () => {
    const c = sceneChoices(w).find((x) => picks.includes(x.choice.label));
    return { ...face(w, w.driver.pos), ...(c ? { ask: c.id } : {}) };
  });
}
function tase(w: World): void {
  go(w, { ...face(w, w.driver.pos, 0.9), weapon: 2 });
  for (let i = 0; i < 40; i++) go(w, { ...face(w, w.driver.pos, 0.9), aim: true });
  go(w, { ...face(w, w.driver.pos, 0.9), aim: true, fire: true });
  until(w, 1, () => w.driver.tasedCount > 0);
}
/** The use key, once, when the choice it makes is in reach. */
const use = (w: World, seconds = 20) => {
  expect(
    until(
      w,
      seconds,
      () => !!sceneUse(w),
      () => face(w, w.driver.pos),
    ),
  ).toBe(true);
  go(w, { interact: true });
  go(w);
};
const finish = (w: World, seconds = 120) =>
  until(
    w,
    seconds,
    () => w.mission.ended,
    () => face(w, w.driver.pos),
  );
/** Round the back of him to the driver's door. */
function toTheDoor(w: World): void {
  walkTo(w, 'talkSpot', 0.5);
  walkTo(w, 'driverDoor', 0.7);
}

describe('ten dollars of regular', { timeout: 90_000 }, () => {
  it('goes the way it went: the taser, the fire, the truck, the tailgate', () => {
    const w = make();
    expect(atPump(w, [], 200, () => flag(w, 'standoff'))).toBe(true);
    expect(flag(w, 'onFire')).toBe(false);
    tase(w);
    go(w);
    expect(flag(w, 'onFire')).toBe(true);
    expect(wears(w)).toContain('flames');
    go(w, { weapon: 0 });
    expect(until(w, 60, () => flag(w, 'manOut'))).toBe(true);
    // Lying on the ground, clear of the pump, and not burning any more.
    expect(dist2d(w.driver.pos, pointAt(w, 'clear')!)).toBeLessThan(1.6);
    expect(wears(w).some((x) => x.startsWith('flames'))).toBe(false);
    toTheDoor(w);
    use(w);
    expect(w.officer.seated).toBe(true);
    expect(until(w, 12, () => flag(w, 'arrived:clear'))).toBe(true);
    expect(stopCar(w)!.pos.z).toBeGreaterThan(9);
    go(w);
    expect(w.officer.seated).toBeFalsy();
    walkTo(w, 'clear', 1.5, 30);
    expect(until(w, 160, () => flag(w, 'helpComing'))).toBe(true);
    walkTo(w, 'truckSide', 0.6, 30);
    expect(finish(w)).toBe(true);
    if (process.env.REAL_CALL_LOG)
      writeFileSync(
        process.env.REAL_CALL_LOG,
        JSON.stringify(w.events.filter((e) => e.type === 'speak' || e.type === 'radio')),
      );
    expect(flag(w, 'seated')).toBe(true);
    expect(dist2d(w.driver.pos, pointAt(w, 'gateFront')!)).toBeLessThan(0.8);
    expect(endedAs(w)).toBe('fire');
  });

  it('finishes by itself when the player only stands there after the fire', () => {
    const w = make(2);
    atPump(w, [], 200, () => flag(w, 'standoff'));
    tase(w);
    expect(finish(w, 240)).toBe(true);
    expect(flag(w, 'buddyDrove')).toBe(true);
    expect(stopCar(w)!.pos.z).toBeGreaterThan(9);
    expect(endedAs(w)).toBe('fire');
  });

  it.each([1, 3, 8, 25, 60, 90, 120])('a taser %i seconds in sets him alight and still ends', (at) => {
    const w = make(at);
    atPump(w, [], at, () => false);
    tase(w);
    expect(flag(w, 'onFire')).toBe(true);
    expect(finish(w, 260)).toBe(true);
    expect(endedAs(w)).toBe('fire');
  });

  it.each([
    [["Pump your gas, then we'll talk", 'Never mind'], 'forgot'],
    [['Tell him what the ticket is for', 'Write it'], 'explained'],
    [['Read him the ticket', 'Let it go'], 'warned'],
    [['Away from the gas first', "Tell him what it's for", 'Write it'], 'explained'],
  ])('can be talked through: %s', (picks, ending) => {
    const w = make();
    expect(atPump(w, picks, 330, () => w.mission.ended)).toBe(true);
    expect(flag(w, 'onFire')).toBe(false);
    expect(endedAs(w)).toBe(ending);
  });

  it('does not burn away from the pump, and he can be cuffed there', () => {
    const w = make();
    expect(atPump(w, ['Away from the gas first', 'Cuff him'], 260, () => w.driver.state === 'kneeling')).toBe(
      true,
    );
    until(
      w,
      30,
      () => w.driver.state === 'cuffed',
      () => {
        const far = dist2d(w.officer.pos, w.driver.pos) > 1.1;
        return { ...face(w, w.driver.pos, 0), move: { x: 0, z: far ? 1 : 0 }, interact: !far };
      },
    );
    expect(w.driver.state).toBe('cuffed');
    expect(flag(w, 'onFire')).toBe(false);

    const v = make();
    atPump(v, ['Away from the gas first'], 260, () => flag(v, 'awayPump'));
    until(v, 6, () => false);
    tase(v);
    expect(v.driver.tasedCount).toBe(1);
    expect(flag(v, 'onFire')).toBe(false);
  });

  /** Walks up and shoves him once. */
  const shove = (w: World) => {
    until(
      w,
      6,
      () => dist2d(w.officer.pos, w.driver.pos) < 1.1,
      () => ({ ...face(w, w.driver.pos), move: { x: 0, z: 1 } }),
    );
    const n = w.events.length;
    go(w, face(w, w.driver.pos));
    go(w, { ...face(w, w.driver.pos), shove: true });
    until(w, 1, () => false);
    expect(w.events.slice(n).some((e) => e.type === 'shove' && e.hit > 0)).toBe(true);
  };

  it('burns wherever the gas is, not by what was said', () => {
    // He has agreed to move away but is still beside the pump.
    const w = make();
    atPump(w, ['Away from the gas first'], 260, () => texts(w).includes('Huh.'));
    tase(w);
    expect(flag(w, 'onFire')).toBe(true);
    expect(finish(w, 260)).toBe(true);
    // He gave up and knelt well clear of it: nothing to light.
    const v = make();
    atPump(v, [], 60, () => false);
    shove(v);
    expect(until(v, 60, () => flag(v, 'awayPump'))).toBe(true);
    tase(v);
    expect(flag(v, 'onFire')).toBe(false);
    expect(finish(v, 260)).toBe(true);
  });

  it('ends by itself when he gives up and nobody cuffs him', () => {
    const w = make();
    atPump(w, ['Away from the gas first', 'Cuff him'], 260, () => w.driver.state === 'kneeling');
    expect(finish(w, 200)).toBe(true);
    expect(endedAs(w)).toBe('warned');
    // Hit twice, a few seconds apart, then left alone.
    const v = make();
    atPump(v, [], 200, () => flag(v, 'standoff'));
    shove(v);
    until(v, 4, () => false);
    shove(v);
    expect(finish(v, 260)).toBe(true);
  });

  it('a second press of the key does not get the officer out in the fire', () => {
    const w = make();
    atPump(w, [], 200, () => flag(w, 'standoff'));
    tase(w);
    go(w, { weapon: 0 });
    until(w, 60, () => flag(w, 'manOut'));
    toTheDoor(w);
    use(w);
    for (let i = 0; i < 12; i++) go(w, { interact: i % 3 === 0 });
    expect(w.officer.seated).toBe(true);
    expect(until(w, 12, () => flag(w, 'arrived:clear'))).toBe(true);
    expect(stopCar(w)!.pos.z).toBeGreaterThan(9);
    go(w);
    expect(w.officer.seated).toBeFalsy();
  });

  it('he does nothing he is told at the pump, and says so', () => {
    const w = make();
    atPump(w, [], 30, () => false);
    const before = w.scene?.on;
    go(w, { ...face(w, w.driver.pos), command: 'ground' });
    until(w, 5, () => false);
    expect(w.scene?.on).toBe(before);
    expect(w.driver.state).toBe('standing');
    expect(texts(w).some((t) => CALL.lines!.refuse!.includes(t))).toBe(true);
  });

  it('plays the same for both players', () => {
    const run = () => {
      const w = make(5);
      atPump(w, [], 200, () => flag(w, 'standoff'));
      tase(w);
      finish(w, 240);
      return stateHash(w);
    };
    expect(run()).toBe(run());
  });
});
