import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import {
  addOfficer,
  createWorld,
  deliveryRate,
  emptyInput,
  lineSeconds,
  ONE_AT_A_TIME_S,
  RADIO_WAIT_MAX,
  RATE_DRUNK,
  RATE_PANIC,
  stateHash,
  step,
  stepAll,
  type PlayerInput,
  type World,
} from '../src/index';
import { say } from '../src/dialogue/floor';
import { COMMON } from '../src/dialogue/story';
import { heard, incident, level, makeWorld, run } from './helpers';

const of = <T extends SimEvent['type']>(w: World, type: T) =>
  w.events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const driverLines = (w: World, from = 0) =>
  w.events
    .slice(from)
    .filter((e): e is Extract<SimEvent, { type: 'speak' }> => e.type === 'speak' && e.who === 'driver');

/** Out of the car, face to face, nothing being said, nothing started by the person. */
function talking(opts: Parameters<typeof makeWorld>[0] = {}): World {
  const w = makeWorld({ seed: 3, ...opts });
  w.driver.exitAt = 0;
  run(w, 4);
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z + 0.4 };
  w.driver.beatAt = 9999;
  w.floor.unasked.nextAt = 9999;
  w.driver.story!.facts.forEach((f) => (f.lying = false));
  heard(w, 0, true);
  return w;
}

describe('delivery follows their state', () => {
  test('a calm person says a line as recorded; panic speeds it up, drink slows it down', () => {
    const calm = talking({ temper: 'calm' });
    calm.driver.mood.panic = 10;
    expect(deliveryRate(calm)).toBe(1);
    const scared = talking({ temper: 'nervous' });
    scared.driver.mood.panic = 100;
    expect(deliveryRate(scared)).toBe(RATE_PANIC);
    scared.driver.mood.panic = 70;
    expect(deliveryRate(scared)).toBeGreaterThan(1);
    expect(deliveryRate(scared)).toBeLessThan(RATE_PANIC);
    const drunk = talking({ temper: 'drunk' });
    expect(deliveryRate(drunk)).toBe(RATE_DRUNK);
  });

  test('the line is timed for the speed it is said at', () => {
    for (const [temper, panic] of [
      ['calm', 0],
      ['nervous', 95],
      ['drunk', 0],
    ] as const) {
      const w = talking({ temper });
      w.driver.temper.kind = temper;
      w.driver.mood.panic = panic;
      const from = w.events.length;
      step(w, { ...emptyInput(w), ask: 'name' });
      w.driver.mood.panic = panic;
      heard(w, 1);
      const line = driverLines(w, from)[0]!;
      const base = lineSeconds(line.text, 'driver');
      if (temper === 'calm') {
        expect(line.rate).toBeUndefined();
        expect(line.dur).toBe(base);
      } else {
        expect(line.rate).toBeTruthy();
        expect(line.dur!).toBeCloseTo(base / line.rate!, 1);
        if (temper === 'drunk') expect(line.dur!).toBeGreaterThan(base);
        else expect(line.dur!).toBeLessThan(base);
      }
    }
  });
});

describe('the radio waits for a gap', () => {
  test('routine traffic starts when the exchange at the scene is over', () => {
    const w = talking();
    const asked = w.events.length;
    step(w, { ...emptyInput(w), ask: 'name' });
    run(w, 0.3);
    say(w, { type: 'radio', text: 'Unit 12, be advised, the taco truck has moved.' });
    // The answer to the question (they may add a remark of their own later, after the radio).
    const answer = () => driverLines(w, asked)[0]!;
    heard(w, 1, true);
    const radio = of(w, 'radio').find((e) => /taco truck/.test(e.text))!;
    expect(radio).toBeTruthy();
    // After the answer to the question, not over it.
    expect(radio.t).toBeGreaterThanOrEqual(answer().t + answer().dur! - 0.04);
    expect(radio.wait).toBeGreaterThan(1);
  });

  test('it never waits longer than the limit, and urgent traffic does not wait at all', () => {
    const w = talking();
    // A conversation that will not stop.
    w.floor.convUntil = w.t + 60;
    const asked = w.t;
    say(w, { type: 'radio', text: 'Unit 12, status check.' });
    expect(of(w, 'radio').some((e) => /status check/.test(e.text))).toBe(false);
    run(w, RADIO_WAIT_MAX + 0.5);
    const late = of(w, 'radio').find((e) => /status check/.test(e.text))!;
    expect(late.t - asked).toBeGreaterThanOrEqual(RADIO_WAIT_MAX - 0.04);
    expect(late.t - asked).toBeLessThan(RADIO_WAIT_MAX + 0.2);
    run(w, 5);
    say(w, { type: 'radio', text: 'All units, shots fired.' }, { how: 'cut' });
    expect(of(w, 'radio').at(-1)!.t).toBe(w.t);
  });

  test("dispatch still answers the officer's own radio call straight after it", () => {
    const w = talking();
    step(w, { ...emptyInput(w), command: 'plate' });
    heard(w, 0.5, true);
    const call = of(w, 'cmd').at(-1)!;
    const back = of(w, 'radio').at(-1)!;
    expect(back.t).toBeLessThan(call.t + call.dur! + 3);
  });
});

