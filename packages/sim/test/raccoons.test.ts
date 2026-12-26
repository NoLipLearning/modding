import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  clinging,
  callEnding,
  computeReview,
  createWorld,
  crittersLeft,
  crittersUp,
  emptyInput,
  sceneChoices,
  restore,
  snapshot,
  stateHash,
  step,
  stepAll,
  toRecording,
  useHint,
  type PlayerInput,
  type World,
} from '../src/index';
import { contentFolder } from './content';

/** "One Third of Them": the talk, the flood, and every way out of it. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-raccoon-flood')!;
const make = (seed = 1): World =>
  createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
const flag = (w: World, f: string) => w.mission.flags.includes(f);
const count = (w: World, type: string) => w.events.filter((e) => e.type === type).length;
const go = (w: World, extra: Partial<PlayerInput> = {}) => step(w, { ...emptyInput(w), ...extra });
const near = (w: World) =>
  Math.hypot(w.driver.pos.x - w.officer.pos.x, w.driver.pos.z - w.officer.pos.z) < 2.2;

/** Stays with her and takes these choices (the first one otherwise) until it floods or it is over. */
function talk(w: World, wants: string[], seconds = 1100): void {
  for (let i = 0; i < seconds * 30 && !w.mission.ended && !flag(w, 'flood'); i++) {
    const d = w.driver.pos;
    const open = sceneChoices(w);
    const mine = open.find((o) => wants.includes(o.choice.label)) ?? open[0];
    go(w, {
      yaw: Math.atan2(w.officer.pos.x - d.x, w.officer.pos.z - d.z),
      ...(near(w) ? {} : { move: { x: 0, z: 1 } }),
      ...(mine ? { ask: mine.id } : {}),
    });
  }
}

/** Backs off from them, and to the car when it is running low. */
function back(w: World, d: number): { x: number; z: number } {
  const o = w.officer;
  const low = o.mags === 0 || o.hp < 45;
  const car = w.cars.find((c) => c.id === 'unit')!.pos;
  const dx = car.x - o.pos.x;
  const dz = car.z - o.pos.z;
  const far = Math.hypot(dx, dz);
  if (!low || far < 2.6) return { x: Math.sin(w.t / 1.3), z: d < 3 && !low ? -1 : 0 };
  const s = Math.sin(o.yaw);
  const c = Math.cos(o.yaw);
  return { x: (dx * c - dz * s) / far, z: (-dx * s - dz * c) / far };
}

/** Shoots whatever raccoon is nearest, walking backwards, and reloads: an ordinary player. */
function shootThem(w: World, seconds: number, accuracy = 1, every = 9): void {
  for (let i = 0; i < seconds * 30 && !w.mission.ended && w.officer.alive && !flag(w, 'raccoonsDone'); i++) {
    const o = w.officer;
    const c = [...w.critters!.list]
      .filter((x) => x.st !== 'dead')
      .sort((a, b) => Math.hypot(a.x - o.pos.x, a.z - o.pos.z) - Math.hypot(b.x - o.pos.x, b.z - o.pos.z))[0];
    if (!c) {
      go(w, { weapon: 1 });
      continue;
    }
    const d = Math.max(0.4, Math.hypot(c.x - o.pos.x, c.z - o.pos.z));
    const off = accuracy < 1 && (Math.floor(i / every) * 7919) % 10 >= accuracy * 10 ? 0.25 : 0;
    go(w, {
      yaw: Math.atan2(o.pos.x - c.x, o.pos.z - c.z) + off,
      // The middle of the body: lower down are the legs, with real gaps between them.
      pitch: Math.atan2(c.y + 0.24 * c.size - 1.35, d),
      weapon: 1,
      aim: d > 4,
      fire: i % every < 2,
      reload: o.ammo === 0,
      move: back(w, d),
    });
  }
}

/** Plays on after the flood is dealt with, until the call is over. */
const rest = (w: World, seconds = 90) => {
  for (let i = 0; i < seconds * 30 && !w.mission.ended; i++) {
    const open = sceneChoices(w);
    go(w, open.length ? { ask: open[0]!.id } : {});
  }
};
const ending = (w: World) => callEnding(CALL, computeReview(toRecording(w)))?.id;
const flood = (seed: number) => {
  const w = make(seed);
  for (let i = 0; i < 40; i++) go(w);
  w.mission.flags.push('flood');
  return w;
};

