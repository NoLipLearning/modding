import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  computeReview,
  emptyInput,
  fromWire,
  stateHash,
  stepAll,
  toRecording,
  toWire,
  WireInputSchema,
  type World,
} from '../src/index';
import { officerHit } from '../src/combat';
import {
  BANDAGE_S,
  BLEED,
  hitZone,
  LIMP,
  SHAKY_AIM,
  shaky,
  woundOfficer,
  woundSpeed,
} from '../src/officerWounds';
import { makeWorld, run } from './helpers';

const hurt = (zone: 'arm' | 'leg' | 'torso') => {
  const w = makeWorld({ seed: 5 });
  w.driver.beatAt = 1e9;
  woundOfficer(w.officer, zone);
  return w;
};
/** Walks forward for a second (sprint held) and says how far the officer got. */
const walked = (w: World, sprint = true) => {
  const z0 = w.officer.pos.z;
  w.officer.yaw = 0;
  run(w, 1, { move: { x: 0, z: 1 }, sprint, yaw: 0 });
  return Math.abs(w.officer.pos.z - z0);
};

describe('the wounded officer (plan O2)', () => {
  test('a hit lands in an arm, a leg or the body, without touching the dice', () => {
    const w = makeWorld({ seed: 2 });
    const seen = new Set<string>();
    for (let t = 0; t < 60; t++) {
      w.tick = t;
      seen.add(hitZone(w, 0, 'gun'));
    }
    expect(seen).toEqual(new Set(['arm', 'leg', 'torso']));
    // Same seed, one with a hit zone worked out: the next roll is the same.
    const a = makeWorld({ seed: 3 });
    const b = makeWorld({ seed: 3 });
    hitZone(a, 0, 'knife');
    expect(a.rng.next()).toBe(b.rng.next());
  });

  test('a leg hit is a limp: slower, and no sprinting', () => {
    const fine = walked(hurt('arm'));
    const limp = walked(hurt('leg'));
    expect(limp).toBeLessThan(fine * 0.5);
    expect(woundSpeed(hurt('leg').officer)).toBe(LIMP);
  });

  test('an arm hit is a shaky aim', () => {
    expect(shaky(hurt('arm').officer)).toBe(true);
    expect(shaky(hurt('leg').officer)).toBe(false);
    expect(SHAKY_AIM).toBeGreaterThan(1.5);
  });

  test('the body bleeds hardest, and the bleed takes you down if nobody stops it', () => {
    expect(BLEED.torso).toBeGreaterThan(BLEED.leg);
    expect(BLEED.leg).toBeGreaterThan(BLEED.arm);
    const w = hurt('torso');
    w.officer.hp = 10;
    run(w, 5);
    expect(w.officer.hp).toBeLessThan(10);
    run(w, 20);
    expect(w.officer.down).toBeDefined();
    expect(w.events.some((e) => e.type === 'officerFell')).toBe(true);
  });

  test('holding the bandage key for five seconds stops the bleed; letting go starts over', () => {
    const w = hurt('leg');
    run(w, BANDAGE_S - 1, { bandage: true });
    run(w, 1 / 30);
    expect(w.officer.wound!.bandage).toBe(0);
    expect(w.officer.wound!.bleed).toBeGreaterThan(0);
    const hp = w.officer.hp;
    run(w, BANDAGE_S + 0.1, { bandage: true });
    expect(w.officer.wound!.bleed).toBe(0);
    expect(w.events.some((e) => e.type === 'bandaged')).toBe(true);
    const after = w.officer.hp;
    run(w, 10);
    expect(w.officer.hp).toBe(after);
    expect(after).toBeLessThan(hp); // it bled while being bandaged; bandaging does not heal
    expect(woundSpeed(w.officer)).toBe(LIMP); // still limping
  });

  test('no shooting with both hands on the bandage', () => {
    const w = hurt('arm');
    w.officer.weapon = 1;
    const shots = () => w.events.filter((e) => e.type === 'shot').length;
    run(w, 1, { bandage: true, fire: true, aim: true });
    expect(shots()).toBe(0);
  });

  test('a real hit wounds, and the review still says "Officer wounded"', () => {
    const w = makeWorld({ seed: 9 });
    w.driver.beatAt = 1e9;
    officerHit(w);
    expect(w.officer.wound).toBeDefined();
    const hit = w.events.find((e) => e.type === 'officerHit');
    expect(hit && 'zone' in hit && hit.zone).toBeTruthy();
    const r = computeReview(toRecording(w));
    expect(r.items.some(([t]) => t.startsWith('Officer wounded'))).toBe(true);
  });

  test('solo and co-op agree: the bandage key survives the wire, and two copies stay in step', () => {
    const wire = WireInputSchema.parse(toWire({ ...emptyInput(makeWorld()), bandage: true }));
    expect(fromWire(wire).bandage).toBe(true);
    // Long-gun inputs pass the server's check too (weapon 4, take a gun at the trunk).
    expect(WireInputSchema.safeParse({ y: 0, p: 0, w: 4, tg: 'shotgun' }).success).toBe(true);
    const make = () => {
      const w = makeWorld({ seed: 4 });
      addOfficer(w, 'B');
      w.driver.beatAt = 1e9;
      woundOfficer(w.officers[1]!, 'torso');
      return w;
    };
    const a = make();
    const b = make();
    for (let i = 0; i < 30 * 6; i++) {
      const ins = [emptyInput(a, 0), { ...emptyInput(a, 1), bandage: true }];
      stepAll(a, ins);
      stepAll(
        b,
        ins.map((x) => fromWire(WireInputSchema.parse(toWire(x)))),
      );
    }
    expect(a.officers[1]!.wound!.bleed).toBe(0);
    expect(stateHash(a)).toBe(stateHash(b));
  });
});
