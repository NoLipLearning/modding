import { describe, expect, test } from 'vitest';
import type { CommandId, SimEvent, Temper } from '@ci/shared';
import {
  AGAIN_MOOD,
  computeReview,
  emptyInput,
  FIRM,
  followUps,
  fromWire,
  isAsk,
  lineSaid,
  pointAt,
  quickLines,
  step,
  stopNext,
  toRecording,
  toWire,
  type PlayerInput,
  type World,
} from '../src/index';
import { COMMON } from '../src/dialogue/story';
import { heard, makeWorld, run } from './helpers';

const of = <T extends SimEvent['type']>(w: World, type: T) =>
  w.events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const atWindow = (w: World) => {
  const door = pointAt(w, 'driverDoor')!;
  w.officer.pos = { x: door.x - 0.8, y: 0, z: door.z };
};
const recordOf = (w: World) => w.driver.story!.vars.record!;
/** A compliant stop whose driver has this record and hands the license over when asked. */
function stopWith(record: string, from = 1): World {
  for (let seed = from; seed < from + 800; seed++) {
    const w = makeWorld({ seed, driverMode: 'comply', personality: 'hurry' });
    if (recordOf(w) !== record) continue;
    w.driver.story!.facts.forEach((f) => (f.lying = false));
    atWindow(w);
    return w;
  }
  throw new Error(`no seed for ${record}`);
}
/** What a tap of the talk key would say, as input. */
function tap(w: World): Partial<PlayerInput> {
  const id = quickLines(w)[0];
  if (!id) return {};
  return isAsk(id) ? { ask: id.slice(4) } : { command: id as CommandId };
}
/** A player who only ever taps the talk key, whenever nobody is talking. */
function tapOnly(w: World, seconds: number): string[] {
  const said: string[] = [];
  let last = -9;
  for (let i = 0; i < seconds * 30 && !w.mission.ended && w.driver.state !== 'cuffed'; i++) {
    const f = w.floor;
    const free = w.t >= f.freeAt.talk && !f.waiting.length && !Object.keys(f.held).length;
    let input: Partial<PlayerInput> = {};
    if (free && w.t - last > 1.5) {
      input = tap(w);
      if (input.ask ?? input.command) {
        said.push(input.ask ? `ask:${input.ask}` : input.command!);
        last = w.t;
      }
    }
    step(w, { ...emptyInput(w), ...input });
  }
  return said;
}