describe('the raccoon flood', () => {
  it.each([["It's a threat. Step back."], ['Throw them some food'], ['Try Fish and Wildlife again']])(
    'the whole talk, then "%s", ends in a flood, and the last raccoon ends the call',
    (label) => {
      const w = make();
      talk(w, [
        'Talked to Fish and Wildlife?',
        "If it's a threat, you can",
        "What's the average been?",
        label,
      ]);
      expect(flag(w, 'flood'), `t ${w.t.toFixed(0)}`).toBe(true);
      expect(w.driver.state).toBe('standing');
      // A little quicker than the slowest who can win: at 12 he is overrun one flood in sixteen.
      shootThem(w, 400, 0.6, 9);
      expect(flag(w, 'raccoonsDone'), `left ${crittersLeft(w)} hp ${w.officer.hp}`).toBe(true);
      rest(w);
      expect(w.mission.ended).toBeTruthy();
    },
  );

  it('they go home when she stops feeding them, and nobody is shot', () => {
    const w = make();
    talk(w, ['Just show me the back', "Let's deal with these", 'Stop feeding them']);
    expect(w.mission.ended).toBeTruthy();
    expect(flag(w, 'flood')).toBe(false);
    expect(ending(w)).toBe('home');
  });

  it('the peaceful goodbye still ends when the player spoils it, or walks off', () => {
    const spoil: [string, (i: number) => Partial<PlayerInput>][] = [
      ['fires at the sky', (i) => ({ weapon: 1, pitch: 1.2, fire: i > 30 && i < 33 })],
      ['tases', (i) => ({ weapon: 2, fire: i > 30 && i < 33 })],
      ['sprays', (i) => ({ weapon: 3, fire: i > 30 && i < 33 })],
      ['walks off', () => ({ move: { x: 0, z: -1 } })],
    ];
    for (const [name, how] of spoil) {
      const w = make();
      for (let i = 0; i < 1100 * 30 && !flag(w, 'wentHome'); i++) {
        const open = sceneChoices(w);
        const mine = open.find((o) =>
          ['Just show me the back', "Let's deal with these", 'Stop feeding them'].includes(o.choice.label),
        );
        const d = w.driver.pos;
        go(w, {
          yaw: Math.atan2(w.officer.pos.x - d.x, w.officer.pos.z - d.z),
          ...(near(w) ? {} : { move: { x: 0, z: 1 } }),
          ...(mine ? { ask: mine.id } : {}),
        });
      }
      expect(flag(w, 'wentHome'), name).toBe(true);
      for (let i = 0; i < 30 * 70 && !w.mission.ended; i++) go(w, how(i));
      expect(w.mission.ended, name).toBeTruthy();
      expect(flag(w, 'flood'), name).toBe(false);
    }
  });

  it('nobody grades a miss at a raccoon, before the flood or in it', () => {
    for (const early of [true, false])
      for (const weapon of [1, 2] as const) {
        const w = early ? make(4) : flood(4);
        const o = w.officer;
        for (let i = 0; i < 20; i++) go(w, { weapon });
        const c = w.critters!.list.find((x) => x.st !== 'dead')!;
        Object.assign(o.pos, { x: c.x, z: c.z + 5 });
        // Over its head.
        for (let i = 0; i < 40 && !w.events.some((e) => e.type === 'shot' || e.type === 'taser'); i++)
          go(w, {
            weapon,
            yaw: Math.atan2(o.pos.x - c.x, o.pos.z - c.z),
            pitch: 0.5,
            fire: i > 12 && i % 6 < 2,
          });
        const e = w.events.find((x) => x.type === 'shot' || x.type === 'taser');
        expect(e, `weapon ${weapon} early ${early}`).toMatchObject({ critter: true });
        expect(w.mission.firstForce).toBeFalsy();
      }
  });

  it('an ordinary shot clears all of them, many times over', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = flood(seed);
      // Half of them from the back yard, a long way from the car.
      if (seed % 2) Object.assign(w.officer.pos, { x: -3.4, y: 0, z: -4.5 });
      shootThem(w, 400, 0.5, 16);
      expect(crittersLeft(w), `seed ${seed}, hp ${w.officer.hp}`).toBe(0);
      expect(crittersUp(w)).toBe(0);
      expect(count(w, 'critterWave')).toBe(3);
      rest(w);
      expect(w.mission.ended).toBeTruthy();
    }
  });

  it('standing still gets you overrun, and that ends it too', () => {
    const w = flood(1);
    for (let i = 0; i < 30 * 220 && !w.mission.ended; i++) go(w);
    expect(w.officer.alive).toBe(false);
    expect(w.mission.ended).toBeTruthy();
    expect(ending(w)).toBe('overrun');
  });

  it('starts when a player shoots, tases or cuffs early, whatever she was saying', () => {
    const at = (w: World, extra: Partial<PlayerInput>) => {
      const d = w.driver.pos;
      go(w, {
        yaw: Math.atan2(w.officer.pos.x - d.x, w.officer.pos.z - d.z),
        pitch: -0.12,
        ...(near(w) ? {} : { move: { x: 0, z: 1 } }),
        ...extra,
      });
    };
    for (const weapon of [1, 2, 3] as const) {
      const w = make(3);
      for (let i = 0; i < 30 * 20; i++) at(w, {});
      for (let i = 0; i < 90 && !flag(w, 'flood'); i++)
        at(w, { weapon, aim: true, fire: i > 30 && i % 10 < 2 });
      expect(flag(w, 'flood'), `weapon ${weapon}`).toBe(true);
      shootThem(w, 400, 0.6, 10);
      rest(w);
      expect(w.mission.ended, `weapon ${weapon}`).toBeTruthy();
    }
  });

  it('a gun in the hand does not stop her talking', () => {
    const w = make(2);
    for (let i = 0; i < 30 * 60; i++)
      go(w, { weapon: 1, aim: i > 300, ...(near(w) ? {} : { move: { x: 0, z: 1 } }) });
    expect(flag(w, 'broke:drive')).toBe(false);
    expect(w.scene?.done.length ?? 0).toBe(0);
  });

  it('plays the same twice', () => {
    const run = () => {
      const w = flood(7);
      shootThem(w, 25);
      return stateHash(w);
    };
    expect(run()).toBe(run());
  });

  it('is the same for a friend who joins halfway', () => {
    const a = flood(5);
    addOfficer(a);
    shootThem(a, 12);
    const wire = JSON.parse(JSON.stringify(snapshot(a))) as ReturnType<typeof snapshot>;
    const b = restore(REAL.levels[CALL.level]!, CALL, wire);
    shootThem(a, 12);
    shootThem(b, 12);
    expect(b.critters!.killed).toBe(a.critters!.killed);
    expect(b.critters!.list.map((c) => [c.id, c.st, c.x, c.z])).toEqual(
      a.critters!.list.map((c) => [c.id, c.st, c.x, c.z]),
    );
  });
});

