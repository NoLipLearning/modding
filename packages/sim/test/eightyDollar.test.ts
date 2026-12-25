import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCatalog, dist2d, type Vec3 } from '@ci/shared';
import {
  callEnding,
  callLooks,
  canClear,
  computeReview,
  createWorld,
  emptyInput,
  pointAt,
  sceneChoices,
  scenePlaying,
  stateHash,
  step,
  stopCar,
  toRecording,
  type PlayerInput,
  type World,
} from '../src/index';
import { contentFolder } from './content';

/** "The Eighty Dollar Ticket", played from the window to the back seat with nothing but a player's keys. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-eighty-dollar-ticket')!;
const make = (seed = 1): World =>
  createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });

const flag = (w: World, f: string) => w.mission.flags.includes(f);
const unit = (w: World) => w.cars.find((c) => c.id === 'unit')!;
/** Looks at a point. */
const face = (w: World, at: Vec3, y = 1): Partial<PlayerInput> => {
  const o = w.officer.pos;
  const d = Math.max(0.3, Math.hypot(at.x - o.x, at.z - o.z));
  return { yaw: Math.atan2(-(at.x - o.x), -(at.z - o.z)), pitch: Math.atan2(at.y + y - 1.6, d) };
};
/** Up to her face, over the door: the door itself stops darts and rounds (`src/carGlass.ts`). */
const OVER_DOOR = 1.4;
const go = (w: World, extra: Partial<PlayerInput> = {}) => step(w, { ...emptyInput(w), ...extra });
/** Walks to a point (straight, or put there when something is in the way for long). */
function walkTo(w: World, name: string, near = 0.5, seconds = 25): void {
  for (let i = 0; i < seconds * 30; i++) {
    const p = pointAt(w, name)!;
    if (dist2d(w.officer.pos, p) < near) return;
    go(w, { ...face(w, p), move: { x: 0, z: 1 } });
  }
}
const texts = (w: World) =>
  w.events.flatMap((e) => (e.type === 'speak' || e.type === 'radio' ? [e.text] : []));
const until = (
  w: World,
  seconds: number,
  done: () => boolean,
  extra: () => Partial<PlayerInput> = () => ({}),
) => {
  for (let i = 0; i < seconds * 30 && !done(); i++) go(w, extra());
  return done();
};
/** Drives the patrol car after the truck. */
function follow(w: World): Partial<PlayerInput> {
  const me = unit(w);
  const to = stopCar(w)!;
  const dist = dist2d(me.pos, to.pos);
  // Aim for the road ahead first, and only then for the truck.
  const aim = me.pos.z < 372 && to.pos.x < -6 ? { x: -2.3, y: 0, z: 388 } : to.pos;
  const want = Math.atan2(aim.x - me.pos.x, aim.z - me.pos.z);
  const off = Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw));
  const speed = dist > 40 ? 22 : dist > 18 ? 9 : 0;
  return {
    move: {
      x: Math.max(-1, Math.min(1, -off * 2.5)),
      z: me.speed < speed ? 1 : me.speed > speed + 1 ? -0.6 : 0,
    },
  };
}

/** The stop as it went, up to her sitting in the truck in the yard with the officer at her door. */
function inTheYard(seed: number): World {
  const w = make(seed);
  walkTo(w, 'driverDoor', 0.6);
  expect(
    until(
      w,
      150,
      () => flag(w, 'writeIt'),
      () => face(w, w.driver.pos),
    ),
  ).toBe(true);
  walkTo(w, 'patrolCar', 3.4);
  go(w);
  walkTo(w, 'driverDoor', 0.6);
  expect(
    until(
      w,
      300,
      () => flag(w, 'left:leave'),
      () => face(w, w.driver.pos),
    ),
  ).toBe(true);
  // Back to the car and after it.
  const door = () => {
    const c = unit(w);
    return { x: c.pos.x + 1.45, y: 0, z: c.pos.z - 0.15 };
  };
  for (let i = 0; i < 300 && dist2d(w.officer.pos, door()) > 0.7; i++)
    go(w, { ...face(w, door()), move: { x: 0, z: 1 } });
  go(w, { interact: true });
  go(w);
  expect(w.officer.seated).toBe(true);
  expect(
    until(
      w,
      80,
      () => flag(w, 'stopped') && flag(w, 'inYard') && unit(w).speed < 0.5,
      () => follow(w),
    ),
  ).toBe(true);
  go(w, { interact: true });
  go(w);
  expect(w.officer.seated).toBeFalsy();
  // Round the back of the truck to its left side.
  const c = stopCar(w)!.pos;
  for (const at of [
    { x: c.x + 5, y: 0, z: c.z - 1 },
    { x: c.x + 4, y: 0, z: c.z + 3 },
  ])
    for (let i = 0; i < 400 && dist2d(w.officer.pos, at) > 0.5; i++)
      go(w, { ...face(w, at), move: { x: 0, z: 1 } });
  walkTo(w, 'driverDoor', 0.7);
  expect(
    until(
      w,
      30,
      () => sceneChoices(w).some((c) => c.choice.use),
      () => face(w, w.driver.pos),
    ),
  ).toBe(true);
  return w;
}

