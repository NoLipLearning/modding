import { HANDLER } from '../src/others';
import { buildCatalog, type AnimalPart, type SimEvent, type Vec3 } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, stateHash, step, type PlayerInput, type World } from '../src';
import { DOG, RACCOON } from '../src/animalShape';
import { driverFire } from '../src/combat';
import { hurtCritter } from '../src/critters';
import { canPet } from '../src/k9';
import { canSendDog } from '../src/k9Chase';
import { DOG_DOWN_RADIO, DOG_LEAVE_RADIO, DOG_SHOT_BOOS, DOG_SIZE, hurtDog } from '../src/k9Hurt';
import { AMBULANCE_HALF, clearOfPeople, newCar } from '../src/vehicle';
import { CATALOG, contentFolder } from '../test/content';
import { callOf } from './talkAt';

/** The raccoons and Sergeant Biscuit can be shot anywhere, like people (Eric, Dec 23). */
const PARTS: AnimalPart[] = ['head', 'body', 'tail', 'leg0', 'leg1', 'leg2', 'leg3'];
const go = (w: World, extra: Partial<PlayerInput> = {}) => step(w, { ...emptyInput(w), ...extra });
const type = <T extends SimEvent['type']>(w: World, t: T) =>
  w.events.filter((e) => e.type === t) as Extract<SimEvent, { type: T }>[];

/** A plain call with the officer beside the dog, who stands side on, 2.5 m off. */
function withDog(id = 'traffic-stop'): World {
  const inc = callOf(id);
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: 'comply', twists: 'none' });
  go(w);
  const at = { x: w.officer.pos.x + 2.5, y: 0, z: w.officer.pos.z };
  w.k9 = {
    phase: 'result',
    at: 0,
    since: 0,
    dog: { pos: { ...at }, yaw: 0, mode: 'stand' },
    handler: { pos: { x: at.x + 1, y: 0, z: at.z + 2 }, yaw: 0 },
    path: [],
    home: { ...at },
    hit: false,
    heard: w.events.length,
  };
  return w;
}
type Shapes = (typeof DOG)['stand'];
/** The middle of one part, in the world. */
function middle(shape: Shapes, part: AnimalPart, at: Vec3, yaw: number, size: number): Vec3 {
  const [, a, b] = shape.filter(([p]) => p === part).at(-1)!;
  // The tail and the legs are aimed at low down, clear of the body.
  const k = part === 'body' || part === 'head' ? 0.5 : 0.75;
  const p = [0, 1, 2].map((i) => (a[i]! + (b[i]! - a[i]!) * k) * size);
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  return { x: at.x + p[0]! * c + p[2]! * s, y: at.y + p[1]!, z: at.z - p[0]! * s + p[2]! * c };
}
/** Aims at a spot and pulls the trigger once. */
function shoot(w: World, p: Vec3, weapon = 1): void {
  const o = w.officer;
  for (let i = 0; i < 40; i++) {
    const d = Math.hypot(p.x - o.pos.x, p.z - o.pos.z);
    const aim = { yaw: Math.atan2(o.pos.x - p.x, o.pos.z - p.z), pitch: Math.atan2(p.y - 1.35, d) };
    go(w, { ...aim, weapon: weapon as PlayerInput['weapon'], aim: true, fire: i === 30 });
    if (type(w, 'shot').length) return;
  }
}