/** Puts everybody together behind the house and lets them come. */
function crewOf(n: number, seed = 1): World {
  const w = make(seed);
  for (let i = 1; i < n; i++) addOfficer(w);
  const at = { x: 0, z: -10 };
  w.officers.forEach((o, i) =>
    Object.assign(o.pos, { x: at.x + (i % 2) * 1.5, z: at.z + (i > 1 ? 1.5 : 0) }),
  );
  w.mission.flags.push('flood');
  return w;
}
const all = (w: World, each: (i: number) => Partial<PlayerInput> = () => ({})) =>
  stepAll(
    w,
    w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...each(i) })),
  );
const heal = (w: World) => w.officers.forEach((o) => (o.hp = 100));
const held = (w: World) => w.officers.findIndex((_o, i) => clinging(w, i));

describe('the raccoons and a crew', () => {
  it('brings more of them for every extra officer, and no more alone', () => {
    const totals = [1, 2, 3, 4].map((n) => {
      const w = crewOf(n);
      all(w);
      return w.critters!.total;
    });
    expect(totals).toEqual([96, 118, 140, 162]);
  });

  it('has one hang on to an officer until somebody else pulls it off', () => {
    const w = crewOf(2, 3);
    for (let i = 0; i < 30 * 60 && held(w) < 0; i++) {
      heal(w);
      all(w);
    }
    const who = held(w);
    expect(who).toBeGreaterThanOrEqual(0);
    const mate = 1 - who;
    const c = clinging(w, who)!;
    // His own fists don't reach it, and it goes where he goes.
    const see = (i: number) => {
      w.officer = w.officers[i]!;
      const hint = useHint(w);
      w.officer = w.officers[0]!;
      return hint;
    };
    expect(see(who)).toMatch(/raccoon on you/);
    const at = w.officers[who]!.pos;
    Object.assign(w.officers[mate]!.pos, { x: at.x + 1, z: at.z });
    expect(see(mate)).toMatch(/Pull the raccoon off/);
    for (let i = 0; i < 30; i++) all(w, (k) => (k === who ? { shove: i === 3, punch: i > 10 } : {}));
    expect(c.st).toBe('cling');
    expect(Math.hypot(c.x - w.officers[who]!.pos.x, c.z - w.officers[who]!.pos.z)).toBeLessThan(0.5);
    const { x, z } = w.officers[who]!.pos;
    Object.assign(w.officers[mate]!.pos, { x: x + 1, z });
    all(w, (k) => (k === mate ? { interact: true } : {}));
    expect(clinging(w, who)).toBeUndefined();
    expect(w.events.some((e) => e.type === 'critterOff' && e.who === who)).toBe(true);
  });

  it('drops off by itself in the end, and never hangs on to anybody alone', () => {
    const w = crewOf(2, 5);
    let on = 0;
    let longest = 0;
    for (let i = 0; i < 30 * 70; i++) {
      heal(w);
      all(w);
      on = held(w) >= 0 ? on + 1 : 0;
      longest = Math.max(longest, on);
    }
    expect(longest).toBeGreaterThan(30 * 5);
    expect(longest).toBeLessThan(30 * 12);
    const solo = crewOf(1, 5);
    for (let i = 0; i < 30 * 70; i++) {
      heal(solo);
      all(solo);
      expect(held(solo)).toBe(-1);
    }
  });
});