/** The stop as it went: says nothing, so everything happens the way it did. */
function asItWas(seed = 1, taser = true, look: (w: World) => void = () => {}, talk = false): World {
  const w = inTheYard(seed);
  if (talk) {
    go(w, { ask: sceneChoices(w).find((x) => x.choice.label === 'Talk her out')!.id });
    until(
      w,
      60,
      () => flag(w, 'walkedOut') || sceneChoices(w).length > 0,
      () => face(w, w.driver.pos),
    );
  }
  const out = flag(w, 'walkedOut');
  if (!out) go(w, { ...face(w, w.driver.pos), interact: true });
  expect(
    until(
      w,
      90,
      () => flag(w, 'lastWarning') || w.driver.state === 'kneeling',
      () => face(w, w.driver.pos, 0.3),
    ),
  ).toBe(true);
  if (taser) {
    go(w, { ...face(w, w.driver.pos, 0.3), weapon: 2 });
    for (let i = 0; i < 40; i++) go(w, { ...face(w, w.driver.pos, 0.3), aim: true });
    go(w, { ...face(w, w.driver.pos, 0.3), aim: true, fire: true });
    expect(until(w, 1, () => flag(w, 'tasedHer'))).toBe(true);
    until(w, 2, () => false);
    go(w, { weapon: 0 });
  }
  for (let i = 0; i < 60 * 30 && w.driver.state !== 'cuffed'; i++) {
    const far = dist2d(w.officer.pos, w.driver.pos) > 1.2;
    go(w, { ...face(w, w.driver.pos, 0), move: { x: 0, z: far ? 1 : 0 }, interact: !far && i > 90 });
  }
  expect(w.driver.state).toBe('cuffed');
  expect(until(w, 300, () => texts(w).some((t) => t.startsWith('All right, walk to my car')))).toBe(true);
  walkTo(w, 'unitDoor', 1.4);
  expect(
    until(
      w,
      300,
      () => (look(w), w.mission.ended),
      () => face(w, w.driver.pos),
    ),
  ).toBe(true);
  return w;
}

const endedAs = (w: World) => callEnding(CALL, computeReview(toRecording(w)))?.id;
/** At the window, making the named choices as they come up (the rest are left to silence). */
function atWindow(picks: string[], seed = 1): World {
  const w = make(seed);
  walkTo(w, 'driverDoor', 0.6);
  until(
    w,
    420,
    () => w.mission.ended || flag(w, 'left:leave'),
    () => {
      const c = sceneChoices(w).find((x) => picks.includes(x.choice.label));
      return { ...face(w, w.driver.pos), ...(c ? { ask: c.id } : {}) };
    },
  );
  return w;
}

