import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, issueCommand, POSES, step, type World } from '../src/index';
import { onFoot } from '../src/carHit';
import { AWAY, BLAST, blowsUp, BOOM, LEAST } from '../src/emsBoom';
import { radio } from '../src/mission';
import { carPoint, doorsOf, reachableSeat } from '../src/vehicle';
import { CATALOG } from '../test/content';

/**
 * Eric, Dec 26: "add a 5% chance anytime the ambulance drives away with a patient their ambulance just
 * explodes". One in twenty, never one with nobody in the back, and the call still ends properly after it.
 */
const has = (w: World, type: string) => w.events.some((e) => e.type === type);
const van = (w: World) => w.cars.find((c) => c.id === 'ambulance');
const wreck = (w: World) => w.cars.find((c) => c.wreck !== undefined);
const run = (w: World, s: number, until: () => boolean = () => false) => {
  for (let i = 0; i < 30 * s && !until(); i++) step(w, emptyInput(w));
  return until();
};
function hurt(boom: number, seed = 3, id = 'traffic-stop'): World {
  const inc = CATALOG.incidents.find((x) => x.id === id)!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, {
    seed,
    driverMode: 'comply',
    twists: 'none',
    boom,
  });
  run(w, 2);
  w.driver.pos = { ...w.officer.pos, z: w.officer.pos.z + 3 };
  Object.assign(w.driver, { state: 'down', wounded: true, hp: 70, pose: POSES.down.slice() });
  issueCommand(w, 'ems');
  return w;
}

