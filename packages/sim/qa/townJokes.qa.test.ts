import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, FOOD_LINES, issueCommand, step, type World } from '../src';
import { DONUT_LINE, PARKING_LINES, parking, TOWN_HALL_LINE } from '../src/townJokes';
import { newCar } from '../src/vehicle';
import { CATALOG } from '../test/content';
import { callOf } from './talkAt';

/** The small jokes around town (Eric, Dec 25): each once, and none in the way. */
const hood = CATALOG.levels['neighborhood']!;
const said = (w: World, text: string) => w.events.filter((e) => 'text' in e && e.text === text).length;
const run = (w: World, secs: number, input = () => emptyInput(w)) => {
  for (let i = 0; i < secs * 30; i++) step(w, input());
};

describe('town jokes', () => {
  test('driving into Town Hall gets one call from the mayor, and only one', () => {
    const w = createWorld(hood, callOf('traffic-stop'), { seed: 1, driverMode: 'comply', patrol: true });
    w.cars = [newCar('unit', { x: 7, y: 0, z: 47 }, Math.PI / 2)];
    const ram = () => {
      const c = w.cars[0]!;
      Object.assign(c, { pos: { x: 6.4, y: 0, z: 47 }, yaw: Math.PI / 2, speed: 14 });
      run(w, 6);
    };
    ram();
    expect(w.events.some((e) => e.type === 'carCrash')).toBe(true);
    expect(said(w, TOWN_HALL_LINE)).toBe(1);
    ram();
    expect(said(w, TOWN_HALL_LINE)).toBe(1);
  });

  test('any other wall is not the mayor', () => {
    const w = createWorld(hood, callOf('traffic-stop'), { seed: 1, driverMode: 'comply', patrol: true });
    w.cars = [newCar('unit', { x: 6.4, y: 0, z: -80 }, Math.PI / 2)];
    w.cars[0]!.speed = 14;
    run(w, 6);
    expect(said(w, TOWN_HALL_LINE)).toBe(0);
  });

  test('counts the wheels on the road', () => {
    // Main Street runs north, from x -6 to 6.
    const at = (x: number, yaw = 0) => parking(hood, { pos: { x, z: 24 }, yaw });
    expect(at(4)).toBeNull();
    expect(at(6)).toBe(2);
    expect(at(8)).toBe(0);
    expect(at(0, Math.PI / 2)).toBe('across');
  });

  test('the medic with the clipboard has a word about it, once, in a call you drove to', () => {
    const w = createWorld(hood, callOf('bar-fight'), { seed: 3, driverMode: 'comply', twists: 'none' });
    w.drove = true;
    w.cars.push(newCar('unit', { x: 6, y: 0, z: 24 }, 0));
    run(w, 3);
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z };
    run(w, 1);
    // Whatever they were still acting out is over: a scene that is playing is never talked over.
    delete w.scene;
    issueCommand(w, 'ems');
    run(w, 110);
    for (const line of PARKING_LINES[2]) expect(said(w, line)).toBe(1);
  });

  test.each([1, 2, 3, 4, 5, 6])('nothing in the car: the dog has the donut, seed %i', (seed) => {
    const w = createWorld(CATALOG.levels['route9']!, callOf('traffic-stop'), {
      seed,
      driverMode: 'comply',
      twists: 'none',
      k9: true,
    });
    step(w, emptyInput(w));
    const seen: string[] = [];
    let far = 0;
    for (let i = 0; i < 100 * 30 && w.k9!.phase !== 'gone'; i++) {
      const was = { ...w.k9!.dog.pos };
      step(w, emptyInput(w));
      far = Math.max(far, Math.hypot(w.k9!.dog.pos.x - was.x, w.k9!.dog.pos.z - was.z));
      const k = w.frames.at(-1)?.k9;
      const who = k?.handler.item ? 'handler' : k?.dog.item === 'donut' ? 'dog' : '';
      if (who && seen.at(-1) !== who) seen.push(who);
    }
    // He walks to it and off with it on his own feet.
    expect(far).toBeLessThan(0.4);
    const told = said(w, DONUT_LINE);
    if (w.k9!.hit) expect([seen, told]).toEqual([[], 0]);
    // (When there is a cheeseburger in the car he has eyes for nothing else.)
    else if (!w.events.some((e) => 'text' in e && FOOD_LINES.includes(e.text!)))
      expect([seen, told]).toEqual([['handler', 'dog'], 1]);
    // It never keeps him from going home.
    expect(['leaving', 'gone', 'result']).toContain(w.k9!.phase);
  });
});