describe('one key works a traffic stop', () => {
  for (const [record, ending] of [
    ['clean', 'warned'],
    ['expired', 'ticketed'],
    ['suspended', 'ticketed'],
  ] as const) {
    test(`tap only, ${record} record: why, license, run it, explain, ${ending}`, () => {
      for (const from of [1, 300]) {
        const w = stopWith(record, from);
        const said = tapOnly(w, 150);
        expect(w.mission.endReason).toBe(ending);
        expect(w.t).toBeLessThan(120);
        // The stop's own steps, in order, with small talk only while dispatch is looking.
        const steps = said.filter((id) =>
          ['ask:why', 'ask:license', 'runLicense', 'explain', 'warn', 'ticket'].includes(id),
        );
        expect(steps).toEqual(['ask:why', 'ask:license', 'runLicense', 'explain', ending.slice(0, -2)]);
        expect(said.length).toBeLessThanOrEqual(9);
        run(w, 5);
        const review = computeReview(toRecording(w));
        expect(review.outcome).toBe(ending === 'warned' ? 'Warning issued' : 'Citation issued');
      }
    });
  }

  test('tap only, a wanted driver: he is ordered out and ends up in cuffs', () => {
    for (const record of ['warrant', 'stolen', 'dui']) {
      const w = stopWith(record);
      const said = tapOnly(w, 200);
      expect(said).toContain('out');
      expect(said).not.toContain('warn');
      expect(said).not.toContain('ticket');
      expect(w.driver.state).toBe('cuffed');
    }
  });

  /**
   * The recorded set: moments from a stop and the line a person would pick. The plan's bar is the
   * tap key matching at least 8 times in 10.
   */
  test('the default is the line a person would pick at least 8 times in 10', () => {
    const ask = (w: World, id: string) => {
      step(w, { ...emptyInput(w), ask: id });
      heard(w, 1.2);
    };
    const say = (w: World, command: CommandId) => {
      step(w, { ...emptyInput(w), command });
      heard(w, 1.2, true);
    };
    const set: [string, () => World, string][] = [
      ['at the window, nothing said yet', () => stopWith('clean'), 'ask:why'],
      [
        'he has said why',
        () => {
          const w = stopWith('clean');
          ask(w, 'why');
          return w;
        },
        'ask:license',
      ],
      [
        'license in hand',
        () => {
          const w = stopWith('clean');
          ask(w, 'why');
          ask(w, 'license');
          return w;
        },
        'runLicense',
      ],
      [
        'license in hand, at the patrol car',
        () => {
          const w = stopWith('clean');
          ask(w, 'license');
          const car = pointAt(w, 'patrolCar') ?? w.level.props.find((p) => p.id === 'patrol')!.pos;
          w.officer.pos = { x: car.x, y: 0, z: car.z };
          return w;
        },
        'laptop',
      ],
      [
        'dispatch is looking: the question his last answer opened',
        () => {
          const w = stopWith('clean');
          ask(w, 'license');
          say(w, 'runLicense');
          return w;
        },
        'ask:name',
      ],
      [
        'it came back clean, the stop not explained',
        () => {
          const w = stopWith('clean');
          ask(w, 'license');
          say(w, 'runLicense');
          run(w, 14);
          heard(w, 0, true);
          return w;
        },
        'explain',
      ],
      [
        'clean and explained',
        () => {
          const w = stopWith('clean');
          ask(w, 'license');
          say(w, 'runLicense');
          run(w, 14);
          heard(w, 0, true);
          say(w, 'explain');
          return w;
        },
        'warn',
      ],
      [
        'expired and explained',
        () => {
          const w = stopWith('expired');
          ask(w, 'license');
          say(w, 'runLicense');
          run(w, 14);
          heard(w, 0, true);
          say(w, 'explain');
          return w;
        },
        'ticket',
      ],
      [
        'it came back with a warrant',
        () => {
          const w = stopWith('warrant');
          ask(w, 'license');
          say(w, 'runLicense');
          run(w, 14);
          heard(w, 0, true);
          return w;
        },
        'out',
      ],
      [
        'out of the car, hands down',
        () => {
          const w = stopWith('warrant');
          w.driver.exitAt = 0;
          run(w, 4);
          return w;
        },
        'hands',
      ],
      [
        'hands up',
        () => {
          const w = stopWith('warrant');
          w.driver.state = 'hands_up';
          return w;
        },
        'ground',
      ],
      [
        'face down, officer next to him',
        () => {
          const w = stopWith('warrant');
          w.driver.state = 'prone';
          w.officer.pos = { x: w.driver.pos.x + 0.8, y: 0, z: w.driver.pos.z };
          return w;
        },
        'cuff',
      ],
    ];
    const got = set.map(([name, make, want]) => ({ name, want, got: quickLines(make())[0] }));
    const right = got.filter((x) => x.got === x.want);
    expect(
      right.length / set.length,
      JSON.stringify(got.filter((x) => x.got !== x.want)),
    ).toBeGreaterThanOrEqual(0.8);
  });

  test('off a stop, or once he is out of the car, the stop has no next step', () => {
    const w = stopWith('clean');
    expect(stopNext(w)).toBe('ask:why');
    w.driver.state = 'standing';
    expect(stopNext(w)).toBeNull();
  });
});

describe('follow-ups chain', () => {
  test('a question his answer opened stays on offer until it is asked', () => {
    const w = stopWith('clean');
    step(w, { ...emptyInput(w), ask: 'license' });
    heard(w, 1.2);
    expect(followUps(w)).toContain('ask:name');
    run(w, 25);
    expect(followUps(w)).toContain('ask:name');
    step(w, { ...emptyInput(w), ask: 'name' });
    heard(w, 1.2);
    expect(followUps(w)).not.toContain('ask:name');
  });
});