// Each playthrough is up to fifteen minutes of game time: more than the usual 20 s on a busy machine.
describe('the eighty dollar ticket', { timeout: 90_000 }, () => {
  it('goes the way it went when the player lets it', () => {
    const w = asItWas();
    // For the check against the video (docs/scenes.md): every line, when it started and who said it.
    if (process.env.REAL_CALL_LOG)
      writeFileSync(
        process.env.REAL_CALL_LOG,
        JSON.stringify(w.events.filter((e) => e.type === 'speak' || e.type === 'radio')),
      );
    const all = texts(w);
    expect(all.some((t) => t.includes('country girl'))).toBe(true);
    expect(endedAs(w)).toBe('country');
    expect(scenePlaying(w)).toBe(false);
    // Sitting in the back of the officer's car, wherever that was left.
    expect(dist2d(w.driver.pos, unit(w).pos)).toBeLessThan(1.5);
  });

  it('rarely, the man by the door walks over while she sits in the truck (Eric, Dec 24)', () => {
    const wait = (seed: number) => {
      const w = inTheYard(seed);
      until(
        w,
        60,
        () => flag(w, 'nosy') || (scenePlaying(w) && texts(w).at(-1) === 'No.'),
        () => face(w, w.driver.pos),
      );
      return w;
    };
    const came = Array.from({ length: 12 }, (_, i) => 21 + i).filter((n) => flag(wait(n), 'nosy'));
    console.info(`he came over in ${came.length} of 12`);
    expect(came.length).toBeGreaterThan(0);
    expect(came.length).toBeLessThan(6);
    const answers = ['Go back inside', "She won't sign a ticket", ''];
    const ends = ['I was standing over there.', 'I got twenty.', "Okay. Well, I'm filming."];
    answers.forEach((label, k) => {
      const w = wait(came[0]!);
      const man = () => w.civilians.find((c) => c.id === 'onlooker')!;
      expect(
        until(
          w,
          40,
          () => texts(w).includes(ends[k]!),
          () => {
            // He is close enough to talk to when he opens his mouth.
            if (texts(w).at(-1) === "What'd she do?")
              expect(dist2d(man().pos, w.officer.pos)).toBeLessThan(7);
            const c = sceneChoices(w).find((x) => x.choice.label === label);
            return { ...face(w, w.driver.pos), ...(c ? { ask: c.id } : {}) };
          },
        ),
        label,
      ).toBe(true);
      expect(dist2d(man().pos, w.officer.pos), label).toBeLessThan(7);
      // Then the stop goes on as it always did: she can still be pulled out.
      expect(
        until(
          w,
          40,
          () => texts(w).at(-1) === 'No.' && sceneChoices(w).some((x) => x.choice.use),
          () => face(w, w.driver.pos),
        ),
      ).toBe(true);
    });
  });

  it('can be done without the taser', () => {
    const w = asItWas(2, false);
    expect(texts(w).some((t) => t.includes('taser'))).toBe(false);
    expect(endedAs(w)).toBe('quiet');
  });

  it.each([
    [['Give it back, warn her'], 'warned'],
    [['Go check on your cattle'], 'warned'],
    [["Fine. It's a warning"], 'warned'],
    [['Write "refused" and leave it'], 'refused'],
    [['Let her sign it'], 'signed'],
  ])('ends at the window: %s', (picks, ending) => {
    const w = atWindow(picks);
    until(w, 40, () => w.mission.ended);
    expect(w.mission.ended).toBe(true);
    expect(endedAs(w)).toBe(ending);
  });

  it('is lost when nobody follows her', () => {
    const w = atWindow([]);
    expect(flag(w, 'left:leave')).toBe(true);
    until(w, 150, () => w.mission.ended);
    expect(endedAs(w)).toBe('lost');
  });

  it('leaves when a gun comes out over a taillight', () => {
    const w = make(3);
    walkTo(w, 'driverDoor', 0.6);
    until(
      w,
      12,
      () => false,
      () => face(w, w.driver.pos),
    );
    go(w, { weapon: 1 });
    expect(until(w, 25, () => flag(w, 'left:leave'))).toBe(true);
  });

  it('leaves when she is tased in her seat in the first ten seconds', () => {
    const w = make(4);
    walkTo(w, 'driverDoor', 0.6);
    go(w, { weapon: 2 });
    for (let i = 0; i < 40; i++) go(w, { ...face(w, w.driver.pos, OVER_DOOR), aim: true });
    go(w, { ...face(w, w.driver.pos, OVER_DOOR), aim: true, fire: true });
    expect(until(w, 1, () => flag(w, 'tasedHer'))).toBe(true);
    expect(until(w, 40, () => flag(w, 'left:leave'))).toBe(true);
  });

  it('stops short of a patrol car parked across the road, and the rest happens there', () => {
    const w = make(5);
    const c = unit(w);
    c.pos = { x: -2.3, y: 0, z: 150 };
    c.yaw = Math.PI / 2;
    walkTo(w, 'driverDoor', 0.6);
    until(
      w,
      420,
      () => flag(w, 'left:leave'),
      () => face(w, w.driver.pos),
    );
    w.officer.pos = { x: 0, y: 0, z: 140 };
    expect(until(w, 60, () => flag(w, 'boxedIn'))).toBe(true);
    const t = stopCar(w)!;
    expect(150 - t.pos.z).toBeGreaterThan(3.5);
    walkTo(w, 'driverDoor', 0.7);
    expect(
      until(
        w,
        60,
        () => sceneChoices(w).some((x) => x.choice.use),
        () => face(w, w.driver.pos),
      ),
    ).toBe(true);
    go(w, { interact: true });
    expect(until(w, 5, () => flag(w, 'pulledOut'))).toBe(true);
    expect(dist2d(w.driver.pos, t.pos)).toBeLessThan(4);
  });

  it.each(['engine', 'wheel', 'out'] as const)(
    'an order at the window (%s) does not lose the stop',
    (command) => {
      const w = make(6);
      walkTo(w, 'driverDoor', 0.6);
      const at = () => face(w, w.driver.pos);
      until(w, 14, () => false, at);
      go(w, { ...at(), command });
      until(w, 3, () => false, at);
      expect(scenePlaying(w)).toBe(true);
      // Told to get out before there is a ticket, she won't, and the talk goes on.
      expect(flag(w, 'refused')).toBe(false);
      expect(until(w, 120, () => flag(w, 'writeIt'), at)).toBe(true);
    },
  );

  it('she drives off from a shove at the window', () => {
    const w = make(8);
    walkTo(w, 'driverDoor', 0.6);
    until(
      w,
      12,
      () => false,
      () => face(w, w.driver.pos),
    );
    w.events.push({ t: w.t, type: 'shove' } as World['events'][number]);
    expect(until(w, 30, () => flag(w, 'left:leave'))).toBe(true);
  });

  it('talked out of the truck, nobody was thrown on the ground, and nobody says so', () => {
    const w = [11, 12, 13, 14, 15, 16]
      .map((n) => asItWas(n, false, undefined, true))
      .find((x) => flag(x, 'walkedOut'))!;
    const all = texts(w);
    expect(flag(w, 'tryKick')).toBe(false);
    for (const t of ['hit the ground', 'roll to your back', 'kick', 'have to do that'])
      expect(
        all.some((x) => x.includes(t)),
        t,
      ).toBe(false);
    expect(w.driver.loaded).toBe(true);
  });

  it('cannot be cleared while people are still talking', () => {
    const w = asItWas(9, false, (x) => {
      if (scenePlaying(x) && x.driver.state === 'cuffed') expect(canClear(x)).toBe(false);
    });
    expect(texts(w).some((t) => t.includes('not paying no tow'))).toBe(true);
    expect(w.mission.objectives[CALL.objectives!.findIndex((o) => o.id === 'car')]).toBe('done');
  });

  it('comes out the same from the same keys', () => {
    expect(stateHash(asItWas(7))).toBe(stateHash(asItWas(7)));
  });

  it('never rolls a hat over the hair the call describes', () => {
    for (let seed = 1; seed <= 200; seed++)
      expect(callLooks(CALL, seed).driver.hat, `seed ${seed}`).toBeUndefined();
  });

  // ---- the six ways the fresh-eyes review broke it (Dec 23) ----
  /** At the window with the talk going, looking at the driver. */
  const talking = (seed: number, seconds = 12): World => {
    const w = make(seed);
    walkTo(w, 'driverDoor', 0.6);
    until(
      w,
      seconds,
      () => false,
      () => face(w, w.driver.pos),
    );
    return w;
  };
  /** A weapon out and away again, in about half a second. */
  const flash = (w: World, weapon = 1) => {
    go(w, { weapon } as Partial<PlayerInput>);
    until(w, 0.6, () => false);
    go(w, { weapon: 0 });
  };
  /** Stopped by a patrol car across the road, with the officer at the truck door. */
  const boxed = (seed: number): World => {
    const w = make(seed);
    const c = unit(w);
    c.pos = { x: -2.3, y: 0, z: 150 };
    c.yaw = Math.PI / 2;
    walkTo(w, 'driverDoor', 0.6);
    until(
      w,
      420,
      () => flag(w, 'left:leave'),
      () => face(w, w.driver.pos),
    );
    w.officer.pos = { x: 0, y: 0, z: 140 };
    expect(until(w, 60, () => flag(w, 'boxedIn'))).toBe(true);
    walkTo(w, 'driverDoor', 0.7);
    expect(
      until(
        w,
        60,
        () => sceneChoices(w).some((x) => x.choice.use),
        () => face(w, w.driver.pos),
      ),
    ).toBe(true);
    return w;
  };

  it.each([1, 2])(
    'a weapon (%s) out and away again at the window does not end the talk for good',
    (weapon) => {
      const w = talking(21);
      flash(w, weapon);
      expect(until(w, 40, () => flag(w, 'left:leave'))).toBe(true);
    },
  );

  it('a shot into the air in the yard still leaves a way to get them out', () => {
    const w = boxed(22);
    go(w, { yaw: Math.PI, pitch: -1.2, weapon: 1 });
    for (let i = 0; i < 40; i++) go(w, { yaw: Math.PI, pitch: -1.2, aim: true });
    go(w, { yaw: Math.PI, pitch: -1.2, aim: true, fire: true });
    expect(w.events.some((e) => e.type === 'shot')).toBe(true);
    go(w, { weapon: 0 });
    const pull = () => sceneChoices(w).some((x) => x.choice.use);
    expect(until(w, 60, pull, () => face(w, w.driver.pos))).toBe(true);
    go(w, { ...face(w, w.driver.pos), interact: true });
    expect(until(w, 5, () => flag(w, 'pulledOut'))).toBe(true);
  });

  it.each([
    ['Give it back, warn her', 'letGo', 'warned'],
    ['Write "refused" and leave it', 'wroteRefused', 'refused'],
    ['Let her sign it', 'signed', 'signed'],
  ])('a gun drawn just after "%s" still ends the call', (pick, done, ending) => {
    const w = make(23);
    walkTo(w, 'driverDoor', 0.6);
    const at = () => {
      const c = sceneChoices(w).find((x) => x.choice.label === pick);
      return { ...face(w, w.driver.pos), ...(c ? { ask: c.id } : {}) };
    };
    expect(until(w, 420, () => flag(w, done), at)).toBe(true);
    flash(w);
    expect(until(w, 60, () => w.mission.ended)).toBe(true);
    expect(endedAs(w)).toBe(ending);
  });

  it('an empty truck stays where it is', () => {
    const w = boxed(24);
    go(w, { interact: true });
    expect(until(w, 5, () => flag(w, 'pulledOut'))).toBe(true);
    unit(w).pos = { x: 60, y: 0, z: 60 };
    const was = { ...stopCar(w)!.pos };
    until(w, 8, () => false);
    expect(dist2d(stopCar(w)!.pos, was)).toBeLessThan(0.5);
  });

  it('shot while pulling away, the truck does not go on without its driver', () => {
    const w = atWindow([], 25);
    expect(flag(w, 'left:leave')).toBe(true);
    go(w, { weapon: 1 });
    let hit = false;
    for (let i = 0; i < 60 && !hit; i++) {
      const aim = { ...face(w, w.driver.pos, OVER_DOOR), aim: true };
      go(w, { ...aim, fire: i > 6 && i % 8 === 0 });
      hit = w.driver.state !== 'in_car';
    }
    expect(hit).toBe(true);
    const was = { ...stopCar(w)!.pos };
    until(w, 10, () => false);
    expect(dist2d(stopCar(w)!.pos, was)).toBeLessThan(8);
  });

  it('dispatch says what is left to do as something to do', () => {
    // It goes in the middle of a sentence: "Suggest you ...".
    for (const o of CALL.objectives!) expect(o.nudge ?? o.text).not.toMatch(/twelve|\?/i);
  });
});