describe('two officers', () => {
  const two = (seed = 3): World => {
    const w = createWorld(level, incident, { seed, driverMode: 'comply' });
    addOfficer(w);
    w.driver.exitAt = 0;
    for (let i = 0; i < 120; i++) stepAll(w, [emptyInput(w, 0), emptyInput(w, 1)]);
    w.officers[0]!.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z + 2.5 };
    w.officers[1]!.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z - 2.5 };
    w.driver.beatAt = 9999;
    w.floor.unasked.nextAt = 9999;
    w.driver.story!.facts.forEach((f) => (f.lying = false));
    w.driver.mood.anger = 20;
    return w;
  };
  const both = (w: World, a: Partial<PlayerInput> = {}, b: Partial<PlayerInput> = {}, seconds = 1 / 30) => {
    stepAll(w, [
      { ...emptyInput(w, 0), ...a },
      { ...emptyInput(w, 1), ...b },
    ]);
    for (let i = 1; i < Math.round(seconds * 30); i++) stepAll(w, [emptyInput(w, 0), emptyInput(w, 1)]);
  };
  const quiet = (w: World) => {
    for (let i = 0; i < 30 * 40; i++) {
      const f = w.floor;
      if (w.t >= f.freeAt.talk && !f.waiting.length && !Object.keys(f.held).length) return;
      both(w);
    }
  };

  test('asked by both within a second, they say "One at a time!" and answer the second', () => {
    const w = two();
    quiet(w);
    const from = w.events.length;
    both(w, { ask: 'name' }, {}, ONE_AT_A_TIME_S / 2);
    both(w, {}, { ask: 'from' });
    both(w, {}, {}, 2);
    quiet(w);
    expect(of(w, 'oneAtATime')).toMatchObject([{ by: 1 }]);
    const asks = w.events.slice(from).filter((e) => e.type === 'ask');
    expect(asks.map((e) => (e as { id: string }).id)).toEqual(['name', 'from']);
    // One answer, to the second question, starting with the complaint.
    const said = driverLines(w, from);
    expect(said.length).toBe(1);
    const all = Object.values(COMMON.oneAtATime).flat();
    expect(all.some((l) => said[0]!.text.startsWith(l))).toBe(true);
    expect(said[0]!.t).toBeGreaterThan(asks[1]!.t);
  });

  test('asked a couple of seconds apart, both get their answer and nobody complains', () => {
    const w = two();
    quiet(w);
    const from = w.events.length;
    both(w, { ask: 'name' });
    quiet(w);
    both(w, {}, { ask: 'from' });
    quiet(w);
    expect(of(w, 'oneAtATime')).toEqual([]);
    expect(driverLines(w, from).length).toBe(2);
  });

  test('they turn to the officer who spoke to them', () => {
    const w = two();
    quiet(w);
    const toward = (i: number) => {
      const o = w.officers[i]!;
      const want = Math.atan2(o.pos.x - w.driver.pos.x, o.pos.z - w.driver.pos.z);
      return Math.abs(Math.atan2(Math.sin(w.driver.yaw - want), Math.cos(w.driver.yaw - want)));
    };
    both(w, {}, { ask: 'name' }, 2.5);
    expect(toward(1)).toBeLessThan(0.3);
    quiet(w);
    both(w, { ask: 'from' }, {}, 2.5);
    expect(toward(0)).toBeLessThan(0.3);
    expect(toward(1)).toBeGreaterThan(1);
  });

  test('one always firm, one always plain: they notice the good cop, bad cop act, once', () => {
    const w = two();
    quiet(w);
    for (const id of ['name', 'from']) {
      both(w, { ask: id, firm: true });
      quiet(w);
    }
    for (const id of ['going', 'car']) {
      both(w, {}, { ask: id });
      quiet(w);
    }
    both(w, {}, {}, 6);
    quiet(w);
    const about = of(w, 'unasked').filter((e) => e.kind === 'comment');
    expect(about.map((e) => e.about)).toEqual(['goodCop']);
  });

  test('the same for both players', () => {
    const play = () => {
      const w = two(8);
      quiet(w);
      both(w, { ask: 'name' }, {}, 0.4);
      both(w, {}, { ask: 'from', firm: true }, 6);
      return w;
    };
    const a = play();
    const b = play();
    expect(a.events).toEqual(b.events);
    expect(stateHash(a)).toBe(stateHash(b));
  });
});