describe('Sergeant Biscuit', () => {
  test.each(PARTS)('a round aimed at his %s hits it', (part) => {
    const w = withDog();
    const { pos } = w.k9!.dog;
    // The far legs are behind the near ones from this side, so he turns round for those.
    const yaw = part === 'leg1' || part === 'leg3' ? Math.PI : 0;
    w.k9!.dog.yaw = yaw;
    shoot(w, middle(DOG.stand, part, pos, yaw, DOG_SIZE));
    const [hit] = type(w, 'k9Hit');
    expect(hit?.part).toBe(part);
    expect(hit!.dead).toBe(part === 'head');
    // It is not a missed round at somebody, and nobody is graded for it.
    expect(type(w, 'shot')[0]!.critter).toBe(true);
  });

  test('a leg only drops him: he is up again, limps to the car and stays out of it', () => {
    const w = withDog();
    hurtDog(w, 'gun', 'leg0', { x: 1, y: 0, z: 0 });
    go(w);
    expect(w.k9!.dog.mode).toBe('down');
    let far = 0;
    for (let i = 0; i < 90; i++) {
      const was = { ...w.k9!.dog.pos };
      go(w);
      far = Math.max(far, Math.hypot(w.k9!.dog.pos.x - was.x, w.k9!.dog.pos.z - was.z));
    }
    expect(w.k9!.down).toBeUndefined();
    expect(w.k9!.lame).toBe(1);
    expect(w.k9!.bolt).toBeDefined();
    // 2.6 m/s is 0.087 m a tick: no sprinting on three legs.
    expect(far).toBeLessThan(0.1);
    expect(canSendDog(w)).toBe(false);
  });

  test('two in the ribs kill him, and he stays dead, however many more he gets', () => {
    const w = withDog();
    for (let i = 0; i < 2; i++) hurtDog(w, 'gun', 'body', { x: 1, y: 0, z: 0 });
    for (let i = 0; i < 30; i++) {
      hurtDog(w, 'shotgun', 'body', { x: Math.sin(i), y: 0, z: Math.cos(i) });
      for (let n = 0; n < 10; n++) go(w);
    }
    expect(type(w, 'k9Hit').filter((e) => e.dead)).toHaveLength(1);
    expect(type(w, 'k9Hit').filter((e) => e.body)).toHaveLength(30);
    expect(w.k9!.dog.mode).toBe('dead');
    expect(canPet(w)).toBe(false);
    expect(canSendDog(w)).toBe(false);
    const said = type(w, 'radio').map((e) => e.text);
    expect(said.filter((t) => DOG_DOWN_RADIO.includes(t))).toHaveLength(1);
    for (let i = 0; i < 60; i++) go(w);
    const { x, z } = w.k9!.dog.pos;
    for (let i = 0; i < 600; i++) go(w);
    expect(type(w, 'radio').filter((e) => e.text === DOG_LEAVE_RADIO)).toHaveLength(1);
    expect(Math.hypot(w.k9!.dog.pos.x - x, w.k9!.dog.pos.z - z)).toBeLessThan(0.02);
  });

  test('beanbags and the taser flatten him and never kill him', () => {
    const w = withDog();
    for (let i = 0; i < 30; i++) {
      hurtDog(w, i % 2 ? 'taser' : 'beanbag', 'head', { x: 1, y: 0, z: 0 });
      for (let n = 0; n < 100; n++) go(w);
    }
    expect(type(w, 'k9Hit').some((e) => e.dead)).toBe(false);
  });

  test('knocked over by a car he shakes himself off before he goes; shot, he does not', () => {
    for (const [by, shakes] of [
      ['car', true],
      ['gun', false],
    ] as const) {
      const w = withDog();
      hurtDog(w, by, 'body', { x: 1, y: 0, z: 0 });
      let shaking = 0;
      for (let i = 0; i < 300; i++) {
        go(w);
        if (w.k9!.dog.mode === 'shake') shaking++;
      }
      expect(shaking > 25).toBe(shakes);
      expect(w.k9!.down).toBeUndefined();
    }
  });

  test('his handler is not smiling about it', () => {
    const w = withDog();
    for (let i = 0; i < 30; i++) go(w);
    expect(w.acting![HANDLER]!.face?.name).toMatch(/proud|smug|bragging|sheepish|innocent/);
    hurtDog(w, 'rifle', 'body', { x: 1, y: 0, z: 0 });
    for (let i = 0; i < 24; i++) go(w);
    expect(w.acting![HANDLER]!.face?.name).toMatch(/devastated|disbelief|chokingUp/);
  });
  test('a car runs him down, once', () => {
    const w = withDog();
    const car = w.cars.find((c) => !c.ai) ?? newCar('unit', w.k9!.dog.pos, 0);
    if (!w.cars.includes(car)) w.cars.push(car);
    car.seats[0] = 0;
    const p = w.k9!.dog.pos;
    Object.assign(car.pos, { x: p.x, z: p.z - 1 });
    car.yaw = 0;
    car.speed = 12;
    go(w);
    expect(type(w, 'k9Hit').map((e) => [e.by, e.dead])).toEqual([['car', true]]);
  });

  test('the ambulance waits for him, like for anybody on foot', () => {
    const w = withDog('bar-fight');
    const p = w.k9!.dog.pos;
    w.officer.pos = { x: p.x + 30, y: 0, z: p.z };
    w.k9!.handler.pos = { x: p.x + 30, y: 0, z: p.z };
    const car = { ...newCar('ambulance', { x: p.x, y: 0, z: p.z - 7 }, 0, false), half: AMBULANCE_HALF };
    expect(clearOfPeople(w, car, 1)).toBeLessThan(5);
  });
  /** Dec 24: the ambulance running him over used to kill him, and it went on the officer's report. */
  test('a car nobody plays knocks him down, never kills him, and is not blamed on the officer', () => {
    const w = withDog('bar-fight');
    const start = { ...w.k9!.dog.pos };
    for (let n = 0; n < 4; n++) {
      delete w.k9!.down;
      delete w.k9!.bolt;
      const p = Object.assign(w.k9!.dog.pos, start);
      w.k9!.dog.mode = 'stand';
      const car = {
        ...newCar('ambulance', { x: p.x, y: 0, z: p.z - 1 }, 0, false),
        speed: 14,
        crewed: true,
        half: AMBULANCE_HALF,
      };
      w.cars.push(car);
      for (let i = 0; i < 20; i++) go(w);
      // Off the bumper, not underneath.
      expect(p.z - car.pos.z).toBeGreaterThan(AMBULANCE_HALF.z);
      expect(type(w, 'k9Hit')).toHaveLength(n + 1);
      w.cars.splice(w.cars.indexOf(car), 1);
    }
    expect(type(w, 'k9Hit').map((e) => [e.by, e.from, e.dead])).toEqual(
      Array.from({ length: 4 }, () => ['car', 'driver', false]),
    );
    for (let i = 0; i < 300; i++) go(w);
    expect(w.k9!.down).toBeUndefined();
    expect(type(w, 'speak').map((e) => e.text)).not.toContain(DOG_SHOT_BOOS[0]);
  });

  test("a suspect's round that he is in the way of stops in him", () => {
    const w = withDog();
    const o = w.officer;
    // Ducked down behind him, so the round comes in low.
    Object.assign(o, { crouch: true, crouchAmt: 1, yaw: Math.PI });
    w.driver.pos = { x: o.pos.x, y: 0, z: o.pos.z + 9 };
    w.driver.yaw = Math.PI;
    w.driver.toldAt = -9;
    w.driver.firedAt = 0;
    w.k9!.dog.pos = { x: o.pos.x, y: 0, z: o.pos.z + 1.2 };
    for (let i = 0; i < 200 && !type(w, 'k9Hit').length; i++) driverFire(w);
    expect(type(w, 'k9Hit')[0]?.from).toBe('driver');
  });

  test('somebody watching shouts about it, and the same shots give the same call twice', () => {
    const played = () => {
      const w = withDog('bar-fight');
      const c = w.civilians[0];
      if (c) c.pos = { x: w.k9!.dog.pos.x + 3, y: 0, z: w.k9!.dog.pos.z + 3 };
      hurtDog(w, 'gun', 'head', { x: 1, y: 0, z: 0 });
      for (let i = 0; i < 600; i++) go(w);
      return w;
    };
    const w = played();
    expect(type(w, 'speak').filter((e) => DOG_SHOT_BOOS.includes(e.text))).toHaveLength(1);
    expect(stateHash(w)).toBe(stateHash(played()));
  });
});