describe('an ambulance that blows up', () => {
  test('one in twenty of them, over a lot of calls', () => {
    let n = 0;
    const of = 40000;
    for (let i = 0; i < of; i++) if (blowsUp(i * 7919, 300 + (i % 977), BOOM)) n++;
    expect(BOOM).toBe(0.05);
    expect(n / of).toBeGreaterThan(0.045);
    expect(n / of).toBeLessThan(0.055);
  });

  test('it drives well off, goes up, throws the crew, and they get up and walk: the call still ends', () => {
    const w = hurt(1);
    expect(run(w, 120, () => has(w, 'emsTransport'))).toBe(true);
    const from = { ...van(w)!.pos };
    expect(run(w, 30, () => has(w, 'emsBoom'))).toBe(true);
    const car = wreck(w)!;
    // Eric: "make sure it explodes a little further down the road".
    expect(AWAY).toBeGreaterThan(25);
    expect(Math.hypot(car.pos.x - from.x, car.pos.z - from.z)).toBeGreaterThan(AWAY - 1);
    expect(
      w.events.filter((e) => e.type === 'carHit' && e.car === 'blast' && e.who.startsWith('medic')).length,
    ).toBe(2);
    expect(w.fires?.some((f) => f.on === car.id)).toBe(true);
    const at = { ...car.pos };
    let far = 0;
    run(w, 3, () => {
      for (const b of ['medic:0', 'medic:1']) {
        const m = w.ems!.medics[Number(b.at(-1))]!;
        far = Math.max(far, Math.hypot(m.pos.x - at.x, m.pos.z - at.z));
        for (const v of [m.pos.x, m.pos.z, ...m.pose]) expect(Number.isFinite(v)).toBe(true);
      }
      return false;
    });
    expect(far).toBeGreaterThan(4);
    // Nobody gets in what is left of it, and it does not move.
    w.officer.pos = carPoint(car, doorsOf(car)[0]!);
    expect(reachableSeat(w)?.car).not.toBe(car);
    expect(run(w, 90, () => has(w, 'emsLeft'))).toBe(true);
    expect(w.ems!.medics.every((m) => m.gone)).toBe(true);
    expect(w.events.filter((e) => e.type === 'emsBoom').length).toBe(1);
    expect(car.pos).toEqual(at);
  });

  test('with an officer in its way it waits, and goes up down the road once they step aside', () => {
    const w = hurt(1);
    run(w, 150, () => !!van(w)?.fuse);
    const from = { ...van(w)!.pos };
    const gone = (p: { x: number; z: number }) => Math.hypot(p.x - from.x, p.z - from.z);
    const spot = carPoint(van(w)!, { x: 0, z: (w.ems!.part ? 1 : -1) * 6 });
    run(w, 18, () => {
      w.officer.pos = { ...spot };
      return has(w, 'emsBoom');
    });
    expect(has(w, 'emsBoom')).toBe(false);
    expect(gone(van(w)!.pos)).toBeLessThan(LEAST);
    w.officer.pos = carPoint(van(w)!, { x: 7, z: 0 });
    expect(run(w, 30, () => has(w, 'emsBoom'))).toBe(true);
    expect(gone(wreck(w)!.pos)).toBeGreaterThan(LEAST);
  });

  test('dispatch breaks off whatever they were saying and has the joke out a beat after the bang', () => {
    const w = hurt(1);
    expect(run(w, 150, () => !!van(w)?.fuse)).toBe(true);
    // A busy radio: something always being said and more waiting behind it.
    const old = 'Unit 12, the Sergeant is watching your feed live. He says make contact with the driver.';
    let next = 0;
    run(w, 40, () => {
      if (w.t > next) {
        radio(w, old);
        next = w.t + 2;
      }
      return has(w, 'emsBoom');
    });
    const bang = w.events.find((e) => e.type === 'emsBoom')!.t;
    run(w, 2);
    const joke = w.events.find((e) => e.type === 'radio' && e.t >= bang && /Medic 7/.test(e.text));
    expect(joke, 'said within two seconds').toBeDefined();
    expect(joke!.t - bang).toBeGreaterThan(0.5);
    expect(joke!.t - bang).toBeLessThan(1.2);
    expect(joke).toMatchObject({ urgent: true });
    expect(w.events.some((e) => e.type === 'cutOff' && e.radio && Math.abs(e.t - joke!.t) < 0.05)).toBe(true);
  });

  test('everybody near it goes over and gets up again; nobody dies of it', () => {
    const w = hurt(1);
    run(w, 150, () => !!van(w)?.fuse);
    const c = w.civilians[0];
    run(w, 30, () => {
      const v = van(w);
      if (!v) return true;
      w.officer.pos = carPoint(v, { x: 5, z: 0 });
      if (c) c.pos = carPoint(v, { x: -5, z: 1 });
      return false;
    });
    expect(has(w, 'emsBoom')).toBe(true);
    expect(w.events.some((e) => e.type === 'carHit' && e.car === 'blast' && e.who === 'officer:0')).toBe(
      true,
    );
    if (c) expect(c.hp).toBeGreaterThan(0);
    run(w, 6);
    expect(w.officer.alive).toBe(true);
    expect(onFoot(w).some((p) => p.id === 'officer:0')).toBe(true);
    expect(BLAST).toBeGreaterThan(5);
  });

  test('an officer who drives it off comes out of it alive', () => {
    const w = hurt(1);
    run(w, 120, () => has(w, 'emsTransport'));
    w.officer.pos = carPoint(van(w)!, doorsOf(van(w)!)[0]!);
    step(w, emptyInput(w));
    step(w, { ...emptyInput(w), interact: true });
    expect(van(w)!.seats[0]).toBe(0);
    for (let i = 0; i < 30 * 60 && !has(w, 'emsBoom'); i++) step(w, { ...emptyInput(w), move: { x: 0, z: van(w)!.fuse ? 1 : 0 } }); // prettier-ignore
    expect(has(w, 'emsBoom')).toBe(true);
    expect(w.officer.seated).toBeFalsy();
    expect(w.officer.hp).toBeGreaterThan(0);
    run(w, 8);
    expect(w.officer.alive).toBe(true);
  });

  test('another one can be sent for, and comes', () => {
    const w = hurt(1);
    run(w, 150, () => has(w, 'emsBoom'));
    run(w, 4);
    issueCommand(w, 'ems');
    expect(run(w, 150, () => w.events.filter((e) => e.type === 'emsArrived').length === 2)).toBe(true);
    expect(wreck(w)).toBeTruthy();
    expect(van(w)).toBeTruthy();
  });

  test('never with nobody in the back, and never in the serious call', () => {
    const w = hurt(1);
    w.driver.hp = 0;
    run(w, 200, () => has(w, 'emsLeft'));
    expect(has(w, 'emsTransport')).toBe(false);
    expect(has(w, 'emsBoom')).toBe(false);
    const q = hurt(1);
    // (Played straight from here on: only the ambulance asks.)
    run(q, 150, () => has(q, 'emsTransport'));
    q.incident = { ...q.incident, serious: {} as NonNullable<World['incident']['serious']> };
    run(q, 12);
    expect(q.cars.some((c) => c.fuse || c.wreck !== undefined)).toBe(false);
  });

  test('two players get the same one at the same moment', () => {
    const [a, b] = [hurt(1), hurt(1)].map((w) => {
      run(w, 150, () => has(w, 'emsBoom'));
      run(w, 3);
      return w;
    });
    expect(wreck(a!)).toEqual(wreck(b!));
    expect(a!.ems!.medics.map((m) => m.pos)).toEqual(b!.ems!.medics.map((m) => m.pos));
  });
});