describe('said it already', () => {
  const TEMPERS: Temper[] = ['calm', 'nervous', 'hostile'];
  for (const temper of TEMPERS) {
    test(`a ${temper} person asked the same thing twice says so`, () => {
      const w = makeWorld({ seed: 4, temper });
      w.driver.story!.facts.forEach((f) => (f.lying = false));
      atWindow(w);
      w.driver.mood.anger = Math.min(w.driver.mood.anger, 40);
      step(w, { ...emptyInput(w), ask: 'name' });
      heard(w, 1.2);
      expect(lineSaid(w, 'ask:name')).toBe(true);
      expect(of(w, 'again')).toEqual([]);
      w.driver.temper.kind = temper;
      const anger = w.driver.mood.anger;
      const from = w.events.length;
      step(w, { ...emptyInput(w), ask: 'name' });
      heard(w, 1.2);
      expect(of(w, 'again')).toMatchObject([{ mood: temper }]);
      const reply = w.events.slice(from).find((e) => e.type === 'speak' && e.who === 'driver');
      expect(COMMON.alreadyAsked[temper]).toContain((reply as { text: string }).text);
      if (AGAIN_MOOD[temper].anger) expect(w.driver.mood.anger).toBeGreaterThan(anger);
    });
  }

  test('a lie that has been caught is worth asking about again', () => {
    const w = makeWorld({ seed: 4 });
    atWindow(w);
    const f = w.driver.story!.facts.find((x) => x.id === 'name')!;
    f.lying = true;
    step(w, { ...emptyInput(w), ask: 'name' });
    heard(w, 1.2);
    f.caught = true;
    step(w, { ...emptyInput(w), ask: 'name' });
    heard(w, 1.2);
    expect(of(w, 'again')).toEqual([]);
  });
});

describe('tone on the same key', () => {
  /** Out of the car, standing, officer a few steps off. */
  function standing(temper: Temper): World {
    const w = makeWorld({ seed: 2, temper });
    w.driver.exitAt = 0;
    run(w, 4);
    w.driver.beatAt = 9999;
    w.officer.pos = { x: w.driver.pos.x + 3, y: 0, z: w.driver.pos.z };
    heard(w, 0, true);
    w.driver.compliance = 0;
    return w;
  }
  const order = (w: World, firm: boolean) => {
    step(w, { ...emptyInput(w), command: 'knees', ...(firm ? { firm: true } : {}) });
    return w;
  };

  test('a firm order is shouted, and lands harder on a nervous person', () => {
    const plain = order(standing('nervous'), false);
    const firm = order(standing('nervous'), true);
    expect(firm.driver.compliance).toBeGreaterThan(plain.driver.compliance);
    expect(of(firm, 'firm')).toMatchObject([{ mood: 'nervous' }]);
    expect(of(plain, 'firm')).toEqual([]);
    const text = (w: World) => of(w, 'cmd').at(-1)!.text;
    expect(text(firm)).toBe(text(plain).toUpperCase());
    expect(FIRM.nervous.pressure).toBeGreaterThan(FIRM.calm.pressure);
  });

  test('a hostile person bristles at it', () => {
    const plain = order(standing('hostile'), false);
    const firm = order(standing('hostile'), true);
    expect(firm.driver.mood.anger).toBeGreaterThan(plain.driver.mood.anger);
  });

  test('a firm question moves the mood too, and firm survives the trip between co-op players', () => {
    const w = makeWorld({ seed: 2, temper: 'hostile' });
    atWindow(w);
    const anger = w.driver.mood.anger;
    step(w, fromWire(toWire({ ...emptyInput(w), ask: 'name', firm: true })));
    expect(of(w, 'firm').length).toBe(1);
    expect(w.driver.mood.anger).toBeGreaterThan(anger);
    expect(fromWire(toWire(emptyInput(w))).firm).toBeUndefined();
  });
});