describe('a raccoon', () => {
  const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
  const CALL = REAL.incidents.find((i) => i.id === 'real-raccoon-flood')!;
  /** One of them, side on, in front of the officer. */
  const one = (): World => {
    const w = createWorld(REAL.levels[CALL.level]!, CALL, { seed: 1, driverMode: 'asHappened' });
    for (let i = 0; i < 40; i++) go(w);
    w.mission.flags.push('flood');
    for (let i = 0; i < 10; i++) go(w);
    const c = w.critters!.list[0]!;
    w.critters!.list.length = 1;
    Object.assign(c, {
      x: w.officer.pos.x - 2,
      z: w.officer.pos.z - 2,
      y: 0,
      yaw: 0,
      st: 'idle',
      until: 1e9,
    });
    return w;
  };

  test.each(PARTS)('a round aimed at its %s hits it', (part) => {
    const w = one();
    const c = w.critters!.list[0]!;
    // Which side it shows him decides which legs he can hit.
    const yaw = part === 'leg0' || part === 'leg2' ? (Math.PI * 3) / 4 : -Math.PI / 4;
    const aim = () => Object.assign(c, { x: w.officer.pos.x - 2, z: w.officer.pos.z - 2, y: 0, yaw, st: 'idle', until: 1e9, vx: 0, vz: 0 }); // prettier-ignore
    for (let i = 0; i < 30; i++) {
      aim();
      go(w, { weapon: 1, aim: true });
    }
    for (let i = 0; i < 6 && !type(w, 'critterHit').length; i++) {
      aim();
      const p = middle(RACCOON.stand, part, { x: c.x, y: 0, z: c.z }, yaw, c.size);
      const o = w.officer.pos;
      go(w, {
        weapon: 1,
        aim: true,
        fire: i < 2,
        yaw: Math.atan2(o.x - p.x, o.z - p.z),
        pitch: Math.atan2(p.y - 1.35, Math.hypot(p.x - o.x, p.z - o.z)),
      });
    }
    expect(type(w, 'critterHit')[0]?.part).toBe(part);
  });

  test('fresh from the taser it wobbles off all over the place, and then runs straight again', () => {
    const w = one();
    const c = w.critters!.list[0]!;
    c.hp = 9;
    hurtCritter(w, c.id, 'taser', { x: 1, y: 0, z: 0 }, undefined, 1);
    const turns: number[] = [];
    let was = c.yaw;
    for (let i = 0; i < 160; i++) {
      go(w);
      if (c.st !== 'down' && c.dizzy) turns.push(Math.sin(c.yaw - was));
      was = c.yaw;
    }
    expect(turns.length).toBeGreaterThan(60);
    expect(turns.filter((t) => t > 0.02).length).toBeGreaterThan(8);
    expect(turns.filter((t) => t < -0.02).length).toBeGreaterThan(8);
    expect(c.dizzy).toBeUndefined();
  });

  test.each(['taser', 'beanbag'] as const)(
    'the %s drops a small one, over and over, and never kills it',
    (by) => {
      const w = one();
      const c = w.critters!.list[0]!;
      c.hp = 1;
      delete c.big;
      for (let i = 0; i < 30; i++) {
        hurtCritter(w, c.id, by, { x: 1, y: 0, z: 0 }, undefined, by === 'beanbag' ? 2 : 1);
        expect(c.st).toBe('down');
        for (let n = 0; n < 75; n++) go(w);
        expect(['down', 'dead']).not.toContain(c.st);
      }
      // One ordinary round still does.
      hurtCritter(w, c.id, 'gun', { x: 1, y: 0, z: 0 });
      expect(c.st).toBe('dead');
    },
  );

  test('knocked flat it gets up and runs on what legs it has left; dead, it is thrown and lies still', () => {
    const w = one();
    const c = w.critters!.list[0]!;
    c.hp = 1;
    hurtCritter(w, c.id, 'gun', { x: 1, y: 0, z: 0 }, undefined, 1, 0, 'leg0');
    expect(c.st).toBe('down');
    for (let i = 0; i < 45; i++) go(w);
    expect(c.st).not.toBe('down');
    expect(c.st).not.toBe('dead');
    expect(c.lame).toBe(1);
    const x = c.x;
    hurtCritter(w, c.id, 'car', { x: 1, y: 0, z: 0 }, undefined, 5, 0, 'body', 8);
    for (let i = 0; i < 90; i++) go(w);
    expect(c.st).toBe('dead');
    expect(c.burst).toBeUndefined();
    expect(Math.abs(c.x - x)).toBeGreaterThan(1);
    expect([c.y, c.vx, c.vz]).toEqual([0, 0, 0]);
    // Thirty more in the body: it jumps, and is not killed again.
    const kills = type(w, 'critterHit').filter((e) => e.dead).length;
    for (let i = 0; i < 30; i++) {
      hurtCritter(w, c.id, 'gun', { x: 1, y: 0, z: 0 });
      go(w);
    }
    expect(type(w, 'critterHit').filter((e) => e.dead)).toHaveLength(kills);
  });
});
